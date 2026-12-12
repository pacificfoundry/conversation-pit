import * as THREE from 'three';
import { woodTexture, type WoodOptions } from './textures';

/**
 * The room's woods, painted once and shared: cypress boards for the walls (Wright's
 * horizontal board-and-batten), walnut for the hi-fi and tables, teak for trim and
 * the easel, mahogany for the old TV cabinet.
 */

const SPECS = {
  cypress: { tones: ['#a0663a', '#93592f', '#a96f40', '#9a6236'], grain: '#4a2a14', boards: 4, seed: 3 },
  walnut: { tones: ['#5e3a20'], grain: '#24130a', seed: 8 },
  teak: { tones: ['#8a5428'], grain: '#3c1f0c', seed: 12 },
  mahogany: { tones: ['#6a2e18'], grain: '#2a0f06', seed: 17 },
} satisfies Record<string, WoodOptions>;

export type Wood = keyof typeof SPECS;
const cache: Partial<Record<Wood, THREE.CanvasTexture>> = {};

export function wood(name: Wood): THREE.CanvasTexture {
  return (cache[name] ??= woodTexture(SPECS[name]));
}

/** Wood for a surface w by h metres, with the grain at its real scale (not stretched). */
export function woodMat(name: Wood, w: number, h: number, tint = 0xffffff): THREE.MeshLambertMaterial {
  const t = wood(name).clone();
  t.repeat.set(Math.max(w, 0.2) / 1.6, Math.max(h, 0.2) / 1.6);
  t.needsUpdate = true;
  return new THREE.MeshLambertMaterial({ map: t, color: tint });
}

/** A box in solid wood, grain running along its longest side. */
export function woodBox(name: Wood, w: number, h: number, d: number, tint = 0xffffff): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat(name, Math.max(w, d), h, tint));
}
