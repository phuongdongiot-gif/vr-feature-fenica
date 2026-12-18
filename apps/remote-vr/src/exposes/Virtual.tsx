import { useMemo } from 'react'
import {
  CubemapPanorama,
  DevHotspotPicker,
  HotspotProjector,
} from '@vr/engine-3d'
import { useAppStore } from '@vr/state'
import { ROOM_BY_ID, VIRTUAL_ROOMS } from '@vr/data-fenica'
import { HotspotOverlay, useActiveProjectedPins } from '../HotspotOverlay'
import { RoomStrip } from '../RoomStrip'

const ALL_VIRTUAL_PATHS = VIRTUAL_ROOMS.map((r) => r.basePath)

export function Scene() {
  const virtualRoomId = useAppStore((s) => s.virtualRoomId)
  const setAppReady = useAppStore((s) => s.setAppReady)
  const pins = useActiveProjectedPins()
  const room = ROOM_BY_ID[virtualRoomId] || ROOM_BY_ID['tong-quan']
  const neighborPaths = useMemo(
    () => room.hotspots.map((h) => ROOM_BY_ID[h.targetRoomId]?.basePath).filter(Boolean) as string[],
    [room]
  )

  return (
    <group name="remote-virtual-scene">
      <CubemapPanorama
        basePath={room.basePath}
        neighborPaths={neighborPaths}
        allModePaths={ALL_VIRTUAL_PATHS}
        grade={0.45}
        profile={1}
        onReady={() => setAppReady(true)}
      />
      <HotspotProjector pins={pins} />
      <DevHotspotPicker currentRoomId={room.id} />
    </group>
  )
}

export function Overlay() {
  return (
    <>
      <HotspotOverlay />
      <RoomStrip />
    </>
  )
}

export default { Scene, Overlay }
