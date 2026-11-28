import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
const plane = new THREE.PlaneGeometry(1, 1);

const mats = new Map<string, THREE.Material>();
function lambert(color: number): THREE.MeshLambertMaterial {
  const key = `l${color}`;
  // A little self-illumination so the vehicles stay readable inside the garage at night.
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.45 }));
  return mats.get(key) as THREE.MeshLambertMaterial;
}
function basic(color: number): THREE.MeshBasicMaterial {
  const key = `b${color}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshBasicMaterial({ color }));
  return mats.get(key) as THREE.MeshBasicMaterial;
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], p: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(...s);
  m.position.set(...p);
  parent.add(m);
  return m;
}

/** A wheel: cylinder whose axis runs along x. */
function wheel(parent: THREE.Object3D, r: number, w: number, x: number, z: number): void {
  const m = part(parent, cyl, lambert(0x111114), [r, w, r], [x, r, z]);
  m.rotation.z = Math.PI / 2;
}

interface CarOpts {
  len: number;
  wid: number;
  bodyH: number;
  cabinH: number;
  cabinLen: number;
  cabinZ: number;
  color: number;
  spoiler?: boolean;
}

/** Low-poly car, nose toward +z. */
function car(o: CarOpts): THREE.Group {
  const g = new THREE.Group();
  const wr = 0.33;
  const bodyY = wr + o.bodyH / 2 - 0.05;
  part(g, box, lambert(o.color), [o.wid, o.bodyH, o.len], [0, bodyY, 0]);
  const cabinY = wr + o.bodyH + o.cabinH / 2 - 0.05;
  part(g, box, lambert(0x141a26), [o.wid * 0.86, o.cabinH, o.cabinLen], [0, cabinY, o.cabinZ]);
  part(g, box, lambert(o.color), [o.wid * 0.86, 0.08, o.cabinLen * 0.94], [0, cabinY + o.cabinH / 2 + 0.03, o.cabinZ]);
  for (const sx of [-1, 1]) {
    for (const fz of [-1, 1]) wheel(g, wr, 0.24, sx * (o.wid / 2 - 0.04), fz * o.len * 0.3);
    part(g, box, basic(0xfff1c0), [0.34, 0.14, 0.05], [sx * o.wid * 0.3, bodyY + 0.05, o.len / 2 + 0.01]);
    part(g, box, basic(0xd22a2a), [0.34, 0.12, 0.05], [sx * o.wid * 0.3, bodyY + 0.08, -o.len / 2 - 0.01]);
  }
  part(g, box, lambert(0x0c0c10), [o.wid * 0.5, 0.18, 0.05], [0, bodyY - 0.05, o.len / 2 + 0.01]);
  if (o.spoiler) part(g, box, lambert(o.color), [o.wid * 0.8, 0.06, 0.3], [0, cabinY + o.cabinH / 2 + 0.12, -o.len / 2 + 0.2]);
  return g;
}

/** 2010 Swift: short hatchback. */
export const swift = () => car({ len: 3.85, wid: 1.7, bodyH: 0.78, cabinH: 0.78, cabinLen: 2.15, cabinZ: -0.15, color: 0xc8392c });
/** A slanted strip between two side-profile points (used for pillars). */
function strut(parent: THREE.Object3D, mat: THREE.Material, a: [number, number], b: [number, number], x: number, thick: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = part(parent, box, mat, [thick, len, thick], [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
  m.rotation.x = Math.atan2(b[0] - a[0], b[1] - a[1]);
}

let wheelFace: THREE.MeshBasicMaterial | null = null;

/** Forged 10-spoke alloy face (5 Y-spokes, polished silver lip, dark hub cap), drawn as a transparent decal. */
function wheelFaceMaterial(): THREE.MeshBasicMaterial {
  if (wheelFace) return wheelFace;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cx = S / 2;
  const polar = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cx + Math.sin(a) * r];
  const silver = g.createLinearGradient(0, 0, S, S);
  silver.addColorStop(0, '#e9ebef');
  silver.addColorStop(0.5, '#b4b8c0');
  silver.addColorStop(1, '#8c9099');
  const stroke = (pts: [number, number][], width: number, style: string | CanvasGradient) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.lineWidth = width;
    g.strokeStyle = style;
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    g.stroke();
  };
  // Spokes: a thick arm from the hub that splits into two slimmer arms reaching the rim.
  for (const [widthMul, style] of [[1.22, '#4a4d55'], [1, silver]] as [number, string | CanvasGradient][]) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const split = polar(a, 130);
      stroke([polar(a, 50), split], 40 * widthMul, style);
      for (const d of [-0.34, 0.34]) stroke([split, polar(a + d, 222)], 23 * widthMul, style);
    }
  }
  // Rim lip.
  g.beginPath();
  g.arc(cx, cx, 238, 0, Math.PI * 2);
  g.arc(cx, cx, 214, 0, Math.PI * 2, true);
  g.fillStyle = silver;
  g.fill('evenodd');
  // Hub ring, centre cap and "V" mark.
  g.fillStyle = '#7d818a';
  g.beginPath();
  g.arc(cx, cx, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#15171b';
  g.beginPath();
  g.arc(cx, cx, 44, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#e4e6ea';
  g.lineWidth = 7;
  g.lineJoin = 'miter';
  g.beginPath();
  g.moveTo(cx - 19, cx - 11);
  g.lineTo(cx, cx + 13);
  g.lineTo(cx + 19, cx - 11);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  wheelFace = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, color: 0xc4c4c4 });
  return wheelFace;
}

/** Tyre + dark barrel + the silver alloy face. Outward face points away from the car centre. */
function alloy(parent: THREE.Object3D, x: number, z: number): void {
  const w = 0.22;
  const g = new THREE.Group();
  g.position.set(x, 0.335, z);
  g.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2;
  parent.add(g);
  part(g, cyl, lambert(0x101013), [0.335, w, 0.335], [0, 0, 0]);
  part(g, cyl, lambert(0x1a1b20), [0.232, w + 0.004, 0.232], [0, 0, 0]); // dark barrel: shows through the gaps
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.236, 40), wheelFaceMaterial());
  face.rotation.x = -Math.PI / 2;
  face.rotation.z = x > 0 ? Math.PI / 2 : -Math.PI / 2; // keeps the cap's "V" pointing down
  face.position.y = w / 2 + 0.006;
  g.add(face);
}

function textDecal(text: string, w: number, h: number, color: string): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${c.height * 0.8}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true });
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Rounded, smooth-shaded body from a side profile, with an optional per-vertex morph (plan taper, tumblehome). */
function body(pts: [number, number][], width: number, morph?: (v: THREE.Vector3) => void, bv = 0.05): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? shape.lineTo(-z, y) : shape.moveTo(-z, y)));
  shape.closePath();
  const depth = width - 2 * bv;
  let geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bv,
    bevelThickness: bv,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  if (morph) {
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      morph(v);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo = toCreasedNormals(geo, 0.6);
  return geo;
}

function badgeTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true });
}

/** Škoda winged-arrow roundel (green on black, chrome rim). */
function skodaBadge(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w) => {
    const c = w / 2;
    g.fillStyle = '#cfd3da';
    g.beginPath();
    g.arc(c, c, c - 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0c0f0c';
    g.beginPath();
    g.arc(c, c, c * 0.86, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3fa22a';
    g.lineWidth = w * 0.045;
    g.beginPath();
    g.arc(c, c, c * 0.74, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#3fa22a';
    // wings
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(c, c * 1.02);
      g.lineTo(c + sx * c * 0.62, c * 0.72);
      g.lineTo(c + sx * c * 0.5, c * 0.98);
      g.lineTo(c + sx * c * 0.3, c * 1.16);
      g.closePath();
      g.fill();
    }
    // arrow
    g.beginPath();
    g.moveTo(c, c * 0.3);
    g.lineTo(c + c * 0.17, c * 0.7);
    g.lineTo(c + c * 0.06, c * 0.7);
    g.lineTo(c + c * 0.06, c * 1.5);
    g.lineTo(c - c * 0.06, c * 1.5);
    g.lineTo(c - c * 0.06, c * 0.7);
    g.lineTo(c - c * 0.17, c * 0.7);
    g.closePath();
    g.fill();
  }, 256, 256);
}

/** vRS badge as on the real car: chrome trapezoid with a green "V", a red band, a dark band and a silver block. */
function vrsBadge(): THREE.MeshBasicMaterial {
  return badgeTexture((g) => {
    const k = 1.4;
    const ox = 14;
    const oy = 14;
    const poly = (pts: [number, number][], fill: string | CanvasGradient) => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(ox + x * k, oy + y * k) : g.moveTo(ox + x * k, oy + y * k)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    poly([[0, 0], [402, 0], [363, 145], [45, 145]], '#d2d5da'); // chrome outline
    poly([[12, 10], [130, 10], [143, 92], [156, 10], [262, 10], [236, 136], [52, 136]], '#3f8a6f'); // green with V notch
    poly([[264, 10], [332, 10], [306, 136], [238, 136]], '#b82a3c'); // red band
    poly([[334, 10], [352, 10], [326, 136], [308, 136]], '#35393b'); // dark band
    const silver = g.createLinearGradient(ox + 350 * k, oy, ox + 380 * k, oy + 140 * k);
    silver.addColorStop(0, '#eceef1');
    silver.addColorStop(1, '#c3c7cd');
    poly([[354, 10], [390, 10], [353, 136], [328, 136]], silver); // silver block
  }, 600, 234);
}

/** "ŠKODA" boot lettering in silver. */
function skodaLetters(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w, h) => {
    g.fillStyle = '#c9cdd6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${h * 0.85}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.fillText('Š K O D A', w / 2, h / 2 + 2);
  }, 1024, 128);
}

/** Raised fender lip around a wheel-arch opening (an arc band extruded outward from the body side). */
function archLip(parent: THREE.Object3D, mat: THREE.Material, sx: number, x: number, wz: number): void {
  const CY = 0.335;
  const ri = 0.4;
  const ro = 0.47;
  const a0 = Math.asin((0.26 - CY) / 0.405) - 0.05;
  const a1 = Math.PI - a0;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, ro, a0, a1, false);
  shape.absarc(0, 0, ri, a1, a0, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 14 });
  geo.rotateY(Math.PI / 2); // extrusion now runs along +x
  const lip = new THREE.Mesh(geo, mat);
  lip.position.set(x, CY, wz);
  if (sx < 0) lip.scale.x = -1;
  (mat as THREE.Material).side = THREE.DoubleSide;
  parent.add(lip);
}

function wheelArch(cz: number): [number, number][] {
  const R = 0.405;
  const CY = 0.335;
  const a0 = Math.asin((0.26 - CY) / R);
  const pts: [number, number][] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((Math.PI - 2 * a0) * i) / n;
    pts.push([cz + R * Math.cos(t), CY + R * Math.sin(t)]);
  }
  return pts; // front -> rear
}

/**
 * Skoda Octavia vRS Mk1 (2005), modelled on the real car: red, rounded liftback body with cut wheel arches,
 * narrowing nose/tail and tapered greenhouse, big rear wing, black rear bumper strip with the
 * "NOT YOUR USUAL SKODA" decal, silver alloys, blue-white headlights, fully black glass, vRS badge on the grille and Škoda/vRS badges on the boot.
 * (Number plate left blank on purpose.)
 */
export function skodaVrs(): THREE.Group {
  const g = new THREE.Group();
  const W = 1.73;
  const red = lambert(0xc8191c);
  const black = lambert(0x0f0f12);
  const glass = basic(0x000000); // all glass pure black
  const chrome = lambert(0xb9bcc6);

  // Lower body.
  const lower: [number, number][] = [
    [-2.2, 0.26], [-2.27, 0.4], [-2.285, 0.62], [-2.25, 0.86], [-2.16, 0.97], [-1.9, 1.0],
    [0.9, 1.0], [1.5, 0.96], [1.95, 0.86], [2.17, 0.77], [2.27, 0.66], [2.29, 0.5], [2.27, 0.34], [2.2, 0.26],
    ...wheelArch(1.4),
    ...wheelArch(-1.11),
  ];
  const taper = (z: number) => (z > 1.6 ? 1 - 0.1 * smooth((z - 1.6) / 0.75) : z < -1.6 ? 1 - 0.08 * smooth((-z - 1.6) / 0.75) : 1);
  g.add(new THREE.Mesh(body(lower, W, (v) => { v.x *= taper(v.z); }), red));

  // Black wheel wells so the arch cut-outs read as depth.
  for (const wz of [1.4, -1.11]) {
    const well = part(g, cyl, black, [0.41, W - 0.2, 0.41], [0, 0.335, wz]);
    well.rotation.z = Math.PI / 2;
  }

  // Greenhouse (tumblehome: narrower toward the roof) + red roof panel.
  const house: [number, number][] = [[0.98, 1.0], [0.2, 1.4], [-0.3, 1.43], [-0.9, 1.42], [-1.35, 1.34], [-1.85, 1.0]];
  g.add(new THREE.Mesh(body(house, W * 0.87, (v) => { v.x *= 1 - 0.12 * smooth((v.y - 1.0) / 0.45); }), glass));
  g.add(new THREE.Mesh(body(
    [[0.22, 1.45], [-0.3, 1.48], [-0.9, 1.47], [-1.36, 1.39], [-1.36, 1.32], [-0.9, 1.4], [-0.3, 1.41], [0.22, 1.38]],
    W * 0.8,
    undefined,
    0.012,
  ), red)); // red roof panel (covers the glass top)
  for (const sx of [-1, 1]) {
    strut(g, red, [0.98, 1.0], [0.2, 1.4], sx * W * 0.4, 0.07); // A pillar
    strut(g, red, [-1.35, 1.34], [-1.85, 1.0], sx * W * 0.39, 0.1); // C pillar
    part(g, box, black, [0.05, 0.4, 0.08], [sx * W * 0.4, 1.2, -0.3]); // B pillar
    part(g, box, red, [0.14, 0.1, 0.18], [sx * (W / 2 + 0.07), 1.03, 0.8]); // mirror
    // door shut-lines and handles
    for (const lz of [0.72, -0.38, -1.3]) part(g, box, black, [0.012, 0.62, 0.014], [sx * (W / 2 + 0.002), 0.66, lz]);
    for (const hz of [0.15, -0.85]) part(g, box, chrome, [0.02, 0.035, 0.16], [sx * (W / 2 + 0.004), 0.9, hz]);
    part(g, box, red, [0.05, 0.1, 2.0], [sx * (W / 2 - 0.005), 0.34, 0.14]); // side skirt
  }

  // Wheels.
  for (const sx of [-1, 1]) {
    for (const wz of [1.4, -1.11]) {
      alloy(g, sx * (W / 2 - 0.05), wz);
      archLip(g, red, sx, sx * (W / 2 - 0.012), wz); // arch lip in body colour
    }
  }

  // Front: blue-white lamps sitting flush in the bonnet corners (tilted to the nose surface), grille, intake, splitter.
  for (const sx of [-1, 1]) {
    const lens = part(g, box, basic(0xd8efff), [0.27, 0.1, 0.012], [sx * 0.5, 0.75, 2.259]);
    lens.rotation.x = -0.735;
    const indicator = part(g, box, basic(0xffb020), [0.085, 0.1, 0.012], [sx * 0.662, 0.75, 2.259]);
    indicator.rotation.x = -0.735;
    part(g, box, black, [0.2, 0.12, 0.04], [sx * 0.62, 0.38, 2.31]); // fog / side intake
  }
  part(g, box, black, [0.64, 0.17, 0.05], [0, 0.65, 2.335]);
  part(g, box, black, [0.98, 0.17, 0.05], [0, 0.4, 2.345]);
  part(g, box, black, [1.5, 0.04, 0.22], [0, 0.26, 2.24]);
  // vRS badge on the centre grille, a little left of centre (no Škoda roundel on the front).
  const fv = new THREE.Mesh(plane, vrsBadge());
  fv.scale.set(0.2, 0.078, 1);
  fv.position.set(-0.13, 0.65, 2.363);
  g.add(fv);

  // Rear: lamps, black bumper strip, decal, plate, badges, exhaust.
  for (const sx of [-1, 1]) {
    part(g, box, basic(0xb81c1c), [0.36, 0.2, 0.012], [sx * 0.55, 0.8, -2.312]);
    part(g, box, basic(0xf0f0f4), [0.1, 0.08, 0.013], [sx * 0.44, 0.76, -2.313]);
  }
  part(g, box, black, [W * 0.92, 0.1, 0.04], [0, 0.55, -2.345]);
  const decal = new THREE.Mesh(plane, textDecal('NOT YOUR USUAL SKODA', 1.25, 0.09, '#d6d6dc'));
  decal.scale.set(1.25, 0.09, 1);
  decal.rotation.y = Math.PI;
  decal.position.set(0, 0.43, -2.338);
  g.add(decal);
  part(g, box, lambert(0xe9e9ee), [0.5, 0.11, 0.012], [0, 0.76, -2.34]); // blank plate
  const rb = new THREE.Mesh(plane, skodaBadge());
  rb.scale.set(0.13, 0.13, 1);
  rb.rotation.y = Math.PI;
  rb.position.set(0, 0.935, -2.29);
  g.add(rb);
  const rl = new THREE.Mesh(plane, skodaLetters());
  rl.scale.set(0.34, 0.043, 1);
  rl.rotation.y = Math.PI;
  rl.position.set(0, 0.86, -2.31);
  g.add(rl);
  const rv = new THREE.Mesh(plane, vrsBadge());
  rv.scale.set(0.17, 0.066, 1);
  rv.rotation.y = Math.PI;
  rv.position.set(-0.5, 0.945, -2.285);
  g.add(rv);
  // Akrapovič-style dual-tip exhaust on the left (as seen from behind), in a small dark cut-out.
  part(g, box, black, [0.5, 0.11, 0.012], [0.52, 0.31, -2.322]);
  for (const tx of [0.4, 0.64]) {
    const tip = part(g, cyl, chrome, [0.046, 0.2, 0.046], [tx, 0.3, -2.335]);
    tip.rotation.x = Math.PI / 2;
    const bore = part(g, cyl, black, [0.032, 0.012, 0.032], [tx, 0.3, -2.436]);
    bore.rotation.x = Math.PI / 2;
    const band = part(g, cyl, lambert(0x6e727c), [0.05, 0.03, 0.05], [tx, 0.3, -2.4]);
    band.rotation.x = Math.PI / 2;
  }

  // Rear wing: plank, end plates, risers.
  part(g, box, red, [1.55, 0.05, 0.3], [0, 1.2, -2.05]);
  for (const sx of [-1, 1]) {
    part(g, box, red, [0.04, 0.2, 0.3], [sx * 0.78, 1.12, -2.05]);
    part(g, box, red, [0.05, 0.16, 0.12], [sx * 0.4, 1.08, -2.04]);
  }
  return g;
}

interface BikeOpts {
  color: number;
  accent: number;
  wheelR: number;
  wheelbase: number;
  seatH: number;
  screen?: boolean;
}

/** Low-poly motorcycle, nose toward +z, leaning slightly on its side stand. */
function bike(o: BikeOpts): THREE.Group {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const { wheelR: r, wheelbase: wb, seatH: sh } = o;
  wheel(inner, r, 0.16, 0, wb / 2);
  wheel(inner, r, 0.2, 0, -wb / 2);
  part(inner, box, lambert(0x2b2d33), [0.3, 0.4, wb * 0.5], [0, r + 0.28, -0.05]); // engine / frame
  part(inner, box, lambert(o.color), [0.36, 0.3, 0.62], [0, sh - 0.02, wb * 0.12]); // tank
  part(inner, box, lambert(0x141418), [0.3, 0.12, 0.7], [0, sh + 0.12, -wb * 0.15]); // seat
  part(inner, box, lambert(o.color), [0.28, 0.2, 0.45], [0, sh + 0.16, -wb * 0.36]); // tail
  const fork = part(inner, box, lambert(0xb9bcc6), [0.07, r * 2.2, 0.07], [0, r + 0.5, wb / 2 - 0.05]);
  fork.rotation.x = 0.3;
  part(inner, box, lambert(0x1a1a1f), [0.72, 0.05, 0.05], [0, sh + 0.45, wb / 2 - 0.22]); // handlebar
  part(inner, box, basic(0xfff1c0), [0.22, 0.2, 0.1], [0, sh + 0.33, wb / 2 + 0.04]); // headlight
  part(inner, box, lambert(o.accent), [0.4, 0.1, 0.5], [0, r + 0.1, wb / 2 - 0.05]); // front mudguard
  const pipe = part(inner, cyl, lambert(0xa9adb8), [0.06, 0.8, 0.06], [0.2, r + 0.22, -wb * 0.25]);
  pipe.rotation.x = Math.PI / 2;
  if (o.screen) {
    const s = part(inner, box, lambert(0x2a3a4a), [0.4, 0.45, 0.04], [0, sh + 0.7, wb / 2 - 0.05]);
    s.rotation.x = -0.35;
    part(inner, box, lambert(o.color), [0.5, 0.3, 0.35], [0, sh + 0.28, wb / 2 - 0.1]); // fairing
  }
  inner.rotation.z = 0.1;
  return g;
}

/** Yamaha FZ25: naked streetfighter. */
export const yamahaFz25 = () => bike({ color: 0x1b5fc2, accent: 0x111111, wheelR: 0.32, wheelbase: 1.36, seatH: 0.78 });
/** KTM 390 Adventure (2023): taller adventure tourer with screen, orange. */
export const ktm390Adv = () => bike({ color: 0xff6a13, accent: 0x1a1a1f, wheelR: 0.4, wheelbase: 1.43, seatH: 0.9, screen: true });
