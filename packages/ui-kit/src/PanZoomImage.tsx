import { useEffect, useRef } from 'react'
import { animated, useSpring } from '@react-spring/web'
import { useGesture } from '@use-gesture/react'
import { ZoomControls } from './ZoomControls'

export interface PanZoomFocusTarget {
  xPct: number
  yPct: number
  scale: number
  nonce: number
}

interface PanZoomImageProps {
  src: string
  alt: string
  minScale?: number
  maxScale?: number
  className?: string
  imgClassName?: string
  focusTarget?: PanZoomFocusTarget | null
  children?: React.ReactNode
}

export function PanZoomImage({
  src,
  alt,
  minScale = 0.8,
  maxScale = 5,
  className = '',
  imgClassName = '',
  focusTarget,
  children,
}: PanZoomImageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [{ x, y, scale }, api] = useSpring(() => ({
    x: 0,
    y: 0,
    scale: 1,
    config: { tension: 260, friction: 28 },
  }))

  useEffect(() => {
    if (!focusTarget || !contentRef.current) return
    const rect = contentRef.current.getBoundingClientRect()
    const curScale = scale.get() || 1
    const baseW = rect.width / curScale
    const baseH = rect.height / curScale
    const nextScale = Math.min(maxScale, Math.max(minScale, focusTarget.scale))
    const dx = (focusTarget.xPct / 100 - 0.5) * baseW
    const dy = (focusTarget.yPct / 100 - 0.5) * baseH
    api.start({
      x: -dx * nextScale,
      y: -dy * nextScale,
      scale: nextScale,
      config: { tension: 210, friction: 26 },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget?.nonce])

  const clampScale = (s: number) => Math.min(maxScale, Math.max(minScale, s))

  const bind = useGesture(
    {
      onDrag: ({ offset: [dx, dy] }) => {
        api.start({ x: dx, y: dy, immediate: false })
      },
      onWheel: ({ event, delta: [, dy] }) => {
        event.preventDefault()
        const next = clampScale(scale.get() * (dy > 0 ? 0.9 : 1.12))
        api.start({ scale: next })
      },
      onPinch: ({ offset: [d] }) => {
        api.start({ scale: clampScale(d) })
      },
    },
    {
      drag: {
        from: () => [x.get(), y.get()],
        filterTaps: true,
      },
      pinch: {
        scaleBounds: { min: minScale, max: maxScale },
        from: () => [scale.get(), 0],
      },
      wheel: { eventOptions: { passive: false } },
    }
  )

  const zoomBy = (factor: number) => api.start({ scale: clampScale(scale.get() * factor) })
  const reset = () => api.start({ x: 0, y: 0, scale: 1 })

  return (
    <div
      ref={containerRef}
      {...bind()}
      onDoubleClick={() => zoomBy(scale.get() > 1.8 ? 0.5 : 1.7)}
      className={`relative flex h-full w-full touch-none items-center justify-center overflow-hidden rounded-2xl bg-navy-950/80 cursor-grab active:cursor-grabbing ${className}`}
    >
      <animated.div
        ref={contentRef}
        style={{
          x,
          y,
          scale,
          transformOrigin: 'center center',
        }}
        className={`relative flex items-center justify-center will-change-transform ${
          src.toLowerCase().endsWith('.svg') ? 'h-full w-full p-2 sm:p-4' : ''
        }`}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          loading="lazy"
          className={
            src.toLowerCase().endsWith('.svg')
              ? `pointer-events-none h-full w-full object-contain select-none ${imgClassName}`
              : `pointer-events-none max-w-full object-contain select-none ${imgClassName || 'max-h-[70dvh]'}`
          }
        />
        {children}
      </animated.div>

      <ZoomControls
        onZoomIn={() => zoomBy(1.3)}
        onZoomOut={() => zoomBy(0.75)}
        onReset={reset}
      />
    </div>
  )
}
