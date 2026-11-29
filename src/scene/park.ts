import * as THREE from 'three';
import type { Box } from './buildings';
import { canvas, createCtx, cyl, FLOOR, FONT, furn, glow, lit, sphere, tex, unitBox, unitPlane } from './ctx';
import { wall } from './home';
import { INNER_HALF, LOOP_HALF } from './layout';
import { mulberry32 } from './rng';

const around = (x: number, z: number, hx: number, hz: number): Box => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
const INNER = INNER_HALF; // inner edge of the loop's inner sidewalk
const K = INNER / 35.4; // everything in the park was designed for the larger loop; scale it
const CAFE_X = 14;
const CAFE_Z = -9;

function stripedMat(a: string, b: string): THREE.MeshLambertMaterial {
  const [c, g] = canvas(128, 64);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? b : a;
    g.fillRect(i * 16, 0, 16, 64);
  }
  const t = tex(c);
  return new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 });
}

function neonSign(text: string, color: string, glowColor: string, w = 512, h = 128): THREE.MeshBasicMaterial {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#0b0e1a';
  g.beginPath();
  g.roundRect(6, 6, w - 12, h - 12, 24);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 5;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = h * 0.6;
  g.font = `800 ${size}px ${FONT}`;
  while (g.measureText(text).width > w - 60 && size > 20) {
    size -= 4;
    g.font = `800 ${size}px ${FONT}`;
  }
  g.shadowColor = glowColor;
  g.shadowBlur = 20;
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2 + 4);
  return new THREE.MeshBasicMaterial({ map: tex(c), transparent: true });
}

function menuBoard(): THREE.MeshBasicMaterial {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#1d1a18';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#f3e9d8';
  g.font = `700 22px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('MENU', 128, 28);
  g.font = `500 16px ${FONT}`;
  g.textAlign = 'left';
  ['Espresso', 'Cappuccino', 'Cold Brew', 'Masala Chai', 'Croissant'].forEach((t, i) => g.fillText(t, 28, 52 + i * 18));
  g.fillStyle = '#c0845a';
  for (let i = 0; i < 5; i++) g.fillRect(180, 40 + i * 18, 44, 3);
  return new THREE.MeshBasicMaterial({ map: tex(c), color: 0xdddddd });
}

/** Welcome arch across the loop's south road, just past the start. */
function buildGate(): { group: THREE.Group; boxes: Box[] } {
  const group = new THREE.Group();
  const boxes: Box[] = [];
  const x = GATE_X;
  const z0 = LOOP_HALF - 8.3;
  const z1 = LOOP_HALF + 8.3;
  const pillar = lit(0x2f3340, 0.45);
  for (const z of [z0, z1]) {
    const m = new THREE.Mesh(unitBox, pillar);
    m.scale.set(1.3, 6.4, 1.3);
    m.position.set(x, 3.2, z);
    group.add(m);
    boxes.push(around(x, z, 0.75, 0.75));
  }
  const beam = new THREE.Mesh(unitBox, pillar);
  beam.scale.set(1.3, 1.5, z1 - z0 + 1.3);
  beam.position.set(x, 6.4, (z0 + z1) / 2);
  group.add(beam);
  const trim = new THREE.Mesh(unitBox, glow(0x5eead4));
  trim.scale.set(0.1, 0.1, z1 - z0 + 1.3);
  trim.position.set(x + 0.68, 5.62, (z0 + z1) / 2);
  group.add(trim);
  const [c, g] = canvas(1024, 192);
  g.fillStyle = '#0b0e1a';
  g.beginPath();
  g.roundRect(6, 6, 1012, 180, 30);
  g.fill();
  g.strokeStyle = '#5eead4';
  g.lineWidth = 6;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#5eead4';
  g.shadowBlur = 22;
  g.fillStyle = '#e8fffb';
  g.font = `800 92px ${FONT}`;
  g.fillText("ALTO'S CITY", 512, 78);
  g.shadowBlur = 0;
  g.fillStyle = '#9fb3c8';
  g.font = `500 38px ${FONT}`;
  g.fillText('Walk around. Everything is a door.', 512, 148);
  const sign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(c), transparent: true }));
  sign.scale.set(11, 11 * (192 / 1024), 1);
  sign.rotation.y = Math.PI / 2;
  sign.position.set(x + 0.68, 6.4, (z0 + z1) / 2);
  group.add(sign);
  return { group, boxes };
}

/** World footprint of the café (for the minimap). */
export const CAFE_BOX: Box = { minX: CAFE_X - 4.8, maxX: CAFE_X + 4.8, minZ: CAFE_Z - 6, maxZ: CAFE_Z + 6 };
export const GATE_X = LOOP_HALF - 18;

/** A small walkable café on the east side of the park, its terrace facing the fountain. */
function buildCafe(): { group: THREE.Group; boxes: Box[] } {
  const { root, ctx } = createCtx(CAFE_X, CAFE_Z, -Math.PI / 2); // front (+z) faces -x, toward the fountain
  const H = 3.4;
  const wallMat = lit(0xf0e6d4, 0.55);
  const brick = lit(0xa3573a, 0.45);
  const wood = lit(0x6b4a2a, 0.45);
  const cream = lit(0xe9dfcf, 0.5);
  const steel = lit(0xb9bcc6, 0.55);
  const dark = lit(0x23262d, 0.35);

  ctx.add(unitBox, cream, [12, 0.12, 9], [0, 0.06, 0]);
  wall(ctx, brick, 'x', -4.35, 0.3, -6, 6, H, []);
  wall(ctx, wallMat, 'z', -5.85, 0.3, -4.5, 4.5, H, [{ a: -2.2, b: 2.2, y0: 0.9, y1: 2.7 }]);
  wall(ctx, wallMat, 'z', 5.85, 0.3, -4.5, 4.5, H, [{ a: -2.2, b: 2.2, y0: 0.9, y1: 2.7 }]);
  wall(ctx, wallMat, 'x', 4.35, 0.3, -6, 6, H, [
    { a: -5.4, b: -2.3, y0: 0.9, y1: 2.7 },
    { a: -1.4, b: 1.4, y0: 0, y1: 2.7 },
    { a: 2.3, b: 5.4, y0: 0.9, y1: 2.7 },
  ]);
  // Roof, striped awning, neon sign.
  ctx.add(unitBox, lit(0x3a2a22, 0.4), [12.8, 0.3, 10.2], [0, H + 0.15, 0.4]);
  const awning = ctx.add(unitBox, stripedMat('#f4efe6', '#2a8f86'), [12.6, 0.08, 2.0], [0, 3.1, 5.4]);
  awning.rotation.x = 0.18;
  ctx.add(unitBox, dark, [5.0, 1.2, 0.2], [0, H + 0.95, 4.9]);
  ctx.add(unitPlane, neonSign('CAFÉ', '#ffd9a0', '#ff9a3d'), [4.8, 1.0, 1], [0, H + 0.95, 5.02]);
  for (let i = -5; i <= 5; i++) ctx.add(sphere, glow(0xffe2a0), [0.07, 0.07, 0.07], [i * 1, 3.0, 6.3]); // string lights

  // Counter, espresso machine, pastry case, menu, shelf.
  furn(ctx, wood, 0, -3.3, 7.6, 0.8, 1.05, FLOOR, true);
  furn(ctx, cream, 0, -3.3, 7.8, 0.95, 0.06, FLOOR + 1.05);
  furn(ctx, steel, -1.6, -3.4, 0.8, 0.5, 0.5, FLOOR + 1.11);
  furn(ctx, dark, -1.6, -3.12, 0.5, 0.1, 0.12, FLOOR + 1.2);
  for (const dx of [-0.6, 0.2, 1.0]) furn(ctx, lit(0xf1eee7, 0.6), dx - 0.3, -3.1, 0.12, 0.12, 0.1, FLOOR + 1.11);
  ctx.add(unitBox, new THREE.MeshBasicMaterial({ color: 0xa8d4ff, transparent: true, opacity: 0.25, depthWrite: false }), [2.2, 0.6, 0.6], [2.4, FLOOR + 1.4, -3.1]);
  for (const [i, col] of [0xd9a066, 0xc0392b, 0xe8c36a, 0x8a5a3a].entries()) furn(ctx, lit(col, 0.6), 1.6 + i * 0.5, -3.1, 0.3, 0.3, 0.15, FLOOR + 1.12);
  ctx.add(unitPlane, menuBoard(), [3.2, 1.6, 1], [0, 2.3, -4.18]);
  furn(ctx, wood, -3.6, -4.1, 2.0, 0.3, 0.05, FLOOR + 1.9);
  furn(ctx, wood, 3.6, -4.1, 2.0, 0.3, 0.05, FLOOR + 1.9);
  for (let i = 0; i < 5; i++) {
    furn(ctx, lit(0xf1eee7, 0.6), -4.3 + i * 0.4, -4.1, 0.14, 0.14, 0.14, FLOOR + 1.95);
    furn(ctx, lit(0xf1eee7, 0.6), 2.8 + i * 0.4, -4.1, 0.14, 0.14, 0.14, FLOOR + 1.95);
  }
  // Pendant lights.
  for (const px of [-3.4, -1.1, 1.1, 3.4]) {
    ctx.add(sphere, glow(0xffd9a0), [0.18, 0.18, 0.18], [px, 2.7, -1.2]);
    ctx.add(cyl, dark, [0.008, 0.7, 0.008], [px, 3.05, -1.2]);
  }
  // Interior tables + chairs, and the terrace.
  const table = (x: number, z: number, r = 0.5, h = 0.75) => {
    ctx.add(cyl, wood, [r, 0.06, r], [x, FLOOR + h, z]);
    ctx.add(cyl, dark, [0.05, h, 0.05], [x, FLOOR + h / 2, z]);
    ctx.solid(x, z, r, r);
    for (const [dx, dz] of [[-r - 0.35, 0], [r + 0.35, 0]]) {
      furn(ctx, lit(0x2a8f86, 0.5), x + dx, z + dz, 0.4, 0.4, 0.05, FLOOR + 0.45);
      furn(ctx, dark, x + dx, z + dz, 0.05, 0.05, 0.45, FLOOR);
    }
  };
  for (const [x, z] of [[-3.8, 0.4], [-1.2, 1.6], [3.4, 0.6]]) table(x, z);
  const umbrellaCols = [0xc0392b, 0x2a8f86, 0xe8b84b];
  [-4.2, 0, 4.2].filter((x) => x !== 0).forEach((x, i) => {
    table(x, 7.6);
    ctx.add(cyl, dark, [0.03, 2.2, 0.03], [x, FLOOR + 1.1, 7.6]);
    ctx.add(new THREE.ConeGeometry(1, 1, 10), lit(umbrellaCols[i], 0.6), [1.5, 0.45, 1.5], [x, FLOOR + 2.35, 7.6]);
  });
  for (const px of [-5.6, 5.6]) {
    furn(ctx, brick, px, 5.4, 0.9, 0.9, 0.5, FLOOR, true);
    for (let i = 0; i < 3; i++) ctx.add(sphere, lit(0x2f8f5a, 0.5), [0.28, 0.32, 0.28], [px + (i - 1) * 0.25, FLOOR + 0.75, 5.4]);
  }
  return { group: root, boxes: ctx.boxes };
}

/** The park in the middle of the loop: grass, paths, a fountain plaza, benches, trees, lamps, a café and the welcome gate. */
export function buildPark(bulbMat: THREE.MeshBasicMaterial): { group: THREE.Group; boxes: Box[]; update: (t: number) => void } {
  const group = new THREE.Group();
  const boxes: Box[] = [];
  const rnd = mulberry32(99);

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(INNER * 2, INNER * 2), lit(0x2f6a46, 0.45));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = 0.012;
  group.add(grass);
  const stone = lit(0xbdb6a8, 0.45);
  for (const [w, d] of [[INNER * 2, 4], [4, INNER * 2]]) {
    const p = new THREE.Mesh(unitBox, stone);
    p.scale.set(w, 0.05, d);
    p.position.y = 0.035;
    group.add(p);
  }
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64), lit(0xd3ccbc, 0.5)); // round, not an octagon
  plaza.scale.set(10.5 * K, 0.06, 10.5 * K);
  plaza.position.y = 0.04;
  group.add(plaza);

  // Fountain: a smooth hollow stone basin with the water below its rim, a pedestal and bowl, and animated water.
  const SEG = 56;
  const Ro = 4.4 * K;
  const Ri = Ro - 0.3;
  const stoneMat = lit(0x8d8579, 0.5);
  stoneMat.side = THREE.DoubleSide;
  const basin = new THREE.Mesh(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, 0.08), new THREE.Vector2(Ri, 0.08), new THREE.Vector2(Ri, 0.62), new THREE.Vector2(Ro, 0.62), new THREE.Vector2(Ro, 0.08)],
      SEG,
    ),
    stoneMat,
  );
  group.add(basin);

  // Water: a swirling surface below the rim (no coplanar faces, so no flicker).
  const [wc, wg] = canvas(256, 256);
  const wgrad = wg.createRadialGradient(128, 128, 10, 128, 128, 128);
  wgrad.addColorStop(0, '#7fd0f5');
  wgrad.addColorStop(1, '#3a9fd6');
  wg.fillStyle = wgrad;
  wg.fillRect(0, 0, 256, 256);
  wg.strokeStyle = 'rgba(255,255,255,0.5)';
  wg.lineWidth = 5;
  wg.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const r0 = 28 + (i % 4) * 26;
    wg.beginPath();
    wg.arc(128, 128, r0, a0, a0 + 0.9);
    wg.stroke();
  }
  const waterTex = tex(wc);
  waterTex.center.set(0.5, 0.5);
  const water = new THREE.Mesh(new THREE.CircleGeometry(Ri - 0.02, SEG), new THREE.MeshBasicMaterial({ map: waterTex, color: 0xd8f1ff }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.5;
  group.add(water);

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 1.5, SEG), lit(0x9a9286, 0.5));
  ped.position.y = 0.8;
  group.add(ped);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.25 * K + 0.5, 0.7, 0.28, SEG), lit(0xb3ab9d, 0.5));
  bowl.position.y = 1.62;
  group.add(bowl);
  const bowlWater = new THREE.Mesh(new THREE.CircleGeometry(1.25 * K + 0.38, SEG), new THREE.MeshBasicMaterial({ map: waterTex, color: 0xd8f1ff }));
  bowlWater.rotation.x = -Math.PI / 2;
  bowlWater.position.y = 1.77;
  group.add(bowlWater);

  // Rising jet (soft translucent column) + animated droplets: arcing streams that fall into the basin, and a centre fountain.
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.4, depthWrite: false });
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 1, 16, 1, true), jetMat);
  jet.position.y = 2.5;
  group.add(jet);
  const STREAMS = 12;
  const PER = 7;
  const DROPS = STREAMS * PER + 14;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.9 }), DROPS);
  group.add(drops);
  const dm = new THREE.Matrix4();
  const dq = new THREE.Quaternion();
  const bowlTop = 1.77;
  const reach = Ri - 0.5;
  function animate(t: number): void {
    waterTex.rotation = t * 0.12;
    let n = 0;
    for (let i = 0; i < STREAMS; i++) {
      const ang = (i / STREAMS) * Math.PI * 2;
      for (let j = 0; j < PER; j++) {
        const u = (t * 0.55 + j / PER + i * 0.037) % 1;
        const d = 0.5 + u * (reach - 0.4);
        const y = bowlTop + 0.55 * 4 * u * (1 - u) - (bowlTop - 0.52) * u * u;
        const sc = 0.075 * (1 - u * 0.3);
        dm.compose(new THREE.Vector3(Math.cos(ang) * d, y, Math.sin(ang) * d), dq, new THREE.Vector3(sc, sc, sc));
        drops.setMatrixAt(n++, dm);
      }
    }
    for (let k = 0; k < 14; k++) {
      const u = (t * 0.7 + k / 14) % 1;
      const y = bowlTop + 0.1 + 2.0 * 4 * u * (1 - u);
      const sp = Math.sin(k * 2.4) * 0.12 * (0.3 + u);
      const sc = 0.09 * (1.1 - u * 0.4);
      dm.compose(new THREE.Vector3(sp, y, Math.cos(k * 2.4) * 0.12 * (0.3 + u)), dq, new THREE.Vector3(sc, sc, sc));
      drops.setMatrixAt(n++, dm);
    }
    drops.instanceMatrix.needsUpdate = true;
    const pulse = 1 + Math.sin(t * 5) * 0.05;
    jet.scale.set(1, 1.7 * pulse, 1);
    jet.position.y = bowlTop + 0.85 * pulse;
  }
  animate(0);
  boxes.push(around(0, 0, 4.6 * K, 4.6 * K));

  // Benches ringing the plaza, facing the fountain.
  const seat = lit(0x6b4a2a, 0.5);
  const iron = lit(0x2c2f38, 0.4);
  for (let k = 0; k < 8; k++) {
    const phi = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const r = 12.4 * K;
    const b = new THREE.Group();
    b.position.set(Math.cos(phi) * r, 0, Math.sin(phi) * r);
    b.rotation.y = Math.atan2(-Math.cos(phi), -Math.sin(phi));
    const part = (m: THREE.Material, s: [number, number, number], p: [number, number, number]) => {
      const mesh = new THREE.Mesh(unitBox, m);
      mesh.scale.set(...s);
      mesh.position.set(...p);
      b.add(mesh);
    };
    part(seat, [1.9, 0.1, 0.5], [0, 0.45, 0]);
    part(seat, [1.9, 0.5, 0.08], [0, 0.78, -0.24]);
    part(iron, [0.08, 0.45, 0.45], [-0.8, 0.22, 0]);
    part(iron, [0.08, 0.45, 0.45], [0.8, 0.22, 0]);
    group.add(b);
    boxes.push(around(b.position.x, b.position.z, 1.0, 1.0));
  }

  // Lamps along the two paths.
  const lampSpots: { x: number; z: number }[] = [];
  for (const d of [-18, -12, 12, 18]) lampSpots.push({ x: d, z: 2.8 }, { x: d, z: -2.8 }, { x: 2.8, z: d }, { x: -2.8, z: d });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), new THREE.MeshLambertMaterial({ color: 0x2c2c38 }), lampSpots.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), bulbMat, lampSpots.length);
  const m = new THREE.Matrix4();
  lampSpots.forEach((p, i) => {
    poles.setMatrixAt(i, m.makeTranslation(p.x, 2.1, p.z));
    bulbs.setMatrixAt(i, m.makeTranslation(p.x, 4.3, p.z));
    boxes.push(around(p.x, p.z, 0.3, 0.3));
  });
  group.add(poles, bulbs);

  // Trees (cones + rounded) scattered on the grass, away from paths, the plaza and the café.
  const spots: { x: number; z: number; s: number; round: boolean }[] = [];
  for (let tries = 0; tries < 400 && spots.length < 18; tries++) {
    const x = (rnd() * 2 - 1) * (INNER - 2.5);
    const z = (rnd() * 2 - 1) * (INNER - 2.5);
    if (Math.abs(x) < 4 || Math.abs(z) < 4 || Math.hypot(x, z) < 10) continue;
    if (x > 3 && x < 21 && z > -18 && z < -2) continue; // café + terrace
    if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5)) continue;
    spots.push({ x, z, s: 0.9 + rnd() * 0.7, round: rnd() < 0.45 });
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 5), new THREE.MeshLambertMaterial({ color: 0x4a3626 }), spots.length);
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 3.4, 6), new THREE.MeshLambertMaterial({ color: 0x2f6a58 }), spots.length);
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1.5, 8, 6), new THREE.MeshLambertMaterial({ color: 0x3b8a52 }), spots.length);
  const q = new THREE.Quaternion();
  spots.forEach((p, i) => {
    const sc = new THREE.Vector3(p.s, p.s, p.s);
    trunks.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.8 * p.s, p.z), q, sc));
    cones.setMatrixAt(i, p.round ? m.makeScale(0, 0, 0) : m.compose(new THREE.Vector3(p.x, 3.3 * p.s, p.z), q, sc));
    balls.setMatrixAt(i, p.round ? m.compose(new THREE.Vector3(p.x, 3.0 * p.s, p.z), q, sc) : m.makeScale(0, 0, 0));
    boxes.push(around(p.x, p.z, 0.9, 0.9));
  });
  group.add(trunks, cones, balls);

  // Flower beds at the plaza's diagonals.
  const palette = [0xff6a88, 0xffd36b, 0xb57bff, 0xff9a3d, 0xffffff];
  const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }), 4 * 14);
  const col = new THREE.Color();
  let fi = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const bed = new THREE.Mesh(unitBox, lit(0x5a3d28, 0.45));
    bed.scale.set(3.2, 0.35, 1.3);
    bed.position.set(sx * 9.6, 0.18, sz * 9.6);
    bed.rotation.y = (Math.PI / 4) * (sx * sz);
    group.add(bed);
    for (let i = 0; i < 14; i++) {
      const lx = ((i % 7) - 3) * 0.42;
      const lz = (Math.floor(i / 7) - 0.5) * 0.5;
      const c = Math.cos(bed.rotation.y);
      const s = Math.sin(bed.rotation.y);
      flowers.setMatrixAt(fi, m.makeTranslation(sx * 9.6 + lx * c + lz * s, 0.45, sz * 9.6 - lx * s + lz * c));
      flowers.setColorAt(fi, col.set(palette[(i + fi) % palette.length]));
      fi++;
    }
  }
  group.add(flowers);

  const cafe = buildCafe();
  group.add(cafe.group);
  boxes.push(...cafe.boxes);
  const gate = buildGate();
  group.add(gate.group);
  boxes.push(...gate.boxes);
  return { group, boxes, update: animate };
}
