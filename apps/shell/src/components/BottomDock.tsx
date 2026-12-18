import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { animated, useSpring } from '@react-spring/web'
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass as CompassIcon,
  Home,
  Layers,
} from 'lucide-react'
import { useAppStore, useShallow, type AppMode } from '@vr/state'
import { useClickOutside, useKeydown } from '@vr/ui-kit'
import { prefetchCatalog, prefetchVrMode } from '../registry'

const MODE_PATHS: Record<AppMode, string> = {
  reality: '/',
  virtual: '/3d',
  'apartment-1pn': '/can-ho/1pn',
  'apartment-2pn': '/can-ho/2pn',
  location: '/vi-tri',
}

export function BottomDock() {
  const navigate = useNavigate()
  const { mode, openModal, bottomDockCollapsed, toggleBottomDock, cinemaMode, reducedMotion } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      openModal: s.openModal,
      bottomDockCollapsed: s.bottomDockCollapsed,
      toggleBottomDock: s.toggleBottomDock,
      cinemaMode: s.cinemaMode,
      reducedMotion: s.reducedMotion,
    }))
  )
  const [aptOpen, setAptOpen] = useState(false)
  const [dockCollapseOffset, setDockCollapseOffset] = useState(64)
  const anchorRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useClickOutside(dropdownRef, () => setAptOpen(false), aptOpen)
  useKeydown((e) => {
    if (e.key === 'Escape') setAptOpen(false)
  }, aptOpen)

  useEffect(() => {
    if (bottomDockCollapsed) setAptOpen(false)
  }, [bottomDockCollapsed])

  useEffect(() => {
    const dock = dockRef.current
    if (!dock || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const h = dock.offsetHeight
      if (!h) return
      const bottomGap = anchorRef.current ? parseFloat(getComputedStyle(anchorRef.current).bottom) || 12 : 12
      setDockCollapseOffset(Math.round(h + bottomGap))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(dock)
    return () => ro.disconnect()
  }, [])

  const dockSpring = useSpring({
    y: bottomDockCollapsed ? dockCollapseOffset : 0,
    opacity: bottomDockCollapsed ? 0 : 1,
    immediate: reducedMotion,
    config: { tension: 320, friction: 30 },
  })

  const submenuSpring = useSpring({
    opacity: aptOpen ? 1 : 0,
    y: aptOpen ? 0 : 10,
    scale: aptOpen ? 1 : 0.94,
    config: { tension: 340, friction: 26 },
  })

  const go = (target: AppMode) => {
    setAptOpen(false)
    navigate(MODE_PATHS[target])
  }

  const isApt = mode === 'apartment-1pn' || mode === 'apartment-2pn'
  if (cinemaMode) return null

  return (
    <div
      ref={anchorRef}
      className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-16px)] -translate-x-1/2 flex-col items-center sm:bottom-5"
    >
      <animated.div
        style={{ transform: dockSpring.y.to((y) => `translate3d(0,${y}px,0)`) }}
        className="pointer-events-none flex flex-col items-center will-change-transform"
      >
        <button
          type="button"
          onClick={toggleBottomDock}
          aria-expanded={!bottomDockCollapsed}
          aria-controls="vr-dock"
          aria-label={bottomDockCollapsed ? 'Hiện thanh điều hướng' : 'Ẩn thanh điều hướng'}
          title={bottomDockCollapsed ? 'Hiện thanh điều hướng' : 'Ẩn thanh điều hướng'}
          className="pointer-events-auto relative z-10 -mb-px flex h-[18px] w-11 cursor-pointer items-center justify-center rounded-t-xl border-x border-t border-white/18 bg-[#0a1420]/84 text-gold-300/90 shadow-lg backdrop-blur-[20px] transition-colors duration-200 hover:border-gold-300/45 hover:bg-[#13263a] hover:text-gold-300 active:scale-95"
        >
          <ChevronDown
            className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: bottomDockCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
            aria-hidden="true"
          />
        </button>

        <animated.nav
          ref={dockRef}
          id="vr-dock"
          aria-label="Điều hướng chính"
          aria-hidden={bottomDockCollapsed}
          style={{ opacity: dockSpring.opacity }}
          className={`glass-surface flex items-center gap-0.5 rounded-2xl p-1 sm:gap-1 ${
            bottomDockCollapsed ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
      <button
        type="button"
        tabIndex={bottomDockCollapsed ? -1 : 0}
        onPointerEnter={() => prefetchCatalog('blueprint')}
        onFocus={() => prefetchCatalog('blueprint')}
        onClick={() => openModal('blueprint')}
        aria-label="Hạ Tầng"
        className="group flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[10px] font-bold tracking-wider text-slate-100 uppercase transition-all duration-200 hover:bg-white/12 hover:text-gold-300 active:scale-95 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-xs"
      >
        <Layers className="h-3.5 w-3.5 text-gold-300 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
        <span>Hạ Tầng</span>
      </button>

      <button
        type="button"
        tabIndex={bottomDockCollapsed ? -1 : 0}
        onPointerEnter={() => prefetchVrMode('Reality')}
        onFocus={() => prefetchVrMode('Reality')}
        onClick={() => go('reality')}
        aria-current={mode === 'reality' ? 'page' : undefined}
        className={`btn-shimmer group flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[10px] font-bold tracking-wider uppercase transition-all duration-200 active:scale-95 sm:h-10 sm:gap-1.5 sm:px-4.5 sm:text-xs ${
          mode === 'reality' ? 'glass-pill-active' : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
        }`}
      >
        <CompassIcon className="hidden h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-12 sm:inline" aria-hidden="true" />
        <span>Thực Tế</span>
      </button>

      <button
        type="button"
        tabIndex={bottomDockCollapsed ? -1 : 0}
        onPointerEnter={() => prefetchVrMode('Virtual')}
        onFocus={() => prefetchVrMode('Virtual')}
        onClick={() => go('virtual')}
        aria-current={mode === 'virtual' ? 'page' : undefined}
        className={`btn-shimmer group flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[10px] font-bold tracking-wider uppercase transition-all duration-200 active:scale-95 sm:h-10 sm:gap-1.5 sm:px-4.5 sm:text-xs ${
          mode === 'virtual' ? 'glass-pill-active' : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
        }`}
      >
        <Box className="hidden h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110 sm:inline" aria-hidden="true" />
        <span>VIEW</span>
      </button>

      <div ref={dropdownRef} className="relative shrink-0">
        <div className="pointer-events-none absolute right-0 bottom-[calc(100%+10px)] z-50 sm:right-auto sm:left-1/2 sm:-translate-x-1/2">
          <animated.div
            role="menu"
            aria-label="Chọn loại căn hộ mẫu"
            aria-hidden={!aptOpen}
            style={{
              opacity: submenuSpring.opacity,
              transform: submenuSpring.y.to((y) => `translate3d(0,${y}px,0) scale(${submenuSpring.scale.get()})`),
              pointerEvents: aptOpen ? 'auto' : 'none',
            }}
            className="flex w-38 flex-col gap-1.5 rounded-2xl border border-gold-400/45 bg-[#0a1420]/96 p-1.5 shadow-2xl backdrop-blur-xl"
          >
          <button
            type="button"
            role="menuitem"
            tabIndex={aptOpen ? 0 : -1}
            aria-current={mode === 'apartment-1pn' ? 'page' : undefined}
            onClick={() => go('apartment-1pn')}
            className={`flex h-9 w-full cursor-pointer items-center justify-center rounded-xl text-xs font-bold tracking-wider uppercase transition active:scale-95 ${
              mode === 'apartment-1pn' ? 'glass-pill-active' : 'text-white hover:bg-white/10'
            }`}
          >
            Căn hộ 1PN+
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={aptOpen ? 0 : -1}
            aria-current={mode === 'apartment-2pn' ? 'page' : undefined}
            onClick={() => go('apartment-2pn')}
            className={`flex h-9 w-full cursor-pointer items-center justify-center rounded-xl text-xs font-bold tracking-wider uppercase transition active:scale-95 ${
              mode === 'apartment-2pn' ? 'glass-pill-active' : 'text-white hover:bg-white/10'
            }`}
          >
            Căn hộ 2PN
          </button>
          </animated.div>
        </div>

        <button
          type="button"
          tabIndex={bottomDockCollapsed ? -1 : 0}
          onPointerEnter={() => prefetchVrMode('Apartment')}
          onFocus={() => prefetchVrMode('Apartment')}
          onClick={() => {
            prefetchVrMode('Apartment')
            setAptOpen((v) => !v)
          }}
          aria-expanded={aptOpen}
          aria-haspopup="menu"
          aria-current={isApt ? 'page' : undefined}
          className={`btn-shimmer group flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[10px] font-bold tracking-wider uppercase transition-all duration-200 active:scale-95 sm:h-10 sm:gap-1.5 sm:px-4.5 sm:text-xs ${
            isApt ? 'glass-pill-active' : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
          }`}
        >
          <Home className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
          <span>{mode === 'apartment-1pn' ? '1PN+' : mode === 'apartment-2pn' ? '2PN' : 'Căn Hộ'}</span>
          <ChevronUp className={`h-3 w-3 transition-transform ${aptOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>
        </animated.nav>
      </animated.div>
    </div>
  )
}
