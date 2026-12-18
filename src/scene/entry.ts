import * as THREE from 'three';
import { woodBox } from './woods';
import { canvasTexture, rng } from './textures';

/**
 * The entry: the front door's hardware and casing, a slim walnut console beside
 * it with a key dish and a single branch in a vase (ikebana's rule: one gesture,
 * plenty of empty space round it), and a paper lantern on the floor on the other
 * side, glowing softly. The door is in the wall at z = 6, facing into the room.
 */

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

export function buildEntry(scene: THREE.Scene): void {
  const g = new THREE.Group(); g.name = 'entry'; scene.add(g);
  const brass = std({ color: 0xc9a24a, metalness: 0.92, roughness: 0.25 });
  const DOOR_FACE = 5.94; // the room side of the door slab

  // Casing: a plain walnut frame standing a little proud of the wall.
  const casing = (w: number, h: number, x: number, y: number) => { const m = woodBox('walnut', w, h, 0.03); m.position.set(x, y, 5.975); g.add(m); };
  casing(0.07, 2.17, -0.535, 1.085); casing(0.07, 2.17, 0.535, 1.085); casing(1.14, 0.07, 0, 2.135);

  // The lever handle on the latch side, on a long brass back plate with a keyhole.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.008), brass); plate.position.set(0.4, 1.0, DOOR_FACE - 0.004); g.add(plate);
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 24), brass); rose.rotation.x = Math.PI / 2; rose.position.set(0.4, 1.05, DOOR_FACE - 0.018); g.add(rose);
  const lever = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.11, 6, 12), brass);
  lever.rotation.z = Math.PI / 2; lever.position.set(0.345, 1.05, DOOR_FACE - 0.03); g.add(lever);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 12), std({ color: 0x0a0806, roughness: 0.6 }));
  hole.rotation.x = Math.PI / 2; hole.position.set(0.4, 0.94, DOOR_FACE - 0.008); g.add(hole);
  // Three butt hinges on the other side.
  for (const y of [0.25, 1.05, 1.85]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 12), brass); h.position.set(-0.5, y, DOOR_FACE - 0.005); g.add(h);
  }

  // The console: a single walnut slab on slender blackened legs, low and shallow.
  const cx = 1.45, cz = 5.82, top = 0.76;
  const slab = woodBox('walnut', 1.0, 0.035, 0.3); slab.position.set(cx, top - 0.0175, cz); g.add(slab);
  const iron = std({ color: 0x1a1816, roughness: 0.55, metalness: 0.6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, top - 0.035, 12), iron);
    leg.position.set(cx + sx * 0.44, (top - 0.035) / 2, cz + sz * 0.11); g.add(leg);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.012), iron); rail.position.set(cx, 0.16, cz + 0.11); g.add(rail);

  // A shallow celadon dish for keys, with a key ring in it.
  const dish = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.06, 0), new THREE.Vector2(0.075, 0.018), new THREE.Vector2(0.07, 0.02), new THREE.Vector2(0.055, 0.006), new THREE.Vector2(0.001, 0.006)], 32),
    std({ color: 0x9fb8a0, roughness: 0.25 }));
  dish.position.set(cx + 0.28, top, cz - 0.02); g.add(dish);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0018, 8, 24), brass); ring.rotation.x = Math.PI / 2; ring.position.set(cx + 0.27, top + 0.009, cz - 0.02); g.add(ring);
  const key = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.002, 0.012), brass); key.position.set(cx + 0.3, top + 0.009, cz - 0.005); key.rotation.y = 0.5; g.add(key);

  // Ikebana: a dark stoneware vase and one bare branch with a few blossoms, leaning out.
  const vase = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.05, 0), new THREE.Vector2(0.056, 0.1), new THREE.Vector2(0.05, 0.2), new THREE.Vector2(0.028, 0.23), new THREE.Vector2(0.03, 0.245), new THREE.Vector2(0.02, 0.245)], 32),
    std({ color: 0x2a2420, roughness: 0.7 }));
  vase.position.set(cx - 0.3, top, cz + 0.01); g.add(vase);
  const bark = std({ color: 0x3a2a20, roughness: 0.9 });
  const branch = (pts: [number, number, number][], r: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(cx - 0.3 + x, top + y, cz + 0.01 + z)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 6), bark));
    return curve;
  };
  const main = branch([[0, 0.22, 0], [0.02, 0.4, 0], [-0.06, 0.58, 0.02], [-0.2, 0.7, 0.03], [-0.34, 0.74, 0.02]], 0.005);
  const twig = branch([[-0.04, 0.53, 0.01], [0.02, 0.62, 0.0], [0.08, 0.66, -0.01]], 0.003);
  const petal = std({ color: 0xf3d6da, roughness: 0.6, emissive: 0x3a2024 });
  const r = rng(77);
  for (const [c, n] of [[main, 7], [twig, 3]] as const) {
    for (let i = 0; i < n; i++) {
      const p = c.getPointAt(0.45 + 0.55 * (i / n) + (r() - 0.5) * 0.05);
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.011 + r() * 0.005, 0), petal);
      b.position.copy(p).add(new THREE.Vector3((r() - 0.5) * 0.02, 0.008, (r() - 0.5) * 0.02)); g.add(b);
    }
  }

  // A paper lantern on the floor to the left of the door: mulberry paper on a bamboo
  // spiral, lit from inside. It glows; it does not light the room (no extra light to pay for).
  const paper = canvasTexture(256, 512, (c, w, h) => {
    const rr = rng(13);
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6e6c8'); gr.addColorStop(0.5, '#fff3dc'); gr.addColorStop(1, '#f2dcb8');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { c.strokeStyle = `rgba(190,160,120,${0.05 + rr() * 0.08})`; c.lineWidth = 1; c.beginPath(); const x = rr() * w, y = rr() * h; c.moveTo(x, y); c.lineTo(x + (rr() - 0.5) * 30, y + (rr() - 0.5) * 8); c.stroke(); }
    c.strokeStyle = 'rgba(140,105,70,.45)'; c.lineWidth = 2;
    for (let y = 8; y < h; y += 22) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 22); c.stroke(); }
  });
  const lx = -1.0, lz = 5.7, H = 0.95;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, H, 40, 1, true),
    new THREE.MeshBasicMaterial({ map: paper, color: 0xffe2b0, side: THREE.DoubleSide, toneMapped: false }));
  shade.position.set(lx, 0.12 + H / 2, lz); g.add(shade);
  for (const y of [0.12, 0.12 + H]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.004, 6, 40), iron); rim.rotation.x = Math.PI / 2; rim.position.set(lx, y, lz); g.add(rim);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 8), iron); leg.position.set(lx + Math.cos(a) * 0.16, 0.065, lz + Math.sin(a) * 0.16); g.add(leg);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTexture(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,200,130,.55)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
  }));
  glow.scale.set(1.2, 1.6, 1); glow.position.set(lx, 0.12 + H / 2, lz - 0.05); glow.raycast = () => {}; g.add(glow);
}
