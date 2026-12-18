import * as THREE from 'three';
import { canvasTexture, rng } from './textures';
import { woodBox } from './woods';

/**
 * Cigars and what goes with them: the cigar itself (a robusto, 5 x 50: 127 mm long,
 * 19.8 mm across), the smoke it gives off, a cedar-lined humidor, a guillotine
 * cutter, a brass flip-top lighter and ashtrays. The models are plain; the
 * ritual is in smoking.ts.
 */

export const CIGAR_LEN = 0.127;
export const CIGAR_R = 0.0099;
/** How much of the cigar can burn before it is smoked down (metres). */
export const BURN_MAX = 0.075;

/** What the cigar has been through, shared by every copy of it on screen. */
export interface CigarState { cut: boolean; lit: boolean; burnt: number; ash: number; heat: number }
export const freshCigar = (): CigarState => ({ cut: false, lit: false, burnt: 0, ash: 0, heat: 0 });

// ---------- textures ----------

let wrapperTex: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
/** A Colorado wrapper leaf: oily brown with fine veins running diagonally round the cigar. */
function wrapper(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (wrapperTex) return wrapperTex;
  const r = rng(404);
  const veins: [number, number, number][] = Array.from({ length: 26 }, () => [r() * 256, r() * 1024, 0.5 + r() * 1.4]);
  const draw = (bump: boolean) => (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = bump ? '#808080' : '#5e3a1f'; g.fillRect(0, 0, w, h);
    const rr = rng(405);
    // Mottling: the leaf is never one colour.
    for (let i = 0; i < 900; i++) {
      const x = rr() * w, y = rr() * h, s = 6 + rr() * 22, v = rr();
      g.fillStyle = bump ? `rgba(128,128,128,0)` : v < 0.5 ? `rgba(40,22,10,${0.06 + rr() * 0.1})` : `rgba(150,96,52,${0.05 + rr() * 0.08})`;
      g.beginPath(); g.ellipse(x, y, s, s * 0.5, 0.6, 0, Math.PI * 2); g.fill();
    }
    // The wrapper's spiral seam and veins.
    g.lineCap = 'round';
    for (const [x0, y0, wd] of veins) {
      g.strokeStyle = bump ? 'rgba(200,200,200,.8)' : 'rgba(120,76,40,.55)'; g.lineWidth = wd * 2;
      g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0 + 60, y0 + 60, x0 + 90, y0 + 150, x0 + 150, y0 + 240); g.stroke();
    }
    g.strokeStyle = bump ? 'rgba(60,60,60,.9)' : 'rgba(30,16,8,.5)'; g.lineWidth = 2;
    for (let y = -256; y < h + 256; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 256); g.stroke(); }
  };
  const map = canvasTexture(256, 1024, draw(false));
  const bump = canvasTexture(256, 1024, draw(true), false);
  wrapperTex = { map, bump };
  return wrapperTex;
}

let bandTex: THREE.CanvasTexture | null = null;
/** A red and gold paper band with an embossed crest. */
function band(): THREE.CanvasTexture {
  bandTex ??= canvasTexture(512, 64, (g, w, h) => {
    g.fillStyle = '#8a1414'; g.fillRect(0, 0, w, h);
    const gold = g.createLinearGradient(0, 0, 0, h); gold.addColorStop(0, '#f3d27a'); gold.addColorStop(0.5, '#c8962e'); gold.addColorStop(1, '#f0cc70');
    g.fillStyle = gold; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7);
    g.fillStyle = '#f6e7c0';
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.arc(x + 8, 14, 2, 0, Math.PI * 2); g.arc(x + 8, h - 14, 2, 0, Math.PI * 2); g.fill(); }
    // The crest, on the side that faces out.
    g.fillStyle = gold; g.beginPath(); g.ellipse(w * 0.25, h / 2, 26, 20, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a1414'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CP', w * 0.25, h / 2 + 1);
    g.fillStyle = '#f3d27a'; g.font = 'bold 15px Georgia, serif'; g.fillText('HABANA · 1970', w * 0.62, h / 2 + 1);
  });
  return bandTex;
}

let tobaccoTex: THREE.CanvasTexture | null = null;
/** The open end of the cigar: folded filler leaf, dark and fibrous. */
function tobacco(): THREE.CanvasTexture {
  tobaccoTex ??= canvasTexture(128, 128, (g, w, h) => {
    const r = rng(77);
    g.fillStyle = '#3a2412'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      g.strokeStyle = `rgba(${110 + r() * 60},${70 + r() * 40},${30 + r() * 20},.5)`; g.lineWidth = 1 + r() * 2;
      const a = r() * Math.PI * 2, x = w / 2 + Math.cos(a) * r() * 60, y = h / 2 + Math.sin(a) * r() * 60;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 1.5) * 10, y + Math.sin(a + 1.5) * 10); g.stroke();
    }
  });
  return tobaccoTex;
}

let ashTex: THREE.CanvasTexture | null = null;
/** Cigar ash: pale grey with darker rings where each draw burned. */
function ash(): THREE.CanvasTexture {
  ashTex ??= canvasTexture(128, 256, (g, w, h) => {
    const r = rng(88);
    g.fillStyle = '#b7b2aa'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6 + r() * 10) { g.fillStyle = `rgba(70,66,60,${0.15 + r() * 0.25})`; g.fillRect(0, y, w, 1 + r() * 2); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${200 + r() * 55},${200 + r() * 50},${195 + r() * 45},.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  return ashTex;
}

let softTex: THREE.CanvasTexture | null = null;
/** A soft round puff, for smoke and glows. */
export function puffTexture(): THREE.CanvasTexture {
  softTex ??= canvasTexture(128, 128, (g, w, h) => {
    const r = rng(12);
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // Wisps inside the puff, so it is not a flat disc.
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 6 + r() * 20, 3 + r() * 8, r() * 3, 0, Math.PI * 2); g.fill(); }
  });
  return softTex;
}

// ---------- the cigar ----------

const V2 = (x: number, y: number) => new THREE.Vector2(x, y);

/**
 * One cigar on screen. Its axis is local +y: the head (the end you smoke from)
 * at y = 0, the foot (the end you light) at y = CIGAR_LEN. update() shows the
 * state: the cap snipped off, the foot glowing, the ash growing as it burns down.
 */
export class CigarModel {
  readonly group = new THREE.Group();
  /** Where the smoke comes off: the burning end, in the group's space. */
  readonly ember = new THREE.Object3D();
  private body: THREE.Mesh;
  private cap: THREE.Mesh;
  private cutFace: THREE.Mesh;
  private foot: THREE.Mesh;
  private ring: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private ashMesh: THREE.Mesh;
  private glow: THREE.Sprite;

  constructor() {
    const { map, bump } = wrapper();
    const leaf = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.62, metalness: 0, color: 0xffffff });
    const L = CIGAR_LEN, R = CIGAR_R;
    // The body, from just past the cap to the foot, a whisker narrower at the head.
    this.body = new THREE.Mesh(new THREE.LatheGeometry([V2(R * 0.97, 0.006), V2(R, 0.03), V2(R, L)], 32, 0, Math.PI * 2), leaf);
    // Lathe UVs run 0..1 round and along: set the wrapper to wrap round once and run its length.
    this.group.add(this.body);
    // The cap: a rounded end of wrapper leaf.
    this.cap = new THREE.Mesh(new THREE.LatheGeometry([V2(0.0005, 0), V2(R * 0.55, 0.0012), V2(R * 0.85, 0.0035), V2(R * 0.97, 0.0065)], 32), leaf);
    this.group.add(this.cap);
    // Once cut: a flat face of filler where the cap was.
    this.cutFace = new THREE.Mesh(new THREE.CircleGeometry(R * 0.96, 32), new THREE.MeshStandardMaterial({ map: tobacco(), roughness: 0.9 }));
    this.cutFace.rotation.x = Math.PI / 2; this.cutFace.position.y = 0.0062; this.cutFace.visible = false;
    this.group.add(this.cutFace);
    // The band, a little way down from the head.
    const b = band(); b.wrapS = THREE.RepeatWrapping;
    const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.0004, R + 0.0004, 0.019, 32, 1, true), new THREE.MeshStandardMaterial({ map: b, roughness: 0.45, metalness: 0.15 }));
    bandMesh.position.y = 0.024; this.group.add(bandMesh);
    // The foot: open filler before it is lit, a glowing coal after.
    this.foot = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 32), new THREE.MeshStandardMaterial({ map: tobacco(), roughness: 0.9, emissive: 0xff5a10, emissiveIntensity: 0 }));
    this.foot.rotation.x = -Math.PI / 2; this.group.add(this.foot);
    // The burning ring just behind the ash, and the ash itself.
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.002, R * 1.002, 0.004, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a0a04, emissive: 0xff4a0a, emissiveIntensity: 0, roughness: 1 }));
    this.group.add(this.ring);
    this.ashMesh = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.93, R * 0.99, 1, 32), new THREE.MeshStandardMaterial({ map: ash(), roughness: 1, color: 0xd8d2c8 }));
    this.group.add(this.ashMesh);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: 0xff6a1a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
    this.glow.scale.setScalar(0.05); this.glow.raycast = () => {};
    this.group.add(this.glow, this.ember);
    for (const m of [this.body, this.cap, this.cutFace, bandMesh, this.foot, this.ring, this.ashMesh]) m.userData.noShadow = true;
  }

  update(s: CigarState): void {
    const L = CIGAR_LEN, end = L - s.burnt;
    this.cap.visible = !s.cut; this.cutFace.visible = s.cut;
    this.body.scale.y = end / L;
    const lit = s.lit;
    this.foot.position.y = end;
    (this.foot.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 0.6 + 2.4 * s.heat : 0;
    (this.foot.material as THREE.MeshStandardMaterial).color.setHex(lit ? 0x2a1a10 : 0xffffff);
    this.ring.visible = lit; this.ring.position.y = end - 0.001;
    this.ring.material.emissiveIntensity = 0.5 + 2.5 * s.heat;
    const a = lit ? Math.max(0.0015, s.ash) : 0;
    this.ashMesh.visible = a > 0; this.ashMesh.scale.y = a; this.ashMesh.position.y = end + a / 2;
    // With a long ash the coal shows only round its edge; the glow sits at the burn line.
    this.foot.visible = !lit || a < 0.003;
    this.glow.visible = lit; this.glow.position.y = end + 0.002;
    this.glow.material.opacity = lit ? 0.18 + 0.7 * s.heat : 0;
    this.glow.scale.setScalar(0.035 + 0.04 * s.heat);
    this.ember.position.y = end + a;
  }
}

// ---------- smoke ----------

const SMOKE_VERT = `
attribute float aSize; attribute float aAlpha; attribute float aSpin;
varying float vAlpha; varying float vSpin;
uniform float uScale;
void main() {
  vAlpha = aAlpha; vSpin = aSpin;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const SMOKE_FRAG = `
uniform sampler2D uMap; uniform vec3 uColor;
varying float vAlpha; varying float vSpin;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vSpin), s = sin(vSpin);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  float a = texture2D(uMap, p).a * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
}`;

interface Particle { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; grow: number; alpha: number; spin: number; spinRate: number }

/**
 * Smoke as one draw call: a pool of soft points that rise, curl, spread and thin
 * out. emit() releases a thread of smoke from a point; burst() a mouthful.
 */
export class Smoke {
  readonly points: THREE.Points;
  private parts: Particle[] = [];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array; private size: Float32Array; private alpha: Float32Array; private spin: Float32Array;
  private r = rng(97);
  private t = 0;

  /** max: pool size; scale: point size in pixels for a puff 1 m wide at 1 m. */
  constructor(private max = 90, scale = 900, color = 0xc9ccd2) {
    this.pos = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.spin = new Float32Array(max);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo.setAttribute('aSpin', new THREE.BufferAttribute(this.spin, 1));
    this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: puffTexture() }, uColor: { value: new THREE.Color(color) }, uScale: { value: scale } },
      vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false,
    }));
    this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 5;
    this.geo.setDrawRange(0, 0);
  }

  /** Pixel scale follows the drawing resolution. */
  setScale(s: number): void { (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = s; }

  get active(): number { return this.parts.length; }

  /** A thread of smoke rising from a point (in this object's parent space). */
  emit(at: THREE.Vector3, strength = 1): void {
    if (this.parts.length >= this.max) return;
    const r = this.r;
    this.parts.push({ p: at.clone(), v: new THREE.Vector3((r() - 0.5) * 0.01, 0.05 + r() * 0.03, (r() - 0.5) * 0.01), age: 0, life: 2.6 + r() * 1.6,
      size: 0.012, grow: 0.05 + r() * 0.03, alpha: 0.32 * strength, spin: r() * 6, spinRate: (r() - 0.5) * 0.6 });
  }

  /** A mouthful let out at a point, heading one way and spreading. */
  burst(at: THREE.Vector3, dir: THREE.Vector3, n = 22): void {
    const r = this.r;
    for (let i = 0; i < n && this.parts.length < this.max; i++) {
      const v = dir.clone().multiplyScalar(0.25 + r() * 0.35).add(new THREE.Vector3((r() - 0.5) * 0.14, 0.03 + r() * 0.08, (r() - 0.5) * 0.14));
      this.parts.push({ p: at.clone().addScaledVector(v, r() * 0.1), v, age: -i * 0.03, life: 2.2 + r() * 1.4, size: 0.04 + r() * 0.03, grow: 0.16 + r() * 0.12, alpha: 0.22 + r() * 0.12, spin: r() * 6, spinRate: (r() - 0.5) * 0.8 });
    }
  }

  tick(dt: number): void {
    this.t += dt;
    let n = 0;
    const keep: Particle[] = [];
    for (const q of this.parts) {
      q.age += dt;
      if (q.age >= q.life) continue;
      keep.push(q);
      if (q.age < 0) continue;
      // Warm smoke rises and slows; a lazy curl sways it side to side.
      q.v.multiplyScalar(Math.exp(-dt * 0.9));
      q.v.y += dt * 0.025;
      const curl = Math.sin(this.t * 1.3 + q.spin * 2 + q.age * 2.2) * 0.012;
      q.p.addScaledVector(q.v, dt); q.p.x += curl * dt; q.p.z += Math.cos(this.t * 1.1 + q.spin) * 0.008 * dt;
      q.size += q.grow * dt; q.spin += q.spinRate * dt;
      const k = q.age / q.life;
      this.pos[n * 3] = q.p.x; this.pos[n * 3 + 1] = q.p.y; this.pos[n * 3 + 2] = q.p.z;
      this.size[n] = q.size;
      this.alpha[n] = q.alpha * Math.min(1, q.age * 4) * (1 - k) * (1 - k);
      this.spin[n] = q.spin;
      n++;
    }
    this.parts = keep;
    this.geo.setDrawRange(0, n);
    for (const a of ['position', 'aSize', 'aAlpha', 'aSpin']) (this.geo.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ---------- the humidor, cutter, lighter and ashtrays ----------

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const brass = () => std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.28 });
const steel = () => std({ color: 0xd4d6da, metalness: 0.95, roughness: 0.22 });

export interface Humidor { group: THREE.Group; lid: THREE.Group; cigars: CigarModel[]; clickables: THREE.Object3D[] }

/** A mahogany humidor lined in Spanish cedar, with a brass hygrometer, holding five robustos. */
export function buildHumidor(): Humidor {
  const W = 0.24, H = 0.075, D = 0.17, T = 0.008;
  const group = new THREE.Group(); group.name = 'humidor';
  const clickables: THREE.Object3D[] = [];
  const cedar = std({ color: 0xc08a5a, roughness: 0.8 });
  const add = (m: THREE.Object3D, x: number, y: number, z: number, p: THREE.Object3D = group) => { m.position.set(x, y, z); p.add(m); return m; };
  // The box: a floor and four walls, mahogany outside, cedar inside.
  add(woodBox('mahogany', W, T, D), 0, T / 2, 0);
  for (const [w, d, x, z] of [[W, T, 0, D / 2 - T / 2], [W, T, 0, -D / 2 + T / 2], [T, D, W / 2 - T / 2, 0], [T, D, -W / 2 + T / 2, 0]] as const) {
    clickables.push(add(woodBox('mahogany', w, H, d), x, H / 2, z));
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 2 * T, 0.002, D - 2 * T), cedar), 0, T + 0.001, 0);
  // The lid, hinged along the back edge.
  const lid = add(new THREE.Group(), 0, H, -D / 2) as THREE.Group;
  const top = add(woodBox('mahogany', W + 0.006, 0.014, D + 0.006), 0, 0.007, D / 2, lid);
  clickables.push(top);
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.002, D - 0.02), cedar), 0, -0.001, D / 2, lid);
  // A brass inlay line and a round hygrometer set in the lid.
  const b = brass();
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.0015, 0.003), b), 0, 0.0145, D / 2 - D * 0.32, lid);
  const dial = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f2e8d0'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2a1a10'; g.lineWidth = 2;
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.8 + i * 0.14); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 44, h / 2 + Math.sin(a) * 44); g.lineTo(w / 2 + Math.cos(a) * 54, h / 2 + Math.sin(a) * 54); g.stroke(); }
    g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(Math.PI * 1.75) * 46, h / 2 + Math.sin(Math.PI * 1.75) * 46); g.stroke();
    g.fillStyle = '#2a1a10'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center'; g.fillText('70%', w / 2, h / 2 + 28);
  });
  const face = add(new THREE.Mesh(new THREE.CircleGeometry(0.017, 32), std({ map: dial, roughness: 0.4 })), 0, 0.0146, D / 2 + 0.02, lid);
  face.rotation.x = -Math.PI / 2;
  const bezel = add(new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0018, 8, 32), b), 0, 0.0146, D / 2 + 0.02, lid);
  bezel.rotation.x = Math.PI / 2;
  // A brass clasp at the front.
  clickables.push(add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.003), b), 0, -0.004, D + 0.004, lid));
  // Five robustos side by side, lying left to right.
  const cigars: CigarModel[] = [];
  for (let i = 0; i < 5; i++) {
    const c = new CigarModel();
    c.group.rotation.z = -Math.PI / 2; // head to the left
    c.group.position.set(-CIGAR_LEN / 2, T + 0.002 + CIGAR_R, -D / 2 + T + 0.018 + i * 0.0275);
    c.update(freshCigar());
    group.add(c.group); cigars.push(c);
    c.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) clickables.push(o); });
  }
  return { group, lid, cigars, clickables };
}

export interface Cutter { group: THREE.Group; blades: [THREE.Mesh, THREE.Mesh]; snip(k: number): void }

/** A double-bladed guillotine cutter: a steel body with two finger holes and a 20 mm hole for the cigar. */
export function buildCutter(): Cutter {
  const group = new THREE.Group(); group.name = 'cutter';
  const s = steel();
  const ring = (x: number, r: number) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0032, 10, 28), s); m.position.x = x; return m; };
  // Two blades, each a flat plate with a finger loop, sliding across each other.
  const blade = (sign: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.022, -0.014); sh.lineTo(0.022, -0.014); sh.lineTo(0.022, 0.014); sh.lineTo(-0.022, 0.014); sh.lineTo(-0.022, -0.014);
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.0105, 0, Math.PI * 2, true); sh.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0018, bevelEnabled: false }), s);
    m.position.z = sign * 0.0012;
    m.add(ring(sign * 0.034, 0.0105));
    return m;
  };
  const a = blade(1), b = blade(-1);
  group.add(a, b);
  return {
    group, blades: [a, b],
    /** 0: open; 1: closed through the cigar. */
    snip(k) { a.position.x = k * 0.0105; b.position.x = -k * 0.0105; },
  };
}

export interface Lighter { group: THREE.Group; lid: THREE.Group; flame: THREE.Sprite; set(open: number, flame: number): void }

/** A brass flip-top lighter: the lid swings back, the wheel strikes, a soft yellow flame. */
export function buildLighter(): Lighter {
  const group = new THREE.Group(); group.name = 'lighter';
  const W = 0.038, H = 0.04, D = 0.013, LID = 0.017;
  const b = brass();
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), b); body.position.y = H / 2; group.add(body);
  // The chimney and wheel, seen when the lid is open.
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.011), steel()); chim.position.set(-0.006, H + 0.007, 0); group.add(chim);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 16), steel()); wheel.rotation.x = Math.PI / 2; wheel.position.set(0.008, H + 0.008, 0); group.add(wheel);
  // The lid, hinged on the right.
  const lid = new THREE.Group(); lid.position.set(W / 2, H, 0); group.add(lid);
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, LID, D + 0.0005), b); top.position.set(-W / 2, LID / 2, 0); lid.add(top);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
  flame.scale.set(0.016, 0.034, 1); flame.position.set(-0.006, H + 0.03, 0); flame.raycast = () => {}; group.add(flame);
  return {
    group, lid, flame,
    set(open, f) {
      lid.rotation.z = -open * 2.0;
      flame.visible = f > 0.01; flame.material.opacity = f;
      flame.scale.set(0.016 * (0.8 + 0.2 * f), 0.034 * f, 1);
    },
  };
}

let flameTex: THREE.CanvasTexture | null = null;
function flameTexture(): THREE.CanvasTexture {
  flameTex ??= canvasTexture(64, 128, (g, w, h) => {
    g.filter = 'blur(2px)';
    const gr = g.createRadialGradient(w / 2, h * 0.8, 1, w / 2, h * 0.6, h * 0.55);
    gr.addColorStop(0, 'rgba(140,170,255,1)'); gr.addColorStop(0.12, 'rgba(255,250,220,1)'); gr.addColorStop(0.5, 'rgba(255,190,80,.85)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, 6); g.bezierCurveTo(w * 0.85, h * 0.45, w * 0.8, h * 0.85, w / 2, h - 6); g.bezierCurveTo(w * 0.2, h * 0.85, w * 0.15, h * 0.45, w / 2, 6); g.fill();
  });
  return flameTex;
}

export interface Ashtray {
  group: THREE.Group;
  /** The front rest: the notch in the rim (room space), and the way in towards the bowl, level. */
  rest: { pos: THREE.Vector3; inward: THREE.Vector3 };
}

function restOf(tray: THREE.Object3D, R: number, H: number): Ashtray['rest'] {
  tray.updateWorldMatrix(true, false);
  const pos = tray.localToWorld(new THREE.Vector3(0, H, R * 0.87));
  const inward = tray.localToWorld(new THREE.Vector3(0, H, 0)).sub(pos).setY(0).normalize();
  return { pos, inward };
}

/**
 * A heavy smoked-glass ashtray, round, with three cigar rests cut in its rim.
 * Put at a point on a surface (its base on y), turned by yaw.
 */
export function tableAshtray(scene: THREE.Object3D, x: number, y: number, z: number, yaw: number, tint = 0x6a3a1a): Ashtray {
  const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = yaw; scene.add(group);
  const R = 0.085, H = 0.032;
  const glass = std({ color: tint, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.78, envMapIntensity: 1.6 });
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(R * 0.9, 0), V2(R, 0.006), V2(R, H), V2(R * 0.74, H), V2(R * 0.62, 0.012), V2(0.001, 0.012)], 48), glass);
  group.add(bowl);
  // The rests: three notches in the rim (dark grooves standing in for the cut).
  for (let i = 0; i < 3; i++) {
    const n = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, R * 0.3), std({ color: 0x1a0c06, roughness: 0.3 }));
    const a = (i / 3) * Math.PI * 2;
    n.position.set(Math.sin(a) * R * 0.87, H - 0.003, Math.cos(a) * R * 0.87); n.rotation.y = a; group.add(n);
  }
  // A little old ash in the bottom.
  const old = new THREE.Mesh(new THREE.CircleGeometry(R * 0.4, 20), std({ color: 0x8a857c, roughness: 1 }));
  old.rotation.x = -Math.PI / 2; old.position.y = 0.0125; group.add(old);
  // A cigar rests in the front notch, its lit end over the bowl.
  return { group, rest: restOf(group, R, H) };
}

/**
 * A 1960s smoking stand: a weighted chrome base, a slim column and a smoked-glass
 * bowl at sitting height, set beside a chair.
 */
export function standAshtray(scene: THREE.Object3D, x: number, z: number, yaw: number, y = 0): Ashtray {
  const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = yaw; scene.add(group);
  const chrome = std({ color: 0xdcdcdc, metalness: 1, roughness: 0.16 });
  const base = new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(0.16, 0), V2(0.165, 0.012), V2(0.12, 0.035), V2(0.02, 0.05), V2(0.001, 0.05)], 48), chrome);
  group.add(base);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.5, 16), chrome); col.position.y = 0.29; group.add(col);
  const cup = new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(0.05, 0), V2(0.11, 0.025), V2(0.115, 0.03), V2(0.001, 0.03)], 40), chrome); cup.position.y = 0.535; group.add(cup);
  const tray = tableAshtray(group, 0, 0.565, 0, 0, 0x4a3a30);
  return { group, rest: restOf(tray.group, 0.085, 0.032) };
}
