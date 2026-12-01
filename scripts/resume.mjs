// Builds public/Alto-B-Puthethu-Resume.pdf from src/content.json (needs Chrome; set CHROME_PATH if it is not at the default).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const c = JSON.parse(fs.readFileSync(path.join(root, 'src/content.json'), 'utf8'));
const font = fs.readFileSync(path.join(root, 'public/fonts/inter-latin-var.woff2')).toString('base64');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = path.join(root, 'public/Alto-B-Puthethu-Resume.pdf');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const parse = (meta = '') => {
  const p = meta.split(' · ');
  const di = p.findIndex((x) => /\d{4}/.test(x));
  return di < 0 ? { role: meta } : { role: p[0], type: di > 1 ? p[1] : '', dates: p[di], place: p[di + 1] || '' };
};
const item = (id) => c.items.find((i) => i.id === id);
const email = (c.links.find((l) => l.label === 'Email')?.url || '').replace('mailto:', '');
const show = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const links = c.links.filter((l) => l.label !== 'Email');

const jobs = [...c.items.filter((i) => ['codefascia', 'experience'].includes(i.district))];
const ongoing = jobs.filter((j) => /Present/.test(j.meta || ''));
const past = jobs.filter((j) => !/Present/.test(j.meta || '')).reverse();

const job = (j) => {
  const m = parse(j.meta);
  return `<div class="job"><div class="row"><h3>${esc(j.full ?? j.title)}</h3><span class="when">${esc(m.dates || '')}</span></div>
  <div class="row sub"><span>${esc([m.role, m.type].filter(Boolean).join(' · '))}</span><span>${esc(m.place || '')}</span></div>
  ${j.body.map((b) => `<p>${esc(b)}</p>`).join('')}</div>`;
};

const projects = item('projects').sections.map((p) => {
  const stack = (p.stack || []).map((l) => l.tech).join(' · ');
  return `<div class="proj"><div class="row"><h3>${esc(p.title)}</h3><span class="when">${esc(p.meta || stack)}</span></div>
  ${p.meta && stack ? `<div class="sub">${esc(stack)}</div>` : ''}
  ${p.body.map((b) => `<p>${esc(b)}</p>`).join('')}
  ${p.bullets ? `<p class="feat">${p.bullets.map(esc).join(' · ')}</p>` : ''}
  ${p.links ? `<div class="sub">${p.links.map((l) => esc(show(l.url))).join(' · ')}</div>` : ''}</div>`;
}).join('');

const skills = item('skills').sections.map((s) => {
  const items = [...(s.tags || []), ...(s.bullets || [])].join(' · ').replace(/(^|\s·\s)([^:·]+):\s/g, '$1<b>$2:</b> ');
  return `<div class="skill"><span class="k">${esc(s.title)}</span><span class="v">${items}</span></div>`;
}).join('');

const edu = item('igcas');
const eduM = parse(edu.meta);

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2'); }
@page { size: A4; margin: 10mm 13mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; font: 9pt/1.36 Inter, sans-serif; color: #1b1f26; }
h1 { font-size: 22pt; margin: 0; letter-spacing: -0.02em; }
.role { color: #c93a08; font-weight: 600; font-size: 11pt; margin: 2px 0 6px; }
.contact { color: #4a5362; font-size: 9pt; }
.contact span + span::before { content: ' · '; }
h2 { font-size: 8.6pt; letter-spacing: 0.14em; text-transform: uppercase; color: #c93a08; border-bottom: 1px solid #d9dde4; padding-bottom: 2px; margin: 9px 0 5px; }
h3 { font-size: 10.4pt; margin: 0; }
p { margin: 3px 0; }
.row { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.when { color: #4a5362; font-size: 9pt; white-space: nowrap; }
.sub { color: #4a5362; font-size: 9pt; display: flex; justify-content: space-between; }
.job, .proj { margin-bottom: 5px; break-inside: avoid; }
.feat { color: #3a4250; font-size: 8.8pt; }
.tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.tags span { font-size: 8pt; padding: 1px 7px; border: 1px solid #d9dde4; border-radius: 99px; color: #3a4250; }
ul { margin: 3px 0 3px 16px; padding: 0; }
li { margin: 1px 0; }
.skill { display: flex; gap: 10px; margin: 3px 0; break-inside: avoid; }
.k { width: 120px; flex: none; font-weight: 600; }
.v { color: #2b313b; }
.summary { margin: 8px 0 0; color: #2b313b; }
</style>
<h1>${esc(c.name)}</h1>
<div class="role">${esc(c.role)}</div>
<div class="contact"><span>${esc(c.location)}</span><span>${esc(email)}</span>${links.map((l) => `<span>${esc(show(l.url))}</span>`).join('')}</div>
<p class="summary">${esc(c.intro)}</p>
<h2>Experience</h2>${[...ongoing, ...past].map(job).join('')}
<h2>Projects</h2>${projects}
<h2>Skills</h2>${skills}
<h2>Education</h2><div class="job"><div class="row"><h3>${esc(edu.full ?? edu.title)}</h3><span class="when">${esc(eduM.dates || '')}</span></div><div class="sub">${esc(eduM.role || '')}</div></div>`;

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new' });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
if (process.env.PREVIEW) {
  await page.setViewport({ width: 794, height: 1123 });
  await page.screenshot({ path: process.env.PREVIEW, fullPage: true });
}
await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log('wrote', path.relative(root, out));
