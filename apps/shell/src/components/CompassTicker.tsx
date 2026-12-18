import { useEffect, useRef } from 'react'
import { compassListeners } from '@vr/state'
import { useAppStore } from '@vr/state'

const DIRECTIONS = [
  { deg: 0, label: 'TÂY' },
  { deg: 45, label: 'TB' },
  { deg: 90, label: 'BẮC' },
  { deg: 135, label: 'ĐB' },
  { deg: 180, label: 'ĐÔNG' },
  { deg: 225, label: 'ĐN' },
  { deg: 270, label: 'NAM' },
  { deg: 315, label: 'TN' },
]

export function CompassTicker() {
  const mode = useAppStore((s) => s.mode)
  const activeModal = useAppStore((s) => s.activeModal)
  const topNavCollapsed = useAppStore((s) => s.topNavCollapsed)
  const cinemaMode = useAppStore((s) => s.cinemaMode)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fn = (yawDeg: number) => {
      if (!trackRef.current) return
      const norm = ((-yawDeg % 360) + 360) % 360
      // 360deg = 720px strip (2px per degree), centered using 3 repeated blocks
      const offset = norm * 2
      trackRef.current.style.transform = `translate3d(${-offset}px, 0, 0)`
    }
    compassListeners.add(fn)
    return () => {
      compassListeners.delete(fn)
    }
  }, [])

  if (mode !== 'reality' || activeModal !== null || cinemaMode) return null

  const blocks = [0, 1, 2]

  return (
    <div
      aria-hidden="true"
      className={`vr-hide-short-landscape pointer-events-none fixed top-[74px] left-1/2 z-20 hidden w-64 -translate-x-1/2 overflow-hidden rounded-full border border-white/15 bg-[#0a1420]/75 py-1 backdrop-blur-md transition-[top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block ${
        topNavCollapsed ? 'xl:top-[30px]' : 'xl:top-[82px]'
      }`}
    >
      <div className="pointer-events-none absolute top-0 left-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-gold-300" />
      <div
        ref={trackRef}
        className="relative flex h-4 items-center will-change-transform"
        style={{ width: '2160px', marginLeft: '-592px' }}
      >
        {blocks.map((b) => (
          <div key={b} className="relative h-full w-[720px] shrink-0">
            {DIRECTIONS.map((d) => (
              <span
                key={`${b}-${d.deg}`}
                style={{ left: `${d.deg * 2}px` }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] tracking-widest ${
                  d.label.length > 2 ? 'font-black text-gold-300' : 'font-semibold text-slate-300/80'
                }`}
              >
                {d.label}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#0a1420] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#0a1420] to-transparent" />
    </div>
  )
}
