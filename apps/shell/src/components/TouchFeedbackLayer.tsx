import { useEffect } from 'react'
import { useAppStore } from '@vr/state'

/**
 * Zero-re-render tactile tap feedback layer: emits a subtle golden expanding ring
 * on touch/pen taps (and primary mouse clicks on interactive controls) plus optional
 * micro-haptic pulse on supported touch devices. Disabled when reducedMotion is on.
 */
export function TouchFeedbackLayer() {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      const { reducedMotion } = useAppStore.getState()
      if (reducedMotion) return

      const target = e.target as HTMLElement | null
      const isInteractive = Boolean(
        target?.closest('button, a, [role="button"], [role="tab"], [role="switch"]')
      )

      // On desktop mouse, only show subtle ring on interactive controls (never during normal 3D drag)
      if (e.pointerType === 'mouse' && !isInteractive) return

      // Subtle micro-haptic on Android touch devices for primary controls
      if (e.pointerType === 'touch' && isInteractive && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(6)
        } catch {
          // Ignore unsupported/blocked haptics
        }
      }

      const ring = document.createElement('span')
      ring.className = 'vr-tap-ring'
      ring.style.left = `${e.clientX}px`
      ring.style.top = `${e.clientY}px`
      document.body.appendChild(ring)
      window.setTimeout(() => ring.remove(), 440)
    }

    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [])

  return null
}
