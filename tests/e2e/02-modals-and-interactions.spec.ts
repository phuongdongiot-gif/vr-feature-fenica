import { expect, test } from '@playwright/test'
import { attachErrorListeners, closeModal, openDesktopModal, waitForAppReady } from './helpers'

test.describe('All Modals & Core Interactions', () => {
  test('TC-07: OverviewModal renders project summary and closes via button', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Tổng quan')
    await expect(dialog).toContainText('Tổng quan dự án Fenica')
    await expect(dialog).toContainText('Tổng số căn hộ')
    await expect(dialog).toContainText('5.537')

    await dialog.locator('[aria-label="Đóng hộp thoại"]').click()
    await expect(page.locator('[role="dialog"]')).toHaveCount(0)
    tracker.assertClean()
  })

  test('TC-08: FloorPlanModal tabs, ZoomControls, unit hover highlight & selection', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Mặt bằng')
    await expect(dialog.locator('[aria-label="Phóng to"]')).toBeVisible()
    await expect(dialog.locator('[aria-label="Thu nhỏ"]')).toBeVisible()
    await expect(dialog.locator('[aria-label="Đặt lại góc nhìn"]')).toBeVisible()

    // Hover A-01 unit rect -> gold tooltip appears
    const rectA01 = dialog.locator('button[aria-label*="Chọn căn hộ A-01"]')
    await expect(rectA01).toBeVisible()
    await rectA01.hover()
    await expect(dialog.getByText(/A-01\s*•\s*[\d.,]+\s*m²/)).toBeVisible()

    // Click A-02 chip -> detail heading updates
    await dialog.getByRole('button', { name: 'A-02', exact: true }).click()
    await expect(dialog.getByRole('heading', { name: 'Căn A-02' })).toBeVisible()

    // Switch floor tab
    const tabs = dialog.locator('[role="tab"]')
    if ((await tabs.count()) > 1) {
      await tabs.nth(1).click()
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
    }

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-09: UtilitiesModal floor toggle and ZoomControls', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Tiện ích')
    await expect(dialog).toContainText('Mặt bằng tiện ích nội khu')
    await expect(dialog.locator('[aria-label="Phóng to"]')).toBeVisible()

    const tab2 = dialog.getByRole('tab', { name: /Tiện ích Tầng 2/i })
    await tab2.click()
    await expect(tab2).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.locator('img[alt*="tầng 2"]')).toBeVisible()

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-10: GalleryModal Coverflow3D, Grid toggle, Lightbox Escape & category tabs', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Thư viện')
    await expect(dialog.getByText('01 / 08', { exact: true })).toBeVisible()

    // Next slide
    await dialog.locator('[aria-label="Ảnh tiếp theo"]').click()
    await expect(dialog.getByText('02 / 08', { exact: true })).toBeVisible()

    // Switch to Grid view
    await dialog.getByRole('button', { name: 'Lưới ảnh' }).click()
    await expect(dialog.getByRole('button', { name: 'Lưới ảnh' })).toHaveAttribute('aria-pressed', 'true')

    // Open Lightbox from first grid item
    await dialog.locator('button.interactive-card').first().click()
    const lightbox = page.locator('[aria-label="Đóng ảnh toàn màn hình"]')
    await expect(lightbox).toBeVisible()

    // Escape closes ONLY lightbox, keeping outer GalleryModal open
    await page.keyboard.press('Escape')
    await expect(lightbox).toHaveCount(0)
    await expect(dialog).toBeVisible()

    // Switch category tab
    await dialog.getByRole('tab', { name: /Tiện ích/i }).click()
    await expect(dialog.getByRole('tab', { name: /Tiện ích/i })).toHaveAttribute('aria-selected', 'true')

    // Switch to new Tiến độ tab (14 Dec 2026 photos)
    const tienDoTab = dialog.getByRole('tab', { name: /Tiến độ/i })
    await tienDoTab.click()
    await expect(tienDoTab).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.locator('button.interactive-card')).toHaveCount(14)

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-11: VideoModal YouTube facade, category filter, navigation & iframe mount on click', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Video')
    await expect(dialog).toContainText('Thư viện Video YouTube')
    await expect(dialog.locator('iframe')).toHaveCount(0)

    await dialog.locator('[aria-label="Video tiếp theo"]').click()
    await expect(dialog.getByText('02 / 09')).toBeVisible()

    // Filter category
    await dialog.getByRole('tab', { name: /Tiến độ/i }).click()
    await expect(dialog.getByRole('tab', { name: /Tiến độ/i })).toHaveAttribute('aria-selected', 'true')

    // Click play mounts iframe
    await dialog.locator('button[aria-label^="Phát video:"]').click()
    await expect(dialog.locator('iframe[src*="youtube.com/embed"]')).toBeVisible()

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-12: MapModal inline SVG, single-row pills at 1280px, layer filter, arc & MapLibre tab', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Bản đồ')
    const svg = dialog.locator('#map-animation-svg')
    await expect(svg).toBeVisible({ timeout: 15_000 })
    const svgBox = await svg.boundingBox()
    expect(svgBox!.width).toBeGreaterThan(300)
    expect(svgBox!.height).toBeGreaterThan(300)

    // Single-row pills + layer filter at 1280x800 (measured atomically so SpringModal enter slide doesn't skew y)
    const rowMetrics = await dialog.evaluate((el) => {
      const vincom = Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.replace(/\s+/g, ' ').trim() === 'Vincom Plaza: 8 phút'
      )
      const filter = el.querySelector('[aria-label="Lọc lớp hiển thị sơ đồ"]')
      if (!vincom || !filter) return null
      const v = vincom.getBoundingClientRect()
      const f = filter.getBoundingClientRect()
      return { vRight: v.right, fLeft: f.left, dy: Math.abs(v.top - f.top) }
    })
    expect(rowMetrics).not.toBeNull()
    expect(rowMetrics!.vRight).toBeLessThanOrEqual(rowMetrics!.fLeft + 1)
    expect(rowMetrics!.dy).toBeLessThan(6)

    // Layer filter beacon counts: 11 -> 4 -> 11
    const filter = dialog.locator('[aria-label="Lọc lớp hiển thị sơ đồ"]')
    const beacons = dialog.locator('button[aria-label*="—"][aria-label*="phút"]')
    await expect(beacons).toHaveCount(11)
    await filter.getByRole('button', { name: 'Ga Metro' }).click()
    await expect(beacons).toHaveCount(4)
    await filter.getByRole('button', { name: 'Tất cả' }).click()
    await expect(beacons).toHaveCount(11)

    // Select Ga S12 -> glowing arc + bottom-left card, no duplicate zoomed tooltip
    await dialog.getByRole('button', { name: /^Ga S12:.*5 phút$/i }).click()
    await expect(dialog.locator('path.animate-loc-arc-draw').first()).toBeAttached()
    await expect(dialog.getByText('Ga S12 • Metro số 1')).toBeVisible()
    await expect(dialog.getByText('Ga S12 • 5 phút')).toHaveCount(0)

    // ZoomControls visible
    await expect(dialog.locator('[aria-label="Phóng to"]')).toBeVisible()
    await expect(dialog.locator('[aria-label="Thu nhỏ"]')).toBeVisible()
    await expect(dialog.locator('[aria-label="Định vị Fenica và Ga An Phú"]')).toBeVisible()
    await expect(dialog.locator('[aria-label="Đặt lại góc nhìn"]')).toBeVisible()

    // Switch to interactive MapLibre tab
    await dialog.getByRole('tab', { name: 'Bản đồ tương tác' }).click()
    await expect(dialog.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15_000 })

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-13: BrochureModal PDF loads 34 pages, navigates, toggles spread & zooms', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Brochure')
    await expect(dialog.getByText('/ 34')).toBeVisible({ timeout: 20_000 })
    await expect(dialog.locator('canvas[aria-label="Trang brochure 1"]')).toBeVisible({ timeout: 20_000 })

    // Next page
    await dialog.locator('[aria-label="Trang sau"]').click()
    await expect(dialog.locator('input[aria-label="Số trang hiện tại"]')).toHaveValue('2')
    await expect(dialog.locator('canvas[aria-label="Trang brochure 2"]')).toBeVisible({ timeout: 15_000 })

    // 2-page spread toggle
    await dialog.getByRole('button', { name: '2 trang' }).click()
    await expect(dialog.locator('canvas[aria-label="Trang brochure 3"]')).toBeVisible({ timeout: 15_000 })
    await dialog.getByRole('button', { name: '1 trang' }).click()

    // Zoom in & reset
    await dialog.locator('[aria-label="Phóng to"]').click()
    await expect(dialog.getByRole('button', { name: '115%' })).toBeVisible()
    await dialog.getByRole('button', { name: '115%' }).click()
    await expect(dialog.getByRole('button', { name: '100%' })).toBeVisible()

    // Toggle thumbnails sidebar
    const thumbsBtn = dialog.locator('[aria-label="Ẩn/hiện danh sách trang thu nhỏ"]')
    await expect(thumbsBtn).toBeVisible()
    const before = await thumbsBtn.getAttribute('aria-pressed')
    await thumbsBtn.click()
    await expect(thumbsBtn).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true')

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-14: InfrastructureModal line filters, locate Fenica & station info card', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    await page.locator('#vr-dock').getByRole('button', { name: 'Hạ Tầng' }).click()
    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible({ timeout: 15_000 })
    await expect(dialog.getByText('Ga An Phú (S11)', { exact: true })).toBeVisible()

    await dialog.getByRole('tab', { name: 'Tuyến Metro Suối Tiên - SB Long Thành' }).click()
    await expect(dialog.locator('button[aria-label*="Ga S17"]')).toBeVisible()
    await dialog.locator('button[aria-label*="Ga S17"]').click()
    await expect(dialog.getByText('Ga S17', { exact: true })).toBeVisible()

    await dialog.getByRole('button', { name: /Định vị Fenica/i }).click()
    await expect(dialog.getByRole('tab', { name: 'Metro số 1 (Đỏ)' })).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.getByText('Ga An Phú (S11)', { exact: true })).toBeVisible()

    await closeModal(page)
    tracker.assertClean()
  })

  test('TC-15: NewsModal loads gracefully (articles or error fallback) with 0 local errors', async ({ page }) => {
    const tracker = attachErrorListeners(page)
    await waitForAppReady(page, '/')

    const dialog = await openDesktopModal(page, 'Tin tức')
    await expect(dialog).toContainText('Tin tức & Sự kiện')

    // Wait for either posts, empty state, or graceful error state
    await expect(
      dialog.getByText(/Hiển thị \d+ bài viết|Chưa có bài viết|Không thể kết nối/)
    ).toBeVisible({ timeout: 15_000 })

    await closeModal(page)
    tracker.assertClean()
  })
})
