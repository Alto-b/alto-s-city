import * as THREE from 'three';
import { makeSway } from './sway';
import type { Box } from './buildings';
import { carBodyGeometry } from './carmodel';
import { mulberry32 } from './rng';

const around = (x: number, z: number, hx: number, hz: number): Box => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

export const ROAD_HALF = 6;
const WALK_W = 3.6;
const walkMat = new THREE.MeshLambertMaterial({ color: 0x7a7088 });
const roadMat = new THREE.MeshLambertMaterial({ color: 0x25252f });
const dashMat = new THREE.MeshBasicMaterial({ color: 0xb8a37a });

/** One big ground plane under everything. */
export function buildBigGround(): THREE.Mesh {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0x3a3045 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, 0);
  return ground;
}

export interface RoadSpec {
  length: number;
  loop: boolean;
  /** No end barrier: the road continues into something (a gate). */
  open?: boolean;
}

/**
 * Road surface in street-local space (travel direction = -z): asphalt, two sidewalks and a dashed centre line.
 * Loop sides run corner to corner (asphalt meets the next side; the outer sidewalk wraps the corner, the inner one
 * stops at the next road's edge). Branches start on the loop's centre line; a raised patch crosses the loop's outer
 * sidewalk, and a low barrier closes the far end.
 */
export function buildRoadSurface(spec: RoadSpec): THREE.Group {
  const g = new THREE.Group();
  const { length, loop } = spec;
  const plane = (w: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    g.add(m);
  };
  const walk = (x: number, z0: number, z1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(WALK_W, 0.2, Math.abs(z1 - z0)), walkMat);
    m.position.set(x, 0.1, (z0 + z1) / 2);
    g.add(m);
  };

  if (loop) {
    plane(ROAD_HALF * 2, length + 12, 0, 0.01, -length / 2, roadMat);
    walk(-(ROAD_HALF + WALK_W / 2), 9.6, -(length + 9.6)); // outer, wraps both corners
    walk(ROAD_HALF + WALK_W / 2, -6, -(length - 6)); // inner, between the neighbouring roads
  } else {
    plane(ROAD_HALF * 2, length, 0, 0.012, -length / 2, roadMat);
    plane(ROAD_HALF * 2, WALK_W, 0, 0.215, -(ROAD_HALF + WALK_W / 2), roadMat); // crosses the loop's outer sidewalk
    walk(-(ROAD_HALF + WALK_W / 2), -(ROAD_HALF + WALK_W), -length);
    walk(ROAD_HALF + WALK_W / 2, -(ROAD_HALF + WALK_W), -length);
    if (!spec.open) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 7.2, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: 0xc9a227 }));
    barrier.position.set(0, 0.25, -length - 0.5);
    g.add(barrier);
    }
  }

  const start = loop ? 3 : 12;
  const end = loop ? length - 3 : length - 3;
  const n = Math.max(0, Math.floor((end - start) / 6) + 1);
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 2.2), dashMat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) dashes.setMatrixAt(i, m.makeRotationX(-Math.PI / 2).setPosition(0, 0.03, -(start + i * 6)));
  g.add(dashes);
  return g;
}

/** Outer-corner sidewalk squares, in world space. */
export function buildCornerPieces(half: number): THREE.Group {
  const g = new THREE.Group();
  const c = half + ROAD_HALF + WALK_W / 2;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(WALK_W, 0.2, WALK_W), walkMat);
      m.position.set(sx * c, 0.1, sz * c);
      g.add(m);
    }
  return g;
}

/** Lamps, trees and parked cars along one road, in street-local space. */
export function buildRoadProps(
  spec: RoadSpec & { junction?: number },
  bulbMat: THREE.MeshBasicMaterial,
  seed: number,
): { group: THREE.Group; boxes: Box[]; lampSpots: { x: number; z: number }[] } {
  const group = new THREE.Group();
  const boxes: Box[] = [];
  const rnd = mulberry32(seed);
  const { length, loop } = spec;
  const from = loop ? 4 : 14; // distance along the road where props start
  const to = loop ? length - 4 : length - 4;
  const nearJunction = (a: number) => loop && spec.junction !== undefined && Math.abs(a - spec.junction) < 10;

  // ---- lamps ----
  const lampSpots: { x: number; z: number }[] = [];
  for (let a = from + 6; a < to; a += 16) {
    if (nearJunction(a)) continue;
    for (const s of [-1, 1]) lampSpots.push({ x: s * (ROAD_HALF + 0.5), z: -a });
  }
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), new THREE.MeshLambertMaterial({ color: 0x2c2c38 }), lampSpots.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), bulbMat, lampSpots.length);
  const m = new THREE.Matrix4();
  lampSpots.forEach((p, i) => {
    poles.setMatrixAt(i, m.makeTranslation(p.x, 2.3, p.z));
    bulbs.setMatrixAt(i, m.makeTranslation(p.x, 4.7, p.z));
    boxes.push(around(p.x, p.z, 0.3, 0.3));
  });
  group.add(poles, bulbs);

  // ---- trees ----
  const trees: { x: number; z: number; s: number }[] = [];
  for (let a = from; a < to; a += 9) {
    if (nearJunction(a)) continue;
    for (const side of [-1, 1]) {
      if (rnd() < 0.4) continue;
      trees.push({ x: side * (ROAD_HALF + 2.9), z: -(a + rnd() * 3), s: 0.8 + rnd() * 0.7 });
    }
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 1.4, 5), new THREE.MeshLambertMaterial({ color: 0x4a3626 }), trees.length);
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.1, 3, 6), makeSway(new THREE.MeshLambertMaterial({ color: 0x2f6a58 }), 0.07), trees.length);
  const q = new THREE.Quaternion();
  trees.forEach((p, i) => {
    trunk.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.9, p.z), q, new THREE.Vector3(p.s, p.s, p.s)));
    crown.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 3.1 * p.s, p.z), q, new THREE.Vector3(p.s, p.s, p.s)));
    boxes.push(around(p.x, p.z, 0.9, 0.9));
  });
  group.add(trunk, crown);

  // ---- a few parked cars ----
  const palette = [0xd64545, 0x3b82f6, 0xf5c542, 0xe8e8f0, 0x22c1a0, 0xff7a3d, 0x8a5cf6];
  const cars: { x: number; z: number; c: number }[] = [];
  for (let a = from + 4; a < to - 4; a += 14) {
    if (nearJunction(a) || nearJunction(a + 4)) continue;
    for (const side of [-1, 1]) {
      if (rnd() < 0.7) continue;
      cars.push({ x: side * 4.95, z: -(a + rnd() * 4), c: palette[Math.floor(rnd() * palette.length)] });
    }
  }
  // Parked at the kerb (outside the traffic lanes at +/-2.8), nose along their side's direction of travel.
  const kinds = cars.map((_, i) => i % 3 === 0);
  const sedans = cars.filter((_, i) => kinds[i]);
  const hatches = cars.filter((_, i) => !kinds[i]);
  const col = new THREE.Color();
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x15161b });
  const paintMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  for (const [list, sedan] of [[sedans, true], [hatches, false]] as const) {
    if (!list.length) continue;
    const body = new THREE.InstancedMesh(carBodyGeometry(sedan), paintMat, list.length);
    const wheels = new THREE.InstancedMesh(wheelGeo, wheelMat, list.length * 4);
    const L = sedan ? 4.3 : 3.7;
    list.forEach((c, i) => {
      const yaw = c.x > 0 ? Math.PI : 0;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      body.setMatrixAt(i, m.compose(new THREE.Vector3(c.x, 0, c.z), q, new THREE.Vector3(1, 1, 1)));
      body.setColorAt(i, col.set(c.c));
      const wz = L / 2 - 0.75;
      let k = 0;
      for (const sx of [-0.8, 0.8]) for (const sz of [-wz, wz]) {
        const off = new THREE.Vector3(sx, 0.35, sz).applyQuaternion(q);
        wheels.setMatrixAt(i * 4 + k++, m.makeTranslation(c.x + off.x, off.y, c.z + off.z));
      }
      boxes.push(around(c.x, c.z, 1.05, L / 2 + 0.1));
    });
    group.add(body, wheels);
  }
  return { group, boxes, lampSpots };
}
