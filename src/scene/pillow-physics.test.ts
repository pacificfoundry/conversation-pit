import { describe, expect, it } from 'vitest';
import { PIT, PitPhysics, pillowLayout } from './pillow-physics';

const GAP = 0.75;
const THROW = pillowLayout(GAP).findIndex((k) => k.kind === 'throw'); // the first throw pillow
const build = () => {
  const p = new PitPhysics(GAP);
  for (const { spec } of pillowLayout(GAP)) p.add(spec);
  return p;
};
const inside = (p: PitPhysics, i: number) => {
  const s = p.pose(i);
  return Math.hypot(s.x, s.z) < PIT.wall && s.y > PIT.floor && s.y < PIT.backTop + 0.3;
};

describe('pillows in the pit', () => {
  it('settle where they were put, inside the pit, and lie still', () => {
    const p = build();
    p.settle(6);
    for (let i = 0; i < p.bodies.length; i++) {
      expect(inside(p, i), `pillow ${i} at ${JSON.stringify(p.pose(i))}`).toBe(true);
      expect(p.pose(i).still, `pillow ${i} still moving`).toBe(true);
    }
  });

  it('a tossed pillow flies, lands and comes to rest in the pit', () => {
    const p = build();
    p.settle(4);
    const before = p.pose(THROW + 1);
    p.toss(THROW + 1);
    let peak = before.y;
    for (let t = 0; t < 0.6; t += 1 / 60) { p.step(1 / 60); peak = Math.max(peak, p.pose(THROW + 1).y); }
    expect(peak - before.y).toBeGreaterThan(0.08); // a flop, not a launch
    expect(peak - before.y).toBeLessThan(0.3);
    for (let t = 0; t < 8; t += 1 / 60) p.step(1 / 60);
    const after = p.pose(THROW + 1);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.05);
    expect(after.still).toBe(true);
    expect(Math.hypot(after.x, after.z)).toBeLessThan(PIT.wall + 1.5);
    expect(after.y).toBeGreaterThan(PIT.floor - 0.01);
  });

  it('a held pillow follows the hand and drops when let go', () => {
    const p = build();
    p.settle(4);
    const s = p.pose(THROW);
    p.grab(THROW, { x: s.x, y: s.y, z: s.z });
    p.holdAt({ x: 0.5, y: 0.6, z: 0.5 });
    for (let t = 0; t < 1.5; t += 1 / 60) p.step(1 / 60);
    const held = p.pose(THROW);
    expect(Math.hypot(held.x - 0.5, held.y - 0.6, held.z - 0.5)).toBeLessThan(0.35);
    p.release();
    for (let t = 0; t < 6; t += 1 / 60) p.step(1 / 60);
    const dropped = p.pose(THROW);
    expect(dropped.y).toBeLessThan(0);
    expect(dropped.y).toBeGreaterThan(PIT.floor - 0.01);
  });

  it('a pillow that leaves the room goes back to its place', () => {
    const p = build();
    p.bodies[0].position.set(20, 1, 0);
    p.step(1 / 60);
    expect(Math.hypot(p.pose(0).x, p.pose(0).z)).toBeLessThan(PIT.wall);
  });
  it('lie still on a real screen, where frame times wobble', () => {
    // 60 Hz with a millisecond of wobble and the odd dropped frame, then 144 Hz.
    for (const frame of [(k: number) => (k % 9 === 0 ? 0.0334 : 1 / 60 + Math.sin(k * 1.7) * 0.001), () => 1 / 144]) {
      const p = build();
      p.settle(4);
      const start = p.bodies.map((_, i) => p.pose(i));
      let fastest = 0;
      for (let k = 1, t = 0; t < 20; k++) {
        const dt = frame(k); p.step(dt); t += dt;
        for (const b of p.bodies) fastest = Math.max(fastest, b.velocity.length());
      }
      const moved = Math.max(...p.bodies.map((_, i) => { const a = start[i], b = p.pose(i); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }));
      expect(moved).toBeLessThan(0.1); // a slumped cushion may still creep a few centimetres
      expect(fastest).toBeLessThan(0.5);
      expect(p.bodies.every((_, i) => p.pose(i).still)).toBe(true);
    }
  });
});
