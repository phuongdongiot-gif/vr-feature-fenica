import { useEffect, useState } from 'react'
import { animated, useSpring } from '@react-spring/web'
import { MoveHorizontal } from 'lucide-react'
import { useAppStore, useShallow } from '@vr/state'

const SEEN_KEY = 'fenica-vr-drag-hint-seen'

/**
 * Whisper-soft first-visit interaction cue that auto-dismisses on the very first
 * drag, scroll, touch, or keypress (or after 4.5s) and remembers in sessionStorage.
 */
export function DragHint() {
  const { appReady, activeModal, mode, roomDrawerOpen, bottomDockCollapsed } = useAppStore(
    useShallow((s) => ({
      appReady: s.appReady,
      activeModal: s.activeModal,
      mode: s.mode,
      roomDrawerOpen: s.roomDrawerOpen,
      bottomDockCollapsed: s.bottomDockCollapsed,
    }))
  )
  const [visible, setVisible] = useState(false)
  const [isTouch, setIsTouch] = useState(false)

  useEffect(() => {
    if (!appReady) return
    try {
      if (sessionStorage.getItem(SEEN_KEY) === '1') return
    } catch {
      // Ignore restricted storage
    }
    setIsTouch(navigator.maxTouchPoints > 0)
    const showTimer = window.setTimeout(() => setVisible(true), 600)
    const hideTimer = window.setTimeout(() => dismiss(), 5200)

    const dismiss = () => {
      setVisible(false)
      try {
        sessionStorage.setItem(SEEN_KEY, '1')
      } catch {}
    }

    window.addEventListener('pointerdown', dismiss, { passive: true, once: true })
    window.addEventListener('wheel', dismiss, { passive: true, once: true })
    window.addEventListener('keydown', dismiss, { passive: true, once: true })

    return () => {
      window.clearTimeout(showTimer)
      window.clearTimeout(hideTimer)
      window.removeEventListener('pointerdown', dismiss)
      window.removeEventListener('wheel', dismiss)
      window.removeEventListener('keydown', dismiss)
    }
  }, [appReady])

  const shouldShow = visible && activeModal === null && mode !== 'location' && (mode === 'reality' || !roomDrawerOpen)
  const spring = useSpring({
    opacity: shouldShow ? 1 : 0,
    y: shouldShow ? 0 : 8,
    config: { tension: 240, friction: 26 },
  })

  if (!shouldShow && spring.opacity.get() < 0.01) return null

  return (
    <animated.div
      aria-hidden="true"
      style={{
        opacity: spring.opacity,
        transform: spring.y.to((y) => `translate3d(-50%, ${y}px, 0)`),
      }}
      className={`vr-hide-short-landscape pointer-events-none fixed left-1/2 z-20 inline-flex max-w-[calc(100vw-24px)] items-center gap-2 whitespace-nowrap rounded-full border border-gold-300/35 bg-navy-950/75 px-3.5 py-1.5 text-[10px] font-semibold tracking-wide text-slate-100 shadow-xl backdrop-blur-md transition-[bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-4 sm:text-[11px] ${
        bottomDockCollapsed
          ? 'bottom-[calc(1.9rem+env(safe-area-inset-bottom))] sm:bottom-8'
          : mode === 'reality'
            ? 'bottom-[calc(5.2rem+env(safe-area-inset-bottom))] sm:bottom-24'
            : 'bottom-[calc(8rem+env(safe-area-inset-bottom))] sm:bottom-24'
      }`}
    >
      <MoveHorizontal className="h-3.5 w-3.5 text-gold-300" />
      <span>{isTouch ? 'Vuốt để xoay 360° • Chụm 2 ngón phóng to' : 'Kéo để xoay 360° • Cuộn để phóng to'}</span>
    </animated.div>
  )
}
