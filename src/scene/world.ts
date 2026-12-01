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

const EYE_HEIGHT = 1.7;

export function createWorld(canvas: HTMLCanvasElement) {
  const maxDpr = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 420);
  camera.position.set(0, EYE_HEIGHT, 0);

  if (import.meta.env.DEV) (globalThis as unknown as { __scene: THREE.Scene }).__scene = scene;
  const sky = createSky(scene);
  const { items } = content;
  const boxes: Box[] = [];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x55432e });

  scene.add(buildBigGround(), buildCornerPieces(LOOP_HALF));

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
      renderer.render(scene, camera);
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
      const s = sky.update(t, camera.position);
      windows.material.color.setScalar(0.3 + 0.7 * s.night);
      bulbMat.color.lerpColors(off, on, s.night);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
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
      };
    },
    /** Friendly local under the crosshair, within `maxDist`. */
    gazeNpc(maxDist: number) {
      return people.gaze(camera, maxDist);
    },
    setPixelRatio(r: number): void {
      renderer.setPixelRatio(r);
      resize();
    },
  };
}
