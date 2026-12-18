import * as THREE from 'three'
import type { QualityTier } from '@vr/contracts'

// krpano cube faces mapped to Three.js CubeTexture [+x, -x, +y, -y, +z, -z]
// Paired with dir = vec3(vDir.x, vDir.y, -vDir.z) so front (-Z) maps to +Z ('f') seamlessly
const CUBE_FACES = ['r', 'l', 'u', 'd', 'f', 'b'] as const
export type PanoTier = 'preview' | 'md' | 'hd'

const cubeLoader = new THREE.CubeTextureLoader()
const texLoader = new THREE.TextureLoader()
const SUPPORTS_IMAGE_BITMAP = typeof createImageBitmap === 'function'

const pinnedTextures = new Map<THREE.Texture, number>()
const disposedTextures = new WeakSet<THREE.Texture>()
let cacheEpoch = 0

function disposeTextureNow(tex: THREE.Texture) {
  if (disposedTextures.has(tex)) return
  disposedTextures.add(tex)
  const imgs = Array.isArray(tex.image) ? tex.image : tex.image ? [tex.image] : []
  for (const img of imgs) {
    if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
      try {
        img.close()
      } catch {}
    }
  }
  try {
    tex.dispose()
  } catch {}
}

export function isTextureDisposed(tex: THREE.Texture | null | undefined): boolean {
  return !tex || disposedTextures.has(tex)
}

export function retainPanoTexture(tex: THREE.Texture | null | undefined) {
  if (!tex || disposedTextures.has(tex)) return
  pinnedTextures.set(tex, (pinnedTextures.get(tex) ?? 0) + 1)
}

export function releasePanoTexture(tex: THREE.Texture | null | undefined) {
  if (!tex) return
  const next = (pinnedTextures.get(tex) ?? 0) - 1
  if (next > 0) {
    pinnedTextures.set(tex, next)
    return
  }
  pinnedTextures.delete(tex)
  trimAllPanoCaches()
}

class LruTextureCache<T extends THREE.Texture | THREE.CubeTexture> {
  private map = new Map<string, T>()
  constructor(private maxSize: number) {}

  setMaxSize(next: number) {
    this.maxSize = next
    this.evict()
  }

  get(key: string): T | undefined {
    const val = this.map.get(key)
    if (val) {
      if (disposedTextures.has(val)) {
        this.map.delete(key)
        return undefined
      }
      this.map.delete(key)
      this.map.set(key, val)
    }
    return val
  }

  peek(key: string): T | undefined {
    const val = this.map.get(key)
    if (val && disposedTextures.has(val)) {
      this.map.delete(key)
      return undefined
    }
    return val
  }

  evict() {
    if (this.map.size <= this.maxSize) return
    for (const [key, val] of Array.from(this.map.entries())) {
      if (this.map.size <= this.maxSize) break
      // Never dispose a texture currently bound to an active panorama shader uniform
      if ((pinnedTextures.get(val) ?? 0) > 0) continue
      this.map.delete(key)
      disposeTextureNow(val)
    }
  }

  clearAll() {
    for (const val of this.map.values()) {
      disposeTextureNow(val)
    }
    this.map.clear()
  }

  set(key: string, val: T) {
    const existing = this.map.get(key)
    if (existing && existing !== val && (pinnedTextures.get(existing) ?? 0) === 0) {
      disposeTextureNow(existing)
    }
    if (this.map.has(key)) this.map.delete(key)
    this.map.set(key, val)
    this.evict()
  }
}

const isMobileDevice = () =>
  typeof window !== 'undefined' && (window.innerWidth < 768 || navigator.maxTouchPoints > 1)

// Bounded per-tier VRAM caches (prevents mobile/iGPU webglcontextlost during rapid room-hopping)
// Sizes: preview ~0.38 MB, md ~24 MB, hd ~96 MB per cubemap; Reality equirect hd ~99 MB
const cubeCaches: Record<PanoTier, LruTextureCache<THREE.CubeTexture>> = {
  preview: new LruTextureCache(36),
  md: new LruTextureCache(isMobileDevice() ? 4 : 8),
  hd: new LruTextureCache(isMobileDevice() ? 1 : 3),
}

const eqCache = new LruTextureCache<THREE.Texture>(isMobileDevice() ? 2 : 3)
const inFlightCube = new Map<string, Promise<THREE.CubeTexture>>()
const inFlightEq = new Map<string, Promise<THREE.Texture>>()
const uploadedTextures = new WeakSet<THREE.Texture>()
let xrFilteringActive = false

function trimAllPanoCaches() {
  cubeCaches.preview.evict()
  cubeCaches.md.evict()
  cubeCaches.hd.evict()
  eqCache.evict()
}

/** Releases unused Reality equirect VRAM (~100 MB+) while exploring 3D/Apartment cubemaps */
export function setActivePanoKind(kind: 'equirect' | 'cubemap') {
  const mobile = isMobileDevice()
  if (kind === 'cubemap') {
    eqCache.setMaxSize(mobile || xrFilteringActive ? 0 : 1)
  } else {
    eqCache.setMaxSize(mobile || xrFilteringActive ? 2 : 3)
  }
}

/** Discards all cached WebGL textures on webglcontextlost so dead GPU handles are never reused */
export function clearAllPanoCaches() {
  cacheEpoch += 1
  pinnedTextures.clear()
  cubeCaches.preview.clearAll()
  cubeCaches.md.clearAll()
  cubeCaches.hd.clearAll()
  eqCache.clearAll()
}

/** Adjusts VRAM cache budget for standalone VR headsets (prevents OOM while keeping HD crisp) */
export function setXrCacheBudget(inXr: boolean) {
  xrFilteringActive = inXr
  const mobile = isMobileDevice()
  cubeCaches.hd.setMaxSize(inXr ? 2 : mobile ? 1 : 3)
  cubeCaches.md.setMaxSize(inXr ? 4 : mobile ? 4 : 8)
}

type FetchPriority = 'high' | 'low' | 'auto'

async function fetchDecodedBitmap(url: string, flipY = false, priority: FetchPriority = 'auto'): Promise<ImageBitmap> {
  const init: RequestInit & { priority?: FetchPriority } = {
    mode: 'cors',
    credentials: 'same-origin',
    priority,
  }
  const res = await fetch(url, init)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const blob = await res.blob()
  // Decode WebP on a browser worker thread instead of blocking the main UI/RAF thread
  return createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    imageOrientation: flipY ? 'flipY' : 'from-image',
  })
}

function configureCubeTexture(tex: THREE.CubeTexture, gl?: THREE.WebGLRenderer): THREE.CubeTexture {
  tex.colorSpace = THREE.SRGBColorSpace
  // Keep generateMipmaps=false: WebGL2 sRGB CubeTexture mipmaps in stereo XR ShaderMaterials can
  // collapse to the 1x1 face mip (flat solid color) and add 33% VRAM + upload stalls per room jump.
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  if (gl) {
    tex.anisotropy = Math.min(xrFilteringActive ? 8 : 4, gl.capabilities.getMaxAnisotropy() || 1)
  }
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

export function getBestCachedCubemap(basePath: string): { tex: THREE.CubeTexture; tier: PanoTier } | null {
  const hd = cubeCaches.hd.get(basePath)
  if (hd) return { tex: hd, tier: 'hd' }
  const md = cubeCaches.md.get(basePath)
  if (md) return { tex: md, tier: 'md' }
  const preview = cubeCaches.preview.get(basePath)
  if (preview) return { tex: preview, tier: 'preview' }
  return null
}

export function getBestCachedEquirect(imageBase: string): { tex: THREE.Texture; tier: PanoTier } | null {
  for (const tier of ['hd', 'md', 'preview'] as const) {
    const tex = eqCache.get(`${imageBase}-${tier}.webp`)
    if (tex) return { tex, tier }
  }
  return null
}

function preuploadTexture(tex: THREE.Texture, gl?: THREE.WebGLRenderer) {
  if (!gl || uploadedTextures.has(tex)) return
  uploadedTextures.add(tex)
  try {
    gl.initTexture(tex)
  } catch {
    // Safe ignore if context was lost or texture already initialized
  }
}

export function loadCubemapTier(
  basePath: string,
  tier: PanoTier,
  gl?: THREE.WebGLRenderer,
  priority: FetchPriority = 'auto'
): Promise<THREE.CubeTexture> {
  const cached = cubeCaches[tier].get(basePath)
  if (cached) {
    if (gl) preuploadTexture(cached, gl)
    return Promise.resolve(cached)
  }

  const key = `${basePath}:${tier}`
  const existing = inFlightCube.get(key)
  if (existing) {
    if (gl) {
      existing.then((tex) => preuploadTexture(tex, gl)).catch(() => {})
    }
    return existing
  }

  const urls = CUBE_FACES.map((f) => `${basePath}/${tier}/${f}.webp`)
  const epoch = cacheEpoch
  const promise = (async () => {
    if (SUPPORTS_IMAGE_BITMAP) {
      try {
        const bitmaps = await Promise.all(urls.map((u) => fetchDecodedBitmap(u, false, priority)))
        const tex = configureCubeTexture(new THREE.CubeTexture(bitmaps), gl)
        if (epoch !== cacheEpoch) {
          disposeTextureNow(tex)
          throw new Error('WebGL context reset during cubemap load')
        }
        cubeCaches[tier].set(basePath, tex)
        if (gl && !isTextureDisposed(tex)) preuploadTexture(tex, gl)
        return tex
      } catch (err) {
        if (epoch !== cacheEpoch) throw err
        // Fallback to classic CubeTextureLoader below
      }
    }

    return new Promise<THREE.CubeTexture>((resolve, reject) => {
      cubeLoader.load(
        urls,
        (tex) => {
          configureCubeTexture(tex, gl)
          if (epoch !== cacheEpoch) {
            disposeTextureNow(tex)
            reject(new Error('WebGL context reset during cubemap load'))
            return
          }
          cubeCaches[tier].set(basePath, tex)
          if (gl && !isTextureDisposed(tex)) preuploadTexture(tex, gl)
          resolve(tex)
        },
        undefined,
        reject
      )
    })
  })().finally(() => {
    inFlightCube.delete(key)
  })

  inFlightCube.set(key, promise)
  return promise
}

function configureEquirectTexture(
  tex: THREE.Texture,
  preFlipped: boolean,
  gl?: THREE.WebGLRenderer
): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace
  tex.generateMipmaps = false
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  if (gl) {
    tex.anisotropy = Math.min(xrFilteringActive ? 8 : 4, gl.capabilities.getMaxAnisotropy() || 1)
  }
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  if (preFlipped) tex.flipY = false
  tex.needsUpdate = true
  return tex
}

export function loadEquirectTier(
  imageBase: string,
  tier: PanoTier,
  gl?: THREE.WebGLRenderer,
  priority: FetchPriority = 'auto'
): Promise<THREE.Texture> {
  const url = `${imageBase}-${tier}.webp`
  const cached = eqCache.get(url)
  if (cached) {
    if (gl) preuploadTexture(cached, gl)
    return Promise.resolve(cached)
  }

  const existing = inFlightEq.get(url)
  if (existing) {
    if (gl) {
      existing.then((tex) => preuploadTexture(tex, gl)).catch(() => {})
    }
    return existing
  }

  const epoch = cacheEpoch
  const promise = (async () => {
    if (SUPPORTS_IMAGE_BITMAP) {
      try {
        const bitmap = await fetchDecodedBitmap(url, true, priority)
        const tex = configureEquirectTexture(new THREE.Texture(bitmap), true, gl)
        if (epoch !== cacheEpoch) {
          disposeTextureNow(tex)
          throw new Error('WebGL context reset during equirect load')
        }
        eqCache.set(url, tex)
        if (gl && !isTextureDisposed(tex)) preuploadTexture(tex, gl)
        return tex
      } catch (err) {
        if (epoch !== cacheEpoch) throw err
        // Fallback to classic TextureLoader below
      }
    }

    return new Promise<THREE.Texture>((resolve, reject) => {
      texLoader.load(
        url,
        (tex) => {
          configureEquirectTexture(tex, false, gl)
          if (epoch !== cacheEpoch) {
            disposeTextureNow(tex)
            reject(new Error('WebGL context reset during equirect load'))
            return
          }
          eqCache.set(url, tex)
          if (gl && !isTextureDisposed(tex)) preuploadTexture(tex, gl)
          resolve(tex)
        },
        undefined,
        reject
      )
    })
  })().finally(() => {
    inFlightEq.delete(url)
  })

  inFlightEq.set(url, promise)
  return promise
}

export function getTargetTier(quality: QualityTier, inXr = false): 'md' | 'hd' {
  // Always demand full 8K/2048px HD inside VR headsets (they often report mobile touch UAs)
  if (inXr) return 'hd'
  if (typeof window !== 'undefined' && window.innerWidth < 768) return 'md'
  return quality === 'high' ? 'hd' : 'md'
}

function scheduleIdle(cb: () => void, timeout = 1200, fallbackMs = 250) {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(cb, { timeout })
  } else {
    setTimeout(cb, fallbackMs)
  }
}

export function prefetchCubemap(
  basePath: string,
  gl?: THREE.WebGLRenderer,
  immediate = false,
  includeMd = true
) {
  const priority: FetchPriority = immediate ? 'high' : 'low'
  const run = () => {
    const p = loadCubemapTier(basePath, 'preview', gl, priority)
    if (includeMd) {
      p.then(() => loadCubemapTier(basePath, 'md', undefined, priority)).catch(() => {})
    } else {
      p.catch(() => {})
    }
  }
  if (immediate) {
    run()
    return
  }
  scheduleIdle(run, 1200, 250)
}

/**
 * Quietly warms tiny preview cubemaps (~9-14 KB each) for all rooms in the active mode
 * so jumping to ANY room via RoomStrip or ApartmentMinimap swaps synchronously on frame 0.
 */
export function prefetchCubemapPreviewList(basePaths: string[], gl?: THREE.WebGLRenderer) {
  const missing = basePaths.filter((p) => !cubeCaches.preview.peek(p) && !inFlightCube.has(`${p}:preview`))
  if (!missing.length) return
  let idx = 0
  const pump = () => {
    const batch = missing.slice(idx, idx + 2)
    idx += 2
    if (!batch.length) return
    Promise.allSettled(batch.map((p) => loadCubemapTier(p, 'preview', gl, 'low'))).then(() => {
      if (idx < missing.length) scheduleIdle(pump, 1500, 120)
    })
  }
  scheduleIdle(pump, 1500, 350)
}

export function prefetchEquirect(imageBase: string, immediate = false) {
  const priority: FetchPriority = immediate ? 'high' : 'low'
  const run = () => {
    loadEquirectTier(imageBase, 'preview', undefined, priority)
      .then(() => loadEquirectTier(imageBase, 'md', undefined, priority))
      .catch(() => {})
  }
  if (immediate) {
    run()
    return
  }
  scheduleIdle(run, 1200, 300)
}
