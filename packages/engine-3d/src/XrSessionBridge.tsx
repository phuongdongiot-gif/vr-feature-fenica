import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { XR, XROrigin, useXR, useXRInputSourceState, type XRStore } from '@react-three/xr'
import * as THREE from 'three'
import { easing } from 'maath'
import { useAppStore, useShallow } from '@vr/state'
import { ROOM_BY_ID } from '@vr/data-fenica'
import { setXrCacheBudget } from './useProgressivePano'
import { triggerXrHaptic } from './xrStore'

const SNAP_TURN_RAD = THREE.MathUtils.degToRad(30)
const SNAP_DEADZONE = 0.65
const SNAP_RESET = 0.3
const NO_RAYCAST = () => null
const tmpHeadWorld = new THREE.Vector3()

function XrRigInner() {
  const session = useXR((s) => s.session)
  const sessionMode = useXR((s) => s.mode)
  const { gl, camera } = useThree()
  const rightCtrl = useXRInputSourceState('controller', 'right')
  const { mode, virtualRoomId, apartmentRoomId, sceneTransition, setXrMode, setXrOriginYaw } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      virtualRoomId: s.virtualRoomId,
      apartmentRoomId: s.apartmentRoomId,
      sceneTransition: s.sceneTransition,
      setXrMode: s.setXrMode,
      setXrOriginYaw: s.setXrOriginYaw,
    }))
  )

  const [yawOffset, setYawOffset] = useState(0)
  const snapArmed = useRef(true)
  const fadeMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const fadeMeshRef = useRef<THREE.Mesh>(null)
  const fadeOpacity = useRef(0)

  // Sync WebXR session state <-> Zustand & tune compositor foveation + VRAM cache budget
  useEffect(() => {
    if (!session) {
      setXrMode('none')
      setXrCacheBudget(false)
      return
    }
    const next = sessionMode === 'immersive-ar' ? 'ar' : 'vr'
    setXrMode(next)
    setXrCacheBudget(true)
    useAppStore
      .getState()
      .announce(next === 'ar' ? 'Đã vào chế độ sa bàn AR 3D' : 'Đã vào chế độ kính thực tế ảo VR', 'assertive')
    try {
      gl.xr.setFoveation(0.85)
    } catch {
      // Not all XR runtimes expose foveation
    }
    return () => {
      setXrMode('none')
      setXrCacheBudget(false)
      useAppStore.getState().announce('Đã thoát chế độ XR', 'polite')
    }
  }, [session, sessionMode, gl, setXrMode])

  // Align XROrigin yaw with room's initialYaw when entering a new room/mode
  useEffect(() => {
    if (!session) return
    const activeRoom =
      mode === 'virtual'
        ? ROOM_BY_ID[virtualRoomId]
        : mode.startsWith('apartment')
          ? ROOM_BY_ID[apartmentRoomId]
          : null
    setYawOffset(THREE.MathUtils.degToRad(-(activeRoom?.initialYaw ?? 0)))
  }, [session, mode, virtualRoomId, apartmentRoomId])

  // Keep shared xrOriginYaw in sync so SpatialFloatingDock/Panel stay directly in front of the user
  useEffect(() => {
    if (session) setXrOriginYaw(yawOffset)
  }, [session, yawOffset, setXrOriginYaw])

  useFrame((_, rawDelta) => {
    if (!session) return
    const delta = Math.min(rawDelta, 0.1)

    // 30° comfort snap-turn on right controller thumbstick X (prevents VR motion sickness)
    const thumb = rightCtrl?.gamepad?.['xr-standard-thumbstick']
    const axisX = thumb?.xAxis ?? 0
    if (snapArmed.current && Math.abs(axisX) > SNAP_DEADZONE) {
      snapArmed.current = false
      triggerXrHaptic(0.18, 18)
      setYawOffset((prev) => prev - Math.sign(axisX) * SNAP_TURN_RAD)
    } else if (!snapArmed.current && Math.abs(axisX) < SNAP_RESET) {
      snapArmed.current = true
    }

    // 3D comfort fade-to-dark sphere around viewer's head during room transitions (replaces 2D warp-zoom)
    const targetFade = sceneTransition?.phase === 'in' ? 0.96 : 0
    easing.damp(fadeOpacity, 'current', targetFade, 0.08, delta)
    if (fadeMeshRef.current && fadeMatRef.current) {
      camera.getWorldPosition(tmpHeadWorld)
      fadeMeshRef.current.position.copy(tmpHeadWorld)
      fadeMatRef.current.opacity = fadeOpacity.current
      fadeMeshRef.current.visible = fadeOpacity.current > 0.01
    }
  })

  return (
    <>
      <XROrigin position={[0, 0, 0]} rotation={[0, yawOffset, 0]} />
      <mesh ref={fadeMeshRef} renderOrder={9999} visible={false} frustumCulled={false} raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.65, 24, 16]} />
        <meshBasicMaterial
          ref={fadeMatRef}
          color="#060d16"
          side={THREE.BackSide}
          transparent
          opacity={0}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
    </>
  )
}

export function XrCanvasHost({ store, children }: { store: XRStore; children: React.ReactNode }) {
  return (
    <XR store={store}>
      <XrRigInner />
      {children}
    </XR>
  )
}
