import * as THREE from 'three';
import type { Box } from './buildings';

export const unitBox = new THREE.BoxGeometry(1, 1, 1);
export const unitPlane = new THREE.PlaneGeometry(1, 1);
export const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
export const sphere = new THREE.SphereGeometry(1, 12, 8);
export const FONT = 'Inter, "Inter Fallback", system-ui, -apple-system, "Segoe UI", sans-serif';
export const FLOOR = 0.12; // top of the floor slab
export const HOME_H = 4.4; // house ceiling height (taller than the garage)

const litCache = new Map<string, THREE.MeshLambertMaterial>();
/** Material that keeps interior surfaces readable at night (a lit room) without any real lights. */
export function lit(color: number, k = 0.3): THREE.MeshLambertMaterial {
  const key = `${color}:${k}`;
  let m = litCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k });
    litCache.set(key, m);
  }
  return m;
}

const basicCache = new Map<number, THREE.MeshBasicMaterial>();
export function glow(color: number): THREE.MeshBasicMaterial {
  let m = basicCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color });
    basicCache.set(color, m);
  }
  return m;
}

export function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Local (canonical) centre + half extents -> world AABB for a building rotated by a quarter turn. */
export function worldBox(cx: number, cz: number, rotY: number, lx: number, lz: number, hx: number, hz: number): Box {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const wx = cx + lx * c + lz * s;
  const wz = cz - lx * s + lz * c;
  const quarter = Math.abs(Math.sin(rotY)) > 0.5;
  const ax = quarter ? hz : hx;
  const az = quarter ? hx : hz;
  return { minX: wx - ax, maxX: wx + ax, minZ: wz - az, maxZ: wz + az };
}

/** Builder context: a canonical frame (front faces +z) placed in the world, plus collision collection. */
export interface Ctx {
  g: THREE.Group;
  boxes: Box[];
  cx: number;
  cz: number;
  rotY: number;
  add(geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], p: [number, number, number]): THREE.Mesh;
  /** Collision box from canonical centre (lx, lz) and half extents. */
  solid(lx: number, lz: number, hx: number, hz: number): void;
  /** World AABB for a canonical rectangle given by its x/z bounds. */
  area(x0: number, x1: number, z0: number, z1: number): Box;
}

export function createCtx(cx: number, cz: number, rotY: number): { root: THREE.Group; ctx: Ctx } {
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = rotY;
  root.add(g);
  const boxes: Box[] = [];
  const ctx: Ctx = {
    g,
    boxes,
    cx,
    cz,
    rotY,
    add(geo, mat, s, p) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(...s);
      m.position.set(...p);
      g.add(m);
      return m;
    },
    solid(lx, lz, hx, hz) {
      boxes.push(worldBox(cx, cz, rotY, lx, lz, hx, hz));
    },
    area(x0, x1, z0, z1) {
      return worldBox(cx, cz, rotY, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
    },
  };
  return { root, ctx };
}

/** A box with its bottom at `y0` (default: the floor), centred at (x, z), optionally collidable. */
export function furn(ctx: Ctx, mat: THREE.Material, x: number, z: number, w: number, d: number, h: number, y0 = FLOOR, solid = false): THREE.Mesh {
  if (solid) ctx.solid(x, z, w / 2, d / 2);
  return ctx.add(unitBox, mat, [w, h, d], [x, y0 + h / 2, z]);
}
