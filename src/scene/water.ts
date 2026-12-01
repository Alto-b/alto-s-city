import * as THREE from 'three';

interface Water {
  mat: THREE.MeshBasicMaterial;
  base: THREE.Color;
  tex: THREE.CanvasTexture | null;
  speed: number;
}
const waters: Water[] = [];

/** A soft, tileable pattern of light ripples. */
function rippleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9d6e6';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    const x = (i * 53) % 128;
    const y = (i * 37) % 128;
    g.strokeStyle = `rgba(255,255,255,${0.25 + ((i * 7) % 5) * 0.08})`;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, y, 16 + (i % 4) * 5, 3 + (i % 3), 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.ellipse(x - 128, y, 16 + (i % 4) * 5, 3 + (i % 3), 0, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A still water surface that picks up the sky colour and gently shimmers. */
export function registerWater(mat: THREE.MeshBasicMaterial, repeat: [number, number], speed = 0.02): void {
  const tex = rippleTexture();
  tex.repeat.set(repeat[0], repeat[1]);
  mat.map = tex;
  waters.push({ mat, base: mat.color.clone(), tex, speed });
}

export function updateWater(t: number, horizon: THREE.Color, night: number): void {
  for (const w of waters) {
    w.mat.color.copy(w.base).lerp(horizon, 0.4 * (1 - night * 0.6)).multiplyScalar(0.55 + 0.45 * (1 - night));
    if (w.tex) {
      w.tex.offset.set(t * w.speed, t * w.speed * 0.6);
    }
  }
}
