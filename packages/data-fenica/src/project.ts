export const PROJECT_INFO = {
  name: 'FENICA',
  tagline: 'Căn hộ TOD • Kết nối Metro số 1',
  location: 'Đường Trần Quang Diệu, Phường Tân Đông Hiệp, TP. Hồ Chí Minh',
  coordinates: { lng: 106.74685, lat: 10.947328 },
  googleMapsUrl: 'https://maps.app.goo.gl/ShWcuMTA8fTHxW6F6',
  website: 'https://fenica.vn',
  developer: 'Công ty TNHH Đầu tư Dự án Phượng Hoàng',
  coDeveloper: 'DXMD Vietnam',
  totalArea: '5.537 m²',
  scale: '2 block, 2 tầng hầm & 2 tầng TTTM',
  towers: '02 tháp cao 22 tầng',
  totalUnits: 579,
  legal: 'Sở hữu lâu dài',
  unitTypes: [
    { name: '1 Phòng ngủ', area: '43.08 m²', image: '/images/can-ho/1pn.webp' },
    { name: '1 Phòng ngủ + 1', area: '49.46 – 50.48 m²', image: '/images/can-ho/1pn-plus.webp' },
    { name: '2 Phòng ngủ', area: '66.31 m²', image: '/images/can-ho/2pn.webp' },
    { name: '3 Phòng ngủ', area: '99.01 m²', image: '/images/can-ho/3pn.webp' },
  ],
}

export const UTILITIES_FLOOR_1 = [
  'Khuôn viên cảnh quan',
  'Lối vào',
  'Khu vui chơi trẻ em',
  'Yoga',
  'Khu thể thao ngoài trời',
  'Lối xuống hầm',
  'Vườn hoa',
  'Lối lên hầm',
  'Sảnh đón Block A',
  'Sảnh chờ thang máy',
  'Khu thương mại',
  'Phòng SHCĐ',
  'Gym',
  'Nhà trẻ',
  'Sảnh đón Block B',
]

export const UTILITIES_FLOOR_2 = [
  'Khu thương mại',
  'Hồ bơi trẻ em',
  'Hồ bơi người lớn',
  'Khu ghế nằm',
  'Khu BBQ',
  'Phòng thay đồ',
  'Khu chiếu phim ngoài trời',
  'Vườn thư giãn',
  'Phòng livestream',
  'Kid Zone',
  'Thư viện',
  'Nhà trẻ',
]

export interface YoutubeVideoItem {
  id: string
  title: string
  category: 'Tiến độ' | 'Căn hộ mẫu' | 'Sự kiện' | 'Giới thiệu'
  date: string
  poster?: string
}

/**
 * Verified YouTube video playlist synced from https://fenica.vn/thu-vien/
 * (Note: jjpOa6pVbSo from fenica.vn currently returns 404 on YouTube oEmbed/thumbnail and is excluded.)
 */
export const YOUTUBE_VIDEOS: YoutubeVideoItem[] = [
  {
    id: 'lTkrPpwJMvw',
    title: 'Tiến độ Fenica tháng 10/2026 — Hoàn thành đổ bê tông dầm sàn tầng 5',
    category: 'Tiến độ',
    date: '2026-10-16',
  },
  {
    id: '9nsLaDfxLYY',
    title: 'Tiến độ Fenica tháng 8/2026 — Tăng tốc thi công, đón nhịp hoàn thiện mới',
    category: 'Tiến độ',
    date: '2026-08-15',
  },
  {
    id: 'XrA_FbJdqpo',
    title: 'Căn hộ 2 phòng ngủ Fenica — Lựa chọn an cư lý tưởng cho gia đình trẻ',
    category: 'Căn hộ mẫu',
    date: '2026-07-01',
  },
  {
    id: 'EK7ZaeHrCEw',
    title: 'Căn hộ 1 phòng ngủ+ — Không gian “Plus” dành riêng cho giới trẻ',
    category: 'Căn hộ mẫu',
    date: '2026-06-20',
  },
  {
    id: 'oq1kr1-mFIo',
    title: 'Khai trương căn hộ mẫu Fenica — Không khí bùng nổ ngày 06/06',
    category: 'Sự kiện',
    date: '2026-06-06',
  },
  {
    id: 'YK90MfeXkvA',
    title: 'FENICA: The Next Stop of Metro — Official Kickoff Recap',
    category: 'Sự kiện',
    date: '2026-05-15',
  },
  {
    id: 'qdGDNVApp54',
    title: 'Coming Soon | Fenica — Khu căn hộ TOD cận Metro số 1 tại Đông Bắc TP.HCM',
    category: 'Giới thiệu',
    date: '2026-04-10',
  },
  {
    id: 'YGxvWwaIdN8',
    title: 'Fenica — Căn hộ TOD & lợi thế “tâm mạch hạ tầng” Đông Bắc TP.HCM',
    category: 'Giới thiệu',
    date: '2026-03-20',
  },
  {
    id: 'Ei7SBKtUbl8',
    title: 'Fenica — Nơi mọi hành trình bắt đầu bằng sự thư thái',
    category: 'Giới thiệu',
    date: '2026-03-01',
  },
]

export const BROCHURE_PAGE_COUNT = 34
export const BROCHURE_PDF_URL = '/docs/File-Tu-Van-Du-An-Fenica.pdf'
export const BROCHURE_PDF_FILENAME = 'File-Tu-Van-Du-An-Fenica.pdf'
