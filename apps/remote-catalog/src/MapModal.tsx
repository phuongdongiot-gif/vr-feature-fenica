import { Suspense, lazy, useEffect, useState } from 'react'
import { ExternalLink, MapPin, Train } from 'lucide-react'
import { LoadingState, SpringModal, TabPills, cn } from '@vr/ui-kit'
import { PROJECT_INFO } from '@vr/data-fenica'
import {
  InteractiveLocationMap,
  LOCATION_LANDMARKS,
  type LocationLayerFilter,
} from './InteractiveLocationMap'

const Mapbox3DView = lazy(() => import('./Mapbox3DView'))
const FEATURED_HIGHLIGHTS = LOCATION_LANDMARKS.filter((l) => l.featured)

export default function MapModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'svg' | 'map'>('svg')
  const [layerFilter, setLayerFilter] = useState<LocationLayerFilter>('all')
  const [activeId, setActiveId] = useState<string | null>('ga-an-phu')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [focusNonce, setFocusNonce] = useState(0)

  useEffect(() => {
    setHoveredId(null)
  }, [tab, open])

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Vị trí & Bản đồ"
      subtitle={PROJECT_INFO.location}
      maxWidth="max-w-7xl 2xl:max-w-[88vw]"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabPills
            options={[
              { id: 'svg', label: 'Sơ đồ vị trí (SVG)' },
              { id: 'map', label: 'Bản đồ 3D (Mapbox)' },
            ]}
            value={tab}
            onChange={setTab}
          />

          <a
            href={PROJECT_INFO.googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="interactive-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-gold-400/50 bg-gold-500/15 px-3 py-1.5 text-[11px] font-bold text-gold-300 transition hover:bg-gold-500 hover:text-navy-950 active:scale-95 sm:px-3.5 sm:py-2 sm:text-xs"
          >
            Chỉ đường Google Maps <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 lg:flex-nowrap lg:gap-2">
          <div className="custom-scrollbar flex min-w-0 max-w-full flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            {FEATURED_HIGHLIGHTS.map((h) => {
              const isMetro = h.category === 'metro'
              const isSelected = (hoveredId ?? activeId) === h.id
              const pillLabel = h.category === 'metro' ? h.shortLabel : h.label
              return (
                <button
                  key={h.id}
                  type="button"
                  title={`${h.label} — ${h.time}`}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'touch' && tab === 'svg') setHoveredId(h.id)
                  }}
                  onPointerLeave={() => setHoveredId(null)}
                  onClick={() => {
                    if (tab === 'svg') setLayerFilter('all')
                    setActiveId(h.id)
                    setFocusNonce((n) => n + 1)
                  }}
                  className={cn(
                    'interactive-pill inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold transition sm:text-[11px]',
                    isMetro
                      ? isSelected
                        ? 'border-[#5eead4] bg-[#0d9488]/35 text-[#ccfbf1] shadow-[0_0_16px_rgba(45,212,191,0.45)]'
                        : 'border-[#5eead4]/50 bg-[#0d9488]/18 text-[#99f6e4] hover:border-[#5eead4]'
                      : isSelected
                        ? 'border-gold-300 bg-gold-500/25 text-gold-200 shadow-[0_0_14px_rgba(247,225,160,0.3)]'
                        : 'border-white/15 bg-navy-950/60 text-slate-100 hover:border-gold-400/50'
                  )}
                >
                  {isMetro ? (
                    <Train className="h-3 w-3 text-[#5eead4]" aria-hidden="true" />
                  ) : (
                    <MapPin className="h-3 w-3 text-gold-400" aria-hidden="true" />
                  )}
                  {pillLabel}: <strong className="text-white">{h.time}</strong>
                </button>
              )
            })}
          </div>

          {tab === 'svg' && (
            <div
              role="group"
              aria-label="Lọc lớp hiển thị sơ đồ"
              className="flex shrink-0 items-center gap-0.5 rounded-full border border-white/12 bg-navy-950/75 p-0.5 text-[10px] font-bold"
            >
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'metro', label: 'Ga Metro' },
                  { id: 'amenity', label: 'Tiện ích' },
                ] as { id: LocationLayerFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={layerFilter === opt.id}
                  onClick={() => setLayerFilter(opt.id)}
                  className={cn(
                    'cursor-pointer rounded-full px-2.5 py-1 transition active:scale-95',
                    layerFilter === opt.id
                      ? opt.id === 'metro'
                        ? 'bg-[#2dd4bf] text-navy-950'
                        : 'bg-gold-500 text-navy-950'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative h-[50dvh] min-h-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#0e1e2e] sm:h-[58dvh] lg:h-[62dvh] 2xl:h-[68dvh]">
          {tab === 'map' ? (
            <Suspense fallback={<LoadingState label="Đang tải bản đồ 3D Mapbox..." className="h-full" />}>
              <Mapbox3DView focusLandmarkId={activeId} focusNonce={focusNonce} />
            </Suspense>
          ) : (
            <InteractiveLocationMap
              activeId={activeId}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={setActiveId}
              focusNonce={focusNonce}
              layerFilter={layerFilter}
            />
          )}
        </div>
      </div>
    </SpringModal>
  )
}
