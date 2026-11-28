import * as THREE from 'three';
import { content } from '../content';
import { branchLampSpots, buildBuilding, buildCampus, makeWindows, type Box, type BuiltBuilding, type WindowInstance } from './buildings';
import { buildCars, buildGround, buildLamps, buildTrees } from './props';
import { buildGarage } from './garage';
import { createSky } from './sky';

const EYE_HEIGHT = 1.7;

export function createWorld(canvas: HTMLCanvasElement) {
  const maxDpr = window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 520);
  camera.position.set(0, EYE_HEIGHT, 0);

  const sky = createSky(scene);
  const { length, items } = content;

  scene.add(buildGround(length));
  const campus = items.find((i) => i.style === 'campus');
  const lamps = buildLamps(length, campus ? branchLampSpots(-campus.at) : []);
  const trees = buildTrees(length);
  const passions = content.districts.find((d) => d.id === 'passions')!;
  const cars = buildCars(length, passions.at - 10, passions.at + 40);
  scene.add(lamps.group, trees.group, cars.group);

  const windowInstances: WindowInstance[] = [];
  const buildings: BuiltBuilding[] = items.map((item, i) => {
    if (item.style === 'campus') return buildCampus(item, i, windowInstances);
    if (item.style === 'garage') return buildGarage(item);
    return buildBuilding(item, i, windowInstances);
  });
  buildings.forEach((b) => scene.add(b.group));
  const boxes: Box[] = [...buildings.flatMap((b) => b.boxes), ...lamps.boxes, ...trees.boxes, ...cars.boxes];
  const windows = makeWindows(windowInstances);
  scene.add(windows.mesh);

  const off = new THREE.Color(0x55432e);
  const on = new THREE.Color(0xffe2a0);

  function resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Wider FOV on portrait phones so the street still reads.
    camera.fov = camera.aspect < 0.8 ? 82 : 70;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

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
      const t = Math.min(1, Math.max(0, -z / (length - 25)));
      camera.position.set(x, EYE_HEIGHT + bob, z);
      camera.rotation.set(lookPitch, lookYaw, 0, 'YXZ');
      const s = sky.update(t, camera.position);
      windows.material.color.setScalar(0.3 + 0.7 * s.night);
      lamps.bulbMat.color.lerpColors(off, on, s.night);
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
    setPixelRatio(r: number): void {
      renderer.setPixelRatio(r);
      resize();
    },
  };
}
