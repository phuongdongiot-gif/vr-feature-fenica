# Tài liệu Kỹ thuật & Hướng dẫn Sử dụng — Fenica VR 360° & Bản đồ 3D Mapbox

> Phiên bản cập nhật: **2026-12-19**
> Kho mã nguồn: `vr-feature-fenica` (Monorepo Module Federation 2.0 + R3F + Mapbox GL JS 3D + Blender 5.3)

---

## 1. Tổng quan Kiến trúc

| Phân hệ | Gói / Ứng dụng | Chức năng chính |
|---|---|---|
| **Shell Host** | `apps/shell` | Khung ứng dụng chính, điều hướng, `TopBar`, `BottomDock`, la bàn, âm thanh, tài nguyên 3D tĩnh (`/models/*`). |
| **Remote VR / AR / 3D** | `apps/remote-vr` | Tour 360° thực tế, tiện ích, căn hộ mẫu; `BuildingExplorer` cắt 22 tầng & Camera AR; `DetachedUnitModel` tách căn hộ bàn giao thô; `XrExperience` WebXR AR. |
| **Remote Catalog & Bản đồ 3D** | `apps/remote-catalog` | `FloorPlanModal` (Mặt bằng 2D, Tìm căn đa tầng, So sánh song song), `MapModal` (SVG & **Mapbox 3D**), `LegalDocsModal` (API `fenica.vn`), `GuideModal` (**Hướng dẫn trong app**). |
| **Data & Tọa độ** | `packages/data-fenica` | Dữ liệu 579 căn hộ (`floors.json`), ánh xạ 31 vị trí xoay/lật gương (`floor-catalog.ts`), tọa độ GPS Fenica, 14 tiện ích 3D, hành lang Metro & hàm tính góc nắng (`map-landmarks.ts`). |
| **Asset Pipeline (Blender)** | `packages/asset-pipeline` | `blender-generate-units.py` (6 mẫu căn hộ bàn giao thô) & `blender-generate-amenities.py` (8 mẫu mô hình 3D tiện ích xung quanh). |

---

## 2. Bản đồ 3D Mapbox (`Mapbox3DView.tsx`)

### 2.1. Tọa độ & Căn chỉnh lô đất Fenica
- **Vị trí dự án:** Đường Trần Quang Diệu, Phường Tân Đông Hiệp, TP.HCM.
- **Pin chính thức DXMD (`maps.app.goo.gl/ShWcuMTA8fTHxW6F6`):** `10.9472744° N, 106.7469037° E`.
- **Tâm lô đất hình chữ nhật mặc định trong `map-landmarks.ts`:**
  - `lng: 106.747752`, `lat: 10.946695` (kéo rộng sát mép Đông đường Trần Quang Diệu và phủ kín dải đất chữ nhật quanh mốc `10.946937266607076, 106.74800818901127`).
  - `bearingDeg: 156°` (xoay ngược 180° đối diện `-24°`, song song sát mép đường chéo phía Bắc).
  - `rawToMeters: 0.1` (tỉ lệ `~115m × 46.5m`, cao `~79.8m`, nổi bật đúng quy mô song tháp sát mặt tiền Trần Quang Diệu).
  - **Mô hình LOD riêng cho Mapbox (`project-map.glb`):** `36,767` tam giác / `8` draw call / `0` texture (`2.0 MB`, giảm `23×` số tam giác so với `project.glb` `842,526` tam giác) để lia/xoay/phóng mượt trên mọi thiết bị; chế độ xem tòa nhà 3D/cắt tầng vẫn giữ nguyên `project.glb` chi tiết cao.
- **Cân chỉnh trực tiếp (Fine Calibration):** Bấm nút **tâm ngắm** (`Crosshair`) ở thanh công cụ góc trên trái bản đồ để dịch chuyển Đông/Tây (`±150m`), Bắc/Nam (`±150m`), xoay góc tòa nhà (`±90°`) và tỉ lệ khối nhà (`70%–140%`). Giá trị tự động lưu trong `localStorage` (`fenica_mapbox_site_cal_v4`).

> **Lưu ý cấu hình Token Vercel (bắt buộc để tránh GitHub Secret Scanning):**
> Không ghi cứng token trong mã nguồn. Khai báo `PUBLIC_MAPBOX_TOKEN` trong `apps/remote-catalog/.env.local` (đã gitignore) khi chạy local và trong **Vercel → Project Settings → Environment Variables** khi deploy production (giới hạn Allowed URLs trong trang quản trị Mapbox).

### 2.2. Các tính năng tích hợp trên Bản đồ 3D
1. **3 Chế độ bản đồ nền:** `Vệ tinh 3D` (`standard-satellite`), `3D Tiêu chuẩn` (`standard`), `Bản đồ Tối` (`dark-v11` kèm khối nhà 3D extrusion).
2. **Xem hướng & tầm nhìn từng căn hộ:**
   - Chọn **Tầng** (`T3 → T22`), **Tháp** (`A / B`) và **Mã căn**.
   - Hiển thị **beacon vàng 3D + mũi tên hướng ban công** ngay đúng cao độ tầng trên mô hình tòa nhà, đồng thời vẽ **nón tầm nhìn (View Cone)** dài `2.2 km`.
   - Bấm **`Nhìn từ căn`** để bay góc camera trực diện từ ban công căn hộ hướng ra bên ngoài (tự động giới hạn pitch `≤ 60°` tránh cắt chân trời).
   - Tự động liệt kê các tiện ích nằm trong góc nhìn `±52°` trước mặt căn hộ + ghi chú ánh nắng theo hướng.
3. **8 mô hình 3D kiến trúc tiện ích xung quanh (14 điểm GPS thực tế):**
   - Dựng bằng **Blender 5.3** (`blender-generate-amenities.py`), xuất `.glb` nhẹ (`41 KB – 104 KB`/tệp) tại `apps/shell/public/models/amenities/`.
4. **Chỉ đường thực tế (Mapbox Directions API):**
   - Khi bấm bất kỳ tiện ích nào trong danh sách hoặc ghim trên bản đồ, hệ thống gọi `directions/v5/mapbox/driving` để vẽ **lộ trình đường ô tô thực tế**, kèm số **km** và **phút di chuyển** (tự động fallback sang đường nối thẳng nếu mất mạng).
5. **Mô phỏng giờ nắng thực tế (`06:00 → 19:00`):**
   - Tính góc phương vị và độ cao mặt trời theo vĩ độ TP.HCM (`10.947°N`), xoay trực tiếp nguồn sáng `DirectionalLight` 3D và chuyển đổi `lightPreset` của Mapbox (`dawn / day / dusk / night`).
6. **Vòng bán kính kết nối (`1 / 2 / 3 / 5 km`):** Bật/tắt trực tiếp để đánh giá cự ly di chuyển toàn vùng (nút **`Toàn vùng`**).
7. **Tour tiện ích tự động (`Tour tiện ích`):** Camera tự động bay lần lượt qua 7 điểm nổi bật (*Hố Lang → Ngã 6 An Phú → Ga An Phú S11 → Ga S12 → Vincom → AEON Mall → Làng ĐH QG*), mỗi điểm 4.5 giây.
8. **Công cụ đo khoảng cách (`Đo khoảng cách`):** Chấm 2 điểm bất kỳ trên bản đồ để đo khoảng cách đường chim bay (`m / km`) và thời gian di chuyển ước tính.
9. **Bật/Tắt nhanh từng lớp dữ liệu:** `3D` (mô hình tháp & tiện ích), `Metro` (hành lang tuyến Metro số 1), `Bán kính` (vòng 1–5km), `Nhãn` (tên địa điểm nổi).

---

## 3. Danh sách Mô hình 3D Blender

### 3.1. 8 Mô hình tiện ích xung quanh (`apps/shell/public/models/amenities/`)

| Tệp GLB | Địa điểm áp dụng | Đặc điểm kiến trúc |
|---|---|---|
| `metro-station.glb` | Ga An Phú (S11), Ga S12, Ga Suối Tiên | Mái vòm cong thép + giếng trời xanh ngọc, trụ Y, tàu EMU 3 toa, thang máy kính. |
| `eco-park.glb` | KDL Sinh thái Hố Lang | Địa hình đồi cỏ bậc thang, hồ xanh 2 sắc độ, cầu gỗ vòng cung, chòi lục giác mái ngói 2 tầng, rừng thông & cây tán tròn. |
| `shopping-mall.glb` | Vincom Plaza, AEON Mall Canary, Lotte Mart | Khối đế vát cạnh có lam đứng vàng champagne, sảnh atrium kính cong phát sáng, mái vòm giếng trời & biển hiệu. |
| `hospital.glb` | BVĐK An Phú, BV Columbia Asia | Tháp chữ thập bo cạnh, dải kính lam nhôm, mái đón cấp cứu đỏ nổi bật, chữ thập phát sáng 2 mặt & sân đỗ trực thăng `H`. |
| `university.glb` | Làng Đại học Quốc gia TP.HCM | Quảng trường trung tâm, hàng cột cổ điển, mái ngói đỏ giật cấp, tháp đồng hồ phát sáng & chóp nhọn mạ vàng. |
| `industrial-park.glb` | KCN VSIP 1, KCN Sóng Thần 2 | Nhà xưởng mái răng cưa gắn pin mặt trời, khối R&D kính vươn công-xôn & cổng chào vòm xanh hiện đại. |
| `golf-course.glb` | Sân Golf Sông Bé | Địa hình fairway 3 cấp độ, hồ nước, bẫy cát, cột cờ đỏ & nhà câu lạc bộ mái ngói resort. |
| `interchange-hub.glb` | Ngã 6 An Phú | Vòng xuyến đa làn với 6 trục đường tỏa nan quạt, đảo cảnh quan đài phun nước & tượng đài obelisk vàng. |

### 3.2. 6 Mô hình căn hộ bàn giao thô (`apps/shell/public/models/units/`)
- `unit-1pn.glb` (`43.09 m²`), `unit-1pn-plus.glb` (`49.46 m²`), `unit-1pn-goc.glb` (`50.48 m²`), `unit-2pn.glb` (`66.06 m²`), `unit-2pn-v2.glb` (`66.31 m²`), `unit-3pn.glb` (`98.89 m²` — Tầng 22 `B22.09`).
- Ánh xạ **xoay & lật gương 1:1** cho toàn bộ 31 vị trí căn trên mặt bằng tầng qua `getUnitPlanTransform(unitCode, floorIndex)`.
- Chạy lại generator bằng lệnh PowerShell:
  ```powershell
  & 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --factory-startup --background --python 'packages/asset-pipeline/blender-generate-amenities.py' -- --out-dir 'apps/shell/public/models/amenities'
  & 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --factory-startup --background --python 'packages/asset-pipeline/blender-generate-units.py' -- --out-dir 'apps/shell/public/models/units'
  ```

---

## 4. Chức năng Hướng dẫn Trong Ứng dụng (`GuideModal.tsx`)

- **Nơi mở:** Nút **`Hướng dẫn`** trên `TopBar` (Desktop & Mobile menu) hoặc nút biểu tượng **`?`** ngay trên thanh công cụ **Bản đồ 3D Mapbox**.
- **Nội dung:**
  - Tab **Hướng dẫn tính năng:** 5 mục chi tiết (*Bản đồ 3D Mapbox*, *Mô hình 3D & Tách căn*, *Mặt bằng / Tìm căn / So sánh*, *VR 360° / AR / Quick Look*, *Pháp lý trực tuyến*) kèm các bước cụ thể, mẹo dùng nhanh và nút mở thẳng tính năng đó.
  - Tab **Phím tắt & Thao tác:** Bảng tra cứu nhanh chuột, cảm ứng và bàn phím (`Space`, `H`, `M`, `?`, `Esc`).

---

## 5. Build, Kiểm thử & Triển khai Vercel

```powershell
# Kiểm tra TypeScript toàn monorepo
npx.cmd -y pnpm@10.34.10 typecheck

# Build đóng gói một thư mục dist/ duy nhất cho Vercel
npx.cmd -y pnpm@10.34.10 build:vercel

# Chạy E2E riêng cho Bản đồ & Mặt bằng
$env:E2E_BASE_URL='http://127.0.0.1:4199'; $env:E2E_NO_WEBSERVER='1'
npx.cmd playwright test tests/e2e/02-modals-and-interactions.spec.ts -g "TC-08|TC-12" --reporter=list
```

- **Tối ưu tốc độ tải:** `Mapbox3DView.tsx` được `React.lazy` tách chunk riêng (`mapbox-gl` + CSS chỉ tải khi người dùng bấm sang tab **`Bản đồ 3D (Mapbox)`**). Tương tự, `project.glb` chỉ tải khi người dùng đóng modal hoặc mở `BuildingExplorer`.
- **Không gian tĩnh `/models/*`:** Đã được loại trừ khỏi SPA rewrite trong `vercel.json` và gán đúng MIME `model/gltf-binary`.
