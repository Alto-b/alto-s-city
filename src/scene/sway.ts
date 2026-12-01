import * as THREE from 'three';

/** Shared clock for foliage sway (seconds). Left at 0 under reduced motion. */
export const swayClock = { value: 0 };

/**
 * Makes an instanced material's vertices lean in the wind: the further from the base, the more they move, and each
 * instance has its own phase (from its position). No extra draw calls; it is a few lines in the vertex shader.
 */
export function makeSway<M extends THREE.Material>(mat: M, amp = 0.06): M {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSway = swayClock;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayPh = instanceMatrix[3].xz;
        #else
          vec2 swayPh = vec2(0.0);
        #endif
        float swayH = smoothstep(-0.5, 2.6, position.y);
        transformed.x += sin(uSway * 1.5 + swayPh.x * 0.7 + swayPh.y * 0.3) * ${amp.toFixed(3)} * swayH;
        transformed.z += cos(uSway * 1.2 + swayPh.y * 0.6 + swayPh.x * 0.2) * ${(amp * 0.7).toFixed(3)} * swayH;`,
      );
  };
  mat.customProgramCacheKey = () => `sway${amp}`;
  return mat;
}
