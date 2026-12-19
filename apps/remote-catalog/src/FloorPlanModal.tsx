import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Building2,
  Compass,
  Eye,
  GitCompareArrows,
  Glasses,
  Heart,
  Layers,
  Maximize2,
  Search,
  Trash2,
  X,
} from 'lucide-react'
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
  getUnitModelInfo,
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
    savedUnits,
    toggleSavedUnit,
    clearSavedUnits,
  } = useAppStore(
    useShallow((s) => ({
      preselectedUnitId: s.preselectedUnitId,
      preselectedFloorIndex: s.preselectedFloorIndex,
      openBuildingExplorer: s.openBuildingExplorer,
      savedUnits: s.savedUnits,
      toggleSavedUnit: s.toggleSavedUnit,
      clearSavedUnits: s.clearSavedUnits,
    }))
  )

  const [viewMode, setViewMode] = useState<'plan' | 'search' | 'compare'>('plan')
  const [floorIndex, setFloorIndex] = useState<number>(3)
  const [blockFilter, setBlockFilter] = useState<'all' | 'A' | 'B'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | '1pn' | '1pn+' | '2pn' | '3pn'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchTier, setSearchTier] = useState<'all' | 'low' | 'mid' | 'high'>('all')
  const [searchBlock, setSearchBlock] = useState<'all' | 'A' | 'B'>('all')
  const [searchType, setSearchType] = useState<'all' | '1pn' | '1pn+' | '2pn' | '3pn'>('all')
  const [searchOnlyAvailable, setSearchOnlyAvailable] = useState(false)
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

  // Full building catalog across all 20 residential floors (for multi-floor search & side-by-side comparison)
  const allBuildingUnits = useMemo(() => {
    const out: { floorIndex: number; floorLabel: string; fullCode: string; unit: FloorUnit }[] = []
    for (const f of BUILDING_FLOORS) {
      if (f.kind !== 'residential' || !f.groupId) continue
      const g = getFloorGroup(f.groupId)
      if (!g) continue
      for (const u of g.units) {
        out.push({
          floorIndex: f.index,
          floorLabel: f.label,
          fullCode: formatFloorUnitCode(f.label, u.code),
          unit: u,
        })
      }
    }
    return out
  }, [])

  const searchResults = useMemo(() => {
    if (viewMode !== 'search') return []
    const normalizeText = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
    const tokens = normalizeText(searchQuery).trim().split(/\s+/).filter(Boolean)
    return allBuildingUnits.filter((item) => {
      if (searchBlock !== 'all' && !item.unit.code.startsWith(`${searchBlock}-`)) return false
      if (searchType !== 'all' && getUnitCategoryKey(item.unit.type) !== searchType) return false
      if (searchTier === 'low' && (item.floorIndex < 3 || item.floorIndex > 7)) return false
      if (searchTier === 'mid' && (item.floorIndex < 8 || item.floorIndex > 14)) return false
      if (searchTier === 'high' && item.floorIndex < 15) return false
      if (searchOnlyAvailable && item.unit.status && item.unit.status !== 'available') return false
      if (tokens.length > 0) {
        const compactType = item.unit.type.replace(/\s+/g, '')
        const catKey = getUnitCategoryKey(item.unit.type)
        const hay = normalizeText(
          `${item.fullCode} ${item.unit.code} ${item.unit.type} ${compactType} ${catKey} tang ${item.floorLabel} t${item.floorLabel} ${translateDirectionVi(item.unit.direction)} ${translateViewVi(item.unit.view)}`
        )
        if (!tokens.every((tok) => hay.includes(tok))) return false
      }
      return true
    })
  }, [viewMode, allBuildingUnits, searchQuery, searchBlock, searchType, searchTier, searchOnlyAvailable])

  const savedUnitDetails = useMemo(() => {
    return savedUnits
      .map((s) => allBuildingUnits.find((item) => item.floorIndex === s.floorIndex && item.unit.code === s.unitCode))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
  }, [savedUnits, allBuildingUnits])

  const isCurrentSaved = Boolean(
    unit && savedUnits.some((s) => s.floorIndex === level.index && s.unitCode === unit.code)
  )

  return (
    <>
      <SpringModal
        open={open}
        onClose={onClose}
        title="Mặt bằng điển hình"
        subtitle="Chọn từng tầng (1 – 22), tìm căn nhanh, lưu so sánh & tách mô hình 3D bàn giao"
        maxWidth="max-w-7xl 2xl:max-w-[88vw]"
      >
        <div className="flex flex-col gap-3">
          {/* Top row: Floor group tabs + Search / Compare + 3D Floor Cut launcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {viewMode === 'plan' ? (
              <TabPills
                options={FLOOR_GROUPS.map((f) => ({ id: f.id, label: f.name }))}
                value={activeGroupId}
                onChange={handleGroupChange}
              />
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('plan')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-bold text-white transition hover:border-gold-400/50 hover:text-gold-300"
              >
                <span>← Quay lại mặt bằng tầng {level.label}</span>
              </button>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'search' ? 'plan' : 'search'))}
                aria-pressed={viewMode === 'search'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                  viewMode === 'search'
                    ? 'border-gold-400 bg-gold-500 text-navy-950'
                    : 'border-white/15 bg-white/5 text-slate-100 hover:border-gold-400/50 hover:text-gold-300'
                }`}
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tìm căn</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'compare' ? 'plan' : 'compare'))}
                aria-pressed={viewMode === 'compare'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                  viewMode === 'compare'
                    ? 'border-teal-300 bg-teal-400 text-navy-950'
                    : 'border-white/15 bg-white/5 text-slate-100 hover:border-teal-400/50 hover:text-teal-200'
                }`}
              >
                <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                <span>So sánh{savedUnits.length > 0 ? ` (${savedUnits.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => openBuildingExplorer({ floor: level.index, unitCode: unit?.code ?? null })}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gold-400/45 bg-gold-500/15 px-3.5 py-1.5 text-xs font-bold text-gold-300 transition hover:bg-gold-500 hover:text-navy-950 active:scale-95"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xem 3D cắt tầng {level.label}</span>
              </button>
            </div>
          </div>

          {viewMode === 'search' ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#060d16]/75 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[210px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm mã căn (vd: A10.01, B22.09, 2PN, Đông, View sông)..."
                    className="w-full rounded-xl border border-white/15 bg-navy-950/90 py-2 pr-3 pl-8 text-xs text-white placeholder:text-slate-400 focus:border-gold-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'A', 'B'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setSearchBlock(b)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                        searchBlock === b ? 'bg-gold-500 text-navy-950' : 'bg-white/5 text-slate-200 hover:bg-white/12'
                      }`}
                    >
                      {b === 'all' ? '2 Tháp' : `Tháp ${b}`}
                    </button>
                  ))}
                  {(['all', '1pn', '1pn+', '2pn', '3pn'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSearchType(t)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold uppercase transition ${
                        searchType === t ? 'bg-teal-400 text-navy-950' : 'bg-white/5 text-slate-200 hover:bg-white/12'
                      }`}
                    >
                      {t === 'all' ? 'Mọi loại' : t}
                    </button>
                  ))}
                  {(
                    [
                      { id: 'all', label: 'Mọi tầng' },
                      { id: 'low', label: 'Thấp T3-7' },
                      { id: 'mid', label: 'Trung T8-14' },
                      { id: 'high', label: 'Cao T15-22' },
                    ] as const
                  ).map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSearchTier(tier.id)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                        searchTier === tier.id ? 'bg-gold-500/25 text-gold-300 ring-1 ring-gold-400/50' : 'bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSearchOnlyAvailable((v) => !v)}
                    aria-pressed={searchOnlyAvailable}
                    className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      searchOnlyAvailable ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50' : 'bg-white/5 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    Chỉ còn căn
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Tìm thấy <strong className="text-gold-300">{searchResults.length}</strong> căn hộ phù hợp (hiển thị tối đa 60 kết quả đầu)
                </span>
                {savedUnits.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('compare')}
                    className="cursor-pointer font-bold text-teal-300 hover:underline"
                  >
                    Xem bảng so sánh ({savedUnits.length} căn đã lưu) →
                  </button>
                )}
              </div>
              <div className="custom-scrollbar grid max-h-[52dvh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {searchResults.slice(0, 60).map((item) => {
                  const saved = savedUnits.some(
                    (s) => s.floorIndex === item.floorIndex && s.unitCode === item.unit.code
                  )
                  return (
                    <div
                      key={`${item.floorIndex}-${item.unit.code}`}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-navy-900/75 p-3 transition hover:border-gold-400/45"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-black text-white">{item.fullCode}</span>
                            <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold text-gold-300">
                              {item.unit.type}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-300">
                            Tầng {item.floorLabel} • {item.unit.builtUpArea} m² / {item.unit.carpetArea} m²
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {translateDirectionVi(item.unit.direction)} • {translateViewVi(item.unit.view)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSavedUnit(item.floorIndex, item.unit.code)}
                          aria-pressed={saved}
                          aria-label={saved ? `Bỏ lưu ${item.fullCode}` : `Lưu ${item.fullCode}`}
                          className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition ${
                            saved
                              ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                              : 'border-white/12 bg-white/5 text-slate-300 hover:border-rose-400/50 hover:text-rose-200'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFloorIndex(item.floorIndex)
                            setBlockFilter('all')
                            setTypeFilter('all')
                            setUnitCode(item.unit.code)
                            setViewMode('plan')
                          }}
                          className="flex-1 cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-bold text-slate-100 hover:border-gold-400/50 hover:text-gold-300"
                        >
                          Xem mặt bằng
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openBuildingExplorer({
                              floor: item.floorIndex,
                              unitCode: item.unit.code,
                              detachUnit: true,
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-gold-500/20 px-2.5 py-1 text-[11px] font-bold text-gold-300 hover:bg-gold-500 hover:text-navy-950"
                        >
                          <Box className="h-3 w-3" />
                          <span>Tách 3D</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : viewMode === 'compare' ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#060d16]/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-white">
                    So sánh căn hộ đã lưu ({savedUnitDetails.length}/6)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Bấm biểu tượng trái tim trên bất kỳ căn hộ nào (ở Mặt bằng 2D, Tìm căn hoặc Mô hình 3D) để thêm vào danh sách so sánh.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('search')}
                    className="cursor-pointer rounded-full border border-gold-400/40 bg-gold-500/15 px-3 py-1 text-xs font-bold text-gold-300 hover:bg-gold-500 hover:text-navy-950"
                  >
                    + Tìm thêm căn
                  </button>
                  {savedUnitDetails.length > 0 && (
                    <button
                      type="button"
                      onClick={clearSavedUnits}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Xóa tất cả</span>
                    </button>
                  )}
                </div>
              </div>

              {savedUnitDetails.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-10 text-center">
                  <GitCompareArrows className="h-8 w-8 text-gold-400/70" />
                  <p className="text-sm font-bold text-slate-200">Chưa có căn hộ nào trong danh sách so sánh</p>
                  <p className="max-w-md text-xs text-slate-400">
                    Hãy chọn 2–3 căn bạn quan tâm (ví dụ 1PN+, 2PN, hoặc 3PN Tầng 22) để đối chiếu trực tiếp diện tích, hướng, tầm nhìn và mô hình 3D bàn giao.
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('search')}
                    className="mt-1 cursor-pointer rounded-full bg-gold-500 px-4 py-1.5 text-xs font-extrabold text-navy-950"
                  >
                    Mở bộ lọc tìm căn
                  </button>
                </div>
              ) : (
                <div className="custom-scrollbar grid max-h-[56dvh] grid-cols-1 gap-3 overflow-y-auto md:grid-cols-2 lg:grid-cols-3">
                  {savedUnitDetails.map((item) => {
                    const modelInfo = getUnitModelInfo(item.unit)
                    const itemVr = getUnitVrMode(item.unit)
                    const itemDetailImg = getUnitDetailImage(item.unit)
                    return (
                      <div
                        key={`cmp-${item.floorIndex}-${item.unit.code}`}
                        className="flex flex-col gap-2.5 rounded-2xl border border-gold-400/30 bg-navy-900/80 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                          <div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-base font-black text-white">{item.fullCode}</span>
                              <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold text-gold-300">
                                {item.unit.type}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300">
                              Tầng {item.floorLabel} • Tháp {item.unit.code.split('-')[0]}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleSavedUnit(item.floorIndex, item.unit.code)}
                            aria-label={`Xóa ${item.fullCode} khỏi so sánh`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="overflow-hidden rounded-xl bg-white/95 p-1.5">
                          {itemDetailImg ? (
                            <img
                              src={itemDetailImg}
                              alt={`Layout ${item.fullCode}`}
                              className="h-32 w-full object-contain"
                            />
                          ) : (
                            <div className="h-32 w-full" aria-hidden="true" />
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-xs">
                          <div className="rounded-lg bg-navy-950/70 p-2">
                            <div className="text-[9px] text-slate-400 uppercase">Tim tường</div>
                            <div className="font-black text-gold-300">{item.unit.builtUpArea} m²</div>
                          </div>
                          <div className="rounded-lg bg-navy-950/70 p-2">
                            <div className="text-[9px] text-slate-400 uppercase">Thông thủy</div>
                            <div className="font-black text-gold-300">{item.unit.carpetArea} m²</div>
                          </div>
                          <div className="rounded-lg bg-navy-950/50 p-2">
                            <div className="text-[9px] text-slate-400 uppercase">Hướng</div>
                            <div className="font-bold text-slate-100">{translateDirectionVi(item.unit.direction)}</div>
                          </div>
                          <div className="rounded-lg bg-navy-950/50 p-2">
                            <div className="text-[9px] text-slate-400 uppercase">Tầm nhìn</div>
                            <div className="truncate font-bold text-slate-100">{translateViewVi(item.unit.view)}</div>
                          </div>
                        </div>

                        <div className="rounded-lg border border-white/10 bg-navy-950/50 px-2.5 py-1.5 text-[10px] text-slate-300">
                          <div className="font-bold text-teal-200">
                            3D bàn giao: {modelInfo.dimensionsM[0]}×{modelInfo.dimensionsM[1]}m
                          </div>
                          <div>{modelInfo.roomsSummary}</div>
                        </div>

                        <div className="mt-auto flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              openBuildingExplorer({
                                floor: item.floorIndex,
                                unitCode: item.unit.code,
                                detachUnit: true,
                              })
                            }
                            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-gold-500/20 px-2.5 py-1.5 text-xs font-extrabold text-gold-300 ring-1 ring-gold-400/40 hover:bg-gold-500 hover:text-navy-950"
                          >
                            <Box className="h-3.5 w-3.5" />
                            <span>Tách căn 3D</span>
                          </button>
                          {itemVr && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose()
                                navigateApp(itemVr === 'apartment-2pn' ? '/can-ho/2pn' : '/can-ho/1pn')
                              }}
                              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-gold-500 px-2.5 py-1.5 text-xs font-extrabold text-navy-950"
                            >
                              <Glasses className="h-3.5 w-3.5" />
                              <span>VR</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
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
                  <div className="flex items-center gap-1.5">
                    {unit.type && (
                      <span className="rounded-lg bg-gold-500/20 px-2 py-0.5 text-xs font-bold text-gold-300">
                        {unit.type}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSavedUnit(level.index, unit.code)}
                      aria-pressed={isCurrentSaved}
                      aria-label={isCurrentSaved ? `Bỏ lưu căn ${fullUnitCode}` : `Lưu căn ${fullUnitCode} để so sánh`}
                      title={isCurrentSaved ? 'Bỏ lưu căn' : 'Lưu căn để so sánh'}
                      className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition active:scale-90 ${
                        isCurrentSaved
                          ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:border-rose-400/50 hover:text-rose-200'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isCurrentSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>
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

                {/* Layout preview + toggle (clean white block when unit like 3PN has no layout render) */}
                {shownLayoutImage ? (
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
                ) : (
                  <div className="h-32 shrink-0 rounded-xl border border-white/10 bg-white/95" aria-hidden="true" />
                )}

                {/* Action buttons */}
                <div className="mt-auto grid shrink-0 grid-cols-1 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      openBuildingExplorer({ floor: level.index, unitCode: unit.code, detachUnit: true })
                    }
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-gold-400/50 bg-gold-500/15 px-3 py-1.5 text-xs font-extrabold text-gold-200 transition hover:bg-gold-500/25 active:scale-[0.98]"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tách căn 3D không nội thất</span>
                  </button>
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
                      <span>Căn 3PN — Bấm Tách căn 3D để xem không gian bàn giao</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-sm text-slate-300">
                Đang cập nhật thông số chi tiết cho tầng này.
              </div>
            )}
          </div>
            </>
          )}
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
