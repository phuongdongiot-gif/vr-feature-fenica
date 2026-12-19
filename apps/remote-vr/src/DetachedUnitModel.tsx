import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { easing } from 'maath'
import * as THREE from 'three'
import { useAppStore } from '@vr/state'

function UnitShellMesh({ url, onReady }: { url: string; onReady?: () => void }) {
  const gltf = useGLTF(url)
  const { invalidate } = useThree()

  const cloned = useMemo(() => {
    const root = gltf.scene.clone(true)
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        mesh.castShadow = false
        mesh.receiveShadow = false
        mesh.frustumCulled = false
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.metalness = Math.min(m.metalness, 0.35)
            m.needsUpdate = true
          }
        })
      }
    })
    return root
  }, [gltf.scene])

  useEffect(() => {
    invalidate()
    onReady?.()
  }, [cloned, invalidate, onReady])

  return <primitive object={cloned} />
}

/**
 * Unfurnished 3D cutaway apartment shell pulled smoothly out next to the building,
 * optionally connected back to the selected unit slot on the sliced floor by a crisp gold architectural tether.
 */
export function DetachedUnitShowcase({
  modelUrl,
  originPos,
  targetPos,
  targetScale = 0.72,
  spin = false,
  manualYaw = 0,
  showTether = true,
  accentColor = '#f7e1a0',
}: {
  modelUrl: string
  originPos?: [number, number, number]
  targetPos: [number, number, number]
  targetScale?: number
  spin?: boolean
  manualYaw?: number
  showTether?: boolean
  accentColor?: string
}) {
  const groupRef = useRef<THREE.Group>(null)
  const spinRef = useRef(0)
  const reducedMotion = useAppStore((s) => s.reducedMotion)
  const { invalidate } = useThree()

  const goalPos = useMemo(() => new THREE.Vector3(...targetPos), [targetPos[0], targetPos[1], targetPos[2]])
  const startPos = useMemo(
    () => new THREE.Vector3(...(originPos ?? targetPos)),
    [originPos?.[0], originPos?.[1], originPos?.[2], targetPos[0], targetPos[1], targetPos[2]]
  )

  // Reset position to originPos when switching unit archetype or opening so it visibly slides out of the building
  useEffect(() => {
    const g = groupRef.current
    if (!g) return
    if (reducedMotion) {
      g.position.copy(goalPos)
      g.scale.setScalar(targetScale)
    } else {
      g.position.copy(startPos)
      g.scale.setScalar(targetScale * 0.22)
    }
    invalidate()
  }, [modelUrl, startPos, goalPos, targetScale, reducedMotion, invalidate])

  const tetherGeo = useMemo(() => {
    if (!showTether || !originPos) return null
    const p0 = new THREE.Vector3(...originPos)
    const p2 = new THREE.Vector3(targetPos[0], targetPos[1] + 0.05, targetPos[2])
    const mid = p0.clone().lerp(p2, 0.5)
    mid.y += Math.max(targetScale * 1.15, p0.distanceTo(p2) * 0.16)
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2)
    return new THREE.TubeGeometry(curve, 24, Math.max(0.005, targetScale * 0.042), 8, false)
  }, [showTether, originPos?.[0], originPos?.[1], originPos?.[2], targetPos[0], targetPos[1], targetPos[2], targetScale])

  useEffect(() => () => tetherGeo?.dispose(), [tetherGeo])

  useFrame((_, rawDelta) => {
    const g = groupRef.current
    if (!g) return
    const dt = Math.min(rawDelta, 0.05)
    let dirty = false

    if (reducedMotion) {
      g.position.copy(goalPos)
      g.scale.setScalar(targetScale)
    } else {
      const dist = g.position.distanceTo(goalPos)
      if (dist > 0.008) {
        easing.damp3(g.position, goalPos, 0.16, dt)
        dirty = true
      } else if (dist > 0) {
        g.position.copy(goalPos)
        dirty = true
      }
      const scaleDiff = Math.abs(g.scale.x - targetScale)
      if (scaleDiff > 0.002) {
        const nextS = THREE.MathUtils.lerp(g.scale.x, targetScale, 1 - Math.exp(-10 * dt))
        g.scale.setScalar(nextS)
        dirty = true
      } else if (scaleDiff > 0) {
        g.scale.setScalar(targetScale)
        dirty = true
      }
    }

    if (spin && !reducedMotion) {
      spinRef.current += dt * 0.35
      dirty = true
    }
    const targetRotY = spinRef.current + manualYaw
    if (Math.abs(g.rotation.y - targetRotY) > 0.001) {
      g.rotation.y = reducedMotion
        ? targetRotY
        : THREE.MathUtils.lerp(g.rotation.y, targetRotY, 1 - Math.exp(-10 * dt))
      dirty = true
    }

    if (dirty) invalidate()
  })

  return (
    <group name="detached-unit-showcase">
      {/* Subtle architectural tether arc from apartment slot on cut floor to detached 3D cutaway unit */}
      {tetherGeo && originPos && (
        <>
          <mesh geometry={tetherGeo} renderOrder={44} raycast={() => null}>
            <meshBasicMaterial color={accentColor} transparent opacity={0.85} toneMapped={false} />
          </mesh>
          <mesh position={originPos} renderOrder={45} raycast={() => null}>
            <sphereGeometry args={[Math.max(0.009, targetScale * 0.16), 14, 14]} />
            <meshBasicMaterial color={accentColor} toneMapped={false} />
          </mesh>
        </>
      )}

      <group ref={groupRef}>
        <Suspense fallback={null}>
          <UnitShellMesh url={modelUrl} />
        </Suspense>
      </group>
    </group>
  )
}
