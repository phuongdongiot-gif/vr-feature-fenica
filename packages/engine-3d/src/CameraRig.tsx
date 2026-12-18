import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  CameraControls,
  KeyboardControls,
  useKeyboardControls,
  type KeyboardControlsEntry,
} from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import { useAppStore, useShallow, compassListeners } from '@vr/state'
import { ROOM_BY_ID } from '@vr/data-fenica'

export type VrControlKey = 'lookLeft' | 'lookRight' | 'lookUp' | 'lookDown' | 'zoomIn' | 'zoomOut'

export const VR_KEYBOARD_MAP: KeyboardControlsEntry<VrControlKey>[] = [
  { name: 'lookLeft', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'lookRight', keys: ['ArrowRight', 'KeyD'] },
  { name: 'lookUp', keys: ['ArrowUp', 'KeyW'] },
  { name: 'lookDown', keys: ['ArrowDown', 'KeyS'] },
  { name: 'zoomIn', keys: ['Equal', 'NumpadAdd'] },
  { name: 'zoomOut', keys: ['Minus', 'NumpadSubtract'] },
]

const MIN_FOV = 36
const MAX_FOV = 104
const KEY_ROTATE_SPEED = 1.05
const KEY_ZOOM_SPEED = 42

function computeBaseFov(mode: string, aspect: number): number {
  const landscape = mode === 'reality' ? 74 : 70
  if (aspect >= 0.85 || aspect <= 0) return landscape
  // Widen vertical FOV on portrait phones so horizontal FOV stays comfortable (~53–56° instead of ~36°)
  const targetH = THREE.MathUtils.degToRad(mode === 'reality' ? 56 : 53)
  const neededV = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(targetH * 0.5) / aspect))
  return THREE.MathUtils.clamp(neededV, landscape, 98)
}

function isTypingElement(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return (el as HTMLElement).isContentEditable
}

function CameraRigInner() {
  const controlsRef = useRef<CameraControls>(null)
  const { camera, gl, size, invalidate } = useThree()
  const isPortrait = size.width < size.height
  const { resetNonce, mode, virtualRoomId, apartmentRoomId, reducedMotion, xrMode, gyroEnabled } = useAppStore(
    useShallow((s) => ({
      resetNonce: s.resetCameraNonce,
      mode: s.mode,
      virtualRoomId: s.virtualRoomId,
      apartmentRoomId: s.apartmentRoomId,
      reducedMotion: s.reducedMotion,
      xrMode: s.xrMode,
      gyroEnabled: s.gyroEnabled,
    }))
  )
  const inXr = xrMode !== 'none'
  const [subKeys, getKeys] = useKeyboardControls<VrControlKey>()
  const targetFov = useRef(72)
  const fovState = useRef({ value: 72 })
  const lastYaw = useRef(0)
  const gyroTarget = useRef<{ az: number; pol: number } | null>(null)

  // Center camera inside panorama sphere BEFORE browser paint (prevents 1-frame flash at old room's angle)
  useLayoutEffect(() => {
    const ctrl = controlsRef.current
    if (!ctrl) return
    const activeRoom =
      mode === 'virtual'
        ? ROOM_BY_ID[virtualRoomId]
        : mode.startsWith('apartment')
          ? ROOM_BY_ID[apartmentRoomId]
          : null
    const yawRad = THREE.MathUtils.degToRad(-(activeRoom?.initialYaw ?? 0))
    // CameraControls orbits target (0,0,0) from radius 0.1, so polar < 90° places camera higher and looks DOWN
    const pitchRad = THREE.MathUtils.degToRad(90 + (activeRoom?.initialPitch ?? 0))
    ctrl.normalizeRotations()
    ctrl.setLookAt(0, 0, 0.1, 0, 0, 0, false)
    ctrl.rotateTo(yawRad, pitchRad, false)
    // Flush damping/inertia immediately so camera.quaternion matches on frame 0
    ctrl.update(0)
    const aspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : window.innerWidth / Math.max(1, window.innerHeight)
    const nextFov = computeBaseFov(mode, aspect)
    targetFov.current = nextFov
    const inTransition = Boolean(useAppStore.getState().sceneTransition)
    if (!inTransition) {
      fovState.current.value = nextFov
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = nextFov
        camera.updateProjectionMatrix()
      }
    }
    invalidate()
  }, [resetNonce, mode, virtualRoomId, apartmentRoomId, inXr, camera, invalidate])

  // Adapt default FOV smoothly when rotating a phone between portrait and landscape (without resetting look angle)
  useEffect(() => {
    if (inXr || !(camera instanceof THREE.PerspectiveCamera)) return
    if (useAppStore.getState().sceneTransition) return
    targetFov.current = computeBaseFov(mode, camera.aspect)
    invalidate()
  }, [isPortrait, inXr, mode, camera, invalidate])

  // Silky optical glide transition when jumping between scenes/rooms (no aborted sideways swing or FOV hard-pop)
  useEffect(() => {
    return useAppStore.subscribe(
      (s) => s.sceneTransition,
      (tr) => {
        const ctrl = controlsRef.current
        if (!tr || !ctrl || useAppStore.getState().xrMode !== 'none') return
        const aspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1
        const baseFov = computeBaseFov(useAppStore.getState().mode, aspect)
        if (tr.phase === 'in') {
          targetFov.current = Math.max(52, baseFov - 5)
          invalidate()
        } else if (tr.phase === 'out') {
          // Ease smoothly back from the current slightly-zoomed FOV to baseFov (no jarring +13° snap)
          targetFov.current = baseFov
          invalidate()
        }
      }
    )
  }, [camera, invalidate])

  // Transient subscription for keyboard-focus hotspot camera aiming (zero re-renders)
  useEffect(() => {
    return useAppStore.subscribe(
      (s) => s.cameraLookTarget,
      (target) => {
        const ctrl = controlsRef.current
        if (!target || !ctrl) return
        const yawRad = THREE.MathUtils.degToRad(-target.yaw)
        const pitchRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(90 + target.pitch, 16, 164))
        ctrl.rotateTo(yawRad, pitchRad, !useAppStore.getState().reducedMotion)
        invalidate()
      }
    )
  }, [invalidate])

  // Wake demand-mode frameloop when autoRotate turns on
  useEffect(() => {
    return useAppStore.subscribe(
      (s) => s.autoRotate,
      (on) => {
        if (on) invalidate()
      }
    )
  }, [invalidate])

  // Wake demand-mode frameloop whenever a movement/zoom key is pressed
  useEffect(() => {
    return subKeys(
      (state) =>
        state.lookLeft || state.lookRight || state.lookUp || state.lookDown || state.zoomIn || state.zoomOut,
      (pressed) => {
        if (pressed) invalidate()
      }
    )
  }, [subKeys, invalidate])

  // Smooth FOV zoom via wheel & pinch
  useEffect(() => {
    const dom = gl.domElement
    let pinchStart = 0

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      targetFov.current = THREE.MathUtils.clamp(targetFov.current + e.deltaY * 0.035, MIN_FOV, MAX_FOV)
      invalidate()
    }

    const dist = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) pinchStart = dist(e.touches)
    }
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStart > 0) {
        const d = dist(e.touches)
        targetFov.current = THREE.MathUtils.clamp(targetFov.current - (d - pinchStart) * 0.12, MIN_FOV, MAX_FOV)
        pinchStart = d
        invalidate()
      }
    }

    dom.addEventListener('wheel', onWheel, { passive: false })
    dom.addEventListener('touchstart', onTouchStart, { passive: true })
    dom.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('touchstart', onTouchStart)
      dom.removeEventListener('touchmove', onTouchMove)
    }
  }, [gl.domElement, invalidate])

  // Mobile Gyroscope 360° ("Magic Window") with relative initial anchor so enabling never snaps the view
  useEffect(() => {
    if (!gyroEnabled || inXr || typeof window === 'undefined') {
      gyroTarget.current = null
      return
    }
    let baseAlpha: number | null = null
    let baseBeta: number | null = null
    const startAz = controlsRef.current?.azimuthAngle ?? 0
    const startPol = controlsRef.current?.polarAngle ?? Math.PI / 2

    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null) return
      const orientAngle = (window.screen?.orientation?.angle ?? 0) as number
      let rawAlpha = e.alpha
      let rawBeta = e.beta
      if (orientAngle === 90 && e.gamma !== null) {
        rawBeta = -e.gamma
      } else if (orientAngle === 270 && e.gamma !== null) {
        rawBeta = e.gamma
      }
      if (baseAlpha === null || baseBeta === null) {
        baseAlpha = rawAlpha
        baseBeta = rawBeta
        return
      }
      let dAlpha = rawAlpha - baseAlpha
      if (dAlpha > 180) dAlpha -= 360
      if (dAlpha < -180) dAlpha += 360
      const dBeta = rawBeta - baseBeta
      gyroTarget.current = {
        az: startAz + THREE.MathUtils.degToRad(dAlpha),
        pol: THREE.MathUtils.clamp(startPol - THREE.MathUtils.degToRad(dBeta), Math.PI * 0.08, Math.PI * 0.92),
      }
      invalidate()
    }

    window.addEventListener('deviceorientation', onOrient, { passive: true })
    return () => {
      window.removeEventListener('deviceorientation', onOrient)
      gyroTarget.current = null
    }
  }, [gyroEnabled, inXr, invalidate, mode, virtualRoomId, apartmentRoomId])

  useFrame((_, rawDelta) => {
    const ctrl = controlsRef.current
    if (!ctrl || useAppStore.getState().xrMode !== 'none') return

    const delta = Math.min(rawDelta, 0.1)
    const store = useAppStore.getState()
    const modalOpen = store.activeModal !== null || store.shortcutsOpen
    let dirty = false

    // Keyboard camera navigation via Drei KeyboardControls (paused inside inputs or modals)
    if (!modalOpen && store.mode !== 'location' && !isTypingElement(document.activeElement)) {
      const keys = getKeys()
      const dx = (keys.lookLeft ? 1 : 0) - (keys.lookRight ? 1 : 0)
      const dy = (keys.lookUp ? 1 : 0) - (keys.lookDown ? 1 : 0)
      const dz = (keys.zoomOut ? 1 : 0) - (keys.zoomIn ? 1 : 0)

      if (dx !== 0 || dy !== 0) {
        if (store.autoRotate) store.setAutoRotate(false)
        ctrl.azimuthAngle += dx * delta * KEY_ROTATE_SPEED
        ctrl.polarAngle = THREE.MathUtils.clamp(
          ctrl.polarAngle - dy * delta * KEY_ROTATE_SPEED * 0.85,
          Math.PI * 0.08,
          Math.PI * 0.92
        )
        dirty = true
      }
      if (dz !== 0) {
        targetFov.current = THREE.MathUtils.clamp(
          targetFov.current + dz * delta * KEY_ZOOM_SPEED,
          MIN_FOV,
          MAX_FOV
        )
        dirty = true
      }
    }

    // Smooth gyroscope damping on mobile
    if (gyroTarget.current && !modalOpen && store.mode !== 'location') {
      const nextAz = THREE.MathUtils.lerp(ctrl.azimuthAngle, gyroTarget.current.az, 1 - Math.exp(-10 * delta))
      const nextPol = THREE.MathUtils.lerp(ctrl.polarAngle, gyroTarget.current.pol, 1 - Math.exp(-10 * delta))
      if (Math.abs(nextAz - ctrl.azimuthAngle) > 0.0004 || Math.abs(nextPol - ctrl.polarAngle) > 0.0004) {
        ctrl.azimuthAngle = nextAz
        ctrl.polarAngle = nextPol
        dirty = true
      }
    }

    // Auto-rotate (paused when reduced motion or any modal is active)
    if (store.autoRotate && !store.reducedMotion && !modalOpen && store.mode !== 'location') {
      ctrl.azimuthAngle += delta * 0.08
      dirty = true
    }

    // Frame-rate-independent FOV damping via maath
    if (camera instanceof THREE.PerspectiveCamera) {
      if (Math.abs(camera.fov - targetFov.current) > 0.05) {
        if (store.reducedMotion) {
          fovState.current.value = targetFov.current
        } else {
          const smooth = store.sceneTransition?.phase === 'in' ? 0.11 : 0.16
          easing.damp(fovState.current, 'value', targetFov.current, smooth, delta)
        }
        camera.fov = fovState.current.value
        camera.updateProjectionMatrix()
        dirty = true
      }
    }

    if (dirty) invalidate()

    // Transient compass notification
    const yawDeg = THREE.MathUtils.radToDeg(ctrl.azimuthAngle)
    if (Math.abs(yawDeg - lastYaw.current) > 0.2) {
      lastYaw.current = yawDeg
      compassListeners.forEach((fn) => fn(yawDeg))
    }
  })

  if (inXr) return null

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      truckSpeed={0}
      dollySpeed={0}
      azimuthRotateSpeed={-0.38}
      polarRotateSpeed={-0.38}
      minPolarAngle={Math.PI * 0.08}
      maxPolarAngle={Math.PI * 0.92}
      smoothTime={reducedMotion ? 0.001 : 0.18}
      draggingSmoothTime={reducedMotion ? 0.001 : 0.08}
      onStart={() => {
        if (useAppStore.getState().autoRotate) useAppStore.getState().setAutoRotate(false)
      }}
    />
  )
}

export function CameraRig() {
  return (
    <KeyboardControls map={VR_KEYBOARD_MAP}>
      <CameraRigInner />
    </KeyboardControls>
  )
}
