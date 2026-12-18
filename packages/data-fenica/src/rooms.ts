export interface RoomHotspot {
  id: string
  targetRoomId: string
  label: string
  yaw: number // degrees, 0 = -Z, + = right
  pitch: number // degrees, 0 = horizon, - = down
  kind?: 'nav' | 'info'
  description?: string
}

export interface CubemapRoom {
  id: string
  group: 'virtual' | 'apartment-1pn' | 'apartment-2pn'
  name: string
  shortName: string
  subtitle?: string
  basePath: string // e.g. /panos/virtual/tong-quan
  thumb: string
  initialYaw?: number
  initialPitch?: number
  mapPos?: [number, number] // [x%, y%] on 2D apartment minimap
  hotspots: RoomHotspot[]
}

export const VIRTUAL_ROOMS: CubemapRoom[] = [
  {
    id: 'tong-quan',
    group: 'virtual',
    name: 'Toàn cảnh 3D Fenica',
    shortName: 'Tổng quan',
    subtitle: 'Góc nhìn phối cảnh 360° toàn khu',
    basePath: '/panos/virtual/tong-quan',
    thumb: '/panos/virtual/tong-quan/thumb.webp',
    initialYaw: 0,
    initialPitch: -20,
    hotspots: [
      { id: 'tq-pool', targetRoomId: 'pool', label: 'Hồ bơi Resort', yaw: -6, pitch: -27 },
      { id: 'tq-bbq', targetRoomId: 'bbq', label: 'Khu BBQ ngoài trời', yaw: -15, pitch: -22 },
      { id: 'tq-kid', targetRoomId: 'kid', label: 'Khu vui chơi trẻ em', yaw: 18, pitch: -28.5 },
      { id: 'tq-shop', targetRoomId: 'shophouse', label: 'Phố Shophouse', yaw: 7.5, pitch: -33 },
    ],
  },
  {
    id: 'pool',
    group: 'virtual',
    name: 'Hồ bơi tầng 2',
    shortName: 'Hồ bơi',
    subtitle: 'Hồ bơi người lớn & trẻ em chuẩn resort',
    basePath: '/panos/virtual/pool',
    thumb: '/panos/virtual/pool/thumb.webp',
    initialYaw: 0,
    initialPitch: -4,
    hotspots: [
      { id: 'pool-tq', targetRoomId: 'tong-quan', label: 'Về Tổng quan', yaw: 0, pitch: 22 },
      { id: 'pool-bbq', targetRoomId: 'bbq', label: 'Sang khu BBQ', yaw: 65, pitch: -10 },
      { id: 'pool-kid', targetRoomId: 'kid', label: 'Sang Kid Zone', yaw: -70, pitch: -10 },
    ],
  },
  {
    id: 'bbq',
    group: 'virtual',
    name: 'Vườn BBQ & Thư giãn',
    shortName: 'Khu BBQ',
    subtitle: 'Không gian tiệc nướng gia đình ngoài trời',
    basePath: '/panos/virtual/bbq',
    thumb: '/panos/virtual/bbq/thumb.webp',
    initialYaw: 0,
    initialPitch: -4,
    hotspots: [
      { id: 'bbq-tq', targetRoomId: 'tong-quan', label: 'Về Tổng quan', yaw: 0, pitch: 22 },
      { id: 'bbq-pool', targetRoomId: 'pool', label: 'Sang Hồ bơi', yaw: -65, pitch: -10 },
      { id: 'bbq-shop', targetRoomId: 'shophouse', label: 'Sang Shophouse', yaw: 80, pitch: -12 },
    ],
  },
  {
    id: 'kid',
    group: 'virtual',
    name: 'Khu vui chơi trẻ em',
    shortName: 'Kid Zone',
    subtitle: 'Sân chơi an toàn ngập tràn cây xanh',
    basePath: '/panos/virtual/kid',
    thumb: '/panos/virtual/kid/thumb.webp',
    initialYaw: 0,
    initialPitch: -4,
    hotspots: [
      { id: 'kid-tq', targetRoomId: 'tong-quan', label: 'Về Tổng quan', yaw: 0, pitch: 22 },
      { id: 'kid-pool', targetRoomId: 'pool', label: 'Sang Hồ bơi', yaw: 70, pitch: -10 },
      { id: 'kid-shop', targetRoomId: 'shophouse', label: 'Sang Shophouse', yaw: -80, pitch: -12 },
    ],
  },
  {
    id: 'shophouse',
    group: 'virtual',
    name: 'Khối đế Shophouse',
    shortName: 'Shophouse',
    subtitle: 'Tuyến phố thương mại sầm uất tầng trệt',
    basePath: '/panos/virtual/shophouse',
    thumb: '/panos/virtual/shophouse/thumb.webp',
    initialYaw: 0,
    initialPitch: -4,
    hotspots: [
      { id: 'shop-tq', targetRoomId: 'tong-quan', label: 'Về Tổng quan', yaw: 0, pitch: 22 },
      { id: 'shop-pool', targetRoomId: 'pool', label: 'Lên Hồ bơi', yaw: -35, pitch: 8 },
      { id: 'shop-bbq', targetRoomId: 'bbq', label: 'Lên Khu BBQ', yaw: 40, pitch: 8 },
    ],
  },
]

interface AptRoomSpec {
  id: string
  name: string
  shortName: string
  initialYaw: number
  initialPitch?: number
  mapPos: [number, number]
  /** [targetRoomId, label, yawDeg, pitchDeg] — measured directly on cubemap faces (F=0°, R=+90°, B=180°, L=-90°) */
  links: [string, string, number, number][]
}

const APT_1PN_SPECS: AptRoomSpec[] = [
  {
    id: 'c1-1',
    name: 'Lối vào & Bếp',
    shortName: 'Lối vào',
    initialYaw: 0,
    mapPos: [42, 88],
    links: [
      ['c1-3', 'Phòng khách', -10, -8],
      ['c1-2', 'Phòng +1 & Bàn ăn', 48, -10],
      ['c1-10', 'Phòng tắm & WC', 105, -8],
    ],
  },
  {
    id: 'c1-2',
    name: 'Khu vực Bàn ăn & Phòng +1',
    shortName: 'Bàn ăn & +1',
    initialYaw: -55,
    mapPos: [56, 60],
    links: [
      ['c1-3', 'Phòng khách', -42, -10],
      ['c1-1', 'Lối vào', -168, -10],
    ],
  },
  {
    id: 'c1-3',
    name: 'Phòng khách chính',
    shortName: 'Phòng khách',
    initialYaw: 0,
    mapPos: [38, 34],
    links: [
      ['c1-4', 'Cửa ban công', -4, -10],
      ['c1-6', 'Phòng ngủ Master', 80, -8],
      ['c1-2', 'Bàn ăn & +1', 132, -10],
      ['c1-1', 'Lối vào', 168, -10],
    ],
  },
  {
    id: 'c1-4',
    name: 'Cửa ban công & Logia',
    shortName: 'Logia',
    initialYaw: -10,
    mapPos: [35, 19],
    links: [
      ['c1-5', 'Ra ban công', -12, -10],
      ['c1-6', 'Phòng ngủ Master', 134, -8],
      ['c1-3', 'Phòng khách', 170, -10],
    ],
  },
  {
    id: 'c1-5',
    name: 'Ban công 1PN+',
    shortName: 'Ban công',
    initialYaw: 0,
    mapPos: [32, 9],
    links: [['c1-4', 'Vào phòng khách', 172, -10]],
  },
  {
    id: 'c1-6',
    name: 'Cửa vào Phòng ngủ Master',
    shortName: 'Vào PN',
    initialYaw: 25,
    mapPos: [56, 38],
    links: [
      ['c1-3', 'Ra phòng khách', -102, -8],
      ['c1-8', 'Cửa sổ PN', 10, -8],
      ['c1-7', 'Phòng ngủ Master', 52, -10],
    ],
  },
  {
    id: 'c1-7',
    name: 'Phòng ngủ Master',
    shortName: 'Phòng ngủ',
    initialYaw: -25,
    mapPos: [72, 34],
    links: [
      ['c1-6', 'Cửa phòng ngủ', -106, -8],
      ['c1-8', 'Cửa sổ trái', -14, -8],
      ['c1-9', 'Cửa sổ phải', 18, -8],
    ],
  },
  {
    id: 'c1-8',
    name: 'Góc cửa sổ Phòng ngủ 1',
    shortName: 'Cửa sổ 1',
    initialYaw: 0,
    mapPos: [60, 11],
    links: [
      ['c1-9', 'Cửa sổ phải', 48, -10],
      ['c1-7', 'Phòng ngủ Master', 136, -10],
      ['c1-6', 'Cửa phòng ngủ', 172, -8],
    ],
  },
  {
    id: 'c1-9',
    name: 'Góc cửa sổ Phòng ngủ 2',
    shortName: 'Cửa sổ 2',
    initialYaw: -15,
    mapPos: [84, 11],
    links: [
      ['c1-8', 'Cửa sổ trái', -48, -10],
      ['c1-7', 'Phòng ngủ Master', 162, -10],
      ['c1-6', 'Cửa phòng ngủ', -162, -8],
    ],
  },
  {
    id: 'c1-10',
    name: 'Phòng tắm & WC',
    shortName: 'WC',
    initialYaw: 135,
    mapPos: [68, 86],
    links: [['c1-1', 'Ra lối vào', -76, -8]],
  },
]

const APT_2PN_SPECS: AptRoomSpec[] = [
  {
    id: 'c2-1',
    name: 'Lối vào & Toàn cảnh Khách - Ăn',
    shortName: 'Lối vào',
    initialYaw: 5,
    mapPos: [20, 84],
    links: [
      ['c2-4', 'Phòng khách', -4, -8],
      ['c2-2', 'Khu vực Bếp', 86, -10],
    ],
  },
  {
    id: 'c2-2',
    name: 'Khu vực Bếp',
    shortName: 'Bếp',
    initialYaw: 165,
    mapPos: [52, 86],
    links: [
      ['c2-1', 'Lối vào', -84, -10],
      ['c2-3', 'Logia giặt phơi', 86, -8],
    ],
  },
  {
    id: 'c2-3',
    name: 'Logia giặt phơi',
    shortName: 'Logia',
    initialYaw: 90,
    mapPos: [86, 88],
    links: [['c2-2', 'Vào bếp', -88, -8]],
  },
  {
    id: 'c2-4',
    name: 'Phòng khách chính',
    shortName: 'Phòng khách',
    initialYaw: 0,
    mapPos: [28, 36],
    links: [
      ['c2-16', 'Cửa ban công', -2, -10],
      ['c2-5', 'Hành lang', 88, -8],
      ['c2-1', 'Lối vào', 170, -10],
    ],
  },
  {
    id: 'c2-5',
    name: 'Hành lang kết nối',
    shortName: 'Hành lang',
    initialYaw: 15,
    mapPos: [46, 48],
    links: [
      ['c2-4', 'Phòng khách', -88, -8],
      ['c2-11', 'Sảnh PN Master', 12, -8],
      ['c2-8', 'Phòng ngủ phụ', 88, -8],
      ['c2-6', 'WC chung', 176, -8],
    ],
  },
  {
    id: 'c2-6',
    name: 'Phòng tắm chung',
    shortName: 'WC chung',
    initialYaw: 115,
    mapPos: [50, 65],
    links: [['c2-5', 'Ra hành lang', 2, -8]],
  },
  {
    id: 'c2-8',
    name: 'Phòng ngủ phụ',
    shortName: 'PN phụ',
    initialYaw: 105,
    mapPos: [64, 56],
    links: [
      ['c2-5', 'Ra hành lang', -88, -8],
      ['c2-9', 'Cửa sổ PN phụ', 96, -8],
      ['c2-10', 'Góc bàn học & Tủ', 152, -10],
    ],
  },
  {
    id: 'c2-9',
    name: 'Góc cửa sổ PN phụ',
    shortName: 'Cửa sổ phụ',
    initialYaw: 110,
    mapPos: [78, 52],
    links: [
      ['c2-8', 'Cửa PN phụ', -82, -8],
      ['c2-10', 'Góc giường & Tủ', 162, -10],
    ],
  },
  {
    id: 'c2-10',
    name: 'Góc giường & Tủ PN phụ',
    shortName: 'Góc PN phụ',
    initialYaw: 80,
    mapPos: [70, 68],
    links: [
      ['c2-8', 'Cửa PN phụ', -14, -8],
      ['c2-9', 'Cửa sổ PN phụ', 82, -8],
    ],
  },
  {
    id: 'c2-11',
    name: 'Sảnh kết nối phòng ngủ',
    shortName: 'Sảnh PN',
    initialYaw: 60,
    mapPos: [50, 35],
    links: [
      ['c2-15', 'WC Master', -4, -8],
      ['c2-12', 'Phòng ngủ Master', 82, -8],
      ['c2-5', 'Ra hành lang', 178, -8],
    ],
  },
  {
    id: 'c2-12',
    name: 'Phòng ngủ Master',
    shortName: 'PN Master',
    initialYaw: 0,
    mapPos: [66, 26],
    links: [
      ['c2-11', 'Sảnh PN', -94, -8],
      ['c2-13', 'Cửa sổ Master 1', -14, -8],
      ['c2-14', 'Cửa sổ Master 2', 16, -8],
    ],
  },
  {
    id: 'c2-13',
    name: 'Góc cửa sổ Master 1',
    shortName: 'Cửa sổ 1',
    initialYaw: 5,
    mapPos: [64, 11],
    links: [
      ['c2-14', 'Cửa sổ Master 2', 48, -10],
      ['c2-12', 'Phòng ngủ Master', 152, -10],
    ],
  },
  {
    id: 'c2-14',
    name: 'Góc cửa sổ Master 2',
    shortName: 'Cửa sổ 2',
    initialYaw: -15,
    mapPos: [84, 11],
    links: [
      ['c2-13', 'Cửa sổ Master 1', -48, -10],
      ['c2-12', 'Phòng ngủ Master', 172, -10],
    ],
  },
  {
    id: 'c2-15',
    name: 'Phòng tắm Master',
    shortName: 'WC Master',
    initialYaw: -15,
    mapPos: [50, 18],
    links: [['c2-11', 'Ra sảnh PN', 176, -8]],
  },
  {
    id: 'c2-16',
    name: 'Cửa ban công chính',
    shortName: 'Cửa BC',
    initialYaw: 0,
    mapPos: [28, 19],
    links: [
      ['c2-17', 'Ra ban công', 0, -10],
      ['c2-4', 'Phòng khách', 172, -10],
    ],
  },
  {
    id: 'c2-17',
    name: 'Ban công chính',
    shortName: 'Ban công',
    initialYaw: 0,
    mapPos: [22, 9],
    links: [['c2-16', 'Vào phòng khách', 176, -10]],
  },
]

function buildApartmentTour(
  specs: AptRoomSpec[],
  group: 'apartment-1pn' | 'apartment-2pn',
  subtitle: string
): CubemapRoom[] {
  return specs.map((s) => ({
    id: s.id,
    group,
    name: s.name,
    shortName: s.shortName,
    subtitle,
    basePath: `/panos/apartments/${s.id}`,
    thumb: `/panos/apartments/${s.id}/thumb.webp`,
    initialYaw: s.initialYaw,
    initialPitch: s.initialPitch ?? 0,
    mapPos: s.mapPos,
    hotspots: s.links.map(([targetRoomId, label, yaw, pitch]) => ({
      id: `${s.id}-to-${targetRoomId}`,
      targetRoomId,
      label,
      yaw,
      pitch,
    })),
  }))
}

export const APARTMENT_1PN_ROOMS = buildApartmentTour(
  APT_1PN_SPECS,
  'apartment-1pn',
  'Căn hộ mẫu 1PN+1 • 49.46 – 50.48 m²'
)

export const APARTMENT_2PN_ROOMS = buildApartmentTour(
  APT_2PN_SPECS,
  'apartment-2pn',
  'Căn hộ mẫu 2PN • 66.31 m²'
)

export const ALL_CUBEMAP_ROOMS: CubemapRoom[] = [
  ...VIRTUAL_ROOMS,
  ...APARTMENT_1PN_ROOMS,
  ...APARTMENT_2PN_ROOMS,
]

export const ROOM_BY_ID: Record<string, CubemapRoom> = Object.fromEntries(
  ALL_CUBEMAP_ROOMS.map((r) => [r.id, r])
)
