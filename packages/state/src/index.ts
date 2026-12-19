import { create, type StateCreator } from 'zustand'
import { devtools, persist, subscribeWithSelector } from 'zustand/middleware'
export { useShallow } from 'zustand/react/shallow'
import type {
  ActiveModal,
  AppMode,
  ProjectManifest,
  QualityTier,
  VirtualSubView,
  XrMode,
  XrPanelId,
} from '@vr/contracts'

export type { ActiveModal, AppMode, ProjectManifest, QualityTier, VirtualSubView, XrMode, XrPanelId }

// Shared transient registries (zero React re-renders across Host & Remotes)
export const compassListeners = new Set<(yawDeg: number) => void>()
export const pickerListeners = new Set<(msg: string) => void>()
export const pinDomRegistry = new Map<string, HTMLElement>()
export const pinRegistryListeners = new Set<() => void>()

export interface CameraLookTarget {
  yaw: number
  pitch: number
  nonce: number
}

export interface A11yAnnouncement {
  message: string
  politeness: 'polite' | 'assertive'
  nonce: number
}

export interface SceneTransition {
  phase: 'in' | 'out'
  label?: string
  yaw?: number
  pitch?: number
  nonce: number
}

export interface SceneTransitionOptions {
  yaw?: number
  pitch?: number
  position?: [number, number, number]
  label?: string
  preload?: () => Promise<unknown>
  onMidpoint: () => void
}

export interface NavigationSlice {
  manifest: ProjectManifest | null
  setManifest: (m: ProjectManifest) => void
  mode: AppMode
  setMode: (mode: AppMode) => void
  realitySceneId: string
  setRealitySceneId: (id: string) => void
  virtualRoomId: VirtualSubView
  setVirtualRoomId: (id: VirtualSubView) => void
  apartmentRoomId: string
  setApartmentRoomId: (id: string) => void
}

export interface ViewerSlice {
  autoRotate: boolean
  toggleAutoRotate: () => void
  setAutoRotate: (v: boolean) => void
  showHotspots: boolean
  toggleHotspots: () => void
  showModel3D: boolean
  toggleModel3D: () => void
  resetCameraNonce: number
  triggerResetCamera: () => void
  cameraLookTarget: CameraLookTarget | null
  lookAt: (yaw: number, pitch: number) => void
  lookAtVec3: (pos: [number, number, number]) => void
  devPickerEnabled: boolean
  toggleDevPicker: () => void
  hoveredUnitId: string | null
  setHoveredUnitId: (id: string | null) => void
  sceneTransition: SceneTransition | null
  triggerSceneTransition: (opts: SceneTransitionOptions) => void
  xrMode: XrMode
  setXrMode: (mode: XrMode) => void
  xrSupported: { vr: boolean; ar: boolean }
  setXrSupported: (s: { vr: boolean; ar: boolean }) => void
  gyroEnabled: boolean
  setGyroEnabled: (v: boolean) => void
  xrPanel: XrPanelId
  setXrPanel: (panel: XrPanelId) => void
  xrDockOpen: boolean
  toggleXrDock: () => void
  xrOriginYaw: number
  setXrOriginYaw: (yaw: number) => void
  buildingExplorerOpen: boolean
  selectedFloorIndex: number | null
  cameraArActive: boolean
  openBuildingExplorer: (opts?: { floor?: number | null; unitCode?: string | null; cameraAr?: boolean; detachUnit?: boolean }) => void
  closeBuildingExplorer: () => void
  setSelectedFloorIndex: (floor: number | null) => void
  setCameraArActive: (active: boolean) => void
  detachUnitOnOpen: boolean
  setDetachUnitOnOpen: (v: boolean) => void
}

export interface SavedUnitEntry {
  floorIndex: number
  unitCode: string
}

export interface ModalSlice {
  activeModal: ActiveModal
  openModal: (modal: ActiveModal) => void
  closeModal: () => void
  preselectedUnitId: string | null
  setPreselectedUnitId: (id: string | null) => void
  preselectedFloorIndex: number | null
  setPreselectedFloorIndex: (floor: number | null) => void
  savedUnits: SavedUnitEntry[]
  toggleSavedUnit: (floorIndex: number, unitCode: string) => void
  clearSavedUnits: () => void
  roomDrawerOpen: boolean
  setRoomDrawerOpen: (v: boolean) => void
  toggleRoomDrawer: () => void
  topNavCollapsed: boolean
  setTopNavCollapsed: (v: boolean) => void
  toggleTopNav: () => void
  bottomDockCollapsed: boolean
  setBottomDockCollapsed: (v: boolean) => void
  toggleBottomDock: () => void
  cinemaMode: boolean
  setCinemaMode: (v: boolean) => void
  toggleCinemaMode: () => void
}

export interface PreferencesSlice {
  isMuted: boolean
  toggleMuted: () => void
  quality: QualityTier
  setQuality: (q: QualityTier) => void
  dpr: number
  setDpr: (dpr: number) => void
}

export interface A11ySlice {
  systemReducedMotion: boolean
  systemHighContrast: boolean
  reducedMotionOverride: boolean | null
  highContrastOverride: boolean | null
  reducedMotion: boolean
  highContrast: boolean
  setSystemA11yPrefs: (prefs: { reducedMotion?: boolean; highContrast?: boolean }) => void
  setReducedMotionOverride: (v: boolean | null) => void
  setHighContrastOverride: (v: boolean | null) => void
  announcement: A11yAnnouncement | null
  announce: (message: string, politeness?: 'polite' | 'assertive') => void
  focusedPinId: string | null
  setFocusedPinId: (id: string | null) => void
  shortcutsOpen: boolean
  setShortcutsOpen: (v: boolean) => void
  toggleShortcuts: () => void
}

export interface SystemSlice {
  appReady: boolean
  setAppReady: (v: boolean) => void
}

export type AppState = NavigationSlice &
  ViewerSlice &
  ModalSlice &
  PreferencesSlice &
  A11ySlice &
  SystemSlice

type SliceCreator<T> = StateCreator<
  AppState,
  [['zustand/devtools', never], ['zustand/subscribeWithSelector', never], ['zustand/persist', unknown]],
  [],
  T
>

const isMobileInitial = () =>
  typeof window !== 'undefined' && (window.innerWidth < 768 || navigator.maxTouchPoints > 1)

const detectInitialQuality = (): QualityTier => {
  if (typeof window === 'undefined') return 'high'
  const mobile = isMobileInitial()
  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8
  if (mobile && (cores <= 4 || mem <= 4)) return 'low'
  if (mobile || cores <= 4 || mem <= 4) return 'medium'
  return 'high'
}

const detectInitialDpr = (quality: QualityTier): number => {
  if (typeof window === 'undefined') return 1.5
  const raw = window.devicePixelRatio || 1
  if (quality === 'low') return 1
  if (quality === 'medium') return Math.min(raw, 1.25)
  return Math.min(raw, 1.5)
}

const matchMediaSafe = (query: string): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false

const RAD2DEG = 180 / Math.PI
let lookNonce = 0
let announceNonce = 0
let transitionNonce = 0
let transitionMidTimer: ReturnType<typeof setTimeout> | null = null
let transitionEndTimer: ReturnType<typeof setTimeout> | null = null
let transitionSafetyTimer: ReturnType<typeof setTimeout> | null = null

const createNavigationSlice: SliceCreator<NavigationSlice> = (set) => ({
  manifest: null,
  setManifest: (manifest) => set({ manifest }, false, 'nav/setManifest'),

  mode: 'reality',
  setMode: (mode) =>
    set(
      (state) => ({
        mode,
        buildingExplorerOpen: state.mode !== mode ? false : state.buildingExplorerOpen,
        // Preserve activeModal when RouteSync re-applies the same mode (e.g. /vi-tri -> / + openModal('map'))
        activeModal: state.mode !== mode ? null : state.activeModal,
        apartmentRoomId:
          mode === 'apartment-1pn' && !state.apartmentRoomId.startsWith('c1-')
            ? 'c1-1'
            : mode === 'apartment-2pn' && !state.apartmentRoomId.startsWith('c2-')
              ? 'c2-1'
              : state.apartmentRoomId,
      }),
      false,
      'nav/setMode'
    ),

  realitySceneId: 'scene-1',
  setRealitySceneId: (realitySceneId) => set({ realitySceneId }, false, 'nav/setRealitySceneId'),

  virtualRoomId: 'tong-quan',
  setVirtualRoomId: (virtualRoomId) => set({ virtualRoomId }, false, 'nav/setVirtualRoomId'),

  apartmentRoomId: 'c1-1',
  setApartmentRoomId: (apartmentRoomId) => set({ apartmentRoomId }, false, 'nav/setApartmentRoomId'),
})

const createViewerSlice: SliceCreator<ViewerSlice> = (set, get) => ({
  autoRotate: false,
  toggleAutoRotate: () => set((s) => ({ autoRotate: !s.autoRotate }), false, 'viewer/toggleAutoRotate'),
  setAutoRotate: (autoRotate) => set({ autoRotate }, false, 'viewer/setAutoRotate'),

  showHotspots: true,
  toggleHotspots: () => set((s) => ({ showHotspots: !s.showHotspots }), false, 'viewer/toggleHotspots'),

  showModel3D: true,
  toggleModel3D: () => set((s) => ({ showModel3D: !s.showModel3D }), false, 'viewer/toggleModel3D'),

  resetCameraNonce: 0,
  triggerResetCamera: () =>
    set((s) => ({ resetCameraNonce: s.resetCameraNonce + 1, cameraLookTarget: null }), false, 'viewer/resetCamera'),

  cameraLookTarget: null,
  lookAt: (yaw, pitch) =>
    set(
      { cameraLookTarget: { yaw, pitch, nonce: ++lookNonce }, autoRotate: false },
      false,
      'viewer/lookAt'
    ),
  lookAtVec3: (pos) => {
    const [x, y, z] = pos
    const len = Math.hypot(x, y, z) || 1
    const ny = Math.max(-1, Math.min(1, y / len))
    const yaw = Math.atan2(x, -z) * RAD2DEG
    const pitch = Math.asin(ny) * RAD2DEG
    set(
      { cameraLookTarget: { yaw, pitch, nonce: ++lookNonce }, autoRotate: false },
      false,
      'viewer/lookAtVec3'
    )
  },

  devPickerEnabled: false,
  toggleDevPicker: () => set((s) => ({ devPickerEnabled: !s.devPickerEnabled }), false, 'viewer/toggleDevPicker'),

  hoveredUnitId: null,
  setHoveredUnitId: (hoveredUnitId) => {
    if (get().hoveredUnitId === hoveredUnitId) return
    set({ hoveredUnitId }, false, 'viewer/setHoveredUnitId')
  },

  sceneTransition: null,
  triggerSceneTransition: ({ yaw, pitch, position, label, preload, onMidpoint }) => {
    if (transitionMidTimer) clearTimeout(transitionMidTimer)
    if (transitionEndTimer) clearTimeout(transitionEndTimer)
    if (transitionSafetyTimer) clearTimeout(transitionSafetyTimer)

    if (get().reducedMotion) {
      set({ sceneTransition: null, autoRotate: false }, false, 'viewer/transitionInstant')
      onMidpoint()
      return
    }

    let targetYaw = yaw
    let targetPitch = pitch
    if (targetYaw === undefined && position) {
      const [x, y, z] = position
      const len = Math.hypot(x, y, z) || 1
      targetYaw = Math.atan2(x, -z) * RAD2DEG
      targetPitch = Math.asin(Math.max(-1, Math.min(1, y / len))) * RAD2DEG
    }

    const nonce = ++transitionNonce
    set(
      {
        autoRotate: false,
        hoveredUnitId: null,
        sceneTransition: { phase: 'in', label, yaw: targetYaw, pitch: targetPitch, nonce },
      },
      false,
      'viewer/transitionIn'
    )

    // Snappy optical glide (125ms min) gated on destination preview decode (capped at 300ms)
    const minDelay = new Promise<void>((resolve) => {
      transitionMidTimer = setTimeout(resolve, 140)
    })
    const readyGate = preload
      ? Promise.race([
          preload().catch(() => {}),
          new Promise<void>((resolve) => setTimeout(resolve, 300)),
        ])
      : Promise.resolve()

    let committed = false
    const commit = () => {
      if (committed || get().sceneTransition?.nonce !== nonce) return
      committed = true
      try {
        onMidpoint()
      } catch (err) {
        console.error('[transition] onMidpoint error:', err)
      }
      set(
        { sceneTransition: { phase: 'out', label, nonce } },
        false,
        'viewer/transitionOut'
      )
      transitionEndTimer = setTimeout(() => {
        if (get().sceneTransition?.nonce === nonce) {
          set({ sceneTransition: null }, false, 'viewer/transitionDone')
        }
      }, 260)
    }

    // Hard failsafe so sceneTransition (and VR comfort fade sphere) can never stay stuck in 'in'
    transitionSafetyTimer = setTimeout(() => {
      if (get().sceneTransition?.nonce === nonce) {
        if (!committed) commit()
        set({ sceneTransition: null }, false, 'viewer/transitionFailsafe')
      }
    }, 1000)

    Promise.all([minDelay, readyGate]).then(() => {
      if (get().sceneTransition?.nonce !== nonce) return
      // Per W3C WebXR spec, window.requestAnimationFrame is suspended during immersive XR sessions;
      // also race with a 100ms timeout in case rAF is throttled on mobile/background tabs.
      if (get().xrMode === 'none' && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(commit)
        setTimeout(commit, 100)
      } else {
        commit()
      }
    })
  },

  xrMode: 'none',
  setXrMode: (xrMode) => {
    if (transitionMidTimer) clearTimeout(transitionMidTimer)
    if (transitionEndTimer) clearTimeout(transitionEndTimer)
    if (transitionSafetyTimer) clearTimeout(transitionSafetyTimer)
    set(
      (s) => ({
        xrMode,
        buildingExplorerOpen: xrMode !== 'none' ? false : s.buildingExplorerOpen,
        cameraArActive: xrMode !== 'none' ? false : s.cameraArActive,
        sceneTransition: null,
        autoRotate: xrMode !== 'none' ? false : s.autoRotate,
        activeModal: xrMode !== 'none' ? null : s.activeModal,
        xrPanel: xrMode === 'none' ? null : s.xrPanel,
        showHotspots: xrMode === 'vr' ? true : s.showHotspots,
        xrOriginYaw: xrMode === 'none' ? 0 : s.xrOriginYaw,
      }),
      false,
      'viewer/setXrMode'
    )
  },

  xrSupported: { vr: false, ar: false },
  setXrSupported: (xrSupported) => set({ xrSupported }, false, 'viewer/setXrSupported'),

  gyroEnabled: false,
  setGyroEnabled: (gyroEnabled) =>
    set((s) => ({ gyroEnabled, autoRotate: gyroEnabled ? false : s.autoRotate }), false, 'viewer/setGyroEnabled'),

  xrPanel: null,
  setXrPanel: (xrPanel) => set({ xrPanel }, false, 'viewer/setXrPanel'),

  xrDockOpen: true,
  toggleXrDock: () => set((s) => ({ xrDockOpen: !s.xrDockOpen }), false, 'viewer/toggleXrDock'),

  xrOriginYaw: 0,
  setXrOriginYaw: (xrOriginYaw) => set({ xrOriginYaw }, false, 'viewer/setXrOriginYaw'),

  buildingExplorerOpen: false,
  selectedFloorIndex: null,
  cameraArActive: false,
  detachUnitOnOpen: false,
  openBuildingExplorer: (opts) =>
    set(
      (s) => ({
        buildingExplorerOpen: true,
        activeModal: null,
        shortcutsOpen: false,
        autoRotate: false,
        selectedFloorIndex: opts?.floor !== undefined ? opts.floor : s.selectedFloorIndex,
        preselectedUnitId: opts?.unitCode !== undefined ? opts.unitCode : s.preselectedUnitId,
        cameraArActive: opts?.cameraAr !== undefined ? opts.cameraAr : s.cameraArActive,
        detachUnitOnOpen: opts?.detachUnit ?? false,
      }),
      false,
      'viewer/openBuildingExplorer'
    ),
  closeBuildingExplorer: () =>
    set({ buildingExplorerOpen: false, cameraArActive: false, detachUnitOnOpen: false }, false, 'viewer/closeBuildingExplorer'),
  setSelectedFloorIndex: (selectedFloorIndex) =>
    set({ selectedFloorIndex }, false, 'viewer/setSelectedFloorIndex'),
  setCameraArActive: (cameraArActive) =>
    set({ cameraArActive }, false, 'viewer/setCameraArActive'),
  setDetachUnitOnOpen: (detachUnitOnOpen) =>
    set({ detachUnitOnOpen }, false, 'viewer/setDetachUnitOnOpen'),
})

const createModalSlice: SliceCreator<ModalSlice> = (set) => ({
  activeModal: null,
  openModal: (activeModal) =>
    set({ activeModal, shortcutsOpen: false, buildingExplorerOpen: false, cameraArActive: false }, false, 'modal/open'),
  closeModal: () =>
    set(
      { activeModal: null, preselectedUnitId: null, preselectedFloorIndex: null },
      false,
      'modal/close'
    ),

  preselectedUnitId: null,
  setPreselectedUnitId: (preselectedUnitId) => set({ preselectedUnitId }, false, 'modal/setPreselectedUnit'),
  preselectedFloorIndex: null,
  setPreselectedFloorIndex: (preselectedFloorIndex) =>
    set({ preselectedFloorIndex }, false, 'modal/setPreselectedFloor'),
  savedUnits: [],
  toggleSavedUnit: (floorIndex, unitCode) =>
    set(
      (s) => {
        const exists = s.savedUnits.some((u) => u.floorIndex === floorIndex && u.unitCode === unitCode)
        if (exists) {
          return {
            savedUnits: s.savedUnits.filter((u) => !(u.floorIndex === floorIndex && u.unitCode === unitCode)),
          }
        }
        // Keep up to 6 saved units (most recent first or capped cleanly)
        const next = [...s.savedUnits, { floorIndex, unitCode }].slice(-6)
        return { savedUnits: next }
      },
      false,
      'modal/toggleSavedUnit'
    ),
  clearSavedUnits: () => set({ savedUnits: [] }, false, 'modal/clearSavedUnits'),

  roomDrawerOpen: !isMobileInitial(),
  setRoomDrawerOpen: (roomDrawerOpen) => set({ roomDrawerOpen }, false, 'modal/setRoomDrawerOpen'),
  toggleRoomDrawer: () => set((s) => ({ roomDrawerOpen: !s.roomDrawerOpen }), false, 'modal/toggleRoomDrawer'),

  topNavCollapsed: false,
  setTopNavCollapsed: (topNavCollapsed) => set({ topNavCollapsed }, false, 'modal/setTopNavCollapsed'),
  toggleTopNav: () => set((s) => ({ topNavCollapsed: !s.topNavCollapsed }), false, 'modal/toggleTopNav'),

  bottomDockCollapsed: false,
  setBottomDockCollapsed: (bottomDockCollapsed) => set({ bottomDockCollapsed }, false, 'modal/setBottomDockCollapsed'),
  toggleBottomDock: () => set((s) => ({ bottomDockCollapsed: !s.bottomDockCollapsed }), false, 'modal/toggleBottomDock'),

  cinemaMode: false,
  setCinemaMode: (cinemaMode) =>
    set(
      (s) => ({
        cinemaMode,
        topNavCollapsed: cinemaMode,
        bottomDockCollapsed: cinemaMode,
        showHotspots: cinemaMode ? false : s.showHotspots || true,
      }),
      false,
      'modal/setCinemaMode'
    ),
  toggleCinemaMode: () =>
    set(
      (s) => {
        const next = !s.cinemaMode
        return {
          cinemaMode: next,
          topNavCollapsed: next,
          bottomDockCollapsed: next,
          showHotspots: !next,
        }
      },
      false,
      'modal/toggleCinemaMode'
    ),
})

const initialQuality = detectInitialQuality()

const createPreferencesSlice: SliceCreator<PreferencesSlice> = (set) => ({
  // Always start muted so browsers never trigger blocked-autoplay errors on load
  isMuted: true,
  toggleMuted: () => set((s) => ({ isMuted: !s.isMuted }), false, 'prefs/toggleMuted'),

  quality: initialQuality,
  setQuality: (quality) => set({ quality }, false, 'prefs/setQuality'),

  dpr: detectInitialDpr(initialQuality),
  setDpr: (dpr) => set({ dpr }, false, 'prefs/setDpr'),
})

const initReducedMotion = matchMediaSafe('(prefers-reduced-motion: reduce)')
const initHighContrast = matchMediaSafe('(prefers-contrast: more)')

const createA11ySlice: SliceCreator<A11ySlice> = (set) => ({
  systemReducedMotion: initReducedMotion,
  systemHighContrast: initHighContrast,
  reducedMotionOverride: null,
  highContrastOverride: null,
  reducedMotion: initReducedMotion,
  highContrast: initHighContrast,

  setSystemA11yPrefs: (prefs) =>
    set(
      (s) => {
        const systemReducedMotion = prefs.reducedMotion ?? s.systemReducedMotion
        const systemHighContrast = prefs.highContrast ?? s.systemHighContrast
        return {
          systemReducedMotion,
          systemHighContrast,
          reducedMotion: s.reducedMotionOverride ?? systemReducedMotion,
          highContrast: s.highContrastOverride ?? systemHighContrast,
        }
      },
      false,
      'a11y/setSystemPrefs'
    ),

  setReducedMotionOverride: (reducedMotionOverride) =>
    set(
      (s) => {
        const reducedMotion = reducedMotionOverride ?? s.systemReducedMotion
        return {
          reducedMotionOverride,
          reducedMotion,
          autoRotate: reducedMotion ? false : s.autoRotate,
        }
      },
      false,
      'a11y/setReducedMotionOverride'
    ),

  setHighContrastOverride: (highContrastOverride) =>
    set(
      (s) => ({
        highContrastOverride,
        highContrast: highContrastOverride ?? s.systemHighContrast,
      }),
      false,
      'a11y/setHighContrastOverride'
    ),

  announcement: null,
  announce: (message, politeness = 'polite') =>
    set({ announcement: { message, politeness, nonce: ++announceNonce } }, false, 'a11y/announce'),

  focusedPinId: null,
  setFocusedPinId: (focusedPinId) => set({ focusedPinId }, false, 'a11y/setFocusedPinId'),

  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }, false, 'a11y/setShortcutsOpen'),
  toggleShortcuts: () => set((s) => ({ shortcutsOpen: !s.shortcutsOpen }), false, 'a11y/toggleShortcuts'),
})

const createSystemSlice: SliceCreator<SystemSlice> = (set) => ({
  appReady: false,
  setAppReady: (appReady) => set({ appReady }, false, 'system/setAppReady'),
})

const IS_DEV =
  typeof process !== 'undefined' && typeof process.env !== 'undefined' && process.env.NODE_ENV !== 'production'

export const useAppStore = create<AppState>()(
  devtools(
    subscribeWithSelector(
      persist(
        (...args) => ({
          ...createNavigationSlice(...args),
          ...createViewerSlice(...args),
          ...createModalSlice(...args),
          ...createPreferencesSlice(...args),
          ...createA11ySlice(...args),
          ...createSystemSlice(...args),
        }),
        {
          name: 'fenica-vr-prefs-v1',
          version: 1,
          partialize: (state) => ({
            showHotspots: state.showHotspots,
            showModel3D: state.showModel3D,
            reducedMotionOverride: state.reducedMotionOverride,
            highContrastOverride: state.highContrastOverride,
            savedUnits: state.savedUnits,
          }),
          merge: (persisted, current) => {
            const p = (persisted as Partial<AppState> | undefined) ?? {}
            const reducedMotionOverride =
              typeof p.reducedMotionOverride === 'boolean' || p.reducedMotionOverride === null
                ? p.reducedMotionOverride
                : current.reducedMotionOverride
            const highContrastOverride =
              typeof p.highContrastOverride === 'boolean' || p.highContrastOverride === null
                ? p.highContrastOverride
                : current.highContrastOverride
            return {
              ...current,
              showHotspots: typeof p.showHotspots === 'boolean' ? p.showHotspots : current.showHotspots,
              showModel3D: typeof p.showModel3D === 'boolean' ? p.showModel3D : current.showModel3D,
              savedUnits: Array.isArray(p.savedUnits)
                ? p.savedUnits.filter(
                    (u): u is SavedUnitEntry =>
                      Boolean(u) && typeof u.floorIndex === 'number' && typeof u.unitCode === 'string'
                  )
                : current.savedUnits,
              reducedMotionOverride,
              highContrastOverride,
              reducedMotion: reducedMotionOverride ?? current.systemReducedMotion,
              highContrast: highContrastOverride ?? current.systemHighContrast,
            }
          },
        }
      )
    ),
    { name: 'FenicaVRStore', enabled: IS_DEV }
  )
)
