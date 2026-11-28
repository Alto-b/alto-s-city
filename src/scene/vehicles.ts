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


/** A slanted strip between two side-profile points (used for pillars). */
function strut(parent: THREE.Object3D, mat: THREE.Material, a: [number, number], b: [number, number], x: number, thick: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = part(parent, box, mat, [thick, len, thick], [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
  m.rotation.x = Math.atan2(b[0] - a[0], b[1] - a[1]);
}

type WheelKind = 'y5' | 'twin5';
const wheelFaces = new Map<WheelKind, THREE.MeshBasicMaterial>();

/** Forged 10-spoke alloy face (5 Y-spokes, polished silver lip, dark hub cap), drawn as a transparent decal. */
function wheelFaceMaterial(kind: WheelKind): THREE.MeshBasicMaterial {
  const cached = wheelFaces.get(kind);
  if (cached) return cached;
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
      if (kind === 'y5') {
        const split = polar(a, 130);
        stroke([polar(a, 50), split], 40 * widthMul, style);
        for (const d of [-0.34, 0.34]) stroke([split, polar(a + d, 222)], 23 * widthMul, style);
      } else {
        // twin spokes: a close pair fanning out from the hub to the rim
        for (const d of [-1, 1]) stroke([polar(a + d * 0.07, 58), polar(a + d * 0.2, 224)], 30 * widthMul, style);
      }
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
  if (kind === 'y5') {
    g.strokeStyle = '#e4e6ea';
    g.lineWidth = 7;
    g.lineJoin = 'miter';
    g.beginPath();
    g.moveTo(cx - 19, cx - 11);
    g.lineTo(cx, cx + 13);
    g.lineTo(cx + 19, cx - 11);
    g.stroke();
  } else {
    g.fillStyle = '#c9ccd3'; // plain centre cap with five lug nuts
    g.beginPath();
    g.arc(cx, cx, 30, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, color: 0xc4c4c4 });
  wheelFaces.set(kind, mat);
  return mat;
}

interface WheelOpts {
  /** Tyre radius (also the wheel-centre height). */
  r?: number;
  width?: number;
  kind?: WheelKind;
}

/** Tyre + dark barrel + the silver alloy face. Outward face points away from the car centre. */
function alloy(parent: THREE.Object3D, x: number, z: number, o: WheelOpts = {}): void {
  const r = o.r ?? 0.335;
  const w = o.width ?? 0.22;
  const rim = r * 0.7;
  const g = new THREE.Group();
  g.position.set(x, r, z);
  g.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2;
  parent.add(g);
  part(g, cyl, lambert(0x101013), [r, w, r], [0, 0, 0]);
  part(g, cyl, lambert(0x1a1b20), [rim * 0.985, w + 0.004, rim * 0.985], [0, 0, 0]); // dark barrel: shows through the gaps
  const face = new THREE.Mesh(new THREE.CircleGeometry(rim * 1.005, 40), wheelFaceMaterial(o.kind ?? 'y5'));
  face.rotation.x = -Math.PI / 2;
  face.rotation.z = x > 0 ? Math.PI / 2 : -Math.PI / 2; // keeps the cap's mark upright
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
function archLip(parent: THREE.Object3D, mat: THREE.Material, sx: number, x: number, wz: number, CY = 0.335, ri = 0.4, ro = 0.47, yb = 0.26): void {
  const a0 = Math.asin((yb - CY) / (ri + 0.005)) - 0.05;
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

function wheelArch(cz: number, R = 0.405, CY = 0.335, yb = 0.26): [number, number][] {
  const a0 = Math.asin((yb - CY) / R);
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
  // Real size: 4507 x 1731 x 1431 mm, wheelbase 2512, ground clearance 134. The model is built a little long/tall and
  // scaled down; axle positions are pre-divided so the wheelbase lands exactly on 2.512 after scaling.
  const SZ = 0.957;
  const SY = 0.959;
  const FA = 1.4 / SZ;
  const RA = -1.11 / SZ;
  const W = 1.73;
  const red = lambert(0xc8191c);
  const black = lambert(0x0f0f12);
  const glass = basic(0x000000); // all glass pure black
  const chrome = lambert(0xb9bcc6);

  // Lower body.
  const lower: [number, number][] = [
    [-2.2, 0.19], [-2.27, 0.4], [-2.285, 0.62], [-2.25, 0.86], [-2.16, 0.97], [-1.9, 1.0],
    [0.9, 1.0], [1.5, 0.96], [1.95, 0.86], [2.17, 0.77], [2.27, 0.66], [2.29, 0.5], [2.27, 0.34], [2.2, 0.19],
    ...wheelArch(FA, 0.405, 0.335, 0.19),
    ...wheelArch(RA, 0.405, 0.335, 0.19),
  ];
  const taper = (z: number) => (z > 1.6 ? 1 - 0.1 * smooth((z - 1.6) / 0.75) : z < -1.6 ? 1 - 0.08 * smooth((-z - 1.6) / 0.75) : 1);
  g.add(new THREE.Mesh(body(lower, W, (v) => { v.x *= taper(v.z); }), red));

  // Black wheel wells so the arch cut-outs read as depth.
  for (const wz of [FA, RA]) {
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
    for (const wz of [FA, RA]) {
      alloy(g, sx * (W / 2 - 0.05), wz);
      archLip(g, red, sx, sx * (W / 2 - 0.012), wz, 0.335, 0.4, 0.47, 0.19); // arch lip in body colour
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
  g.scale.set(1, SY, SZ);
  return g;
}

/** Suzuki "S": bold, angular, italic S built from a top bar, a diagonal spine and a bottom bar (chrome). */
function suzukiS(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w) => {
    const k = w / 100;
    const polys: [number, number][][] = [
      [[24, 8], [94, 8], [80, 28], [10, 28]], // top bar
      [[10, 28], [44, 28], [94, 70], [60, 70]], // spine
      [[80, 90], [10, 90], [24, 70], [94, 70]], // bottom bar
    ];
    const draw = (fill: string | CanvasGradient, grow: number) => {
      g.fillStyle = fill;
      g.strokeStyle = fill;
      g.lineJoin = 'miter';
      g.lineWidth = grow * k;
      for (const poly of polys) {
        g.beginPath();
        poly.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)));
        g.closePath();
        g.fill();
        if (grow) g.stroke();
      }
    };
    draw('#33363d', 5); // dark edge so it reads on white and black
    const chrome = g.createLinearGradient(0, 0, w, w);
    chrome.addColorStop(0, '#fbfcfd');
    chrome.addColorStop(0.5, '#b6bbc3');
    chrome.addColorStop(1, '#e6e9ed');
    draw(chrome, 0);
  }, 256, 256);
}

/** Boxy corner headlamp for the Swift: squared outline, chrome interior with rectangular reflector windows, amber indicator. */
function headlampDecal(): THREE.MeshBasicMaterial {
  return badgeTexture((g) => {
    const lamp = () => {
      g.beginPath();
      g.moveTo(18, 34);
      g.lineTo(58, 16);
      g.lineTo(226, 16);
      g.lineTo(242, 38);
      g.lineTo(242, 402);
      g.lineTo(226, 424);
      g.lineTo(34, 424);
      g.lineTo(18, 406);
      g.closePath();
    };
    lamp();
    const body = g.createLinearGradient(0, 0, 256, 448);
    body.addColorStop(0, '#eef2f6');
    body.addColorStop(0.5, '#b2bac5');
    body.addColorStop(1, '#dde2e9');
    g.fillStyle = body;
    g.fill();
    g.save();
    lamp();
    g.clip();
    const window_ = (x: number, y: number, w: number, h: number, ribs: boolean) => {
      g.fillStyle = '#7e8794';
      g.beginPath();
      g.roundRect(x, y, w, h, 10);
      g.fill();
      const inner = g.createLinearGradient(x, y, x + w, y + h);
      inner.addColorStop(0, '#f4f7fa');
      inner.addColorStop(1, '#9aa3b0');
      g.fillStyle = inner;
      g.beginPath();
      g.roundRect(x + 8, y + 8, w - 16, h - 16, 6);
      g.fill();
      if (ribs) {
        g.strokeStyle = 'rgba(70,78,90,0.4)';
        g.lineWidth = 3;
        for (let yy = y + 22; yy < y + h - 10; yy += 18) {
          g.beginPath();
          g.moveTo(x + 8, yy);
          g.lineTo(x + w - 8, yy);
          g.stroke();
        }
      }
      // rectangular bulb core
      g.fillStyle = '#c9e2ff';
      g.fillRect(x + w / 2 - 22, y + h / 2 - 16, 44, 32);
      g.fillStyle = '#ffffff';
      g.fillRect(x + w / 2 - 12, y + h / 2 - 8, 24, 16);
    };
    window_(36, 40, 184, 118, false); // upper projector window
    window_(36, 176, 184, 170, true); // lower reflector window
    // amber indicator block, lower outer corner
    const amber = g.createLinearGradient(0, 360, 0, 410);
    amber.addColorStop(0, '#ffd45a');
    amber.addColorStop(1, '#ff9a00');
    g.fillStyle = amber;
    g.beginPath();
    g.roundRect(140, 362, 84, 44, 8);
    g.fill();
    // glass highlight
    const glare = g.createLinearGradient(20, 20, 200, 300);
    glare.addColorStop(0, 'rgba(255,255,255,0.5)');
    glare.addColorStop(0.35, 'rgba(255,255,255,0)');
    g.fillStyle = glare;
    g.fillRect(0, 0, 256, 448);
    g.restore();
    lamp();
    g.lineWidth = 9;
    g.strokeStyle = '#2b2f36'; // dark bezel
    g.lineJoin = 'round';
    g.stroke();
  }, 256, 448);
}

/** Tall tail-lamp: amber indicator on top, red brake section, white reverse lens at the bottom. */
function tailLampDecal(): THREE.MeshBasicMaterial {
  return badgeTexture((g) => {
    const lamp = () => {
      g.beginPath();
      g.moveTo(20, 34);
      g.bezierCurveTo(20, 12, 40, 6, 70, 6);
      g.lineTo(150, 6);
      g.bezierCurveTo(182, 6, 194, 32, 186, 72);
      g.lineTo(162, 330);
      g.bezierCurveTo(158, 362, 140, 378, 110, 378);
      g.lineTo(50, 378);
      g.bezierCurveTo(28, 378, 18, 360, 18, 332);
      g.closePath();
    };
    lamp();
    const red = g.createLinearGradient(0, 0, 0, 384);
    red.addColorStop(0, '#d9302f');
    red.addColorStop(1, '#8e1414');
    g.fillStyle = red;
    g.fill();
    g.save();
    lamp();
    g.clip();
    g.fillStyle = '#ff9d1a';
    g.fillRect(0, 0, 200, 96);
    g.fillStyle = '#f3f3f6';
    g.fillRect(0, 292, 200, 100);
    g.strokeStyle = 'rgba(40,0,0,0.35)';
    g.lineWidth = 4;
    for (const y of [96, 292]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(200, y);
      g.stroke();
    }
    g.restore();
    lamp();
    g.lineWidth = 7;
    g.strokeStyle = '#4a0f0f';
    g.stroke();
  }, 200, 384);
}

/** Black honeycomb mesh grille. */
function grilleDecal(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w, h) => {
    g.beginPath();
    g.moveTo(14, 8);
    g.lineTo(w - 14, 8);
    g.lineTo(w - 34, h - 8);
    g.lineTo(34, h - 8);
    g.closePath();
    g.fillStyle = '#0c0d10';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#2a2d33';
    for (let row = 0, y = 16; y < h; y += 11, row++) for (let x = 14 + (row % 2) * 7; x < w; x += 14) {
      g.beginPath();
      g.arc(x, y, 4.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }, 512, 128);
}

/** Lower bumper intake: black with fine horizontal slats. */
function intakeDecal(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w, h) => {
    g.fillStyle = '#0a0b0d';
    g.beginPath();
    g.roundRect(6, 6, w - 12, h - 12, 14);
    g.fill();
    g.fillStyle = '#23262b';
    for (let y = 22; y < h - 10; y += 16) g.fillRect(18, y, w - 36, 4);
  }, 512, 128);
}

/** Fog-lamp housing: black corner vent with a round lens. */
function fogDecal(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w, h) => {
    g.fillStyle = '#0a0b0d';
    g.beginPath();
    g.roundRect(4, 4, w - 8, h - 8, 12);
    g.fill();
    const rg = g.createRadialGradient(w / 2 - 6, h / 2 - 6, 3, w / 2, h / 2, h * 0.32);
    rg.addColorStop(0, '#f1f4f8');
    rg.addColorStop(1, '#6f7782');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2);
    g.fill();
  }, 256, 128);
}

/** Nose / tail surface of the Swift as [y, z] pairs (before bevel), used to bend decals onto the bodywork. */
const SWIFT_NOSE: [number, number][] = [[0.4, 1.87], [0.55, 1.885], [0.7, 1.88], [0.84, 1.84], [0.9, 1.7], [0.95, 1.3]];
const SWIFT_TAIL: [number, number][] = [[0.4, -1.85], [0.64, -1.865], [0.88, -1.84], [0.98, -1.78], [1.0, -1.4]];

function surfaceZ(pts: [number, number][], y: number): number {
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [y1, z1] = pts[i];
    const [y0, z0] = pts[i - 1];
    if (y <= y1) return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
  }
  return pts[pts.length - 1][1];
}
const swiftNoseZ = (y: number) => surfaceZ(SWIFT_NOSE, y);

/** A decal that follows the curve of the body surface (so it sits in the bodywork instead of floating off it). */
function bodyPanel(parent: THREE.Object3D, mat: THREE.MeshBasicMaterial, pts: [number, number][], xc: number, yc: number, w: number, h: number, lift: number, mirror = false): void {
  const geo = new THREE.PlaneGeometry(w, h, 1, 12);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const y = yc + pos.getY(i);
    pos.setXYZ(i, xc + pos.getX(i), y, surfaceZ(pts, y) + lift);
    if (mirror) uv.setX(i, 1 - uv.getX(i));
  }
  mat.side = THREE.DoubleSide;
  parent.add(new THREE.Mesh(geo, mat));
}

const nosePanel = (parent: THREE.Object3D, mat: THREE.MeshBasicMaterial, xc: number, yc: number, w: number, h: number, mirror = false, lift = 0.056) =>
  bodyPanel(parent, mat, SWIFT_NOSE, xc, yc, w, h, lift, mirror);

function swiftLetters(): THREE.MeshBasicMaterial {
  return badgeTexture((g, w, h) => {
    g.fillStyle = '#8d9199';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic 700 ${h * 0.8}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.fillText('SWIFT', w / 2, h / 2 + 2);
  }, 512, 128);
}

/**
 * Maruti Suzuki Swift (first generation, 2005-2010), pearl white: tall, short-overhang hatchback with a
 * steep rear window, large tail-lamps, swept headlamps, silver twin-spoke alloys.
 * Proportions follow the reference photos. (Number plate left blank on purpose.)
 */
export function swift(): THREE.Group {
  const g = new THREE.Group();
  // Real size: 3760 x 1690 x 1530 mm, wheelbase 2390, ground clearance 170 (axles pre-divided by SZ).
  const SZ = 0.977;
  const FA = 1.197;
  const RA = -1.249;
  const W = 1.69;
  const R = 0.3; // tyre radius
  // Pearl white: bright body with a faint warm tint, self-lit enough to stay white in the garage.
  const pearl = new THREE.MeshLambertMaterial({ color: 0xf3f0ea, emissive: 0xf3f0ea, emissiveIntensity: 0.75 });
  const black = lambert(0x0f0f12);
  const glass = basic(0x0a0d12);
  const chrome = lambert(0xb9bcc6);

  const lower: [number, number][] = [
    [-1.78, 0.22], [-1.85, 0.42], [-1.865, 0.64], [-1.84, 0.88], [-1.78, 0.98],
    [0.7, 0.98], [1.3, 0.95], [1.7, 0.9], [1.84, 0.84], [1.88, 0.7], [1.885, 0.55], [1.87, 0.4], [1.8, 0.22],
    ...wheelArch(FA, 0.355, R, 0.2),
    ...wheelArch(RA, 0.355, R, 0.2),
  ];
  const taper = (z: number) => (z > 1.2 ? 1 - 0.07 * smooth((z - 1.2) / 0.7) : z < -1.2 ? 1 - 0.06 * smooth((-z - 1.2) / 0.65) : 1);
  g.add(new THREE.Mesh(body(lower, W, (v) => { v.x *= taper(v.z); }), pearl));
  for (const wz of [FA, RA]) {
    const well = part(g, cyl, black, [0.36, W - 0.2, 0.36], [0, R, wz]);
    well.rotation.z = Math.PI / 2;
  }

  // Tall greenhouse: raked windscreen, flat roof, steep rear glass; pearl roof panel on top.
  const house: [number, number][] = [[0.78, 0.98], [0.0, 1.47], [-1.2, 1.47], [-1.45, 1.4], [-1.8, 0.98]];
  g.add(new THREE.Mesh(body(house, W * 0.87, (v) => { v.x *= 1 - 0.14 * smooth((v.y - 1.0) / 0.5); }), glass));
  g.add(new THREE.Mesh(body(
    [[0.02, 1.52], [-0.6, 1.53], [-1.2, 1.52], [-1.46, 1.45], [-1.46, 1.38], [-1.2, 1.45], [-0.6, 1.46], [0.02, 1.45]],
    W * 0.8,
    undefined,
    0.012,
  ), pearl));
  part(g, box, pearl, [W * 0.7, 0.035, 0.12], [0, 1.5, -1.52]); // small roof-edge spoiler lip
  part(g, box, basic(0xb81c1c), [0.46, 0.03, 0.03], [0, 1.47, -1.56]); // high-mount stop lamp
  const antenna = part(g, cyl, black, [0.008, 0.28, 0.008], [0.5, 1.67, -1.3]);
  antenna.rotation.x = -0.35;

  for (const sx of [-1, 1]) {
    const x = sx * W * 0.4;
    strut(g, pearl, [0.78, 0.98], [0.0, 1.47], x, 0.07); // A pillar
    strut(g, pearl, [-1.45, 1.4], [-1.8, 0.98], x, 0.1); // C pillar
    part(g, box, black, [0.05, 0.48, 0.08], [x, 1.22, -0.4]); // B pillar
    part(g, box, pearl, [0.13, 0.11, 0.2], [sx * (W / 2 + 0.07), 1.04, 0.65]); // mirror
    for (const lz of [0.62, -0.4, -0.85]) part(g, box, black, [0.012, 0.6, 0.014], [sx * (W / 2 + 0.002), 0.66, lz]);
    for (const hz of [0.2, -0.65]) part(g, box, lambert(0xcfd1d6), [0.02, 0.035, 0.15], [sx * (W / 2 + 0.004), 0.9, hz]);
    part(g, box, black, [0.04, 0.07, 1.9], [sx * (W / 2 - 0.005), 0.3, -0.03]); // sill trim
  }

  for (const sx of [-1, 1]) {
    for (const wz of [FA, RA]) {
      alloy(g, sx * (W / 2 - 0.05), wz, { r: R, width: 0.185, kind: 'twin5' });
    }
  }

  // Front: tall corner headlamps, honeycomb grille + Suzuki badge, plate, intake and fog lamps,
  // all bent onto the nose surface.
  const lampMat = headlampDecal();
  const fogMat = fogDecal();
  for (const sx of [-1, 1]) {
    nosePanel(g, lampMat, sx * 0.62, 0.68, 0.32, 0.38, sx < 0);
    nosePanel(g, fogMat, sx * 0.64, 0.38, 0.22, 0.12, sx < 0);
  }
  nosePanel(g, grilleDecal(), 0, 0.69, 0.84, 0.17);
  nosePanel(g, suzukiS(), 0, 0.69, 0.11, 0.11, false, 0.062);
  nosePanel(g, intakeDecal(), 0, 0.33, 0.78, 0.12);
  part(g, box, lambert(0xe9e9ee), [0.5, 0.11, 0.012], [0, 0.5, swiftNoseZ(0.5) + 0.06]); // blank plate

  // Rear: tall red tail-lamps, blank plate, S badge + SWIFT lettering, tail-pipe.
  const tailMat = tailLampDecal();
  for (const sx of [-1, 1]) bodyPanel(g, tailMat, SWIFT_TAIL, sx * 0.58, 0.74, 0.22, 0.42, -0.056, sx < 0);
  part(g, box, lambert(0xe9e9ee), [0.5, 0.11, 0.012], [0, 0.55, -1.915]); // blank plate
  const rs = new THREE.Mesh(plane, suzukiS());
  rs.scale.set(0.12, 0.12, 1);
  rs.rotation.y = Math.PI;
  rs.position.set(-0.02, 0.9, -1.895);
  g.add(rs);
  const rl = new THREE.Mesh(plane, swiftLetters());
  rl.scale.set(0.3, 0.075, 1);
  rl.rotation.y = Math.PI;
  rl.position.set(-0.4, 0.9, -1.895);
  g.add(rl);
  const pipe = part(g, cyl, chrome, [0.035, 0.18, 0.035], [0.3, 0.27, -1.89]);
  pipe.rotation.x = Math.PI / 2;
  g.scale.set(1, 1, SZ);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// KTM 390 Adventure (2023): orange + teal-blue, tall screen and beak, trellis frame, spoked wheels, side exhaust.
// Bike frame: nose +z, wheel centres at z = +0.715 / -0.715 (wheelbase 1.43 m), right side = -x.
// ---------------------------------------------------------------------------------------------------------------

/** Cylinder-based tube between two side-profile points (z, y) at a given x. */
function tube(parent: THREE.Object3D, mat: THREE.Material, a: [number, number], b: [number, number], x: number, r: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = part(parent, cyl, mat, [r, len, r], [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2]);
  m.rotation.x = Math.atan2(b[0] - a[0], b[1] - a[1]);
}

let treadMat: THREE.MeshLambertMaterial | null = null;
/** Knobby dual-purpose tread, repeated around the tyre. */
function knobbyTread(): THREE.MeshLambertMaterial {
  if (treadMat) return treadMat;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#141518';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#34373d';
  for (let row = 0; row < 4; row++) for (let x = row % 2 ? 0 : 16; x < 128; x += 32) g.fillRect(x + 2, row * 16 + 3, 22, 10);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(30, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  treadMat = new THREE.MeshLambertMaterial({ map: t, emissive: 0x2a2c30, emissiveIntensity: 0.5 });
  return treadMat;
}

const bikeWheelFaces = new Map<string, THREE.MeshBasicMaterial>();
/** Spoked wheel face with a drilled brake disc (front: large disc, rear: smaller). 'wire' = crossed wire spokes, 'alloy' = 10 tapered cast spokes. */
function spokedFace(disc: number, style: 'wire' | 'alloy' = 'wire'): THREE.MeshBasicMaterial {
  const key = `${disc}-${style}`;
  const cached = bikeWheelFaces.get(key);
  if (cached) return cached;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cx = S / 2;
  const polar = (a: number, r: number): [number, number] => [cx + Math.cos(a) * r, cx + Math.sin(a) * r];
  // spokes
  if (style === 'wire') {
    g.strokeStyle = '#2b2d33';
    g.lineWidth = 7;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const [x0, y0] = polar(a, 44);
      const [x1, y1] = polar(a + 0.22 * (i % 2 ? 1 : -1), 214);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
  } else {
    // 10 cast spokes, wide at the hub and slimmer at the rim, in gloss black with a light edge
    for (const [grow, col] of [[3, '#5a5e68'], [0, '#14151a']] as [number, string][]) {
      g.fillStyle = col;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        const [hx, hy] = polar(a, 46);
        const [rx, ry] = polar(a, 216);
        const hw = 15 + grow;
        const rw = 7 + grow;
        g.beginPath();
        g.moveTo(hx + nx * hw, hy + ny * hw);
        g.lineTo(rx + nx * rw, ry + ny * rw);
        g.lineTo(rx - nx * rw, ry - ny * rw);
        g.lineTo(hx - nx * hw, hy - ny * hw);
        g.closePath();
        g.fill();
      }
    }
  }
  // brake disc (silver ring with drilled holes)
  const dr = 230 * disc;
  g.fillStyle = '#c3c7cf';
  g.beginPath();
  g.arc(cx, cx, dr, 0, Math.PI * 2);
  g.arc(cx, cx, dr * 0.72, 0, Math.PI * 2, true);
  g.fill('evenodd');
  g.fillStyle = '#4a4e57';
  for (let i = 0; i < 20; i++) {
    const [hx, hy] = polar((i / 20) * Math.PI * 2, dr * 0.86);
    g.beginPath();
    g.arc(hx, hy, 5, 0, Math.PI * 2);
    g.fill();
  }
  // black rim ring + hub
  g.beginPath();
  g.arc(cx, cx, 250, 0, Math.PI * 2);
  g.arc(cx, cx, 214, 0, Math.PI * 2, true);
  g.fillStyle = '#1b1c20';
  g.fill('evenodd');
  g.fillStyle = '#2b2d33';
  g.beginPath();
  g.arc(cx, cx, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#9aa0aa';
  g.beginPath();
  g.arc(cx, cx, 14, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, color: 0xcfcfcf, side: THREE.DoubleSide });
  bikeWheelFaces.set(key, m);
  return m;
}

/** Spoked wheel + knobby tyre. `z` is the axle position. */
function spokedWheel(parent: THREE.Object3D, z: number, r: number, width: number, disc: number, o: { road?: boolean; face?: 'wire' | 'alloy' } = {}): void {
  const g = new THREE.Group();
  g.position.set(0, r, z);
  g.rotation.z = Math.PI / 2; // axle along x
  parent.add(g);
  const tyre = new THREE.Mesh(cyl, [o.road ? lambert(0x141518) : knobbyTread(), lambert(0x141518), lambert(0x141518)]);
  tyre.scale.set(r, width, r);
  g.add(tyre);
  part(g, cyl, lambert(0x0e0f12), [r * 0.72, width * 0.98, r * 0.72], [0, 0, 0]); // dark barrel behind the spokes
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.72, 40), spokedFace(disc, o.face ?? 'wire'));
    face.rotation.x = side * -Math.PI / 2;
    face.position.y = side * (width / 2 + 0.003);
    g.add(face);
  }
}

/** Orange side panel graphics: black slashes, white pinstripe and (on the right side) the "390". */
function tankGraphic(withText: boolean): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const poly = (pts: [number, number][], fill: string) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // front is on the right of the texture
  poly([[250, 50], [470, 18], [492, 60], [330, 92]], '#14161a');
  poly([[300, 104], [492, 74], [500, 120], [350, 150]], '#14161a');
  poly([[380, 160], [500, 136], [500, 176], [420, 196]], '#14161a');
  poly([[170, 150], [330, 124], [350, 170], [200, 196]], '#14161a');
  g.strokeStyle = '#f2f2f4';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(40, 120);
  g.lineTo(420, 62);
  g.stroke();
  if (withText) {
    g.fillStyle = '#f2f2f4';
    g.font = '800 44px system-ui, -apple-system, "Segoe UI", sans-serif';
    g.save();
    g.translate(120, 112);
    g.rotate(-0.15);
    g.fillText('390', 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, color: 0xe0e0e0 });
}

/** Vertical LED headlamp of the 390 Adventure. */
function ktmHeadlamp(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#15171b';
  g.beginPath();
  g.moveTo(26, 6);
  g.lineTo(102, 6);
  g.lineTo(122, 250);
  g.lineTo(6, 250);
  g.closePath();
  g.fill();
  const inner = g.createLinearGradient(0, 20, 0, 240);
  inner.addColorStop(0, '#dbe9f5');
  inner.addColorStop(1, '#8fa5ba');
  g.fillStyle = inner;
  g.beginPath();
  g.moveTo(34, 22);
  g.lineTo(94, 22);
  g.lineTo(110, 236);
  g.lineTo(18, 236);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(56, 40);
  g.lineTo(80, 40);
  g.lineTo(92, 214);
  g.lineTo(62, 214);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true });
}

/** KTM 390 Adventure (2023), orange and teal-blue. Proportions taken from the side-profile reference photo. */
export function ktm390Adv(): THREE.Group {
  const root = new THREE.Group();
  const g = new THREE.Group(); // leans slightly on its side stand
  root.add(g);
  g.rotation.z = 0.1;

  const orange = lambert(0xff6a13);
  const teal = lambert(0x1b5f7a);
  const black = lambert(0x1a1b1f);
  const dark = lambert(0x2b2d33);
  const silver = lambert(0xb9bcc6);
  const seatMat = lambert(0x24262b);
  const F = 0.715;
  const HEAD: [number, number] = [0.36, 0.96]; // steering head (z, y)

  // Wheels: 19" front, 17" rear, chunky dual-purpose tyres.
  spokedWheel(g, F, 0.335, 0.105, 0.66);
  spokedWheel(g, -F, 0.325, 0.135, 0.5);

  // Front end: forks from the steering head to the axle, clamp, high fender.
  for (const sx of [-1, 1]) tube(g, dark, HEAD, [F, 0.335], sx * 0.1, 0.022);
  part(g, box, black, [0.26, 0.05, 0.08], [0, HEAD[1], HEAD[0]]);
  const fender = part(g, box, black, [0.17, 0.03, 0.5], [0, 0.69, 0.7]);
  fender.rotation.x = -0.08;
  tube(g, black, [0.4, 0.9], [0.6, 0.7], 0.0, 0.02); // fender stay

  // Cockpit: bars set behind the head, big hand guards, TFT, windscreen.
  const bar = part(g, cyl, black, [0.012, 0.84, 0.012], [0, 1.1, 0.24]);
  bar.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const guard = part(g, box, black, [0.03, 0.12, 0.24], [sx * 0.43, 1.12, 0.26]);
    guard.rotation.z = sx * 0.22;
    tube(g, black, [0.24, 1.1], [0.34, 1.02], sx * 0.2, 0.012); // clip-on bar stub
  }
  const tft = part(g, box, black, [0.15, 0.09, 0.025], [0, 1.12, 0.3]);
  tft.rotation.x = 0.55;
  const screenFace = part(g, box, basic(0x123a55), [0.12, 0.065, 0.005], [0, 1.122, 0.3125]);
  screenFace.rotation.x = 0.55;
  const windscreen = part(g, box, new THREE.MeshBasicMaterial({ color: 0x8fa0ae, transparent: true, opacity: 0.45 }), [0.3, 0.46, 0.012], [0, 1.215, 0.5]);
  windscreen.rotation.x = -0.675;

  // Beak / nose fairing with the vertical LED headlamp.
  g.add(new THREE.Mesh(body([[0.4, 0.86], [0.42, 1.1], [0.55, 1.16], [0.72, 1.0], [0.74, 0.9], [0.55, 0.82]], 0.26, (v) => { v.x *= 1 - 0.22 * smooth((v.z - 0.45) / 0.3); }, 0.02), dark));
  const lamp = new THREE.Mesh(plane, ktmHeadlamp());
  lamp.scale.set(0.19, 0.22, 1);
  lamp.rotation.x = -0.81;
  lamp.position.set(0, 1.1, 0.664);
  g.add(lamp);

  // Tank (teal top), long low orange flanks with black graphics, seat and tail.
  g.add(new THREE.Mesh(body([[0.34, 0.98], [0.22, 1.0], [0.02, 0.99], [-0.12, 0.93], [-0.14, 0.88], [0.1, 0.83], [0.36, 0.84]], 0.24, (v) => { v.x *= 1 - 0.25 * smooth((v.z - 0.15) / 0.3); }, 0.02), teal));
  g.add(new THREE.Mesh(body([[0.5, 0.66], [0.42, 0.78], [0.3, 0.88], [0.1, 0.91], [-0.1, 0.85], [-0.27, 0.74], [-0.2, 0.7], [0.1, 0.7], [0.38, 0.62]], 0.36, (v) => { v.x *= 1 - 0.3 * smooth((v.z - 0.1) / 0.45); }, 0.02), orange));
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(plane, tankGraphic(sx < 0));
    decal.scale.set(sx < 0 ? 0.74 : -0.74, 0.28, 1);
    decal.rotation.y = (sx < 0 ? -1 : 1) * (Math.PI / 2);
    decal.position.set(sx * 0.182, 0.77, 0.12);
    g.add(decal);
  }
  g.add(new THREE.Mesh(body([[0.04, 0.82], [0.04, 0.855], [-0.3, 0.86], [-0.55, 0.9], [-0.9, 0.97], [-0.9, 0.9], [-0.5, 0.82]], 0.3, (v) => { v.x *= 1 - 0.2 * smooth((-v.z - 0.3) / 0.5); }, 0.02), seatMat));
  g.add(new THREE.Mesh(body([[-0.15, 0.85], [-0.55, 0.9], [-0.92, 0.9], [-0.9, 0.8], [-0.55, 0.72], [-0.2, 0.74]], 0.26, undefined, 0.02), black));
  for (const sx of [-1, 1]) {
    part(g, box, lambert(0xe9e9ee), [0.014, 0.05, 0.5], [sx * 0.137, 0.8, -0.56]).rotation.x = 0.1;
    part(g, box, black, [0.04, 0.03, 0.12], [sx * 0.19, 0.36, -0.12]); // footpeg
  }
  part(g, box, black, [0.32, 0.02, 0.28], [0, 0.985, -0.82]); // luggage rack
  const plate = part(g, box, black, [0.18, 0.2, 0.02], [0, 0.64, -1.07]);
  plate.rotation.x = 0.3;
  part(g, box, basic(0xb81c1c), [0.1, 0.025, 0.02], [0, 0.78, -1.05]);
  for (const sx of [-1, 1]) part(g, box, basic(0xffb020), [0.04, 0.03, 0.03], [sx * 0.14, 0.72, -1.05]);

  // Engine, radiator, skid plate, frame, swingarm, shock.
  part(g, box, lambert(0x34373d), [0.26, 0.32, 0.42], [0, 0.4, 0.03]);
  part(g, box, lambert(0x2f3238), [0.2, 0.25, 0.22], [0, 0.62, 0.08]);
  part(g, box, black, [0.26, 0.28, 0.05], [0, 0.58, 0.44]); // radiator
  part(g, cyl, basic(0x2a8f86), [0.085, 0.01, 0.085], [-0.135, 0.38, 0.0]).rotation.z = Math.PI / 2; // clutch cover mark
  part(g, box, silver, [0.22, 0.04, 0.5], [0, 0.22, 0.13]); // skid plate (200 mm clearance)
  for (const sx of [-1, 1]) {
    const x = sx * 0.11;
    tube(g, black, [0.34, 0.95], [-0.2, 0.6], x, 0.016);
    tube(g, black, [0.34, 0.92], [0.36, 0.36], x, 0.016);
    tube(g, black, [0.36, 0.36], [-0.2, 0.36], x, 0.016);
    tube(g, black, [-0.2, 0.82], [-0.9, 0.78], x, 0.016);
    tube(g, black, [-0.2, 0.46], [-F, 0.325], x, 0.028); // swingarm
  }
  tube(g, silver, [-0.18, 0.55], [-0.34, 0.82], 0.03, 0.03); // rear shock spring

  // Exhaust: chunky silver canister low on the right (-x) side, black header and end cap.
  const can = part(g, cyl, silver, [0.075, 0.4, 0.075], [-0.19, 0.4, -0.6]);
  can.rotation.x = Math.PI / 2 - 0.3;
  const cap = part(g, cyl, black, [0.077, 0.025, 0.077], [-0.19, 0.447, -0.795]);
  cap.rotation.x = Math.PI / 2 - 0.3;
  tube(g, black, [0.25, 0.25], [-0.4, 0.36], -0.15, 0.025);
  return root;
}

// ---------------------------------------------------------------------------------------------------------------
// Yamaha FZ25: gloss-black naked street bike. Same bike frame as the KTM: nose +z, wheel centres at z = +/-0.68.
// ---------------------------------------------------------------------------------------------------------------

const glossCache = new Map<number, THREE.MeshPhongMaterial>();
/** Gloss paint: dark body colour with a strong specular highlight. */
function gloss(color: number): THREE.MeshPhongMaterial {
  const cached = glossCache.get(color);
  if (cached) return cached;
  const m = new THREE.MeshPhongMaterial({ color, specular: 0xffffff, shininess: 70, emissive: 0x15161c });
  glossCache.set(color, m);
  return m;
}

/** Vertical "YAMAHA" lettering for the fork legs. */
function forkLetters(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8eaee';
  g.font = '800 34px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.translate(32, 128);
  g.rotate(-Math.PI / 2);
  g.fillText('YAMAHA', 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide });
}

/** Angular LED headlamp of the FZ25: dark housing, clear lens, light slit. */
function fzHeadlamp(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#101216';
  g.beginPath();
  g.moveTo(10, 40);
  g.lineTo(246, 8);
  g.lineTo(246, 100);
  g.lineTo(150, 122);
  g.lineTo(10, 110);
  g.closePath();
  g.fill();
  const lens = g.createLinearGradient(0, 20, 256, 110);
  lens.addColorStop(0, '#e8f2fb');
  lens.addColorStop(1, '#8fa8c0');
  g.fillStyle = lens;
  g.beginPath();
  g.moveTo(26, 48);
  g.lineTo(232, 22);
  g.lineTo(232, 92);
  g.lineTo(148, 108);
  g.lineTo(26, 98);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(60, 54);
  g.lineTo(210, 34);
  g.lineTo(210, 52);
  g.lineTo(60, 72);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true });
}

/** Soft white reflection streak that sells the gloss paint on a flat panel. */
function glossStreak(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(210,225,245,0)');
  grad.addColorStop(0.35, 'rgba(210,225,245,0.5)');
  grad.addColorStop(0.65, 'rgba(210,225,245,0.18)');
  grad.addColorStop(1, 'rgba(210,225,245,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 40);
  g.lineTo(256, 14);
  g.lineTo(256, 30);
  g.lineTo(0, 56);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false });
}

/** Yamaha FZ25 in gloss black. Proportions follow the side-profile reference. */
export function yamahaFz25(): THREE.Group {
  const root = new THREE.Group();
  const g = new THREE.Group(); // leans onto its left (+x) side stand
  root.add(g);
  g.rotation.z = -0.1;

  const paint = gloss(0x08080a);
  const matte = lambert(0x16171b);
  const dark = lambert(0x2b2d33);
  const engine = lambert(0x34373d);
  const silver = new THREE.MeshPhongMaterial({ color: 0xb9bcc6, specular: 0xffffff, shininess: 80, emissive: 0x2a2c30 });
  const F = 0.68;
  const HEAD: [number, number] = [0.42, 1.03];

  // Wheels: 17" cast 10-spoke alloys, road tyres.
  spokedWheel(g, F, 0.295, 0.1, 0.6, { road: true, face: 'alloy' });
  spokedWheel(g, -F, 0.305, 0.14, 0.46, { road: true, face: 'alloy' });

  // Forks with YAMAHA lettering, clamp, gloss fender.
  for (const sx of [-1, 1]) tube(g, lambert(0x15171c), HEAD, [F, 0.295], sx * 0.1, 0.024);
  part(g, box, matte, [0.26, 0.05, 0.08], [0, 1.0, HEAD[0]]);
  const label = new THREE.Group();
  label.position.set(-0.125, 0.62, 0.52);
  label.rotation.x = -0.338;
  const letters = new THREE.Mesh(plane, forkLetters());
  letters.scale.set(0.035, 0.24, 1);
  letters.rotation.y = -Math.PI / 2;
  label.add(letters);
  g.add(label);
  const fender = part(g, box, paint, [0.17, 0.03, 0.44], [0, 0.63, 0.66]);
  fender.rotation.x = -0.12;
  tube(g, matte, [0.5, 0.78], [0.62, 0.62], 0, 0.02);

  // Cockpit: bars, switchgear, mirrors, amber indicators, cluster.
  const bar = part(g, cyl, matte, [0.012, 0.8, 0.012], [0, 1.08, 0.3]);
  bar.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    part(g, box, dark, [0.06, 0.04, 0.05], [sx * 0.15, 1.08, 0.3]);
    tube(g, matte, [0.3, 1.08], [0.36, 1.2], sx * 0.3, 0.007);
    part(g, box, matte, [0.13, 0.09, 0.015], [sx * 0.3, 1.23, 0.35]).rotation.x = 0.35; // mirror housing
    part(g, box, new THREE.MeshPhongMaterial({ color: 0x9aa4ae, specular: 0xffffff, shininess: 90 }), [0.1, 0.065, 0.004], [sx * 0.3, 1.23, 0.342]).rotation.x = 0.35;
    const ind = part(g, box, basic(0xffa820), [0.055, 0.04, 0.05], [sx * 0.2, 0.97, 0.5]); // front indicator
    ind.rotation.y = sx * 0.4;
  }
  part(g, box, matte, [0.16, 0.07, 0.03], [0, 1.09, 0.36]).rotation.x = 0.5;

  // Headlight cowl with the LED lamp on its lower front face.
  g.add(new THREE.Mesh(body([[0.42, 0.82], [0.43, 1.0], [0.52, 1.04], [0.68, 0.95], [0.7, 0.85], [0.62, 0.78], [0.5, 0.78]], 0.26, (v) => { v.x *= 1 - 0.2 * smooth((v.z - 0.5) / 0.25); }, 0.02), paint));
  const lamp = new THREE.Mesh(plane, fzHeadlamp());
  lamp.scale.set(0.2, 0.1, 1);
  lamp.rotation.x = -0.08;
  lamp.position.set(0, 0.9, 0.722);
  g.add(lamp);

  // Tank + side shrouds (one gloss mass), seat, tail.
  g.add(new THREE.Mesh(body([[-0.1, 0.92], [0.0, 1.01], [0.2, 1.03], [0.38, 0.98], [0.46, 0.9], [0.55, 0.78], [0.56, 0.62], [0.4, 0.56], [0.1, 0.62], [-0.1, 0.72], [-0.2, 0.8]], 0.3, (v) => { v.x *= 1 - 0.28 * smooth((v.z - 0.2) / 0.4); }, 0.025), paint));
  g.add(new THREE.Mesh(body([[0.0, 0.74], [-0.05, 0.8], [-0.3, 0.795], [-0.45, 0.84], [-0.5, 0.88], [-0.78, 0.9], [-0.8, 0.84], [-0.4, 0.74]], 0.3, (v) => { v.x *= 1 - 0.22 * smooth((-v.z - 0.2) / 0.6); }, 0.02), lambert(0x14151a)));
  g.add(new THREE.Mesh(body([[-0.1, 0.78], [-0.5, 0.84], [-0.84, 0.84], [-0.82, 0.74], [-0.6, 0.62], [-0.3, 0.55], [-0.1, 0.6]], 0.26, undefined, 0.02), paint));
  for (const sx of [-1, 1]) {
    const logo = part(g, cyl, silver, [0.028, 0.008, 0.028], [sx * 0.16, 0.93, 0.08]); // tuning-fork emblem
    logo.rotation.z = Math.PI / 2;
    part(g, box, dark, [0.04, 0.03, 0.1], [sx * 0.19, 0.3, -0.12]); // footpeg
    part(g, box, dark, [0.04, 0.03, 0.1], [sx * 0.19, 0.38, -0.52]); // pillion peg
  }

  // Gloss reflection streaks along the tank flanks, shroud and tail panel.
  const streak = glossStreak();
  for (const sx of [-1, 1]) {
    for (const [zc, yc, w] of [[0.18, 0.93, 0.5], [0.3, 0.7, 0.44], [-0.45, 0.76, 0.5]] as [number, number, number][]) {
      const m = new THREE.Mesh(plane, streak);
      m.scale.set(sx < 0 ? w : -w, w * 0.25, 1);
      m.rotation.y = (sx < 0 ? -1 : 1) * (Math.PI / 2);
      m.position.set(sx * (zc < 0 ? 0.138 : 0.157), yc, zc);
      g.add(m);
    }
  }

  // Tail end: LED lamp, plate bracket, indicators, rear hugger.
  part(g, box, basic(0xb81c1c), [0.2, 0.03, 0.03], [0, 0.845, -0.86]);
  tube(g, matte, [-0.78, 0.78], [-0.92, 0.66], 0, 0.012);
  part(g, box, lambert(0xe9e9ee), [0.2, 0.14, 0.01], [0, 0.6, -0.94]).rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    tube(g, matte, [-0.88, 0.74], [-0.93, 0.72], sx * 0.1, 0.008);
    part(g, box, basic(0xffa820), [0.045, 0.04, 0.045], [sx * 0.14, 0.72, -0.94]);
  }
  const hugger = part(g, box, paint, [0.16, 0.03, 0.36], [0, 0.56, -0.86]);
  hugger.rotation.x = 0.45;

  // Engine, cylinder head fins, crank cover, side stand, frame, swingarm, monoshock.
  part(g, box, engine, [0.24, 0.3, 0.4], [0, 0.44, 0.04]);
  part(g, box, engine, [0.2, 0.26, 0.22], [0, 0.65, 0.1]);
  for (let i = 0; i < 5; i++) part(g, box, lambert(0x4a4d55), [0.21, 0.012, 0.23], [0, 0.55 + i * 0.045, 0.1]);
  part(g, cyl, lambert(0x1c1d22), [0.085, 0.012, 0.085], [-0.125, 0.4, 0.0]).rotation.z = Math.PI / 2; // crank cover
  const stand = part(g, box, matte, [0.03, 0.42, 0.03], [0.24, 0.19, -0.1]);
  stand.rotation.z = -0.5;
  for (const sx of [-1, 1]) {
    const x = sx * 0.1;
    tube(g, matte, [0.4, 0.95], [-0.25, 0.62], x, 0.02);
    tube(g, matte, [0.4, 0.92], [0.4, 0.3], x * 0.9, 0.018);
    tube(g, matte, [0.4, 0.3], [-0.1, 0.28], x * 0.9, 0.018);
    tube(g, matte, [-0.2, 0.78], [-0.8, 0.8], x, 0.016);
    tube(g, matte, [-0.3, 0.45], [-F, 0.305], sx * 0.09, 0.03); // swingarm
  }
  tube(g, lambert(0xd9a520), [-0.25, 0.52], [-0.38, 0.78], 0.03, 0.03); // monoshock spring

  // Exhaust: copper header, silver catalyst box, brushed muffler with black tip (right side, -x).
  tube(g, lambert(0xb87333), [0.28, 0.3], [0.0, 0.18], -0.12, 0.02);
  tube(g, lambert(0xb87333), [0.0, 0.18], [-0.25, 0.3], -0.12, 0.02);
  part(g, box, silver, [0.1, 0.08, 0.2], [-0.14, 0.34, -0.12]);
  const can = part(g, cyl, silver, [0.062, 0.34, 0.062], [-0.17, 0.35, -0.5]);
  can.rotation.x = Math.PI / 2 - 0.15;
  const tip = part(g, cyl, lambert(0x101114), [0.064, 0.07, 0.064], [-0.17, 0.375, -0.7]);
  tip.rotation.x = Math.PI / 2 - 0.15;
  return root;
}
