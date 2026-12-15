import { describe, expect, it } from 'vitest';
import { SYNODIC_DAYS, moonAge, moonLit, moonPlace, moonWaxing } from './sky-life';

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
