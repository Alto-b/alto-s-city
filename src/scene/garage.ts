import * as THREE from 'three';
import { cyl, FONT, lit, tex, unitBox, unitPlane, type Ctx } from './ctx';
import { ktm390Adv, skodaVrs, swift, yamahaFz25 } from './vehicles';

export const GARAGE_SETBACK = 14; // a little way in from the street (CodeFascia is much further)

function signTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0e1a';
  g.beginPath();
  g.roundRect(6, 6, 1012, 148, 28);
  g.fill();
  g.strokeStyle = '#ff9a3d';
  g.lineWidth = 6;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 104;
  g.font = `800 ${size}px ${FONT}`;
  while (g.measureText(text).width > 940 && size > 40) {
    size -= 4;
    g.font = `800 ${size}px ${FONT}`;
  }
  g.shadowColor = '#ff7a1a';
  g.shadowBlur = 24;
  g.fillStyle = '#ffd0a0';
  g.fillText(text, 512, 84);
  return tex(c);
}

function pegboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a323f';
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#3a4455';
  for (let x = 12; x < 1024; x += 24) for (let y = 12; y < 256; y += 24) g.fillRect(x, y, 4, 4);
  g.strokeStyle = '#ff9a3d';
  g.lineWidth = 7;
  g.lineCap = 'round';
  // tools: open-end spanners, hammers, screwdrivers
  for (let i = 0; i < 9; i++) {
    const x = 70 + i * 105;
    const kind = i % 3;
    g.beginPath();
    if (kind === 0) {
      g.moveTo(x, 80);
      g.lineTo(x, 200);
      g.stroke();
      g.beginPath();
      g.arc(x, 58, 24, Math.PI * 0.8, Math.PI * 2.2 - Math.PI * 0.0);
      g.stroke();
    } else if (kind === 1) {
      g.moveTo(x, 70);
      g.lineTo(x, 210);
      g.stroke();
      g.lineWidth = 16;
      g.beginPath();
      g.moveTo(x - 26, 52);
      g.lineTo(x + 26, 52);
      g.stroke();
      g.lineWidth = 7;
    } else {
      g.moveTo(x, 40);
      g.lineTo(x, 220);
      g.stroke();
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(x, 130);
      g.lineTo(x, 210);
      g.stroke();
      g.lineWidth = 7;
    }
  }
  // a couple of wheel outlines
  g.strokeStyle = '#7ee8d0';
  for (const x of [250, 760]) {
    g.beginPath();
    g.arc(x, 190, 36, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(x, 190, 12, 0, Math.PI * 2);
    g.stroke();
  }
  return tex(c);
}

function hazardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2c230';
  g.fillRect(0, 0, 1024, 64);
  g.fillStyle = '#16161b';
  for (let x = -64; x < 1088; x += 64) {
    g.beginPath();
    g.moveTo(x, 64);
    g.lineTo(x + 32, 64);
    g.lineTo(x + 64, 0);
    g.lineTo(x + 32, 0);
    g.closePath();
    g.fill();
  }
  return tex(c);
}

export interface GarageOpts {
  /** x offset of the garage centre in the shared canonical frame. */
  ox: number;
  signText: string;
  /** Build the garage's right (+x) wall? The home builds the shared wall itself. */
  rightWall: boolean;
}

export const GARAGE_W = 30;
export const GARAGE_D = 16;
export const GARAGE_H = 8;

/**
 * A walkable open-front garage: roller shutters, workbench and tools, ceiling lights, 2 cars and 2 bikes inside.
 * Built into `ctx` (canonical frame, front faces +z) centred at x = ox.
 */
export function addGarage(ctx: Ctx, o: GarageOpts): void {
  const W = GARAGE_W;
  const D = GARAGE_D;
  const H = GARAGE_H;
  const { ox } = o;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], p: [number, number, number]) => ctx.add(geo, mat, s, [p[0] + ox, p[1], p[2]]);
  const solid = (lx: number, lz: number, hx: number, hz: number) => ctx.solid(lx + ox, lz, hx, hz);

  const wallMat = lit(0x56627a, 0.35);
  const darkMat = lit(0x39404d, 0.4);
  const accent = new THREE.MeshBasicMaterial({ color: 0xff9a3d });

  // Structure: floor, back + side walls (collidable), roof, front beam, centre pillar.
  add(unitBox, lit(0x4a4a55, 0.3), [W, 0.12, D], [0, 0.06, 0]);
  add(unitBox, wallMat, [W, H, 0.6], [0, H / 2, -D / 2 + 0.3]);
  solid(0, -D / 2 + 0.3, W / 2, 0.3);
  const sides = o.rightWall ? [-1, 1] : [-1];
  for (const sx of sides) {
    add(unitBox, wallMat, [0.6, H, D], [sx * (W / 2 - 0.3), H / 2, 0]);
    solid(sx * (W / 2 - 0.3), 0, 0.3, D / 2);
  }
  add(unitBox, darkMat, [W + 2, 0.7, D + 3], [0, H + 0.35, 1.5]);
  add(unitBox, darkMat, [W, 1.8, 0.8], [0, H - 0.9, D / 2 - 0.4]);
  add(unitBox, darkMat, [0.6, H, 0.6], [0, H / 2, D / 2 - 0.3]);
  solid(0, D / 2 - 0.3, 0.3, 0.3);
  add(unitBox, accent, [W, 0.12, 0.12], [0, H - 1.85, D / 2 + 0.02]); // glowing trim under the beam

  // Rolled-up shutters over each bay.
  for (const sx of [-1, 1]) {
    const sh = add(cyl, new THREE.MeshLambertMaterial({ color: 0x9aa0ab }), [0.5, W / 2 - 1.5, 0.5], [sx * W * 0.25, H - 2.3, D / 2 - 0.6]);
    sh.rotation.z = Math.PI / 2;
  }

  // Signage on the beam.
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture(o.signText), transparent: true });
  add(unitPlane, signMat, [14, 14 * (160 / 1024), 1], [0, H - 0.9, D / 2 + 0.03]);

  // Ceiling light strips (always-on emissive).
  const tube = new THREE.MeshBasicMaterial({ color: 0xfff3c8 });
  for (const lx of [-8, 8]) for (const lz of [-3, 3]) add(unitBox, tube, [7, 0.1, 0.4], [lx, H - 0.08, lz]);

  // Tool wall, workbench, drums, tyres.
  add(unitPlane, new THREE.MeshBasicMaterial({ map: pegboardTexture() }), [W - 6, (W - 6) / 4, 1], [0, 3.6, -D / 2 + 0.62]);
  const bench = new THREE.MeshLambertMaterial({ color: 0x6b4a2a });
  add(unitBox, bench, [7, 0.18, 1.5], [0, 1.0, -D / 2 + 1.5]);
  for (const sx of [-3.2, 3.2]) add(unitBox, darkMat, [0.2, 1.0, 1.3], [sx, 0.5, -D / 2 + 1.5]);
  solid(0, -D / 2 + 1.5, 3.6, 0.8);
  add(unitBox, new THREE.MeshLambertMaterial({ color: 0xc0392b }), [1.2, 0.5, 0.6], [1.5, 1.34, -D / 2 + 1.5]); // toolbox
  for (const [i, c] of [0xc0392b, 0x2e6fbf].entries()) add(cyl, new THREE.MeshLambertMaterial({ color: c }), [0.42, 1.0, 0.42], [W / 2 - 1.6, 0.5, -D / 2 + 1.2 + i * 1.0]);
  solid(W / 2 - 1.6, -D / 2 + 1.7, 0.5, 1.0);
  const tyreMat = new THREE.MeshLambertMaterial({ color: 0x15151a });
  for (let i = 0; i < 4; i++) add(cyl, tyreMat, [0.5, 0.22, 0.5], [-W / 2 + 1.8, 0.2 + i * 0.22, -D / 2 + 1.4]);
  solid(-W / 2 + 1.8, -D / 2 + 1.4, 0.6, 0.6);

  // Vehicles: cars in the left bay, bikes in the right, nose out toward the street.
  const park = (obj: THREE.Object3D, lx: number, lz: number, yaw: number, hx: number, hz: number) => {
    obj.position.set(lx + ox, 0.12, lz);
    obj.rotation.y = yaw;
    ctx.g.add(obj);
    solid(lx, lz, hx, hz);
  };
  park(swift(), -10.8, 0.8, 0.08, 0.95, 1.9);
  park(skodaVrs(), -5.2, 0.4, -0.06, 1.0, 2.26);
  park(yamahaFz25(), 5.8, 1.4, 0.35, 0.45, 1.0);
  park(ktm390Adv(), 10.2, 1.0, -0.3, 0.5, 1.08);
}

/** Roadside "MODIFIKASI CARTEL" sign on a post, to be placed by the caller (returns the mesh + material). */
export function garageSignMaterial(text: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map: signTexture(text), transparent: true });
}

/** Hazard-striped kerb texture material. */
export function hazardMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map: hazardTexture() });
}
