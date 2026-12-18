import * as THREE from 'three';
import { canvasTexture, rng, shagPile } from './textures';
import { currentQuality, shagTextures, SHAG_SPAN } from './materials';

/**
 * A polar bear rug in front of the hearth: the skin laid flat, legs splayed, on a
 * scalloped felt border, with the head raised and the mouth closed (a friendlier
 * rug than the snarling kind). About 2.3 m nose to tail and 1.9 m across the paws.
 * It is the old lodge cliché, played straight and kept soft.
 */

/** Half the outline, the bear's right side, from the tail to the nose (metres; head at +y). */
const SIDE: [number, number][] = [
  [0, -1.16], [0.09, -1.13], [0.2, -1.02],
  // the hind leg, splayed back and out
  [0.36, -0.86], [0.58, -0.96], [0.76, -1.1], [0.86, -1.14], [0.94, -1.08], [0.92, -0.97], [0.72, -0.8], [0.5, -0.62],
  // the flank
  [0.44, -0.34], [0.45, -0.04],
  // the foreleg, reaching forward and out
  [0.52, 0.16], [0.72, 0.28], [0.88, 0.34], [0.97, 0.43], [0.95, 0.54], [0.84, 0.57], [0.62, 0.52], [0.42, 0.58],
  // the neck and head
  [0.3, 0.7], [0.25, 0.84], [0.21, 0.97], [0.13, 1.08], [0.06, 1.15], [0, 1.17],
];

/** The whole outline as a closed loop of points, smoothed. */
export function bearOutline(n = 360): THREE.Vector2[] {
  const right = SIDE.map(([x, y]) => new THREE.Vector2(x, y));
  const left = SIDE.slice(1, -1).reverse().map(([x, y]) => new THREE.Vector2(-x, y));
  const loop = new THREE.SplineCurve([...right, ...left, right[0].clone()]);
  return loop.getSpacedPoints(n).slice(0, -1);
}

/** The outline pushed out by d (plus scallops of the given count and depth), for the felt border. */
function offsetLoop(pts: THREE.Vector2[], d: number, scallops: number, depth: number): THREE.Vector2[] {
  const n = pts.length;
  // Orientation: positive area means anticlockwise, so the outward normal is to the right of travel.
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const sgn = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const t = b.clone().sub(a).normalize();
    const nrm = new THREE.Vector2(t.y, -t.x).multiplyScalar(sgn);
    const s = Math.abs(Math.sin((i / n) * Math.PI * scallops));
    return p.clone().addScaledVector(nrm, d + depth * s);
  });
}

export function buildBearRug(parent: THREE.Object3D, at: THREE.Vector3, yaw: number): THREE.Group {
  const q = currentQuality();
  const rug = new THREE.Group(); rug.name = 'bear rug';
  rug.position.copy(at); rug.rotation.y = yaw; parent.add(rug);
  const outline = bearOutline();

  // The felt border: deep green, scalloped, a finger's width proud of the fur.
  const felt = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(offsetLoop(outline, 0.035, 120, 0.018))),
    new THREE.MeshStandardMaterial({ color: 0x23402e, roughness: 1 }));
  felt.rotation.x = -Math.PI / 2; felt.position.y = 0.006; felt.receiveShadow = true;
  rug.add(felt);

  // The fur: long cream pile, shell-textured like the carpet.
  const shag = shagTextures('rug');
  const fur = shag ? {
    color: canvasTexture(256, 256, (g, w, h) => {
      const r = rng(21); g.fillStyle = '#efe8d8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const v = 208 + Math.floor(r() * 46); g.fillStyle = `rgba(${v},${v - 4},${v - 16},.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
    }),
    height: shag.height.clone(),
  } : null;
  const pile = shagPile(new THREE.ShapeGeometry(new THREE.Shape(outline), 2), fur, 1 / SHAG_SPAN, Math.max(6, Math.round(q.pileLayers * 0.8)), 0.055, q.physical, 0xefe8d8);
  pile.rotation.x = -Math.PI / 2; pile.position.y = 0.012;
  rug.add(pile);

  // The head, raised off the floor, chin down, looking up the room.
  const coat = new THREE.MeshStandardMaterial({ color: 0xefe8da, roughness: 1, bumpMap: furBump(), bumpScale: 2 });
  const black = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.35 });
  const head = new THREE.Group(); head.position.set(0, 0.004, -0.88); rug.add(head);
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; head.add(o); return o;
  };
  const ball = new THREE.SphereGeometry(1, 32, 20);
  // A polar bear's head is long and narrow, with a Roman nose and small ears set far back.
  part(ball, coat, 0, 0.07, 0.06, 0.15, 0.095, 0.19);      // the skull
  part(ball, coat, 0, 0.068, -0.1, 0.105, 0.08, 0.14);     // the brow and upper muzzle
  part(ball, coat, 0, 0.058, -0.22, 0.075, 0.062, 0.12);   // the long muzzle
  part(ball, coat, 0, 0.032, -0.08, 0.13, 0.05, 0.2);      // the jaw and cheeks
  part(ball, black, 0, 0.085, -0.335, 0.03, 0.022, 0.018); // the nose
  part(ball, black, 0, 0.036, -0.29, 0.04, 0.007, 0.045);  // the lip line
  for (const s of [-1, 1]) {
    part(ball, coat, s * 0.11, 0.14, 0.14, 0.032, 0.03, 0.02).rotation.z = s * 0.5; // ears
    part(ball, black, s * 0.062, 0.115, -0.1, 0.014, 0.011, 0.01);                  // eyes
  }

  // Claws at each paw: short, dark, curved over the edge.
  const claw = new THREE.ConeGeometry(0.008, 0.045, 8).rotateX(Math.PI / 2);
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.5 });
  for (const [px, py, dir] of [[0.95, 0.49, 0.35], [0.91, -1.11, -0.6]] as const) {
    for (const s of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        const c = new THREE.Mesh(claw, clawMat);
        const a = s * (Math.PI / 2 - dir) + k * 0.28;
        c.position.set(s * px + Math.sin(a) * 0.035, 0.05, -(py + Math.cos(a) * 0.035));
        c.rotation.y = Math.PI - a;
        rug.add(c);
      }
    }
  }
  return rug;
}

let bump: THREE.CanvasTexture | null = null;
function furBump(): THREE.CanvasTexture {
  bump ??= canvasTexture(256, 256, (g, w, h) => {
    const r = rng(5); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 2200; i++) {
      const x = r() * w, y = r() * h, l = 4 + r() * 10, v = 90 + r() * 120;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + l); g.stroke();
    }
  }, false);
  bump.repeat.set(3, 3);
  return bump;
}
