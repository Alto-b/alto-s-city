import * as THREE from 'three';
import { CAMPUS_X0 } from './buildings';
import { ROADS, toWorld } from './layout';
import { swayClock } from './sway';

interface Emitter {
  x: number;
  y: number;
  z: number;
  /** drift direction of the steam (a light breeze) */
  wx: number;
  wz: number;
}

const PUFFS = 12;
const LIFE = 3.4;

/**
 * Small ambient life: steam rising from the café vent and the kiosk's espresso machine, and a loose flock of birds
 * circling high over the city by day. All instanced, a handful of draw calls, nothing allocated per frame.
 */
export function createFx(scene: THREE.Scene, reduceMotion: boolean) {
  const group = new THREE.Group();
  scene.add(group);

  const kiosk = toWorld(ROADS.campus, CAMPUS_X0 + 67.5 + 1.8, -30 + 21.25 + 0.6);
  const emitters: Emitter[] = [
    { x: 16.5, y: 4.35, z: -12.5, wx: 0.25, wz: 0.1 }, // café vent
    { x: kiosk.x, y: 1.85, z: kiosk.z, wx: 0.1, wz: 0.12 }, // kiosk espresso machine
  ];
  const steam = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 7, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }),
    emitters.length * PUFFS,
  );
  steam.frustumCulled = false;
  group.add(steam);

  // birds: two thin wings; the tips beat up and down in the vertex shader
  const wing = new Float32Array([0, 0, 0.14, 0, 0, -0.14, -0.55, 0, 0, 0, 0, 0.14, 0, 0, -0.14, 0.55, 0, 0]);
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.BufferAttribute(wing, 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2140, side: THREE.DoubleSide, fog: true });
  birdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlap = swayClock;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlap;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
       transformed.y += abs(position.x) * sin(uFlap * 9.0 + ph) * 0.9;`,
    );
  };
  const BIRDS = reduceMotion ? 0 : 12;
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, Math.max(1, BIRDS));
  birds.frustumCulled = false;
  birds.count = BIRDS;
  group.add(birds);
  const flock = Array.from({ length: BIRDS }, (_, i) => ({
    r: 26 + ((i * 37) % 34),
    h: 22 + ((i * 53) % 13),
    a0: (i / BIRDS) * Math.PI * 2 + i,
    v: 4 + ((i * 11) % 5) * 0.5,
    dir: i % 3 === 0 ? -1 : 1,
  }));

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  function update(px: number, pz: number, night: number): void {
    const t = performance.now() / 1000;
    // steam (only when the walker is within sight of it)
    emitters.forEach((em, ei) => {
      const near = Math.hypot(em.x - px, em.z - pz) < 70;
      for (let i = 0; i < PUFFS; i++) {
        const u = (t / LIFE + i / PUFFS + ei * 0.37) % 1;
        const s = near && !reduceMotion ? 0.07 + Math.sin(u * Math.PI) * 0.3 : 0;
        p.set(em.x + em.wx * u * 1.6 + Math.sin(u * 6 + i) * 0.08, em.y + u * 1.7, em.z + em.wz * u * 1.6 + Math.cos(u * 5 + i) * 0.08);
        sc.set(s, s, s);
        steam.setMatrixAt(ei * PUFFS + i, m.compose(p, q.identity(), sc));
      }
    });
    steam.instanceMatrix.needsUpdate = true;
    // birds (daytime only)
    birds.visible = night < 0.6 && BIRDS > 0;
    if (!birds.visible) return;
    flock.forEach((b, i) => {
      const a = b.a0 + b.dir * (t * b.v) / b.r;
      p.set(Math.cos(a) * b.r, b.h + Math.sin(t * 0.6 + i) * 1.5, Math.sin(a) * b.r);
      // face along the circle
      e.set(0, Math.atan2(-b.dir * Math.cos(a), b.dir * Math.sin(a)) + Math.PI / 2, 0);
      q.setFromEuler(e);
      sc.set(1.4, 1.4, 1.4);
      birds.setMatrixAt(i, m.compose(p, q, sc));
    });
    void up;
    birds.instanceMatrix.needsUpdate = true;
  }

  return { update };
}
