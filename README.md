# Fenica VR 360° — Hệ Sinh Thái Micro-Frontend (MF 2.0)

Monorepo **pnpm + Turborepo + Rsbuild + Module Federation 2.0** kết hợp **React 19 + TypeScript + Tailwind CSS v4** và hệ sinh thái **[pmnd.rs](https://pmnd.rs/)**.

## Cấu trúc Workspace
- **`apps/shell` (`:4173`)**: Host Shell — `BrowserRouter` (URL sạch), **1 `<Canvas>` WebGL duy nhất**, `TopBar`, `BottomDock`, `Compass`, `CompassTicker`, `AudioController`, `LoadingScreen`, dynamic MF 2.0 runtime registry đọc `/projects/{slug}/manifest.json` + `offlineRemotePlugin`.
- **`apps/remote-vr` (`:4174`)**: Remote 3D — expose `./Reality`, `./Virtual`, `./Apartment` theo hợp đồng `{ Scene, Overlay }` (31 phòng cubemap + 2 flycam + mô hình GLB + đường 3D uốn cong + minimap radar).
- **`apps/remote-location` (`:4175`)**: Remote Sơ đồ vị trí — expose `./Page` (SVG kết nối tương tác + PanZoom).
- **`apps/remote-catalog` (`:4176`)**: Remote Danh mục & Modal — expose `./ModalHost` (10 modal lazy-load, bao gồm MapLibre GL, Mặt bằng, Tiện ích, Thư viện, Video, Brochure, Tin tức, Tư vấn, Hạ Tầng).
- **`packages/*`**:
  - `@vr/contracts` — TypeScript interfaces dùng chung (`VrModeModule`, `ProjectManifest`, `CubemapRoom`...).
  - `@vr/state` — Zustand store + transient emitters (`compassListeners`, `pickerListeners`, `pinDomRegistry`).
  - `@vr/engine-3d` — `PanoramaEngine`, GLSL crossfade sRGB (`#include <colorspace_fragment>`), LRU texture cache, `CameraRig`, `HotspotProjector`, `DevHotspotPicker`.
  - `@vr/ui-kit` — Design tokens Tailwind v4, `SpringModal`, `PanZoomImage`, `RemoteErrorFallback`.
  - `@vr/mf-config` — Bảng `shared` singleton (`react`, `three`, `@react-three/fiber`, `zustand`...) + `offlineRemotePlugin`.
  - `@vr/data-fenica` — Dữ liệu dự án Fenica (scenes, 31 rooms, floors, pins, gallery manifest).
  - `@vr/asset-pipeline` — Script nén GLB (`gltf-transform`), WebP (`sharp`), audio/video (`ffmpeg`), font (`wawoff2`).
- **`projects/fenica/manifest.json`**: Cấu hình manifest động (URL remote, theme CSS variables, SEO, CDN base).

## Lệnh chạy
```bash
pnpm install             # Cài toàn bộ dependencies cho monorepo
pnpm dev                 # Chạy song song 4 app (4173..4176)
pnpm typecheck           # Kiểm tra TypeScript toàn workspace
pnpm build               # Build production (Turborepo cache)
pnpm preview             # Chạy song song 4 preview server (4173..4176)
pnpm optimize:assets     # Chạy lại pipeline tối ưu asset từ _legacy/ -> apps/shell/public/
```

## Tinh chỉnh Hotspot
Bấm biểu tượng **tâm ngắm (Crosshair)** ở thanh công cụ bên phải, click vào panorama để copy `{ id, targetRoomId, label, yaw, pitch }` và dán vào `packages/data-fenica/src/rooms.ts`.
