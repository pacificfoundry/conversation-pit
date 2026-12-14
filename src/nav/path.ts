/**
 * Walking routes across the living room floor, seen from above (x, z).
 *
 * The sunken pit is a circle at the origin. A walk between two places outside it
 * goes round the rim (along the tangents and the arc between them, the shortest
 * way), never across the hole. A walk into the pit goes in by the step at the
 * front, where the seat leaves a gap (+z).
 */

export interface P2 { x: number; z: number }

/** Keep this far from the pit's centre when walking round it (stone rim is 3.18 m). */
export const RIM = 3.3;
/** The way in: the top of the step, and the pit floor at its foot. */
export const ENTRANCE: P2 = { x: 0, z: RIM + 0.3 };
export const STEP_FOOT: P2 = { x: 0, z: 2.3 };

const len = (p: P2) => Math.hypot(p.x, p.z);
const ang = (p: P2) => Math.atan2(p.z, p.x);
const at = (a: number, r: number): P2 => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
const TAU = Math.PI * 2;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;

/** Closest distance from the origin to the segment a-b. */
export function clearance(a: P2, b: P2): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / l2)) : 0;
  return Math.hypot(a.x + t * dx, a.z + t * dz);
}

/** Route from a to b, both outside the circle of radius r, that does not enter it. */
export function around(a: P2, b: P2, r = RIM): P2[] {
  if (clearance(a, b) >= r - 1e-6) return [a, b];
  const da = Math.max(len(a), r + 1e-3), db = Math.max(len(b), r + 1e-3);
  const alpha = Math.acos(r / da), beta = Math.acos(r / db);
  let best: { cost: number; pts: P2[] } | null = null;
  for (const dir of [1, -1]) {
    // Leave a along the tangent on this side, follow the rim, arrive at b along its tangent.
    const t1 = ang(a) + dir * alpha, t2 = ang(b) - dir * beta;
    const sweep = wrap(dir * (t2 - t1));
    const steps = Math.max(1, Math.ceil(sweep / 0.3));
    // Chords between arc points would cut inside the circle; push them out so they just touch it.
    const rr = r / Math.cos(sweep / steps / 2);
    const arc: P2[] = [];
    for (let i = 0; i <= steps; i++) arc.push(at(t1 + dir * sweep * (i / steps), i === 0 || i === steps ? r : rr));
    const cost = Math.hypot(arc[0].x - a.x, arc[0].z - a.z) + sweep * r + Math.hypot(arc[arc.length - 1].x - b.x, arc[arc.length - 1].z - b.z);
    if (!best || cost < best.cost) best = { cost, pts: [a, ...arc, b] };
  }
  return best!.pts;
}

/** Route between any two places in the room; `pit` is the radius of the hole. */
export function route(a: P2, b: P2, pit = 3.0): P2[] {
  const inA = len(a) < pit, inB = len(b) < pit;
  if (inA && inB) return [a, b];
  if (inA) return [a, STEP_FOOT, ...around(ENTRANCE, b)];
  if (inB) return [...around(a, ENTRANCE), STEP_FOOT, b];
  return around(a, b);
}

/** Total length of a route. */
export function routeLength(pts: P2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return s;
}
