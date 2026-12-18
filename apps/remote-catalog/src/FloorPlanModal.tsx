import { useEffect, useState } from 'react'
import { SpringModal, PanZoomImage, TabPills } from '@vr/ui-kit'
import { floorsRaw, floorplanPinsRaw as pinsRaw } from '@vr/data-fenica'
import { useAppStore } from '@vr/state'

interface Unit {
  code: string
  type?: string
  builtUpArea?: string | number
  carpetArea?: string | number
  direction?: string
  room3dImage?: string
}

interface Floor {
  id: string
  name: string
  image: string
  isUpdating?: boolean
  units: Unit[]
}

const floors = floorsRaw as unknown as Floor[]
const typicalUnits = floors[0]?.units || []
const typicalUnitMap = new Map(typicalUnits.map((u) => [u.code, u]))
const pins = pinsRaw as { id: string; x: number; y: number; rect?: [number, number, number, number] }[]
const TYPICAL_FLOOR_IDS = new Set(['floor-1', 'floor-2', 'floor-3'])

export default function FloorPlanModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const preselected = useAppStore((s) => s.preselectedUnitId)
  const [floorId, setFloorId] = useState(floors[0].id)
  const floor = floors.find((f) => f.id === floorId) || floors[0]
  const isTypical = TYPICAL_FLOOR_IDS.has(floor.id)
  const activeUnits = isTypical ? typicalUnits : floor.units
  const [unit, setUnit] = useState<Unit | null>(activeUnits[0] || null)
  const [hoveredCode, setHoveredCode] = useState<string | null>(null)

  useEffect(() => {
    if (preselected) {
      const found = typicalUnits.find((u) => u.code === preselected)
      if (found) {
        setFloorId('floor-1')
        setUnit(found)
      }
    }
  }, [preselected])

  useEffect(() => {
    setHoveredCode(null)
    if (!preselected) setUnit(activeUnits[0] || null)
  }, [floorId, activeUnits, preselected, open])

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Mặt bằng điển hình"
      subtitle="Chọn tầng và mã căn hộ để xem chi tiết diện tích & layout 3D"
      maxWidth="max-w-7xl 2xl:max-w-[88vw]"
    >
      <div className="flex flex-col gap-4">
        <TabPills
          options={floors.map((f) => ({ id: f.id, label: f.name }))}
          value={floorId}
          onChange={setFloorId}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px] 2xl:grid-cols-[1fr_24rem]">
          <div className="h-[42dvh] min-h-[240px] overflow-hidden rounded-2xl border border-white/10 sm:h-[52dvh] lg:h-[60dvh] 2xl:h-[66dvh]">
            <PanZoomImage
              src={floor.image}
              alt={floor.name}
              minScale={0.8}
              maxScale={4}
              imgClassName="max-h-[40dvh] sm:max-h-[50dvh] lg:max-h-[58dvh] 2xl:max-h-[64dvh]"
            >
              {isTypical &&
                pins.map((p) => {
                  if (!p.rect) return null
                  const [rx, ry, rw, rh] = p.rect
                  const active = unit?.code === p.id
                  const isHovered = hoveredCode === p.id
                  const info = typicalUnitMap.get(p.id)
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
                        const found = activeUnits.find((u) => u.code === p.id)
                        if (found) setUnit(found)
                      }}
                      style={{
                        left: `${(rx / 8000) * 100}%`,
                        top: `${(ry / 4500) * 100}%`,
                        width: `${(rw / 8000) * 100}%`,
                        height: `${(rh / 4500) * 100}%`,
                      }}
                      aria-label={`Chọn căn hộ ${p.id}${info?.type ? ` (${info.type})` : ''}`}
                      className={`group absolute cursor-pointer rounded-[2px] transition-all duration-200 ${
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
                          {info?.builtUpArea ? ` • ${info.builtUpArea} m²` : ''}
                        </span>
                      )}
                    </button>
                  )
                })}
              {isTypical &&
                pins.map((p) => {
                  const active = unit?.code === p.id
                  const isHovered = hoveredCode === p.id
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
                        const found = activeUnits.find((u) => u.code === p.id)
                        if (found) setUnit(found)
                      }}
                      style={{ left: `${(p.x / 8000) * 100}%`, top: `${(p.y / 4500) * 100}%` }}
                      title={`Căn hộ ${p.id}`}
                      className={`absolute -mt-2.5 -ml-2.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[8px] font-black shadow transition ${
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

          {unit ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#060d16]/70 p-4">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                <span>Chọn mã căn ({activeUnits.length})</span>
                <span className="text-gold-300/80">Cuộn ngang →</span>
              </div>
              <div className="custom-scrollbar flex gap-1.5 overflow-x-auto pb-1 pr-6 [mask-image:linear-gradient(to_right,black_88%,transparent)]">
                {activeUnits.map((u) => (
                  <button
                    key={u.code}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                      unit.code === u.code
                        ? 'bg-gold-500 text-navy-950'
                        : 'border border-white/10 bg-navy-900/60 text-slate-300 hover:border-gold-400/40 hover:text-white'
                    }`}
                  >
                    {u.code}
                  </button>
                ))}
              </div>

              <div className="flex items-baseline justify-between border-b border-white/10 pb-2">
                <h3 className="text-xl font-black text-white">Căn {unit.code}</h3>
                {unit.type && (
                  <span className="rounded-lg bg-gold-500/20 px-2 py-0.5 text-xs font-bold text-gold-300">
                    {unit.type}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/10 bg-navy-900/60 p-3">
                  <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">DT Tim tường</div>
                  <div className="mt-0.5 text-lg font-black text-gold-300">
                    {unit.builtUpArea || '--'} <span className="text-xs font-semibold">m²</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-navy-900/60 p-3">
                  <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">DT Thông thủy</div>
                  <div className="mt-0.5 text-lg font-black text-gold-300">
                    {unit.carpetArea || '--'} <span className="text-xs font-semibold">m²</span>
                  </div>
                </div>
              </div>

              {unit.room3dImage && (
                <div className="mt-auto flex flex-col items-center rounded-xl border border-white/10 bg-white/95 p-3">
                  <img
                    src={unit.room3dImage}
                    alt={`Layout 3D ${unit.code}`}
                    loading="lazy"
                    className="max-h-48 w-full object-contain"
                  />
                  <span className="mt-1 text-[10px] text-slate-500 italic">* Hình ảnh mang tính chất tham khảo</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-sm text-slate-300">
              Đang cập nhật thông số chi tiết cho tầng này.
            </div>
          )}
        </div>
      </div>
    </SpringModal>
  )
}
