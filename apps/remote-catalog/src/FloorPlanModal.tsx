import { useEffect, useMemo, useState } from 'react'
import { Building2, Compass, Eye, Glasses, Layers, Maximize2, MessageSquare, X } from 'lucide-react'
import { SpringModal, PanZoomImage, TabPills } from '@vr/ui-kit'
import {
  BUILDING_FLOORS,
  DEFAULT_FLOOR_FOR_GROUP,
  FLOOR_GROUPS,
  UTILITIES_FLOOR_1,
  UTILITIES_FLOOR_2,
  formatFloorUnitCode,
  getFloorGroup,
  getFloorLevel,
  getFloorPins,
  getUnitCategoryKey,
  getUnitDetailImage,
  getUnitVrMode,
  translateDirectionVi,
  translateViewVi,
  type FloorGroup,
  type FloorUnit,
} from '@vr/data-fenica'
import { useAppStore, useShallow } from '@vr/state'

function navigateApp(path: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('fenica:navigate', { detail: path }))
}

export default function FloorPlanModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    preselectedUnitId,
    preselectedFloorIndex,
    openBuildingExplorer,
    openModal,
    setPreselectedLeadUnitType,
  } = useAppStore(
    useShallow((s) => ({
      preselectedUnitId: s.preselectedUnitId,
      preselectedFloorIndex: s.preselectedFloorIndex,
      openBuildingExplorer: s.openBuildingExplorer,
      openModal: s.openModal,
      setPreselectedLeadUnitType: s.setPreselectedLeadUnitType,
    }))
  )

  const [floorIndex, setFloorIndex] = useState<number>(3)
  const [blockFilter, setBlockFilter] = useState<'all' | 'A' | 'B'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | '1pn' | '1pn+' | '2pn' | '3pn'>('all')
  const [layoutTab, setLayoutTab] = useState<'detail' | 'locator'>('detail')
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [hoveredCode, setHoveredCode] = useState<string | null>(null)

  const level = useMemo(() => getFloorLevel(floorIndex), [floorIndex])
  const group: FloorGroup | null = useMemo(
    () => (level.groupId ? getFloorGroup(level.groupId) : null),
    [level.groupId]
  )
  const allUnits: FloorUnit[] = useMemo(() => group?.units || [], [group])
  const unitMap = useMemo(() => new Map(allUnits.map((u) => [u.code, u])), [allUnits])
  const pins = useMemo(() => getFloorPins(level.groupId), [level.groupId])

  const filteredUnits = useMemo(() => {
    return allUnits.filter((u) => {
      if (blockFilter !== 'all' && !u.code.startsWith(`${blockFilter}-`)) return false
      if (typeFilter !== 'all' && getUnitCategoryKey(u.type) !== typeFilter) return false
      return true
    })
  }, [allUnits, blockFilter, typeFilter])

  const [unitCode, setUnitCode] = useState<string>('A-01')
  const unit = useMemo(
    () => unitMap.get(unitCode) || filteredUnits[0] || allUnits[0] || null,
    [unitMap, unitCode, filteredUnits, allUnits]
  )

  useEffect(() => {
    if (!open) return
    if (preselectedFloorIndex !== null) {
      setFloorIndex(preselectedFloorIndex)
    } else if (preselectedUnitId) {
      setFloorIndex(3)
    }
    if (preselectedUnitId) {
      setBlockFilter('all')
      setTypeFilter('all')
      setUnitCode(preselectedUnitId)
    }
  }, [open, preselectedFloorIndex, preselectedUnitId])

  useEffect(() => {
    setHoveredCode(null)
    if (!level.blockAHasUnits && blockFilter === 'A') setBlockFilter('all')
    if (!level.blockBHasUnits && blockFilter === 'B') setBlockFilter('all')
  }, [level.index, level.blockAHasUnits, level.blockBHasUnits, blockFilter])

  useEffect(() => {
    if (!lightboxOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        setLightboxOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [lightboxOpen])

  const handleGroupChange = (groupId: FloorGroup['id']) => {
    setBlockFilter('all')
    setTypeFilter('all')
    setFloorIndex(DEFAULT_FLOOR_FOR_GROUP[groupId])
  }

  const handleFloorChange = (idx: number) => {
    setFloorIndex(idx)
  }

  const activeGroupId = level.groupId ?? 'floor-1'
  const detailImage = unit ? getUnitDetailImage(unit) : null
  const locatorImage = unit?.room3dImage || detailImage
  const shownLayoutImage = layoutTab === 'locator' && locatorImage ? locatorImage : detailImage
  const vrMode = unit ? getUnitVrMode(unit) : null
  const fullUnitCode = unit ? formatFloorUnitCode(level.label, unit.code) : ''

  const utilitiesList = level.index === 1 ? UTILITIES_FLOOR_1 : UTILITIES_FLOOR_2
  const utilitiesOffset = level.index === 1 ? 1 : 16

  return (
    <>
      <SpringModal
        open={open}
        onClose={onClose}
        title="Mặt bằng điển hình"
        subtitle="Chọn từng tầng (1 – 22) và mã căn hộ để xem chi tiết diện tích, layout nội thất & VR 360°"
        maxWidth="max-w-7xl 2xl:max-w-[88vw]"
      >
        <div className="flex flex-col gap-3">
          {/* Top row: Floor group tabs + 3D Floor Cut launcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabPills
              options={FLOOR_GROUPS.map((f) => ({ id: f.id, label: f.name }))}
              value={activeGroupId}
              onChange={handleGroupChange}
            />
            <button
              type="button"
              onClick={() => openBuildingExplorer({ floor: level.index, unitCode: unit?.code ?? null })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gold-400/45 bg-gold-500/15 px-3.5 py-1.5 text-xs font-bold text-gold-300 transition hover:bg-gold-500 hover:text-navy-950 active:scale-95"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xem 3D cắt tầng {level.label}</span>
            </button>
          </div>

          {/* Individual floor selector strip (Tầng 1 .. 12, 12A, 14 .. 22) */}
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#060d16]/70 px-2.5 py-1.5">
            <span className="shrink-0 text-[10px] font-bold tracking-wider text-gold-300/90 uppercase">
              Chọn tầng
            </span>
            <div className="custom-scrollbar flex items-center gap-1 overflow-x-auto py-0.5">
              {BUILDING_FLOORS.map((f) => {
                const active = f.index === level.index
                const isUtil = f.kind === 'utilities'
                return (
                  <button
                    key={f.index}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleFloorChange(f.index)}
                    title={f.title}
                    className={`h-7 min-w-[2rem] shrink-0 cursor-pointer rounded-lg px-2 text-[11px] font-bold transition active:scale-95 ${
                      active
                        ? 'bg-gold-500 text-navy-950 shadow-sm shadow-gold-500/30'
                        : isUtil
                          ? 'border border-teal-400/25 bg-teal-500/10 text-teal-200 hover:border-teal-300/60 hover:bg-teal-500/20'
                          : 'border border-white/10 bg-navy-900/60 text-slate-300 hover:border-gold-400/40 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] 2xl:grid-cols-[1fr_25rem]">
            {/* Left: Interactive 2D floor plan */}
            <div className="relative h-[42dvh] min-h-[240px] overflow-hidden rounded-2xl border border-white/10 sm:h-[52dvh] lg:h-[58dvh] 2xl:h-[64dvh]">
              <PanZoomImage
                key={level.image}
                src={level.image}
                alt={level.title}
                minScale={0.8}
                maxScale={4}
                imgClassName="max-h-[40dvh] sm:max-h-[50dvh] lg:max-h-[56dvh] 2xl:max-h-[62dvh]"
              >
                {level.kind === 'residential' &&
                  pins.map((p) => {
                    if (!p.rect) return null
                    const [rx, ry, rw, rh] = p.rect
                    const active = unit?.code === p.id
                    const isHovered = hoveredCode === p.id
                    const info = unitMap.get(p.id)
                    if (!info) return null
                    const dimmed =
                      (blockFilter !== 'all' && !p.id.startsWith(`${blockFilter}-`)) ||
                      (typeFilter !== 'all' && getUnitCategoryKey(info.type) !== typeFilter)
                    return (
                      <button
                        key={`rect-${p.id}`}
                        type="button"
                        onPointerEnter={(e) => {
                          if (e.pointerType !== 'touch') setHoveredCode(p.id)
                        }}
                        onPointerLeave={() => setHoveredCode((cur) => (cur === p.id ? null : cur))}
                        onFocus={() => setHoveredCode(p.id)}
                        onBlur={() => setHoveredCode((cur) => (cur === p.id ? null : cur))}
                        onClick={(e) => {
                          e.stopPropagation()
                          setUnitCode(p.id)
                        }}
                        style={{
                          left: `${(rx / 8000) * 100}%`,
                          top: `${(ry / 4500) * 100}%`,
                          width: `${(rw / 8000) * 100}%`,
                          height: `${(rh / 4500) * 100}%`,
                        }}
                        aria-label={`Chọn căn hộ ${p.id}${info.type ? ` (${info.type})` : ''}`}
                        className={`group absolute cursor-pointer rounded-[2px] transition-all duration-200 ${
                          dimmed ? 'opacity-25' : ''
                        } ${
                          isHovered
                            ? 'z-15 border-2 border-[#fff3c4] bg-gold-300/32 shadow-[0_0_24px_rgba(247,225,160,0.75)]'
                            : active
                              ? 'z-10 border border-gold-300/90 bg-gold-400/20 shadow-[0_0_14px_rgba(212,174,111,0.45)]'
                              : 'z-[5] border border-transparent bg-transparent hover:border-[#fff3c4]'
                        }`}
                      >
                        {isHovered && (
                          <span className="pointer-events-none absolute -top-2 left-1/2 z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-gold-300/70 bg-navy-950/95 px-2 py-0.5 text-[10px] font-bold text-gold-300 shadow-xl backdrop-blur-md">
                            {p.id}
                            {info.builtUpArea ? ` • ${info.builtUpArea} m²` : ''}
                          </span>
                        )}
                      </button>
                    )
                  })}
                {level.kind === 'residential' &&
                  pins.map((p) => {
                    const info = unitMap.get(p.id)
                    if (!info) return null
                    const active = unit?.code === p.id
                    const isHovered = hoveredCode === p.id
                    const dimmed =
                      (blockFilter !== 'all' && !p.id.startsWith(`${blockFilter}-`)) ||
                      (typeFilter !== 'all' && getUnitCategoryKey(info.type) !== typeFilter)
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onPointerEnter={(e) => {
                          if (e.pointerType !== 'touch') setHoveredCode(p.id)
                        }}
                        onPointerLeave={() => setHoveredCode((cur) => (cur === p.id ? null : cur))}
                        onClick={(e) => {
                          e.stopPropagation()
                          setUnitCode(p.id)
                        }}
                        style={{ left: `${(p.x / 8000) * 100}%`, top: `${(p.y / 4500) * 100}%` }}
                        title={`Căn hộ ${p.id}`}
                        className={`absolute -mt-2.5 -ml-2.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[8px] font-black shadow transition ${
                          dimmed ? 'opacity-25' : ''
                        } ${
                          active || isHovered
                            ? 'z-20 scale-125 bg-gold-400 text-navy-950 ring-2 ring-white'
                            : 'z-15 bg-navy-900/90 text-gold-300 ring-1 ring-gold-400/60 hover:bg-gold-500 hover:text-navy-950'
                        }`}
                      >
                        {p.id.split('-')[1]}
                      </button>
                    )
                  })}
              </PanZoomImage>
            </div>

            {/* Right panel: Utilities list (floors 1-2) OR apartment inspector (floors 3-22) */}
            {level.kind === 'utilities' ? (
              <div className="custom-scrollbar flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-[#060d16]/70 p-4 lg:max-h-[58dvh] lg:overflow-y-auto 2xl:max-h-[64dvh]">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="text-base font-black text-white">Tiện ích Tầng {level.label}</h3>
                  <span className="rounded-lg bg-teal-500/20 px-2 py-0.5 text-[11px] font-bold text-teal-200">
                    {utilitiesList.length} tiện ích
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                  {utilitiesList.map((name, i) => (
                    <li
                      key={`${level.index}-${name}-${i}`}
                      className="flex items-center gap-2.5 rounded-xl border border-white/5 bg-navy-900/50 px-3 py-1.5 text-xs font-medium text-slate-100"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-500/20 font-mono text-[10px] font-bold text-gold-300">
                        {String(utilitiesOffset + i).padStart(2, '0')}
                      </span>
                      <span>{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : unit ? (
              <div className="custom-scrollbar flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-[#060d16]/70 p-3.5 lg:max-h-[58dvh] lg:overflow-y-auto 2xl:max-h-[64dvh]">
                {/* Quick Block & Type filters */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
                  {level.blockAHasUnits && level.blockBHasUnits ? (
                    <div className="flex items-center gap-1">
                      {(['all', 'A', 'B'] as const).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBlockFilter(b)}
                          className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                            blockFilter === b
                              ? 'bg-gold-500/25 text-gold-300 ring-1 ring-gold-400/50'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {b === 'all' ? 'Cả 2 tháp' : `Tháp ${b}`}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="rounded-md bg-gold-500/15 px-2 py-0.5 text-[10px] font-bold text-gold-300 ring-1 ring-gold-400/35">
                      Chỉ Tháp {level.blockBHasUnits ? 'B' : 'A'} • Tháp {level.blockBHasUnits ? 'A' : 'B'} mái kỹ thuật
                    </span>
                  )}
                  <div className="flex items-center gap-1">
                    {(['all', '1pn', '1pn+', '2pn', '3pn'] as const)
                      .filter((t) => t === 'all' || allUnits.some((u) => getUnitCategoryKey(u.type) === t))
                      .map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTypeFilter(t)}
                          className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase transition ${
                            typeFilter === t
                              ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50'
                              : 'bg-white/5 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t === 'all' ? 'Tất cả' : t}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Unit chips */}
                <div className="flex shrink-0 items-center justify-between text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  <span>Chọn mã căn ({filteredUnits.length}/{allUnits.length})</span>
                  <span className="text-gold-300/80">Cuộn ngang →</span>
                </div>
                <div className="custom-scrollbar flex shrink-0 gap-1.5 overflow-x-auto pb-1.5 pr-6 [mask-image:linear-gradient(to_right,black_88%,transparent)]">
                  {filteredUnits.map((u) => (
                    <button
                      key={u.code}
                      type="button"
                      onClick={() => setUnitCode(u.code)}
                      className={`h-8 shrink-0 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition active:scale-95 ${
                        unit.code === u.code
                          ? 'bg-gold-500 text-navy-950 shadow-sm shadow-gold-500/30'
                          : 'border border-white/10 bg-navy-900/60 text-slate-300 hover:border-gold-400/40 hover:text-white'
                      }`}
                    >
                      {u.code}
                    </button>
                  ))}
                  {filteredUnits.length === 0 && (
                    <span className="py-1 text-xs text-slate-400">Không có căn phù hợp bộ lọc.</span>
                  )}
                </div>

                {/* Unit heading */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-xl font-black text-white">Căn {unit.code}</h3>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                      {fullUnitCode}
                    </span>
                  </div>
                  {unit.type && (
                    <span className="rounded-lg bg-gold-500/20 px-2 py-0.5 text-xs font-bold text-gold-300">
                      {unit.type}
                    </span>
                  )}
                </div>

                {/* Specs grid */}
                <div className="grid shrink-0 grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/10 bg-navy-900/60 p-2.5">
                    <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">DT Tim tường</div>
                    <div className="mt-0.5 text-base font-black text-gold-300">
                      {unit.builtUpArea || '--'} <span className="text-xs font-semibold">m²</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-navy-900/60 p-2.5">
                    <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">DT Thông thủy</div>
                    <div className="mt-0.5 text-base font-black text-gold-300">
                      {unit.carpetArea || '--'} <span className="text-xs font-semibold">m²</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-navy-900/45 px-2.5 py-2">
                    <Compass className="h-3.5 w-3.5 shrink-0 text-gold-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">Hướng</div>
                      <div className="truncate text-xs font-bold text-slate-100">
                        {translateDirectionVi(unit.direction)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-navy-900/45 px-2.5 py-2">
                    <Eye className="h-3.5 w-3.5 shrink-0 text-teal-300" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">Tầm nhìn</div>
                      <div className="truncate text-xs font-bold text-slate-100">{translateViewVi(unit.view)}</div>
                    </div>
                  </div>
                </div>

                {/* Layout preview + toggle */}
                {shownLayoutImage && (
                  <div className="flex shrink-0 flex-col rounded-xl border border-white/10 bg-white/95 p-2">
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setLayoutTab('detail')}
                          className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                            layoutTab === 'detail'
                              ? 'bg-navy-900 text-gold-300'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          Layout nội thất
                        </button>
                        {locatorImage && locatorImage !== detailImage && (
                          <button
                            type="button"
                            onClick={() => setLayoutTab('locator')}
                            className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                              layoutTab === 'locator'
                                ? 'bg-navy-900 text-gold-300'
                                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                            }`}
                          >
                            Vị trí tầng
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        aria-label={`Phóng to layout căn ${unit.code}`}
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-navy-900/10 text-navy-900 transition hover:bg-navy-900 hover:text-white"
                      >
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="cursor-zoom-in overflow-hidden rounded-lg"
                    >
                      <img
                        src={shownLayoutImage}
                        alt={`Layout 3D ${unit.code}`}
                        loading="lazy"
                        className="max-h-36 w-full object-contain"
                      />
                    </button>
                    <span className="mt-1 text-center text-[9px] text-slate-500 italic">
                      * Bấm vào hình để phóng to • Hình ảnh mang tính tham khảo
                    </span>
                  </div>
                )}

                {/* Action buttons */}
                <div className="mt-auto grid shrink-0 grid-cols-1 gap-1.5 pt-1">
                  {vrMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose()
                        navigateApp(vrMode === 'apartment-2pn' ? '/can-ho/2pn' : '/can-ho/1pn')
                      }}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 px-3 py-2 text-xs font-extrabold text-navy-950 shadow-md shadow-gold-500/20 transition hover:brightness-110 active:scale-[0.98]"
                    >
                      <Glasses className="h-4 w-4" aria-hidden="true" />
                      <span>Tham quan VR 360° ({vrMode === 'apartment-2pn' ? '2PN' : '1PN+'})</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-300">
                      <Building2 className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
                      <span>Căn 3PN — Bấm ảnh trên để xem layout chi tiết</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPreselectedLeadUnitType(getUnitCategoryKey(unit.type))
                      openModal('lead')
                    }}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-navy-900/80 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-gold-400/50 hover:text-gold-300 active:scale-[0.98]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Đăng ký tư vấn căn {fullUnitCode}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-sm text-slate-300">
                Đang cập nhật thông số chi tiết cho tầng này.
              </div>
            )}
          </div>
        </div>
      </SpringModal>

      {/* Full-screen zoomable layout lightbox */}
      {lightboxOpen && shownLayoutImage && unit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Layout chi tiết căn ${unit.code}`}
          className="fixed inset-0 z-[130] flex flex-col items-center justify-center bg-[#04080f]/95 p-4 backdrop-blur-xl"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="mb-3 flex w-full max-w-5xl items-center justify-between" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm font-bold text-gold-300">
              Căn {unit.code} ({fullUnitCode}) — {unit.type} • {unit.builtUpArea} m² tim tường / {unit.carpetArea} m² thông thủy
            </div>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Đóng ảnh toàn màn hình"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-gold-500 hover:text-navy-950"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div
            className="h-[80dvh] w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <PanZoomImage src={shownLayoutImage} alt={`Layout chi tiết ${unit.code}`} minScale={0.8} maxScale={5} />
          </div>
        </div>
      )}
    </>
  )
}
