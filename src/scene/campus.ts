import * as THREE from 'three';
import { makeSway } from './sway';
import { registerWater } from './water';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Item } from '../content';
import { CAMPUS_DEPTH, CAMPUS_HALF_W, CAMPUS_ROAD_HALF, CAMPUS_X0, campusSignTexture, createBuilding, logoTexture, type Box, type BuiltBuilding, type Spec, type WindowInstance } from './buildings';
import { canvas, cyl, FONT, glow, lit, sphere, tex, unitBox, unitPlane } from './ctx';
import { ROADS } from './layout';
import { mulberry32 } from './rng';

const MINT = 0x3ad6c0;

// Footbridge over the reflecting pool: deck top 0.61 m between u = 49.7 and 60.3, with 2.5 m ramps at both ends.
const DECK_TOP = 0.61;
const DECK_U0 = 49.7;
const DECK_U1 = 60.3;
const RAMP = 2.5;

/** Walkable surface height at a world position (non-zero only on the campus footbridge and its ramps). */
export function bridgeHeight(x: number, z: number): number {
  const r = ROADS.campus;
  const c = Math.cos(r.theta);
  const sn = Math.sin(r.theta);
  const lx = (x - r.ox) * c - (z - r.oz) * sn;
  const lz = (x - r.ox) * sn + (z - r.oz) * c;
  const u = lx - CAMPUS_X0;
  const v = lz + 30; // the compound axis is at local z = -(item.at) = -30
  if (Math.abs(v) > 2) return 0;
  if (u >= DECK_U0 && u <= DECK_U1) return DECK_TOP;
  if (u > DECK_U0 - RAMP && u < DECK_U0) return (DECK_TOP * (u - (DECK_U0 - RAMP))) / RAMP;
  if (u > DECK_U1 && u < DECK_U1 + RAMP) return (DECK_TOP * (DECK_U1 + RAMP - u)) / RAMP;
  return 0;
}

/** Rounded top-down helper: plane lying on the ground. */
function flatPlane(root: THREE.Object3D, mat: THREE.Material, x: number, z: number, sx: number, sz: number, y: number): void {
  const m = new THREE.Mesh(unitPlane, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(sx, sz, 1);
  m.position.set(x, y, z);
  root.add(m);
}


/** A proper bicycle (long axis = x, forward = +x, ~1.7 m long, 1.05 m to the bars) as one vertex-coloured mesh. */
function bicycleGeometry(frame: number, basket = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => {
    const out = g.index ? g.toNonIndexed() : g;
    out.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const n = out.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return out;
  };
  /** A round-ish bar from (x0, y0) to (x1, y1) in the bike's side plane, at lateral offset z. */
  const bar = (x0: number, y0: number, x1: number, y1: number, t: number, color: number, z = 0) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.BoxGeometry(len, t, t);
    g.rotateZ(Math.atan2(y1 - y0, x1 - x0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
    parts.push(paint(g, color));
  };
  const R = 0.34;
  const rear = { x: -0.52, y: R };
  const front = { x: 0.52, y: R };
  const bb = { x: -0.1, y: 0.3 };
  const seatTop = { x: -0.24, y: 0.9 };
  const headTop = { x: 0.34, y: 0.9 };
  const headBot = { x: 0.4, y: 0.72 };
  for (const hub of [rear, front]) {
    const tyre = new THREE.TorusGeometry(R, 0.035, 6, 24);
    tyre.translate(hub.x, hub.y, 0);
    parts.push(paint(tyre, 0x15161b));
    const rim = new THREE.TorusGeometry(R - 0.045, 0.012, 4, 24);
    rim.translate(hub.x, hub.y, 0);
    parts.push(paint(rim, 0xc9ccd4));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI;
      bar(hub.x - Math.cos(a) * (R - 0.05), hub.y - Math.sin(a) * (R - 0.05), hub.x + Math.cos(a) * (R - 0.05), hub.y + Math.sin(a) * (R - 0.05), 0.008, 0xb9bcc6);
    }
    const hubG = new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8);
    hubG.rotateX(Math.PI / 2);
    hubG.translate(hub.x, hub.y, 0);
    parts.push(paint(hubG, 0x8a8f9c));
  }
  // diamond frame
  bar(rear.x, rear.y, bb.x, bb.y, 0.028, frame, 0.04); // chain stay
  bar(rear.x, rear.y, seatTop.x, seatTop.y, 0.022, frame, 0.04); // seat stay
  bar(bb.x, bb.y, seatTop.x, seatTop.y, 0.036, frame); // seat tube
  bar(seatTop.x, seatTop.y - 0.03, headTop.x, headTop.y - 0.03, 0.036, frame); // top tube
  bar(bb.x, bb.y, headBot.x, headBot.y, 0.048, frame); // down tube
  bar(headBot.x, headBot.y, headTop.x, headTop.y, 0.04, frame); // head tube
  bar(headBot.x, headBot.y, front.x, front.y, 0.026, 0x2a2d35, 0.05); // fork
  bar(headBot.x, headBot.y, front.x, front.y, 0.026, 0x2a2d35, -0.05);
  // stem, handlebars and grips
  bar(headTop.x, headTop.y, headTop.x - 0.05, 1.04, 0.03, 0x2a2d35);
  const barG = new THREE.BoxGeometry(0.03, 0.03, 0.56);
  barG.translate(headTop.x - 0.05, 1.04, 0);
  parts.push(paint(barG, 0x2a2d35));
  for (const sz of [-1, 1]) {
    const grip = new THREE.BoxGeometry(0.05, 0.04, 0.1);
    grip.translate(headTop.x - 0.05, 1.04, sz * 0.27);
    parts.push(paint(grip, 0x111116));
  }
  // saddle + post
  bar(seatTop.x, seatTop.y, seatTop.x - 0.02, 0.97, 0.025, 0x8a8f9c);
  const saddle = new THREE.BoxGeometry(0.26, 0.05, 0.13);
  saddle.translate(seatTop.x - 0.03, 0.99, 0);
  parts.push(paint(saddle, 0x6b3f26));
  // chainring, crank and pedals
  const ring = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14);
  ring.rotateX(Math.PI / 2);
  ring.translate(bb.x, bb.y, 0.05);
  parts.push(paint(ring, 0xb9bcc6));
  bar(bb.x, bb.y, bb.x + 0.09, bb.y - 0.14, 0.025, 0x8a8f9c, 0.09);
  bar(bb.x, bb.y, bb.x - 0.09, bb.y + 0.14, 0.025, 0x8a8f9c, -0.09);
  for (const [px, py, pz] of [[bb.x + 0.09, bb.y - 0.14, 0.14], [bb.x - 0.09, bb.y + 0.14, -0.14]] as [number, number, number][]) {
    const pedal = new THREE.BoxGeometry(0.11, 0.02, 0.07);
    pedal.translate(px, py, pz);
    parts.push(paint(pedal, 0x15161b));
  }
  // coloured mudguards over both wheels
  for (const hub of [rear, front]) {
    const guard = new THREE.TorusGeometry(R + 0.045, 0.012, 4, 14, 1.35);
    guard.rotateZ(Math.PI / 2 - 0.675);
    guard.scale(1, 1, 4.5);
    guard.translate(hub.x, hub.y, 0);
    parts.push(paint(guard, frame));
  }
  // rear carrier, chain, bell, brake levers and reflectors
  bar(rear.x - 0.05, 0.78, rear.x - 0.3, 0.78, 0.02, 0x2a2d35, 0.06);
  bar(rear.x - 0.05, 0.78, rear.x - 0.3, 0.78, 0.02, 0x2a2d35, -0.06);
  bar(rear.x - 0.3, 0.78, rear.x - 0.3, 0.8, 0.02, 0x2a2d35);
  bar(bb.x, bb.y + 0.09, rear.x, rear.y + 0.035, 0.012, 0x1a1a1f, 0.06);
  bar(bb.x, bb.y - 0.09, rear.x, rear.y - 0.035, 0.012, 0x1a1a1f, 0.06);
  const bell = new THREE.CylinderGeometry(0.03, 0.035, 0.03, 8);
  bell.translate(headTop.x - 0.05, 1.09, 0.1);
  parts.push(paint(bell, 0xd9d9e0));
  for (const sz of [-1, 1]) {
    bar(headTop.x - 0.04, 1.06, headTop.x + 0.07, 1.04, 0.012, 0x15161b, sz * 0.2);
    const refl = new THREE.BoxGeometry(0.04, 0.03, 0.01);
    refl.translate(rear.x, rear.y + 0.14, sz * 0.045);
    parts.push(paint(refl, 0xff7a1a));
  }
  const rearLight = new THREE.BoxGeometry(0.04, 0.05, 0.05);
  rearLight.translate(rear.x - 0.3, 0.8, 0);
  parts.push(paint(rearLight, 0xff2d2d));
  const lamp = new THREE.BoxGeometry(0.06, 0.05, 0.06);
  lamp.translate(headTop.x + 0.06, 0.98, 0);
  parts.push(paint(lamp, 0xfff1c8));
  bar(rear.x + 0.2, 0.3, rear.x + 0.34, 0.01, 0.02, 0x2a2d35, 0.1);
  if (basket) {
    const b = new THREE.BoxGeometry(0.28, 0.16, 0.34);
    b.translate(headTop.x + 0.2, 0.98, 0);
    parts.push(paint(b, 0xc8995a));
  }
  return mergeGeometries(parts)!;
}

/**
 * The CodeFascia campus, in the campus road's street-local frame (x = outward from the loop, z = lateral).
 *
 * A branch road runs from the loop to a security gate (u = 0); a tree-lined avenue leads into a landscaped quad with a
 * reflecting pool and footbridge, a logo monolith plaza, a volleyball court, an amphitheatre, picnic tables and lounge
 * chairs. Two mid-rise wings flank the quad, a glass rotunda cafeteria sits off the avenue, and the HQ tower rises
 * behind a glass atrium at the far end. u runs along the axis, v across it.
 */
export function buildCampus(item: Item, index: number, windows: WindowInstance[]): BuiltBuilding {
  const rnd = mulberry32(index * 7919 + 13);
  const root = new THREE.Group();
  const boxes: Box[] = [];
  const z0 = -item.at;
  const X = (u: number) => CAMPUS_X0 + u;
  const Z = (v: number) => z0 + v;
  const solid = (u: number, v: number, hu: number, hv: number) => boxes.push({ minX: X(u - hu), maxX: X(u + hu), minZ: Z(v - hv), maxZ: Z(v + hv) });
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], u: number, y: number, v: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(...s);
    m.position.set(X(u), y, Z(v));
    root.add(m);
    return m;
  };
  const flat = (mat: THREE.Material, u: number, v: number, su: number, sv: number, y: number) => flatPlane(root, mat, X(u), Z(v), su, sv, y);

  const grass = lit(0x2f6a46, 0.5);
  const paving = lit(0xbdb6a8, 0.5);
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x25252f });
  const walkMat = new THREE.MeshLambertMaterial({ color: 0x7a7088 });
  const wood = lit(0x8a6a48, 0.5);
  const dark = lit(0x23262d, 0.35);
  const stone = lit(0x8d8579, 0.5);
  const mintGlow = glow(MINT);
  const warm = glow(0xffe2a0);
  const tint = (c: string, l: number) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString();

  // ---- Branch road from the loop to the gate (raised across the loop's sidewalk) ----
  const roadLen = CAMPUS_X0 - 9.6;
  const across = new THREE.Mesh(unitPlane, roadMat);
  across.rotation.x = -Math.PI / 2;
  across.scale.set(3.8, CAMPUS_ROAD_HALF * 2, 1);
  across.position.set(7.9, 0.215, z0);
  root.add(across);
  const road = new THREE.Mesh(unitPlane, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.scale.set(roadLen, CAMPUS_ROAD_HALF * 2, 1);
  road.position.set(9.6 + roadLen / 2, 0.01, z0);
  root.add(road);
  for (const s of [-1, 1]) {
    const walk = new THREE.Mesh(unitBox, walkMat);
    walk.scale.set(roadLen, 0.2, 2.4);
    walk.position.set(9.6 + roadLen / 2, 0.1, z0 + s * (CAMPUS_ROAD_HALF + 1.2));
    root.add(walk);
  }

  // ---- Compound ground: grass everywhere, then the avenue, paths and plazas on top ----
  flat(grass, CAMPUS_DEPTH / 2, 0, CAMPUS_DEPTH, CAMPUS_HALF_W * 2, 0.012);
  flat(roadMat, 17, 0, 34, CAMPUS_ROAD_HALF * 2 + 2, 0.02); // avenue
  for (const s of [-1, 1]) put(unitBox, paving, [34, 0.12, 3.2], 17, 0.06, s * 6.6); // avenue sidewalks
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 0.14), new THREE.MeshBasicMaterial({ color: 0xb8a37a }), 6);
  const dm = new THREE.Matrix4();
  for (let i = 0; i < 6; i++) dashes.setMatrixAt(i, dm.makeRotationX(-Math.PI / 2).setPosition(X(4 + i * 5.5), 0.03, z0));
  root.add(dashes);
  put(unitBox, paving, [48, 0.05, 5], 58, 0.035, 0); // axis path through the quad
  for (const u of [40, 76]) put(unitBox, paving, [4, 0.05, CAMPUS_HALF_W * 2 - 22], u, 0.035, 0); // cross paths
  put(unitBox, paving, [26, 0.05, 4], 86, 0.035, 0); // forecourt in front of the atrium
  put(new THREE.CylinderGeometry(1, 1, 1, 48), paving, [7.8, 0.06, 7.8], 70, 0.04, 0); // monolith plaza

  // ---- Security gate: pillars, beam with the company sign, guard booth ----
  const pillarMat = lit(0x2f3340, 0.5);
  for (const s of [-1, 1]) {
    put(unitBox, pillarMat, [1.5, 5.4, 1.5], 1, 2.7, s * 8.4);
    solid(1, s * 8.4, 0.8, 0.8);
  }
  put(unitBox, pillarMat, [1.6, 1.2, 18.6], 1, 5.6, 0);
  put(unitBox, mintGlow, [0.12, 0.12, 18.6], 0.1, 4.9, 0);
  const gateSign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: campusSignTexture(item.title), transparent: true }));
  gateSign.scale.set(9.6, 2.4, 1);
  gateSign.rotation.y = -Math.PI / 2;
  gateSign.position.set(X(0.2), 7.4, Z(0));
  root.add(gateSign);
  const gateSignBack = gateSign.clone();
  gateSignBack.rotation.y = Math.PI / 2;
  gateSignBack.position.x = X(1.8);
  root.add(gateSignBack);
  // Security cabin: a raised plinth, solid lower walls, glazed upper walls, an open doorway facing the avenue, an
  // overhanging roof with a mint edge, a desk, monitor and chair inside, plus a CCTV pole and a boom barrier.
  {
    const BU = 4;
    const BV = 10.8;
    const hw = 1.6;
    const bodyMat = lit(0x2f3340, 0.5);
    const paneMat = new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: 0.3, depthWrite: false });
    put(unitBox, lit(0x6f6a62, 0.5), [3.7, 0.1, 3.7], BU, 0.05, BV); // plinth
    put(unitBox, lit(0x3a3f4d, 0.4), [3.1, 0.04, 3.1], BU, 0.12, BV); // floor
    // lower walls (front has the doorway, 1.0 m wide at u = 4)
    const lowH = 1.0;
    const wallY = 0.1 + lowH / 2;
    // (walls run between the corner posts, so no faces overlap or share a plane)
    put(unitBox, bodyMat, [1.03, lowH, 0.16], BU - 1.015, wallY, BV - hw); // front wall left of the door
    put(unitBox, bodyMat, [1.03, lowH, 0.16], BU + 1.015, wallY, BV - hw); // front wall right of the door
    put(unitBox, bodyMat, [3.06, lowH, 0.16], BU, wallY, BV + hw); // back
    put(unitBox, bodyMat, [0.16, lowH, 3.06], BU - hw, wallY, BV); // sides
    put(unitBox, bodyMat, [0.16, lowH, 3.06], BU + hw, wallY, BV);
    // glass above the lower walls, and a lintel over the door
    const glassH = 1.5;
    const glassY = 0.1 + lowH + glassH / 2;
    // glass on the back and sides only: the front is solid wall + the doorway, so the door stays clear
    for (const [w, d, du, dv] of [[3.0, 0.04, 0, hw], [0.04, 3.0, -hw, 0], [0.04, 3.0, hw, 0]] as [number, number, number, number][]) put(unitBox, paneMat, [w, glassH, d], BU + du, glassY, BV + dv);
    for (const sx of [-1, 1]) put(unitBox, paneMat, [1.03, glassH, 0.04], BU + sx * 1.015, glassY, BV - hw); // front windows beside the door
    put(unitBox, bodyMat, [0.97, 0.5, 0.16], BU, 2.35, BV - hw); // lintel over the doorway (opening: floor to 2.1)
    // an open door leaf swung outward, with a glass window and a handle
    const leaf = put(unitBox, bodyMat, [0.05, 2.05, 0.9], BU + 0.5, 1.12, BV - hw - 0.5);
    void leaf;
    put(unitBox, paneMat, [0.09, 0.8, 0.5], BU + 0.5, 1.6, BV - hw - 0.5);
    put(unitBox, lit(0xb9bcc6, 0.6), [0.04, 0.04, 0.16], BU + 0.45, 1.05, BV - hw - 0.85);
    // corner posts + a mid mullion on each glazed side
    for (const [du, dv] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) put(unitBox, bodyMat, [0.14, 2.5, 0.14], BU + du, 1.35, BV + dv);
    // roof: slab with overhang, mint edge strip, AC unit and a vent
    put(unitBox, bodyMat, [3.9, 0.18, 3.9], BU, 2.7, BV);
    for (const sgn of [-1, 1]) {
      put(unitBox, mintGlow, [3.96, 0.05, 0.08], BU, 2.585, BV + sgn * 1.93); // mint edge ring hangs under the slab rim
      put(unitBox, mintGlow, [0.08, 0.05, 3.8], BU + sgn * 1.93, 2.585, BV);
    }
    put(unitBox, lit(0xb9bcc6, 0.55), [0.9, 0.35, 0.6], BU + 0.8, 3.0, BV + 0.4);
    put(unitBox, dark, [0.4, 0.2, 0.4], BU - 0.9, 2.9, BV - 0.5);
    // SECURITY sign on the roof fascia
    const [sc, sg] = canvas(512, 96);
    sg.fillStyle = '#0b0e1a';
    sg.beginPath();
    sg.roundRect(4, 4, 504, 88, 16);
    sg.fill();
    sg.strokeStyle = '#3ad6c0';
    sg.lineWidth = 6;
    sg.stroke();
    sg.fillStyle = '#e8fffb';
    sg.font = `800 52px ${FONT}`;
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    sg.fillText('SECURITY', 256, 52);
    const secSign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(sc), transparent: true }));
    secSign.scale.set(1.9, 0.36, 1);
    secSign.rotation.y = Math.PI;
    secSign.position.set(X(BU), 2.7, Z(BV - hw - 0.4));
    root.add(secSign);
    // interior: desk, monitor, keyboard, chair, lamp strip, clipboard rack
    put(unitBox, wood, [2.2, 0.06, 0.8], BU, 0.85, BV + 1.05);
    put(unitBox, dark, [2.2, 0.7, 0.1], BU, 0.5, BV + 0.7);
    put(unitBox, dark, [0.1, 0.7, 0.7], BU - 1.05, 0.5, BV + 1.05);
    put(unitBox, dark, [0.1, 0.7, 0.7], BU + 1.05, 0.5, BV + 1.05);
    put(unitBox, dark, [0.62, 0.4, 0.05], BU - 0.4, 1.2, BV + 1.25);
    put(unitBox, glow(0x7fe0ff), [0.56, 0.34, 0.02], BU - 0.4, 1.2, BV + 1.22);
    put(unitBox, dark, [0.4, 0.02, 0.14], BU - 0.4, 0.89, BV + 0.95);
    put(unitBox, lit(0x2a8f86, 0.5), [0.5, 0.08, 0.5], BU + 0.2, 0.5, BV + 0.2); // chair seat
    put(unitBox, lit(0x2a8f86, 0.5), [0.5, 0.5, 0.06], BU + 0.2, 0.8, BV - 0.05); // chair back (door side)
    put(unitBox, dark, [0.06, 0.4, 0.06], BU + 0.2, 0.28, BV + 0.2);
    put(unitBox, warm, [2.4, 0.05, 0.25], BU, 2.5, BV);
    put(unitBox, lit(0xc0392b, 0.5), [0.35, 0.02, 0.28], BU + 0.6, 0.9, BV + 1.1); // logbook
    // CCTV pole and a boom barrier at the gate (arm raised)
    put(unitBox, dark, [0.08, 3.4, 0.08], 6.8, 1.7, BV - 1.4);
    put(unitBox, dark, [0.34, 0.2, 0.2], 6.8, 3.4, BV - 1.4).rotation.y = 0.5;
    put(unitBox, glow(0xff4d4d), [0.05, 0.05, 0.05], 6.8, 3.34, BV - 1.55);
    put(unitBox, lit(0xc9a227, 0.5), [0.4, 1.0, 0.4], 2.2, 0.5, 4.5);
    // the arm pivots at the top of the post (y = 1.0, v = 4.5) and stands raised, leaning over the road edge
    const ang = 1.35;
    const dy = Math.sin(ang);
    const dvv = -Math.cos(ang);
    const arm = put(unitBox, lit(0xeeeeee, 0.6), [0.1, 0.1, 3.8], 2.2, 1.0 + 1.9 * dy, 4.5 + 1.9 * dvv);
    arm.rotation.x = ang; // +x tilts the box's long axis toward (up, -v), matching where it is placed
    for (const k of [-1.2, 0, 1.2]) {
      const st = put(unitBox, lit(0xc0392b, 0.6), [0.11, 0.11, 0.5], 2.2, 1.0 + (1.9 + k) * dy, 4.5 + (1.9 + k) * dvv);
      st.rotation.x = ang;
    }
    put(unitBox, dark, [0.18, 0.18, 0.18], 2.2, 1.02, 4.5); // pivot housing
    for (const dv of [-3.9, 3.9]) put(unitBox, lit(0xc9a227, 0.5), [0.25, 0.7, 0.25], 2.2, 0.35, dv); // bollards
  }
  solid(4, 10.8, 1.7, 1.7);

  // ---- Perimeter wall with mint cap ----
  for (const s of [-1, 1]) {
    put(unitBox, stone, [CAMPUS_DEPTH - 6, 1.3, 0.5], 3 + (CAMPUS_DEPTH - 6) / 2, 0.65, s * CAMPUS_HALF_W);
    put(unitBox, mintGlow, [CAMPUS_DEPTH - 6, 0.08, 0.6], 3 + (CAMPUS_DEPTH - 6) / 2, 1.34, s * CAMPUS_HALF_W);
    solid(3 + (CAMPUS_DEPTH - 6) / 2, s * CAMPUS_HALF_W, (CAMPUS_DEPTH - 6) / 2, 0.4);
  }

  // ---- Reflecting pool + footbridge ----
  // A hollow basin (floor + four low rim walls) so the water is actually visible; the bridge deck spans it.
  put(unitBox, stone, [8.4, 0.1, 40], 55, 0.05, 0); // basin floor
  for (const sgn of [-1, 1]) {
    put(unitBox, stone, [0.6, 0.4, 40], 55 + sgn * 3.9, 0.2, 0); // long rim walls
    put(unitBox, stone, [7.2, 0.4, 0.6], 55, 0.2, sgn * 19.7); // end rim walls
    put(unitBox, mintGlow, [0.12, 0.05, 39], 55 + sgn * 3.9, 0.425, 0); // LED strips on the rim top
  }
  const poolWater = new THREE.MeshBasicMaterial({ color: 0x2a7fc4 });
  put(unitBox, poolWater, [7.2, 0.04, 38.8], 55, 0.3, 0); // water surface, below the rim top
  registerWater(poolWater, [2, 9]);
  for (let i = 0; i < 8; i++) for (const sgn of [-1, 1]) put(sphere, glow(0x9fe8ff), [0.12, 0.03, 0.12], 55 + sgn * 1.4, 0.325, -16.8 + i * 4.8); // lights floating on the water
  put(unitBox, wood, [10.6, 0.22, 4], 55, 0.5, 0); // footbridge deck
  for (const dir of [1, -1]) {
    // ramps down to the lawn at both ends
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(RAMP, 0), new THREE.Vector2(dir > 0 ? RAMP : 0, DECK_TOP)]);
    const geo = new THREE.ExtrudeGeometry(tri, { depth: 4, bevelEnabled: false });
    geo.translate(0, 0, -2);
    const ramp = new THREE.Mesh(geo, wood);
    ramp.position.set(X(dir > 0 ? DECK_U0 - RAMP : DECK_U1), 0, Z(0));
    root.add(ramp);
  }
  for (const s of [-1, 1]) {
    put(unitBox, dark, [10.6, 0.7, 0.1], 55, 0.95, s * 1.9);
    put(unitBox, mintGlow, [10.6, 0.05, 0.12], 55, 1.32, s * 1.9);
  }
  solid(55, -11.2, 4.4, 8.6);
  solid(55, 11.2, 4.4, 8.6);
  solid(55, 0, 4.4, 0.5); // keeps the deck's edges tidy; the walkway itself stays clear (v within +/-2)
  boxes.pop();

  // ---- Logo monolith on a round plaza with a ring of benches ----
  const mono = put(unitBox, lit(0x1d2a33, 0.4), [0.8, 6.6, 6.2], 70, 3.4, 0);
  void mono;
  put(unitBox, mintGlow, [0.9, 0.12, 6.4], 70, 6.7, 0);
  put(unitBox, mintGlow, [0.9, 0.12, 6.4], 70, 0.12, 0);
  const logoMat = new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(unitPlane, logoMat);
    p.scale.set(5, 5, 1);
    p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    p.position.set(X(70 + s * 0.45), 3.5, Z(0));
    root.add(p);
  }
  solid(70, 0, 0.9, 3.2);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const b = new THREE.Mesh(unitBox, wood);
    b.scale.set(2.1, 0.45, 0.6);
    b.position.set(X(70 + Math.cos(a) * 6.2), 0.25, Z(Math.sin(a) * 6.2));
    b.rotation.y = -a + Math.PI / 2;
    root.add(b);
    solid(70 + Math.cos(a) * 6.2, Math.sin(a) * 6.2, 1.1, 1.1);
  }

  // ---- Volleyball court ----
  put(unitBox, lit(0xe4cf9a, 0.55), [13, 0.06, 8.6], 40, 0.04, -26);
  for (const s of [-1, 1]) {
    put(cyl, dark, [0.07, 2.4, 0.07], 40, 1.2, -26 + s * 4.5);
    solid(40, -26 + s * 4.5, 0.25, 0.25);
  }
  put(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }), [0.04, 0.9, 9], 40, 2.0, -26);
  boxes.push({ minX: X(39.8), maxX: X(40.2), minZ: Z(-30.6), maxZ: Z(-21.4), minY: 1.5 }); // the net blocks you, but you can crouch under it
  put(unitBox, glow(0xffffff), [0.05, 0.08, 9], 40, 2.46, -26);

  // ---- Amphitheatre: wooden stage and three stepped half-rings ----
  put(new THREE.CylinderGeometry(1, 1, 1, 40), wood, [3.4, 0.3, 3.4], 44, 0.17, 22);
  for (let k = 0; k < 3; k++) {
    const rin = 4.2 + k * 1.5;
    const rout = rin + 1.5;
    const h = 0.32 * (k + 1);
    const lathe = new THREE.LatheGeometry([new THREE.Vector2(rin, 0), new THREE.Vector2(rin, h), new THREE.Vector2(rout, h), new THREE.Vector2(rout, 0)], 40, -Math.PI / 2, Math.PI);
    const mat = lit(k % 2 ? 0x9a9286 : 0xb3ab9d, 0.5);
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(lathe, mat);
    m.position.set(X(44), 0, Z(22));
    root.add(m);
  }
  solid(44, 22, 3.4, 3.4);
  solid(44, 28, 7.6, 3.5);
  for (const s of [-1, 1]) {
    put(cyl, dark, [0.08, 3.6, 0.08], 44 + s * 4, 1.8, 19);
    put(sphere, warm, [0.3, 0.2, 0.3], 44 + s * 4, 3.7, 19);
  }

  // ---- Picnic tables with umbrellas, and lounge chairs ----
  const umb = [0xff7a8a, 0x5eead4, 0xffd36b, 0x7ec8ff];
  [[64, -17], [79, -16], [79, 16]].forEach(([u, v], i) => {
    put(unitBox, wood, [2.2, 0.1, 1.1], u, 0.8, v);
    for (const s of [-1, 1]) put(unitBox, wood, [2.2, 0.08, 0.4], u, 0.45, v + s * 1.0);
    for (const dx of [-0.8, 0.8]) put(unitBox, dark, [0.1, 0.75, 0.9], u + dx, 0.4, v);
    put(cyl, dark, [0.04, 2.2, 0.04], u, 1.5, v);
    put(new THREE.ConeGeometry(1, 1, 10), lit(umb[i % 4], 0.6), [1.7, 0.5, 1.7], u, 2.65, v);
    solid(u, v, 1.4, 1.5);
  });
  // ---- Outdoor work pods: a timber pergola over a long communal table with benches, laptops and string lights ----
  const slatMat = lit(0xb98a5a, 0.5);
  const lampMat = glow(0xffe2a0);
    const addPod = (U: number, V: number) => {
    put(unitBox, paving, [4.8, 0.04, 5.6], U, 0.02, V); // paved base
    for (const du of [-1.9, 1.9]) for (const dv of [-2.3, 2.3]) {
      put(unitBox, dark, [0.14, 2.7, 0.14], U + du, 1.35, V + dv); // posts
      solid(U + du, V + dv, 0.15, 0.15);
    }
    for (const dv of [-2.3, 2.3]) put(unitBox, slatMat, [4.1, 0.12, 0.14], U, 2.72, V + dv); // beams along u
    for (let k = 0; k < 9; k++) put(unitBox, slatMat, [4.0, 0.05, 0.1], U, 2.82, V - 2.2 + k * 0.55); // roof slats
    // string lights draped under the beams and a pendant over the table
    for (const dv of [-2.3, 2.3]) for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      put(sphere, lampMat, [0.06, 0.06, 0.06], U - 1.9 + t * 3.8, 2.62 - Math.sin(t * Math.PI) * 0.18, V + dv);
    }
    for (const dv of [-0.9, 0.9]) {
      put(cyl, dark, [0.01, 0.4, 0.01], U, 2.5, V + dv);
      put(sphere, lampMat, [0.16, 0.12, 0.16], U, 2.28, V + dv);
    }
    // long table (along v) with trestle legs, two benches, and a planter down the middle
    put(unitBox, wood, [1.1, 0.08, 3.4], U, 0.78, V);
    for (const dv of [-1.4, 1.4]) put(unitBox, dark, [0.9, 0.74, 0.08], U, 0.4, V + dv);
    solid(U, V, 0.6, 1.8);
    for (const sx of [-1, 1]) {
      put(unitBox, wood, [0.4, 0.07, 3.2], U + sx * 0.95, 0.5, V);
      for (const dv of [-1.4, 1.4]) put(unitBox, dark, [0.36, 0.46, 0.06], U + sx * 0.95, 0.25, V + dv);
      solid(U + sx * 0.95, V, 0.25, 1.6);
    }
    put(unitBox, lit(0x6b4a34, 0.5), [0.3, 0.14, 1.0], U, 0.89, V);
    for (let k = 0; k < 4; k++) put(sphere, lit(0x3b8a52, 0.5), [0.14, 0.16, 0.14], U, 1.0, V - 0.42 + k * 0.28);
    put(unitBox, mintGlow, [0.12, 0.5, 0.12], U + 2.2, 0.25, V + 2.4); // power bollard
  };
  for (const [U, V] of [[45, -9], [45, 9], [65, -9], [65, 9]]) addPod(U, V);


  // ---- Coffee Break kiosk and vending machines, by the east work pods ----
  {
    const KU = 67.5;
    const KV = 21.25;
    const bodyMat = lit(0x2f3340, 0.5);
    put(unitBox, paving, [7.6, 0.06, 5.2], KU, 0.03, KV); // plinth
    put(unitBox, bodyMat, [7, 2.9, 0.2], KU, 1.55, KV + 2.15); // back wall
    for (const sx of [-1, 1]) put(unitBox, bodyMat, [0.2, 2.9, 4.5], KU + sx * 3.4, 1.55, KV); // side walls
    put(unitBox, bodyMat, [6.6, 1.0, 0.14], KU, 0.56, KV - 1.55); // counter front
    put(unitBox, wood, [6.8, 0.08, 0.9], KU, 1.09, KV - 1.45); // counter top
    put(unitBox, mintGlow, [6.8, 0.04, 0.06], KU, 1.04, KV - 1.92); // glowing counter edge
    put(unitBox, bodyMat, [7.8, 0.18, 5.4], KU, 3.1, KV); // roof
    for (const sg of [-1, 1]) {
      put(unitBox, mintGlow, [7.8, 0.05, 0.08], KU, 3.0, KV + sg * 2.65);
      put(unitBox, mintGlow, [0.08, 0.05, 5.4], KU + sg * 3.85, 3.0, KV);
    }
    // sign over the counter
    const [kc, kg] = canvas(512, 112);
    kg.fillStyle = '#0b0e1a';
    kg.beginPath();
    kg.roundRect(4, 4, 504, 104, 20);
    kg.fill();
    kg.strokeStyle = '#ffb347';
    kg.lineWidth = 6;
    kg.stroke();
    kg.fillStyle = '#ffe2b8';
    kg.font = `800 60px ${FONT}`;
    kg.textAlign = 'center';
    kg.textBaseline = 'middle';
    kg.fillText('COFFEE BREAK', 256, 60);
    const kSign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(kc), transparent: true }));
    kSign.scale.set(3.4, 0.74, 1);
    kSign.rotation.y = Math.PI;
    kSign.position.set(X(KU), 2.55, Z(KV - 2.78));
    root.add(kSign);
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      put(sphere, warm, [0.06, 0.06, 0.06], KU - 3.5 + t * 7, 2.95 - Math.sin(t * Math.PI) * 0.15, KV - 2.7); // string lights
    }
    // menu board on the back wall
    const [mc, mg] = canvas(384, 288);
    mg.fillStyle = '#16120f';
    mg.fillRect(0, 0, 384, 288);
    mg.strokeStyle = '#ffb347';
    mg.lineWidth = 6;
    mg.strokeRect(5, 5, 374, 278);
    mg.fillStyle = '#ffe2b8';
    mg.textAlign = 'center';
    mg.font = `800 38px ${FONT}`;
    mg.fillText('MENU', 192, 50);
    mg.textAlign = 'left';
    mg.font = `600 30px ${FONT}`;
    ['Espresso', 'Cappuccino', 'Cold Brew', 'Masala Chai', 'Croissant', 'Sandwich'].forEach((t, i) => mg.fillText(t, 40, 96 + i * 32));
    const menu = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(mc) }));
    menu.scale.set(2.6, 1.95, 1);
    menu.rotation.y = Math.PI;
    menu.position.set(X(KU - 1.3), 1.95, Z(KV + 2.02));
    root.add(menu);
    // behind the counter: espresso machine, grinder, cups, shelf, pastry case
    put(unitBox, lit(0xb9bcc6, 0.55), [0.9, 0.55, 0.55], KU + 1.8, 1.41, KV + 0.6);
    put(unitBox, dark, [0.7, 0.12, 0.4], KU + 1.8, 1.7, KV + 0.6);
    put(unitBox, dark, [0.3, 0.5, 0.3], KU + 2.7, 1.38, KV + 0.6);
    put(unitBox, wood, [3.2, 0.06, 0.3], KU + 1.0, 2.1, KV + 1.95);
    for (let i = 0; i < 6; i++) put(cyl, lit(0xf1eee7, 0.6), [0.06, 0.11, 0.06], KU - 0.4 + i * 0.28, 2.2, KV + 1.95);
    put(unitBox, new THREE.MeshBasicMaterial({ color: 0xa8d4ff, transparent: true, opacity: 0.3, depthWrite: false }), [1.8, 0.55, 0.5], KU - 1.8, 1.4, KV - 1.45); // pastry case
    for (let i = 0; i < 5; i++) put(sphere, lit([0xd9a066, 0xc0392b, 0xe8c36a, 0x8a5a3a, 0xf0d9a8][i], 0.6), [0.11, 0.07, 0.11], KU - 2.4 + i * 0.3, 1.2, KV - 1.45);
    solid(KU, KV, 3.7, 2.5);
    // stools along the counter
    for (let i = 0; i < 4; i++) {
      const su = KU - 2.1 + i * 1.4;
      put(cyl, lit(0xff9a3d, 0.6), [0.22, 0.07, 0.22], su, 0.66, KV - 2.4);
      put(cyl, dark, [0.04, 0.62, 0.04], su, 0.33, KV - 2.4);
      solid(su, KV - 2.4, 0.25, 0.25);
    }
  }
  // two round café tables with umbrellas in front of the kiosk
  for (const [tu, tv, col] of [[66.5, 15.6, 0xff9a3d], [72, 15.6, 0x5eead4]] as [number, number, number][]) {
    put(cyl, wood, [0.6, 0.06, 0.6], tu, 0.78, tv);
    put(cyl, dark, [0.05, 0.78, 0.05], tu, 0.39, tv);
    put(cyl, dark, [0.03, 2.3, 0.03], tu, 1.5, tv);
    put(new THREE.ConeGeometry(1, 1, 10), lit(col, 0.6), [1.6, 0.45, 1.6], tu, 2.55, tv);
    solid(tu, tv, 0.65, 0.65);
    for (const [su, sv] of [[-0.85, 0], [0.85, 0]]) {
      put(cyl, lit(0x2a8f86, 0.5), [0.2, 0.06, 0.2], tu + su, 0.46, tv + sv);
      put(cyl, dark, [0.03, 0.44, 0.03], tu + su, 0.22, tv + sv);
    }
  }
  // vending machines (snacks + drinks) beside the kiosk
  const vending = (vu: number, vv: number, body: number, label: string, items: string[]) => {
    put(unitBox, lit(body, 0.45), [1.1, 1.9, 0.8], vu, 0.97, vv);
    const [vc, vg] = canvas(256, 400);
    vg.fillStyle = '#0c1116';
    vg.fillRect(0, 0, 256, 400);
    for (let r = 0; r < 4; r++) {
      vg.fillStyle = '#c9ccd4';
      vg.fillRect(8, 70 + r * 66 + 50, 240, 5);
      for (let c = 0; c < 5; c++) {
        vg.fillStyle = items[(r * 5 + c) % items.length];
        const w = 34;
        vg.fillRect(16 + c * 46, 70 + r * 66 + 6, w, 44);
        vg.fillStyle = 'rgba(255,255,255,0.35)';
        vg.fillRect(20 + c * 46, 74 + r * 66 + 6, 8, 36);
      }
    }
    vg.fillStyle = '#ffffff';
    vg.font = `800 34px ${FONT}`;
    vg.textAlign = 'center';
    vg.fillText(label, 128, 44);
    vg.fillStyle = '#1c2530';
    vg.fillRect(0, 350, 256, 50);
    vg.fillStyle = '#6b7280';
    vg.fillRect(60, 360, 136, 30); // dispensing flap
    const front = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(vc) }));
    front.scale.set(0.9, 1.4, 1);
    front.rotation.y = Math.PI;
    front.position.set(X(vu - 0.05), 1.05, Z(vv - 0.41));
    root.add(front);
    put(unitBox, glow(0xfff1c8), [1.0, 0.06, 0.04], vu, 1.88, vv - 0.41); // lit header
    put(unitBox, dark, [0.14, 0.4, 0.04], vu + 0.46, 1.1, vv - 0.42); // keypad column
    solid(vu, vv, 0.6, 0.45);
  };
  vending(72.7, 21.5, 0x2b4a8f, 'DRINKS', ['#e8435a', '#3ad6c0', '#ffd36b', '#4aa3df', '#9b7bd6']);
  vending(74.0, 21.5, 0xc0392b, 'SNACKS', ['#ffd36b', '#ff9a3d', '#f2f2f2', '#5fbf8a', '#d9534f']);

  // ---- Bike rack with colourful bikes, and the shuttle bus ----
  // a concrete pad with a low wheel rail, and five bicycles standing on their kickstands
  put(unitBox, paving, [2.6, 0.05, 7.2], 10, 0.025, -11);
  put(unitBox, dark, [0.08, 0.28, 7], 11.15, 0.19, -11);
  const bikeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // keep the paint saturated at night: add a share of the vertex colour as emissive light
  bikeMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.6;');
  };
  const bikeCols = [0xff3b5c, 0x14d9b8, 0xffc21a, 0x2f8cff, 0xa24bff];
  for (let i = 0; i < 5; i++) {
    const v = -13.6 + i * 1.3;
    const bike = put(bicycleGeometry(bikeCols[i], i % 2 === 0), bikeMat, [1, 1, 1], 10, 0.05, v);
    bike.rotation.y = i % 2 ? 0.08 : -0.06; // nudged so they don't look cloned
  }
  solid(10, -11, 1.3, 4);
  const bus = lit(0x2f8f86, 0.6);
  put(unitBox, bus, [10.4, 2.7, 3.0], 18, 1.7, 12.5);
  put(unitBox, dark, [10.0, 0.9, 3.06], 18, 2.2, 12.5);
  for (const du of [-3.4, 3.4]) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14), dark, [1, 1, 1], 18 + du, 0.5, 12.5 + s * 1.5).rotation.x = Math.PI / 2;
  const [bc, bg] = canvas(512, 96);
  bg.fillStyle = '#e8fffb';
  bg.font = `700 54px ${FONT}`;
  bg.textAlign = 'center';
  bg.textBaseline = 'middle';
  bg.fillText('CODEFASCIA SHUTTLE', 256, 50);
  const busSign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(bc), transparent: true }));
  busSign.scale.set(6, 0.9, 1);
  busSign.position.set(X(18), 1.1, Z(14.02));
  root.add(busSign);
  solid(18, 12.5, 5.3, 1.6);

  // ---- Glass rotunda cafeteria ("The Commons") ----
  const [rc, rg] = canvas(512, 128);
  rg.fillStyle = '#16212b';
  rg.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 32) {
    for (let y = 16; y < 112; y += 48) {
      rg.fillStyle = (x / 32 + y) % 3 ? '#ffd9a0' : '#27465c';
      rg.fillRect(x + 4, y, 24, 36);
    }
  }
  const rt = tex(rc);
  rt.wrapS = THREE.RepeatWrapping;
  rt.repeat.set(2, 1);
  const rotMat = new THREE.MeshLambertMaterial({ map: rt, emissive: 0xffffff, emissiveMap: rt, emissiveIntensity: 0.8 });
  put(new THREE.CylinderGeometry(1, 1, 1, 40), rotMat, [7.2, 5.6, 7.2], 20, 2.9, -22);
  put(new THREE.CylinderGeometry(1, 1, 1, 40), lit(0x2a2f3a, 0.4), [7.8, 0.5, 7.8], 20, 5.9, -22);
  put(new THREE.CylinderGeometry(1, 1, 1, 40), mintGlow, [7.85, 0.12, 7.85], 20, 5.62, -22);
  put(new THREE.CylinderGeometry(1, 1, 1, 40), lit(0x2f6a46, 0.55), [6.6, 0.3, 6.6], 20, 6.3, -22); // green roof
  solid(20, -22, 7.3, 7.3);
  const [cc, cg] = canvas(512, 128);
  cg.fillStyle = '#0b0e1a';
  cg.fillRect(0, 0, 512, 128);
  cg.strokeStyle = '#3ad6c0';
  cg.lineWidth = 6;
  cg.strokeRect(4, 4, 504, 120);
  cg.fillStyle = '#e8fffb';
  cg.font = `800 62px ${FONT}`;
  cg.textAlign = 'center';
  cg.textBaseline = 'middle';
  cg.fillText('THE COMMONS', 256, 68);
  const commons = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(cc) }));
  commons.scale.set(4.6, 1.15, 1);
  commons.position.set(X(20 - 7.5), 4.8, Z(-22));
  commons.rotation.y = -Math.PI / 2;
  root.add(commons);

  // ---- Buildings: HQ tower (with a glass atrium in front) and two mid-rise wings ----
  const sign = new THREE.MeshBasicMaterial({ map: campusSignTexture(item.title), transparent: true });
  const emblem = new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true });
  const specs: Spec[] = [
    { item, windows, rnd, W: 30, D: 20, H: 46, color: item.color, cx: X(94), cz: z0, rotY: -Math.PI / 2, sides: 'both', doorW: 4, sign, strips: true, roofSign: sign, emblem, emblemSize: 9 },
    { item, windows, rnd, W: 44, D: 14, H: 16, color: tint(item.color, 0.05), cx: X(58), cz: z0 - 40, rotY: 0, sides: 'none', doorW: 3, sign: null, strips: true },
    { item, windows, rnd, W: 44, D: 14, H: 13, color: tint(item.color, 0.02), cx: X(58), cz: z0 + 40, rotY: Math.PI, sides: 'none', doorW: 3, sign: null, strips: true },
  ];
  specs.forEach((sp, i) => {
    const { group, box } = createBuilding(sp);
    if (i > 0) {
      // vertical gardens along the wing fronts
      for (let k = -2; k <= 2; k++) {
        const g = new THREE.Mesh(unitBox, lit(0x2f8f5a, 0.6));
        g.scale.set(4, 5.5, 0.3);
        g.position.set(k * 8.4, 3.4, sp.D / 2 + 0.2);
        group.add(g);
      }
    }
    root.add(group);
    boxes.push(box);
  });
  // glass atrium in front of the HQ tower
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const frame = lit(0x2f3340, 0.5);
  put(unitBox, frame, [9, 0.5, 44], 80, 9.3, 0); // roof slab
  put(unitBox, mintGlow, [9.2, 0.12, 44.2], 80, 9.0, 0);
  for (const [v, w] of [[-12.5, 19], [12.5, 19]] as [number, number][]) {
    put(unitBox, glass, [0.2, 9, w], 75.6, 4.5, v); // front glass wall, leaving a doorway in the middle
    solid(75.6, v, 0.4, w / 2);
  }
  for (const s of [-1, 1]) {
    put(unitBox, glass, [9, 9, 0.2], 80, 4.5, s * 22); // side walls
    solid(80, s * 22, 4.5, 0.4);
  }
  for (let v = -22; v <= 22; v += 4.4) put(unitBox, frame, [0.3, 9, 0.3], 75.6, 4.5, v);

  // ---- Trees, lamps, path lights ----
  const keepOut: [number, number, number, number][] = [
    [49, 61, -22, 22], // pool
    [62, 78, -9, 9], // monolith plaza
    [33, 47, -31, -21], // volleyball
    [38, 52, 12, 31], // amphitheatre
    [12, 30, -30, -14], // rotunda
    [10, 28, 8, 16], // bus bay
    [60, 83, -20, 20], // tables/paths
    [42, 48, -13, 13], // west work pods
    [62, 76, 12, 26], // kiosk + vending area
  ];
  const free = (u: number, v: number) => !keepOut.some(([a, b, c, d]) => u > a - 1.5 && u < b + 1.5 && v > c - 1.5 && v < d + 1.5) && !(u > 34 && Math.abs(v) < 3.6);
  const trees: { u: number; v: number; s: number; round: boolean }[] = [];
  for (let u = 7; u <= 33; u += 6) for (const s of [-1, 1]) trees.push({ u, v: s * 10.4, s: 1 + rnd() * 0.3, round: true }); // avenue
  for (let tries = 0; tries < 800 && trees.length < 64; tries++) {
    const u = 36 + rnd() * 66;
    const v = (rnd() * 2 - 1) * (CAMPUS_HALF_W - 3);
    if (!free(u, v) || (u > 82 && Math.abs(v) < 24) || (u > 28 && Math.abs(v) > 31 && u < 82)) continue; // not in front of the atrium or inside the wings
    if (trees.some((t) => Math.hypot(t.u - u, t.v - v) < 4.5)) continue;
    trees.push({ u, v, s: 0.9 + rnd() * 0.7, round: rnd() < 0.55 });
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1.7, 6), new THREE.MeshLambertMaterial({ color: 0x4a3626 }), trees.length);
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1.4, 3.6, 7), makeSway(new THREE.MeshLambertMaterial({ color: 0x2f6a58 }), 0.08), trees.length);
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1.6, 9, 7), makeSway(new THREE.MeshLambertMaterial({ color: 0x3b8a52 }), 0.09), trees.length);
  const q = new THREE.Quaternion();
  const tm = new THREE.Matrix4();
  trees.forEach((t, i) => {
    const sc = new THREE.Vector3(t.s, t.s, t.s);
    trunks.setMatrixAt(i, tm.compose(new THREE.Vector3(X(t.u), 0.85 * t.s, Z(t.v)), q, sc));
    cones.setMatrixAt(i, t.round ? tm.makeScale(0, 0, 0) : tm.compose(new THREE.Vector3(X(t.u), 3.4 * t.s, Z(t.v)), q, sc));
    balls.setMatrixAt(i, t.round ? tm.compose(new THREE.Vector3(X(t.u), 3.1 * t.s, Z(t.v)), q, sc) : tm.makeScale(0, 0, 0));
    solid(t.u, t.v, 0.9, 0.9);
  });
  root.add(trunks, cones, balls);

  const lamps: { u: number; v: number }[] = [];
  for (let u = 8; u <= 32; u += 12) for (const s of [-1, 1]) lamps.push({ u, v: s * 5.6 });
  for (let u = 40; u <= 80; u += 10) for (const s of [-1, 1]) lamps.push({ u, v: s * 3.4 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 6), new THREE.MeshLambertMaterial({ color: 0x2c2c38 }), lamps.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), warm, lamps.length);
  lamps.forEach((l, i) => {
    poles.setMatrixAt(i, tm.makeTranslation(X(l.u), 2.3, Z(l.v)));
    bulbs.setMatrixAt(i, tm.makeTranslation(X(l.u), 4.7, Z(l.v)));
    solid(l.u, l.v, 0.3, 0.3);
  });
  root.add(poles, bulbs);
  // string lights across the avenue between opposite lamps
  for (const u of [8, 20, 32]) {
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const v = -5.6 + t * 11.2;
      put(sphere, warm, [0.07, 0.07, 0.07], u, 4.55 - Math.sin(t * Math.PI) * 0.7, v);
    }
  }
  // mint path-edge lights along the axis path
  const edge = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.1, 0.22), mintGlow, 2 * 17);
  let n = 0;
  for (let u = 35; u <= 83; u += 3) for (const s of [-1, 1]) if (!(u > 49 && u < 61) && !(u > 62 && u < 78)) edge.setMatrixAt(n++, tm.makeTranslation(X(u), 0.1, Z(s * 2.7)));
  edge.count = n;
  root.add(edge);

  return { group: root, item, boxes };
}
