import type { Item } from '../content';
import { fillBlock } from './blocks';
import { haptic } from '../util/haptics';
import { h } from './dom';

/**
 * Info for the building under the crosshair: a small pill beside the minimap (the hint says how to open it) that expands
 * into a compact details card. Buildings with sections get tabs.
 */
export function createCard(root: HTMLElement) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const card = h('aside', 'card');
  card.setAttribute('aria-live', 'polite');
  const pill = h('button', 'pill');
  pill.type = 'button';
  const pillKicker = h('span', 'pill-kicker');
  const pillTitle = h('span', 'pill-title');
  const pillHint = h('span', 'pill-hint');
  pill.append(pillKicker, pillTitle, pillHint);
  const mapHint = h('div', 'mm-hint', touch ? 'tap map to expand' : 'M · open map');
  root.append(card, pill, mapHint);
  let currentId = '';
  let open = false;
  const setHint = () => {
    pillHint.textContent = touch ? (open ? 'tap to close' : 'tap for details') : open ? 'V · close' : 'V · details';
  };
  const setOpen = (v: boolean) => {
    open = v;
    card.classList.toggle('on', v);
    pill.classList.toggle('open', v);
    setHint();
  };
  setHint();
  pill.addEventListener('click', () => {
    haptic(10);
    setOpen(!open);
  });

  return {
    /** The building the crosshair is on (or null): drives the pill. */
    point(item: Item | null): void {
      pill.classList.toggle('on', !!item);
      if (item) {
        pillKicker.textContent = item.kicker;
        pillTitle.textContent = item.title;
      } else if (open) {
        // keep the card if it is open; the pill just goes away
      }
    },
    get isOpen(): boolean {
      return open;
    },
    toggle(): void {
      setOpen(!open);
    },
    close(): void {
      setOpen(false);
    },
    /** Fill the card for `item` (deduped by id); it stays hidden until opened. */
    render(item: Item): void {
      if (item.id === currentId) return;
      currentId = item.id;
      card.replaceChildren();
      card.scrollTop = 0;
      card.appendChild(h('div', 'card-kicker', item.kicker));
      card.appendChild(h('h2', 'card-title', item.full ?? item.title));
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
      const x = h('button', 'card-x', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close');
      x.addEventListener('click', () => setOpen(false));
      card.appendChild(x);
    },
    hide(): void {
      currentId = '';
      setOpen(false);
    },
  };
}
