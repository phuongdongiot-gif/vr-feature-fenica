import * as THREE from 'three'

/**
 * Convert spherical yaw/pitch in degrees (krpano-style ath/atv) to Cartesian [x, y, z]
 * yaw: 0 looks toward -Z, positive turns right (+X)
 * pitch: 0 is horizon, positive looks up (+Y)
 */
export function yawPitchToVec3(yawDeg: number, pitchDeg: number, radius = 80): [number, number, number] {
  const yaw = THREE.MathUtils.degToRad(yawDeg)
  const pitch = THREE.MathUtils.degToRad(pitchDeg)
  const cosP = Math.cos(pitch)
  return [
    Math.sin(yaw) * cosP * radius,
    Math.sin(pitch) * radius,
    -Math.cos(yaw) * cosP * radius,
  ]
}

export function vec3ToYawPitch(point: THREE.Vector3): { yaw: number; pitch: number } {
  const dir = point.clone().normalize()
  const pitch = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)))
  const yaw = THREE.MathUtils.radToDeg(Math.atan2(dir.x, -dir.z))
  return {
    yaw: Math.round(yaw * 10) / 10,
    pitch: Math.round(pitch * 10) / 10,
  }
}

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}
