import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arcPiping, cappedLathe, pillowGeometry, seatCushionGeometry, tuftedBackGeometry } from './upholstery';

const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const finite = (g: THREE.BufferGeometry) => Array.from(g.attributes.position.array).every(Number.isFinite);

describe('pillowGeometry', () => {
  it('is fabric plus piping, the size asked for, full in the middle', () => {
    const g = pillowGeometry(0.64, 0.46, 0.2);
    expect(g.groups.map((x) => x.materialIndex)).toEqual([0, 1]);
    expect(finite(g)).toBe(true);
    const b = box(g);
    expect(b.max.x).toBeCloseTo(0.32, 1);
    expect(b.max.y).toBeCloseTo(0.23, 1);
    expect(b.max.z - b.min.z).toBeGreaterThan(0.17);
    expect(b.max.z - b.min.z).toBeLessThan(0.22);
  });

  it('has outward-facing front and back', () => {
    const g = pillowGeometry(0.4, 0.4, 0.15).toNonIndexed();
    const p = g.attributes.position as THREE.BufferAttribute;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3();
    let inward = 0, total = 0;
    const fabricEnd = g.groups[0]?.count ?? p.count;
    for (let i = 0; i < Math.min(p.count, fabricEnd); i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
      mid.copy(a).add(b).add(c).divideScalar(3);
      if (Math.abs(mid.z) > 0.03) { total++; if (n.z * Math.sign(mid.z) < 0) inward++; }
    }
    expect(total).toBeGreaterThan(100);
    expect(inward).toBe(0);
  });
});

describe('seat ring', () => {
  const gap = 0.75, span = Math.PI * 2 - gap;

  it('cushions stay within their arc and get a crowned top', () => {
    const g = seatCushionGeometry(2.13, 2.745, -0.43, -0.27, gap / 2, span / 9);
    expect(finite(g)).toBe(true);
    const b = box(g);
    expect(b.min.y).toBeCloseTo(-0.43, 2);
    expect(b.max.y).toBeGreaterThan(-0.27);
    expect(b.max.y).toBeLessThan(-0.24);
  });

  it('tufted back keeps to its radii, with channels pushed inwards', () => {
    const g = tuftedBackGeometry(2.74, 2.99, -0.43, 0.16, gap / 2, span);
    expect(finite(g)).toBe(true);
    const p = g.attributes.position as THREE.BufferAttribute;
    let minR = Infinity, maxR = 0;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); minR = Math.min(minR, r); maxR = Math.max(maxR, r); }
    expect(minR).toBeGreaterThan(2.74 - 0.04);
    expect(minR).toBeLessThan(2.74 - 0.02);
    expect(maxR).toBeLessThanOrEqual(2.99 + 1e-6);
  });

  it('capped lathes add the two end caps', () => {
    const V = (x: number, y: number) => new THREE.Vector2(x, y);
    const prof = [V(2.98, -0.7), V(2.98, -0.43), V(2.12, -0.43), V(2.12, -0.7), V(2.98, -0.7)];
    const open = new THREE.LatheGeometry(prof, 32, 0.4, 5);
    const closed = cappedLathe(prof, 32, 0.4, 5);
    expect(closed.index!.count).toBe(open.index!.count + 2 * 6); // two quads, two triangles each
  });

  it('piping follows its arc', () => {
    const g = arcPiping(2.143, -0.283, 0.4, 0.6);
    const b = box(g);
    expect(b.min.y).toBeCloseTo(-0.29, 2);
    expect(b.max.y).toBeCloseTo(-0.276, 2);
  });
});
