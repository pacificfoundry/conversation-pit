import type { Channel, Tape } from './channels';

/**
 * Deterministic broadcast schedule.
 *
 * Given a channel and a wall-clock time, every browser computes the same answer:
 * which tape is on and how many seconds into it. No server is needed, which is
 * how Spelunkr-style "live" TV works: the schedule is a function of the clock.
 */

/** Schedules start counting from this instant. Changing it reshuffles every channel. */
export const EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

export interface Slot {
  kind: 'program' | 'break';
  tape: Tape;
  /** Seconds into the tape's file where this slot starts. */
  tapeStart: number;
  /** Slot length in seconds. */
  length: number;
}

export interface NowPlaying {
  slot: Slot;
  /** Seconds elapsed inside the slot. */
  intoSlot: number;
  /** Seconds into the tape file to seek to. */
  tapeTime: number;
  /** Seconds until the slot ends. */
  remaining: number;
  /** Index of the slot within the whole schedule, increasing forever. */
  slotIndex: number;
}

/** Length of one full pass over the channel's tapes, breaks included. */
export function cycleLength(ch: Channel): number {
  const programs = ch.tapes.reduce((s, t) => s + t.duration, 0);
  const breaks = ch.breakReels.length && ch.breakLength > 0 ? ch.tapes.length * ch.breakLength : 0;
  return programs + breaks;
}

/** The commercial break that follows program number `n` (counted across all cycles). */
export function breakSlot(ch: Channel, n: number): Slot | null {
  if (!ch.breakReels.length || ch.breakLength <= 0) return null;
  const reel = ch.breakReels[n % ch.breakReels.length];
  const perReel = Math.max(1, Math.floor(reel.duration / ch.breakLength));
  const piece = Math.floor(n / ch.breakReels.length) % perReel;
  return { kind: 'break', tape: reel, tapeStart: piece * ch.breakLength, length: ch.breakLength };
}

export function nowPlaying(ch: Channel, nowMs: number): NowPlaying {
  if (!ch.tapes.length) throw new Error(`Channel ${ch.number} has no tapes`);
  const cycle = cycleLength(ch);
  const elapsed = Math.max(0, (nowMs - EPOCH_MS) / 1000);
  const cycleIndex = Math.floor(elapsed / cycle);
  let t = elapsed - cycleIndex * cycle;
  const slotsPerCycle = ch.tapes.length * (breakSlot(ch, 0) ? 2 : 1);

  for (let i = 0; i < ch.tapes.length; i++) {
    const tape = ch.tapes[i];
    const programN = cycleIndex * ch.tapes.length + i;
    const base = cycleIndex * slotsPerCycle + i * (slotsPerCycle / ch.tapes.length);
    if (t < tape.duration) {
      const slot: Slot = { kind: 'program', tape, tapeStart: 0, length: tape.duration };
      return { slot, intoSlot: t, tapeTime: t, remaining: tape.duration - t, slotIndex: base };
    }
    t -= tape.duration;
    const brk = breakSlot(ch, programN);
    if (brk) {
      if (t < brk.length) {
        return { slot: brk, intoSlot: t, tapeTime: brk.tapeStart + t, remaining: brk.length - t, slotIndex: base + 1 };
      }
      t -= brk.length;
    }
  }
  // Floating-point edge at the very end of a cycle: wrap to the start.
  return nowPlaying(ch, EPOCH_MS + (cycleIndex + 1) * cycle * 1000);
}

/** "9:05" style clock for on-screen labels. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
