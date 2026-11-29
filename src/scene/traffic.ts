import * as THREE from 'three';
import type { Box } from './buildings';
import { LOOP_HALF } from './layout';
import { Path, roundedSquare, yawFor } from './paths';
import { makePerson, randomLook } from './people';
import { mulberry32 } from './rng';
import { cyl, glow, lit, unitBox } from './ctx';

const WHEEL_R = 0.33;
const dark = lit(0x15161b, 0.3);
const glass = new THREE.MeshLambertMaterial({ color: 0x1b2433 });
const head = glow(0xfff1c8);
const tail = glow(0xff3b30);

interface Vehicle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  path: Path;
  s: number;
  v: number;
  base: number;
  half: number;
  len: number;
  box: Box;
}

function add(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, s: [number, number, number], p: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.set(...s);
  mesh.position.set(...p);
  g.add(mesh);
  return mesh;
}
function wheel(g: THREE.Group, x: number, z: number, r = WHEEL_R, w = 0.22): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(x, r, z);
  const m = new THREE.Mesh(cyl, dark);
  m.rotation.z = Math.PI / 2;
  m.scale.set(r, w, r);
  pivot.add(m);
  g.add(pivot);
  return pivot;
}

/** Extrude a side profile (x = model z, y = height) across the car's width, centred on x = 0. */
function profile(pts: [number, number][], width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/** Hatchback / sedan, forward = -z: sloped hood, windscreen and rear window, glass band, roof, mirrors and wheels. */
function car(color: number, sedan: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; half: number; len: number } {
  const g = new THREE.Group();
  const body = lit(color, 0.45);
  const L = sedan ? 4.3 : 3.7;
  const zf = -L / 2;
  const zr = L / 2;
  const base = zf + 1.15; // bottom of the windscreen
  const top = zf + 1.95; // top of the windscreen
  const roofEnd = sedan ? zr - 1.35 : zr - 0.65;
  const rearBase = sedan ? zr - 0.75 : zr - 0.1;
  // lower body: bumper, hood, up to the beltline, trunk
  const lower: [number, number][] = [[zf, 0.3], [zf, 0.6], [zf + 0.25, 0.76], [base, 0.84], [rearBase, 0.84], [zr - 0.05, sedan ? 0.8 : 0.78], [zr, 0.6], [zr, 0.3]];
  g.add(new THREE.Mesh(profile(lower, 1.7), body));
  // glass band (slightly narrower than the body, so it reads as windows set into it)
  const cabin: [number, number][] = [[base, 0.84], [top, 1.4], [roofEnd, 1.4], [rearBase, 0.84]];
  g.add(new THREE.Mesh(profile(cabin, 1.58), glass));
  // body-coloured roof and pillars
  add(g, unitBox, body, [1.62, 0.07, roofEnd - top + 0.1], [0, 1.43, (top + roofEnd) / 2]);
  for (const sx of [-1, 1]) {
    const pillar = add(g, unitBox, body, [0.07, 0.62, 0.09], [sx * 0.8, 1.12, (base + top) / 2]);
    pillar.rotation.x = Math.atan2(top - base, 0.56);
    add(g, unitBox, body, [0.07, 0.56, 0.1], [sx * 0.8, 1.12, (roofEnd + rearBase) / 2]).rotation.x = -Math.atan2(rearBase - roofEnd, 0.56);
    add(g, unitBox, dark, [0.18, 0.12, 0.2], [sx * 0.95, 0.98, base - 0.05]); // mirror
    add(g, unitBox, head, [0.34, 0.14, 0.06], [sx * 0.55, 0.69, zf - 0.01]);
    add(g, unitBox, tail, [0.34, 0.12, 0.06], [sx * 0.55, 0.7, zr + 0.01]);
  }
  add(g, unitBox, dark, [1.5, 0.22, 0.08], [0, 0.4, zf - 0.02]); // bumper
  add(g, unitBox, dark, [1.5, 0.22, 0.08], [0, 0.4, zr + 0.02]);
  const wz = L / 2 - 0.75;
  const wheels = [wheel(g, -0.8, -wz, 0.35, 0.26), wheel(g, 0.8, -wz, 0.35, 0.26), wheel(g, -0.8, wz, 0.35, 0.26), wheel(g, 0.8, wz, 0.35, 0.26)];
  return { group: g, wheels, half: 1.25, len: L };
}

/** Kochi-style auto-rickshaw, forward = -z. */
function auto(): { group: THREE.Group; wheels: THREE.Object3D[]; half: number; len: number } {
  const g = new THREE.Group();
  const yellow = lit(0xf2c230, 0.5);
  const black = lit(0x1d1d22, 0.3);
  add(g, unitBox, yellow, [1.3, 0.7, 1.9], [0, 0.65, 0.35]);
  add(g, unitBox, yellow, [0.9, 0.9, 0.7], [0, 0.8, -0.85]); // front cowl
  add(g, unitBox, glass, [1.1, 0.5, 0.06], [0, 1.35, -0.45]); // windscreen
  add(g, unitBox, black, [1.4, 0.1, 1.9], [0, 1.78, 0.4]); // canopy
  for (const sx of [-1, 1]) {
    add(g, unitBox, black, [0.06, 0.8, 0.06], [sx * 0.62, 1.35, -0.4]);
    add(g, unitBox, black, [0.06, 0.8, 0.06], [sx * 0.62, 1.35, 1.2]);
  }
  add(g, unitBox, head, [0.3, 0.16, 0.06], [0, 0.85, -1.22]);
  add(g, unitBox, tail, [0.8, 0.12, 0.06], [0, 0.7, 1.31]);
  const wheels = [wheel(g, 0, -0.85, 0.3, 0.16), wheel(g, -0.62, 0.8, 0.3, 0.16), wheel(g, 0.62, 0.8, 0.3, 0.16)];
  return { group: g, wheels, half: 0.9, len: 2.7 };
}

/** Motorbike with a rider, forward = -z. Wheelbase ~1.85 m, seat ~0.78 m high, bars ~1.0 m. */
function bike(color: number, rnd: () => number): { group: THREE.Group; wheels: THREE.Object3D[]; half: number; len: number } {
  const g = new THREE.Group();
  const body = lit(color, 0.5);
  add(g, unitBox, body, [0.28, 0.3, 0.7], [0, 0.78, -0.17]); // tank
  add(g, unitBox, dark, [0.26, 0.1, 0.62], [0, 0.72, 0.32]); // seat (top ~0.77)
  add(g, unitBox, dark, [0.18, 0.45, 0.3], [0, 0.42, 0.1]); // engine
  add(g, unitBox, body, [0.2, 0.2, 0.5], [0, 0.55, 0.6]); // tail / rear body
  add(g, unitBox, dark, [0.05, 0.74, 0.05], [0, 0.67, -0.86]).rotation.x = 0.43; // fork leans back toward the rider
  add(g, unitBox, dark, [0.74, 0.04, 0.04], [0, 1.0, -0.72]); // handlebars
  for (const sx of [-1, 1]) add(g, unitBox, dark, [0.12, 0.05, 0.05], [sx * 0.36, 1.0, -0.72]); // grips
  add(g, unitBox, head, [0.2, 0.18, 0.06], [0, 0.88, -1.0]); // headlight
  add(g, unitBox, tail, [0.2, 0.1, 0.06], [0, 0.72, 0.9]);
  const wheels = [wheel(g, 0, -1.0, 0.34, 0.12), wheel(g, 0, 0.85, 0.34, 0.14)];
  for (const sx of [-1, 1]) add(g, unitBox, dark, [0.14, 0.04, 0.05], [sx * 0.26, 0.32, -0.1]); // footpegs

  // Rider: hips on the seat, leaning forward, thighs forward to the pegs, arms reaching the bars.
  const rider = makePerson({ ...randomLook(rnd), hat: 'helmet', hatColor: rnd() < 0.5 ? 0xc0392b : 0x2a5fb0 }, 0.9);
  const LEAN = 0.25;
  rider.group.position.set(0, 0.015, 0.2);
  rider.group.children[0].rotation.x = -LEAN;
  rider.legL.rotation.x = rider.legR.rotation.x = 1.0;
  for (const [arm, sx] of [[rider.armL, -1], [rider.armR, 1]] as const) {
    arm.position.set(sx * 0.28, 1.42 * Math.cos(LEAN), -1.42 * Math.sin(LEAN)); // the shoulders lean with the torso
    arm.rotation.x = 1.1;
    arm.rotation.z = sx * 0.1;
  }
  g.add(rider.group);
  return { group: g, wheels, half: 0.6, len: 2.2 };
}

/**
 * Traffic on the loop road, driving on the left (as in India): clockwise vehicles use the outer lane, anticlockwise the
 * inner one. They keep a gap to the vehicle ahead and stop for anyone standing in front of them.
 */
export function createTraffic(scene: THREE.Scene, boxes: Box[]) {
  const rnd = mulberry32(77);
  const lanes = {
    cw: new Path(roundedSquare(LOOP_HALF + 2.8, 4, true), true),
    ccw: new Path(roundedSquare(LOOP_HALF - 2.8, 4, false), true),
  };
  const vehicles: Vehicle[] = [];
  const root = new THREE.Group();
  scene.add(root);
  const palette = [0xe85d75, 0x3a7bd5, 0xeeeeee, 0x2f9e6b, 0xf08a4b, 0x7a5cc9, 0x222831, 0xd9d9d9];
  const spawn = (lane: Path, kind: 'hatch' | 'sedan' | 'auto' | 'bike', s: number, base: number) => {
    const m = kind === 'auto' ? auto() : kind === 'bike' ? bike(palette[Math.floor(rnd() * palette.length)], rnd) : car(palette[Math.floor(rnd() * palette.length)], kind === 'sedan');
    root.add(m.group);
    const b: Box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
    boxes.push(b);
    vehicles.push({ group: m.group, wheels: m.wheels, path: lane, s, v: base, base, half: m.half, len: m.len, box: b });
  };
  const L = lanes.cw.len;
  spawn(lanes.cw, 'hatch', 0.04 * L, 5.5);
  spawn(lanes.cw, 'auto', 0.24 * L, 4.8);
  spawn(lanes.cw, 'sedan', 0.45 * L, 6);
  spawn(lanes.cw, 'bike', 0.66 * L, 6.5);
  spawn(lanes.cw, 'hatch', 0.85 * L, 5.2);
  const L2 = lanes.ccw.len;
  spawn(lanes.ccw, 'sedan', 0.1 * L2, 5.8);
  spawn(lanes.ccw, 'bike', 0.32 * L2, 6.8);
  spawn(lanes.ccw, 'auto', 0.55 * L2, 4.6);
  spawn(lanes.ccw, 'hatch', 0.78 * L2, 5.4);

  function update(dt: number, px: number, pz: number): void {
    for (const v of vehicles) {
      const p = v.path.at(v.s);
      // gap to the vehicle ahead in the same lane
      let gap = Infinity;
      let lead = 0;
      for (const o of vehicles) {
        if (o === v || o.path !== v.path) continue;
        const d = (((o.s - v.s) % v.path.len) + v.path.len) % v.path.len - (o.len + v.len) / 2;
        if (d < gap) {
          gap = d;
          lead = o.v;
        }
      }
      let target = v.base;
      if (gap < 9) target = Math.max(0, Math.min(target, lead * 0.9 * Math.max(0, gap - 1.2) / 7.8));
      // stop for a walker standing in front
      const dx = px - p.x;
      const dz = pz - p.z;
      const ahead = dx * p.hx + dz * p.hz;
      const side = Math.abs(-dx * p.hz + dz * p.hx);
      if (ahead > 0 && ahead < 10 && side < 1.6 + v.half) target = Math.min(target, Math.max(0, (ahead - 2.8 - v.len / 2) / 4) * v.base);
      v.v += Math.max(-10 * dt, Math.min(3 * dt, target - v.v));
      v.s += v.v * dt;
      const q = v.path.at(v.s);
      v.group.position.set(q.x, 0, q.z);
      v.group.rotation.y = yawFor(q.hx, q.hz);
      for (const w of v.wheels) w.rotation.x -= (v.v * dt) / WHEEL_R;
      const r = v.len / 2 + 0.2;
      const hx = Math.abs(q.hx) * r + Math.abs(q.hz) * v.half;
      const hz = Math.abs(q.hz) * r + Math.abs(q.hx) * v.half;
      v.box.minX = q.x - hx;
      v.box.maxX = q.x + hx;
      v.box.minZ = q.z - hz;
      v.box.maxZ = q.z + hz;
    }
  }
  update(0, 1e5, 1e5);
  if (import.meta.env.DEV) (globalThis as unknown as { __veh: Vehicle[] }).__veh = vehicles;
  return { update };
}
