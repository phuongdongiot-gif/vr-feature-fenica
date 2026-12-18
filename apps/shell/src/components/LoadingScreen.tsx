import { useEffect, useState } from 'react'
import { animated, useSpring } from '@react-spring/web'
import { useAppStore } from '@vr/state'

/**
 * Minimalist luxury loading veil: showcases the FENICA wordmark with a masked
 * diagonal champagne-gold metallic shimmer and soft breathing ambient halo.
 */
export function LoadingScreen() {
  const appReady = useAppStore((s) => s.appReady)
  const [hidden, setHidden] = useState(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/vi-tri')
  )

  // Safety fallback so user is never stuck even if a network asset stalls
  useEffect(() => {
    const t = setTimeout(() => {
      useAppStore.getState().setAppReady(true)
      setHidden(true)
    }, 3000)
    return () => clearTimeout(t)
  }, [])

  const spring = useSpring({
    opacity: appReady ? 0 : 1,
    scale: appReady ? 1.05 : 1,
    config: { tension: 190, friction: 26 },
    onRest: () => {
      if (useAppStore.getState().appReady) setHidden(true)
    },
  })

  if (hidden) return null

  return (
    <animated.div
      role="status"
      aria-live="polite"
      aria-label="Đang tải trải nghiệm Fenica VR 360 độ"
      style={{ opacity: spring.opacity }}
      className={`fixed inset-0 z-[200] flex items-center justify-center bg-navy-950 ${
        appReady ? 'pointer-events-none' : ''
      }`}
    >
      <span className="sr-only">Đang tải trải nghiệm Fenica VR 360 độ</span>

      {/* Soft breathing champagne-gold ambient aura */}
      <div
        aria-hidden="true"
        className="animate-fenica-aura pointer-events-none absolute h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(232,198,116,0.22)_0%,rgba(212,174,111,0.06)_48%,transparent_72%)] blur-2xl sm:h-96 sm:w-96"
      />

      <animated.div
        style={{ transform: spring.scale.to((s) => `scale(${s})`) }}
        className="animate-fenica-reveal relative px-6"
      >
        {/* Base FENICA wordmark */}
        <img
          src="/images/logo-fenica.png"
          alt="FENICA"
          loading="eager"
          decoding="sync"
          className="block h-12 w-auto object-contain opacity-88 drop-shadow-[0_8px_36px_rgba(212,174,111,0.32)] sm:h-16 md:h-20"
        />

        {/* Masked diagonal metallic gold shimmer gliding strictly inside the FENICA letters */}
        <div
          aria-hidden="true"
          className="animate-fenica-shimmer pointer-events-none absolute inset-0 mx-6"
          style={{
            WebkitMaskImage: 'url(/images/logo-fenica.png)',
            maskImage: 'url(/images/logo-fenica.png)',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
          }}
        />
      </animated.div>
    </animated.div>
  )
}
