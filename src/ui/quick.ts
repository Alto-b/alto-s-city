import type { Content } from '../content';
import { fillBlock } from './blocks';
import { h } from './dom';

/** Plain, scannable 2D version of all content (also the no-WebGL fallback and the accessible/SEO copy). */
export function renderQuickView(root: HTMLElement, c: Content, onWalk: () => void): void {
  const wrap = h('div', 'q-wrap');
  const head = h('header', 'q-head');
  head.appendChild(h('h1', undefined, c.name));
  head.appendChild(h('p', 'q-role', `${c.role} · ${c.location}`));
  head.appendChild(h('p', 'q-intro', c.intro));
  const walk = h('button', 'btn q-walk', 'Walk the street (3D)');
  walk.type = 'button';
  walk.addEventListener('click', onWalk);
  head.appendChild(walk);
  wrap.appendChild(head);

  for (const d of c.districts) {
    const section = h('section', 'q-section');
    section.appendChild(h('h2', undefined, d.label));
    for (const item of c.items.filter((i) => i.district === d.id)) {
      const art = h('article', 'q-item');
      art.appendChild(h('h3', undefined, item.title));
      fillBlock(art, item);
      for (const sec of item.sections ?? []) {
        const sub = h('div', 'q-sub');
        sub.appendChild(h('h4', undefined, sec.title));
        fillBlock(sub, sec);
        art.appendChild(sub);
      }
      for (const zone of item.zones ?? []) {
        const sub = h('div', 'q-sub');
        sub.appendChild(h('h4', undefined, zone.title));
        fillBlock(sub, zone);
        for (const sec of zone.sections ?? []) {
          const inner = h('div', 'q-sub');
          inner.appendChild(h('h4', undefined, sec.title));
          fillBlock(inner, sec);
          sub.appendChild(inner);
        }
        art.appendChild(sub);
      }
      section.appendChild(art);
    }
    wrap.appendChild(section);
  }
  root.replaceChildren(wrap);
}
