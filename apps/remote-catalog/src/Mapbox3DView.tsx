import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  Factory,
  Flag,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Layers,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
  Ruler,
  ShoppingBag,
  Sun,
  Train,
  Trees,
} from 'lucide-react'
import {
  BUILDING_BOUNDS,
  BUILDING_FLOORS,
  FENICA_MAP_SITE,
  METRO_CORRIDOR_COORDS,
  SURROUNDING_3D_AMENITIES,
  buildCirclePolygon,
  buildViewConePolygon,
  computeSolarPosition,
  formatFloorUnitCode,
  getFloorGroup,
  getFloorLevel,
  getUnitGeoView,
  haversineMeters,
  offsetLngLatByMeters,
  type AmenityCategory,
  type SurroundingAmenity,
} from '@vr/data-fenica'
import { useAppStore } from '@vr/state'

const MAPBOX_PUBLIC_TOKEN = (import.meta.env.PUBLIC_MAPBOX_TOKEN || '').trim()

const SITE_CALIBRATION_KEY = 'fenica_mapbox_site_cal_v4'

// Exact raw Blender/glTF Y heights (meters at scale=1) for floating overhead label stems
const AMENITY_RAW_HEIGHT_M: Record<string, number> = {
  '/models/amenities/eco-park.glb': 10.2,
  '/models/amenities/golf-course.glb': 13.3,
  '/models/amenities/hospital.glb': 22.0,
  '/models/amenities/industrial-park.glb': 14.3,
  '/models/amenities/interchange-hub.glb': 19.2,
  '/models/amenities/metro-station.glb': 18.1,
  '/models/amenities/shopping-mall.glb': 20.1,
  '/models/amenities/university.glb': 23.2,
}

interface SiteCalibration {
  eastM: number
  northM: number
  bearingDeltaDeg: number
  scaleMult: number
}

const DEFAULT_CAL: SiteCalibration = { eastM: 0, northM: 0, bearingDeltaDeg: 0, scaleMult: 1 }

function loadSiteCalibration(): SiteCalibration {
  try {
    const raw = localStorage.getItem(SITE_CALIBRATION_KEY)
    if (!raw) return DEFAULT_CAL
    const p = JSON.parse(raw) as Partial<SiteCalibration>
    return {
      eastM: typeof p.eastM === 'number' ? p.eastM : 0,
      northM: typeof p.northM === 'number' ? p.northM : 0,
      bearingDeltaDeg: typeof p.bearingDeltaDeg === 'number' ? p.bearingDeltaDeg : 0,
      scaleMult: typeof p.scaleMult === 'number' ? Math.max(0.6, Math.min(1.6, p.scaleMult)) : 1,
    }
  } catch {
    return DEFAULT_CAL
  }
}

type StyleKey = 'standard' | 'satellite' | 'dark'

const MAPBOX_STYLES: Record<StyleKey, { label: string; url: string }> = {
  satellite: { label: 'Vệ tinh 3D', url: 'mapbox://styles/mapbox/standard-satellite' },
  standard: { label: '3D Tiêu chuẩn', url: 'mapbox://styles/mapbox/standard' },
  dark: { label: 'Bản đồ Tối', url: 'mapbox://styles/mapbox/dark-v11' },
}

const AMENITY_FILTER_TABS: { id: 'all' | AmenityCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'metro', label: 'Metro' },
  { id: 'park', label: 'Sinh thái' },
  { id: 'mall', label: 'TTTM' },
  { id: 'hospital', label: 'Y tế' },
  { id: 'industrial', label: 'KCN' },
  { id: 'education', label: 'Giáo dục' },
]

const RESIDENTIAL_FLOORS = BUILDING_FLOORS.filter((f) => f.kind === 'residential')
const DISTANCE_RING_METERS = [1000, 2000, 3000, 5000]
const TOUR_STOP_IDS = ['ho-lang', 'nga-6-an-phu', 'ga-an-phu', 'ga-s12', 'vincom', 'aeon-mall', 'lang-dai-hoc']

function AmenityIcon({ category, className }: { category: AmenityCategory; className?: string }) {
  switch (category) {
    case 'metro':
      return <Train className={className} />
    case 'park':
      return <Trees className={className} />
    case 'mall':
      return <ShoppingBag className={className} />
    case 'hospital':
      return <HeartPulse className={className} />
    case 'education':
      return <GraduationCap className={className} />
    case 'industrial':
      return <Factory className={className} />
    case 'golf':
      return <Flag className={className} />
    default:
      return <MapPin className={className} />
  }
}

function makeViewConeGeoJson(lng: number, lat: number, bearingDeg: number, radiusMeters = 2200) {
  const coneRing = buildViewConePolygon(lng, lat, bearingDeg, radiusMeters, 30, 22)
  const rad = (bearingDeg * Math.PI) / 180
  const latRad = (lat * Math.PI) / 180
  const endLng = lng + (Math.sin(rad) * radiusMeters) / (111_320 * Math.cos(latRad))
  const endLat = lat + (Math.cos(rad) * radiusMeters) / 111_320
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { kind: 'cone' },
        geometry: { type: 'Polygon' as const, coordinates: [coneRing] },
      },
      {
        type: 'Feature' as const,
        properties: { kind: 'ray' },
        geometry: {
          type: 'LineString' as const,
          coordinates: [
            [lng, lat],
            [endLng, endLat],
          ],
        },
      },
    ],
  }
}

function makeDistanceRingsGeoJson(lng: number, lat: number) {
  return {
    type: 'FeatureCollection' as const,
    features: DISTANCE_RING_METERS.flatMap((r) => [
      {
        type: 'Feature' as const,
        properties: { kind: 'ring', label: `${r / 1000} km` },
        geometry: { type: 'LineString' as const, coordinates: buildCirclePolygon(lng, lat, r, 64) },
      },
      {
        type: 'Feature' as const,
        properties: { kind: 'label', label: `${r / 1000} km` },
        geometry: { type: 'Point' as const, coordinates: offsetLngLatByMeters(lng, lat, 0, r) },
      },
    ]),
  }
}

function makeSiteBoundaryGeoJson(lng: number, lat: number, bearingDeg: number, scaleMult: number) {
  const hw = ((BUILDING_BOUNDS.xMax - BUILDING_BOUNDS.xMin) * FENICA_MAP_SITE.rawToMeters * scaleMult) * 0.52
  const hd = ((BUILDING_BOUNDS.zMax - BUILDING_BOUNDS.zMin) * FENICA_MAP_SITE.rawToMeters * scaleMult) * 0.56
  const bRad = (bearingDeg * Math.PI) / 180
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [-hw, -hd],
  ].map(([lx, ln]) => {
    const e = lx * Math.cos(bRad) + ln * Math.sin(bRad)
    const n = -lx * Math.sin(bRad) + ln * Math.cos(bRad)
    return offsetLngLatByMeters(lng, lat, e, n)
  })
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [corners] },
      },
    ],
  }
}

function makeMeasureGeoJson(pts: [number, number][]) {
  const feats: Array<{
    type: 'Feature'
    properties: { kind: string }
    geometry:
      | { type: 'Point'; coordinates: [number, number] }
      | { type: 'LineString'; coordinates: [number, number][] }
  }> = pts.map((coord) => ({
    type: 'Feature',
    properties: { kind: 'pt' },
    geometry: { type: 'Point', coordinates: coord },
  }))
  if (pts.length === 2) {
    feats.push({
      type: 'Feature',
      properties: { kind: 'line' },
      geometry: { type: 'LineString', coordinates: pts },
    })
  }
  return { type: 'FeatureCollection' as const, features: feats }
}

function formatHour(h: number): string {
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export default function Mapbox3DView({
  focusLandmarkId,
  focusNonce = 0,
}: {
  focusLandmarkId?: string | null
  focusNonce?: number
}) {
  const openModal = useAppStore((s) => s.openModal)
  const [styleKey, setStyleKey] = useState<StyleKey>('satellite')
  const [solarHour, setSolarHour] = useState<number>(10.5)
  const [panelOpen, setPanelOpen] = useState(true)
  const [panelTab, setPanelTab] = useState<'unit' | 'amenities'>('unit')
  const [floorIndex, setFloorIndex] = useState(12)
  const [blockFilter, setBlockFilter] = useState<'A' | 'B'>('A')
  const [unitCode, setUnitCode] = useState('A-01')
  const [showViewCone, setShowViewCone] = useState(true)
  const [showRings, setShowRings] = useState(false)
  const [showMetro, setShowMetro] = useState(true)
  const [show3dModels, setShow3dModels] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [amenityFilter, setAmenityFilter] = useState<'all' | AmenityCategory>('all')
  const [selectedAmenityId, setSelectedAmenityId] = useState<string | null>(null)
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number; isRealRoad: boolean } | null>(null)
  const [measureMode, setMeasureMode] = useState(false)
  const [measurePts, setMeasurePts] = useState<[number, number][]>([])
  const [tourPlaying, setTourPlaying] = useState(false)
  const [tourIndex, setTourIndex] = useState(0)
  const [calOpen, setCalOpen] = useState(false)
  const [cal, setCal] = useState<SiteCalibration>(loadSiteCalibration)
  const [modelsLoadedCount, setModelsLoadedCount] = useState(0)

  const solar = useMemo(() => computeSolarPosition(solarHour), [solarHour])
  const siteLngLat = useMemo<[number, number]>(
    () => offsetLngLatByMeters(FENICA_MAP_SITE.lng, FENICA_MAP_SITE.lat, cal.eastM, cal.northM),
    [cal.eastM, cal.northM]
  )
  const effectiveBearing = FENICA_MAP_SITE.bearingDeg + cal.bearingDeltaDeg

  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const beaconRef = useRef<THREE.Group | null>(null)
  const buildingAnchorRef = useRef<THREE.Group | null>(null)
  const amenityGroupRef = useRef<THREE.Group | null>(null)
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null)
  const amenityMarkersRef = useRef<mapboxgl.Marker[]>([])
  const amenityLabelMetaRef = useRef<Array<{ dx: number; dz: number; roofY: number; lastOffsetY: number }>>([])
  const originMercRef = useRef<mapboxgl.MercatorCoordinate | null>(null)
  const meterScaleRef = useRef<number>(1)
  const lastLightPresetRef = useRef<string | null>(null)
  const lastMetroVisRef = useRef<string | null>(null)

  const activeLevel = useMemo(() => getFloorLevel(floorIndex), [floorIndex])
  const floorUnits = useMemo(() => {
    if (!activeLevel.groupId) return []
    const g = getFloorGroup(activeLevel.groupId)
    return g.units.filter((u) => u.code.startsWith(`${blockFilter}-`))
  }, [activeLevel, blockFilter])

  useEffect(() => {
    if (activeLevel.index === 22 && blockFilter === 'A') {
      setBlockFilter('B')
      return
    }
    if (floorUnits.length > 0 && !floorUnits.some((u) => u.code === unitCode)) {
      setUnitCode(floorUnits[0].code)
    }
  }, [activeLevel.index, blockFilter, floorUnits, unitCode])

  const activeUnit = useMemo(
    () => floorUnits.find((u) => u.code === unitCode) ?? floorUnits[0] ?? null,
    [floorUnits, unitCode]
  )
  const baseUnitGeoView = useMemo(
    () => getUnitGeoView(activeUnit?.code ?? 'A-01', activeLevel.index),
    [activeUnit?.code, activeLevel.index]
  )
  const unitGeoView = useMemo(() => {
    const [lng, lat] = offsetLngLatByMeters(
      siteLngLat[0],
      siteLngLat[1],
      baseUnitGeoView.eastM * cal.scaleMult,
      baseUnitGeoView.northM * cal.scaleMult
    )
    return {
      ...baseUnitGeoView,
      lng,
      lat,
      bearingDeg: (baseUnitGeoView.bearingDeg + cal.bearingDeltaDeg + 360) % 360,
    }
  }, [baseUnitGeoView, siteLngLat, cal.scaleMult, cal.bearingDeltaDeg])

  const selectedAmenity = useMemo(
    () => SURROUNDING_3D_AMENITIES.find((a) => a.id === selectedAmenityId) ?? null,
    [selectedAmenityId]
  )
  const filteredAmenities = useMemo(
    () =>
      amenityFilter === 'all'
        ? SURROUNDING_3D_AMENITIES
        : SURROUNDING_3D_AMENITIES.filter((a) => a.category === amenityFilter),
    [amenityFilter]
  )

  const measureDistanceM = useMemo(() => {
    if (measurePts.length < 2) return null
    return haversineMeters(measurePts[0][0], measurePts[0][1], measurePts[1][0], measurePts[1][1])
  }, [measurePts])

  const stateRefs = useRef({
    unitGeoView,
    siteLngLat,
    effectiveBearing,
    cal,
    showViewCone,
    showRings,
    showMetro,
    show3dModels,
    showLabels,
    measureMode,
    measurePts,
    solar,
  })
  useEffect(() => {
    stateRefs.current = {
      unitGeoView,
      siteLngLat,
      effectiveBearing,
      cal,
      showViewCone,
      showRings,
      showMetro,
      show3dModels,
      showLabels,
      measureMode,
      measurePts,
      solar,
    }
  }, [unitGeoView, siteLngLat, effectiveBearing, cal, showViewCone, showRings, showMetro, show3dModels, showLabels, measureMode, measurePts, solar])

  // Persist fine site calibration in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SITE_CALIBRATION_KEY, JSON.stringify(cal))
    } catch {}
  }, [cal])

  // Fetch real driving road route via Mapbox Directions API when an amenity is selected
  useEffect(() => {
    const map = mapRef.current
    if (!selectedAmenity || !MAPBOX_PUBLIC_TOKEN) {
      setRouteInfo(null)
      const src = map?.getSource('fenica-amenity-route') as mapboxgl.GeoJSONSource | undefined
      src?.setData({ type: 'FeatureCollection', features: [] })
      return
    }
    let cancelled = false
    const start = siteLngLat
    const end: [number, number] = [selectedAmenity.lng, selectedAmenity.lat]
    const setRouteLine = (coords: [number, number][]) => {
      const m = mapRef.current
      if (!m || !m.isStyleLoaded()) return
      const src = m.getSource('fenica-amenity-route') as mapboxgl.GeoJSONSource | undefined
      src?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          },
        ],
      })
    }

    const dirUrl = `https://api.mapbox.com/directions/v5/mapbox/driving/${start[0]},${start[1]};${end[0]},${end[1]}?geometries=geojson&overview=full&access_token=${MAPBOX_PUBLIC_TOKEN}`
    fetch(dirUrl)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (cancelled) return
        const route = data?.routes?.[0]
        if (route?.geometry?.coordinates?.length > 1) {
          setRouteLine(route.geometry.coordinates)
          setRouteInfo({
            distanceKm: Math.round((route.distance / 1000) * 10) / 10,
            durationMin: Math.max(1, Math.round(route.duration / 60)),
            isRealRoad: true,
          })
        } else {
          setRouteLine([start, end])
          setRouteInfo({ distanceKm: selectedAmenity.distanceKm, durationMin: parseInt(selectedAmenity.time, 10) || 5, isRealRoad: false })
        }
      })
      .catch(() => {
        if (cancelled) return
        setRouteLine([start, end])
        setRouteInfo({ distanceKm: selectedAmenity.distanceKm, durationMin: parseInt(selectedAmenity.time, 10) || 5, isRealRoad: false })
      })

    return () => {
      cancelled = true
    }
  }, [selectedAmenity, siteLngLat])

  const syncAllOverlays = useCallback((map: mapboxgl.Map) => {
    const st = stateRefs.current
    if (buildingAnchorRef.current && originMercRef.current) {
      const targetMerc = mapboxgl.MercatorCoordinate.fromLngLat(st.siteLngLat, 0)
      const dx = (targetMerc.x - originMercRef.current.x) / meterScaleRef.current
      const dz = (targetMerc.y - originMercRef.current.y) / meterScaleRef.current
      buildingAnchorRef.current.position.set(dx, 0, dz)
      buildingAnchorRef.current.rotation.y = -THREE.MathUtils.degToRad(st.effectiveBearing)
      buildingAnchorRef.current.scale.setScalar(st.cal.scaleMult)
      buildingAnchorRef.current.visible = st.show3dModels
    }
    if (amenityGroupRef.current) {
      amenityGroupRef.current.visible = st.show3dModels
    }
    if (sunLightRef.current) {
      const [sx, sy, sz] = st.solar.sunDir
      sunLightRef.current.position.set(sx * 320, sy * 320, sz * 320)
      sunLightRef.current.intensity = st.solar.lightPreset === 'night' ? 0.35 : st.solar.lightPreset === 'dusk' || st.solar.lightPreset === 'dawn' ? 1.15 : 1.9
      sunLightRef.current.color.set(
        st.solar.lightPreset === 'dawn' ? '#fed7aa' : st.solar.lightPreset === 'dusk' ? '#fb923c' : st.solar.lightPreset === 'night' ? '#60a5fa' : '#fff7e6'
      )
    }
    if (beaconRef.current) {
      beaconRef.current.position.set(
        st.unitGeoView.eastM * st.cal.scaleMult + st.cal.eastM,
        st.unitGeoView.altitudeM * st.cal.scaleMult,
        -(st.unitGeoView.northM * st.cal.scaleMult + st.cal.northM)
      )
      beaconRef.current.rotation.y = -THREE.MathUtils.degToRad(st.unitGeoView.bearingDeg)
      beaconRef.current.visible = st.showViewCone && st.show3dModels
    }
    const showLbl = st.showLabels
    amenityMarkersRef.current.forEach((mk) => {
      mk.getElement().style.display = showLbl ? 'flex' : 'none'
    })

    if (!map.isStyleLoaded()) {
      map.triggerRepaint()
      return
    }
    const coneSrc = map.getSource('fenica-unit-cone') as mapboxgl.GeoJSONSource | undefined
    coneSrc?.setData(
      st.showViewCone
        ? makeViewConeGeoJson(st.unitGeoView.lng, st.unitGeoView.lat, st.unitGeoView.bearingDeg)
        : { type: 'FeatureCollection', features: [] }
    )
    const ringsSrc = map.getSource('fenica-distance-rings') as mapboxgl.GeoJSONSource | undefined
    ringsSrc?.setData(
      st.showRings
        ? makeDistanceRingsGeoJson(st.siteLngLat[0], st.siteLngLat[1])
        : { type: 'FeatureCollection', features: [] }
    )
    const siteSrc = map.getSource('fenica-site-boundary') as mapboxgl.GeoJSONSource | undefined
    siteSrc?.setData(
      makeSiteBoundaryGeoJson(st.siteLngLat[0], st.siteLngLat[1], st.effectiveBearing, st.cal.scaleMult)
    )
    const measureSrc = map.getSource('fenica-measure') as mapboxgl.GeoJSONSource | undefined
    measureSrc?.setData(makeMeasureGeoJson(st.measurePts))

    const metroVis = st.showMetro ? 'visible' : 'none'
    if (lastMetroVisRef.current !== metroVis) {
      if (map.getLayer('fenica-metro-corridor-glow')) map.setLayoutProperty('fenica-metro-corridor-glow', 'visibility', metroVis)
      if (map.getLayer('fenica-metro-corridor-line')) map.setLayoutProperty('fenica-metro-corridor-line', 'visibility', metroVis)
      lastMetroVisRef.current = metroVis
    }

    if (lastLightPresetRef.current !== st.solar.lightPreset) {
      try {
        map.setConfigProperty('basemap', 'lightPreset', st.solar.lightPreset)
        lastLightPresetRef.current = st.solar.lightPreset
      } catch {}
    }
    map.triggerRepaint()
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (map) syncAllOverlays(map)
  }, [unitGeoView, siteLngLat, effectiveBearing, cal, showViewCone, showRings, showMetro, show3dModels, showLabels, measurePts, solar, syncAllOverlays])

  const flyToFenicaOverview = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    setTourPlaying(false)
    setSelectedAmenityId(null)
    map.flyTo({
      center: stateRefs.current.siteLngLat,
      zoom: 16.5,
      pitch: 58,
      bearing: -18,
      duration: 1050,
    })
  }, [])

  const flyToRegionOverview = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    setTourPlaying(false)
    setShowRings(true)
    map.flyTo({
      center: stateRefs.current.siteLngLat,
      zoom: 12.6,
      pitch: 48,
      bearing: -12,
      duration: 1200,
    })
  }, [])

  const flyToUnitPerspective = useCallback(
    (view = unitGeoView) => {
      const map = mapRef.current
      if (!map) return
      setTourPlaying(false)
      const rad = (view.bearingDeg * Math.PI) / 180
      const latRad = (view.lat * Math.PI) / 180
      const lookAheadM = 200
      const targetLng = view.lng + (Math.sin(rad) * lookAheadM) / (111_320 * Math.cos(latRad))
      const targetLat = view.lat + (Math.cos(rad) * lookAheadM) / 111_320
      map.flyTo({
        center: [targetLng, targetLat],
        zoom: 15.8,
        pitch: 60, // Clamped safely below horizon clipping
        bearing: view.bearingDeg,
        duration: 1150,
      })
    },
    [unitGeoView]
  )

  const flyToAmenity = useCallback((amenity: SurroundingAmenity) => {
    const map = mapRef.current
    if (!map) return
    setSelectedAmenityId(amenity.id)
    setPanelTab('amenities')
    map.flyTo({
      center: [amenity.lng, amenity.lat],
      zoom: 16.1,
      pitch: 55,
      bearing: -18,
      duration: 1150,
    })
  }, [])

  // Auto-play Flyover Tour across key surrounding landmarks
  useEffect(() => {
    if (!tourPlaying) return
    const stopId = TOUR_STOP_IDS[tourIndex % TOUR_STOP_IDS.length]
    const stop = SURROUNDING_3D_AMENITIES.find((a) => a.id === stopId)
    if (stop) flyToAmenity(stop)
    const timer = window.setInterval(() => {
      setTourIndex((i) => {
        const next = (i + 1) % TOUR_STOP_IDS.length
        const nextStop = SURROUNDING_3D_AMENITIES.find((a) => a.id === TOUR_STOP_IDS[next])
        if (nextStop) flyToAmenity(nextStop)
        return next
      })
    }, 4500)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourPlaying])

  useEffect(() => {
    if (!focusLandmarkId || focusNonce === 0) return
    const match = SURROUNDING_3D_AMENITIES.find(
      (a) => a.id === focusLandmarkId || a.svgId === focusLandmarkId
    )
    if (match) {
      setTourPlaying(false)
      flyToAmenity(match)
    }
  }, [focusLandmarkId, focusNonce, flyToAmenity])

  useEffect(() => {
    if (!mapEl.current || !MAPBOX_PUBLIC_TOKEN) return
    mapboxgl.accessToken = MAPBOX_PUBLIC_TOKEN

    const map = new mapboxgl.Map({
      container: mapEl.current,
      style: MAPBOX_STYLES[styleKey].url,
      center: stateRefs.current.siteLngLat,
      zoom: 17.5,
      pitch: 54,
      maxPitch: 64,
      bearing: -24,
      antialias: true,
      fadeDuration: 150,
      maxTileCacheSize: 64,
    })
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'bottom-right')
    mapRef.current = map

    const origin = mapboxgl.MercatorCoordinate.fromLngLat([FENICA_MAP_SITE.lng, FENICA_MAP_SITE.lat], 0)
    const meterScale = origin.meterInMercatorCoordinateUnits()
    originMercRef.current = origin
    meterScaleRef.current = meterScale

    // Click handler for interactive 2-point distance measuring tool
    map.on('click', (e) => {
      if (!stateRefs.current.measureMode) return
      const pt: [number, number] = [e.lngLat.lng, e.lngLat.lat]
      setMeasurePts((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]))
    })

    // Shared Three.js scene mounted directly inside Mapbox GL's WebGL context
    const scene = new THREE.Scene()
    const camera = new THREE.Camera()

    scene.add(new THREE.HemisphereLight('#f0f7ff', '#475569', 1.4))
    const sun = new THREE.DirectionalLight('#fff7e6', 1.9)
    sun.position.set(160, 260, 120)
    scene.add(sun)
    sunLightRef.current = sun
    const fill = new THREE.DirectionalLight('#93c5fd', 0.72)
    fill.position.set(-140, 120, -160)
    scene.add(fill)

    // Glowing gold 3D apartment highlight beacon & outward arrow
    const beacon = new THREE.Group()
    beacon.name = 'selected-unit-beacon'
    const ringGeo = new THREE.RingGeometry(4.0, 6.2, 28)
    ringGeo.rotateX(-Math.PI / 2)
    beacon.add(
      new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#f7e1a0', side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
      )
    )
    beacon.add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 16), new THREE.MeshBasicMaterial({ color: '#fbbf24' })))
    const arrowShaft = new THREE.BoxGeometry(1.4, 0.8, 16)
    arrowShaft.translate(0, 0.4, -12)
    const arrowHead = new THREE.ConeGeometry(3.4, 8, 6)
    arrowHead.rotateX(-Math.PI / 2)
    arrowHead.translate(0, 0.4, -23)
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#fde047' })
    beacon.add(new THREE.Mesh(arrowShaft, arrowMat))
    beacon.add(new THREE.Mesh(arrowHead, arrowMat))
    scene.add(beacon)
    beaconRef.current = beacon

    // Load Fenica twin-tower project.glb + 8 refined Blender amenity GLBs
    let disposed = false
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)

    const buildingAnchor = new THREE.Group()
    buildingAnchor.name = 'fenica-3d-building'
    buildingAnchor.rotation.y = -THREE.MathUtils.degToRad(stateRefs.current.effectiveBearing)
    buildingAnchor.scale.setScalar(stateRefs.current.cal.scaleMult)
    scene.add(buildingAnchor)
    buildingAnchorRef.current = buildingAnchor

    const amenityGroup = new THREE.Group()
    amenityGroup.name = 'fenica-3d-amenities'
    scene.add(amenityGroup)
    amenityGroupRef.current = amenityGroup

    loader.load(
      '/models/project-map.glb',
      (gltf) => {
        if (disposed) return
        const root = gltf.scene
        const cx = (BUILDING_BOUNDS.xMin + BUILDING_BOUNDS.xMax) * 0.5
        const cz = (BUILDING_BOUNDS.zMin + BUILDING_BOUNDS.zMax) * 0.5
        const s = FENICA_MAP_SITE.rawToMeters
        root.position.set(-cx * s, -BUILDING_BOUNDS.yMin * s, -cz * s)
        root.scale.set(s, s, s)
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh
            if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
            mesh.frustumCulled = true
            mesh.matrixAutoUpdate = false
            mesh.updateMatrix()
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            mats.forEach((m) => {
              m.side = THREE.FrontSide
              if (m instanceof THREE.MeshStandardMaterial) {
                m.metalness = Math.min(m.metalness, 0.1)
                m.roughness = Math.max(m.roughness, 0.5)
                m.needsUpdate = true
              }
            })
          }
        })
        buildingAnchor.add(root)
        setModelsLoadedCount((c) => c + 1)
        map.triggerRepaint()
      },
      undefined,
      (err) => console.warn('[Mapbox3DView] Failed to load project.glb:', err)
    )

    const uniqueUrls = [...new Set(SURROUNDING_3D_AMENITIES.map((a) => a.modelUrl))]
    uniqueUrls.forEach((url) => {
      loader.load(
        url,
        (gltf) => {
          if (disposed) return
          const matching = SURROUNDING_3D_AMENITIES.filter((a) => a.modelUrl === url)
          matching.forEach((amenity) => {
            const clone = gltf.scene.clone(true)
            const coord = mapboxgl.MercatorCoordinate.fromLngLat([amenity.lng, amenity.lat], 0)
            const dx = (coord.x - origin.x) / meterScale
            const dz = (coord.y - origin.y) / meterScale
            clone.position.set(dx, 0, dz)
            clone.scale.setScalar(amenity.modelScale)
            if (amenity.rotYDeg) clone.rotation.y = THREE.MathUtils.degToRad(amenity.rotYDeg)
            clone.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh
                if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
                m.frustumCulled = true
                m.matrixAutoUpdate = false
                m.updateMatrix()
              }
            })
            amenityGroup.add(clone)
          })
          setModelsLoadedCount((c) => c + matching.length)
          map.triggerRepaint()
        },
        undefined,
        (err) => console.warn(`[Mapbox3DView] Failed to load amenity ${url}:`, err)
      )
    })

    let renderer: THREE.WebGLRenderer | null = null
    const rotationX = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2)
    const modelTransformMatrix = new THREE.Matrix4()
      .makeTranslation(origin.x, origin.y, origin.z)
      .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
      .multiply(rotationX)
    // Reusable scratch matrix/vectors to avoid per-frame GC allocations during pan/orbit/zoom
    const scratchViewProj = new THREE.Matrix4()
    const scratchGround = new THREE.Vector4()
    const scratchRoof = new THREE.Vector4()

    const custom3dLayer: mapboxgl.CustomLayerInterface = {
      id: 'fenica-3d-models-layer',
      type: 'custom',
      renderingMode: '3d',
      onAdd(_map, gl) {
        renderer = new THREE.WebGLRenderer({ canvas: _map.getCanvas(), context: gl, antialias: true })
        renderer.autoClear = false
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.shadowMap.enabled = false
      },
      render(_gl, matrix) {
        if (!renderer) return
        scratchViewProj.fromArray(matrix).multiply(modelTransformMatrix)
        camera.projectionMatrix.copy(scratchViewProj)
        renderer.resetState()
        renderer.render(scene, camera)

        // Keep every amenity pill cleanly elevated ABOVE its actual rendered 3D roof peak
        const markers = amenityMarkersRef.current
        const metas = amenityLabelMetaRef.current
        if (stateRefs.current.showLabels && markers.length > 0 && metas.length === markers.length) {
          const halfH = _gl.drawingBufferHeight / (2 * (window.devicePixelRatio || 1))
          const hPx = map.getContainer().clientHeight * 0.5 || halfH
          for (let i = 0; i < markers.length; i++) {
            const meta = metas[i]
            scratchGround.set(meta.dx, 0, meta.dz, 1).applyMatrix4(scratchViewProj)
            scratchRoof.set(meta.dx, meta.roofY, meta.dz, 1).applyMatrix4(scratchViewProj)
            if (scratchGround.w > 0 && scratchRoof.w > 0) {
              const gy = (1 - scratchGround.y / scratchGround.w) * hPx
              const ry = (1 - scratchRoof.y / scratchRoof.w) * hPx
              const lift = Math.max(24, Math.min(220, Math.round(gy - ry + 12)))
              if (Math.abs(lift - meta.lastOffsetY) >= 2) {
                meta.lastOffsetY = lift
                markers[i].setOffset([0, -lift])
              }
            }
          }
        }
      },
    }

    const attachMapLayers = () => {
      if (disposed) return
      const st = stateRefs.current
      try {
        map.setConfigProperty('basemap', 'lightPreset', st.solar.lightPreset)
      } catch {}

      if (!map.getLayer('context-3d-buildings') && map.getSource('composite')) {
        try {
          map.addLayer({
            id: 'context-3d-buildings',
            source: 'composite',
            'source-layer': 'building',
            filter: ['==', 'extrude', 'true'],
            type: 'fill-extrusion',
            minzoom: 13.5,
            paint: {
              'fill-extrusion-color': '#1e293b',
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': ['get', 'min_height'],
              'fill-extrusion-opacity': 0.52,
            },
          })
        } catch {}
      }

      // Highlighted gold site boundary pad (5,537 m²)
      if (!map.getSource('fenica-site-boundary')) {
        map.addSource('fenica-site-boundary', {
          type: 'geojson',
          data: makeSiteBoundaryGeoJson(st.siteLngLat[0], st.siteLngLat[1], st.effectiveBearing, st.cal.scaleMult),
        })
        map.addLayer({
          id: 'fenica-site-fill',
          type: 'fill',
          source: 'fenica-site-boundary',
          paint: { 'fill-color': '#d4ae6f', 'fill-opacity': 0.18 },
        })
        map.addLayer({
          id: 'fenica-site-outline',
          type: 'line',
          source: 'fenica-site-boundary',
          paint: { 'line-color': '#f7e1a0', 'line-width': 2.5, 'line-opacity': 0.92 },
        })
      }

      // Distance rings (1 / 2 / 3 / 5 km)
      if (!map.getSource('fenica-distance-rings')) {
        map.addSource('fenica-distance-rings', {
          type: 'geojson',
          data: st.showRings
            ? makeDistanceRingsGeoJson(st.siteLngLat[0], st.siteLngLat[1])
            : { type: 'FeatureCollection', features: [] },
        })
        map.addLayer({
          id: 'fenica-distance-rings-line',
          type: 'line',
          source: 'fenica-distance-rings',
          filter: ['==', ['get', 'kind'], 'ring'],
          paint: { 'line-color': '#38bdf8', 'line-width': 1.8, 'line-opacity': 0.78, 'line-dasharray': [2.5, 1.5] },
        })
        map.addLayer({
          id: 'fenica-distance-rings-label',
          type: 'symbol',
          source: 'fenica-distance-rings',
          filter: ['==', ['get', 'kind'], 'label'],
          layout: { 'text-field': ['get', 'label'], 'text-size': 12, 'text-offset': [0, -0.6] },
          paint: { 'text-color': '#e0f2fe', 'text-halo-color': '#060d16', 'text-halo-width': 2 },
        })
      }

      // Metro Line 1 glowing corridor
      if (!map.getSource('fenica-metro-corridor')) {
        map.addSource('fenica-metro-corridor', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: METRO_CORRIDOR_COORDS },
          },
        })
        map.addLayer({
          id: 'fenica-metro-corridor-glow',
          type: 'line',
          source: 'fenica-metro-corridor',
          paint: { 'line-color': '#2dd4bf', 'line-width': 8, 'line-opacity': 0.28, 'line-blur': 4 },
        })
        map.addLayer({
          id: 'fenica-metro-corridor-line',
          type: 'line',
          source: 'fenica-metro-corridor',
          paint: { 'line-color': '#5eead4', 'line-width': 3, 'line-dasharray': [2.2, 1.4] },
        })
      }

      // Selected apartment directional view cone
      if (!map.getSource('fenica-unit-cone')) {
        map.addSource('fenica-unit-cone', {
          type: 'geojson',
          data: st.showViewCone
            ? makeViewConeGeoJson(st.unitGeoView.lng, st.unitGeoView.lat, st.unitGeoView.bearingDeg)
            : { type: 'FeatureCollection', features: [] },
        })
        map.addLayer({
          id: 'fenica-unit-cone-fill',
          type: 'fill',
          source: 'fenica-unit-cone',
          filter: ['==', ['get', 'kind'], 'cone'],
          paint: { 'fill-color': '#f7e1a0', 'fill-opacity': 0.2 },
        })
        map.addLayer({
          id: 'fenica-unit-cone-outline',
          type: 'line',
          source: 'fenica-unit-cone',
          filter: ['==', ['get', 'kind'], 'cone'],
          paint: { 'line-color': '#f7e1a0', 'line-width': 1.8, 'line-opacity': 0.8 },
        })
        map.addLayer({
          id: 'fenica-unit-cone-ray',
          type: 'line',
          source: 'fenica-unit-cone',
          filter: ['==', ['get', 'kind'], 'ray'],
          paint: { 'line-color': '#fde047', 'line-width': 2.6, 'line-dasharray': [2, 1.5] },
        })
      }

      // Driving road route line (from Mapbox Directions API)
      if (!map.getSource('fenica-amenity-route')) {
        map.addSource('fenica-amenity-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        })
        map.addLayer({
          id: 'fenica-amenity-route-glow',
          type: 'line',
          source: 'fenica-amenity-route',
          paint: { 'line-color': '#fbbf24', 'line-width': 8, 'line-opacity': 0.28, 'line-blur': 3 },
        })
        map.addLayer({
          id: 'fenica-amenity-route-line',
          type: 'line',
          source: 'fenica-amenity-route',
          paint: { 'line-color': '#fde047', 'line-width': 3.5 },
        })
      }

      // Interactive 2-point measure overlay
      if (!map.getSource('fenica-measure')) {
        map.addSource('fenica-measure', {
          type: 'geojson',
          data: makeMeasureGeoJson(st.measurePts),
        })
        map.addLayer({
          id: 'fenica-measure-line',
          type: 'line',
          source: 'fenica-measure',
          filter: ['==', ['get', 'kind'], 'line'],
          paint: { 'line-color': '#fb7185', 'line-width': 3, 'line-dasharray': [1.5, 1] },
        })
        map.addLayer({
          id: 'fenica-measure-pts',
          type: 'circle',
          source: 'fenica-measure',
          filter: ['==', ['get', 'kind'], 'pt'],
          paint: { 'circle-radius': 6, 'circle-color': '#fb7185', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
        })
      }

      if (!map.getLayer(custom3dLayer.id)) {
        map.addLayer(custom3dLayer)
      }
      syncAllOverlays(map)
    }

    map.on('style.load', attachMapLayers)

    // Floating overhead callout pills for surrounding amenities (positioned cleanly ABOVE each 3D model roof peak)
    amenityLabelMetaRef.current = []
    amenityMarkersRef.current = SURROUNDING_3D_AMENITIES.map((amenity) => {
      const coord = mapboxgl.MercatorCoordinate.fromLngLat([amenity.lng, amenity.lat], 0)
      const dx = (coord.x - origin.x) / meterScale
      const dz = (coord.y - origin.y) / meterScale
      const roofY = (AMENITY_RAW_HEIGHT_M[amenity.modelUrl] ?? 18) * amenity.modelScale
      amenityLabelMetaRef.current.push({ dx, dz, roofY, lastOffsetY: 36 })

      const wrap = document.createElement('button')
      wrap.type = 'button'
      wrap.style.cssText = 'cursor:pointer;display:flex;flex-direction:column;align-items:center;background:transparent;border:none;padding:0;transition:transform 140ms ease;'
      wrap.onmouseenter = () => { wrap.style.transform = 'scale(1.06)' }
      wrap.onmouseleave = () => { wrap.style.transform = 'scale(1)' }
      wrap.innerHTML =
        `<span style="display:inline-flex;align-items:center;gap:5px;background:rgba(6,13,22,0.92);color:#f8fafc;font-weight:700;font-size:10px;padding:3px 8px;border-radius:999px;border:1.5px solid ${amenity.accentColor};box-shadow:0 4px 14px rgba(0,0,0,0.55);white-space:nowrap;backdrop-filter:blur(6px);">` +
        `<span style="width:6px;height:6px;border-radius:999px;background:${amenity.accentColor};display:inline-block;flex-shrink:0"></span>` +
        `<span>${amenity.shortName}</span>` +
        `<span style="color:${amenity.accentColor};font-weight:800">${amenity.time}</span>` +
        `</span>` +
        `<span style="width:1.5px;height:10px;background:${amenity.accentColor};opacity:0.85;display:block;"></span>` +
        `<span style="width:5px;height:5px;border-radius:999px;background:${amenity.accentColor};box-shadow:0 0 6px ${amenity.accentColor};display:block;"></span>`
      wrap.addEventListener('click', () => {
        setTourPlaying(false)
        flyToAmenity(amenity)
      })
      return new mapboxgl.Marker({ element: wrap, anchor: 'bottom', offset: [0, -36] })
        .setLngLat([amenity.lng, amenity.lat])
        .addTo(map)
    })

    return () => {
      disposed = true
      amenityMarkersRef.current.forEach((mk) => mk.remove())
      amenityMarkersRef.current = []
      amenityLabelMetaRef.current = []
      beaconRef.current = null
      buildingAnchorRef.current = null
      amenityGroupRef.current = null
      sunLightRef.current = null
      renderer?.dispose()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cursor feedback when measuring
  useEffect(() => {
    const c = mapRef.current?.getCanvas()
    if (c) c.style.cursor = measureMode ? 'crosshair' : ''
  }, [measureMode])

  useEffect(() => {
    const map = mapRef.current
    if (map) map.setStyle(MAPBOX_STYLES[styleKey].url)
  }, [styleKey])

  const fullCode = activeUnit ? formatFloorUnitCode(activeLevel.label, activeUnit.code) : 'A12.01'
  const activeTourStop = tourPlaying
    ? SURROUNDING_3D_AMENITIES.find((a) => a.id === TOUR_STOP_IDS[tourIndex % TOUR_STOP_IDS.length]) ?? null
    : null

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060d16]">
      {!MAPBOX_PUBLIC_TOKEN ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-200">
          <div className="rounded-2xl border border-gold-400/40 bg-navy-950/90 px-6 py-5 shadow-2xl">
            <p className="text-sm font-black text-gold-300">Chưa cấu hình PUBLIC_MAPBOX_TOKEN</p>
            <p className="mt-1.5 max-w-md text-xs text-slate-300">
              Vui lòng thêm biến môi trường <code className="rounded bg-white/10 px-1.5 py-0.5 text-gold-200">PUBLIC_MAPBOX_TOKEN</code> trong{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-slate-100">apps/remote-catalog/.env.local</code> hoặc Vercel Environment Variables để mở Bản đồ 3D Mapbox.
            </p>
          </div>
        </div>
      ) : null}
      <div ref={mapEl} className="h-full w-full" />

      {/* Top-left high-contrast control cluster (legible on both dark satellite & bright daylight Standard 3D) */}
      <div className="pointer-events-auto absolute top-3 left-3 z-10 flex max-w-[calc(100%-340px)] flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-0.5 rounded-xl border border-white/20 bg-[#060d16]/90 p-1 shadow-xl backdrop-blur-md">
          {(Object.keys(MAPBOX_STYLES) as StyleKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setStyleKey(k)}
              className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition active:scale-95 sm:text-[11px] ${
                styleKey === k ? 'bg-gold-500 text-navy-950' : 'text-slate-100 hover:bg-white/15'
              }`}
            >
              {MAPBOX_STYLES[k].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={flyToFenicaOverview}
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-gold-400/50 bg-[#060d16]/90 px-2.5 py-1.5 text-[10px] font-bold text-gold-300 shadow-xl backdrop-blur-md transition hover:bg-gold-500 hover:text-navy-950 sm:text-[11px]"
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Về Fenica</span>
        </button>

        <button
          type="button"
          onClick={flyToRegionOverview}
          className="hidden cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-[#060d16]/90 px-2.5 py-1.5 text-[10px] font-bold text-sky-200 shadow-xl backdrop-blur-md transition hover:bg-sky-400 hover:text-navy-950 sm:inline-flex sm:text-[11px]"
        >
          <span>Toàn vùng</span>
        </button>

        <button
          type="button"
          onClick={() => setTourPlaying((v) => !v)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-xl backdrop-blur-md transition sm:text-[11px] ${
            tourPlaying
              ? 'border-emerald-300 bg-emerald-400 text-navy-950'
              : 'border-white/20 bg-[#060d16]/90 text-emerald-300 hover:bg-emerald-500/20'
          }`}
        >
          {tourPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{tourPlaying ? 'Dừng tour' : 'Tour tiện ích'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMeasureMode((v) => {
              if (v) setMeasurePts([])
              return !v
            })
          }}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold shadow-xl backdrop-blur-md transition sm:text-[11px] ${
            measureMode
              ? 'border-rose-300 bg-rose-400 text-navy-950'
              : 'border-white/20 bg-[#060d16]/90 text-rose-200 hover:bg-rose-500/20'
          }`}
        >
          <Ruler className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{measureMode ? 'Đang đo...' : 'Đo khoảng cách'}</span>
        </button>

        <button
          type="button"
          onClick={() => setCalOpen((v) => !v)}
          title="Cân chỉnh vị trí & góc xoay lô đất Fenica"
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-xl backdrop-blur-md transition sm:text-[11px] ${
            calOpen
              ? 'border-gold-300 bg-gold-500 text-navy-950'
              : 'border-white/20 bg-[#060d16]/90 text-slate-200 hover:text-gold-300'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => openModal('guide')}
          title="Hướng dẫn sử dụng bản đồ 3D & tính năng"
          aria-label="Mở hướng dẫn sử dụng"
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/20 bg-[#060d16]/90 px-2 py-1.5 text-[10px] font-bold text-gold-300 shadow-xl backdrop-blur-md transition hover:bg-gold-500 hover:text-navy-950 sm:text-[11px]"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Optional fine site calibration popover (saved in localStorage) */}
      {calOpen && (
        <div className="pointer-events-auto absolute top-14 left-3 z-20 flex w-64 flex-col gap-2 rounded-2xl border border-gold-400/45 bg-[#060d16]/95 p-3 text-[11px] text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="font-black text-gold-300">Cân chỉnh lô đất Fenica</span>
            <button
              type="button"
              onClick={() => setCal(DEFAULT_CAL)}
              className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
          <label className="flex flex-col gap-0.5">
            <span className="flex justify-between text-[10px] text-slate-300">
              <span>Đông / Tây</span>
              <span className="font-mono text-gold-300">{cal.eastM > 0 ? `+${cal.eastM}` : cal.eastM}m</span>
            </span>
            <input type="range" min={-150} max={150} step={2} value={cal.eastM} onChange={(e) => setCal((c) => ({ ...c, eastM: Number(e.target.value) }))} className="accent-gold-400" />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="flex justify-between text-[10px] text-slate-300">
              <span>Bắc / Nam</span>
              <span className="font-mono text-gold-300">{cal.northM > 0 ? `+${cal.northM}` : cal.northM}m</span>
            </span>
            <input type="range" min={-150} max={150} step={2} value={cal.northM} onChange={(e) => setCal((c) => ({ ...c, northM: Number(e.target.value) }))} className="accent-gold-400" />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="flex justify-between text-[10px] text-slate-300">
              <span>Góc xoay tòa nhà</span>
              <span className="font-mono text-gold-300">{effectiveBearing}°</span>
            </span>
            <input type="range" min={-90} max={90} step={1} value={cal.bearingDeltaDeg} onChange={(e) => setCal((c) => ({ ...c, bearingDeltaDeg: Number(e.target.value) }))} className="accent-gold-400" />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="flex justify-between text-[10px] text-slate-300">
              <span>Tỉ lệ khối nhà</span>
              <span className="font-mono text-gold-300">{Math.round(cal.scaleMult * 100)}%</span>
            </span>
            <input type="range" min={0.7} max={1.4} step={0.02} value={cal.scaleMult} onChange={(e) => setCal((c) => ({ ...c, scaleMult: Number(e.target.value) }))} className="accent-gold-400" />
          </label>
        </div>
      )}

      {/* Measure tool floating readout */}
      {measureMode && (
        <div className="pointer-events-auto absolute bottom-14 left-3 z-20 flex items-center gap-2 rounded-xl border border-rose-400/60 bg-[#060d16]/94 px-3 py-1.5 text-xs text-white shadow-xl backdrop-blur-md">
          <Ruler className="h-3.5 w-3.5 text-rose-300" />
          {measurePts.length === 0 && <span>Chạm điểm đầu trên bản đồ để đo khoảng cách</span>}
          {measurePts.length === 1 && <span>Chạm điểm thứ 2 để tính khoảng cách</span>}
          {measureDistanceM !== null && (
            <span>
              Khoảng cách thẳng:{' '}
              <strong className="text-rose-300">
                {measureDistanceM >= 1000
                  ? `${(measureDistanceM / 1000).toFixed(2)} km`
                  : `${Math.round(measureDistanceM)} m`}
              </strong>{' '}
              • ~{Math.max(1, Math.round(measureDistanceM / 550))} phút đi xe
            </span>
          )}
          {measurePts.length > 0 && (
            <button
              type="button"
              onClick={() => setMeasurePts([])}
              className="cursor-pointer rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20"
            >
              Xóa
            </button>
          )}
        </div>
      )}

      {/* Active Flyover Tour banner */}
      {activeTourStop && (
        <div className="pointer-events-auto absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-emerald-400/55 bg-[#060d16]/94 px-3.5 py-2 text-xs text-white shadow-2xl backdrop-blur-md">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          <div>
            <div className="text-[10px] font-bold text-emerald-300">
              Tour tiện ích {tourIndex + 1}/{TOUR_STOP_IDS.length} • {activeTourStop.time}
            </div>
            <div className="font-black text-white">{activeTourStop.name}</div>
          </div>
          <button
            type="button"
            onClick={() => setTourPlaying(false)}
            className="cursor-pointer rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-100 hover:bg-white/20"
          >
            Dừng
          </button>
        </div>
      )}

      {/* Bottom-left compact daylight solar slider & layer toggle chips */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-10 hidden flex-wrap items-center gap-1.5 rounded-2xl border border-white/18 bg-[#060d16]/92 px-2.5 py-1.5 text-[10px] text-slate-100 shadow-xl backdrop-blur-md sm:flex">
        <Sun className="h-3.5 w-3.5 text-amber-300" />
        <input
          type="range"
          aria-label="Giờ mô phỏng ánh nắng"
          min={6}
          max={19}
          step={0.5}
          value={solarHour}
          onChange={(e) => setSolarHour(Number(e.target.value))}
          className="h-1.5 w-20 cursor-pointer accent-amber-300"
        />
        <span className="w-10 font-mono font-bold text-amber-200">{formatHour(solarHour)}</span>
        <span className="border-r border-white/15 pr-2 text-slate-300">{solar.labelVi}</span>
        {(
          [
            { label: '3D', active: show3dModels, toggle: () => setShow3dModels((v) => !v) },
            { label: 'Metro', active: showMetro, toggle: () => setShowMetro((v) => !v) },
            { label: 'Bán kính', active: showRings, toggle: () => setShowRings((v) => !v) },
            { label: 'Nhãn', active: showLabels, toggle: () => setShowLabels((v) => !v) },
          ] as const
        ).map((l) => (
          <button
            key={l.label}
            type="button"
            onClick={l.toggle}
            aria-pressed={l.active}
            className={`cursor-pointer rounded-md px-1.5 py-0.5 font-bold transition ${
              l.active ? 'bg-teal-400 text-navy-950' : 'bg-white/10 text-slate-300 hover:bg-white/20'
            }`}
          >
            {l.label}
          </button>
        ))}
        <span className="ml-1 hidden font-mono text-[9px] text-emerald-300 lg:inline">
          • {Math.min(modelsLoadedCount, SURROUNDING_3D_AMENITIES.length + 1)}/15 GLB
        </span>
      </div>

      {/* Right collapsible inspector: Unit Sightline Compass + Surrounding 3D Amenities */}
      <div className="pointer-events-auto absolute top-3 right-3 z-20 flex items-start gap-1.5">
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-label={panelOpen ? 'Thu gọn bảng hướng căn & tiện ích' : 'Mở bảng hướng căn & tiện ích'}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-[#060d16]/90 text-gold-300 shadow-xl backdrop-blur-md transition hover:bg-gold-500/20"
        >
          {panelOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        {panelOpen && (
          <aside className="glass-surface-gold flex max-h-[calc(100%-1.5rem)] w-[290px] flex-col gap-2.5 rounded-2xl p-3 sm:w-[316px]">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-navy-950/80 p-1">
              <button
                type="button"
                onClick={() => setPanelTab('unit')}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                  panelTab === 'unit'
                    ? 'bg-gold-500 text-navy-950'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Hướng từng căn</span>
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('amenities')}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                  panelTab === 'amenities'
                    ? 'bg-teal-400 text-navy-950'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Tiện ích 3D ({SURROUNDING_3D_AMENITIES.length})</span>
              </button>
            </div>

            {panelTab === 'unit' ? (
              <div className="custom-scrollbar flex max-h-[44dvh] flex-col gap-2.5 overflow-y-auto pr-0.5">
                <div className="flex items-center gap-1.5">
                  <label className="flex flex-1 items-center gap-1.5 rounded-lg border border-white/12 bg-navy-950/80 px-2 py-1 text-[11px] text-slate-300">
                    <span className="font-bold text-gold-300">Tầng</span>
                    <select
                      aria-label="Chọn tầng xem hướng trên bản đồ"
                      value={floorIndex}
                      onChange={(e) => setFloorIndex(Number(e.target.value))}
                      className="w-full cursor-pointer bg-transparent font-bold text-white focus:outline-none"
                    >
                      {RESIDENTIAL_FLOORS.map((f) => (
                        <option key={f.index} value={f.index} className="bg-[#09121d] text-white">
                          Tầng {f.label} ({Math.round(((f.yMin + f.yMax) * 0.5 - BUILDING_BOUNDS.yMin) * FENICA_MAP_SITE.rawToMeters)}m)
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex shrink-0 gap-0.5 rounded-lg bg-navy-950/80 p-0.5">
                    {(['A', 'B'] as const).map((blk) => {
                      const disabled = blk === 'A' && activeLevel.index === 22
                      return (
                        <button
                          key={blk}
                          type="button"
                          disabled={disabled}
                          onClick={() => setBlockFilter(blk)}
                          className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-extrabold transition disabled:opacity-35 ${
                            blockFilter === blk
                              ? 'bg-gold-500 text-navy-950'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Tháp {blk}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="custom-scrollbar flex flex-wrap gap-1">
                  {floorUnits.map((u) => (
                    <button
                      key={u.code}
                      type="button"
                      onClick={() => setUnitCode(u.code)}
                      className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-bold transition ${
                        activeUnit?.code === u.code
                          ? 'bg-gold-500 text-navy-950 shadow-sm shadow-gold-500/40'
                          : 'border border-white/10 bg-white/5 text-slate-200 hover:border-gold-400/50'
                      }`}
                    >
                      {u.code}
                    </button>
                  ))}
                </div>

                {activeUnit && (
                  <div className="flex flex-col gap-2 rounded-xl border border-gold-400/35 bg-navy-950/80 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-black text-white">{fullCode}</span>
                          <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold text-gold-300">
                            {activeUnit.type}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {activeUnit.builtUpArea} m² tim tường • Cao độ ~{Math.round(unitGeoView.altitudeM)}m
                        </div>
                      </div>
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full border border-gold-400/50 bg-navy-900/90">
                        <Navigation
                          className="h-4 w-4 text-gold-300 transition-transform duration-300"
                          style={{ transform: `rotate(${unitGeoView.bearingDeg}deg)` }}
                        />
                        <span className="font-mono text-[9px] font-bold text-gold-200">
                          {Math.round(unitGeoView.bearingDeg)}°
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <div className="rounded-lg bg-white/5 px-2 py-1.5">
                        <div className="text-[9px] text-slate-400 uppercase">Hướng ban công</div>
                        <div className="font-extrabold text-gold-300">{unitGeoView.compassVi}</div>
                      </div>
                      <div className="rounded-lg bg-white/5 px-2 py-1.5">
                        <div className="text-[9px] text-slate-400 uppercase">Tiện ích trước mặt</div>
                        <div className="font-extrabold text-teal-300">
                          {unitGeoView.visibleAmenities.length} địa điểm
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-1.5 rounded-lg bg-gold-500/10 px-2 py-1.5 text-[10px] text-gold-100">
                      <Sun className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-400" />
                      <span>{unitGeoView.sunlightNote}</span>
                    </div>

                    {unitGeoView.visibleAmenities.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <div className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                          Tầm nhìn trực diện từ căn {fullCode}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {unitGeoView.visibleAmenities.slice(0, 5).map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => flyToAmenity(a)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-100 transition hover:border-teal-400/60 hover:text-teal-200"
                            >
                              <span>{a.shortName}</span>
                              <span className="text-gold-300">• {a.distanceKm} km</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => flyToUnitPerspective(unitGeoView)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-gold-400 to-gold-600 px-2.5 py-1.5 text-[11px] font-extrabold text-navy-950 transition hover:brightness-110 active:scale-95"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Nhìn từ căn</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowViewCone((v) => !v)}
                        className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                          showViewCone
                            ? 'border-teal-400/60 bg-teal-500/20 text-teal-200'
                            : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>{showViewCone ? 'Ẩn nón nhìn' : 'Hiện nón nhìn'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {selectedAmenity && routeInfo && (
                  <div className="flex items-center gap-2 rounded-xl border border-gold-400/45 bg-gold-500/12 px-2.5 py-1.5 text-[10px] text-gold-100">
                    <Route className="h-3.5 w-3.5 shrink-0 text-gold-300" />
                    <span>
                      {routeInfo.isRealRoad ? 'Lộ trình ô tô' : 'Đường nối thẳng'}:{' '}
                      <strong className="text-white">{routeInfo.distanceKm} km</strong> •{' '}
                      <strong className="text-teal-300">{routeInfo.durationMin} phút</strong>
                    </span>
                  </div>
                )}

                <div className="custom-scrollbar flex flex-wrap gap-1">
                  {AMENITY_FILTER_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAmenityFilter(t.id)}
                      className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                        amenityFilter === t.id
                          ? 'bg-teal-400 text-navy-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="custom-scrollbar flex max-h-[38dvh] flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {filteredAmenities.map((a) => {
                    const active = selectedAmenityId === a.id
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setTourPlaying(false)
                          flyToAmenity(a)
                        }}
                        className={`flex w-full cursor-pointer items-start gap-2 rounded-xl border p-2 text-left transition ${
                          active
                            ? 'border-gold-400/70 bg-gold-500/15'
                            : 'border-white/10 bg-navy-950/75 hover:border-white/25'
                        }`}
                      >
                        <div
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                          style={{ background: `${a.accentColor}22`, color: a.accentColor }}
                        >
                          <AmenityIcon category={a.category} className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[11px] font-extrabold text-white">{a.shortName}</span>
                            <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-gold-300">
                              {a.time} • {a.distanceKm}km
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-400">{a.detail}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
