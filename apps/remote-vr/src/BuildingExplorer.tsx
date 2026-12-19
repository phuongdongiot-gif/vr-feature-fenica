import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useCursor, useGLTF, useTexture } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {
  ArrowLeft,
  Box,
  Building2,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Focus,
  Glasses,
  Grid2x2,
  Heart,
  Layers,
  MapPin,
  Moon,
  RotateCcw,
  RotateCw,
  Sun,
  Sunset,
} from 'lucide-react'
import {
  BUILDING_BOUNDS,
  BUILDING_FLOORS,
  UTILITIES_FLOOR_1,
  UTILITIES_FLOOR_2,
  formatFloorUnitCode,
  getFloorGroup,
  getFloorLevel,
  getFloorPins,
  getUnitDetailImage,
  getUnitModelInfo,
  getUnitPlanTransform,
  getUnitVrMode,
  translateDirectionVi,
  translateViewVi,
  type FloorLevel,
  type FloorPin,
} from '@vr/data-fenica'
import { useAppStore, useShallow } from '@vr/state'
import { getArQuickLookUrl, supportsArQuickLook } from '@vr/ui-kit'
import { configureBuildingGltf } from './ProjectModelScene'
import { DetachedUnitShowcase } from './DetachedUnitModel'
import {
  AR_LIGHTING_ORDER,
  AR_LIGHTING_PRESETS,
  BLOCK_A_RAW,
  BLOCK_B_RAW,
  PLAN_CENTER_RAW_X,
  PLAN_CENTER_RAW_Z,
  PLAN_PX_SCALE_X,
  PLAN_PX_SCALE_Y,
  PLAN_RAW_D,
  PLAN_RAW_W,
  getFloorRank,
  type ArLightingMode,
} from './arBuildingShared'

const STUDIO_SCALE = 0.015
const CENTER_X = (BUILDING_BOUNDS.xMin + BUILDING_BOUNDS.xMax) * 0.5
const CENTER_Z = (BUILDING_BOUNDS.zMin + BUILDING_BOUNDS.zMax) * 0.5
const BASE_Y = 0

const PLAN_WORLD_W = PLAN_RAW_W * STUDIO_SCALE
const PLAN_WORLD_D = PLAN_RAW_D * STUDIO_SCALE
const PLAN_OFFSET_X = (PLAN_CENTER_RAW_X - CENTER_X) * STUDIO_SCALE
const PLAN_OFFSET_Z = (PLAN_CENTER_RAW_Z - CENTER_Z) * STUDIO_SCALE

const BLOCK_A_X = (BLOCK_A_RAW.x - CENTER_X) * STUDIO_SCALE
const BLOCK_A_Z = (BLOCK_A_RAW.z - CENTER_Z) * STUDIO_SCALE

const BLOCK_B_X = (BLOCK_B_RAW.x - CENTER_X) * STUDIO_SCALE
const BLOCK_B_Z = (BLOCK_B_RAW.z - CENTER_Z) * STUDIO_SCALE

type FocusBlock = 'both' | 'A' | 'B'

function navigateApp(path: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('fenica:navigate', { detail: path }))
}

function planRectToStudio(rect: [number, number, number, number]) {
  const [rx, ry, rw, rh] = rect
  const rawX = 356.8 + (rx + rw * 0.5 - 770) * PLAN_PX_SCALE_X
  const rawZ = -(550.4 - (ry + rh * 0.5 - 1455) * PLAN_PX_SCALE_Y)
  return {
    x: (rawX - CENTER_X) * STUDIO_SCALE,
    z: (rawZ - CENTER_Z) * STUDIO_SCALE,
    w: rw * PLAN_PX_SCALE_X * STUDIO_SCALE,
    d: rh * PLAN_PX_SCALE_Y * STUDIO_SCALE,
  }
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null
  const cfg =
    status === 'available'
      ? { label: 'Còn căn', cls: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40' }
      : status === 'booking'
        ? { label: 'Giữ chỗ', cls: 'bg-amber-500/20 text-amber-200 ring-amber-400/40' }
        : { label: 'Đã bán', cls: 'bg-rose-500/20 text-rose-200 ring-rose-400/40' }
  return (
    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-bold ring-1 ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

/** Four thin glowing border strips around a horizontal rectangle on the cut plane. */
function GlowRectFrame({
  x,
  y,
  z,
  w,
  d,
  thickness = 0.055,
  color = '#f7e1a0',
  opacity = 0.92,
  renderOrder = 38,
}: {
  x: number
  y: number
  z: number
  w: number
  d: number
  thickness?: number
  color?: string
  opacity?: number
  renderOrder?: number
}) {
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0, -d * 0.5]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
        <planeGeometry args={[w + thickness, thickness]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, d * 0.5]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
        <planeGeometry args={[w + thickness, thickness]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[-w * 0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
        <planeGeometry args={[thickness, d]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[w * 0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={renderOrder}>
        <planeGeometry args={[thickness, d]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

function CutFloorPlanTexture({
  imageUrl,
  y,
  opacity,
}: {
  imageUrl: string
  y: number
  opacity: number
}) {
  const texture = useTexture(imageUrl)
  const { invalidate } = useThree()

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true
    invalidate()
  }, [texture, invalidate])

  return (
    <mesh position={[PLAN_OFFSET_X, y, PLAN_OFFSET_Z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={32}>
      <planeGeometry args={[PLAN_WORLD_W, PLAN_WORLD_D]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  )
}

function CutFloorUnitOverlay({
  level,
  showPlan,
  selectedUnit,
  hoveredUnit,
  onHover,
  onSelect,
}: {
  level: FloorLevel
  showPlan: boolean
  selectedUnit: string | null
  hoveredUnit: string | null
  onHover: (code: string | null) => void
  onSelect: (code: string) => void
}) {
  const { invalidate } = useThree()
  const pins = useMemo(() => getFloorPins(level.groupId), [level.groupId])
  const cutY = (level.yMax - BASE_Y) * STUDIO_SCALE + 0.04
  useCursor(hoveredUnit !== null)

  useEffect(() => {
    invalidate()
  }, [level.index, showPlan, selectedUnit, hoveredUnit, invalidate])

  const showPlanTex = showPlan && level.overlayImage

  return (
    <group name="explorer-cut-slab">
      {/* Mapped 2D floor plan texture */}
      {showPlanTex && (
        <Suspense fallback={null}>
          <CutFloorPlanTexture
            imageUrl={level.overlayImage!}
            y={cutY}
            opacity={!level.blockAHasUnits ? 0.94 : 0.9}
          />
        </Suspense>
      )}

      {/* Interactive apartment pick quads + crisp border on hover/select */}
      {level.kind === 'residential' &&
        pins.map((pin: FloorPin) => {
          if (!pin.rect) return null
          const { x, z, w, d } = planRectToStudio(pin.rect)
          const isSelected = selectedUnit === pin.id
          const isHovered = hoveredUnit === pin.id
          const fillOpacity = isSelected ? 0.44 : isHovered ? 0.34 : showPlan ? 0.06 : 0.14
          const color = isSelected ? '#f7e1a0' : isHovered ? '#2dd4bf' : '#d4ae6f'
          return (
            <group key={pin.id}>
              <mesh
                position={[x, cutY + 0.03, z]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={isSelected ? 40 : 35}
                onPointerOver={(e) => {
                  e.stopPropagation()
                  onHover(pin.id)
                }}
                onPointerOut={(e) => {
                  e.stopPropagation()
                  onHover(null)
                }}
                onClick={(e) => {
                  if (e.delta > 6) return
                  e.stopPropagation()
                  onSelect(pin.id)
                }}
              >
                <planeGeometry args={[w * 0.96, d * 0.96]} />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={fillOpacity}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
              {(isSelected || isHovered) && (
                <GlowRectFrame
                  x={x}
                  y={cutY + 0.045}
                  z={z}
                  w={w * 0.96}
                  d={d * 0.96}
                  thickness={isSelected ? 0.065 : 0.05}
                  color={isSelected ? '#fff3c4' : '#5eead4'}
                  opacity={0.98}
                  renderOrder={42}
                />
              )}
            </group>
          )
        })}
    </group>
  )
}

function StudioPedestal({ showGrid = true }: { showGrid?: boolean }) {
  if (!showGrid) return null
  return <gridHelper args={[76, 52, '#1d395c', '#0e1d30']} position={[0, -0.22, 0]} />
}

function SlicedBuildingModel({ selectedFloor, exploded }: { selectedFloor: number | null; exploded: boolean }) {
  const { gl, invalidate } = useThree()
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const gltf = useGLTF('/models/project.glb', false, false, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder)
  })
  const nodesRef = useRef<{ obj: THREE.Object3D; rank: number; baseY: number }[]>([])

  useEffect(() => {
    configureBuildingGltf(gltf.scene, gl)
    // Iterate ONLY direct children of gltf.scene so multi-primitive meshes inside a Floor_XX Group are never double-lifted
    const list: { obj: THREE.Object3D; rank: number; baseY: number }[] = []
    for (const child of gltf.scene.children) {
      const rank = getFloorRank(child.name)
      if (rank !== null) {
        if (typeof child.userData.__baseY !== 'number') {
          child.userData.__baseY = child.position.y
        }
        // Ensure all inner sub-meshes stay visible at their original local Y (0)
        child.traverse((sub) => {
          if (sub !== child) {
            sub.visible = true
            if (typeof sub.userData.__baseY === 'number') {
              sub.position.y = sub.userData.__baseY
            }
          }
          if ((sub as THREE.Mesh).isMesh) sub.frustumCulled = false
        })
        const baseY = child.userData.__baseY as number
        const keep = selectedFloor === null ? true : rank <= selectedFloor - 1
        child.visible = keep
        child.position.y = baseY + (selectedFloor === null && exploded ? rank * 14 : 0)
        list.push({ obj: child, rank, baseY })
      }
    }
    nodesRef.current = list
    invalidate()
    return () => {
      list.forEach(({ obj, baseY }) => {
        obj.visible = true
        obj.position.y = baseY
        obj.traverse((sub) => {
          if ((sub as THREE.Mesh).isMesh) sub.frustumCulled = true
        })
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene, gl, invalidate])

  // Wake demand-mode frameloop whenever selectedFloor or exploded changes
  useEffect(() => {
    if (reducedMotion) {
      for (const { obj, rank, baseY } of nodesRef.current) {
        const keep = selectedFloor === null ? true : rank <= selectedFloor - 1
        obj.visible = keep
        obj.position.y = baseY + (selectedFloor === null && exploded ? rank * 14 : 0)
      }
    }
    invalidate()
  }, [selectedFloor, exploded, reducedMotion, invalidate])

  // Snappy lift-away for floors above selectedFloor (or fan out in exploded view) so no ghost slabs linger
  useFrame((_, rawDelta) => {
    if (reducedMotion || nodesRef.current.length === 0) return
    const dt = Math.min(rawDelta, 0.05)
    const alpha = 1 - Math.exp(-18 * dt)
    let dirty = false
    for (const { obj, rank, baseY } of nodesRef.current) {
      const keep = selectedFloor === null ? true : rank <= selectedFloor - 1
      const explodeOffset = selectedFloor === null && exploded ? rank * 14 : 0
      const targetY = baseY + (keep ? explodeOffset : 48)
      if (keep && !obj.visible) {
        obj.visible = true
        obj.position.y = baseY + 24
        dirty = true
      }
      if (obj.visible) {
        const nextY = THREE.MathUtils.lerp(obj.position.y, targetY, alpha)
        if (Math.abs(nextY - targetY) > 0.25) {
          obj.position.y = nextY
          dirty = true
        } else if (obj.position.y !== targetY) {
          obj.position.y = targetY
          dirty = true
        }
        if (!keep && obj.position.y > baseY + 34) {
          obj.visible = false
          obj.position.y = baseY + 48
          dirty = true
        }
      }
    }
    if (dirty) invalidate()
  })

  return (
    <group
      position={[-CENTER_X * STUDIO_SCALE, -BASE_Y * STUDIO_SCALE, -CENTER_Z * STUDIO_SCALE]}
      scale={[STUDIO_SCALE, STUDIO_SCALE, STUDIO_SCALE]}
    >
      <primitive object={gltf.scene} />
    </group>
  )
}

// Local transient pub/sub between Scene and Overlay inside the same remote module
let explorerShowPlan = true
let explorerFocusBlock: FocusBlock = 'both'
let explorerLighting: ArLightingMode = 'day'
let explorerExploded = false
let explorerDetachedUnit = false
let explorerFocusDetached = false
let explorerDetachedSpin = false
let resetCamNonce = 0
const explorerListeners = new Set<() => void>()
function emitExplorerUi() {
  explorerListeners.forEach((fn) => fn())
}
function setExplorerShowPlan(next: boolean) {
  explorerShowPlan = next
  emitExplorerUi()
}
function setExplorerFocusBlock(next: FocusBlock) {
  explorerFocusBlock = next
  explorerFocusDetached = false
  emitExplorerUi()
}
function cycleExplorerLighting() {
  const idx = (AR_LIGHTING_ORDER.indexOf(explorerLighting) + 1) % AR_LIGHTING_ORDER.length
  explorerLighting = AR_LIGHTING_ORDER[idx]
  emitExplorerUi()
}
function setExplorerExploded(next: boolean) {
  explorerExploded = next
  if (next) {
    explorerDetachedUnit = false
    explorerFocusDetached = false
  }
  emitExplorerUi()
}
function setExplorerDetachedUnit(next: boolean) {
  explorerDetachedUnit = next
  if (!next) explorerFocusDetached = false
  if (next) explorerExploded = false
  emitExplorerUi()
}
function setExplorerFocusDetached(next: boolean) {
  explorerFocusDetached = next
  emitExplorerUi()
}
function setExplorerDetachedSpin(next: boolean) {
  explorerDetachedSpin = next
  emitExplorerUi()
}
function triggerExplorerCamReset() {
  explorerFocusBlock = 'both'
  explorerExploded = false
  explorerDetachedUnit = false
  explorerFocusDetached = false
  explorerDetachedSpin = false
  explorerLighting = 'day'
  resetCamNonce += 1
  emitExplorerUi()
}

function useExplorerUiFlag() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const fn = () => setTick((t) => t + 1)
    explorerListeners.add(fn)
    return () => {
      explorerListeners.delete(fn)
    }
  }, [])
  return {
    showPlan: explorerShowPlan,
    focusBlock: explorerFocusBlock,
    lighting: explorerLighting,
    exploded: explorerExploded,
    detachedUnit: explorerDetachedUnit,
    focusDetached: explorerFocusDetached,
    detachedSpin: explorerDetachedSpin,
    resetNonce: resetCamNonce,
  }
}

export function Scene() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  const { camera, gl, scene, size, invalidate } = useThree()
  const {
    selectedFloorIndex,
    preselectedUnitId,
    setPreselectedUnitId,
    hoveredUnitId,
    setHoveredUnitId,
    reducedMotion,
    cameraArActive,
  } = useAppStore(
    useShallow((s) => ({
      selectedFloorIndex: s.selectedFloorIndex,
      preselectedUnitId: s.preselectedUnitId,
      setPreselectedUnitId: s.setPreselectedUnitId,
      hoveredUnitId: s.hoveredUnitId,
      setHoveredUnitId: s.setHoveredUnitId,
      reducedMotion: s.reducedMotion,
      cameraArActive: s.cameraArActive,
    }))
  )
  const { showPlan, focusBlock, lighting, exploded, detachedUnit, focusDetached, detachedSpin, resetNonce } =
    useExplorerUiFlag()
  const lightPreset = AR_LIGHTING_PRESETS[lighting]
  const activeLevel = useMemo(
    () => (selectedFloorIndex !== null ? getFloorLevel(selectedFloorIndex) : null),
    [selectedFloorIndex]
  )
  const activeGroup = useMemo(
    () => (activeLevel?.groupId ? getFloorGroup(activeLevel.groupId) : null),
    [activeLevel?.groupId]
  )
  const activeUnit = useMemo(() => {
    const list = activeGroup?.units ?? []
    if (list.length === 0) return null
    return (preselectedUnitId ? list.find((u) => u.code === preselectedUnitId) : null) || list[0]
  }, [activeGroup, preselectedUnitId])
  const unitModelInfo = useMemo(() => getUnitModelInfo(activeUnit), [activeUnit])
  const unitPlanTransform = useMemo(
    () => getUnitPlanTransform(activeUnit?.code, activeLevel?.index),
    [activeUnit?.code, activeLevel?.index]
  )
  const detachedOrigin = useMemo<[number, number, number]>(() => {
    const y = activeLevel ? (activeLevel.yMax - BASE_Y) * STUDIO_SCALE + 0.08 : 3.2
    if (activeLevel?.kind === 'residential' && activeUnit) {
      const pins = getFloorPins(activeLevel.groupId)
      const pin = pins.find((p) => p.id === activeUnit.code)
      if (pin?.rect) {
        const r = planRectToStudio(pin.rect)
        return [r.x, y, r.z]
      }
    }
    return [BLOCK_A_X, y, BLOCK_A_Z]
  }, [activeLevel, activeUnit])
  const detachedTarget = useMemo<[number, number, number]>(() => {
    const y = activeLevel ? Math.max(0.4, (activeLevel.yMax - BASE_Y) * STUDIO_SCALE - 0.1) : 1.4
    return [-11.6, y, 2.4]
  }, [activeLevel])
  const isDesktop = size.width >= 768

  // Tighten near/far frustum planes inside the tabletop explorer for 8x better depth-buffer precision
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return
    const prevNear = camera.near
    const prevFar = camera.far
    const prevFov = camera.fov
    camera.near = 0.8
    camera.far = 220
    camera.fov = 42
    camera.updateProjectionMatrix()
    return () => {
      camera.near = prevNear
      camera.far = prevFar
      camera.fov = prevFov
      camera.updateProjectionMatrix()
    }
  }, [camera])

  // Compute smooth camera target when switching floors, focus block, or resetting view
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 42
      camera.updateProjectionMatrix()
    }
    const ctrl = controlsRef.current
    const cardShiftX = isDesktop && activeLevel ? 3.4 : 0

    let pos: THREE.Vector3
    let target: THREE.Vector3

    if (detachedUnit && focusDetached) {
      const shiftX = isDesktop ? 1.5 : 0
      target = new THREE.Vector3(detachedTarget[0] + shiftX, detachedTarget[1] + 0.75, detachedTarget[2])
      pos = new THREE.Vector3(detachedTarget[0] + shiftX + 5.2, detachedTarget[1] + 6.4, detachedTarget[2] + 7.2)
    } else if (detachedUnit) {
      const targetY = activeLevel ? (activeLevel.yMax - BASE_Y) * STUDIO_SCALE : 3.6
      const camX = isDesktop ? -2.4 : -3.8
      target = new THREE.Vector3(camX, targetY, 1.4)
      pos = new THREE.Vector3(camX, targetY + 18.5, 29.0)
    } else if (activeLevel) {
      const targetY = (activeLevel.yMax - BASE_Y) * STUDIO_SCALE
      const effBlock: FocusBlock = !activeLevel.blockAHasUnits ? 'B' : focusBlock
      if (effBlock === 'A') {
        target = new THREE.Vector3(BLOCK_A_X + (isDesktop ? 1.4 : 0), targetY, BLOCK_A_Z)
        pos = new THREE.Vector3(BLOCK_A_X + (isDesktop ? 1.4 : 0), targetY + 9.2, BLOCK_A_Z + 8.6)
      } else if (effBlock === 'B') {
        target = new THREE.Vector3(BLOCK_B_X + (isDesktop ? 1.4 : 0), targetY, BLOCK_B_Z)
        pos = new THREE.Vector3(BLOCK_B_X + (isDesktop ? 1.4 : 0), targetY + 9.2, BLOCK_B_Z + 8.6)
      } else {
        target = new THREE.Vector3(cardShiftX, targetY, 0)
        pos = new THREE.Vector3(cardShiftX, targetY + 15.8, 17.2)
      }
    } else if (exploded) {
      target = new THREE.Vector3(0, 7.6, 0)
      pos = new THREE.Vector3(21.5, 16.0, 26.5)
    } else {
      target = new THREE.Vector3(0, 5.2, 0)
      pos = new THREE.Vector3(16.5, 12.2, 19.8)
    }

    if (reducedMotion || !ctrl) {
      camera.position.copy(pos)
      if (ctrl) {
        ctrl.target.copy(target)
        ctrl.update()
      }
      camGoalRef.current = null
    } else {
      camGoalRef.current = { pos, target }
    }
    invalidate()
  }, [activeLevel, focusBlock, exploded, detachedUnit, focusDetached, detachedTarget, resetNonce, isDesktop, reducedMotion, camera, invalidate])

  // Smooth camera glide (cancelled immediately when user grabs OrbitControls)
  useFrame((_, rawDelta) => {
    const goal = camGoalRef.current
    const ctrl = controlsRef.current
    if (!goal || !ctrl) return
    const dt = Math.min(rawDelta, 0.05)
    easing.damp3(camera.position, goal.pos, 0.16, dt)
    easing.damp3(ctrl.target, goal.target, 0.16, dt)
    ctrl.update()
    invalidate()
    if (camera.position.distanceTo(goal.pos) < 0.04 && ctrl.target.distanceTo(goal.target) < 0.04) {
      camera.position.copy(goal.pos)
      ctrl.target.copy(goal.target)
      ctrl.update()
      camGoalRef.current = null
    }
  })

  // Keep WebGL clear alpha transparent in Camera AR mode so the live camera feed shows behind the towers
  useEffect(() => {
    if (cameraArActive) {
      scene.background = null
      scene.fog = null
      gl.setClearColor(0x000000, 0)
    } else {
      gl.setClearColor(0x000000, 1)
    }
    invalidate()
    return () => {
      gl.setClearColor(0x000000, 1)
    }
  }, [gl, scene, cameraArActive, lighting, invalidate])

  return (
    <group name="building-explorer-scene">
      {!cameraArActive && (
        <>
          <color attach="background" args={[lightPreset.studioBg]} />
          <fog attach="fog" args={[lightPreset.studioBg, 46, 115]} />
        </>
      )}

      <hemisphereLight args={[lightPreset.hemi[0], lightPreset.hemi[1], lightPreset.hemi[2] + 0.15]} />
      <directionalLight
        position={[lightPreset.key.position[0] * 6, lightPreset.key.position[1] * 6, lightPreset.key.position[2] * 6]}
        intensity={lightPreset.key.intensity}
        color={lightPreset.key.color}
      />
      <directionalLight
        position={[lightPreset.rim.position[0] * 5, lightPreset.rim.position[1] * 5, lightPreset.rim.position[2] * 5]}
        intensity={lightPreset.rim.intensity}
        color={lightPreset.rim.color}
      />
      {lightPreset.ambientAccent.intensity > 0 && (
        <pointLight
          position={[0, 7.5, 2.8]}
          color={lightPreset.ambientAccent.color}
          intensity={lightPreset.ambientAccent.intensity * 11}
          distance={48}
          decay={1.4}
        />
      )}

      <StudioPedestal showGrid={!cameraArActive} />

      <Suspense fallback={null}>
        <SlicedBuildingModel selectedFloor={selectedFloorIndex} exploded={exploded} />
      </Suspense>

      {activeLevel && (
        <CutFloorUnitOverlay
          level={activeLevel}
          showPlan={showPlan}
          selectedUnit={preselectedUnitId}
          hoveredUnit={hoveredUnitId}
          onHover={setHoveredUnitId}
          onSelect={setPreselectedUnitId}
        />
      )}

      {detachedUnit && (
        <DetachedUnitShowcase
          modelUrl={unitModelInfo.modelUrl}
          originPos={detachedOrigin}
          targetPos={detachedTarget}
          targetScale={unitModelInfo.id === '3pn' ? 0.52 : 0.62}
          baseRotYDeg={unitPlanTransform.rotYDeg}
          mirrorX={unitPlanTransform.mirrorX}
          spin={detachedSpin}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={48}
        maxPolarAngle={Math.PI * 0.49}
        onStart={() => {
          camGoalRef.current = null
        }}
        onChange={() => invalidate()}
      />
    </group>
  )
}

export function Overlay() {
  const {
    selectedFloorIndex,
    setSelectedFloorIndex,
    closeBuildingExplorer,
    preselectedUnitId,
    setPreselectedUnitId,
    hoveredUnitId,
    openModal,
    setPreselectedFloorIndex,
    xrSupported,
    cameraArActive,
    setCameraArActive,
    detachUnitOnOpen,
    setDetachUnitOnOpen,
    savedUnits,
    toggleSavedUnit,
  } = useAppStore(
    useShallow((s) => ({
      selectedFloorIndex: s.selectedFloorIndex,
      setSelectedFloorIndex: s.setSelectedFloorIndex,
      closeBuildingExplorer: s.closeBuildingExplorer,
      preselectedUnitId: s.preselectedUnitId,
      setPreselectedUnitId: s.setPreselectedUnitId,
      hoveredUnitId: s.hoveredUnitId,
      openModal: s.openModal,
      setPreselectedFloorIndex: s.setPreselectedFloorIndex,
      xrSupported: s.xrSupported,
      cameraArActive: s.cameraArActive,
      setCameraArActive: s.setCameraArActive,
      detachUnitOnOpen: s.detachUnitOnOpen,
      setDetachUnitOnOpen: s.setDetachUnitOnOpen,
      savedUnits: s.savedUnits,
      toggleSavedUnit: s.toggleSavedUnit,
    }))
  )
  const { showPlan, focusBlock, lighting, exploded, detachedUnit, focusDetached, detachedSpin } = useExplorerUiFlag()

  useEffect(() => {
    if (detachUnitOnOpen) {
      setExplorerDetachedUnit(true)
      setDetachUnitOnOpen(false)
    }
  }, [detachUnitOnOpen, setDetachUnitOnOpen])
  const lightPreset = AR_LIGHTING_PRESETS[lighting]
  const canQuickLook = supportsArQuickLook()
  const LightingIcon = lighting === 'day' ? Sun : lighting === 'sunset' ? Sunset : Moon

  // Keyboard shortcuts: Escape exits, ArrowUp/ArrowDown step through floors
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeBuildingExplorer()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setExplorerExploded(false)
        setSelectedFloorIndex(
          selectedFloorIndex === null ? 22 : selectedFloorIndex < 22 ? selectedFloorIndex + 1 : null
        )
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setExplorerExploded(false)
        setSelectedFloorIndex(
          selectedFloorIndex === null ? 22 : selectedFloorIndex > 1 ? selectedFloorIndex - 1 : 1
        )
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeBuildingExplorer, selectedFloorIndex, setSelectedFloorIndex])

  const activeLevel = useMemo(
    () => (selectedFloorIndex !== null ? getFloorLevel(selectedFloorIndex) : null),
    [selectedFloorIndex]
  )
  const activeGroup = useMemo(
    () => (activeLevel?.groupId ? getFloorGroup(activeLevel.groupId) : null),
    [activeLevel?.groupId]
  )
  const units = activeGroup?.units ?? []

  // Keep selected unit valid when moving to Tầng 22 (Block B only)
  useEffect(() => {
    if (activeLevel?.kind === 'residential' && preselectedUnitId && !units.some((u) => u.code === preselectedUnitId)) {
      setPreselectedUnitId(units[0]?.code ?? null)
    }
  }, [activeLevel, preselectedUnitId, units, setPreselectedUnitId])

  const isHoverPreview = Boolean(hoveredUnitId && units.some((u) => u.code === hoveredUnitId))
  const focusedCode = hoveredUnitId || preselectedUnitId
  const activeUnit = useMemo(
    () => (focusedCode ? units.find((u) => u.code === focusedCode) : null) || units[0] || null,
    [focusedCode, units]
  )
  const fullCode =
    activeLevel && activeUnit ? formatFloorUnitCode(activeLevel.label, activeUnit.code) : ''
  const isUnitSaved = Boolean(
    activeLevel && activeUnit && savedUnits.some((u) => u.floorIndex === activeLevel.index && u.unitCode === activeUnit.code)
  )
  const unitModelInfo = useMemo(() => getUnitModelInfo(activeUnit), [activeUnit])
  const unitPlanTransform = useMemo(
    () => getUnitPlanTransform(activeUnit?.code, activeLevel?.index),
    [activeUnit?.code, activeLevel?.index]
  )
  const vrMode = activeUnit ? getUnitVrMode(activeUnit) : null
  const utilities = activeLevel?.index === 1 ? UTILITIES_FLOOR_1 : UTILITIES_FLOOR_2
  const utilOffset = activeLevel?.index === 1 ? 1 : 16

  const openFullFloorPlan = () => {
    const targetFloor = activeLevel?.index ?? 3
    setPreselectedFloorIndex(targetFloor)
    if (activeUnit) setPreselectedUnitId(activeUnit.code)
    openModal('floorplan')
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="glass-surface-gold pointer-events-auto flex items-center gap-2.5 rounded-2xl px-3 py-2">
          <button
            type="button"
            onClick={closeBuildingExplorer}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-gold-500 hover:text-navy-950 active:scale-95"
            aria-label="Quay lại toàn cảnh"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h2 className="text-xs font-extrabold tracking-wide text-gold-300 uppercase sm:text-sm">
              Mô hình 3D &amp; Cắt tầng
            </h2>
            <p className="text-[10px] text-slate-300 sm:text-xs">
              {activeLevel
                ? `${activeLevel.title} • ${activeLevel.kind === 'utilities' ? `${utilities.length} tiện ích` : `${units.length} căn hộ`}`
                : 'Toàn bộ 22 tầng • Kéo để xoay, phím ↑↓ để chuyển tầng'}
            </p>
          </div>
          {activeLevel && (
            <div className="ml-1 hidden items-center gap-0.5 rounded-xl bg-white/5 p-0.5 sm:flex">
              <button
                type="button"
                onClick={() => setSelectedFloorIndex(activeLevel.index < 22 ? activeLevel.index + 1 : null)}
                aria-label="Tầng trên"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-200 transition hover:bg-white/15 hover:text-gold-300"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedFloorIndex(activeLevel.index > 1 ? activeLevel.index - 1 : 1)}
                disabled={activeLevel.index <= 1}
                aria-label="Tầng dưới"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-200 transition hover:bg-white/15 hover:text-gold-300 disabled:opacity-35"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {activeLevel?.kind === 'residential' && activeLevel.blockAHasUnits && (
            <div className="glass-surface hidden items-center gap-0.5 rounded-xl p-0.5 2xl:flex">
              {(['both', 'A', 'B'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setExplorerFocusBlock(b)}
                  className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold whitespace-nowrap transition ${
                    focusBlock === b
                      ? 'bg-gold-500 text-navy-950'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {b === 'both' ? '2 Tháp' : `Tháp ${b}`}
                </button>
              ))}
            </div>
          )}
          {activeLevel?.kind === 'residential' && (
            <button
              type="button"
              onClick={() => setExplorerShowPlan(!showPlan)}
              title={showPlan ? 'Ẩn lớp mặt bằng 2D trên sàn cắt' : 'Hiện lớp mặt bằng 2D trên sàn cắt'}
              className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                showPlan ? 'text-gold-300' : 'text-slate-300'
              }`}
            >
              {showPlan ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{showPlan ? 'Ẩn MB' : 'Hiện MB'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={cycleExplorerLighting}
            aria-label={`Đổi ánh sáng (hiện tại: ${lightPreset.label})`}
            title={`Ánh sáng: ${lightPreset.label}`}
            className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
              lighting !== 'day' ? 'bg-gold-500/20 text-gold-300 ring-1 ring-gold-400/50' : 'text-slate-100 hover:text-gold-300'
            }`}
          >
            <LightingIcon className="h-3.5 w-3.5 text-gold-400" />
            <span className="hidden xl:inline">{lightPreset.shortLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!exploded && selectedFloorIndex !== null) setSelectedFloorIndex(null)
              setExplorerExploded(!exploded)
            }}
            aria-pressed={exploded && selectedFloorIndex === null}
            title="Tách tầng 3D"
            className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
              exploded && selectedFloorIndex === null
                ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/60'
                : 'text-slate-100 hover:text-gold-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-teal-300" />
            <span className="hidden lg:inline">Tách tầng</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!detachedUnit) {
                if (selectedFloorIndex === null || activeLevel?.kind === 'utilities') {
                  setSelectedFloorIndex(10)
                }
                setExplorerDetachedUnit(true)
              } else {
                setExplorerDetachedUnit(false)
              }
            }}
            aria-pressed={detachedUnit}
            title="Tách mô hình căn hộ 3D bàn giao (không nội thất) đặt kế bên tòa nhà"
            className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
              detachedUnit ? 'bg-gold-500/25 text-gold-300 ring-1 ring-gold-400/60' : 'text-slate-100 hover:text-gold-300'
            }`}
          >
            <Box className="h-3.5 w-3.5 text-gold-400" />
            <span className="hidden sm:inline">Tách căn 3D</span>
          </button>
          {detachedUnit && (
            <>
              <button
                type="button"
                onClick={() => setExplorerFocusDetached(!focusDetached)}
                aria-pressed={focusDetached}
                title={focusDetached ? 'Xem toàn cảnh tòa nhà & căn hộ' : 'Soi sát mô hình căn hộ 3D'}
                className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                  focusDetached ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/60' : 'text-slate-100 hover:text-teal-200'
                }`}
              >
                <Focus className="h-3.5 w-3.5 text-teal-300" />
                <span className="hidden lg:inline">{focusDetached ? 'Cùng tòa nhà' : 'Soi sát căn'}</span>
              </button>
              <button
                type="button"
                onClick={() => setExplorerDetachedSpin(!detachedSpin)}
                aria-pressed={detachedSpin}
                aria-label="Tự động xoay căn hộ 3D"
                title="Tự động xoay căn hộ 3D"
                className={`glass-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 ${
                  detachedSpin ? 'bg-gold-500/25 text-gold-300 ring-1 ring-gold-400/60' : 'text-slate-200 hover:text-gold-300'
                }`}
              >
                <RotateCw className={`h-3.5 w-3.5 ${detachedSpin ? 'animate-spin' : ''}`} style={{ animationDuration: '7s' }} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCameraArActive(!cameraArActive)}
            aria-pressed={cameraArActive}
            aria-label={cameraArActive ? 'Tắt nền Camera AR' : 'Bật nền Camera AR'}
            title="Đặt mô hình 3D lên nền camera thực tế (hỗ trợ cắt tầng trên iPhone/Android)"
            className={`glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
              cameraArActive ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/60' : 'text-slate-100 hover:text-teal-200'
            }`}
          >
            {cameraArActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5 text-teal-300" />}
            <span className="hidden sm:inline">Camera AR</span>
          </button>
          <button
            type="button"
            onClick={openFullFloorPlan}
            className="glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap text-slate-100 transition hover:text-gold-300 active:scale-95"
          >
            <Grid2x2 className="h-3.5 w-3.5 text-gold-400" />
            <span>Mặt bằng 2D</span>
          </button>
          {xrSupported.ar ? (
            <button
              type="button"
              onClick={() => {
                setCameraArActive(false)
                window.dispatchEvent(new CustomEvent('fenica:enter-xr', { detail: 'ar' }))
              }}
              className="glass-pill flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/20 active:scale-95"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Sa bàn AR</span>
            </button>
          ) : canQuickLook ? (
            <a
              rel="ar"
              href={getArQuickLookUrl()}
              className="glass-pill relative flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/20 active:scale-95"
            >
              <img
                src="/images/og-fenica.webp"
                alt=""
                width={16}
                height={16}
                className="pointer-events-none absolute inset-0 h-full w-full rounded-xl opacity-0"
              />
              <Building2 className="h-3.5 w-3.5" />
              <span>Xem AR</span>
            </a>
          ) : null}
          <button
            type="button"
            onClick={triggerExplorerCamReset}
            aria-label="Đặt lại góc nhìn 3D"
            className="glass-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-200 transition hover:text-gold-300 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Middle: Left vertical elevator floor picker + Right active unit card */}
      <div className="my-2 flex min-h-0 flex-1 items-center justify-between gap-3">
        {/* Elevator rail */}
        <aside
          aria-label="Chọn tầng cắt 3D"
          className="glass-surface pointer-events-auto flex max-h-[70dvh] flex-col items-center gap-1 rounded-2xl p-1.5"
        >
          <button
            type="button"
            onClick={() => {
              setExplorerFocusBlock('both')
              setExplorerExploded(false)
              setSelectedFloorIndex(null)
            }}
            aria-pressed={selectedFloorIndex === null}
            className={`w-12 shrink-0 cursor-pointer rounded-xl py-1.5 text-[10px] font-extrabold tracking-wide uppercase transition active:scale-95 ${
              selectedFloorIndex === null
                ? 'bg-gold-500 text-navy-950 shadow'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            Toàn bộ
          </button>
          <div className="h-px w-8 shrink-0 bg-white/15" />
          <div className="custom-scrollbar flex flex-col gap-1 overflow-y-auto px-0.5 py-0.5">
            {[...BUILDING_FLOORS].reverse().map((f) => {
              const active = selectedFloorIndex === f.index
              const isUtil = f.kind === 'utilities'
              return (
                <button
                  key={f.index}
                  type="button"
                  onClick={() => {
                    setExplorerExploded(false)
                    setSelectedFloorIndex(f.index)
                  }}
                  aria-pressed={active}
                  title={f.title}
                  className={`flex h-7 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[11px] font-bold transition active:scale-95 ${
                    active
                      ? 'scale-105 bg-gold-500 text-navy-950 shadow shadow-gold-500/35'
                      : isUtil
                        ? 'bg-teal-500/15 text-teal-200 hover:bg-teal-500/30'
                        : 'bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  T{f.label}
                </button>
              )
            })}
          </div>
        </aside>

        {/* Right detail card */}
        {activeLevel && (
          <aside className="glass-surface-gold pointer-events-auto hidden max-h-[72dvh] w-[300px] flex-col gap-2.5 overflow-y-auto rounded-2xl p-3.5 transition-all duration-300 md:flex">
            {activeLevel.kind === 'utilities' ? (
              <>
                <div className="flex shrink-0 items-center justify-between border-b border-white/10 pb-1.5">
                  <h3 className="text-sm font-black text-white">Tiện ích Tầng {activeLevel.label}</h3>
                  <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-200">
                    {utilities.length} mục
                  </span>
                </div>
                <ul className="custom-scrollbar flex flex-col gap-1 overflow-y-auto pr-1 text-xs text-slate-100">
                  {utilities.map((name, i) => (
                    <li key={name + i} className="flex items-center gap-2 rounded-lg bg-navy-900/60 px-2 py-1">
                      <span className="font-mono text-[10px] font-bold text-gold-300">
                        {String(utilOffset + i).padStart(2, '0')}
                      </span>
                      <span className="truncate">{name}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={openFullFloorPlan}
                  className="mt-auto flex w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gold-500/20 px-3 py-2 text-xs font-bold text-gold-300 ring-1 ring-gold-400/40 transition hover:bg-gold-500 hover:text-navy-950"
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                  <span>Xem sơ đồ tiện ích lớn</span>
                </button>
              </>
            ) : activeUnit ? (
              <>
                <div className="flex shrink-0 items-center justify-between text-[10px] font-bold tracking-wider uppercase">
                  <span className={isHoverPreview ? 'text-teal-300' : 'text-slate-400'}>
                    {isHoverPreview ? '● Xem nhanh trên sàn' : 'Chọn căn trên sàn 3D'}
                  </span>
                  <span className="text-gold-300">{units.length} căn</span>
                </div>
                <div className="custom-scrollbar flex shrink-0 gap-1 overflow-x-auto pb-1.5">
                  {units.map((u) => (
                    <button
                      key={u.code}
                      type="button"
                      onClick={() => setPreselectedUnitId(u.code)}
                      className={`h-7 shrink-0 cursor-pointer rounded-md px-2 text-[10px] font-bold transition ${
                        activeUnit.code === u.code
                          ? 'bg-gold-500 text-navy-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {u.code}
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 flex-col gap-1 border-b border-white/10 pb-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-baseline gap-1.5">
                      <h3 className="text-lg font-black text-white">Căn {activeUnit.code}</h3>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-gold-300">
                        {fullCode}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold text-gold-300">
                        {activeUnit.type}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSavedUnit(activeLevel.index, activeUnit.code)}
                        aria-pressed={isUnitSaved}
                        aria-label={isUnitSaved ? `Bỏ lưu căn ${fullCode}` : `Lưu căn ${fullCode} để so sánh`}
                        title={isUnitSaved ? 'Bỏ lưu căn này' : 'Lưu căn để so sánh'}
                        className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border transition active:scale-90 ${
                          isUnitSaved
                            ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                            : 'border-white/15 bg-white/5 text-slate-300 hover:border-rose-400/50 hover:text-rose-200'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${isUnitSaved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-300">
                    <span>
                      Tầng {activeLevel.label} • Tháp {activeUnit.code.split('-')[0]}
                    </span>
                    <StatusBadge status={activeUnit.status} />
                  </div>
                </div>
                <div className="grid shrink-0 grid-cols-2 gap-1.5">
                  <div className="rounded-xl bg-navy-900/70 p-2">
                    <div className="text-[9px] font-semibold text-slate-400 uppercase">DT Tim tường</div>
                    <div className="text-sm font-black text-gold-300">{activeUnit.builtUpArea} m²</div>
                  </div>
                  <div className="rounded-xl bg-navy-900/70 p-2">
                    <div className="text-[9px] font-semibold text-slate-400 uppercase">DT Thông thủy</div>
                    <div className="text-sm font-black text-gold-300">{activeUnit.carpetArea} m²</div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-xl bg-navy-900/50 px-2 py-1.5 text-[10px] text-slate-100">
                    <Compass className="h-3 w-3 shrink-0 text-gold-400" />
                    <span className="truncate">{translateDirectionVi(activeUnit.direction)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-xl bg-navy-900/50 px-2 py-1.5 text-[10px] text-slate-100">
                    <MapPin className="h-3 w-3 shrink-0 text-teal-300" />
                    <span className="truncate">{translateViewVi(activeUnit.view)}</span>
                  </div>
                </div>
                {(() => {
                  const unitDetailImg = getUnitDetailImage(activeUnit)
                  return unitDetailImg ? (
                    <button
                      type="button"
                      onClick={openFullFloorPlan}
                      className="shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-white/95 p-1.5 transition hover:ring-2 hover:ring-gold-400/70"
                      title="Bấm để xem mặt bằng lớn"
                    >
                      <img
                        src={unitDetailImg}
                        alt={`Layout ${activeUnit.code}`}
                        className="max-h-36 w-full object-contain"
                      />
                    </button>
                  ) : (
                    <div className="h-32 shrink-0 rounded-xl bg-white/95" aria-hidden="true" />
                  )
                })()}
                <div className="mt-auto flex shrink-0 flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExplorerDetachedUnit(!detachedUnit)}
                    className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-[0.98] ${
                      detachedUnit
                        ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/60 hover:bg-teal-500/35'
                        : 'border border-gold-400/50 bg-gold-500/15 text-gold-200 hover:bg-gold-500/25'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    <span>{detachedUnit ? 'Thu gọn căn 3D kế bên' : 'Tách căn 3D (không nội thất)'}</span>
                  </button>
                  {detachedUnit && (
                    <div className="rounded-xl border border-white/10 bg-navy-900/75 px-2.5 py-1.5 text-[10px] text-slate-300">
                      <div className="font-bold text-gold-300">
                        Mô hình bàn giao thô • {unitModelInfo.dimensionsM[0]}×{unitModelInfo.dimensionsM[1]}m
                      </div>
                      <div>{unitModelInfo.roomsSummary}</div>
                    </div>
                  )}
                  {vrMode && (
                    <button
                      type="button"
                      onClick={() => {
                        closeBuildingExplorer()
                        navigateApp(vrMode === 'apartment-2pn' ? '/can-ho/2pn' : '/can-ho/1pn')
                      }}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 px-3 py-2 text-xs font-extrabold text-navy-950 shadow-md shadow-gold-500/20 transition hover:brightness-110 active:scale-[0.98]"
                    >
                      <Glasses className="h-3.5 w-3.5" />
                      <span>Tham quan VR 360° ({vrMode === 'apartment-2pn' ? '2PN' : '1PN+'})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openFullFloorPlan}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-navy-900/80 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-gold-400/50 hover:text-gold-300"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Xem chi tiết mặt bằng 2D</span>
                  </button>
                </div>
              </>
            ) : null}
          </aside>
        )}
      </div>

      {/* Mobile compact bottom bar when a residential floor is selected */}
      {activeLevel?.kind === 'residential' && activeUnit && (
        <div className="glass-surface-gold pointer-events-auto flex items-center justify-between gap-2 rounded-2xl px-3 py-2 md:hidden">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black text-white">Căn {activeUnit.code}</span>
              <span className="rounded bg-white/10 px-1 py-0.5 font-mono text-[9px] font-bold text-gold-300">
                {fullCode}
              </span>
              <StatusBadge status={activeUnit.status} />
            </div>
            <div className="truncate text-[10px] text-slate-300">
              {activeUnit.type} • {activeUnit.builtUpArea} m² • {translateDirectionVi(activeUnit.direction)}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExplorerDetachedUnit(!detachedUnit)}
              className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${
                detachedUnit ? 'bg-teal-500 text-navy-950' : 'border border-gold-400/50 bg-gold-500/20 text-gold-200'
              }`}
            >
              {detachedUnit ? 'Đóng 3D' : 'Tách 3D'}
            </button>
            {vrMode && (
              <button
                type="button"
                onClick={() => {
                  closeBuildingExplorer()
                  navigateApp(vrMode === 'apartment-2pn' ? '/can-ho/2pn' : '/can-ho/1pn')
                }}
                className="cursor-pointer rounded-xl bg-gold-500 px-2.5 py-1.5 text-[11px] font-extrabold text-navy-950"
              >
                VR 360°
              </button>
            )}
            <button
              type="button"
              onClick={openFullFloorPlan}
              className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white"
            >
              Chi tiết
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default { Scene, Overlay }
