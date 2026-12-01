import * as THREE from 'three';

export interface Bloom {
  render(): void;
  setSize(w: number, h: number): void;
  setPixelRatio(r: number): void;
  /** 0..1: how strong the glow is (more at night). */
  setStrength(s: number): void;
}

/** Soft glow on bright lights (windows, lamps, neon, LED boards). Loaded on demand: the post-processing code is a separate chunk. */
export async function createBloom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<Bloom> {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
    import('three/examples/jsm/postprocessing/EffectComposer.js'),
    import('three/examples/jsm/postprocessing/RenderPass.js'),
    import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
    import('three/examples/jsm/postprocessing/OutputPass.js'),
  ]);
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));
  // threshold high: only genuinely bright pixels glow; radius wide and soft
  const pass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.45, 0.4, 0.92);
  composer.addPass(pass);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    setSize: (w, h) => {
      composer.setSize(w, h);
      pass.resolution.set(w / 2, h / 2);
    },
    setPixelRatio: (r) => composer.setPixelRatio(r),
    setStrength: (s) => {
      pass.strength = 0.12 + 0.38 * s;
    },
  };
}
