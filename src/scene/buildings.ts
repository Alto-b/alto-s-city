import * as THREE from 'three';
import type { Item } from '../content';
import { mulberry32 } from './rng';

export const STREET_HALF = 9.5; // distance from street centre to building fronts
export const BUILDING_DEPTH = 13;
export const CAMPUS_X0 = 54; // where the campus branch road ends and the plaza begins
export const CAMPUS_ROAD_HALF = 4;

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitPlane = new THREE.PlaneGeometry(1, 1);
const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const ACCENT = '#5eead4';

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BuiltBuilding {
  /** Everything belonging to this item (a campus has several buildings). Carries userData.index. */
  group: THREE.Group;
  item: Item;
  /** World-space footprints, used for collision and proximity. */
  boxes: Box[];
  /** Walkable rooms (world AABBs) that show their own info card while you stand inside. */
  zones?: { id: string; box: Box }[];
  /** Overall interior footprint: inside it the nearest zone's card is shown, outside it the building's own card. */
  inside?: Box;
}

export interface WindowInstance {
  matrix: THREE.Matrix4;
  lit: boolean;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function signTexture(item: Item): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10,14,30,0.92)';
  g.beginPath();
  g.roundRect(8, 8, 1008, 240, 36);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = ACCENT;
  g.stroke();
  g.textAlign = 'center';
  g.fillStyle = ACCENT;
  g.font = `600 44px ${FONT}`;
  g.fillText(item.kicker.toUpperCase(), 512, 92);
  g.fillStyle = '#ffffff';
  let size = 92;
  g.font = `700 ${size}px ${FONT}`;
  while (g.measureText(item.title).width > 900 && size > 40) {
    size -= 4;
    g.font = `700 ${size}px ${FONT}`;
  }
  g.fillText(item.title, 512, 205);
  return toTexture(c);
}

function toTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** CodeFascia mark ("<>" chevrons on a dark tile), redrawn as vector so it stays crisp at building scale. */
function drawLogo(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.fillStyle = '#2a3331';
  g.beginPath();
  g.roundRect(x, y, s, s, s * 0.2);
  g.fill();
  const grad = g.createLinearGradient(x, y, x + s, y + s);
  grad.addColorStop(0, '#9af7e0');
  grad.addColorStop(1, '#3cc3a6');
  g.strokeStyle = grad;
  g.lineWidth = s * 0.13;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x + s * 0.43, y + s * 0.29);
  g.lineTo(x + s * 0.21, y + s * 0.5);
  g.lineTo(x + s * 0.43, y + s * 0.71);
  g.stroke();
  g.beginPath();
  g.moveTo(x + s * 0.57, y + s * 0.29);
  g.lineTo(x + s * 0.79, y + s * 0.5);
  g.lineTo(x + s * 0.57, y + s * 0.71);
  g.stroke();
}

function logoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  drawLogo(c.getContext('2d')!, 0, 0, 512);
  return toTexture(c);
}

/** Company sign: logo + name, no section label. */
function campusSignTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10,14,30,0.94)';
  g.beginPath();
  g.roundRect(8, 8, 1008, 240, 36);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = ACCENT;
  g.stroke();
  drawLogo(g, 36, 36, 184);
  g.fillStyle = '#ffffff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `700 128px ${FONT}`;
  g.fillText(name, 256, 134);
  return toTexture(c);
}

interface Spec {
  item: Item;
  windows: WindowInstance[];
  rnd: () => number;
  W: number; // width along the front face
  D: number; // depth away from the front face
  H: number;
  color: string;
  cx: number;
  cz: number;
  rotY: number; // canonical +z face is the front; rotate it to face where it should
  sides: 'left' | 'right' | 'both' | 'none'; // which side faces also get windows
  doorW?: number;
  /** Ground-floor sign material; null for none, undefined for the item's own sign. */
  sign?: THREE.Material | null;
  strips?: boolean;
  roofSign?: THREE.Material;
  emblem?: THREE.Material;
}

function createBuilding(spec: Spec): { group: THREE.Group; box: Box } {
  const { item, windows, rnd, W, D, H } = spec;
  const group = new THREE.Group();
  const base = new THREE.Color(spec.color);
  const wall = new THREE.MeshLambertMaterial({ color: base });
  const top = new THREE.MeshLambertMaterial({ color: base.clone().offsetHSL(0, -0.05, 0.08) });
  const trim = new THREE.MeshLambertMaterial({ color: base.clone().offsetHSL(0, -0.1, -0.12) });
  const accentMat = new THREE.MeshBasicMaterial({ color: ACCENT });

  const body = new THREE.Mesh(unitBox, wall);
  body.scale.set(W, H, D);
  body.position.y = H / 2;
  group.add(body);

  // Stepped upper tier + roof detail for a varied skyline.
  const tierH = 2 + rnd() * 5;
  const tier = new THREE.Mesh(unitBox, top);
  tier.scale.set(W * 0.68, tierH, D * 0.68);
  tier.position.set((rnd() - 0.5) * 1.5, H + tierH / 2, -(rnd() * 1.5));
  group.add(tier);
  const ac = new THREE.Mesh(unitBox, trim);
  ac.scale.set(2, 1, 2);
  ac.position.set(W * 0.25, H + 0.5, D * 0.2);
  group.add(ac);
  if (rnd() > 0.45) {
    const mast = new THREE.Mesh(unitCyl, trim);
    mast.scale.set(0.25, 5, 0.25);
    mast.position.set(0, H + tierH + 2.5, 0);
    group.add(mast);
  }
  const plinth = new THREE.Mesh(unitBox, trim);
  plinth.scale.set(W + 0.3, 1, D + 0.3);
  plinth.position.y = 0.5;
  group.add(plinth);

  // Door, awning and sign on the front (+z in local space) face.
  const door = new THREE.Mesh(unitBox, accentMat);
  door.scale.set(spec.doorW ?? 1.8, 2.8, 0.2);
  door.position.set(0, 1.4, D / 2 + 0.05);
  group.add(door);
  const awning = new THREE.Mesh(unitBox, trim);
  awning.scale.set(Math.min(W * 0.7, 14), 0.25, 1.6);
  awning.position.set(0, 3.4, D / 2 + 0.8);
  group.add(awning);

  const signMat = spec.sign === undefined ? new THREE.MeshBasicMaterial({ map: signTexture(item), transparent: true }) : spec.sign;
  if (signMat) {
    const signW = Math.min(W - 1, 10);
    const sign = new THREE.Mesh(unitPlane, signMat);
    sign.scale.set(signW, signW / 4, 1);
    sign.position.set(0, 5.4, D / 2 + 0.06);
    group.add(sign);
  }

  if (spec.strips) {
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(unitBox, accentMat);
      strip.scale.set(0.5, H, 0.5);
      strip.position.set(sx * (W / 2 - 0.25), H / 2, D / 2 + 0.1);
      group.add(strip);
    }
  }
  if (spec.roofSign) {
    const roofSign = new THREE.Mesh(unitPlane, spec.roofSign);
    roofSign.scale.set(20, 5, 1);
    roofSign.position.set(0, H + 3.2, D / 2 - 1);
    group.add(roofSign);
  }
  if (spec.emblem) {
    const emblem = new THREE.Mesh(unitPlane, spec.emblem);
    emblem.scale.set(10, 10, 1);
    emblem.position.set(0, H * 0.66, D / 2 + 0.07);
    group.add(emblem);
  }

  group.position.set(spec.cx, 0, spec.cz);
  group.rotation.y = spec.rotY;
  group.updateMatrixWorld(true);

  // Windows on the front face, plus the requested side faces.
  const addFace = (faceW: number, localPos: (u: number, y: number) => THREE.Vector3, faceRotY: number) => {
    const cols = Math.max(2, Math.floor((faceW - 2) / 2.4));
    for (let y = 7.6; y < H - 1; y += 2.8) {
      for (let c = 0; c < cols; c++) {
        const u = (c - (cols - 1) / 2) * 2.4;
        const m = new THREE.Matrix4().compose(
          localPos(u, y),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, faceRotY, 0)),
          new THREE.Vector3(1.2, 1.6, 1),
        );
        windows.push({ matrix: m.premultiply(group.matrixWorld), lit: rnd() > 0.45 });
      }
    }
  };
  addFace(W, (u, y) => new THREE.Vector3(u, y, D / 2 + 0.03), 0);
  if (spec.sides === 'left' || spec.sides === 'both') addFace(D, (u, y) => new THREE.Vector3(-W / 2 - 0.03, y, u), -Math.PI / 2);
  if (spec.sides === 'right' || spec.sides === 'both') addFace(D, (u, y) => new THREE.Vector3(W / 2 + 0.03, y, u), Math.PI / 2);

  const quarter = Math.abs(Math.sin(spec.rotY)) > 0.5;
  const hx = quarter ? D / 2 : W / 2;
  const hz = quarter ? W / 2 : D / 2;
  return { group, box: { minX: spec.cx - hx, maxX: spec.cx + hx, minZ: spec.cz - hz, maxZ: spec.cz + hz } };
}

/** A regular street-front building. */
export function buildBuilding(item: Item, index: number, windows: WindowInstance[]): BuiltBuilding {
  const rnd = mulberry32(index * 7919 + 13);
  const end = item.side === 'end';
  const W = item.width ?? (end ? 26 : 11 + Math.floor(rnd() * 3));
  const D = item.depth ?? (end ? 16 : BUILDING_DEPTH);
  let cx = 0;
  let cz = -item.at;
  let rotY = 0;
  let sides: Spec['sides'] = 'none';
  if (item.side === 'left') {
    cx = -(STREET_HALF + D / 2);
    rotY = Math.PI / 2;
    sides = 'left';
  } else if (item.side === 'right') {
    cx = STREET_HALF + D / 2;
    rotY = -Math.PI / 2;
    sides = 'right';
  } else {
    cz = -item.at - D / 2;
  }
  const { group, box } = createBuilding({ item, windows, rnd, W, D, H: item.height, color: item.color, cx, cz, rotY, sides });
  const root = new THREE.Group();
  root.add(group);
  return { group: root, item, boxes: [box] };
}

/**
 * The CodeFascia campus: a branch road off the main street leading to a paved plaza, framed by two wings
 * and a main tower with two flanking towers. The logo appears on the facade and the rooftop sign.
 */
export function buildCampus(item: Item, index: number, windows: WindowInstance[]): BuiltBuilding {
  const rnd = mulberry32(index * 7919 + 13);
  const root = new THREE.Group();
  const z0 = -item.at;
  const boxes: Box[] = [];

  const roadMat = new THREE.MeshLambertMaterial({ color: 0x25252f });
  const walkMat = new THREE.MeshLambertMaterial({ color: 0x7a7088 });

  // Branch road: over the main sidewalk (raised), then at ground level up to the plaza.
  const across = new THREE.Mesh(unitPlane, roadMat);
  across.rotation.x = -Math.PI / 2;
  across.scale.set(3.8, CAMPUS_ROAD_HALF * 2, 1);
  across.position.set(7.9, 0.215, z0);
  root.add(across);
  const roadLen = CAMPUS_X0 - 9.6;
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
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 0.14), new THREE.MeshBasicMaterial({ color: 0xb8a37a }), 8);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 8; i++) dashes.setMatrixAt(i, m.makeRotationX(-Math.PI / 2).setPosition(13 + i * 6, 0.03, z0));
  root.add(dashes);

  // Plaza
  const plaza = new THREE.Mesh(unitBox, new THREE.MeshLambertMaterial({ color: 0x8a8296 }));
  plaza.scale.set(34, 0.16, 84);
  plaza.position.set(CAMPUS_X0 + 17, 0.08, z0);
  root.add(plaza);
  const rug = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ map: logoTexture() }));
  rug.scale.set(12, 0.02, 12);
  rug.position.set(CAMPUS_X0 + 18, 0.17, z0);
  root.add(rug);

  const roofSign = new THREE.MeshBasicMaterial({ map: campusSignTexture(item.title), transparent: true });
  const doorSign = roofSign;
  const emblem = new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true });
  const tint = (c: string, l: number) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString();

  const towerX = CAMPUS_X0 + 42; // tower centre x
  const parts: Spec[] = [
    // main tower, facing the road
    { item, windows, rnd, W: 26, D: 24, H: 58, color: item.color, cx: towerX, cz: z0, rotY: -Math.PI / 2, sides: 'both', doorW: 4, sign: doorSign, strips: true, roofSign, emblem },
    // flanking towers
    { item, windows, rnd, W: 18, D: 22, H: 40, color: tint(item.color, 0.04), cx: towerX, cz: z0 - 24, rotY: -Math.PI / 2, sides: 'both', doorW: 3, sign: null, strips: true },
    { item, windows, rnd, W: 18, D: 22, H: 46, color: tint(item.color, -0.03), cx: towerX, cz: z0 + 24, rotY: -Math.PI / 2, sides: 'both', doorW: 3, sign: null, strips: true },
    // low wings framing the plaza, facing each other
    { item, windows, rnd, W: 22, D: 12, H: 26, color: tint(item.color, 0.06), cx: CAMPUS_X0 + 14, cz: z0 - 40, rotY: 0, sides: 'both', sign: null },
    { item, windows, rnd, W: 22, D: 12, H: 30, color: tint(item.color, 0.02), cx: CAMPUS_X0 + 14, cz: z0 + 40, rotY: Math.PI, sides: 'both', sign: null },
  ];
  for (const p of parts) {
    const { group, box } = createBuilding(p);
    root.add(group);
    boxes.push(box);
  }
  return { group: root, item, boxes };
}

/** Lamp positions along the campus branch road (added to the shared lamp instancing). */
export function branchLampSpots(z0: number): { x: number; z: number }[] {
  const spots: { x: number; z: number }[] = [];
  for (let x = 16; x < CAMPUS_X0; x += 14) {
    spots.push({ x, z: z0 - (CAMPUS_ROAD_HALF + 0.6) }, { x, z: z0 + (CAMPUS_ROAD_HALF + 0.6) });
  }
  return spots;
}

export function makeWindows(instances: WindowInstance[]): { mesh: THREE.InstancedMesh; material: THREE.MeshBasicMaterial } {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(unitPlane, material, instances.length);
  const lit = new THREE.Color(0xffd27a);
  const dark = new THREE.Color(0x3a4466);
  instances.forEach((w, i) => {
    mesh.setMatrixAt(i, w.matrix);
    mesh.setColorAt(i, w.lit ? lit : dark);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, material };
}
