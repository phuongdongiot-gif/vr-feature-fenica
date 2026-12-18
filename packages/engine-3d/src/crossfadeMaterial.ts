import * as THREE from 'three'

/**
 * Color grade profiles for panorama shaders:
 * - 0: Reality drone daylight (dehaze, crisp sky blue, lush foliage, warm sunlit highlights)
 * - 1: Virtual 3D architectural exterior (gentle warmth + rich cyan pool depth)
 * - 2: Apartment interior 1PN+/2PN (warm 3000K architectural glow + lifted shadow detail)
 */
export type PanoGradeProfile = 0 | 1 | 2

const GRADE_GLSL = /* glsl */ `
  vec3 applyPanoGrade(vec3 orig, float grade, float profile, float isXr) {
    if (grade <= 0.001) return orig;
    vec3 c = orig;

    if (profile < 0.5) {
      // 0: Reality drone daylight — natural, balanced clarity without oversaturating sky/foliage
      float contrast = mix(1.04, 1.025, isXr);
      c = max(c - 0.004, 0.0) / 0.996;
      c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);

      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float sat = maxC - minC;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float vib = mix(0.06, 0.04, isXr) * (1.0 - sat);
      c = mix(vec3(luma), c, 1.0 + vib);

      float skyMask = smoothstep(0.45, 0.85, c.b) * smoothstep(0.03, 0.2, c.b - c.r);
      c *= mix(vec3(1.0), vec3(0.988, 0.998, 1.015), skyMask);

      float greenMask = smoothstep(0.02, 0.16, c.g - max(c.r, c.b) * 0.95);
      c *= mix(vec3(1.0), vec3(0.992, 1.008, 0.994), greenMask);

      float hiMask = smoothstep(0.58, 0.94, luma) * (1.0 - skyMask);
      c *= mix(vec3(1.0), vec3(1.01, 1.003, 0.993), hiMask);
    } else if (profile < 1.5) {
      // 1: Virtual 3D exterior — crisp architectural contrast + vibrant pool & sky
      c = clamp((c - 0.5) * mix(1.06, 1.04, isXr) + 0.5, 0.0, 1.0);
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, 1.05 + 0.18 * (1.0 - (maxC - minC)));
      float hiMask = smoothstep(0.52, 0.90, luma);
      c *= mix(vec3(1.0), vec3(1.02, 1.008, 0.986), hiMask);
    } else {
      // 2: Apartment interior — warm 3000K lighting depth + gentle shadow lift
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shLift = (1.0 - smoothstep(0.0, 0.35, luma)) * 0.028;
      c = clamp(c + shLift, 0.0, 1.0);
      c = clamp((c - 0.5) * mix(1.05, 1.035, isXr) + 0.5, 0.0, 1.0);
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      c = mix(vec3(luma), c, 1.04 + 0.14 * (1.0 - (maxC - minC)));
      // Subtle warm golden glow in mid-highlights (ceiling coves, wood veneer)
      float warmMask = smoothstep(0.35, 0.88, luma);
      c *= mix(vec3(1.0), vec3(1.022, 1.006, 0.978), warmMask);
    }

    return mix(orig, clamp(c, 0.0, 1.0), grade);
  }
`

export function createEquirectCrossfadeMaterial(grade = 0, profile: PanoGradeProfile = 0) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTexA: { value: null as THREE.Texture | null },
      uTexB: { value: null as THREE.Texture | null },
      uMix: { value: 0 },
      uGrade: { value: grade },
      uProfile: { value: profile },
      uXr: { value: 0 },
      uSharpen: { value: 0 },
      uTexelSize: { value: new THREE.Vector2(1 / 4096, 1 / 2048) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        // Paired with scale={[-1, 1, 1]} on SphereGeometry to match legacy Three.js orientation
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTexA;
      uniform sampler2D uTexB;
      uniform float uMix;
      uniform float uGrade;
      uniform float uProfile;
      uniform float uXr;
      uniform float uSharpen;
      uniform vec2 uTexelSize;
      varying vec2 vUv;

      ${GRADE_GLSL}

      vec3 sampleMixed(vec2 uv, float t) {
        vec3 a = texture2D(uTexA, uv).rgb;
        if (t <= 0.001) return a;
        vec3 b = texture2D(uTexB, uv).rgb;
        return mix(a, b, t);
      }

      void main() {
        float t = smoothstep(0.0, 1.0, uMix);
        vec3 col = sampleMixed(vUv, t);

        // 5-tap Contrast-Adaptive Sharpening (CAS) for razor-sharp pancake-lens clarity in VR
        if (uSharpen > 0.001) {
          vec3 n = sampleMixed(vUv + vec2(0.0, uTexelSize.y), t);
          vec3 s = sampleMixed(vUv - vec2(0.0, uTexelSize.y), t);
          vec3 e = sampleMixed(vUv + vec2(uTexelSize.x, 0.0), t);
          vec3 w = sampleMixed(vUv - vec2(uTexelSize.x, 0.0), t);
          vec3 avg = (n + s + e + w) * 0.25;
          vec3 hi = col - avg;
          // Suppress sharpening on already extreme edges to avoid white ringing/halos
          float edge = length(hi);
          float weight = uSharpen * (1.0 - smoothstep(0.18, 0.55, edge));
          col = clamp(col + hi * weight * 1.8, 0.0, 1.0);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb = applyPanoGrade(gl_FragColor.rgb, uGrade, uProfile, uXr);
      }
    `,
  })
}

export function createCubemapCrossfadeMaterial(grade = 0, profile: PanoGradeProfile = 1) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uCubeA: { value: null as THREE.CubeTexture | null },
      uCubeB: { value: null as THREE.CubeTexture | null },
      uMix: { value: 0 },
      uGrade: { value: grade },
      uProfile: { value: profile },
      uXr: { value: 0 },
      uSharpen: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform samplerCube uCubeA;
      uniform samplerCube uCubeB;
      uniform float uMix;
      uniform float uGrade;
      uniform float uProfile;
      uniform float uXr;
      uniform float uSharpen;
      varying vec3 vDir;

      ${GRADE_GLSL}

      vec3 sampleCubeMixed(vec3 d, float t) {
        vec3 a = textureCube(uCubeA, d).rgb;
        if (t <= 0.001) return a;
        vec3 b = textureCube(uCubeB, d).rgb;
        return mix(a, b, t);
      }

      void main() {
        vec3 dir = normalize(vec3(vDir.x, vDir.y, -vDir.z));
        float t = smoothstep(0.0, 1.0, uMix);
        vec3 col = sampleCubeMixed(dir, t);

        // Tangent-basis 4-tap CAS sharpening for crisp 2048px cubemap details in VR (avoids dFdx/dFdy artifacts at cube corners)
        if (uSharpen > 0.001) {
          vec3 refUp = abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 tx = normalize(cross(refUp, dir)) * 0.0008;
          vec3 ty = cross(dir, tx);
          vec3 avg = (
            sampleCubeMixed(dir + tx, t) +
            sampleCubeMixed(dir - tx, t) +
            sampleCubeMixed(dir + ty, t) +
            sampleCubeMixed(dir - ty, t)
          ) * 0.25;
          vec3 hi = col - avg;
          float edge = length(hi);
          float weight = uSharpen * (1.0 - smoothstep(0.18, 0.55, edge));
          col = clamp(col + hi * weight * 1.4, 0.0, 1.0);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb = applyPanoGrade(gl_FragColor.rgb, uGrade, uProfile, uXr);
      }
    `,
  })
}
