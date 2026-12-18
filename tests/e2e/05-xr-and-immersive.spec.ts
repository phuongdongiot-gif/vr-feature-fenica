import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { attachErrorListeners, waitForAppReady } from './helpers'

type Vec3 = [number, number, number]

/** Locates the bundled Meta Quest 3 WebXR runtime (`iwer`) without hardcoding version paths */
function resolveIwerSource(): string {
  const direct = path.resolve(process.cwd(), 'node_modules/iwer/build/iwer.min.js')
  if (fs.existsSync(direct)) return fs.readFileSync(direct, 'utf8')
  const pnpmDir = path.resolve(process.cwd(), 'node_modules/.pnpm')
  const entry = fs.existsSync(pnpmDir) ? fs.readdirSync(pnpmDir).find((d) => d.startsWith('iwer@')) : undefined
  if (entry) {
    const candidate = path.join(pnpmDir, entry, 'node_modules/iwer/build/iwer.min.js')
    if (fs.existsSync(candidate)) return fs.readFileSync(candidate, 'utf8')
  }
  throw new Error('Could not locate iwer/build/iwer.min.js in node_modules')
}

const IWER_SRC = resolveIwerSource()

/** Transforms a local point inside a Spatial UI group into an eye-relative local-floor vector */
function localToEye([px, py, pz]: Vec3, rotX: number, scale: number, [lx, ly, lz]: Vec3): Vec3 {
  const sx = lx * scale
  const sy = ly * scale
  const sz = lz * scale
  const c = Math.cos(rotX)
  const s = Math.sin(rotX)
  return [px + sx, py + sy * c - sz * s, pz + sy * s + sz * c]
}

// Coordinates aligned with apps/remote-vr/src/XrExperience.tsx
const dockPt = (lx: number, ly: number, isVr = true): Vec3 =>
  localToEye(isVr ? [0, -0.78, -1.36] : [0, -0.74, -1.12], -0.48, isVr ? 0.86 : 0.78, [lx, ly, 0.015])

const panelPt = (lx: number, ly: number, lz = 0.03, isAr = false): Vec3 =>
  isAr ? [lx, 0.56 + ly, -2.05 + lz] : [lx, 0.14 + ly, -2.0 + lz]

const arCtrlPt = (lx: number): Vec3 => localToEye([0, -0.4, -0.81], -0.45, 1, [lx, 0, 0.015])

const DOCK = {
  // Primary VR row (y = 0.048)
  modeReality: dockPt(-0.64, 0.048),
  mode3d: dockPt(-0.335, 0.048),
  mode1pn: dockPt(-0.03, 0.048),
  mode2pn: dockPt(0.275, 0.048),
  elevationToggle: dockPt(0.62, 0.048),
  prevRoom: dockPt(0.52, 0.048),
  nextRoom: dockPt(0.71, 0.048),
  // Secondary VR row (y = -0.048)
  panelOverview: dockPt(-0.665, -0.048),
  panelGallery: dockPt(-0.395, -0.048),
  panelFloorplan: dockPt(-0.125, -0.048),
  panelMap: dockPt(0.145, -0.048),
  panelBlueprint: dockPt(0.415, -0.048),
  exitVr: dockPt(0.695, -0.048),
  // Collapse / expand tab (VR with room strip open)
  collapseWithRooms: dockPt(0, 0.272),
  expand: dockPt(0, 0),
  // AR single row (y = 0)
  arPanelOverview: dockPt(-0.665, 0, false),
  exitAr: dockPt(0.695, 0, false),
}

async function installMetaQuest3(context: BrowserContext) {
  await context.addInitScript({ content: IWER_SRC })
  await context.addInitScript(() => {
    const g = globalThis as unknown as {
      IWER: { XRDevice: new (cfg: unknown) => Record<string, unknown>; metaQuest3: unknown }
      __xrdevice?: Record<string, unknown>
    }
    const dev = new g.IWER.XRDevice(g.IWER.metaQuest3)
    dev.ipd = 0
    dev.primaryInputMode = 'controller'
    ;(dev.installRuntime as (opts?: { forceInstall?: boolean }) => void)({ forceInstall: true })
    g.__xrdevice = dev
  })
}

async function openXrMenu(page: Page) {
  const btn = page.getByRole('button', { name: 'Chế độ VR, AR và 360 độ' })
  await expect(btn).toBeVisible({ timeout: 20_000 })
  await btn.click()
}

async function enterXr(page: Page, target: 'vr' | 'ar') {
  // Give the lazy XrBundle + XrLayer preload a brief beat after WebXR capability probe resolves
  await page.waitForTimeout(1200)
  await openXrMenu(page)
  const item = page.getByRole('menuitem', { name: target === 'ar' ? /Sa bàn AR/ : /Vào kính VR/ })
  await expect(item).toBeVisible({ timeout: 10_000 })
  await item.click()
  await expect(page.locator('#vr-dock')).toHaveCount(0, { timeout: 15_000 })
  await page.waitForTimeout(1500)
}

async function aimAndTrigger(page: Page, [dx, dy, dz]: Vec3, waitAfter = 800, holdMs = 100) {
  await page.evaluate(
    async ({ dx, dy, dz, waitAfter, holdMs }) => {
      const dev = (globalThis as unknown as { __xrdevice?: any }).__xrdevice
      const ctrl = dev?.controllers?.right
      if (!ctrl) throw new Error('iwer right controller unavailable')
      const hy = dev.position?.y || 1.6
      ctrl.position.set(0, hy, 0)
      const len = Math.hypot(dx, dy, dz) || 1
      const nx = dx / len
      const ny = dy / len
      const nz = dz / len
      const yaw = Math.atan2(-nx, -nz)
      const pitch = Math.asin(Math.max(-1, Math.min(1, ny)))
      const cy = Math.cos(yaw / 2)
      const sy = Math.sin(yaw / 2)
      const cp = Math.cos(pitch / 2)
      const sp = Math.sin(pitch / 2)
      ctrl.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp)
      const waitXrFrames = (count: number, capMs = 2500) =>
        new Promise<void>((resolve) => {
          const s = dev.activeSession
          if (!s || typeof s.requestAnimationFrame !== 'function') {
            setTimeout(resolve, count * 60)
            return
          }
          let done = false
          const finish = () => {
            if (done) return
            done = true
            clearTimeout(timer)
            resolve()
          }
          const timer = setTimeout(finish, capMs)
          let left = count
          const step = () => {
            if (done || --left <= 0 || !dev.activeSession) finish()
            else s.requestAnimationFrame(step)
          }
          s.requestAnimationFrame(step)
        })
      // In slow CPU SwiftShader (633k-tri AR model), an XR frame can exceed 300-1400ms;
      // use a single frame wait with a compact cap for trigger release so onClick/onPointerUp registers cleanly.
      await waitXrFrames(1, 1200)
      ctrl.updateButtonValue('trigger', 1)
      if (holdMs > 120) {
        await new Promise((r) => setTimeout(r, holdMs))
      } else {
        await waitXrFrames(1, 450)
      }
      ctrl.updateButtonValue('trigger', 0)
      await waitXrFrames(1, 800)
      await new Promise((r) => setTimeout(r, waitAfter))
      ctrl.position.set(0.28, hy - 0.18, -0.38)
      ctrl.quaternion.set(0, 0, 0, 1)
    },
    { dx, dy, dz, waitAfter, holdMs }
  )
}

async function isSessionActive(page: Page): Promise<boolean> {
  return page.evaluate(() => Boolean((globalThis as unknown as { __xrdevice?: any }).__xrdevice?.activeSession))
}

async function getGlError(page: Page): Promise<number> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    return gl ? gl.getError() : -1
  })
}

async function endSessionFallback(page: Page) {
  await page.evaluate(async () => {
    await (globalThis as unknown as { __xrdevice?: any }).__xrdevice?.activeSession?.end?.().catch?.(() => {})
  })
}

/** Ensures WebXR controller & hotspot rays target a clean headset context */
async function createQuestPage(browser: import('@playwright/test').Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await installMetaQuest3(context)
  const page = await context.newPage()
  const tracker = attachErrorListeners(page)
  return { context, page, tracker }
}

test.describe('WebXR (VR / AR), Cinema Mode & Immersive Navigation', () => {
  test.setTimeout(90_000)

  test('TC-25: Non-XR device pays 0-KB XR bundle overhead and sees fallback guidance', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/can-ho/1pn')
    await page.waitForTimeout(1000)

    await openXrMenu(page)
    await expect(page.getByRole('menuitem', { name: /Vào kính VR/ })).toHaveCount(0)
    await expect(page.getByRole('menuitem', { name: /Sa bàn AR/ })).toHaveCount(0)
    await expect(page.getByText(/Meta Quest 3, Pico 4, Apple Vision Pro/)).toBeVisible()

    const xrChunks = tracker.allRequests
      .map((r) => r.url)
      .filter((u) => /\.js($|\?)/.test(u) && /XrLayer|react-three_xr|pmndrs_xr/i.test(u))
    expect(xrChunks, `Non-XR device should not download XR chunks: ${xrChunks.join(', ')}`).toEqual([])
    tracker.assertClean()
  })

  test('TC-26: True Cinema Mode hides HUD/hotspots and restores cleanly on Escape', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/can-ho/1pn')
    await expect(page.locator('#desktop-top-nav')).toBeVisible()
    await expect(page.locator('#vr-hotspots')).toBeVisible()

    await openXrMenu(page)
    await page.getByRole('menuitem', { name: /Chế độ Rạp chiếu/ }).click()

    await expect(page.locator('#desktop-top-nav')).toHaveCount(0)
    await expect(page.locator('#vr-hotspots')).toHaveCount(0)
    await expect(page.locator('#vr-dock')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Chế độ VR, AR và 360 độ' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Bật nhạc nền|Tắt nhạc nền/ })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.locator('#desktop-top-nav')).toBeVisible()
    await expect(page.locator('#vr-hotspots')).toBeVisible()
    await expect(page.locator('#vr-dock')).toBeVisible()
    tracker.assertClean()
  })

  test('TC-27: Meta Quest 3 detection reveals VR & AR items and preloads remote_vr/XrLayer', async ({ browser }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await page.waitForTimeout(1500)

      await openXrMenu(page)
      await expect(page.getByRole('menuitem', { name: /Vào kính VR \(8K Stereo\)/ })).toBeVisible()
      await expect(page.getByRole('menuitem', { name: /Sa bàn AR 3D trên bàn/ })).toBeVisible()
      await expect(page.getByText(/Meta Quest 3, Pico 4, Apple Vision Pro/)).toHaveCount(0)

      const preloaded = tracker.allRequests.some((r) => /__federation_expose_XrLayer/i.test(r.url))
      expect(preloaded, 'remote_vr/XrLayer should preload on XR-capable headsets').toBe(true)
      tracker.assertClean()
    } finally {
      await context.close()
    }
  })

  test('TC-28: VR session enters on Reality (no React #185) and exits via real Thoát VR button', async ({
    browser,
  }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/')
      await enterXr(page, 'vr')

      expect(await isSessionActive(page)).toBe(true)
      expect(await getGlError(page)).toBe(0)
      await expect(page.locator('#desktop-top-nav')).toHaveCount(0)
      await expect(page.locator('#vr-hotspots')).toHaveCount(0)

      // Click the real "Thoát VR" pill on the 3D floating dock (verifies cross-MF exitActiveXrSession)
      await aimAndTrigger(page, DOCK.exitVr, 1000)
      expect(await isSessionActive(page)).toBe(false)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      await expect(page.locator('#desktop-top-nav')).toBeVisible()
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-29: VR hotspot ray trigger teleports c1-1 -> c1-3 with crisp cubemap', async ({ browser }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await enterXr(page, 'vr')

      // Aim right controller at "Phòng khách" waypoint (yaw=-10°, pitch=-8°) — clears lowered dock
      const yawRad = (-10 * Math.PI) / 180
      const pitchRad = (-8 * Math.PI) / 180
      await aimAndTrigger(
        page,
        [Math.sin(yawRad) * Math.cos(pitchRad), Math.sin(pitchRad), -Math.cos(yawRad) * Math.cos(pitchRad)],
        1600
      )

      const shot = await page.screenshot()
      expect(shot.byteLength, 'c1-3 should render detailed cubemap, not flat triangles').toBeGreaterThan(150_000)

      await aimAndTrigger(page, DOCK.exitVr, 1000)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      await expect(page.locator('#vr-hotspots')).toHaveAttribute('aria-label', /Phòng khách chính/)
      expect(await getGlError(page)).toBe(0)
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-30: Rotating headset 45° inside VR keeps cubemap crisp (no boxGeometry/dFdx collapse)', async ({
    browser,
  }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn?room=c1-3')
      await enterXr(page, 'vr')

      await page.evaluate(async () => {
        const dev = (globalThis as unknown as { __xrdevice?: any }).__xrdevice
        const half = (45 * Math.PI) / 180 / 2
        dev.quaternion.set(0, Math.sin(half), 0, Math.cos(half))
        await new Promise((r) => setTimeout(r, 900))
      })

      const shot = await page.screenshot()
      expect(shot.byteLength, 'Rotated 45° VR cubemap must stay detailed').toBeGreaterThan(150_000)
      expect(await getGlError(page)).toBe(0)

      await endSessionFallback(page)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-31: VR slow pinch (550ms) on Tiếp ›, dock collapse/expand & 30° thumbstick snap-turn', async ({
    browser,
  }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await enterXr(page, 'vr')

      // 550ms slow pinch exceeds @pmndrs/pointer-events default 300ms clickThresholdMs -> exercises onPointerUp fallback
      await aimAndTrigger(page, DOCK.nextRoom, 1100, 550)

      // Collapse dock -> expand dock
      await aimAndTrigger(page, DOCK.collapseWithRooms, 450)
      await aimAndTrigger(page, DOCK.expand, 450)

      // 30° right-thumbstick comfort snap-turn
      await page.evaluate(async () => {
        const ctrl = (globalThis as unknown as { __xrdevice?: any }).__xrdevice?.controllers?.right
        if (ctrl?.updateAxes) {
          ctrl.updateAxes('thumbstick', 1, 0)
          await new Promise((r) => setTimeout(r, 250))
          ctrl.updateAxes('thumbstick', 0, 0)
          await new Promise((r) => setTimeout(r, 450))
        }
      })

      await aimAndTrigger(page, DOCK.exitVr, 1000)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      await expect(page.locator('#vr-hotspots')).toHaveAttribute('aria-label', /Bàn ăn & Phòng \+1/)
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-32: VR 4-mode switching (1PN+ -> 2PN -> 3D -> Thực tế -> Tầng 22) syncs URL and HUD', async ({
    browser,
  }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await enterXr(page, 'vr')

      await aimAndTrigger(page, DOCK.mode2pn, 1200)
      expect(page.url()).toContain('/can-ho/2pn')

      await aimAndTrigger(page, DOCK.mode3d, 1200)
      expect(page.url()).toMatch(/\/3d$/)

      await aimAndTrigger(page, DOCK.nextRoom, 1200) // Tổng quan -> Hồ bơi tầng 2
      await aimAndTrigger(page, DOCK.modeReality, 1400)
      expect(page.url()).toMatch(/\/$/)

      // Toggle ▲ View tầng 22 inside Reality VR
      await aimAndTrigger(page, DOCK.elevationToggle, 1200)

      await aimAndTrigger(page, DOCK.exitVr, 1000)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByRole('button', { name: 'View tầng 22' })).toHaveAttribute('aria-pressed', 'true')
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-33: VR all 5 SpatialFloatingPanels open, navigate, and block click-through to hotspots', async ({
    browser,
  }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await enterXr(page, 'vr')

      // Open Tổng quan and click directly over the "Phòng khách" hotspot behind it (yaw=-10°, pitch=-8°)
      await aimAndTrigger(page, DOCK.panelOverview, 700)
      const yawRad = (-10 * Math.PI) / 180
      const pitchRad = (-8 * Math.PI) / 180
      await aimAndTrigger(
        page,
        [Math.sin(yawRad) * Math.cos(pitchRad), Math.sin(pitchRad), -Math.cos(yawRad) * Math.cos(pitchRad)],
        700
      )

      // Open Thư viện -> next photo › -> Tiến độ tab
      await aimAndTrigger(page, DOCK.panelGallery, 900)
      await aimAndTrigger(page, panelPt(0.955, -0.11, 0.04), 600)
      await aimAndTrigger(page, panelPt(0.6, 0.47, 0.03), 800)

      // Open Mặt bằng -> Tầng 22 tab
      await aimAndTrigger(page, DOCK.panelFloorplan, 800)
      await aimAndTrigger(page, panelPt(0.51, 0.47, 0.03), 700)

      // Open Bản đồ (SVG 2K rasterization) & Hạ tầng
      await aimAndTrigger(page, DOCK.panelMap, 1000)
      await aimAndTrigger(page, DOCK.panelBlueprint, 1000)

      // Close panel with ✕ button
      await aimAndTrigger(page, panelPt(0.965, 0.575, 0.03), 500)

      await aimAndTrigger(page, DOCK.exitVr, 1000)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      // Room must still be c1-1 because the open Tổng quan panel blocked the hotspot click behind it
      await expect(page.locator('#vr-hotspots')).toHaveAttribute('aria-label', /Lối vào & Bếp/)
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-34: AR tabletop enters from / and /can-ho/1pn, controls spin/scale/panel, exits via Thoát AR', async ({
    browser,
  }) => {
    test.setTimeout(150_000)
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      // 1. Direct AR entry from /can-ho/1pn (before Reality's BuildingModel ever mounts -> exercises configureBuildingGltf)
      await waitForAppReady(page, '/can-ho/1pn')
      const glbReady = page.waitForResponse((r) => r.url().includes('/models/project.glb') && r.status() === 200, {
        timeout: 25_000,
      })
      await enterXr(page, 'ar')
      await glbReady
      expect(await isSessionActive(page)).toBe(true)
      // Give SwiftShader time to finish Meshopt decoding & first 633k-tri compile before sending controller clicks
      await page.waitForTimeout(3000)

      await aimAndTrigger(page, arCtrlPt(-0.24), 500) // Dừng xoay
      await aimAndTrigger(page, arCtrlPt(0), 500) // Tỉ lệ 1.4×
      await aimAndTrigger(page, arCtrlPt(0.24), 500) // Đặt lại
      await aimAndTrigger(page, DOCK.arPanelOverview, 800) // Open Tổng quan above twin towers
      await aimAndTrigger(page, panelPt(0.965, 0.575, 0.03, true), 500) // Close panel

      await aimAndTrigger(page, DOCK.exitAr, 1500)
      await expect.poll(() => isSessionActive(page), { timeout: 10_000 }).toBe(false)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })

      // 2. AR entry from / (Reality — verifies Reality lights hide when isAr and no crash)
      await waitForAppReady(page, '/')
      await enterXr(page, 'ar')
      expect(await isSessionActive(page)).toBe(true)
      await page.waitForTimeout(2000)
      expect(await getGlError(page)).toBe(0)
      await aimAndTrigger(page, DOCK.exitAr, 1500)
      await expect.poll(() => isSessionActive(page), { timeout: 10_000 }).toBe(false)
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })

  test('TC-35: Entering VR from Cinema Mode automatically re-enables hotspots for navigation', async ({ browser }) => {
    const { context, page, tracker } = await createQuestPage(browser)
    try {
      await waitForAppReady(page, '/can-ho/1pn')
      await openXrMenu(page)
      await page.getByRole('menuitem', { name: /Chế độ Rạp chiếu/ }).click()
      await expect(page.locator('#vr-hotspots')).toHaveCount(0)

      // Enter VR directly while still in Cinema Mode (showHotspots was false)
      await enterXr(page, 'vr')

      // Hotspot navigation must still work because setXrMode('vr') forces showHotspots: true
      const yawRad = (-10 * Math.PI) / 180
      const pitchRad = (-8 * Math.PI) / 180
      await aimAndTrigger(
        page,
        [Math.sin(yawRad) * Math.cos(pitchRad), Math.sin(pitchRad), -Math.cos(yawRad) * Math.cos(pitchRad)],
        1200
      )

      await aimAndTrigger(page, DOCK.exitVr, 1000)
      await expect.poll(() => isSessionActive(page), { timeout: 10_000 }).toBe(false)
      // Cinema Mode is still active after leaving VR, so #vr-dock stays unmounted until Escape exits Cinema Mode
      await expect(page.getByRole('button', { name: 'Chế độ VR, AR và 360 độ' })).toBeVisible({ timeout: 10_000 })
      await page.keyboard.press('Escape')
      await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 10_000 })
      await expect(page.locator('#vr-hotspots')).toHaveAttribute('aria-label', /Phòng khách chính/)
      tracker.assertClean()
    } finally {
      await endSessionFallback(page)
      await context.close()
    }
  })
})
