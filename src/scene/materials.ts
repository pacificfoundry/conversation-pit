import * as THREE from 'three';

/**
 * Physically based surfaces for the room, from the texture sets baked by
 * scripts/make-textures.py (public/tex/). Each set covers a known patch of the
 * real surface, so every material is scaled to true size: a 3 m credenza shows
 * 3 m of walnut, not one stretched board.
 *
 * Computers get the high-resolution sets for the big surfaces and the richer
 * physical materials (varnish clearcoat, fabric sheen); phones get half-size
 * textures and plain standard materials so they stay smooth.
 */

export interface Quality {
  /** Texture size for the big surfaces: 'hi' on computers, 'lo' on phones. */
  tex: 'hi' | 'lo';
  /** Clearcoat on varnished wood and sheen on fabric (costlier shaders). */
  physical: boolean;
  /** Shadow map size for the main lights. */
  shadowSize: number;
  /** Shadows from the fire and the arc lamp as well as the ceiling light. */
  extraShadows: boolean;
  /** Layers in the shag pile. */
  pileLayers: number;
}

export const QUALITY_HIGH: Quality = { tex: 'hi', physical: true, shadowSize: 4096, extraShadows: true, pileLayers: 15 };
export const QUALITY_PHONE: Quality = { tex: 'lo', physical: false, shadowSize: 1024, extraShadows: false, pileLayers: 9 };

export type SurfaceName = 'walnut' | 'teak' | 'mahogany' | 'cypress' | 'corduroy' | 'boucle' | 'ledgestone' | 'concrete' | 'slumpblock';
type MapKind = 'col' | 'nrm' | 'rgh';

/** Maps baked for each surface, and the patch of real surface (metres) one tile covers. */
/** span: metres the tile covers top to bottom; wide: how many times wider it is than tall. */
const SETS: Record<SurfaceName, { maps: MapKind[]; span: number; wide?: number; big?: boolean }> = {
  walnut: { maps: ['col', 'nrm', 'rgh'], span: 1.2, big: true },
  teak: { maps: ['col', 'nrm', 'rgh'], span: 1.2 },
  mahogany: { maps: ['col', 'nrm', 'rgh'], span: 1.2 },
  // Two 8 ft boards per course: the tile is 4.88 m wide and 2.44 m tall.
  cypress: { maps: ['col', 'nrm', 'rgh'], span: 2.438, wide: 2, big: true },
  corduroy: { maps: ['col', 'nrm'], span: 0.1 },
  boucle: { maps: ['col', 'nrm'], span: 0.12 },
  ledgestone: { maps: ['col', 'nrm', 'rgh'], span: 1.2, big: true },
  concrete: { maps: ['col', 'nrm', 'rgh'], span: 2.44, big: true },
  // Slump block: 16 x 8 in units, three across and six courses to the 1.22 m tile.
  slumpblock: { maps: ['col', 'nrm', 'rgh'], span: 1.22, big: true },
};

let quality: Quality = QUALITY_HIGH;
const maps = new Map<string, THREE.Texture | null>();
let variety = 0;

export function currentQuality(): Quality { return quality; }

/**
 * Loads every texture set. Call once before building the room. A map that fails
 * to load is left out, and its material falls back to a plain colour.
 */
export async function loadSurfaces(q: Quality, anisotropy = 8): Promise<void> {
  quality = q;
  const loader = new THREE.TextureLoader();
  const jobs: Promise<void>[] = [];
  for (const [name, set] of Object.entries(SETS) as [SurfaceName, (typeof SETS)[SurfaceName]][]) {
    const size = set.big && q.tex === 'hi' ? 'hi' : 'lo';
    for (const kind of set.maps) {
      const url = new URL(`tex/${name}_${kind}_${size}.jpg`, document.baseURI).href;
      jobs.push(loader.loadAsync(url).then((t) => {
        t.colorSpace = kind === 'col' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = anisotropy;
        maps.set(`${name}_${kind}`, t);
      }, () => { maps.set(`${name}_${kind}`, null); }));
    }
  }
  // Shag pile: two colour maps and one height map (PNG: the layers cut at exact heights).
  for (const [key, file] of [['shag_rug', 'shag_rug_col'], ['shag_pit', 'shag_pit_col'], ['shag_hgt', 'shag_hgt']]) {
    const ext = key === 'shag_hgt' ? 'png' : 'jpg';
    const url = new URL(`tex/${file}_${q.tex}.${ext}`, document.baseURI).href;
    jobs.push(loader.loadAsync(url).then((t) => {
      t.colorSpace = key === 'shag_hgt' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = anisotropy;
      maps.set(key, t);
    }, () => { maps.set(key, null); }));
  }
  await Promise.all(jobs);
}

/** The patch of floor (metres) one tile of shag covers. */
export const SHAG_SPAN = 0.6;

/** Colour and height maps for a shag pile; null if they failed to load. */
export function shagTextures(kind: 'rug' | 'pit'): { color: THREE.Texture; height: THREE.Texture } | null {
  const color = maps.get(`shag_${kind}`), height = maps.get('shag_hgt');
  return color && height ? { color: color.clone(), height: height.clone() } : null;
}

/**
 * A copy of one map, scaled so it covers w by h metres at true size. Copies share
 * the image on the GPU; each gets its own offset so neighbouring pieces differ.
 * rotate turns the pattern a quarter turn (grain running up a leg, not across it).
 */
function tile(name: SurfaceName, kind: MapKind, w: number, h: number, rotate: boolean, offset: THREE.Vector2): THREE.Texture | null {
  const src = maps.get(`${name}_${kind}`);
  if (!src) return null;
  const t = src.clone();
  const span = SETS[name].span, wide = SETS[name].wide ?? 1;
  const [u, v] = rotate ? [h, w] : [w, h];
  t.repeat.set(Math.max(u, 0.02) / (span * wide), Math.max(v, 0.02) / span);
  t.offset.copy(offset);
  if (rotate) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
  t.needsUpdate = true;
  return t;
}

export interface SurfaceOptions {
  /** Multiplies the colour map. */
  tint?: THREE.ColorRepresentation;
  /** Turn the pattern a quarter turn. */
  rotate?: boolean;
  /** Overall roughness (multiplies the roughness map when there is one). */
  roughness?: number;
  /** Varnish: a clear glossy coat over wood or a waxed floor (computers only). */
  clearcoat?: number;
  clearcoatRoughness?: number;
  /** Soft velvety rim light on fabric (computers only). */
  sheen?: number;
  normalScale?: number;
  side?: THREE.Side;
  /** Where in the pattern to start, in tiles: lines up pieces of one wall. Random if left out. */
  offset?: [number, number];
}

/** A physically based material for w by h metres of the named surface. */
export function surface(name: SurfaceName, w: number, h: number, o: SurfaceOptions = {}): THREE.MeshStandardMaterial {
  const rot = !!o.rotate;
  const offset = o.offset ? new THREE.Vector2(...o.offset) : new THREE.Vector2(((variety * 0.618) % 1), ((variety * 0.382) % 1));
  variety++;
  const map = tile(name, 'col', w, h, rot, offset);
  const normalMap = tile(name, 'nrm', w, h, rot, offset);
  const roughnessMap = tile(name, 'rgh', w, h, rot, offset);
  const base: THREE.MeshPhysicalMaterialParameters = {
    color: o.tint ?? 0xffffff,
    map, normalMap, roughnessMap,
    roughness: o.roughness ?? (roughnessMap ? 1 : 0.85),
    metalness: 0,
    side: o.side ?? THREE.FrontSide,
  };
  if (normalMap) base.normalScale = new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1);
  if (quality.physical && (o.clearcoat || o.sheen)) {
    const color = new THREE.Color(o.tint ?? 0xffffff);
    return new THREE.MeshPhysicalMaterial({
      ...base,
      clearcoat: o.clearcoat ?? 0,
      clearcoatRoughness: o.clearcoatRoughness ?? 0.25,
      sheen: o.sheen ?? 0,
      sheenRoughness: 0.45,
      sheenColor: color.clone().lerp(new THREE.Color(0xffffff), 0.35),
    });
  }
  return new THREE.MeshStandardMaterial(base);
}

/** Upholstery: corduroy or boucle in a given colour, with a velvet sheen on computers. */
export function fabric(kind: 'corduroy' | 'boucle', color: THREE.ColorRepresentation, w: number, h: number, rotate = false): THREE.MeshStandardMaterial {
  return surface(kind, w, h, { tint: color, roughness: 0.92, sheen: kind === 'corduroy' ? 1 : 0.6, normalScale: kind === 'boucle' ? 1.6 : 1.2, rotate });
}

/** Turn on soft shadows for a light: map size, blur radius and bias tuned for this room. */
export function shadow(l: THREE.SpotLight | THREE.PointLight, size: number, near: number, radius: number): void {
  l.castShadow = true;
  l.shadow.mapSize.set(size, size);
  l.shadow.camera.near = near;
  l.shadow.camera.far = 14;
  l.shadow.radius = radius;
  l.shadow.bias = -0.0004;
  l.shadow.normalBias = 0.02;
}
