import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Billboard, RoundedBox, Text, useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useAppStore, useShallow, type AppMode, type XrPanelId } from '@vr/state'
import {
  exitActiveXrSession,
  loadCubemapTier,
  loadEquirectTier,
  playXrClick,
  prefetchCubemap,
  prefetchEquirect,
  triggerXrHaptic,
  yawPitchToVec3,
} from '@vr/engine-3d'
import {
  APARTMENT_1PN_ROOMS,
  APARTMENT_2PN_ROOMS,
  BUILDING_FLOORS,
  UNIT_MODEL_CATALOG,
  VIRTUAL_ROOMS,
  ROOM_BY_ID,
  galleryManifest,
  getFloorGroup,
  getFloorLevel,
  realityScenesRaw,
  type FloorLevel,
} from '@vr/data-fenica'
import type { CubemapRoom, RealityScene } from '@vr/contracts'
import { configureBuildingGltf } from './ProjectModelScene'
import { DetachedUnitShowcase } from './DetachedUnitModel'
import {
  AR_LIGHTING_ORDER,
  AR_LIGHTING_PRESETS,
  AR_POI_PINS,
  PLAN_CENTER_RAW_X,
  PLAN_CENTER_RAW_Z,
  PLAN_RAW_D,
  PLAN_RAW_W,
  getFloorRank,
  type ArLightingMode,
  type ArPoiPin,
} from './arBuildingShared'

const realityScenes = realityScenesRaw as unknown as RealityScene[]

type GalleryCat = keyof typeof galleryManifest
const GALLERY_TABS: { id: GalleryCat; label: string }[] = [
  { id: 'phoi_canh', label: 'Phối cảnh' },
  { id: 'tien_ich', label: 'Tiện ích' },
  { id: '1pn', label: '1PN+' },
  { id: '2pn', label: '2PN' },
  { id: 'tien_do', label: 'Tiến độ' },
]

const FLOORPLAN_TABS = [
  { id: '3-7', label: 'Tầng 3-7', src: '/images/plans/plan-3-7.webp' },
  { id: '8-12a', label: 'Tầng 8-12A', src: '/images/plans/plan-8-12a.webp' },
  { id: '14-21', label: 'Tầng 14-21', src: '/images/plans/plan-14-21.webp' },
  { id: '22', label: 'Tầng 22', src: '/images/plans/plan-22.webp' },
]

const MODE_BUTTONS: { id: AppMode; label: string; route: string }[] = [
  { id: 'reality', label: 'Thực tế', route: '/' },
  { id: 'virtual', label: 'Phối cảnh VIEW', route: '/3d' },
  { id: 'apartment-1pn', label: 'Căn hộ 1PN+', route: '/can-ho/1pn' },
  { id: 'apartment-2pn', label: 'Căn hộ 2PN', route: '/can-ho/2pn' },
]

const PANEL_BUTTONS: { id: Exclude<XrPanelId, null>; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'gallery', label: 'Thư viện' },
  { id: 'floorplan', label: 'Mặt bằng' },
  { id: 'map', label: 'Bản đồ' },
  { id: 'blueprint', label: 'Hạ tầng' },
]

const NAV_COLOR = '#09121d'
const GOLD = '#e8c674'
const GOLD_BRIGHT = '#f7e1a0'
const CYAN = '#2dd4bf'
const NO_RAYCAST = () => null
const GAZE_DWELL_MS = 1050
const CLICK_DEDUP_MS = 350
const SLOW_PINCH_MAX_MS = 1400
const tmpHeadPos = new THREE.Vector3()
const tmpHeadDir = new THREE.Vector3()

const DWELL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const DWELL_FRAG = /* glsl */ `
  uniform float uProgress;
  uniform float uInner;
  uniform float uOuter;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    if (uProgress <= 0.005) discard;
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r < uInner || r > uOuter) discard;
    float angle = atan(p.x, p.y);
    if (angle < 0.0) angle += 6.28318530718;
    float norm = angle / 6.28318530718;
    if (norm > uProgress) discard;
    float edge = smoothstep(uInner, uInner + 0.04, r) * (1.0 - smoothstep(uOuter - 0.04, uOuter, r));
    gl_FragColor = vec4(uColor, 0.96 * edge);
  }
`

function isGazeEvent(e: ThreeEvent<PointerEvent>): boolean {
  const pt = (e as unknown as { pointerType?: string }).pointerType ?? e.nativeEvent?.pointerType ?? ''
  return String(pt).toLowerCase().includes('gaze')
}

/**
 * Reliable XR pointer interaction hook supporting:
 * - Instant click (controller trigger / hand pinch / mouse / touch)
 * - Slow pinch fallback (>300ms where @pmndrs/pointer-events drops `click`)
 * - Gaze dwell auto-activation (~1.05s) for headset-only users
 * - Seamless hover across multiple hit meshes (e.g. disc + floating label)
 */
function useXrInteract({
  onActivate,
  onHover,
  soundPitch = 780,
}: {
  onActivate: () => void
  onHover?: () => void
  soundPitch?: number
}) {
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const hoverCountRef = useRef(0)
  const outTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressStartRef = useRef<number | null>(null)
  const lastFiredRef = useRef(0)
  const gazeStartRef = useRef<number | null>(null)
  const gazeFiredRef = useRef(false)
  const dwellProgressRef = useRef(0)
  const onActivateRef = useRef(onActivate)
  const onHoverRef = useRef(onHover)
  onActivateRef.current = onActivate
  onHoverRef.current = onHover

  useEffect(
    () => () => {
      if (outTimerRef.current) clearTimeout(outTimerRef.current)
    },
    []
  )

  const fire = useCallback(() => {
    const now = performance.now()
    if (now - lastFiredRef.current < CLICK_DEDUP_MS) return
    lastFiredRef.current = now
    pressStartRef.current = null
    gazeStartRef.current = null
    gazeFiredRef.current = true
    dwellProgressRef.current = 0
    setPressed(false)
    playXrClick(soundPitch)
    triggerXrHaptic(0.32, 24)
    onActivateRef.current()
  }, [soundPitch])

  useFrame(() => {
    if (gazeStartRef.current !== null && !gazeFiredRef.current) {
      const elapsed = performance.now() - gazeStartRef.current
      const p = Math.min(1, elapsed / GAZE_DWELL_MS)
      dwellProgressRef.current = p
      if (p >= 1) fire()
    } else if (dwellProgressRef.current > 0) {
      dwellProgressRef.current = 0
    }
  })

  const handlers = useMemo(
    () => ({
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (outTimerRef.current) {
          clearTimeout(outTimerRef.current)
          outTimerRef.current = null
        }
        hoverCountRef.current += 1
        if (hoverCountRef.current === 1) {
          setHovered(true)
          gazeFiredRef.current = false
          triggerXrHaptic(0.09, 12)
          onHoverRef.current?.()
        }
        if (isGazeEvent(e) && gazeStartRef.current === null && !gazeFiredRef.current) {
          gazeStartRef.current = performance.now()
        }
      },
      onPointerOut: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        hoverCountRef.current = Math.max(0, hoverCountRef.current - 1)
        if (hoverCountRef.current === 0) {
          outTimerRef.current = setTimeout(() => {
            if (hoverCountRef.current === 0) {
              setHovered(false)
              setPressed(false)
              pressStartRef.current = null
              gazeStartRef.current = null
              gazeFiredRef.current = false
              dwellProgressRef.current = 0
            }
          }, 60)
        }
      },
      onPointerDown: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        setPressed(true)
        pressStartRef.current = performance.now()
        onHoverRef.current?.()
      },
      onPointerUp: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        setPressed(false)
        if (pressStartRef.current !== null && performance.now() - pressStartRef.current <= SLOW_PINCH_MAX_MS) {
          fire()
        }
        pressStartRef.current = null
      },
      onClick: (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation()
        fire()
      },
    }),
    [fire]
  )

  return { hovered, pressed, dwellProgressRef, handlers }
}

function SpatialPill({
  position,
  width = 0.24,
  height = 0.068,
  label,
  active = false,
  tone = 'default',
  fontSize = 0.022,
  onClick,
  onHover,
}: {
  position: [number, number, number]
  width?: number
  height?: number
  label: string
  active?: boolean
  tone?: 'default' | 'cyan' | 'danger'
  fontSize?: number
  onClick: () => void
  onHover?: () => void
}) {
  const { hovered, pressed, dwellProgressRef, handlers } = useXrInteract({
    onActivate: onClick,
    onHover,
    soundPitch: active ? 640 : 780,
  })
  const { highContrast, reducedMotion } = useAppStore(
    useShallow((s) => ({ highContrast: s.highContrast, reducedMotion: s.reducedMotion }))
  )
  const dwellBarRef = useRef<THREE.Mesh>(null)
  const bg = highContrast
    ? active
      ? tone === 'cyan'
        ? '#5eead4'
        : '#f7e1a0'
      : tone === 'danger'
        ? hovered
          ? '#b91c1c'
          : '#7f1d1d'
        : hovered
          ? '#1e293b'
          : '#040a12'
    : active
      ? tone === 'cyan'
        ? '#0d9488'
        : '#d4ae6f'
      : hovered
        ? tone === 'danger'
          ? '#7f1d1d'
          : '#15293e'
        : tone === 'danger'
          ? '#3b0f14'
          : '#0c1826'
  const border = highContrast
    ? active || hovered
      ? '#ffffff'
      : tone === 'danger'
        ? '#fca5a5'
        : GOLD_BRIGHT
    : active
      ? GOLD_BRIGHT
      : hovered
        ? tone === 'cyan'
          ? CYAN
          : GOLD
        : '#ffffff'
  const textColor = highContrast
    ? active
      ? '#000000'
      : '#ffffff'
    : active
      ? '#060d16'
      : hovered
        ? GOLD_BRIGHT
        : tone === 'danger'
          ? '#fecaca'
          : '#f1f5f9'
  const hitPad = Math.min(0.024, height * 0.28)
  // visionOS HIG: ensure generous minimum spatial hit target (~60pt angular equivalent)
  const hitW = Math.max(0.082, width + hitPad)
  const hitH = Math.max(0.068, height + hitPad)
  const scale = reducedMotion ? 1 : pressed ? 0.96 : hovered ? 1.05 : 1

  useFrame(() => {
    const bar = dwellBarRef.current
    if (!bar) return
    const p = dwellProgressRef.current
    bar.visible = p > 0.01
    if (bar.visible) {
      bar.scale.x = Math.max(0.001, p)
      bar.position.x = -((width - 0.02) * (1 - p)) * 0.5
    }
  })

  return (
    <group position={position} scale={scale}>
      <RoundedBox
        args={[width + (highContrast ? 0.014 : 0.008), height + (highContrast ? 0.014 : 0.008), 0.001]}
        radius={height * 0.45}
        smoothness={4}
        position={[0, 0, -0.0004]}
        raycast={NO_RAYCAST}
      >
        <meshBasicMaterial color={border} transparent={!highContrast} opacity={highContrast ? 1 : active ? 0.95 : hovered ? 0.85 : 0.28} />
      </RoundedBox>
      <RoundedBox args={[width, height, 0.0015]} radius={height * 0.44} smoothness={4} position={[0, 0, 0.0009]} raycast={NO_RAYCAST}>
        <meshBasicMaterial color={bg} transparent={!highContrast} opacity={highContrast ? 1 : active ? 0.98 : 0.94} />
      </RoundedBox>
      <Text
        position={[0, 0, 0.008]}
        fontSize={fontSize}
        color={textColor}
        anchorX="center"
        anchorY="middle"
        maxWidth={width - 0.02}
        overflowWrap="normal"
        whiteSpace="nowrap"
        clipRect={[-(width - 0.016) / 2, -height / 2, (width - 0.016) / 2, height / 2]}
        raycast={NO_RAYCAST}
      >
        {label}
      </Text>
      {/* Non-color active state indicator bar (Apple HIG: Differentiate Without Color) */}
      {active && (
        <mesh position={[0, -height * 0.36, 0.009]} raycast={NO_RAYCAST}>
          <planeGeometry args={[Math.max(0.018, Math.min(width * 0.42, 0.1)), Math.max(0.0035, height * 0.065)]} />
          <meshBasicMaterial color={highContrast ? '#000000' : '#09121d'} depthWrite={false} />
        </mesh>
      )}
      {/* Gaze dwell progress bar along pill bottom edge */}
      <mesh ref={dwellBarRef} position={[0, -height * 0.38, 0.01]} visible={false} raycast={NO_RAYCAST}>
        <planeGeometry args={[Math.max(0.02, width - 0.02), Math.max(0.005, height * 0.09)]} />
        <meshBasicMaterial color={GOLD_BRIGHT} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      {/* Invisible oversized front hit plane so <Text> never intercepts VR rays */}
      <mesh position={[0, 0, 0.015]} {...handlers}>
        <planeGeometry args={[hitW, hitH]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Loads any WebP/PNG or rasterizes SVG into a crisp Three.js Texture for Spatial Panels */
function useSpatialTexture(src: string | null) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  const [aspect, setAspect] = useState(16 / 10)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
    if (!src) {
      setTex(null)
      return
    }
    let cancelled = false
    let created: THREE.Texture | null = null
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onerror = () => {
      if (!cancelled) setFailed(true)
    }
    img.onload = () => {
      if (cancelled) return
      const w = img.naturalWidth || 1600
      const h = img.naturalHeight || 1000
      setAspect(w / h)
      if (src.endsWith('.svg')) {
        const canvas = document.createElement('canvas')
        canvas.width = 2048
        canvas.height = Math.round(2048 * (h / w))
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.fillStyle = NAV_COLOR
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        }
        created = new THREE.CanvasTexture(canvas)
      } else {
        created = new THREE.Texture(img)
      }
      created.colorSpace = THREE.SRGBColorSpace
      created.minFilter = THREE.LinearFilter
      created.magFilter = THREE.LinearFilter
      created.needsUpdate = true
      setTex(created)
    }
    img.src = src
    return () => {
      cancelled = true
      created?.dispose()
    }
  }, [src])

  return { tex, aspect, failed }
}

/** Faces the viewer's world-space eye position every frame (more reliable than Billboard with ArrayCamera + XROrigin rotation) */
function HeadFacing({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    if (!ref.current) return
    camera.getWorldPosition(tmpHeadPos)
    ref.current.lookAt(tmpHeadPos)
  })
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  )
}

/** 3D Spatial Hotspots for Reality, Virtual 3D, and Apartment 1PN+/2PN inside VR */
function SpatialHotspots() {
  const { mode, realitySceneId, virtualRoomId, apartmentRoomId, showHotspots, setVirtualRoomId, setApartmentRoomId, setRealitySceneId, setXrPanel, triggerSceneTransition } =
    useAppStore(
      useShallow((s) => ({
        mode: s.mode,
        realitySceneId: s.realitySceneId,
        virtualRoomId: s.virtualRoomId,
        apartmentRoomId: s.apartmentRoomId,
        showHotspots: s.showHotspots,
        setVirtualRoomId: s.setVirtualRoomId,
        setApartmentRoomId: s.setApartmentRoomId,
        setRealitySceneId: s.setRealitySceneId,
        setXrPanel: s.setXrPanel,
        triggerSceneTransition: s.triggerSceneTransition,
      }))
    )
  const rootRef = useRef<THREE.Group>(null)

  // Center hotspots on the viewer's actual eye position (e.g. y ≈ 1.6m standing / 1.2m seated in local-floor WebXR)
  // so every marker sits at the exact (yaw, pitch) angle in the 360° panorama with zero parallax error.
  useFrame(({ camera }) => {
    if (!rootRef.current) return
    camera.getWorldPosition(tmpHeadPos)
    rootRef.current.position.copy(tmpHeadPos)
  })

  const visibleRealityHotspots = useMemo(() => {
    if (mode !== 'reality') return []
    const scene = realityScenes.find((s) => s.id === realitySceneId) || realityScenes[0]
    // Sort by priority: scene jumps -> Metro stations -> highlighted -> standard landmarks
    const sorted = [...scene.hotspots].sort((a, b) => {
      const score = (h: (typeof scene.hotspots)[number]) =>
        h.targetSceneId ? 4 : /ga\s+(an phú|s12)/i.test(h.title) ? 3 : h.textColor ? 2 : 1
      return score(b) - score(a)
    })
    const placed: { yaw: number; pitch: number }[] = []
    return sorted.filter((h) => {
      const v = new THREE.Vector3(...h.position).normalize()
      const yaw = THREE.MathUtils.radToDeg(Math.atan2(v.x, -v.z))
      const pitch = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)))
      const isVip = Boolean(h.targetSceneId) || /ga\s+(an phú|s12)/i.test(h.title)
      if (!isVip) {
        const collides = placed.some((p) => {
          let dy = Math.abs(yaw - p.yaw)
          if (dy > 180) dy = 360 - dy
          return dy < 15 && Math.abs(pitch - p.pitch) < 6
        })
        if (collides) return false
      }
      placed.push({ yaw, pitch })
      return true
    })
  }, [mode, realitySceneId])

  if (!showHotspots) return null

  if (mode === 'reality') {
    return (
      <group ref={rootRef} name="xr-reality-hotspots">
        {visibleRealityHotspots.map((h) => {
          const v = new THREE.Vector3(...h.position).normalize().multiplyScalar(22)
          const isMetro = /ga\s+(an phú|s12)/i.test(h.title)
          const pillW = Math.max(isMetro ? 3.8 : 2.6, Math.min(4.8, h.title.length * 0.135 + 1.05))
          return (
            <HeadFacing key={h.id} position={[v.x, v.y, v.z]}>
              <SpatialPill
                position={[0, 0, 0]}
                width={pillW}
                height={isMetro ? 0.82 : 0.62}
                fontSize={isMetro ? 0.25 : 0.2}
                label={isMetro ? `● ${h.title}` : h.title}
                tone={isMetro ? 'cyan' : 'default'}
                active={isMetro}
                onClick={() => {
                  if (h.targetSceneId) setRealitySceneId(h.targetSceneId)
                  else if (isMetro) setXrPanel('blueprint')
                }}
              />
            </HeadFacing>
          )
        })}
      </group>
    )
  }

  const room = ROOM_BY_ID[mode === 'virtual' ? virtualRoomId : apartmentRoomId]
  if (!room) return null

  return (
    <group ref={rootRef} name="xr-room-hotspots">
      {room.hotspots.map((h) => {
        const [x, y, z] = yawPitchToVec3(h.yaw, h.pitch, 4.6)
        const target = ROOM_BY_ID[h.targetRoomId]
        return (
          <HeadFacing key={h.id} position={[x, y, z]}>
            <SpatialNavNode
              label={h.label}
              onHover={() => {
                if (target) prefetchCubemap(target.basePath, undefined, true)
              }}
              onClick={() => {
                if (!target) return
                triggerSceneTransition({
                  label: target.name,
                  preload: () => loadCubemapTier(target.basePath, 'preview'),
                  onMidpoint: () => {
                    if (target.group === 'virtual') setVirtualRoomId(target.id as typeof virtualRoomId)
                    else setApartmentRoomId(target.id)
                  },
                })
              }}
            />
          </HeadFacing>
        )
      })}
    </group>
  )
}

function SpatialNavNode({
  label,
  onClick,
  onHover,
}: {
  label: string
  onClick: () => void
  onHover: () => void
}) {
  const { hovered, pressed, dwellProgressRef, handlers } = useXrInteract({
    onActivate: onClick,
    onHover,
    soundPitch: 860,
  })
  const { highContrast, reducedMotion } = useAppStore(
    useShallow((s) => ({ highContrast: s.highContrast, reducedMotion: s.reducedMotion }))
  )
  const ringRef = useRef<THREE.Mesh>(null)
  const dwellMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DWELL_VERT,
        fragmentShader: DWELL_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uProgress: { value: 0 },
          uInner: { value: 0.72 },
          uOuter: { value: 0.96 },
          uColor: { value: new THREE.Color(GOLD_BRIGHT) },
        },
      }),
    []
  )
  useEffect(() => () => dwellMat.dispose(), [dwellMat])

  useFrame(({ clock }) => {
    if (ringRef.current) {
      if (reducedMotion) {
        ringRef.current.scale.setScalar(hovered ? 1.12 : 1)
      } else {
        const pulse = 1 + Math.sin(clock.elapsedTime * 3.0) * 0.14
        ringRef.current.scale.setScalar(hovered ? 1.24 : pulse)
      }
    }
    dwellMat.uniforms.uProgress.value = dwellProgressRef.current
  })

  const labelW = Math.max(0.84, label.length * 0.082 + 0.3)
  const labelH = 0.22
  const nodeScale = reducedMotion ? 1 : pressed ? 0.94 : hovered ? 1.14 : 1

  return (
    <group scale={nodeScale}>
      {/* Pulsing gold outer ring */}
      <mesh ref={ringRef} position={[0, 0, -0.008]} renderOrder={50} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.18, 0.23, 32]} />
        <meshBasicMaterial color={GOLD_BRIGHT} transparent opacity={hovered ? 0.95 : 0.62} depthWrite={false} />
      </mesh>
      {/* Gaze dwell circular progress ring (fills smoothly over 1.05s) */}
      <mesh position={[0, 0, 0.012]} material={dwellMat} renderOrder={52} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.66, 0.66]} />
      </mesh>
      {/* Core waypoint disc */}
      <mesh renderOrder={51} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.17, 32]} />
        <meshBasicMaterial color={hovered ? GOLD_BRIGHT : '#d4ae6f'} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      {/* Upward chevron */}
      <Text position={[0, 0.006, 0.015]} fontSize={0.145} color="#060d16" anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
        ▲
      </Text>
      {/* Floating label pill */}
      <group position={[0, 0.38, 0]}>
        <RoundedBox args={[labelW + (highContrast ? 0.036 : 0.02), labelH + (highContrast ? 0.036 : 0.02), 0.003]} radius={0.1} smoothness={4} position={[0, 0, -0.002]} raycast={NO_RAYCAST}>
          <meshBasicMaterial color={highContrast ? '#ffffff' : hovered ? GOLD_BRIGHT : '#ffffff'} transparent={!highContrast} opacity={highContrast ? 1 : hovered ? 0.95 : 0.32} depthWrite={false} />
        </RoundedBox>
        <RoundedBox args={[labelW, labelH, 0.005]} radius={0.09} smoothness={4} position={[0, 0, 0.001]} raycast={NO_RAYCAST}>
          <meshBasicMaterial color={highContrast ? '#040a12' : hovered ? '#10243a' : '#09121d'} transparent={!highContrast} opacity={highContrast ? 1 : 0.94} depthWrite={false} />
        </RoundedBox>
        <Text position={[0, 0, 0.012]} fontSize={0.1} color={highContrast ? '#ffffff' : hovered ? GOLD_BRIGHT : '#f8fafc'} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
          {label}
        </Text>
      </group>
      {/* Generous invisible front hit targets covering both the waypoint disc and the label pill */}
      <mesh position={[0, 0, 0.035]} {...handlers}>
        <circleGeometry args={[0.46, 24]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.38, 0.035]} {...handlers}>
        <planeGeometry args={[labelW + 0.16, labelH + 0.16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Floating visionOS-style glass panel for Gallery, Overview, Floorplan, Map & Blueprint inside VR */
function SpatialFloatingPanel() {
  const {
    xrMode,
    xrPanel,
    setXrPanel,
    highContrast,
    reducedMotion,
    setHighContrastOverride,
    setReducedMotionOverride,
    announce,
  } = useAppStore(
    useShallow((s) => ({
      xrMode: s.xrMode,
      xrPanel: s.xrPanel,
      setXrPanel: s.setXrPanel,
      highContrast: s.highContrast,
      reducedMotion: s.reducedMotion,
      setHighContrastOverride: s.setHighContrastOverride,
      setReducedMotionOverride: s.setReducedMotionOverride,
      announce: s.announce,
    }))
  )
  const [cat, setCat] = useState<GalleryCat>('phoi_canh')
  const [imgIdx, setImgIdx] = useState(0)
  const [floorIdx, setFloorIdx] = useState(0)

  const galleryNums = galleryManifest[cat] || []
  const safeImgIdx = galleryNums.length ? ((imgIdx % galleryNums.length) + galleryNums.length) % galleryNums.length : 0

  const imageSrc =
    xrPanel === 'gallery' && galleryNums[safeImgIdx] !== undefined
      ? `/images/gallery/${cat}/${galleryNums[safeImgIdx]}.webp`
      : xrPanel === 'floorplan'
        ? FLOORPLAN_TABS[floorIdx]?.src || null
        : xrPanel === 'map'
          ? '/images/location-map.svg'
          : xrPanel === 'blueprint'
            ? '/blueprint/ha-tang.webp'
            : null

  const { tex, aspect, failed } = useSpatialTexture(imageSrc)

  if (!xrPanel) return null

  const PW = 2.15
  const PH = 1.32
  const maxImgW = PW - 0.18
  const maxImgH = xrPanel === 'gallery' || xrPanel === 'floorplan' ? PH - 0.34 : PH - 0.22
  const imgW = Math.min(maxImgW, maxImgH * aspect)
  const imgH = imgW / aspect

  const title =
    xrPanel === 'overview'
      ? 'Tổng quan dự án Fenica'
      : xrPanel === 'gallery'
        ? `Thư viện hình ảnh (${String(safeImgIdx + 1).padStart(2, '0')} / ${String(galleryNums.length).padStart(2, '0')})`
        : xrPanel === 'floorplan'
          ? 'Mặt bằng điển hình'
          : xrPanel === 'map'
            ? 'Sơ đồ vị trí kết nối'
            : 'Hạ tầng & Quy hoạch Metro số 1'

  const isAr = xrMode === 'ar'
  const panelPos: [number, number, number] = isAr ? [0, 0.56, -2.05] : [0, 0.14, -2.0]

  return (
    <group position={panelPos}>
      {/* Outer gold glow border */}
      <RoundedBox args={[PW + (highContrast ? 0.028 : 0.02), PH + (highContrast ? 0.028 : 0.02), 0.01]} radius={0.075} smoothness={4} position={[0, 0, -0.008]} raycast={NO_RAYCAST}>
        <meshBasicMaterial color={highContrast ? GOLD_BRIGHT : GOLD} transparent={!highContrast} opacity={highContrast ? 1 : 0.45} />
      </RoundedBox>
      {/* Frosted dark-navy glass (absorbs pointer events so rays never click through onto hotspots behind the panel) */}
      <RoundedBox
        args={[PW, PH, 0.016]}
        radius={0.07}
        smoothness={4}
        onPointerOver={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <meshBasicMaterial color={highContrast ? '#040a12' : '#07101b'} transparent={!highContrast} opacity={highContrast ? 1 : 0.95} />
      </RoundedBox>

      {/* Header */}
      <Text position={[-PW / 2 + 0.1, PH / 2 - 0.085, 0.015]} fontSize={0.052} color={GOLD_BRIGHT} anchorX="left" anchorY="middle" raycast={NO_RAYCAST}>
        {title}
      </Text>
      <SpatialPill
        position={[PW / 2 - 0.11, PH / 2 - 0.085, 0.015]}
        width={0.12}
        height={0.075}
        fontSize={0.036}
        label="✕"
        tone="danger"
        onClick={() => {
          setXrPanel(null)
          announce('Đã đóng bảng thông tin')
        }}
      />

      {/* Category tabs for Gallery */}
      {xrPanel === 'gallery' && (
        <group position={[0, PH / 2 - 0.19, 0.015]}>
          {GALLERY_TABS.map((t, i) => (
            <SpatialPill
              key={t.id}
              position={[(i - (GALLERY_TABS.length - 1) / 2) * 0.3, 0, 0]}
              width={0.27}
              height={0.062}
              fontSize={0.024}
              label={`${t.label} (${galleryManifest[t.id]?.length || 0})`}
              active={cat === t.id}
              onClick={() => {
                setCat(t.id)
                setImgIdx(0)
              }}
            />
          ))}
        </group>
      )}

      {/* Floor tabs for Floorplan */}
      {xrPanel === 'floorplan' && (
        <group position={[0, PH / 2 - 0.19, 0.015]}>
          {FLOORPLAN_TABS.map((t, i) => (
            <SpatialPill
              key={t.id}
              position={[(i - (FLOORPLAN_TABS.length - 1) / 2) * 0.34, 0, 0]}
              width={0.31}
              height={0.062}
              fontSize={0.024}
              label={t.label}
              active={floorIdx === i}
              onClick={() => setFloorIdx(i)}
            />
          ))}
        </group>
      )}

      {/* Overview specs */}
      {xrPanel === 'overview' && (
        <group position={[0, -0.02, 0.016]}>
          {[
            ['Tên dự án', 'FENICA — Căn hộ TOD Metro số 1'],
            ['Vị trí', 'Đường Trần Quang Diệu, P. Tân Đông Hiệp, TP. Hồ Chí Minh'],
            ['Quy mô đất', '5.537 m² • 2 tháp cao 22 tầng • 579 căn hộ'],
            ['Loại hình', 'Căn hộ 1PN+ (43–50 m²), 2PN (60–66 m²) & 3PN (98,9 m²)'],
            ['Kết nối TOD', 'Ga An Phú (S11): 4 phút • Ga S12: 5 phút • KDL Hố Lang: 2 phút'],
            ['Tiện ích', 'Hồ bơi Resort, BBQ, Kid Zone, Thư viện, Nhà trẻ, Phố Shophouse'],
          ].map(([k, v], i) => (
            <group key={k} position={[0, 0.39 - i * 0.132, 0]}>
              <RoundedBox args={[PW - 0.2, 0.102, 0.006]} radius={0.026} smoothness={4} raycast={NO_RAYCAST}>
                <meshBasicMaterial color={highContrast ? '#0b1624' : '#0d1c2d'} transparent={!highContrast} opacity={highContrast ? 1 : 0.92} />
              </RoundedBox>
              <Text position={[-(PW - 0.28) / 2, 0, 0.01]} fontSize={0.036} color={highContrast ? GOLD_BRIGHT : GOLD} anchorX="left" anchorY="middle" raycast={NO_RAYCAST}>
                {k}
              </Text>
              <Text position={[-0.36, 0, 0.01]} fontSize={0.039} color={highContrast ? '#ffffff' : '#f8fafc'} anchorX="left" anchorY="middle" maxWidth={1.28} raycast={NO_RAYCAST}>
                {v}
              </Text>
            </group>
          ))}
          {/* In-session Accessibility quick toggles (Apple HIG: Increase Contrast / Reduce Motion) */}
          <group position={[0, -0.46, 0.004]}>
            <SpatialPill
              position={[-0.24, 0, 0]}
              width={0.44}
              height={0.072}
              fontSize={0.026}
              label={`Tương phản cao: ${highContrast ? 'Bật' : 'Tắt'}`}
              active={highContrast}
              onClick={() => {
                const next = !highContrast
                setHighContrastOverride(next)
                announce(next ? 'Đã bật chế độ tương phản cao' : 'Đã tắt chế độ tương phản cao')
              }}
            />
            <SpatialPill
              position={[0.24, 0, 0]}
              width={0.44}
              height={0.072}
              fontSize={0.026}
              label={`Giảm chuyển động: ${reducedMotion ? 'Bật' : 'Tắt'}`}
              active={reducedMotion}
              onClick={() => {
                const next = !reducedMotion
                setReducedMotionOverride(next)
                announce(next ? 'Đã bật giảm chuyển động' : 'Đã tắt giảm chuyển động')
              }}
            />
          </group>
        </group>
      )}

      {/* Image display for Gallery / Floorplan / Map / Blueprint */}
      {imageSrc && (
        <group position={[0, xrPanel === 'gallery' || xrPanel === 'floorplan' ? -0.11 : -0.05, 0.015]}>
          {tex ? (
            <mesh raycast={NO_RAYCAST}>
              <planeGeometry args={[imgW, imgH]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
          ) : (
            <Text fontSize={0.04} color={failed ? '#fca5a5' : highContrast ? '#ffffff' : '#94a3b8'} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
              {failed ? 'Không thể tải hình ảnh' : 'Đang tải hình ảnh...'}
            </Text>
          )}
          {xrPanel === 'gallery' && (
            <>
              <SpatialPill
                position={[-PW / 2 + 0.12, 0, 0.02]}
                width={0.12}
                height={0.12}
                fontSize={0.05}
                label="‹"
                onClick={() => setImgIdx((n) => n - 1)}
              />
              <SpatialPill
                position={[PW / 2 - 0.12, 0, 0.02]}
                width={0.12}
                height={0.12}
                fontSize={0.05}
                label="›"
                onClick={() => setImgIdx((n) => n + 1)}
              />
            </>
          )}
        </group>
      )}
    </group>
  )
}

function ArCutPlanTexture({ imageUrl, y, opacity }: { imageUrl: string; y: number; opacity: number }) {
  const texture = useTexture(imageUrl)
  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true
  }, [texture])
  return (
    <mesh position={[PLAN_CENTER_RAW_X, y, PLAN_CENTER_RAW_Z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={18} raycast={NO_RAYCAST}>
      <planeGeometry args={[PLAN_RAW_W, PLAN_RAW_D]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

function ArCutSlabOverlay({ level, showPlan }: { level: FloorLevel; showPlan: boolean }) {
  const cutY = level.yMax + 4
  const showTex = showPlan && Boolean(level.overlayImage)
  if (level.kind !== 'residential' || !showTex) return null
  return (
    <group name="ar-cut-slab">
      <Suspense fallback={null}>
        <ArCutPlanTexture imageUrl={level.overlayImage!} y={cutY} opacity={0.92} />
      </Suspense>
    </group>
  )
}

function ArPoiBadge({
  poi,
  position,
  active,
  onSelect,
}: {
  poi: ArPoiPin
  position: [number, number, number]
  active: boolean
  onSelect: (poi: ArPoiPin) => void
}) {
  const { hovered, handlers } = useXrInteract({
    onActivate: () => onSelect(poi),
    soundPitch: active ? 680 : 880,
  })
  const badgeW = Math.max(0.115, poi.label.length * 0.011 + 0.036)
  return (
    <group position={position}>
      {/* Stem pin dropping gently onto the roof/courtyard */}
      <mesh position={[0, -0.024, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.0018, 0.0018, 0.048, 8]} />
        <meshBasicMaterial color={active || hovered ? GOLD_BRIGHT : poi.accent} transparent opacity={0.88} />
      </mesh>
      <mesh position={[0, -0.048, 0]} raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.0055, 10, 10]} />
        <meshBasicMaterial color={poi.accent} toneMapped={false} />
      </mesh>
      <Billboard position={[0, 0.006, 0]}>
        <group scale={active ? 1.12 : hovered ? 1.07 : 1}>
          <RoundedBox args={[badgeW + 0.01, 0.036, 0.003]} radius={0.014} smoothness={3} position={[0, 0, -0.002]} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={active || hovered ? GOLD_BRIGHT : poi.accent} transparent opacity={active ? 1 : 0.78} />
          </RoundedBox>
          <RoundedBox args={[badgeW, 0.03, 0.005]} radius={0.012} smoothness={3} {...handlers}>
            <meshBasicMaterial color={active ? '#16283d' : hovered ? '#102033' : '#060e18'} transparent opacity={0.94} />
          </RoundedBox>
          <Text position={[0, 0, 0.006]} fontSize={0.0145} color={active ? GOLD_BRIGHT : '#f8fafc'} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            {poi.label}
          </Text>
        </group>
      </Billboard>
    </group>
  )
}

/** AR Tabletop Scale Model of the Fenica twin towers (supports 22-floor slicing, exploded stack, POI pins & drag-to-rotate) */
function ArTabletopModelInner({
  spin,
  scaleMult,
  targetYaw,
  selectedFloor,
  exploded,
  showPlan,
  showPois,
  activePoiId,
  onSelectPoi,
  onDragYaw,
}: {
  spin: boolean
  scaleMult: number
  targetYaw: number
  selectedFloor: number | null
  exploded: boolean
  showPlan: boolean
  showPois: boolean
  activePoiId: string | null
  onSelectPoi: (poi: ArPoiPin) => void
  onDragYaw: (deltaRad: number) => void
}) {
  const gl = useThree((s) => s.gl)
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const gltf = useGLTF('/models/project.glb', false, false, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder)
  })
  const groupRef = useRef<THREE.Group>(null)
  const spinYawRef = useRef(0)
  const smoothManualRef = useRef(targetYaw)
  const nodesRef = useRef<{ obj: THREE.Object3D; rank: number; baseY: number }[]>([])
  const dragRef = useRef<{ active: boolean; lastX: number; moved: boolean }>({ active: false, lastX: 0, moved: false })

  const activeLevel = useMemo(
    () => (selectedFloor !== null ? getFloorLevel(selectedFloor) : null),
    [selectedFloor]
  )

  const { centeredScale, centerOffset } = useMemo(() => {
    configureBuildingGltf(gltf.scene, gl)
    const list: { obj: THREE.Object3D; rank: number; baseY: number }[] = []
    for (const child of gltf.scene.children) {
      const rank = getFloorRank(child.name)
      if (rank !== null) {
        if (typeof child.userData.__baseY !== 'number') {
          child.userData.__baseY = child.position.y
        }
        child.traverse((sub) => {
          if (sub !== child) {
            sub.visible = true
            if (typeof sub.userData.__baseY === 'number') sub.position.y = sub.userData.__baseY
          }
          if ((sub as THREE.Mesh).isMesh) sub.frustumCulled = false
        })
        child.visible = true
        child.position.y = child.userData.__baseY as number
        list.push({ obj: child, rank, baseY: child.userData.__baseY as number })
      }
    }
    nodesRef.current = list
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = 0.68 / maxDim
    return {
      centeredScale: s,
      centerOffset: new THREE.Vector3(-center.x * s, -box.min.y * s, -center.z * s),
    }
  }, [gltf.scene, gl])

  // Restore all floor nodes to resting positions when leaving AR
  useEffect(() => {
    return () => {
      for (const { obj, baseY } of nodesRef.current) {
        obj.visible = true
        obj.position.y = baseY
        obj.traverse((sub) => {
          if ((sub as THREE.Mesh).isMesh) sub.frustumCulled = true
        })
      }
    }
  }, [])

  // Instant update when Reduce Motion is enabled
  useEffect(() => {
    if (!reducedMotion) return
    for (const { obj, rank, baseY } of nodesRef.current) {
      const keep = selectedFloor === null ? true : rank <= selectedFloor - 1
      obj.visible = keep
      obj.position.y = baseY + (selectedFloor === null && exploded ? rank * 14 : 0)
    }
  }, [selectedFloor, exploded, reducedMotion])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (spin && !dragRef.current.active) {
      spinYawRef.current += dt * 0.35
    }
    if (reducedMotion) {
      smoothManualRef.current = targetYaw
    } else {
      smoothManualRef.current = THREE.MathUtils.lerp(smoothManualRef.current, targetYaw, 1 - Math.exp(-10 * dt))
    }
    if (groupRef.current) {
      groupRef.current.rotation.y = spinYawRef.current + smoothManualRef.current
    }
    if (!reducedMotion && nodesRef.current.length > 0) {
      const alpha = 1 - Math.exp(-18 * dt)
      for (const { obj, rank, baseY } of nodesRef.current) {
        const keep = selectedFloor === null ? true : rank <= selectedFloor - 1
        const explodeOffset = selectedFloor === null && exploded ? rank * 14 : 0
        const targetY = baseY + (keep ? explodeOffset : 48)
        if (keep && !obj.visible) {
          obj.visible = true
          obj.position.y = baseY + 24
        }
        if (obj.visible) {
          const nextY = THREE.MathUtils.lerp(obj.position.y, targetY, alpha)
          obj.position.y = Math.abs(nextY - targetY) < 0.25 ? targetY : nextY
          if (!keep && obj.position.y > baseY + 34) {
            obj.visible = false
            obj.position.y = baseY + 48
          }
        }
      }
    }
  })

  return (
    <group ref={groupRef} scale={scaleMult}>
      {/* Lightweight invisible turntable drag ring (below POI pins so pins remain clickable) */}
      <mesh
        position={[0, 0.015, 0]}
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: e.point.x, moved: false }
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return
          const dx = e.point.x - dragRef.current.lastX
          if (!dragRef.current.moved && Math.abs(dx) < 0.008) return
          dragRef.current.moved = true
          dragRef.current.lastX = e.point.x
          onDragYaw(dx * 4.4)
        }}
        onPointerUp={() => {
          dragRef.current.active = false
        }}
        onPointerLeave={() => {
          dragRef.current.active = false
        }}
      >
        <cylinderGeometry args={[0.42, 0.44, 0.08, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <group scale={centeredScale} position={centerOffset}>
        <primitive object={gltf.scene} />
        {activeLevel && <ArCutSlabOverlay level={activeLevel} showPlan={showPlan} />}
      </group>
      {/* Floating interactive POI pins (visible when viewing full/exploded tower) */}
      {showPois &&
        selectedFloor === null &&
        AR_POI_PINS.map((poi) => {
          const extraRawY = exploded ? ((poi.floorIndex ?? 22) - 1) * 14 : 0
          const px = poi.rawPos[0] * centeredScale + centerOffset.x
          const py = (poi.rawPos[1] + extraRawY) * centeredScale + centerOffset.y + 0.048
          const pz = poi.rawPos[2] * centeredScale + centerOffset.z
          return (
            <ArPoiBadge
              key={poi.id}
              poi={poi}
              position={[px, py, pz]}
              active={activePoiId === poi.id}
              onSelect={onSelectPoi}
            />
          )
        })}
    </group>
  )
}

function useContactShadowTexture() {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 128)
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)')
      grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.24)')
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 256, 256)
    }
    const t = new THREE.CanvasTexture(canvas)
    t.needsUpdate = true
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

const AR_QUICK_FLOORS: { label: string; value: number | null }[] = [
  { label: 'Toàn bộ', value: null },
  { label: 'T22', value: 22 },
  { label: 'T15', value: 15 },
  { label: 'T10', value: 10 },
  { label: 'T3', value: 3 },
  { label: 'T2', value: 2 },
]

function ArTabletopShowcase() {
  const { reducedMotion, highContrast, announce, selectedFloorIndex, setSelectedFloorIndex, xrPanel, setXrPanel } =
    useAppStore(
      useShallow((s) => ({
        reducedMotion: s.reducedMotion,
        highContrast: s.highContrast,
        announce: s.announce,
        selectedFloorIndex: s.selectedFloorIndex,
        setSelectedFloorIndex: s.setSelectedFloorIndex,
        xrPanel: s.xrPanel,
        setXrPanel: s.setXrPanel,
      }))
    )
  const [spin, setSpin] = useState(() => !reducedMotion)
  const [scaleMult, setScaleMult] = useState(1)
  const [manualYaw, setManualYaw] = useState(0)
  const [showCoaching, setShowCoaching] = useState(true)
  const [exploded, setExploded] = useState(false)
  const [showPlan, setShowPlan] = useState(true)
  const [showPois, setShowPois] = useState(true)
  const [lighting, setLighting] = useState<ArLightingMode>('day')
  const [activePoi, setActivePoi] = useState<ArPoiPin | null>(null)
  const [heightOffset, setHeightOffset] = useState(0)
  const [detachedUnitOpen, setDetachedUnitOpen] = useState(false)
  const [detachedUnitIdx, setDetachedUnitIdx] = useState(1) // Default: 1PN+ (signature unit)
  const stageRef = useRef<THREE.Group>(null)
  const buildingSlideRef = useRef<THREE.Group>(null)
  const shadowTex = useContactShadowTexture()
  const activeUnitModel = UNIT_MODEL_CATALOG[detachedUnitIdx] ?? UNIT_MODEL_CATALOG[0]

  const lightPreset = AR_LIGHTING_PRESETS[lighting]
  const activeLevel = useMemo(
    () => (selectedFloorIndex !== null ? getFloorLevel(selectedFloorIndex) : null),
    [selectedFloorIndex]
  )
  const activeGroup = useMemo(
    () => (activeLevel?.groupId ? getFloorGroup(activeLevel.groupId) : null),
    [activeLevel?.groupId]
  )

  // Pause automatic spin if the user turns on Reduce Motion mid-session
  useEffect(() => {
    if (reducedMotion) setSpin(false)
  }, [reducedMotion])

  // Brief Apple HIG AR onboarding hint — auto-dismisses after 6s or first control interaction
  useEffect(() => {
    if (!showCoaching) return
    const timer = window.setTimeout(() => setShowCoaching(false), 6000)
    return () => window.clearTimeout(timer)
  }, [showCoaching])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    if (stageRef.current) {
      stageRef.current.position.y = reducedMotion
        ? heightOffset
        : THREE.MathUtils.lerp(stageRef.current.position.y, heightOffset, 1 - Math.exp(-8 * dt))
    }
    if (buildingSlideRef.current) {
      const targetX = detachedUnitOpen ? -0.2 : 0
      buildingSlideRef.current.position.x = reducedMotion
        ? targetX
        : THREE.MathUtils.lerp(buildingSlideRef.current.position.x, targetX, 1 - Math.exp(-8 * dt))
    }
  })

  const stepRotate = (deltaDeg: number) => {
    setShowCoaching(false)
    setSpin(false)
    setManualYaw((y) => y + THREE.MathUtils.degToRad(deltaDeg))
    announce(`Đã xoay sa bàn ${deltaDeg > 0 ? 'phải' : 'trái'} ${Math.abs(deltaDeg)} độ`)
  }

  const handleDragYaw = useCallback((deltaRad: number) => {
    setShowCoaching(false)
    setSpin(false)
    setManualYaw((y) => y + deltaRad)
  }, [])

  const selectFloor = (next: number | null) => {
    setShowCoaching(false)
    setExploded(false)
    setActivePoi(null)
    setSelectedFloorIndex(next)
    if (next === null) {
      announce('Đang hiển thị toàn bộ 22 tầng')
    } else {
      const lvl = getFloorLevel(next)
      announce(`Đã cắt mô hình đến ${lvl?.title ?? `Tầng ${next}`}`)
    }
  }

  const stepFloor = (delta: 1 | -1) => {
    if (selectedFloorIndex === null) {
      selectFloor(delta > 0 ? 1 : BUILDING_FLOORS.length)
      return
    }
    const next = selectedFloorIndex + delta
    if (next > BUILDING_FLOORS.length || next < 1) {
      selectFloor(null)
    } else {
      selectFloor(next)
    }
  }

  const cycleLighting = () => {
    setShowCoaching(false)
    setLighting((prev) => {
      const idx = (AR_LIGHTING_ORDER.indexOf(prev) + 1) % AR_LIGHTING_ORDER.length
      const next = AR_LIGHTING_ORDER[idx]
      announce(`Đã chuyển ánh sáng sa bàn sang ${AR_LIGHTING_PRESETS[next].label}`)
      return next
    })
  }

  const handleSelectPoi = useCallback(
    (poi: ArPoiPin) => {
      setShowCoaching(false)
      setActivePoi((prev) => (prev?.id === poi.id ? null : poi))
      announce(`${poi.label} — ${poi.subtitle}`)
    },
    [announce]
  )

  const floorStatusText = activeLevel
    ? activeLevel.kind === 'utilities'
      ? `${activeLevel.title} • Tiện ích`
      : `${activeLevel.title} • ${activeGroup?.units.length ?? 0} căn`
    : exploded
      ? 'Chế độ tách tầng 3D'
      : 'Toàn bộ 22 tầng'

  const showWings = xrPanel === null

  return (
    <group position={[0, -0.26, -1.25]}>
      <hemisphereLight args={lightPreset.hemi} />
      <directionalLight position={lightPreset.key.position} intensity={lightPreset.key.intensity} color={lightPreset.key.color} />
      <directionalLight position={lightPreset.rim.position} intensity={lightPreset.rim.intensity} color={lightPreset.rim.color} />
      {lightPreset.ambientAccent.intensity > 0 && (
        <pointLight
          position={[0, 0.14 + heightOffset, 0]}
          color={lightPreset.ambientAccent.color}
          intensity={lightPreset.ambientAccent.intensity * scaleMult}
          distance={1.6}
          decay={2}
        />
      )}

      {/* Movable tabletop stage (responds to height nudge while keeping ornament row 1 locked for TC-34) */}
      <group ref={stageRef}>
        <group ref={buildingSlideRef}>
          {/* Soft radial contact shadow grounding the 3D volume onto real-world surfaces (Apple HIG AR Feedback) */}
          <mesh position={[0, -0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <planeGeometry args={[1.18 * scaleMult, 1.18 * scaleMult]} />
            <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
          </mesh>
          <Suspense
            fallback={
              <group position={[0, 0.16, 0]}>
                <RoundedBox args={[0.52, 0.08, 0.01]} radius={0.035} smoothness={4} raycast={NO_RAYCAST}>
                  <meshBasicMaterial color="#071220" transparent opacity={0.94} />
                </RoundedBox>
                <Text position={[0, 0, 0.01]} fontSize={0.026} color={GOLD_BRIGHT} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
                  Đang tải sa bàn 3D...
                </Text>
              </group>
            }
          >
            <ArTabletopModelInner
              spin={spin}
              scaleMult={scaleMult}
              targetYaw={manualYaw}
              selectedFloor={selectedFloorIndex}
              exploded={exploded}
              showPlan={showPlan}
              showPois={showPois}
              activePoiId={activePoi?.id ?? null}
              onSelectPoi={handleSelectPoi}
              onDragYaw={handleDragYaw}
            />
          </Suspense>
        </group>

        {/* Detached unfurnished 3D apartment cutaway right beside the twin towers */}
        {detachedUnitOpen && (
          <group name="ar-detached-unit">
            <DetachedUnitShowcase
              modelUrl={activeUnitModel.modelUrl}
              originPos={[-0.12, 0.16 * scaleMult, 0]}
              targetPos={[0.28, 0.06, 0.08]}
              targetScale={0.032 * scaleMult}
              spin={spin}
              manualYaw={manualYaw}
              showTether
              accentColor={GOLD_BRIGHT}
            />
            {showWings && (
              <group position={[0.28, 0.25 + 0.04 * scaleMult, 0.08]}>
                <RoundedBox args={[0.36, 0.105, 0.006]} radius={0.02} smoothness={4} position={[0, 0, -0.005]} raycast={NO_RAYCAST}>
                  <meshBasicMaterial color="#060e18" transparent opacity={0.92} />
                </RoundedBox>
                <Text position={[0, 0.026, 0.005]} fontSize={0.0155} color={GOLD_BRIGHT} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
                  {activeUnitModel.label} • {activeUnitModel.areaLabel}
                </Text>
                <Text position={[0, 0.004, 0.005]} fontSize={0.0115} color="#cbd5e1" anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
                  Không nội thất • {activeUnitModel.dimensionsM[0]}×{activeUnitModel.dimensionsM[1]}m
                </Text>
                <SpatialPill
                  position={[-0.125, -0.028, 0]}
                  width={0.075}
                  height={0.034}
                  fontSize={0.014}
                  label="‹ Mẫu"
                  onClick={() => {
                    setDetachedUnitIdx((i) => {
                      const next = (i - 1 + UNIT_MODEL_CATALOG.length) % UNIT_MODEL_CATALOG.length
                      announce(`Mẫu căn 3D: ${UNIT_MODEL_CATALOG[next].label}`)
                      return next
                    })
                  }}
                />
                <SpatialPill
                  position={[0, -0.028, 0]}
                  width={0.14}
                  height={0.034}
                  fontSize={0.013}
                  tone="cyan"
                  label={`${detachedUnitIdx + 1}/${UNIT_MODEL_CATALOG.length} mẫu`}
                  onClick={() => {
                    setDetachedUnitIdx((i) => {
                      const next = (i + 1) % UNIT_MODEL_CATALOG.length
                      announce(`Mẫu căn 3D: ${UNIT_MODEL_CATALOG[next].label}`)
                      return next
                    })
                  }}
                />
                <SpatialPill
                  position={[0.125, -0.028, 0]}
                  width={0.075}
                  height={0.034}
                  fontSize={0.014}
                  label="Mẫu ›"
                  onClick={() => {
                    setDetachedUnitIdx((i) => {
                      const next = (i + 1) % UNIT_MODEL_CATALOG.length
                      announce(`Mẫu căn 3D: ${UNIT_MODEL_CATALOG[next].label}`)
                      return next
                    })
                  }}
                />
              </group>
            )}
          </group>
        )}
      </group>

      {/* Floating POI detail callout card above the tabletop */}
      {showWings && activePoi && (
        <group position={[0, 0.56 + heightOffset, -0.02]}>
          <RoundedBox args={[0.68, 0.19, 0.008]} radius={0.028} smoothness={4} position={[0, 0, -0.006]} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <meshBasicMaterial color="#060e18" transparent opacity={0.95} />
          </RoundedBox>
          <RoundedBox args={[0.692, 0.202, 0.004]} radius={0.03} smoothness={4} position={[0, 0, -0.01]} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={activePoi.accent} transparent opacity={0.55} />
          </RoundedBox>
          <Text position={[-0.3, 0.056, 0.008]} fontSize={0.024} color={GOLD_BRIGHT} anchorX="left" anchorY="middle" raycast={NO_RAYCAST}>
            {activePoi.label}
          </Text>
          <Text position={[-0.3, 0.026, 0.008]} fontSize={0.0155} color={activePoi.accent} anchorX="left" anchorY="middle" raycast={NO_RAYCAST}>
            {activePoi.subtitle}
          </Text>
          <Text position={[-0.3, -0.014, 0.008]} fontSize={0.0145} color="#e2e8f0" anchorX="left" anchorY="middle" maxWidth={0.56} raycast={NO_RAYCAST}>
            {activePoi.detail}
          </Text>
          <SpatialPill position={[0.295, 0.058, 0]} width={0.052} height={0.044} fontSize={0.018} label="✕" onClick={() => setActivePoi(null)} />
          <group position={[0, -0.06, 0]}>
            {activePoi.floorIndex !== undefined && (
              <SpatialPill
                position={[-0.14, 0, 0]}
                width={0.25}
                height={0.044}
                fontSize={0.015}
                tone="cyan"
                label={`Cắt tới Tầng ${activePoi.floorIndex}`}
                onClick={() => selectFloor(activePoi.floorIndex!)}
              />
            )}
            {activePoi.panelId && (
              <SpatialPill
                position={[activePoi.floorIndex !== undefined ? 0.14 : 0, 0, 0]}
                width={0.25}
                height={0.044}
                fontSize={0.015}
                label={activePoi.panelId === 'floorplan' ? 'Xem mặt bằng' : activePoi.panelId === 'gallery' ? 'Xem thư viện' : 'Xem tổng quan'}
                onClick={() => {
                  const target = activePoi.panelId!
                  setActivePoi(null)
                  setXrPanel(target)
                }}
              />
            )}
          </group>
        </group>
      )}

      {/* Left visionOS side wing: 22-floor slicing & cut-slab plan overlay (outside all TC-34 sightlines) */}
      {showWings && (
        <group name="ar-wing-floors" position={[-0.62, 0.08, 0.14]} rotation={[0, 0.42, 0]}>
          <RoundedBox args={[0.31, 0.41, 0.008]} radius={0.03} smoothness={4} position={[0, 0, -0.008]} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <meshBasicMaterial color={highContrast ? '#040a12' : '#060e18'} transparent={!highContrast} opacity={highContrast ? 1 : 0.9} />
          </RoundedBox>
          <RoundedBox args={[0.322, 0.422, 0.004]} radius={0.032} smoothness={4} position={[0, 0, -0.012]} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={highContrast ? GOLD_BRIGHT : GOLD} transparent={!highContrast} opacity={highContrast ? 1 : 0.34} />
          </RoundedBox>
          <Text position={[0, 0.165, 0.008]} fontSize={0.0165} color={GOLD_BRIGHT} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            CẮT TẦNG 3D
          </Text>
          <Text position={[0, 0.138, 0.008]} fontSize={0.0135} color="#cbd5e1" anchorX="center" anchorY="middle" maxWidth={0.27} raycast={NO_RAYCAST}>
            {floorStatusText}
          </Text>
          <SpatialPill position={[-0.072, 0.088, 0]} width={0.128} height={0.048} fontSize={0.0155} label="▲ Tầng +" onClick={() => stepFloor(1)} />
          <SpatialPill position={[0.072, 0.088, 0]} width={0.128} height={0.048} fontSize={0.0155} label="▼ Tầng −" onClick={() => stepFloor(-1)} />
          {AR_QUICK_FLOORS.map((item, idx) => {
            const col = idx % 2
            const row = Math.floor(idx / 2)
            return (
              <SpatialPill
                key={item.label}
                position={[col === 0 ? -0.072 : 0.072, 0.022 - row * 0.056, 0]}
                width={0.128}
                height={0.044}
                fontSize={0.015}
                label={item.label}
                active={selectedFloorIndex === item.value && !(item.value === null && exploded)}
                onClick={() => selectFloor(item.value)}
              />
            )
          })}
          <SpatialPill
            position={[0, -0.152, 0]}
            width={0.272}
            height={0.046}
            fontSize={0.0145}
            tone="cyan"
            active={showPlan && activeLevel?.kind === 'residential'}
            label={showPlan ? 'Lớp MB 2D: Bật' : 'Lớp MB 2D: Tắt'}
            onClick={() => {
              setShowCoaching(false)
              setShowPlan((v) => {
                const next = !v
                announce(next ? 'Đã bật lớp mặt bằng 2D trên sàn cắt' : 'Đã tắt lớp mặt bằng 2D trên sàn cắt')
                return next
              })
            }}
          />
        </group>
      )}

      {/* Right visionOS side wing: lighting, exploded stack, detached 3D unit, POI pins & desk height (outside all TC-34 sightlines) */}
      {showWings && (
        <group name="ar-wing-tools" position={[0.66, 0.08, 0.14]} rotation={[0, -0.42, 0]}>
          <RoundedBox args={[0.31, 0.465, 0.008]} radius={0.03} smoothness={4} position={[0, 0, -0.008]} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <meshBasicMaterial color={highContrast ? '#040a12' : '#060e18'} transparent={!highContrast} opacity={highContrast ? 1 : 0.9} />
          </RoundedBox>
          <RoundedBox args={[0.322, 0.477, 0.004]} radius={0.032} smoothness={4} position={[0, 0, -0.012]} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={highContrast ? GOLD_BRIGHT : GOLD} transparent={!highContrast} opacity={highContrast ? 1 : 0.34} />
          </RoundedBox>
          <Text position={[0, 0.194, 0.008]} fontSize={0.0165} color={GOLD_BRIGHT} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            TƯƠNG TÁC AR
          </Text>
          <Text position={[0, 0.168, 0.008]} fontSize={0.013} color="#cbd5e1" anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            Kéo bệ xoay • Tách căn 3D
          </Text>
          <SpatialPill
            position={[0, 0.114, 0]}
            width={0.272}
            height={0.046}
            fontSize={0.015}
            active={lighting !== 'day'}
            label={`Ánh sáng: ${lightPreset.shortLabel}`}
            onClick={cycleLighting}
          />
          <SpatialPill
            position={[0, 0.056, 0]}
            width={0.272}
            height={0.046}
            fontSize={0.015}
            tone="cyan"
            active={exploded && selectedFloorIndex === null}
            label={exploded ? 'Tách tầng: Bật' : 'Tách tầng 3D'}
            onClick={() => {
              setShowCoaching(false)
              setSelectedFloorIndex(null)
              setExploded((v) => {
                const next = !v
                announce(next ? 'Đã bật chế độ tách tầng 3D' : 'Đã thu gọn mô hình')
                return next
              })
            }}
          />
          <SpatialPill
            position={[0, -0.002, 0]}
            width={0.272}
            height={0.046}
            fontSize={0.015}
            active={detachedUnitOpen}
            label={detachedUnitOpen ? 'Tách căn 3D: Bật' : 'Tách căn hộ 3D'}
            onClick={() => {
              setShowCoaching(false)
              setDetachedUnitOpen((v) => {
                const next = !v
                announce(next ? `Đã tách ${activeUnitModel.label} (không nội thất) kế bên tòa nhà` : 'Đã thu gọn căn hộ 3D')
                return next
              })
            }}
          />
          <SpatialPill
            position={[0, -0.06, 0]}
            width={0.272}
            height={0.046}
            fontSize={0.015}
            active={showPois}
            label={showPois ? 'Ghim tiện ích: Bật' : 'Ghim tiện ích: Tắt'}
            onClick={() => {
              setShowCoaching(false)
              setShowPois((v) => {
                const next = !v
                if (!next) setActivePoi(null)
                announce(next ? 'Đã hiện ghim tiện ích trên sa bàn' : 'Đã ẩn ghim tiện ích trên sa bàn')
                return next
              })
            }}
          />
          <SpatialPill
            position={[-0.072, -0.126, 0]}
            width={0.128}
            height={0.046}
            fontSize={0.015}
            label="▲ Nâng"
            onClick={() => {
              setShowCoaching(false)
              setHeightOffset((h) => {
                const next = Math.min(0.24, Math.round((h + 0.06) * 100) / 100)
                announce(`Đã nâng sa bàn thêm`)
                return next
              })
            }}
          />
          <SpatialPill
            position={[0.072, -0.126, 0]}
            width={0.128}
            height={0.046}
            fontSize={0.015}
            label="▼ Hạ"
            onClick={() => {
              setShowCoaching(false)
              setHeightOffset((h) => {
                const next = Math.max(-0.18, Math.round((h - 0.06) * 100) / 100)
                announce(`Đã hạ thấp sa bàn`)
                return next
              })
            }}
          />
          <Text position={[0, -0.186, 0.008]} fontSize={0.0125} color="#94a3b8" anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            Cao độ: {heightOffset >= 0 ? `+${Math.round(heightOffset * 100)}` : Math.round(heightOffset * 100)} cm
          </Text>
        </group>
      )}

      {/* Brief AR coaching pill above the tabletop ornament */}
      {showCoaching && (
        <group position={[0, -0.055, 0.42]} rotation={[-0.35, 0, 0]}>
          <RoundedBox args={[0.96, 0.048, 0.006]} radius={0.022} smoothness={4} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={highContrast ? '#040a12' : '#071220'} transparent={!highContrast} opacity={highContrast ? 1 : 0.92} />
          </RoundedBox>
          <Text position={[0, 0, 0.008]} fontSize={0.0185} color={highContrast ? '#ffffff' : GOLD_BRIGHT} anchorX="center" anchorY="middle" raycast={NO_RAYCAST}>
            Kéo mô hình để xoay • Chọn 2 bảng bên để cắt tầng, tách tầng &amp; đổi ánh sáng
          </Text>
        </group>
      )}
      {/* visionOS-style Ornament tray holding tabletop controls (preserves exact -0.24 / 0 / +0.24 hit centers) */}
      <group position={[0, -0.14, 0.44]} rotation={[-0.45, 0, 0]}>
        <RoundedBox
          args={[1.06, 0.09, 0.008]}
          radius={0.04}
          smoothness={4}
          position={[0, 0, -0.008]}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <meshBasicMaterial color={highContrast ? '#040a12' : '#060e18'} transparent={!highContrast} opacity={highContrast ? 1 : 0.92} />
        </RoundedBox>
        <RoundedBox args={[1.074, 0.104, 0.004]} radius={0.044} smoothness={4} position={[0, 0, -0.012]} raycast={NO_RAYCAST}>
          <meshBasicMaterial color={highContrast ? GOLD_BRIGHT : GOLD} transparent={!highContrast} opacity={highContrast ? 1 : 0.35} />
        </RoundedBox>
        <SpatialPill position={[-0.43, 0, 0]} width={0.135} height={0.058} fontSize={0.019} label="‹ 45°" onClick={() => stepRotate(-45)} />
        <SpatialPill
          position={[-0.24, 0, 0]}
          width={0.2}
          height={0.058}
          fontSize={0.02}
          label={spin ? 'Dừng xoay' : 'Xoay 360°'}
          active={spin}
          onClick={() => {
            setShowCoaching(false)
            setSpin((v) => {
              const next = !v
              announce(next ? 'Đang tự động xoay sa bàn' : 'Đã dừng xoay sa bàn')
              return next
            })
          }}
        />
        <SpatialPill
          position={[0, 0, 0]}
          width={0.18}
          height={0.058}
          fontSize={0.02}
          label={`Tỉ lệ ${scaleMult}×`}
          onClick={() => {
            setShowCoaching(false)
            setScaleMult((s) => {
              const next = s === 1 ? 1.4 : s === 1.4 ? 0.7 : 1
              announce(`Đã đặt tỉ lệ sa bàn ${next} lần`)
              return next
            })
          }}
        />
        <SpatialPill
          position={[0.24, 0, 0]}
          width={0.2}
          height={0.058}
          fontSize={0.02}
          label="Đặt lại"
          onClick={() => {
            setShowCoaching(false)
            setScaleMult(1)
            setManualYaw(0)
            setSpin(!reducedMotion)
            setExploded(false)
            setDetachedUnitOpen(false)
            setLighting('day')
            setHeightOffset(0)
            setActivePoi(null)
            setShowPois(true)
            setSelectedFloorIndex(null)
            announce('Đã đặt lại vị trí và tỉ lệ sa bàn')
          }}
        />
        <SpatialPill position={[0.43, 0, 0]} width={0.135} height={0.058} fontSize={0.019} label="45° ›" onClick={() => stepRotate(45)} />
      </group>
    </group>
  )
}

/** Waist-level Spatial Floating Dock (visionOS glassmorphism style) */
function SpatialFloatingDock() {
  const {
    mode,
    setMode,
    realitySceneId,
    setRealitySceneId,
    virtualRoomId,
    setVirtualRoomId,
    apartmentRoomId,
    setApartmentRoomId,
    xrMode,
    xrPanel,
    setXrPanel,
    xrDockOpen,
    toggleXrDock,
    highContrast,
    announce,
    triggerSceneTransition,
  } = useAppStore(
    useShallow((s) => ({
      mode: s.mode,
      setMode: s.setMode,
      realitySceneId: s.realitySceneId,
      setRealitySceneId: s.setRealitySceneId,
      virtualRoomId: s.virtualRoomId,
      setVirtualRoomId: s.setVirtualRoomId,
      apartmentRoomId: s.apartmentRoomId,
      setApartmentRoomId: s.setApartmentRoomId,
      xrMode: s.xrMode,
      xrPanel: s.xrPanel,
      setXrPanel: s.setXrPanel,
      xrDockOpen: s.xrDockOpen,
      toggleXrDock: s.toggleXrDock,
      highContrast: s.highContrast,
      announce: s.announce,
      triggerSceneTransition: s.triggerSceneTransition,
    }))
  )

  const [roomPage, setRoomPage] = useState(0)
  const rooms: CubemapRoom[] =
    mode === 'virtual'
      ? VIRTUAL_ROOMS
      : mode === 'apartment-1pn'
        ? APARTMENT_1PN_ROOMS
        : mode === 'apartment-2pn'
          ? APARTMENT_2PN_ROOMS
          : []
  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(rooms.length / pageSize))
  const safePage = Math.min(roomPage, totalPages - 1)
  const pageRooms = rooms.slice(safePage * pageSize, (safePage + 1) * pageSize)
  const activeRoomId = mode === 'virtual' ? virtualRoomId : apartmentRoomId
  const activeRoomIdx = rooms.findIndex((r) => r.id === activeRoomId)
  const activeRoom = activeRoomIdx >= 0 ? rooms[activeRoomIdx] : null

  // Auto-flip pagination when moving to a room on another page via a 3D hotspot
  useEffect(() => {
    if (activeRoomIdx >= 0) {
      const targetPage = Math.floor(activeRoomIdx / pageSize)
      setRoomPage((prev) => (prev === targetPage ? prev : targetPage))
    }
  }, [activeRoomIdx])

  const jumpToRoom = (r: CubemapRoom) => {
    if (r.id === activeRoomId) return
    triggerSceneTransition({
      label: r.name,
      preload: () => loadCubemapTier(r.basePath, 'preview'),
      onMidpoint: () => {
        if (r.group === 'virtual') setVirtualRoomId(r.id as typeof virtualRoomId)
        else setApartmentRoomId(r.id)
      },
    })
  }

  const getModeTargetBase = (targetMode: AppMode): { kind: 'equirect' | 'cubemap'; base: string } | null => {
    if (targetMode === 'reality') {
      const scene = (realityScenes.find((s) => s.id === realitySceneId) || realityScenes[0]) as
        | (RealityScene & { imageBase?: string })
        | undefined
      return scene?.imageBase ? { kind: 'equirect', base: scene.imageBase } : null
    }
    const id =
      targetMode === 'virtual'
        ? virtualRoomId
        : targetMode === 'apartment-1pn'
          ? apartmentRoomId.startsWith('c1-')
            ? apartmentRoomId
            : 'c1-1'
          : apartmentRoomId.startsWith('c2-')
            ? apartmentRoomId
            : 'c2-1'
    const r = ROOM_BY_ID[id]
    return r ? { kind: 'cubemap', base: r.basePath } : null
  }

  const prefetchMode = (targetMode: AppMode) => {
    if (targetMode === mode) return
    const info = getModeTargetBase(targetMode)
    if (!info) return
    if (info.kind === 'equirect') prefetchEquirect(info.base, true)
    else prefetchCubemap(info.base, undefined, true)
  }

  const switchMode = (targetMode: AppMode, route: string) => {
    if (targetMode === mode) {
      setXrPanel(null)
      return
    }
    const info = getModeTargetBase(targetMode)
    triggerSceneTransition({
      preload: info
        ? () => (info.kind === 'equirect' ? loadEquirectTier(info.base, 'preview') : loadCubemapTier(info.base, 'preview'))
        : undefined,
      onMidpoint: () => {
        setRoomPage(0)
        setXrPanel(null)
        setMode(targetMode)
        try {
          window.history.replaceState(null, '', route)
        } catch {
          // Ignore restricted history API
        }
      },
    })
  }

  const modeLabel =
    mode === 'reality'
      ? `THỰC TẾ • ${realitySceneId === 'scene-1' ? 'Toàn cảnh trên cao' : 'View tầng 22'}`
      : mode === 'virtual'
        ? `VIEW • ${activeRoomIdx + 1}/${rooms.length} — ${activeRoom?.name ?? ''}`
        : mode === 'apartment-1pn'
          ? `CĂN HỘ 1PN+ • ${activeRoomIdx + 1}/${rooms.length} — ${activeRoom?.name ?? ''}`
          : `CĂN HỘ 2PN • ${activeRoomIdx + 1}/${rooms.length} — ${activeRoom?.name ?? ''}`

  const isVr = xrMode === 'vr'
  const captionLabel = isVr ? modeLabel : 'SA BÀN AR • FENICA'
  const hasRooms = isVr && rooms.length > 0
  const dockH = isVr ? 0.215 : 0.125
  const collapseY = xrDockOpen ? (hasRooms ? 0.272 : isVr ? 0.19 : 0.098) : 0

  return (
    <group position={isVr ? [0, -0.78, -1.36] : [0, -0.74, -1.12]} rotation={[-0.48, 0, 0]} scale={isVr ? 0.86 : 0.78}>
      {/* Collapse/expand arrow tab */}
      <SpatialPill
        position={[0, collapseY, 0]}
        width={xrDockOpen ? 0.18 : 0.24}
        height={0.052}
        fontSize={0.022}
        label={xrDockOpen ? '▼ Ẩn' : '▲ MENU'}
        onClick={() => {
          announce(xrDockOpen ? 'Đã ẩn thanh điều khiển XR' : 'Đã hiện thanh điều khiển XR')
          toggleXrDock()
        }}
      />

      {xrDockOpen && (
        <>
          {/* Current location caption badge (above dock in VR, below dock in AR so ▼ Ẩn clears the tabletop ornament) */}
          <group position={[0, hasRooms ? 0.212 : isVr ? 0.138 : -0.092, 0]}>
            <RoundedBox args={[Math.min(1.56, Math.max(0.62, captionLabel.length * 0.02 + 0.18)), 0.044, 0.006]} radius={0.02} smoothness={4} raycast={NO_RAYCAST}>
              <meshBasicMaterial color={highContrast ? '#040a12' : '#071220'} transparent={!highContrast} opacity={highContrast ? 1 : 0.9} />
            </RoundedBox>
            <Text position={[0, 0, 0.008]} fontSize={0.021} color={highContrast ? '#ffffff' : GOLD_BRIGHT} anchorX="center" anchorY="middle" maxWidth={1.48} raycast={NO_RAYCAST}>
              {captionLabel}
            </Text>
          </group>

          {/* Spatial Room Strip for Virtual & Apartment modes */}
          {hasRooms && (
            <group position={[0, 0.148, 0]}>
              {totalPages > 1 && (
                <SpatialPill
                  position={[-0.81, 0, 0]}
                  width={0.09}
                  height={0.06}
                  fontSize={0.028}
                  label="‹"
                  onClick={() => setRoomPage((p) => (p - 1 + totalPages) % totalPages)}
                />
              )}
              {pageRooms.map((r, i) => (
                <SpatialPill
                  key={r.id}
                  position={[(i - (pageRooms.length - 1) / 2) * 0.295, 0, 0]}
                  width={0.275}
                  height={0.06}
                  fontSize={0.022}
                  label={r.shortName}
                  active={r.id === activeRoomId}
                  onHover={() => prefetchCubemap(r.basePath, undefined, true)}
                  onClick={() => jumpToRoom(r)}
                />
              ))}
              {totalPages > 1 && (
                <SpatialPill
                  position={[0.81, 0, 0]}
                  width={0.09}
                  height={0.06}
                  fontSize={0.028}
                  label="›"
                  onClick={() => setRoomPage((p) => (p + 1) % totalPages)}
                />
              )}
            </group>
          )}

          {/* Main dock backing (absorbs pointer events so rays never click through onto hotspots behind the dock) */}
          <RoundedBox
            args={[1.76, dockH, 0.012]}
            radius={0.055}
            smoothness={4}
            position={[0, 0, -0.008]}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <meshBasicMaterial color={highContrast ? '#040a12' : '#060e18'} transparent={!highContrast} opacity={highContrast ? 1 : isVr ? 0.9 : 0.94} />
          </RoundedBox>
          <RoundedBox args={[1.776, dockH + 0.016, 0.006]} radius={0.058} smoothness={4} position={[0, 0, -0.014]} raycast={NO_RAYCAST}>
            <meshBasicMaterial color={highContrast ? GOLD_BRIGHT : GOLD} transparent={!highContrast} opacity={highContrast ? 1 : 0.36} />
          </RoundedBox>

          {/* Primary Row (VR only): Large, unmistakable Reality / 3D / 1PN+ / 2PN mode switcher + quick elevation or prev/next room */}
          {isVr && (
            <group position={[0, 0.048, 0]}>
              {MODE_BUTTONS.map((m, i) => (
                <SpatialPill
                  key={m.id}
                  position={[-0.64 + i * 0.305, 0, 0]}
                  width={0.285}
                  height={0.078}
                  fontSize={0.027}
                  label={m.label}
                  active={mode === m.id}
                  onHover={() => prefetchMode(m.id)}
                  onClick={() => switchMode(m.id, m.route)}
                />
              ))}
              {mode === 'reality' ? (
                <SpatialPill
                  position={[0.62, 0, 0]}
                  width={0.34}
                  height={0.078}
                  fontSize={0.026}
                  label={realitySceneId === 'scene-1' ? '▲ View tầng 22' : '▼ Toàn cảnh'}
                  tone="cyan"
                  onClick={() => setRealitySceneId(realitySceneId === 'scene-1' ? 'scene-2' : 'scene-1')}
                />
              ) : (
                <>
                  <SpatialPill
                    position={[0.52, 0, 0]}
                    width={0.165}
                    height={0.078}
                    fontSize={0.026}
                    label="‹ Trước"
                    tone="cyan"
                    onClick={() => {
                      if (rooms.length === 0) return
                      jumpToRoom(rooms[(activeRoomIdx - 1 + rooms.length) % rooms.length])
                    }}
                  />
                  <SpatialPill
                    position={[0.71, 0, 0]}
                    width={0.165}
                    height={0.078}
                    fontSize={0.026}
                    label="Tiếp ›"
                    tone="cyan"
                    onClick={() => {
                      if (rooms.length === 0) return
                      jumpToRoom(rooms[(activeRoomIdx + 1) % rooms.length])
                    }}
                  />
                </>
              )}
            </group>
          )}

          {/* Secondary Row: 5 Info Panels + Exit XR (single centered row in AR mode) */}
          <group position={[0, isVr ? -0.048 : 0, 0]}>
            {PANEL_BUTTONS.map((p, i) => (
              <SpatialPill
                key={p.id}
                position={[-0.665 + i * 0.27, 0, 0]}
                width={0.25}
                height={0.064}
                fontSize={0.023}
                label={p.label}
                active={xrPanel === p.id}
                onClick={() => {
                  const next = xrPanel === p.id ? null : p.id
                  setXrPanel(next)
                  announce(next ? `Đã mở ${p.label}` : `Đã đóng ${p.label}`)
                }}
              />
            ))}
            <SpatialPill
              position={[0.695, 0, 0]}
              width={0.225}
              height={0.064}
              fontSize={0.023}
              label={isVr ? 'Thoát VR' : 'Thoát AR'}
              tone="danger"
              onClick={() => void exitActiveXrSession()}
            />
          </group>
        </>
      )}
    </group>
  )
}

export function XrExperience() {
  const { mode, xrMode, xrOriginYaw, xrPanel } = useAppStore(
    useShallow((s) => ({ mode: s.mode, xrMode: s.xrMode, xrOriginYaw: s.xrOriginYaw, xrPanel: s.xrPanel }))
  )
  const hudRigRef = useRef<THREE.Group>(null)
  const latchedEyeY = useRef<number | null>(null)
  const targetYawRef = useRef(xrOriginYaw)
  const currentYawRef = useRef(xrOriginYaw)

  // Snap dock forward direction whenever XROrigin changes (entering a new room or 30° snap-turn)
  useEffect(() => {
    targetYawRef.current = xrOriginYaw
  }, [xrOriginYaw])

  // Keep waist-level dock, floating panels, and AR tabletop aligned to the user's eye height
  // (e.g. ~1.6m standing, ~1.2m seated in local-floor WebXR) and gently recenter yaw only when
  // the user physically turns >68° away and glances downward toward the dock (with no panel open).
  useFrame(({ camera }, rawDelta) => {
    const rig = hudRigRef.current
    if (!rig) {
      latchedEyeY.current = null
      return
    }
    const dt = Math.min(rawDelta, 0.05)
    camera.getWorldPosition(tmpHeadPos)
    if (latchedEyeY.current === null) {
      latchedEyeY.current = tmpHeadPos.y
      currentYawRef.current = xrOriginYaw
      targetYawRef.current = xrOriginYaw
      rig.position.y = tmpHeadPos.y
      rig.rotation.y = xrOriginYaw
      return
    }
    if (Math.abs(tmpHeadPos.y - latchedEyeY.current) > 0.35) {
      latchedEyeY.current = tmpHeadPos.y
    }
    const reducedMotion = useAppStore.getState().reducedMotion
    if (reducedMotion) {
      rig.position.y = latchedEyeY.current
    } else {
      rig.position.y = THREE.MathUtils.lerp(rig.position.y, latchedEyeY.current, 1 - Math.exp(-6 * dt))
    }

    if (xrMode === 'vr' && xrPanel === null) {
      camera.getWorldDirection(tmpHeadDir)
      const headPitchDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(tmpHeadDir.y, -1, 1)))
      if (headPitchDeg < -10) {
        // Local -Z rotated by yaw θ points to (-sin θ, 0, -cos θ), so θ = atan2(-dx, -dz)
        const headYaw = Math.atan2(-tmpHeadDir.x, -tmpHeadDir.z)
        const diff = Math.atan2(Math.sin(headYaw - targetYawRef.current), Math.cos(headYaw - targetYawRef.current))
        if (Math.abs(diff) > THREE.MathUtils.degToRad(68)) {
          targetYawRef.current = headYaw
        }
      }
    }
    const yawDiff = Math.atan2(
      Math.sin(targetYawRef.current - currentYawRef.current),
      Math.cos(targetYawRef.current - currentYawRef.current)
    )
    if (reducedMotion) {
      currentYawRef.current = targetYawRef.current
    } else {
      currentYawRef.current += yawDiff * (1 - Math.exp(-14 * dt))
    }
    rig.rotation.y = currentYawRef.current
  })

  if (xrMode === 'none') return null

  return (
    <group name="fenica-xr-experience">
      {/* Lightweight rig so PBR 3D controllers & hand meshes are properly lit in unlit Virtual/Apartment cubemap scenes */}
      {xrMode === 'vr' && mode !== 'reality' && (
        <>
          <hemisphereLight args={['#e6f0ff', '#cbb99e', 1.55]} />
          <directionalLight position={[2, 4, 2]} intensity={1.85} color="#fff7eb" />
        </>
      )}
      {xrMode === 'vr' && <SpatialHotspots />}
      <group ref={hudRigRef}>
        {xrMode === 'ar' && <ArTabletopShowcase />}
        <SpatialFloatingPanel />
        <SpatialFloatingDock />
      </group>
    </group>
  )
}
