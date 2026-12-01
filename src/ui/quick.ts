import type { Block, Content, Item, Section } from '../content';
import { h, link } from './dom';

const ORDER: { id: string; label: string; districts: string[] }[] = [
  { id: 'experience', label: 'Experience', districts: ['codefascia', 'experience'] },
  { id: 'projects', label: 'Projects', districts: ['projects'] },
  { id: 'skills', label: 'Skills', districts: ['skills'] },
  { id: 'city', label: 'The city', districts: [] },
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

/** A tiny dusk skyline in SVG, a nod to the 3D city; deterministic so it never shifts between visits. */
function skyline(): string {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const W = 1000;
  const H = 170;
  let x = -10;
  let bld = '';
  let win = '';
  while (x < W) {
    const w = 38 + Math.floor(rnd() * 70);
    const bh = 34 + Math.floor(rnd() * 96);
    const y = H - 26 - bh;
    bld += `<rect x="${x}" y="${y}" width="${w}" height="${bh + 4}" fill="#1b1230"/>`;
    for (let wy = y + 10; wy < H - 36; wy += 14) for (let wx = x + 8; wx < x + w - 8; wx += 12) if (rnd() > 0.55) win += `<rect x="${wx}" y="${wy}" width="5" height="7" rx="1" fill="#ffc86b" opacity="${(0.55 + rnd() * 0.4).toFixed(2)}"/>`;
    x += w + 4 + Math.floor(rnd() * 8);
  }
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="A skyline at dusk" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1b4a"/><stop offset="0.55" stop-color="#8a3f7c"/><stop offset="1" stop-color="#ff9a5e"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#dusk)"/>${bld}${win}
  <rect y="${H - 26}" width="${W}" height="26" fill="#0f0a1c"/>
  <path d="M0 ${H - 13} H${W}" stroke="#c9b68a" stroke-width="2" stroke-dasharray="16 14" opacity="0.8"/></svg>`;
}

/** App screenshots, if you have added them as public/apps/<slug>/1.png … 4.png: shown in phone frames; nothing appears otherwise. */
function screenshots(title: string): HTMLElement {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const strip = h('div', 'q-shots');
  strip.hidden = true;
  for (let n = 1; n <= 4; n++) {
    const img = new Image();
    img.alt = `${title} screenshot ${n}`;
    img.loading = 'lazy';
    img.addEventListener('load', () => {
      const frame = h('span', 'q-phone');
      frame.appendChild(img);
      strip.appendChild(frame);
      strip.hidden = false;
    });
    img.src = `${import.meta.env.BASE_URL}apps/${slug}/${n}.png`;
  }
  return strip;
}

const textLine = (k: string | undefined, v: string): HTMLElement => {
  const row = h('div', 'q-line');
  if (k) row.appendChild(h('span', 'q-k', k));
  row.appendChild(h('span', 'q-v', v));
  return row;
};

/** "State management: GetX · Bloc · Provider" -> a label and a plain comma-separated line. */
function labelled(b: string): HTMLElement {
  const [label, rest] = b.split(/:\s(.+)/);
  return rest ? textLine(label, rest.split(/\s*·\s*/).join(', ')) : textLine(undefined, b);
}

function entry(it: Item): HTMLElement {
  const m = parseMeta(it.meta);
  const art = h('article', 'q-entry');
  const when = h('div', 'q-when');
  when.appendChild(h('div', 'q-when-dates', m.dates ?? ''));
  if (m.place) when.appendChild(h('div', 'q-when-place', m.place));
  const body = h('div', 'q-entry-body');
  body.appendChild(h('h3', undefined, it.full ?? it.title));
  const role = [m.role, m.type].filter(Boolean).join(' · ');
  if (role) body.appendChild(h('div', 'q-role-line', role));
  it.body.forEach((p) => body.appendChild(h('p', undefined, p)));
  art.append(when, body);
  return art;
}

function project(p: Section): HTMLElement {
  const art = h('article', 'q-project');
  const head = h('div', 'q-project-head');
  head.appendChild(h('h3', undefined, p.title));
  art.appendChild(head);
  p.body.forEach((t) => art.appendChild(h('p', 'q-lead-sm', t)));
  // the tech as one plain line (no arrows, no chips)
  const tech = p.stack?.length ? p.stack.map((l) => l.tech) : p.tags ?? [];
  if (tech.length) {
    const built = h('p', 'q-built');
    built.append(h('span', 'q-built-k', 'Built with'), h('span', undefined, [...new Set(tech.flatMap((t) => t.split(' · ')))].join(', ')));
    art.appendChild(built);
  }
  if (p.bullets?.length) art.appendChild(h('p', 'q-feat', p.bullets.join(' · ')));
  if (p.story) {
    const st = h('div', 'q-story');
    const part = (label: string, text?: string) => {
      if (!text) return;
      const para = h('p');
      para.append(h('strong', undefined, `${label} `), text);
      st.appendChild(para);
    };
    part('The problem.', p.story.problem);
    part('What I did.', p.story.approach);
    part('How it went.', p.story.outcome);
    art.appendChild(st);
  }
  art.appendChild(screenshots(p.title));
  if (p.links?.length) {
    const row = h('div', 'q-inline-links');
    p.links.forEach((l) => row.appendChild(link(`${l.label} ↗`, l.url, 'q-link')));
    art.appendChild(row);
  }
  return art;
}

function skillGroup(g: Section): HTMLElement {
  const el = h('div', 'q-skill');
  el.appendChild(h('h3', undefined, g.title));
  (g.bullets ?? []).forEach((b) => el.appendChild(labelled(b)));
  if (g.tags?.length) el.appendChild(textLine(undefined, g.tags.join(', ')));
  return el;
}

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

const plain = (b: Block): string => b.body[0] ?? '';

/** The portfolio page: also the no-WebGL fallback and the accessible/SEO copy. */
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
  const cv = h('a', 'btn q-print', 'Download resume');
  cv.href = `${import.meta.env.BASE_URL}Alto-B-Puthethu-Resume.pdf`;
  cv.setAttribute('download', 'Alto-B-Puthethu-Resume.pdf');
  const actions = h('div', 'q-bar-actions');
  actions.append(cv);
  bar.append(brand, nav, actions);
  wrap.appendChild(bar);

  // ---- Hero ----
  const hero = h('section', 'q-hero');
  hero.id = 'q-top';
  const text = h('div', 'q-hero-text');
  const heroAvatar = avatar('q-avatar-lg');
  const who = h('div', 'q-who');
  who.append(h('h1', undefined, c.name), h('p', 'q-role', c.role));
  text.appendChild(h('div', 'q-head')).append(heroAvatar, who);
  text.appendChild(h('p', 'q-intro', c.intro));
  const founder = c.items.find((i) => i.id === 'codefascia-co');
  const latest = c.items.filter((i) => i.district === 'experience').at(-1);
  const facts = h('dl', 'q-facts');
  const fact = (k: string, v: string) => facts.append(h('dt', undefined, k), h('dd', undefined, v));
  fact('Based in', c.location);
  if (founder) fact('Now', `Founder, ${founder.title} (since ${(parseMeta(founder.meta).dates ?? '').split(' – ')[0]})`);
  if (latest) fact('Previously', `${parseMeta(latest.meta).role}, ${latest.full ?? latest.title}`);
  fact('Focus', c.focus.join(' · '));
  text.appendChild(facts);
  const links = h('div', 'q-links');
  c.links.forEach((l) => links.appendChild(link(l.label, l.url, 'q-link')));
  text.appendChild(links);

  const preview = h('div', 'q-preview');
  const slot = h('div', 'q-preview-slot');
  const overlay = h('button', 'q-preview-cta');
  overlay.type = 'button';
  overlay.setAttribute('aria-label', 'Enter the 3D city');
  const hint = h('span', 'q-preview-hint', 'Loading the 3D city…');
  overlay.append(h('span', 'q-preview-btn', 'Explore my city'), hint);
  overlay.addEventListener('click', handlers.enter);
  preview.append(slot, overlay);
  const live = h('div', 'q-preview-tag');
  live.append(h('span', 'q-live-dot'), 'Live');
  preview.appendChild(live);
  hero.append(text, preview);
  wrap.appendChild(hero);

  // ---- Sections: a narrow heading column and a wide content column ----
  const sections: HTMLElement[] = [];
  for (const s of ORDER) {
    const sec = h('section', 'q-section');
    sec.id = `q-${s.id}`;
    sec.appendChild(h('h2', undefined, s.label));
    const body = h('div', 'q-section-body');
    const items = s.districts.flatMap((d) => c.items.filter((i) => i.district === d));
    if (s.id === 'experience') {
      const ongoing = items.filter((i) => /Present/.test(i.meta ?? ''));
      const past = items.filter((i) => !/Present/.test(i.meta ?? '')).reverse(); // content lists oldest first
      [...ongoing, ...past].forEach((it) => body.appendChild(entry(it)));
    } else if (s.id === 'projects') {
      for (const it of items) {
        it.body.forEach((t) => body.appendChild(h('p', 'q-lead', t.replace(/\s*Pick one below\.?/, ''))));
        (it.sections ?? []).forEach((p) => body.appendChild(project(p)));
      }
    } else if (s.id === 'skills') {
      for (const it of items) {
        it.body.forEach((t) => body.appendChild(h('p', 'q-lead', t.replace(/\s*Pick a tab\.?/, ''))));
        const list = h('div', 'q-skills');
        (it.sections ?? []).forEach((g) => list.appendChild(skillGroup(g)));
        body.appendChild(list);
      }
    } else if (s.id === 'city') {
      body.appendChild(h('p', 'q-lead', 'This portfolio is also a small 3D city built entirely in code, and each building is a chapter of my work. Walk it yourself, or let it show you around.'));
      const row = h('div', 'q-inline-links');
      const mk = (label: string, fn: () => void) => {
        const b = h('button', 'q-link q-link-btn', label);
        b.type = 'button';
        b.addEventListener('click', fn);
        return b;
      };
      row.append(mk('Walk the city →', handlers.enter), mk('Take the 60-second tour →', handlers.tour));
      body.appendChild(row);
    } else if (s.id === 'education') {
      items.forEach((it) => body.appendChild(entry(it)));
    } else {
      for (const it of items) {
        it.body.forEach((t) => body.appendChild(h('p', 'q-lead', t)));
        (it.zones ?? []).forEach((z) => body.appendChild(textLine(z.title, plain(z))));
      }
    }
    sec.appendChild(body);
    sections.push(sec);
    wrap.appendChild(sec);
  }

  // ---- Footer: the skyline, then the ways to reach me ----
  const foot = h('footer', 'q-foot');
  const sky = h('div', 'q-skyline');
  sky.innerHTML = skyline();
  foot.appendChild(sky);
  foot.appendChild(h('h2', undefined, "Let's talk"));
  const fl = h('div', 'q-links');
  c.links.forEach((l) => fl.appendChild(link(l.label, l.url, l.label === 'Email' ? 'btn primary' : 'q-link')));
  foot.appendChild(fl);
  foot.appendChild(h('p', 'q-muted', `${c.name} · ${c.role} · ${c.location}`));
  wrap.appendChild(foot);
  root.replaceChildren(wrap);

  const page: Page = {
    slot,
    setCity(state) {
      overlay.classList.toggle('ready', state === 'ready');
      overlay.classList.toggle('none', state === 'none');
      hint.textContent = state === 'ready' ? 'Click to walk around' : state === 'none' ? '3D is not available on this device' : 'Loading the 3D city…';
      overlay.disabled = state === 'none';
      document.querySelectorAll<HTMLElement>('.q-walk, .q-link-btn').forEach((b) => ((b as HTMLButtonElement).disabled = state === 'none'));
      wrap.classList.toggle('q-no3d', state === 'none');
    },
  };
  page.setCity('loading');

  // One photo at a time: the top bar only shows the small one once the big hero portrait has scrolled away.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => bar.classList.toggle('mini', !e.isIntersecting), { threshold: 0 }).observe(heroAvatar);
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
