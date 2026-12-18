import { expect, test } from '@playwright/test'
import {
  assertFitsViewport,
  assertNoHorizontalOverflow,
  attachErrorListeners,
  closeModal,
  openDesktopModal,
  openMobileModal,
  waitForAppReady,
} from './helpers'

test.describe('Responsive Viewports & Performance Guards', () => {
  test('TC-16: Phone Portrait (375x667) — dock, submenu, modals & PDF fit cleanly', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await page.setViewportSize({ width: 375, height: 667 })
    await waitForAppReady(page, '/')

    await assertNoHorizontalOverflow(page, '375x667 home')
    await assertFitsViewport(page.locator('#vr-dock'), '#vr-dock')

    // Căn Hộ submenu does not clip off right edge
    await page.locator('#vr-dock').getByRole('button', { name: 'Căn Hộ' }).click()
    await assertFitsViewport(page.locator('[aria-label="Chọn loại căn hộ mẫu"]'), 'Căn Hộ submenu')
    await page.keyboard.press('Escape')

    // Hạ Tầng modal
    await page.locator('#vr-dock').getByRole('button', { name: 'Hạ Tầng' }).click()
    const infra = page.locator('[role="dialog"]')
    await expect(infra).toBeVisible({ timeout: 15_000 })
    await assertFitsViewport(infra, 'Hạ Tầng dialog')
    await assertNoHorizontalOverflow(page, '375x667 Hạ Tầng')
    await closeModal(page)

    // Thư viện modal — tablist stays 1 horizontal row
    const gallery = await openMobileModal(page, 'Thư viện')
    await assertFitsViewport(gallery, 'Thư viện dialog')
    const tablistBox = await gallery.locator('[role="tablist"]').boundingBox()
    expect(tablistBox!.height).toBeLessThan(56)
    await assertNoHorizontalOverflow(page, '375x667 Thư viện')
    await closeModal(page)

    // Brochure modal — PanelLeft & fullscreen hidden, PDF cover fits horizontally
    const brochure = await openMobileModal(page, 'Brochure')
    await assertFitsViewport(brochure, 'Brochure dialog')
    await expect(brochure.locator('[aria-label="Ẩn/hiện danh sách trang thu nhỏ"]')).toBeHidden()
    await expect(brochure.locator('[aria-label="Xem toàn màn hình"]')).toBeHidden()
    const canvas = brochure.locator('canvas[aria-label="Trang brochure 1"]')
    await expect(canvas).toBeVisible({ timeout: 20_000 })
    const cBox = await canvas.boundingBox()
    const dBox = await brochure.boundingBox()
    expect(cBox!.width).toBeLessThanOrEqual(dBox!.width)
    expect(cBox!.x + cBox!.width).toBeLessThanOrEqual(dBox!.x + dBox!.width)
    await assertNoHorizontalOverflow(page, '375x667 Brochure')
    await closeModal(page)

    // Mặt bằng modal
    const fp = await openMobileModal(page, 'Mặt bằng')
    await assertFitsViewport(fp, 'Mặt bằng dialog')
    await assertNoHorizontalOverflow(page, '375x667 Mặt bằng')
    await closeModal(page)

    // Bản đồ modal (SVG)
    const map = await openMobileModal(page, 'Bản đồ')
    await expect(map.locator('#map-animation-svg')).toBeVisible({ timeout: 15_000 })
    await assertFitsViewport(map, 'Bản đồ dialog')
    await assertNoHorizontalOverflow(page, '375x667 Bản đồ')
    await closeModal(page)

    tracker.assertClean()
  })

  test('TC-17: Phone Short Landscape (667x375) — dock, hidden ticker & scrollable mobile menu', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await page.setViewportSize({ width: 667, height: 375 })
    await waitForAppReady(page, '/')

    await assertNoHorizontalOverflow(page, '667x375')
    await assertFitsViewport(page.locator('#vr-dock'), '#vr-dock landscape')

    const hiddenEls = page.locator('.vr-hide-short-landscape')
    const count = await hiddenEls.count()
    for (let i = 0; i < count; i++) {
      await expect(hiddenEls.nth(i)).toBeHidden()
    }

    await page.locator('[aria-label="Mở menu"]').click()
    await assertFitsViewport(page.locator('[aria-label="Menu thông tin dự án"]'), 'mobile menu landscape')
    await page.keyboard.press('Escape')

    tracker.assertClean()
  })

  test('TC-18: Tablet (768x1024) — no overflow and dialogs fit', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await page.setViewportSize({ width: 768, height: 1024 })
    await waitForAppReady(page, '/')

    await assertNoHorizontalOverflow(page, '768x1024')
    await assertFitsViewport(page.locator('#vr-dock'), '#vr-dock tablet')

    const dialog = await openMobileModal(page, 'Tổng quan')
    await assertFitsViewport(dialog, 'Tổng quan tablet')
    await closeModal(page)

    tracker.assertClean()
  })

  test('TC-19: TV 2K (2560x1440) & 4K (3840x2160) — root font scaling & wide modal', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await page.setViewportSize({ width: 2560, height: 1440 })
    await waitForAppReady(page, '/')

    const fs2k = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
    expect(fs2k).toBe('20px')
    await assertNoHorizontalOverflow(page, '2560x1440')

    await page.setViewportSize({ width: 3840, height: 2160 })
    const fs4k = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
    expect(fs4k).toBe('25px')
    await assertNoHorizontalOverflow(page, '3840x2160')

    const dialog = await openDesktopModal(page, 'Thư viện')
    await page.waitForTimeout(350) // allow spring enter scale to settle
    const box = await assertFitsViewport(dialog, 'Thư viện 4K')
    expect(box.width).toBeGreaterThanOrEqual(3840 * 0.85)
    await closeModal(page)

    tracker.assertClean()
  })

  test('TC-20: Performance — lazy audio & lazy MapLibre split verified via network log', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')
    await page.waitForTimeout(800)

    // No MP3 downloaded while muted
    expect(tracker.allRequests.filter((r) => /bgm-(main|jazz)\.mp3/.test(r.url))).toHaveLength(0)

    // Open MapModal (default SVG tab) — no MapLibre CSS from :4176 yet
    const dialog = await openDesktopModal(page, 'Bản đồ')
    await expect(dialog.locator('#map-animation-svg')).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(400)
    expect(tracker.allRequests.filter((r) => /:4176\/static\/css\/async\/.+\.css/.test(r.url))).toHaveLength(0)

    // Switch to Bản đồ tương tác — now MapLibre CSS loads lazily
    await dialog.getByRole('tab', { name: 'Bản đồ tương tác' }).click()
    await expect(dialog.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15_000 })
    expect(
      tracker.allRequests.filter((r) => /:4176\/static\/css\/async\/.+\.css/.test(r.url)).length
    ).toBeGreaterThanOrEqual(1)
    await closeModal(page)

    // Unmute triggers bgm-main.mp3
    await page.locator('[aria-label="Bật nhạc nền"]').click()
    await expect
      .poll(() => tracker.allRequests.some((r) => /bgm-main\.mp3/.test(r.url)))
      .toBe(true)
    await page.locator('[aria-label="Tắt nhạc nền"]').click()

    tracker.assertClean()
  })
})
