/**
 * Lava lamp wax, simulated by heat. Coordinates are metres inside the glass:
 * y up from the bottom of the liquid, x and z from the axis.
 *
 * The liquid is warm at the bottom (over the bulb) and cool at the top. Each
 * blob of wax drifts toward the temperature around it, but slowly (bigger blobs
 * more slowly), and warm wax is lighter than the liquid while cool wax is heavier.
 * So a blob warms in the pool, rises, overshoots into the cool top, sinks, and
 * warms again: the lamp's cycle comes out of the physics, never scripted.
 */

export interface GlassProfile { height: number; radius(y: number): number }

export interface Blob { x: number; y: number; z: number; vx: number; vy: number; vz: number; temp: number; size: number; rate: number }

export const HOT = 0.8, COLD = 0.2;

/** A seeded random number generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class LavaSim {
  readonly blobs: Blob[] = [];
  private rnd: () => number;

  constructor(readonly glass: GlassProfile, count = 7, seed = 3) {
    this.rnd = seeded(seed);
    for (let i = 0; i < count; i++) {
      const size = 0.009 + this.rnd() * 0.009;
      const a = this.rnd() * Math.PI * 2, r = this.rnd() * 0.5 * glass.radius(0.02);
      // Start them spread through the height at mixed temperatures, as a lamp left on.
      const y = glass.height * (0.1 + 0.8 * this.rnd());
      this.blobs.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, vx: 0, vy: 0, vz: 0, temp: 0.5 + (this.rnd() - 0.5) * 0.5, size, rate: 0.8 + this.rnd() * 0.5 });
    }
  }

  /**
   * Heat exchange at height y: strong where the wax touches the warm bottom over
   * the bulb or the cool top under the cap, weak in between, where the liquid
   * insulates it. Returns the temperature the wax is drawn toward and how fast.
   */
  exchange(y: number): { target: number; rate: number } {
    const H = this.glass.height;
    const bottom = 0.35 * Math.exp(-y / 0.025), top = 0.22 * Math.exp(-(H - y) / 0.035), middle = 0.004;
    const rate = bottom + top + middle;
    return { target: (bottom * HOT + top * COLD + middle * 0.46) / rate, rate };
  }

  step(dt: number): void {
    const H = this.glass.height;
    const bs = this.blobs;
    for (const b of bs) {
      // Heat: toward the temperature where it is; small blobs change faster.
      const ex = this.exchange(b.y - b.size * 0.5);
      const k = ex.rate * b.rate * (0.012 / b.size);
      b.temp += (ex.target - b.temp) * Math.min(1, k * dt);
      // Buoyancy (warm rises, cool sinks) against thick-liquid drag.
      const ay = 0.16 * (b.temp - 0.5);
      // A slow sideways wander, as convection currents push the wax about.
      const ax = (this.rnd() - 0.5) * 0.012 - b.x * 0.4, az = (this.rnd() - 0.5) * 0.012 - b.z * 0.4;
      const drag = 1.6;
      b.vx += (ax - b.vx * drag) * dt; b.vy += (ay - b.vy * drag) * dt; b.vz += (az - b.vz * drag) * dt;
    }
    // Blobs push apart a little when they crowd, so they merge at the edges rather than vanish into one another.
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const d = Math.hypot(dx, dy, dz) || 1e-6, min = (a.size + b.size) * 0.85;
      if (d < min) {
        const push = ((min - d) / d) * 0.5 * Math.min(1, dt * 6);
        a.vx -= dx * push; a.vy -= dy * push; a.vz -= dz * push;
        b.vx += dx * push; b.vy += dy * push; b.vz += dz * push;
      }
    }
    for (const b of bs) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      // The bottom and the top of the liquid.
      const lo = b.size * 0.55, hi = H - b.size * 0.55;
      // Wax clings where it lands: it leaves the bottom only once well heated, and
      // the top only once well cooled. That lag keeps the lamp cycling.
      if (b.y <= lo + 0.002 && b.temp < 0.68) { b.y = Math.max(lo, b.y); if (b.vy > 0) b.vy = 0; }
      if (b.y >= hi - 0.002 && b.temp > 0.34) { b.y = Math.min(hi, b.y); if (b.vy < 0) b.vy = 0; }
      if (b.y < lo) { b.y = lo; if (b.vy < 0) b.vy = 0; }
      if (b.y > hi) { b.y = hi; if (b.vy > 0) b.vy = 0; }
      // The glass.
      const rmax = Math.max(0.002, this.glass.radius(b.y) - b.size * 0.7);
      const r = Math.hypot(b.x, b.z);
      if (r > rmax) { b.x *= rmax / r; b.z *= rmax / r; b.vx *= 0.5; b.vz *= 0.5; }
    }
  }
}
