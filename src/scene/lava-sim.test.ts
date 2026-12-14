import { describe, expect, it } from 'vitest';
import { LavaSim } from './lava-sim';

const glass = { height: 0.34, radius: (y: number) => 0.058 - 0.07 * (y / 0.34) * 0.4 };

describe('lava lamp wax', () => {
  it('stays inside the glass', () => {
    const sim = new LavaSim(glass);
    for (let i = 0; i < 6000; i++) sim.step(1 / 30);
    for (const b of sim.blobs) {
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeLessThanOrEqual(glass.height);
      expect(Math.hypot(b.x, b.z)).toBeLessThanOrEqual(glass.radius(b.y) + 1e-9);
    }
  });

  it('cycles: blobs rise from the bottom to the top and come back down', () => {
    const sim = new LavaSim(glass, 7, 11);
    const seen = sim.blobs.map(() => ({ low: false, highAfterLow: false, lowAgain: false }));
    for (let i = 0; i < 30 * 240; i++) { // four minutes
      sim.step(1 / 30);
      sim.blobs.forEach((b, k) => {
        const s = seen[k];
        if (b.y < 0.06) { if (s.highAfterLow) s.lowAgain = true; s.low = true; }
        if (s.low && b.y > glass.height - 0.1) s.highAfterLow = true;
      });
    }
    expect(seen.filter((s) => s.lowAgain).length).toBeGreaterThanOrEqual(3);
  });

  it('moves slowly, as wax does', () => {
    const sim = new LavaSim(glass);
    let fastest = 0;
    for (let i = 0; i < 3000; i++) { sim.step(1 / 30); for (const b of sim.blobs) fastest = Math.max(fastest, Math.abs(b.vy)); }
    expect(fastest).toBeLessThan(0.06); // under 6 cm a second
    expect(fastest).toBeGreaterThan(0.01);
  });
});
