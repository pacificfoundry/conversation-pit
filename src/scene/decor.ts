import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Furnishings, drawn from how real pits were done: the Miller House pit
 * (Girard, 1957: stone-edged, piled with cushions), TWA's red sunken lounge,
 * and 1970s staples: dark wood paneling, wall-to-wall shag carried down into
 * the pit, mustard, avocado and rust, a stone fireplace, an arc lamp over the
 * seating, and a lava lamp. Everything is procedural; no image assets.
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

/** Loose back cushions and throw pillows around the pit's seat ring. */
export function cushions(scene: THREE.Scene, gap: number): void {
  const colors = [PALETTE.rust, PALETTE.mustard, PALETTE.avocado, PALETTE.rust, PALETTE.cream, PALETTE.mustard];
  const back = new RoundedBoxGeometry(0.62, 0.42, 0.18, 3, 0.07);
  const n = 18;
  const span = Math.PI * 2 - gap - 0.3;
  for (let i = 0; i < n; i++) {
    const phi = gap / 2 + 0.15 + (span * (i + 0.5)) / n;
    const m = new THREE.Mesh(back, lam({ color: colors[i % colors.length] }));
    m.position.set(2.62 * Math.sin(phi), -0.03, 2.62 * Math.cos(phi));
    m.rotation.y = phi + Math.PI;
    m.rotateX(-0.22);
    scene.add(m);
  }
  const pillow = new RoundedBoxGeometry(0.36, 0.34, 0.12, 3, 0.06);
  for (const [phi, c] of [[1.2, PALETTE.cream], [2.4, PALETTE.avocado], [3.1, PALETTE.mustard], [4.0, PALETTE.rust], [5.0, PALETTE.cream]] as const) {
    const m = new THREE.Mesh(pillow, lam({ color: c }));
    m.position.set(2.42 * Math.sin(phi), -0.12, 2.42 * Math.cos(phi));
    m.rotation.set(-0.5, phi + Math.PI + 0.3, 0.25);
    scene.add(m);
  }
}

/** Stone coping around the pit's edge, after the Miller House. */
export function stoneRim(scene: THREE.Scene, r: number): void {
  const stone = canvasTex(512, 64, (g) => {
    g.fillStyle = '#8c8173'; g.fillRect(0, 0, 512, 64);
    let x = 0;
    while (x < 512) {
      const w = 30 + Math.random() * 40;
      g.fillStyle = `hsl(${28 + Math.random() * 12}, ${10 + Math.random() * 10}%, ${45 + Math.random() * 15}%)`;
      g.fillRect(x + 2, 4, w - 4, 56); x += w;
    }
  });
  stone.wrapS = THREE.RepeatWrapping; stone.repeat.set(6, 1);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.18, r + 0.18, 0.06, 96, 1, true), lam({ map: stone, side: THREE.DoubleSide }));
  ring.position.y = 0.03; scene.add(ring);
  const top = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.18, 96), lam({ map: stone }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.061; scene.add(top);
}

/** Smoked-glass coffee table on a walnut drum, in the pit's center. */
export function coffeeTable(scene: THREE.Scene, floorY: number): void {
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.36, 40), lam({ color: PALETTE.walnut }));
  drum.position.set(0, floorY + 0.18, 0); scene.add(drum);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.02, 64), std({ color: 0x2a1a10, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.3 }));
  glass.position.set(0, floorY + 0.37, 0); scene.add(glass);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam({ color: PALETTE.mustard, side: THREE.DoubleSide }));
  bowl.position.set(0.3, floorY + 0.52, -0.1); scene.add(bowl);
}

/** Exposed ceiling beams. */
export function beams(scene: THREE.Scene): void {
  const geo = new THREE.BoxGeometry(16, 0.2, 0.24);
  const mat = lam({ color: 0x2e1a0c });
  for (let z = -4.8; z <= 4.8; z += 2.4) { const b = new THREE.Mesh(geo, mat); b.position.set(0, 3.1, z); scene.add(b); }
}

/** Walnut credenza under the record wall, with floor speakers either side. */
export function hifiFurniture(scene: THREE.Scene): void {
  const front = canvasTex(512, 128, (g) => {
    g.fillStyle = '#4a2a14'; g.fillRect(0, 0, 512, 128);
    for (let x = 0; x < 512; x += 16) { g.fillStyle = x % 32 ? '#552f17' : '#3e2210'; g.fillRect(x, 8, 12, 112); }
    g.fillStyle = '#2a170a'; g.fillRect(254, 0, 4, 128);
  });
  const cred = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.5, 0.5), [lam({ color: PALETTE.walnut }), lam({ color: PALETTE.walnut }), lam({ color: 0x5a3519 }), lam({ color: PALETTE.walnut }), lam({ map: front }), lam({ color: PALETTE.walnut })]);
  cred.position.set(0, 0.37, -5.68); scene.add(cred);
  for (const x of [-1.4, 1.4]) for (const z of [-5.88, -5.48]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.12, 8), lam({ color: 0x2a170a }));
    leg.position.set(x, 0.06, z); scene.add(leg);
  }
  const grille = canvasTex(128, 256, (g) => {
    g.fillStyle = '#5a4030'; g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 3) { g.fillStyle = y % 6 ? '#4c3626' : '#66493a'; g.fillRect(0, y, 128, 1); }
  });
  for (const x of [-2.05, 2.05]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.34), [lam({ color: PALETTE.walnut }), lam({ color: PALETTE.walnut }), lam({ color: PALETTE.walnut }), lam({ color: PALETTE.walnut }), lam({ map: grille }), lam({ color: PALETTE.walnut })]);
    box.position.set(x, 0.5, -5.72); scene.add(box);
  }
}

/** Stone fireplace on the right wall with a live fire and a sunburst mirror. */
export function fireplace(scene: THREE.Scene): Decor {
  const g = new THREE.Group(); g.position.set(7.68, 0, 0.6); g.rotation.y = -Math.PI / 2; scene.add(g);
  const stone = canvasTex(512, 512, (c) => {
    c.fillStyle = '#5c544a'; c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 36) {
      let x = (y / 36) % 2 ? -20 : 0;
      while (x < 512) {
        const w = 40 + Math.random() * 60;
        c.fillStyle = `hsl(${25 + Math.random() * 15}, ${8 + Math.random() * 12}%, ${38 + Math.random() * 22}%)`;
        c.beginPath(); c.roundRect(x + 3, y + 3, w - 6, 30, 8); c.fill(); x += w;
      }
    }
  });
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping; stone.repeat.set(1.5, 2);
  const stoneMat = lam({ map: stone });
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.6), stoneMat); chimney.position.set(0, 1.6, 0); g.add(chimney);
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 0.6), stoneMat); hearth.position.set(0, 0.15, 0.55); g.add(hearth);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.4), lam({ color: 0x0d0805, side: THREE.BackSide })); box.position.set(0, 0.7, 0.12); g.add(box);
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ color: 0x120a06 })); opening.position.set(0, 0.7, 0.301); g.add(opening);
  const logs = new THREE.Group(); logs.position.set(0, 0.36, 0.42); g.add(logs);
  for (const [x, ry] of [[-0.15, 0.3], [0.15, -0.3]]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), lam({ color: 0x3a2414 }));
    log.rotation.set(0, ry, Math.PI / 2); log.position.x = x; logs.add(log);
  }
  const flameTex = canvasTex(64, 128, (c) => {
    const grad = c.createRadialGradient(32, 110, 4, 32, 90, 70);
    grad.addColorStop(0, 'rgba(255,240,180,1)'); grad.addColorStop(0.3, 'rgba(255,150,40,.9)'); grad.addColorStop(0.7, 'rgba(200,60,10,.4)'); grad.addColorStop(1, 'rgba(120,20,0,0)');
    c.fillStyle = grad; c.fillRect(0, 0, 64, 128);
  });
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.5), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.set(-0.3 + i * 0.15, 0.62, 0.42 + (i % 2) * 0.02); g.add(f); flames.push(f);
  }
  const fire = new THREE.PointLight(0xff8a3a, 6, 7, 1.6); fire.position.set(0, 0.8, 0.9); g.add(fire);
  // Sunburst mirror.
  const sun = new THREE.Group(); sun.position.set(0, 2.25, 0.32); g.add(sun);
  const brass = std({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 });
  for (let i = 0; i < 24; i++) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.02, i % 2 ? 0.34 : 0.46, 0.01), brass);
    const a = (i / 24) * Math.PI * 2; const len = i % 2 ? 0.34 : 0.46;
    ray.position.set(Math.sin(a) * (0.2 + len / 2), Math.cos(a) * (0.2 + len / 2), 0); ray.rotation.z = -a; sun.add(ray);
  }
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), std({ color: 0xc8c0b0, metalness: 1, roughness: 0.1 })); mirror.position.z = 0.006; sun.add(mirror);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.015, 8, 40), brass); sun.add(frame);
  return {
    tick(t) {
      flames.forEach((f, i) => {
        const s = 0.85 + 0.25 * Math.sin(t * (7 + i) + i * 1.7) * Math.sin(t * 3.1 + i);
        f.scale.set(1, s, 1); f.position.y = 0.62 + (s - 1) * 0.2;
      });
      fire.intensity = 5 + Math.sin(t * 11) * 0.6 + Math.sin(t * 17.3) * 0.4;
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
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
  bulb.rotation.x = Math.PI / 2; bulb.position.set(-1.3, 2.33, -0.76); scene.add(bulb);
  const light = new THREE.PointLight(0xffd59a, 9, 6, 1.4); light.position.set(-1.3, 2.1, -0.76); scene.add(light);
}

/** A lava lamp on a side table: amber liquid, red wax that rises and falls. */
export function lavaLamp(scene: THREE.Scene, at: THREE.Vector3): Decor {
  const g = new THREE.Group(); g.position.copy(at); scene.add(g);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 32), lam({ color: PALETTE.walnut }));
  table.position.y = 0.25; g.add(table);
  const gold = std({ color: 0xc9a24a, metalness: 0.85, roughness: 0.3 });
  const V = (x: number, y: number) => new THREE.Vector2(x, y);
  const base = new THREE.Mesh(new THREE.LatheGeometry([V(0, 0), V(0.085, 0), V(0.05, 0.14), V(0, 0.14)], 32), gold);
  base.position.y = 0.5; g.add(base);
  const glassProfile = [V(0.05, 0), V(0.072, 0.1), V(0.06, 0.24), V(0.035, 0.34)];
  const glass = new THREE.Mesh(new THREE.LatheGeometry(glassProfile, 32), new THREE.MeshPhysicalMaterial({ color: 0xffb347, transparent: true, opacity: 0.35, roughness: 0.05, emissive: 0xff8c1a, emissiveIntensity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = 0.64; g.add(glass);
  const cap = new THREE.Mesh(new THREE.LatheGeometry([V(0.035, 0), V(0.028, 0.07), V(0, 0.075)], 24), gold);
  cap.position.y = 0.98; g.add(cap);
  const wax = new MarchingCubes(28, new THREE.MeshStandardMaterial({ color: 0xff3a1a, emissive: 0xff2a00, emissiveIntensity: 0.9, roughness: 0.4 }), false, false, 20000);
  wax.isolation = 30;
  wax.scale.set(0.065, 0.16, 0.065);
  wax.position.y = 0.64 + 0.16; g.add(wax);
  const glow = new THREE.PointLight(0xff6a20, 2.2, 2.5, 1.6); glow.position.y = 0.8; g.add(glow);
  // Wax blobs: each rises and sinks on its own slow cycle; strength sets its size.
  const blobs = [0, 1, 2, 3, 4].map((i) => ({ phase: i * 1.7, speed: 0.05 + i * 0.013, x: 0.44 + (i % 3) * 0.06, z: 0.46 + ((i * 7) % 3) * 0.04, k: 0.7 + (i % 3) * 0.25 }));
  let acc = 0;
  return {
    tick(t, dt) {
      acc += dt;
      if (acc < 1 / 24) return; // the wax moves slowly; 24 updates a second is plenty
      acc = 0;
      wax.reset();
      for (const b of blobs) {
        const y = 0.48 + 0.36 * Math.sin(t * b.speed * Math.PI * 2 + b.phase);
        wax.addBall(b.x + 0.03 * Math.sin(t * 0.3 + b.phase), y, b.z, b.k, 12);
      }
      wax.addBall(0.5, 0.04, 0.5, 1.1, 12); // the pool of wax at the bottom
      wax.update();
      glow.intensity = 2 + 0.3 * Math.sin(t * 0.7);
    },
  };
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
