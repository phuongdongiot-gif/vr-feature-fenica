import type { XRStore } from '@react-three/xr'

let cachedStore: XRStore | null = null
let loadingPromise: Promise<XRStore> | null = null

/**
 * Lazily instantiates the shared @react-three/xr store so desktop/mobile users who
 * never click VR/AR pay zero @react-three/xr runtime overhead on initial load.
 */
export async function getOrCreateXrStore(): Promise<XRStore> {
  if (cachedStore) return cachedStore
  if (loadingPromise) return loadingPromise
  loadingPromise = import('@react-three/xr').then(({ createXRStore }) => {
    cachedStore = createXRStore({
      foveation: 0.85,
      frameBufferScaling: 1.15,
      hand: { rayPointer: true, grabPointer: false, touchPointer: true },
      controller: { rayPointer: true, grabPointer: false, teleportPointer: false },
      gaze: true,
      transientPointer: true,
      screenInput: true,
      depthSensing: false,
      offerSession: false,
      emulate: false,
    })
    return cachedStore
  })
  return loadingPromise
}

export function getLoadedXrStore(): XRStore | null {
  return cachedStore
}

export async function exitActiveXrSession(): Promise<void> {
  const session = cachedStore?.getState().session
  if (session) {
    try {
      await session.end()
    } catch {
      // Session already ended
    }
  }
}

/** Triggers a short haptic pulse on connected WebXR controllers (Apple HIG multimodal feedback) */
export function triggerXrHaptic(intensity = 0.25, durationMs = 20) {
  try {
    const session = cachedStore?.getState().session
    if (!session) return
    for (const source of session.inputSources) {
      const gp = source.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, d: number) => Promise<boolean> }[] }) | undefined
      const actuator = gp?.hapticActuators?.[0]
      if (actuator?.pulse) {
        void actuator.pulse(intensity, durationMs).catch(() => {})
      }
    }
  } catch {
    // Runtime does not expose XR haptic actuators
  }
}

/** Synthesizes a whisper-soft glass click via Web Audio API (zero MP3 asset required) */
let audioCtx: AudioContext | null = null
export function playXrClick(pitch = 720, duration = 0.045) {
  if (typeof window === 'undefined') return
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    if (!audioCtx) audioCtx = new Ctor()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(pitch, audioCtx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, audioCtx.currentTime + duration)
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start()
    osc.stop(audioCtx.currentTime + duration)
  } catch {
    // Ignore audio context restriction
  }
}
