import { useMemo } from 'react'
import {
  CubemapPanorama,
  DevHotspotPicker,
  HotspotProjector,
} from '@vr/engine-3d'
import { useAppStore } from '@vr/state'
import { APARTMENT_1PN_ROOMS, APARTMENT_2PN_ROOMS, ROOM_BY_ID } from '@vr/data-fenica'
import { HotspotOverlay, useActiveProjectedPins } from '../HotspotOverlay'
import { RoomStrip } from '../RoomStrip'
import { ApartmentMinimap } from '../ApartmentMinimap'

const ALL_1PN_PATHS = APARTMENT_1PN_ROOMS.map((r) => r.basePath)
const ALL_2PN_PATHS = APARTMENT_2PN_ROOMS.map((r) => r.basePath)

export function Scene() {
  const mode = useAppStore((s) => s.mode)
  const apartmentRoomId = useAppStore((s) => s.apartmentRoomId)
  const setAppReady = useAppStore((s) => s.setAppReady)
  const pins = useActiveProjectedPins()
  const room = ROOM_BY_ID[apartmentRoomId] || ROOM_BY_ID['c1-1']
  const neighborPaths = useMemo(
    () => room.hotspots.map((h) => ROOM_BY_ID[h.targetRoomId]?.basePath).filter(Boolean) as string[],
    [room]
  )
  const allModePaths = mode === 'apartment-2pn' ? ALL_2PN_PATHS : ALL_1PN_PATHS

  return (
    <group name="remote-apartment-scene">
      <CubemapPanorama
        basePath={room.basePath}
        neighborPaths={neighborPaths}
        allModePaths={allModePaths}
        grade={0.55}
        profile={2}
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
      <ApartmentMinimap />
      <RoomStrip />
    </>
  )
}

export default { Scene, Overlay }
