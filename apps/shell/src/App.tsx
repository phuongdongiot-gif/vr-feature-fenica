import { Component, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Canvas, useThree } from '@react-three/fiber'
import { AdaptiveDpr, AdaptiveEvents, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { CameraRig, clearAllPanoCaches, getOrCreateXrStore } from '@vr/engine-3d'
import type { XRStore } from '@react-three/xr'
import { pickerListeners, useAppStore, useShallow } from '@vr/state'
import { RemoteErrorFallback, SkipLinks } from '@vr/ui-kit'
import type { VrModeModule } from '@vr/contracts'
import { fetchRemoteModule, fetchVrModeModule, initProjectRegistry, prefetchCatalog } from './registry'
import { TopBar } from './components/TopBar'
import { BottomDock } from './components/BottomDock'
import { CompassTicker } from './components/CompassTicker'
import { AudioController } from './components/AudioController'
import { A11yController } from './components/A11yController'
import { SceneTransitionOverlay } from './components/SceneTransitionOverlay'
import { TouchFeedbackLayer } from './components/TouchFeedbackLayer'
import { DragHint } from './components/DragHint'

class RemoteBoundary extends Component<
  { name: string; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(err: unknown) {
    console.error(`[RemoteBoundary:${this.props.name}]`, err)
  }
  render() {
    if (this.state.hasError) {
      return (
        <RemoteErrorFallback
          name={this.props.name}
          onRetry={() => this.setState({ hasError: false })}
        />
      )
    }
    return this.props.children
  }
}

function CanvasResume({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (active) invalidate()
  }, [active, invalidate])
  return null
}

function CameraArBackdrop({ onFail }: { onFail: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    let active = true
    let stream: MediaStream | null = null
    const notifyFail = (msg: string) => {
      if (!active) return
      pickerListeners.forEach((fn) => fn(msg))
      onFail()
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      notifyFail('Trình duyệt chưa hỗ trợ Camera AR (cần mở qua HTTPS trên điện thoại).')
      return
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((media) => {
        if (!active) {
          media.getTracks().forEach((t) => t.stop())
          return
        }
        stream = media
        const video = videoRef.current
        if (video) {
          video.srcObject = media
          void video.play().catch(() => {})
        }
      })
      .catch(() => {
        notifyFail('Không thể bật camera sau. Hãy cấp quyền Camera trong trình duyệt để dùng chế độ AR.')
      })

    return () => {
      active = false
      if (stream) {
        stream.getTracks().forEach((t) => t.stop())
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
    }
  }, [onFail])

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      aria-label="Nền camera thực tế chế độ AR"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover"
    />
  )
}

function PickerToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const fn = (m: string) => {
      setMsg(m)
      clearTimeout(timer)
      timer = setTimeout(() => setMsg(null), 2600)
    }
    pickerListeners.add(fn)
    return () => {
      pickerListeners.delete(fn)
      clearTimeout(timer)
    }
  }, [])
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed top-20 left-1/2 z-[120] -translate-x-1/2 rounded-full border border-emerald-400/60 bg-navy-950/90 px-4 py-1.5 font-mono text-xs text-emerald-300 shadow-xl backdrop-blur-md">
      {msg}
    </div>
  )
}

function RouteSync() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { setMode, openModal, setApartmentRoomId } = useAppStore(
    useShallow((s) => ({
      setMode: s.setMode,
      openModal: s.openModal,
      setApartmentRoomId: s.setApartmentRoomId,
    }))
  )

  // Allow lazy remote modules (FloorPlanModal, BuildingExplorer) to trigger client-side route changes
  // without coupling to react-router-dom directly.
  useEffect(() => {
    const onNav = (e: Event) => {
      const path = (e as CustomEvent<string>).detail
      if (typeof path === 'string' && path.startsWith('/')) {
        navigate(path)
      }
    }
    window.addEventListener('fenica:navigate', onNav)
    return () => window.removeEventListener('fenica:navigate', onNav)
  }, [navigate])

  useEffect(() => {
    const params = new URLSearchParams(search)
    const startScene = params.get('room') || params.get('startscene')?.replace(/^scene_/, '')

    if (pathname === '/vr-360.html' || pathname === '/index.html') {
      navigate('/', { replace: true })
      return
    }
    if (pathname === '/vr-360-virtual.html') {
      navigate('/3d', { replace: true })
      return
    }
    if (pathname === '/vr-can-ho.html') {
      const target = startScene?.startsWith('c2-') ? '/can-ho/2pn' : '/can-ho/1pn'
      navigate(startScene ? `${target}?room=${startScene}` : target, { replace: true })
      return
    }
    if (pathname === '/so-do-vi-tri-du-an-fenica.html' || pathname.startsWith('/vi-tri')) {
      navigate('/', { replace: true })
      setMode('reality')
      openModal('map')
      return
    }
    if (pathname.startsWith('/tai-lieu-phap-ly')) {
      navigate('/', { replace: true })
      setMode('reality')
      openModal('legal')
      return
    }

    if (pathname.startsWith('/3d')) {
      setMode('virtual')
    } else if (pathname.startsWith('/can-ho/2pn')) {
      setMode('apartment-2pn')
      if (startScene) setApartmentRoomId(startScene)
    } else if (pathname.startsWith('/can-ho')) {
      setMode('apartment-1pn')
      if (startScene) setApartmentRoomId(startScene)
    } else {
      setMode('reality')
    }
  }, [pathname, search, navigate, setMode, openModal, setApartmentRoomId])

  return null
}

function AppShell() {
  const {
    mode,
    activeModal,
    appReady,
    dpr,
    xrMode,
    buildingExplorerOpen,
    cameraArActive,
    setDpr,
    setQuality,
    setManifest,
    setAppReady,
    setXrSupported,
    setCameraArActive,
  } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      activeModal: s.activeModal,
      appReady: s.appReady,
      dpr: s.dpr,
      xrMode: s.xrMode,
      buildingExplorerOpen: s.buildingExplorerOpen,
      cameraArActive: s.cameraArActive,
      setDpr: s.setDpr,
      setQuality: s.setQuality,
      setManifest: s.setManifest,
      setAppReady: s.setAppReady,
      setXrSupported: s.setXrSupported,
      setCameraArActive: s.setCameraArActive,
    }))
  )
  const inXr = xrMode !== 'none'

  const [xrBundle, setXrBundle] = useState<{
    store: XRStore
    Host: ComponentType<{ store: XRStore; children: ReactNode }>
  } | null>(null)
  const [XrLayerComp, setXrLayerComp] = useState<ComponentType | null>(null)
  const [ExplorerMod, setExplorerMod] = useState<(VrModeModule & { __offline?: boolean }) | null>(null)

  const [vrModule, setVrModule] = useState<(VrModeModule & { __offline?: boolean }) | null>(null)
  const [vrRetry, setVrRetry] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  const [sceneResetKey, setSceneResetKey] = useState(0)

  const [LocationPage, setLocationPage] = useState<{ comp: ComponentType | null; offline: boolean }>({
    comp: null,
    offline: false,
  })
  const [locRetry, setLocRetry] = useState(0)

  const [CatalogHost, setCatalogHost] = useState<{ comp: ComponentType | null; offline: boolean }>({
    comp: null,
    offline: false,
  })

  // 1. Initialize dynamic MF 2.0 runtime registry from project manifest via TanStack Query
  const projectSlug =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('project') || 'fenica' : 'fenica'
  const { data: loadedManifest, isSuccess: registryReady } = useQuery({
    queryKey: ['project-manifest', projectSlug],
    queryFn: ({ signal }) => initProjectRegistry(projectSlug, signal),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  })

  useEffect(() => {
    if (loadedManifest) setManifest(loadedManifest)
  }, [loadedManifest, setManifest])

  // Probe WebXR capability once on mount; ONLY download @react-three/xr if the device supports VR or AR
  useEffect(() => {
    const xr = typeof navigator !== 'undefined' ? (navigator as Navigator & { xr?: XRSystem }).xr : undefined
    if (!xr || typeof xr.isSessionSupported !== 'function') return
    let cancelled = false
    Promise.all([
      xr.isSessionSupported('immersive-vr').catch(() => false),
      xr.isSessionSupported('immersive-ar').catch(() => false),
    ]).then(([vr, ar]) => {
      if (cancelled) return
      setXrSupported({ vr, ar })
      if (vr || ar) {
        Promise.all([getOrCreateXrStore(), import('@vr/engine-3d/xr')])
          .then(([store, mod]) => {
            if (!cancelled) setXrBundle({ store, Host: mod.XrCanvasHost })
          })
          .catch(() => {})
      }
    })
    return () => {
      cancelled = true
    }
  }, [setXrSupported])

  const handleEnterXr = useCallback(
    (target: 'vr' | 'ar') => {
      if (!xrBundle) return
      const promise = target === 'ar' ? xrBundle.store.enterAR() : xrBundle.store.enterVR()
      promise.catch((err) => {
        console.warn(`[XR] enter ${target} failed:`, err)
        pickerListeners.forEach((fn) => fn(`Không thể mở chế độ ${target.toUpperCase()} trên thiết bị này`))
      })
    },
    [xrBundle]
  )

  // Allow remote modules (e.g. BuildingExplorer) to enter WebXR AR/VR directly
  useEffect(() => {
    const onEnter = (e: Event) => {
      const target = (e as CustomEvent<'vr' | 'ar'>).detail
      if (target === 'ar' || target === 'vr') handleEnterXr(target)
    }
    window.addEventListener('fenica:enter-xr', onEnter)
    return () => window.removeEventListener('fenica:enter-xr', onEnter)
  }, [handleEnterXr])

  const handleCameraArFail = useCallback(() => {
    setCameraArActive(false)
  }, [setCameraArActive])

  // Preload 3D Spatial XR UI layer as soon as XR hardware is detected so entering VR shows hotspots immediately
  useEffect(() => {
    if (!registryReady || (!inXr && !xrBundle) || XrLayerComp) return
    let cancelled = false
    fetchRemoteModule<{ default?: ComponentType }>('remote_vr/XrLayer').then((mod) => {
      if (!cancelled && mod.default) setXrLayerComp(() => mod.default!)
    })
    return () => {
      cancelled = true
    }
  }, [registryReady, inXr, xrBundle, XrLayerComp])

  // Once inside VR, warm-cache all 3 VR mode modules (Reality / Virtual / Apartment) for instant switching
  useEffect(() => {
    if (!registryReady || xrMode !== 'vr') return
    void fetchVrModeModule('Reality')
    void fetchVrModeModule('Virtual')
    void fetchVrModeModule('Apartment')
  }, [registryReady, xrMode])

  // 2. Dynamically load active VR 3D remote module ({ Scene, Overlay })
  useEffect(() => {
    if (!registryReady || mode === 'location') return
    let cancelled = false
    const subpath = mode === 'reality' ? 'Reality' : mode === 'virtual' ? 'Virtual' : 'Apartment'
    fetchVrModeModule(subpath, vrRetry > 0).then((mod) => {
      if (cancelled) return
      setVrModule(mod)
      if (mod.__offline) setAppReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [registryReady, mode, vrRetry, setAppReady])

  // 3. Dynamically load remote-location only when visiting /vi-tri
  useEffect(() => {
    if (!registryReady || mode !== 'location') return
    let cancelled = false
    fetchRemoteModule<{ default?: ComponentType }>('remote_location/Page', locRetry > 0).then((mod) => {
      if (cancelled) return
      setLocationPage({ comp: mod.default || null, offline: !!mod.__offline })
    })
    return () => {
      cancelled = true
    }
  }, [registryReady, mode, locRetry])

  // Safety fallback so deferred background assets (3D model, modal warmup) still mount if a panorama stalls
  useEffect(() => {
    if (appReady) return
    const timer = window.setTimeout(() => setAppReady(true), 2500)
    return () => window.clearTimeout(timer)
  }, [appReady, setAppReady])

  // 4. Warm-load tiny ModalHost shell quietly during idle time after initial panorama is ready
  useEffect(() => {
    if (!registryReady || !appReady || CatalogHost.comp) return
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => prefetchCatalog(), { timeout: 2000 })
      } else {
        prefetchCatalog()
      }
    }, 3500)
    return () => window.clearTimeout(timer)
  }, [registryReady, appReady, CatalogHost.comp])

  // 5. Dynamically mount remote-catalog when user opens any modal
  useEffect(() => {
    if (!registryReady || activeModal === null || CatalogHost.comp) return
    let cancelled = false
    fetchRemoteModule<{ default?: ComponentType }>('remote_catalog/ModalHost').then((mod) => {
      if (cancelled) return
      setCatalogHost({ comp: mod.default || null, offline: !!mod.__offline })
    })
    return () => {
      cancelled = true
    }
  }, [registryReady, activeModal, CatalogHost.comp])

  // 5b. Lazy-load 3D Building Floor-Cut Explorer only when opened
  useEffect(() => {
    if (!registryReady || !buildingExplorerOpen || ExplorerMod) return
    let cancelled = false
    fetchRemoteModule<VrModeModule>('remote_vr/BuildingExplorer').then((mod) => {
      if (!cancelled) setExplorerMod(mod)
    })
    return () => {
      cancelled = true
    }
  }, [registryReady, buildingExplorerOpen, ExplorerMod])

  const ActiveScene = vrModule && !vrModule.__offline ? vrModule.Scene : null
  const ActiveOverlay = vrModule && !vrModule.__offline ? vrModule.Overlay : null
  const ActiveExplorerScene = ExplorerMod && !ExplorerMod.__offline ? ExplorerMod.Scene : null
  const ActiveExplorerOverlay = ExplorerMod && !ExplorerMod.__offline ? ExplorerMod.Overlay : null
  const ActiveLocation = LocationPage.comp
  const ActiveCatalog = CatalogHost.comp
  const showCameraBackdrop = cameraArActive && buildingExplorerOpen && !inXr

  const canvasSceneContent =
    buildingExplorerOpen && !inXr ? (
      ActiveExplorerScene ? (
        <Suspense fallback={null}>
          <ActiveExplorerScene />
        </Suspense>
      ) : null
    ) : (
      <>
        {mode !== 'location' && ActiveScene && (
          <Suspense fallback={null}>
            <ActiveScene key={sceneResetKey} />
          </Suspense>
        )}
        {inXr && XrLayerComp && (
          <Suspense fallback={null}>
            <XrLayerComp />
          </Suspense>
        )}
      </>
    )

  return (
    <div className="relative h-full w-full overflow-hidden bg-navy-900">
      <SkipLinks />
      <RouteSync />
      {showCameraBackdrop && <CameraArBackdrop onFail={handleCameraArFail} />}

      {/* 1 Persistent WebGL Canvas owned by Host Shell */}
      <main
        id="vr-viewport"
        role="application"
        aria-roledescription="Trình xem thực tế ảo 360 độ"
        aria-label="Không gian 360 độ thực tế Fenica — Toàn cảnh. Dùng chuột hoặc phím mũi tên, WASD để xoay, cộng trừ để phóng to thu nhỏ, nhấn dấu hỏi để xem phím tắt."
        tabIndex={0}
        className={`fixed inset-0 ${showCameraBackdrop ? 'z-[1]' : 'z-0'} transition-opacity duration-300 ${
          mode === 'location' && !buildingExplorerOpen
            ? 'pointer-events-none opacity-0'
            : 'opacity-100 cursor-grab active:cursor-grabbing'
        }`}
      >
        <RemoteBoundary name="WebGL 3D">
          <Canvas
            frameloop={inXr ? 'always' : activeModal !== null ? 'never' : 'demand'}
            dpr={[1, dpr]}
            camera={{ position: [0, 0, 0.1], fov: 74, near: 0.1, far: 1500 }}
            gl={{
              alpha: true,
              powerPreference: 'high-performance',
              antialias: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.0,
            }}
            onCreated={({ gl, invalidate }) => {
              const canvas = gl.domElement
              canvas.addEventListener(
                'webglcontextlost',
                (e) => {
                  e.preventDefault()
                  clearAllPanoCaches()
                  setContextLost(true)
                },
                false
              )
              canvas.addEventListener(
                'webglcontextrestored',
                () => {
                  clearAllPanoCaches()
                  setContextLost(false)
                  setSceneResetKey((k) => k + 1)
                  invalidate()
                },
                false
              )
            }}
          >
            <PerformanceMonitor
              flipflops={3}
              onFallback={() => {
                setDpr(1)
                setQuality('low')
              }}
              onDecline={() => {
                setDpr(1)
                setQuality('medium')
              }}
              onIncline={() => {
                setDpr(Math.min(window.devicePixelRatio || 1.25, 1.5))
                setQuality('high')
              }}
            />
            <AdaptiveDpr pixelated />
            <AdaptiveEvents />
            <CanvasResume active={activeModal === null && !inXr} />
            {!buildingExplorerOpen && <CameraRig />}
            {xrBundle ? <xrBundle.Host store={xrBundle.store}>{canvasSceneContent}</xrBundle.Host> : canvasSceneContent}
          </Canvas>
        </RemoteBoundary>
      </main>

      {/* WebGL context-loss recovery veil (prevents permanent black screen on mobile/iGPU VRAM pressure) */}
      {contextLost && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-navy-950/92 px-6 text-center backdrop-blur-md"
        >
          <div className="glass-surface-gold flex max-w-sm flex-col items-center gap-3 rounded-3xl px-6 py-5">
            <p className="text-sm font-bold text-gold-300">Đang khôi phục đồ họa 3D...</p>
            <p className="text-xs text-slate-300">
              Bộ nhớ đồ họa tạm thời đầy khi chuyển nhiều góc nhìn. Nếu sau vài giây chưa tự khôi phục, hãy bấm tải lại.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="glass-pill-active cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      )}

      {/* Offline fallback if remote-vr is unreachable */}
      {mode !== 'location' && vrModule?.__offline && (
        <RemoteErrorFallback name="không gian VR 3D (remote_vr)" onRetry={() => setVrRetry((n) => n + 1)} />
      )}

      {/* 3D Building Floor-Cut Explorer Overlay */}
      {!inXr && buildingExplorerOpen && ActiveExplorerOverlay && (
        <RemoteBoundary name="Mô hình 3D cắt tầng">
          <Suspense fallback={null}>
            <ActiveExplorerOverlay />
          </Suspense>
        </RemoteBoundary>
      )}

      {/* Remote 2D Overlay slot for active VR mode (hidden inside stereo XR sessions or 3D explorer) */}
      {!inXr && !buildingExplorerOpen && mode !== 'location' && ActiveOverlay && (
        <RemoteBoundary name="VR Overlay">
          <Suspense fallback={null}>
            <ActiveOverlay />
          </Suspense>
        </RemoteBoundary>
      )}

      {/* Remote Location Map page */}
      {!buildingExplorerOpen &&
        mode === 'location' &&
        (LocationPage.offline ? (
          <RemoteErrorFallback name="sơ đồ vị trí (remote_location)" onRetry={() => setLocRetry((n) => n + 1)} />
        ) : (
          ActiveLocation && (
            <RemoteBoundary name="Sơ đồ vị trí">
              <Suspense fallback={null}>
                <ActiveLocation />
              </Suspense>
            </RemoteBoundary>
          )
        ))}

      {/* Host Chrome (hidden inside stereo XR sessions or 3D explorer) */}
      <TopBar onEnterXr={handleEnterXr} />
      {!inXr && !buildingExplorerOpen && <CompassTicker />}
      {!inXr && !buildingExplorerOpen && <BottomDock />}

      {/* Remote Catalog ModalHost (lazy-loaded on first modal open) */}
      {activeModal !== null &&
        (CatalogHost.offline ? (
          <RemoteErrorFallback
            name="danh mục thông tin (remote_catalog)"
            onRetry={() => setCatalogHost({ comp: null, offline: false })}
          />
        ) : (
          ActiveCatalog && (
            <RemoteBoundary name="Danh mục thông tin">
              <Suspense fallback={null}>
                <ActiveCatalog />
              </Suspense>
            </RemoteBoundary>
          )
        ))}

      <AudioController />
      <A11yController />
      <TouchFeedbackLayer />
      <DragHint />
      <SceneTransitionOverlay />
      <PickerToast />
    </div>
  )
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

// Start manifest + MF 2.0 remote registration immediately in parallel with React's initial render
if (typeof window !== 'undefined') {
  const initialSlug = new URLSearchParams(window.location.search).get('project') || 'fenica'
  void queryClient.prefetchQuery({
    queryKey: ['project-manifest', initialSlug],
    queryFn: ({ signal }) => initProjectRegistry(initialSlug, signal),
    staleTime: Infinity,
  })
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<AppShell />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
