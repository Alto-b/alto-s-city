import './style.css';
import { content, type Item, type Zone } from './content';
import { FreeControls } from './controls/free';
import type { Box } from './scene/buildings';
import { CAMPUS_X0, STREET_HALF } from './scene/buildings';
import { createWorld } from './scene/world';
import { createCard } from './ui/card';
import { h } from './ui/dom';
import { createHud } from './ui/hud';
import { renderQuickView } from './ui/quick';

type Mode = 'intro' | 'walk' | 'quick';
const setMode = (m: Mode) => (document.body.dataset.mode = m);
let lastWalkMode: Mode = 'intro';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const quick = document.getElementById('quick') as HTMLElement;

function openQuick(): void {
  if (document.pointerLockElement) document.exitPointerLock();
  const cur = document.body.dataset.mode as Mode;
  if (cur !== 'quick') lastWalkMode = cur;
  setMode('quick');
  window.scrollTo(0, 0);
}

let world: ReturnType<typeof createWorld> | null = null;
try {
  world = createWorld(canvas);
} catch {
  world = null;
}

renderQuickView(quick, content, () => setMode(world ? (lastWalkMode === 'intro' ? 'walk' : lastWalkMode) : 'quick'));

if (!world) {
  // No WebGL: the 2D view is the site.
  setMode('quick');
  quick.querySelector('.q-walk')?.remove();
} else {
  boot(world);
}

/** Where to stand, and which way to face, to look at a building from the street. */
function viewFor(it: Item): { x: number; z: number; yaw: number; pitch: number; via: { x: number; z: number }[] } {
  if (it.style === 'campus') {
    // Down the branch road onto the plaza, facing the main tower.
    return { x: CAMPUS_X0 + 18, z: -it.at, yaw: -Math.PI / 2, pitch: 0.16, via: [{ x: 0, z: -it.at }] };
  }
  if (it.style === 'home') {
    // Just off the kerb, facing the whole frontage (garage on one side, house on the other).
    const dir = it.side === 'left' ? -1 : 1;
    return { x: dir * (STREET_HALF + 3), z: -it.at, yaw: -dir * (Math.PI / 2), pitch: 0.03, via: [{ x: 0, z: -it.at }] };
  }
  const dist = it.side === 'end' ? 22 : 11;
  const aimX = it.side === 'left' ? -STREET_HALF : it.side === 'right' ? STREET_HALF : 0;
  return { x: 0, z: -it.at + dist, yaw: Math.atan2(-aimX, dist), pitch: 0.08, via: [] };
}

function boot(w: ReturnType<typeof createWorld>): void {
  const bounds: Box = { minX: -40, maxX: CAMPUS_X0 + 75, minZ: -(content.length - 12), maxZ: 12 };
  const ctl = new FreeControls(canvas, ui, w.boxes, bounds);
  const card = createCard(ui);
  const hud = createHud(ui, content, (districtId) => {
    const it = content.items.find((i) => i.district === districtId);
    if (!it) return;
    const v = viewFor(it);
    ctl.glideTo(v.x, v.z, v.yaw, v.pitch, v.via);
  });

  // Intro overlay
  const intro = h('section', 'intro');
  intro.appendChild(h('div', 'intro-kicker', content.location));
  intro.appendChild(h('h1', 'intro-title', content.name));
  intro.appendChild(h('p', 'intro-role', content.role));
  intro.appendChild(h('p', 'intro-text', content.intro));
  const row = h('div', 'links');
  const start = h('button', 'btn primary', 'Start walking');
  start.type = 'button';
  const skip = h('button', 'btn', 'Quick view');
  skip.type = 'button';
  row.append(start, skip);
  intro.appendChild(row);
  ui.appendChild(intro);

  const corner = h('div', 'corner');
  const toggle = h('button', 'btn', 'Quick view');
  toggle.type = 'button';
  toggle.addEventListener('click', openQuick);
  corner.appendChild(toggle);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (!coarse) {
    const look = h('button', 'btn', 'Mouse look: off');
    look.type = 'button';
    look.addEventListener('click', () => ctl.togglePointerLock());
    document.addEventListener('pointerlockchange', () => {
      look.textContent = `Mouse look: ${ctl.pointerLocked ? 'on (Esc to free cursor)' : 'off'}`;
      document.body.classList.toggle('locked', ctl.pointerLocked);
    });
    corner.prepend(look);
    ui.appendChild(h('div', 'cross'));
  }
  ui.appendChild(corner);
  skip.addEventListener('click', openQuick);

  let qualityFrames = -1;
  let qualityTime = 0;
  start.addEventListener('click', () => {
    setMode('walk');
    ctl.enabled = true;
    qualityFrames = 0;
    if (!coarse) ctl.lockPointer(); // mouse look on by default on desktop (this click is the required gesture)
  });
  start.focus({ preventScroll: true });

  // Tap a building (phones) or click it under the crosshair (desktop, mouse locked) to be walked over to it.
  // On desktop with a free cursor, a click on the scene just re-captures the mouse.
  ctl.onTap = (x, y) => {
    if (!coarse && !ctl.pointerLocked) {
      ctl.lockPointer();
      return;
    }
    const idx = ctl.pointerLocked ? w.pick(0, 0) : w.pick((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    if (idx === null) return;
    const v = viewFor(content.items[idx]);
    ctl.glideTo(v.x, v.z, v.yaw, v.pitch, v.via);
  };

  if (import.meta.env.DEV) {
    const dbg = window as unknown as { __alto: FreeControls; __boxes: Box[] };
    dbg.__alto = ctl;
    dbg.__boxes = w.boxes;
  }
  const items = content.items;
  const GAZE_MAX = 90;
  const GAZE_GRACE_MS = 900;
  /** How close you must be (distance to the building's footprint) for its card to show when looked at. */
  const gazeRange = (it: Item) => (it.style === 'campus' || it.style === 'home' || it.side === 'end' ? 16 : 12);
  const distTo = (i: number) =>
    Math.min(
      ...w.buildings[i].boxes.map((b) =>
        Math.hypot(Math.max(b.minX - ctl.x, 0, ctl.x - b.maxX), Math.max(b.minZ - ctl.z, 0, ctl.z - b.maxZ)),
      ),
    );
  let active: Item | null = null;
  let lostAt = 0;

  /** The card to show for `it`: for a walkable building with rooms, the room you stand in (nearest zone). */
  const zoneItem = (it: Item, z: Zone): Item => ({ ...it, id: `${it.id}:${z.id}`, kicker: z.kicker, title: z.title, meta: z.meta, body: z.body, bullets: z.bullets, tags: z.tags, links: z.links, sections: z.sections, zones: undefined });
  const cardFor = (it: Item): Item => {
    if (!it.zones) return it;
    const b = w.buildings[items.indexOf(it)];
    const ins = b.inside;
    if (!ins || ctl.x < ins.minX || ctl.x > ins.maxX || ctl.z < ins.minZ || ctl.z > ins.maxZ) return it;
    let best: { id: string; d: number } | null = null;
    for (const z of b.zones ?? []) {
      const bx = z.box;
      const d = Math.hypot(Math.max(bx.minX - ctl.x, 0, ctl.x - bx.maxX), Math.max(bx.minZ - ctl.z, 0, ctl.z - bx.maxZ));
      if (!best || d < best.d) best = { id: z.id, d };
    }
    const zone = it.zones.find((z) => z.id === best?.id);
    return zone ? zoneItem(it, zone) : it;
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const mode = document.body.dataset.mode;
    if (mode === 'quick') {
      ctl.enabled = false;
      last = now;
      return;
    }
    if (mode === 'walk') ctl.enabled = true;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    ctl.update(dt);
    if (ctl.moved) hud.hideHint();

    // Card follows your gaze: the building under the screen centre, within range. It lingers briefly
    // after you look away so it doesn't flicker (and so you can read it).
    const hit = w.gaze(GAZE_MAX);
    if (hit && distTo(hit.index) <= gazeRange(items[hit.index]) + (items[hit.index] === active ? 3 : 0)) {
      lostAt = 0;
      const looked = items[hit.index];
      if (looked !== active) active = looked;
    } else if (active) {
      lostAt = lostAt || now;
      if (now - lostAt > GAZE_GRACE_MS) {
        active = null;
        lostAt = 0;
        card.hide();
      }
    }
    if (active) card.show(cardFor(active)); // dedupes by id, so it only re-renders when the room changes

    const bob = reduceMotion ? 0 : Math.sin(now * 0.011) * 0.035 * ctl.speed;
    w.update(ctl.x, ctl.z, ctl.yaw, ctl.pitch, bob);
    w.render();

    const here = content.districts.filter((d) => d.at - 14 <= -ctl.z).pop();
    hud.update(-ctl.z, here ? here.id : null);

    // Adaptive quality: if the first seconds of walking are slow, drop the pixel ratio.
    if (qualityFrames >= 0 && qualityFrames < 90) {
      qualityFrames++;
      qualityTime += dt;
      if (qualityFrames === 90 && qualityTime / 90 > 0.026 && window.devicePixelRatio > 1) w.setPixelRatio(1);
    }
  };
  requestAnimationFrame(frame);
}
