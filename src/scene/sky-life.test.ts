import { describe, expect, it } from 'vitest';
import { PHASES, SYNODIC_DAYS, litAt, moonAge, moonLit, moonPlace, moonWaxing, nextSkyEvent, visitPhase, type SkyEvent } from './sky-life';
import { rng } from './textures';

// Published lunar phases (UTC).
const NEW_2024_04_08 = new Date(Date.UTC(2024, 3, 8, 18, 21));
const FIRST_Q_2024_04_15 = new Date(Date.UTC(2024, 3, 15, 19, 13));
const FULL_2024_04_23 = new Date(Date.UTC(2024, 3, 23, 23, 49));
const LAST_Q_2024_05_01 = new Date(Date.UTC(2024, 4, 1, 11, 27));

describe('the moon in the window', () => {
  it('is new at a known new moon', () => {
    const age = moonAge(NEW_2024_04_08);
    expect(Math.min(age, SYNODIC_DAYS - age)).toBeLessThan(0.6);
    expect(moonLit(NEW_2024_04_08)).toBeLessThan(0.02);
  });
  it('is full at a known full moon', () => {
    expect(moonLit(FULL_2024_04_23)).toBeGreaterThan(0.97);
  });
  it('is half lit and growing at first quarter, half lit and shrinking at last quarter', () => {
    expect(Math.abs(moonLit(FIRST_Q_2024_04_15) - 0.5)).toBeLessThan(0.1);
    expect(moonWaxing(FIRST_Q_2024_04_15)).toBe(true);
    expect(Math.abs(moonLit(LAST_Q_2024_05_01) - 0.5)).toBeLessThan(0.1);
    expect(moonWaxing(LAST_Q_2024_05_01)).toBe(false);
  });
  it('crosses the window from left to right over the night and is highest in the middle', () => {
    const at = (h: number) => moonPlace(new Date(2026, 11, 15, h, 0));
    expect(at(7).bearing).toBeLessThan(at(11).bearing);
    expect(at(11).bearing).toBeLessThan(at(16).bearing);
    expect(at(12).height).toBeGreaterThan(at(8).height);
    expect(at(12).height).toBeGreaterThan(at(16).height);
    for (let h = 0; h < 24; h++) {
      const p = at(h);
      expect(Math.abs(p.bearing)).toBeLessThanOrEqual(0.32);
      expect(p.height).toBeGreaterThan(0.2);
    }
  });
});

describe('a different moon each visit', () => {
  it('never shows the same phase twice running, and shows every phase within seven visits', () => {
    const seen = new Set<string>();
    for (let v = 0; v < 7; v++) {
      expect(visitPhase(v).name).not.toBe(visitPhase(v + 1).name);
      seen.add(visitPhase(v).name);
    }
    expect(seen.size).toBe(PHASES.length);
  });
  it('only picks phases with enough moon to see, from a thin crescent to full', () => {
    for (const p of PHASES) expect(litAt(p.age)).toBeGreaterThan(0.15);
    expect(litAt(14.8)).toBeGreaterThan(0.99);
    expect(Math.abs(litAt(7.4) - 0.5)).toBeLessThan(0.02);
  });
});

describe('the window show', () => {
  it('puts something on every few seconds, with every kind of event turning up', () => {
    const r = rng(7), seen = new Map<SkyEvent, number>();
    let prev: SkyEvent | null = null, total = 0;
    for (let i = 0; i < 2000; i++) {
      const n = nextSkyEvent(prev, r);
      seen.set(n.event, (seen.get(n.event) ?? 0) + 1);
      expect(n.wait).toBeGreaterThanOrEqual(4); expect(n.wait).toBeLessThanOrEqual(14);
      total += n.wait; prev = n.event;
    }
    expect(total / 2000).toBeLessThan(9); // on average, something within nine seconds
    for (const e of ['star', 'shower', 'crows', 'owl', 'plane'] as const) expect(seen.get(e) ?? 0).toBeGreaterThan(100);
    expect(seen.get('star')!).toBeGreaterThan(seen.get('plane')!);
  });
  it('never repeats a crow, owl, plane or shower back to back', () => {
    const r = rng(11);
    let prev: SkyEvent | null = null;
    for (let i = 0; i < 2000; i++) {
      const n = nextSkyEvent(prev, r);
      if (n.event !== 'star') expect(n.event).not.toBe(prev);
      prev = n.event;
    }
  });
});
