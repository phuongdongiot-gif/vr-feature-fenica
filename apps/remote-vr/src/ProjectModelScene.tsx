import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useCursor, useGLTF, useTexture } from '@react-three/drei'
import { animated, useSpring } from '@react-spring/three'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useAppStore, useShallow } from '@vr/state'
import { floorplanPinsRaw } from '@vr/data-fenica'
import type { ModelData, RoadLineData } from '@vr/contracts'

interface FloorplanPinWithRect {
  id: string
  x: number
  y: number
  rect?: [number, number, number, number]
}

const FLOORPLAN_UNITS = (floorplanPinsRaw as FloorplanPinWithRect[]).filter((p) => Array.isArray(p.rect))

export type { ModelData, RoadLineData }

export const FLOORPLAN_OVERLAY_CFG = {
  position: [12, -62, 2] as [number, number, number],
  rotation: [THREE.MathUtils.degToRad(-90), 0, THREE.MathUtils.degToRad(-89)] as [number, number, number],
  scale: [1.2, 1.4, 2] as [number, number, number],
  width: 118,
  height: 118 * (4500 / 8000) * 1.24,
}

/** Configures the shared 633k-tri building GLTF once in-place (disables per-frame raycast & fixes SketchUp PBR materials) */
export function configureBuildingGltf(root: THREE.Object3D, gl: THREE.WebGLRenderer) {
  root.position.set(0, 0, 0)
  root.rotation.set(0, 0, 0)
  root.scale.set(1, 1, 1)

  if (root.userData.__configured) return
  root.userData.__configured = true
  // Capture resting Y on every top-level floor slice once before any animation runs
  for (const child of root.children) {
    if (typeof child.userData.__baseY !== 'number') {
      child.userData.__baseY = child.position.y
    }
  }
  const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy() || 1)
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh
      mesh.renderOrder = 20
      // Keep frustum culling enabled by default (e.g. when looking away in Reality 360°);
      // ensure bounding sphere is computed for quantized geometries. BuildingExplorer/AR temporarily disable it while slicing.
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      mesh.frustumCulled = true
      // Disable expensive per-frame pointer raycasting against 633k triangles
      mesh.raycast = () => {}
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach((m) => {
          // SketchUp exports paired front/back single-sided wall faces on the exact same plane
          // (0 of 74 original GLB materials were doubleSided). Using FrontSide lets hardware
          // backface culling eliminate coplanar diagonal z-fighting AND halves fragment fillrate.
          m.side = THREE.FrontSide
          if (m instanceof THREE.MeshStandardMaterial) {
            // Keep metalness low so surfaces never reflect black without a heavy PMREM envMap
            m.metalness = Math.min(m.metalness, 0.08)
            m.roughness = Math.max(m.roughness, 0.5)
            if (m.map) {
              m.map.anisotropy = maxAniso
              m.map.needsUpdate = true
            }
          }
          m.needsUpdate = true
        })
      }
    }
  })
}

function BuildingModelInner({ model }: { model: ModelData }) {
  const showModel3D = useAppStore((s) => s.showModel3D)
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const { invalidate, gl } = useThree()
  const [rendered, setRendered] = useState(showModel3D)
  const gltf = useGLTF(model.url, false, false, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder)
  })

  useEffect(() => {
    if (showModel3D) setRendered(true)
  }, [showModel3D])

  useEffect(() => {
    configureBuildingGltf(gltf.scene, gl)
    for (const child of gltf.scene.children) {
      if (child.name.startsWith('Floor_') || child.name === 'Roof') {
        child.visible = true
        if (typeof child.userData.__baseY === 'number') {
          child.position.y = child.userData.__baseY
        }
        child.traverse((sub) => {
          sub.visible = true
          if ((sub as THREE.Mesh).isMesh) sub.frustumCulled = true
        })
      }
    }
    invalidate()
  }, [gltf.scene, gl, invalidate])

  const { scale } = useSpring({
    scale: showModel3D ? model.scale : [0.001, 0.001, 0.001],
    immediate: reducedMotion,
    config: { tension: 210, friction: 26 },
    onChange: () => invalidate(),
    onRest: () => {
      if (!useAppStore.getState().showModel3D) setRendered(false)
      invalidate()
    },
  })

  return (
    <animated.group
      position={model.position}
      rotation={model.rotation}
      scale={scale as unknown as [number, number, number]}
      visible={rendered}
    >
      <primitive object={gltf.scene} />
    </animated.group>
  )
}

/** Defers heavy 3D GLB mount until after the 4K panorama sharpens, no modal is open, and the main thread goes idle */
export function BuildingModel({ model }: { model: ModelData }) {
  const appReady = useAppStore((s) => s.appReady)
  const showModel3D = useAppStore((s) => s.showModel3D)
  const activeModal = useAppStore((s) => s.activeModal)
  const xrMode = useAppStore((s) => s.xrMode)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    if (!appReady || (!showModel3D && !mounted) || activeModal !== null) return
    if (mounted) return
    let idleId: number | null = null
    const timer = window.setTimeout(() => {
      if (useAppStore.getState().activeModal !== null) return
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(
          () => {
            if (useAppStore.getState().activeModal === null) setMounted(true)
          },
          { timeout: 1500 }
        )
      } else {
        setMounted(true)
      }
    }, 1800)
    return () => {
      window.clearTimeout(timer)
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      }
    }
  }, [appReady, showModel3D, activeModal, mounted])
  if (!mounted || xrMode === 'ar') return null
  return <BuildingModelInner model={model} />
}

function TaperedTube({
  curve,
  segments,
  radius,
  color,
  opacity,
  renderOrder,
}: {
  curve: THREE.CatmullRomCurve3
  segments: number
  radius: number
  color: string
  opacity: number
  renderOrder: number
}) {
  const geoRef = useRef<THREE.TubeGeometry>(null)

  useLayoutEffect(() => {
    const geo = geoRef.current
    if (!geo) return
    const pos = geo.attributes.position
    const radial = 10
    const center = new THREE.Vector3()
    const v = new THREE.Vector3()

    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      let k = 1
      const fade = 0.1
      if (t < fade) k = t / fade
      else if (t > 1 - fade) k = (1 - t) / fade
      k = Math.max(0.001, k * k * (3 - 2 * k))
      curve.getPointAt(t, center)
      for (let j = 0; j <= radial; j++) {
        const idx = i * (radial + 1) + j
        v.fromBufferAttribute(pos, idx)
        v.sub(center).multiplyScalar(k).add(center)
        pos.setXYZ(idx, v.x, v.y, v.z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }, [curve, segments, radius])

  return (
    <mesh renderOrder={renderOrder}>
      <tubeGeometry ref={geoRef} args={[curve, segments, radius, 10, false]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        depthTest
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/**
 * Single draw-call curved street-name ribbon using CanvasTexture.
 * Replaces 115 separate troika SDF <Text> meshes (huge FPS & startup win).
 */
function CurvedRoadLabel({ curve, label }: { curve: THREE.CatmullRomCurve3; label: string }) {
  const { geometry, texture } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.font = '700 42px "SVN-MarkPro", "Roboto", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)'
    ctx.strokeText(label, canvas.width / 2, canvas.height / 2)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, canvas.width / 2, canvas.height / 2)

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    tex.needsUpdate = true

    // Build a curved quad strip along a sub-segment of the curve around t = 0.62
    const len = curve.getLength()
    const stripLen = Math.min(len * 0.72, label.length * 1.15)
    const halfSpan = (stripLen / len) * 0.5
    const centerT = 0.6
    const tStart = Math.max(0.05, centerT - halfSpan)
    const tEnd = Math.min(0.95, centerT + halfSpan)

    const steps = 28
    const height = 2.6
    const positions = new Float32Array((steps + 1) * 2 * 3)
    const uvs = new Float32Array((steps + 1) * 2 * 2)
    const indices: number[] = []

    const pMid = curve.getPointAt((tStart + tEnd) * 0.5)
    const tanMid = curve.getTangentAt((tStart + tEnd) * 0.5).normalize()
    const toCamMid = pMid.clone().normalize().negate()
    const upCheck = toCamMid.clone().cross(tanMid)
    const flip = upCheck.y < 0

    for (let i = 0; i <= steps; i++) {
      const frac = i / steps
      const t = flip ? tEnd - frac * (tEnd - tStart) : tStart + frac * (tEnd - tStart)
      const p = curve.getPointAt(t).multiplyScalar(0.985)
      const tan = curve.getTangentAt(t).normalize()
      const toCam = p.clone().normalize().negate()
      let up = toCam.cross(tan).normalize()
      if (up.y < 0) up = up.negate()

      const bot = p.clone().addScaledVector(up, 0.5)
      const top = bot.clone().addScaledVector(up, height)

      const vi = i * 6
      positions[vi] = bot.x
      positions[vi + 1] = bot.y
      positions[vi + 2] = bot.z
      positions[vi + 3] = top.x
      positions[vi + 4] = top.y
      positions[vi + 5] = top.z

      const ui = i * 4
      uvs[ui] = frac
      uvs[ui + 1] = 0
      uvs[ui + 2] = frac
      uvs[ui + 3] = 1

      if (i < steps) {
        const a = i * 2
        const b = a + 1
        const c = a + 2
        const d = a + 3
        indices.push(a, c, b, b, c, d)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return { geometry: geo, texture: tex }
  }, [curve, label])

  useEffect(() => {
    return () => {
      geometry.dispose()
      texture.dispose()
    }
  }, [geometry, texture])

  return (
    <mesh geometry={geometry} renderOrder={15}>
      <meshBasicMaterial
        map={texture}
        transparent
        depthTest
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/**
 * Chaikin corner-cutting subdivision: turns sharp polyline kinks into smooth curves
 * while keeping the start and end vertices pinned.
 */
function smoothPolylineChaikin(points: THREE.Vector3[], iterations = 3): THREE.Vector3[] {
  if (points.length <= 2) return points
  let current = points
  for (let iter = 0; iter < iterations; iter++) {
    const next: THREE.Vector3[] = [current[0].clone()]
    for (let i = 0; i < current.length - 1; i++) {
      const p0 = current[i]
      const p1 = current[i + 1]
      if (i > 0) next.push(new THREE.Vector3().lerpVectors(p0, p1, 0.25))
      if (i < current.length - 2) next.push(new THREE.Vector3().lerpVectors(p0, p1, 0.75))
    }
    next.push(current[current.length - 1].clone())
    current = next
  }
  return current
}

const PULSE_COUNT = 5

export function AnimatedRoadLine({ line }: { line: RoadLineData }) {
  const pulseRefs = useRef<(THREE.Group | null)[]>([])
  const accumRef = useRef(0)
  const { invalidate } = useThree()

  const { curve, segments } = useMemo(() => {
    if (line.points.length < 2) return { curve: null, segments: 0 }
    const raw = line.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
    // Drop noisy sub-1.6-unit micro-jitter vertices while keeping endpoints intact
    const filtered: THREE.Vector3[] = [raw[0]]
    for (let i = 1; i < raw.length - 1; i++) {
      if (raw[i].distanceTo(filtered[filtered.length - 1]) > 1.6) {
        filtered.push(raw[i])
      }
    }
    const last = raw[raw.length - 1]
    if (last.distanceTo(filtered[filtered.length - 1]) > 0.25) {
      filtered.push(last)
    } else if (filtered.length > 1) {
      filtered[filtered.length - 1] = last
    }
    if (filtered.length < 2) return { curve: null, segments: 0 }

    const smoothed = smoothPolylineChaikin(filtered, 3)
    const c = new THREE.CatmullRomCurve3(smoothed, false, 'centripetal', 0.5)
    c.arcLengthDivisions = 400
    const segs = Math.min(Math.max(filtered.length * 10, 160), 280)
    return { curve: c, segments: segs }
  }, [line.points])
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpNext = useMemo(() => new THREE.Vector3(), [])

  // Throttle pulse invalidation to ~30fps; pause entirely on reducedMotion or open modal to save GPU
  useFrame((state, delta) => {
    if (!line.animated || !curve) return
    const store = useAppStore.getState()
    if (store.reducedMotion || store.activeModal !== null || store.shortcutsOpen) return
    accumRef.current += Math.min(delta, 0.1)
    if (accumRef.current < 0.033) return
    accumRef.current = 0
    const base = state.clock.elapsedTime * 0.045
    for (let i = 0; i < PULSE_COUNT; i++) {
      const g = pulseRefs.current[i]
      if (!g) continue
      const t = (base + i / PULSE_COUNT) % 1
      curve.getPointAt(t, tmpPos)
      curve.getPointAt((t + 0.005) % 1, tmpNext)
      g.position.copy(tmpPos)
      g.lookAt(tmpNext)
    }
    invalidate()
  })

  if (!curve) return null
  const color = line.color || '#2563eb'

  return (
    <group scale={[3, 3, 3]}>
      <TaperedTube curve={curve} segments={segments} radius={0.75} color={color} opacity={0.28} renderOrder={2} />
      <TaperedTube curve={curve} segments={segments} radius={0.3} color={color} opacity={0.58} renderOrder={3} />
      <TaperedTube curve={curve} segments={segments} radius={0.09} color="#ffffff" opacity={0.9} renderOrder={4} />

      {line.animated &&
        Array.from({ length: PULSE_COUNT }, (_, i) => (
          <group
            key={i}
            ref={(el) => {
              pulseRefs.current[i] = el
            }}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={6}>
              <capsuleGeometry args={[0.14, 1.4, 4, 8]} />
              <meshBasicMaterial color="#ffffff" depthWrite={false} toneMapped={false} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
              <capsuleGeometry args={[0.27, 1.5, 4, 8]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.75}
                depthWrite={false}
                toneMapped={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        ))}

      {line.label && <CurvedRoadLabel curve={curve} label={line.label} />}
    </group>
  )
}

function UnitHighlightQuad({
  unit,
  planeW,
  planeH,
}: {
  unit: FloorplanPinWithRect
  planeW: number
  planeH: number
}) {
  const [rx, ry, rw, rh] = unit.rect!
  const w = (rw / 8000) * planeW
  const h = (rh / 4500) * planeH
  const cx = ((rx + rw / 2) / 8000) * planeW - planeW / 2
  const cy = -((ry + rh / 2) / 4500) * planeH + planeH / 2
  const border = Math.min(w, h) * 0.045

  return (
    <group position={[cx, cy, 0.14]} renderOrder={28}>
      {/* Soft warm-gold luminous fill */}
      <mesh renderOrder={28}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial
          color="#f7e1a0"
          transparent
          opacity={0.34}
          depthTest
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* Crisp glowing perimeter frame (4 thin strips so lineWidth > 1px works on WebGL) */}
      <mesh position={[0, h / 2 - border / 2, 0.02]} renderOrder={29}>
        <planeGeometry args={[w, border]} />
        <meshBasicMaterial color="#fff3c4" transparent opacity={0.96} depthTest depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[0, -h / 2 + border / 2, 0.02]} renderOrder={29}>
        <planeGeometry args={[w, border]} />
        <meshBasicMaterial color="#fff3c4" transparent opacity={0.96} depthTest depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[-w / 2 + border / 2, 0, 0.02]} renderOrder={29}>
        <planeGeometry args={[border, h]} />
        <meshBasicMaterial color="#fff3c4" transparent opacity={0.96} depthTest depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh position={[w / 2 - border / 2, 0, 0.02]} renderOrder={29}>
        <planeGeometry args={[border, h]} />
        <meshBasicMaterial color="#fff3c4" transparent opacity={0.96} depthTest depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function FloorplanGroundOverlay() {
  const texture = useTexture('/images/plans/mau-mat-bang-tang-cls.webp')
  const { invalidate } = useThree()
  const { openModal, setPreselectedUnitId, showModel3D, hoveredUnitId, setHoveredUnitId } = useAppStore(
    useShallow((s) => ({
      openModal: s.openModal,
      setPreselectedUnitId: s.setPreselectedUnitId,
      showModel3D: s.showModel3D,
      hoveredUnitId: s.hoveredUnitId,
      setHoveredUnitId: s.setHoveredUnitId,
    }))
  )
  const [hovered, setHovered] = useState(false)
  useCursor(hovered && showModel3D)

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true
  }, [texture])

  useEffect(() => {
    invalidate()
  }, [hoveredUnitId, showModel3D, invalidate])

  const hoveredUnit = useMemo(
    () => (hoveredUnitId ? FLOORPLAN_UNITS.find((u) => u.id === hoveredUnitId) ?? null : null),
    [hoveredUnitId]
  )

  if (!showModel3D) return null

  const findUnitAtUv = (uv?: THREE.Vector2): string | null => {
    if (!uv) return null
    const px = uv.x * 8000
    const py = (1 - uv.y) * 4500
    for (let i = 0; i < FLOORPLAN_UNITS.length; i++) {
      const u = FLOORPLAN_UNITS[i]
      const [rx, ry, rw, rh] = u.rect!
      if (px >= rx && px <= rx + rw && py >= ry && py <= ry + rh) {
        return u.id
      }
    }
    return null
  }

  return (
    <group
      position={FLOORPLAN_OVERLAY_CFG.position}
      rotation={FLOORPLAN_OVERLAY_CFG.rotation}
      scale={FLOORPLAN_OVERLAY_CFG.scale}
    >
      <mesh
        renderOrder={25}
        onClick={(e) => {
          if (e.delta > 5) return
          e.stopPropagation()
          const hit = findUnitAtUv(e.uv) || hoveredUnitId
          if (hit) setPreselectedUnitId(hit)
          const st = useAppStore.getState()
          if (st.xrMode !== 'none') st.setXrPanel('floorplan')
          else openModal('floorplan')
        }}
        onPointerMove={(e) => {
          const hit = findUnitAtUv(e.uv)
          if (hit !== hoveredUnitId) setHoveredUnitId(hit)
          if (!hovered) setHovered(true)
        }}
        onPointerOut={() => {
          setHovered(false)
          setHoveredUnitId(null)
        }}
      >
        <planeGeometry args={[FLOORPLAN_OVERLAY_CFG.width, FLOORPLAN_OVERLAY_CFG.height]} />
        <meshBasicMaterial
          map={texture}
          transparent
          opacity={0.96}
          depthTest
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {hoveredUnit && (
        <UnitHighlightQuad
          unit={hoveredUnit}
          planeW={FLOORPLAN_OVERLAY_CFG.width}
          planeH={FLOORPLAN_OVERLAY_CFG.height}
        />
      )}
    </group>
  )
}
