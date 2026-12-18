import { useEffect, useRef, useState } from 'react'
import { Map, X } from 'lucide-react'
import { useAppStore, useShallow, compassListeners } from '@vr/state'
import { loadCubemapTier, prefetchCubemap } from '@vr/engine-3d'
import { APARTMENT_1PN_ROOMS, APARTMENT_2PN_ROOMS } from '@vr/data-fenica'

export function ApartmentMinimap() {
  const { mode, activeModal, roomId, setRoomId, triggerSceneTransition } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      activeModal: s.activeModal,
      roomId: s.apartmentRoomId,
      setRoomId: s.setApartmentRoomId,
      triggerSceneTransition: s.triggerSceneTransition,
    }))
  )
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const coneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fn = (yawDeg: number) => {
      if (coneRef.current) {
        coneRef.current.style.transform = `translate(-50%, -50%) rotate(${-yawDeg}deg)`
      }
    }
    compassListeners.add(fn)
    return () => {
      compassListeners.delete(fn)
    }
  }, [])

  useEffect(() => {
    setHoveredId(null)
  }, [mode, open])

  if ((mode !== 'apartment-1pn' && mode !== 'apartment-2pn') || activeModal !== null) return null

  const is1pn = mode === 'apartment-1pn'
  const rooms = is1pn ? APARTMENT_1PN_ROOMS : APARTMENT_2PN_ROOMS
  const imgSrc = is1pn ? '/images/minimap/1pn.webp' : '/images/minimap/2pn.webp'
  const activeRoom = rooms.find((r) => r.id === roomId) || rooms[0]

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass-pill interactive-pill fixed top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-30 flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-gold-300 sm:top-4 sm:left-4"
      >
        <Map className="h-3.5 w-3.5" />
        <span>Sơ đồ {is1pn ? '1PN+' : '2PN'}</span>
      </button>
    )
  }

  return (
    <div className="glass-surface fixed top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-30 w-44 rounded-2xl p-2 sm:top-4 sm:left-4 sm:w-52 2xl:w-60">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[10px] font-bold tracking-wider text-gold-300 uppercase">
          Sơ đồ căn {is1pn ? '1PN+' : '2PN'}
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Thu gọn sơ đồ"
          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:bg-gold-500 hover:text-navy-950 active:scale-95"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="relative w-full rounded-xl bg-white/95 p-1">
        <img src={imgSrc} alt={`Sơ đồ mặt bằng ${is1pn ? '1PN+' : '2PN'}`} className="block w-full h-auto rounded-lg select-none" draggable={false} />

        {/* Radar view cone on active room */}
        {activeRoom?.mapPos && (
          <div
            ref={coneRef}
            style={{
              left: `${activeRoom.mapPos[0]}%`,
              top: `${activeRoom.mapPos[1]}%`,
              transform: `translate(-50%, -50%) rotate(${activeRoom.initialYaw ?? 0}deg)`,
            }}
            className="pointer-events-none absolute h-12 w-12 will-change-transform"
          >
            <svg viewBox="0 0 64 64" className="h-full w-full">
              <path d="M32 32 L12 8 A32 32 0 0 1 52 8 Z" fill="rgba(16, 185, 129, 0.42)" />
            </svg>
          </div>
        )}

        {/* Clickable room radar dots */}
        {rooms.map((r, i) => {
          if (!r.mapPos) return null
          const active = r.id === roomId
          const isHovered = hoveredId === r.id
          return (
            <button
              key={r.id}
              type="button"
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') setHoveredId(r.id)
                if (!active) prefetchCubemap(r.basePath, undefined, true)
              }}
              onPointerDown={() => {
                if (!active) prefetchCubemap(r.basePath, undefined, true)
              }}
              onPointerLeave={() => setHoveredId((cur) => (cur === r.id ? null : cur))}
              onFocus={() => setHoveredId(r.id)}
              onBlur={() => setHoveredId((cur) => (cur === r.id ? null : cur))}
              onClick={() => {
                if (r.id === roomId) return
                triggerSceneTransition({
                  label: r.name,
                  preload: () => loadCubemapTier(r.basePath, 'preview'),
                  onMidpoint: () => setRoomId(r.id),
                })
              }}
              aria-label={`${String(i + 1).padStart(2, '0')} • ${r.name}`}
              style={{ left: `${r.mapPos[0]}%`, top: `${r.mapPos[1]}%` }}
              className={`absolute -mt-2 -ml-2 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-[7px] font-black shadow transition-transform duration-200 ${
                active
                  ? 'z-30 scale-125 bg-gold-500 text-navy-950 ring-2 ring-navy-900'
                  : isHovered
                    ? 'z-30 scale-130 bg-gold-400 text-navy-950 ring-2 ring-white'
                    : 'z-10 bg-sky-600/90 text-white ring-1 ring-white hover:scale-125 hover:bg-gold-400 hover:text-navy-950'
              }`}
            >
              {active && (
                <span aria-hidden="true" className="animate-vr-ripple pointer-events-none absolute -inset-1 rounded-full border border-gold-500" />
              )}
              {i + 1}
              {isHovered && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2 left-1/2 z-40 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-gold-300/70 bg-navy-950/95 px-2 py-0.5 text-[9px] font-bold text-gold-300 shadow-xl backdrop-blur-md"
                >
                  {r.shortName}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
