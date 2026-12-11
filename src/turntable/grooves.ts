/**
 * Record and tonearm geometry, in meters. A 12-inch LP is 0.30 m across.
 *
 * Each track gets a band of grooves whose width follows its length, with a
 * smooth gap between tracks, the way a real side looks under a lamp. The
 * needle's distance from the spindle picks the track.
 */

export const RECORD_R = 0.15;
/** First groove (lead-in) and last groove (run-out) radii. */
export const OUTER = 0.146;
export const INNER = 0.062;
export const GAP = 0.0018;
export const LABEL_R = 0.05;

export interface Band { outer: number; inner: number }

/** Groove bands from track lengths, outermost (track 1) first. */
export function bands(durations: number[]): Band[] {
  const n = durations.length;
  if (!n) return [];
  const total = durations.reduce((s, d) => s + Math.max(d, 1), 0);
  const usable = OUTER - INNER - GAP * (n - 1);
  const out: Band[] = [];
  let r = OUTER;
  for (const d of durations) {
    const w = (usable * Math.max(d, 1)) / total;
    out.push({ outer: r, inner: r - w });
    r -= w + GAP;
  }
  return out;
}

/**
 * The track under the needle at radius r. In the gap between two tracks the
 * needle runs into the next one, as on a real record.
 */
export function trackAt(b: Band[], r: number): number {
  if (!b.length) return 0;
  for (let i = 0; i < b.length; i++) if (r > b[i].inner) return i;
  return b.length - 1;
}

/** Needle radius for a point `frac` (0..1) of the way through track i. */
export function radiusFor(b: Band[], i: number, frac = 0): number {
  const band = b[Math.max(0, Math.min(b.length - 1, i))];
  if (!band) return OUTER;
  const f = Math.max(0, Math.min(1, frac));
  return band.outer - f * (band.outer - band.inner);
}

/**
 * Tonearm swing for a needle radius, by the law of cosines. The arm pivots at
 * distance d from the spindle and its stylus sits L from the pivot. Returns the
 * angle between pivot-to-spindle and pivot-to-stylus, in radians.
 */
export function armSwing(r: number, d: number, L: number): number {
  const c = (d * d + L * L - r * r) / (2 * d * L);
  return Math.acos(Math.max(-1, Math.min(1, c)));
}
