import { useEffect, useMemo, useRef, useState } from 'react'
import { animated, useSpring } from '@react-spring/web'
import {
  Building2,
  Factory,
  GraduationCap,
  MapPin,
  Plane,
  ShoppingBag,
  Train,
  Trees,
} from 'lucide-react'
import { ZoomControls, cn, useGesture } from '@vr/ui-kit'

export const LOC_VB_W = 678.75
export const LOC_VB_H = 575.6
const FENICA_ORIGIN = { x: 332.25, y: 168 }

export type LocationCategory = 'metro' | 'hub' | 'amenity' | 'airport'
export type LocationLayerFilter = 'all' | 'metro' | 'amenity'

export interface LocationLandmark {
  id: string
  label: string
  shortLabel: string
  time: string
  detail: string
  category: LocationCategory
  x: number
  y: number
  featured?: boolean
  zoom?: number
}

// Coordinates match exact vector positions inside /images/location-map.svg (viewBox 678.75 x 575.6)
export const LOCATION_LANDMARKS: LocationLandmark[] = [
  {
    id: 'ho-lang',
    label: 'KDL Hố Lang',
    shortLabel: 'Hố Lang',
    time: '2 phút',
    detail: 'Khu du lịch sinh thái & hồ cảnh quan xanh mát',
    category: 'amenity',
    x: 336,
    y: 108,
    featured: true,
    zoom: 2.2,
  },
  {
    id: 'nga-6-an-phu',
    label: 'Ngã 6 An Phú',
    shortLabel: 'Ngã 6 An Phú',
    time: '3 phút',
    detail: 'Nút giao trọng điểm Mỹ Phước – Tân Vạn & ĐT743',
    category: 'hub',
    x: 286,
    y: 173,
    featured: true,
    zoom: 2.25,
  },
  {
    id: 'ga-an-phu',
    label: 'Ga An Phú • Metro số 1',
    shortLabel: 'Ga An Phú',
    time: '4 phút',
    detail: 'Nhà ga S11 tuyến Metro số 1 TP. Mới – Suối Tiên',
    category: 'metro',
    x: 271.24,
    y: 194.5,
    featured: true,
    zoom: 2.35,
  },
  {
    id: 'ga-s12',
    label: 'Ga S12 • Metro số 1',
    shortLabel: 'Ga S12',
    time: '5 phút',
    detail: 'Nhà ga kế cận tuyến Metro số 1 TP. Mới – Suối Tiên',
    category: 'metro',
    x: 334.37,
    y: 222.61,
    featured: true,
    zoom: 2.35,
  },
  {
    id: 'vsip-1',
    label: 'KCN VSIP 1',
    shortLabel: 'VSIP 1',
    time: '6 phút',
    detail: 'Khu công nghiệp Việt Nam – Singapore 1',
    category: 'amenity',
    x: 234,
    y: 258,
    featured: true,
    zoom: 2.1,
  },
  {
    id: 'vincom',
    label: 'Vincom Plaza',
    shortLabel: 'Vincom Plaza',
    time: '8 phút',
    detail: 'Trung tâm thương mại Vincom Plaza Dĩ An',
    category: 'amenity',
    x: 305,
    y: 286,
    featured: true,
    zoom: 2.1,
  },
  {
    id: 'ga-binh-thang',
    label: 'Ga Metro Bình Thắng',
    shortLabel: 'Ga Bình Thắng',
    time: '12 phút',
    detail: 'Kết nối tuyến Metro Suối Tiên - SB Long Thành',
    category: 'metro',
    x: 467.1,
    y: 326.08,
    zoom: 2.0,
  },
  {
    id: 'lang-dai-hoc',
    label: 'Làng Đại học Quốc gia',
    shortLabel: 'Làng ĐH QG',
    time: '14 phút',
    detail: 'Khu đô thị Đại học Quốc gia TP.HCM',
    category: 'amenity',
    x: 444,
    y: 348,
    zoom: 2.0,
  },
  {
    id: 'ga-suoi-tien',
    label: 'Ga Metro Suối Tiên',
    shortLabel: 'Ga Suối Tiên',
    time: '15 phút',
    detail: 'Giao điểm trực tiếp tuyến Metro số 1 Bến Thành – Suối Tiên',
    category: 'metro',
    x: 433.27,
    y: 362.54,
    zoom: 1.95,
  },
  {
    id: 'tan-son-nhat',
    label: 'Sân bay QT Tân Sơn Nhất',
    shortLabel: 'SB Tân Sơn Nhất',
    time: '35 phút',
    detail: 'Kết nối thông suốt qua trục đại lộ Phạm Văn Đồng',
    category: 'airport',
    x: 85,
    y: 456,
    zoom: 1.65,
  },
  {
    id: 'long-thanh',
    label: 'Sân bay QT Long Thành',
    shortLabel: 'SB Long Thành',
    time: '40 phút',
    detail: 'Kết nối nhanh qua Vành Đai 3 & Metro Suối Tiên – Long Thành',
    category: 'airport',
    x: 628,
    y: 354,
    zoom: 1.65,
  },
]

// Exact vector paths extracted from /images/location-map.svg for luminous traveling energy overlays
const METRO_LINE_MAIN =
  'M145.22,66.56 L206.47,118.19 L250.01,154.36 C255.3,158.75 259.02,164.72 260.65,171.39 L262.54,179.13 C263.09,181.42 263.99,183.98 265.16,186.49 C268.11,192.84 273.37,197.84 279.84,200.53 L331.93,222.19 C339.63,225.74 346.87,230.21 353.51,235.49 L373.71,251.59'
const METRO_LINE_SOUTH =
  'M407.94,278.82 L464.63,323.94 C468.23,326.74 472.19,331.73 474.4,336.77 C476.06,340.56 475.41,344.98 472.78,348.19 L464.84,357.87 C464.16,359.01 462.36,361.58 460.57,361.58 L445.28,356.58 C441.17,356.58 437.27,358.39 434.61,361.53 L426.13,371.55 L417.33,377.26'
const METRO_LINE_BEN_THANH =
  'M383.06,397.54 L382.24,398.13 C379.41,399.97 376.92,403.63 375.88,406.84 L330.38,504.68 C330.38,504.68 325.95,517.43 310.17,517.43 H260.9 C260.9,517.43 248.21,515.34 242.05,534.38 L226.34,581.8'
const METRO_LINE_LONG_THANH =
  'M469.11,324.58 L533.97,251.57 C533.97,251.57 539.44,246.99 548.64,243.3 C552.15,241.89 556.08,243.96 556.87,247.65 C559.22,258.63 563.21,278.19 567,298.16'
const METRO_LINE_LONG_THANH_2 =
  'M574.46,339.64 C578.33,360.32 581.21,375.91 581.21,375.91 C581.21,375.91 585.18,396.58 610.03,393.08 L641.4,387.06'

const GOLD_ROAD_MPTV = 'M141,50.73 L288.16,172.93 L483.89,324.01'
const GOLD_ROAD_DT743 = 'M285.74,41.99 L285.74,366.48'

let cachedSvgPromise: Promise<string> | null = null
function loadLocationSvg(): Promise<string> {
  if (!cachedSvgPromise) {
    cachedSvgPromise = fetch('/images/location-map.svg')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.text()
      })
      .then((raw) =>
        raw
          .replace(/width="678\.75"\s+height="575\.6"/, '')
          .replace(/class="w-full h-auto block overflow-visible"/, 'class="w-full h-full block overflow-visible"')
      )
      .catch((err) => {
        cachedSvgPromise = null
        throw err
      })
  }
  return cachedSvgPromise
}

function buildArcPath(target: { x: number; y: number }): string {
  const dx = target.x - FENICA_ORIGIN.x
  const dy = target.y - FENICA_ORIGIN.y
  const dist = Math.hypot(dx, dy) || 1
  const mx = (FENICA_ORIGIN.x + target.x) * 0.5
  const my = (FENICA_ORIGIN.y + target.y) * 0.5
  // Gentle upward-curving arch for visual elegance
  const lift = Math.min(Math.max(dist * 0.24, 24), 105)
  const nx = -dy / dist
  const ny = dx / dist
  const sign = ny <= 0 ? 1 : -1
  const cx = mx + nx * lift * sign
  const cy = my + ny * lift * sign
  return `M ${FENICA_ORIGIN.x.toFixed(1)},${FENICA_ORIGIN.y.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${target.x.toFixed(1)},${target.y.toFixed(1)}`
}

function LandmarkIcon({ id, category, className }: { id: string; category: LocationCategory; className?: string }) {
  if (category === 'metro') return <Train className={className} aria-hidden="true" />
  if (category === 'airport') return <Plane className={className} aria-hidden="true" />
  if (id === 'ho-lang') return <Trees className={className} aria-hidden="true" />
  if (id === 'vsip-1') return <Factory className={className} aria-hidden="true" />
  if (id === 'vincom') return <ShoppingBag className={className} aria-hidden="true" />
  if (id === 'lang-dai-hoc') return <GraduationCap className={className} aria-hidden="true" />
  if (category === 'hub') return <Building2 className={className} aria-hidden="true" />
  return <MapPin className={className} aria-hidden="true" />
}

interface InteractiveLocationMapProps {
  activeId: string | null
  hoveredId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string | null) => void
  focusNonce: number
  layerFilter: LocationLayerFilter
  minScale?: number
  maxScale?: number
}

export function InteractiveLocationMap({
  activeId,
  hoveredId,
  onHover,
  onSelect,
  focusNonce,
  layerFilter,
  minScale = 0.85,
  maxScale = 4.2,
}: InteractiveLocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null)
  const [svgFailed, setSvgFailed] = useState(false)
  const [fitBox, setFitBox] = useState({ width: 678.75, height: 575.6 })

  useEffect(() => {
    let alive = true
    loadLocationSvg()
      .then((markup) => {
        if (alive) setSvgMarkup(markup)
      })
      .catch(() => {
        if (alive) setSvgFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  // Compute exact largest rectangle inside containerRef preserving 678.75 : 575.6 aspect ratio
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ratio = LOC_VB_W / LOC_VB_H
    const measure = () => {
      const pad = el.clientWidth < 520 ? 8 : 20
      const cw = Math.max(120, el.clientWidth - pad)
      const ch = Math.max(120, el.clientHeight - pad)
      let w = cw
      let h = cw / ratio
      if (h > ch) {
        h = ch
        w = ch * ratio
      }
      setFitBox({ width: Math.round(w * 10) / 10, height: Math.round(h * 10) / 10 })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [{ x, y, scale }, api] = useSpring(() => ({
    x: 0,
    y: 0,
    scale: 1,
    config: { tension: 240, friction: 28 },
  }))

  const clampScale = (s: number) => Math.min(maxScale, Math.max(minScale, s))

  const flyToSvgPoint = (px: number, py: number, targetScale: number) => {
    const nextScale = clampScale(targetScale)
    const dx = (px / LOC_VB_W - 0.5) * fitBox.width
    const dy = (py / LOC_VB_H - 0.5) * fitBox.height
    api.start({
      x: -dx * nextScale,
      y: -dy * nextScale,
      scale: nextScale,
      config: { tension: 195, friction: 26 },
    })
  }

  // Trigger smooth fly-zoom whenever parent increments focusNonce
  useEffect(() => {
    if (!focusNonce) return
    if (!activeId) {
      api.start({ x: 0, y: 0, scale: 1 })
      return
    }
    const lm = LOCATION_LANDMARKS.find((l) => l.id === activeId)
    if (!lm) return
    // Frame midpoint between Fenica & destination when very close, or target directly when far
    const dist = Math.hypot(lm.x - FENICA_ORIGIN.x, lm.y - FENICA_ORIGIN.y)
    const cx = dist < 140 ? (lm.x * 0.62 + FENICA_ORIGIN.x * 0.38) : (lm.x * 0.72 + FENICA_ORIGIN.x * 0.28)
    const cy = dist < 140 ? (lm.y * 0.62 + FENICA_ORIGIN.y * 0.38) : (lm.y * 0.72 + FENICA_ORIGIN.y * 0.28)
    flyToSvgPoint(cx, cy, lm.zoom ?? 2.0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce])

  const bind = useGesture(
    {
      onDrag: ({ offset: [dx, dy] }) => {
        api.start({ x: dx, y: dy, immediate: false })
      },
      onWheel: ({ event, delta: [, dy] }) => {
        event.preventDefault()
        api.start({ scale: clampScale(scale.get() * (dy > 0 ? 0.9 : 1.12)) })
      },
      onPinch: ({ offset: [d] }) => {
        api.start({ scale: clampScale(d) })
      },
    },
    {
      drag: { from: () => [x.get(), y.get()], filterTaps: true },
      pinch: { scaleBounds: { min: minScale, max: maxScale }, from: () => [scale.get(), 0] },
      wheel: { eventOptions: { passive: false } },
    }
  )

  const zoomBy = (factor: number) => api.start({ scale: clampScale(scale.get() * factor) })
  const reset = () => {
    onHover(null)
    onSelect(null)
    api.start({ x: 0, y: 0, scale: 1, config: { tension: 280, friction: 28 } })
  }
  const focusFenica = () => {
    onSelect('ga-an-phu')
    flyToSvgPoint(312, 184, 2.2)
  }

  const displayedId = hoveredId ?? activeId
  const displayedLandmark = useMemo(
    () => (displayedId ? LOCATION_LANDMARKS.find((l) => l.id === displayedId) ?? null : null),
    [displayedId]
  )
  const arcPath = useMemo(
    () => (displayedLandmark ? buildArcPath(displayedLandmark) : null),
    [displayedLandmark]
  )
  const isMetroFocus = layerFilter === 'metro' || displayedLandmark?.category === 'metro'

  const visibleLandmarks = useMemo(
    () =>
      LOCATION_LANDMARKS.filter((l) => {
        if (layerFilter === 'metro') return l.category === 'metro'
        if (layerFilter === 'amenity') return l.category !== 'metro'
        return true
      }),
    [layerFilter]
  )

  return (
    <div
      ref={containerRef}
      {...bind()}
      onDoubleClick={() => zoomBy(scale.get() > 1.8 ? 0.52 : 1.65)}
      onClick={(e) => {
        // Allow clicking the built-in golden Fenica N pin inside the inline SVG
        if ((e.target as Element | null)?.closest?.('#fenica-n-pin')) {
          e.stopPropagation()
          focusFenica()
        }
      }}
      className="relative flex h-full w-full cursor-grab touch-none items-center justify-center overflow-hidden rounded-2xl bg-[#0e1e2e] active:cursor-grabbing"
    >
      <animated.div
        style={{
          x,
          y,
          scale,
          width: `${fitBox.width}px`,
          height: `${fitBox.height}px`,
          transformOrigin: 'center center',
        }}
        className="relative shrink-0 will-change-transform"
      >
        {/* Base inline SVG (enables live CSS animations on Fenica pin, sparkles, metro & ring roads) */}
        {svgMarkup ? (
          <div
            className="h-full w-full select-none"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <img
            src="/images/location-map.svg"
            alt={svgFailed ? 'Sơ đồ kết nối Fenica' : 'Đang tải sơ đồ kết nối Fenica'}
            draggable={false}
            className="pointer-events-none h-full w-full object-contain select-none"
          />
        )}

        {/* Exact-locked animated energy overlay SVG (678.75 x 575.6) */}
        <svg
          viewBox={`0 0 ${LOC_VB_W} ${LOC_VB_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <filter id="loc-glow-cyan" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="loc-glow-gold" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="loc-arc-grad-metro" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#5eead4" />
              <stop offset="100%" stopColor="#00ffec" />
            </linearGradient>
            <linearGradient id="loc-arc-grad-gold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fff3c4" />
              <stop offset="100%" stopColor="#f5b82e" />
            </linearGradient>
          </defs>

          {/* Subtle golden flow shimmer on primary arterial roads (MPTV & DT743) */}
          <g style={{ opacity: layerFilter === 'metro' ? 0.14 : 0.72, transition: 'opacity 300ms ease' }}>
            <path
              d={GOLD_ROAD_MPTV}
              fill="none"
              stroke="#fff3c4"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="24 96"
              className="animate-metro-flow-slow"
              filter="url(#loc-glow-gold)"
            />
            <path
              d={GOLD_ROAD_DT743}
              fill="none"
              stroke="#fde68a"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeDasharray="20 100"
              className="animate-metro-flow-slow"
              filter="url(#loc-glow-gold)"
            />
          </g>

          {/* Luminous flowing energy stream on Metro lines */}
          <g style={{ opacity: isMetroFocus ? 1 : layerFilter === 'amenity' ? 0.18 : 0.85, transition: 'opacity 300ms ease' }}>
            <path
              d={`${METRO_LINE_MAIN} ${METRO_LINE_SOUTH} ${METRO_LINE_BEN_THANH} ${METRO_LINE_LONG_THANH} ${METRO_LINE_LONG_THANH_2}`}
              fill="none"
              stroke="#00ffec"
              strokeWidth={isMetroFocus ? 3.4 : 2.1}
              strokeOpacity={isMetroFocus ? 0.42 : 0.24}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#loc-glow-cyan)"
            />
            <path
              d={`${METRO_LINE_MAIN} ${METRO_LINE_SOUTH} ${METRO_LINE_BEN_THANH} ${METRO_LINE_LONG_THANH} ${METRO_LINE_LONG_THANH_2}`}
              fill="none"
              stroke="#ccfbf1"
              strokeWidth={isMetroFocus ? 1.7 : 1.15}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="16 44"
              className="animate-metro-flow"
              filter="url(#loc-glow-cyan)"
            />
          </g>

          {/* Dynamic curved glowing arc connector from Fenica to active/hovered landmark */}
          {arcPath && displayedLandmark && (
            <g key={displayedLandmark.id}>
              {/* Outer soft aura */}
              <path
                d={arcPath}
                fill="none"
                stroke={displayedLandmark.category === 'metro' ? '#00ffec' : '#f7e1a0'}
                strokeWidth="4.2"
                strokeOpacity="0.28"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset="1"
                className="animate-loc-arc-draw"
                filter={displayedLandmark.category === 'metro' ? 'url(#loc-glow-cyan)' : 'url(#loc-glow-gold)'}
              />
              {/* Crisp solid gradient core */}
              <path
                d={arcPath}
                fill="none"
                stroke={displayedLandmark.category === 'metro' ? 'url(#loc-arc-grad-metro)' : 'url(#loc-arc-grad-gold)'}
                strokeWidth="1.65"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset="1"
                className="animate-loc-arc-draw"
              />
              {/* Flowing energy dashes */}
              <path
                d={arcPath}
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.1"
                strokeOpacity="0.88"
                strokeLinecap="round"
                strokeDasharray="6 12"
                className="animate-loc-arc-flow"
              />
              {/* Origin glowing dot at Fenica */}
              <circle
                cx={FENICA_ORIGIN.x}
                cy={FENICA_ORIGIN.y}
                r="2.8"
                fill="#fff3c4"
                stroke="#d4ae6f"
                strokeWidth="1"
                filter="url(#loc-glow-gold)"
              />
            </g>
          )}
        </svg>

        {/* Interactive DOM beacon buttons (crisp circular scaling at every zoom) */}
        {visibleLandmarks.map((lm) => {
          const isMetro = lm.category === 'metro'
          const isActive = displayedId === lm.id
          return (
            <button
              key={lm.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') onHover(lm.id)
              }}
              onPointerLeave={() => onHover(null)}
              onFocus={() => onHover(lm.id)}
              onBlur={() => onHover(null)}
              onClick={(e) => {
                e.stopPropagation()
                onSelect(lm.id)
                const dist = Math.hypot(lm.x - FENICA_ORIGIN.x, lm.y - FENICA_ORIGIN.y)
                const cx = dist < 140 ? lm.x * 0.62 + FENICA_ORIGIN.x * 0.38 : lm.x * 0.72 + FENICA_ORIGIN.x * 0.28
                const cy = dist < 140 ? lm.y * 0.62 + FENICA_ORIGIN.y * 0.38 : lm.y * 0.72 + FENICA_ORIGIN.y * 0.28
                flyToSvgPoint(cx, cy, lm.zoom ?? 2.0)
              }}
              aria-label={`${lm.label} — ${lm.time}`}
              style={{
                left: `${(lm.x / LOC_VB_W) * 100}%`,
                top: `${(lm.y / LOC_VB_H) * 100}%`,
              }}
              className={cn(
                'group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full p-2 transition-transform duration-200',
                isActive ? 'z-30 scale-125' : isMetro ? 'z-20 hover:scale-120' : 'z-10 hover:scale-120'
              )}
            >
              <animated.span
                style={{
                  transform: scale.to((s) => `scale(${(1 / Math.pow(Math.max(s, 0.5), 0.72)).toFixed(3)})`),
                }}
                className={cn(
                  'relative flex items-center justify-center rounded-full border transition-colors',
                  isMetro
                    ? isActive
                      ? 'h-3 w-3 border-white bg-[#00ffec] shadow-[0_0_12px_rgba(0,255,236,0.9)]'
                      : 'h-2.5 w-2.5 border-white/95 bg-[#2dd4bf] shadow-[0_0_8px_rgba(45,212,191,0.75)]'
                    : isActive
                      ? 'h-2.5 w-2.5 border-white bg-gold-300 shadow-[0_0_10px_rgba(247,225,160,0.9)]'
                      : 'h-2 w-2 border-[#fff3c4]/90 bg-gold-500/90 shadow-[0_0_6px_rgba(212,174,111,0.65)]'
                )}
              >
                {(isMetro || isActive) && (
                  <span
                    className={cn(
                      'animate-vr-ripple absolute -inset-1.5 rounded-full border',
                      isMetro ? 'border-[#5eead4]' : 'border-gold-300'
                    )}
                  />
                )}
                {isActive && (
                  <span
                    className={cn(
                      'animate-vr-ripple-delay absolute -inset-1.5 rounded-full border',
                      isMetro ? 'border-white/80' : 'border-[#fff3c4]/80'
                    )}
                  />
                )}
              </animated.span>
            </button>
          )
        })}
      </animated.div>

      {/* Fixed crisp floating info card (bottom-left, outside zoomed plane) */}
      {displayedLandmark && (
        <div
          className={cn(
            'pointer-events-auto absolute bottom-3 left-3 z-20 flex max-w-[calc(100%-64px)] items-center gap-2.5 rounded-2xl border px-3.5 py-2 shadow-2xl backdrop-blur-xl sm:max-w-sm',
            displayedLandmark.category === 'metro'
              ? 'border-[#5eead4]/60 bg-[#061e26]/92 shadow-[0_12px_36px_rgba(0,0,0,0.6),0_0_20px_rgba(45,212,191,0.2)]'
              : 'glass-surface-gold'
          )}
        >
          <span
            className={cn(
              'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl',
              displayedLandmark.category === 'metro'
                ? 'bg-gradient-to-br from-[#2dd4bf] to-[#0891b2] text-navy-950 shadow-[0_0_12px_rgba(45,212,191,0.65)]'
                : 'bg-gold-500/20 text-gold-300 ring-1 ring-gold-400/45'
            )}
          >
            <LandmarkIcon id={displayedLandmark.id} category={displayedLandmark.category} className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'truncate text-xs font-bold',
                  displayedLandmark.category === 'metro' ? 'text-[#5eead4]' : 'text-gold-300'
                )}
              >
                {displayedLandmark.label}
              </span>
              <span className="shrink-0 rounded-full bg-white/12 px-1.5 py-px text-[9px] font-bold text-white">
                {displayedLandmark.time}
              </span>
            </div>
            <div className="truncate text-[10px] text-slate-200">{displayedLandmark.detail}</div>
          </div>
        </div>
      )}

      {/* Subtle hint when nothing selected */}
      {!displayedLandmark && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-full border border-white/12 bg-navy-950/75 px-3 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-md sm:block">
          Di chuột hoặc chọn điểm ga Metro / tiện ích để xem kết nối từ Fenica
        </div>
      )}

      <ZoomControls
        onZoomIn={() => zoomBy(1.3)}
        onZoomOut={() => zoomBy(0.75)}
        onCenter={focusFenica}
        centerLabel="Định vị Fenica và Ga An Phú"
        onReset={reset}
      />
    </div>
  )
}
