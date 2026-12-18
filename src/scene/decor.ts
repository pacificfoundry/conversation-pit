import * as THREE from 'three';
import { woodBox, woodMat } from './woods';
import { currentQuality, shadow, surface } from './materials';

/**
 * Furnishings, drawn from how real pits were done: the Miller House pit
 * (Girard, 1957: stone-edged, piled with cushions), TWA's red sunken lounge,
 * and 1970s staples: dark wood paneling, wall-to-wall shag carried down into
 * the pit, mustard, avocado and rust, a stone fireplace, an arc lamp over the
 * seating, and a lava lamp. Surfaces come from baked texture sets (materials.ts).
 */

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

export const PALETTE = { rust: 0xb5541f, mustard: 0xc99a2e, avocado: 0x6b7a2a, cognac: 0x6b3a1c, walnut: 0x4a2a14, cream: 0xe9dcc2 };

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Decor { tick(t: number, dt: number): void }
/** The fire also needs a tap to start its footage on phones that hold back video. */
export interface Fire extends Decor { unlock(): void; readonly footage: boolean }

let glowTex: THREE.Texture | undefined;
/** A soft halo around a light source (a cheap stand-in for lens bloom). */
export function glow(color: THREE.ColorRepresentation, size: number, opacity = 0.5): THREE.Sprite {
  glowTex ??= canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,.45)');
    gr.addColorStop(0.5, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sp.scale.setScalar(size);
  sp.raycast = () => {};
  return sp;
}

/** Stone coping around the pit's edge, after the Miller House. */
export function stoneRim(scene: THREE.Scene, r: number): void {
  const R = r + 0.18;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.06, 128, 1, true), surface('ledgestone', Math.PI * 2 * R, 0.06, { side: THREE.DoubleSide }));
  ring.position.y = 0.03; scene.add(ring);
  // RingGeometry's UVs span its full diameter.
  const top = new THREE.Mesh(new THREE.RingGeometry(r, R, 128, 2), surface('ledgestone', 2 * R, 2 * R, { roughness: 0.8 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.061; scene.add(top);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 128, 1, true), surface('ledgestone', Math.PI * 2 * r, 0.06, { side: THREE.BackSide }));
  lip.position.y = 0.03; scene.add(lip);
}

/** Smoked-glass coffee table on a walnut drum, in the pit's center. */
export function coffeeTable(scene: THREE.Scene, floorY: number): void {
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.36, 40), woodMat('walnut', 2.8, 0.36));
  drum.position.set(0, floorY + 0.18, 0); scene.add(drum);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.02, 64), std({ color: 0x2a1a10, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.3 }));
  glass.position.set(0, floorY + 0.37, 0); scene.add(glass);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam({ color: PALETTE.mustard, side: THREE.DoubleSide }));
  bowl.position.set(0.3, floorY + 0.52, -0.1); scene.add(bowl);
}

/** Exposed ceiling beams. */
export function beams(scene: THREE.Scene): void {
  const geo = new THREE.BoxGeometry(16, 0.2, 0.24);
  const mat = woodMat('walnut', 16, 0.24, 0x8a7060);
  for (let z = -4.8; z <= 4.8; z += 2.4) { const b = new THREE.Mesh(geo, mat); b.position.set(0, 3.1, z); scene.add(b); }
}

/** Walnut credenza under the record wall, with floor speakers either side. */
export function hifiFurniture(scene: THREE.Scene): void {
  // Solid walnut with the grain running the length; three teak doors; the top overhangs.
  const cred = woodBox('walnut', 3.0, 0.44, 0.5); cred.position.set(0, 0.37, -5.68); scene.add(cred);
  const top = woodBox('walnut', 3.1, 0.03, 0.56); top.position.set(0, 0.605, -5.68); scene.add(top);
  for (const x of [-1.0, 0, 1.0]) { const d = woodBox('teak', 0.96, 0.36, 0.01); d.position.set(x, 0.37, -5.425); scene.add(d); }
  for (const x of [-0.52, 0.52]) { const pull = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.12, 0.012), std({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 })); pull.position.set(x, 0.4, -5.415); scene.add(pull); }
  for (const x of [-1.4, 1.4]) for (const z of [-5.88, -5.48]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.15, 8), lam({ color: 0x2a170a }));
    leg.position.set(x, 0.075, z); scene.add(leg);
  }
  const grille = canvasTex(128, 256, (g) => {
    g.fillStyle = '#5a4030'; g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 3) { g.fillStyle = y % 6 ? '#4c3626' : '#66493a'; g.fillRect(0, y, 128, 1); }
  });
  for (const x of [-2.05, 2.05]) {
    const w = woodMat('walnut', 0.5, 1.0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.34), [w, w, w, w, lam({ map: grille }), w]);
    box.position.set(x, 0.5, -5.72); scene.add(box);
  }
}

/** Stone fireplace on the right wall with a live fire and a sunburst mirror. */
export function fireplace(scene: THREE.Scene): Fire {
  const g = new THREE.Group(); g.position.set(7.68, 0, 0.6); g.rotation.y = -Math.PI / 2; scene.add(g);
  // Slump block, the adobe-look concrete block of 1970s desert-modern houses, laid
  // in running bond with raked joints. The chimney breast is built round the firebox
  // opening (1.2 x 0.8 m), its courses running on unbroken from piece to piece.
  const stonePiece = (x0: number, x1: number, y0: number, y1: number) => {
    const w = x1 - x0, h = y1 - y0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.6), surface('slumpblock', w, h, { offset: [(x0 + 1.3) / 1.22, y0 / 1.22] }));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); g.add(m);
  };
  stonePiece(-1.3, -0.6, 0, 3.2); stonePiece(0.6, 1.3, 0, 3.2); stonePiece(-0.6, 0.6, 1.1, 3.2); stonePiece(-0.6, 0.6, 0, 0.3);
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 0.6), surface('slumpblock', 3.0, 0.3, { offset: [0, 0] })); hearth.position.set(0, 0.15, 0.55); g.add(hearth);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.05, 0.66), surface('slumpblock', 3.06, 0.66, { roughness: 0.8 })); slab.position.set(0, 0.325, 0.55); g.add(slab);
  // The firebox: sooty brick-dark inside, open to the room.
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.5), std({ color: 0x1a120d, roughness: 0.95, side: THREE.BackSide }));
  box.position.set(0, 0.7, 0.06); g.add(box);
  // Three split logs on a bed of embers.
  const bark = woodMat('walnut', 0.6, 0.4, 0x3a2c22);
  for (const [x, z, ry, rz, len] of [[-0.12, 0.12, 0.35, 0, 0.62], [0.14, 0.14, -0.3, 0, 0.58], [0.0, 0.02, 0.05, 0.12, 0.66]] as const) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, len, 12), bark);
    log.rotation.set(0, ry, Math.PI / 2 + rz); log.position.set(x, 0.37 + (z < 0.1 ? 0.09 : 0), z); g.add(log);
  }
  const embers = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.32), new THREE.MeshBasicMaterial({ color: 0xff4a08, toneMapped: false }));
  embers.rotation.x = -Math.PI / 2; embers.position.set(0, 0.305, 0.08); g.add(embers);
  // Flames: billboards that rise, thin and fade on their own cycles, so the fire licks.
  const flameTex = canvasTex(64, 128, (c) => {
    c.filter = 'blur(3px)';
    const grad = c.createRadialGradient(32, 100, 2, 32, 86, 60);
    grad.addColorStop(0, 'rgba(255,245,200,1)'); grad.addColorStop(0.25, 'rgba(255,170,60,.95)'); grad.addColorStop(0.6, 'rgba(230,80,15,.5)'); grad.addColorStop(1, 'rgba(120,20,0,0)');
    c.fillStyle = grad;
    c.beginPath(); c.moveTo(32, 6); c.bezierCurveTo(52, 50, 58, 92, 32, 120); c.bezierCurveTo(6, 92, 12, 50, 32, 6); c.fill();
  });
  const flames = Array.from({ length: 11 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    sp.raycast = () => {};
    g.add(sp);
    return { sp, x: -0.28 + (i / 10) * 0.56 + ((i * 37) % 7) * 0.008, z: 0.04 + ((i * 13) % 5) * 0.03, w: 0.16 + ((i * 7) % 4) * 0.03, h: 0.32 + ((i * 11) % 5) * 0.06, rate: 0.9 + ((i * 17) % 7) * 0.12, phase: i * 0.37 };
  });
  const fire = new THREE.PointLight(0xff8a3a, 6, 7, 1.6); fire.position.set(0, 0.8, 0.9); g.add(fire);
  if (currentQuality().extraShadows) shadow(fire, 512, 0.1, 4);
  const halo = glow(0xff7a2a, 1.6, 0.35); halo.position.set(0, 0.7, 0.45); g.add(halo);
  const inner = new THREE.PointLight(0xff7a2a, 1.6, 1.3, 1.6); inner.position.set(0, 0.55, 0.12); g.add(inner);
  // Real fire: licensed footage of burning logs, looped, laid in the firebox with
  // additive blending so its black drops away and only the flames show. Until it
  // plays (or if it cannot), the animated flames above stand in.
  const video = document.createElement('video');
  video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('playsinline', ''); video.crossOrigin = 'anonymous';
  video.src = new URL('media/fire.mp4', document.baseURI).href;
  const footageTex = new THREE.VideoTexture(video); footageTex.colorSpace = THREE.SRGBColorSpace;
  // The plane is larger than the opening: the stone hides its edges, and the flames'
  // tips run up out of sight into the flue, as in a real firebox.
  const footage = new THREE.Mesh(new THREE.PlaneGeometry(1.57, 1.0), new THREE.MeshBasicMaterial({ map: footageTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  footage.position.set(0, 0.79, -0.02); footage.visible = false; footage.raycast = () => {}; footage.renderOrder = 2;
  g.add(footage);
  let live = false;
  video.addEventListener('playing', () => { live = true; footage.visible = true; for (const f of flames) f.sp.visible = false; });
  video.addEventListener('error', () => { live = false; footage.visible = false; for (const f of flames) f.sp.visible = true; });
  const tryPlay = () => { if (video.paused && !video.error) video.play().catch(() => {}); };
  tryPlay();
  // The room's firelight follows the footage: sample its brightness a few times a second.
  const probe = document.createElement('canvas'); probe.width = 8; probe.height = 6;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  let level = 1, mean = 0, probeAt = 0;
  const sample = (t: number) => {
    if (!pctx || t - probeAt < 0.08 || video.readyState < 2) return;
    probeAt = t;
    try {
      pctx.drawImage(video, 0, 0, 8, 6);
      const d = pctx.getImageData(0, 0, 8, 6).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.5 + d[i + 1] * 0.4 + d[i + 2] * 0.1;
      const lum = sum / (d.length / 4) / 255;
      mean = mean ? mean * 0.995 + lum * 0.005 : lum;
      level = THREE.MathUtils.clamp(lum / Math.max(0.02, mean), 0.6, 1.5);
    } catch { /* a cross-origin source would refuse to be read; keep the last level */ }
  };
  // Sunburst mirror.
  const sun = new THREE.Group(); sun.position.set(0, 2.25, 0.32); g.add(sun);
  const brass = std({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 });
  for (let i = 0; i < 24; i++) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.02, i % 2 ? 0.34 : 0.46, 0.01), brass);
    const a = (i / 24) * Math.PI * 2; const len = i % 2 ? 0.34 : 0.46;
    ray.position.set(Math.sin(a) * (0.2 + len / 2), Math.cos(a) * (0.2 + len / 2), 0); ray.rotation.z = -a; sun.add(ray);
  }
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), std({ color: 0xe8e0d0, metalness: 1, roughness: 0.14 })); mirror.position.z = 0.006; sun.add(mirror);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.015, 8, 40), brass); sun.add(frame);
  return {
    get footage() { return live; },
    unlock: tryPlay,
    tick(t) {
      if (live) {
        sample(t);
        const lv = level;
        fire.intensity += (5.2 * lv - fire.intensity) * 0.35;
        inner.intensity = 1.5 * lv;
        halo.material.opacity = 0.28 + 0.06 * lv;
        return;
      }
      for (const f of flames) {
        const c = (t * f.rate + f.phase) % 1; // 0: born at the logs, 1: gone
        f.sp.position.set(f.x + 0.02 * Math.sin(t * 5 + f.phase * 9), 0.46 + c * 0.22, f.z);
        f.sp.scale.set(f.w * (1 - 0.5 * c), f.h * (0.7 + 0.5 * Math.sin(Math.PI * c)), 1);
        f.sp.material.opacity = Math.sin(Math.PI * Math.min(1, c * 1.3)) * 0.85;
      }
      fire.intensity = 5 + Math.sin(t * 11) * 0.6 + Math.sin(t * 17.3) * 0.4;
      inner.intensity = 1.5 + Math.sin(t * 13.7) * 0.3;
      halo.material.opacity = 0.3 + 0.05 * Math.sin(t * 9.1);
    },
  };
}

/** An arc floor lamp reaching over the pit. */
export function arcLamp(scene: THREE.Scene): void {
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.22), lam({ color: 0xe7e1d6 }));
  base.position.set(-3.9, 0.15, -2.9); scene.add(base);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.9, 0.3, -2.9), new THREE.Vector3(-3.75, 2.0, -2.75), new THREE.Vector3(-3.1, 2.95, -2.2),
    new THREE.Vector3(-2.0, 2.95, -1.3), new THREE.Vector3(-1.35, 2.5, -0.8),
  ]);
  const steel = std({ color: 0xcfcfcf, metalness: 0.9, roughness: 0.25 });
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.018, 8), steel));
  const shade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xd8d8d8, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }));
  shade.position.set(-1.3, 2.32, -0.76); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false }));
  bulb.rotation.x = Math.PI / 2; bulb.position.set(-1.3, 2.33, -0.76); scene.add(bulb);
  const light = new THREE.SpotLight(0xffd59a, 16, 0, 1.15, 0.75, 1.4); light.position.set(-1.3, 2.28, -0.76); light.target.position.set(-1.1, -0.7, -0.5); scene.add(light, light.target);
  if (currentQuality().extraShadows) shadow(light, 1024, 0.1, 6);
  const halo = glow(0xffd9a0, 0.9, 0.45); halo.position.set(-1.3, 2.25, -0.76); scene.add(halo);
}

/** A potted plant and a hanging macramé planter. */
export function plants(scene: THREE.Scene): void {
  const leaf = lam({ color: 0x3f5a22 });
  const leafLight = lam({ color: 0x56702c });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 24), lam({ color: 0xb5541f }));
  pot.position.set(-7.2, 0.25, -5.2); scene.add(pot);
  for (let i = 0; i < 14; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), i % 2 ? leaf : leafLight);
    const a = i * 2.4, h = 0.6 + (i % 5) * 0.22;
    l.scale.set(0.5, 0.12, 1); l.position.set(-7.2 + Math.cos(a) * 0.25, h, -5.2 + Math.sin(a) * 0.25);
    l.rotation.set(0.6, a, 0.3); scene.add(l);
  }
  const hx = 6.6, hz = 4.6;
  const cord = lam({ color: 0xe9dcc2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.2, 4), cord);
    c.position.set(hx + Math.cos(a) * 0.08, 2.55, hz + Math.sin(a) * 0.08); c.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); scene.add(c);
  }
  const hpot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam({ color: 0xe9dcc2, side: THREE.DoubleSide }));
  hpot.position.set(hx, 2.0, hz); scene.add(hpot);
  for (let i = 0; i < 9; i++) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.5 + (i % 3) * 0.25, 5), leaf);
    const a = i * 0.7; v.position.set(hx + Math.cos(a) * 0.14, 1.75 - (i % 3) * 0.1, hz + Math.sin(a) * 0.14); scene.add(v);
  }
}

/**
 * The front door and its entry, after the Japanese genkan: a defined place to
 * arrive. A cased teak door with three horizontal reveals and brass hardware; a
 * walnut threshold and a sisal mat; a low floating teak bench beside it with a
 * glazed bowl for keys, one branch in a shallow black dish, and slippers beneath;
 * above the bench a single hanging scroll with a brushed ink circle. One of each,
 * with space left around them.
 */
export function entry(scene: THREE.Scene): void {
  const Z = 6, brass = std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.28 });
  const trim = woodMat('walnut', 2.2, 0.1, 0x6a5040);
  const g = new THREE.Group(); g.name = 'entry'; scene.add(g);
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); g.add(o); return o; };
  // Door leaf (1.0 x 2.1 m) in a walnut casing, proud of the boards.
  put(woodBox('teak', 1.0, 2.1, 0.05, 0xd06030), 0, 1.05, Z - 0.03);
  for (const x of [-0.545, 0.545]) put(new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.18, 0.04), trim), x, 1.09, Z - 0.035);
  put(new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.04), trim), 0, 2.185, Z - 0.035);
  // Three horizontal reveals across the leaf, the house's low lines carried onto the door.
  const groove = std({ color: 0x2a1006, roughness: 0.8 });
  for (const y of [0.62, 1.22, 1.82]) put(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.012, 0.004), groove), 0, y, Z - 0.056);
  // Brass knob on a round rose, and a deadbolt thumb-turn above it.
  const knobX = -0.4;
  const rose = put(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 28), brass), knobX, 0.96, Z - 0.06); rose.rotation.x = Math.PI / 2;
  const neck = put(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.045, 16), brass), knobX, 0.96, Z - 0.085); neck.rotation.x = Math.PI / 2;
  const knob = put(new THREE.Mesh(new THREE.SphereGeometry(0.029, 24, 16), brass), knobX, 0.96, Z - 0.118); knob.scale.z = 0.75;
  const bolt = put(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 24), brass), knobX, 1.16, Z - 0.06); bolt.rotation.x = Math.PI / 2;
  put(new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.034, 0.014), brass), knobX, 1.16, Z - 0.07);
  // Threshold and a sisal mat with a dark border.
  put(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.018, 0.12), woodMat('walnut', 1.1, 0.12)), 0, 0.009, Z - 0.08);
  const sisal = canvasTex(256, 160, (c) => {
    c.fillStyle = '#3a2a1a'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = '#b39b72'; c.fillRect(10, 10, 236, 140);
    for (let y = 10; y < 150; y += 4) for (let x = 10; x < 246; x += 6) { c.fillStyle = (x / 6 + y / 4) % 2 ? 'rgba(120,96,60,.45)' : 'rgba(210,190,150,.35)'; c.fillRect(x, y, 5, 3); }
  });
  const mat = put(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.7), [lam({ color: 0x3a2a1a }), lam({ color: 0x3a2a1a }), std({ map: sisal, roughness: 1 }), lam({ color: 0x3a2a1a }), lam({ color: 0x3a2a1a }), lam({ color: 0x3a2a1a })]), 0, 0.006, Z - 0.55);
  mat.receiveShadow = true;

  // A low floating teak bench (genkan bench) beside the door, on two dark plinths.
  const BX = 1.75, BZ = Z - 0.25;
  put(woodBox('teak', 1.3, 0.05, 0.36), BX, 0.42, BZ);
  put(woodBox('teak', 1.3, 0.025, 0.34), BX, 0.12, BZ); // a slatted shelf for shoes
  const plinth = std({ color: 0x15100c, roughness: 0.7 });
  for (const dx of [-0.5, 0.5]) put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.395, 0.3), plinth), BX + dx, 0.1975, BZ);
  // A glazed tenmoku bowl for keys.
  const glaze = std({ color: 0x3a1c0c, roughness: 0.18, metalness: 0.05 });
  const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
  put(new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(0.035, 0), V2(0.07, 0.03), V2(0.085, 0.06), V2(0.08, 0.062), V2(0.065, 0.032), V2(0.03, 0.008), V2(0.001, 0.008)], 40), glaze), BX - 0.35, 0.445, BZ + 0.02);
  // Ikebana: one curved branch with a few blossoms, standing in a shallow black dish (suiban).
  const dish = std({ color: 0x0e0d0c, roughness: 0.25 });
  put(new THREE.Mesh(new THREE.LatheGeometry([V2(0.001, 0), V2(0.12, 0), V2(0.13, 0.035), V2(0.12, 0.035), V2(0.11, 0.008), V2(0.001, 0.008)], 40), dish), BX + 0.3, 0.445, BZ);
  const branchPts = [[0, 0, 0], [0.01, 0.12, 0.01], [0.05, 0.28, -0.02], [0.14, 0.42, 0.0], [0.26, 0.5, 0.03], [0.34, 0.52, 0.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const bark = std({ color: 0x2a1c12, roughness: 0.9 });
  put(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(branchPts), 40, 0.006, 6), bark), BX + 0.28, 0.455, BZ);
  const petal = lam({ color: 0xf2d6d8 }), bud = lam({ color: 0xc8506a });
  const blooms: [number, number, number, boolean][] = [[0.05, 0.27, -0.02, true], [0.12, 0.4, 0.0, true], [0.2, 0.47, 0.02, false], [0.3, 0.515, 0.045, true], [0.015, 0.16, 0.012, false]];
  for (const [x, y, z, open] of blooms) put(new THREE.Mesh(new THREE.SphereGeometry(open ? 0.016 : 0.009, 10, 8), open ? petal : bud), BX + 0.28 + x, 0.455 + y, BZ + z);
  // Slippers under the bench, set side by side, toes out.
  const felt = lam({ color: 0x4a3a2c });
  for (const dx of [-0.07, 0.07]) { const s = put(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), felt), BX - 0.05 + dx, 0.135, BZ + 0.02); s.scale.set(0.045, 0.03, 0.12); }
  // A hanging scroll above the bench: cream paper, one brushed ink circle (enso), on a dowel.
  const scroll = canvasTex(256, 640, (c) => {
    c.fillStyle = '#5a4a36'; c.fillRect(0, 0, 256, 640);
    c.fillStyle = '#efe6d2'; c.fillRect(22, 70, 212, 500);
    c.strokeStyle = 'rgba(20,16,12,.92)'; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      c.lineWidth = 15 - k * 4; c.globalAlpha = 0.85 - k * 0.2;
      c.beginPath(); c.arc(128, 300 + k, 70 - k * 2, -1.2 + k * 0.05, 4.6 - k * 0.1); c.stroke();
    }
    c.globalAlpha = 1; c.fillStyle = '#a8321e'; c.fillRect(170, 470, 18, 22); // a red seal
  });
  put(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.05), std({ map: scroll, roughness: 0.95, side: THREE.DoubleSide })), BX, 1.45, Z - 0.012).rotation.y = Math.PI;
  for (const y of [1.975, 0.925]) { const d = put(new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.48, 10), std({ color: 0x1a120c, roughness: 0.5 })), BX, y, Z - 0.02); d.rotation.z = Math.PI / 2; }
}
