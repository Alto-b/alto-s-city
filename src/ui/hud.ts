import type { Content } from '../content';
import { h } from './dom';

/** Bottom progress track with clickable district markers, plus the controls hint. */
export function createHud(root: HTMLElement, c: Content, onJump: (districtId: string) => void) {
  const hud = h('nav', 'hud');
  hud.setAttribute('aria-label', 'Loop map');
  const track = h('div', 'track');
  const fill = h('div', 'fill');
  track.appendChild(fill);
  const marks = c.districts.map((d) => {
    const b = h('button', 'mark');
    b.type = 'button';
    b.style.left = `${d.p * 100}%`;
    b.appendChild(h('span', 'mark-label', d.label));
    b.setAttribute('aria-label', `Go to ${d.label}`);
    b.addEventListener('click', () => onJump(d.id));
    track.appendChild(b);
    return b;
  });
  hud.appendChild(track);
  root.appendChild(hud);

  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const hint = h('div', 'hint', coarse ? 'Left thumb: move · right thumb: look' : 'WASD move · Space jump · Ctrl crouch · M map · I stats');
  root.appendChild(hint);

  return {
    update(progress: number, activeDistrict: string | null): void {
      fill.style.width = `${Math.min(100, progress * 100)}%`;
      c.districts.forEach((d, i) => marks[i].classList.toggle('active', d.id === activeDistrict));
    },
    hideHint(): void {
      hint.classList.add('gone');
    },
  };
}
