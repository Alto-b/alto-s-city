import * as THREE from 'three';
import type { Box } from './buildings';
import { mulberry32 } from './rng';

const around = (x: number, z: number, hx: number, hz: number): Box => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

const ROAD_HALF = 6;

/** Ground, road, sidewalks and lane markings. */
export function buildGround(length: number): THREE.Group {
  const g = new THREE.Group();
  const span = length + 400;
  const mid = -length / 2;

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, span), new THREE.MeshLambertMaterial({ color: 0x3a3045 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, mid);
  g.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, length + 80), new THREE.MeshLambertMaterial({ color: 0x25252f }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, mid - 10);
  g.add(road);

  const walkMat = new THREE.MeshLambertMaterial({ color: 0x7a7088 });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, length + 80), walkMat);
    w.position.set(s * (ROAD_HALF + 1.8), 0.1, mid - 10);
    g.add(w);
  }

  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 2.2), new THREE.MeshBasicMaterial({ color: 0xb8a37a }), Math.ceil((length + 60) / 6));
  const m = new THREE.Matrix4();
  for (let i = 0; i < dashes.count; i++) {
    m.makeRotationX(-Math.PI / 2).setPosition(0, 0.02, 10 - i * 6);
    dashes.setMatrixAt(i, m);
  }
  g.add(dashes);
  return g;
}

/** Street lamps (poles + glowing bulbs). Returns the bulb material so the sky can drive it. */
export function buildLamps(length: number, extras: { x: number; z: number }[] = []): { group: THREE.Group; bulbMat: THREE.MeshBasicMaterial; boxes: Box[] } {
  const group = new THREE.Group();
  const spacing = 16;
  const spots = [...extras];
  for (let z = 6; z > -length - 10; z -= spacing) {
    for (const s of [-1, 1]) spots.push({ x: s * (ROAD_HALF + 0.5), z });
  }
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x2c2c38 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x55432e });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), poleMat, spots.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), bulbMat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((p, i) => {
    poles.setMatrixAt(i, m.makeTranslation(p.x, 2.3, p.z));
    bulbs.setMatrixAt(i, m.makeTranslation(p.x, 4.7, p.z));
  });
  group.add(poles, bulbs);
  return { group, bulbMat, boxes: spots.map((p) => around(p.x, p.z, 0.3, 0.3)) };
}

export function buildTrees(length: number): { group: THREE.Group; boxes: Box[] } {
  const group = new THREE.Group();
  const rnd = mulberry32(42);
  const spots: { x: number; z: number; s: number }[] = [];
  for (let z = 4; z > -length - 10; z -= 9) {
    for (const side of [-1, 1]) {
      if (rnd() < 0.35) continue;
      spots.push({ x: side * (ROAD_HALF + 2.9), z: z - rnd() * 3, s: 0.8 + rnd() * 0.7 });
    }
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 1.4, 5), new THREE.MeshLambertMaterial({ color: 0x4a3626 }), spots.length);
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.1, 3, 6), new THREE.MeshLambertMaterial({ color: 0x2f6a58 }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  spots.forEach((p, i) => {
    trunk.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.9, p.z), q, new THREE.Vector3(p.s, p.s, p.s)));
    crown.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.2 + 1.4 + 1.5 * p.s, p.z), q, new THREE.Vector3(p.s, p.s, p.s)));
  });
  group.add(trunk, crown);
  return { group, boxes: spots.map((p) => around(p.x, p.z, 0.9, 0.9)) };
}

/** Parked cars along both kerbs, denser in the passions district. */
export function buildCars(length: number, denseFrom: number, denseTo: number): { group: THREE.Group; boxes: Box[] } {
  const group = new THREE.Group();
  const rnd = mulberry32(7);
  const palette = [0xd64545, 0x3b82f6, 0xf5c542, 0xe8e8f0, 0x22c1a0, 0xff7a3d, 0x8a5cf6];
  const cars: { x: number; z: number; c: number }[] = [];
  for (let at = 14; at < length - 14; at += 11) {
    const dense = at >= denseFrom && at <= denseTo;
    for (const side of [-1, 1]) {
      if (rnd() < (dense ? 0.1 : 0.7)) continue;
      cars.push({ x: side * 3.9, z: -(at + rnd() * 4), c: palette[Math.floor(rnd() * palette.length)] });
    }
  }
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.8, 4.2), new THREE.MeshLambertMaterial({ color: 0xffffff }), cars.length);
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.7, 2.2), new THREE.MeshLambertMaterial({ color: 0x1a2236 }), cars.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  cars.forEach((c, i) => {
    body.setMatrixAt(i, m.makeTranslation(c.x, 0.65, c.z));
    cabin.setMatrixAt(i, m.makeTranslation(c.x, 1.35, c.z + 0.2));
    body.setColorAt(i, col.set(c.c));
  });
  group.add(body, cabin);
  return { group, boxes: cars.map((c) => around(c.x, c.z, 1.1, 2.2)) };
}
