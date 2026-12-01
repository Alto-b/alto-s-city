import { describe, expect, it } from 'vitest';
import { Path, roundedSquare, yawFor } from './paths';

describe('Path', () => {
  const line = new Path([{ x: 0, z: 0 }, { x: 10, z: 0 }], false);

  it('measures its length', () => {
    expect(line.len).toBeCloseTo(10);
  });

  it('samples position and heading along an open line, clamping at the ends', () => {
    expect(line.at(5)).toMatchObject({ x: 5, z: 0, hx: 1, hz: 0 });
    expect(line.at(-3).x).toBe(0);
    expect(line.at(99).x).toBe(10);
  });

  it('wraps on a closed ring', () => {
    const ring = new Path(roundedSquare(30, 3, true), true);
    const a = ring.at(2);
    const b = ring.at(2 + ring.len);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.z).toBeCloseTo(a.z);
  });
});

describe('roundedSquare', () => {
  it('stays on the requested half-extent', () => {
    for (const p of roundedSquare(30, 3, true)) expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(30 + 1e-9);
  });

  it('runs clockwise (south side heading west) unless reversed', () => {
    const cw = new Path(roundedSquare(30, 3, true), true).at(0);
    expect(cw.hx).toBeLessThan(0); // heading west
    const ccw = new Path(roundedSquare(30, 3, false), true).at(0);
    expect(ccw.hx).toBeGreaterThan(0);
  });
});

describe('yawFor', () => {
  it('faces -z at yaw 0 and +x at -90 degrees (the camera convention)', () => {
    expect(yawFor(0, -1)).toBeCloseTo(0);
    expect(yawFor(1, 0)).toBeCloseTo(-Math.PI / 2);
  });
});
