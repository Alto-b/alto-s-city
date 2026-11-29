export interface Pt {
  x: number;
  z: number;
}

/** A polyline in world space (closed ring or open line) that can be sampled by distance along it. */
export class Path {
  readonly cum: number[] = [0];
  readonly len: number;

  constructor(
    readonly pts: Pt[],
    readonly closed: boolean,
  ) {
    const n = pts.length + (closed ? 1 : 0);
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1];
      const b = pts[i % pts.length];
      this.cum.push(this.cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.len = this.cum[this.cum.length - 1];
  }

  /** Position and unit heading at distance `s` (wraps on rings, clamps on open lines). */
  at(s: number): { x: number; z: number; hx: number; hz: number } {
    const L = this.len;
    s = this.closed ? ((s % L) + L) % L : Math.min(L, Math.max(0, s));
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo % this.pts.length];
    const b = this.pts[(lo + 1) % this.pts.length];
    const seg = this.cum[lo + 1] - this.cum[lo] || 1;
    const t = (s - this.cum[lo]) / seg;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, hx: (b.x - a.x) / seg, hz: (b.z - a.z) / seg };
  }
}

/**
 * A rounded square ring centred on the origin with half-extent R. Clockwise (as the loop is walked: south side heading
 * west, then north, east) unless `cw` is false.
 */
export function roundedSquare(R: number, c: number, cw: boolean): Pt[] {
  const k = R - c;
  const corners: [number, number, number][] = [
    [-k, k, Math.PI / 2], // SW
    [-k, -k, Math.PI], // NW
    [k, -k, Math.PI * 1.5], // NE
    [k, k, 0], // SE
  ];
  const pts: Pt[] = [];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (i / 6) * (Math.PI / 2);
      pts.push({ x: cx + c * Math.cos(a), z: cz + c * Math.sin(a) });
    }
  }
  return cw ? pts : pts.reverse();
}

/** Yaw (about y) for a model whose forward is -z to face along (hx, hz). */
export const yawFor = (hx: number, hz: number): number => Math.atan2(-hx, -hz);
