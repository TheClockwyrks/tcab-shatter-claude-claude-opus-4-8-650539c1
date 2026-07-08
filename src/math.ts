import { WIDTH, HEIGHT } from "./constants";

export const TAU = Math.PI * 2;

export function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

export function wrapX(x: number): number {
  return wrap(x, WIDTH);
}

export function wrapY(y: number): number {
  return wrap(y, HEIGHT);
}

// Shortest signed delta from a to b on a wrapped axis of the given size.
export function wrappedDelta(a: number, b: number, size: number): number {
  let d = b - a;
  if (d > size / 2) d -= size;
  else if (d < -size / 2) d += size;
  return d;
}

export interface Vec {
  x: number;
  y: number;
}

// Shortest vector from a -> b on the torus.
export function torusDelta(a: Vec, b: Vec): Vec {
  return {
    x: wrappedDelta(a.x, b.x, WIDTH),
    y: wrappedDelta(a.y, b.y, HEIGHT),
  };
}

export function torusDist(a: Vec, b: Vec): number {
  const d = torusDelta(a, b);
  return Math.hypot(d.x, d.y);
}

// Wrap an angle into [-PI, PI].
export function wrapAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

// Smallest signed rotation to turn angle `from` toward angle `to`.
export function angleDiff(from: number, to: number): number {
  return wrapAngle(to - from);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

let seed = 0x9e3779b9 >>> 0;
export function seedRandom(s: number): void {
  seed = s >>> 0;
  if (seed === 0) seed = 1;
}

// Deterministic-friendly rng (mulberry-ish) but seeded from Math.random by
// default so play still varies run to run.
export function rand(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(lo: number, hi: number): number {
  return lo + rand() * (hi - lo);
}

// Minimum squared distance from a point C to segment P->Q, all as plain
// coordinates already unwrapped into a common frame.
export function segPointDistSq(
  px: number,
  py: number,
  qx: number,
  qy: number,
  cx: number,
  cy: number
): number {
  const dx = qx - px;
  const dy = qy - py;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((cx - px) * dx + (cy - py) * dy) / len2 : 0;
  t = clamp(t, 0, 1);
  const ex = px + t * dx - cx;
  const ey = py + t * dy - cy;
  return ex * ex + ey * ey;
}
