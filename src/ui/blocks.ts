import type { Block } from '../content';
import { h, link } from './dom';

/** Renders the shared body of an item/section (meta, text, bullets, tags, links) into `parent`. */
export function fillBlock(parent: HTMLElement, b: Block): void {
  if (b.meta) parent.appendChild(h('div', 'card-meta', b.meta));
  b.body.forEach((p) => parent.appendChild(h('p', 'card-body', p)));
  if (b.stack?.length) {
    const d = h('div', 'stack');
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', 'Architecture: ' + b.stack.map((l) => `${l.layer} ${l.tech}`).join(', '));
    b.stack.forEach((l, i) => {
      const row = h('div', 'stack-row');
      row.style.setProperty('--i', String(i));
      row.append(h('span', 'stack-layer', l.layer), h('span', 'stack-tech', l.tech));
      d.appendChild(row);
      if (i < b.stack!.length - 1) d.appendChild(h('div', 'stack-arrow', '↓'));
    });
    parent.appendChild(d);
  }
  if (b.bullets) {
    const ul = h('ul', 'card-list');
    b.bullets.forEach((t) => ul.appendChild(h('li', undefined, t)));
    parent.appendChild(ul);
  }
  if (b.tags) {
    const tags = h('div', 'tags');
    b.tags.forEach((t) => tags.appendChild(h('span', 'tag', t)));
    parent.appendChild(tags);
  }
  if (b.links) {
    const row = h('div', 'links');
    b.links.forEach((l) => row.appendChild(link(l.label, l.url)));
    parent.appendChild(row);
  }
}
