import { useRef, useState } from 'react'
import { Crosshair, MapPin, Train } from 'lucide-react'
import { PanZoomImage, SpringModal, TabPills, cn, type PanZoomFocusTarget } from '@vr/ui-kit'

type LineFilter = 'all' | 'metro1' | 'dsqg' | 'dongnai'

interface StationPoint {
  id: string
  code: string
  name: string
  detail: string
  x: number
  y: number
  line: 'metro1' | 'dsqg'
  highlight?: boolean
}

const VB_W = 1200
const VB_H = 475

// Pixel-exact RDP-simplified centerlines traced directly from /blueprint/ha-tang.webp (4096x1622 -> 1200x475)
const PATH_METRO_1 =
  'M 212,46 L 199,63 L 155.4,102.3 L 144.3,117.4 L 156.3,229.6 L 159.1,238.8 L 174,249.8 L 191,257.8 L 204.6,270.6 L 261.2,369.8 L 269.2,375 L 316.6,371 L 373.5,381.3 L 383,380.9 L 419.5,369.9 L 447,368.9 L 465,372 L 483.6,368.1 L 530.4,368.1 L 571.6,362.8 L 587.6,368.1 L 616.7,368 L 655.1,371.7 L 664.5,371.7 L 689.3,365 L 745.4,377.1 L 754.5,377.1 L 809.5,362.9 L 875.4,356.3 L 984.5,321.3 L 1018.5,304.7 L 1045.5,295.2 L 1054.8,295.4 L 1081.9,322.5 L 1086,330.7 L 1091,374 L 1118,359'

const PATH_DSQG =
  'M 50.6,30 L 86.7,40 L 95.6,40.4 L 105,38.4 L 137.2,19.1 L 146.5,17.9 L 174.8,21.2 L 183.6,24.6 L 189.1,32.6 L 217.6,52.5 L 243.1,61.3 L 267.5,76.3 L 275,82.4 L 310.6,127.1 L 396.7,296.4 L 448.2,345.6 L 459.2,361.5'

const PATH_DSQG_SOUTH =
  'M 873.9,360.3 L 862.1,372.1 L 860,379.6 L 863.6,448.4 L 862,468'

const PATH_DSQG_EAST =
  'M 1086.2,304.7 L 1086.8,294.6 L 1081.6,283.5 L 1083.5,277.3 L 1092.6,263.5 L 1118.8,211.9 L 1124.3,205.5 L 1139.3,198.2 L 1172.6,193.7 L 1180.9,193.2 L 1190,200'

const PATH_DONG_NAI_TOP =
  'M 1104,20 L 1098.7,28.3 L 1124.6,62.4 L 1129.9,78.4 L 1123.7,188.4 L 1117.9,204.3 L 1112.5,210.8 L 1093,227.6 L 1070.5,239.9 L 1059.5,252.9 L 1048.4,275.9 L 1049.2,284.6 L 1052.9,291.3'

const PATH_DONG_NAI_BOT =
  'M 1091,382 L 1087.4,407.1 L 1089.7,441.2 L 1085.2,456.8'

const FENICA_PIN = { x: 674, y: 328 }
const GA_S11 = { x: 658, y: 372 }

const STATIONS: StationPoint[] = [
  { id: 's0', code: 'S0', name: 'Ga Bình Dương / Depot', detail: 'KM-2+900 • Thành phố Mới', x: 199, y: 63, line: 'metro1' },
  { id: 's1', code: 'S1', name: 'Ga S1', detail: 'KM0+800 • Metro số 1 Bình Dương', x: 146, y: 148, line: 'metro1' },
  { id: 's3', code: 'S3', name: 'Ga S3', detail: 'KM2+680 • KĐT Phú Mỹ', x: 170, y: 247, line: 'metro1' },
  { id: 's6', code: 'S6', name: 'Ga S6', detail: 'KM7+580 • Khu TOD Phú Lợi', x: 299, y: 372, line: 'metro1' },
  { id: 's8', code: 'S8', name: 'Ga S8', detail: 'KM11+260 • Giao cắt ĐSQG Dĩ An – Bàu Bàng', x: 444, y: 368, line: 'metro1' },
  { id: 's10', code: 'S10', name: 'Ga S10', detail: 'KM15+150 • Metro số 1 Bình Dương', x: 599, y: 368, line: 'metro1' },
  {
    id: 's11',
    code: 'S11',
    name: 'Ga An Phú (S11)',
    detail: 'KM16+630 • Cách Fenica chỉ 4 phút',
    x: 658,
    y: 372,
    line: 'metro1',
    highlight: true,
  },
  {
    id: 's12',
    code: 'S12',
    name: 'Ga S12',
    detail: 'KM18+650 • Cách Fenica chỉ 5 phút',
    x: 738,
    y: 376,
    line: 'metro1',
    highlight: true,
  },
  { id: 's13', code: 'S13', name: 'Ga Tân Bình (S13)', detail: 'KM19+875 • KĐT mới Tân Bình', x: 785, y: 369, line: 'metro1' },
  { id: 's15', code: 'S15', name: 'Ga Nghĩa Sơn (S15)', detail: 'KM24+000 • Khu vực Dĩ An', x: 949, y: 333, line: 'metro1' },
  { id: 's17', code: 'S17', name: 'Ga S17', detail: 'KM27+370 • Tuyến Metro Suối Tiên - SB Long Thành', x: 1065, y: 305, line: 'metro1' },
  { id: 'suoitien', code: 'ST', name: 'Ga BX Suối Tiên / Depot Long Bình', detail: 'Kết nối trực tiếp Metro số 1 TP.HCM', x: 1091, y: 374, line: 'metro1' },
  { id: 'tvh', code: 'TVH', name: 'Ga Tân Vĩnh Hiệp', detail: 'Tuyến ĐSQG Dĩ An – Bàu Bàng', x: 345, y: 195, line: 'dsqg' },
  { id: 'bc', code: 'BC', name: 'Ga Bình Chuẩn', detail: 'Tuyến ĐSQG Dĩ An – Bàu Bàng', x: 417, y: 315, line: 'dsqg' },
]

const LINE_TABS: { id: LineFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả tuyến' },
  { id: 'metro1', label: 'Metro số 1 (Đỏ)' },
  { id: 'dsqg', label: 'ĐSQG Dĩ An – Bàu Bàng' },
  { id: 'dongnai', label: 'Tuyến Metro Suối Tiên - SB Long Thành' },
]

const HIGHLIGHTS = [
  { icon: MapPin, label: 'Dự án Fenica', value: 'Tâm điểm TOD' },
  { icon: Train, label: 'Ga An Phú (S11)', value: '4 phút' },
  { icon: Train, label: 'Ga S12 • Metro số 1', value: '5 phút' },
  { icon: Train, label: 'Quy mô tuyến', value: 'TP. Mới – Suối Tiên' },
]

export default function InfrastructureModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [filter, setFilter] = useState<LineFilter>('all')
  const [activeStation, setActiveStation] = useState<string | null>('s11')
  const [focusTarget, setFocusTarget] = useState<PanZoomFocusTarget | null>(null)
  const nonceRef = useRef(0)

  const focusFenica = () => {
    setFilter('metro1')
    setActiveStation('s11')
    setFocusTarget({ xPct: (FENICA_PIN.x / VB_W) * 100, yPct: 72, scale: 2.35, nonce: ++nonceRef.current })
  }

  const focusStation = (s: StationPoint) => {
    setActiveStation(s.id)
    setFocusTarget({ xPct: (s.x / VB_W) * 100, yPct: (s.y / VB_H) * 100, scale: 2.15, nonce: ++nonceRef.current })
  }

  const showMetro = filter === 'all' || filter === 'metro1'
  const showDsqg = filter === 'all' || filter === 'dsqg'
  const showDongNai = filter === 'all' || filter === 'dongnai'
  const selectedStation = activeStation ? STATIONS.find((s) => s.id === activeStation) ?? null : null

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Hạ tầng & Quy hoạch Metro số 1"
      subtitle="Kéo để di chuyển • Cuộn chuột hoặc chụm 2 ngón để phóng to • Chọn nhà ga để xem chi tiết"
      maxWidth="max-w-[95vw]"
    >
      <div className="flex flex-col gap-3">
        {/* Filter bar + Quick locate */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabPills
            ariaLabel="Lọc tuyến đường sắt hạ tầng"
            options={LINE_TABS}
            value={filter}
            onChange={setFilter}
          />
          <button
            type="button"
            onClick={focusFenica}
            className="interactive-pill btn-shimmer inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gold-300/60 bg-gold-500/18 px-3.5 py-1.5 text-[11px] font-bold text-gold-300 shadow hover:bg-gold-500 hover:text-navy-950"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Định vị Fenica – Ga An Phú (S11)</span>
          </button>
        </div>

        {/* Interactive blueprint with pixel-locked animated SVG overlay */}
        <div className="relative h-[46dvh] min-h-[240px] w-full overflow-hidden rounded-2xl border border-white/12 bg-navy-950 sm:h-[56dvh] 2xl:h-[62dvh]">
          <PanZoomImage
            src="/blueprint/ha-tang.webp"
            alt="Bình đồ tổng thể tuyến đường sắt đô thị số 1 tỉnh Bình Dương — Thành phố Mới - Suối Tiên"
            minScale={0.7}
            maxScale={5}
            focusTarget={focusTarget}
            imgClassName="max-h-[44dvh] sm:max-h-[54dvh] 2xl:max-h-[60dvh]"
          >
            {/* Subtle animated SVG overlay locked 1:1 to image dimensions */}
            <svg
              viewBox={`0 0 ${VB_W} ${VB_H}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <filter id="glow-red" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="glow-gold" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Soft dim veil when isolating a single line */}
              {filter !== 'all' && <rect x="0" y="0" width={VB_W} height={VB_H} fill="rgba(4,9,16,0.34)" />}

              {/* Magenta: Tuyến ĐSQG Dĩ An – Bàu Bàng */}
              <g style={{ opacity: showDsqg ? 1 : 0.12, transition: 'opacity 300ms ease' }}>
                <path
                  d={`${PATH_DSQG} ${PATH_DSQG_SOUTH} ${PATH_DSQG_EAST}`}
                  fill="none"
                  stroke="#e879f9"
                  strokeWidth={filter === 'dsqg' ? 4.5 : 2.8}
                  strokeOpacity={0.35}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={`${PATH_DSQG} ${PATH_DSQG_SOUTH} ${PATH_DSQG_EAST}`}
                  fill="none"
                  stroke="#f5d0fe"
                  strokeWidth={filter === 'dsqg' ? 2.2 : 1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="18 42"
                  className="animate-metro-flow-slow"
                  filter="url(#glow-red)"
                />
              </g>

              {/* Blue: Metro số 1 kéo dài Đồng Nai */}
              <g style={{ opacity: showDongNai ? 1 : 0.12, transition: 'opacity 300ms ease' }}>
                <path
                  d={`${PATH_DONG_NAI_TOP} ${PATH_DONG_NAI_BOT}`}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={filter === 'dongnai' ? 4.5 : 2.8}
                  strokeOpacity={0.38}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={`${PATH_DONG_NAI_TOP} ${PATH_DONG_NAI_BOT}`}
                  fill="none"
                  stroke="#e0f2fe"
                  strokeWidth={filter === 'dongnai' ? 2.2 : 1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="18 42"
                  className="animate-metro-flow"
                  filter="url(#glow-red)"
                />
              </g>

              {/* Red: Metro số 1 Bình Dương (Thành phố Mới – Suối Tiên) */}
              <g style={{ opacity: showMetro ? 1 : 0.16, transition: 'opacity 300ms ease' }}>
                <path
                  d={PATH_METRO_1}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth={filter === 'metro1' ? 5.2 : 3.2}
                  strokeOpacity={0.42}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#glow-red)"
                />
                <path
                  d={PATH_METRO_1}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth={filter === 'metro1' ? 2.4 : 1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="22 38"
                  className="animate-metro-flow"
                  filter="url(#glow-red)"
                />
              </g>

              {/* Luminous connector beam between Fenica pin & Ga S11 An Phú */}
              <line
                x1={FENICA_PIN.x}
                y1={FENICA_PIN.y + 18}
                x2={GA_S11.x}
                y2={GA_S11.y}
                stroke="#f7e1a0"
                strokeWidth="2.2"
                strokeDasharray="4 4"
                className="animate-metro-flow"
                filter="url(#glow-gold)"
              />
            </svg>

            {/* FENICA radar sonar beacon (DOM for crisp circular scaling) */}
            <div
              aria-hidden="true"
              style={{
                left: `${(FENICA_PIN.x / VB_W) * 100}%`,
                top: `${(FENICA_PIN.y / VB_H) * 100}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            >
              <span className="animate-vr-ripple absolute -inset-5 rounded-full border-2 border-gold-300/85 bg-gold-300/15" />
              <span className="animate-vr-ripple-delay absolute -inset-5 rounded-full border border-[#fff3c4]/70" />
              <span className="absolute -inset-2 rounded-full bg-gold-300/30 blur-md" />
            </div>

            {/* Interactive station beacons */}
            {STATIONS.map((s) => {
              const visible =
                filter === 'all' ||
                (filter === 'metro1' && s.line === 'metro1') ||
                (filter === 'dsqg' && (s.line === 'dsqg' || s.id === 's8' || s.id === 's11')) ||
                (filter === 'dongnai' && (s.id === 's17' || s.id === 'suoitien'))
              if (!visible) return null
              const isActive = activeStation === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'touch') setActiveStation(s.id)
                  }}
                  onFocus={() => setActiveStation(s.id)}
                  onClick={(e) => {
                    e.stopPropagation()
                    focusStation(s)
                  }}
                  aria-label={`${s.name} — ${s.detail}`}
                  style={{
                    left: `${(s.x / VB_W) * 100}%`,
                    top: `${(s.y / VB_H) * 100}%`,
                  }}
                  className={cn(
                    'group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full transition-transform duration-200',
                    isActive ? 'z-30 scale-125' : s.highlight ? 'z-20' : 'z-10 hover:scale-125'
                  )}
                >
                  <span
                    className={cn(
                      'relative flex items-center justify-center rounded-full border shadow-lg',
                      s.highlight
                        ? 'h-3 w-3 border-[#fff3c4] bg-gold-400 shadow-[0_0_16px_rgba(247,225,160,0.95)]'
                        : s.line === 'dsqg'
                          ? 'h-2.5 w-2.5 border-white bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.8)]'
                          : 'h-2.5 w-2.5 border-white bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.8)]'
                    )}
                  >
                    {(s.highlight || isActive) && (
                      <span className="animate-vr-ripple absolute -inset-1.5 rounded-full border border-gold-300" />
                    )}
                  </span>
                </button>
              )
            })}
          </PanZoomImage>

          {/* Fixed-size, crisp, never-clipped floating station info card (outside zoomed plane) */}
          {selectedStation && (
            <div className="glass-surface-gold pointer-events-auto absolute bottom-3 left-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2.5 rounded-2xl px-3.5 py-2 shadow-2xl sm:max-w-sm">
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-black',
                  selectedStation.highlight
                    ? 'bg-gold-500 text-navy-950'
                    : selectedStation.line === 'dsqg'
                      ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-300/40'
                      : 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40'
                )}
              >
                {selectedStation.code}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-gold-300">{selectedStation.name}</div>
                <div className="truncate text-[10px] text-slate-200">{selectedStation.detail}</div>
              </div>
            </div>
          )}
        </div>

        {/* Compact TOD highlights strip */}
        <div className="custom-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap">
          {HIGHLIGHTS.map(({ icon: Icon, label, value }) => (
            <div
              key={label}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-[#060d16]/75 px-3 py-1 text-[11px]"
            >
              <Icon className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
              <span className="text-slate-300">{label}:</span>
              <span className="font-bold text-white">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </SpringModal>
  )
}
