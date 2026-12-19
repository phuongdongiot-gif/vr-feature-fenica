import type { ComponentType } from 'react'

export type AppMode = 'reality' | 'virtual' | 'apartment-1pn' | 'apartment-2pn' | 'location'
export type QualityTier = 'low' | 'medium' | 'high'
export type VirtualSubView = 'tong-quan' | 'bbq' | 'pool' | 'kid' | 'shophouse'
export type XrMode = 'none' | 'vr' | 'ar'
export type XrPanelId = null | 'gallery' | 'overview' | 'floorplan' | 'map' | 'blueprint'

export type ActiveModal =
  | null
  | 'overview'
  | 'floorplan'
  | 'gallery'
  | 'map'
  | 'news'
  | 'video'
  | 'utilities'
  | 'brochure'
  | 'legal'
  | 'blueprint'
  | 'guide'

export interface ProjectedPin {
  id: string
  position: [number, number, number]
  kind: 'landmark' | 'road' | 'nav' | 'unit'
  priority?: number
}

export interface RoomHotspot {
  id: string
  targetRoomId: string
  label: string
  yaw: number
  pitch: number
  kind?: 'nav' | 'info'
  description?: string
}

export interface CubemapRoom {
  id: string
  group: 'virtual' | 'apartment-1pn' | 'apartment-2pn'
  name: string
  shortName: string
  subtitle?: string
  basePath: string
  thumb: string
  initialYaw?: number
  initialPitch?: number
  mapPos?: [number, number]
  hotspots: RoomHotspot[]
}

export interface RoadLineData {
  id: string
  points: [number, number, number][]
  color?: string
  dashed?: boolean
  animated?: boolean
  label?: string
}

export interface ModelData {
  id: string
  url: string
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface RealityHotspot {
  id: string
  type: 'info' | 'scene'
  position: [number, number, number]
  title: string
  description?: string
  lineHeight?: number
  textColor?: string
  icon?: string
  targetSceneId?: string
}

export interface RealityScene {
  id: string
  name: string
  imageBase: string
  hotspots: RealityHotspot[]
  lines?: RoadLineData[]
  models?: ModelData[]
}

export interface ProjectManifest {
  slug: string
  title: string
  cdnBase: string
  wpApi?: string
  theme: {
    navy950: string
    navy900: string
    navy800: string
    gold300: string
    gold400: string
    gold500: string
    gold600: string
  }
  remotes: {
    remote_vr: string
    remote_location: string
    remote_catalog: string
  }
}

/** Contract exported by 3D VR remote entries (./Reality, ./Virtual, ./Apartment) */
export interface VrModeModule {
  Scene: ComponentType
  Overlay?: ComponentType
}
