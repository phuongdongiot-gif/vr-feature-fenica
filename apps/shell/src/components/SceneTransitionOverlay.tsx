import { useAppStore } from '@vr/state'

/**
 * Pure GPU-composited optical aperture transition (opacity + transform only, NO backdrop-filter).
 * Always mounted so CSS transitions smoothly animate 0 -> 1 -> 0 on the compositor thread
 * with zero WebGL readback stalls.
 */
export function SceneTransitionOverlay() {
  const phase = useAppStore((s) => s.sceneTransition?.phase ?? null)
  const inXr = useAppStore((s) => s.xrMode !== 'none')
  if (inXr) return null
  const isIn = phase === 'in'

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[45] flex items-center justify-center will-change-[opacity] transition-opacity ${
        isIn ? 'opacity-100 duration-[140ms] ease-out' : 'opacity-0 duration-[260ms] ease-out'
      }`}
    >
      {/* Smooth optical veil to mask room orientation swap without a hard black flash */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,13,22,0.58)_0%,rgba(6,13,22,0.68)_52%,rgba(4,9,16,0.84)_100%)]" />

      {/* Delicate hairline optical iris (borderless radial gradient, compositor-only scale) */}
      <div
        className={`h-44 w-44 rounded-full bg-[radial-gradient(circle,transparent_68%,rgba(247,225,160,0.32)_70%,transparent_72%)] will-change-transform transition-transform sm:h-64 sm:w-64 ${
          isIn ? 'scale-105 duration-[125ms] ease-out' : 'scale-150 duration-[220ms] ease-out'
        }`}
      />
    </div>
  )
}
