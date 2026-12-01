import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Item } from '../content';
import { content } from '../content';
import { CAMPUS_X0, EDU_ROAD_LENGTH, type Box, type BuiltBuilding } from './buildings';
import { bridgeHeight } from './campus';
import { LOOP_HALF, ROADS, toWorld } from './layout';
import { Path, roundedSquare, yawFor } from './paths';
import { mulberry32 } from './rng';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

function paint(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

export type Gender = 'f' | 'm';
export type HairStyle = 'short' | 'long' | 'ponytail' | 'bun' | 'curly' | 'bald';
export type Outfit = 'tee' | 'shirt' | 'polo' | 'kurta' | 'hoodie' | 'blouse' | 'saree' | 'dress';
export type Bottom = 'trousers' | 'jeans' | 'shorts' | 'skirt' | 'long';

export interface PersonLook {
  shirt: number;
  pants: number;
  skin: number;
  hair: number;
  gender?: Gender;
  hairStyle?: HairStyle;
  outfit?: Outfit;
  bottom?: Bottom;
  /** Skirt / saree / dress colour (defaults to the shirt colour for dresses and sarees). */
  skirt?: number;
  beard?: boolean;
  moustache?: boolean;
  glasses?: boolean;
  sunglasses?: boolean;
  bag?: 'backpack' | 'handbag';
  bagColor?: number;
  lanyard?: boolean;
  shoes?: number;
  hat?: 'cap' | 'chef' | 'helmet' | 'beanie';
  hatColor?: number;
  apron?: number;
  /** Uniform details: belt colour, chest badge, shoulder radio, tie, epaulettes, cap badge. */
  uniform?: { belt: number; tie?: number; badge?: boolean; radio?: boolean; epaulettes?: boolean };
}
export interface Person {
  group: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
}

const BRIGHT = [0xe85d75, 0x4aa3df, 0xf2b84b, 0x5fbf8a, 0x9b7bd6, 0xf08a4b, 0x2f7f8f, 0xd9534f, 0xe86fa8, 0x3ab8a8];
const NEUTRAL = [0xeeeeee, 0x2b3445, 0x4a4f5c, 0xd8d2c6, 0x1f2a44, 0x7a6a58];
const PANTS = [0x2b3445, 0x3b3f4d, 0x4a3b2c, 0x1f2a44, 0x5a5f6b, 0x6b5b45];
const JEANS = [0x2f4b7c, 0x3a5a8c, 0x1f3354, 0x4a6a9a];
const SKINS = [0xf1c9a5, 0xd9a06f, 0xb7794b, 0x8a5a3a, 0x6b4328];
const HAIRS = [0x1a1410, 0x2a1d14, 0x3d2a1c, 0x111111, 0x6b4a2a];
const BAGS = [0x2f7f8f, 0xd9534f, 0x3a3f4d, 0xf2b84b, 0x6b4a2a];

/** A varied, believable passer-by: gender, hair, clothes, accessories, all drawn from Indian everyday dress. */
export function randomLook(rnd: () => number, gender?: Gender): PersonLook {
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const g: Gender = gender ?? (rnd() < 0.5 ? 'f' : 'm');
  const skin = pick(SKINS);
  const older = rnd() < 0.12;
  const hair = older ? 0x9a9a9a : pick(HAIRS);
  const look: PersonLook = { shirt: pick(BRIGHT), pants: pick(PANTS), skin, hair, gender: g, shoes: rnd() < 0.5 ? 0x1a1a22 : 0xf2f2f2 };
  const r = rnd();
  if (g === 'f') {
    look.hairStyle = pick<HairStyle>(['long', 'long', 'ponytail', 'bun', 'short', 'curly']);
    if (r < 0.28) { look.outfit = 'kurta'; look.bottom = 'long'; look.pants = pick(NEUTRAL); }
    else if (r < 0.4) { look.outfit = 'saree'; look.bottom = 'long'; look.skirt = pick(BRIGHT); look.shirt = pick(BRIGHT); }
    else if (r < 0.62) { look.outfit = 'blouse'; look.bottom = 'jeans'; look.pants = pick(JEANS); }
    else if (r < 0.78) { look.outfit = 'dress'; look.bottom = 'skirt'; look.skirt = look.shirt; }
    else if (r < 0.9) { look.outfit = 'tee'; look.bottom = 'skirt'; look.skirt = pick(PANTS); }
    else { look.outfit = 'hoodie'; look.bottom = 'jeans'; look.pants = pick(JEANS); }
    if (rnd() < 0.35) look.bag = 'handbag';
  } else {
    look.hairStyle = pick<HairStyle>(['short', 'short', 'short', 'curly', 'bald']);
    if (r < 0.32) { look.outfit = 'shirt'; look.bottom = 'trousers'; look.shirt = pick([...BRIGHT, ...NEUTRAL]); }
    else if (r < 0.56) { look.outfit = 'tee'; look.bottom = 'jeans'; look.pants = pick(JEANS); }
    else if (r < 0.68) { look.outfit = 'kurta'; look.bottom = 'long'; look.pants = pick(NEUTRAL); }
    else if (r < 0.78) { look.outfit = 'hoodie'; look.bottom = 'jeans'; look.pants = pick(JEANS); }
    else if (r < 0.9) { look.outfit = 'tee'; look.bottom = 'shorts'; }
    else { look.outfit = 'polo'; look.bottom = 'trousers'; }
    look.beard = rnd() < 0.38;
    look.moustache = !look.beard && rnd() < 0.3;
    if (rnd() < 0.2) look.hat = 'cap';
    if (rnd() < 0.3) look.bag = 'backpack';
  }
  if (rnd() < 0.18) look.glasses = true;
  else if (rnd() < 0.06) look.sunglasses = true;
  if (look.bag === 'backpack' || look.bag === 'handbag') look.bagColor = pick(BAGS);
  look.hatColor = pick(BRIGHT);
  return look;
}

/** A small low-poly person (forward = -z, ~1.75 m): a merged torso+head+clothing, plus swinging legs and arms. */
export function makePerson(look: PersonLook, scale = 1): Person {
  const gender = look.gender ?? 'm';
  const outfit = look.outfit ?? 'tee';
  const bottom = look.bottom ?? 'trousers';
  const hairStyle = look.hairStyle ?? 'short';
  const female = gender === 'f';
  const shoulder = female ? 0.4 : 0.44;
  const group = new THREE.Group();
  const skirted = bottom === 'skirt' || outfit === 'saree' || outfit === 'dress';
  const parts: THREE.BufferGeometry[] = [
    paint(box(shoulder, 0.58, female ? 0.23 : 0.25), look.shirt, 0, 1.16, 0),
    paint(box(0.12, 0.1, 0.12), look.skin, 0, 1.5, 0),
    paint(new THREE.SphereGeometry(female ? 0.135 : 0.14, 10, 8), look.skin, 0, 1.64, 0),
  ];
  if (female) parts.push(paint(box(0.38, 0.1, 0.23), look.shirt, 0, 0.9, 0)); // hips
  // face: eyes, a hint of mouth, glasses
  const eye = look.sunglasses ? 0x0a0a0c : 0x1a1410;
  parts.push(paint(box(0.03, 0.03, 0.014), eye, -0.05, 1.655, -0.138), paint(box(0.03, 0.03, 0.014), eye, 0.05, 1.655, -0.138), paint(box(0.05, 0.012, 0.012), female ? 0x9a3a4a : 0x6a3a30, 0, 1.595, -0.138));
  if (look.glasses) parts.push(paint(box(0.04, 0.034, 0.012), 0x2a2d35, -0.05, 1.656, -0.146), paint(box(0.04, 0.034, 0.012), 0x2a2d35, 0.05, 1.656, -0.146), paint(box(0.03, 0.01, 0.01), 0x2a2d35, 0, 1.662, -0.146));
  if (look.sunglasses) parts.push(paint(box(0.17, 0.04, 0.012), 0x14161c, 0, 1.656, -0.146));
  // facial hair: a softer brown than the head hair, hugging the jaw instead of masking the mouth
  const facial = new THREE.Color(look.hair).lerp(new THREE.Color(0x5a4636), 0.4).getHex();
  if (look.beard) parts.push(paint(box(0.12, 0.05, 0.04), facial, 0, 1.566, -0.12), paint(box(0.02, 0.07, 0.05), facial, -0.075, 1.6, -0.1), paint(box(0.02, 0.07, 0.05), facial, 0.075, 1.6, -0.1));
  if (look.moustache || look.beard) parts.push(paint(box(0.08, 0.018, 0.02), facial, 0, 1.612, -0.142));
  // hair
  // the hairline stops above the eyes (polar angle 0.42 pi); long styles add hair behind the head separately
  const cap = () => paint(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), look.hair, 0, 1.66, 0.012);
  if (hairStyle === 'short') parts.push(cap());
  else if (hairStyle === 'curly') parts.push(paint(new THREE.SphereGeometry(0.185, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), look.hair, 0, 1.675, 0.022));
  else if (hairStyle === 'long') parts.push(cap(), paint(box(0.3, 0.5, 0.1), look.hair, 0, 1.5, 0.11));
  else if (hairStyle === 'ponytail') parts.push(cap(), paint(new THREE.SphereGeometry(0.05, 6, 5), look.hair, 0, 1.68, 0.16), paint(box(0.05, 0.3, 0.05), look.hair, 0, 1.5, 0.19));
  else if (hairStyle === 'bun') parts.push(cap(), paint(new THREE.SphereGeometry(0.075, 8, 6), look.hair, 0, 1.8, 0.07));
  // clothing by outfit
  if (outfit === 'kurta') parts.push(paint(box(0.43, 0.34, 0.26), look.shirt, 0, 0.7, 0));
  if (outfit === 'shirt' || outfit === 'polo') parts.push(paint(box(0.18, 0.04, 0.14), 0xf4f4f4, 0, 1.465, -0.01));
  if (outfit === 'hoodie') parts.push(paint(box(0.28, 0.12, 0.13), look.shirt, 0, 1.49, 0.09), paint(box(0.22, 0.1, 0.02), look.shirt, 0, 0.98, -0.13));
  if (outfit === 'saree') parts.push(paint(box(0.12, 0.62, 0.29), look.skirt ?? look.shirt, -0.12, 1.12, 0.005), paint(box(0.4, 0.05, 0.27), look.skirt ?? look.shirt, 0, 0.88, 0));
  if (look.lanyard) parts.push(paint(box(0.05, 0.075, 0.012), 0xffffff, 0, 1.24, -0.13), paint(box(0.012, 0.18, 0.01), 0x2a8f86, 0, 1.31, -0.128));
  // skirt / dress / saree skirt: a flared cone over the legs
  if (skirted) {
    const hem = outfit === 'saree' ? 0.12 : outfit === 'dress' ? 0.38 : 0.45;
    const colour = look.skirt ?? look.shirt;
    parts.push(paint(new THREE.CylinderGeometry(0.17, outfit === 'saree' ? 0.2 : 0.26, 0.9 - hem, 12), colour, 0, (0.9 + hem) / 2, 0));
  }
  if (look.bag === 'backpack') parts.push(paint(box(0.3, 0.42, 0.13), look.bagColor ?? 0x2f7f8f, 0, 1.18, 0.19), paint(box(0.03, 0.4, 0.02), 0x15161c, -0.12, 1.2, -0.125), paint(box(0.03, 0.4, 0.02), 0x15161c, 0.12, 1.2, -0.125));
  if (look.bag === 'handbag') parts.push(paint(box(0.09, 0.2, 0.22), look.bagColor ?? 0x6b4a2a, 0.3, 0.95, 0), paint(box(0.012, 0.35, 0.012), 0x15161c, 0.27, 1.3, 0));
  if (look.apron) parts.push(paint(box(0.4, 0.4, 0.03), look.apron, 0, 1.06, -0.14));
  if (look.uniform) {
    const u = look.uniform;
    parts.push(paint(box(0.46, 0.07, 0.27), u.belt, 0, 0.9, 0), paint(box(0.07, 0.06, 0.02), 0xd9b648, 0, 0.9, -0.14));
    if (u.tie) parts.push(paint(box(0.06, 0.3, 0.02), u.tie, 0, 1.3, -0.128));
    if (u.badge) parts.push(paint(box(0.075, 0.09, 0.02), 0xd9b648, 0.11, 1.32, -0.128));
    if (u.radio) parts.push(paint(box(0.08, 0.13, 0.06), 0x15171c, -0.13, 1.28, -0.14), paint(box(0.015, 0.1, 0.015), 0x15171c, -0.15, 1.4, -0.14));
    if (u.epaulettes) parts.push(paint(box(0.12, 0.025, 0.2), 0x15171c, -0.17, 1.455, 0), paint(box(0.12, 0.025, 0.2), 0x15171c, 0.17, 1.455, 0));
  }
  if (look.hat === 'cap') parts.push(paint(box(0.3, 0.07, 0.3), look.hatColor ?? 0x2a5fb0, 0, 1.76, 0), paint(box(0.26, 0.03, 0.14), look.hatColor ?? 0x2a5fb0, 0, 1.74, -0.2), ...(look.uniform ? [paint(box(0.07, 0.07, 0.02), 0xd9b648, 0, 1.77, -0.155)] : []));
  if (look.hat === 'chef') parts.push(paint(new THREE.CylinderGeometry(0.15, 0.13, 0.26, 10), 0xffffff, 0, 1.86, 0));
  if (look.hat === 'helmet') {
    // an open-face riding helmet: a rounded shell with a white stripe, a tinted visor, a neck roll and a chin strap
    const shell = new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68);
    shell.scale(1, 0.96, 1.1);
    const col = look.hatColor ?? 0xc0392b;
    parts.push(
      paint(shell, col, 0, 1.665, 0.015),
      paint(box(0.04, 0.012, 0.34), 0xf4f4f4, 0, 1.849, 0.015),
      paint(box(0.205, 0.075, 0.03), 0x1a2430, 0, 1.655, -0.19),
      paint(box(0.22, 0.03, 0.05), 0x15161b, 0, 1.745, -0.196),
      paint(box(0.2, 0.05, 0.08), 0x15161b, 0, 1.55, 0.12),
      paint(box(0.012, 0.09, 0.012), 0x15161b, -0.085, 1.55, -0.04),
      paint(box(0.012, 0.09, 0.012), 0x15161b, 0.085, 1.55, -0.04),
    );
  }
  if (look.hat === 'beanie') parts.push(paint(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), look.hatColor ?? 0xd9534f, 0, 1.68, 0));
  const body = new THREE.Mesh(mergeGeometries(parts)!, mat);
  group.add(body);

  const limb = (geo: THREE.BufferGeometry, x: number, y: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(new THREE.Mesh(geo, mat));
    group.add(pivot);
    return pivot;
  };
  const shoes = look.shoes ?? 0x1a1a22;
  const legW = female ? 0.15 : 0.17;
  const shoe = paint(box(0.18, 0.08, 0.28), shoes, 0, -0.8, -0.04);
  const leg = () => {
    if (bottom === 'shorts') return mergeGeometries([paint(box(legW, 0.36, 0.2), look.pants, 0, -0.18, 0), paint(box(legW - 0.02, 0.4, 0.17), look.skin, 0, -0.56, 0), shoe])!;
    if (bottom === 'skirt' || outfit === 'dress') return mergeGeometries([paint(box(legW - 0.02, 0.8, 0.17), look.skin, 0, -0.4, 0), shoe])!;
    if (outfit === 'saree') return mergeGeometries([paint(box(legW, 0.8, 0.19), look.skirt ?? look.shirt, 0, -0.38, 0), shoe])!;
    return mergeGeometries([paint(box(legW, 0.8, 0.2), look.pants, 0, -0.38, 0), shoe])!;
  };
  const sleeveLen = outfit === 'tee' || outfit === 'polo' || outfit === 'blouse' || outfit === 'dress' ? 0.2 : 0.3;
  const arm = () => mergeGeometries([paint(box(0.11, sleeveLen, 0.13), look.shirt, 0, -sleeveLen / 2, 0), paint(box(0.1, 0.6 - sleeveLen, 0.12), look.skin, 0, -(sleeveLen + (0.6 - sleeveLen) / 2), 0)])!;
  const legL = limb(leg(), -0.11, 0.85);
  const legR = limb(leg(), 0.11, 0.85);
  const armL = limb(arm(), -shoulder / 2 - 0.06, 1.42);
  const armR = limb(arm(), shoulder / 2 + 0.06, 1.42);
  group.scale.setScalar(scale * (female ? 0.95 : 1));
  return { group, legL, legR, armL, armR };
}

/** What a friendly NPC says: shown as a normal info card (kicker / title / lines). */
export interface Talk {
  role: string;
  name: string;
  lines: string[];
}

interface RouteStop {
  x: number;
  z: number;
  wait: number;
  pose: 'stand' | 'look' | 'sit';
  /** What to face while waiting here (defaults to the walking direction). */
  face?: { x: number; z: number };
}

interface Npc {
  person: Person;
  path?: Path;
  s: number;
  dir: number;
  speed: number;
  phase: number;
  talk?: Talk;
  item?: Item;
  home?: { x: number; z: number };
  yaw: number;
  box?: Box;
  seated?: boolean;
  /** Seated at a laptop: arms rest on the keys and move a little. */
  typing?: boolean;
  /** Seated chatting over a coffee: relaxed arms with the odd gesture. */
  chat?: boolean;
  /** Scripted patrol: stand, look around, walk, sit. */
  route?: RouteStop[];
  ri?: number;
  rwait?: number;
  rmoving?: boolean;
  night: boolean; // ambient walker that heads home at night
}

export interface NpcHit {
  item: Item;
  distance: number;
  x: number;
  z: number;
}

const WALK_SPEED = 1.35;

const lapBase = new THREE.MeshLambertMaterial({ color: 0xb9bcc6 });
const lapDark = new THREE.MeshLambertMaterial({ color: 0x23262d });
const lapGlow = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });
const cupMat = new THREE.MeshLambertMaterial({ color: 0xf1eee7 });
const cupBox = new THREE.BoxGeometry(1, 1, 1);

/** A laptop (forward = -z: the screen is at the far side, its lit face toward +z, i.e. toward whoever sits at it). */
function makeLaptop(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(cupBox, lapBase);
  base.scale.set(0.34, 0.02, 0.23);
  base.position.y = 0.01;
  g.add(base);
  const keys = new THREE.Mesh(cupBox, lapDark);
  keys.scale.set(0.28, 0.005, 0.12);
  keys.position.set(0, 0.022, 0.02);
  g.add(keys);
  const screen = new THREE.Group();
  screen.position.set(0, 0.02, -0.11); // hinge at the back edge
  screen.rotation.x = -0.35; // leans back, away from the user
  const lid = new THREE.Mesh(cupBox, lapDark);
  lid.scale.set(0.34, 0.22, 0.012);
  lid.position.y = 0.11;
  screen.add(lid);
  const face = new THREE.Mesh(cupBox, lapGlow);
  face.scale.set(0.3, 0.18, 0.004);
  face.position.set(0, 0.11, 0.008); // the lit side faces the user (+z)
  screen.add(face);
  g.add(screen);
  return g;
}

export function createPeople(scene: THREE.Scene, boxes: Box[], buildings: BuiltBuilding[]) {
  const rnd = mulberry32(2024);
  const npcs: Npc[] = [];
  const root = new THREE.Group();
  scene.add(root);

  const addWalker = (path: Path, s: number, speed = WALK_SPEED * (0.8 + rnd() * 0.5), dir = 1, look = randomLook(rnd)): Npc => {
    const person = makePerson(look, 0.96 + rnd() * 0.1);
    root.add(person.group);
    const n: Npc = { person, path, s, dir, speed, phase: rnd() * 6, yaw: 0, night: rnd() < 0.5 };
    n.box = { minX: 1e5, maxX: 1e5, minZ: 1e5, maxZ: 1e5 }; // moves with the walker so you can't walk through them
    boxes.push(n.box);
    npcs.push(n);
    return n;
  };

  // ---- Ambient walkers: the two loop sidewalks, the park path ring, campus + college paths ----
  const ringLen = (R: number) => new Path(roundedSquare(R, 3, true), true).len;
  for (const [R, cw, count] of [[LOOP_HALF + 7.8, true, 4], [LOOP_HALF + 7.8, false, 3], [LOOP_HALF - 7.8, true, 2], [LOOP_HALF - 7.8, false, 2]] as [number, boolean, number][]) {
    const path = new Path(roundedSquare(R, 3, cw), true);
    for (let i = 0; i < count; i++) addWalker(path, (i / count) * path.len + rnd() * 6);
    void ringLen;
  }
  // park: a ring around the fountain plaza
  const parkRing = new Path(Array.from({ length: 40 }, (_, i) => ({ x: Math.cos((i / 40) * Math.PI * 2) * 9.6, z: Math.sin((i / 40) * Math.PI * 2) * 9.6 })), true);
  for (let i = 0; i < 3; i++) addWalker(parkRing, (i / 3) * parkRing.len, WALK_SPEED * 0.75, i % 2 ? 1 : -1);

  const campusPt = (u: number, v: number) => toWorld(ROADS.campus, CAMPUS_X0 + u, -30 + v);
  const line = (a: { x: number; z: number }, b: { x: number; z: number }) => new Path([a, b], false);
  const ping: [Path, number][] = [
    [line(campusPt(8, 6.6), campusPt(33, 6.6)), 1],
    [line(campusPt(33, -6.6), campusPt(8, -6.6)), 1],
    [line(campusPt(37, 1.1), campusPt(66, 1.1)), 1],
    [line(campusPt(66, -1.1), campusPt(37, -1.1)), 1],
    [line(campusPt(82, 6), campusPt(82, 18)), 1],
    [line(campusPt(40, -4.5), campusPt(40, -17)), 1],
  ];
  for (const [p, n] of ping) for (let i = 0; i < n; i++) addWalker(p, rnd() * p.len * 2, WALK_SPEED * 0.9);
  // roaming around the quad: along the cross path past the work pods, and around the logo monolith plaza
  const crossPath = line(campusPt(40, -19), campusPt(40, 16));
  for (let i = 0; i < 2; i++) addWalker(crossPath, rnd() * crossPath.len * 2, WALK_SPEED * 0.9);
  const plazaRing = new Path(Array.from({ length: 36 }, (_, i) => campusPt(70 + Math.cos((i / 36) * Math.PI * 2) * 9.6, Math.sin((i / 36) * Math.PI * 2) * 9.6)), true);
  for (let i = 0; i < 2; i++) addWalker(plazaRing, (i / 2) * plazaRing.len, WALK_SPEED * 0.8, i ? 1 : -1);
  const eduPt = (x: number, z: number) => toWorld(ROADS.edu, x, -z);
  const quad = line(eduPt(1.4, EDU_ROAD_LENGTH + 6), eduPt(1.4, EDU_ROAD_LENGTH + 26));
  for (let i = 0; i < 2; i++) addWalker(quad, rnd() * quad.len * 2, WALK_SPEED * 0.85, 1);

  // ---- Friendly locals: stand still, turn to face you, wave, and talk when you point at them ----
  const find = (id: string) => content.items.find((i) => i.id === id)!;
  const bi = (id: string) => content.items.findIndex((i) => i.id === id);
  const cafe = (lx: number, lz: number) => ({ x: 14 + -lz, z: -9 + lx }); // café frame: origin (14,-9), rotated -90 degrees
  const friendly = (pos: { x: number; z: number }, face: { x: number; z: number }, talk: Talk, look: PersonLook, opts: { seated?: boolean; wave?: boolean } = {}) => {
    const person = makePerson(look);
    person.group.position.set(pos.x, opts.seated ? -0.33 : 0, pos.z);
    root.add(person.group);
    const yaw = Math.atan2(-(face.x - pos.x), -(face.z - pos.z));
    person.group.rotation.y = yaw;
    const n: Npc = { person, s: 0, dir: 1, speed: 0, phase: rnd() * 6, talk, yaw, home: pos, seated: opts.seated, night: false };
    n.item = {
      id: `npc:${talk.name.toLowerCase()}`,
      district: '',
      road: '',
      side: 'end',
      at: 0,
      kicker: talk.role,
      title: talk.name,
      body: talk.lines,
      color: '#3ad6c0',
      height: 2,
    };
    if (!opts.seated) {
      n.box = { minX: pos.x - 0.35, maxX: pos.x + 0.35, minZ: pos.z - 0.35, maxZ: pos.z + 0.35 };
      boxes.push(n.box);
    }
    npcs.push(n);
    return n;
  };

  const loopSouthWalk = { x: 21, z: 23 };
  friendly(loopSouthWalk, { x: 27, z: 30 }, {
    role: 'Local · Guide',
    name: 'Maya',
    lines: [
      'Welcome to alto’s city! Every building here is a piece of his story: school, jobs, projects, skills and home.',
      'Press M for the map, V to open details on whatever you point at, Space to jump. The progress bar at the bottom jumps you between districts.',
    ],
  }, { shirt: 0xe84a10, pants: 0x2f4b7c, skin: 0xd9a06f, hair: 0x1a1410, gender: 'f', hairStyle: 'long', outfit: 'blouse', bottom: 'jeans', lanyard: true, bag: 'handbag', bagColor: 0x6b4a2a }, { wave: true });

  const bar = cafe(0.2, -3.9);
  friendly({ x: bar.x, z: bar.z }, { x: 14 - 5.5, z: -9 + 0.2 }, {
    role: 'Café · Barista',
    name: 'Ravi',
    lines: ['Fresh brews, baked daily. Take a seat on the terrace: the fountain is best at dusk.', 'The café wall out back is covered in graffiti: coffee, travel and code, the three things that keep the city running.'],
  }, { shirt: 0xf1eee7, pants: 0x2b3445, skin: 0xb7794b, hair: 0x111111, gender: 'm', outfit: 'shirt', beard: true, hat: 'cap', hatColor: 0x2a8f86, apron: 0x7a4b2a });

  // The security guard patrols: stands his post and looks around, steps into the booth to sit, comes out, strolls up the
  // avenue and back.
  const post = campusPt(5.2, 6.4);
  const door = campusPt(4, 8.4);
  const seat = campusPt(4.2, 11.0);
  const deskLook = campusPt(4.2, 13);
  const guard = friendly(post, campusPt(5.2, 0), {
    role: 'CodeFascia · Security',
    name: 'Suresh',
    lines: [
      'This is the CodeFascia campus. Alto founded it in January 2022: an independent software team building mobile and web products for clients.',
      'Walk up the avenue: the quad, the pool and the amphitheatre are open to visitors. The big tower at the end is HQ.',
    ],
  }, {
    shirt: 0x7ea3d8,
    pants: 0x1f2a44,
    skin: 0x8a5a3a,
    hair: 0x111111,
    gender: 'm',
    outfit: 'shirt',
    moustache: true,
    hat: 'cap',
    hatColor: 0x1f2a44,
    uniform: { belt: 0x15171c, tie: 0x1f2a44, badge: true, radio: true, epaulettes: true },
  });
  const at = (p: { x: number; z: number }, wait: number, pose: RouteStop['pose'], face?: { x: number; z: number }): RouteStop => ({ x: p.x, z: p.z, wait, pose, face });
  guard.route = [
    at(post, 8, 'look', campusPt(5.2, 0)),
    at(door, 0.6, 'stand', seat),
    at(seat, 11, 'sit', deskLook),
    at(door, 0.6, 'stand', post),
    at(campusPt(13, 6.6), 6, 'look', campusPt(13, 0)),
    at(campusPt(24, 6.6), 5, 'look', campusPt(24, 0)),
    at(campusPt(13, 6.6), 0.5, 'stand'),
  ];
  guard.ri = 0;
  guard.rwait = 6;
  guard.rmoving = false;

  const student = eduPt(3.6, EDU_ROAD_LENGTH + 12);
  friendly(student, eduPt(1.4, EDU_ROAD_LENGTH + 4), {
    role: 'College · Student',
    name: 'Anu',
    lines: [find('igcas').body[0], 'Alto studied a Bachelor of Computer Applications with Artificial Intelligence here, 2020 – 2023.'],
  }, { shirt: 0xf2b84b, pants: 0xeeeeee, skin: 0xd9a06f, hair: 0x1a1410, gender: 'f', hairStyle: 'ponytail', outfit: 'kurta', bottom: 'long', bag: 'backpack', bagColor: 0x2f7f8f, lanyard: true });

  const proj = toWorld(ROADS.north, -8.4, -(find('projects').at + 8));
  friendly(proj, toWorld(ROADS.north, -12, -(find('projects').at + 8)), {
    role: 'Studio · Tester',
    name: 'Pooja',
    lines: ['The glass cabinets show four apps Alto built: Word Bombs, CodeFascia, English Mastery and Medilink.', 'Look at the building and press V to open each one: the stack, the features and the repositories.'],
  }, { shirt: 0x9b7bd6, pants: 0x2b3445, skin: 0xd9a06f, hair: 0x2a1d14, gender: 'f', hairStyle: 'bun', outfit: 'kurta', bottom: 'long', glasses: true });

  // customers at the café's indoor tables
  for (const [lx, lz, tx, tz, shirt] of [[4.25, 0.6, 3.4, 0.6, 0x4aa3df], [-0.35, 1.6, -1.2, 1.6, 0xe85d75]] as [number, number, number, number, number][]) {
    const p = cafe(lx, lz);
    const t = cafe(tx, tz);
    friendly(p, t, { role: 'Café · Regular', name: shirt === 0x4aa3df ? 'Joel' : 'Nisha', lines: ['Best flat white in the city. Don’t tell the barista I said that.'] }, { ...randomLook(rnd, shirt === 0x4aa3df ? 'm' : 'f'), shirt }, { seated: true });
  }

  // people at the quad's outdoor pods and the coffee kiosk tables: laptops only for those who brought one
  const sitter = (u: number, v: number, tu: number, tv: number, o: { laptop?: boolean; cup?: boolean; chat?: boolean; seatY?: number; tableY?: number }) => {
    const pos = campusPt(u, v);
    const face = campusPt(tu, tv);
    const person = makePerson(randomLook(rnd));
    person.group.position.set(pos.x, o.seatY ?? -0.27, pos.z);
    const yaw = Math.atan2(-(face.x - pos.x), -(face.z - pos.z));
    person.group.rotation.y = yaw;
    root.add(person.group);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const ty = o.tableY ?? 0.82;
    if (o.laptop) {
      const lap = makeLaptop();
      lap.position.set(pos.x + fx * 0.5, ty, pos.z + fz * 0.5);
      lap.rotation.y = yaw;
      root.add(lap);
    }
    if (o.cup) {
      const cup = new THREE.Mesh(cupBox, cupMat);
      cup.scale.set(0.07, 0.1, 0.07);
      cup.position.set(pos.x + fx * 0.5 + fz * 0.28, ty + 0.05, pos.z + fz * 0.5 - fx * 0.28);
      root.add(cup);
    }
    npcs.push({ person, s: 0, dir: 1, speed: 0, phase: rnd() * 6, yaw, seated: true, typing: !!o.laptop, chat: !!o.chat, night: false });
  };
  for (const [U, V, seats] of [
    [45, -9, [[-1, -1.1, 'lap'], [1, 0.1, 'chat']]],
    [45, 9, [[1, 1.1, 'lap']]],
    [65, -9, [[-1, 0.1, 'lap'], [1, -1.1, 'chat']]],
    [65, 9, [[-1, 1.1, 'lap']]],
  ] as [number, number, [number, number, string][]][]) {
    for (const [sx, dv, kind] of seats) sitter(U + sx * 0.95, V + dv, U, V + dv, kind === 'lap' ? { laptop: true, cup: rnd() < 0.6 } : { cup: true, chat: true });
  }
  // coffee kiosk: the barista, plus two people chatting over coffee
  const kiosk = campusPt(67.5, 21.0);
  friendly(kiosk, campusPt(67.5, 15), {
    role: 'Coffee Break · Barista',
    name: 'Kiran',
    lines: ['Coffee, tea and a few bites. Grab a stool at the counter or a table under the umbrellas.', 'The work pods by the pool are free to use: bring a laptop, or just sit and talk. Vending machines are round the side if the queue is long.'],
  }, { shirt: 0x2a8f86, pants: 0x23262d, skin: 0xd9a06f, hair: 0x2a1d14, gender: 'f', hairStyle: 'ponytail', outfit: 'tee', hat: 'cap', hatColor: 0x23262d, apron: 0x7a4b2a });
  sitter(65.65, 15.6, 66.5, 15.6, { cup: true, chat: true, seatY: -0.35, tableY: 0.81 });
  sitter(67.35, 15.6, 66.5, 15.6, { cup: true, chat: true, seatY: -0.35, tableY: 0.81 });
  sitter(72.85, 15.6, 72, 15.6, { cup: true, chat: true, seatY: -0.35, tableY: 0.81 });

  // Mechanic outside the garage (set once we know where the garage is).
  const homeB = buildings[bi('home')];
  const garage = homeB?.zones?.find((z) => z.id === 'garage');
  if (garage) {
    const gb = garage.box;
    const gx = (gb.minX + gb.maxX) / 2;
    const gz = (gb.minZ + gb.maxZ) / 2;
    // stand just outside the opening: the garage faces the home road's centre line (z = 0 axis on the east side)
    const out = { x: gx, z: gb.maxZ + 2.2 };
    friendly(out, { x: gx, z: gb.maxZ - 6 }, {
      role: 'Modifikasi Cartel · Mechanic',
      name: 'Joe',
      lines: ['Four rides inside: a 2010 Swift, a 2005 Škoda Octavia vRS Mk1, a Yamaha FZ25 and a 2023 KTM ADV390.', 'Walk right in. The gamer den, living room, kitchen and bedroom are all open too.'],
    }, { shirt: 0xc0392b, pants: 0x23262d, skin: 0xb7794b, hair: 0x111111, gender: 'm', outfit: 'shirt', beard: true, moustache: false, hat: 'cap', hatColor: 0xc0392b });
    void gz;
  }

  const turnTo = (n: Npc, target: number, rate: number, dt: number) => {
    let d = target - n.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    n.yaw += d * Math.min(1, dt * rate);
    n.person.group.rotation.y = n.yaw;
  };
  /** Scripted patrol: walk between stops, pause to look around or sit, and stop to greet you when you come close. */
  function patrol(n: Npc, dt: number, t: number, px: number, pz: number): void {
    const g = n.person.group;
    const route = n.route!;
    const stop = route[n.ri!];
    const pos = n.home!;
    const dxp = px - pos.x;
    const dzp = pz - pos.z;
    const nearPlayer = Math.hypot(dxp, dzp) < 5.5;
    let walking = false;
    let sitting = false;
    let greeting = false;
    if (nearPlayer) {
      // greet: face the player and wave (the patrol resumes when they leave)
      turnTo(n, Math.atan2(-dxp, -dzp), 5, dt);
      greeting = true;
      sitting = !n.rmoving && stop.pose === 'sit';
    } else if (n.rmoving) {
      const dx = stop.x - pos.x;
      const dz = stop.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) {
        n.rmoving = false;
        n.rwait = stop.wait;
      } else {
        const step = Math.min(dist, 1.35 * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        turnTo(n, Math.atan2(-dx, -dz), 8, dt);
        walking = true;
      }
    } else {
      n.rwait = (n.rwait ?? 0) - dt;
      sitting = stop.pose === 'sit';
      const face = stop.face ?? { x: pos.x + Math.sin(n.yaw) * -1, z: pos.z - Math.cos(n.yaw) };
      const base = Math.atan2(-(face.x - pos.x), -(face.z - pos.z));
      // 'look' sweeps the head and shoulders around the post
      turnTo(n, stop.pose === 'look' ? base + Math.sin(t * 0.7 + n.phase) * 1.0 : base, 4, dt);
      if (n.rwait <= 0) {
        n.ri = (n.ri! + 1) % route.length;
        n.rmoving = true;
      }
    }
    g.position.set(pos.x, sitting ? -0.3 : 0, pos.z);
    if (walking) g.position.y += Math.abs(Math.sin(t * 6.2 + n.phase)) * 0.03;
    const swing = walking ? Math.sin(t * 6.2 + n.phase) * 0.55 : 0;
    n.person.legL.rotation.x = sitting ? 1.5 : swing;
    n.person.legR.rotation.x = sitting ? 1.5 : -swing;
    n.person.armL.rotation.x = sitting ? 0.9 : -swing * 0.8;
    if (greeting) {
      n.person.armR.rotation.x = -2.5;
      n.person.armR.rotation.z = Math.sin(t * 7 + n.phase) * 0.5;
    } else {
      n.person.armR.rotation.x = sitting ? 0.9 : swing * 0.8;
      n.person.armR.rotation.z = 0;
    }
    // keep the collision box and the card anchor on him
    if (n.box) {
      n.box.minX = pos.x - 0.35;
      n.box.maxX = pos.x + 0.35;
      n.box.minZ = pos.z - 0.35;
      n.box.maxZ = pos.z + 0.35;
    }
  }

  // ---- Per-frame ----
  const tmp = new THREE.Vector3();
  function update(dt: number, px: number, pz: number, night: number): void {
    const t = performance.now() / 1000;
    for (const n of npcs) {
      const g = n.person.group;
      if (n.path) {
        // ambient walker
        g.visible = !(n.night && night > 0.65) && Math.hypot(g.position.x - px, g.position.z - pz) < 50; // far walkers aren't drawn
        if (!g.visible) {
          if (n.box) n.box.minX = n.box.maxX = 1e5;
          continue;
        }
        const len = n.path.len;
        const dist = Math.hypot(g.position.x - px, g.position.z - pz);
        const hold = dist < 1.3;
        if (!hold) n.s += n.speed * dt * n.dir;
        let s = n.s;
        let dir = n.dir;
        if (!n.path.closed) {
          const m = ((s % (2 * len)) + 2 * len) % (2 * len);
          s = m <= len ? m : 2 * len - m;
          dir = m <= len ? 1 : -1;
          dir *= n.dir;
        }
        const p = n.path.at(s);
        g.position.set(p.x, bridgeHeight(p.x, p.z), p.z);
        const hx = p.hx * (n.path.closed ? n.dir : dir);
        const hz = p.hz * (n.path.closed ? n.dir : dir);
        const target = yawFor(hx, hz);
        let d = target - n.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        n.yaw += d * Math.min(1, dt * 8);
        g.rotation.y = n.yaw;
        const swing = hold ? 0 : Math.sin(t * 6.2 + n.phase) * 0.55;
        n.person.legL.rotation.x = swing;
        n.person.legR.rotation.x = -swing;
        n.person.armL.rotation.x = -swing * 0.8;
        n.person.armR.rotation.x = swing * 0.8;
        g.position.y += Math.abs(Math.sin(t * 6.2 + n.phase)) * (hold ? 0 : 0.03);
        if (n.box) {
          n.box.minX = p.x - 0.35;
          n.box.maxX = p.x + 0.35;
          n.box.minZ = p.z - 0.35;
          n.box.maxZ = p.z + 0.35;
        }
      } else if (n.route) {
        patrol(n, dt, t, px, pz);
      } else if (n.typing) {
        const p = n.person;
        p.legL.rotation.x = p.legR.rotation.x = 1.5;
        p.armL.rotation.x = 1.15 + Math.sin(t * 9 + n.phase) * 0.06;
        p.armR.rotation.x = 1.15 + Math.sin(t * 8 + n.phase * 2) * 0.06;
        p.group.children[0].rotation.x = -0.1; // leaning in toward the screen
      } else if (n.chat) {
        const p = n.person;
        p.legL.rotation.x = p.legR.rotation.x = 1.5;
        p.armL.rotation.x = 0.85 + Math.sin(t * 1.3 + n.phase) * 0.2;
        p.armR.rotation.x = 0.85 + Math.sin(t * 1.1 + n.phase * 3) * 0.25;
        p.armR.rotation.z = Math.sin(t * 0.9 + n.phase) * 0.12;
      } else if (n.home) {
        // friendly local: face the player when near, wave hello
        const dx = px - n.home.x;
        const dz = pz - n.home.z;
        const dist = Math.hypot(dx, dz);
        const near = dist < 9 && !n.seated;
        if (near) {
          const target = Math.atan2(-dx, -dz);
          let d = target - n.yaw;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          n.yaw += d * Math.min(1, dt * 4);
          g.rotation.y = n.yaw;
        }
        const idle = Math.sin(t * 1.6 + n.phase);
        n.person.legL.rotation.x = n.seated ? 1.5 : 0;
        n.person.legR.rotation.x = n.seated ? 1.5 : 0;
        n.person.armL.rotation.x = n.seated ? 0.7 : idle * 0.05;
        if (near && dist < 8 && n.talk) {
          n.person.armR.rotation.x = -2.5;
          n.person.armR.rotation.z = Math.sin(t * 7 + n.phase) * 0.5;
        } else {
          n.person.armR.rotation.x = n.seated ? 0.7 : -idle * 0.05;
          n.person.armR.rotation.z = 0;
        }
      }
    }
    void tmp;
  }

  const hitRoots = npcs.filter((n) => n.talk && !n.seated);
  const ray = new THREE.Raycaster();
  /** Friendly local under the ray (screen-centre ray from the camera), if within `maxDist`. */
  function gaze(camera: THREE.Camera, maxDist: number): NpcHit | null {
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    ray.far = maxDist;
    let best: NpcHit | null = null;
    for (const n of hitRoots) {
      const hit = ray.intersectObject(n.person.group, true)[0];
      if (hit && (!best || hit.distance < best.distance)) best = { item: n.item!, distance: hit.distance, x: n.home!.x, z: n.home!.z };
    }
    return best;
  }
  return { update, gaze };
}
