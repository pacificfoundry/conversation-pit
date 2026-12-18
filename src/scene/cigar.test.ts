import { describe, expect, it } from 'vitest';
import { CigarBurn } from './cigar';

describe('a cigar burning', () => {
  it('does not burn until it is cut and lit', () => {
    const b = new CigarBurn();
    expect(b.puff()).toBe(false);
    b.idle(600);
    expect(b.burnt).toBe(0);
    expect(b.puffs).toBe(0);
  });

  it('burns a little with each puff and builds ash, which drops when long', () => {
    const b = new CigarBurn(); b.cut = true; b.lit = true;
    let drops = 0;
    for (let i = 0; i < 6; i++) if (b.puff()) drops++;
    expect(b.puffs).toBe(6);
    expect(b.burnt).toBeCloseTo(6 * CigarBurn.PUFF, 6);
    expect(drops).toBe(0);
    expect(b.ash).toBeCloseTo(b.burnt, 6);
    for (let i = 0; i < 4; i++) if (b.puff()) drops++;
    expect(drops).toBe(1); // past ASH_DROP the ash falls, leaving a little on the foot
    expect(b.ash).toBeLessThan(CigarBurn.ASH_DROP);
  });

  it('smoulders slowly when left alone, and tapping it on a tray takes the ash off', () => {
    const b = new CigarBurn(); b.cut = true; b.lit = true;
    b.idle(60);
    expect(b.burnt).toBeCloseTo(60 * CigarBurn.IDLE, 6);
    b.puff(); b.puff(); b.puff();
    b.tap();
    expect(b.ash).toBeLessThanOrEqual(0.003);
  });

  it('is spent at the band after about twenty puffs, and burns no further', () => {
    const b = new CigarBurn(); b.cut = true; b.lit = true;
    let n = 0;
    while (!b.spent && n < 100) { b.puff(); n++; }
    expect(n).toBeGreaterThanOrEqual(18);
    expect(n).toBeLessThanOrEqual(22);
    expect(b.left).toBe(0);
    expect(b.puff()).toBe(false);
    expect(b.burnt).toBe(CigarBurn.SPENT);
  });
});
