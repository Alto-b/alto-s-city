import { describe, expect, it } from 'vitest';
import { boxToWorld, LOOP_HALF, loopProgress, ROADS, toWorld } from './layout';

describe('loopProgress', () => {
  it('starts at the south-east corner and runs clockwise', () => {
    expect(loopProgress(LOOP_HALF, LOOP_HALF)).toBeCloseTo(0);
    expect(loopProgress(-LOOP_HALF, LOOP_HALF)).toBeCloseTo(0.25); // south-west
    expect(loopProgress(-LOOP_HALF, -LOOP_HALF)).toBeCloseTo(0.5); // north-west
    expect(loopProgress(LOOP_HALF, -LOOP_HALF)).toBeCloseTo(0.75); // north-east
  });

  it('is continuous from inside the park and stays within 0..1', () => {
    for (const [x, z] of [[0, 0.001], [5, -3], [-12, 9], [29, 29]]) {
      const p = loopProgress(x, z);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });
});

describe('street frames', () => {
  it('maps street-local points to world space (south side runs west from the SE corner)', () => {
    const p = toWorld(ROADS.south, 0, -10); // 10 m along the road
    expect(p.x).toBeCloseTo(LOOP_HALF - 10);
    expect(p.z).toBeCloseTo(LOOP_HALF);
  });

  it('converts a local box to an axis-aligned world box and keeps a minimum height', () => {
    const b = boxToWorld(ROADS.north, { minX: -1, maxX: 1, minZ: -5, maxZ: -3, minY: 1.5 });
    expect(b.minX).toBeLessThan(b.maxX);
    expect(b.minZ).toBeLessThan(b.maxZ);
    expect(b.minY).toBe(1.5);
  });
});
