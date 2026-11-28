import type { Block } from '../content';
import { h, link } from './dom';

/** Renders the shared body of an item/section (meta, text, bullets, tags, links) into `parent`. */
export function fillBlock(parent: HTMLElement, b: Block): void {
  if (b.meta) parent.appendChild(h('div', 'card-meta', b.meta));
  b.body.forEach((p) => parent.appendChild(h('p', 'card-body', p)));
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
