import type { District } from '../content';
import type { BuiltBuilding } from '../scene/buildings';
import { CAMPUS_DEPTH, CAMPUS_HALF_W, CAMPUS_X0 } from '../scene/buildings';
import { INNER_HALF, LOOP_HALF, MAP, ROADS, toWorld } from '../scene/layout';
import { CAFE_BOX, GATE_X } from '../scene/park';
import { h } from './dom';

// Map extents in world metres (x right, z down) and the resolution of the pre-rendered map.
const X0 = MAP.x0;
const X1 = MAP.x1;
const Z0 = MAP.z0;
const Z1 = MAP.z1;
const PPM = 4; // pixels per metre in the static map
const INNER = INNER_HALF;

/** Where each district's button sits on the full map (world metres). */
const ANCHORS: Record<string, { x: number; z: number }> = {
  education: { x: 14, z: LOOP_HALF + ROADS.edu.length - 2 },
  experience: { x: -(LOOP_HALF + ROADS.exp.length * 0.55), z: -9 },
  projects: { x: -13, z: -(LOOP_HALF + 27) },
  codefascia: { x: 0, z: Z0 + 9 },
  skills: { x: 14, z: -(LOOP_HALF + 27) },
  home: { x: LOOP_HALF + 32, z: -(LOOP_HALF + 20) },
};

export interface MinimapDeps {
  buildings: BuiltBuilding[];
  districts: District[];
  onJump: (districtId: string) => void;
  /** Called when the full map opens / closes (the caller frees / recaptures the mouse). */
  onToggle: (open: boolean) => void;
}

type IconKind = 'cap' | 'briefcase' | 'code' | 'layers' | 'home' | 'tower' | 'cafe' | 'drop' | 'gate';

const ICON_BY_ID: Record<string, IconKind> = {
  igcas: 'cap',
  webskie: 'briefcase',
  gostops: 'briefcase',
  projects: 'code',
  skills: 'layers',
  home: 'home',
  'codefascia-co': 'tower',
};
const COLOR_BY_ID: Record<string, string> = { home: '#e0793a', skills: '#2a7f9a', 'codefascia-co': '#2f6fc4' };

interface Marker {
  x: number;
  z: number;
  kind: IconKind;
  color: string;
}

/** A round badge with a white glyph. `r` is the badge radius in canvas pixels. */
function drawIcon(g: CanvasRenderingContext2D, kind: IconKind, cx: number, cy: number, r: number, color: string): void {
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = Math.max(1.5, r * 0.12);
  g.strokeStyle = '#ffffff';
  g.stroke();
  const u = r * 0.56; // glyph unit
  g.scale(u, u);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const poly = (pts: [number, number][], fill = true) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    if (fill) g.fill();
    else g.stroke();
  };
  g.lineWidth = 0.2;
  switch (kind) {
    case 'cap':
      poly([[0, -0.7], [1.05, -0.15], [0, 0.4], [-1.05, -0.15]]);
      poly([[-0.55, 0.2], [0, 0.5], [0.55, 0.2], [0.55, 0.7], [0, 0.95], [-0.55, 0.7]]);
      g.beginPath();
      g.moveTo(0.95, -0.1);
      g.lineTo(0.95, 0.55);
      g.stroke();
      break;
    case 'briefcase':
      g.beginPath();
      g.roundRect(-0.95, -0.3, 1.9, 1.2, 0.2);
      g.fill();
      g.lineWidth = 0.22;
      g.beginPath();
      g.moveTo(-0.38, -0.3);
      g.lineTo(-0.38, -0.65);
      g.lineTo(0.38, -0.65);
      g.lineTo(0.38, -0.3);
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = 0.14;
      g.beginPath();
      g.moveTo(-0.95, 0.28);
      g.lineTo(0.95, 0.28);
      g.stroke();
      break;
    case 'code':
      g.lineWidth = 0.24;
      g.beginPath();
      g.moveTo(-0.35, -0.6);
      g.lineTo(-0.95, 0);
      g.lineTo(-0.35, 0.6);
      g.moveTo(0.35, -0.6);
      g.lineTo(0.95, 0);
      g.lineTo(0.35, 0.6);
      g.moveTo(0.18, -0.72);
      g.lineTo(-0.18, 0.72);
      g.stroke();
      break;
    case 'layers':
      poly([[0, -0.95], [1, -0.5], [0, -0.05], [-1, -0.5]]);
      g.lineWidth = 0.2;
      g.beginPath();
      g.moveTo(-1, 0.05);
      g.lineTo(0, 0.5);
      g.lineTo(1, 0.05);
      g.moveTo(-1, 0.58);
      g.lineTo(0, 1.03);
      g.lineTo(1, 0.58);
      g.stroke();
      break;
    case 'home':
      poly([[-1.05, -0.05], [0, -0.95], [1.05, -0.05]]);
      g.fillRect(-0.72, -0.05, 1.44, 0.95);
      g.fillStyle = color;
      g.fillRect(-0.2, 0.3, 0.4, 0.6);
      break;
    case 'tower':
      g.fillRect(-0.95, -0.05, 0.55, 0.95);
      g.fillRect(-0.28, -0.95, 0.56, 1.9);
      g.fillRect(0.4, -0.4, 0.55, 1.35);
      g.fillStyle = color;
      for (const [x, y] of [[-0.12, -0.6], [-0.12, -0.15], [-0.12, 0.3], [-0.12, 0.65]]) g.fillRect(x, y, 0.24, 0.16);
      break;
    case 'cafe':
      g.beginPath();
      g.moveTo(-0.8, -0.15);
      g.lineTo(0.5, -0.15);
      g.lineTo(0.4, 0.55);
      g.quadraticCurveTo(-0.15, 0.85, -0.7, 0.55);
      g.closePath();
      g.fill();
      g.lineWidth = 0.2;
      g.beginPath();
      g.arc(0.52, 0.2, 0.28, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      g.lineWidth = 0.13;
      for (const x of [-0.5, -0.15, 0.2]) {
        g.beginPath();
        g.moveTo(x, -0.4);
        g.bezierCurveTo(x - 0.2, -0.6, x + 0.2, -0.75, x, -0.95);
        g.stroke();
      }
      break;
    case 'drop':
      g.beginPath();
      g.moveTo(0, -0.95);
      g.bezierCurveTo(0.9, 0.05, 0.85, 0.95, 0, 0.95);
      g.bezierCurveTo(-0.85, 0.95, -0.9, 0.05, 0, -0.95);
      g.fill();
      break;
    case 'gate':
      g.lineWidth = 0.3;
      g.beginPath();
      g.moveTo(-0.8, 0.9);
      g.lineTo(-0.8, -0.1);
      g.arc(0, -0.1, 0.8, Math.PI, 0);
      g.lineTo(0.8, 0.9);
      g.stroke();
      break;
  }
  g.restore();
}

function polygon(g: CanvasRenderingContext2D, pts: { x: number; z: number }[]): void {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo((p.x - X0) * PPM, (p.z - Z0) * PPM) : g.moveTo((p.x - X0) * PPM, (p.z - Z0) * PPM)));
  g.closePath();
}

/** Renders the whole city once: roads, park, buildings, café, gate. */
function renderStatic(buildings: BuiltBuilding[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = (X1 - X0) * PPM;
  c.height = (Z1 - Z0) * PPM;
  const g = c.getContext('2d')!;
  g.fillStyle = '#171428';
  g.fillRect(0, 0, c.width, c.height);

  // Park, paths, plaza and fountain.
  g.fillStyle = '#245a3c';
  g.fillRect((-INNER - X0) * PPM, (-INNER - Z0) * PPM, INNER * 2 * PPM, INNER * 2 * PPM);
  g.fillStyle = '#b9b2a4';
  g.fillRect((-INNER - X0) * PPM, (-2.5 - Z0) * PPM, INNER * 2 * PPM, 5 * PPM);
  g.fillRect((-2.5 - X0) * PPM, (-INNER - Z0) * PPM, 5 * PPM, INNER * 2 * PPM);
  g.beginPath();
  g.arc((0 - X0) * PPM, (0 - Z0) * PPM, 10 * PPM, 0, Math.PI * 2);
  g.fillStyle = '#d3ccbc';
  g.fill();
  g.beginPath();
  g.arc((0 - X0) * PPM, (0 - Z0) * PPM, 4.4 * PPM, 0, Math.PI * 2);
  g.fillStyle = '#62c6f0';
  g.fill();

  // Roads: loop sides (extended to fill the corners) and branches.
  g.fillStyle = '#3d4152';
  for (const r of Object.values(ROADS)) {
    if (r.kind === 'virtual') continue;
    const a = r.kind === 'loop' ? 6 : 0;
    const b = r.length + (r.kind === 'loop' ? 6 : 0);
    polygon(g, [toWorld(r, -6, a), toWorld(r, 6, a), toWorld(r, 6, -b), toWorld(r, -6, -b)]);
    g.fill();
  }
  // Campus approach road + plaza (in the campus frame).
  const cf = ROADS.campus;
  const campus = buildings.find((b) => b.item.style === 'campus');
  if (campus) {
    const at = campus.item.at;
    g.fillStyle = '#3d4152';
    polygon(g, [toWorld(cf, 9, -at + 4), toWorld(cf, CAMPUS_X0, -at + 4), toWorld(cf, CAMPUS_X0, -at - 4), toWorld(cf, 9, -at - 4)]);
    g.fill();
    g.fillStyle = '#6b6477';
    polygon(g, [toWorld(cf, CAMPUS_X0, -at + CAMPUS_HALF_W), toWorld(cf, CAMPUS_X0 + CAMPUS_DEPTH, -at + CAMPUS_HALF_W), toWorld(cf, CAMPUS_X0 + CAMPUS_DEPTH, -at - CAMPUS_HALF_W), toWorld(cf, CAMPUS_X0, -at - CAMPUS_HALF_W)]);
    g.fill();
  }
  // Dashed centre line on the loop.
  g.strokeStyle = 'rgba(232,210,150,0.55)';
  g.lineWidth = 1.5;
  g.setLineDash([10, 12]);
  g.strokeRect((-LOOP_HALF - X0) * PPM, (-LOOP_HALF - Z0) * PPM, LOOP_HALF * 2 * PPM, LOOP_HALF * 2 * PPM);
  g.setLineDash([]);

  // Building footprints, faint: the icons carry the meaning.
  g.globalAlpha = 0.3;
  for (const b of buildings) {
    g.fillStyle = b.item.color;
    for (const r of b.inside ? [b.inside] : b.boxes) g.fillRect((r.minX - X0) * PPM, (r.minZ - Z0) * PPM, (r.maxX - r.minX) * PPM, (r.maxZ - r.minZ) * PPM);
  }
  g.fillStyle = '#e9c9a0';
  g.fillRect((CAFE_BOX.minX - X0) * PPM, (CAFE_BOX.minZ - Z0) * PPM, (CAFE_BOX.maxX - CAFE_BOX.minX) * PPM, (CAFE_BOX.maxZ - CAFE_BOX.minZ) * PPM);
  g.globalAlpha = 1;
  g.fillStyle = '#ff8a5b';
  g.fillRect((GATE_X - 0.8 - X0) * PPM, (LOOP_HALF - 8 - Z0) * PPM, 1.6 * PPM, 16 * PPM);
  return c;
}

/** Corner minimap (heading-up, ~110 m across) and a full map you can click to walk somewhere. */
export function createMinimap(root: HTMLElement, deps: MinimapDeps) {
  const map = renderStatic(deps.buildings);

  // One icon marker per place.
  const markers: Marker[] = deps.buildings.map((b) => {
    const r = b.inside ?? b.boxes[0];
    return {
      x: (r.minX + r.maxX) / 2,
      z: (r.minZ + r.maxZ) / 2,
      kind: ICON_BY_ID[b.item.id] ?? 'home',
      color: COLOR_BY_ID[b.item.id] ?? b.item.color,
    };
  });
  markers.push(
    { x: (CAFE_BOX.minX + CAFE_BOX.maxX) / 2, z: (CAFE_BOX.minZ + CAFE_BOX.maxZ) / 2, kind: 'cafe', color: '#c0845a' },
    { x: 0, z: 0, kind: 'drop', color: '#2a8fc4' },
    { x: GATE_X, z: LOOP_HALF, kind: 'gate', color: '#2a8f86' },
  );

  // ---- Corner minimap ----
  const SIZE = 168;
  const mini = h('canvas', 'minimap');
  mini.width = SIZE * 2;
  mini.height = SIZE * 2;
  mini.setAttribute('role', 'button');
  mini.setAttribute('aria-label', 'Open the full map (M)');
  mini.tabIndex = 0;
  root.appendChild(mini);
  const mg = mini.getContext('2d')!;

  // ---- Full map overlay ----
  const overlay = h('div', 'map-overlay');
  const panel = h('div', 'map-panel');
  const title = h('div', 'map-title', 'Map · click a place to walk there');
  const close = h('button', 'btn map-close', 'Close (M)');
  close.type = 'button';
  const stage = h('div', 'map-stage');
  const big = h('canvas', 'map-canvas');
  big.width = map.width;
  big.height = map.height;
  stage.style.aspectRatio = `${X1 - X0} / ${Z1 - Z0}`;
  stage.appendChild(big);
  const bg = big.getContext('2d')!;
  const pct = (x: number, z: number) => [((x - X0) / (X1 - X0)) * 100, ((z - Z0) / (Z1 - Z0)) * 100];
  for (const d of deps.districts) {
    const a = ANCHORS[d.id];
    if (!a) continue;
    const [lx, ty] = pct(a.x, a.z);
    const b = h('button', 'map-pin', d.label);
    b.type = 'button';
    b.style.left = `${lx}%`;
    b.style.top = `${ty}%`;
    b.addEventListener('click', () => {
      toggle(false);
      deps.onJump(d.id);
    });
    stage.appendChild(b);
  }
  for (const [label, x, z] of [['Park & Café', 0, 14], ["Start · Alto's City gate", GATE_X + 14, LOOP_HALF + 12]] as [string, number, number][]) {
    const [lx, ty] = pct(x, z);
    const t = h('div', 'map-tag', label);
    t.style.left = `${lx}%`;
    t.style.top = `${ty}%`;
    stage.appendChild(t);
  }
  panel.append(title, stage, close);
  overlay.appendChild(panel);
  root.appendChild(overlay);

  let open = false;
  function toggle(next = !open): void {
    if (next === open) return;
    open = next;
    overlay.classList.toggle('on', open);
    deps.onToggle(open);
  }
  mini.addEventListener('click', () => toggle());
  mini.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') toggle();
  });
  close.addEventListener('click', () => toggle(false));
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) toggle(false);
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'm' && document.body.dataset.mode === 'walk') toggle();
    if (k === 'escape' && open) toggle(false);
  });

  const arrow = (g: CanvasRenderingContext2D, x: number, y: number, rot: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(s * 0.7, s * 0.8);
    g.lineTo(0, s * 0.4);
    g.lineTo(-s * 0.7, s * 0.8);
    g.closePath();
    g.fillStyle = '#ff8a5b';
    g.strokeStyle = '#06201c';
    g.lineWidth = 2;
    g.fill();
    g.stroke();
    g.restore();
  };

  return {
    isOpen: () => open,
    close: () => toggle(false),
    /** Redraw for the walker's world position and yaw. */
    update(x: number, z: number, yaw: number): void {
      // corner: heading-up window ~110 m across, clipped to a circle
      const view = 84;
      const k = (SIZE * 2) / view / PPM;
      mg.clearRect(0, 0, mini.width, mini.height);
      mg.save();
      mg.beginPath();
      mg.arc(SIZE, SIZE, SIZE - 3, 0, Math.PI * 2);
      mg.clip();
      mg.fillStyle = '#171428';
      mg.fillRect(0, 0, mini.width, mini.height);
      mg.translate(SIZE, SIZE);
      mg.rotate(yaw);
      mg.scale(k, k);
      mg.translate(-(x - X0) * PPM, -(z - Z0) * PPM);
      mg.drawImage(map, 0, 0);
      mg.restore();
      // north marker on the rim
      const nx = SIZE + Math.sin(yaw) * (SIZE - 16);
      const ny = SIZE - Math.cos(yaw) * (SIZE - 16);
      mg.fillStyle = '#ffffff';
      mg.font = '700 22px Inter, system-ui, sans-serif';
      mg.textAlign = 'center';
      mg.textBaseline = 'middle';
      mg.fillText('N', nx, ny);
      // icons stay upright: rotate their positions by the heading, don't draw them on the rotated map
      const mpp = (SIZE * 2) / view; // canvas pixels per metre
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const R = 19;
      for (const m of markers) {
        const dx = (m.x - x) * mpp;
        const dz = (m.z - z) * mpp;
        const sx = SIZE + dx * cos - dz * sin;
        const sy = SIZE + dx * sin + dz * cos;
        if (Math.hypot(sx - SIZE, sy - SIZE) > SIZE - R - 4) continue;
        drawIcon(mg, m.kind, sx, sy, m.kind === 'drop' || m.kind === 'gate' ? R * 0.8 : R, m.color);
      }
      arrow(mg, SIZE, SIZE, 0, 13);

      if (open) {
        bg.drawImage(map, 0, 0);
        for (const m of markers) drawIcon(bg, m.kind, (m.x - X0) * PPM, (m.z - Z0) * PPM, m.kind === 'drop' || m.kind === 'gate' ? 20 : 28, m.color);
        // yaw 0 faces -z (up); the arrow's rotation is -yaw on a north-up map
        arrow(bg, (x - X0) * PPM, (z - Z0) * PPM, -yaw, 9);
      }
    },
  };
}
