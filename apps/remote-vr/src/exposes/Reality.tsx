import { Suspense } from 'react'
import {
  DevHotspotPicker,
  EquirectPanorama,
  HotspotProjector,
} from '@vr/engine-3d'
import { useAppStore } from '@vr/state'
import { realityScenesRaw } from '@vr/data-fenica'
import type { RealityScene } from '@vr/contracts'
import {
  AnimatedRoadLine,
  BuildingModel,
  FloorplanGroundOverlay,
} from '../ProjectModelScene'
import { HotspotOverlay, useActiveProjectedPins } from '../HotspotOverlay'

const realityScenes = realityScenesRaw as unknown as RealityScene[]

export function Scene() {
  const realitySceneId = useAppStore((s) => s.realitySceneId)
  const showHotspots = useAppStore((s) => s.showHotspots)
  const showModel3D = useAppStore((s) => s.showModel3D)
  const xrMode = useAppStore((s) => s.xrMode)
  const setAppReady = useAppStore((s) => s.setAppReady)
  const pins = useActiveProjectedPins()
  const scene = realityScenes.find((s) => s.id === realitySceneId) || realityScenes[0]
  const isAr = xrMode === 'ar'

  return (
    <group name="remote-reality-scene">
      {/* Lightweight architectural daylight rig (skipped in AR where ArTabletopShowcase supplies its own lights) */}
      {!isAr && (
        <>
          <hemisphereLight args={['#d2e8ff', '#d4be9e', 1.75]} />
          <directionalLight position={[120, 220, 80]} intensity={2.4} color="#fff6e8" />
          <directionalLight position={[-100, 110, -80]} intensity={0.95} color="#b8d9ff" />
        </>
      )}
      <EquirectPanorama imageBase={scene.imageBase} grade={1} profile={0} onReady={() => setAppReady(true)} />
      {scene.id === 'scene-1' && !isAr && showModel3D && (
        <Suspense fallback={null}>
          <FloorplanGroundOverlay />
        </Suspense>
      )}
      {!isAr && (
        <Suspense fallback={null}>
          {scene.models?.map((m) => <BuildingModel key={m.id} model={m} />)}
        </Suspense>
      )}
      {!isAr && (
        <Suspense fallback={null}>
          {showHotspots && scene.lines?.map((l) => <AnimatedRoadLine key={l.id} line={l} />)}
        </Suspense>
      )}
      <HotspotProjector pins={pins} />
      <DevHotspotPicker currentRoomId={scene.id} />
    </group>
  )
}

export function Overlay() {
  return <HotspotOverlay />
}

export default { Scene, Overlay }
