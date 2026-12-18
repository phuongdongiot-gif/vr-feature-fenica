import { animated, useSpring } from '@react-spring/web'
import { ExternalLink, MapPin, Train } from 'lucide-react'
import { useAppStore } from '@vr/state'
import { PanZoomImage } from '@vr/ui-kit'
import { PROJECT_INFO } from '@vr/data-fenica'

const HIGHLIGHTS = [
  { label: 'KDL Hố Lang', time: '2 phút' },
  { label: 'Ngã 6 An Phú', time: '3 phút' },
  { label: 'Ga An Phú • Metro số 1', time: '4 phút', accent: true },
  { label: 'Ga S12 • Metro số 1', time: '5 phút', accent: true },
  { label: 'KCN VSIP 1', time: '6 phút' },
  { label: 'Vincom Plaza', time: '8 phút' },
]

function LocationMapContent() {
  const spring = useSpring({
    from: { opacity: 0, scale: 0.985 },
    to: { opacity: 1, scale: 1 },
    config: { tension: 260, friction: 28 },
  })

  return (
    <animated.section
      style={spring}
      className="fixed inset-0 z-20 flex flex-col bg-[#0e1e2e] px-2 pt-[68px] pb-[70px] sm:px-5 sm:pt-[76px] sm:pb-[82px]"
    >
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="custom-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {HIGHLIGHTS.map((h) => (
              <span
                key={h.label}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:px-3 sm:text-[11px] ${
                  h.accent
                    ? 'border-gold-400/60 bg-gold-500/20 text-gold-200'
                    : 'border-white/15 bg-navy-950/60 text-slate-100'
                }`}
              >
                {h.accent ? <Train className="h-3 w-3" /> : <MapPin className="h-3 w-3 text-gold-400" />}
                {h.label}: <strong className="text-white">{h.time}</strong>
              </span>
            ))}
          </div>
          <a
            href={PROJECT_INFO.googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-gold-400/50 bg-gold-500/20 px-3 py-1 text-[11px] font-bold text-gold-200 transition hover:bg-gold-500 hover:text-navy-950"
          >
            <span className="hidden sm:inline">Google Maps</span>
            <span className="sm:hidden">Maps</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-gold-400/35 bg-[#0e1e2e] shadow-2xl sm:rounded-3xl">
          <PanZoomImage
            src="/images/location-map.svg"
            alt="Sơ đồ vị trí dự án Fenica"
            minScale={0.8}
            maxScale={5}
            className="!bg-[#0e1e2e]"
          />
        </div>
      </div>
    </animated.section>
  )
}

export default function LocationMapView() {
  const mode = useAppStore((s) => s.mode)
  if (mode !== 'location') return null
  return <LocationMapContent />
}
