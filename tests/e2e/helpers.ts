import { expect, type Locator, type Page } from '@playwright/test'

export interface ErrorTracker {
  consoleErrors: string[]
  pageErrors: string[]
  failedLocalRequests: string[]
  allRequests: { url: string; status: number | null }[]
  assertClean: () => void
  reset: () => void
}

const LOCAL_HOST_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//

export function attachErrorListeners(page: Page): ErrorTracker {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const failedLocalRequests: string[] = []
  const allRequests: { url: string; status: number | null }[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // Ignore transient external third-party tile/API/YouTube errors in offline/CI environments
      if (/fenica\.vn|youtube\.com|arcgisonline\.com|cartocdn\.com|fonts\.g/i.test(text)) return
      consoleErrors.push(text)
    }
  })

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err))
  })

  page.on('request', (req) => {
    allRequests.push({ url: req.url(), status: null })
  })

  page.on('response', (res) => {
    const url = res.url()
    const status = res.status()
    const entry = [...allRequests].reverse().find((r) => r.url === url && r.status === null)
    if (entry) entry.status = status
    if (LOCAL_HOST_RE.test(url) && status >= 400) {
      failedLocalRequests.push(`${status} ${url}`)
    }
  })

  return {
    consoleErrors,
    pageErrors,
    failedLocalRequests,
    allRequests,
    assertClean() {
      expect(pageErrors, `Unexpected page errors:\n${pageErrors.join('\n')}`).toEqual([])
      expect(consoleErrors, `Unexpected console errors:\n${consoleErrors.join('\n')}`).toEqual([])
      expect(
        failedLocalRequests,
        `Unexpected failed local HTTP requests:\n${failedLocalRequests.join('\n')}`
      ).toEqual([])
    },
    reset() {
      consoleErrors.length = 0
      pageErrors.length = 0
      failedLocalRequests.length = 0
    },
  }
}

export async function waitForAppReady(page: Page, path = '/') {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#vr-dock')).toBeVisible({ timeout: 20_000 })
  // Wait for the loading screen veil to fade out / unmount (max 4.5s)
  const veil = page.locator('[aria-label="Đang tải trải nghiệm Fenica VR 360 độ"]')
  await veil.waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => {})
}

export async function assertNoHorizontalOverflow(page: Page, label = '') {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    scrollWidth,
    `Horizontal overflow${label ? ` (${label})` : ''}: scrollWidth=${scrollWidth} > innerWidth=${innerWidth}`
  ).toBeLessThanOrEqual(innerWidth + 1)
}

export async function assertFitsViewport(locator: Locator, label: string, tolerance = 2) {
  await expect(locator, `${label} should be visible`).toBeVisible()
  const box = await locator.boundingBox()
  expect(box, `${label} should have a bounding box`).not.toBeNull()
  const vp = locator.page().viewportSize()!
  expect(box!.x, `${label} left (${box!.x}) clipped`).toBeGreaterThanOrEqual(-tolerance)
  expect(box!.y, `${label} top (${box!.y}) clipped`).toBeGreaterThanOrEqual(-tolerance)
  expect(box!.x + box!.width, `${label} right (${box!.x + box!.width}) > ${vp.width}`).toBeLessThanOrEqual(
    vp.width + tolerance
  )
  expect(box!.y + box!.height, `${label} bottom (${box!.y + box!.height}) > ${vp.height}`).toBeLessThanOrEqual(
    vp.height + tolerance
  )
  return box!
}

export async function openDesktopModal(page: Page, label: string) {
  const nav = page.locator('[aria-label="Danh mục thông tin dự án"]')
  await nav.getByRole('button', { name: label, exact: true }).click()
  const dialog = page.locator('[role="dialog"]').last()
  await expect(dialog).toBeVisible({ timeout: 15_000 })
  return dialog
}

export async function openMobileModal(page: Page, label: string) {
  const toggle = page.locator('[aria-label="Mở menu"]')
  if (await toggle.isVisible()) {
    await toggle.click()
  }
  const menu = page.locator('[aria-label="Menu thông tin dự án"]')
  await menu.getByRole('menuitem', { name: label, exact: true }).click()
  const dialog = page.locator('[role="dialog"]').last()
  await expect(dialog).toBeVisible({ timeout: 15_000 })
  return dialog
}

export async function closeModal(page: Page) {
  await page.keyboard.press('Escape')
  await expect(page.locator('[role="dialog"]')).toHaveCount(0, { timeout: 8_000 })
}
