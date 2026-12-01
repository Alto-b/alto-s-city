import * as THREE from 'three';

/** One point on the sunset -> night timeline (t = walk progress 0..1). */
interface Key {
  t: number;
  top: number;
  horizon: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  key: number;
  keyI: number;
  night: number;
  sunY: number;
}

const KEYS: Key[] = [
  { t: 0, top: 0x4a3a8a, horizon: 0xff9a6b, fog: 0xe58a64, hemiSky: 0xffc9a0, hemiGround: 0x5a3a4a, hemiI: 1.0, key: 0xffb27a, keyI: 1.6, night: 0, sunY: 0.07 },
  { t: 0.28, top: 0x2a2260, horizon: 0xc2506f, fog: 0x8a4670, hemiSky: 0xd08aa8, hemiGround: 0x352a4a, hemiI: 0.85, key: 0xff8a95, keyI: 1.1, night: 0.4, sunY: 0.0 },
  { t: 0.55, top: 0x070b1f, horizon: 0x1b2a55, fog: 0x0e1730, hemiSky: 0x5a6aa8, hemiGround: 0x0a0f20, hemiI: 0.75, key: 0x7f9bff, keyI: 0.5, night: 1, sunY: -0.15 },
  { t: 0.8, top: 0x1d2a6a, horizon: 0xd46a8a, fog: 0x6a3f6a, hemiSky: 0xb08ab8, hemiGround: 0x2a2440, hemiI: 0.85, key: 0xff9a9a, keyI: 0.9, night: 0.4, sunY: -0.05 },
  // the loop closes: the end is the start again
  { t: 1, top: 0x4a3a8a, horizon: 0xff9a6b, fog: 0xe58a64, hemiSky: 0xffc9a0, hemiGround: 0x5a3a4a, hemiI: 1.0, key: 0xffb27a, keyI: 1.6, night: 0, sunY: 0.07 },
];

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uTime;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float v = 0.0;
  for (int k = 0; k < 4; k++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(s, 700.0) * 2.2 + pow(s, 14.0) * 0.35) * (1.0 - uNight);
  // soft clouds on a plane overhead, drifting slowly; lit by the sunset at the horizon, dim blue at night
  vec2 cuv = d.xz / (d.y + 0.28) * 1.15 + vec2(uTime * 0.006, uTime * 0.002);
  float cl = smoothstep(0.5, 0.82, fbm(cuv)) * smoothstep(0.03, 0.3, d.y);
  vec3 cloudLit = mix(uHorizon, vec3(1.0), 0.45) * (1.0 - uNight * 0.75) + vec3(0.05, 0.07, 0.14) * uNight;
  col = mix(col, cloudLit, cl * 0.62);
  vec2 uv = vec2(atan(d.x, d.z), d.y) * 140.0;
  vec2 id = floor(uv);
  vec2 f = fract(uv) - 0.5;
  float star = step(0.987, hash(id)) * smoothstep(0.28, 0.0, length(f)) * smoothstep(0.08, 0.4, d.y) * uNight;
  col += vec3(star) * (0.5 + 0.5 * hash(id + 3.0)) * (1.0 - cl);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export interface SkyState {
  night: number;
  horizon: THREE.Color;
  key: THREE.DirectionalLight;
}

export function createSky(scene: THREE.Scene) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0.25, 0.07, -1) },
    uSunColor: { value: new THREE.Color(0xffc48a) },
    uNight: { value: 0 },
    uTime: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  scene.add(mesh);

  const fog = new THREE.Fog(0xe58a64, 28, 170);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  // Key light sits behind/above the camera so the faces you actually see catch the sunset.
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.position.set(-0.4, 0.55, 1).multiplyScalar(60);
  scene.add(hemi, key);

  const a = new THREE.Color();
  const b = new THREE.Color();
  const mix = (out: THREE.Color, ca: number, cb: number, f: number) => out.copy(a.set(ca)).lerp(b.set(cb), f);

  function update(t: number, camPos: THREE.Vector3): SkyState {
    const clamped = Math.min(1, Math.max(0, t));
    let i = 0;
    while (i < KEYS.length - 2 && clamped > KEYS[i + 1].t) i++;
    const k0 = KEYS[i];
    const k1 = KEYS[i + 1];
    const raw = (clamped - k0.t) / (k1.t - k0.t);
    const f = raw * raw * (3 - 2 * raw);
    const l = (x: number, y: number) => x + (y - x) * f;

    mix(uniforms.uTop.value, k0.top, k1.top, f);
    mix(uniforms.uHorizon.value, k0.horizon, k1.horizon, f);
    mix(fog.color, k0.fog, k1.fog, f);
    mix(hemi.color, k0.hemiSky, k1.hemiSky, f);
    mix(hemi.groundColor, k0.hemiGround, k1.hemiGround, f);
    hemi.intensity = l(k0.hemiI, k1.hemiI);
    mix(key.color, k0.key, k1.key, f);
    key.intensity = l(k0.keyI, k1.keyI);
    uniforms.uNight.value = l(k0.night, k1.night);
    uniforms.uSunDir.value.y = l(k0.sunY, k1.sunY);
    uniforms.uTime.value = performance.now() / 1000;
    mesh.position.copy(camPos);
    return { night: uniforms.uNight.value, horizon: uniforms.uHorizon.value, key };
  }

  return { update, fog, key };
}
