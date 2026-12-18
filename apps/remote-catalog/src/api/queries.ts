import { useQuery } from '@tanstack/react-query'
import { decodeHtmlEntities } from '@vr/ui-kit'
import { useAppStore } from '@vr/state'

interface WpPostRaw {
  id: number
  date: string
  link: string
  title: { rendered: string }
  excerpt: { rendered: string }
  _embedded?: { 'wp:featuredmedia'?: { source_url?: string }[] }
}

export interface NewsArticle {
  id: number
  date: string
  link: string
  title: string
  excerpt: string
  thumb: string | null
}

const DEFAULT_WP_API =
  (import.meta.env.PUBLIC_WP_API as string | undefined) || 'https://fenica.vn/wp-json/wp/v2'

export const catalogKeys = {
  all: ['catalog'] as const,
  news: (apiBase: string, perPage: number) => [...catalogKeys.all, 'news', apiBase, perPage] as const,
  legal: (apiBase: string) => [...catalogKeys.all, 'legal', apiBase] as const,
}

export type LegalDocCategory = 'phap_ly' | 'bao_lanh' | 'tu_van'

export interface LegalDocument {
  id: number
  title: string
  subtitle: string
  category: LegalDocCategory
  date: string
  url: string
  viewerUrl: string
  fileSizeBytes: number | null
  order: number
}

export interface LegalDocsResponse {
  pageTitle: string
  pageUrl: string
  updatedAt: string | null
  documents: LegalDocument[]
}

interface WpMediaRaw {
  id: number
  date: string
  source_url?: string
  title?: { rendered?: string }
  caption?: { rendered?: string }
  media_details?: { filesize?: number }
}

interface WpPageRaw {
  modified?: string
  link?: string
  title?: { rendered?: string }
}

const LEGAL_DOC_META: Record<string, { title: string; subtitle: string; category: LegalDocCategory; order: number }> = {
  'file-tu-van-du-an-fenica.pdf': {
    title: 'File Tư Vấn Dự Án Fenica (E-Catalogue)',
    subtitle: 'Ấn phẩm thông tin tổng quan & hồ sơ dự án Fenica',
    category: 'tu_van',
    order: 1,
  },
  '23.-20250630_3935.gpxd_giay-phep-xay-dung.pdf': {
    title: 'Giấy phép xây dựng (Số 3935/GPXD)',
    subtitle: 'Cấp phép xây dựng công trình chung cư cao tầng Fenica',
    category: 'phap_ly',
    order: 2,
  },
  '19506-gpbh.pdf': {
    title: 'Giấy phép bán hàng (Số 19506)',
    subtitle: 'Văn bản đủ điều kiện bán nhà ở hình thành trong tương lai',
    category: 'phap_ly',
    order: 3,
  },
  '241001_2827-qd-ubnd_quyet-dinh-chap-thuan-chu-truong-dau-tu_1.pdf': {
    title: 'QĐ chấp thuận chủ trương đầu tư (2827/QĐ-UBND)',
    subtitle: 'Quyết định phê duyệt chủ trương đầu tư & nhà đầu tư',
    category: 'phap_ly',
    order: 4,
  },
  'giay-cnqsdd-phuong-hoang-2026.pdf': {
    title: 'Giấy CNQSDĐ Công ty Phượng Hoàng',
    subtitle: 'Chứng nhận quyền sử dụng đất dự án (cập nhật 2026)',
    category: 'phap_ly',
    order: 5,
  },
  'hdcbl-mua-ban-nohtttl-gui-kh.pdf': {
    title: 'Hợp đồng cấp bảo lãnh mua bán NOHTTTL',
    subtitle: 'Hợp đồng cấp bảo lãnh ngân hàng dành cho khách hàng',
    category: 'bao_lanh',
    order: 6,
  },
  'vb-cam-ket-phat-hanh-thu-bao-lanh.pdf': {
    title: 'Văn bản cam kết phát hành thư bảo lãnh',
    subtitle: 'Cam kết phát hành thư bảo lãnh nghĩa vụ tài chính của CĐT',
    category: 'bao_lanh',
    order: 7,
  },
  'fenica-to-trinh-dieu-chinh-quy-hoach-1-500.pdf': {
    title: 'Tờ trình điều chỉnh quy hoạch 1/500',
    subtitle: 'Hồ sơ quy hoạch tổng mặt bằng tỷ lệ 1/500 dự án Fenica',
    category: 'phap_ly',
    order: 8,
  },
  'e_catalogue_fenica.pdf': {
    title: 'E-Catalogue Fenica',
    subtitle: 'Bộ tài liệu giới thiệu dự án định dạng PDF',
    category: 'tu_van',
    order: 9,
  },
}

const LEGAL_PAGE_BASE = 'https://fenica.vn/tai-lieu-phap-ly/'

async function fetchWpLegalDocs(apiBase: string, signal?: AbortSignal): Promise<LegalDocsResponse> {
  const mediaUrl = `${apiBase}/media?mime_type=application/pdf&per_page=50&_fields=id,date,title,caption,source_url,media_details`
  const pageUrl = `${apiBase}/pages?slug=tai-lieu-phap-ly&_fields=modified,link,title`

  const [mediaRes, pageRes] = await Promise.all([
    fetch(mediaUrl, { signal }),
    fetch(pageUrl, { signal }).catch(() => null),
  ])

  if (!mediaRes.ok) {
    throw new Error(`HTTP ${mediaRes.status}`)
  }
  const mediaRaw: unknown = await mediaRes.json()
  let pageMeta: WpPageRaw | null = null
  if (pageRes?.ok) {
    const pages: unknown = await pageRes.json().catch(() => null)
    if (Array.isArray(pages) && pages.length > 0) pageMeta = pages[0] as WpPageRaw
  }

  const pageLink = pageMeta?.link || LEGAL_PAGE_BASE
  const documents: LegalDocument[] = (Array.isArray(mediaRaw) ? (mediaRaw as WpMediaRaw[]) : [])
    .filter((m) => typeof m.source_url === 'string' && /\.pdf($|\?)/i.test(m.source_url))
    .map((m, idx) => {
      const url = m.source_url!
      const fileName = decodeURIComponent(url.split('/').pop()?.split('?')[0] || '').toLowerCase()
      const known = LEGAL_DOC_META[fileName]
      const fallbackTitle = decodeHtmlEntities(m.title?.rendered || fileName || 'Tài liệu PDF')
      const fallbackSubtitle =
        decodeHtmlEntities((m.caption?.rendered || '').replace(/<[^>]+>/g, '')) ||
        'Hồ sơ công bố chính thức trên fenica.vn'
      return {
        id: m.id,
        title: known?.title ?? fallbackTitle,
        subtitle: known?.subtitle ?? fallbackSubtitle,
        category: known?.category ?? (/catalogue|tu-van|brochure/i.test(fileName) ? 'tu_van' : 'phap_ly'),
        date: m.date,
        url,
        viewerUrl: `${pageLink.replace(/\/?$/, '/')}?view_pdf=${encodeURIComponent(url)}`,
        fileSizeBytes: typeof m.media_details?.filesize === 'number' ? m.media_details.filesize : null,
        order: known?.order ?? 100 + idx,
      }
    })
    .sort((a, b) => a.order - b.order)

  return {
    pageTitle: decodeHtmlEntities(pageMeta?.title?.rendered || 'Tài liệu pháp lý'),
    pageUrl: pageLink,
    updatedAt: pageMeta?.modified || null,
    documents,
  }
}

export function useWpLegalDocsQuery(enabled: boolean) {
  const manifestWpApi = useAppStore((s) => s.manifest?.wpApi)
  const apiBase = manifestWpApi || DEFAULT_WP_API

  return useQuery({
    queryKey: catalogKeys.legal(apiBase),
    queryFn: ({ signal }) => fetchWpLegalDocs(apiBase, signal),
    enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 2,
  })
}

async function fetchWpNews(
  apiBase: string,
  perPage: number,
  signal?: AbortSignal
): Promise<NewsArticle[]> {
  const url = `${apiBase}/posts?per_page=${perPage}&_embed=wp:featuredmedia&_fields=id,date,title,excerpt,link,_links,_embedded`
  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  const data: unknown = await res.json()
  if (!Array.isArray(data)) return []
  return (data as WpPostRaw[]).map((p) => ({
    id: p.id,
    date: p.date,
    link: p.link,
    title: decodeHtmlEntities(p.title?.rendered || ''),
    excerpt: decodeHtmlEntities(p.excerpt?.rendered || ''),
    thumb: p._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
  }))
}

export function useWpNewsQuery(enabled: boolean, perPage = 9) {
  const manifestWpApi = useAppStore((s) => s.manifest?.wpApi)
  const apiBase = manifestWpApi || DEFAULT_WP_API

  return useQuery({
    queryKey: catalogKeys.news(apiBase, perPage),
    queryFn: ({ signal }) => fetchWpNews(apiBase, perPage, signal),
    enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 2,
  })
}
