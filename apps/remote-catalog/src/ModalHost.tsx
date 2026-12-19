import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { useAppStore, type ActiveModal } from '@vr/state'

const MODAL_LOADERS = {
  overview: () => import('./OverviewModal'),
  floorplan: () => import('./FloorPlanModal'),
  utilities: () => import('./UtilitiesModal'),
  gallery: () => import('./GalleryModal'),
  video: () => import('./VideoModal'),
  map: () => import('./MapModal'),
  brochure: () => import('./BrochureModal'),
  legal: () => import('./LegalDocsModal'),
  news: () => import('./NewsModal'),
  blueprint: () => import('./InfrastructureModal'),
  guide: () => import('./GuideModal'),
} as const

const prefetchedModals = new Set<string>()
const prefetchedUrls = new Set<string>()

function warmImage(url: string) {
  if (typeof window === 'undefined' || prefetchedUrls.has(url)) return
  prefetchedUrls.add(url)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
}

/** Called on TopBar/BottomDock hover so clicking a modal opens with 0ms chunk/asset wait. */
export function prefetchModal(id: ActiveModal) {
  if (!id || prefetchedModals.has(id)) return
  prefetchedModals.add(id)
  void MODAL_LOADERS[id]().catch(() => prefetchedModals.delete(id))
  if (id === 'blueprint') warmImage('/blueprint/ha-tang.webp')
  else if (id === 'utilities') warmImage('/images/ultis/mau-mat-bang-tien-ich-1.webp')
  else if (id === 'floorplan') warmImage('/images/plans/mau-mat-bang-tang-03.webp')
  else if (id === 'gallery') warmImage('/images/gallery/phoi_canh/1.webp')
  else if (id === 'map' && !prefetchedUrls.has('/images/location-map.svg')) {
    prefetchedUrls.add('/images/location-map.svg')
    fetch('/images/location-map.svg', { credentials: 'same-origin' }).catch(() => {})
  }
}

const OverviewModal = lazy(MODAL_LOADERS.overview)
const FloorPlanModal = lazy(MODAL_LOADERS.floorplan)
const UtilitiesModal = lazy(MODAL_LOADERS.utilities)
const GalleryModal = lazy(MODAL_LOADERS.gallery)
const VideoModal = lazy(MODAL_LOADERS.video)
const MapModal = lazy(MODAL_LOADERS.map)
const BrochureModal = lazy(MODAL_LOADERS.brochure)
const LegalDocsModal = lazy(MODAL_LOADERS.legal)
const NewsModal = lazy(MODAL_LOADERS.news)
const InfrastructureModal = lazy(MODAL_LOADERS.blueprint)
const GuideModal = lazy(MODAL_LOADERS.guide)

export default function ModalHost() {
  const active = useAppStore((s) => s.activeModal)
  const close = useAppStore((s) => s.closeModal)

  if (!active) return null

  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label="Đang tải nội dung"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#04080f]/60 backdrop-blur-sm"
        >
          <Loader2 className="h-8 w-8 animate-spin text-gold-300" aria-hidden="true" />
        </div>
      }
    >
      {active === 'overview' && <OverviewModal open onClose={close} />}
      {active === 'floorplan' && <FloorPlanModal open onClose={close} />}
      {active === 'utilities' && <UtilitiesModal open onClose={close} />}
      {active === 'gallery' && <GalleryModal open onClose={close} />}
      {active === 'video' && <VideoModal open onClose={close} />}
      {active === 'map' && <MapModal open onClose={close} />}
      {active === 'brochure' && <BrochureModal open onClose={close} />}
      {active === 'legal' && <LegalDocsModal open onClose={close} />}
      {active === 'news' && <NewsModal open onClose={close} />}
      {active === 'blueprint' && <InfrastructureModal open onClose={close} />}
      {active === 'guide' && <GuideModal open onClose={close} />}
    </Suspense>
  )
}
