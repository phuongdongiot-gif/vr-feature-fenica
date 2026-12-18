import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { easing } from 'maath'
import {
  createCubemapCrossfadeMaterial,
  createEquirectCrossfadeMaterial,
  type PanoGradeProfile,
} from './crossfadeMaterial'
import {
  getBestCachedCubemap,
  getBestCachedEquirect,
  getTargetTier,
  isTextureDisposed,
  loadCubemapTier,
  loadEquirectTier,
  prefetchCubemap,
  prefetchCubemapPreviewList,
  releasePanoTexture,
  retainPanoTexture,
  setActivePanoKind,
} from './useProgressivePano'
import { useAppStore } from '@vr/state'

const NO_RAYCAST = () => null

interface EquirectPanoProps {
  imageBase: string
  grade?: number
  profile?: PanoGradeProfile
  onReady?: () => void
}

export function EquirectPanorama({ imageBase, grade = 0, profile = 0, onReady }: EquirectPanoProps) {
  const quality = useAppStore((s) => s.quality)
  const xrMode = useAppStore((s) => s.xrMode)
  const inXr = xrMode !== 'none'
  const { invalidate, gl } = useThree()
  const material = useMemo(() => createEquirectCrossfadeMaterial(grade, profile), [])
  const targetMix = useRef(0)
  const currentMix = useRef(0)
  const activeTex = useRef<THREE.Texture | null>(null)
  const boundA = useRef<THREE.Texture | null>(null)
  const boundB = useRef<THREE.Texture | null>(null)

  const bindSlots = (nextA: THREE.Texture | null, nextB: THREE.Texture | null) => {
    retainPanoTexture(nextA)
    retainPanoTexture(nextB)
    const prevA = boundA.current
    const prevB = boundB.current
    boundA.current = nextA
    boundB.current = nextB
    material.uniforms.uTexA.value = nextA
    material.uniforms.uTexB.value = nextB
    releasePanoTexture(prevA)
    releasePanoTexture(prevB)
  }

  useEffect(() => {
    setActivePanoKind('equirect')
    return () => {
      releasePanoTexture(boundA.current)
      releasePanoTexture(boundB.current)
      boundA.current = null
      boundB.current = null
      activeTex.current = null
      material.dispose()
    }
  }, [material])

  useEffect(() => {
    material.uniforms.uGrade.value = grade
    material.uniforms.uProfile.value = profile
    material.uniforms.uXr.value = inXr ? 1 : 0
    material.uniforms.uSharpen.value = inXr ? 0.3 : 0
    invalidate()
  }, [material, grade, profile, inXr, invalidate])

  const swapTo = (tex: THREE.Texture, instant = false) => {
    if (activeTex.current === tex || isTextureDisposed(tex)) return
    const img = tex.image as { width?: number; height?: number } | undefined
    if (img?.width && img?.height) {
      material.uniforms.uTexelSize.value.set(1 / img.width, 1 / img.height)
    }
    if (!activeTex.current || isTextureDisposed(activeTex.current) || instant) {
      activeTex.current = tex
      bindSlots(tex, tex)
      currentMix.current = 0
      targetMix.current = 0
      material.uniforms.uMix.value = 0
    } else {
      const prev = activeTex.current
      activeTex.current = tex
      bindSlots(prev, tex)
      currentMix.current = 0
      targetMix.current = 1
      material.uniforms.uMix.value = 0
    }
    invalidate()
  }

  useEffect(() => {
    let cancelled = false
    let hdTimer: ReturnType<typeof setTimeout> | null = null
    const isFirst = !activeTex.current
    const inTransition = Boolean(useAppStore.getState().sceneTransition)
    const instant = isFirst || inTransition || inXr || useAppStore.getState().reducedMotion
    const targetTier = getTargetTier(quality, inXr)

    const cached = getBestCachedEquirect(imageBase)
    if (cached) {
      swapTo(cached.tex, instant)
      onReady?.()
    }

    const scheduleHd = () => {
      if (targetTier !== 'hd' || cancelled) return
      // Defer heavy HD GPU texture upload until after transition & initial view settle (immediate in VR)
      const delay = inXr ? 80 : useAppStore.getState().sceneTransition ? 520 : 420
      hdTimer = setTimeout(() => {
        if (cancelled) return
        loadEquirectTier(imageBase, 'hd', gl, inXr ? 'high' : 'low')
          .then((hd) => {
            if (!cancelled) swapTo(hd, true)
          })
          .catch(() => {})
      }, delay)
    }

    if (cached?.tier === 'hd') {
      return () => {
        cancelled = true
      }
    }

    if (cached?.tier === 'md') {
      scheduleHd()
      return () => {
        cancelled = true
        if (hdTimer) clearTimeout(hdTimer)
      }
    }

    // Fire preview (high) and md (low) in parallel so preview paints on frame 0 while md sharpens right away
    if (!cached) {
      loadEquirectTier(imageBase, 'preview', gl, 'high')
        .then((tex) => {
          if (!cancelled && !activeTex.current) {
            swapTo(tex, instant)
            onReady?.()
          } else if (!cancelled && getBestCachedEquirect(imageBase)?.tier === 'preview') {
            swapTo(tex, instant)
            onReady?.()
          }
        })
        .catch(() => {})
    }

    loadEquirectTier(imageBase, 'md', gl, cached ? 'high' : 'low')
      .then((tex) => {
        if (!cancelled) {
          swapTo(tex, true)
          onReady?.()
          scheduleHd()
        }
      })
      .catch((err) => console.warn('Equirect load error:', err))

    return () => {
      cancelled = true
      if (hdTimer) clearTimeout(hdTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageBase, quality, inXr])

  useFrame((_, delta) => {
    if (Math.abs(currentMix.current - targetMix.current) > 0.001) {
      easing.damp(currentMix, 'current', targetMix.current, 0.16, Math.min(delta, 0.05))
      material.uniforms.uMix.value = currentMix.current
      invalidate()
      if (Math.abs(currentMix.current - targetMix.current) <= 0.004 && activeTex.current) {
        bindSlots(activeTex.current, activeTex.current)
        currentMix.current = 0
        targetMix.current = 0
        material.uniforms.uMix.value = 0
      }
    }
  })

  return (
    <mesh name="equirect-sky" material={material} scale={[-1, 1, 1]} renderOrder={-100} visible={xrMode !== 'ar'} raycast={NO_RAYCAST}>
      <sphereGeometry args={[500, 64, 48]} />
    </mesh>
  )
}

interface CubemapPanoProps {
  basePath: string
  neighborPaths?: string[]
  allModePaths?: string[]
  grade?: number
  profile?: PanoGradeProfile
  onReady?: () => void
}

export function CubemapPanorama({
  basePath,
  neighborPaths = [],
  allModePaths = [],
  grade = 0,
  profile = 1,
  onReady,
}: CubemapPanoProps) {
  const quality = useAppStore((s) => s.quality)
  const xrMode = useAppStore((s) => s.xrMode)
  const inXr = xrMode !== 'none'
  const { invalidate, gl } = useThree()
  const material = useMemo(() => createCubemapCrossfadeMaterial(grade, profile), [])
  const targetMix = useRef(0)
  const currentMix = useRef(0)
  const activeCube = useRef<THREE.CubeTexture | null>(null)
  const boundA = useRef<THREE.CubeTexture | null>(null)
  const boundB = useRef<THREE.CubeTexture | null>(null)

  const bindSlots = (nextA: THREE.CubeTexture | null, nextB: THREE.CubeTexture | null) => {
    retainPanoTexture(nextA)
    retainPanoTexture(nextB)
    const prevA = boundA.current
    const prevB = boundB.current
    boundA.current = nextA
    boundB.current = nextB
    material.uniforms.uCubeA.value = nextA
    material.uniforms.uCubeB.value = nextB
    releasePanoTexture(prevA)
    releasePanoTexture(prevB)
  }

  useEffect(() => {
    setActivePanoKind('cubemap')
    return () => {
      releasePanoTexture(boundA.current)
      releasePanoTexture(boundB.current)
      boundA.current = null
      boundB.current = null
      activeCube.current = null
      material.dispose()
    }
  }, [material])

  useEffect(() => {
    material.uniforms.uGrade.value = grade
    material.uniforms.uProfile.value = profile
    material.uniforms.uXr.value = inXr ? 1 : 0
    material.uniforms.uSharpen.value = inXr ? 0.28 : 0
    invalidate()
  }, [material, grade, profile, inXr, invalidate])

  const swapTo = (cube: THREE.CubeTexture, instant = false) => {
    if (activeCube.current === cube || isTextureDisposed(cube)) return
    if (!activeCube.current || isTextureDisposed(activeCube.current) || instant) {
      activeCube.current = cube
      bindSlots(cube, cube)
      currentMix.current = 0
      targetMix.current = 0
      material.uniforms.uMix.value = 0
    } else {
      const prev = activeCube.current
      activeCube.current = cube
      bindSlots(prev, cube)
      currentMix.current = 0
      targetMix.current = 1
      material.uniforms.uMix.value = 0
    }
    invalidate()
  }

  useEffect(() => {
    let cancelled = false
    let mdTimer: ReturnType<typeof setTimeout> | null = null
    let hdTimer: ReturnType<typeof setTimeout> | null = null
    const isFirst = !activeCube.current
    const inTransition = Boolean(useAppStore.getState().sceneTransition)
    const instant = isFirst || inTransition || inXr || useAppStore.getState().reducedMotion
    const targetTier = getTargetTier(quality, inXr)

    // Synchronous frame-0 swap whenever preview/md/hd is already cached (zero microtask jitter)
    const cached = getBestCachedCubemap(basePath)
    if (cached) {
      swapTo(cached.tex, instant)
      onReady?.()
    }

    const prefetchNeighbors = () => {
      // On mobile/touch devices, only prefetch 1 md neighbor (~24 MB) to avoid VRAM spikes; keep tiny previews warm for all
      const isMobile = typeof window !== 'undefined' && (window.innerWidth < 768 || navigator.maxTouchPoints > 1)
      neighborPaths.slice(0, isMobile ? 1 : 3).forEach((p) => prefetchCubemap(p, gl, false, true))
      if (isMobile) {
        neighborPaths.slice(1, 4).forEach((p) => prefetchCubemap(p, gl, false, false))
      }
      if (allModePaths.length > 0) {
        prefetchCubemapPreviewList(
          allModePaths.filter((p) => p !== basePath),
          gl
        )
      }
    }

    const scheduleHd = () => {
      if (targetTier !== 'hd' || cancelled) return
      // Defer 96MB uncompressed 6x2K GPU upload until after the transition finishes completely
      const delay = inXr ? 120 : inTransition ? 520 : 180
      hdTimer = setTimeout(() => {
        if (cancelled) return
        loadCubemapTier(basePath, 'hd', gl, inXr ? 'high' : 'low')
          .then((hd) => {
            if (!cancelled) swapTo(hd, true)
          })
          .catch(() => {})
      }, delay)
    }

    if (cached?.tier === 'hd') {
      prefetchNeighbors()
      return () => {
        cancelled = true
      }
    }

    if (cached?.tier === 'md') {
      prefetchNeighbors()
      scheduleHd()
      return () => {
        cancelled = true
        if (hdTimer) clearTimeout(hdTimer)
      }
    }

    const loadMd = () => {
      if (cancelled) return
      const delay = inTransition ? 260 : 0
      mdTimer = setTimeout(() => {
        if (cancelled) return
        loadCubemapTier(basePath, 'md', gl, 'high')
          .then((cube) => {
            if (!cancelled) swapTo(cube, true)
            prefetchNeighbors()
            scheduleHd()
          })
          .catch((err) => console.warn('Cubemap md load error:', err))
      }, delay)
    }

    if (cached?.tier === 'preview') {
      loadMd()
    } else {
      loadCubemapTier(basePath, 'preview', gl, 'high')
        .then((cube) => {
          if (!cancelled) {
            swapTo(cube, instant)
            onReady?.()
          }
          loadMd()
        })
        .catch((err) => console.warn('Cubemap load error:', err))
    }

    return () => {
      cancelled = true
      if (mdTimer) clearTimeout(mdTimer)
      if (hdTimer) clearTimeout(hdTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePath, quality, inXr])

  useFrame((_, delta) => {
    if (Math.abs(currentMix.current - targetMix.current) > 0.001) {
      easing.damp(currentMix, 'current', targetMix.current, 0.14, Math.min(delta, 0.05))
      material.uniforms.uMix.value = currentMix.current
      invalidate()
      if (Math.abs(currentMix.current - targetMix.current) <= 0.004 && activeCube.current) {
        bindSlots(activeCube.current, activeCube.current)
        currentMix.current = 0
        targetMix.current = 0
        material.uniforms.uMix.value = 0
      }
    }
  })

  return (
    <mesh name="cubemap-sky" material={material} renderOrder={-100} visible={xrMode !== 'ar'} frustumCulled={false} raycast={NO_RAYCAST}>
      <sphereGeometry args={[200, 32, 24]} />
    </mesh>
  )
}
