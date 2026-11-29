import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Extrude a side profile (x = model z, y = height) across the car's width, centred on x = 0. */
export function profile(pts: [number, number][], width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function paint(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/**
 * One merged car body (forward = -z) with vertex colours: white paint (tinted per instance) and dark glass, so a whole
 * kerb of parked cars is a single instanced draw call.
 */
export function carBodyGeometry(sedan: boolean): THREE.BufferGeometry {
  const L = sedan ? 4.3 : 3.7;
  const zf = -L / 2;
  const zr = L / 2;
  const base = zf + 1.15;
  const top = zf + 1.95;
  const roofEnd = sedan ? zr - 1.35 : zr - 0.65;
  const rearBase = sedan ? zr - 0.75 : zr - 0.1;
  const lower: [number, number][] = [[zf, 0.3], [zf, 0.6], [zf + 0.25, 0.76], [base, 0.84], [rearBase, 0.84], [zr - 0.05, sedan ? 0.8 : 0.78], [zr, 0.6], [zr, 0.3]];
  const cabin: [number, number][] = [[base, 0.84], [top, 1.4], [roofEnd, 1.4], [rearBase, 0.84]];
  const roof = new THREE.BoxGeometry(1.62, 0.07, roofEnd - top + 0.1);
  roof.translate(0, 1.43, (top + roofEnd) / 2);
  return mergeGeometries([paint(profile(lower, 1.7), 0xffffff), paint(profile(cabin, 1.58), 0x1b2433), paint(roof, 0xffffff)])!;
}
