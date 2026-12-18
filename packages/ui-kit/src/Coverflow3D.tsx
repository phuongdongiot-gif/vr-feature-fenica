import { useEffect, useRef, useState } from 'react'
import { animated, useSpring } from '@react-spring/web'
import { useDrag } from '@use-gesture/react'
import { ChevronLeft, ChevronRight, Maximize2, Pause, Play } from 'lucide-react'
import { useInterval, useKeydown } from './hooks'
import { cn, padZero } from './utils'

export interface CoverflowItem {
  id: string
  src: string
  thumb?: string
  alt: string
  caption?: string
}

interface Coverflow3DProps {
  items: CoverflowItem[]
  index: number
  onChange: (nextIndex: number) => void
  onSelectActive?: (index: number) => void
  reducedMotion?: boolean
  keyboardEnabled?: boolean
  autoplayMs?: number
  className?: string
}

function getCircularOffset(itemIndex: number, activeIndex: number, total: number): number {
  let diff = itemIndex - activeIndex
  if (total <= 1) return 0
  if (diff > total / 2) diff -= total
  if (diff < -total / 2) diff += total
  return diff
}

function CoverflowSlide({
  item,
  offset,
  dragX,
  stageWidth,
  stageHeight,
  onClick,
}: {
  item: CoverflowItem
  offset: number
  dragX: number
  stageWidth: number
  stageHeight: number
  onClick: () => void
}) {
  const isActive = offset === 0
  const abs = Math.abs(offset)

  // Exact 16:10 card sizing guaranteed to fit inside stage with headroom for 3D translateZ & shadows
  const maxCardW = stageWidth >= 1400 ? Math.min(stageWidth * 0.56, 1100) : 700
  const cardWidth = Math.round(Math.max(220, Math.min(stageWidth * 0.84, maxCardW, stageHeight * 0.78 * 1.6)))

  // Scale horizontal spacing proportionally to stage width (works from 360px phones to 3840px 4K TVs)
  const s1 = Math.min(440, Math.max(105, stageWidth * 0.23))
  const s2 = Math.min(720, Math.max(175, stageWidth * 0.38))
  const s3 = Math.min(940, Math.max(230, stageWidth * 0.5))
  const baseShift = offset === 0 ? 0 : Math.sign(offset) * (abs === 1 ? s1 : abs === 2 ? s2 : s3)
  const translateX = baseShift + dragX * (isActive ? 0.55 : 0.35)
  const depthStep = Math.min(180, Math.max(70, stageWidth * 0.11))
  const translateZ = isActive ? depthStep * 0.45 : -abs * depthStep
  const rotateY = isActive ? dragX * 0.025 : -Math.sign(offset) * Math.min(44, 24 + abs * 10)
  const scale = isActive ? 1 : Math.max(0.62, 0.86 - (abs - 1) * 0.12)
  const opacity = abs > 3 ? 0 : isActive ? 1 : Math.max(0.22, 0.78 - (abs - 1) * 0.24)
  const brightness = isActive ? 1 : Math.max(0.45, 0.74 - (abs - 1) * 0.14)

  const spring = useSpring({
    x: translateX,
    z: translateZ,
    ry: rotateY,
    scale,
    opacity,
    brightness,
    config: dragX !== 0 ? { tension: 420, friction: 36 } : { tension: 240, friction: 26 },
  })

  return (
    <animated.button
      type="button"
      onClick={onClick}
      aria-label={isActive ? `Phóng to: ${item.alt}` : `Chuyển tới: ${item.alt}`}
      aria-current={isActive ? 'true' : undefined}
      style={{
        width: `${cardWidth}px`,
        zIndex: 30 - abs * 5,
        opacity: spring.opacity,
        transform: spring.x.to(
          (x) =>
            `translate3d(calc(-50% + ${x}px), -50%, ${spring.z.get()}px) rotateY(${spring.ry.get()}deg) scale(${spring.scale.get()})`
        ),
        filter: spring.brightness.to((b) => `brightness(${b})`),
      }}
      className={cn(
        'group absolute top-1/2 left-1/2 aspect-[16/10] cursor-pointer overflow-hidden rounded-2xl border bg-navy-950 shadow-[0_28px_70px_rgba(0,0,0,0.7)] will-change-transform md:rounded-3xl',
        isActive
          ? 'border-gold-400/80 ring-1 ring-gold-300/40'
          : 'border-white/15 hover:border-gold-400/40'
      )}
    >
      <img
        src={isActive ? item.src : item.thumb || item.src}
        alt={item.alt}
        draggable={false}
        loading={abs <= 1 ? 'eager' : 'lazy'}
        decoding="async"
        className="h-full w-full object-cover select-none"
      />

      {isActive && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-navy-950/65 text-gold-300 opacity-80 backdrop-blur-md transition group-hover:scale-110 group-hover:bg-gold-500 group-hover:text-navy-950 group-hover:opacity-100 sm:right-3.5 sm:bottom-3.5"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </span>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-300/80 to-transparent" />
        </>
      )}
    </animated.button>
  )
}

export function Coverflow3D({
  items,
  index,
  onChange,
  onSelectActive,
  reducedMotion = false,
  keyboardEnabled = true,
  autoplayMs = 3600,
  className,
}: Coverflow3DProps) {
  const [dragX, setDragX] = useState(0)
  const [autoplay, setAutoplay] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [stageSize, setStageSize] = useState({ width: 960, height: 420 })
  const stageRef = useRef<HTMLDivElement>(null)
  const draggedRef = useRef(false)
  const wheelLockRef = useRef(0)
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () =>
      setStageSize({ width: el.clientWidth || 960, height: el.clientHeight || 420 })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const total = items.length
  const safeIndex = total > 0 ? ((index % total) + total) % total : 0

  const step = (dir: number) => {
    if (total <= 1) return
    onChange((safeIndex + dir + total) % total)
  }

  useKeydown(
    (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        step(-1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        step(1)
      }
    },
    keyboardEnabled && total > 1
  )

  useInterval(
    () => step(1),
    autoplay && !hovered && !reducedMotion && dragX === 0 && total > 1 ? autoplayMs : null
  )

  useEffect(() => {
    const el = thumbRefs.current[safeIndex]
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'center' })
  }, [safeIndex, reducedMotion])

  // Pre-decode adjacent full-resolution slides in background so Next/Prev & Lightbox feel instant
  useEffect(() => {
    if (total <= 1 || typeof window === 'undefined') return
    const nextIdx = (safeIndex + 1) % total
    const prevIdx = (safeIndex - 1 + total) % total
    for (const i of [nextIdx, prevIdx]) {
      const src = items[i]?.src
      if (!src) continue
      const img = new Image()
      img.decoding = 'async'
      img.src = src
    }
  }, [safeIndex, total, items])

  const bindDrag = useDrag(
    ({ active, movement: [mx], velocity: [vx], direction: [dx], first }) => {
      if (first) draggedRef.current = false
      if (Math.abs(mx) > 8) draggedRef.current = true
      if (active) {
        setDragX(mx)
      } else {
        setDragX(0)
        if (Math.abs(mx) > 55 || (vx > 0.35 && Math.abs(mx) > 20)) {
          step(dx < 0 ? 1 : -1)
        }
      }
    },
    { axis: 'x', filterTaps: true, pointer: { touch: true } }
  )

  if (total === 0) return null

  const visibleIndices: { idx: number; offset: number }[] = []
  for (let i = 0; i < total; i++) {
    const offset = getCircularOffset(i, safeIndex, total)
    if (Math.abs(offset) <= 3) visibleIndices.push({ idx: i, offset })
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* 3D Perspective Stage */}
      <div
        ref={stageRef}
        {...bindDrag()}
        onWheel={(e) => {
          if (total <= 1) return
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
          if (Math.abs(delta) < 12) return
          const now = Date.now()
          if (now - wheelLockRef.current < 260) return
          wheelLockRef.current = now
          step(delta > 0 ? 1 : -1)
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') setHovered(true)
        }}
        onPointerLeave={() => setHovered(false)}
        role="region"
        aria-roledescription="Trình diễn ảnh 3D"
        aria-label={`Ảnh ${safeIndex + 1} trên ${total}`}
        className="relative h-[40dvh] min-h-[245px] max-h-[580px] w-full touch-pan-y overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(212,174,111,0.12)_0%,rgba(6,13,22,0.92)_68%)] select-none cursor-grab active:cursor-grabbing sm:h-[52dvh] sm:min-h-[340px] sm:rounded-3xl 2xl:h-[54dvh] 2xl:max-h-none"
        style={{ perspective: `${Math.round(Math.min(2200, Math.max(850, stageSize.width * 1.35)))}px` }}
      >
        {/* Subtle floor horizon reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-6 h-10 rounded-full bg-gold-400/10 blur-2xl"
        />

        <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
          {visibleIndices.map(({ idx, offset }) => (
            <CoverflowSlide
              key={items[idx].id}
              item={items[idx]}
              offset={offset}
              dragX={dragX}
              stageWidth={stageSize.width}
              stageHeight={stageSize.height}
              onClick={() => {
                if (draggedRef.current) return
                if (offset === 0) onSelectActive?.(idx)
                else onChange(idx)
              }}
            />
          ))}
        </div>

        {/* Left / Right arrows */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Ảnh trước"
              className="absolute top-1/2 left-3 z-40 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-navy-950/80 text-white backdrop-blur-md transition hover:border-gold-400 hover:bg-gold-500 hover:text-navy-950 active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Ảnh tiếp theo"
              className="absolute top-1/2 right-3 z-40 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-navy-950/80 text-white backdrop-blur-md transition hover:border-gold-400 hover:bg-gold-500 hover:text-navy-950 active:scale-95"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Top-right counter & autoplay */}
        <div className="absolute top-3 right-3 z-40 flex items-center gap-1.5">
          <span className="rounded-full border border-white/15 bg-navy-950/80 px-3 py-1 text-[11px] font-bold text-gold-300 backdrop-blur-md">
            {padZero(safeIndex + 1)} / {padZero(total)}
          </span>
          {total > 1 && !reducedMotion && (
            <button
              type="button"
              onClick={() => setAutoplay((v) => !v)}
              aria-label={autoplay ? 'Tạm dừng trình chiếu' : 'Tự động trình chiếu'}
              aria-pressed={autoplay}
              className={cn(
                'flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[10px] font-bold uppercase backdrop-blur-md transition active:scale-95',
                autoplay
                  ? 'border-gold-300 bg-gold-500 text-navy-950'
                  : 'border-white/15 bg-navy-950/80 text-slate-200 hover:border-gold-400/50 hover:text-gold-300'
              )}
            >
              {autoplay ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
              <span className="hidden sm:inline">{autoplay ? 'Dừng' : 'Tự chạy'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Synced thumbnail filmstrip */}
      {total > 1 && (
        <div className="custom-scrollbar flex items-center gap-2 overflow-x-auto px-1 pb-1">
          {items.map((item, idx) => {
            const active = idx === safeIndex
            return (
              <button
                key={item.id}
                ref={(el) => {
                  thumbRefs.current[idx] = el
                }}
                type="button"
                onClick={() => onChange(idx)}
                aria-label={`Chọn ảnh ${idx + 1}: ${item.alt}`}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'relative h-14 w-22 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-navy-950 transition',
                  active
                    ? 'scale-105 border-gold-400 shadow-[0_0_16px_rgba(212,174,111,0.45)]'
                    : 'border-transparent opacity-55 hover:border-white/30 hover:opacity-100'
                )}
              >
                <img
                  src={item.thumb || item.src}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
