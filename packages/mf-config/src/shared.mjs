/**
 * Strict singleton shared dependency matrix for React 19 + R3F v9 + Three.js MF 2.0.
 * Prevents duplicate React dispatchers, duplicate THREE instances, and duplicate WebGL/RAF loops.
 */
export function createSharedConfig(include3d = true) {
  const base = {
    react: { singleton: true, requiredVersion: '^19.0.0' },
    'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
    'react-router-dom': { singleton: true, requiredVersion: '^7.0.0' },
    '@react-spring/web': { singleton: true, requiredVersion: '^10.0.0' },
    '@use-gesture/react': { singleton: true, requiredVersion: '^10.0.0' },
    // Do NOT share `zustand` across MF: @vr/state & @react-three/fiber are already singletons using zustand v5,
    // while @react-three/xr@6 requires its own zustand ^4.5.2 (3-arg useStore equalityFn; v5 causes React #185).
    '@tanstack/react-query': { singleton: true, requiredVersion: '^5.0.0' },
    '@vr/state': { singleton: true, requiredVersion: false },
    '@vr/ui-kit': { singleton: true, requiredVersion: false },
    '@vr/data-fenica': { singleton: true, requiredVersion: false },
  }

  if (!include3d) return base

  return {
    ...base,
    three: { singleton: true, requiredVersion: '^0.176.0' },
    '@react-three/fiber': { singleton: true, requiredVersion: '^9.0.0' },
    // Do NOT share `@react-three/drei` as a singleton: sharing the barrel disables Rspack tree-shaking
    // and ships ~1.58 MB of unused helpers (FBXLoader, Cloud, Stars, troika) on initial load.
    // `three` and `@react-three/fiber` stay singletons so all drei helpers share one WebGL/R3F context.
    '@react-three/xr': { singleton: true, requiredVersion: '^6.0.0' },
    '@react-spring/three': { singleton: true, requiredVersion: '^10.0.0' },
    maath: { singleton: true, requiredVersion: '^0.10.0' },
    '@vr/engine-3d': { singleton: true, requiredVersion: false },
  }
}

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}
