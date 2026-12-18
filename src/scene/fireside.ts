import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { woodBox, woodMat } from './woods';
import { canvasTexture, rng, shagPile } from './textures';
import { currentQuality, shagTextures, SHAG_SPAN } from './materials';
import { pillowGeometry, wearPillow } from './upholstery';
import type { Spot } from './bar';

/**
 * A seat by the fire: a deep, button-tufted cognac leather lounge chair on a
 * walnut plinth, its ottoman, a polar bear rug before the hearth and a small walnut side
 * table for a drink, all turned to the hearth.
 */

/** Where the chair stands and which way it faces (towards the fire). */
export const FIRESIDE = { x: 5.3, z: 1.95, faceX: 7.55, faceZ: 0.6 };

/** The bear rug: centred before the firebox, long side along the hearth, head towards -z (the window). */
export const BEAR_RUG = { x: 5.9, z: 0.5, yaw: Math.PI / 2 };

/** A point in the chair's own space (it faces +z; the sitter's left is +x), in the room. */
export function firesideAt(x: number, y: number, z: number): THREE.Vector3 { return chairFrame().localToWorld(new THREE.Vector3(x, y, z)); }

/** The chair's frame in the room, for placing things relative to it. */
function chairFrame(): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(FIRESIDE.x, 0, FIRESIDE.z);
  o.rotation.y = Math.atan2(FIRESIDE.faceX - FIRESIDE.x, FIRESIDE.faceZ - FIRESIDE.z);
  o.updateMatrixWorld(true);
  return o;
}

/** The side of the chair the drink table stands on: the sitter's right (local -x, as the chair faces +z). */
export const TABLE_SIDE = -1;

/**
 * Sitting in the chair: head against the back cushion at a seated eye height,
 * looking over your feet on the ottoman into the fire, with the chair's arms at
 * the edges of the view. The floor pad is on the room side, in view from the door.
 */
export const FIRESIDE_VIEW = (() => {
  const f = chairFrame();
  // Aim between the firebox and the ottoman so both are in the frame.
  const fire = new THREE.Vector3(7.55, 0.74, 0.6), feet = f.localToWorld(new THREE.Vector3(0, 0.3, 0.8));
  // Turned a touch towards the side table, so a drink set down there stays in view.
  const toTable = f.localToWorld(new THREE.Vector3(TABLE_SIDE * 0.4, 0, 0)).sub(f.position);
  return { pos: f.localToWorld(new THREE.Vector3(0, 0.96, -0.1)), look: fire.clone().lerp(feet, 0.34).add(toTable), pad: f.localToWorld(new THREE.Vector3(0.7, 0.005, -0.75)) };
})();


export interface Fireside { group: THREE.Group; spots: Spot[]; clickables: THREE.Object3D[] }

/** Cognac leather: a fine pebbled grain, a soft sheen, darker where it creases. */
function leather(color: number, physical: boolean): THREE.MeshStandardMaterial {
  const grain = canvasTexture(512, 512, (g, w, h) => {
    const r = rng(77);
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const x = r() * w, y = r() * h, s = 1.5 + r() * 3.5, v = 100 + Math.floor(r() * 80);
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.5), r() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 0.8; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  }, false);
  grain.repeat.set(4, 4);
  const o = { color, roughness: 0.46, metalness: 0, bumpMap: grain, bumpScale: 1.2, vertexColors: true };
  return physical ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 0.35, clearcoatRoughness: 0.5, sheen: 0.2, sheenColor: new THREE.Color(0xffd9b0) }) : new THREE.MeshStandardMaterial(o);
}

/** Half the outline of a polar bear skin (y >= 0), head to tail, in metres at scale 1. */
const BEAR_HALF: [number, number][] = [
  [1.07, 0], [1.05, 0.07], [0.96, 0.14], [0.78, 0.17], [0.64, 0.18], // muzzle, cheek, neck
  [0.6, 0.3], [0.63, 0.55], [0.7, 0.76], [0.74, 0.88], // front leg, leading edge
  [0.69, 0.95], [0.6, 0.98], [0.5, 0.95], [0.43, 0.86], // the paw, toes spread
  [0.37, 0.62], [0.25, 0.43], [0.0, 0.41], [-0.25, 0.43], // trailing edge, flank
  [-0.38, 0.58], [-0.5, 0.79], [-0.56, 0.9], // hind leg
  [-0.68, 0.94], [-0.8, 0.9], [-0.83, 0.74], [-0.79, 0.5], // hind paw, back edge
  [-0.86, 0.3], [-0.96, 0.18], [-1.04, 0.07], [-1.08, 0], // rump and a stub of tail
];

/** The whole outline, smoothed, with a slightly ragged edge where the fur ends. */
export function bearShape(scale = 1): THREE.Shape {
  const r = rng(31);
  const pts = [...BEAR_HALF, ...BEAR_HALF.slice(1, -1).reverse().map(([x, y]) => [x, -y] as [number, number])]
    .map(([x, y]) => new THREE.Vector2(x * scale, y * scale));
  const curve = new THREE.SplineCurve([...pts, pts[0]]);
  const s = new THREE.Shape(), N = 220;
  for (let i = 0; i < N; i++) {
    const p = curve.getPoint(i / N), t = curve.getTangent(i / N);
    const j = (r() - 0.5) * 0.018 * scale;
    const x = p.x - t.y * j, y = p.y + t.x * j;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  return s;
}

export function buildFireside(scene: THREE.Scene): Fireside {
  const q = currentQuality();
  const group = new THREE.Group(); group.name = 'fireside'; scene.add(group);
  const chair = new THREE.Group(); group.add(chair);
  const frame = chairFrame();
  chair.position.copy(frame.position); chair.rotation.copy(frame.rotation);
  const clickables: THREE.Object3D[] = [];
  const hide = new THREE.Color(0x7a3c1c);
  const skin = leather(hide.getHex(), q.physical);
  // The same hide for parts without worn-in colour (arms, buttons).
  const plain = skin.clone(); plain.vertexColors = false; plain.color.multiplyScalar(0.92);
  const dark = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 });
  const cushion = (w: number, h: number, d: number, seed: number) => {
    const geo = wearPillow(pillowGeometry(w, h, d, 32, 0.006), w, h, d, seed);
    return new THREE.Mesh(geo, skin);
  };
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent: THREE.Object3D = chair): T => { o.position.set(x, y, z); parent.add(o); return o; };

  // Walnut plinth on a black kick, the chair's arms and back as one walnut shell.
  put(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.78), dark), 0, 0.025, 0);
  put(woodBox('walnut', 0.88, 0.1, 0.88), 0, 0.1, 0);
  const shell = put(new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.62, 0.1, 4, 0.04), woodMat('walnut', 0.9, 0.6)), 0, 0.46, -0.41);
  shell.rotation.x = -0.14;
  // Seat: a thick leather cushion, lying flat.
  const seat = put(cushion(0.64, 0.64, 0.17, 5), 0, 0.235, 0.04);
  seat.rotation.x = -Math.PI / 2;
  // Back: two stacked cushions, button-tufted, leaning back.
  for (const [y, h, seed] of [[0.47, 0.3, 6], [0.74, 0.26, 7]] as const) {
    const b = put(cushion(0.66, h, 0.16, seed), 0, y, -0.28 + (y - 0.47) * -0.22);
    b.rotation.x = -0.22;
    for (let i = -1; i <= 1; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), plain);
      btn.position.set(i * 0.2, 0, 0.055); btn.scale.z = 0.5; b.add(btn);
    }
  }
  // Rolled arms.
  for (const s of [-1, 1]) {
    const arm = put(new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.3, 0.82, 5, 0.07), plain), s * 0.375, 0.33, -0.02);
    // A brass nailhead trim along the front of each arm.
    for (let i = 0; i < 7; i++) put(new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), brass), s * 0.375 + Math.cos((i / 6) * Math.PI) * 0.055, 0.33 + Math.sin((i / 6) * Math.PI) * 0.1, 0.395);
    clickables.push(arm);
  }
  // A blanket over the left arm (the side away from the table): a soft drape of mustard wool.
  const throwGeo = new THREE.PlaneGeometry(0.42, 0.7, 12, 18);
  const tp = throwGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), y = tp.getY(i);
    // Over the arm's round top, then hanging down the outside, with soft folds.
    const a = THREE.MathUtils.clamp((x + 0.21) / 0.42, 0, 1) * Math.PI;
    tp.setXYZ(i, -Math.cos(a) * 0.09, Math.sin(a) * 0.09 - (x > 0.1 ? (x - 0.1) * 1.2 : 0), y + Math.sin(y * 18 + x * 6) * 0.01);
  }
  throwGeo.computeVertexNormals();
  const wool = new THREE.MeshStandardMaterial({ color: 0xc99a2e, roughness: 0.95, side: THREE.DoubleSide });
  const blanket = put(new THREE.Mesh(throwGeo, wool), -TABLE_SIDE * 0.375, 0.46, 0.02);
  blanket.scale.x = TABLE_SIDE; // mirrored so it drapes the same way on the far arm

  // Ottoman, in front of the chair.
  put(woodBox('walnut', 0.58, 0.1, 0.48), 0, 0.12, 0.78);
  put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.4), dark), 0, 0.035, 0.78);
  const ott = put(cushion(0.56, 0.46, 0.15, 8), 0, 0.245, 0.78);
  ott.rotation.x = -Math.PI / 2;
  clickables.push(seat, ott);

  // A small walnut side table at the sitter's right hand, with a spot for a drink.
  const tableAt = new THREE.Vector3(TABLE_SIDE * 0.68, 0, 0.5);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 40), woodMat('walnut', 0.5, 0.5)), tableAt.x, 0.52, tableAt.z);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 16), woodMat('walnut', 0.2, 0.5)), tableAt.x, 0.26, tableAt.z);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.02, 32), woodMat('walnut', 0.3, 0.3)), tableAt.x, 0.01, tableAt.z);
  // A book of matches (the ashtray is the smoking stand at the other hand, in cigar.ts).
  put(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.035), new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.7 })), tableAt.x + TABLE_SIDE * 0.1, 0.538, tableAt.z - 0.1);
  chair.updateMatrixWorld(true);
  const world = (x: number, y: number, z: number) => chair.localToWorld(new THREE.Vector3(x, y, z));

  // A polar bear skin in front of the hearth, long side to the fire, head towards
  // the window: about 1.9 m nose to tail and 1.7 m paw to paw.
  const shag = shagTextures('rug');
  const fleece = shag ? {
    color: canvasTexture(256, 256, (g, w, h) => {
      const r = rng(9); g.fillStyle = '#ece4d2'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { const v = 205 + Math.floor(r() * 45); g.fillStyle = `rgba(${v},${v - 6},${v - 20},.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
    }),
    height: shag.height.clone(),
  } : null;
  const S = 0.88;
  const bear = new THREE.Group(); bear.name = 'bear-rug';
  bear.position.set(BEAR_RUG.x, 0, BEAR_RUG.z); bear.rotation.y = BEAR_RUG.yaw; group.add(bear);
  const pelt = shagPile(new THREE.ShapeGeometry(bearShape(S), 6), fleece, 1 / SHAG_SPAN, Math.max(6, Math.round(q.pileLayers * 0.8)), 0.06, q.physical, 0xece4d2);
  pelt.rotation.x = -Math.PI / 2; pelt.position.y = 0.012;
  // The fur thins out towards the edge: each higher shell is drawn a touch smaller.
  pelt.children.forEach((m, i) => { const k = 1 - 0.012 * i / Math.max(1, pelt.children.length - 1) * 3; m.scale.set(k, k, 1); });
  bear.add(pelt);
  bear.add(bearHead(S, q.physical));


  const spots: Spot[] = [
    { pos: world(tableAt.x + TABLE_SIDE * 0.05, 0.535, tableAt.z + 0.07), drink: null, label: 'the side table' },
    { pos: world(tableAt.x - TABLE_SIDE * 0.1, 0.535, tableAt.z + 0.1), drink: null, label: 'the side table' },
  ];
  for (const c of clickables) c.userData.action = { go: 'fireside' };
  return { group, spots, clickables };
}

/**
 * The bear's head, lying on its chin at the front of the skin: a long, low skull,
 * a tapering muzzle, a black nose, small round ears and dark eyes, in the same
 * cream fur as the skin. Built from soft ellipsoids so it reads as one form.
 */
function bearHead(S: number, physical: boolean): THREE.Group {
  const head = new THREE.Group();
  const furTex = canvasTexture(256, 256, (g, w, h) => {
    const r = rng(12); g.fillStyle = '#e8dfcc'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) {
      const x = r() * w, y = r() * h, l = 3 + r() * 7, v = 190 + Math.floor(r() * 60);
      g.strokeStyle = `rgba(${v},${v - 6},${v - 22},.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.3, y + l); g.stroke();
    }
  }, false);
  furTex.wrapS = furTex.wrapT = THREE.RepeatWrapping; furTex.repeat.set(3, 3);
  const fur = new THREE.MeshStandardMaterial({ color: 0xffffff, map: furTex, bumpMap: furTex, bumpScale: 2, roughness: 1 });
  if (physical) { (fur as THREE.MeshStandardMaterial).envMapIntensity = 0.6; }
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.35 });
  const blob = (rx: number, ry: number, rz: number, x: number, y: number, z: number, m: THREE.Material = fur, rotZ = 0) => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m);
    o.scale.set(rx * S, ry * S, rz * S); o.position.set(x * S, y * S, z * S); o.rotation.z = rotZ; o.castShadow = true;
    head.add(o); return o;
  };
  // Skull, cheeks and brow; the muzzle runs forward and down to the nose.
  blob(0.15, 0.085, 0.12, 0.76, 0.07, 0);
  blob(0.1, 0.07, 0.1, 0.84, 0.065, 0);
  blob(0.12, 0.055, 0.06, 0.95, 0.05, 0, fur, -0.12);
  blob(0.035, 0.026, 0.04, 1.055, 0.05, 0, black);
  // Ears and eyes.
  for (const sgn of [-1, 1]) {
    const ear = blob(0.03, 0.035, 0.022, 0.7, 0.14, sgn * 0.075);
    ear.rotation.x = sgn * 0.35;
    blob(0.011, 0.009, 0.011, 0.89, 0.093, sgn * 0.05, black);
  }
  // The mouth line and lower jaw resting on the floor.
  blob(0.1, 0.03, 0.055, 0.92, 0.022, 0);
  // A fuller head than the skin alone suggests: wider and taller, pivoting at the neck.
  head.scale.set(1.08, 1.4, 1.35); head.position.x = 0.64 * S * (1 - 1.08);
  return head;
}
