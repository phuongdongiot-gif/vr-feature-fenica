import { BackSide } from 'three'
import { vec3ToYawPitch } from './math'
import { useAppStore, pickerListeners } from '@vr/state'


export function DevHotspotPicker({ currentRoomId }: { currentRoomId: string }) {
  const enabled = useAppStore((s) => s.devPickerEnabled)
  if (!enabled) return null

  return (
    <mesh
      onClick={(e) => {
        e.stopPropagation()
        const { yaw, pitch } = vec3ToYawPitch(e.point)
        const snippet = `{ id: '${currentRoomId}-new', targetRoomId: '', label: 'Điểm mới', yaw: ${yaw}, pitch: ${pitch} },`
        navigator.clipboard?.writeText(snippet).catch(() => {})
        pickerListeners.forEach((fn) => fn(`yaw: ${yaw}°, pitch: ${pitch}° (đã copy)`))
        console.info('[DevHotspotPicker] Copied:', snippet)
      }}
    >
      <sphereGeometry args={[120, 32, 24]} />
      <meshBasicMaterial side={BackSide} transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}
