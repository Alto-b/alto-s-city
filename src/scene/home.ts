import * as THREE from 'three';
import type { Item } from '../content';
import { STREET_HALF, type Box, type BuiltBuilding } from './buildings';
import { createCtx, FLOOR, glow, lit, unitBox, unitPlane, type Ctx } from './ctx';
import { addGarage, GARAGE_D, GARAGE_H, GARAGE_SETBACK, GARAGE_W, garageSignMaterial, hazardMaterial } from './garage';
import { buildBedroom, buildGamer, buildKitchen, buildLiving } from './rooms';

const HOME_X0 = 2; // shared wall between garage and home
const HOME_X1 = 28; // far wall
const HOME_H = 3.8; // ceiling height
const T = 0.4; // exterior wall thickness
const D = GARAGE_D;

interface Opening {
  a: number;
  b: number;
  y0: number;
  y1: number;
}

const glassMat = new THREE.MeshBasicMaterial({ color: 0xa8d4ff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
const frameMat = lit(0x2a2d35, 0.4);

/**
 * A wall with openings. `axis` 'x': runs along x at constant z; 'z': runs along z at constant x.
 * Openings with y0 > 0 are windows (glass + frame, collidable); y0 = 0 are doorways (walk-through).
 */
function wall(ctx: Ctx, mat: THREE.Material, axis: 'x' | 'z', fixed: number, t: number, a0: number, a1: number, H: number, ops: Opening[]): void {
  const put = (a: number, b: number, y0: number, y1: number) => {
    if (b - a < 0.001 || y1 - y0 < 0.001) return;
    const len = b - a;
    const mid = (a + b) / 2;
    if (axis === 'x') ctx.add(unitBox, mat, [len, y1 - y0, t], [mid, (y0 + y1) / 2, fixed]);
    else ctx.add(unitBox, mat, [t, y1 - y0, len], [fixed, (y0 + y1) / 2, mid]);
  };
  const block = (a: number, b: number) => {
    if (axis === 'x') ctx.solid((a + b) / 2, fixed, (b - a) / 2, t / 2);
    else ctx.solid(fixed, (a + b) / 2, t / 2, (b - a) / 2);
  };
  const sorted = [...ops].sort((p, q) => p.a - q.a);
  let cur = a0;
  for (const o of sorted) {
    put(cur, o.a, 0, H);
    block(cur, o.a);
    put(o.a, o.b, 0, o.y0); // sill (none for doorways)
    put(o.a, o.b, o.y1, H); // head
    if (o.y0 > 0) {
      block(o.a, o.b);
      const gw = o.b - o.a;
      const gh = o.y1 - o.y0;
      const pane = ctx.add(unitPlane, glassMat, [axis === 'x' ? gw : gh, axis === 'x' ? gh : gw, 1], axis === 'x' ? [(o.a + o.b) / 2, (o.y0 + o.y1) / 2, fixed] : [fixed, (o.y0 + o.y1) / 2, (o.a + o.b) / 2]);
      if (axis === 'z') {
        pane.rotation.y = Math.PI / 2;
        pane.scale.set(gw, gh, 1);
      } else pane.scale.set(gw, gh, 1);
      // frame
      const ft = 0.07;
      for (const [fa, fb, fy0, fy1] of [
        [o.a, o.b, o.y0, o.y0 + ft],
        [o.a, o.b, o.y1 - ft, o.y1],
        [o.a, o.a + ft, o.y0, o.y1],
        [o.b - ft, o.b, o.y0, o.y1],
      ] as [number, number, number, number][]) {
        if (axis === 'x') ctx.add(unitBox, frameMat, [fb - fa, fy1 - fy0, t + 0.04], [(fa + fb) / 2, (fy0 + fy1) / 2, fixed]);
        else ctx.add(unitBox, frameMat, [t + 0.04, fy1 - fy0, fb - fa], [fixed, (fy0 + fy1) / 2, (fa + fb) / 2]);
      }
    } else {
      // doorway: slim frame posts
      const ft = 0.08;
      for (const [fa, fb] of [[o.a, o.a + ft], [o.b - ft, o.b]] as [number, number][]) {
        if (axis === 'x') ctx.add(unitBox, frameMat, [fb - fa, o.y1, t + 0.04], [(fa + fb) / 2, o.y1 / 2, fixed]);
        else ctx.add(unitBox, frameMat, [t + 0.04, o.y1, fb - fa], [fixed, o.y1 / 2, (fa + fb) / 2]);
      }
    }
    cur = o.b;
  }
  put(cur, a1, 0, H);
  block(cur, a1);
}

/**
 * One home: the "Modifikasi Cartel" garage on the street-end side, and a single-storey house next to it with a living
 * room, kitchen, bedroom and gamer den. Everything is walkable; room zones drive the info cards.
 */
export function buildHome(item: Item): BuiltBuilding {
  const left = item.side === 'left';
  const sb = GARAGE_SETBACK;
  const cx = (left ? -1 : 1) * (STREET_HALF + sb + D / 2);
  const cz = -item.at;
  const rotY = left ? Math.PI / 2 : -Math.PI / 2;
  const { root, ctx } = createCtx(cx, cz, rotY);
  const gOx = -GARAGE_W / 2 + HOME_X0 - GARAGE_W / 2 + GARAGE_W / 2; // garage centre x: shared wall at HOME_X0
  const garageCx = HOME_X0 - GARAGE_W / 2;
  void gOx;

  // Garage (street-end half). Its right wall is the shared wall, built below with a door.
  addGarage(ctx, { ox: garageCx, signText: 'MODIFIKASI CARTEL', rightWall: false });

  const wallMat = lit(0xece5d8, 0.55);
  const ceilMat = lit(0x2f3340, 0.4);

  // ---- Shell ----
  // Shared wall (garage height), with a doorway into the living area.
  wall(ctx, lit(0x56627a, 0.35), 'z', HOME_X0, 0.5, -D / 2 + 0.2, D / 2 - 0.2, GARAGE_H, [{ a: 2.2, b: 4.9, y0: 0, y1: 2.8 }]);
  // Back wall (bedroom window), right wall (kitchen window), front wall (door + two big windows).
  wall(ctx, wallMat, 'x', -D / 2 + T / 2, T, HOME_X0, HOME_X1, HOME_H, [{ a: 16.8, b: 20.6, y0: 1.1, y1: 2.5 }]);
  wall(ctx, wallMat, 'z', HOME_X1 - T / 2, T, -D / 2 + T, D / 2 - T, HOME_H, [{ a: 1.2, b: 4.4, y0: 1.2, y1: 2.5 }]);
  wall(ctx, wallMat, 'x', D / 2 - T / 2, T, HOME_X0, HOME_X1, HOME_H, [
    { a: 4.0, b: 11.5, y0: 0.9, y1: 2.55 },
    { a: 13.8, b: 16.2, y0: 0, y1: 2.6 },
    { a: 18.4, b: 26.0, y0: 0.9, y1: 2.55 },
  ]);
  // Interior partitions: z = -1 with doors into the gamer den (x 6-8) and bedroom (x 19-21); x = 14 between them.
  wall(ctx, wallMat, 'x', -1.0, 0.3, HOME_X0 + 0.25, HOME_X1 - T, HOME_H, [
    { a: 5.9, b: 8.1, y0: 0, y1: 2.6 },
    { a: 18.9, b: 21.1, y0: 0, y1: 2.6 },
  ]);
  wall(ctx, wallMat, 'z', 14.0, 0.3, -D / 2 + T, -1.15, HOME_H, []);

  // Ceiling/roof slab with a small front overhang and a porch canopy over the door.
  ctx.add(unitBox, ceilMat, [HOME_X1 - HOME_X0 + 0.8, 0.3, D + 1.4], [(HOME_X0 + HOME_X1) / 2, HOME_H + 0.15, 0.7]);
  ctx.add(unitBox, ceilMat, [4.6, 0.16, 2.4], [15, 3.25, D / 2 + 1.1]);
  for (const px of [13.0, 17.0]) ctx.add(unitBox, ceilMat, [0.14, 3.2, 0.14], [px, 1.6, D / 2 + 2.2]);
  ctx.add(unitBox, glow(0xffe2a0), [3.6, 0.04, 0.4], [15, 3.16, D / 2 + 1.1]); // porch light
  // Facade: charcoal base band, timber door surround and planters.
  const base = lit(0x2b2f38, 0.4);
  const timber = lit(0x7a5836, 0.45);
  for (const [a, b] of [[HOME_X0 + 0.2, 13.6], [16.4, HOME_X1]] as [number, number][]) ctx.add(unitBox, base, [b - a, 0.9, 0.08], [(a + b) / 2, 0.45, D / 2 + 0.04]);
  for (const px of [13.7, 16.3]) ctx.add(unitBox, timber, [0.34, 3.4, 0.14], [px, 1.7, D / 2 + 0.07]);
  ctx.add(unitBox, timber, [3.2, 0.34, 0.14], [15, 3.5, D / 2 + 0.07]);
  for (const px of [12.0, 18.0]) {
    ctx.add(unitBox, base, [1.3, 0.55, 0.6], [px, 0.4, D / 2 + 1.0]);
    for (let i = 0; i < 3; i++) ctx.add(new THREE.SphereGeometry(1, 8, 6), lit(0x2f8f5a, 0.5), [0.32, 0.42, 0.32], [px + (i - 1) * 0.35, 0.95 + (i % 2) * 0.12, D / 2 + 1.0]);
    ctx.solid(px, D / 2 + 1.0, 0.65, 0.3);
  }
  // Door leaf, slightly open.
  const leaf = ctx.add(unitBox, lit(0x7a5836, 0.45), [1.0, 2.5, 0.06], [16.0, 1.25, D / 2 + 0.7]);
  leaf.rotation.y = -1.0;

  // ---- Rooms ----
  buildLiving(ctx);
  buildKitchen(ctx);
  buildBedroom(ctx);
  buildGamer(ctx);

  // ---- Apron, hazard kerb, roadside sign ----
  const total = GARAGE_W + (HOME_X1 - HOME_X0);
  const mid = (garageCx - GARAGE_W / 2 + HOME_X1) / 2;
  ctx.add(unitBox, lit(0x8a8296, 0.3), [total + 4, 0.16, sb], [mid, 0.08, D / 2 + sb / 2]);
  const hazard = ctx.add(unitPlane, hazardMaterial(), [total + 4, 0.7, 1], [mid, 0.18, D / 2 + sb - 0.4]);
  hazard.rotation.x = -Math.PI / 2;
  const postX = garageCx - GARAGE_W / 2 - 1.5;
  ctx.add(new THREE.CylinderGeometry(1, 1, 1, 8), lit(0x39404d, 0.4), [0.1, 4.4, 0.1], [postX, 2.2, D / 2 + sb - 1.2]);
  ctx.add(unitPlane, garageSignMaterial('MODIFIKASI CARTEL'), [6, 6 * (160 / 1024), 1], [postX, 4.3, D / 2 + sb - 1.1]);
  ctx.solid(postX, D / 2 + sb - 1.2, 0.3, 0.3);

  // ---- Zones (world AABBs) for room-based cards ----
  const zones: { id: string; box: Box }[] = [
    { id: 'garage', box: ctx.area(garageCx - GARAGE_W / 2 + 0.3, HOME_X0 - 0.3, -D / 2 + 0.3, D / 2) },
    { id: 'living', box: ctx.area(HOME_X0 + 0.3, 16, -0.9, D / 2) },
    { id: 'kitchen', box: ctx.area(16, HOME_X1 - 0.3, -0.9, D / 2) },
    { id: 'gamer', box: ctx.area(HOME_X0 + 0.3, 13.9, -D / 2 + 0.3, -1.1) },
    { id: 'bedroom', box: ctx.area(14.1, HOME_X1 - 0.3, -D / 2 + 0.3, -1.1) },
  ];
  const inside = ctx.area(garageCx - GARAGE_W / 2, HOME_X1, -D / 2, D / 2 - 0.2);
  void FLOOR;
  return { group: root, item, boxes: ctx.boxes, zones, inside };
}
