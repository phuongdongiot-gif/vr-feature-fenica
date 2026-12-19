import {
  BUILDING_BOUNDS,
  getFloorLevel,
  getFloorPins,
  type FloorPin,
} from './floor-catalog'
import { PROJECT_INFO } from './project'

export type AmenityCategory =
  | 'metro'
  | 'park'
  | 'mall'
  | 'hospital'
  | 'education'
  | 'industrial'
  | 'golf'
  | 'hub'

export interface SurroundingAmenity {
  id: string
  /** Optional matching id from InteractiveLocationMap pills */
  svgId?: string
  name: string
  shortName: string
  category: AmenityCategory
  time: string
  distanceKm: number
  detail: string
  lng: number
  lat: number
  modelUrl: string
  /** Visual scale multiplier for the ~35m low-poly landmark on Mapbox 3D */
  modelScale: number
  /** Rotation around vertical axis in degrees */
  rotYDeg?: number
  accentColor: string
}

/**
 * Exact real-world placement & compass alignment of Fenica twin towers on Mapbox 3D.
 * - Top (-Z) of floor plan faces 12 deg (NNE toward KDL Sinh thai Ho Lang)
 * - Left (-X) faces 282 deg (WNW toward Nga 6 An Phu & Ga An Phu)
 * - Bottom (+Z) faces 192 deg (SSW toward Ga S12 & Landmark 81 / HCMC)
 * - Right (+X) faces 102 deg (ESE)
 */
export const FENICA_MAP_SITE = {
  /** Large plot centered flush along east curb of Tran Quang Dieu Road across user point (10.946937266607076, 106.74800818901127) */
  lng: 106.747752,
  lat: 10.946695,
  /** Aligned flush with the parcel road & rotated 180 deg opposite (-24 + 180 = 156 deg) */
  bearingDeg: 156,
  /** Scaled up cleanly to hug Tran Quang Dieu curb (~115.0m x 46.5m footprint, ~79.8m height) */
  rawToMeters: 0.1,
} as const

export const SURROUNDING_3D_AMENITIES: SurroundingAmenity[] = [
  {
    id: 'ho-lang',
    svgId: 'ho-lang',
    name: 'KDL Sinh thái Hố Lang',
    shortName: 'KDL Hố Lang',
    category: 'park',
    time: '2 phút',
    distanceKm: 1.1,
    detail: 'Hồ cảnh quan & rừng sinh thái 31 ha ngay phía Bắc dự án',
    lng: 106.74931,
    lat: 10.95711,
    modelUrl: '/models/amenities/eco-park.glb',
    modelScale: 3.4,
    accentColor: '#4ade80',
  },
  {
    id: 'nga-6-an-phu',
    svgId: 'nga-6-an-phu',
    name: 'Ngã 6 An Phú',
    shortName: 'Ngã 6 An Phú',
    category: 'hub',
    time: '3 phút',
    distanceKm: 0.7,
    detail: 'Nút giao huyết mạch Mỹ Phước – Tân Vạn & ĐT743',
    lng: 106.74051,
    lat: 10.94791,
    modelUrl: '/models/amenities/interchange-hub.glb',
    modelScale: 2.6,
    accentColor: '#e8c674',
  },
  {
    id: 'ga-an-phu',
    svgId: 'ga-an-phu',
    name: 'Ga An Phú • Metro số 1 (S11)',
    shortName: 'Ga An Phú',
    category: 'metro',
    time: '4 phút',
    distanceKm: 1.0,
    detail: 'Nhà ga trên cao S11 tuyến Metro số 1 TP. Mới – Suối Tiên',
    lng: 106.7388,
    lat: 10.9422,
    modelUrl: '/models/amenities/metro-station.glb',
    modelScale: 2.8,
    /** Aligned parallel along Metro Line 1 corridor (bearing 141.7° => rotY = 90 - 141.7 ≈ -52°) */
    rotYDeg: -52,
    accentColor: '#2dd4bf',
  },
  {
    id: 'ga-s12',
    svgId: 'ga-s12',
    name: 'Ga S12 • Metro số 1',
    shortName: 'Ga S12',
    category: 'metro',
    time: '5 phút',
    distanceKm: 1.3,
    detail: 'Nhà ga kế cận tuyến Metro số 1 kết nối thẳng về TP.HCM',
    lng: 106.7462,
    lat: 10.9355,
    modelUrl: '/models/amenities/metro-station.glb',
    modelScale: 2.8,
    /** Aligned parallel along Metro Line 1 corridor (bearing 132.9° => rotY = 90 - 132.9 ≈ -43°) */
    rotYDeg: -43,
    accentColor: '#2dd4bf',
  },
  {
    id: 'bv-an-phu',
    name: 'Bệnh viện Đa khoa An Phú',
    shortName: 'BVĐK An Phú',
    category: 'hospital',
    time: '5 phút',
    distanceKm: 1.1,
    detail: 'Cơ sở y tế đa khoa hiện đại ngay trục Đường 22/12',
    lng: 106.73718,
    lat: 10.94755,
    modelUrl: '/models/amenities/hospital.glb',
    modelScale: 2.7,
    accentColor: '#f87171',
  },
  {
    id: 'vsip-1',
    svgId: 'vsip-1',
    name: 'KCN VSIP 1',
    shortName: 'KCN VSIP 1',
    category: 'industrial',
    time: '6 phút',
    distanceKm: 2.9,
    detail: 'Khu công nghiệp Việt Nam – Singapore 1 kiểu mẫu',
    lng: 106.72505,
    lat: 10.9314,
    modelUrl: '/models/amenities/industrial-park.glb',
    modelScale: 3.6,
    accentColor: '#38bdf8',
  },
  {
    id: 'song-than-2',
    name: 'KCN Sóng Thần 2',
    shortName: 'KCN Sóng Thần 2',
    category: 'industrial',
    time: '7 phút',
    distanceKm: 3.2,
    detail: 'Trung tâm công nghiệp & logistics trọng điểm Dĩ An',
    lng: 106.74401,
    lat: 10.91821,
    modelUrl: '/models/amenities/industrial-park.glb',
    modelScale: 3.5,
    rotYDeg: 90,
    accentColor: '#38bdf8',
  },
  {
    id: 'vincom',
    svgId: 'vincom',
    name: 'Vincom Plaza Dĩ An',
    shortName: 'Vincom Plaza',
    category: 'mall',
    time: '8 phút',
    distanceKm: 4.3,
    detail: 'Trung tâm thương mại, rạp phim & ẩm thực sầm uất Dĩ An',
    lng: 106.74148,
    lat: 10.90841,
    modelUrl: '/models/amenities/shopping-mall.glb',
    modelScale: 3.5,
    accentColor: '#fbbf24',
  },
  {
    id: 'columbia-asia',
    name: 'BV Quốc tế Columbia Asia',
    shortName: 'BV Columbia Asia',
    category: 'hospital',
    time: '8 phút',
    distanceKm: 4.3,
    detail: 'Bệnh viện tiêu chuẩn quốc tế trên trục Đường 22/12',
    lng: 106.70723,
    lat: 10.95115,
    modelUrl: '/models/amenities/hospital.glb',
    modelScale: 3.4,
    accentColor: '#f87171',
  },
  {
    id: 'aeon-mall',
    name: 'AEON Mall Bình Dương Canary',
    shortName: 'AEON Mall Canary',
    category: 'mall',
    time: '14 phút',
    distanceKm: 4.2,
    detail: 'Đại siêu thị & trung tâm mua sắm Nhật Bản trên Đại lộ Bình Dương',
    lng: 106.71207,
    lat: 10.93115,
    modelUrl: '/models/amenities/shopping-mall.glb',
    modelScale: 3.8,
    rotYDeg: 25,
    accentColor: '#fbbf24',
  },
  {
    id: 'song-be-golf',
    name: 'Sân Golf Sông Bé',
    shortName: 'Sân Golf Sông Bé',
    category: 'golf',
    time: '14 phút',
    distanceKm: 5.0,
    detail: 'Sân golf 27 hố tiêu chuẩn quốc tế lâu đời hàng đầu khu vực',
    lng: 106.7067,
    lat: 10.9255,
    modelUrl: '/models/amenities/golf-course.glb',
    modelScale: 4.0,
    accentColor: '#34d399',
  },
  {
    id: 'lotte-mart',
    name: 'Lotte Mart & BVQT Becamex',
    shortName: 'Lotte Mart',
    category: 'mall',
    time: '15 phút',
    distanceKm: 6.0,
    detail: 'Tổ hợp thương mại Lotte Mart & Bệnh viện Quốc tế Becamex',
    lng: 106.71134,
    lat: 10.90553,
    modelUrl: '/models/amenities/shopping-mall.glb',
    modelScale: 3.6,
    accentColor: '#fbbf24',
  },
  {
    id: 'lang-dai-hoc',
    svgId: 'lang-dai-hoc',
    name: 'Làng Đại học Quốc gia TP.HCM',
    shortName: 'Làng ĐH QG',
    category: 'education',
    time: '14 phút',
    distanceKm: 10.2,
    detail: 'Khu đô thị Đại học Quốc gia TP.HCM với hơn 60.000 sinh viên',
    lng: 106.79631,
    lat: 10.86856,
    modelUrl: '/models/amenities/university.glb',
    modelScale: 4.8,
    accentColor: '#c084fc',
  },
  {
    id: 'ga-suoi-tien',
    svgId: 'ga-suoi-tien',
    name: 'Ga Metro Suối Tiên',
    shortName: 'Ga Suối Tiên',
    category: 'metro',
    time: '15 phút',
    distanceKm: 10.5,
    detail: 'Đầu mối trực tiếp tuyến Metro số 1 Bến Thành – Suối Tiên',
    lng: 106.81389,
    lat: 10.87944,
    modelUrl: '/models/amenities/metro-station.glb',
    modelScale: 4.0,
    /** Aligned parallel along Metro Line 1 corridor (bearing 127.9° => rotY = 90 - 127.9 ≈ -38°) */
    rotYDeg: -38,
    accentColor: '#2dd4bf',
  },
]

/**
 * Planned Metro Line 1 corridor coordinates running past Fenica (Ga An Phu S11 -> Ga S12 -> Ga Suoi Tien)
 */
export const METRO_CORRIDOR_COORDS: [number, number][] = [
  [106.7295, 10.9585],
  [106.7388, 10.9422], // Ga An Phu S11
  [106.7462, 10.9355], // Ga S12
  [106.7745, 10.9095],
  [106.81389, 10.87944], // Ga Suoi Tien
]

/**
 * Local outward facade angle (in degrees clockwise from floor-plan Top/-Z) for every unit slot on Fenica's towers.
 *   0   = Top (-Z, toward KDL Ho Lang)
 *   90  = Right (+X)
 *   180 = Bottom (+Z, toward Ga S12 / Landmark 81)
 *   270 = Left (-X, toward Nga 6 An Phu / Ga An Phu)
 */
const UNIT_LOCAL_FACADE_DEG: Record<string, number> = {
  'A-01': 0,
  'A-02': 0,
  'A-03': 0,
  'A-04': 0,
  'A-05': 45,
  'A-06': 180,
  'A-07': 180,
  'A-08': 180,
  'A-09': 180,
  'A-10': 180,
  'A-11': 225,
  'A-12': 270,
  'A-13': 270,
  'A-14': 270,
  'A-15': 315,

  'B-01': 270,
  'B-02': 330,
  'B-03': 45,
  'B-04': 90,
  'B-05': 90,
  'B-06': 90,
  'B-07': 135,
  'B-08': 180,
  'B-09': 180,
  'B-10': 180,
  'B-11': 180,
  'B-12': 180,
  'B-13': 235,
  'B-14': 0,
  'B-15': 0,
}

export interface UnitGeoView {
  unitCode: string
  floorIndex: number
  /** Local offset in meters relative to Fenica site center (+east, +north, +up) */
  eastM: number
  northM: number
  altitudeM: number
  /** Exact GPS coordinates of this apartment on the tower */
  lng: number
  lat: number
  /** True geographic compass bearing (0=North, 90=East, 180=South, 270=West) */
  bearingDeg: number
  compassVi: string
  sunlightNote: string
  /** Surrounding landmarks falling within +-52 deg of this apartment's view cone */
  visibleAmenities: SurroundingAmenity[]
}

const CENTER_X = (BUILDING_BOUNDS.xMin + BUILDING_BOUNDS.xMax) * 0.5
const CENTER_Z = (BUILDING_BOUNDS.zMin + BUILDING_BOUNDS.zMax) * 0.5
const PLAN_W = 8000
const PLAN_H = 4500

export function offsetLngLatByMeters(lng: number, lat: number, eastM: number, northM: number): [number, number] {
  const latRad = (lat * Math.PI) / 180
  const dLat = northM / 111_320
  const dLng = eastM / (111_320 * Math.cos(latRad))
  return [lng + dLng, lat + dLat]
}

export function computeBearingDeg(fromLng: number, fromLat: number, toLng: number, toLat: number): number {
  const lat1 = (fromLat * Math.PI) / 180
  const lat2 = (toLat * Math.PI) / 180
  const dLng = ((toLng - fromLng) * Math.PI) / 180
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

export function bearingToCompassVi(deg: number): string {
  const d = ((deg % 360) + 360) % 360
  if (d >= 337.5 || d < 22.5) return 'Bắc'
  if (d < 67.5) return 'Đông Bắc'
  if (d < 112.5) return 'Đông'
  if (d < 157.5) return 'Đông Nam'
  if (d < 202.5) return 'Nam'
  if (d < 247.5) return 'Tây Nam'
  if (d < 292.5) return 'Tây'
  return 'Tây Bắc'
}

function bearingToSunlightNote(deg: number): string {
  const d = ((deg % 360) + 360) % 360
  if (d >= 337.5 || d < 45) return 'Mát mẻ cả ngày, hướng hồ sinh thái thoáng gió'
  if (d < 135) return 'Đón nắng sáng dịu nhẹ, tránh nắng gắt buổi chiều'
  if (d < 215) return 'Đón gió Nam mát lành, tầm nhìn rộng về TP.HCM'
  return 'Đón ánh hoàng hôn rực rỡ, nhìn trọn trục Metro & đô thị'
}

function angularDiffDeg(a: number, b: number): number {
  let diff = ((a - b + 540) % 360) - 180
  if (diff < -180) diff += 360
  return Math.abs(diff)
}

export function getUnitGeoView(unitCode: string, floorIndex: number): UnitGeoView {
  const level = getFloorLevel(floorIndex)
  const pins = getFloorPins(level.groupId)
  const pin: FloorPin | undefined = pins.find((p) => p.id === unitCode) ?? pins[0]

  // Map 2D floor plan pixel coords to raw building meters centered at site origin
  const planSpanXM = (BUILDING_BOUNDS.xMax - BUILDING_BOUNDS.xMin) * FENICA_MAP_SITE.rawToMeters
  const planSpanZM = (BUILDING_BOUNDS.zMax - BUILDING_BOUNDS.zMin) * FENICA_MAP_SITE.rawToMeters

  let localX = 0
  let localNorth = 0
  if (pin) {
    const px = pin.rect ? pin.rect[0] + pin.rect[2] * 0.5 : pin.x
    const py = pin.rect ? pin.rect[1] + pin.rect[3] * 0.5 : pin.y
    // Map inside calibrated tower overlay bounds (matches BuildingExplorer planRectToStudio)
    const u = (px - 800) / (PLAN_W - 1500) - 0.5
    const v = 0.5 - (py - 1100) / (PLAN_H - 1800)
    localX = Math.max(-0.5, Math.min(0.5, u)) * planSpanXM * 0.92
    localNorth = Math.max(-0.5, Math.min(0.5, v)) * planSpanZM * 0.88
  } else {
    localX = ((BUILDING_BOUNDS.blockSplitX - CENTER_X) * FENICA_MAP_SITE.rawToMeters) * (unitCode.startsWith('A') ? -1 : 1)
    localNorth = (CENTER_Z - BUILDING_BOUNDS.zMin) * FENICA_MAP_SITE.rawToMeters * 0.1
  }

  // Rotate local (east, north) by building compass bearing clockwise
  const bRad = (FENICA_MAP_SITE.bearingDeg * Math.PI) / 180
  const eastM = localX * Math.cos(bRad) + localNorth * Math.sin(bRad)
  const northM = -localX * Math.sin(bRad) + localNorth * Math.cos(bRad)
  const altitudeM = Math.max(3, ((level.yMin + level.yMax) * 0.5 - BUILDING_BOUNDS.yMin) * FENICA_MAP_SITE.rawToMeters)

  const [lng, lat] = offsetLngLatByMeters(FENICA_MAP_SITE.lng, FENICA_MAP_SITE.lat, eastM, northM)
  const localFacade =
    floorIndex === 22 && unitCode === 'B-09'
      ? 180
      : (UNIT_LOCAL_FACADE_DEG[unitCode] ?? 180)
  const bearingDeg = (localFacade + FENICA_MAP_SITE.bearingDeg + 360) % 360

  const visibleAmenities = SURROUNDING_3D_AMENITIES.filter((a) => {
    const b = computeBearingDeg(lng, lat, a.lng, a.lat)
    return angularDiffDeg(b, bearingDeg) <= 52
  }).sort((a, b) => a.distanceKm - b.distanceKm)

  return {
    unitCode,
    floorIndex: level.index,
    eastM,
    northM,
    altitudeM,
    lng,
    lat,
    bearingDeg,
    compassVi: bearingToCompassVi(bearingDeg),
    sunlightNote: bearingToSunlightNote(bearingDeg),
    visibleAmenities,
  }
}

/** Builds a GeoJSON polygon sector representing an apartment's directional sightline cone. */
export function buildViewConePolygon(
  lng: number,
  lat: number,
  bearingDeg: number,
  radiusMeters = 2400,
  halfSpreadDeg = 32,
  steps = 20
): [number, number][] {
  const ring: [number, number][] = [[lng, lat]]
  for (let i = 0; i <= steps; i++) {
    const ang = bearingDeg - halfSpreadDeg + (2 * halfSpreadDeg * i) / steps
    const rad = (ang * Math.PI) / 180
    const east = Math.sin(rad) * radiusMeters
    const north = Math.cos(rad) * radiusMeters
    ring.push(offsetLngLatByMeters(lng, lat, east, north))
  }
  ring.push([lng, lat])
  return ring
}

/** Builds a closed GeoJSON circle ring in real meters around (lng, lat). */
export function buildCirclePolygon(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = 64
): [number, number][] {
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const rad = (i / steps) * Math.PI * 2
    ring.push(offsetLngLatByMeters(lng, lat, Math.sin(rad) * radiusMeters, Math.cos(rad) * radiusMeters))
  }
  return ring
}

/** Haversine great-circle distance in meters between two GPS coordinates. */
export function haversineMeters(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6_371_000
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dp = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lng2 - lng1) * Math.PI) / 180
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Simplified solar azimuth/altitude for Fenica (10.947°N, equinox/clear sky approximation)
 * for interactive daylight/sunlight simulation from 06:00 to 18:00 local time.
 */
export function computeSolarPosition(hourLocal: number): {
  azimuthDeg: number
  altitudeDeg: number
  lightPreset: 'dawn' | 'day' | 'dusk' | 'night'
  labelVi: string
  sunDir: [number, number, number]
} {
  const h = Math.max(5, Math.min(19.5, hourLocal))
  // Solar arc east (90 deg at 06:00) -> zenith south (180 deg at 12:00) -> west (270 deg at 18:00)
  const dayT = (h - 6) / 12
  const azimuthDeg = 82 + dayT * 196
  const altitudeDeg = Math.max(4, Math.sin(Math.max(0, Math.min(1, dayT)) * Math.PI) * 74)
  const azRad = (azimuthDeg * Math.PI) / 180
  const altRad = (altitudeDeg * Math.PI) / 180
  const sunDir: [number, number, number] = [
    Math.sin(azRad) * Math.cos(altRad),
    Math.sin(altRad),
    -Math.cos(azRad) * Math.cos(altRad),
  ]
  let lightPreset: 'dawn' | 'day' | 'dusk' | 'night' = 'day'
  let labelVi = 'Ban ngày'
  if (h < 7.2) {
    lightPreset = 'dawn'
    labelVi = 'Bình minh'
  } else if (h >= 17.0 && h < 18.6) {
    lightPreset = 'dusk'
    labelVi = 'Hoàng hôn'
  } else if (h >= 18.6 || h < 5.8) {
    lightPreset = 'night'
    labelVi = 'Ban đêm'
  } else if (h < 10.5) {
    labelVi = 'Nắng sáng'
  } else if (h < 14.5) {
    labelVi = 'Giữa trưa'
  } else {
    labelVi = 'Nắng chiều'
  }
  return { azimuthDeg, altitudeDeg, lightPreset, labelVi, sunDir }
}
