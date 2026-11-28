import type { Item } from '../content';
import { fillBlock } from './blocks';
import { h } from './dom';

/** Info card that appears when the walker is near a building. Buildings with sections get tabs. */
export function createCard(root: HTMLElement) {
  const card = h('aside', 'card');
  card.setAttribute('aria-live', 'polite');
  root.appendChild(card);
  let currentId = '';

  return {
    show(item: Item): void {
      if (item.id === currentId) return;
      currentId = item.id;
      card.replaceChildren();
      card.scrollTop = 0;
      card.appendChild(h('div', 'card-kicker', item.kicker));
      card.appendChild(h('h2', 'card-title', item.title));
      const content = h('div', 'card-content');
      fillBlock(content, item);

      if (item.sections) {
        const tabs = h('div', 'tabs');
        tabs.setAttribute('role', 'tablist');
        const panel = h('div', 'card-panel');
        const buttons = item.sections.map((s, i) => {
          const b = h('button', 'tab', s.title);
          b.type = 'button';
          b.setAttribute('role', 'tab');
          b.addEventListener('click', () => select(i));
          tabs.appendChild(b);
          return b;
        });
        const select = (i: number) => {
          buttons.forEach((b, j) => {
            b.classList.toggle('on', j === i);
            b.setAttribute('aria-selected', String(j === i));
          });
          panel.replaceChildren();
          panel.appendChild(h('h3', 'card-sub', item.sections![i].title));
          fillBlock(panel, item.sections![i]);
        };
        select(0);
        content.append(tabs, panel);
      }
      card.appendChild(content);
      card.classList.add('on');
    },
    hide(): void {
      currentId = '';
      card.classList.remove('on');
    },
  };
}
