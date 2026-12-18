import { describe, expect, it } from 'vitest';
import { ease, Governor, MAX_TIER, shadowEvery } from './governor';

const run = (g: Governor, fps: number, frames: number) => {
  const tiers: number[] = [];
  for (let i = 0; i < frames; i++) { const t = g.sample(1 / fps); if (t !== null) tiers.push(t); }
  return tiers;
};

describe('the frame-rate governor', () => {
  it('leaves a fast machine alone', () => {
    const g = new Governor();
    expect(run(g, 60, 2000)).toEqual([]);
    expect(g.tier).toBe(0);
  });
  it('steps a slow machine down one tier at a time, settling between steps, and stops at the floor', () => {
    const g = new Governor();
    expect(run(g, 15, 80)).toEqual([1]);
    expect(run(g, 15, 79)).toEqual([]);
    expect(run(g, 15, 1)).toEqual([2]);
    expect(run(g, 15, 1000)).toEqual([3, 4, 5]);
    expect(g.tier).toBe(MAX_TIER);
  });
  it('stops stepping down once the room is smooth again', () => {
    const g = new Governor();
    run(g, 20, 80);
    expect(run(g, 45, 1000)).toEqual([]);
    expect(g.tier).toBe(1);
  });
  it('redraws shadows less often as it steps down, and freezes them last', () => {
    expect(shadowEvery(0)).toBe(8);
    expect(shadowEvery(2)).toBeGreaterThan(shadowEvery(1));
    expect(shadowEvery(5)).toBe(0);
  });
});

describe('easing by the clock', () => {
  it('closes the same share of the gap in a second at 20 or 60 frames a second', () => {
    const left = (fps: number) => { let x = 1; for (let i = 0; i < fps; i++) x -= x * ease(4, 1 / fps); return x; };
    expect(left(20)).toBeCloseTo(left(60), 6);
    expect(left(60)).toBeCloseTo(Math.exp(-4), 6);
  });
});
