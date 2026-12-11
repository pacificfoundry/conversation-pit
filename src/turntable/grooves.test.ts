import { describe, expect, it } from 'vitest';
import { armSwing, bands, GAP, INNER, OUTER, radiusFor, trackAt } from './grooves';
import { coverUrls } from '../wall/catalog';

describe('groove bands', () => {
  it('spans the playable area with gaps between tracks', () => {
    const b = bands([200, 100, 100]);
    expect(b[0].outer).toBeCloseTo(OUTER);
    expect(b[2].inner).toBeCloseTo(INNER);
    expect(b[0].inner - b[1].outer).toBeCloseTo(GAP);
  });

  it('gives longer tracks wider bands', () => {
    const b = bands([300, 100]);
    expect(b[0].outer - b[0].inner).toBeCloseTo(3 * (b[1].outer - b[1].inner));
  });

  it('picks the track under the needle, and the next track in a gap', () => {
    const b = bands([100, 100, 100]);
    expect(trackAt(b, OUTER + 0.01)).toBe(0);
    expect(trackAt(b, (b[1].outer + b[1].inner) / 2)).toBe(1);
    expect(trackAt(b, b[0].inner - GAP / 2)).toBe(1);
    expect(trackAt(b, INNER - 0.01)).toBe(2);
  });

  it('places the needle at the start of a track and moves it inward as it plays', () => {
    const b = bands([100, 100]);
    expect(radiusFor(b, 1)).toBeCloseTo(b[1].outer);
    expect(radiusFor(b, 1, 1)).toBeCloseTo(b[1].inner);
    expect(trackAt(b, radiusFor(b, 1, 0.5))).toBe(1);
  });
});

describe('tonearm', () => {
  it('swings further for outer grooves', () => {
    const d = 0.199, L = 0.215;
    expect(armSwing(OUTER, d, L)).toBeGreaterThan(armSwing(INNER, d, L));
  });

  it('puts the stylus exactly at the requested radius', () => {
    const d = 0.199, L = 0.215, r = 0.1;
    const phi = armSwing(r, d, L);
    // Pivot at (d, 0), spindle at the origin: stylus = pivot + L * direction.
    const sx = d - L * Math.cos(phi), sy = L * Math.sin(phi);
    expect(Math.hypot(sx, sy)).toBeCloseTo(r, 6);
  });
});

describe('cover urls', () => {
  it('maps an oEmbed thumbnail to i.scdn.co at 300 and 640 px', () => {
    const u = coverUrls('https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e0271d840defb002ed3b180f7cd');
    expect(u.cover).toBe('https://i.scdn.co/image/ab67616d00001e0271d840defb002ed3b180f7cd');
    expect(u.coverLarge).toBe('https://i.scdn.co/image/ab67616d0000b27371d840defb002ed3b180f7cd');
  });
});
