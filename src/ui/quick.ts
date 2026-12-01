import type { Block, Content, Item } from '../content';
import { fillBlock } from './blocks';
import { h, link } from './dom';

const ORDER: { id: string; label: string; districts: string[] }[] = [
  { id: 'experience', label: 'Experience', districts: ['codefascia', 'experience'] },
  { id: 'projects', label: 'Projects', districts: ['projects'] },
  { id: 'city', label: 'The city', districts: [] },
  { id: 'skills', label: 'Skills', districts: ['skills'] },
  { id: 'education', label: 'Education', districts: ['education'] },
  { id: 'about', label: 'Beyond code', districts: ['home'] },
];

/** "Flutter Developer · Full-time · Jun 2023 – May 2024 · Kerala (Hybrid)" -> role, type, dates, place. */
function parseMeta(meta?: string): { role?: string; type?: string; dates?: string; place?: string } {
  if (!meta) return {};
  const parts = meta.split(' · ');
  const di = parts.findIndex((p) => /\d{4}/.test(p));
  if (di < 0) return { role: meta };
  return { role: parts[0], type: di > 1 ? parts[1] : undefined, dates: parts[di], place: parts[di + 1] };
}

/** Your photo in a circle, with the initial as a fallback if the image can't load. */
function avatar(cls: string): HTMLElement {
  const wrap = h('span', `q-avatar ${cls}`, 'A');
  const img = new Image();
  img.alt = 'Alto B Puthethu';
  img.decoding = 'async';
  img.addEventListener('load', () => {
    wrap.textContent = '';
    wrap.appendChild(img);
    wrap.classList.add('has-photo');
  });
  img.src = `${import.meta.env.BASE_URL}photo.webp`;
  return wrap;
}

const chips = (list: string[], cls = 'q-chip') => {
  const row = h('div', 'q-chips');
  list.forEach((t) => row.appendChild(h('span', cls, t)));
  return row;
};

/** Plain-text bullets like "State management: GetX, Bloc, Provider" become a labelled row of chips. */
function bulletList(parent: HTMLElement, bullets: string[]): void {
  const ul = h('div', 'q-rows');
  for (const b of bullets) {
    const [label, rest] = b.split(/:\s(.+)/);
    const row = h('div', 'q-row');
    if (rest) {
      row.appendChild(h('span', 'q-row-label', label));
      row.appendChild(chips(rest.split(/\s*[,·]\s*/)));
    } else if (/ · |, /.test(b)) row.appendChild(chips(b.split(/\s*(?: · |, )\s*/)));
    else row.appendChild(h('span', 'q-row-text', b));
    ul.appendChild(row);
  }
  parent.appendChild(ul);
}

function timelineEntry(it: Item): HTMLElement {
  const m = parseMeta(it.meta);
  const art = h('article', 'q-job');
  art.appendChild(h('span', 'q-dot'));
  const head = h('div', 'q-job-head');
  const left = h('div');
  left.appendChild(h('h3', undefined, it.full ?? it.title));
  if (m.role) left.appendChild(h('div', 'q-job-role', [m.role, m.type].filter(Boolean).join(' · ')));
  head.appendChild(left);
  const right = h('div', 'q-job-when');
  if (m.dates) right.appendChild(h('span', 'q-when', m.dates));
  if (m.place) right.appendChild(h('span', 'q-place', m.place));
  head.appendChild(right);
  art.appendChild(head);
  it.body.forEach((p) => art.appendChild(h('p', 'q-body', p)));
  if (it.tags) art.appendChild(chips(it.tags));
  return art;
}

function card(title: string, b: Block, cls = 'q-card'): HTMLElement {
  const el = h('article', cls);
  el.appendChild(h('h3', undefined, title));
  fillBlock(el, b);
  return el;
}

function skillGroup(title: string, b: Block): HTMLElement {
  const el = h('article', 'q-card q-skill');
  el.appendChild(h('h3', undefined, title));
  b.body.forEach((p) => el.appendChild(h('p', 'q-muted', p)));
  if (b.tags) el.appendChild(chips(b.tags));
  if (b.bullets) bulletList(el, b.bullets);
  return el;
}

/** The scannable 2D version of the portfolio: also the no-WebGL fallback and the accessible/SEO copy. */
export interface PageHandlers {
  enter(): void;
  tour(): void;
}

export interface Page {
  /** Where the 3D canvas is parked while the page is showing. */
  slot: HTMLElement;
  /** loading: city downloading · ready · none: no WebGL, so no 3D. */
  setCity(state: 'loading' | 'ready' | 'none'): void;
}

export function renderQuickView(root: HTMLElement, c: Content, handlers: PageHandlers): Page {
  const wrap = h('div', 'q-wrap');

  // ---- Sticky bar ----
  const bar = h('header', 'q-bar');
  const brand = h('a', 'q-brand');
  brand.href = '#q-top';
  brand.append(avatar('q-avatar-sm'), h('span', 'q-brand-name', c.name));
  const nav = h('nav', 'q-nav');
  nav.setAttribute('aria-label', 'Sections');
  const navLinks = ORDER.map((s) => {
    const a = h('a', 'q-nav-link', s.label);
    a.href = `#q-${s.id}`;
    nav.appendChild(a);
    return a;
  });
  const walk = h('button', 'btn primary q-walk', 'Enter the city');
  walk.type = 'button';
  walk.addEventListener('click', handlers.enter);
  const print = h('a', 'btn q-print', 'Download résumé');
  print.href = `${import.meta.env.BASE_URL}Alto-B-Puthethu-Resume.pdf`;
  print.setAttribute('download', 'Alto-B-Puthethu-Resume.pdf');
  const actions = h('div', 'q-bar-actions');
  actions.append(walk, print);
  bar.append(brand, nav, actions);
  wrap.appendChild(bar);

  // ---- Hero: text on the left, a live 3D preview of the city on the right ----
  const hero = h('section', 'q-hero');
  hero.id = 'q-top';
  const text = h('div', 'q-hero-text');
  const heroAvatar = avatar('q-avatar-lg');
  const ident = h('div', 'q-ident');
  ident.append(heroAvatar, h('div', 'q-kicker', c.location));
  text.appendChild(ident);
  text.appendChild(h('h1', undefined, c.name));
  text.appendChild(h('p', 'q-role', c.role));
  text.appendChild(h('p', 'q-intro', c.intro));
  text.appendChild(chips(c.focus, 'q-chip q-chip-hot'));
  const links = h('div', 'q-links');
  c.links.forEach((l, i) => links.appendChild(link(l.label, l.url, i === 0 ? 'btn primary' : 'btn')));
  text.appendChild(links);

  const preview = h('div', 'q-preview');
  const slot = h('div', 'q-preview-slot');
  const overlay = h('button', 'q-preview-cta');
  overlay.type = 'button';
  overlay.setAttribute('aria-label', 'Enter the 3D city');
  const cta = h('span', 'q-preview-btn', 'Enter the city');
  const hint = h('span', 'q-preview-hint', 'Loading the 3D city…');
  overlay.append(cta, hint);
  overlay.addEventListener('click', handlers.enter);
  preview.append(slot, overlay);
  const live = h('div', 'q-preview-tag');
  live.append(h('span', 'q-live-dot'), 'Live');
  preview.appendChild(live);
  hero.append(text, preview);
  wrap.appendChild(hero);

  const strip = h('dl', 'q-strip');
  const founder = c.items.find((i) => i.id === 'codefascia-co');
  const latest = c.items.filter((i) => i.district === 'experience').at(-1);
  const facts: [string, string][] = [
    ['Role', c.role.split(' · ')[0]],
    ['Platforms', c.role.split(' · ').slice(1).join(' · ')],
    ['Based in', c.location],
    ...(founder ? ([['Founder', `${founder.title} · ${parseMeta(founder.meta).dates ?? ''}`]] as [string, string][]) : []),
    ...(latest ? ([['Latest role', `${latest.title} · ${parseMeta(latest.meta).role ?? ''}`]] as [string, string][]) : []),
  ];
  for (const [k, v] of facts) {
    if (!v) continue;
    const cell = h('div', 'q-fact');
    cell.append(h('dt', undefined, k), h('dd', undefined, v));
    strip.appendChild(cell);
  }
  wrap.appendChild(strip);

  // ---- Sections ----
  const sections: HTMLElement[] = [];
  for (const s of ORDER) {
    const sec = h('section', 'q-section');
    sec.id = `q-${s.id}`;
    sec.appendChild(h('h2', undefined, s.label));
    const items = s.districts.flatMap((d) => c.items.filter((i) => i.district === d));
    if (s.id === 'city') {
      sec.appendChild(h('p', 'q-lead', 'This portfolio is also a small 3D city built entirely in code: each building is a chapter of my work. Walk it, or let it show you around.'));
      const grid = h('div', 'q-grid q-grid-3');
      const mk = (title: string, text: string, label: string, fn: () => void) => {
        const el = h('article', 'q-card');
        el.append(h('h3', undefined, title), h('p', 'q-muted', text));
        const b = h('button', 'btn', label);
        b.type = 'button';
        b.addEventListener('click', fn);
        el.appendChild(b);
        return el;
      };
      grid.append(
        mk('Walk it', 'WASD and mouse on desktop, a thumbstick on phones. Point at any building for the details.', 'Enter the city', handlers.enter),
        mk('60-second tour', 'A guided walk through school, jobs, projects and skills with a caption at each stop.', 'Take the tour', handlers.tour),
        mk('Under the hood', 'Procedural geometry, instanced meshes, merged draw calls and a gzip-budgeted bundle. Press I in the city for live stats.', 'See it run', handlers.enter),
      );
      sec.appendChild(grid);
    } else if (s.id === 'experience') {
      const tl = h('div', 'q-timeline');
      // newest first: the founder role (present) then the jobs by their listed order reversed
      const ongoing = items.filter((i) => /Present/.test(i.meta ?? ''));
      const past = items.filter((i) => !/Present/.test(i.meta ?? '')).reverse(); // content lists oldest first
      [...ongoing, ...past].forEach((it) => tl.appendChild(timelineEntry(it)));
      sec.appendChild(tl);
    } else if (s.id === 'projects') {
      for (const it of items) {
        it.body.forEach((p) => sec.appendChild(h('p', 'q-lead', p.replace(/\s*Pick one below\.?/, ''))));
        const grid = h('div', 'q-grid');
        (it.sections ?? []).forEach((p) => grid.appendChild(card(p.title, p)));
        sec.appendChild(grid);
      }
    } else if (s.id === 'skills') {
      for (const it of items) {
        it.body.forEach((p) => sec.appendChild(h('p', 'q-lead', p.replace(/\s*Pick a tab\.?/, ''))));
        const grid = h('div', 'q-grid q-grid-skills');
        (it.sections ?? []).forEach((g) => grid.appendChild(skillGroup(g.title, g)));
        sec.appendChild(grid);
      }
    } else if (s.id === 'education') {
      items.forEach((it) => sec.appendChild(card(it.title, { ...it, body: it.body })));
    } else {
      for (const it of items) {
        it.body.forEach((p) => sec.appendChild(h('p', 'q-lead', p)));
        if (it.bullets) sec.appendChild(chips(it.bullets));
        const grid = h('div', 'q-grid');
        (it.zones ?? []).forEach((z) => grid.appendChild(card(z.title, { body: z.body, bullets: z.bullets, tags: z.tags, links: z.links })));
        sec.appendChild(grid);
      }
    }
    sections.push(sec);
    wrap.appendChild(sec);
  }

  const foot = h('footer', 'q-foot');
  foot.appendChild(h('div', 'q-foot-title', "Let's talk"));
  const fl = h('div', 'q-links');
  c.links.forEach((l, i) => fl.appendChild(link(l.label, l.url, i === 0 ? 'btn primary' : 'btn')));
  foot.appendChild(fl);
  foot.appendChild(h('p', 'q-muted', `${c.name} · ${c.role}`));
  wrap.appendChild(foot);
  root.replaceChildren(wrap);

  const page: Page = {
    slot,
    setCity(state) {
      overlay.classList.toggle('ready', state === 'ready');
      overlay.classList.toggle('none', state === 'none');
      hint.textContent = state === 'ready' ? 'Click to walk around' : state === 'none' ? '3D is not available on this device' : 'Loading the 3D city…';
      overlay.disabled = state === 'none';
      document.querySelectorAll<HTMLButtonElement>('.q-walk, .q-grid-3 .btn').forEach((b) => (b.disabled = state === 'none'));
      wrap.classList.toggle('q-no3d', state === 'none');
    },
  };
  page.setCity('loading');

  // One photo at a time: the top bar only shows the small one once the big hero portrait has scrolled away.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => bar.classList.toggle('mini', !e.isIntersecting), { threshold: 0 }).observe(heroAvatar);
  }

  // highlight the section in view
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) navLinks.forEach((a, i) => a.classList.toggle('on', sections[i] === e.target));
      },
      { rootMargin: '-35% 0px -55% 0px' },
    );
    sections.forEach((s) => io.observe(s));
  }
  return page;
}
