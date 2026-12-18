import { useEffect, useRef } from 'react'
import { compassListeners } from '@vr/state'
import { useAppStore } from '@vr/state'

export function Compass() {
  const needleRef = useRef<HTMLDivElement>(null)
  const triggerReset = useAppStore((s) => s.triggerResetCamera)

  useEffect(() => {
    const fn = (yawDeg: number) => {
      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${yawDeg}deg)`
      }
    }
    compassListeners.add(fn)
    return () => {
      compassListeners.delete(fn)
    }
  }, [])

  return (
    <button
      type="button"
      onClick={triggerReset}
      title="Đặt lại hướng nhìn (R)"
      aria-label="Đặt lại hướng nhìn mặc định"
      className="glass-pill interactive-pill group relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full"
    >
      <div
        ref={needleRef}
        aria-hidden="true"
        className="relative flex h-8 w-8 items-center justify-center will-change-transform"
      >
        <span className="absolute -top-0.5 text-[7px] font-black text-gold-300">N</span>
        <svg viewBox="0 0 24 24" className="h-4 w-4">
          <polygon points="12,3 15,12 12,10.5 9,12" fill="#f7e1a0" />
          <polygon points="12,21 9,12 12,13.5 15,12" fill="rgba(255,255,255,0.35)" />
        </svg>
      </div>
    </button>
  )
}
