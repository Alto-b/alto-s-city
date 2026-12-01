import { h } from './dom';

export interface RenderInfo {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  quality: string;
}

/** "Under the hood" panel (press I): frame rate, GPU work and shipped JS size. */
export function createStats(root: HTMLElement, info: () => RenderInfo) {
  const panel = h('aside', 'stats');
  panel.setAttribute('aria-label', 'Performance stats');
  panel.appendChild(h('div', 'stats-title', 'Under the hood'));
  const body = h('pre', 'stats-body');
  panel.appendChild(body);
  panel.appendChild(h('div', 'stats-note', 'Fully procedural: no models or textures downloaded. Instanced meshes, merged geometry, one scene.'));
  root.appendChild(panel);

  let frames = 0;
  let last = performance.now();
  let fps = 0;
  let worst = 0;
  let prev = last;
  let open = false;

  const jsKb = () => {
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const bytes = res.filter((r) => r.name.endsWith('.js')).reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0);
    return bytes ? `${(bytes / 1024).toFixed(0)} kB` : 'n/a (dev)';
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyI' && !e.repeat && !e.metaKey && !e.ctrlKey && document.body.dataset.mode === 'walk') {
      open = !open;
      panel.classList.toggle('on', open);
    }
  });

  return {
    update(now: number): void {
      frames++;
      worst = Math.max(worst, now - prev);
      prev = now;
      if (now - last < 500) return;
      fps = (frames * 1000) / (now - last);
      frames = 0;
      last = now;
      if (!open) {
        worst = 0;
        return;
      }
      const i = info();
      body.textContent =
        `fps          ${fps.toFixed(0)}  (worst frame ${worst.toFixed(0)} ms)\n` +
        `draw calls   ${i.calls}\n` +
        `triangles    ${(i.triangles / 1000).toFixed(1)}k\n` +
        `geometries   ${i.geometries}\n` +
        `textures     ${i.textures}\n` +
        `effects      ${i.quality}\n` +
        `JS shipped   ${jsKb()}\n` +
        `pixel ratio  ${window.devicePixelRatio.toFixed(1)}`;
      worst = 0;
    },
  };
}
