import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { woodBox, woodMat } from './woods';
import { canvasTexture } from './textures';
import { currentQuality } from './materials';
import { STOCK, buildBottle, type BottleKey, type BuiltBottle } from './bottles';
import { Drink, RECIPES, fullLine, type Recipe } from './drink';
import { glow, type Decor } from './decor';

export { RECIPES, type Recipe } from './drink';

/**
 * A corner cocktail bar, as 1970s houses had them: an L-shaped counter with a
 * button-tufted vinyl front, a walnut top and a brass foot rail; swivel stools;
 * a back bar with a smoked, gold-veined mirror and glass shelves of bottles; two
 * amber pendants. At the bar you pick a drink and it is made in front of you:
 * the glass is set down, ice goes in, each bottle comes off the shelf and pours,
 * then the garnish, with each step of the recipe shown as it happens. The bottles
 * are period lookalikes with invented names (bottles.ts), never real brands.
 */

export const BAR = { x0: 4.7, x1: 7.45, z: -4.65, depth: 0.55, top: 1.07 };

const V = (x: number, y: number) => new THREE.Vector2(x, y);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

/** A place a drink can stand: on the bar mat, a table, the hearth. */
export interface Spot { pos: THREE.Vector3; drink: Drink | null; label: string }

export interface BarState { making: string | null; step: number; fill: number; drinks: string[]; ready: string | null }

export interface Bar extends Decor {
  group: THREE.Group;
  clickables: THREE.Object3D[];
  /** The three places on the bar mat, the middle one first. */
  spots: Spot[];
  /** Make a drink; onStep is told which step of the recipe is under way (-1 when done). */
  make(name: string, onStep?: (i: number) => void): void;
  state(): BarState;
  /** The newest finished drink on the mat, if there is one. */
  ready(): Drink | null;
  /** True while this drink is still being made. */
  busy(d: Drink): boolean;
  /** Jump the drink being made to a point in its making, 0 to 1, and optionally hold it there (for tests and pictures). */
  seek(k: number, hold?: boolean): void;
  /** Refracting glass on the bottles, for close up (desktop only). */
  closeUp(on: boolean): void;
  bottles: Map<BottleKey, BuiltBottle>;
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

  // Bottles on the two glass shelves and the back bar's top, each in its place.
  const q = currentQuality();
  const shared = {
    brass, black: std({ color: 0x141210, roughness: 0.35, metalness: 0.2 }), red: std({ color: 0x9a1414, roughness: 0.35, metalness: 0.3 }),
    cork: std({ color: 0xb8925a, roughness: 0.9 }), wood: woodMat('walnut', 0.1, 0.1),
  };
  const bottles = new Map<BottleKey, BuiltBottle>();
  const homes = new Map<BottleKey, { pos: THREE.Vector3; ry: number }>();
  const layout: [BottleKey[], number, number, number][] = [
    // keys, shelf height, first x, spacing
    [['gin', 'vodka', 'tequila', 'sweetVermouth', 'dryVermouth', 'bitter'], 1.792, 5.62, 0.4],
    [['tennessee', 'rye', 'rum', 'scotch', 'menthe', 'cacao'], 1.372, 5.62, 0.4],
    [['liquore', 'bourbon', 'tripleSec', 'grenadine', 'bitters'], 0.94, 5.62, 0.5],
  ];
  for (const [keys, y, x0, dx] of layout) keys.forEach((key, i) => {
    const spec = STOCK.find((b) => b.key === key)!;
    const b = buildBottle(spec, { fine: false, labelRes: q.tex === 'hi' ? 1024 : 512 }, shared);
    const ry = (((i * 37) % 9) - 4) * 0.05;
    const pos = new THREE.Vector3(x0 + i * dx, y, y < 1 ? -5.72 : -5.84);
    b.group.position.copy(pos); b.group.rotation.y = ry;
    group.add(b.group); bottles.set(key, b); homes.set(key, { pos, ry });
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
    // The warm bloom round a lit amber shade.
    const halo = glow(0xff9a40, 0.7, 0.22); halo.position.set(x, 2.17, BAR.z); group.add(halo);
  }
  const light = add(new THREE.PointLight(0xffb870, 4.5, 4.2, 1.6), 6.1, 2.05, BAR.z + 0.1);
  for (const o of clickables) actions.push(o);

  // Drinks: up to three on the bar mat; a new one is made in the middle.
  const spots: Spot[] = [6.1, 5.78, 6.42].map((x, i) => ({ pos: new THREE.Vector3(x, BAR.top + 0.006, BAR.z + 0.12), drink: null, label: i ? 'the bar' : 'the bar mat' }));
  let current: { drink: Drink; t0: number; plan: PourPlan[] } | null = null;
  let onStep: ((i: number) => void) | undefined, stepShown = -2;
  let held: number | null = null;
  // A thin stream from the bottle's lip to the glass while it pours.
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0022, 1, 10, 1, true), std({ color: 0xffffff, transparent: true, opacity: 0.8, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.2 }));
  stream.visible = false; stream.raycast = () => {}; group.add(stream);

  // Timeline of a drink (fractions of DUR): glass down by .08, ice by .2, the pours
  // share .2-.8 one after another, the garnish by .95.
  const DUR = reduced ? 0.001 : 9;
  type PourPlan = { pour: Recipe['pours'][number]; t0: number; t1: number; from: number; to: number };
  const planFor = (r: Recipe): PourPlan[] => {
    const plan: PourPlan[] = []; let t = 0.2, f = 0;
    const per = 0.6 / r.pours.length;
    for (const p of r.pours) { plan.push({ pour: p, t0: t, t1: t + per, from: f, to: f + p.share }); t += per; f += p.share; }
    return plan;
  };
  const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const TILT = 2.0;
  const pourAt = new THREE.Vector3();
  const lipW = new THREE.Vector3(), surfW = new THREE.Vector3();

  /** Bottles go back to their places (used when a drink is cut short). */
  const rehome = () => { for (const [key, b] of bottles) { const h = homes.get(key)!; b.group.position.copy(h.pos); b.group.rotation.set(0, h.ry, 0); b.group.children[1].visible = true; } stream.visible = false; };

  const advance = (t: number) => {
    if (!current) return -1;
    const d = current.drink, k = held ?? Math.min(1, (t - current.t0) / DUR);
    // The glass is set down.
    const settle = Math.min(1, k / 0.08);
    d.body.position.y = (1 - settle) ** 2 * 0.08;
    d.build(k);
    // Each pour: the bottle comes off its shelf, tips over the glass, pours, goes back.
    stream.visible = false;
    let poured = 0;
    for (const p of current.plan) {
      const u = (k - p.t0) / (p.t1 - p.t0);
      const share = THREE.MathUtils.clamp((u - 0.3) / 0.45, 0, 1);
      poured = Math.max(poured, p.from + (p.to - p.from) * (u >= 1 ? 1 : share));
      if (!p.pour.bottle || u <= 0 || u >= 1) continue;
      const b = bottles.get(p.pour.bottle)!, home = homes.get(p.pour.bottle)!, h = b.spec.form.h;
      const out = ease(u / 0.3), back = ease((u - 0.75) / 0.25), there = out * (1 - back);
      const tilt = TILT * ease((u - 0.22) / 0.12) * (1 - ease((u - 0.72) / 0.1));
      // Where the base must be for the lip to sit over the glass at this tilt.
      pourAt.set(d.group.position.x - 0.004 + h * Math.sin(tilt), BAR.top + fullLine(d.recipe.glass) + 0.07 - h * Math.cos(tilt), d.group.position.z);
      const lift = Math.sin(Math.PI * there) * 0.12;
      b.group.position.lerpVectors(home.pos, pourAt, there); b.group.position.y += lift;
      b.group.rotation.set(0, home.ry * (1 - there), tilt);
      // The spirit inside would slosh; hide it while the bottle is tipped.
      b.group.children[1].visible = tilt < 0.4;
      if (tilt > TILT * 0.9 && share > 0 && share < 1) {
        b.group.updateWorldMatrix(true, false);
        lipW.copy(b.lip).applyMatrix4(b.group.matrixWorld);
        surfW.set(d.group.position.x, BAR.top + d.level(), d.group.position.z);
        const len = Math.max(0.01, lipW.y - surfW.y);
        stream.position.set((lipW.x + surfW.x) / 2, (lipW.y + surfW.y) / 2, (lipW.z + surfW.z) / 2);
        stream.scale.set(1, len, 1);
        stream.rotation.set(0, 0, Math.atan2(surfW.x - lipW.x, lipW.y - surfW.y));
        (stream.material as THREE.MeshStandardMaterial).color.set(b.spec.liquid);
        (stream.material as THREE.MeshStandardMaterial).emissive.set(b.spec.liquid);
        stream.visible = true;
      }
    }
    d.poured = k >= 1 ? 1 : poured;
    const nSteps = d.recipe.steps.length;
    return k >= 1 ? -1 : Math.min(nSteps - 1, Math.floor(k * nSteps));
  };

  const finish = () => { if (!current) return; held = null; current.t0 = -Infinity; advance(0); current = null; rehome(); };

  return {
    group, clickables, light, spots, bottles,
    make(name, cb) {
      const recipe = RECIPES.find((r) => r.name === name);
      if (!recipe) return;
      finish();
      // The middle of the mat: move what is there aside, and clear the oldest if the mat is full.
      const mid = spots[0];
      if (mid.drink) {
        let free = spots.find((sp) => !sp.drink);
        if (!free) { const old = spots[2].drink!; old.group.removeFromParent(); spots[2].drink = null; free = spots[2]; }
        free.drink = mid.drink; free.drink.group.position.copy(free.pos); mid.drink = null;
      }
      const d = new Drink(recipe);
      d.group.position.copy(mid.pos); group.add(d.group);
      mid.drink = d;
      current = { drink: d, t0: performance.now() / 1000, plan: planFor(recipe) };
      onStep = cb; stepShown = -2;
    },
    state() {
      const k = current ? Math.min(1, (performance.now() / 1000 - current.t0) / DUR) : 1;
      const r = this.ready();
      return { making: current?.drink.recipe.name ?? null, step: stepShown, fill: k, drinks: spots.filter((sp) => sp.drink).map((sp) => sp.drink!.recipe.name), ready: r?.recipe.name ?? null };
    },
    ready() {
      const d = spots[0].drink ?? spots.find((sp) => sp.drink)?.drink ?? null;
      return d && d !== current?.drink ? d : null;
    },
    busy(d) { return current?.drink === d; },
    seek(k, hold = false) { if (current) { current.t0 = performance.now() / 1000 - k * DUR; held = hold ? k : null; } },
    closeUp(on) {
      if (!q.physical) return;
      for (const b of bottles.values()) {
        const m = b.glass;
        if ((m.transmission > 0) === on) continue;
        m.transmission = on ? 1 : 0; m.transparent = !on; m.opacity = on ? 1 : 0.34; m.depthWrite = on; m.roughness = on ? 0.02 : 0.04;
        m.needsUpdate = true;
      }
    },
    tick() {
      if (current) {
        const step = advance(performance.now() / 1000);
        // Done: clear the making first, so whoever is told sees the drink as ready.
        if (step === -1) { current = null; rehome(); }
        if (step !== stepShown) { stepShown = step; onStep?.(step); }
      }
      for (const sp of spots) sp.drink?.update();
    },
  };
}
