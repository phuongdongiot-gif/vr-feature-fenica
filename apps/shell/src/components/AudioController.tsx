import { useEffect, useRef } from 'react'
import { useAppStore } from '@vr/state'

export function AudioController() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const trackRef = useRef<string>('')
  const isMuted = useAppStore((s) => s.isMuted)
  const mode = useAppStore((s) => s.mode)

  useEffect(() => {
    const el = new Audio()
    el.preload = 'none'
    el.loop = true
    el.volume = 0.45
    audioRef.current = el
    return () => {
      el.pause()
      el.removeAttribute('src')
      el.load()
      audioRef.current = null
      trackRef.current = ''
    }
  }, [])

  // Defer downloading 2.48MB+ MP3 tracks completely until the user explicitly unmutes
  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    if (isMuted) {
      el.pause()
      return
    }
    const want = mode.startsWith('apartment') ? '/audio/bgm-jazz.mp3' : '/audio/bgm-main.mp3'
    if (trackRef.current !== want) {
      trackRef.current = want
      el.src = want
      el.load()
    }
    el.play().catch(() => {})
  }, [mode, isMuted])

  return null
}
