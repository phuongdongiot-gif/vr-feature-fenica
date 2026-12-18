import { useCallback, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Layers3, LayoutGrid, Maximize2, X } from 'lucide-react'
import { Coverflow3D, IconButton, SpringModal, TabPills, padZero, useKeydown } from '@vr/ui-kit'
import { useAppStore } from '@vr/state'
import { galleryManifest as manifest } from '@vr/data-fenica'

type Cat = keyof typeof manifest
type ViewMode = '3d' | 'grid'

const TABS: { id: Cat; label: string }[] = [
  { id: 'phoi_canh', label: 'Phối cảnh' },
  { id: 'tien_ich', label: 'Tiện ích' },
  { id: '1pn', label: 'Căn hộ 1PN+' },
  { id: '2pn', label: 'Căn hộ 2PN' },
  { id: 'tien_do', label: 'Tiến độ' },
]

const CAT_LABEL: Record<Cat, string> = {
  phoi_canh: 'Phối cảnh',
  tien_ich: 'Tiện ích',
  '1pn': 'Căn hộ 1PN+',
  '2pn': 'Căn hộ 2PN',
  tien_do: 'Tiến độ T12/2026',
}

export default function GalleryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const [cat, setCat] = useState<Cat>('phoi_canh')
  const [viewMode, setViewMode] = useState<ViewMode>('3d')
  const [activeIdx, setActiveIdx] = useState(0)
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null)
  const swipeStartX = useRef<number | null>(null)

  const rawItems = manifest[cat] || []

  const items = useMemo(
    () =>
      rawItems.map((num, idx) => ({
        id: `${cat}-${num}`,
        src: `/images/gallery/${cat}/${num}.webp`,
        thumb: `/images/gallery/${cat}/thumb-${num}.webp`,
        alt: `${CAT_LABEL[cat]} ${idx + 1}`,
        caption: `${CAT_LABEL[cat]} — ${padZero(idx + 1)} / ${padZero(rawItems.length)}`,
      })),
    [cat, rawItems]
  )

  const stepLightbox = useCallback(
    (dir: number) => {
      if (!items.length) return
      setLightboxIdx((cur) => {
        if (cur === null) return null
        const next = (cur + dir + items.length) % items.length
        setActiveIdx(next)
        return next
      })
    },
    [items.length]
  )

  useKeydown(
    (e) => {
      if (e.key === 'ArrowLeft') stepLightbox(-1)
      else if (e.key === 'ArrowRight') stepLightbox(1)
      else if (e.key === 'Escape') {
        e.stopPropagation()
        setLightboxIdx(null)
      }
    },
    lightboxIdx !== null,
    true
  )

  return (
    <SpringModal
      open={open}
      onClose={() => {
        setLightboxIdx(null)
        onClose()
      }}
      title="Thư viện hình ảnh"
      subtitle="Trình diễn 3D phối cảnh, tiện ích, căn hộ mẫu và tiến độ thi công"
      maxWidth="max-w-7xl 2xl:max-w-[88vw]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <TabPills
          ariaLabel="Danh mục hình ảnh"
          options={TABS.map((t) => ({ id: t.id, label: t.label, count: manifest[t.id]?.length || 0 }))}
          value={cat}
          onChange={(next) => {
            setCat(next)
            setActiveIdx(0)
            setLightboxIdx(null)
          }}
        />

        <div
          role="group"
          aria-label="Chế độ xem hình ảnh"
          className="flex items-center gap-1 rounded-full border border-white/15 bg-[#060d16]/75 p-1"
        >
          <button
            type="button"
            aria-pressed={viewMode === '3d'}
            onClick={() => setViewMode('3d')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition active:scale-95 ${
              viewMode === '3d'
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trình diễn 3D</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition active:scale-95 ${
              viewMode === 'grid'
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lưới ảnh</span>
          </button>
        </div>
      </div>

      {viewMode === '3d' ? (
        <Coverflow3D
          items={items}
          index={activeIdx}
          onChange={setActiveIdx}
          onSelectActive={(idx) => setLightboxIdx(idx)}
          reducedMotion={reducedMotion}
          keyboardEnabled={open && lightboxIdx === null}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 2xl:grid-cols-5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx)
                setLightboxIdx(idx)
              }}
              className={`interactive-card group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-2xl border bg-navy-950 ${
                idx === activeIdx ? 'border-gold-400' : 'border-white/10'
              }`}
            >
              <img
                src={item.thumb}
                alt={item.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <span className="absolute right-2 bottom-2 rounded-full bg-navy-950/75 px-2 py-0.5 text-[9px] font-bold text-gold-300 backdrop-blur-sm">
                {padZero(idx + 1)}
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-navy-950/0 transition-colors duration-250 group-hover:bg-navy-950/30"
              >
                <span className="flex h-9 w-9 scale-75 items-center justify-center rounded-full border border-gold-300/70 bg-navy-950/80 text-gold-300 opacity-0 backdrop-blur-md transition-all duration-250 group-hover:scale-100 group-hover:opacity-100">
                  <Maximize2 className="h-4 w-4" />
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {lightboxIdx !== null && items[lightboxIdx] !== undefined && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={items[lightboxIdx].alt}
          onTouchStart={(e) => {
            swipeStartX.current = e.touches[0]?.clientX ?? null
          }}
          onTouchEnd={(e) => {
            if (swipeStartX.current === null) return
            const dx = (e.changedTouches[0]?.clientX ?? 0) - swipeStartX.current
            swipeStartX.current = null
            if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1)
          }}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/94 p-4 backdrop-blur-xl"
        >
          <IconButton
            onClick={() => setLightboxIdx(null)}
            aria-label="Đóng ảnh toàn màn hình"
            className="absolute top-4 right-4 rounded-full"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </IconButton>
          <IconButton
            onClick={() => stepLightbox(-1)}
            aria-label="Ảnh trước"
            className="absolute left-3 rounded-full"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </IconButton>
          <img
            src={items[lightboxIdx].src}
            alt={items[lightboxIdx].alt}
            className="max-h-[82dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
          <IconButton
            onClick={() => stepLightbox(1)}
            aria-label="Ảnh tiếp theo"
            className="absolute right-3 rounded-full"
          >
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </IconButton>
          <div className="absolute bottom-4 rounded-full border border-white/15 bg-navy-950/85 px-4 py-1 text-xs font-bold text-gold-300 backdrop-blur-md">
            {padZero(lightboxIdx + 1)} / {padZero(items.length)}
          </div>
        </div>
      )}
    </SpringModal>
  )
}
