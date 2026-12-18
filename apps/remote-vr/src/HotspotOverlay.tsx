import { useEffect, useMemo } from 'react'
import { ArrowUpCircle, ChevronUp, MapPin, Train } from 'lucide-react'
import { useAppStore, useShallow, pinDomRegistry, pinRegistryListeners } from '@vr/state'
import type { ProjectedPin } from '@vr/contracts'
import {
  loadCubemapTier,
  loadEquirectTier,
  prefetchCubemap,
  prefetchEquirect,
  yawPitchToVec3,
} from '@vr/engine-3d'
import { realityScenesRaw, ROOM_BY_ID } from '@vr/data-fenica'
import type { RoadLineData } from './ProjectModelScene'

interface RealityHotspot {
  id: string
  type: 'info' | 'scene'
  position: [number, number, number]
  title: string
  description?: string
  lineHeight?: number
  textColor?: string
  icon?: string
  targetSceneId?: string
}

interface RealityScene {
  id: string
  hotspots: RealityHotspot[]
  lines?: RoadLineData[]
}

const realityScenes = realityScenesRaw as unknown as RealityScene[]

const pinRefCallbacks = new Map<string, (el: HTMLElement | null) => void>()

function bindPin(id: string) {
  let cb = pinRefCallbacks.get(id)
  if (!cb) {
    cb = (el: HTMLElement | null) => {
      if (el) {
        if (!el.dataset.pinInit) {
          el.dataset.pinInit = '1'
          if (el.classList.contains('vr-pin-nav')) {
            el.dataset.offscreen = 'true'
            el.style.visibility = 'visible'
          } else {
            el.style.visibility = 'hidden'
          }
        }
        pinDomRegistry.set(id, el)
        pinRegistryListeners.forEach((fn) => fn())
      } else {
        pinDomRegistry.delete(id)
      }
    }
    pinRefCallbacks.set(id, cb)
  }
  return cb
}

function prefetchRealityScene(targetSceneId?: string) {
  if (!targetSceneId) return
  const target = realityScenes.find((s) => s.id === targetSceneId) as
    | (RealityScene & { imageBase?: string })
    | undefined
  if (target?.imageBase) prefetchEquirect(target.imageBase, true)
}

function isKeyboardFocus(el: EventTarget & HTMLElement): boolean {
  try {
    return el.matches(':focus-visible')
  } catch {
    return false
  }
}

export function useActiveProjectedPins(): ProjectedPin[] {
  const { mode, showHotspots, activeModal, realitySceneId, virtualRoomId, apartmentRoomId } =
    useAppStore(
      useShallow((s) => ({
        mode: s.mode,
        showHotspots: s.showHotspots,
        activeModal: s.activeModal,
        realitySceneId: s.realitySceneId,
        virtualRoomId: s.virtualRoomId,
        apartmentRoomId: s.apartmentRoomId,
      }))
    )

  return useMemo(() => {
    if (!showHotspots || mode === 'location' || activeModal !== null) return []

    if (mode === 'reality') {
      const scene = realityScenes.find((s) => s.id === realitySceneId) || realityScenes[0]
      const out: ProjectedPin[] = []
      // Priority: scene jumps -> Metro stations -> highlighted landmarks -> standard landmarks
      const sorted = [...scene.hotspots].sort((a, b) => {
        const pa = a.type === 'scene' ? 3 : a.icon === 'train' ? 2.5 : a.textColor ? 2 : 1
        const pb = b.type === 'scene' ? 3 : b.icon === 'train' ? 2.5 : b.textColor ? 2 : 1
        return pb - pa
      })
      sorted.forEach((h) => {
        out.push({ id: h.id, position: h.position, kind: h.type === 'scene' ? 'nav' : 'landmark' })
      })
      return out
    }

    const activeId = mode === 'virtual' ? virtualRoomId : apartmentRoomId
    const room = ROOM_BY_ID[activeId] || ROOM_BY_ID['tong-quan']
    return room.hotspots.map((h) => ({
      id: h.id,
      position: yawPitchToVec3(h.yaw, h.pitch, 70),
      kind: 'nav',
    }))
  }, [mode, showHotspots, activeModal, realitySceneId, virtualRoomId, apartmentRoomId])
}

export function HotspotOverlay() {
  const {
    mode,
    showHotspots,
    showModel3D,
    activeModal,
    realitySceneId,
    setRealitySceneId,
    virtualRoomId,
    setVirtualRoomId,
    apartmentRoomId,
    setApartmentRoomId,
    openModal,
    setHoveredUnitId,
    lookAt,
    lookAtVec3,
    setFocusedPinId,
    isTransitioning,
    triggerSceneTransition,
  } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      showHotspots: s.showHotspots,
      showModel3D: s.showModel3D,
      activeModal: s.activeModal,
      realitySceneId: s.realitySceneId,
      setRealitySceneId: s.setRealitySceneId,
      virtualRoomId: s.virtualRoomId,
      setVirtualRoomId: s.setVirtualRoomId,
      apartmentRoomId: s.apartmentRoomId,
      setApartmentRoomId: s.setApartmentRoomId,
      openModal: s.openModal,
      setHoveredUnitId: s.setHoveredUnitId,
      lookAt: s.lookAt,
      lookAtVec3: s.lookAtVec3,
      setFocusedPinId: s.setFocusedPinId,
      isTransitioning: s.sceneTransition !== null,
      triggerSceneTransition: s.triggerSceneTransition,
    }))
  )

  useEffect(() => {
    if (mode !== 'reality' || !showModel3D || activeModal !== null) {
      setHoveredUnitId(null)
    }
  }, [mode, showModel3D, activeModal, setHoveredUnitId])

  if (!showHotspots || mode === 'location' || activeModal !== null) return null

  if (mode === 'reality') {
    const scene = realityScenes.find((s) => s.id === realitySceneId) || realityScenes[0]
    return (
      <section
        id="vr-hotspots"
        aria-label="Các điểm tương tác trong không gian thực tế"
        className={`pointer-events-none fixed inset-0 z-10 overflow-hidden transition-opacity duration-150 ${
          isTransitioning ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Landmark, Metro VIP & scene-jump pins */}
        {scene.hotspots.map((h) => {
          const isSceneJump = h.type === 'scene'
          const isTrain = !isSceneJump && h.icon === 'train'
          const stemPx = Math.min(Math.max(Math.round((h.lineHeight ?? 80) * 0.3), isTrain ? 26 : 18), 72)

          const content = isTrain ? (
            <>
              <div className="metro-station-pill relative flex items-center gap-2 overflow-hidden whitespace-nowrap rounded-2xl border border-[#5eead4]/85 bg-gradient-to-r from-[#06222c]/95 via-[#0a3340]/95 to-[#071f2b]/95 px-2.5 py-1.5 text-left ring-1 ring-gold-300/45 backdrop-blur-xl transition-transform duration-200 group-hover:scale-105 group-hover:border-white">
                {/* Subtle sweeping diagonal metallic sheen */}
                <span
                  aria-hidden="true"
                  className="animate-metro-badge-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />
                {/* Luminous cyan-teal train emblem */}
                <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5eead4] via-[#14b8a6] to-[#0891b2] text-navy-950 shadow-[0_0_16px_rgba(45,212,191,0.85),inset_0_1px_1px_rgba(255,255,255,0.75)]">
                  <Train className="h-3.5 w-3.5 stroke-[2.4]" aria-hidden="true" />
                </span>
                <div className="relative leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-extrabold tracking-wide text-[#fde68a] drop-shadow-sm sm:text-xs">
                      {h.title}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="rounded bg-[#2dd4bf]/22 px-1 py-px text-[8px] font-black tracking-widest text-[#99f6e4] uppercase ring-1 ring-[#5eead4]/40">
                      TOD
                    </span>
                    {h.description && (
                      <span className="text-[10px] font-bold text-white">{h.description}</span>
                    )}
                  </div>
                </div>
              </div>
              <div
                aria-hidden="true"
                className="w-[1.5px] bg-gradient-to-b from-[#5eead4] via-[#2dd4bf]/80 to-gold-300/35 shadow-[0_0_8px_rgba(45,212,191,0.75)]"
                style={{ height: `${stemPx}px` }}
              />
              <div aria-hidden="true" className="relative flex h-5 w-5 items-center justify-center">
                <span className="animate-vr-ripple absolute inset-0 rounded-full border border-[#5eead4] bg-[#2dd4bf]/25" />
                <span className="animate-vr-ripple-delay absolute inset-0 rounded-full border border-gold-300/80" />
                <span className="relative h-2.5 w-2.5 rounded-full bg-[#5eead4] ring-2 ring-white shadow-[0_0_14px_#2dd4bf]" />
              </div>
            </>
          ) : (
            <>
              <div
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-left shadow-xl backdrop-blur-md transition-colors ${
                  isSceneJump
                    ? 'border-gold-300 bg-gradient-to-r from-gold-500 to-gold-600 text-navy-950'
                    : 'border-white/22 bg-[#0b1622]/88 text-white group-hover:border-gold-400'
                }`}
              >
                {isSceneJump ? (
                  <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <MapPin className="h-3 w-3 shrink-0 text-gold-400" aria-hidden="true" />
                )}
                <div className="leading-tight">
                  <div
                    className="text-[10px] font-bold tracking-wide sm:text-[11px]"
                    style={!isSceneJump && h.textColor ? { color: h.textColor } : undefined}
                  >
                    {h.title}
                  </div>
                  {h.description && (
                    <div className={`text-[9px] font-medium ${isSceneJump ? 'text-navy-950/80' : 'text-slate-300'}`}>
                      {h.description}
                    </div>
                  )}
                </div>
              </div>
              <div
                aria-hidden="true"
                className="w-px bg-gradient-to-b from-white/90 to-white/20"
                style={{ height: `${stemPx}px` }}
              />
              <div aria-hidden="true" className="relative flex h-3 w-3 items-center justify-center">
                <span className="animate-hotspot-pulse absolute inset-0 rounded-full bg-gold-400/70" />
                <span className="relative h-2 w-2 rounded-full border border-white bg-gold-300 shadow" />
              </div>
            </>
          )

          return (
            <div
              key={h.id}
              ref={bindPin(h.id)}
              className={`absolute top-0 left-0 will-change-transform ${
                isSceneJump ? 'vr-pin-nav z-25 focus-within:z-30' : isTrain ? 'z-20 hover:z-30 focus-within:z-30' : 'z-10'
              }`}
            >
              {isSceneJump ? (
                <button
                  type="button"
                  aria-label={`Chuyển góc nhìn tới ${h.title}${h.description ? ` — ${h.description}` : ''}`}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    prefetchRealityScene(h.targetSceneId)
                  }}
                  onPointerEnter={() => prefetchRealityScene(h.targetSceneId)}
                  onFocus={(e) => {
                    setFocusedPinId(h.id)
                    if (isKeyboardFocus(e.currentTarget)) lookAtVec3(h.position)
                  }}
                  onBlur={() => setFocusedPinId(null)}
                  onClick={
                    h.targetSceneId
                      ? () => {
                          const targetScene = realityScenes.find((s) => s.id === h.targetSceneId) as
                            | (RealityScene & { imageBase?: string })
                            | undefined
                          triggerSceneTransition({
                            position: h.position,
                            label: h.title,
                            preload: targetScene?.imageBase
                              ? () => loadEquirectTier(targetScene.imageBase!, 'preview')
                              : undefined,
                            onMidpoint: () => setRealitySceneId(h.targetSceneId!),
                          })
                        }
                      : undefined
                  }
                  className="pointer-events-auto group flex -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center rounded-xl transition-transform duration-200 hover:scale-105 hover:-translate-y-[calc(100%+3px)] focus-visible:scale-105"
                >
                  {content}
                </button>
              ) : isTrain ? (
                <button
                  type="button"
                  title={`Xem quy hoạch ${h.title}`}
                  aria-label={`${h.title}${h.description ? ` — ${h.description}` : ''} (bấm xem bản đồ hạ tầng Metro)`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    openModal('blueprint')
                  }}
                  className="pointer-events-auto group flex -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center rounded-2xl transition-transform duration-200 hover:-translate-y-[calc(100%+4px)] focus-visible:scale-105"
                >
                  {content}
                </button>
              ) : (
                <div className="pointer-events-none group flex -translate-x-1/2 -translate-y-full flex-col items-center">
                  {content}
                </div>
              )}
            </div>
          )
        })}
      </section>
    )
  }

  const activeId = mode === 'virtual' ? virtualRoomId : apartmentRoomId
  const room = ROOM_BY_ID[activeId] || ROOM_BY_ID['tong-quan']
  const goRoom = (targetId: string, yaw: number, pitch: number, label: string) => {
    setFocusedPinId(null)
    const targetRoom = ROOM_BY_ID[targetId]
    triggerSceneTransition({
      yaw,
      pitch,
      label,
      preload: targetRoom ? () => loadCubemapTier(targetRoom.basePath, 'preview') : undefined,
      onMidpoint: () => {
        if (mode === 'virtual') setVirtualRoomId(targetId as typeof virtualRoomId)
        else setApartmentRoomId(targetId)
      },
    })
  }

  return (
    <section
      id="vr-hotspots"
      aria-label={`Các điểm di chuyển trong ${room.name}`}
      className={`pointer-events-none fixed inset-0 z-10 overflow-hidden transition-opacity duration-150 ${
        isTransitioning ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {room.hotspots.map((h) => {
        const target = ROOM_BY_ID[h.targetRoomId]
        return (
          <div
            key={h.id}
            ref={bindPin(h.id)}
            className="vr-pin-nav absolute top-0 left-0 will-change-transform hover:z-30 focus-within:z-30"
          >
            <button
              type="button"
              onMouseEnter={() => {
                if (target?.basePath) prefetchCubemap(target.basePath, undefined, true)
              }}
              onTouchStart={() => {
                if (target?.basePath) prefetchCubemap(target.basePath, undefined, true)
              }}
              onPointerDown={(e) => {
                e.stopPropagation()
                if (target?.basePath) prefetchCubemap(target.basePath, undefined, true)
              }}
              onClick={(e) => {
                e.stopPropagation()
                goRoom(h.targetRoomId, h.yaw, h.pitch, h.label)
              }}
              onFocus={(e) => {
                setFocusedPinId(h.id)
                if (isKeyboardFocus(e.currentTarget)) lookAt(h.yaw, h.pitch)
              }}
              onBlur={() => setFocusedPinId(null)}
              aria-label={`Di chuyển tới ${h.label}`}
              className="pointer-events-auto group relative flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center rounded-full"
            >
              {/* White rounded hover preview card with thumbnail + gold label + pointer */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[calc(100%+14px)] left-1/2 w-46 -translate-x-1/2 translate-y-3 scale-92 rounded-2xl bg-white p-1.5 opacity-0 shadow-[0_18px_46px_rgba(0,0,0,0.5)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:scale-100 group-focus-visible:opacity-100"
              >
                {target?.thumb && (
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-200">
                    <img
                      src={target.thumb}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </div>
                )}
                <div className="px-1 pt-1.5 pb-0.5 text-center text-xs font-bold tracking-wide text-[#b88635]">
                  {h.label}
                </div>
                <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-white" />
              </div>

              {/* Subtle compact label when idle (fades out gracefully on hover/focus) */}
              <span className="mb-1.5 whitespace-nowrap rounded-full border border-white/28 bg-[#0b1622]/78 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-lg backdrop-blur-md transition-all duration-250 group-hover:-translate-y-1 group-hover:opacity-0 group-focus-visible:-translate-y-1 group-focus-visible:opacity-0">
                {h.label}
              </span>

              {/* Fluid luxury VR waypoint marker (dual sonar ripples + orbiting gold arc + glass core + floating chevron) */}
              <span
                aria-hidden="true"
                className="relative flex h-12 w-12 items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-115 group-focus-visible:scale-115 active:scale-92"
              >
                {/* Dual staggered soft sonar ripples */}
                <span className="animate-vr-ripple absolute inset-1.5 rounded-full border border-gold-300/75 bg-gold-300/15" />
                <span className="animate-vr-ripple-delay absolute inset-1.5 rounded-full border border-white/60" />

                {/* Soft radial golden bloom on hover */}
                <span className="absolute inset-0 rounded-full bg-gold-400/0 blur-md transition-colors duration-300 group-hover:bg-gold-300/45" />

                {/* Slow rotating delicate dashed gold orbit ring */}
                <svg
                  viewBox="0 0 48 48"
                  className="animate-vr-orbit absolute inset-0 h-full w-full text-gold-300/80 transition-opacity duration-300 group-hover:text-[#fff3c4]"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeDasharray="18 11 6 11"
                  />
                </svg>

                {/* Translucent frosted glass core */}
                <span className="relative flex h-8.5 w-8.5 items-center justify-center overflow-hidden rounded-full border border-white/85 bg-gradient-to-b from-white/35 via-gold-400/65 to-gold-600/90 text-navy-950 shadow-[0_6px_22px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.85)] backdrop-blur-md transition-all duration-300 group-hover:border-[#fff3c4] group-hover:from-[#fff3c4] group-hover:via-gold-400 group-hover:to-gold-600">
                  {/* Top glossy specular arc */}
                  <span className="pointer-events-none absolute inset-x-1 top-0.5 h-3 rounded-full bg-gradient-to-b from-white/65 to-transparent" />
                  {/* Floating stacked chevron gliding smoothly upward */}
                  <span className="animate-vr-float relative flex flex-col items-center justify-center -space-y-2.5 transition-transform duration-300 group-hover:-translate-y-0.5">
                    <ChevronUp className="h-4 w-4 stroke-[2.75]" />
                    <ChevronUp className="h-3 w-3 stroke-[2.25] opacity-55 transition-opacity duration-300 group-hover:opacity-95" />
                  </span>
                </span>
              </span>
            </button>
          </div>
        )
      })}
    </section>
  )
}
