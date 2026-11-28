import * as THREE from 'three';
import { canvas, cyl, FLOOR, furn, glow, HOME_H, lit, sphere, tex, unitBox, unitPlane, type Ctx } from './ctx';

// ---------------------------------------------------------------------------------------------------------------
// Textures (small canvases, created once per kind)
// ---------------------------------------------------------------------------------------------------------------

const texCache = new Map<string, THREE.CanvasTexture>();
function cached(key: string, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}

type ScreenKind = 'synth' | 'city' | 'mech' | 'ps' | 'nature' | 'code';

/** Emissive screen content: stylised game scenes, a console home screen, a landscape, an editor. */
function screenMat(kind: ScreenKind): THREE.MeshBasicMaterial {
  const t = cached(`screen:${kind}`, () => {
    const [c, g] = canvas(256, 144);
    if (kind === 'synth') {
      const sky = g.createLinearGradient(0, 0, 0, 90);
      sky.addColorStop(0, '#1b0b3a');
      sky.addColorStop(1, '#ff5e8a');
      g.fillStyle = sky;
      g.fillRect(0, 0, 256, 144);
      g.fillStyle = '#ffd36b';
      g.beginPath();
      g.arc(128, 78, 34, Math.PI, 0);
      g.fill();
      g.fillStyle = '#12082a';
      g.fillRect(0, 80, 256, 64);
      g.strokeStyle = '#ff4fd8';
      g.lineWidth = 1.5;
      for (let i = -8; i <= 8; i++) {
        g.beginPath();
        g.moveTo(128 + i * 6, 80);
        g.lineTo(128 + i * 40, 144);
        g.stroke();
      }
      for (let y = 84; y < 144; y += 9 + (y - 84) / 8) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(256, y);
        g.stroke();
      }
    } else if (kind === 'city') {
      const sky = g.createLinearGradient(0, 0, 0, 144);
      sky.addColorStop(0, '#071a3a');
      sky.addColorStop(1, '#1b6a8a');
      g.fillStyle = sky;
      g.fillRect(0, 0, 256, 144);
      for (let i = 0; i < 12; i++) {
        const w = 14 + ((i * 7) % 12);
        const h = 40 + ((i * 29) % 70);
        const x = i * 22;
        g.fillStyle = '#0a1226';
        g.fillRect(x, 144 - h, w, h);
        g.fillStyle = i % 2 ? '#5eead4' : '#ffb347';
        for (let yy = 144 - h + 6; yy < 140; yy += 10) g.fillRect(x + 3, yy, 3, 3);
      }
    } else if (kind === 'mech') {
      g.fillStyle = '#16050a';
      g.fillRect(0, 0, 256, 144);
      g.fillStyle = '#c0212d';
      g.beginPath();
      g.moveTo(40, 130);
      g.lineTo(120, 20);
      g.lineTo(150, 30);
      g.lineTo(200, 130);
      g.fill();
      g.fillStyle = '#ff9a3d';
      g.fillRect(104, 52, 48, 10);
      g.fillStyle = '#ffffff';
      g.fillRect(8, 8, 90, 7);
    } else if (kind === 'ps') {
      const bg = g.createLinearGradient(0, 0, 256, 144);
      bg.addColorStop(0, '#0a2a6e');
      bg.addColorStop(1, '#1d6fd1');
      g.fillStyle = bg;
      g.fillRect(0, 0, 256, 144);
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.moveTo(0, 40 + i * 14);
        g.bezierCurveTo(80, 10 + i * 14, 170, 80 + i * 14, 256, 30 + i * 14);
        g.stroke();
      }
      const tiles = ['#ff7a45', '#5eead4', '#b57bff', '#ffd36b', '#ff4d6d'];
      tiles.forEach((col, i) => {
        g.fillStyle = col;
        g.beginPath();
        g.roundRect(14 + i * 46, 84, 40, 40, 6);
        g.fill();
      });
      g.fillStyle = '#ffffff';
      g.fillRect(14, 20, 70, 6);
    } else if (kind === 'nature') {
      const sky = g.createLinearGradient(0, 0, 0, 144);
      sky.addColorStop(0, '#2b5fa8');
      sky.addColorStop(1, '#f6c98a');
      g.fillStyle = sky;
      g.fillRect(0, 0, 256, 144);
      g.fillStyle = '#2d4f6c';
      g.beginPath();
      g.moveTo(0, 110);
      g.lineTo(70, 60);
      g.lineTo(120, 100);
      g.lineTo(180, 50);
      g.lineTo(256, 110);
      g.lineTo(256, 144);
      g.lineTo(0, 144);
      g.fill();
    } else {
      g.fillStyle = '#12151c';
      g.fillRect(0, 0, 256, 144);
      const cols = ['#5eead4', '#ffb347', '#b57bff', '#7ec8ff', '#ff7a8a'];
      for (let i = 0, y = 12; y < 136; i++, y += 11) {
        g.fillStyle = cols[i % cols.length];
        g.fillRect(14 + (i % 3) * 14, y, 40 + ((i * 37) % 130), 5);
      }
    }
    return tex(c);
  });
  return new THREE.MeshBasicMaterial({ map: t, color: 0xdddddd });
}

type PosterKind = 'synth' | 'adv' | 'abstract';
function posterMat(kind: PosterKind): THREE.MeshBasicMaterial {
  const t = cached(`poster:${kind}`, () => {
    const [c, g] = canvas(128, 192);
    const bg = g.createLinearGradient(0, 0, 0, 192);
    if (kind === 'synth') {
      bg.addColorStop(0, '#12042e');
      bg.addColorStop(1, '#ff4fa0');
    } else if (kind === 'adv') {
      bg.addColorStop(0, '#0f3e53');
      bg.addColorStop(1, '#ff8a2a');
    } else {
      bg.addColorStop(0, '#1d1d2b');
      bg.addColorStop(1, '#3a7fe0');
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, 128, 192);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(64, 90, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.moveTo(0, 192);
    g.lineTo(40, 120);
    g.lineTo(70, 150);
    g.lineTo(100, 110);
    g.lineTo(128, 192);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.strokeRect(6, 6, 116, 180);
    return tex(c);
  });
  return new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 });
}

function booksMat(): THREE.MeshBasicMaterial {
  const t = cached('books', () => {
    const [c, g] = canvas(128, 128);
    g.fillStyle = '#4a3322';
    g.fillRect(0, 0, 128, 128);
    const cols = ['#c0392b', '#2e6fbf', '#e8b84b', '#3f8f6a', '#8a4fd0', '#e8e2d4', '#d0733a', '#2a7f9a'];
    for (let row = 0; row < 4; row++) {
      g.fillStyle = '#6b4a2a';
      g.fillRect(0, row * 32 + 29, 128, 3);
      let x = 3;
      let i = row * 3;
      while (x < 124) {
        const w = 5 + ((i * 7) % 6);
        const h = 18 + ((i * 11) % 10);
        g.fillStyle = cols[i % cols.length];
        g.fillRect(x, row * 32 + 29 - h, w, h);
        x += w + 1;
        i++;
      }
    }
    return tex(c);
  });
  return new THREE.MeshBasicMaterial({ map: t, color: 0xcfcfcf });
}

function woodMat(base: string, line: string, k = 0.3): THREE.MeshLambertMaterial {
  const t = cached(`wood:${base}`, () => {
    const [c, g] = canvas(128, 128);
    g.fillStyle = base;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = line;
    g.lineWidth = 2;
    for (let i = 0; i <= 128; i += 16) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(128, i);
      g.stroke();
    }
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.moveTo(((i * 53) % 128) + 8, i * 16);
      g.lineTo(((i * 53) % 128) + 8, i * 16 + 16);
      g.stroke();
    }
    const t2 = tex(c);
    t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
    t2.repeat.set(6, 6);
    return t2;
  });
  return new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: k });
}

// ---------------------------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------------------------

const F = FLOOR;

function flat(ctx: Ctx, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, rotY = 0, rotX = 0): THREE.Mesh {
  const mesh = ctx.add(unitPlane, m, [w, h, 1], [x, y, z]);
  mesh.rotation.y = rotY;
  mesh.rotation.x = rotX;
  return mesh;
}

function disc(ctx: Ctx, m: THREE.Material, x: number, y: number, z: number, r: number, h: number): THREE.Mesh {
  return ctx.add(cyl, m, [r, h, r], [x, y, z]);
}

/** A flat ceiling under the roof slab so interiors are not a black void. */
function ceiling(ctx: Ctx, x0: number, x1: number, z0: number, z1: number, color: number, k = 0.55): void {
  const m = ctx.add(unitPlane, lit(color, k), [x1 - x0, z1 - z0, 1], [(x0 + x1) / 2, HOME_H - 0.01, (z0 + z1) / 2]);
  m.rotation.x = Math.PI / 2;
}

/** A dark wall panel laid over a wall face (facing +z by default; rotY turns it). */
function panel(ctx: Ctx, color: number, x: number, y: number, z: number, w: number, h: number, rotY: number): void {
  const m = ctx.add(unitPlane, lit(color, 0.7), [w, h, 1], [x, y, z]);
  m.rotation.y = rotY;
}

/** Warm cove light running along the top edge of a room's walls. */
function cove(ctx: Ctx, x0: number, x1: number, z0: number, z1: number, color = 0xffd9a8): void {
  const y = HOME_H - 0.14;
  const m = glow(color);
  ctx.add(unitBox, m, [x1 - x0, 0.06, 0.08], [(x0 + x1) / 2, y, z0]);
  ctx.add(unitBox, m, [x1 - x0, 0.06, 0.08], [(x0 + x1) / 2, y, z1]);
  ctx.add(unitBox, m, [0.08, 0.06, z1 - z0], [x0, y, (z0 + z1) / 2]);
  ctx.add(unitBox, m, [0.08, 0.06, z1 - z0], [x1, y, (z0 + z1) / 2]);
}

/** Ceiling light panel (always-on emissive). */
function ceilingLight(ctx: Ctx, x: number, z: number, w: number, d: number, color = 0xfff1cf, y = HOME_H - 0.06): void {
  ctx.add(unitBox, glow(color), [w, 0.06, d], [x, y, z]);
}

// ---------------------------------------------------------------------------------------------------------------
// Living room (x 2.25..16, z -1..7.6)
// ---------------------------------------------------------------------------------------------------------------

export function buildLiving(ctx: Ctx): void {
  const wood = woodMat('#8a6a48', '#6e5238');
  ctx.add(unitBox, wood, [13.75, 0.12, 8.6], [9.125, 0.06, 3.3]);

  const sofaMat = lit(0x2f6f7a, 0.4);
  const cushion = lit(0x5eead4, 0.45);
  const dark = lit(0x23262d, 0.3);
  const woodDark = lit(0x6b4a2a, 0.4);

  // Rug under the seating area.
  furn(ctx, lit(0x24405e, 0.45), 9.4, 3.2, 6.4, 4.6, 0.025);
  furn(ctx, lit(0xe8e2d4, 0.45), 9.4, 3.2, 5.8, 4.0, 0.03);

  // TV wall: console + wall-mounted TV with a landscape on screen.
  furn(ctx, woodDark, 11.5, -0.6, 2.8, 0.5, 0.5, F, true);
  ctx.add(unitBox, dark, [2.2, 1.25, 0.08], [11.5, 1.6, -0.8]);
  flat(ctx, screenMat('nature'), 11.5, 1.6, -0.755, 2.08, 1.13);
  // Bookshelf beside the doorway.
  furn(ctx, woodDark, 3.7, -0.6, 2.3, 0.4, 3.0, F, true);
  flat(ctx, booksMat(), 3.7, 1.62, -0.39, 2.2, 2.85);

  // Sofa facing the TV, coffee table, armchair.
  furn(ctx, sofaMat, 11.5, 3.9, 3.4, 1.0, 0.45, F, true);
  furn(ctx, sofaMat, 11.5, 4.3, 3.4, 0.25, 0.65, F + 0.45);
  for (const sx of [-1, 1]) furn(ctx, sofaMat, 11.5 + sx * 1.6, 3.9, 0.22, 1.0, 0.68, F + 0.1);
  for (const sx of [-0.9, 0.9]) furn(ctx, cushion, 11.5 + sx, 4.1, 0.55, 0.22, 0.5, F + 0.5).rotation.x = -0.2;
  furn(ctx, woodDark, 11.5, 2.1, 1.6, 0.8, 0.4, F, true);
  furn(ctx, lit(0xa8d4ff, 0.5), 11.5, 2.1, 1.5, 0.7, 0.02, F + 0.4);
  furn(ctx, sofaMat, 6.8, 3.0, 0.95, 0.95, 0.45, F, true);
  furn(ctx, sofaMat, 6.3, 3.0, 0.22, 0.95, 0.65, F + 0.1);
  furn(ctx, woodDark, 7.2, 4.6, 0.5, 0.5, 0.5, F, true); // side table
  disc(ctx, glow(0xffe2a0), 7.2, F + 0.62, 4.6, 0.16, 0.2); // small lamp
  // Floor lamp.
  disc(ctx, dark, 4.0, F + 0.8, 1.2, 0.025, 1.6);
  disc(ctx, glow(0xffe2a0), 4.0, F + 1.75, 1.2, 0.24, 0.3);
  // Plant in the corner.
  disc(ctx, lit(0xb85c38, 0.4), 3.1, F + 0.2, 6.9, 0.28, 0.4);
  for (let i = 0; i < 4; i++) ctx.add(sphere, lit(0x2f8f5a, 0.5), [0.3, 0.35, 0.3], [3.1 + Math.sin(i * 1.7) * 0.15, F + 0.7 + i * 0.22, 6.9 + Math.cos(i * 1.7) * 0.15]);
  ctx.solid(3.1, 6.9, 0.3, 0.3);
  // Posters on the garage wall.
  flat(ctx, posterMat('adv'), 2.55, 1.9, 6.4, 0.9, 1.35, Math.PI / 2);
  flat(ctx, posterMat('abstract'), 2.55, 1.9, 0.9, 0.9, 1.35, Math.PI / 2);
  ceiling(ctx, 2.3, 16, -0.85, 7.6, 0xf4efe6);
  cove(ctx, 2.35, 15.95, -0.8, 7.5);
  ceilingLight(ctx, 9, 3.4, 3.2, 1.2);
  ceilingLight(ctx, 9, 6.2, 2.2, 0.6, 0xffe2b8);
}

// ---------------------------------------------------------------------------------------------------------------
// Kitchen (x 16..27.6, z -1..7.6)
// ---------------------------------------------------------------------------------------------------------------

export function buildKitchen(ctx: Ctx): void {
  ctx.add(unitBox, lit(0xcfd3d6, 0.35), [11.6, 0.12, 8.6], [21.8, 0.06, 3.3]);
  const cab = lit(0x2e3a4a, 0.4);
  const top = lit(0xe9e6df, 0.5);
  const steel = lit(0xb9bcc6, 0.5);
  const white = lit(0xf1f1f3, 0.5);

  // Right-wall run: base cabinets, worktop, sink, window above, upper cabinets.
  furn(ctx, cab, 27.25, 3.7, 0.7, 7.0, 0.9, F, true);
  furn(ctx, top, 27.2, 3.7, 0.78, 7.0, 0.05, F + 0.9);
  furn(ctx, steel, 27.15, 3.0, 0.5, 0.8, 0.03, F + 0.95); // sink basin
  disc(ctx, steel, 27.45, F + 1.15, 3.0, 0.02, 0.3); // tap
  furn(ctx, cab, 27.4, 6.2, 0.4, 2.0, 0.7, F + 1.75);
  // Fridge in the corner next to the partition.
  furn(ctx, white, 27.0, -0.5, 0.8, 0.75, 1.95, F, true);
  furn(ctx, steel, 26.58, -0.3, 0.03, 0.05, 0.7, F + 1.0);
  // Partition run: cabinets, hob, hood.
  furn(ctx, cab, 24.0, -0.62, 5.2, 0.65, 0.9, F, true);
  furn(ctx, top, 24.0, -0.58, 5.2, 0.72, 0.05, F + 0.9);
  furn(ctx, lit(0x15161a, 0.3), 24.0, -0.58, 0.8, 0.55, 0.02, F + 0.95); // hob
  for (const [dx, dz] of [[-0.18, -0.15], [0.18, -0.15], [-0.18, 0.15], [0.18, 0.15]]) disc(ctx, glow(0xff6a3d), 24.0 + dx, F + 0.97, -0.58 + dz, 0.08, 0.01);
  furn(ctx, steel, 24.0, -0.7, 0.9, 0.5, 0.35, F + 2.2);
  furn(ctx, cab, 22.2, -0.75, 1.6, 0.4, 0.7, F + 1.75);
  furn(ctx, cab, 26.0, -0.75, 1.2, 0.4, 0.7, F + 1.75);
  // Island with stools and pendant lights.
  furn(ctx, cab, 22.0, 3.3, 2.6, 1.0, 0.92, F, true);
  furn(ctx, top, 22.0, 3.3, 2.8, 1.15, 0.06, F + 0.92);
  for (const sx of [-0.8, 0, 0.8]) {
    disc(ctx, lit(0xa85a3a, 0.4), 22.0 + sx, F + 0.7, 4.3, 0.2, 0.06);
    disc(ctx, dark(), 22.0 + sx, F + 0.35, 4.3, 0.03, 0.7);
    disc(ctx, glow(0xffd9a0), 22.0 + sx, 2.75, 3.3, 0.14, 0.18);
    disc(ctx, dark(), 22.0 + sx, (2.85 + HOME_H) / 2, 3.3, 0.008, HOME_H - 2.85);
  }
  // Small dining table by the front window.
  disc(ctx, lit(0x8a6a48, 0.4), 18.6, F + 0.75, 6.3, 0.6, 0.05);
  disc(ctx, dark(), 18.6, F + 0.38, 6.3, 0.06, 0.75);
  ctx.solid(18.6, 6.3, 0.6, 0.6);
  for (const [cx, cz] of [[17.7, 6.3], [19.5, 6.3]]) {
    furn(ctx, lit(0xe9e6df, 0.5), cx, cz, 0.4, 0.4, 0.05, F + 0.45);
    furn(ctx, dark(), cx, cz, 0.05, 0.05, 0.45, F);
  }
  ceiling(ctx, 16, 27.6, -0.85, 7.6, 0xf4efe6);
  cove(ctx, 16.05, 27.5, -0.8, 7.5);
  ceilingLight(ctx, 22, 3.3, 3.6, 0.7, 0xfff7e6);
  ceilingLight(ctx, 21, 6.4, 2.4, 0.5, 0xfff7e6);
}

function dark(): THREE.MeshLambertMaterial {
  return lit(0x23262d, 0.3);
}

// ---------------------------------------------------------------------------------------------------------------
// Bedroom (x 14.15..27.6, z -7.6..-1.15)
// ---------------------------------------------------------------------------------------------------------------

export function buildBedroom(ctx: Ctx): void {
  ctx.add(unitBox, lit(0x6a7488, 0.4), [13.5, 0.12, 6.5], [20.9, 0.06, -4.4]);
  const wood = lit(0x7a5836, 0.4);
  const linen = lit(0xf1eee7, 0.5);
  const throwMat = lit(0x2a8f86, 0.45);

  furn(ctx, lit(0xe6d9c4, 0.45), 23.5, -5.3, 3.8, 3.4, 0.02); // rug
  // Bed against the back wall.
  furn(ctx, wood, 23.5, -6.5, 2.1, 2.3, 0.32, F, true);
  furn(ctx, linen, 23.5, -6.5, 1.95, 2.15, 0.26, F + 0.32);
  furn(ctx, throwMat, 23.5, -5.75, 1.97, 1.0, 0.07, F + 0.58);
  furn(ctx, wood, 23.5, -7.52, 2.3, 0.14, 1.3, F);
  for (const sx of [-0.5, 0.5]) furn(ctx, linen, 23.5 + sx, -7.1, 0.7, 0.4, 0.14, F + 0.58);
  for (const sx of [-1.5, 1.5]) {
    furn(ctx, wood, 23.5 + sx, -7.3, 0.5, 0.45, 0.5, F, true);
    disc(ctx, glow(0xffd9a0), 23.5 + sx, F + 0.75, -7.3, 0.14, 0.24);
  }
  // Wardrobe along the right wall.
  furn(ctx, wood, 27.2, -4.4, 0.7, 2.6, 2.4, F, true);
  for (const dz of [-0.65, 0.65]) furn(ctx, lit(0x93704a, 0.45), 26.84, -4.4 + dz, 0.03, 1.2, 2.2, F + 0.1);
  // Desk with laptop (code on screen), chair and lamp, under the back window.
  furn(ctx, wood, 17.4, -7.2, 2.6, 0.8, 0.05, F + 0.72, false);
  ctx.solid(17.4, -7.2, 1.3, 0.4);
  for (const sx of [-1.2, 1.2]) furn(ctx, wood, 17.4 + sx, -7.2, 0.06, 0.7, 0.72, F);
  furn(ctx, lit(0x222831, 0.4), 17.2, -7.1, 0.38, 0.26, 0.02, F + 0.77); // laptop base
  const screen = ctx.add(unitBox, lit(0x222831, 0.4), [0.38, 0.26, 0.015], [17.2, F + 0.92, -7.27]);
  screen.rotation.x = -0.15;
  flat(ctx, screenMat('code'), 17.2, F + 0.92, -7.255, 0.34, 0.22, 0, -0.15);
  disc(ctx, lit(0xf1eee7, 0.5), 18.2, F + 0.82, -7.0, 0.05, 0.1); // mug
  disc(ctx, glow(0xffd9a0), 16.4, F + 0.95, -7.3, 0.1, 0.18);
  furn(ctx, lit(0x2b2f38, 0.4), 17.4, -6.1, 0.5, 0.5, 0.06, F + 0.45);
  furn(ctx, lit(0x2b2f38, 0.4), 17.4, -5.8, 0.5, 0.08, 0.5, F + 0.5);
  disc(ctx, dark(), 17.4, F + 0.22, -6.1, 0.04, 0.45);
  // Poster + ceiling light.
  flat(ctx, posterMat('adv'), 14.4, 1.9, -3.4, 0.9, 1.35, Math.PI / 2);
  ceiling(ctx, 14.15, 27.6, -7.6, -1.15, 0xf1e8dc);
  cove(ctx, 14.25, 27.5, -7.5, -1.25, 0xffcf9a);
  ceilingLight(ctx, 21, -4.4, 2.6, 0.9, 0xffe2b8);
}

// ---------------------------------------------------------------------------------------------------------------
// Gamer den (x 2.25..13.85, z -7.6..-1.15): PC battlestation + PlayStation corner
// ---------------------------------------------------------------------------------------------------------------

export function buildGamer(ctx: Ctx): void {
  ctx.add(unitBox, lit(0x2d3040, 0.5), [11.6, 0.12, 6.5], [8.05, 0.06, -4.4]);
  const black = lit(0x14151a, 0.4);
  const deskMat = lit(0x1a1b22, 0.5);

  // RGB edge strips around the ceiling.
  ctx.add(unitBox, glow(0xff3dd0), [11.5, 0.05, 0.05], [8.05, HOME_H - 0.1, -7.55]);
  ctx.add(unitBox, glow(0x3dd8ff), [0.05, 0.05, 6.4], [2.35, HOME_H - 0.1, -4.4]);
  ctx.add(unitBox, glow(0xb57bff), [0.05, 0.05, 6.4], [13.75, HOME_H - 0.1, -4.4]);
  ceiling(ctx, 2.3, 13.85, -7.6, -1.15, 0x14151f, 0.6);
  panel(ctx, 0x262a52, 8.05, HOME_H / 2, -7.58, 11.5, HOME_H, 0); // back wall
  panel(ctx, 0x262a52, 2.3, HOME_H / 2, -4.4, 6.4, HOME_H, Math.PI / 2); // left wall
  panel(ctx, 0x262a52, 13.84, HOME_H / 2, -4.4, 6.4, HOME_H, -Math.PI / 2); // TV wall
  panel(ctx, 0x262a52, 4.15, HOME_H / 2, -1.16, 3.7, HOME_H, Math.PI); // partition, either side of the door
  panel(ctx, 0x262a52, 10.95, HOME_H / 2, -1.16, 5.8, HOME_H, Math.PI);
  ceilingLight(ctx, 8, -4.4, 3.0, 0.35, 0x8a6bff);
  ceilingLight(ctx, 6.4, -6.5, 2.0, 0.1, 0x3dd8ff);

  // Battlestation desk against the back wall, triple monitors, PC tower, keyboard, mouse + mat.
  furn(ctx, deskMat, 6.6, -7.1, 5.4, 0.95, 0.06, F + 0.74, false);
  ctx.solid(6.6, -7.1, 2.7, 0.48);
  for (const sx of [-2.5, 2.5]) furn(ctx, deskMat, 6.6 + sx, -7.1, 0.08, 0.85, 0.74, F);
  ctx.add(unitBox, glow(0xff3dd0), [5.4, 0.03, 0.03], [6.6, F + 0.73, -6.62]); // underglow strip
  const monitors: [number, number, number, ScreenKind][] = [
    [4.95, -7.25, 0.45, 'city'],
    [6.6, -7.38, 0, 'synth'],
    [8.25, -7.25, -0.45, 'mech'],
  ];
  for (const [mx, mz, ry, kind] of monitors) {
    const m = new THREE.Group();
    m.position.set(mx, F + 1.18, mz);
    m.rotation.y = ry;
    ctx.g.add(m);
    const bezel = new THREE.Mesh(unitBox, black);
    bezel.scale.set(1.2, 0.7, 0.04);
    m.add(bezel);
    const scr = new THREE.Mesh(unitPlane, screenMat(kind));
    scr.scale.set(1.14, 0.64, 1);
    scr.position.z = 0.022;
    m.add(scr);
    const stand = new THREE.Mesh(unitBox, black);
    stand.scale.set(0.08, 0.34, 0.06);
    stand.position.set(0, -0.5, -0.03);
    m.add(stand);
    const foot = new THREE.Mesh(unitBox, black);
    foot.scale.set(0.4, 0.02, 0.2);
    foot.position.set(0, -0.67, 0.05);
    m.add(foot);
  }
  // PC tower with RGB fans on its front.
  furn(ctx, black, 9.35, -7.1, 0.24, 0.5, 0.5, F + 0.8);
  for (const [i, col] of [0xff3dd0, 0x3dd8ff, 0xb57bff].entries()) disc(ctx, glow(col), 9.35, F + 0.95 + i * 0.14 - 0.0, -6.845, 0.055, 0.01).rotation.x = Math.PI / 2;
  // Keyboard, mouse pad, mouse, headset.
  furn(ctx, black, 6.6, -6.75, 0.95, 0.38, 0.015, F + 0.8);
  ctx.add(unitBox, glow(0x3dd8ff), [0.95, 0.012, 0.012], [6.6, F + 0.815, -6.57]);
  furn(ctx, lit(0x22232b, 0.5), 7.7, -6.85, 0.7, 0.55, 0.01, F + 0.8);
  furn(ctx, black, 7.7, -6.85, 0.1, 0.16, 0.035, F + 0.81);
  ctx.add(unitBox, glow(0xff3dd0), [0.1, 0.008, 0.01], [7.7, F + 0.845, -6.78]);
  furn(ctx, black, 5.1, -6.9, 0.2, 0.2, 0.3, F + 0.8);
  furn(ctx, lit(0x3a3d46, 0.5), 5.1, -6.9, 0.26, 0.05, 0.2, F + 1.0);
  // Speakers.
  for (const sx of [4.2, 8.7]) furn(ctx, black, sx, -7.4, 0.18, 0.2, 0.34, F + 0.8);
  // Gaming chair (racing style): seat, back, headrest, armrests, star base.
  const chairRed = lit(0xc0212d, 0.5);
  furn(ctx, black, 6.6, -5.9, 0.6, 0.6, 0.12, F + 0.5);
  const back = furn(ctx, black, 6.6, -5.55, 0.58, 0.14, 0.95, F + 0.58);
  back.rotation.x = 0.14;
  furn(ctx, chairRed, 6.6, -5.5, 0.18, 0.16, 0.9, F + 0.6).rotation.x = 0.14; // centre stripe
  furn(ctx, black, 6.6, -5.42, 0.32, 0.1, 0.2, F + 1.56);
  for (const sx of [-0.33, 0.33]) furn(ctx, black, 6.6 + sx, -5.95, 0.07, 0.3, 0.04, F + 0.72);
  disc(ctx, black, 6.6, F + 0.27, -5.9, 0.04, 0.45);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    furn(ctx, black, 6.6 + Math.cos(a) * 0.22, -5.9 + Math.sin(a) * 0.22, 0.34, 0.05, 0.04, F + 0.04).rotation.y = -a;
  }
  ctx.solid(6.6, -5.9, 0.35, 0.35);

  // PlayStation corner on the right wall: TV on a console unit, PS5 + glow, couch, coffee table, controller.
  const wallX = 13.7;
  furn(ctx, lit(0x2a2c35, 0.4), wallX - 0.2, -4.2, 0.42, 1.9, 0.4, F, true);
  ctx.add(unitBox, black, [0.07, 1.15, 2.0], [wallX + 0.05, 1.6, -4.2]);
  flat(ctx, screenMat('ps'), wallX + 0.0, 1.6, -4.2, 1.92, 1.08, -Math.PI / 2);
  // PS5: black core with two white plates, blue light strip.
  furn(ctx, black, wallX - 0.3, -3.6, 0.26, 0.07, 0.38, F + 0.45);
  for (const dz of [-0.05, 0.05]) furn(ctx, lit(0xf4f5f8, 0.6), wallX - 0.3, -3.6 + dz, 0.28, 0.025, 0.4, F + 0.44);
  ctx.add(unitBox, glow(0x3d8bff), [0.26, 0.012, 0.012], [wallX - 0.3, F + 0.86, -3.6]);
  furn(ctx, lit(0x1a1b22, 0.4), wallX - 0.3, -4.8, 0.2, 0.3, 0.05, F + 0.45); // spare console box
  const couch = lit(0x4c5578, 0.6);
  furn(ctx, couch, 10.3, -4.2, 1.0, 3.0, 0.45, F, true);
  furn(ctx, couch, 9.75, -4.2, 0.25, 3.0, 0.7, F + 0.45);
  for (const dz of [-1.4, 1.4]) furn(ctx, couch, 10.3, -4.2 + dz, 1.0, 0.22, 0.68, F + 0.1);
  for (const dz of [-0.9, 0.9]) furn(ctx, lit(0xff7a45, 0.5), 10.0, -4.2 + dz, 0.2, 0.5, 0.45, F + 0.5);
  furn(ctx, lit(0x2a2c35, 0.5), 12.0, -4.2, 0.85, 1.2, 0.4, F, true);
  furn(ctx, lit(0xf4f5f8, 0.6), 12.0, -4.0, 0.16, 0.1, 0.03, F + 0.42); // DualSense
  ctx.add(unitBox, glow(0x3d8bff), [0.03, 0.01, 0.1], [12.0, F + 0.445, -4.0]);
  disc(ctx, lit(0xc0212d, 0.6), 12.0, F + 0.52, -4.5, 0.045, 0.12); // can
  // Bean bag + shelf with games and a trophy.
  ctx.add(sphere, lit(0xff7a45, 0.5), [0.62, 0.42, 0.62], [3.9, F + 0.4, -2.8]);
  ctx.solid(3.9, -2.8, 0.6, 0.6);
  furn(ctx, lit(0x2a2c35, 0.4), 13.55, -6.5, 0.3, 1.9, 0.05, F + 1.5);
  furn(ctx, lit(0x2a2c35, 0.4), 13.55, -6.5, 0.3, 1.9, 0.05, F + 1.95);
  const caseCols = [0x3d8bff, 0xff4d6d, 0x5eead4, 0xffd36b, 0xb57bff, 0xff7a45, 0x2a8f86, 0xe8e2d4];
  for (let i = 0; i < 8; i++) furn(ctx, lit(caseCols[i], 0.6), 13.55, -7.3 + i * 0.22, 0.12, 0.1, 0.17, F + 1.55);
  for (let i = 0; i < 6; i++) furn(ctx, lit(caseCols[(i * 3) % 8], 0.6), 13.55, -7.2 + i * 0.22, 0.12, 0.1, 0.17, F + 2.0);
  disc(ctx, lit(0xe8b84b, 0.7), 13.5, F + 2.08, -5.5, 0.05, 0.14); // trophy
  // Neon sign on the left wall + posters above the desk.
  const [nc, ng] = canvas(256, 64);
  ng.textAlign = 'center';
  ng.textBaseline = 'middle';
  ng.font = '800 40px system-ui, -apple-system, "Segoe UI", sans-serif';
  ng.shadowColor = '#ff3dd0';
  ng.shadowBlur = 14;
  ng.fillStyle = '#ffd6f5';
  ng.fillText('TEAM 365', 128, 34);
  flat(ctx, new THREE.MeshBasicMaterial({ map: tex(nc), transparent: true }), 2.4, 2.5, -4.2, 2.4, 0.6, Math.PI / 2);
  flat(ctx, posterMat('synth'), 3.6, 2.5, -7.5, 0.85, 1.25);
  flat(ctx, posterMat('abstract'), 9.6, 2.5, -7.5, 0.85, 1.25);
}
