import { describe, expect, it } from 'vitest';
import { CHANNELS, type Channel } from './channels';
import { EPOCH_MS, breakSlot, clock, cycleLength, nowPlaying } from './schedule';

const tiny: Channel = {
  number: '99',
  name: 'Test',
  breakLength: 10,
  breakReels: [{ id: 'reel', title: 'Reel', duration: 35 }],
  tapes: [
    { id: 'a', title: 'A', duration: 100 },
    { id: 'b', title: 'B', duration: 50 },
  ],
};

describe('schedule', () => {
  it('computes cycle length with breaks', () => {
    expect(cycleLength(tiny)).toBe(100 + 10 + 50 + 10);
  });

  it('starts with the first tape at the epoch', () => {
    const np = nowPlaying(tiny, EPOCH_MS);
    expect(np.slot.kind).toBe('program');
    expect(np.slot.tape.id).toBe('a');
    expect(np.tapeTime).toBe(0);
  });

  it('plays a break after each tape, then the next tape', () => {
    expect(nowPlaying(tiny, EPOCH_MS + 105_000).slot.kind).toBe('break');
    const b = nowPlaying(tiny, EPOCH_MS + 112_000);
    expect(b.slot.tape.id).toBe('b');
    expect(b.tapeTime).toBeCloseTo(2);
  });

  it('wraps around after a full cycle', () => {
    const np = nowPlaying(tiny, EPOCH_MS + 170_000 + 5_000);
    expect(np.slot.tape.id).toBe('a');
    expect(np.tapeTime).toBeCloseTo(5);
  });

  it('walks through different pieces of the commercial reel', () => {
    const starts = [0, 1, 2, 3].map((n) => breakSlot(tiny, n)!.tapeStart);
    expect(starts).toEqual([0, 10, 20, 0]);
  });

  it('gives two clients the same answer for the same instant', () => {
    const t = Date.UTC(2026, 11, 11, 21, 30, 12, 345);
    for (const ch of CHANNELS) {
      expect(nowPlaying(ch, t)).toEqual(nowPlaying(ch, t));
      const np = nowPlaying(ch, t);
      expect(np.tapeTime).toBeGreaterThanOrEqual(0);
      expect(np.remaining).toBeGreaterThan(0);
      expect(np.tapeTime).toBeLessThanOrEqual(np.slot.tape.duration);
    }
  });

  it('formats clocks', () => {
    expect(clock(65)).toBe('1:05');
    expect(clock(3725)).toBe('1:02:05');
  });
});
