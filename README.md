# Alto's City

A portfolio site for **Alto B Puthethu**, Senior Mobile Engineer (Flutter · Android & iOS), with a small first-person 3D city
built into it. The page is the portfolio (experience, projects with stack diagrams, skills, education); the city is a
feature: a live preview sits in the hero, and **Explore my city** takes over the screen so you can walk it. Each building is
a chapter of the same story. Everything in 3D is generated in code: no models, no downloaded textures.

- Desktop: WASD, mouse look, Space to jump, Ctrl to crouch, `M` map, `V` details, `I` performance panel.
- Phone: floating joystick, drag to look, jump/crouch buttons, tap a building to be walked there, haptic feedback.
- The page itself is the fast, accessible, printable version of all the content (also the fallback without WebGL).
- Guided tour: a 60-second walk through the strongest parts, with captions.

## Stack

Vite · TypeScript (strict) · three.js (vanilla, no framework) · Vitest · GitHub Actions. A service worker makes the site
work offline after the first visit and it is installable as a PWA.

## How it is built

The page renders first with no 3D code (about 8 kB of gzipped JS). The city is a separate lazy-loaded chunk: it
downloads when the browser is idle, drives a low-cost autopilot preview in the hero (about 30 fps, paused when off screen
or in a background tab), and moves its canvas to a full-screen layer when you enter. Leaving restores the scroll position.

```
content.json ──► ui/ (intro, card, pill, tour, map, stats)       DOM, no framework
      │
      └────────► scene/world.ts ──► buildings · campus · park · home · people · traffic
                      │
                      ├─ layout.ts   street-local frames: every road is its own coordinate frame, buildings are built
                      │              once in "street space" and placed with a quarter-turn + translation
                      ├─ merge.ts    bakes static meshes that share a material into one draw call
                      └─ controls/free.ts   walking, collision (2D boxes, optional min-height), jump, crouch, glides
```

Key decisions (and why):

| Decision | Reason |
| --- | --- |
| Street-local frames instead of world coordinates | One building builder works on every road; collision data is converted once with `boxToWorld`. |
| Procedural everything | Tiny payload, no loading screens, the scene is the proof of the work. |
| Static mesh merging (`scene/merge.ts`) | Hundreds of small meshes per building become a few draw calls per material. Animated or blended meshes opt out. |
| Instancing for repeated things (windows, trees, lamps, parked cars, flowers) | One draw call per kind. |
| 2D AABB collision with an optional `minY` | Cheap and predictable on phones; lets you crouch under a volleyball net without a physics engine. |
| Distance culling for people and traffic | Far walkers and cars are not drawn or animated. |
| Quick view as a first-class mode | Accessibility, SEO and the no-WebGL fallback all share one content source. |

## Performance

- JS is split into an app chunk and a long-cached `three` chunk. CI fails the build if gzipped JS exceeds 256 KiB.
- Press `I` in the city for live fps, draw calls, triangle count, geometry/texture counts and shipped JS size.
- Visual effects scale with the device ("effects" line in the `I` panel): **high** = soft sun shadows that follow you + a night-time
  bloom (separate lazy chunk); **medium** = shadows; **low** = neither (phones, slow GPUs, the hero preview). It starts at high on
  desktop, low on touch devices, and steps down by itself if frames are slow. Force a level with `?quality=low|medium|high`.
- Ambient life is cheap by design: tree sway is a vertex-shader tweak on already-instanced trees, birds and steam are single
  instanced meshes, clouds are procedural in the sky shader, and water takes its colour from the sky.
- Pixel ratio is capped (1.5 on touch devices) and drops to 1 automatically if the first seconds are slow.

## Content

All text lives in `src/content.json` (items, rooms, tour stops, links). Project cards include a layered **stack diagram**
built from each project's listed technologies.

### Real app screenshots

The display cabinets in the Projects building show generated placeholder screens until you add real ones:

```
public/apps/<app-slug>/1.png   (up to 4 per app, portrait phone screenshots)
```

Slugs: `word-bombs`, `codefascia`, `english-mastery`, `medilink`. They cycle automatically every few seconds.

## Resume PDF

`public/Alto-B-Puthethu-Resume.pdf` is generated from `src/content.json` (one A4 page, selectable text). Regenerate it after
changing the content: `npm run resume` (needs Chrome; set `CHROME_PATH` if it is not in the default macOS location).

## Scripts

```
npm run dev         # local dev server
npm run typecheck   # tsc --noEmit
npm test            # unit tests (paths, layout maths)
npm run build       # type-check + production build
npm run resume      # rebuild the resume PDF from the content
```

## Deploying

It is a static site (`dist/`): Netlify, Vercel, GitHub Pages or any static host. After choosing a domain, set absolute URLs
for `og:image` / `twitter:image` in `index.html` so link previews resolve.

## Credits

Typeface: [Inter](https://rsms.me/inter/) by Rasmus Andersson, SIL Open Font License 1.1 (variable latin subset, self-hosted in `public/fonts/`).
