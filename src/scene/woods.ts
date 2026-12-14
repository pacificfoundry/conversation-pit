import * as THREE from 'three';
import { surface } from './materials';

/**
 * The room's woods: cypress boards for the walls (Wright's horizontal
 * board-and-batten), walnut for the hi-fi and tables, teak for trim and the
 * easel, mahogany for the old TV cabinet. Furniture carries a satin varnish;
 * the wall boards are oiled, so they stay matte.
 */

export type Wood = 'walnut' | 'teak' | 'mahogany' | 'cypress';

const FINISH: Record<Wood, { clearcoat: number; clearcoatRoughness: number }> = {
  walnut: { clearcoat: 0.6, clearcoatRoughness: 0.28 },
  teak: { clearcoat: 0.35, clearcoatRoughness: 0.4 },
  mahogany: { clearcoat: 0.85, clearcoatRoughness: 0.18 },
  cypress: { clearcoat: 0, clearcoatRoughness: 1 },
};

/** Wood for a surface w by h metres, grain at its real scale, running along w (or up h with vertical). */
export function woodMat(name: Wood, w: number, h: number, tint: THREE.ColorRepresentation = 0xffffff, vertical = false): THREE.MeshStandardMaterial {
  return surface(name, w, h, { tint, rotate: vertical, ...FINISH[name] });
}

/** A box in solid wood, grain running along its longest side. */
export function woodBox(name: Wood, w: number, h: number, d: number, tint: THREE.ColorRepresentation = 0xffffff): THREE.Mesh {
  const long = Math.max(w, d);
  const vertical = h > long;
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat(name, long, h, tint, vertical));
}
