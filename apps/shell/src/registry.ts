import { registerRemotes, loadRemote } from '@module-federation/runtime'
import type { ActiveModal, ProjectManifest, VrModeModule } from '@vr/contracts'

const DEFAULT_MANIFEST: ProjectManifest = {
  slug: 'fenica',
  title: 'Fenica VR 360° | Trải Nghiệm Thực Tế Ảo Toàn Cảnh',
  cdnBase: '',
  wpApi: 'https://fenica.vn/wp-json/wp/v2',
  theme: {
    navy950: '#060d16',
    navy900: '#09121d',
    navy800: '#0f1e2e',
    gold300: '#f7e1a0',
    gold400: '#e8c674',
    gold500: '#d4ae6f',
    gold600: '#b88e4a',
  },
  remotes: {
    remote_vr: 'http://127.0.0.1:4174/mf-manifest.json',
    remote_location: 'http://127.0.0.1:4175/mf-manifest.json',
    remote_catalog: 'http://127.0.0.1:4176/mf-manifest.json',
  },
}

let registered = false
const moduleCache = new Map<string, Promise<unknown>>()

export async function initProjectRegistry(slug = 'fenica', signal?: AbortSignal): Promise<ProjectManifest> {
  let manifest = DEFAULT_MANIFEST
  try {
    const res = await fetch(`/projects/${slug}/manifest.json`, { cache: 'no-cache', signal })
    if (res.ok) {
      manifest = (await res.json()) as ProjectManifest
    }
  } catch (err) {
    console.warn('[Registry] Using fallback manifest:', err)
  }

  // Apply dynamic project theme tokens to CSS variables
  const root = document.documentElement.style
  root.setProperty('--color-navy-950', manifest.theme.navy950)
  root.setProperty('--color-navy-900', manifest.theme.navy900)
  root.setProperty('--color-navy-800', manifest.theme.navy800)
  root.setProperty('--color-gold-300', manifest.theme.gold300)
  root.setProperty('--color-gold-400', manifest.theme.gold400)
  root.setProperty('--color-gold-500', manifest.theme.gold500)
  root.setProperty('--color-gold-600', manifest.theme.gold600)
  document.title = manifest.title

  if (!registered) {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    registerRemotes(
      Object.entries(manifest.remotes).map(([name, entry]) => ({
        name,
        entry: origin && entry.startsWith('/') ? new URL(entry, origin).href : entry,
      })),
      { force: true }
    )
    registered = true

    // Immediately kick off active VR remote fetch without waiting for the next React commit cycle
    if (typeof window !== 'undefined') {
      const p = window.location.pathname
      if (p.startsWith('/3d') || p === '/vr-360-virtual.html') {
        void fetchVrModeModule('Virtual')
      } else if (p.startsWith('/can-ho') || p === '/vr-can-ho.html') {
        void fetchVrModeModule('Apartment')
      } else {
        void fetchVrModeModule('Reality')
      }
    }
  }

  return manifest
}

export function fetchRemoteModule<T = unknown>(id: string, force = false): Promise<T & { __offline?: boolean }> {
  if (!force && moduleCache.has(id)) {
    return moduleCache.get(id) as Promise<T & { __offline?: boolean }>
  }
  const promise = loadRemote<T>(id)
    .then((mod) => {
      if (!mod) return { __offline: true } as T & { __offline?: boolean }
      return mod as T & { __offline?: boolean }
    })
    .catch((err) => {
      console.warn(`[Registry] Failed to load ${id}:`, err)
      return { __offline: true } as T & { __offline?: boolean }
    })
  moduleCache.set(id, promise)
  return promise
}

export function fetchVrModeModule(subpath: 'Reality' | 'Virtual' | 'Apartment', force = false) {
  return fetchRemoteModule<VrModeModule>(`remote_vr/${subpath}`, force)
}

export function prefetchCatalog(modalId?: ActiveModal) {
  if (!registered) return
  void fetchRemoteModule<{ prefetchModal?: (id: ActiveModal) => void }>('remote_catalog/ModalHost').then((mod) => {
    if (modalId && typeof mod.prefetchModal === 'function') {
      mod.prefetchModal(modalId)
    }
  })
}

export function prefetchVrMode(subpath: 'Reality' | 'Virtual' | 'Apartment') {
  if (!registered) return
  void fetchVrModeModule(subpath)
}
