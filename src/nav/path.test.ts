import { describe, expect, it } from 'vitest';
import { around, clearance, route, RIM, routeLength, STEP_FOOT } from './path';

const minClear = (pts: { x: number; z: number }[]) => Math.min(...pts.slice(1).map((p, i) => clearance(pts[i], p)));

describe('walking routes', () => {
  it('walks straight when the pit is not in the way', () => {
    const r = around({ x: -4, z: -4 }, { x: 4, z: -4.5 });
    expect(r).toHaveLength(2);
  });

  it('goes round the rim instead of across the pit', () => {
    const a = { x: -5.5, z: 0.2 }, b = { x: 5.5, z: 0.6 };
    const r = around(a, b);
    expect(r.length).toBeGreaterThan(3);
    expect(minClear(r)).toBeGreaterThan(RIM - 0.02);
    // Shorter than half way round the room, longer than the straight line.
    expect(routeLength(r)).toBeGreaterThan(11);
    expect(routeLength(r)).toBeLessThan(15);
  });

  it('takes the shorter side round', () => {
    const r = around({ x: -4, z: 3 }, { x: 4, z: 3.2 });
    // Both ends are on the +z side, so the route stays there.
    expect(r.every((p) => p.z > -0.5)).toBe(true);
  });

  it('enters the pit by the step', () => {
    const r = route({ x: 0, z: -4.5 }, { x: 1.9, z: 1.0 });
    expect(r[r.length - 2]).toEqual(STEP_FOOT);
    expect(minClear(r.slice(0, -2))).toBeGreaterThan(RIM - 0.02);
  });

  it('leaves the pit by the step', () => {
    const r = route({ x: 1.9, z: 1.0 }, { x: 5.6, z: 0.6 });
    expect(r[1]).toEqual(STEP_FOOT);
  });
});
