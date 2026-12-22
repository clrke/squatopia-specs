// Tiny 3D vector helpers. World units are meters, y is up, and the player faces -z at the start (Lens Studio and
// WebXR both use a right-handed, y-up frame). Plain objects so the core runs unchanged in Lens Studio, Node and tests.

export type V3 = { x: number; y: number; z: number };

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: V3): number => Math.hypot(a.x, a.y, a.z);
export const dist = (a: V3, b: V3): number => len(sub(a, b));
export const norm = (a: V3): V3 => {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : v3(0, 0, -1);
};
/** The horizontal (xz) part of a direction, normalized; looking straight up or down falls back to -z. */
export const flat = (a: V3): V3 => {
  const l = Math.hypot(a.x, a.z);
  return l > 1e-4 ? { x: a.x / l, y: 0, z: a.z / l } : v3(0, 0, -1);
};
/** Rotate a horizontal direction about y by `rad` (positive turns from -z toward -x, i.e. to the left). */
export const yaw = (a: V3, rad: number): V3 => {
  const c = Math.cos(rad), s = Math.sin(rad);
  return { x: a.x * c + a.z * s, y: a.y, z: -a.x * s + a.z * c };
};

/** Distance from point p to the segment a-b. */
export function segDist(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  return dist(p, add(a, scale(ab, t)));
}

/** A small deterministic random generator (mulberry32), so a seed replays the same waves. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
