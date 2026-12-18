import { expect, test } from '@playwright/test'
import { attachErrorListeners, closeModal, waitForAppReady } from './helpers'

test.describe('Navigation, Modes & HUD Controls', () => {
  test('TC-01: Initial Reality load, clean header/dock chrome, aligned Compass & Mute', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    await expect(page.locator('#vr-viewport canvas')).toBeVisible()

    // BottomDock has exactly 4 primary controls (no VỊ TRÍ)
    const dock = page.locator('#vr-dock')
    await expect(dock.getByRole('button', { name: 'Hạ Tầng' })).toBeVisible()
    await expect(dock.getByRole('button', { name: 'Thực Tế' })).toBeVisible()
    await expect(dock.getByRole('button', { name: 'VIEW' })).toBeVisible()
    await expect(dock.getByRole('button', { name: 'Căn Hộ' })).toBeVisible()
    await expect(dock.getByRole('button', { name: /Vị Trí/i })).toHaveCount(0)

    // Header has no removed FENICA logo img or Tư vấn CTA
    const header = page.locator('header')
    await expect(header.locator('img[alt*="FENICA"]')).toHaveCount(0)
    await expect(header.getByRole('button', { name: /Tư vấn/i })).toHaveCount(0)

    // Compass & Mute buttons match 40x40 and share top alignment
    const compassBox = await page.locator('[aria-label="Đặt lại hướng nhìn mặc định"]').boundingBox()
    const muteBox = await page.locator('[aria-label="Bật nhạc nền"], [aria-label="Tắt nhạc nền"]').boundingBox()
    expect(compassBox).not.toBeNull()
    expect(muteBox).not.toBeNull()
    expect(Math.round(compassBox!.width)).toBe(40)
    expect(Math.round(compassBox!.height)).toBe(40)
    expect(Math.round(muteBox!.width)).toBe(40)
    expect(Math.round(muteBox!.height)).toBe(40)
    expect(Math.abs(compassBox!.y - muteBox!.y)).toBeLessThanOrEqual(1)

    // CompassTicker is visible in Reality mode on desktop
    await expect(page.getByText('TÂY', { exact: true }).first()).toBeVisible()

    tracker.assertClean()
  })

  test('TC-02: Reality elevation switcher (Toàn cảnh <-> View tầng 22)', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const btnOverview = page.getByRole('button', { name: 'Toàn cảnh', exact: true })
    const btnL22 = page.getByRole('button', { name: 'View tầng 22', exact: true })
    await expect(btnOverview).toHaveAttribute('aria-pressed', 'true')
    await expect(btnL22).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('[aria-label*="khối nhà 3D"]')).toBeVisible()

    await btnL22.click()
    await expect(btnL22).toHaveAttribute('aria-pressed', 'true')
    await expect(btnOverview).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('[aria-label*="khối nhà 3D"]')).toHaveCount(0)

    await btnOverview.click()
    await expect(btnOverview).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[aria-label*="khối nhà 3D"]')).toBeVisible()

    tracker.assertClean()
  })

  test('TC-03: Metro VIP station beacon is rendered and opens InfrastructureModal', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    await expect(page.locator('.metro-station-pill').first()).toBeAttached({ timeout: 15_000 })
    // Ga An Phú sits directly in the initial Reality camera frustum (Ga S12 is behind the camera)
    const gaBtn = page.locator('button[title*="Ga An Phú"]')
    await expect(gaBtn).toBeVisible({ timeout: 15_000 })

    await gaBtn.click()
    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Hạ tầng & Quy hoạch Metro số 1')
    await closeModal(page)

    tracker.assertClean()
  })

  test('TC-04: Mode switching (3D, 1PN+, 2PN, Thực Tế) updates URL, CompassTicker, RoomStrip & Minimap', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    // Switch to 3D
    await page.locator('#vr-dock').getByRole('button', { name: 'VIEW' }).click()
    await expect(page).toHaveURL(/\/3d$/)
    expect(page.url()).not.toContain('/#/')
    await expect(page.getByText('TÂY', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /5 góc nhìn VIEW/i })).toBeVisible({ timeout: 15_000 })

    // Switch to 1PN+
    await page.locator('#vr-dock').getByRole('button', { name: 'Căn Hộ' }).click()
    await page.getByRole('menuitem', { name: 'Căn hộ 1PN+' }).click()
    await expect(page).toHaveURL(/\/can-ho\/1pn$/)
    await expect(page.getByText('TÂY', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Sơ đồ căn 1PN+')).toBeVisible({ timeout: 15_000 })

    // Collapse & expand ApartmentMinimap
    await page.locator('[aria-label="Thu gọn sơ đồ"]').click()
    await expect(page.getByRole('button', { name: 'Sơ đồ 1PN+' })).toBeVisible()
    await page.getByRole('button', { name: 'Sơ đồ 1PN+' }).click()
    await expect(page.getByText('Sơ đồ căn 1PN+')).toBeVisible()

    // Switch to 2PN via RoomStrip toggle
    await page.locator('[aria-label="Chọn loại căn hộ"]').getByRole('button', { name: '2PN' }).click()
    await expect(page).toHaveURL(/\/can-ho\/2pn$/)
    await expect(page.getByText('Sơ đồ căn 2PN')).toBeVisible({ timeout: 15_000 })

    // Return to Thực Tế
    await page.locator('#vr-dock').getByRole('button', { name: 'Thực Tế' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('TÂY', { exact: true }).first()).toBeVisible()

    tracker.assertClean()
  })

  test('TC-05: Legacy HTML routes redirect cleanly without hash', async ({ page }) => {
    const tracker = attachErrorListeners(page)

    await waitForAppReady(page, '/vr-360.html')
    await expect(page).toHaveURL(/\/$/)

    await waitForAppReady(page, '/vr-360-virtual.html')
    await expect(page).toHaveURL(/\/3d$/)

    await waitForAppReady(page, '/vr-can-ho.html')
    await expect(page).toHaveURL(/\/can-ho\/1pn$/)

    await waitForAppReady(page, '/vi-tri')
    await expect(page).toHaveURL(/\/$/)
    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible({ timeout: 15_000 })
    await expect(dialog).toContainText('Vị trí & Bản đồ')
    await closeModal(page)

    tracker.assertClean()
  })

  test('TC-06: Right aside scene controls toggle state cleanly', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const rotateBtn = page.locator('[aria-label="Tự động xoay"]')
    const initialRotate = await rotateBtn.getAttribute('aria-pressed')
    await rotateBtn.click()
    await expect(rotateBtn).toHaveAttribute('aria-pressed', initialRotate === 'true' ? 'false' : 'true')
    await rotateBtn.click()
    await expect(rotateBtn).toHaveAttribute('aria-pressed', initialRotate || 'false')

    const hotspotBtn = page.locator('[aria-label="Ẩn điểm tương tác"], [aria-label="Hiện điểm tương tác"]')
    await hotspotBtn.click()
    await expect(page.locator('#vr-hotspots')).toHaveCount(0)
    await hotspotBtn.click()
    await expect(page.locator('#vr-hotspots')).toBeVisible()

    const modelBtn = page.locator('[aria-label="Ẩn khối nhà 3D"], [aria-label="Hiện khối nhà 3D"]')
    await expect(modelBtn).toHaveAttribute('aria-pressed', 'true')
    await modelBtn.click()
    await expect(modelBtn).toHaveAttribute('aria-pressed', 'false')
    await modelBtn.click()
    await expect(modelBtn).toHaveAttribute('aria-pressed', 'true')

    tracker.assertClean()
  })
})
