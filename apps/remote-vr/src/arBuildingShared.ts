import { FLOOR_NODE_ORDER } from '@vr/data-fenica'

export type ArLightingMode = 'day' | 'sunset' | 'night'

export interface ArLightingPreset {
  id: ArLightingMode
  label: string
  shortLabel: string
  hemi: [string, string, number]
  key: { color: string; intensity: number; position: [number, number, number] }
  rim: { color: string; intensity: number; position: [number, number, number] }
  plinthColor: string
  rimColor: string
  studioBg: string
  ambientAccent: { color: string; intensity: number }
}

export const AR_LIGHTING_ORDER: ArLightingMode[] = ['day', 'sunset', 'night']

export const AR_LIGHTING_PRESETS: Record<ArLightingMode, ArLightingPreset> = {
  day: {
    id: 'day',
    label: 'Ban ngày',
    shortLabel: 'Ngày',
    hemi: ['#dcebff', '#cbb494', 1.55],
    key: { color: '#fff7ea', intensity: 2.25, position: [3, 5, 3] },
    rim: { color: '#a8d0ff', intensity: 0.85, position: [-3, 2.2, -2.5] },
    plinthColor: '#09121d',
    rimColor: '#e8c674',
    studioBg: '#060d18',
    ambientAccent: { color: '#ffe8b6', intensity: 0 },
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    shortLabel: 'Chiều',
    hemi: ['#ffd1a9', '#4a3556', 1.3],
    key: { color: '#ff9e5e', intensity: 2.45, position: [4.2, 2.1, 2.2] },
    rim: { color: '#7ea6ff', intensity: 0.9, position: [-3.5, 2.8, -2.6] },
    plinthColor: '#13101d',
    rimColor: '#f6b97a',
    studioBg: '#120d1a',
    ambientAccent: { color: '#ffbd69', intensity: 0.35 },
  },
  night: {
    id: 'night',
    label: 'Ban đêm',
    shortLabel: 'Đêm',
    hemi: ['#5677b8', '#141c2c', 0.95],
    key: { color: '#9abfff', intensity: 1.15, position: [-2.8, 4.5, 2.5] },
    rim: { color: '#ffd28a', intensity: 1.35, position: [2.6, 1.4, -2.0] },
    plinthColor: '#050a12',
    rimColor: '#f7e1a0',
    studioBg: '#030710',
    ambientAccent: { color: '#ffcf7d', intensity: 0.95 },
  },
}

export interface ArPoiPin {
  id: string
  label: string
  subtitle: string
  detail: string
  /** Raw project.glb coordinates (Blender Z-up -> glTF Y-up) */
  rawPos: [number, number, number]
  accent: string
  /** Optional floor index to highlight when exploring utilities */
  floorIndex?: number
  /** Optional XR floating panel to open from callout */
  panelId?: 'overview' | 'gallery' | 'floorplan' | 'map'
}

export const AR_POI_PINS: ArPoiPin[] = [
  {
    id: 'tower-a',
    label: 'Tháp A',
    subtitle: '22 tầng • 1PN+ & 2PN',
    detail: 'Khối tháp phía Tây, tầm nhìn công viên nội khu & KDL Hố Lang.',
    rawPos: [567, 792, -366],
    accent: '#f7e1a0',
    panelId: 'floorplan',
  },
  {
    id: 'tower-b',
    label: 'Tháp B',
    subtitle: '22 tầng • 1PN+, 2PN & 3PN',
    detail: 'Khối tháp phía Đông, tầng 22 có 9 căn giới hạn gồm căn 3PN 98,89 m².',
    rawPos: [1145, 796, -392],
    accent: '#f7e1a0',
    floorIndex: 22,
    panelId: 'floorplan',
  },
  {
    id: 'pool',
    label: 'Hồ bơi Resort',
    subtitle: 'Tiện ích Tầng 2',
    detail: 'Hồ bơi tràn bờ nội khu giữa hai tháp, kết nối sàn gỗ thư giãn & ghế tắm nắng.',
    rawPos: [855, 165, -360],
    accent: '#2dd4bf',
    floorIndex: 2,
    panelId: 'gallery',
  },
  {
    id: 'bbq',
    label: 'Vườn BBQ',
    subtitle: 'Tiện ích Tầng 2',
    detail: 'Không gian tiệc nướng & sân vườn cảnh quan dành riêng cho cư dân.',
    rawPos: [855, 225, -510],
    accent: '#34d399',
    floorIndex: 2,
    panelId: 'gallery',
  },
  {
    id: 'shophouse',
    label: 'Shophouse',
    subtitle: 'Tầng 1 mặt tiền',
    detail: 'Chuỗi cửa hàng thương mại, café và sảnh đón sang trọng chuẩn TOD.',
    rawPos: [855, 74, -205],
    accent: '#fbbf24',
    floorIndex: 1,
    panelId: 'overview',
  },
  {
    id: 'kid',
    label: 'Kid Zone',
    subtitle: 'Tiện ích Tầng 2',
    detail: 'Khu vui chơi trẻ em tách biệt giao thông, liền kề nhà trẻ & thư viện.',
    rawPos: [410, 108, -255],
    accent: '#38bdf8',
    floorIndex: 2,
    panelId: 'gallery',
  },
]

const NODE_RANK = new Map(FLOOR_NODE_ORDER.map((name, i) => [name, i]))

export function getFloorRank(objName: string): number | null {
  const direct = NODE_RANK.get(objName)
  if (direct !== undefined) return direct
  const base = objName.replace(/[._]\d+$/, '')
  const stripped = NODE_RANK.get(base)
  return stripped !== undefined ? stripped : null
}

// Exact mapping from 8000x4500 architectural floor plan WebP to raw 3D tower footprint:
// Image towers: x=[770..7250] (6480px), y=[1455..3655] (2200px)
// 3D towers:    X=[356.8..1363.2] (1006.4), Blender_Y=[206.9..550.4] (343.5)
export const PLAN_PX_SCALE_X = (1363.2 - 356.8) / (7250 - 770)
export const PLAN_PX_SCALE_Y = (550.4 - 206.9) / (3655 - 1455)
export const PLAN_RAW_W = 8000 * PLAN_PX_SCALE_X
export const PLAN_RAW_D = 4500 * PLAN_PX_SCALE_Y
export const PLAN_CENTER_RAW_X = 356.8 + (4000 - 770) * PLAN_PX_SCALE_X
export const PLAN_CENTER_RAW_Z = -(550.4 - (2250 - 1455) * PLAN_PX_SCALE_Y)

export const BLOCK_A_RAW = {
  w: 778.3 - 356.8,
  d: 524.9 - 206.9,
  x: (356.8 + 778.3) * 0.5,
  z: -(206.9 + 524.9) * 0.5,
} as const

export const BLOCK_B_RAW = {
  w: 1363.2 - 928.1,
  d: 550.4 - 234.6,
  x: (928.1 + 1363.2) * 0.5,
  z: -(234.6 + 550.4) * 0.5,
} as const
