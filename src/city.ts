import { content, type Item, type Zone } from './content';
import { FreeControls } from './controls/free';
import type { Box } from './scene/buildings';
import { CAMPUS_X0, EDU_ROAD_LENGTH, STREET_HALF } from './scene/buildings';
import { LOOP_HALF, loopProgress, MAP, ROADS, START, toWorld } from './scene/layout';
import { initialQuality, type Quality } from './scene/quality';
import { createWorld } from './scene/world';
import { createCard } from './ui/card';
import { h } from './ui/dom';
import { createHud } from './ui/hud';
import { createMinimap } from './ui/minimap';
import { createStats } from './ui/stats';
import { createTour } from './ui/tour';
import { haptic } from './util/haptics';

/** The 3D city: lazy-loaded by main.ts. It lives in the hero preview (autopilot) and takes over the screen to walk. */
export interface City {
  /** Take over the screen and walk (needs a user gesture for mouse look). */
  enter(): void;
  /** Enter and start the guided tour. */
  startTour(): void;
  /** Tell the city whether its preview frame is on screen (it pauses when not). */
  setPreviewVisible(v: boolean): void;
}

type Mode = 'walk' | 'quick';
const setMode = (m: Mode) => (document.body.dataset.mode = m);

type View = { x: number; z: number; yaw: number; pitch: number; via: { x: number; z: number }[] };

/** Where to stand and face to look at a building, in its road's street-local space. */
function localView(it: Item): View {
  if (it.style === 'campus') {
    // Down the branch road onto the plaza, facing the main tower.
    return { x: CAMPUS_X0 + 4, z: -it.at, yaw: -Math.PI / 2, pitch: 0.16, via: [{ x: 0, z: -it.at }] };
  }
  if (it.style === 'college') {
    // On the road, a little way before the gate, looking at the gateway and the quad beyond.
    return { x: 0, z: -(EDU_ROAD_LENGTH - 9), yaw: 0, pitch: 0.12, via: [] };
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

/** The same view in world space (the road frame is a quarter turn + a translation). */
function viewFor(it: Item): View {
  const r = ROADS[it.road];
  const v = localView(it);
  const p = toWorld(r, v.x, v.z);
  return { x: p.x, z: p.z, yaw: v.yaw + r.theta, pitch: v.pitch, via: v.via.map((q) => toWorld(r, q.x, q.z)) };
}

/** A point on the loop's centre line at progress p (0..1, clockwise from the south-east corner). */
function loopPoint(p: number): { x: number; z: number } {
  const H = LOOP_HALF;
  const s = (((p % 1) + 1) % 1) * 8 * H;
  if (s < 2 * H) return { x: H - s, z: H };
  if (s < 4 * H) return { x: -H, z: H - (s - 2 * H) };
  if (s < 6 * H) return { x: -H + (s - 4 * H), z: -H };
  return { x: H, z: -H + (s - 6 * H) };
}

/** Walk-around route along the loop (the shorter way) from where you are to the loop point nearest the target. */
function loopRoute(fx: number, fz: number, tx: number, tz: number): { x: number; z: number }[] {
  const p0 = loopProgress(fx, fz);
  const p1 = loopProgress(tx, tz);
  let d = p1 - p0;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  const pts = [loopPoint(p0)];
  const corners: number[] = [];
  for (let k = -4; k <= 8; k++) {
    const c = k * 0.25;
    const t = (c - p0) / (d || 1);
    if (t > 0.001 && t < 0.999) corners.push(c);
  }
  corners.sort((a, b) => Math.abs(a - p0) - Math.abs(b - p0));
  for (const c of corners) pts.push(loopPoint(c));
  pts.push(loopPoint(p1));
  return pts;
}

function boot(w: ReturnType<typeof createWorld>, canvas: HTMLCanvasElement, ui: HTMLElement, slot: HTMLElement): City {
  const bounds: Box = { minX: MAP.x0 - 10, maxX: MAP.x1 + 10, minZ: MAP.z0 - 10, maxZ: MAP.z1 + 10 };
  const ctl = new FreeControls(canvas, ui, w.boxes, bounds);
  ctl.x = START.x;
  ctl.z = START.z;
  ctl.yaw = START.yaw;
  const card = createCard(ui);
  /** Walk to a building along the loop, then down its road, so you never cut through the park or other buildings. */
  const glideToItem = (it: Item) => {
    const v = viewFor(it);
    const target = v.via[0] ?? v;
    ctl.glideTo(v.x, v.z, v.yaw, v.pitch, [...loopRoute(ctl.x, ctl.z, target.x, target.z), ...v.via]);
  };
  const hud = createHud(ui, content, (districtId) => {
    const it = content.items.find((i) => i.district === districtId);
    if (it) glideToItem(it);
  });

  const mini = createMinimap(ui, {
    buildings: w.buildings,
    districts: content.districts,
    onJump: (districtId) => {
      const it = content.items.find((i) => i.district === districtId);
      if (it) glideToItem(it);
    },
    onToggle: (open) => {
      if (open && document.pointerLockElement) document.exitPointerLock();
      if (!open && !window.matchMedia('(pointer: coarse)').matches) ctl.lockPointer();
    },
  });

  const corner = h('div', 'corner');
  const toggle = h('button', 'btn', '← Back to portfolio');
  toggle.type = 'button';
  toggle.addEventListener('click', () => exit());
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

  const q0 = initialQuality();
  let level: Quality = q0.level;
  let slowFrames = 0;
  let slowTime = 0;
  let qualityFrames = -1;
  let qualityTime = 0;
  let savedScroll = 0;
  const previewRatio = 1;
  const walkRatio = Math.min(window.devicePixelRatio, coarse ? 1.5 : 2);

  function enter(): void {
    if (document.body.dataset.mode === 'walk') return;
    savedScroll = window.scrollY;
    document.body.prepend(canvas); // out of the hero frame, into the full-screen layer
    setMode('walk');
    ctl.x = START.x;
    ctl.z = START.z;
    ctl.yaw = START.yaw;
    ctl.pitch = 0;
    ctl.enabled = true;
    w.setPixelRatio(walkRatio);
    w.setQuality(level);
    slowFrames = 0;
    slowTime = 0;
    qualityFrames = 0;
    if (!coarse) ctl.lockPointer(); // mouse look on by default on desktop (the click that got us here is the gesture)
    haptic(12);
  }

  function exit(): void {
    if (document.body.dataset.mode !== 'walk') return;
    if (document.pointerLockElement) document.exitPointerLock();
    tour.stop();
    card.close();
    ctl.enabled = false;
    slot.prepend(canvas);
    setMode('quick');
    w.setPixelRatio(previewRatio);
    w.setQuality('low');
    window.scrollTo(0, savedScroll);
  }

  const tour = createTour(ui, content, {
    go: (it) => {
      glideToItem(it);
      const v = viewFor(it);
      return { x: v.x, z: v.z };
    },
    pos: () => ({ x: ctl.x, z: ctl.z }),
    gliding: () => ctl.gliding,
    lastInput: () => ctl.lastInput,
    onStart: () => enter(),
  });
  const stats = createStats(ui, () => w.info());

  // Tap a building (phones) or click it under the crosshair (desktop, mouse locked) to be walked over to it.
  // On desktop with a free cursor, a click on the scene just re-captures the mouse.
  ctl.onTap = (x, y) => {
    if (!coarse && !ctl.pointerLocked) {
      ctl.lockPointer();
      return;
    }
    const idx = ctl.pointerLocked ? w.pick(0, 0) : w.pick((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    if (idx === null) return;
    haptic(10);
    glideToItem(content.items[idx]);
  };

  if (import.meta.env.DEV) {
    const dbg = window as unknown as { __alto: FreeControls; __boxes: Box[] };
    dbg.__alto = ctl;
    dbg.__boxes = w.boxes;
  }
  const items = content.items;
  const GAZE_MAX = 90;
  /** How close you must be (distance to the building's footprint) for its card to show when looked at. */
  const gazeRange = (it: Item) => (it.style === 'campus' ? 48 : it.style === 'home' || it.style === 'college' || it.side === 'end' ? 18 : 12);
  const distTo = (i: number) =>
    Math.min(
      ...w.buildings[i].boxes.map((b) =>
        Math.hypot(Math.max(b.minX - ctl.x, 0, ctl.x - b.maxX), Math.max(b.minZ - ctl.z, 0, ctl.z - b.maxZ)),
      ),
    );
  let active: Item | null = null;
  let openItem: Item | null = null;
  let npcAt: { x: number; z: number } | null = null;
  let openNpcAt: { x: number; z: number } | null = null;
  let lostAt = 0;
  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.mode !== 'walk') return;
    if (e.code === 'KeyV' && !e.repeat) {
      if (card.isOpen) card.close();
      else if (active) {
        openItem = active;
        openNpcAt = npcAt;
        card.render(cardFor(active));
        card.toggle();
      }
    } else if (e.code === 'Escape' && card.isOpen) card.close();
  });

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

  // ---- Hero preview: a slow autopilot stroll along the inner pavement, rendered at ~30 fps while on screen ----
  let previewVisible = true;
  let previewP = 0.3;
  let lastPreview = 0;
  const previewAt = (p: number) => {
    const c = loopPoint(p);
    const inset = 9;
    return Math.abs(c.x) > Math.abs(c.z) ? { x: c.x - Math.sign(c.x) * inset, z: c.z } : { x: c.x, z: c.z - Math.sign(c.z) * inset };
  };
  function previewFrame(now: number): void {
    if (!previewVisible || document.hidden || now - lastPreview < 33) return;
    const dt = Math.min(0.1, (now - lastPreview) / 1000);
    lastPreview = now;
    if (!reduceMotion) previewP = (previewP + (dt * 3.2) / (8 * LOOP_HALF)) % 1;
    const a = previewAt(previewP);
    const b = previewAt(previewP + 0.004);
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)) + 0.55 + Math.sin(now * 0.0004) * 0.16; // glance across the road at the buildings
    w.update(a.x, a.z, yaw, 0.04, 0);
    w.render();
  }
  w.setPixelRatio(previewRatio); // the preview doesn't need a sharp full-density render

  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const mode = document.body.dataset.mode;
    if (mode === 'quick') {
      ctl.enabled = false;
      last = now;
      previewFrame(now);
      return;
    }
    if (mode === 'walk') ctl.enabled = true;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    ctl.update(dt);
    tour.update(now);
    stats.update(now);
    if (ctl.moved) hud.hideHint();

    // The pill follows the crosshair: the building under the screen centre, within range (it lingers a moment so it
    // doesn't flicker). V / tapping the pill expands the details card, which stays until closed or you walk away.
    const hit = w.gaze(GAZE_MAX);
    const npc = w.gazeNpc(9);
    const buildingOk = !!hit && distTo(hit.index) <= gazeRange(items[hit.index]) + (items[hit.index] === active ? 3 : 0);
    if (npc && (!buildingOk || npc.distance <= hit!.distance)) {
      lostAt = 0;
      active = npc.item;
      npcAt = { x: npc.x, z: npc.z };
    } else if (buildingOk) {
      lostAt = 0;
      active = items[hit!.index];
      npcAt = null;
    } else if (active) {
      lostAt = lostAt || now;
      if (now - lostAt > 350) {
        active = null;
        lostAt = 0;
        npcAt = null;
      }
    }
    card.point(active ? cardFor(active) : null);
    if (card.isOpen) {
      if (active) {
        openItem = active;
        openNpcAt = npcAt;
      }
      const oi = openItem;
      const tooFar = !oi ? true : openNpcAt ? Math.hypot(openNpcAt.x - ctl.x, openNpcAt.z - ctl.z) > 10 : distTo(items.indexOf(oi)) > gazeRange(oi) + 4;
      if (!oi || tooFar) {
        openItem = null;
        card.close();
      } else card.render(cardFor(oi)); // dedupes by id, so it only re-renders when the room changes
    } else openItem = null;

    const bob = reduceMotion ? 0 : Math.sin(now * 0.011) * 0.035 * ctl.speed;
    const lift = bob + ctl.jumpY - ctl.eyeDrop;
    w.update(ctl.x, ctl.z, ctl.yaw, ctl.pitch, lift);
    w.render();

    mini.update(ctl.x, ctl.z, ctl.yaw);
    const progress = loopProgress(ctl.x, ctl.z);
    let near: { id: string; d: number } | null = null;
    for (const d of content.districts) {
      const dd = Math.abs(d.p - progress);
      if (!near || dd < near.d) near = { id: d.id, d: dd };
    }
    hud.update(progress, near && near.d < 0.07 ? near.id : null);

    // Adaptive quality: every ~2 s of walking, if frames are slow, step the effects down (bloom, then shadows).
    if (!q0.forced && level !== 'low') {
      slowFrames++;
      slowTime += dt;
      if (slowFrames >= 90) {
        if (slowTime / slowFrames > 0.03) {
          level = level === 'high' ? 'medium' : 'low';
          w.setQuality(level);
        }
        slowFrames = 0;
        slowTime = 0;
      }
    }

    // Adaptive pixel ratio: if the first seconds of walking are slow, drop it.
    if (qualityFrames >= 0 && qualityFrames < 90) {
      qualityFrames++;
      qualityTime += dt;
      if (qualityFrames === 90 && qualityTime / 90 > 0.026 && window.devicePixelRatio > 1) w.setPixelRatio(1);
    }
  };
  requestAnimationFrame(frame);

  return {
    enter,
    startTour: () => tour.start(),
    setPreviewVisible: (v) => {
      previewVisible = v;
    },
  };
}

/** Create the city in `slot` (the hero preview frame). Returns null where WebGL isn't available. */
export async function startCity(canvas: HTMLCanvasElement, ui: HTMLElement, slot: HTMLElement): Promise<City | null> {
  // Signs in the city are painted to canvases: make sure the font is ready first so they don't use the fallback.
  try {
    await Promise.all(['500', '600', '700', '800', '900'].map((w) => document.fonts.load(`${w} 24px Inter`)));
  } catch {
    /* fall back to the system font */
  }
  let world: ReturnType<typeof createWorld> | null = null;
  try {
    world = createWorld(canvas);
  } catch {
    return null;
  }
  slot.prepend(canvas);
  return boot(world, canvas, ui, slot);
}
