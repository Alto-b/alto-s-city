import type { Content, Item } from '../content';
import { haptic } from '../util/haptics';
import { h } from './dom';

export interface TourApi {
  /** Start walking to the item; returns the point it will end at. */
  go(item: Item): { x: number; z: number };
  pos(): { x: number; z: number };
  gliding(): boolean;
  /** Timestamp (ms) of the walker's last manual input. */
  lastInput(): number;
  onStart(): void;
}

const DWELL_MS = 6500;

/** A guided walk through the city: glides to each stop in order and shows a one-line caption. */
export function createTour(root: HTMLElement, c: Content, api: TourApi) {
  const bar = h('aside', 'tour');
  bar.setAttribute('aria-live', 'polite');
  const step = h('div', 'tour-step');
  const title = h('div', 'tour-title');
  const text = h('p', 'tour-text');
  const next = h('button', 'btn tour-next', 'Next ▸');
  next.type = 'button';
  const stop = h('button', 'btn tour-stop', 'End tour');
  stop.type = 'button';
  const actions = h('div', 'tour-actions');
  actions.append(next, stop);
  bar.append(step, title, text, actions);
  root.appendChild(bar);

  let idx = -1;
  let phase: 'off' | 'moving' | 'dwell' | 'done' = 'off';
  let target = { x: 0, z: 0 };
  let dwellUntil = 0;
  let startedAt = 0;

  const items = c.tour.map((t) => ({ item: c.items.find((i) => i.id === t.item)!, caption: t.caption }));

  const show = (on: boolean) => bar.classList.toggle('on', on);
  const go = (now: number) => {
    idx++;
    if (idx >= items.length) {
      phase = 'done';
      step.textContent = 'Tour complete';
      title.textContent = 'Thanks for visiting';
      text.textContent = 'Keep exploring on your own: point at anything and press V, or open the map with M.';
      next.hidden = true;
      stop.textContent = 'Close';
      haptic(30);
      return;
    }
    const s = items[idx];
    target = api.go(s.item);
    phase = 'moving';
    startedAt = now;
    step.textContent = `Tour · ${idx + 1} of ${items.length}`;
    title.textContent = s.item.title;
    text.textContent = s.caption;
    next.hidden = false;
    stop.textContent = 'End tour';
    haptic(8);
  };

  const end = () => {
    phase = 'off';
    show(false);
  };
  next.addEventListener('click', () => go(performance.now()));
  stop.addEventListener('click', end);

  return {
    get active(): boolean {
      return phase !== 'off';
    },
    start(): void {
      idx = -1;
      api.onStart();
      show(true);
      go(performance.now());
    },
    stop: end,
    /** Call every frame. */
    update(now: number): void {
      if (phase === 'off' || phase === 'done') return;
      const p = api.pos();
      if (phase === 'moving') {
        if (!api.gliding()) {
          const arrived = Math.hypot(p.x - target.x, p.z - target.z) < 3;
          if (arrived) {
            phase = 'dwell';
            dwellUntil = now + DWELL_MS;
          } else if (now - startedAt > 400) end(); // interrupted by the walker's own input
        }
      } else if (phase === 'dwell') {
        if (api.lastInput() > startedAt + 800) end(); // they took over
        else if (now > dwellUntil) go(now);
      }
    },
  };
}
