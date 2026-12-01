import * as THREE from 'three';
import type { Item } from '../content';
import { mulberry32 } from './rng';

export const STREET_HALF = 9.5; // distance from street centre to building fronts
export const BUILDING_DEPTH = 13;
export const EDU_ROAD_LENGTH = 30; // the Education road ends at the college gate
export const CAMPUS_X0 = 30;
/** The CodeFascia compound beyond the gate: how deep (along the branch road) and how wide (each side of its axis). */
export const CAMPUS_DEPTH = 110;
export const CAMPUS_HALF_W = 48; // where the campus branch road ends and the plaza begins
export const CAMPUS_ROAD_HALF = 4;

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitPlane = new THREE.PlaneGeometry(1, 1);
const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
const sphere = new THREE.SphereGeometry(1, 10, 8);
const ACCENT = '#5eead4';

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional: the obstacle only exists above this height (m), so a crouching walker can pass beneath it (e.g. a net). */
  minY?: number;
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

const FONT = 'Inter, "Inter Fallback", system-ui, -apple-system, "Segoe UI", sans-serif';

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

export function logoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  drawLogo(c.getContext('2d')!, 0, 0, 512);
  return toTexture(c);
}

/** Company sign: logo + name, no section label. */
export function campusSignTexture(name: string): THREE.CanvasTexture {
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

/** goSTOPS brand colours, from the logo. */
const GO = { yellow: '#f2c94c', teal: '#6bbfbf', sky: '#6bc4e8', indigo: '#6b63b0', crimson: '#d94468', orange: '#e99a4a' };
const GO_CYCLE = [GO.yellow, GO.teal, GO.sky, GO.indigo, GO.crimson, GO.orange];

/** The goSTOPS hand: a yellow spiral sun with five coloured fingers. (s = overall size in px) */
function drawGoHand(g: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const fingers: [number, number, number, number, string][] = [
    // [angle from straight-up (deg), length, width, start radius, colour]
    [-108, 0.42, 0.13, 0.3, GO.teal],
    [-76, 0.5, 0.16, 0.33, GO.sky],
    [-36, 0.62, 0.16, 0.36, GO.indigo],
    [-3, 0.68, 0.15, 0.37, GO.crimson],
    [48, 0.34, 0.13, 0.36, GO.orange],
  ];
  const sunX = cx;
  const sunY = cy + s * 0.12;
  for (const [deg, len, wid, r0, col] of fingers) {
    const a = (deg * Math.PI) / 180;
    const mid = r0 + len / 2;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(sunX + Math.sin(a) * mid * s, sunY - Math.cos(a) * mid * s, (wid / 2) * s, (len / 2) * s, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = GO.yellow;
  g.beginPath();
  g.arc(sunX, sunY, 0.4 * s, 0, Math.PI * 2);
  g.fill();
  // white spiral cut into the sun
  g.strokeStyle = '#fffdf6';
  g.lineWidth = 0.075 * s;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const ang = -0.6 + t * Math.PI * 4.2;
    const rad = (0.04 + t * 0.26) * s;
    const x = sunX + Math.cos(ang) * rad;
    const y = sunY + Math.sin(ang) * rad;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
}

/** "goSTOPS" wordmark: yellow italic "go", then S T O P S in the logo's colours. */
function drawGoWordmark(g: CanvasRenderingContext2D, centerX: number, y: number, size: number): void {
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const letters: [string, string][] = [['S', GO.teal], ['T', GO.sky], ['O', GO.indigo], ['P', GO.crimson], ['S', GO.orange]];
  g.font = `italic 800 ${size * 0.78}px ${FONT}`;
  const goW = g.measureText('go').width;
  g.font = `800 ${size}px ${FONT}`;
  const total = goW + letters.reduce((w, [ch]) => w + g.measureText(ch).width, 0);
  let px = centerX - total / 2;
  g.font = `italic 800 ${size * 0.78}px ${FONT}`;
  g.fillStyle = GO.yellow;
  g.fillText('go', px, y + size * 0.08);
  px += goW;
  g.font = `800 ${size}px ${FONT}`;
  for (const [ch, col] of letters) {
    g.fillStyle = col;
    g.fillText(ch, px, y);
    px += g.measureText(ch).width;
  }
}

function gostopsTexture(kind: 'panel' | 'wordmark' | 'hand'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const wide = kind !== 'hand';
  c.width = wide ? 1024 : 512;
  c.height = wide ? 256 : 512;
  const g = c.getContext('2d')!;
  if (kind === 'panel') {
    g.fillStyle = '#fbf8ef';
    g.beginPath();
    g.roundRect(6, 6, 1012, 244, 36);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = GO.yellow;
    g.stroke();
    drawGoHand(g, 150, 118, 190);
    drawGoWordmark(g, 640, 128, 130);
  } else if (kind === 'wordmark') {
    g.fillStyle = '#fbf8ef';
    g.beginPath();
    g.roundRect(6, 6, 1012, 244, 36);
    g.fill();
    drawGoWordmark(g, 512, 128, 170);
  } else {
    drawGoHand(g, 282, 324, 330); // sized to fit (the crimson finger was clipped) and offset so the whole hand is centred
  }
  return toTexture(c);
}

/** Roof sign for an IT-services firm: dark panel, bold name, tracked descriptor. */
/** One seamless strip of big skill chips for the LED ticker; `repeat.x` is set by the caller to the visible fraction. */
function skillStrip(label: string, chips: [string, string, string][]): THREE.CanvasTexture {
  const H = 128;
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = `800 58px ${FONT}`;
  const pad = 36;
  const gap = 22;
  const widths = chips.map(([t]) => probe.measureText(t).width + pad * 2);
  probe.font = `700 40px ${FONT}`;
  const labelW = probe.measureText(label).width + 60;
  const W = Math.ceil(labelW + gap + widths.reduce((a, b) => a + b + gap, 0) + 30);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#060d14';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  let x = 0;
  g.fillStyle = '#5fe0f0';
  g.font = `700 40px ${FONT}`;
  g.fillText(label + '  \u25B8', x + labelW / 2, H / 2 + 2);
  x += labelW + gap;
  chips.forEach(([text, bg, fg], i) => {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(x, 14, widths[i], H - 28, 18);
    g.fill();
    g.fillStyle = fg;
    g.font = `800 58px ${FONT}`;
    g.fillText(text, x + widths[i] / 2, H / 2 + 3);
    x += widths[i] + gap;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const SKILL_ROWS: { label: string; chips: [string, string, string][] }[] = [
  { label: 'MOBILE', chips: [['FLUTTER', '#02569b', '#fff'], ['DART', '#0175c2', '#fff'], ['ANDROID', '#3ddc84', '#06260f'], ['iOS', '#6b7280', '#fff'], ['XCODE', '#147efb', '#fff']] },
  { label: 'STATE & ARCHITECTURE', chips: [['GETX', '#8a2be2', '#fff'], ['BLOC', '#3b82f6', '#fff'], ['PROVIDER', '#4a86e8', '#fff'], ['CLEAN ARCHITECTURE', '#2f3542', '#fff'], ['DDD', '#4b5363', '#fff'], ['SOLID', '#6cb33f', '#fff']] },
  { label: 'BACKEND & DATA', chips: [['FIREBASE', '#ffca28', '#2a1f00'], ['REST API', '#e5e7eb', '#111'], ['FASTAPI', '#009688', '#fff'], ['HIVE', '#f5c242', '#2a1f00'], ['SQLITE', '#0b6a9b', '#fff'], ['DIO', '#00b4ab', '#042a28'], ['WEBSOCKETS', '#7c4dff', '#fff'], ['MYSQL', '#00758f', '#fff'], ['AWS', '#ff9900', '#1b1100']] },
  { label: 'WORKFLOW', chips: [['GITHUB', '#24292f', '#fff'], ['BITBUCKET', '#0052cc', '#fff'], ['JIRA', '#2684ff', '#fff'], ['VS CODE', '#007acc', '#fff'], ['CURSOR', '#26272b', '#fff'], ['VISUAL STUDIO', '#5c2d91', '#fff']] },
  { label: 'PERFORMANCE', chips: [['STARTUP SPEED', '#e8435a', '#fff'], ['CACHING', '#ff9a3d', '#2a1600'], ['OFFLINE-FIRST', '#2d86c4', '#fff'], ['OFFLINE SYNC', '#3b8a52', '#fff']] },
  { label: 'INTEGRATIONS & SECURITY', chips: [['PUSH', '#ff6f91', '#2b0a14'], ['DEEP LINKS', '#8e75f0', '#fff'], ['RAZORPAY', '#0c2451', '#fff'], ['CASHFREE', '#00c389', '#032a1d'], ['SECURE STORAGE', '#4b5363', '#fff'], ['CERT PINNING', '#2f3542', '#fff'], ['OBFUSCATION', '#1c1f26', '#fff'], ['LTR · RTL', '#f2b84b', '#2a1f00']] },
  { label: 'RELEASE & INSIGHTS', chips: [['GITHUB ACTIONS', '#2088ff', '#fff'], ['REMOTE CONFIG', '#ffa611', '#2a1900'], ['FEATURE FLAGS', '#5fbf8a', '#06260f'], ['A/B TESTS', '#e86fa8', '#fff'], ['PLAY STORE', '#01875f', '#fff'], ['APP STORE', '#0d84ff', '#fff'], ['CRASHLYTICS', '#ffa611', '#2a1900'], ['MIXPANEL', '#7856ff', '#fff'], ['POSTHOG', '#f9bd2b', '#2a1f00'], ['CLARITY', '#0078d4', '#fff']] },
  { label: 'DESIGN & AI', chips: [['FIGMA', '#f24e1e', '#fff'], ['RIVE', '#1d1d1d', '#fff'], ['CANVA', '#00c4cc', '#04282b'], ['DRIBBBLE', '#ea4c89', '#fff'], ['CLAUDE', '#d97757', '#fff'], ['CLAUDE CODE', '#bd5d3a', '#fff'], ['CHATGPT', '#10a37f', '#fff'], ['GEMINI', '#8e75f0', '#fff']] },
];

/**
 * A lit display cabinet holding a phone mockup of one app. The screen cycles through up to four real screenshots if
 * `public/apps/<app-slug>/1.png … 4.png` exist; otherwise through generated placeholder screens.
 */
interface Cabinet {
  texture: THREE.CanvasTexture;
  draw: () => void;
  step: () => void;
}
const cabinets: Cabinet[] = [];
let cabinetTimer = 0;

function appCabinetTexture(title: string, i: number): THREE.CanvasTexture {
  const pal = [['#ff9a3d', '#e8435a'], ['#3ad6c0', '#2d6fd6'], ['#b57bff', '#ff6fa8'], ['#5ee08a', '#2cc4d9']][i % 4];
  const c = document.createElement('canvas');
  c.width = 288;
  c.height = 352;
  const g = c.getContext('2d')!;
  const texture = new THREE.CanvasTexture(c);
  const images: HTMLImageElement[] = [];
  let frame = Math.floor(Math.random() * 3);

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  for (let n = 1; n <= 4; n++) {
    const img = new Image();
    img.onload = () => {
      images.push(img);
      draw();
    };
    img.src = `${import.meta.env.BASE_URL}apps/${slug}/${n}.png`;
  }

  const SX = 72;
  const SY = 34;
  const SW = 144;
  const SH = 284;
  const screens: ((x: number, y: number, w: number, h: number) => void)[] = [
    (x, y, w) => {
      // home: avatar + rows
      g.fillStyle = 'rgba(255,255,255,0.88)';
      g.beginPath();
      g.arc(x + w / 2, y + 70, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      for (let r = 0; r < 3; r++) {
        g.beginPath();
        g.roundRect(x + 14, y + 198 + r * 24, w - 28, 16, 8);
        g.fill();
      }
    },
    (x, y, w) => {
      // dashboard: bars + line
      g.fillStyle = 'rgba(255,255,255,0.2)';
      g.beginPath();
      g.roundRect(x + 12, y + 40, w - 24, 110, 10);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      [0.4, 0.7, 0.5, 0.9, 0.6].forEach((v, k) => g.fillRect(x + 24 + k * 22, y + 140 - v * 90, 14, v * 90));
      g.fillStyle = 'rgba(255,255,255,0.25)';
      for (let r = 0; r < 3; r++) {
        g.beginPath();
        g.roundRect(x + 14, y + 170 + r * 30, w - 28, 22, 8);
        g.fill();
      }
    },
    (x, y, w, h) => {
      // card grid + bottom nav
      g.fillStyle = 'rgba(255,255,255,0.28)';
      for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) {
        g.beginPath();
        g.roundRect(x + 12 + k * ((w - 36) / 2 + 12), y + 52 + r * 84, (w - 36) / 2, 72, 12);
        g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x, y + h - 36, w, 36);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(x + 20 + k * ((w - 40) / 3), y + h - 18, 6, 0, Math.PI * 2);
        g.fill();
      }
    },
  ];

  function draw(): void {
    g.fillStyle = '#10131c';
    g.fillRect(0, 0, 288, 352);
    g.strokeStyle = '#ffb347';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 282, 346);
    g.fillStyle = '#05060a';
    g.beginPath();
    g.roundRect(64, 22, 160, 308, 22);
    g.fill();
    g.save();
    g.beginPath();
    g.roundRect(SX, SY, SW, SH, 14);
    g.clip();
    if (images.length) {
      const img = images[frame % images.length];
      const k = Math.max(SW / img.width, SH / img.height); // cover
      g.drawImage(img, SX + (SW - img.width * k) / 2, SY + (SH - img.height * k) / 2, img.width * k, img.height * k);
    } else {
      const grad = g.createLinearGradient(0, SY, 0, SY + SH);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(1, pal[1]);
      g.fillStyle = grad;
      g.fillRect(SX, SY, SW, SH);
      screens[frame % screens.length](SX, SY, SW, SH);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let size = 28;
      g.font = `800 ${size}px ${FONT}`;
      while (g.measureText(title).width > 124 && size > 14) {
        size -= 2;
        g.font = `800 ${size}px ${FONT}`;
      }
      g.fillText(title, SX + SW / 2, SY + 142);
    }
    g.restore();
    g.fillStyle = '#05060a';
    g.beginPath();
    g.roundRect(120, 38, 48, 10, 5);
    g.fill();
    texture.needsUpdate = true;
  }
  draw();
  cabinets.push({
    texture,
    draw,
    step: () => {
      frame++;
      draw();
    },
  });
  if (!cabinetTimer) cabinetTimer = window.setInterval(() => cabinets.forEach((cab) => cab.step()), 3500);
  return texture;
}

function officeSignTexture(name: string, descriptor: string, accent = '#3ad6c0'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0c1622';
  g.beginPath();
  g.roundRect(6, 6, 1012, 244, 30);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = accent;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  let size = 118;
  g.font = `800 ${size}px ${FONT}`;
  while (g.measureText(name).width > 900 && size > 40) {
    size -= 4;
    g.font = `800 ${size}px ${FONT}`;
  }
  g.fillText(name, 512, 100);
  g.fillStyle = accent;
  g.font = `600 52px ${FONT}`;
  g.fillText(descriptor.split('').join(' '), 512, 190);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Spec {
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
  /** Optional brand theme: coloured fins, top band and awning stripes. */
  theme?: 'gostops' | 'office' | 'studio' | 'lab';
  emblemSize?: number;
  roofSignW?: number;
}

export function createBuilding(spec: Spec): { group: THREE.Group; box: Box } {
  const { item, windows, rnd, W, D, H } = spec;
  const group = new THREE.Group();
  // Office towers get near-continuous glass ribbons floor by floor; other buildings get a punched-window grid.
  const office = spec.theme === 'office' || spec.theme === 'studio' || spec.theme === 'lab';
  const colStep = office ? 2.2 : 2.4;
  const rowStep = office ? 3.0 : 2.8;
  const rowStart = office ? 5.0 : 7.6;
  const paneScale = office ? new THREE.Vector3(2.0, 1.9, 1) : new THREE.Vector3(1.2, 1.6, 1);
  const base = new THREE.Color(spec.color);
  const glowK = 0; // walls are shaded by the scene lighting, like every other building
  const lam = (c: THREE.Color) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: glowK });
  const wall = lam(base);
  const top = lam(base.clone().offsetHSL(0, -0.05, -0.02));
  const trim = lam(base.clone().offsetHSL(0, -0.1, -0.18));
  const accentMat = new THREE.MeshBasicMaterial({ color: ACCENT });
  const dark2 = new THREE.MeshLambertMaterial({ color: 0x23262d });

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
  door.scale.set(spec.doorW ?? 1.8, office ? 3.2 : 2.8, 0.2);
  door.position.set(0, 1.4, D / 2 + 0.12); // front face stands clear of the plinth (D/2 + 0.15), so they don't z-fight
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

  if (spec.theme === 'gostops') {
    const mats = GO_CYCLE.map((col) => new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.85 }));
    // coloured fins between the window columns
    const cols = Math.max(2, Math.floor((W - 2) / 2.4));
    for (let c = 0; c < cols - 1; c++) {
      const fin = new THREE.Mesh(unitBox, mats[c % mats.length]);
      const finH = H - 7.2;
      fin.scale.set(0.34, finH, 0.14);
      fin.position.set((c - (cols - 1) / 2) * 2.4 + 1.2, 6.9 + finH / 2, D / 2 + 0.09);
      group.add(fin);
    }
    // a band of the six colours along the top edge, and stripes on the awning
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(unitBox, mats[i]);
      seg.scale.set(W / 6, 0.55, 0.3);
      seg.position.set(-W / 2 + (i + 0.5) * (W / 6), H - 0.3, D / 2 + 0.12);
      group.add(seg);
      const aw = new THREE.Mesh(unitBox, mats[i]);
      const awW = Math.min(W * 0.7, 14);
      aw.scale.set(awW / 6, 0.3, 0.1);
      aw.position.set(-awW / 2 + (i + 0.5) * (awW / 6), 3.2, D / 2 + 1.62);
      group.add(aw);
    }
  }

  if (spec.theme === 'office') {
    const accentGlow = new THREE.MeshLambertMaterial({ color: 0x3ad6c0, emissive: 0x3ad6c0, emissiveIntensity: 0.9 });
    const slab = new THREE.MeshLambertMaterial({ color: 0xcfd6dc, emissive: 0xcfd6dc, emissiveIntensity: 0.25 });
    // floor slabs (spandrels) between the glass ribbons
    for (let y = rowStart - rowStep / 2 + rowStep; y < H - 0.5; y += rowStep) {
      const f = new THREE.Mesh(unitBox, slab);
      f.scale.set(W + 0.1, 0.24, 0.2);
      f.position.set(0, y, D / 2 + 0.06);
      group.add(f);
    }
    // glass lobby and a teal-edged canopy
    const lobby = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ color: 0x2a5a7a, transparent: true, opacity: 0.55 }));
    lobby.scale.set(W - 1.2, 3.4, 1);
    lobby.position.set(0, 2.2, D / 2 + 0.07);
    group.add(lobby);
    const edge = new THREE.Mesh(unitBox, accentGlow);
    edge.scale.set(Math.min(W * 0.7, 14), 0.12, 0.12);
    edge.position.set(0, 3.28, D / 2 + 1.62);
    group.add(edge);
    // roof crown + a satellite dish, antenna mast and a small plant room
    const crown = new THREE.Mesh(unitBox, accentGlow);
    crown.scale.set(W + 0.3, 0.3, D + 0.3);
    crown.position.set(0, H + 0.15, 0);
    group.add(crown);
    const dishBase = new THREE.Mesh(unitCyl, trim);
    dishBase.scale.set(0.2, 1.4, 0.2);
    dishBase.position.set(W * 0.28, H + 0.9, -D * 0.15);
    group.add(dishBase);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8ecef, emissive: 0xe8ecef, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
    dish.scale.set(1.5, 0.7, 1.5);
    dish.position.set(W * 0.28, H + 1.8, -D * 0.15);
    dish.rotation.x = -0.9;
    group.add(dish);
    const mast = new THREE.Mesh(unitCyl, trim);
    mast.scale.set(0.16, 7, 0.16);
    mast.position.set(-W * 0.3, H + 3.8, D * 0.1);
    group.add(mast);
    const beacon = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xff4d4d }));
    beacon.scale.set(0.22, 0.22, 0.22);
    beacon.position.set(-W * 0.3, H + 7.4, D * 0.1);
    group.add(beacon);
  }

  if (spec.theme === 'lab') {
    const cyan = 0x5fe0f0;
    const glowCyan = new THREE.MeshLambertMaterial({ color: cyan, emissive: cyan, emissiveIntensity: 0.95 });
    const slab = new THREE.MeshLambertMaterial({ color: 0xcfd6dc, emissive: 0xcfd6dc, emissiveIntensity: 0.25 });
    for (let y = rowStart - rowStep / 2 + rowStep; y < H - 0.5; y += rowStep) {
      const f = new THREE.Mesh(unitBox, slab);
      f.scale.set(W + 0.1, 0.24, 0.2);
      f.position.set(0, y, D / 2 + 0.06);
      group.add(f);
    }
    // LED ticker wall across the middle floors: rows of big skill chips scrolling like a market board
    const wallW = Math.min(W - 3, 10);
    const rowH = 1.05;
    const wallH = rowH * SKILL_ROWS.length + 0.3;
    const wallY = 10.2;
    const back = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ color: 0x03080d }));
    back.scale.set(wallW, wallH, 1);
    back.position.set(0, wallY, D / 2 + 0.15);
    group.add(back);
    const rows = SKILL_ROWS.map((row, i) => {
      const tex = skillStrip(row.label, row.chips);
      const visible = Math.min(1, (128 * (wallW / rowH)) / tex.image.width);
      tex.repeat.x = visible;
      const m = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: tex }));
      m.scale.set(wallW - 0.1, rowH - 0.1, 1);
      m.position.set(0, wallY + wallH / 2 - 0.15 - rowH * (i + 0.5), D / 2 + 0.17);
      group.add(m);
      return { tex, speed: (i % 2 ? -1 : 1) * (150 + i * 35) };
    });
    back.onBeforeRender = () => {
      const t = performance.now() / 1000;
      for (const r of rows) r.tex.offset.x = (((t * r.speed) / r.tex.image.width) % 1 + 1) % 1;
    };
    for (const [w, h, x, y] of [[wallW + 0.5, 0.14, 0, wallY + wallH / 2 + 0.07], [wallW + 0.5, 0.14, 0, wallY - wallH / 2 - 0.07], [0.14, wallH + 0.28, -wallW / 2 - 0.07, wallY], [0.14, wallH + 0.28, wallW / 2 + 0.07, wallY]] as [number, number, number, number][]) {
      const e = new THREE.Mesh(unitBox, glowCyan);
      e.scale.set(w, h, 0.16);
      e.position.set(x, y, D / 2 + 0.14);
      group.add(e);
    }
    // glass lobby with a cyan-edged canopy
    const lobby = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ color: 0x2a5a7a, transparent: true, opacity: 0.55 }));
    lobby.scale.set(W - 1.2, 3.4, 1);
    lobby.position.set(0, 2.2, D / 2 + 0.07);
    group.add(lobby);
    const edge = new THREE.Mesh(unitBox, glowCyan);
    edge.scale.set(Math.min(W * 0.7, 14), 0.12, 0.12);
    edge.position.set(0, 3.28, D / 2 + 1.62);
    group.add(edge);
    // roof crown, a stack of rooftop units and a mast with a beacon
    const crown = new THREE.Mesh(unitBox, glowCyan);
    crown.scale.set(W + 0.3, 0.3, D + 0.3);
    crown.position.set(0, H + 0.15, 0);
    group.add(crown);
    for (const [ux, uz] of [[-W * 0.28, -D * 0.2], [W * 0.05, -D * 0.25]] as [number, number][]) {
      const u = new THREE.Mesh(unitBox, trim);
      u.scale.set(2.4, 1.1, 1.8);
      u.position.set(ux, H + 0.85, uz);
      group.add(u);
      const fan = new THREE.Mesh(unitCyl, dark2);
      fan.scale.set(0.6, 0.1, 0.6);
      fan.position.set(ux, H + 1.45, uz);
      group.add(fan);
    }
    const mast = new THREE.Mesh(unitCyl, trim);
    mast.scale.set(0.16, 6, 0.16);
    mast.position.set(W * 0.3, H + 3.3, D * 0.1);
    group.add(mast);
    const beacon = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xff4d4d }));
    beacon.scale.set(0.22, 0.22, 0.22);
    beacon.position.set(W * 0.3, H + 6.4, D * 0.1);
    group.add(beacon);
  }

  if (spec.theme === 'studio') {
    const amber = 0xffb347;
    const glowAmber = new THREE.MeshLambertMaterial({ color: amber, emissive: amber, emissiveIntensity: 0.9 });
    const slab = new THREE.MeshLambertMaterial({ color: 0xd9d4cc, emissive: 0xd9d4cc, emissiveIntensity: 0.22 });
    for (let y = rowStart - rowStep / 2 + rowStep; y < H - 0.5; y += rowStep) {
      const f = new THREE.Mesh(unitBox, slab);
      f.scale.set(W + 0.1, 0.24, 0.2);
      f.position.set(0, y, D / 2 + 0.06);
      group.add(f);
    }
    // showroom: lit display cabinets with the four apps on the ground floor, either side of the door
    const apps = (item.sections ?? []).slice(0, 4);
    const cabX = [-6.1, -3.4, 3.4, 6.1];
    apps.forEach((sec, i) => {
      const cab = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: appCabinetTexture(sec.title, i) }));
      cab.scale.set(1.8, 2.2, 1);
      cab.position.set(cabX[i], 2.15, D / 2 + 0.2);
      group.add(cab);
    });
    const edge = new THREE.Mesh(unitBox, glowAmber);
    edge.scale.set(Math.min(W * 0.7, 14), 0.12, 0.12);
    edge.position.set(0, 3.28, D / 2 + 1.62);
    group.add(edge);
    // timber battens screening the right half of the upper floors
    const woodMat = new THREE.MeshLambertMaterial({ color: 0xc79663, emissive: 0xc79663, emissiveIntensity: 0.3 });
    const bx: number[] = [];
    for (let x = 0.6; x < W / 2 - 0.9; x += 0.55) bx.push(x);
    const battens = new THREE.InstancedMesh(unitBox, woodMat, bx.length);
    const bm = new THREE.Matrix4();
    const bh = H - 5.4;
    bx.forEach((x, i) => battens.setMatrixAt(i, bm.compose(new THREE.Vector3(x, 4.5 + bh / 2, D / 2 + 0.17), new THREE.Quaternion(), new THREE.Vector3(0.18, bh, 0.22))));
    group.add(battens);
    // rooftop terrace: glass parapet, planters with shrubs, string lights
    const glassRail = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: 0.35, depthWrite: false }));
    glassRail.scale.set(W - 0.4, 0.9, 0.08);
    glassRail.position.set(0, H + 0.45, D / 2 - 0.2);
    group.add(glassRail);
    const capRail = new THREE.Mesh(unitBox, glowAmber);
    capRail.scale.set(W - 0.3, 0.07, 0.14);
    capRail.position.set(0, H + 0.93, D / 2 - 0.2);
    group.add(capRail);
    const planter = lam(new THREE.Color(0x6b4a34));
    const leaf = new THREE.MeshLambertMaterial({ color: 0x3b8a52 });
    for (const px of [-5.6, -2.8, 2.8, 5.6]) {
      const pot = new THREE.Mesh(unitBox, planter);
      pot.scale.set(1.8, 0.6, 0.9);
      pot.position.set(px, H + 0.3, D / 2 - 1.2);
      group.add(pot);
      for (let k = 0; k < 3; k++) {
        const bush = new THREE.Mesh(sphere, leaf);
        bush.scale.set(0.55, 0.5, 0.55);
        bush.position.set(px + (k - 1) * 0.6, H + 0.85, D / 2 - 1.2);
        group.add(bush);
      }
    }
    const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const b = new THREE.Mesh(sphere, bulb);
      b.scale.set(0.09, 0.09, 0.09);
      b.position.set(-W / 2 + 1 + t * (W - 2), H + 2.3 - Math.sin(t * Math.PI) * 0.5, D / 2 - 2.4);
      group.add(b);
    }
    for (const px of [-W / 2 + 1, W / 2 - 1]) {
      const post = new THREE.Mesh(unitCyl, trim);
      post.scale.set(0.08, 2.3, 0.08);
      post.position.set(px, H + 1.15, D / 2 - 2.4);
      group.add(post);
    }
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
    roofSign.scale.set(spec.roofSignW ?? 20, (spec.roofSignW ?? 20) / 4, 1);
    roofSign.position.set(0, H + (office ? 4.2 : 3.2), D / 2 - 1);
    group.add(roofSign);
  }
  if (spec.emblem) {
    const emblem = new THREE.Mesh(unitPlane, spec.emblem);
    emblem.scale.set(spec.emblemSize ?? 10, spec.emblemSize ?? 10, 1);
    emblem.position.set(0, H * 0.66, D / 2 + 0.22);
    group.add(emblem);
  }

  group.position.set(spec.cx, 0, spec.cz);
  group.rotation.y = spec.rotY;
  group.updateMatrixWorld(true);

  // Windows on the front face, plus the requested side faces.
  const addFace = (faceW: number, localPos: (u: number, y: number) => THREE.Vector3, faceRotY: number) => {
    const cols = Math.max(2, Math.floor((faceW - (office ? 1.2 : 2)) / colStep));
    for (let y = rowStart; y < H - 1; y += rowStep) {
      for (let c = 0; c < cols; c++) {
        const u = (c - (cols - 1) / 2) * colStep;
        const m = new THREE.Matrix4().compose(
          localPos(u, y),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, faceRotY, 0)),
          paneScale,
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
  const themed = item.theme === 'gostops';
  const { group, box } = createBuilding({
    item,
    windows,
    rnd,
    W,
    D,
    H: item.height,
    color: themed ? '#6b63b0' : item.color, // the logo's indigo, darkened, so the colourful accents pop
    cx,
    cz,
    rotY,
    sides,
    ...(item.theme === 'office'
      ? {
          theme: 'office' as const,
          sign: null, // the title lives on the roof only
          roofSign: new THREE.MeshBasicMaterial({ map: officeSignTexture(item.title.split(' ')[0].toUpperCase(), (item.title.split(' ').slice(1).join(' ') || '').toUpperCase()), transparent: true }),
          roofSignW: 12,
        }
      : {}),
    ...(item.theme === 'lab'
      ? {
          theme: 'lab' as const,
          sign: null,
          roofSign: new THREE.MeshBasicMaterial({ map: officeSignTexture('WHAT I WORK WITH', 'TOOLS & TECH', '#5fe0f0'), transparent: true }),
          roofSignW: 13,
        }
      : {}),
    ...(item.theme === 'studio'
      ? {
          theme: 'studio' as const,
          sign: null,
          roofSign: new THREE.MeshBasicMaterial({ map: officeSignTexture("THINGS I'VE BUILT", 'APPS & PLATFORMS', '#ffb347'), transparent: true }),
          roofSignW: 13,
        }
      : {}),
    ...(themed
      ? {
          theme: 'gostops' as const,
          sign: null, // the title lives on the roof only
          roofSign: new THREE.MeshBasicMaterial({ map: gostopsTexture('wordmark'), transparent: true }),
          roofSignW: 10,
          emblem: new THREE.MeshBasicMaterial({ map: gostopsTexture('hand'), transparent: true }),
          emblemSize: 9.5,
        }
      : {}),
  });
  const root = new THREE.Group();
  root.add(group);
  return { group: root, item, boxes: [box] };
}

/** The Indian national flag: saffron / white / green with the 24-spoke Ashoka Chakra. */
function indiaFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 450;
  c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ff9933';
  g.fillRect(0, 0, 450, 100);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 100, 450, 100);
  g.fillStyle = '#138808';
  g.fillRect(0, 200, 450, 100);
  g.strokeStyle = '#000080';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(225, 150, 40, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.beginPath();
    g.moveTo(225, 150);
    g.lineTo(225 + Math.cos(a) * 40, 150 + Math.sin(a) * 40);
    g.stroke();
  }
  g.fillStyle = '#000080';
  g.beginPath();
  g.arc(225, 150, 7, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Gate sign: "Indira Gandhi Group of Institutions" with a small crest. */
function collegeGateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b1233';
  g.beginPath();
  g.roundRect(6, 6, 1012, 244, 30);
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#e8c36a';
  g.stroke();
  // crest: open book under a star
  g.fillStyle = '#e8c36a';
  g.beginPath();
  g.arc(128, 128, 78, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1b1233';
  g.beginPath();
  g.arc(128, 128, 66, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e8c36a';
  g.beginPath();
  g.moveTo(80, 140);
  g.quadraticCurveTo(104, 120, 128, 140);
  g.quadraticCurveTo(152, 120, 176, 140);
  g.lineTo(176, 172);
  g.quadraticCurveTo(152, 152, 128, 172);
  g.quadraticCurveTo(104, 152, 80, 172);
  g.closePath();
  g.fill();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const b = a + Math.PI / 5;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * 30, 92 + Math.sin(a) * 30);
    g.lineTo(128 + Math.cos(b) * 12, 92 + Math.sin(b) * 12);
    g.lineTo(128 + Math.cos(a + (2 * Math.PI) / 5) * 30, 92 + Math.sin(a + (2 * Math.PI) / 5) * 30);
    g.fill();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = `800 82px ${FONT}`;
  g.fillText('INDIRA GANDHI', 608, 98);
  g.fillStyle = '#e8c36a';
  g.font = `700 50px ${FONT}`;
  g.fillText('GROUP OF INSTITUTIONS', 608, 180);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The college: a gateway at the end of the Education road, then a central lawn quad with paths, a flagpole, benches and
 * trees, framed by a main block at the back and two wings along the sides. Built in the road's street-local frame
 * (the road runs along -z and ends at z = -EDU_ROAD_LENGTH).
 */
export function buildCollege(item: Item, index: number, windows: WindowInstance[]): BuiltBuilding {
  const rnd = mulberry32(index * 7919 + 13);
  const root = new THREE.Group();
  const boxes: Box[] = [];
  const L = EDU_ROAD_LENGTH;
  const at = (x: number, z: number, hx: number, hz: number) => boxes.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
  const lit = (color: number, k = 0.35) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k });
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], p: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(...s);
    m.position.set(...p);
    root.add(m);
    return m;
  };
  const stone = lit(0xbdb6a8, 0.45);

  // ---- Gateway across the end of the road ----
  const gz = -(L + 1.5);
  const pillar = lit(0x3b2d5c, 0.45);
  for (const x of [-10.6, 10.6]) {
    mesh(unitBox, pillar, [1.8, 8.7, 1.6], [x, 4.35, gz]);
    mesh(unitBox, lit(0xe8c36a, 0.6), [2.2, 0.35, 1.9], [x, 8.88, gz]);
    at(x, gz, 1, 1);
  }
  mesh(unitBox, pillar, [22.6, 1.8, 1.3], [0, 7.6, gz]);
  mesh(unitBox, lit(0xe8c36a, 0.6), [19, 0.2, 0.2], [0, 6.6, gz + 0.7]);
  mesh(unitPlane, new THREE.MeshBasicMaterial({ map: collegeGateTexture(), transparent: true }), [16, 4, 1], [0, 8.85, gz + 0.72]);

  // ---- Quad: lawn, paths, plaza, flagpole ----
  const z0 = -(L + 5); // front edge of the lawn
  const depth = 26;
  const zc = z0 - depth / 2;
  const lawn = mesh(unitPlane, lit(0x2f6a46, 0.45), [28, depth, 1], [0, 0.015, zc]);
  lawn.rotation.x = -Math.PI / 2;
  mesh(unitBox, stone, [4.2, 0.05, depth + 8], [0, 0.04, z0 - depth / 2 + 1]); // central path, gate to main block
  mesh(unitBox, stone, [28, 0.05, 3], [0, 0.04, zc]); // cross path
  mesh(cyl, lit(0xd3ccbc, 0.5), [4.2, 0.06, 4.2], [0, 0.045, zc]);
  mesh(cyl, lit(0x8d8579, 0.5), [1.1, 0.5, 1.1], [0, 0.3, zc]); // monument base
  mesh(cyl, lit(0xf1eee7, 0.6), [0.07, 9, 0.07], [0, 4.6, zc]); // flagpole
  // The flag ripples in the wind: a travelling wave that grows toward the free edge, pinned at the pole.
  const flagGeo = new THREE.PlaneGeometry(1, 1, 18, 8);
  const flagPos = flagGeo.attributes.position as THREE.BufferAttribute;
  const flagBase = Float32Array.from(flagPos.array);
  const flag = mesh(flagGeo, new THREE.MeshBasicMaterial({ map: indiaFlagTexture(), side: THREE.DoubleSide }), [2.55, 1.7, 1], [1.4, 8.1, zc]);
  flag.frustumCulled = false;
  flag.onBeforeRender = () => {
    const t = performance.now() / 1000;
    for (let i = 0; i < flagPos.count; i++) {
      const bx = flagBase[i * 3];
      const by = flagBase[i * 3 + 1];
      const u = bx + 0.5; // 0 at the pole, 1 at the free edge
      const w = Math.sin(u * 7 - t * 4.2 + by * 1.6) * 0.1 + Math.sin(u * 3.1 - t * 2.3) * 0.04;
      flagPos.setXYZ(i, bx - u * u * 0.04 * (1 + Math.sin(t * 3 + u * 5)), by - u * 0.04, w * u * 1.6);
    }
    flagPos.needsUpdate = true;
  };
  at(0, zc, 1.3, 1.3);

  // ---- Buildings ----
  const tint = (l: number) => '#' + new THREE.Color(item.color).offsetHSL(0, 0, l).getHexString();
  const H = item.height;
  const parts = [
    // main block, facing the road
    { W: 26, D: 12, H: H + 3, cx: 0, cz: z0 - depth - 6, rotY: 0, color: item.color, sign: undefined as undefined | null, doorW: 3.2 },
    // wings, facing the quad
    { W: 22, D: 12, H: H - 1, cx: -20, cz: z0 - 14, rotY: Math.PI / 2, color: tint(0.06), sign: null, doorW: 2.4 },
    { W: 22, D: 12, H: H - 2, cx: 20, cz: z0 - 14, rotY: -Math.PI / 2, color: tint(0.03), sign: null, doorW: 2.4 },
  ];
  for (const p of parts) {
    const { group, box } = createBuilding({ item, windows, rnd, W: p.W, D: p.D, H: p.H, color: p.color, cx: p.cx, cz: p.cz, rotY: p.rotY, sides: 'none', sign: p.sign, doorW: p.doorW });
    root.add(group);
    boxes.push(box);
  }

  // ---- Trees and benches on the lawn ----
  const trunkM = new THREE.MeshLambertMaterial({ color: 0x4a3626 });
  const leafM = new THREE.MeshLambertMaterial({ color: 0x3b8a52 });
  for (const sx of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = sx * (8.5 + (i % 2) * 1.2);
      const z = z0 - 5 - i * 7;
      const sc = 0.9 + rnd() * 0.5;
      mesh(cyl, trunkM, [0.16 * sc, 1.6 * sc, 0.16 * sc], [x, 0.8 * sc, z]);
      mesh(sphere, leafM, [1.4 * sc, 1.3 * sc, 1.4 * sc], [x, 2.6 * sc, z]);
      at(x, z, 0.9, 0.9);
    }
  const seat = lit(0x6b4a2a, 0.5);
  for (const sx of [-1, 1])
    for (const dz of [-5.5, 5.5]) {
      mesh(unitBox, seat, [0.5, 0.1, 1.8], [sx * 3.6, 0.45, zc + dz]);
      mesh(unitBox, seat, [0.08, 0.5, 1.8], [sx * 3.85, 0.78, zc + dz]);
      at(sx * 3.7, zc + dz, 0.5, 1.0);
    }

  const inside: Box = { minX: -26, maxX: 26, minZ: z0 - depth - 12, maxZ: gz + 1 };
  return { group: root, item, boxes, inside };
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
