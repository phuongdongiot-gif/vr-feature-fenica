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

export function getUnitDetailImage(unit: { type?: string; room3dImage?: string; detailImage?: string }): string {
  if (unit.detailImage) return unit.detailImage
  const t = (unit.type || '').toLowerCase()
  if (t.includes('3')) return '/images/can-ho/3pn.webp'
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
