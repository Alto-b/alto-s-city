import * as THREE from 'three';
import { makeSway } from './sway';
import { content } from '../content';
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
  beam.scale.set(1.3, 2.4, z1 - z0 + 1.3); // tall enough to hold the whole sign
  beam.position.set(x, 6.4, (z0 + z1) / 2);
  group.add(beam);
  const trim = new THREE.Mesh(unitBox, glow(0xff6a2e));
  trim.scale.set(0.1, 0.1, z1 - z0 + 1.3);
  trim.position.set(x + 0.68, 5.3, (z0 + z1) / 2); // along the bottom edge of the beam, clear of the sign
  group.add(trim);
  const [c, g] = canvas(1024, 192);
  g.fillStyle = '#0b0e1a';
  g.beginPath();
  g.roundRect(6, 6, 1012, 180, 30);
  g.fill();
  g.strokeStyle = '#ff6a2e';
  g.lineWidth = 6;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#ff6a2e';
  g.shadowBlur = 22;
  g.fillStyle = '#fff3ec';
  g.font = `800 92px ${FONT}`;
  g.fillText("ALTO'S CITY", 512, 78);
  g.shadowBlur = 0;
  g.fillStyle = '#ffc9ae';
  let tag = 38;
  g.font = `500 ${tag}px ${FONT}`;
  while (g.measureText(content.role).width > 940 && tag > 22) {
    tag -= 2;
    g.font = `500 ${tag}px ${FONT}`;
  }
  g.fillText(content.role, 512, 148);
  const sign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex(c), transparent: true }));
  sign.scale.set(11, 11 * (192 / 1024), 1);
  sign.rotation.y = Math.PI / 2;
  sign.position.set(x + 0.68, 6.55, (z0 + z1) / 2);
  group.add(sign);
  return { group, boxes };
}

/** World footprint of the café (for the minimap). */
export const CAFE_BOX: Box = { minX: CAFE_X - 4.8, maxX: CAFE_X + 4.8, minZ: CAFE_Z - 6, maxZ: CAFE_Z + 6 };
export const GATE_X = LOOP_HALF - 18;

/** Spray-paint graffiti for the café's back wall: coffee, travel and development, with drips, tags and doodles. */
export function cafeMural(): THREE.CanvasTexture {
  const W = 1536;
  const Hh = 448;
  const [c, g] = canvas(W, Hh);
  // painted-over concrete panel with a faint brick pattern
  g.fillStyle = '#2b2a33';
  g.fillRect(0, 0, W, Hh);
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 3;
  for (let y = 0; y < Hh; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
    for (let x = (y / 32) % 2 ? 0 : 48; x < W; x += 96) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 32);
      g.stroke();
    }
  }
  // soft spray-paint blobs for the background colour washes
  const blob = (x: number, y: number, r: number, col: string) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(260, 230, 300, 'rgba(255,122,60,0.55)');
  blob(770, 200, 320, 'rgba(0,200,200,0.45)');
  blob(1270, 240, 300, 'rgba(180,90,255,0.5)');

  g.lineJoin = 'round';
  g.lineCap = 'round';
  // bubble-letter word: dark outline, bright fill, white highlight, drips
  const word = (text: string, cx: number, cy: number, size: number, fill: string, rot: number) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.font = `900 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = size * 0.24;
    g.strokeStyle = '#0d0d12';
    g.strokeText(text, 5, 7);
    g.strokeText(text, 0, 0);
    g.fillStyle = fill;
    g.fillText(text, 0, 0);
    g.lineWidth = size * 0.05;
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.strokeText(text, -2, -3);
    const w = g.measureText(text).width;
    g.fillStyle = fill;
    for (let k = 0; k < 4; k++) {
      const dx = -w / 2 + w * (0.12 + k * 0.25 + (k % 2) * 0.04);
      const len = size * (0.22 + ((k * 37) % 5) * 0.08);
      g.fillRect(dx - 4, size * 0.38, 8, len);
      g.beginPath();
      g.arc(dx, size * 0.38 + len, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  word('COFFEE', 270, 150, 112, '#ffb347', -0.06);
  word('TRAVEL', 770, 140, 112, '#4fe3d6', 0.03);
  word('DEV', 1270, 150, 150, '#c58bff', -0.04);

  // doodles
  const stroke = (wd: number) => {
    g.strokeStyle = '#0d0d12';
    g.lineWidth = wd + 8;
  };
  // coffee cup under COFFEE
  g.save();
  g.translate(280, 355);
  stroke(8);
  const cup = () => {
    g.beginPath();
    g.moveTo(-46, -30);
    g.lineTo(46, -30);
    g.quadraticCurveTo(40, 38, 0, 40);
    g.quadraticCurveTo(-40, 38, -46, -30);
    g.closePath();
  };
  cup();
  g.stroke();
  g.beginPath();
  g.arc(52, -4, 20, -1.2, 1.4);
  g.stroke();
  g.fillStyle = '#fff3e0';
  cup();
  g.fill();
  g.strokeStyle = '#ffb347';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(52, -4, 20, -1.2, 1.4);
  g.stroke();
  g.lineWidth = 6;
  for (const x of [-20, 0, 20]) {
    g.beginPath();
    g.moveTo(x, -48);
    g.bezierCurveTo(x - 14, -68, x + 14, -78, x, -98);
    g.stroke();
  }
  g.restore();
  // paper plane + dashed trail under TRAVEL
  g.save();
  g.translate(770, 350);
  g.setLineDash([14, 14]);
  g.strokeStyle = '#fff';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-250, 40);
  g.bezierCurveTo(-170, -20, -90, 70, -10, 0);
  g.stroke();
  g.setLineDash([]);
  g.rotate(-0.3);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#0d0d12';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(-10, 0);
  g.lineTo(90, -14);
  g.lineTo(30, 38);
  g.lineTo(18, 14);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(90, -14);
  g.lineTo(18, 14);
  g.stroke();
  // globe
  g.translate(210, -10);
  g.fillStyle = '#2d86c4';
  g.beginPath();
  g.arc(0, 0, 50, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = '#bff0ff';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(0, 0, 22, 50, 0, 0, Math.PI * 2);
  g.moveTo(-50, 0);
  g.lineTo(50, 0);
  g.stroke();
  g.fillStyle = '#4fbf6a';
  g.beginPath();
  g.ellipse(-14, -14, 14, 9, 0.5, 0, Math.PI * 2);
  g.ellipse(14, 16, 10, 14, -0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // </> brackets + laptop under DEV
  g.save();
  g.translate(1260, 360);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const brackets = (col: string, wd: number) => {
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.beginPath();
    g.moveTo(-60, -32);
    g.lineTo(-100, 0);
    g.lineTo(-60, 32);
    g.moveTo(60, -32);
    g.lineTo(100, 0);
    g.lineTo(60, 32);
    g.moveTo(14, -46);
    g.lineTo(-14, 46);
    g.stroke();
  };
  brackets('#0d0d12', 22);
  brackets('#7dffb0', 11);
  g.restore();

  // tags, stars, arrows
  g.fillStyle = '#fff';
  g.font = `italic 700 38px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('~ fuel · roam · build ~', 770, 425);
  const star = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? r * 0.35 : r;
      const a = (i / 8) * Math.PI * 2;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  };
  star(60, 60, 26, '#fff');
  star(540, 330, 20, '#ffe066');
  star(1010, 340, 22, '#ffe066');
  star(1480, 70, 28, '#fff');
  star(1480, 390, 18, '#7dffb0');
  star(40, 400, 18, '#ffb347');
  // spray speckle
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * W, Math.random() * Hh, 2, 2);
  }
  return tex(c);
}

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

  ctx.add(unitBox, cream, [12.3, 0.12, 9.3], [0, 0.06, 0]);
  wall(ctx, brick, 'x', -4.35, 0.3, -5.7, 5.7, H, []);
  wall(ctx, wallMat, 'z', -5.85, 0.3, -4.5, 4.5, H, [{ a: -2.2, b: 2.2, y0: 0.9, y1: 2.7 }]);
  wall(ctx, wallMat, 'z', 5.85, 0.3, -4.5, 4.5, H, [{ a: -2.2, b: 2.2, y0: 0.9, y1: 2.7 }]);
  wall(ctx, wallMat, 'x', 4.35, 0.3, -5.7, 5.7, H, [
    { a: -5.4, b: -2.3, y0: 0.9, y1: 2.7 },
    { a: -1.4, b: 1.4, y0: 0, y1: 2.7 },
    { a: 2.3, b: 5.4, y0: 0.9, y1: 2.7 },
  ]);
  const mural = ctx.add(unitPlane, new THREE.MeshBasicMaterial({ map: cafeMural() }), [11.4, 3.28, 1], [0, 0.12 + 1.64, -4.53]);
  mural.rotation.y = Math.PI; // faces out of the back wall
  ctx.add(cyl, dark, [0.14, 0.7, 0.14], [-3.5, H + 0.6, -2.5]); // vent pipe (the steam rises from it)
  ctx.add(cyl, steel, [0.2, 0.08, 0.2], [-3.5, H + 0.98, -2.5]);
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

  // A small central nozzle (no pedestal or bowl): the water itself is the fountain.
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.5, 20), lit(0x9a9286, 0.5));
  nozzle.position.y = 0.6;
  group.add(nozzle);
  const NOZ_Y = 0.9;

  // Flowing water: arcing streams drawn as dense, overlapping streaks stretched along each trajectory, so they read as
  // continuous ribbons of water rather than separate balls. A tall central plume plus ring of arcs that fall into the basin.
  const reach = Ri - 0.45;
  interface Stream { ang: number; range: number; rise: number; speed: number; phase: number; r: number }
  const streams: Stream[] = [];
  const ARCS = 18;
  for (let i = 0; i < ARCS; i++) streams.push({ ang: (i / ARCS) * Math.PI * 2, range: reach * (i % 2 ? 0.62 : 0.9), rise: i % 2 ? 1.1 : 1.6, speed: 0.55, phase: i * 0.13, r: 0.034 });
  const PLUME = 6;
  for (let i = 0; i < PLUME; i++) streams.push({ ang: (i / PLUME) * Math.PI * 2 + 0.4, range: 0.5 + (i % 3) * 0.25, rise: 2.4 + (i % 2) * 0.5, speed: 0.7, phase: i * 0.21, r: 0.045 });
  const splashes = new THREE.InstancedMesh(new THREE.RingGeometry(0.85, 1, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), ARCS);
  splashes.frustumCulled = false;
  group.add(splashes);
  const WATER_Y = 0.52;
  const dm = new THREE.Matrix4();
  const dq = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pt = (st: Stream, u: number, out: THREE.Vector3): THREE.Vector3 => {
    const d = st.range * u;
    const y = NOZ_Y + st.rise * 4 * u * (1 - u) - (NOZ_Y - WATER_Y) * u;
    return out.set(Math.cos(st.ang) * d, y, Math.sin(st.ang) * d);
  };
  // Each stream is one smooth tube along its trajectory (thick at the nozzle, tapering, breaking into drops near the
  // basin). The flow is animated in the shader (bright pulses travelling down the stream, a slight sway), so there are
  // no separate segments to see, plus a spray of droplets thrown off the top of the plume.
  const TN = 30;
  const TR = 7;
  const tpos: number[] = [];
  const tuv: number[] = [];
  const tph: number[] = [];
  const tidx: number[] = [];
  const tc = new THREE.Vector3();
  const tc2 = new THREE.Vector3();
  const tT = new THREE.Vector3();
  const tN = new THREE.Vector3();
  const tB = new THREE.Vector3();
  streams.forEach((st, si) => {
    const base = tpos.length / 3;
    for (let k = 0; k <= TN; k++) {
      const u = k / TN;
      pt(st, Math.min(u, 0.99), tc);
      pt(st, Math.min(u + 0.012, 1), tc2);
      tT.subVectors(tc2, tc).normalize();
      tN.crossVectors(tT, up);
      if (tN.lengthSq() < 1e-6) tN.set(1, 0, 0);
      tN.normalize();
      tB.crossVectors(tT, tN).normalize();
      pt(st, u, tc);
      const rad = st.r * 1.7 * (1.25 - 0.55 * u) * (u < 0.05 ? 0.4 + (u / 0.05) * 0.6 : 1);
      for (let r = 0; r <= TR; r++) {
        const ang = (r / TR) * Math.PI * 2;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        tpos.push(tc.x + (tN.x * cs + tB.x * sn) * rad, tc.y + (tN.y * cs + tB.y * sn) * rad, tc.z + (tN.z * cs + tB.z * sn) * rad);
        tuv.push(u, r / TR);
        tph.push(si * 0.137);
      }
    }
    for (let k = 0; k < TN; k++) {
      for (let r = 0; r < TR; r++) {
        const i0 = base + k * (TR + 1) + r;
        tidx.push(i0, i0 + TR + 1, i0 + 1, i0 + 1, i0 + TR + 1, i0 + TR + 2);
      }
    }
  });
  const tubeGeo = new THREE.BufferGeometry();
  tubeGeo.setAttribute('position', new THREE.Float32BufferAttribute(tpos, 3));
  tubeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2));
  tubeGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(tph, 1));
  tubeGeo.setIndex(tidx);
  const flowU = { uTime: { value: 0 }, uTint: { value: new THREE.Color(0xbfe0f6) } };
  const flowMat = new THREE.ShaderMaterial({
    uniforms: flowU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying vec2 vUv;
      varying float vPh;
      void main() {
        vUv = uv;
        vPh = aPhase;
        vec3 p = position;
        float s = sin(uv.x * 13.0 - uTime * 4.0 + aPhase * 40.0) * 0.012 * uv.x;
        p.x += s;
        p.z += cos(uv.x * 11.0 - uTime * 3.4 + aPhase * 25.0) * 0.012 * uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTint;
      varying vec2 vUv;
      varying float vPh;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float u = vUv.x;
        float flow = 0.5 + 0.5 * sin(u * 24.0 - uTime * 8.0 + vPh * 40.0);
        float broke = smoothstep(0.74, 1.0, u);
        float n = hash(vec2(floor(u * 52.0 - uTime * 11.0), floor(vPh * 97.0)));
        float alpha = 0.5 + 0.3 * flow;
        alpha *= mix(1.0, step(0.4, n), broke);
        alpha *= smoothstep(0.0, 0.04, u);
        float across = abs(vUv.y * 2.0 - 1.0);
        float edge = 1.0 - pow(across, 2.5);
        vec3 col = uTint * (0.8 + 0.4 * flow) + vec3(0.35) * (1.0 - across) * flow;
        gl_FragColor = vec4(col, alpha * edge);
        #include <colorspace_fragment>
      }`,
  });
  const tube = new THREE.Mesh(tubeGeo, flowMat);
  tube.frustumCulled = false;
  group.add(tube);

  // droplets thrown from the top of the plume, falling back into the basin
  const SPRAY = 56;
  const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 5, 4), new THREE.MeshBasicMaterial({ color: 0xd6ecfa, transparent: true, opacity: 0.8, depthWrite: false }), SPRAY);
  spray.frustumCulled = false;
  group.add(spray);
  const apexY = NOZ_Y + 3.0;
  const hash1 = (i: number, k: number) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  function animate(t: number): void {
    waterTex.rotation = t * 0.12;
    flowU.uTime.value = t;
    for (let i = 0; i < SPRAY; i++) {
      const life = 1.5;
      const tau = ((t / life + i / SPRAY) % 1) * life;
      const ang = hash1(i, 1) * Math.PI * 2;
      const sp = 0.5 + hash1(i, 2) * 1.0;
      const y = apexY + 0.5 * tau * (0.6 + hash1(i, 3)) - 4.6 * tau * tau;
      const r = 0.045 + hash1(i, 4) * 0.035;
      const live = y > WATER_Y + 0.02;
      const k = live ? r : 0;
      spray.setMatrixAt(i, dm.compose(new THREE.Vector3(Math.cos(ang) * sp * tau, Math.max(y, WATER_Y), Math.sin(ang) * sp * tau), dq, new THREE.Vector3(k, k, k)));
    }
    spray.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < ARCS; i++) {
      const st = streams[i];
      const k = (t * 0.9 + i * 0.37) % 1;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      const r = 0.12 + k * 0.45;
      splashes.setMatrixAt(i, dm.compose(new THREE.Vector3(Math.cos(st.ang) * st.range, WATER_Y + 0.012, Math.sin(st.ang) * st.range), q, new THREE.Vector3(r, r, r)));
    }
    splashes.instanceMatrix.needsUpdate = true;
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
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 3.4, 6), makeSway(new THREE.MeshLambertMaterial({ color: 0x2f6a58 }), 0.08), spots.length);
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1.5, 8, 6), makeSway(new THREE.MeshLambertMaterial({ color: 0x3b8a52 }), 0.09), spots.length);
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
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, 1]]) { // (+x, -z) is the café's front door, so no bed there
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
  flowers.count = fi;
  group.add(flowers);

  const cafe = buildCafe();
  group.add(cafe.group);
  boxes.push(...cafe.boxes);
  const gate = buildGate();
  group.add(gate.group);
  boxes.push(...gate.boxes);
  return { group, boxes, update: animate };
}
