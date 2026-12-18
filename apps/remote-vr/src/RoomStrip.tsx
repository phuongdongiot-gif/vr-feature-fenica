import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { animated, useSpring } from '@react-spring/web'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useAppStore, useShallow } from '@vr/state'
import { loadCubemapTier, prefetchCubemap } from '@vr/engine-3d'
import { APARTMENT_1PN_ROOMS, APARTMENT_2PN_ROOMS, VIRTUAL_ROOMS, type CubemapRoom } from '@vr/data-fenica'

export function RoomStrip() {
  const navigate = useNavigate()
  const {
    mode,
    activeModal,
    virtualRoomId,
    setVirtualRoomId,
    apartmentRoomId,
    setApartmentRoomId,
    open,
    toggle,
    bottomDockCollapsed,
    cinemaMode,
    triggerSceneTransition,
  } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      activeModal: s.activeModal,
      virtualRoomId: s.virtualRoomId,
      setVirtualRoomId: s.setVirtualRoomId,
      apartmentRoomId: s.apartmentRoomId,
      setApartmentRoomId: s.setApartmentRoomId,
      open: s.roomDrawerOpen,
      toggle: s.toggleRoomDrawer,
      bottomDockCollapsed: s.bottomDockCollapsed,
      cinemaMode: s.cinemaMode,
      triggerSceneTransition: s.triggerSceneTransition,
    }))
  )

  const stripSpring = useSpring({
    opacity: open ? 1 : 0,
    y: open ? 0 : 14,
    config: { tension: 300, friction: 28 },
  })

  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const activeId = mode === 'virtual' ? virtualRoomId : apartmentRoomId

  useEffect(() => {
    if (!open || mode === 'reality' || mode === 'location' || activeModal !== null) return
    // Defer smooth scroll until after scene transition completes so layout doesn't thrash mid-zoom
    const delay = useAppStore.getState().sceneTransition ? 340 : 0
    const t = window.setTimeout(() => {
      itemRefs.current[activeId]?.scrollIntoView({
        behavior: useAppStore.getState().reducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
        inline: 'center',
      })
    }, delay)
    return () => window.clearTimeout(t)
  }, [activeId, open, mode, activeModal])

  if (mode === 'reality' || mode === 'location' || activeModal !== null || cinemaMode) return null

  const isApt = mode === 'apartment-1pn' || mode === 'apartment-2pn'
  const rooms: CubemapRoom[] =
    mode === 'virtual'
      ? VIRTUAL_ROOMS
      : mode === 'apartment-1pn'
        ? APARTMENT_1PN_ROOMS
        : APARTMENT_2PN_ROOMS

  const select = (room: CubemapRoom) => {
    if (room.id === activeId) return
    triggerSceneTransition({
      label: room.name,
      preload: () => loadCubemapTier(room.basePath, 'preview'),
      onMidpoint: () => {
        if (mode === 'virtual') setVirtualRoomId(room.id as typeof virtualRoomId)
        else setApartmentRoomId(room.id)
      },
    })
  }

  return (
    <section
      aria-label="Danh sách góc nhìn và phòng"
      className={`pointer-events-none fixed right-0 left-0 z-30 flex flex-col items-center px-3 transition-[bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        bottomDockCollapsed
          ? 'bottom-[calc(1.9rem+env(safe-area-inset-bottom))] sm:bottom-8'
          : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:bottom-[94px]'
      }`}
    >
      <div className="pointer-events-auto mb-1.5 flex items-center gap-1.5">
        {isApt && (
          <div role="group" aria-label="Chọn loại căn hộ" className="glass-surface flex items-center gap-0.5 rounded-full p-0.5">
            <button
              type="button"
              aria-pressed={mode === 'apartment-1pn'}
              onClick={() => navigate('/can-ho/1pn')}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                mode === 'apartment-1pn' ? 'bg-gold-500 text-navy-950' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              1PN+
            </button>
            <button
              type="button"
              aria-pressed={mode === 'apartment-2pn'}
              onClick={() => navigate('/can-ho/2pn')}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                mode === 'apartment-2pn' ? 'bg-gold-500 text-navy-950' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              2PN
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="glass-surface interactive-pill flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold tracking-wider text-gold-300 uppercase transition hover:bg-[#13263a]"
        >
          <span>{mode === 'virtual' ? '5 góc nhìn VIEW' : `${rooms.length} điểm tham quan`}</span>
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>
      </div>

      {open && (
        <animated.div
          style={{
            opacity: stripSpring.opacity,
            transform: stripSpring.y.to((y) => `translate3d(0,${y}px,0)`),
          }}
          className="glass-surface custom-scrollbar pointer-events-auto flex max-w-full snap-x snap-mandatory items-center gap-1.5 overflow-x-auto rounded-2xl p-1.5"
        >
          {rooms.map((r, idx) => {
            const active = r.id === activeId
            return (
              <button
                key={r.id}
                ref={(el) => {
                  itemRefs.current[r.id] = el
                }}
                type="button"
                aria-current={active ? 'true' : undefined}
                aria-label={`${r.name}${active ? ' (đang xem)' : ''}`}
                onMouseEnter={() => {
                  if (!active) prefetchCubemap(r.basePath, undefined, true)
                }}
                onPointerDown={() => {
                  if (!active) prefetchCubemap(r.basePath, undefined, true)
                }}
                onClick={() => select(r)}
                className={`interactive-card group relative flex w-20 shrink-0 snap-center cursor-pointer flex-col overflow-hidden rounded-xl border sm:w-24 ${
                  active
                    ? 'border-gold-400 ring-1 ring-gold-300/60 shadow-[0_0_16px_rgba(212,174,111,0.6)]'
                    : 'border-white/15 opacity-85 hover:opacity-100'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-navy-950">
                  <img
                    src={r.thumb}
                    alt={r.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                  <span
                    className={`absolute top-1 left-1 rounded px-1 text-[8px] font-bold ${
                      active ? 'bg-gold-500 text-navy-950' : 'bg-navy-950/85 text-gold-300'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
              </button>
            )
          })}
        </animated.div>
      )}
    </section>
  )
}
