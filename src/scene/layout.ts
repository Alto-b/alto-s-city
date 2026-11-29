import * as THREE from 'three';
import { CAMPUS_DEPTH, CAMPUS_X0, EDU_ROAD_LENGTH, type Box } from './buildings';

/** Half side of the loop's centreline: 60 m sides, a neighbourhood-sized block. */
export const LOOP_HALF = 30;
/** Half size of the park inside the loop (inner edge of the inner sidewalk). */
export const INNER_HALF = LOOP_HALF - 9.6;

export interface Road {
  id: string;
  /** World position of the road's origin (its start centre-line point). */
  ox: number;
  oz: number;
  /** Rotation about y: the road's local -z axis (its direction of travel) maps to the world. */
  theta: number;
  length: number;
  kind: 'loop' | 'branch' | 'virtual';
  /** Loop sides: along-distance of the branch that leaves this side (so props skip the junction). */
  junction?: number;
  /** Branches normally end in a barrier; an open end leads somewhere (e.g. the college gate). */
  open?: boolean;
}

/**
 * Street-local frame: x = lateral (left of travel is -x), z = -distance travelled. The loop is walked clockwise
 * (south -> west -> north -> east), so its outer side is the left (-x) and its inner side (the park) is the right.
 * Buildings are built exactly as on the old straight street, inside one of these frames.
 */
export const ROADS: Record<string, Road> = {
  south: { id: 'south', ox: LOOP_HALF, oz: LOOP_HALF, theta: Math.PI / 2, length: 2 * LOOP_HALF, kind: 'loop', junction: LOOP_HALF },
  west: { id: 'west', ox: -LOOP_HALF, oz: LOOP_HALF, theta: 0, length: 2 * LOOP_HALF, kind: 'loop', junction: LOOP_HALF },
  north: { id: 'north', ox: -LOOP_HALF, oz: -LOOP_HALF, theta: -Math.PI / 2, length: 2 * LOOP_HALF, kind: 'loop', junction: LOOP_HALF },
  east: { id: 'east', ox: LOOP_HALF, oz: -LOOP_HALF, theta: Math.PI, length: 2 * LOOP_HALF, kind: 'loop', junction: LOOP_HALF },
  // Education road: south, leaving the loop's south side outward.
  edu: { id: 'edu', ox: 0, oz: LOOP_HALF, theta: Math.PI, length: EDU_ROAD_LENGTH, kind: 'branch', open: true },
  // Experience road: west.
  exp: { id: 'exp', ox: -LOOP_HALF, oz: 0, theta: Math.PI / 2, length: 56, kind: 'branch' },
  // Home + garage road: east.
  homeRoad: { id: 'homeRoad', ox: LOOP_HALF, oz: 0, theta: -Math.PI / 2, length: 56, kind: 'branch' },
  // Virtual frame along the loop's north side travelling west, so the campus branch leaves to the north (outer) side.
  campus: { id: 'campus', ox: LOOP_HALF, oz: -LOOP_HALF, theta: Math.PI / 2, length: 0, kind: 'virtual' },
};

export const START = { x: LOOP_HALF - 3, z: LOOP_HALF, yaw: Math.PI / 2 };

/** World extents of everything walkable (for the map and movement bounds). */
export const MAP = {
  x0: -(LOOP_HALF + 56 + 16),
  x1: LOOP_HALF + 56 + 22,
  z0: -(LOOP_HALF + CAMPUS_X0 + CAMPUS_DEPTH + 8),
  z1: LOOP_HALF + EDU_ROAD_LENGTH + 5 + 26 + 12 + 8,
};

export function frameMatrix(r: Road): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(r.theta).setPosition(r.ox, 0, r.oz);
}

/** Street-local point -> world (x, z). */
export function toWorld(r: Road, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(r.theta);
  const s = Math.sin(r.theta);
  return { x: r.ox + lx * c + lz * s, z: r.oz - lx * s + lz * c };
}

/** Axis-aligned box in street-local space -> axis-aligned box in world space (frames are quarter turns). */
export function boxToWorld(r: Road, b: Box): Box {
  const pts = [toWorld(r, b.minX, b.minZ), toWorld(r, b.maxX, b.minZ), toWorld(r, b.minX, b.maxZ), toWorld(r, b.maxX, b.maxZ)];
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    maxX: Math.max(...pts.map((p) => p.x)),
    minZ: Math.min(...pts.map((p) => p.z)),
    maxZ: Math.max(...pts.map((p) => p.z)),
    ...(b.minY !== undefined ? { minY: b.minY } : {}),
  };
}

/**
 * Where you are along the clockwise loop, 0..1, starting at the south-east corner. The position is projected radially
 * onto the loop, so it is continuous from the park, the sub-roads and anywhere else.
 */
export function loopProgress(x: number, z: number): number {
  const H = LOOP_HALF;
  const side = 2 * H;
  const k = H / Math.max(Math.abs(x), Math.abs(z), 1e-6);
  const bx = x * k;
  const bz = z * k;
  let s: number;
  if (bz >= H - 1e-6) s = H - bx; // south, heading west
  else if (bx <= -H + 1e-6) s = side + (H - bz); // west, heading north
  else if (bz <= -H + 1e-6) s = 2 * side + (bx + H); // north, heading east
  else s = 3 * side + (bz + H); // east, heading south
  return Math.min(1, Math.max(0, s / (4 * side)));
}
