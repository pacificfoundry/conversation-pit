import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Soft furnishings as real shapes rather than boxes: knife-edge pillows that are
 * full in the middle and pinched to a piped seam, seat cushions with a crowned
 * top, and a channel-tufted back running round the pit.
 */

/**
 * A knife-edge pillow w x h, d thick at the middle, facing +z. The two faces meet
 * at a seam (sides pulled in slightly, as stuffing does) covered by piping.
 * Groups: 0 = fabric, 1 = piping.
 */
export function pillowGeometry(w: number, h: number, d: number, seg = 28, piping = 0.008): THREE.BufferGeometry {
  const segY = Math.max(8, Math.round((seg * h) / w));
  const outline = (nx: number, ny: number): [number, number] => [
    (nx * w) / 2 * (1 - 0.05 * (1 - ny * ny)),
    (ny * h) / 2 * (1 - 0.05 * (1 - nx * nx)),
  ];
  const face = (sign: 1 | -1) => {
    const g = new THREE.PlaneGeometry(2, 2, seg, segY);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i);
      const [x, y] = outline(nx, ny);
      const fx = Math.max(0, 1 - Math.abs(nx) ** 2.4), fy = Math.max(0, 1 - Math.abs(ny) ** 2.4);
      // Full in the middle, a soft dent where it has been leaned on, slight wrinkles.
      const body = Math.pow(fx * fy, 0.42);
      const dent = 1 - 0.08 * Math.exp(-((nx - 0.1) ** 2 + (ny + 0.15) ** 2) * 3);
      const wrinkle = 1 + 0.03 * Math.sin(nx * 9 + ny * 4 + sign) * Math.sin(ny * 7 - nx * 2);
      p.setXYZ(i, x, y, (sign * d) / 2 * body * dent * wrinkle);
    }
    if (sign < 0) {
      // Turn the back face's triangles round so its normals point outwards.
      const idx = g.index!;
      for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    }
    g.computeVertexNormals();
    return g;
  };
  const pts: THREE.Vector3[] = [];
  const n = 24;
  const edge = (t: number): [number, number] => {
    // Walk the boundary of the unit square: right, top, left, bottom.
    const s = (t % 1) * 4, k = Math.floor(s), f = s - k;
    return k === 0 ? [1, -1 + 2 * f] : k === 1 ? [1 - 2 * f, 1] : k === 2 ? [-1, 1 - 2 * f] : [-1 + 2 * f, -1];
  };
  for (let i = 0; i < n * 4; i++) { const [nx, ny] = edge(i / (n * 4)); const [x, y] = outline(nx, ny); pts.push(new THREE.Vector3(x, y, 0)); }
  const pipe = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), n * 8, piping, 6, true);
  const merged = mergeGeometries([face(1), face(-1), pipe], true)!;
  // Two fabric groups (front, back) become one; the piping stays separate.
  const [g0, g1, g2] = merged.groups;
  merged.clearGroups();
  merged.addGroup(g0.start, g0.count + g1.count, 0);
  merged.addGroup(g2.start, g2.count, 1);
  return merged;
}

/**
 * Close the two open ends of a lathe that does not go all the way round, so a
 * cushion or the end of the seat back looks solid when seen end-on.
 */
export function capLathe(lathe: THREE.BufferGeometry, profile: THREE.Vector2[], phiStart: number, phiLength: number): THREE.BufferGeometry {
  const pts = profile[0].equals(profile[profile.length - 1]) ? profile.slice(0, -1) : profile;
  const shape = new THREE.Shape(pts);
  const caps = [phiStart, phiStart + phiLength].map((phi, k) => {
    const g = new THREE.ShapeGeometry(shape);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const r = p.getX(i), y = p.getY(i); p.setXYZ(i, r * Math.sin(phi), y, r * Math.cos(phi)); }
    // The shape's front face looks back along the sweep: right for the start cap; turn the end cap round.
    if (k === 1) {
      const idx = g.index!;
      for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
    }
    g.computeVertexNormals();
    return g;
  });
  return mergeGeometries([lathe, ...caps])!;
}

/** A lathe swept through part of a turn, with its ends closed. */
export function cappedLathe(profile: THREE.Vector2[], segments: number, phiStart: number, phiLength: number): THREE.BufferGeometry {
  return capLathe(new THREE.LatheGeometry(profile, segments, phiStart, phiLength), profile, phiStart, phiLength);
}

/** How far phi lies past start, going round, in [0, 2pi). */
function angleIn(phi: number, start: number): number {
  const d = (phi - start) % (Math.PI * 2);
  return d < 0 ? d + Math.PI * 2 : d;
}

/**
 * The pit's seat: a ring of separate crowned cushions on an upholstered plinth.
 * Each cushion spans an arc of the ring; profile is radial (inner to outer) and vertical.
 */
export function seatCushionGeometry(rIn: number, rOut: number, y0: number, y1: number, phiStart: number, phiLength: number, crown = 0.018): THREE.BufferGeometry {
  const rad = 0.045;
  const pts: THREE.Vector2[] = [];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 6; i++) { const a = a0 + ((a1 - a0) * i) / 6; pts.push(new THREE.Vector2(cx + rad * Math.cos(a), cy + rad * Math.sin(a))); }
  };
  // Lathe profiles run from the axis outwards and must be ordered so faces point out.
  arc(rIn + rad, y0 + rad, Math.PI, Math.PI * 1.5);
  arc(rOut - rad, y0 + rad, -Math.PI / 2, 0);
  arc(rOut - rad, y1 - rad, 0, Math.PI / 2);
  for (let i = 1; i < 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(rOut - rad - t * (rOut - rIn - 2 * rad), y1)); }
  arc(rIn + rad, y1 - rad, Math.PI / 2, Math.PI);
  pts.push(pts[0].clone());
  const g = new THREE.LatheGeometry(pts, 24, phiStart, phiLength);
  const p = g.attributes.position as THREE.BufferAttribute;
  const mid = (y0 + y1) / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z), phi = Math.atan2(x, z);
    const a = angleIn(phi, phiStart) / phiLength;
    const across = Math.sin(Math.PI * Math.min(1, Math.max(0, a)));
    const depth = Math.sin(Math.PI * Math.min(1, Math.max(0, (r - rIn) / (rOut - rIn))));
    // Crowned top: fuller in the middle of the cushion than at its edges.
    if (y > mid) p.setY(i, y + crown * across * depth * ((y - mid) / (y1 - mid)));
  }
  g.computeVertexNormals();
  return capLathe(g, pts, phiStart, phiLength);
}

/**
 * The back of the pit's seat: an upholstered ring with a rolled top, its inner
 * face channel-tufted (vertical channels, stitched seams between them).
 */
export function tuftedBackGeometry(rIn: number, rOut: number, y0: number, y1: number, phiStart: number, phiLength: number, channelWidth = 0.3, puff = 0.035): THREE.BufferGeometry {
  const roll = 0.09;
  const pts: THREE.Vector2[] = [new THREE.Vector2(rOut, y0), new THREE.Vector2(rIn, y0)];
  for (let i = 1; i <= 10; i++) pts.push(new THREE.Vector2(rIn, y0 + ((y1 - roll - y0) * i) / 10));
  for (let i = 1; i <= 8; i++) { const a = Math.PI - (Math.PI / 2) * (i / 8); pts.push(new THREE.Vector2(rIn + roll + roll * Math.cos(a), y1 - roll + roll * Math.sin(a))); }
  pts.push(new THREE.Vector2(rOut, y1));
  pts.push(new THREE.Vector2(rOut, y0));
  // Lathe profiles are drawn top to bottom on the outside; reverse so the inner face points in.
  pts.reverse();
  const channels = Math.max(1, Math.round((phiLength * rIn) / channelWidth));
  const g = new THREE.LatheGeometry(pts, channels * 12, phiStart, phiLength);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r > rIn + roll * 1.2 || y < y0 + 0.01) continue; // only the inner face and the front of the roll
    const a = angleIn(Math.atan2(x, z), phiStart) / phiLength;
    const ch = Math.pow(Math.abs(Math.sin(Math.PI * channels * a)), 0.55);
    const env = Math.sin(Math.PI * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))) ** 0.6;
    const k = (r - puff * ch * env) / r;
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return capLathe(g, pts, phiStart, phiLength);
}

/** A welt cord following an arc of radius r at height y: piping along a seat's edge. */
export function arcPiping(r: number, y: number, phiStart: number, phiLength: number, radius = 0.007): THREE.BufferGeometry {
  const steps = Math.max(8, Math.round((phiLength * r) / 0.05));
  const pts = Array.from({ length: steps + 1 }, (_, i) => {
    const phi = phiStart + (phiLength * i) / steps;
    return new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi));
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, radius, 6, false);
}
