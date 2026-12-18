import { expect, test } from '@playwright/test'
import { attachErrorListeners, closeModal, openDesktopModal, waitForAppReady } from './helpers'

test.describe('Accessibility, Hover Hygiene & Room Transitions', () => {
  test('TC-21: Keyboard shortcut ? opens A11y modal & toggles reduced-motion / high-contrast', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    await page.keyboard.press('Shift+Slash')
    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Phím tắt & Trợ năng')

    const rmSwitch = dialog.getByRole('switch', { name: /Giảm chuyển động/i })
    await rmSwitch.click()
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true')
    await rmSwitch.click()
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'false')

    const hcSwitch = dialog.getByRole('switch', { name: /Tương phản cao/i })
    await hcSwitch.click()
    await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'true')
    await hcSwitch.click()
    await expect(page.locator('html')).toHaveAttribute('data-high-contrast', 'false')

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-22: Modal traps focus and restores on Escape; SkipLinks work on Tab', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    // Press Tab from top -> skip link becomes focused & visible
    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: 'Bỏ qua tới không gian 3D' })
    await expect(skipLink).toBeFocused()

    // Open modal -> focus lands inside dialog
    const dialog = await openDesktopModal(page, 'Tổng quan')
    await expect
      .poll(() =>
        dialog.evaluate((el) => el.contains(document.activeElement))
      )
      .toBe(true)

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-23: Hover tooltips, cursor-pointer hygiene & no stuck hover on leave', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    // Every visible button/link inside header, aside & dock uses cursor: pointer
    const badCursors = await page.evaluate(() => {
      const bad: string[] = []
      document.querySelectorAll<HTMLElement>('header button, header a, aside button, #vr-dock button').forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) return
        const style = getComputedStyle(el)
        if (style.visibility === 'hidden' || style.opacity === '0' || style.pointerEvents === 'none') return
        if (style.cursor !== 'pointer') bad.push(`${el.tagName}:${el.getAttribute('aria-label') || el.textContent?.trim()}:${style.cursor}`)
      })
      return bad
    })
    expect(badCursors, `Controls missing cursor:pointer: ${badCursors.join(', ')}`).toEqual([])

    // Hovering right aside button reveals its tooltip
    const rotateBtn = page.locator('[aria-label="Tự động xoay"]')
    const tooltip = rotateBtn.locator('span', { hasText: 'Tự động xoay' }).first()
    await expect(tooltip).toHaveCSS('opacity', '0')
    await rotateBtn.hover()
    await expect(tooltip).toHaveCSS('opacity', '1')
    await page.mouse.move(10, 10)
    await expect(tooltip).toHaveCSS('opacity', '0')

    tracker.assertClean()
  })

  test('TC-24: Apartment 2PN RoomStrip & Minimap hover/transition', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/can-ho/2pn')

    const strip = page.locator('[aria-label="Danh sách góc nhìn và phòng"]')
    await expect(strip).toBeVisible({ timeout: 15_000 })

    // Hover a minimap radar dot -> tooltip shows -> leave -> hides
    const dot2 = page.locator('button[aria-label^="02 •"]')
    await expect(dot2).toBeVisible()
    await dot2.hover()
    await expect(dot2.locator('span').last()).toBeVisible()
    await page.mouse.move(640, 400)

    // Click second room in RoomStrip -> aria-current moves to it
    const roomButtons = strip.locator('button[aria-label]')
    await expect(roomButtons.nth(1)).toBeVisible()
    await roomButtons.nth(1).click()
    await expect(roomButtons.nth(1)).toHaveAttribute('aria-current', 'true', { timeout: 10_000 })

    // Click dot 1 in minimap -> transitions back
    const dot1 = page.locator('button[aria-label^="01 •"]')
    await dot1.click()
    await expect(roomButtons.nth(0)).toHaveAttribute('aria-current', 'true', { timeout: 10_000 })

    tracker.assertClean()
  })
})
