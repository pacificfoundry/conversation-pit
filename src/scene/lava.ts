import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { woodMat } from './woods';
import { currentQuality } from './materials';
import { glow, type Decor } from './decor';
import { LavaSim, type GlassProfile } from './lava-sim';

/**
 * A rocket-shaped lava lamp on its side table. The wax is simulated by heat
 * (lava-sim.ts) and drawn as one melting surface (marching cubes over a field of
 * soft blobs), so blobs swell off the pool, stretch as they rise, pinch off,
 * merge and fall back. The liquid glows from the bulb below; the glass reflects
 * the room.
 */

const TABLE = 0.5, BASE = 0.17, GLASS = 0.36, LIQUID = 0.335;
/** Outer radius of the glass at height h above its bottom. */
const glassR = (h: number) => (h < 0.05 ? 0.052 + 0.006 * (h / 0.05) : 0.058 - 0.028 * ((h - 0.05) / (GLASS - 0.05)));

export interface LavaLamp extends Decor {
  focus(on: boolean): void;
  /** Tap targets: the glass and its liquid. */
  clickables: THREE.Object3D[];
  /** Change to the next colour scheme; returns its name. */
  nextColors(): string;
  readonly colors: string;
}

/** Wax and liquid colours from the catalogues of the day. */
export const LAVA_COLORS = [
  { name: 'red wax in yellow', cool: 0x8a1206, hot: 0xff3f0c, liquid: 0xffb43a, glow: 0xff9a28, light: 0xff7a2a },
  { name: 'violet wax in blue', cool: 0x2e0650, hot: 0xb43cff, liquid: 0x3c6cff, glow: 0x4a78ff, light: 0x7a5aff },
  { name: 'green wax in yellow', cool: 0x1e4a06, hot: 0x8af02a, liquid: 0xffd040, glow: 0xffb830, light: 0xc8d850 },
  { name: 'pink wax in purple', cool: 0x6a0636, hot: 0xff3c98, liquid: 0x8a4aff, glow: 0x9a5aff, light: 0xff5ab0 },
  { name: 'orange wax in clear', cool: 0x8a2a04, hot: 0xff7a12, liquid: 0xfff0d8, glow: 0xffd8a0, light: 0xff9a40 },
  { name: 'white wax in blue', cool: 0x8a8a9a, hot: 0xffffff, liquid: 0x2a5aff, glow: 0x3a6aff, light: 0x9ab0ff },
] as const;

/** Which colours this visit starts with: a different scheme from the last visit. */
export function visitColors(visit: number): number {
  return ((visit * 5) % LAVA_COLORS.length + LAVA_COLORS.length) % LAVA_COLORS.length;
}

export function lavaLamp(scene: THREE.Scene, at: THREE.Vector3, start = 0): LavaLamp {
  const q = currentQuality();
  const g = new THREE.Group(); g.position.copy(at); g.name = 'lava'; scene.add(g);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, TABLE, 32), woodMat('walnut', 1.6, TABLE));
  table.position.y = TABLE / 2; g.add(table);
  const V = (x: number, y: number) => new THREE.Vector2(x, y);
  // Brushed bronze, dark enough that the lamp's glow does not turn it orange.
  const metal = new THREE.MeshStandardMaterial({ color: 0x6a5a48, metalness: 0.9, roughness: 0.38 });
  const base = new THREE.Mesh(new THREE.LatheGeometry([V(0, 0), V(0.094, 0), V(0.094, 0.012), V(0.06, BASE), V(0.05, BASE), V(0, BASE)].reverse(), 48), metal);
  base.position.y = TABLE; g.add(base);
  const cap = new THREE.Mesh(new THREE.LatheGeometry([V(0.031, 0), V(0.024, 0.07), V(0.012, 0.085), V(0, 0.087)].reverse(), 40), metal);
  cap.position.y = TABLE + BASE + GLASS; g.add(cap);

  // Glass and liquid: lathed from the same profile, the liquid a little inside and short of the top.
  const profile = (inset: number, top: number) => Array.from({ length: 25 }, (_, i) => { const h = (i / 24) * top; return V(glassR(h) - inset, h); });
  const glassMat = q.physical
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, depthWrite: false })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, envMapIntensity: 2, depthWrite: false });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(profile(0, GLASS), 64), glassMat);
  glass.position.y = TABLE + BASE; glass.renderOrder = 3; g.add(glass);
  // The liquid glows brightest just above the bulb and fades upward.
  const glowGrad = (() => {
    const c = document.createElement('canvas'); c.width = 2; c.height = 128;
    const x = c.getContext('2d')!; const gr = x.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, '#b0b0b0'); gr.addColorStop(1, '#3a3a3a');
    x.fillStyle = gr; x.fillRect(0, 0, 2, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const liquid = new THREE.Mesh(new THREE.LatheGeometry(profile(0.003, LIQUID), 64), new THREE.MeshStandardMaterial({
    color: 0xffb43a, transparent: true, opacity: 0.38, roughness: 0.15, emissive: 0xff9a28, emissiveMap: glowGrad, emissiveIntensity: 1.1, depthWrite: false,
  }));
  liquid.position.y = TABLE + BASE; liquid.renderOrder = 2; g.add(liquid);
  // Top of the liquid, seen from above.
  const surfaceDisc = new THREE.Mesh(new THREE.CircleGeometry(glassR(LIQUID) - 0.003, 40), liquid.material);
  surfaceDisc.rotation.x = -Math.PI / 2; surfaceDisc.position.y = TABLE + BASE + LIQUID; g.add(surfaceDisc);

  // Wax.
  const sim: GlassProfile = { height: LIQUID, radius: (h) => glassR(Math.min(h, LIQUID)) - 0.004 };
  const lava = new LavaSim(sim, 7, 5);
  const N = q.physical ? 44 : 28;
  const waxMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, emissive: 0xffffff });
  // Wax glows with the bulb's light passing through it, most at its thin edges.
  waxMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance = vColor.rgb * (0.45 + 1.1 * rim * rim);`);
  };
  const mc = new MarchingCubes(N, waxMat, false, true, 40000);
  mc.isolation = 0.22;
  const SX = 0.062, SY = LIQUID / 2 + 0.006;
  mc.scale.set(SX, SY, SX);
  mc.position.y = TABLE + BASE + LIQUID / 2;
  mc.renderOrder = 1;
  g.add(mc);
  const size = N, size2 = N * N, half = N / 2;
  const tAcc = new Float32Array(size * size2), wAcc = new Float32Array(size * size2);
  const cool = new THREE.Color(), hot = new THREE.Color(), col = new THREE.Color();
  const ball = (cx: number, cy: number, cz: number, r: number, temp: number) => {
    const R = r * 1.55, R2 = R * R;
    const ix0 = Math.max(1, Math.floor((cx - R) / SX * half + half)), ix1 = Math.min(N - 2, Math.ceil((cx + R) / SX * half + half));
    const iy0 = Math.max(1, Math.floor((cy - LIQUID / 2 - R) / SY * half + half)), iy1 = Math.min(N - 2, Math.ceil((cy - LIQUID / 2 + R) / SY * half + half));
    const iz0 = Math.max(1, Math.floor((cz - R) / SX * half + half)), iz1 = Math.min(N - 2, Math.ceil((cz + R) / SX * half + half));
    for (let k = iz0; k <= iz1; k++) {
      const dz = (k - half) / half * SX - cz;
      for (let j = iy0; j <= iy1; j++) {
        const dy = (j - half) / half * SY + LIQUID / 2 - cy;
        const row = k * size2 + j * size;
        for (let i = ix0; i <= ix1; i++) {
          const dx = (i - half) / half * SX - cx;
          const d2 = (dx * dx + dy * dy + dz * dz) / R2;
          if (d2 >= 1) continue;
          const w = (1 - d2) ** 3, idx = row + i;
          mc.field[idx] += w; tAcc[idx] += w * temp; wAcc[idx] += w;
        }
      }
    }
  };
  const paint = () => {
    const pal = mc.palette;
    for (let idx = 0; idx < wAcc.length; idx++) {
      const w = wAcc[idx];
      if (w <= 0) continue;
      const temp = tAcc[idx] / w;
      const y = (Math.floor(idx / size) % size - half) / half * SY + LIQUID / 2;
      // Warmer wax is brighter and more orange; all wax is lit hardest near the bulb.
      col.copy(cool).lerp(hot, THREE.MathUtils.clamp((temp - 0.3) / 0.5, 0, 1)).multiplyScalar(0.55 + 0.75 * Math.exp(-y / 0.09));
      pal[idx * 3] = col.r; pal[idx * 3 + 1] = col.g; pal[idx * 3 + 2] = col.b;
    }
  };
  const light = new THREE.PointLight(0xff7a2a, 2.4, 2.6, 1.6); light.position.y = TABLE + BASE + 0.04; g.add(light);
  const halo = glow(0xff7a2a, 0.7, 0.35); halo.position.y = TABLE + BASE + 0.15; g.add(halo);
  let scheme = start % LAVA_COLORS.length;
  const liquidMat = liquid.material as THREE.MeshStandardMaterial;
  const recolor = () => {
    const c = LAVA_COLORS[scheme];
    cool.setHex(c.cool); hot.setHex(c.hot);
    liquidMat.color.setHex(c.liquid); liquidMat.emissive.setHex(c.glow);
    light.color.setHex(c.light); halo.material.color.setHex(c.light);
  };
  recolor();
  const clickables = [glass, liquid];
  for (const o of clickables) o.userData.action = { lava: true };

  let focused = false, acc = 0, simAcc = 0, last = -1;
  const draw = (t: number) => {
    mc.reset(); tAcc.fill(0); wAcc.fill(0);
    // The pool of melted wax on the bottom, breathing slightly.
    ball(0, 0.004, 0, 0.022 + 0.002 * Math.sin(t * 0.21), 0.72);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; ball(Math.cos(a) * 0.024, 0.003, Math.sin(a) * 0.024, 0.014, 0.7); }
    for (const b of lava.blobs) {
      ball(b.x, b.y, b.z, b.size, b.temp);
      // Moving wax drags a tail behind it, so rising blobs pull out into necks.
      const sp = Math.hypot(b.vx, b.vy, b.vz);
      if (sp > 0.003) ball(b.x - b.vx * 0.9, b.y - b.vy * 0.9, b.z - b.vz * 0.9, b.size * 0.62, b.temp);
    }
    paint();
    mc.update();
  };
  // Warm the lamp up before anyone looks, so it is mid-cycle from the start.
  for (let i = 0; i < 30 * 40; i++) lava.step(1 / 30);
  draw(0);
  return {
    clickables,
    get colors() { return LAVA_COLORS[scheme].name; },
    nextColors() { scheme = (scheme + 1) % LAVA_COLORS.length; recolor(); draw(last < 0 ? 0 : last); return LAVA_COLORS[scheme].name; },
    focus(on) { focused = on; },
    tick(t, dt) {
      simAcc += dt;
      while (simAcc > 1 / 30) { lava.step(1 / 30); simAcc -= 1 / 30; }
      acc += dt;
      // Redraw the wax 30 times a second up close, 10 from across the room.
      if (acc < (focused ? 1 / 30 : 1 / 10) || t === last) return;
      acc = 0; last = t;
      draw(t);
      light.intensity = 2.3 + 0.15 * Math.sin(t * 0.9);
    },
  };
}
