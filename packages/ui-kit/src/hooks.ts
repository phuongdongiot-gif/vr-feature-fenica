import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Subscribe to window keydown events using a latest-callback ref to avoid re-binding.
 */
export function useKeydown(
  handler: (e: KeyboardEvent) => void,
  enabled = true,
  capture = false
) {
  const ref = useRef(handler)
  ref.current = handler

  useEffect(() => {
    if (!enabled) return
    const listener = (e: KeyboardEvent) => ref.current(e)
    window.addEventListener('keydown', listener, capture)
    return () => window.removeEventListener('keydown', listener, capture)
  }, [enabled, capture])
}

/**
 * Invoke handler when clicking/pressing outside the referenced element.
 */
export function useClickOutside<T extends HTMLElement>(
  targetRef: RefObject<T | null>,
  handler: () => void,
  enabled = true
) {
  const cbRef = useRef(handler)
  cbRef.current = handler

  useEffect(() => {
    if (!enabled) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      const el = targetRef.current
      if (el && !el.contains(e.target as Node)) {
        cbRef.current()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
    }
  }, [targetRef, enabled])
}

/**
 * Cross-browser Fullscreen API helper (defaults to document.documentElement).
 */
export function useFullscreen<T extends HTMLElement>(targetRef?: RefObject<T | null>) {
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  )

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const supported =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen)

  const toggleFullscreen = useCallback(() => {
    if (!supported) return
    const target = targetRef?.current ?? document.documentElement
    if (!document.fullscreenElement) {
      target.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }, [supported, targetRef])

  return { isFullscreen, toggleFullscreen, supported }
}

/**
 * Declarative interval hook; pass null delay to pause.
 */
export function useInterval(callback: () => void, delayMs: number | null) {
  const cbRef = useRef(callback)
  cbRef.current = callback

  useEffect(() => {
    if (delayMs === null) return
    const id = window.setInterval(() => cbRef.current(), delayMs)
    return () => window.clearInterval(id)
  }, [delayMs])
}
