import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { PROJECT_INFO } from '@vr/data-fenica'

type StyleKey = 'satellite' | 'dark' | 'light'

const RASTER_STYLES: Record<StyleKey, { label: string; tiles: string[]; attribution: string }> = {
  satellite: {
    label: 'Vệ tinh',
    tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    attribution: 'Tiles © Esri',
  },
  dark: {
    label: 'Bản đồ Tối',
    tiles: ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png'],
    attribution: '© OpenStreetMap © CARTO',
  },
  light: {
    label: 'Bản đồ Sáng',
    tiles: ['https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png'],
    attribution: '© OpenStreetMap © CARTO',
  },
}

function buildStyle(key: StyleKey): maplibregl.StyleSpecification {
  const s = RASTER_STYLES[key]
  return {
    version: 8,
    sources: {
      base: { type: 'raster', tiles: s.tiles, tileSize: 256, attribution: s.attribution },
    },
    layers: [{ id: 'base', type: 'raster', source: 'base' }],
  }
}

/**
 * Lazy-loaded MapLibre GL interactive raster map (~1.1 MB JS+CSS).
 * Kept separate from MapModal so opening the default SVG tab never downloads MapLibre.
 */
export default function MapLibreView() {
  const [styleKey, setStyleKey] = useState<StyleKey>('satellite')
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)

  useEffect(() => {
    if (!mapEl.current) return
    const map = new maplibregl.Map({
      container: mapEl.current,
      style: buildStyle(styleKey),
      center: [PROJECT_INFO.coordinates.lng, PROJECT_INFO.coordinates.lat],
      zoom: 15.5,
      pitch: 40,
    })
    map.addControl(new maplibregl.NavigationControl(), 'bottom-right')

    const markerEl = document.createElement('div')
    markerEl.className = 'flex flex-col items-center'
    markerEl.innerHTML = `<div style="background:#d4ae6f;color:#060d16;font-weight:800;font-size:12px;padding:4px 10px;border-radius:999px;border:2px solid #fff;box-shadow:0 6px 20px rgba(0,0,0,0.45)">FENICA</div><div style="width:12px;height:12px;background:#fff;border:3px solid #d4ae6f;border-radius:50%;margin-top:4px"></div>`
    new maplibregl.Marker({ element: markerEl, anchor: 'bottom' })
      .setLngLat([PROJECT_INFO.coordinates.lng, PROJECT_INFO.coordinates.lat])
      .addTo(map)

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (mapRef.current) mapRef.current.setStyle(buildStyle(styleKey))
  }, [styleKey])

  return (
    <>
      <div ref={mapEl} className="h-full w-full" />
      <div className="glass-surface absolute top-3 left-3 z-10 flex gap-1 rounded-xl p-1">
        {(Object.keys(RASTER_STYLES) as StyleKey[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setStyleKey(k)}
            className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition active:scale-95 sm:px-2.5 sm:text-[11px] ${
              styleKey === k ? 'bg-gold-500 text-navy-950' : 'text-slate-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            {RASTER_STYLES[k].label}
          </button>
        ))}
      </div>
    </>
  )
}
