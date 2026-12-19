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
          // DoubleSide ensures mirrored unit slots (scale.x = -1) always shade cleanly on all WebGL/XR drivers
          m.side = THREE.DoubleSide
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
 * oriented and mirrored 1:1 to match the selected unit's real position on the floor plan.
 */
export function DetachedUnitShowcase({
  modelUrl,
  originPos,
  targetPos,
  targetScale = 0.72,
  baseRotYDeg = 0,
  mirrorX = false,
  spin = false,
  manualYaw = 0,
}: {
  modelUrl: string
  originPos?: [number, number, number]
  targetPos: [number, number, number]
  targetScale?: number
  baseRotYDeg?: number
  mirrorX?: boolean
  spin?: boolean
  manualYaw?: number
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
  const baseRotY = useMemo(() => THREE.MathUtils.degToRad(baseRotYDeg), [baseRotYDeg])

  // Reset position to originPos & snap orientation when switching unit so it slides cleanly out of the cut slab
  useEffect(() => {
    const g = groupRef.current
    if (!g) return
    spinRef.current = 0
    g.rotation.y = baseRotY + manualYaw
    if (reducedMotion) {
      g.position.copy(goalPos)
      g.scale.setScalar(targetScale)
    } else {
      g.position.copy(startPos)
      g.scale.setScalar(targetScale * 0.24)
    }
    invalidate()
  }, [modelUrl, baseRotY, mirrorX, startPos, goalPos, targetScale, reducedMotion, manualYaw, invalidate])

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
    const targetRotY = baseRotY + spinRef.current + manualYaw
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
      <group ref={groupRef}>
        <group scale={[mirrorX ? -1 : 1, 1, 1]}>
          <Suspense fallback={null}>
            <UnitShellMesh url={modelUrl} />
          </Suspense>
        </group>
      </group>
    </group>
  )
}
