import * as THREE from 'three';
import { canvasTexture, rng } from './textures';
import { woodBox } from './woods';
import type { Decor } from './decor';

/**
 * Cigars: a humidor, a guillotine cutter and a table lighter in the smoking
 * cabinet, ashtrays to rest a lit cigar in (a chrome smoking stand at the fireside
 * chair's left hand, a thick amber glass tray on the pit's coffee table), and the
 * cigar itself: wrapper, band, a cap that the cutter takes off, a foot that glows
 * when you draw on it, ash that grows as it burns and drops when you rest it.
 * The smoke is a pool of soft sprites, shared by everything that smokes.
 */

/** A robusto, five inches by a 50 ring, in metres. */
export const CIGAR = { L: 0.127, R: 0.0099 } as const;

/**
 * How a cigar burns, kept apart from the meshes so it can be tested: each puff
 * takes a few millimetres, it smoulders slowly between puffs, ash builds on the
 * foot and drops once it is long (or when tapped on an ashtray), and it is spent
 * at the band.
 */
export class CigarBurn {
  static readonly PUFF = 0.0042;
  static readonly IDLE = 0.00002; // metres a second, left alone
  static readonly SPENT = 0.082; // burnt down to about an inch and a half from the head
  static readonly ASH_DROP = 0.026;
  cut = false;
  lit = false;
  burnt = 0;
  ash = 0;
  puffs = 0;
  get spent(): boolean { return this.burnt >= CigarBurn.SPENT; }
  /** How much is left to smoke, 1 down to 0. */
  get left(): number { return Math.max(0, 1 - this.burnt / CigarBurn.SPENT); }
  /** A draw: the foot burns faster, the ash grows, and a long ash falls. Returns true if ash dropped. */
  puff(): boolean {
    if (!this.lit || this.spent) return false;
    this.puffs++;
    return this.burn(CigarBurn.PUFF);
  }
  /** Smoulder for dt seconds. */
  idle(dt: number): boolean { return this.lit && !this.spent ? this.burn(CigarBurn.IDLE * dt) : false; }
  /** Rolled against the ashtray's edge: the ash comes away, a little stays on the foot. */
  tap(): void { this.ash = Math.min(this.ash, 0.003); }
  private burn(m: number): boolean {
    const b = Math.min(CigarBurn.SPENT, this.burnt + m);
    this.ash += b - this.burnt; this.burnt = b;
    if (this.ash > CigarBurn.ASH_DROP) { this.ash = 0.004; return true; }
    return false;
  }
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
/** A cylinder along +x from 0 to 1. */
const alongX = (r0: number, r1: number, seg = 28) => new THREE.CylinderGeometry(r1, r0, 1, seg, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0);
const disc = (r: number, seg = 28) => new THREE.CircleGeometry(r, seg).rotateY(Math.PI / 2); // faces +x

let shared: { wrapper: THREE.Texture; band: THREE.Texture; ash: THREE.Texture; ember: THREE.Texture; filler: THREE.Texture; glow: THREE.Texture; puff: THREE.Texture } | null = null;
function textures() {
  if (shared) return shared;
  const r = rng(41);
  shared = {
    // A Colorado wrapper: mottled brown, fine veins along the leaf, a faint spiral seam.
    wrapper: canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = '#6b3f24'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) { const v = r(); g.fillStyle = `rgba(${v > 0.5 ? '140,86,48' : '58,32,18'},${0.12 + r() * 0.18})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 14, 2 + r() * 6, r() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(40,22,10,.35)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 20 * (r() - 0.5), h * 0.3, x + 20 * (r() - 0.5), h * 0.6, x + 10 * (r() - 0.5), h); g.stroke(); }
      g.strokeStyle = 'rgba(30,16,8,.5)'; g.lineWidth = 1.6;
      g.beginPath(); for (let y = 0; y <= h; y += 4) g.lineTo((y * 0.9) % w, y); g.stroke();
    }),
    // An invented band: oxblood and gold, a crest and "FOSO" ("the pit").
    band: canvasTexture(512, 64, (g, w, h) => {
      g.fillStyle = '#7a1414'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8b25a'; g.fillRect(0, 4, w, 5); g.fillRect(0, h - 9, w, 5);
      g.fillStyle = '#f0d488'; g.beginPath(); g.ellipse(w * 0.5, h / 2, 46, 22, 0, 0, 7); g.fill();
      g.fillStyle = '#7a1414'; g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOSO', w * 0.5, h / 2 + 1);
      g.fillStyle = '#f0d488'; g.font = 'bold 15px Georgia, serif'; g.fillText('HECHO A MANO', w * 0.2, h / 2 + 1); g.fillText('HECHO A MANO', w * 0.8, h / 2 + 1);
    }),
    // Ash: pale grey, ringed where each puff burned, darker flecks.
    ash: canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#b8b4ae'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 5 + r() * 5) { g.fillStyle = `rgba(70,66,62,${0.2 + r() * 0.3})`; g.fillRect(0, y, w, 1 + r() * 2); }
      for (let i = 0; i < 500; i++) { const v = 90 + r() * 140; g.fillStyle = `rgba(${v},${v},${v - 6},.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
    }),
    ember: canvasTexture(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.5, '#ff6a1a'); gr.addColorStop(0.85, '#a81e08'); gr.addColorStop(1, '#3a0a04');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(40,10,4,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill(); }
    }),
    filler: canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#7a4a26'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const v = r(); g.strokeStyle = `rgba(${v > 0.5 ? '150,100,56' : '50,28,12'},.6)`; g.lineWidth = 1 + r() * 2; g.beginPath(); const a = r() * 7, x = r() * w, y = r() * h; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 4, x + Math.cos(a + 0.6) * 20, y + Math.sin(a + 0.6) * 12); g.stroke(); }
    }),
    glow: canvasTexture(64, 64, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,170,80,1)'); gr.addColorStop(0.3, 'rgba(255,90,20,.45)'); gr.addColorStop(1, 'rgba(255,60,10,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }),
    // A puff of smoke: overlapping soft blobs, brighter at the heart.
    puff: canvasTexture(128, 128, (g, w, h) => {
      for (let i = 0; i < 14; i++) {
        const a = r() * 7, d = r() * 26, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, s = 18 + r() * 26;
        const gr = g.createRadialGradient(x, y, 0, x, y, s);
        gr.addColorStop(0, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
    }),
  };
  shared.wrapper.wrapS = shared.wrapper.wrapT = THREE.RepeatWrapping;
  shared.band.wrapS = THREE.RepeatWrapping;
  return shared;
}

/**
 * One cigar, head at the origin, lying along +x to the foot. It shortens as it
 * burns: the wrapper is scaled, the foot, ember and ash move with it.
 */
export class Cigar {
  readonly group = new THREE.Group();
  readonly burn = new CigarBurn();
  /** How hot the foot is: 0 cold, about 0.3 smouldering, 1 drawing hard. */
  heat = 0;
  private body: THREE.Mesh; private cap: THREE.Mesh; private cutFace: THREE.Mesh; private foot: THREE.Mesh;
  private ember: THREE.Mesh; private emberMat: THREE.MeshStandardMaterial; private ashBody: THREE.Mesh; private ashEnd: THREE.Mesh;
  private glow: THREE.Sprite; private ashMat: THREE.MeshStandardMaterial;
  /** What a tap on the cigar hits (the whole length, a little fattened). */
  readonly hitBox: THREE.Mesh;

  constructor(readonly id: number) {
    const t = textures(), { L, R } = CIGAR;
    this.group.name = 'cigar';
    const wrapper = std({ map: t.wrapper, roughness: 0.62, color: 0xffffff });
    this.body = new THREE.Mesh(alongX(R, R), [wrapper]);
    // The head: a rounded cap, tapering in to the very end.
    const capGeo = new THREE.LatheGeometry([V2(R, 0), V2(R * 0.96, 0.004), V2(R * 0.78, 0.0075), V2(R * 0.42, 0.0095), V2(0.0005, 0.0101)], 24).rotateZ(Math.PI / 2);
    this.cap = new THREE.Mesh(capGeo, wrapper);
    // Once cut: a clean face of filler leaf, a few millimetres back.
    this.cutFace = new THREE.Mesh(disc(R * 0.99).rotateY(Math.PI), std({ map: t.filler, roughness: 0.9 }));
    this.cutFace.position.x = 0.0025; this.cutFace.visible = false;
    const band = new THREE.Mesh(alongX(R * 1.035, R * 1.035, 32), std({ map: t.band, roughness: 0.35, metalness: 0.15 }));
    band.scale.x = 0.019; band.position.x = 0.017;
    this.foot = new THREE.Mesh(disc(R * 0.995), std({ map: t.filler, roughness: 0.9 }));
    this.emberMat = std({ map: t.ember, emissiveMap: t.ember, emissive: 0xff5a14, emissiveIntensity: 0, color: 0x2a1a12, roughness: 1 });
    this.ember = new THREE.Mesh(alongX(R * 1.0, R * 0.985, 24), this.emberMat);
    this.ember.scale.x = 0.003;
    const ashMat = this.ashMat = std({ map: t.ash, roughness: 1, color: 0xd8d4ce });
    this.ashBody = new THREE.Mesh(alongX(R * 0.985, R * 0.93, 24), ashMat);
    this.ashEnd = new THREE.Mesh(disc(R * 0.93), ashMat);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false }));
    this.glow.scale.setScalar(0.05);
    // A closed box, so a tap along the cigar's length (seen end on) still lands on it.
    this.hitBox = new THREE.Mesh(new THREE.BoxGeometry(1, R * 4.4, R * 4.4).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitBox.scale.x = L;
    this.hitBox.userData.cigar = id;
    for (const m of [this.body, this.cap, this.cutFace, band, this.foot, this.ember, this.ashBody, this.ashEnd]) { m.castShadow = true; this.group.add(m); }
    this.group.add(this.glow, this.hitBox);
    this.update();
  }

  /** Where the foot is now (cigar space): the burning end, before any ash. */
  get footX(): number { return CIGAR.L - this.burn.burnt; }
  /** The very tip, ash and all (cigar space). */
  tip(out = new THREE.Vector3()): THREE.Vector3 { return out.set(this.footX + this.burn.ash + 0.002, 0, 0); }

  /** Bring the meshes into line with the burn and the heat. */
  update(): void {
    const b = this.burn, fx = this.footX;
    this.cap.visible = !b.cut; this.cutFace.visible = b.cut;
    this.body.scale.x = fx; this.body.position.x = 0;
    this.foot.position.x = fx; this.foot.visible = !b.lit && b.burnt === 0;
    this.ember.visible = b.lit || b.burnt > 0;
    this.ember.position.x = fx - 0.0015;
    const ash = Math.max(b.ash, b.lit || b.burnt > 0 ? 0.0012 : 0);
    this.ashBody.visible = this.ashEnd.visible = ash > 0;
    // A fresh light glows across the whole foot; once ash builds, only the ring shows.
    this.ashEnd.material = ash < 0.004 && b.lit ? this.emberMat : this.ashMat;
    this.ashBody.position.x = fx + 0.0015; this.ashBody.scale.x = ash;
    this.ashEnd.position.x = fx + 0.0015 + ash;
    const h = b.lit ? this.heat : 0;
    this.emberMat.emissiveIntensity = 0.15 + h * 5;
    this.emberMat.color.setRGB(0.16 + h * 0.4, 0.1, 0.07);
    (this.glow.material as THREE.SpriteMaterial).opacity = b.lit ? 0.12 + h * 0.75 : 0;
    this.glow.position.set(fx + 0.002, 0, 0);
    this.glow.scale.setScalar(0.028 + h * 0.03);
    this.hitBox.scale.x = fx + ash;
  }
}

/** Soft smoke from anything that burns: a fixed pool of sprites, oldest reused first. */
export class Smoke {
  readonly group = new THREE.Group();
  private parts: { s: THREE.Sprite; m: THREE.SpriteMaterial; v: THREE.Vector3; age: number; life: number; s0: number; s1: number; a: number; spin: number; seed: number }[] = [];
  private next = 0;
  constructor(n: number, tint = 0xcfcac2) {
    const t = textures();
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: t.puff, color: tint, transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 3; s.raycast = () => {};
      this.group.add(s);
      this.parts.push({ s, m, v: new THREE.Vector3(), age: 0, life: 1, s0: 0, s1: 0, a: 0, spin: 0, seed: i * 1.37 });
    }
  }
  emit(at: THREE.Vector3, v: THREE.Vector3, size0: number, size1: number, life: number, alpha: number): void {
    const p = this.parts[this.next]; this.next = (this.next + 1) % this.parts.length;
    p.s.position.copy(at); p.v.copy(v); p.age = 0; p.life = life; p.s0 = size0; p.s1 = size1; p.a = alpha;
    p.spin = (Math.random() - 0.5) * 0.8; p.m.rotation = Math.random() * 6.28; p.s.visible = true;
  }
  get alive(): number { return this.parts.filter((p) => p.s.visible).length; }
  tick(dt: number): void {
    for (const p of this.parts) {
      if (!p.s.visible) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) { p.s.visible = false; continue; }
      // Rising, slowing, wandering as it goes: a lazy curl rather than a straight column.
      p.v.multiplyScalar(Math.max(0, 1 - dt * 0.9));
      p.v.y += dt * 0.012;
      p.v.x += Math.sin(p.age * 2.1 + p.seed) * dt * 0.02;
      p.v.z += Math.cos(p.age * 1.7 + p.seed) * dt * 0.02;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * Math.sqrt(k));
      p.m.rotation += p.spin * dt;
      p.m.opacity = p.a * Math.min(1, k * 6) * (1 - k) * (1 - k);
    }
  }
}

/** Something that holds a cigar: the notch on its rim, and which way the cigar lies in it. */
export interface Rest { notch: THREE.Vector3; inward: THREE.Vector3; cigar: Cigar | null; label: string; tray: THREE.Object3D }

export interface Humidor {
  group: THREE.Group;
  readonly open: boolean;
  toggle(open?: boolean): void;
  /** The cigars lying in it (null where one has been taken). */
  readonly slots: (Cigar | null)[];
  take(i: number): Cigar | null;
  /** A fresh cigar where one is missing. */
  restock(): void;
}

export interface Smoking extends Decor {
  clickables: THREE.Object3D[];
  humidor: Humidor;
  cutter: THREE.Group;
  lighter: THREE.Group;
  rests: Rest[];
  /** Lay a cigar in a rest, lit end over the bowl. */
  rest(c: Cigar, r: Rest): void;
  /** Take a cigar out of its rest. */
  lift(r: Rest): Cigar | null;
  smoke: Smoke;
}

let cigarIds = 0;

/** The cutter: a black double guillotine with a round mouth and two steel blades. */
export function makeCutter(): THREE.Group {
  const g = new THREE.Group(); g.name = 'cutter';
  const shape = new THREE.Shape();
  const w = 0.078, h = 0.038, rr = 0.016;
  shape.moveTo(-w / 2 + rr, -h / 2); shape.lineTo(w / 2 - rr, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr);
  shape.lineTo(w / 2, h / 2 - rr); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2); shape.lineTo(-w / 2 + rr, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr); shape.lineTo(-w / 2, -h / 2 + rr); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.0125, 0, Math.PI * 2, true); shape.holes.push(hole);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 24 }), std({ color: 0x141414, roughness: 0.35, metalness: 0.4 }));
  body.position.z = -0.003; g.add(body);
  // The blades' bright edges, just visible round the mouth.
  const steel = std({ color: 0xd8d8d8, metalness: 1, roughness: 0.18 });
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.0016, 0.0042), steel); b.position.set(s * 0.016, 0, 0); b.name = `blade${s}`; g.add(b); }
  return g;
}

/** A 1970s table lighter: a heavy brass urn with a chimney and a thumb wheel, and its flame. */
export function makeLighter(): THREE.Group {
  const g = new THREE.Group(); g.name = 'lighter';
  const brass = std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.25 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(0.026, 0), V2(0.03, 0.006), V2(0.026, 0.02), V2(0.022, 0.05), V2(0.019, 0.056), V2(0.001, 0.056)], 32), brass));
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.012, 16, 1, true), std({ color: 0xbfbfbf, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }));
  chimney.position.y = 0.062; g.add(chimney);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12), std({ color: 0x777777, metalness: 1, roughness: 0.5 }));
  wheel.rotation.z = Math.PI / 2; wheel.position.set(0, 0.062, -0.012); g.add(wheel);
  // The flame: a soft yellow tongue with a blue root, drawn additively, off until lit.
  const flameTex = canvasTexture(64, 128, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.6, h * 0.55);
    gr.addColorStop(0, 'rgba(120,160,255,.9)'); gr.addColorStop(0.18, 'rgba(255,240,190,1)'); gr.addColorStop(0.5, 'rgba(255,170,60,.7)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(w / 2, 0); c.quadraticCurveTo(w, h * 0.7, w / 2, h); c.quadraticCurveTo(0, h * 0.7, w / 2, 0); c.fill();
  });
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  flame.center.set(0.5, 0.05); flame.scale.set(0.016, 0.04, 1); flame.position.y = 0.066; flame.visible = false; flame.name = 'flame';
  g.add(flame);
  return g;
}

/**
 * The humidor and its tools on the cabinet's cupboard top (in the cabinet's own
 * space), and the two ashtrays. `fireside` maps the chair's local space to the room.
 */
export function buildSmoking(scene: THREE.Scene, cabinet: THREE.Group, split: number, fireside: (x: number, y: number, z: number) => THREE.Vector3, reduced: boolean): Smoking {
  const clickables: THREE.Object3D[] = [];
  const t = textures();
  // Taps are tested against meshes, not groups: tag every mesh of a thing.
  const tag = (o: THREE.Object3D, action: object) => { o.traverse((m) => { m.userData.action = action; if ((m as THREE.Mesh).isMesh) clickables.push(m); }); return o; };

  // Humidor: a mahogany box lined in Spanish cedar, five cigars in a row, a brass hygrometer on the lid.
  const HW = 0.24, HD = 0.17, HH = 0.056, wall = 0.009;
  const humidorG = new THREE.Group(); humidorG.name = 'humidor';
  humidorG.position.set(0.135, split, 0.03); cabinet.add(humidorG);
  const cedar = std({ color: 0xc08a5a, roughness: 0.8, emissive: 0x2a1406 }); // lit a little by the cabinet's strip light
  const floor = woodBox('mahogany', HW, 0.008, HD); floor.position.y = 0.004; humidorG.add(floor);
  for (const [w, d, x, z] of [[HW, wall, 0, -HD / 2 + wall / 2], [HW, wall, 0, HD / 2 - wall / 2], [wall, HD, -HW / 2 + wall / 2, 0], [wall, HD, HW / 2 - wall / 2, 0]] as const) {
    const side = woodBox('mahogany', w, HH, d); side.position.set(x, HH / 2, z); humidorG.add(side);
  }
  // A raised cedar tray inside, so the cigars lie level with the rim and show from across the room.
  const BED = HH - CIGAR.R * 2 + 0.001;
  const lining = new THREE.Mesh(new THREE.BoxGeometry(HW - wall * 2 - 0.001, BED - 0.008, HD - wall * 2 - 0.001), cedar); lining.position.y = 0.008 + (BED - 0.008) / 2; humidorG.add(lining);
  // The lid, hinged along the back edge.
  const hinge = new THREE.Group(); hinge.position.set(0, HH, -HD / 2); humidorG.add(hinge);
  const lid = woodBox('mahogany', HW + 0.004, 0.016, HD + 0.004); lid.position.set(0, 0.008, HD / 2); hinge.add(lid);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(HW - 0.02, HD - 0.02).rotateX(Math.PI / 2), cedar); under.position.set(0, -0.0005, HD / 2); hinge.add(under);
  const brass = std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.28 });
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 28), [brass, std({ map: canvasTexture(64, 64, (g, w, h) => { g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill(); g.strokeStyle = '#2a1a0a'; g.lineWidth = 2; for (let k = 0; k < 11; k++) { const a = Math.PI * (0.8 + k * 0.14); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 22, h / 2 + Math.sin(a) * 22); g.lineTo(w / 2 + Math.cos(a) * 27, h / 2 + Math.sin(a) * 27); g.stroke(); } g.lineWidth = 2.5; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + 18, h / 2 - 14); g.stroke(); }), roughness: 0.3 }), brass]);
  gauge.position.set(0, 0.018, HD / 2 + 0.02); hinge.add(gauge);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.003), brass); clasp.position.set(0, HH - 0.004, HD / 2 + 0.0015); humidorG.add(clasp);
  tag(humidorG, { cigar: 'box' });
  const slots: (Cigar | null)[] = [];
  const slotAt = (i: number) => new THREE.Vector3(-CIGAR.L / 2 + (i % 2) * 0.008, BED + CIGAR.R, -0.044 + i * 0.022);
  const lay = (i: number) => {
    const c = new Cigar(++cigarIds);
    c.group.position.copy(slotAt(i)); c.group.rotation.set(0, 0, 0);
    humidorG.add(c.group);
    c.group.traverse((m) => { m.userData.action = { cigar: 'take', i }; });
    clickables.push(c.hitBox);
    slots[i] = c;
  };
  for (let i = 0; i < 5; i++) lay(i);
  let open = false, lidA = 0;
  const humidor: Humidor = {
    group: humidorG,
    get open() { return open; },
    toggle(v) { open = v ?? !open; },
    slots,
    take(i) {
      const c = slots[i]; if (!c) return null;
      slots[i] = null; c.group.removeFromParent();
      const k = clickables.indexOf(c.hitBox); if (k >= 0) clickables.splice(k, 1);
      c.group.traverse((m) => { delete m.userData.action; });
      return c;
    },
    restock() { const i = slots.indexOf(null); if (i >= 0) lay(i); },
  };

  // The cutter lying flat, and the lighter standing beside it, in front of the tobacco jar.
  const cutter = makeCutter(); cutter.rotation.x = -Math.PI / 2; cutter.rotation.z = 0.5;
  cutter.position.set(0.4, split + 0.0045, 0.12); cabinet.add(cutter); tag(cutter, { cigar: 'cutter' });
  const lighter = makeLighter(); lighter.position.set(0.33, split, 0.1); cabinet.add(lighter); tag(lighter, { cigar: 'lighter' });
  // A generous invisible target round each so a tap does not need to be exact.
  for (const [o, s] of [[cutter, 0.07], [lighter, 0.075]] as const) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ visible: false }));
    box.userData.action = (o as THREE.Object3D).userData.action; box.position.copy((o as THREE.Object3D).position); box.position.y += 0.03;
    cabinet.add(box); clickables.push(box);
  }

  // Ashtrays. Amber glass, thick and heavy, with notches in the rim.
  const amber = new THREE.MeshPhysicalMaterial({ color: 0xc8701a, roughness: 0.08, metalness: 0, transmission: 0, transparent: true, opacity: 0.82, clearcoat: 1, clearcoatRoughness: 0.1 });
  const ashBed = std({ color: 0x8e8a84, roughness: 1, map: t.ash });
  const tray = (r: number, h: number) => {
    const g = new THREE.Group();
    // A heavy round dish: thick walls, a shallow well.
    const prof = [V2(0.001, 0), V2(r * 0.92, 0), V2(r, h * 0.2), V2(r, h), V2(r * 0.72, h), V2(r * 0.66, h * 0.45), V2(0.001, h * 0.42)];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), amber));
    const bed = new THREE.Mesh(new THREE.CircleGeometry(r * 0.64, 32).rotateX(-Math.PI / 2), ashBed); bed.position.y = h * 0.44; g.add(bed);
    return g;
  };
  const rests: Rest[] = [];
  const addRest = (g: THREE.Group, notchLocal: THREE.Vector3, label: string) => {
    g.updateMatrixWorld(true);
    const notch = g.localToWorld(notchLocal.clone());
    const centre = g.localToWorld(new THREE.Vector3(0, notchLocal.y, 0));
    const inward = centre.sub(notch).setY(0).normalize();
    const r: Rest = { notch, inward, cigar: null, label, tray: g };
    tag(g, { cigar: 'tray', i: rests.length });
    rests.push(r);
  };

  // Fireside: a chrome smoking stand at the chair's left hand (the sitter's left is
  // the chair's +x), the tray on a slim column over a weighted base.
  const stand = new THREE.Group(); stand.name = 'smoking-stand';
  const chrome = std({ color: 0xe8e8e8, metalness: 1, roughness: 0.12 });
  stand.add(new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0.0), V2(0.15, 0), V2(0.15, 0.012), V2(0.11, 0.03), V2(0.02, 0.04), V2(0.001, 0.04)], 48), chrome));
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.52, 20), chrome); col.position.y = 0.3; stand.add(col);
  const cup = new THREE.Mesh(new THREE.LatheGeometry([V2(0.011, 0), V2(0.05, 0.02), V2(0.07, 0.03), V2(0.001, 0.03)], 32), chrome); cup.position.y = 0.55; stand.add(cup);
  const top = tray(0.085, 0.034); top.position.y = 0.58; stand.add(top);
  const at = fireside(0.48, 0.03, 0.92); // forward of the left arm, beside the ottoman, so it is in view from the seat
  // The notch a quarter turn from the chair, so a resting cigar lies across the seated view, not end on.
  stand.position.copy(at); stand.rotation.y = Math.atan2(fireside(0, 0, 0).x - at.x, fireside(0, 0, 0).z - at.z) + Math.PI / 2;
  scene.add(stand);
  addRest(top, new THREE.Vector3(0, 0.034, 0.075), 'the smoking stand');

  // The pit: on the coffee table's glass, in view from the seat.
  const pitTray = tray(0.08, 0.032); pitTray.position.set(-0.35, -0.33, 0.2); pitTray.rotation.y = 0.33; scene.add(pitTray); // the cigar lies across the view from the seat
  addRest(pitTray, new THREE.Vector3(0, 0.032, 0.072), 'the coffee table ashtray');
  for (const g of [stand, pitTray]) g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  // Smoke for cigars that are resting, in the room.
  const smoke = new Smoke(60); scene.add(smoke.group);
  const tmp = new THREE.Vector3(), up = new THREE.Vector3();
  let emitT = 0;

  const rest = (c: Cigar, r: Rest) => {
    r.cigar = c; c.burn.tap(); c.heat = 0.25;
    // Lying in the notch, a little over half its length on the bowl side, tipped down to the foot.
    const len = c.footX;
    c.group.position.copy(r.notch).addScaledVector(r.inward, -len * 0.45); c.group.position.y += CIGAR.R * 0.6;
    c.group.rotation.set(0, Math.atan2(-r.inward.z, r.inward.x), -0.06);
    scene.add(c.group);
    c.group.traverse((m) => { m.userData.action = { cigar: 'rest', i: rests.indexOf(r) }; });
    clickables.push(c.hitBox);
    c.update();
  };
  const lift = (r: Rest) => {
    const c = r.cigar; if (!c) return null;
    r.cigar = null; c.group.removeFromParent();
    const k = clickables.indexOf(c.hitBox); if (k >= 0) clickables.splice(k, 1);
    c.group.traverse((m) => { delete m.userData.action; });
    return c;
  };

  return {
    clickables, humidor, cutter, lighter, rests, rest, lift, smoke,
    tick(_t, dt) {
      lidA += ((open ? 1.75 : 0) - lidA) * (reduced ? 1 : Math.min(1, dt * 5));
      hinge.rotation.x = -lidA;
      emitT += dt;
      const emit = emitT > 0.16; if (emit) emitT = 0;
      for (const r of rests) {
        const c = r.cigar; if (!c) continue;
        c.burn.idle(dt);
        c.heat += (0.22 + Math.sin(performance.now() / 700 + c.id) * 0.04 - c.heat) * Math.min(1, dt * 2);
        c.update();
        // A thin blue-grey ribbon from the foot while it is lit.
        if (emit && c.burn.lit && !reduced) {
          c.group.localToWorld(c.tip(tmp));
          smoke.emit(tmp, up.set((Math.random() - 0.5) * 0.01, 0.07 + Math.random() * 0.02, (Math.random() - 0.5) * 0.01), 0.012, 0.13, 4.2, 0.32);
        }
      }
      smoke.tick(dt);
    },
  };
}
