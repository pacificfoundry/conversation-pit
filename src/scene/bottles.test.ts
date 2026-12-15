import { describe, expect, it } from 'vitest';
import { STOCK, bottleGeometry, profile } from './bottles';
import { RECIPES } from './drink';

describe('bar bottles', () => {
  it('have closed, upward profiles that end at the bottle height', () => {
    for (const b of STOCK) {
      const p = profile(b.form);
      expect(p[0][0], b.key).toBeLessThan(0.002);
      for (let i = 1; i < p.length; i++) {
        expect(p[i][1], `${b.key} point ${i}`).toBeGreaterThanOrEqual(p[i - 1][1] - 1e-9);
        expect(p[i][0], `${b.key} point ${i}`).toBeGreaterThan(0);
      }
      expect(p[p.length - 1][1]).toBeCloseTo(b.form.h, 6);
    }
  });
  it('turn into clean geometry', () => {
    for (const b of STOCK) {
      const g = bottleGeometry(b.form, { segments: 24 });
      const pos = g.getAttribute('position').array as Float32Array;
      expect(pos.length, b.key).toBeGreaterThan(0);
      expect(pos.every(Number.isFinite), b.key).toBe(true);
    }
  });
  it('are on the shelves for every pour in every recipe', () => {
    const keys = new Set(STOCK.map((b) => b.key));
    expect(keys.size).toBe(STOCK.length);
    for (const r of RECIPES) for (const p of r.pours) if (p.bottle) expect(keys.has(p.bottle), `${r.name}: ${p.bottle}`).toBe(true);
  });
});
