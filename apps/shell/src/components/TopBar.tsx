import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Building2,
  Camera,
  ChevronRight,
  ChevronUp,
  Compass as CompassIcon,
  Crosshair,
  Eye,
  EyeOff,
  FileCheck2,
  Glasses,
  Grid2x2,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Keyboard,
  Layers,
  Map as MapIcon,
  Maximize2,
  Menu,
  Minimize2,
  Newspaper,
  PlaySquare,
  RotateCw,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { animated, useSpring } from '@react-spring/web'
import { useAppStore, useShallow, type ActiveModal } from '@vr/state'
import { getArQuickLookUrl, isIosNonSafari, supportsArQuickLook, useClickOutside, useFullscreen, useKeydown } from '@vr/ui-kit'
import { prefetchCatalog } from '../registry'
import { Compass } from './Compass'

const MENU_ITEMS: { id: ActiveModal; label: string; icon: typeof Info }[] = [
  { id: 'overview', label: 'Tổng quan', icon: Info },
  { id: 'floorplan', label: 'Mặt bằng', icon: Grid2x2 },
  { id: 'utilities', label: 'Tiện ích', icon: Trees },
  { id: 'gallery', label: 'Thư viện', icon: ImageIcon },
  { id: 'video', label: 'Video', icon: PlaySquare },
  { id: 'map', label: 'Bản đồ', icon: MapIcon },
  { id: 'brochure', label: 'Brochure', icon: BookOpen },
  { id: 'legal', label: 'Pháp lý', icon: FileCheck2 },
  { id: 'news', label: 'Tin tức', icon: Newspaper },
  { id: 'guide', label: 'Hướng dẫn', icon: HelpCircle },
]

function ToolTipLabel({ text, shortcut }: { text: string; shortcut?: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-[calc(100%+28px)] z-20 hidden -translate-y-1/2 translate-x-1.5 items-center gap-1.5 whitespace-nowrap rounded-xl border border-gold-300/35 bg-navy-950/92 px-2.5 py-1 text-[11px] font-semibold text-slate-100 opacity-0 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:inline-flex"
    >
      <span>{text}</span>
      {shortcut && (
        <kbd className="rounded border border-gold-400/35 bg-white/10 px-1 py-0.5 font-mono text-[9px] font-bold text-gold-300">
          {shortcut}
        </kbd>
      )}
    </span>
  )
}

export function TopBar({ onEnterXr }: { onEnterXr?: (mode: 'vr' | 'ar') => void }) {
  const {
    mode,
    activeModal,
    realitySceneId,
    setRealitySceneId,
    openModal,
    isMuted,
    toggleMuted,
    autoRotate,
    toggleAutoRotate,
    showHotspots,
    toggleHotspots,
    showModel3D,
    toggleModel3D,
    devPickerEnabled,
    toggleDevPicker,
    shortcutsOpen,
    toggleShortcuts,
    topNavCollapsed,
    toggleTopNav,
    cinemaMode,
    setCinemaMode,
    toggleCinemaMode,
    reducedMotion,
    xrMode,
    xrSupported,
    gyroEnabled,
    setGyroEnabled,
    buildingExplorerOpen,
    openBuildingExplorer,
  } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      activeModal: s.activeModal,
      realitySceneId: s.realitySceneId,
      setRealitySceneId: s.setRealitySceneId,
      openModal: s.openModal,
      isMuted: s.isMuted,
      toggleMuted: s.toggleMuted,
      autoRotate: s.autoRotate,
      toggleAutoRotate: s.toggleAutoRotate,
      showHotspots: s.showHotspots,
      toggleHotspots: s.toggleHotspots,
      showModel3D: s.showModel3D,
      toggleModel3D: s.toggleModel3D,
      devPickerEnabled: s.devPickerEnabled,
      toggleDevPicker: s.toggleDevPicker,
      shortcutsOpen: s.shortcutsOpen,
      toggleShortcuts: s.toggleShortcuts,
      topNavCollapsed: s.topNavCollapsed,
      toggleTopNav: s.toggleTopNav,
      cinemaMode: s.cinemaMode,
      setCinemaMode: s.setCinemaMode,
      toggleCinemaMode: s.toggleCinemaMode,
      reducedMotion: s.reducedMotion,
      xrMode: s.xrMode,
      xrSupported: s.xrSupported,
      gyroEnabled: s.gyroEnabled,
      setGyroEnabled: s.setGyroEnabled,
      buildingExplorerOpen: s.buildingExplorerOpen,
      openBuildingExplorer: s.openBuildingExplorer,
    }))
  )

  const [mobileMenu, setMobileMenu] = useState(false)
  const [xrMenuOpen, setXrMenuOpen] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)
  const [navCollapseOffset, setNavCollapseOffset] = useState(56)
  const [rightCollapseOffset, setRightCollapseOffset] = useState(60)
  const headerRef = useRef<HTMLElement>(null)
  const desktopNavRef = useRef<HTMLElement>(null)
  const rightAsideRef = useRef<HTMLElement>(null)
  const mobileMenuRef = useRef<HTMLDivElement>(null)
  const xrMenuRef = useRef<HTMLDivElement>(null)
  const { isFullscreen, toggleFullscreen } = useFullscreen()
  useClickOutside(mobileMenuRef, () => setMobileMenu(false), mobileMenu)
  useClickOutside(xrMenuRef, () => setXrMenuOpen(false), xrMenuOpen)
  useKeydown((e) => {
    if (e.key === 'Escape') {
      if (mobileMenu || xrMenuOpen) {
        setMobileMenu(false)
        setXrMenuOpen(false)
      } else if (cinemaMode && activeModal === null) {
        setCinemaMode(false)
      }
    }
  }, mobileMenu || xrMenuOpen || cinemaMode)

  const canGyro = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && navigator.maxTouchPoints > 0
  const canQuickLook = supportsArQuickLook()
  const iosNonSafari = isIosNonSafari()
  const isCinema = cinemaMode

  const toggleGyro = async () => {
    if (gyroEnabled) {
      setGyroEnabled(false)
      setXrMenuOpen(false)
      return
    }
    try {
      const Doe = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }
      if (typeof Doe?.requestPermission === 'function') {
        const res = await Doe.requestPermission()
        if (res !== 'granted') return
      }
      setGyroEnabled(true)
      setXrMenuOpen(false)
    } catch {
      // Permission denied or unavailable
    }
  }

  const toggleCinema = () => {
    toggleCinemaMode()
    setXrMenuOpen(false)
  }

  useEffect(() => {
    const nav = desktopNavRef.current
    if (!nav || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const h = nav.offsetHeight
      if (!h) return
      const padTop = headerRef.current ? parseFloat(getComputedStyle(headerRef.current).paddingTop) || 16 : 16
      setNavCollapseOffset(Math.round(h + padTop))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const aside = rightAsideRef.current
    if (!aside || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const w = aside.offsetWidth
      const mr = parseFloat(getComputedStyle(aside).marginRight) || 0
      if (w) setRightCollapseOffset(Math.round(w + mr))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(aside)
    return () => ro.disconnect()
  }, [mode, isCinema])

  const topNavSpring = useSpring({
    y: topNavCollapsed ? -navCollapseOffset : 0,
    opacity: topNavCollapsed ? 0 : 1,
    immediate: reducedMotion,
    config: { tension: 320, friction: 30 },
  })

  const rightAsideSpring = useSpring({
    x: rightCollapsed ? rightCollapseOffset : 0,
    opacity: rightCollapsed ? 0 : 1,
    immediate: reducedMotion,
    config: { tension: 320, friction: 30 },
  })

  const menuSpring = useSpring({
    opacity: mobileMenu ? 1 : 0,
    y: mobileMenu ? 0 : -12,
    config: { tension: 320, friction: 28 },
  })

  if (xrMode !== 'none' || buildingExplorerOpen) return null

  return (
    <>
      <header
        ref={headerRef}
        className="pointer-events-none fixed top-0 right-0 left-0 z-40 flex items-start justify-between gap-2 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] sm:p-4"
      >
        {/* Left slot: Reality elevation switcher (hidden in true Cinema Mode) */}
        <div
          className={`flex min-w-0 shrink-0 items-center transition-opacity duration-300 sm:min-w-[90px] ${
            isCinema ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
          }`}
        >
          {mode === 'reality' && (
            <div role="group" aria-label="Chọn cao độ góc nhìn" className="glass-surface flex items-center gap-1 rounded-xl p-1">
              <button
                type="button"
                aria-pressed={realitySceneId === 'scene-1'}
                onClick={() => setRealitySceneId('scene-1')}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[10px] font-bold transition active:scale-95 sm:text-[11px] ${
                  realitySceneId === 'scene-1' ? 'bg-gold-500 text-navy-950' : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                Toàn cảnh
              </button>
              <button
                type="button"
                aria-pressed={realitySceneId === 'scene-2'}
                onClick={() => setRealitySceneId('scene-2')}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[10px] font-bold transition active:scale-95 sm:text-[11px] ${
                  realitySceneId === 'scene-2' ? 'bg-gold-500 text-navy-950' : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                View tầng 22
              </button>
            </div>
          )}
        </div>

        {/* Desktop info menu — exact viewport-centered, single-line, collapsible via bottom arrow tab */}
        {!isCinema && (
        <div className="pointer-events-none hidden xl:absolute xl:top-4 xl:left-1/2 xl:flex xl:-translate-x-1/2">
          <animated.div
            style={{ transform: topNavSpring.y.to((y) => `translate3d(0,${y}px,0)`) }}
            className="pointer-events-none flex shrink-0 flex-col items-center will-change-transform"
          >
          <animated.nav
            ref={desktopNavRef}
            id="desktop-top-nav"
            aria-label="Danh mục thông tin dự án"
            aria-hidden={topNavCollapsed}
            style={{ opacity: topNavSpring.opacity }}
            className={`glass-surface flex shrink-0 items-center gap-0.5 rounded-2xl p-1 ${
              topNavCollapsed ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {MENU_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeModal === id
              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={topNavCollapsed ? -1 : 0}
                  onPointerEnter={() => prefetchCatalog(id)}
                  onFocus={() => prefetchCatalog(id)}
                  onClick={() => openModal(id)}
                  className={`group relative flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 active:scale-95 ${
                    active
                      ? 'bg-gold-500/20 text-gold-300'
                      : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-gold-400/90 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <span>{label}</span>
                  {active && (
                    <span aria-hidden="true" className="absolute right-2.5 bottom-0.5 left-2.5 h-0.5 rounded-full bg-gold-300" />
                  )}
                </button>
              )
            })}
          </animated.nav>

          <button
            type="button"
            onClick={toggleTopNav}
            aria-expanded={!topNavCollapsed}
            aria-controls="desktop-top-nav"
            aria-label={topNavCollapsed ? 'Hiện thanh danh mục' : 'Ẩn thanh danh mục'}
            title={topNavCollapsed ? 'Hiện thanh danh mục' : 'Ẩn thanh danh mục'}
            className="pointer-events-auto relative z-10 -mt-px flex h-[18px] w-11 cursor-pointer items-center justify-center rounded-b-xl border-x border-b border-white/18 bg-[#0a1420]/84 text-gold-300/90 shadow-lg backdrop-blur-[20px] transition-colors duration-200 hover:border-gold-300/45 hover:bg-[#13263a] hover:text-gold-300 active:scale-95"
          >
            <ChevronUp
              className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: topNavCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
              aria-hidden="true"
            />
          </button>
          </animated.div>
        </div>
        )}

        {/* Right utility controls */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {mode !== 'location' && (
            <div ref={xrMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setMobileMenu(false)
                  setXrMenuOpen((v) => !v)
                }}
                title={isCinema ? 'Thoát chế độ Rạp chiếu (Esc)' : 'Chế độ VR / AR / 360°'}
                aria-label="Chế độ VR, AR và 360 độ"
                aria-expanded={xrMenuOpen}
                aria-haspopup="menu"
                aria-pressed={gyroEnabled || isCinema}
                className={`interactive-pill flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full sm:h-10 sm:w-10 ${
                  gyroEnabled || isCinema ? 'glass-pill-active' : 'glass-pill text-gold-300 hover:bg-[#13263a]'
                }`}
              >
                <Glasses className="h-4 w-4" aria-hidden="true" />
              </button>

              {xrMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tùy chọn VR và AR"
                  className="glass-surface-gold absolute top-[calc(100%+8px)] right-0 z-[70] w-60 rounded-2xl p-2 shadow-2xl"
                >
                  <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-bold tracking-wider text-gold-300/90 uppercase">
                    Trải nghiệm XR &amp; Đắm chìm
                  </div>
                  {xrSupported.vr && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setXrMenuOpen(false)
                        onEnterXr?.('vr')
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-gold-500/20 hover:text-gold-300 active:scale-95"
                    >
                      <Glasses className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
                      <span>Vào kính VR (8K Stereo)</span>
                    </button>
                  )}
                  {xrSupported.ar ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setXrMenuOpen(false)
                        onEnterXr?.('ar')
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-teal-500/20 hover:text-teal-200 active:scale-95"
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
                      <span>Sa bàn AR 3D trên bàn</span>
                    </button>
                  ) : canQuickLook ? (
                    <a
                      rel="ar"
                      href={getArQuickLookUrl()}
                      role="menuitem"
                      onClick={() => setXrMenuOpen(false)}
                      className="relative flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-teal-500/20 hover:text-teal-200 active:scale-95"
                    >
                      <img
                        src="/images/og-fenica.webp"
                        alt=""
                        width={16}
                        height={16}
                        className="pointer-events-none absolute inset-0 h-full w-full rounded-xl opacity-0"
                      />
                      <Building2 className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
                      <span>Sa bàn AR 3D (Quick Look)</span>
                    </a>
                  ) : null}
                  {(canQuickLook || iosNonSafari || (!xrSupported.ar && canGyro)) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setXrMenuOpen(false)
                        openBuildingExplorer({ floor: null, cameraAr: true })
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-teal-500/20 hover:text-teal-200 active:scale-95"
                    >
                      <Camera className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
                      <span>Camera AR (cắt tầng trực tiếp)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setXrMenuOpen(false)
                      openBuildingExplorer({ floor: null })
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:bg-gold-500/20 hover:text-gold-300 active:scale-95"
                  >
                    <Layers className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
                    <span>Mô hình 3D &amp; Cắt tầng</span>
                  </button>
                  {canGyro && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void toggleGyro()}
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition active:scale-95 ${
                        gyroEnabled ? 'bg-gold-500/20 text-gold-300' : 'text-white hover:bg-white/10 hover:text-gold-300'
                      }`}
                    >
                      <CompassIcon className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
                      <span>{gyroEnabled ? 'Tắt xoay cảm biến 360°' : 'Xoay cảm biến 360°'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleCinema}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition active:scale-95 ${
                      isCinema ? 'bg-gold-500/20 text-gold-300' : 'text-white hover:bg-white/10 hover:text-gold-300'
                    }`}
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
                    <span>{isCinema ? 'Thoát chế độ Rạp chiếu' : 'Chế độ Rạp chiếu (ẩn UI)'}</span>
                  </button>
                  {!xrSupported.vr && !xrSupported.ar && !canQuickLook && (
                    <p className="mt-1 border-t border-white/10 px-2.5 pt-2 pb-1 text-[10px] leading-relaxed text-slate-300/85">
                      {iosNonSafari
                        ? 'Mở link trực tiếp bằng trình duyệt Safari trên iPhone để bật Sa bàn AR Quick Look.'
                        : 'Mở link trên Safari iPhone, Meta Quest 3, Pico 4, Apple Vision Pro hoặc Chrome Android để bật kính VR / Sa bàn AR.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {mode !== 'location' && !isCinema && (
            <div className="hidden sm:block">
              <Compass />
            </div>
          )}

          <button
            type="button"
            onClick={toggleMuted}
            title={isMuted ? 'Bật nhạc nền (M)' : 'Tắt nhạc nền (M)'}
            aria-label={isMuted ? 'Bật nhạc nền' : 'Tắt nhạc nền'}
            aria-pressed={!isMuted}
            className="glass-pill interactive-pill flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full sm:h-10 sm:w-10"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-slate-200" aria-hidden="true" /> : <Volume2 className="h-4 w-4 text-gold-300" aria-hidden="true" />}
          </button>

          {!isCinema && (
          <button
            type="button"
            onPointerEnter={() => prefetchCatalog()}
            onClick={() => {
              prefetchCatalog()
              setXrMenuOpen(false)
              setMobileMenu((v) => !v)
            }}
            aria-label={mobileMenu ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenu}
            aria-haspopup="menu"
            className="glass-pill interactive-pill flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full sm:h-10 sm:w-10 xl:hidden"
          >
            {mobileMenu ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          )}
        </div>
      </header>

      {/* Right vertical scene controls — collapsible via left-edge arrow tab (hidden in true Cinema Mode) */}
      {mode !== 'location' && !isCinema && (
        <div className="pointer-events-none fixed top-1/2 right-0 z-30 -translate-y-1/2 overflow-x-clip py-2 pl-44">
          <animated.div
            style={{ transform: rightAsideSpring.x.to((x) => `translate3d(${x}px,0,0)`) }}
            className="pointer-events-none flex items-center will-change-transform"
          >
            <button
              type="button"
              onClick={() => setRightCollapsed((v) => !v)}
              aria-expanded={!rightCollapsed}
              aria-controls="right-scene-controls"
              aria-label={rightCollapsed ? 'Hiện công cụ điều khiển' : 'Ẩn công cụ điều khiển'}
              title={rightCollapsed ? 'Hiện công cụ điều khiển' : 'Ẩn công cụ điều khiển'}
              className="pointer-events-auto relative z-10 -mr-px flex h-11 w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-l-xl border-y border-l border-white/18 bg-[#0a1420]/84 text-gold-300/90 shadow-lg backdrop-blur-[20px] transition-colors duration-200 hover:border-gold-300/45 hover:bg-[#13263a] hover:text-gold-300 active:scale-95"
            >
              <ChevronRight
                className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: rightCollapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}
                aria-hidden="true"
              />
            </button>
            <animated.aside
              ref={rightAsideRef}
              id="right-scene-controls"
              aria-label="Công cụ điều khiển khung cảnh"
              aria-hidden={rightCollapsed}
              style={{ opacity: rightAsideSpring.opacity }}
              className={`glass-surface mr-[max(0.75rem,env(safe-area-inset-right))] flex flex-col gap-0.5 rounded-2xl p-1 sm:mr-4 ${
                rightCollapsed ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
          <button
            type="button"
            tabIndex={rightCollapsed ? -1 : 0}
            onClick={toggleAutoRotate}
            aria-label="Tự động xoay"
            aria-pressed={autoRotate}
            className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 active:scale-95 ${
              autoRotate ? 'glass-pill-active' : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
            }`}
          >
            <RotateCw className={`h-4 w-4 ${autoRotate ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} aria-hidden="true" />
            <ToolTipLabel text="Tự động xoay" shortcut="Space" />
          </button>
          <button
            type="button"
            tabIndex={rightCollapsed ? -1 : 0}
            onClick={toggleHotspots}
            aria-label={showHotspots ? 'Ẩn điểm tương tác' : 'Hiện điểm tương tác'}
            aria-pressed={showHotspots}
            className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 hover:bg-white/12 active:scale-95 ${
              showHotspots ? 'text-gold-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {showHotspots ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
            <ToolTipLabel text={showHotspots ? 'Ẩn điểm tương tác' : 'Hiện điểm tương tác'} shortcut="H" />
          </button>
          {mode === 'reality' && realitySceneId === 'scene-1' && (
            <>
              <button
                type="button"
                tabIndex={rightCollapsed ? -1 : 0}
                onClick={toggleModel3D}
                aria-label={showModel3D ? 'Ẩn khối nhà 3D' : 'Hiện khối nhà 3D'}
                aria-pressed={showModel3D}
                className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 hover:bg-white/12 active:scale-95 ${
                  showModel3D ? 'text-gold-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <ToolTipLabel text={showModel3D ? 'Ẩn khối nhà 3D' : 'Hiện khối nhà 3D'} />
              </button>
              <button
                type="button"
                tabIndex={rightCollapsed ? -1 : 0}
                onClick={() => openBuildingExplorer({ floor: null })}
                aria-label="Xem mô hình 3D cắt tầng"
                className="group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-100 transition-all duration-200 hover:bg-white/12 hover:text-gold-300 active:scale-95"
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                <ToolTipLabel text="Mô hình 3D cắt tầng" />
              </button>
            </>
          )}
          <button
            type="button"
            tabIndex={rightCollapsed ? -1 : 0}
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            aria-pressed={isFullscreen}
            className="group relative hidden h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-100 transition-all duration-200 hover:bg-white/12 hover:text-gold-300 active:scale-95 sm:flex"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
            <ToolTipLabel text={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'} />
          </button>
          <button
            type="button"
            tabIndex={rightCollapsed ? -1 : 0}
            onClick={toggleShortcuts}
            aria-label="Mở bảng phím tắt và trợ năng"
            aria-pressed={shortcutsOpen}
            className={`group relative hidden h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 active:scale-95 sm:flex ${
              shortcutsOpen ? 'glass-pill-active' : 'text-slate-100 hover:bg-white/12 hover:text-gold-300'
            }`}
          >
            <Keyboard className="h-4 w-4" aria-hidden="true" />
            <ToolTipLabel text="Phím tắt & Trợ năng" shortcut="?" />
          </button>
          {typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dev') && (
            <button
              type="button"
              tabIndex={rightCollapsed ? -1 : 0}
              onClick={toggleDevPicker}
              aria-label="Chế độ lấy tọa độ Hotspot"
              aria-pressed={devPickerEnabled}
              className={`group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all duration-200 active:scale-95 ${
                devPickerEnabled
                  ? 'bg-emerald-600/35 text-emerald-200 ring-1 ring-emerald-400/60'
                  : 'text-slate-200 hover:bg-white/12 hover:text-gold-300'
              }`}
            >
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              <ToolTipLabel text="Lấy tọa độ Hotspot" />
            </button>
          )}
            </animated.aside>
          </animated.div>
        </div>
      )}

      {/* Mobile / tablet dropdown drawer */}
      <animated.div
        ref={mobileMenuRef}
        role="menu"
        aria-label="Menu thông tin dự án"
        aria-hidden={!mobileMenu}
        style={{
          opacity: menuSpring.opacity,
          transform: menuSpring.y.to((y) => `translate3d(0,${y}px,0)`),
          pointerEvents: mobileMenu ? 'auto' : 'none',
        }}
        className="glass-surface-gold custom-scrollbar fixed top-[calc(3.75rem+env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-[60] max-h-[calc(100dvh-5rem-env(safe-area-inset-top))] w-56 overflow-y-auto rounded-2xl p-2 xl:hidden sm:top-[70px] sm:right-4"
      >
        <div className="grid grid-cols-1 gap-1">
          {MENU_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="menuitem"
              tabIndex={mobileMenu ? 0 : -1}
              onClick={() => {
                openModal(id)
                setMobileMenu(false)
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/10 hover:text-gold-300 active:scale-95"
            >
              <Icon className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </animated.div>
    </>
  )
}
