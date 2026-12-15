import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './textures';
import type { BottleKey } from './bottles';

/**
 * A mixed drink: its glass, the liquid (coloured from the bottom up, filled to a
 * level by a clipping plane that stays level however the glass is held), ice,
 * and garnish. Made at the bar, carried in the hand, set down on a table.
 */

export type GlassKind = 'rocks' | 'highball' | 'coupe' | 'martini';
type Garnish = 'peel' | 'cherry' | 'olive' | 'orange';

export interface Pour {
  /** The bottle poured from; none for juice, cream or citrus, which go in from off the counter. */
  bottle?: BottleKey;
  /** Share of the drink. */
  share: number;
}

export interface Recipe {
  name: string;
  glass: GlassKind;
  ice: number;
  /** Liquid colour from the bottom of the glass to the top, and how see-through it is. */
  colors: number[];
  opacity: number;
  /** A white head of foam (egg white), as a fraction of the drink. */
  foam?: number;
  garnish: Garnish[];
  pours: Pour[];
  steps: string[];
}

export const RECIPES: Recipe[] = [
  { name: 'Old Fashioned', glass: 'rocks', ice: 1, colors: [0x9a4a12, 0xb8661e], opacity: 0.82, garnish: ['peel', 'cherry'],
    pours: [{ bottle: 'bitters', share: 0.06 }, { bottle: 'rye', share: 0.94 }],
    steps: ['A sugar cube and two dashes of bitters, muddled', 'One large ice cube', 'Two ounces of rye', 'Stir; twist an orange peel over the top'] },
  { name: 'Martini', glass: 'martini', ice: 0, colors: [0xe9ecdc, 0xf2f3ea], opacity: 0.3, garnish: ['olive'],
    pours: [{ bottle: 'gin', share: 0.82 }, { bottle: 'dryVermouth', share: 0.18 }],
    steps: ['Ice in the mixing glass', 'Two and a half ounces of gin, half an ounce of dry vermouth', 'Stir thirty seconds and strain', 'An olive on a pick'] },
  { name: 'Manhattan', glass: 'coupe', ice: 0, colors: [0x5a1206, 0x8a2a0e], opacity: 0.85, garnish: ['cherry'],
    pours: [{ bottle: 'rye', share: 0.64 }, { bottle: 'sweetVermouth', share: 0.32 }, { bottle: 'bitters', share: 0.04 }],
    steps: ['Two ounces of rye, one of sweet vermouth', 'Two dashes of bitters', 'Stir with ice and strain into a coupe', 'A cherry'] },
  { name: 'Harvey Wallbanger', glass: 'highball', ice: 3, colors: [0xf08a10, 0xf5a020, 0xf7d84a], opacity: 0.92, garnish: ['orange'],
    pours: [{ bottle: 'vodka', share: 0.25 }, { share: 0.65 }, { bottle: 'liquore', share: 0.1 }],
    steps: ['A tall glass full of ice', 'An ounce and a half of vodka', 'Top with orange juice', 'Float half an ounce of golden vanilla liqueur; an orange slice'] },
  { name: 'Tequila Sunrise', glass: 'highball', ice: 3, colors: [0xa50c22, 0xd8401a, 0xf39a1e, 0xf6b23a], opacity: 0.9, garnish: ['orange', 'cherry'],
    pours: [{ bottle: 'tequila', share: 0.3 }, { share: 0.6 }, { bottle: 'grenadine', share: 0.1 }],
    steps: ['A tall glass full of ice', 'Two ounces of tequila, four of orange juice', 'Grenadine poured in to sink to the bottom', 'An orange slice and a cherry'] },
  { name: 'Grasshopper', glass: 'coupe', ice: 0, colors: [0x8fcf8a, 0xa8dca0], opacity: 0.96, garnish: [],
    pours: [{ bottle: 'menthe', share: 0.34 }, { bottle: 'cacao', share: 0.33 }, { share: 0.33 }],
    steps: ['Crème de menthe, crème de cacao and cream, three-quarters of an ounce each', 'Shaken hard with ice', 'Strained into a chilled coupe'] },
  { name: 'Whiskey Sour', glass: 'rocks', ice: 2, colors: [0xd89a3a, 0xe6b04a], opacity: 0.9, foam: 0.22, garnish: ['cherry'],
    pours: [{ bottle: 'bourbon', share: 0.6 }, { share: 0.4 }],
    steps: ['Two ounces of bourbon, three-quarters of lemon, half of syrup', 'Shaken with an egg white', 'Strained over ice', 'A cherry on the foam'] },
];

const V = (x: number, y: number) => new THREE.Vector2(x, y);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

/** Glass profiles: outside up to the rim, then the inside back down (metres). */
export const GLASSES: Record<GlassKind, { outer: THREE.Vector2[]; inner: THREE.Vector2[]; floor: number; top: number }> = {
  rocks: {
    outer: [V(0.001, 0), V(0.04, 0), V(0.0425, 0.004), V(0.0445, 0.088)],
    inner: [V(0.0415, 0.088), V(0.0395, 0.016), V(0.001, 0.014)],
    floor: 0.014, top: 0.084,
  },
  highball: {
    outer: [V(0.001, 0), V(0.03, 0), V(0.032, 0.005), V(0.0335, 0.15)],
    inner: [V(0.0305, 0.15), V(0.0292, 0.014), V(0.001, 0.012)],
    floor: 0.012, top: 0.145,
  },
  coupe: {
    outer: [V(0.001, 0), V(0.034, 0), V(0.034, 0.003), V(0.006, 0.008), V(0.0045, 0.09), V(0.012, 0.1), V(0.04, 0.112), V(0.054, 0.13), V(0.056, 0.138)],
    inner: [V(0.053, 0.138), V(0.051, 0.131), V(0.038, 0.115), V(0.012, 0.104), V(0.001, 0.102)],
    floor: 0.102, top: 0.136,
  },
  martini: {
    outer: [V(0.001, 0), V(0.034, 0), V(0.034, 0.003), V(0.006, 0.008), V(0.004, 0.1), V(0.064, 0.172)],
    inner: [V(0.0615, 0.172), V(0.003, 0.103), V(0.001, 0.102)],
    floor: 0.102, top: 0.168,
  },
};

/** Inside radius of a glass at height y, from its inner profile. */
export function innerRadius(kind: GlassKind, y: number): number {
  const pts = [...GLASSES[kind].inner].reverse(); // bottom to top
  if (y <= pts[0].y) return pts[0].x;
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i].y) { const a = pts[i - 1], b = pts[i]; return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y); }
  }
  return pts[pts.length - 1].x;
}

/** Where the full drink comes to: a little under the rim. */
export function fullLine(kind: GlassKind): number {
  return GLASSES[kind].top - (kind === 'martini' || kind === 'coupe' ? 0.006 : 0.01);
}

const glassPlain = std({ color: 0xf4f8f8, transparent: true, opacity: 0.2, roughness: 0.02, metalness: 0.05, envMapIntensity: 2, depthWrite: false, side: THREE.DoubleSide });
const iceMat = std({ color: 0xeef6fb, transparent: true, opacity: 0.55, roughness: 0.08, envMapIntensity: 1.5 });
const fruit = {
  cherry: std({ color: 0x6a0010, roughness: 0.15 }), olive: std({ color: 0x6b7a2a, roughness: 0.35 }),
  pimento: std({ color: 0xb01a10, roughness: 0.4 }), peel: std({ color: 0xe8761c, roughness: 0.5 }),
  pick: std({ color: 0xd8b880, roughness: 0.7 }), stem: std({ color: 0x4a5a1a, roughness: 0.7 }),
};
let orangeWheel: THREE.Texture | null = null;
const wheelTex = () => orangeWheel ??= canvasTexture(128, 128, (g, w) => {
  g.fillStyle = '#f08a1a'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fbe6b0'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 7, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 10; i++) {
    g.fillStyle = '#f6a030'; g.beginPath(); g.moveTo(w / 2, w / 2);
    g.arc(w / 2, w / 2, w / 2 - 11, (i / 10) * Math.PI * 2 + 0.05, ((i + 1) / 10) * Math.PI * 2 - 0.05); g.closePath(); g.fill();
  }
});

let nextId = 1;

export class Drink {
  readonly id = nextId++;
  readonly group = new THREE.Group();
  /** Moves up and down inside the group as the glass is set down. */
  readonly body = new THREE.Group();
  readonly glass: THREE.Mesh;
  readonly liquid: THREE.Mesh;
  readonly topDisc: THREE.Mesh;
  readonly plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  readonly ice: THREE.Mesh[] = [];
  readonly garnish: THREE.Object3D[] = [];
  /** How much of the made drink has been poured (0..1). */
  poured = 0;
  /** How much is left after sipping (1 full, 0 finished). */
  remaining = 1;
  private readonly floor: number;
  private readonly full: number;

  constructor(readonly recipe: Recipe) {
    const spec = GLASSES[recipe.glass];
    this.floor = spec.floor; this.full = fullLine(recipe.glass);
    this.group.name = `drink:${recipe.name}`;
    this.group.add(this.body);
    this.glass = new THREE.Mesh(new THREE.LatheGeometry([...spec.outer, ...spec.inner], 48), glassPlain);
    this.body.add(this.glass);
    // The liquid: the inside of the glass, coloured bottom to top, cut off at the level.
    const steps = 16, pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) { const y = spec.floor + ((this.full - spec.floor) * i) / steps; pts.push(V(innerRadius(recipe.glass, y) - 0.0006, y)); }
    const geo = new THREE.LatheGeometry(pts, 40);
    const cols = new Float32Array(geo.attributes.position.count * 3), c = new THREE.Color();
    const pos = geo.attributes.position;
    const colorAt = (f: number) => {
      if (recipe.foam && f > 1 - recipe.foam) return c.set(0xf4efe2);
      const k = Math.min(0.999, Math.max(0, f / (recipe.foam ? 1 - recipe.foam : 1))) * (recipe.colors.length - 1), i = Math.floor(k);
      return c.set(recipe.colors[i]).lerp(new THREE.Color(recipe.colors[Math.min(recipe.colors.length - 1, i + 1)]), k - i);
    };
    for (let i = 0; i < pos.count; i++) { const f = (pos.getY(i) - spec.floor) / (this.full - spec.floor); colorAt(f); cols.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const liqMat = std({ vertexColors: true, transparent: recipe.opacity < 1, opacity: recipe.opacity, roughness: 0.1, side: THREE.DoubleSide, clippingPlanes: [this.plane], depthWrite: recipe.opacity > 0.8 });
    // Light comes through a drink as well as off it: let its own colour glow a little.
    liqMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.32;'); };
    this.liquid = new THREE.Mesh(geo, liqMat);
    this.liquid.visible = false; this.body.add(this.liquid);
    this.topDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), std({ color: 0xffffff, transparent: recipe.opacity < 1, opacity: recipe.opacity, roughness: 0.05, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide }));
    this.topDisc.visible = false; this.body.add(this.topDisc);
    for (let i = 0; i < recipe.ice; i++) {
      const big = recipe.ice === 1;
      const s = big ? 0.05 : 0.026;
      const m = new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 2, s * 0.15), iceMat);
      m.userData.rest = new THREE.Vector3((i - (recipe.ice - 1) / 2) * 0.006, spec.floor + s / 2 + i * (big ? 0 : 0.026), ((i % 2) - 0.5) * 0.008);
      m.rotation.set(i * 0.7, i * 1.3, i * 0.4); m.visible = false; this.body.add(m); this.ice.push(m);
    }
    const rimR = innerRadius(recipe.glass, spec.top), rimY = spec.top;
    for (const k of recipe.garnish) {
      const o = new THREE.Group();
      if (k === 'cherry') {
        o.add(new THREE.Mesh(new THREE.SphereGeometry(0.0095, 16, 12), fruit.cherry));
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.035, 5), fruit.stem); st.position.set(0.004, 0.018, 0); st.rotation.z = -0.3; o.add(st);
        o.userData.rest = new THREE.Vector3(recipe.garnish.length > 1 ? -0.012 : 0, this.full + (recipe.foam ? 0.004 : -0.002), 0.006);
        o.userData.floats = true;
      } else if (k === 'olive') {
        const ol = new THREE.Mesh(new THREE.SphereGeometry(0.009, 14, 10), fruit.olive); ol.scale.set(1, 1.3, 1); o.add(ol);
        const pim = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), fruit.pimento); pim.position.y = 0.011; o.add(pim);
        const pk = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.11, 5), fruit.pick); pk.position.y = 0.03; o.add(pk);
        o.rotation.z = 0.55; o.userData.rest = new THREE.Vector3(-0.014, spec.floor + 0.03, 0);
      } else if (k === 'peel') {
        const geoP = new THREE.BoxGeometry(0.055, 0.013, 0.002, 12, 1, 1);
        const pp = geoP.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pp.count; i++) { const x = pp.getX(i); const a = x * 40; pp.setXYZ(i, x, pp.getY(i) * Math.cos(a) - pp.getZ(i) * Math.sin(a) + Math.sin(x * 30) * 0.004, pp.getY(i) * Math.sin(a) + pp.getZ(i) * Math.cos(a)); }
        geoP.computeVertexNormals();
        o.add(new THREE.Mesh(geoP, fruit.peel)); o.rotation.set(0.3, 0.6, 1.0);
        o.userData.rest = new THREE.Vector3(0.01, rimY - 0.012, -0.012);
      } else {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 28), [fruit.peel, std({ map: wheelTex(), roughness: 0.6 }), std({ map: wheelTex(), roughness: 0.6 })]);
        wheel.rotation.x = Math.PI / 2; o.add(wheel);
        o.rotation.y = 0.5; o.userData.rest = new THREE.Vector3(rimR * 0.9, rimY + 0.004, 0);
      }
      o.visible = false; this.body.add(o); this.garnish.push(o);
    }
    this.tagAll();
  }

  /** Every mesh of the drink carries its id, so a tap on any part picks it up. */
  private tagAll(): void {
    this.group.traverse((o) => { o.userData.drink = this.id; });
  }

  /** Height of the liquid surface inside the glass (glass coordinates). */
  level(): number {
    const f = (1 - (1 - this.poured) ** 1.6) * this.remaining;
    return this.floor + (this.full - this.floor) * f;
  }

  get empty(): boolean { return this.remaining <= 0.001; }

  /** Show the parts of a drink being made: k from 0 (empty glass) to 1 (garnished). */
  build(k: number): void {
    this.ice.forEach((m, i) => {
      const a = THREE.MathUtils.clamp((k - 0.1 - i * 0.035) / 0.1, 0, 1);
      m.visible = a > 0;
      const rest = m.userData.rest as THREE.Vector3;
      m.position.set(rest.x, rest.y + (1 - a) * (1 - a) * 0.12, rest.z);
    });
    this.garnish.forEach((o, i) => {
      const a = THREE.MathUtils.clamp((k - 0.82 - i * 0.05) / 0.1, 0, 1);
      o.visible = a > 0;
      const rest = o.userData.rest as THREE.Vector3;
      o.position.set(rest.x, rest.y + (1 - a) * (1 - a) * 0.1, rest.z);
    });
  }

  /** Keep the liquid's surface level in the world, wherever the glass is and however it leans. */
  update(): void {
    const level = this.level();
    const on = this.poured > 0.001 && !this.empty;
    this.liquid.visible = this.topDisc.visible = on;
    if (!on) return;
    this.body.updateWorldMatrix(true, false);
    const wl = this.body.localToWorld(new THREE.Vector3(0, level, 0));
    this.plane.constant = wl.y;
    // The surface disc: at the level, turned flat to the world.
    const r = innerRadius(this.recipe.glass, level) - 0.0008;
    this.topDisc.position.set(0, level, 0);
    const q = new THREE.Quaternion(); this.body.getWorldQuaternion(q);
    this.topDisc.quaternion.copy(q.invert()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    this.topDisc.scale.setScalar(Math.max(0.0005, r));
    const fl = (level - this.floor) / (this.full - this.floor);
    const rc = this.recipe;
    const topC = rc.foam && fl > 1 - rc.foam ? new THREE.Color(0xf4efe2) : new THREE.Color(rc.colors[Math.min(rc.colors.length - 1, Math.round(fl * (rc.colors.length - 1)))]);
    const tm = this.topDisc.material as THREE.MeshStandardMaterial;
    tm.color.copy(topC); tm.emissive.copy(topC).multiplyScalar(0.32); tm.emissiveIntensity = 1;
    // A cherry on top rides down with the drink.
    for (const o of this.garnish) if (o.userData.floats && o.visible) o.position.y = Math.max(this.floor + 0.008, level + (rc.foam && this.remaining > 0.8 ? 0.004 : -0.002));
  }

  /** A sip: a quarter of a full drink. */
  sip(amount = 0.25): void {
    this.remaining = Math.max(0, this.remaining - amount);
  }
}
