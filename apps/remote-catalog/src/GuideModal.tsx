import { useState } from 'react'
import {
  ArrowRight,
  Box,
  Compass,
  FileCheck2,
  Glasses,
  GitCompareArrows,
  Grid2x2,
  Keyboard,
  Layers,
  Map as MapIcon,
  MousePointerClick,
  Ruler,
  Sun,
} from 'lucide-react'
import { SpringModal, TabPills } from '@vr/ui-kit'
import { useAppStore, useShallow } from '@vr/state'

interface GuideSection {
  id: string
  badge: string
  title: string
  summary: string
  steps: string[]
  tips: string[]
  actionLabel: string
  icon: typeof Compass
  accent: string
  onAction: (ctx: {
    close: () => void
    openModal: (id: 'floorplan' | 'map' | 'legal' | 'overview' | 'utilities') => void
    openBuildingExplorer: (opts?: { floor?: number | null; detachUnit?: boolean; cameraAr?: boolean }) => void
  }) => void
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'mapbox-3d',
    badge: 'Mới • Mapbox 3D',
    title: 'Bản đồ 3D, hướng từng căn & tiện ích xung quanh',
    summary:
      'Khám phá tòa tháp Fenica đặt trên đúng lô đất đường Trần Quang Diệu cùng 8 mẫu mô hình 3D tiện ích thực tế (Metro, Hố Lang, Vincom, AEON, BV, ĐH QG, KCN, Sân golf).',
    steps: [
      'Mở menu “Bản đồ” → chọn tab “Bản đồ 3D (Mapbox)”.',
      'Ở bảng bên phải chọn “Hướng từng căn” → chọn Tầng, Tháp (A/B) và mã căn để xem nón tầm nhìn, góc la bàn, ghi chú nắng & tiện ích trước mặt.',
      'Bấm “Nhìn từ căn” để bay góc camera trực diện từ ban công căn hộ ra xung quanh.',
      'Dùng thanh giờ nắng (06:00–18:00) để mô phỏng ánh sáng ngày/hoàng hôn/đêm theo vĩ độ TP.HCM.',
      'Bật “Đo khoảng cách” để chấm 2 điểm bất kỳ trên bản đồ, hoặc bấm “Tour tiện ích” để tự động bay tham quan toàn bộ điểm nổi bật.',
      'Chuyển tab “Tiện ích 3D (14)” để bay tới từng địa điểm và vẽ đường đi thực tế (Mapbox Directions API).',
    ],
    tips: [
      'Có thể bật/tắt lớp “Vòng bán kính 1–5km”, “Tuyến Metro”, “Mô hình 3D” và “Nhãn tên” ngay thanh công cụ trên bản đồ.',
      'Dùng nút “Cân chỉnh lô đất” nếu ảnh vệ tinh ở khu vực khác nhau bị lệch nhẹ vài mét — thông số tự lưu trên trình duyệt.',
    ],
    actionLabel: 'Mở Bản đồ 3D Mapbox',
    icon: MapIcon,
    accent: 'text-teal-300 border-teal-400/40 bg-teal-500/10',
    onAction: ({ openModal }) => openModal('map'),
  },
  {
    id: 'building-3d',
    badge: 'Blender 3D',
    title: 'Mô hình 3D cắt tầng & tách căn hộ bàn giao thô',
    summary:
      'Cắt trực tiếp từng tầng từ T1 đến T22, xem lớp mặt bằng 2D đặt lên sàn 3D và tách riêng 1 trong 6 mẫu căn hộ bàn giao không nội thất đặt kế bên tòa nhà.',
    steps: [
      'Bấm biểu tượng kính VR góc trên phải → chọn “Mô hình 3D & Cắt tầng”.',
      'Chọn tầng ở thanh thang máy bên trái (T22 → T1) hoặc bật “Tách tầng” để bung toàn bộ 22 tầng.',
      'Chọn mã căn trên sàn 3D hoặc thẻ bên phải → bấm “Tách căn 3D” để đẩy mô hình căn hộ (đúng hướng xoay/lật gương mặt bằng) ra kế bên.',
      'Bấm “Soi sát căn” để phóng gần xem vách tường, cửa mở, logia, cửa kính và WC; bấm nút xoay để tự xoay 360°.',
    ],
    tips: [
      'Cả 6 mẫu (1PN, 1PN+, 1PN+ góc, 2PN, 2PN loại 2, 3PN tầng 22) đều đã khớp 1:1 theo bản vẽ mặt bằng chính thức của Fenica.',
      'Nhấn biểu tượng trái tim trên thẻ căn để lưu nhanh vào danh sách So sánh.',
    ],
    actionLabel: 'Mở Mô hình 3D & Tách căn',
    icon: Box,
    accent: 'text-gold-300 border-gold-400/40 bg-gold-500/10',
    onAction: ({ close, openBuildingExplorer }) => {
      close()
      openBuildingExplorer({ floor: 10, detachUnit: true })
    },
  },
  {
    id: 'search-compare',
    badge: 'Tra cứu thông minh',
    title: 'Mặt bằng tầng, Tìm căn đa tầng & So sánh song song',
    summary:
      'Xem mặt bằng 2D sắc nét từng tầng 1–22, tìm nhanh trên toàn bộ 579 căn hộ và lưu tối đa 6 căn để so sánh trực tiếp.',
    steps: [
      'Mở menu “Mặt bằng” → dùng các tab nhóm tầng hoặc chọn đúng số tầng muốn xem.',
      'Bấm “Tìm căn” → gõ mã căn hoặc loại căn (hỗ trợ cả gõ không dấu, không khoảng trắng như “2pn dong”, “b22.09”).',
      'Lọc nhanh theo Tháp A/B, loại phòng (1PN, 1PN+, 2PN, 3PN), khoảng tầng và trạng thái còn căn.',
      'Bấm biểu tượng trái tim trên nhiều căn để lưu vào tab “So sánh (N)” (tự động lưu lại trong trình duyệt).',
    ],
    tips: [
      'Từ mỗi cột trong bảng So sánh có thể bấm 1 chạm sang “Tách căn 3D” hoặc “VR 360°”.',
    ],
    actionLabel: 'Mở Mặt bằng & Tìm căn',
    icon: GitCompareArrows,
    accent: 'text-sky-300 border-sky-400/40 bg-sky-500/10',
    onAction: ({ openModal }) => openModal('floorplan'),
  },
  {
    id: 'vr-ar',
    badge: 'VR / AR / XR',
    title: 'Tham quan 360°, Camera AR & Apple AR Quick Look',
    summary:
      'Trải nghiệm thực tế ảo toàn cảnh 8K trên máy tính, điện thoại và kính thực tế ảo (Quest 3, Pico 4, Vision Pro), cùng AR đặt sa bàn ngay trên bàn làm việc.',
    steps: [
      'Dùng thanh điều hướng dưới cùng để chuyển nhanh giữa Thực tế 360°, Hạ tầng, View và Căn hộ mẫu (1PN+, 2PN).',
      'Trên iPhone (Safari): mở menu kính VR → chọn “Sa bàn AR 3D (Quick Look)” hoặc “Camera AR (cắt tầng trực tiếp)”.',
      'Trên kính VR/AR hoặc Chrome Android hỗ trợ WebXR: chọn “Vào kính VR” hoặc “Sa bàn AR 3D trên bàn”.',
    ],
    tips: [
      'Trong Sa bàn WebXR AR có 2 bảng điều khiển cánh nổi (cắt tầng, tách tầng, ánh sáng Ngày/Hoàng hôn/Đêm, ghim tiện ích và tách căn hộ 3D kế bên tòa nhà).',
    ],
    actionLabel: 'Mở Tổng quan dự án',
    icon: Glasses,
    accent: 'text-purple-300 border-purple-400/40 bg-purple-500/10',
    onAction: ({ openModal }) => openModal('overview'),
  },
  {
    id: 'legal-docs',
    badge: 'Pháp lý trực tuyến',
    title: 'Tài liệu pháp lý đồng bộ trực tiếp từ fenica.vn',
    summary:
      'Tải và tra cứu nhanh các văn bản, quyết định phê duyệt và hồ sơ pháp lý chính thức của dự án.',
    steps: [
      'Mở menu “Pháp lý” trên thanh đầu trang (hoặc mở đường dẫn /tai-lieu-phap-ly).',
      'Hệ thống tự lấy danh sách PDF mới nhất từ API của fenica.vn, hỗ trợ tìm kiếm và mở xem/tải về trực tiếp.',
    ],
    tips: [
      'Ngoài pháp lý, menu “Brochure” cung cấp trọn bộ 34 trang tài liệu tư vấn dự án có thể lật trang & phóng to.',
    ],
    actionLabel: 'Mở Tài liệu Pháp lý',
    icon: FileCheck2,
    accent: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/10',
    onAction: ({ openModal }) => openModal('legal'),
  },
]

const SHORTCUTS = [
  { key: 'Kéo chuột / Vuốt', desc: 'Xoay góc nhìn 360° hoặc nghiêng bản đồ 3D' },
  { key: 'Cuộn chuột / Chụm 2 ngón', desc: 'Phóng to / thu nhỏ cảnh hoặc mặt bằng' },
  { key: 'Space', desc: 'Bật / tắt tự động xoay cảnh 360°' },
  { key: 'H', desc: 'Ẩn / hiện điểm tương tác (hotspot)' },
  { key: 'M', desc: 'Bật / tắt nhạc nền' },
  { key: '?', desc: 'Mở bảng phím tắt & trợ năng' },
  { key: 'Esc', desc: 'Đóng hộp thoại hoặc thoát chế độ Rạp chiếu' },
]

export default function GuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'features' | 'shortcuts'>('features')
  const [activeId, setActiveId] = useState(GUIDE_SECTIONS[0].id)
  const { openModal, openBuildingExplorer } = useAppStore(
    useShallow((s) => ({
      openModal: s.openModal,
      openBuildingExplorer: s.openBuildingExplorer,
    }))
  )

  const current = GUIDE_SECTIONS.find((s) => s.id === activeId) ?? GUIDE_SECTIONS[0]
  const Icon = current.icon

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Hướng dẫn sử dụng Fenica VR & Bản đồ 3D"
      subtitle="Tổng hợp nhanh các thao tác trải nghiệm, bản đồ Mapbox 3D, cắt tầng & tách căn hộ"
      maxWidth="max-w-5xl"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabPills
            options={[
              { id: 'features', label: 'Hướng dẫn tính năng' },
              { id: 'shortcuts', label: 'Phím tắt & Thao tác' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <div className="hidden items-center gap-3 text-[11px] text-slate-300 sm:flex">
            <span className="inline-flex items-center gap-1">
              <MousePointerClick className="h-3.5 w-3.5 text-gold-400" /> Chạm chọn
            </span>
            <span className="inline-flex items-center gap-1">
              <Sun className="h-3.5 w-3.5 text-amber-300" /> Mô phỏng nắng
            </span>
            <span className="inline-flex items-center gap-1">
              <Ruler className="h-3.5 w-3.5 text-teal-300" /> Đo khoảng cách
            </span>
          </div>
        </div>

        {tab === 'features' ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[260px_1fr]">
            {/* Left navigation rail */}
            <nav aria-label="Danh mục hướng dẫn" className="flex flex-col gap-1.5">
              {GUIDE_SECTIONS.map((sec) => {
                const SIcon = sec.icon
                const active = sec.id === current.id
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveId(sec.id)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition active:scale-[0.98] ${
                      active
                        ? 'border-gold-400/60 bg-gold-500/15 text-white shadow'
                        : 'border-white/10 bg-navy-950/60 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <SIcon className={`h-4 w-4 shrink-0 ${active ? 'text-gold-300' : 'text-slate-400'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-extrabold">{sec.title.split(',')[0]}</div>
                      <div className="text-[10px] text-slate-400">{sec.badge}</div>
                    </div>
                  </button>
                )
              })}
            </nav>

            {/* Right detail pane */}
            <div className="custom-scrollbar flex max-h-[58dvh] flex-col gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-navy-950/75 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${current.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold tracking-wider text-gold-300 uppercase">
                      {current.badge}
                    </span>
                    <h3 className="text-base font-black text-white">{current.title}</h3>
                  </div>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">{current.summary}</p>

              <div className="flex flex-col gap-1.5">
                <div className="text-[10px] font-bold tracking-wider text-gold-300 uppercase">
                  Các bước thực hiện
                </div>
                <ol className="flex flex-col gap-1.5">
                  {current.steps.map((step, i) => (
                    <li
                      key={step}
                      className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-xs text-slate-100"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-500/20 font-mono text-[10px] font-black text-gold-300">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-teal-400/25 bg-teal-500/10 p-3">
                <div className="mb-1 text-[10px] font-bold tracking-wider text-teal-300 uppercase">
                  Mẹo sử dụng nhanh
                </div>
                <ul className="flex flex-col gap-1 text-xs text-teal-50/90">
                  {current.tips.map((tip) => (
                    <li key={tip}>• {tip}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-400">
                  Mẹo: Bạn có thể mở lại hướng dẫn bất cứ lúc nào từ nút <strong className="text-gold-300">Hướng dẫn</strong> ở thanh menu trên.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    current.onAction({
                      close: onClose,
                      openModal: (id) => openModal(id),
                      openBuildingExplorer,
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 px-3.5 py-2 text-xs font-extrabold text-navy-950 transition hover:brightness-110 active:scale-95"
                >
                  <span>{current.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-white/10 bg-navy-950/75 p-4 sm:grid-cols-2">
            {SHORTCUTS.map((sc) => (
              <div
                key={sc.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5"
              >
                <span className="flex items-center gap-2 text-xs text-slate-200">
                  <Keyboard className="h-3.5 w-3.5 shrink-0 text-gold-400" />
                  {sc.desc}
                </span>
                <kbd className="shrink-0 rounded-lg border border-gold-400/40 bg-navy-900 px-2 py-1 font-mono text-[10px] font-bold text-gold-300">
                  {sc.key}
                </kbd>
              </div>
            ))}
            <div className="flex items-center gap-2 rounded-xl border border-teal-400/25 bg-teal-500/10 px-3 py-2.5 text-xs text-teal-100 sm:col-span-2">
              <Layers className="h-4 w-4 shrink-0 text-teal-300" />
              <span>
                Tài liệu kỹ thuật đầy đủ nằm tại <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-gold-200">docs/FENICA_MAPBOX_3D_GUIDE.md</code> trong mã nguồn dự án.
              </span>
            </div>
          </div>
        )}
      </div>
    </SpringModal>
  )
}
