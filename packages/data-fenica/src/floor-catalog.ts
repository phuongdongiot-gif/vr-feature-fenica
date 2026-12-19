import floorsRaw from './floors.json'
import floorplanPinsRaw from './floorplan-pins.json'

export interface FloorUnit {
  code: string
  type: string
  builtUpArea: number
  carpetArea: number
  direction?: string
  view?: string
  status?: 'available' | 'booking' | 'sold' | string
  price?: string
  polygon?: string
  room3dImage?: string
  detailImage?: string
}

export interface FloorGroup {
  id: 'floor-1' | 'floor-2' | 'floor-3' | 'floor-4'
  name: string
  image: string
  isUpdating?: boolean
  units: FloorUnit[]
}

export interface FloorPin {
  id: string
  x: number
  y: number
  rect?: [number, number, number, number]
}

export interface FloorLevel {
  /** Ordinal floor index (1..22; index 13 displays as "12A") */
  index: number
  /** Display label ("1", "2", ..., "12", "12A", "14", ..., "22") */
  label: string
  /** Full Vietnamese title ("Tầng 12A") */
  title: string
  /** Exact mesh node name in Blender-sliced project.glb */
  nodeName: string
  kind: 'utilities' | 'residential'
  groupId?: FloorGroup['id']
  /** Blender Z-up / glTF Y-up range in raw model units (10 units ~= 1m) */
  yMin: number
  yMax: number
  /** Floor plan 2D image path */
  image: string
  /** Optional transparent/clean floor plan image for 3D cut-slab projection */
  overlayImage?: string
  blockAHasUnits: boolean
  blockBHasUnits: boolean
}

/** Exact cleaned site bounding box in raw project.glb coordinates (Blender Z-up -> glTF Y-up) */
export const BUILDING_BOUNDS = {
  xMin: 240,
  xMax: 1390,
  yMin: -10,
  yMax: 788,
  /** glTF Z = -Blender Y */
  zMin: -595,
  zMax: -130,
  /** Tower split X coordinate separating Block A (left) and Block B (right) */
  blockSplitX: 853,
} as const

export const FLOOR_GROUPS = floorsRaw as unknown as FloorGroup[]
export const TYPICAL_PINS = floorplanPinsRaw as FloorPin[]

// Floor 22 (Block B only): B-01..B-08 match typical layout; B-09 is the large 3PN unit (98.89 m²)
export const FLOOR_22_PINS: FloorPin[] = [
  ...TYPICAL_PINS.filter((p) =>
    ['B-01', 'B-02', 'B-03', 'B-04', 'B-05', 'B-06', 'B-07', 'B-08'].includes(p.id)
  ),
  {
    id: 'B-09',
    x: 5690,
    y: 3130,
    rect: [5300, 2810, 775, 640],
  },
]

export const FLOOR_NODE_ORDER: string[] = [
  'Floor_01',
  'Floor_02',
  'Floor_03',
  'Floor_04',
  'Floor_05',
  'Floor_06',
  'Floor_07',
  'Floor_08',
  'Floor_09',
  'Floor_10',
  'Floor_11',
  'Floor_12',
  'Floor_12A',
  'Floor_14',
  'Floor_15',
  'Floor_16',
  'Floor_17',
  'Floor_18',
  'Floor_19',
  'Floor_20',
  'Floor_21',
  'Floor_22',
  'Roof',
]

function buildFloorLevels(): FloorLevel[] {
  const levels: FloorLevel[] = [
    {
      index: 1,
      label: '1',
      title: 'Tầng 1 (Tiện ích)',
      nodeName: 'Floor_01',
      kind: 'utilities',
      yMin: 0,
      yMax: 54,
      image: '/images/ultis/mau-mat-bang-tien-ich-1.webp',
      blockAHasUnits: false,
      blockBHasUnits: false,
    },
    {
      index: 2,
      label: '2',
      title: 'Tầng 2 (Tiện ích)',
      nodeName: 'Floor_02',
      kind: 'utilities',
      yMin: 54,
      yMax: 88,
      image: '/images/ultis/mau-mat-bang-tien-ich-2.webp',
      blockAHasUnits: false,
      blockBHasUnits: false,
    },
  ]

  for (let i = 3; i <= 21; i++) {
    const label = i === 13 ? '12A' : String(i)
    const nodeName = i === 13 ? 'Floor_12A' : `Floor_${String(i).padStart(2, '0')}`
    const groupId: FloorGroup['id'] = i <= 7 ? 'floor-1' : i <= 13 ? 'floor-2' : 'floor-3'
    const image =
      groupId === 'floor-1'
        ? '/images/plans/mau-mat-bang-tang-03.webp'
        : groupId === 'floor-2'
          ? '/images/plans/mau-mat-bang-tang-04.webp'
          : '/images/plans/mau-mat-bang-tang-05.webp'
    const yMin = 88 + (i - 3) * 33
    levels.push({
      index: i,
      label,
      title: `Tầng ${label}`,
      nodeName,
      kind: 'residential',
      groupId,
      yMin,
      yMax: yMin + 33,
      image,
      overlayImage: '/images/plans/mau-mat-bang-tang-cls.webp',
      blockAHasUnits: true,
      blockBHasUnits: true,
    })
  }

  levels.push({
    index: 22,
    label: '22',
    title: 'Tầng 22 (Block B)',
    nodeName: 'Floor_22',
    kind: 'residential',
    groupId: 'floor-4',
    yMin: 715,
    yMax: 752,
    image: '/images/plans/mau-mat-bang-tang-06.webp',
    overlayImage: '/images/plans/mau-mat-bang-tang-06.webp',
    blockAHasUnits: false,
    blockBHasUnits: true,
  })

  return levels
}

export const BUILDING_FLOORS: FloorLevel[] = buildFloorLevels()

export const DEFAULT_FLOOR_FOR_GROUP: Record<FloorGroup['id'], number> = {
  'floor-1': 3,
  'floor-2': 8,
  'floor-3': 14,
  'floor-4': 22,
}

export function getFloorLevel(index: number): FloorLevel {
  return BUILDING_FLOORS.find((f) => f.index === index) || BUILDING_FLOORS[2]
}

export function getFloorGroup(groupId: string): FloorGroup {
  return FLOOR_GROUPS.find((g) => g.id === groupId) || FLOOR_GROUPS[0]
}

export function getFloorPins(groupId?: string): FloorPin[] {
  if (groupId === 'floor-4') return FLOOR_22_PINS
  if (groupId === 'floor-1' || groupId === 'floor-2' || groupId === 'floor-3') return TYPICAL_PINS
  return []
}

/** Formats e.g. ('3', 'A-01') -> 'A03.01', ('12A', 'B-05') -> 'B12A.05', ('22', 'B-09') -> 'B22.09'. */
export function formatFloorUnitCode(floorLabel: string, unitCode: string): string {
  const [block, num] = unitCode.split('-')
  if (!block || !num) return unitCode
  const paddedFloor = /^\d+$/.test(floorLabel) ? floorLabel.padStart(2, '0') : floorLabel
  return `${block}${paddedFloor}.${num}`
}

export function getUnitDetailImage(unit: { type?: string; room3dImage?: string; detailImage?: string }): string | null {
  const t = (unit.type || '').toLowerCase()
  if (t.includes('3')) return null
  if (unit.detailImage) return unit.detailImage
  if (t.includes('loại 2') || unit.room3dImage?.includes('2pn-v2')) return '/images/can-ho/2pn-2.webp'
  if (t.includes('2')) return '/images/can-ho/2pn.webp'
  if (t.includes('góc') || unit.room3dImage?.includes('1pn+goc')) return '/images/can-ho/1pn-goc.webp'
  if (t.includes('+')) return '/images/can-ho/1pn-plus.webp'
  return '/images/can-ho/1pn.webp'
}

export function getUnitVrMode(unit: { type?: string }): 'apartment-1pn' | 'apartment-2pn' | null {
  const t = (unit.type || '').toLowerCase()
  if (t.includes('3')) return null
  if (t.includes('2')) return 'apartment-2pn'
  if (t.includes('1')) return 'apartment-1pn'
  return null
}

const DIRECTION_VI: Record<string, string> = {
  North: 'Bắc',
  South: 'Nam',
  East: 'Đông',
  West: 'Tây',
  'North East': 'Đông Bắc',
  'North West': 'Tây Bắc',
  'South East': 'Đông Nam',
  'South West': 'Tây Nam',
}

export function translateDirectionVi(dir?: string): string {
  if (!dir) return '--'
  return DIRECTION_VI[dir] || dir
}

const VIEW_VI: Record<string, string> = {
  'River View': 'View sông',
  'City View': 'View thành phố',
  'Internal Park': 'Công viên nội khu',
  'River & City': 'View sông & thành phố',
}

export function translateViewVi(view?: string): string {
  if (!view) return '--'
  return VIEW_VI[view] || view
}

export function getUnitCategoryKey(type?: string): '1pn' | '1pn+' | '2pn' | '3pn' {
  const t = (type || '').toLowerCase()
  if (t.includes('3')) return '3pn'
  if (t.includes('2')) return '2pn'
  if (t.includes('+')) return '1pn+'
  return '1pn'
}

export type UnitModelArchetype = '1pn' | '1pn-plus' | '1pn-goc' | '2pn' | '2pn-v2' | '3pn'

export interface UnitModelInfo {
  id: UnitModelArchetype
  label: string
  areaLabel: string
  modelUrl: string
  dimensionsM: [number, number]
  roomsSummary: string
}

export const UNIT_MODEL_CATALOG: UnitModelInfo[] = [
  {
    id: '1pn',
    label: 'Căn 1PN',
    areaLabel: '43,09 m²',
    modelUrl: '/models/units/unit-1pn.glb',
    dimensionsM: [7.6, 5.7],
    roomsSummary: '1 PN • 1 WC • Khách-Bếp • Logia',
  },
  {
    id: '1pn-plus',
    label: 'Căn 1PN+',
    areaLabel: '49,46 m²',
    modelUrl: '/models/units/unit-1pn-plus.glb',
    dimensionsM: [8.5, 5.8],
    roomsSummary: '1 PN • 1 Không gian +1 • 1 WC • Logia',
  },
  {
    id: '1pn-goc',
    label: 'Căn 1PN+ góc',
    areaLabel: '50,48 m²',
    modelUrl: '/models/units/unit-1pn-goc.glb',
    dimensionsM: [8.4, 6.0],
    roomsSummary: '2 mặt thoáng • 1 PN • +1 • 1 WC • Logia',
  },
  {
    id: '2pn',
    label: 'Căn 2PN',
    areaLabel: '66,06 m²',
    modelUrl: '/models/units/unit-2pn.glb',
    dimensionsM: [9.0, 7.35],
    roomsSummary: '2 PN • 2 WC • 2 Logia • Bếp riêng',
  },
  {
    id: '2pn-v2',
    label: 'Căn 2PN loại 2',
    areaLabel: '66,31 m²',
    modelUrl: '/models/units/unit-2pn-v2.glb',
    dimensionsM: [9.0, 7.35],
    roomsSummary: '2 PN • 2 WC • 2 Logia • Bếp chữ I',
  },
  {
    id: '3pn',
    label: 'Căn 3PN (T22)',
    areaLabel: '98,89 m²',
    modelUrl: '/models/units/unit-3pn.glb',
    dimensionsM: [11.5, 8.6],
    roomsSummary: '3 PN • 2 WC • 2 Logia • Phòng khách rộng',
  },
]

const UNIT_MODEL_BY_ID = new Map(UNIT_MODEL_CATALOG.map((item) => [item.id, item]))

export function getUnitModelInfo(unit?: { type?: string; room3dImage?: string; detailImage?: string } | null): UnitModelInfo {
  const t = (unit?.type || '').toLowerCase()
  if (t.includes('3')) return UNIT_MODEL_BY_ID.get('3pn')!
  if (t.includes('loại 2') || unit?.room3dImage?.includes('2pn-v2') || unit?.detailImage?.includes('2pn-2')) {
    return UNIT_MODEL_BY_ID.get('2pn-v2')!
  }
  if (t.includes('2')) return UNIT_MODEL_BY_ID.get('2pn')!
  if (t.includes('góc') || unit?.room3dImage?.includes('1pn+goc') || unit?.detailImage?.includes('1pn-goc')) {
    return UNIT_MODEL_BY_ID.get('1pn-goc')!
  }
  if (t.includes('+')) return UNIT_MODEL_BY_ID.get('1pn-plus')!
  return UNIT_MODEL_BY_ID.get('1pn')!
}

export interface UnitPlanTransform {
  /** Counter-clockwise Y rotation in degrees matching the unit's orientation on the real Fenica floor plan */
  rotYDeg: number
  /** Left-right mirror (applied before rotYDeg) matching mirrored floor-plan slots like A-11, A-01, B-13 */
  mirrorX: boolean
}

/**
 * Exact 1:1 orientation & mirroring of every unit slot on Fenica's official floor plans
 * (verified against mau-mat-bang-tang-03.webp for typical floors 3-21 and mau-mat-bang-tang-06.webp for floor 22).
 */
const TYPICAL_UNIT_PLAN_TRANSFORMS: Record<string, UnitPlanTransform> = {
  // Block A — Top row (1PN+, vertical) & corners (2PN)
  'A-01': { rotYDeg: 90, mirrorX: true },
  'A-02': { rotYDeg: -90, mirrorX: false },
  'A-03': { rotYDeg: 90, mirrorX: true },
  'A-04': { rotYDeg: -90, mirrorX: false },
  'A-05': { rotYDeg: -90, mirrorX: false },
  // Block A — Bottom-right row (1PN+, vertical)
  'A-06': { rotYDeg: -90, mirrorX: true },
  'A-07': { rotYDeg: 90, mirrorX: false },
  'A-08': { rotYDeg: 90, mirrorX: false },
  // Block A — Core-adjacent 1PN & 1PN+ góc
  'A-09': { rotYDeg: 0, mirrorX: false },
  'A-10': { rotYDeg: 0, mirrorX: false },
  'A-11': { rotYDeg: 0, mirrorX: true },
  // Block A — Left column (1PN+, horizontal) & top-left 2PN
  'A-12': { rotYDeg: 0, mirrorX: false },
  'A-13': { rotYDeg: 180, mirrorX: true },
  'A-14': { rotYDeg: 0, mirrorX: false },
  'A-15': { rotYDeg: 0, mirrorX: false },

  // Block B — Core-adjacent 1PN & 1PN+ góc
  'B-01': { rotYDeg: 180, mirrorX: false },
  'B-02': { rotYDeg: 180, mirrorX: false },
  'B-03': { rotYDeg: 180, mirrorX: true },
  // Block B — Right column (1PN+, horizontal) & bottom-right 2PN loại 2
  'B-04': { rotYDeg: 180, mirrorX: false },
  'B-05': { rotYDeg: 0, mirrorX: true },
  'B-06': { rotYDeg: 180, mirrorX: false },
  'B-07': { rotYDeg: 0, mirrorX: false },
  // Block B — Bottom row (1PN+, vertical)
  'B-08': { rotYDeg: -90, mirrorX: true },
  'B-09': { rotYDeg: 90, mirrorX: false },
  'B-10': { rotYDeg: -90, mirrorX: true },
  'B-11': { rotYDeg: 90, mirrorX: false },
  'B-12': { rotYDeg: 90, mirrorX: false },
  // Block B — Far-left 2PN (mirror of A-05) & top-left row (1PN+, vertical)
  'B-13': { rotYDeg: 90, mirrorX: true },
  'B-14': { rotYDeg: -90, mirrorX: false },
  'B-15': { rotYDeg: -90, mirrorX: false },
}

export function getUnitPlanTransform(unitCode?: string | null, floorIndex?: number | null): UnitPlanTransform {
  if (!unitCode) return { rotYDeg: 0, mirrorX: false }
  if (floorIndex === 22 && unitCode === 'B-09') {
    return { rotYDeg: 0, mirrorX: false }
  }
  return TYPICAL_UNIT_PLAN_TRANSFORMS[unitCode] ?? { rotYDeg: 0, mirrorX: false }
}
