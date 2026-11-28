import * as THREE from 'three';
import type { Item } from '../content';
import { STREET_HALF, type Box, type BuiltBuilding } from './buildings';
import { ktm390Adv, skodaVrs, swift, yamahaFz25 } from './vehicles';

export const GARAGE_SETBACK = 14; // a little way in from the street (CodeFascia is much further)

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitPlane = new THREE.PlaneGeometry(1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Material that keeps interior surfaces readable at night (a lit workshop), without any real lights. */
const lit = (color: number, k = 0.3) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k });

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function signTexture(): THREE.CanvasTexture {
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
  g.font = `800 104px ${FONT}`;
  g.shadowColor = '#ff7a1a';
  g.shadowBlur = 24;
  g.fillStyle = '#ffd0a0';
  g.fillText('THE GARAGE', 512, 84);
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

function worldBox(cx: number, cz: number, rotY: number, lx: number, lz: number, hx: number, hz: number): Box {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const wx = cx + lx * c + lz * s;
  const wz = cz - lx * s + lz * c;
  const quarter = Math.abs(Math.sin(rotY)) > 0.5;
  const ax = quarter ? hz : hx;
  const az = quarter ? hx : hz;
  return { minX: wx - ax, maxX: wx + ax, minZ: wz - az, maxZ: wz + az };
}

/**
 * A walkable open-front garage set back from the street on a concrete apron:
 * roller shutters, workbench and tools, ceiling lights, 2 cars and 2 bikes inside.
 */
export function buildGarage(item: Item): BuiltBuilding {
  const W = 30;
  const D = 16;
  const H = 8;
  const sb = GARAGE_SETBACK;
  const left = item.side === 'left';
  const cx = (left ? -1 : 1) * (STREET_HALF + sb + D / 2);
  const cz = -item.at;
  const rotY = left ? Math.PI / 2 : -Math.PI / 2;

  const root = new THREE.Group();
  const g = new THREE.Group(); // canonical frame: front faces +z
  g.position.set(cx, 0, cz);
  g.rotation.y = rotY;
  root.add(g);
  const boxes: Box[] = [];

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], p: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(...s);
    m.position.set(...p);
    g.add(m);
    return m;
  };
  const solid = (lx: number, lz: number, hx: number, hz: number) => boxes.push(worldBox(cx, cz, rotY, lx, lz, hx, hz));

  const wallMat = lit(0x56627a, 0.35);
  const darkMat = lit(0x39404d, 0.4);
  const accent = new THREE.MeshBasicMaterial({ color: 0xff9a3d });

  // Structure: floor, back + side walls (collidable), roof, front beam, centre pillar.
  add(unitBox, lit(0x4a4a55, 0.3), [W, 0.12, D], [0, 0.06, 0]);
  add(unitBox, wallMat, [W, H, 0.6], [0, H / 2, -D / 2 + 0.3]);
  solid(0, -D / 2 + 0.3, W / 2, 0.3);
  for (const sx of [-1, 1]) {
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
    const s = add(cyl, new THREE.MeshLambertMaterial({ color: 0x9aa0ab }), [0.5, W / 2 - 1.5, 0.5], [sx * W * 0.25, H - 2.3, D / 2 - 0.6]);
    s.rotation.z = Math.PI / 2;
  }

  // Signage on the beam.
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true });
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
  for (let i = 0; i < 4; i++) {
    const t = add(cyl, lambertBlack(), [0.5, 0.22, 0.5], [-W / 2 + 1.8, 0.2 + i * 0.22, -D / 2 + 1.4]);
    t.rotation.x = 0;
  }
  solid(-W / 2 + 1.8, -D / 2 + 1.4, 0.6, 0.6);

  // Vehicles: cars in the left bay, bikes in the right, nose out toward the street.
  const park = (obj: THREE.Object3D, lx: number, lz: number, yaw: number, hx: number, hz: number) => {
    obj.position.set(lx, 0.12, lz);
    obj.rotation.y = yaw;
    g.add(obj);
    solid(lx, lz, hx, hz);
  };
  park(swift(), -10.8, 0.8, 0.08, 0.95, 1.9);
  park(skodaVrs(), -5.2, 0.4, -0.06, 1.0, 2.26);
  park(yamahaFz25(), 5.8, 1.4, 0.35, 0.45, 1.0);
  park(ktm390Adv(), 10.2, 1.0, -0.3, 0.5, 1.08);

  // Apron to the street, hazard-striped kerb and a roadside sign.
  add(unitBox, new THREE.MeshLambertMaterial({ color: 0x8a8296 }), [W + 4, 0.16, sb], [0, 0.08, D / 2 + sb / 2]);
  const haz = new THREE.MeshBasicMaterial({ map: hazardTexture() });
  const hazard = add(unitPlane, haz, [W + 4, 0.7, 1], [0, 0.18, D / 2 + sb - 0.4]);
  hazard.rotation.x = -Math.PI / 2;
  add(cyl, darkMat, [0.1, 4.4, 0.1], [-W / 2 - 1.5, 2.2, D / 2 + sb - 1.2]);
  add(unitPlane, signMat, [6, 6 * (160 / 1024), 1], [-W / 2 - 1.5, 4.3, D / 2 + sb - 1.1]);
  solid(-W / 2 - 1.5, D / 2 + sb - 1.2, 0.3, 0.3);

  return { group: root, item, boxes };
}

function lambertBlack(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: 0x15151a });
}
