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
