import * as THREE from 'three';
import { content } from '../content';
import { bridgeHeight, buildCampus } from './campus';
import { buildBuilding, buildCollege, makeWindows, type Box, type BuiltBuilding, type WindowInstance } from './buildings';
import { buildHome } from './home';
import { boxToWorld, frameMatrix, LOOP_HALF, loopProgress, ROADS } from './layout';
import { buildPark } from './park';
import { buildBigGround, buildCornerPieces, buildRoadProps, buildRoadSurface } from './props';
import { mergeStaticMeshes } from './merge';
import { createPeople } from './people';
import { createSky } from './sky';
import { createTraffic } from './traffic';
import type { Quality } from './quality';
import { swayClock } from './sway';
import { createFx } from './fx';
import type { Bloom } from './bloom';
import { updateWater } from './water';

const EYE_HEIGHT = 1.7;
const WHITE = new THREE.Color(0xffffff);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createWorld(canvas: HTMLCanvasElement) {
  const maxDpr = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 420);
  camera.position.set(0, EYE_HEIGHT, 0);

  if (import.meta.env.DEV) (globalThis as unknown as { __scene: THREE.Scene }).__scene = scene;
  const sky = createSky(scene);
  // The sun's shadow volume follows the walker, so the shadow map's resolution is spent where you are.
  const sun = sky.key;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -46;
  sc.right = 46;
  sc.top = 46;
  sc.bottom = -46;
  sc.near = 10;
  sc.far = 150;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  sun.castShadow = false;
  scene.add(sun.target);
  const SUN_OFFSET = new THREE.Vector3(-26, 36, 62);
  let quality: Quality = 'low';
  let bloom: Bloom | null = null;
  let bloomLoading = false;
  let night = 0;
  const { items } = content;
  const boxes: Box[] = [];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x55432e });

  const ground = buildBigGround();
  ground.receiveShadow = true;
  const corners = buildCornerPieces(LOOP_HALF);
  corners.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
  scene.add(ground, corners);

  // One group per road frame: the road itself, its props, and the buildings placed on it.
  const frames = new Map<string, THREE.Group>();
  const frameOf = (id: string): THREE.Group => {
    let f = frames.get(id);
    if (!f) {
      const r = ROADS[id];
      f = new THREE.Group();
      f.position.set(r.ox, 0, r.oz);
      f.rotation.y = r.theta;
      f.updateMatrixWorld(true);
      scene.add(f);
      frames.set(id, f);
    }
    return f;
  };
  let seed = 11;
  for (const r of Object.values(ROADS)) {
    if (r.kind === 'virtual') continue;
    const f = frameOf(r.id);
    const spec = { length: r.length, loop: r.kind === 'loop', junction: r.junction, open: r.open };
    const surface = buildRoadSurface(spec);
    mergeStaticMeshes(surface);
    f.add(surface);
    const props = buildRoadProps(spec, bulbMat, seed++);
    mergeStaticMeshes(props.group);
    f.add(props.group);
    boxes.push(...props.boxes.map((b) => boxToWorld(r, b)));
  }

  // Park (grass, fountain, café, gate) in world space.
  const park = buildPark(bulbMat);
  mergeStaticMeshes(park.group);
  scene.add(park.group);
  boxes.push(...park.boxes);

  // Buildings: built in street-local space, then framed onto their road; collision data is converted to world space.
  const windowInstances: WindowInstance[] = [];
  const buildings: BuiltBuilding[] = items.map((item, i) => {
    const road = ROADS[item.road];
    const local: WindowInstance[] = [];
    const b = item.style === 'campus' ? buildCampus(item, i, local) : item.style === 'college' ? buildCollege(item, i, local) : item.style === 'home' ? buildHome(item) : buildBuilding(item, i, local);
    mergeStaticMeshes(b.group);
    frameOf(road.id).add(b.group);
    const fm = frameMatrix(road);
    for (const w of local) windowInstances.push({ matrix: w.matrix.clone().premultiply(fm), lit: w.lit });
    b.boxes = b.boxes.map((bx) => boxToWorld(road, bx));
    if (b.zones) b.zones = b.zones.map((z) => ({ id: z.id, box: boxToWorld(road, z.box) }));
    if (b.inside) b.inside = boxToWorld(road, b.inside);
    return b;
  });
  boxes.push(...buildings.flatMap((b) => b.boxes));
  const windows = makeWindows(windowInstances);
  scene.add(windows.mesh);

  // Soft shadows: buildings, trees, lamps and furniture cast onto the ground and onto each other; flat ground planes only receive.
  const shade = (root: THREE.Object3D): void => {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      if (mat.transparent) return;
      m.receiveShadow = true;
      const t = m.geometry.type;
      m.castShadow = t !== 'PlaneGeometry' && t !== 'RingGeometry';
    });
  };
  frames.forEach((f) => shade(f));
  shade(park.group);

  const fx = createFx(scene, reduceMotion);
  const people = createPeople(scene, boxes, buildings);
  const traffic = createTraffic(scene, boxes);
  let lastT = performance.now();

  const off = new THREE.Color(0x55432e);
  const on = new THREE.Color(0xffe2a0);

  /** Size to the canvas's CSS box (it lives in the hero preview or fills the screen), falling back to the window. */
  function resize(): void {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    bloom?.setSize(w, h);
    camera.aspect = w / h;
    // Wider FOV on portrait phones so the street still reads.
    camera.fov = camera.aspect < 0.8 ? 82 : 70;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);

  const raycaster = new THREE.Raycaster();
  const centre = new THREE.Vector2(0, 0);
  const groups = buildings.map((b, i) => {
    b.group.userData.index = i;
    return b.group;
  });
  /** Nearest building hit by the current ray (any part of it), as { index, distance }. */
  const cast = (maxDist: number): { index: number; distance: number } | null => {
    raycaster.far = maxDist;
    const hit = raycaster.intersectObjects(groups, true)[0];
    if (!hit) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o && o.userData.index === undefined) o = o.parent;
    return o ? { index: o.userData.index as number, distance: hit.distance } : null;
  };

  return {
    camera,
    buildings,
    boxes,
    render(): void {
      // bloom only on the high tier and once it is dark enough for the lights to matter
      if (quality === 'high' && bloom && night > 0.12) bloom.render();
      else renderer.render(scene, camera);
    },
    /** Place the camera and update sky/lighting for the walker's world position. */
    update(x: number, z: number, lookYaw: number, lookPitch: number, bob: number): number {
      park.update(performance.now() / 1000);
      const t = loopProgress(x, z);
      // Dev-only debug overrides (overhead camera, fog off) used for layout screenshots.
      const dbg = import.meta.env.DEV ? (globalThis as unknown as { __eyeY?: number; __fogOff?: boolean }) : null;
      if (dbg) scene.fog = dbg.__fogOff ? null : sky.fog;
      camera.position.set(x, dbg?.__eyeY ?? EYE_HEIGHT + bob + bridgeHeight(x, z), z);
      camera.rotation.set(lookPitch, lookYaw, 0, 'YXZ');
      if (!reduceMotion) swayClock.value = performance.now() / 1000;
      const s = sky.update(t, camera.position);
      night = s.night;
      bloom?.setStrength(s.night);
      sun.position.set(x, 0, z).add(SUN_OFFSET);
      sun.target.position.set(x, 0, z);
      sun.target.updateMatrixWorld();
      // glass reflects the sky: tinted by the horizon colour at dusk, plain at night when the lights dominate
      windows.material.color.copy(s.horizon).lerp(WHITE, 0.55).multiplyScalar(0.3 + 0.7 * s.night);
      updateWater(performance.now() / 1000, s.horizon, s.night);
      bulbMat.color.lerpColors(off, on, s.night);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      fx.update(x, z, s.night);
      people.update(dt, x, z, s.night);
      traffic.update(dt, x, z);
      return s.night;
    },
    /** Building under a screen point (NDC), within 200 units. */
    pick(ndcX: number, ndcY: number): number | null {
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      return cast(200)?.index ?? null;
    },
    /** Building the viewer is looking at (screen centre), if within `maxDist`. */
    gaze(maxDist: number): { index: number; distance: number } | null {
      raycaster.setFromCamera(centre, camera);
      return cast(maxDist);
    },
    /** GPU work for the last frame (for the stats panel). */
    info() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        quality,
      };
    },
    /** Friendly local under the crosshair, within `maxDist`. */
    gazeNpc(maxDist: number) {
      return people.gaze(camera, maxDist);
    },
    /** high: shadows + bloom, medium: shadows, low: neither. */
    setQuality(q: Quality): void {
      quality = q;
      sun.castShadow = q !== 'low';
      if (q === 'high' && !bloom && !bloomLoading) {
        bloomLoading = true;
        void import('./bloom').then((m) => m.createBloom(renderer, scene, camera)).then((b) => {
          bloom = b;
          bloom.setPixelRatio(renderer.getPixelRatio());
          const el = renderer.domElement;
          bloom.setSize(el.clientWidth || window.innerWidth, el.clientHeight || window.innerHeight);
        }).catch(() => undefined);
      }
    },
    get quality(): Quality {
      return quality;
    },
    setPixelRatio(r: number): void {
      renderer.setPixelRatio(r);
      bloom?.setPixelRatio(r);
      resize();
    },
  };
}
