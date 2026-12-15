import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { woodBox, woodMat } from './woods';
import { canvasTexture } from './textures';
import type { Decor } from './decor';

/**
 * A corner cocktail bar, as 1970s houses had them: an L-shaped counter with a
 * button-tufted vinyl front, a walnut top and a brass foot rail; swivel stools;
 * a back bar with a smoked, gold-veined mirror and glass shelves of bottles; two
 * amber pendants. At the bar you pick a drink and it is made in front of you:
 * glass, ice, pour, garnish, with each step of the recipe shown as it happens.
 * Labels are generic (RYE, GIN...), never brands.
 */

export const BAR = { x0: 4.7, x1: 7.45, z: -4.65, depth: 0.55, top: 1.07 };

type GlassKind = 'rocks' | 'highball' | 'coupe' | 'martini';
type Garnish = 'peel' | 'cherry' | 'olive' | 'orange';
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
  steps: string[];
}

export const RECIPES: Recipe[] = [
  { name: 'Old Fashioned', glass: 'rocks', ice: 1, colors: [0x9a4a12, 0xb8661e], opacity: 0.82, garnish: ['peel', 'cherry'],
    steps: ['A sugar cube and two dashes of bitters, muddled', 'One large ice cube', 'Two ounces of rye', 'Stir; twist an orange peel over the top'] },
  { name: 'Martini', glass: 'martini', ice: 0, colors: [0xe9ecdc, 0xf2f3ea], opacity: 0.3, garnish: ['olive'],
    steps: ['Ice in the mixing glass', 'Two and a half ounces of gin, half an ounce of dry vermouth', 'Stir thirty seconds and strain', 'An olive on a pick'] },
  { name: 'Manhattan', glass: 'coupe', ice: 0, colors: [0x5a1206, 0x8a2a0e], opacity: 0.85, garnish: ['cherry'],
    steps: ['Two ounces of rye, one of sweet vermouth', 'Two dashes of bitters', 'Stir with ice and strain into a coupe', 'A cherry'] },
  { name: 'Harvey Wallbanger', glass: 'highball', ice: 3, colors: [0xf08a10, 0xf5a020, 0xf7d84a], opacity: 0.92, garnish: ['orange'],
    steps: ['A tall glass full of ice', 'An ounce and a half of vodka', 'Top with orange juice', 'Float half an ounce of Galliano; an orange slice'] },
  { name: 'Tequila Sunrise', glass: 'highball', ice: 3, colors: [0xa50c22, 0xd8401a, 0xf39a1e, 0xf6b23a], opacity: 0.9, garnish: ['orange', 'cherry'],
    steps: ['A tall glass full of ice', 'Two ounces of tequila, four of orange juice', 'Grenadine poured in to sink to the bottom', 'An orange slice and a cherry'] },
  { name: 'Grasshopper', glass: 'coupe', ice: 0, colors: [0x8fcf8a, 0xa8dca0], opacity: 0.96, garnish: [],
    steps: ['Crème de menthe, crème de cacao and cream, three-quarters of an ounce each', 'Shaken hard with ice', 'Strained into a chilled coupe'] },
  { name: 'Whiskey Sour', glass: 'rocks', ice: 2, colors: [0xd89a3a, 0xe6b04a], opacity: 0.9, foam: 0.22, garnish: ['cherry'],
    steps: ['Two ounces of bourbon, three-quarters of lemon, half of syrup', 'Shaken with an egg white', 'Strained over ice', 'A cherry on the foam'] },
];

const V = (x: number, y: number) => new THREE.Vector2(x, y);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

/** Glass profiles: outside up to the rim, then the inside back down (metres). */
const GLASSES: Record<GlassKind, { outer: THREE.Vector2[]; inner: THREE.Vector2[]; floor: number; top: number }> = {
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
function innerRadius(kind: GlassKind, y: number): number {
  const pts = [...GLASSES[kind].inner].reverse(); // bottom to top
  if (y <= pts[0].y) return pts[0].x;
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i].y) { const a = pts[i - 1], b = pts[i]; return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y); }
  }
  return pts[pts.length - 1].x;
}

export interface BarState { making: string | null; step: number; fill: number; drinks: string[] }

export interface Bar extends Decor {
  group: THREE.Group;
  clickables: THREE.Object3D[];
  /** Make a drink; onStep is told which step of the recipe is under way (-1 when done). */
  make(name: string, onStep?: (i: number) => void): void;
  state(): BarState;
  /** The light from the pendants over the bar. */
  readonly light: THREE.PointLight;
}

export function buildBar(scene: THREE.Scene, reduced: boolean, actions: THREE.Object3D[]): Bar {
  const group = new THREE.Group(); group.name = 'bar'; scene.add(group);
  const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); group.add(o); return o; };
  const clickables: THREE.Object3D[] = [];

  // Button-tufted vinyl, oxblood, for the bar's front: a diamond grid of buttons
  // with the vinyl pulled into soft pillows between them.
  const tuftTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#5a1a12'; g.fillRect(0, 0, w, h);
    const s = 128;
    for (let y = -s; y <= h + s; y += s / 2) for (let x = -s; x <= w + s; x += s) {
      const ox = ((y / (s / 2)) % 2 ? s / 2 : 0) + x;
      const gr = g.createRadialGradient(ox, y, 4, ox, y, s * 0.55);
      gr.addColorStop(0, '#7a2a1e'); gr.addColorStop(0.7, '#62201a'); gr.addColorStop(1, '#3e0f0a');
      g.fillStyle = gr; g.beginPath(); g.moveTo(ox, y - s / 2); g.lineTo(ox + s / 2, y); g.lineTo(ox, y + s / 2); g.lineTo(ox - s / 2, y); g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(30,6,4,.7)'; g.lineWidth = 3;
    for (let k = -8; k <= 8; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s + h, h); g.stroke(); g.beginPath(); g.moveTo(k * s + h, 0); g.lineTo(k * s, h); g.stroke(); }
    for (let y = 0; y <= h; y += s / 2) for (let x = 0; x <= w; x += s) {
      const bx = ((y / (s / 2)) % 2 ? s / 2 : 0) + x;
      g.fillStyle = '#2a0805'; g.beginPath(); g.arc(bx, y, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,200,170,.25)'; g.beginPath(); g.arc(bx - 2, y - 2, 3, 0, Math.PI * 2); g.fill();
    }
  });
  tuftTex.wrapS = tuftTex.wrapT = THREE.RepeatWrapping;
  const vinyl = (w: number, h: number) => { const t = tuftTex.clone(); t.repeat.set(w / 0.5, h / 0.5); t.needsUpdate = true; return std({ map: t, roughness: 0.42, metalness: 0, color: 0xffffff }); };
  const walnut = woodMat('walnut', 2.8, 0.6);
  const dark = std({ color: 0x1a120e, roughness: 0.8 });
  const brass = std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.28 });
  const chrome = std({ color: 0xe8e8ea, metalness: 1, roughness: 0.12 });

  // Counter: the long run facing the room, and the return back to the wall.
  const runW = BAR.x1 - BAR.x0, zFront = BAR.z + BAR.depth / 2, zBack = BAR.z - BAR.depth / 2;
  const front = add(new THREE.Mesh(new THREE.BoxGeometry(runW - 0.05, 0.92, BAR.depth - 0.1), [walnut, walnut, walnut, walnut, vinyl(runW, 0.92), walnut]), (BAR.x0 + BAR.x1) / 2, 0.56, BAR.z - 0.02);
  const retD = -5.97 - zBack, retX = BAR.x0 + BAR.depth / 2;
  const ret = add(new THREE.Mesh(new THREE.BoxGeometry(BAR.depth - 0.1, 0.92, -retD), [walnut, vinyl(-retD, 0.92), walnut, walnut, walnut, walnut]), retX + 0.02, 0.56, (zBack - 5.97) / 2);
  const kick = add(new THREE.Mesh(new THREE.BoxGeometry(runW - 0.1, 0.1, BAR.depth - 0.18), dark), (BAR.x0 + BAR.x1) / 2, 0.05, BAR.z - 0.04);
  const top = add(woodBox('walnut', runW + 0.02, 0.05, BAR.depth + 0.1), (BAR.x0 + BAR.x1) / 2, BAR.top - 0.025, BAR.z + 0.04);
  const retTop = add(woodBox('walnut', BAR.depth + 0.1, 0.05, -retD), retX - 0.04, BAR.top - 0.025, (zBack - 5.97) / 2);
  // A padded leather armrest along the front edge, as on bars of the period.
  const roll = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, runW + 0.02, 20), std({ color: 0x3a120c, roughness: 0.5 })), (BAR.x0 + BAR.x1) / 2, BAR.top - 0.01, zFront + 0.1);
  roll.rotation.z = Math.PI / 2;
  const rail = add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, runW - 0.2, 16), brass), (BAR.x0 + BAR.x1) / 2, 0.2, zFront + 0.17);
  rail.rotation.z = Math.PI / 2;
  for (const x of [BAR.x0 + 0.25, (BAR.x0 + BAR.x1) / 2, BAR.x1 - 0.25]) {
    const br = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.2), brass), x, 0.2, zFront + 0.08); br.rotation.x = 0.4;
  }
  for (const m of [front, ret, kick, top, retTop, roll]) { m.userData.action = { go: 'bar' }; clickables.push(m); }

  // Back bar: a low walnut cabinet, a smoked gold-veined mirror, two glass shelves.
  const bx0 = 5.3, bx1 = 7.95;
  add(woodBox('walnut', bx1 - bx0, 0.9, 0.4), (bx0 + bx1) / 2, 0.45, -5.77);
  add(woodBox('walnut', bx1 - bx0 + 0.04, 0.04, 0.44), (bx0 + bx1) / 2, 0.92, -5.77);
  for (let i = 0; i < 4; i++) add(woodBox('teak', (bx1 - bx0) / 4 - 0.03, 0.74, 0.012), bx0 + (bx1 - bx0) * (i + 0.5) / 4, 0.46, -5.565);
  const veins = canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = '#3a3028'; g.fillRect(0, 0, w, h);
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    g.lineCap = 'round';
    for (let k = 0; k < 26; k++) {
      let x = r() * w, y = r() * h; g.strokeStyle = `rgba(214,176,92,${0.25 + r() * 0.5})`; g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 14; j++) { x += (r() - 0.3) * 60; y += (r() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    // Tile joints: the mirror is laid in 12-inch squares.
    g.strokeStyle = 'rgba(10,8,6,.8)'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += w / 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += h / 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  add(new THREE.Mesh(new THREE.PlaneGeometry(bx1 - bx0 - 0.1, 1.15), std({ map: veins, color: 0x9a8a78, metalness: 0.55, roughness: 0.16, envMapIntensity: 1.6, emissive: 0xffffff, emissiveMap: veins, emissiveIntensity: 0.22 })), (bx0 + bx1) / 2, 1.62, -5.955);
  const shelfMat = std({ color: 0xcfe4e0, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2, depthWrite: false });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb35a, toneMapped: false });
  for (const y of [1.36, 1.78]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0 - 0.2, 0.012, 0.22), shelfMat), (bx0 + bx1) / 2, y, -5.84);
    add(new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0 - 0.3, 0.008, 0.012), glowMat), (bx0 + bx1) / 2, y - 0.012, -5.92);
    for (const x of [bx0 + 0.15, bx1 - 0.15]) add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.2), brass), x, y - 0.03, -5.85);
  }

  // Bottles: lathed glass with the liquid inside and a paper label, in the shapes of the day.
  const label = (text: string, bg: string, fg: string) => canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  });
  type Shape = 'round' | 'square' | 'tall' | 'flask' | 'squat';
  const bottle = (shape: Shape, glassTint: number, liquid: number, fill: number, text: string, bg: string, fg: string) => {
    const g = new THREE.Group();
    const h = shape === 'tall' ? 0.42 : shape === 'squat' ? 0.2 : 0.3, r = shape === 'tall' ? 0.033 : shape === 'squat' ? 0.05 : 0.042;
    const body = h * 0.66, neck = h - body;
    const prof = [V(0.001, 0), V(r, 0), V(r, body), V(r * 0.45, body + neck * 0.35), V(r * 0.3, body + neck * 0.55), V(r * 0.3, h), V(r * 0.33, h), V(r * 0.33, h + 0.006), V(0.001, h + 0.006)];
    const glassMat = std({ color: glassTint, transparent: true, opacity: 0.38, roughness: 0.04, metalness: 0.1, depthWrite: false, envMapIntensity: 1.6 });
    let shell: THREE.Mesh;
    if (shape === 'square' || shape === 'flask') {
      const w2 = shape === 'flask' ? r * 2.1 : r * 1.8, d2 = shape === 'flask' ? r * 0.9 : r * 1.8;
      shell = new THREE.Mesh(new RoundedBoxGeometry(w2, body, d2, 2, 0.006), glassMat); shell.position.y = body / 2;
      const liq = new THREE.Mesh(new RoundedBoxGeometry(w2 - 0.006, body * fill, d2 - 0.006, 2, 0.004), std({ color: liquid, roughness: 0.2, transparent: true, opacity: 0.85 }));
      liq.position.y = (body * fill) / 2 + 0.002; g.add(liq);
      const neckM = new THREE.Mesh(new THREE.LatheGeometry(prof.slice(2).map((p) => V(p.x * 0.8, p.y)), 20), glassMat); g.add(neckM);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(w2 * 0.8, body * 0.42), std({ map: label(text, bg, fg), roughness: 0.8 }));
      lab.position.set(0, body * 0.45, d2 / 2 + 0.001); g.add(lab);
    } else {
      shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), glassMat);
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.003, r - 0.003, body * fill, 20), std({ color: liquid, roughness: 0.2, transparent: true, opacity: 0.85 }));
      liq.position.y = (body * fill) / 2 + 0.002; g.add(liq);
      const lab = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.0008, r + 0.0008, body * 0.42, 24, 1, true, -0.9, 1.8), std({ map: label(text, bg, fg), roughness: 0.8 }));
      lab.position.y = body * 0.45; g.add(lab);
    }
    g.add(shell);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.36, 0.022, 14), shape === 'tall' ? brass : std({ color: 0x2a1a10, roughness: 0.6 }));
    cap.position.y = h + 0.012; g.add(cap);
    return g;
  };
  const stock: [Shape, number, number, number, string, string, string][] = [
    ['square', 0xd8c8a8, 0x8a3a0a, 0.7, 'RYE', '#f0e6cc', '#3a2010'],
    ['round', 0x7fb07a, 0xe8efe0, 0.8, 'GIN', '#e8f0e0', '#1e4a2a'],
    ['round', 0xe8eef0, 0xf0f4f4, 0.6, 'VODKA', '#f4f4f4', '#2a2a6a'],
    ['flask', 0xd0b890, 0x5a2006, 0.75, 'RUM', '#1a1a1a', '#d9b45a'],
    ['tall', 0xf0e8b0, 0xf2d43a, 0.85, 'GALLIANO', '#f6e8a0', '#6a3a08'],
    ['round', 0xd8c8a8, 0xc8902a, 0.6, 'TEQUILA', '#f2e2b8', '#6a2a10'],
    ['round', 0x6a3020, 0x7a1410, 0.7, 'VERMOUTH', '#7a1a14', '#f0d8b0'],
    ['squat', 0xd8c8a8, 0x9a4a12, 0.5, 'BOURBON', '#2a1a10', '#e0b86a'],
    ['round', 0x5a8a4a, 0x2aa04a, 0.65, 'MENTHE', '#e0f0d8', '#1a5a2a'],
    ['round', 0xd8c8a8, 0x3a1a0a, 0.55, 'CACAO', '#3a2010', '#f0d8a8'],
    ['tall', 0xd02a2a, 0xb01020, 0.7, 'BITTER', '#b01020', '#f6e6c8'],
    ['squat', 0xe0d8c8, 0xe86a10, 0.6, 'TRIPLE SEC', '#f6efe0', '#c85a10'],
    ['round', 0x8a1a2a, 0x9a0a1a, 0.55, 'GRENADINE', '#9a0a1a', '#f6e6c8'],
    ['square', 0xd8c8a8, 0xa85a16, 0.4, 'SCOTCH', '#e8dcc0', '#3a2a14'],
  ];
  stock.forEach((s, i) => {
    const b = bottle(...s);
    const row = i < 6 ? 0 : i < 12 ? 1 : 2;
    const k = row === 0 ? i : row === 1 ? i - 6 : i - 12;
    const y = row === 0 ? 1.372 : row === 1 ? 1.792 : 0.94;
    const x = row === 2 ? 5.55 + k * 0.22 : 5.62 + k * 0.4 + (row ? 0.12 : 0);
    b.rotation.y = ((i * 37) % 9 - 4) * 0.06;
    add(b, x, y, -5.84 + (row === 2 ? 0.08 : 0));
  });

  // On the counter: a rubber bar mat, a chrome shaker, a brass ice bucket, a jigger.
  add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.006, 0.16), std({ color: 0x141414, roughness: 0.9 })), 6.1, BAR.top + 0.003, BAR.z + 0.12);
  const shaker = add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.034, 0), V(0.04, 0.14), V(0.036, 0.15), V(0.03, 0.2), V(0.012, 0.215), V(0.012, 0.23), V(0.001, 0.232)], 28), chrome), 7.15, BAR.top, BAR.z - 0.05);
  shaker.userData.action = { go: 'bar' }; clickables.push(shaker);
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.07, 0), V(0.085, 0.16), V(0.09, 0.165), V(0.082, 0.165), V(0.068, 0.012), V(0.001, 0.012)], 32), brass), 5.15, BAR.top, BAR.z - 0.05);
  for (let i = 0; i < 7; i++) {
    const cube = add(new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.03, 2, 0.005), std({ color: 0xeaf4fb, transparent: true, opacity: 0.6, roughness: 0.1 })), 5.15 + Math.cos(i * 1.9) * 0.04, BAR.top + 0.155 + (i % 3) * 0.012, BAR.z - 0.05 + Math.sin(i * 1.9) * 0.04);
    cube.rotation.set(i, i * 2, i * 0.5);
  }
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.02, 0), V(0.008, 0.035), V(0.02, 0.07), V(0.018, 0.07), V(0.006, 0.036), V(0.016, 0.004), V(0.001, 0.004)], 20), chrome), 6.62, BAR.top + 0.006, BAR.z + 0.12);

  // Swivel stools: chrome pedestal and foot ring, a deep round vinyl seat.
  const seatMat = std({ color: 0xb5541f, roughness: 0.45 });
  for (const x of [5.4, 6.1, 6.8]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 28), chrome), x, 0.015, -4.0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 12), chrome), x, 0.35, -4.0);
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.01, 8, 32), chrome), x, 0.3, -4.0); ring.rotation.x = Math.PI / 2;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.1, 32), seatMat), x, 0.73, -4.0);
    const welt = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 6, 40), std({ color: 0x8a3a12, roughness: 0.5 })), x, 0.78, -4.0); welt.rotation.x = Math.PI / 2;
  }

  // Two amber glass pendants on long cords.
  const amber = std({ color: 0xc86a18, emissive: 0xff8a28, emissiveIntensity: 0.75, transparent: true, opacity: 0.94, roughness: 0.2 });
  for (const x of [5.55, 6.65]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 6), dark), x, 2.75, BAR.z);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), amber), x, 2.2, BAR.z);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.05, 16), brass), x, 2.31, BAR.z);
  }
  const light = add(new THREE.PointLight(0xffb870, 4.5, 4.2, 1.6), 6.1, 2.05, BAR.z + 0.1);
  for (const o of clickables) actions.push(o);

  // Drinks: up to three on the counter, newest in the middle of the mat.
  const spots = [6.1, 5.78, 6.42];
  type Drink = { group: THREE.Group; liquid: THREE.Mesh; topDisc: THREE.Mesh; plane: THREE.Plane; ice: THREE.Mesh[]; garnish: THREE.Object3D[]; recipe: Recipe; t0: number; spot: number };
  const drinks: Drink[] = [];
  let current: Drink | null = null, onStep: ((i: number) => void) | undefined, stepShown = -2;
  const glassMat = std({ color: 0xf4f8f8, transparent: true, opacity: 0.2, roughness: 0.02, metalness: 0.05, envMapIntensity: 2, depthWrite: false, side: THREE.DoubleSide });
  const iceMat = std({ color: 0xeef6fb, transparent: true, opacity: 0.55, roughness: 0.08, envMapIntensity: 1.5 });
  const fruit = {
    cherry: std({ color: 0x6a0010, roughness: 0.15 }), olive: std({ color: 0x6b7a2a, roughness: 0.35 }),
    pimento: std({ color: 0xb01a10, roughness: 0.4 }), peel: std({ color: 0xe8761c, roughness: 0.5 }),
    pick: std({ color: 0xd8b880, roughness: 0.7 }), stem: std({ color: 0x4a5a1a, roughness: 0.7 }),
  };
  const orangeWheel = canvasTexture(128, 128, (g, w) => {
    g.fillStyle = '#f08a1a'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbe6b0'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 7, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 10; i++) {
      g.fillStyle = '#f6a030'; g.beginPath(); g.moveTo(w / 2, w / 2);
      g.arc(w / 2, w / 2, w / 2 - 11, (i / 10) * Math.PI * 2 + 0.05, ((i + 1) / 10) * Math.PI * 2 - 0.05); g.closePath(); g.fill();
    }
  });

  const makeDrink = (recipe: Recipe, spot: number): Drink => {
    const spec = GLASSES[recipe.glass];
    const g = new THREE.Group(); g.position.set(spots[spot], BAR.top + 0.006, BAR.z + 0.12); group.add(g);
    g.add(new THREE.Mesh(new THREE.LatheGeometry([...spec.outer, ...spec.inner], 40), glassMat));
    // The liquid: the inside of the glass, coloured bottom to top, cut off at the fill line.
    const liqTop = spec.top - (recipe.glass === 'martini' || recipe.glass === 'coupe' ? 0.006 : 0.01);
    const steps = 16, pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) { const y = spec.floor + ((liqTop - spec.floor) * i) / steps; pts.push(V(innerRadius(recipe.glass, y) - 0.0006, y)); }
    const geo = new THREE.LatheGeometry(pts, 36);
    const cols = new Float32Array(geo.attributes.position.count * 3), c = new THREE.Color();
    const pos = geo.attributes.position;
    const colorAt = (f: number) => {
      if (recipe.foam && f > 1 - recipe.foam) return c.set(0xf4efe2);
      const k = Math.min(0.999, Math.max(0, f / (recipe.foam ? 1 - recipe.foam : 1))) * (recipe.colors.length - 1), i = Math.floor(k);
      return c.set(recipe.colors[i]).lerp(new THREE.Color(recipe.colors[Math.min(recipe.colors.length - 1, i + 1)]), k - i);
    };
    for (let i = 0; i < pos.count; i++) { const f = (pos.getY(i) - spec.floor) / (liqTop - spec.floor); colorAt(f); cols.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const liqMat = std({ vertexColors: true, transparent: recipe.opacity < 1, opacity: recipe.opacity, roughness: 0.1, side: THREE.DoubleSide, clippingPlanes: [plane], depthWrite: recipe.opacity > 0.8 });
    // Light comes through a drink as well as off it: let its own colour glow a little.
    liqMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.32;'); };
    const liquid = new THREE.Mesh(geo, liqMat);
    liquid.visible = false; g.add(liquid);
    const topDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 36), std({ color: 0xffffff, transparent: recipe.opacity < 1, opacity: recipe.opacity, roughness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 }));
    topDisc.rotation.x = -Math.PI / 2; topDisc.visible = false; g.add(topDisc);
    const ice: THREE.Mesh[] = [];
    for (let i = 0; i < recipe.ice; i++) {
      const big = recipe.ice === 1;
      const s = big ? 0.05 : 0.026;
      const m = new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 2, s * 0.15), iceMat);
      m.userData.rest = new THREE.Vector3((i - (recipe.ice - 1) / 2) * 0.006, spec.floor + s / 2 + i * (big ? 0 : 0.026), ((i % 2) - 0.5) * 0.008);
      m.rotation.set(i * 0.7, i * 1.3, i * 0.4); m.visible = false; g.add(m); ice.push(m);
    }
    const garnish: THREE.Object3D[] = [];
    const rimR = innerRadius(recipe.glass, spec.top), rimY = spec.top;
    for (const k of recipe.garnish) {
      const o = new THREE.Group();
      if (k === 'cherry') {
        o.add(new THREE.Mesh(new THREE.SphereGeometry(0.0095, 16, 12), fruit.cherry));
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.035, 5), fruit.stem); st.position.set(0.004, 0.018, 0); st.rotation.z = -0.3; o.add(st);
        o.userData.rest = new THREE.Vector3(recipe.garnish.length > 1 ? -0.012 : 0, liqTop + (recipe.foam ? 0.004 : -0.002), 0.006);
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
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 28), [fruit.peel, std({ map: orangeWheel, roughness: 0.6 }), std({ map: orangeWheel, roughness: 0.6 })]);
        wheel.rotation.x = Math.PI / 2; o.add(wheel);
        o.rotation.y = 0.5; o.userData.rest = new THREE.Vector3(rimR * 0.9, rimY + 0.004, 0);
      }
      o.visible = false; g.add(o); garnish.push(o);
    }
    return { group: g, liquid, topDisc, plane, ice, garnish, recipe, t0: performance.now() / 1000, spot };
  };

  const DUR = reduced ? 0.001 : 5.2;
  const place = (d: Drink, t: number) => {
    const spec = GLASSES[d.recipe.glass];
    const k = Math.min(1, (t - d.t0) / DUR);
    // Phases: glass set down 0-.12, ice .12-.3, pour .3-.78, garnish .78-.95.
    const settle = Math.min(1, k / 0.12);
    d.group.position.y = BAR.top + 0.006 + (1 - settle) ** 2 * 0.08;
    d.ice.forEach((m, i) => {
      const a = THREE.MathUtils.clamp((k - 0.12 - i * 0.04) / 0.12, 0, 1);
      m.visible = a > 0;
      const rest = m.userData.rest as THREE.Vector3;
      m.position.set(rest.x, rest.y + (1 - a) * (1 - a) * 0.12, rest.z);
    });
    const liqTop = spec.top - (d.recipe.glass === 'martini' || d.recipe.glass === 'coupe' ? 0.006 : 0.01);
    const f = THREE.MathUtils.clamp((k - 0.3) / 0.48, 0, 1);
    const level = spec.floor + (liqTop - spec.floor) * (1 - (1 - f) ** 1.6);
    d.liquid.visible = d.topDisc.visible = f > 0.001;
    const wl = d.group.localToWorld(new THREE.Vector3(0, level, 0));
    d.plane.constant = wl.y;
    const r = innerRadius(d.recipe.glass, level) - 0.0008;
    d.topDisc.position.y = level; d.topDisc.scale.setScalar(Math.max(0.0005, r));
    const fl = (level - spec.floor) / (liqTop - spec.floor);
    const rc = d.recipe;
    const topC = rc.foam && fl > 1 - rc.foam ? new THREE.Color(0xf4efe2) : new THREE.Color(rc.colors[Math.min(rc.colors.length - 1, Math.round(fl * (rc.colors.length - 1)))]);
    const tm = d.topDisc.material as THREE.MeshStandardMaterial;
    tm.color.copy(topC); tm.emissive.copy(topC).multiplyScalar(0.32); tm.emissiveIntensity = 1;
    d.garnish.forEach((o, i) => {
      const a = THREE.MathUtils.clamp((k - 0.78 - i * 0.06) / 0.14, 0, 1);
      o.visible = a > 0;
      const rest = o.userData.rest as THREE.Vector3;
      o.position.set(rest.x, rest.y + (1 - a) * (1 - a) * 0.1, rest.z);
    });
    const nSteps = d.recipe.steps.length;
    const step = k >= 1 ? -1 : Math.min(nSteps - 1, Math.floor(k * nSteps));
    return step;
  };

  return {
    group, clickables, light,
    make(name, cb) {
      const recipe = RECIPES.find((r) => r.name === name);
      if (!recipe) return;
      if (current) { place(current, Infinity); current = null; }
      // Clear the oldest drink if the counter is full; the new one takes the mat's middle.
      if (drinks.length === spots.length) { const old = drinks.shift()!; group.remove(old.group); }
      for (const d of drinks) { d.spot = Math.min(spots.length - 1, d.spot + 1); d.group.position.x = spots[d.spot]; }
      current = makeDrink(recipe, 0);
      drinks.push(current);
      onStep = cb; stepShown = -2;
    },
    state() {
      const k = current ? Math.min(1, (performance.now() / 1000 - current.t0) / DUR) : 1;
      return { making: current?.recipe.name ?? null, step: stepShown, fill: k, drinks: drinks.map((d) => d.recipe.name) };
    },
    tick() {
      if (!current) return;
      const step = place(current, performance.now() / 1000);
      if (step !== stepShown) { stepShown = step; onStep?.(step); }
      if (step === -1) current = null;
    },
  };
}
