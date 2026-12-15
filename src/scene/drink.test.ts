import { describe, expect, it } from 'vitest';
import { Drink, GLASSES, RECIPES, fullLine } from './drink';

const recipe = (name: string) => RECIPES.find((r) => r.name === name)!;

describe('drinks', () => {
  it('pour shares add up to the whole drink', () => {
    for (const r of RECIPES) {
      const sum = r.pours.reduce((s, p) => s + p.share, 0);
      expect(sum, r.name).toBeCloseTo(1, 2);
      expect(r.steps.length, r.name).toBeGreaterThan(0);
    }
  });
  it('fill below the rim of their glass', () => {
    for (const r of RECIPES) {
      const g = GLASSES[r.glass];
      expect(fullLine(r.glass), r.name).toBeGreaterThan(g.floor);
      expect(fullLine(r.glass), r.name).toBeLessThan(g.top);
    }
  });
  it('rise as they are poured and fall as they are sipped, down to empty', () => {
    const d = new Drink(recipe('Manhattan'));
    d.poured = 0; const empty = d.level();
    d.poured = 0.5; const half = d.level();
    d.poured = 1; const full = d.level();
    expect(half).toBeGreaterThan(empty);
    expect(full).toBeGreaterThan(half);
    expect(full).toBeCloseTo(fullLine('coupe'), 3);
    d.sip();
    expect(d.level()).toBeLessThan(full);
    expect(d.empty).toBe(false);
    d.sip(); d.sip(); d.sip();
    expect(d.empty).toBe(true);
    d.sip();
    expect(d.remaining).toBe(0);
  });
});
