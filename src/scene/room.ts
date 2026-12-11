import * as THREE from 'three';
import { LavaLamp } from './lava-lamp';
import { PER_ROW, WALL } from '../wall/crate';

/**
 * The living room, after the look of 1960s and 70s sunken living rooms: a round
 * conversation pit lined with built-in cushions and throw pillows, shag carpet,
 * wood panelling, an arc lamp over the pit, lava lamps, a sunburst mirror, a
 * night window and a hanging plant. The TV is on the left wall. The record wall
 * and the hi-fi credenza with the turntable are on the back wall.
 */

export type Action =
  | { go: StationName }
  | { tv: 'dial' | 'screen' }
  | { record: number }
  | { deck: 'body' | 'groove' | 'arm' | 'start' };

export type StationName = 'room' | 'pit' | 'tv' | 'wall' | 'deck';

export interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion }

export interface DeckParts {
  /** Turntable root, sitting on the credenza. Everything below is in its local space. */
  group: THREE.Group;
  platterCenter: THREE.Vector3;
  platter: THREE.Mesh;
  record: THREE.Mesh;
  /** Yaw about the tonearm pivot. */
  armYaw: THREE.Group;
  /** Lift about the pivot (rotation.z). */
  armLift: THREE.Group;
  armPivot: THREE.Vector3;
  armLength: number;
  startButton: THREE.Mesh;
  startLight: THREE.MeshBasicMaterial;
  /** Where the sleeve of the playing record stands, beside the turntable. */
  sleeveStand: Pose;
}

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; screenSize: [number, number] };
  sleeves: THREE.Mesh[];
  sleeveHomes: Pose[];
  deck: DeckParts;
  lavaLamps: LavaLamp[];
}

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
const phong = (o: THREE.MeshPhongMaterialParameters) => new THREE.MeshPhongMaterial(o);

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Deterministic noise so the room looks the same on every visit. */
function rng(seed: number): () => number {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

/** Shag: thousands of short fibres in three tones. */
function shagTexture(tones: string[], seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = tones[0]; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI * 2, l = 2 + r() * 4;
      g.strokeStyle = tones[1 + Math.floor(r() * (tones.length - 1))];
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function act<T extends THREE.Object3D>(o: T, a: Action, list: THREE.Object3D[]): T {
  o.userData.action = a;
  list.push(o);
  return o;
}

export function buildRoom(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x140c07);
  const clickables: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); scene.add(o); return o; };

  // Light: a low warm fill, the arc lamp over the pit, the lamps, and moonlight from the window.
  scene.add(new THREE.AmbientLight(0xffe2b8, 0.55));
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x3a1a0a, 0.55));
  add(new THREE.PointLight(0xffb060, 26, 9, 1.4), 0.9, 2.2, 0.6); // arc lamp
  add(new THREE.PointLight(0xffc070, 7, 10, 1.6), 0, 2.9, -3.6); // over the record wall
  add(new THREE.PointLight(0xff9a50, 6, 7, 1.6), -6.9, 1.9, -4.9); // floor lamp
  add(new THREE.PointLight(0x7f9cff, 5, 8, 1.6), 6.6, 1.8, 0); // moonlight

  // --- Floor, walls, ceiling ---------------------------------------------------------
  const wood = canvasTexture(256, 256, (g, w, h) => {
    const cs = ['#5e381f', '#6b4426', '#563219', '#704829'];
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = cs[(x / 32) % 4]; g.fillRect(x, 0, 32, h);
      g.fillStyle = 'rgba(0,0,0,.10)';
      for (let k = 0; k < 6; k++) g.fillRect(x + 4 + k * 5, 0, 1, h);
      g.fillStyle = '#2e1b0f'; g.fillRect(x, 0, 2, h);
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 1);

  const floorShag = shagTexture(['#c9a874', '#b8955f', '#d8bb88', '#a8834f'], 7);
  floorShag.repeat.set(0.45, 0.45);
  const pitShag = shagTexture(['#8a3a15', '#7a3010', '#a2461b', '#6a280c'], 11);
  pitShag.repeat.set(0.6, 0.6);

  // Floor with a round hole for the pit.
  const fsh = new THREE.Shape();
  fsh.moveTo(-8, -6); fsh.lineTo(8, -6); fsh.lineTo(8, 6); fsh.lineTo(-8, 6); fsh.lineTo(-8, -6);
  const hole = new THREE.Path(); hole.absarc(0, 0, 3, 0, Math.PI * 2, true); fsh.holes.push(hole);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(fsh, 48), lam({ map: floorShag }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  const wall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), lam({ map: wood })); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  wall(16, 0, -6, 0); wall(12, -8, 0, Math.PI / 2); wall(12, 8, 0, -Math.PI / 2); wall(16, 0, 6, Math.PI);
  add(new THREE.Mesh(new THREE.PlaneGeometry(16, 12), lam({ color: 0x2a190d })), 0, 3.2, 0).rotation.x = Math.PI / 2;
  for (let x = -6; x <= 6; x += 2.4) add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 12), lam({ color: 0x3b2312 })), x, 3.1, 0);
  // Baseboards.
  for (const [w, x, z, ry] of [[16, 0, -5.98, 0], [12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2]] as const) {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.03), lam({ color: 0x2e1b0f })), x, 0.06, z); b.rotation.y = ry;
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.05), lam({ color: 0xd0561c })), 0, 1.05, 5.97);

  // --- The conversation pit -------------------------------------------------------------
  const pitFloor = act(new THREE.Mesh(new THREE.CircleGeometry(3, 48), lam({ map: pitShag })), { go: 'pit' }, clickables);
  pitFloor.rotation.x = -Math.PI / 2; add(pitFloor, 0, -0.7, 0);
  add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.7, 48, 1, true), lam({ map: pitShag, side: THREE.BackSide })), 0, -0.35, 0);
  // Carpeted lip around the edge.
  const lip = add(new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.05, 8, 64), lam({ color: 0x6a280c })), 0, 0, 0);
  lip.rotation.x = Math.PI / 2;

  // Built-in seating: separate seat and back cushions, with a gap at the front for the step.
  const corduroy = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#c8901f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = '#a8741a'; g.fillRect(0, y, w, 1.5); }
  });
  corduroy.wrapS = corduroy.wrapT = THREE.RepeatWrapping; corduroy.repeat.set(6, 1);
  const seatMat = lam({ map: corduroy, side: THREE.DoubleSide });
  const backMat = lam({ color: 0x6e3414, side: THREE.DoubleSide });
  const V = (x: number, y: number) => new THREE.Vector2(x, y);
  const seatProfile = [V(2.1, -0.7), V(2.1, -0.36), V(2.13, -0.3), V(2.2, -0.27), V(2.98, -0.27), V(2.98, -0.7)];
  const backProfile = [V(2.68, -0.27), V(2.66, 0.0), V(2.7, 0.1), V(2.8, 0.15), V(2.98, 0.15), V(2.98, -0.27)];
  const opening = 0.75, cushions = 7, seam = 0.025;
  const span = (Math.PI * 2 - opening) / cushions;
  for (let i = 0; i < cushions; i++) {
    const start = opening / 2 + i * span + seam / 2;
    act(add(new THREE.Mesh(new THREE.LatheGeometry(seatProfile, 10, start, span - seam), seatMat)), { go: 'pit' }, clickables);
    add(new THREE.Mesh(new THREE.LatheGeometry(backProfile, 10, start, span - seam), backMat));
  }
  // Throw pillows leaning on the backs.
  const pillowColors = [0xe8a92a, 0xf3e2c0, 0xd0561c, 0x5f6a1f, 0xb5541f, 0xf3e2c0, 0x8a2f1a, 0xe8a92a, 0x5f6a1f, 0xd0561c, 0xf3e2c0];
  const pillowGeo = new THREE.SphereGeometry(0.24, 16, 10);
  pillowColors.forEach((c, i) => {
    const a = opening / 2 + 0.25 + (i / pillowColors.length) * (Math.PI * 2 - opening - 0.4);
    // LatheGeometry angle a sits at (sin a, cos a) in x, z.
    const p = add(new THREE.Mesh(pillowGeo, lam({ color: c })), Math.sin(a) * 2.55, -0.05, Math.cos(a) * 2.55);
    p.scale.set(1, 0.95, 0.42);
    p.lookAt(0, -0.05, 0);
    p.rotateX(-0.25); p.rotateZ((i % 3 - 1) * 0.18);
  });
  // Carpeted step and a round walnut coffee table.
  add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 0.55), lam({ map: pitShag })), 0, -0.525, 2.7);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 40), phong({ color: 0x4a2c16, shininess: 40 })), 0, -0.3, 0);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.34, 32), lam({ color: 0x2e1b0f })), 0, -0.5, 0);

  // --- Lamps -------------------------------------------------------------------------------
  const lavaLamps = [
    new LavaLamp({ wax: 0xff5a1f, liquid: 0xffd25a, body: 0xd9b45a }),
    new LavaLamp({ wax: 0x9d3cff, liquid: 0x3fd0ff, body: 0xb8bcc4 }),
  ];
  // On the coffee table, off the line of sight from the pit seat to the TV.
  add(lavaLamps[0].group, 0.1, -0.27, -0.45).scale.setScalar(1.5);
  // An end table by the window for the second lamp.
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 28), phong({ color: 0x4a2c16, shininess: 40 })), 6.8, 0.62, 3.6);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.6, 12), lam({ color: 0x2e1b0f })), 6.8, 0.3, 3.6);
  add(lavaLamps[1].group, 6.8, 0.64, 3.6).scale.setScalar(1.5);
  for (const l of lavaLamps) scene.add(l.light);
  lavaLamps[0].light.position.set(0.1, 0.3, -0.45);
  lavaLamps[1].light.position.set(6.8, 1.2, 3.6);

  // Arc lamp: marble block, steel arc over the pit, dome shade.
  add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.28), phong({ color: 0xe9e4da, shininess: 60 })), 4.1, 0.16, 2.9);
  const arc = new THREE.CubicBezierCurve3(new THREE.Vector3(4.1, 0.3, 2.9), new THREE.Vector3(4.0, 3.2, 2.6), new THREE.Vector3(1.6, 3.4, 1.0), new THREE.Vector3(0.9, 2.55, 0.6));
  add(new THREE.Mesh(new THREE.TubeGeometry(arc, 48, 0.025, 8, false), phong({ color: 0xc9ccd2, shininess: 90 })));
  const dome = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), phong({ color: 0xd6d9de, shininess: 90, side: THREE.DoubleSide })), 0.9, 2.45, 0.6);
  dome.scale.y = 0.7;
  add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffe6b0 })), 0.9, 2.44, 0.6).rotation.x = Math.PI / 2;

  // Floor lamp in the back-left corner.
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), lam({ color: 0xc9a24a })), -6.9, 0.95, -4.9);
  add(new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.45, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xe8a92a, side: THREE.DoubleSide })), -6.9, 1.95, -4.9);

  // --- Window, curtains, plants, mirror -------------------------------------------------
  const night = canvasTexture(512, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1030'); sky.addColorStop(0.65, '#2a2350'); sky.addColorStop(1, '#a2563a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,240,${0.3 + r() * 0.7})`; g.fillRect(r() * w, r() * h * 0.6, 1.5, 1.5); }
    g.fillStyle = '#f4ecd0'; g.beginPath(); g.arc(400, 60, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#120d1a'; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 50 - Math.sin(x / 70) * 22 - Math.sin(x / 23) * 6);
    g.lineTo(w, h); g.fill();
    for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.7 ? '#ffd27a' : '#fff1c4'; g.fillRect(r() * w, h - 40 + r() * 38, 2, 2); }
  });
  const win = add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.0), new THREE.MeshBasicMaterial({ map: night })), 7.96, 1.75, 0);
  win.rotation.y = -Math.PI / 2;
  const frameMat = lam({ color: 0x3b2312 });
  for (const [h, w, y, z] of [[0.1, 4.4, 2.8, 0], [0.12, 4.4, 0.7, 0], [2.1, 0.1, 1.75, -2.15], [2.1, 0.1, 1.75, 2.15], [2.0, 0.06, 1.75, 0]] as const) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.08, h, w), frameMat), 7.93, y, z);
  }
  const drape = canvasTexture(128, 16, (g, w, h) => {
    for (let x = 0; x < w; x++) { const s = 0.75 + 0.25 * Math.sin(x / 4); g.fillStyle = `rgb(${Math.round(200 * s)},${Math.round(90 * s)},${Math.round(30 * s)})`; g.fillRect(x, 0, 1, h); }
  });
  for (const z of [-2.75, 2.75]) {
    const c = add(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.0), lam({ map: drape, side: THREE.DoubleSide })), 7.88, 1.55, z);
    c.rotation.y = -Math.PI / 2;
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 6.6, 8), lam({ color: 0xc9a24a })), 7.86, 3.06, 0).rotation.x = Math.PI / 2;

  // Macrame hanger with a trailing plant, back-right corner.
  const rope = lam({ color: 0xe9dcc0 });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, top = new THREE.Vector3(6.9, 3.2, -4.9), bot = new THREE.Vector3(6.9 + Math.cos(a) * 0.2, 2.1, -4.9 + Math.sin(a) * 0.2);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, top.distanceTo(bot), 4), rope);
    line.position.copy(top).add(bot).multiplyScalar(0.5); line.lookAt(bot); line.rotateX(Math.PI / 2); scene.add(line);
  }
  add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam({ color: 0xb5541f, side: THREE.DoubleSide })), 6.9, 2.15, -4.9);
  const leaf = lam({ color: 0x4f7a2a });
  const lr = rng(5);
  for (let i = 0; i < 14; i++) {
    const a = lr() * Math.PI * 2, len = 0.3 + lr() * 0.7;
    const s = add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), leaf), 6.9 + Math.cos(a) * 0.22, 2.12 - len / 2, -4.9 + Math.sin(a) * 0.22);
    s.scale.set(0.8, len * 6, 0.8);
  }
  // Potted plant by the TV.
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 20), lam({ color: 0xe9dcc0 })), -7.2, 0.25, 4.6);
  for (let i = 0; i < 11; i++) {
    const a = lr() * Math.PI * 2, tilt = 0.3 + lr() * 0.6;
    const l = add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), leaf), -7.2 + Math.cos(a) * tilt * 0.5, 0.75 + lr() * 0.7, 4.6 + Math.sin(a) * tilt * 0.5);
    l.scale.set(1, 0.18, 0.6); l.rotation.set(tilt, a, 0);
  }

  // Sunburst mirror above the TV.
  const gold = phong({ color: 0xc9a24a, shininess: 80 });
  const sun = new THREE.Group(); sun.position.set(-7.95, 2.35, 0); sun.rotation.y = Math.PI / 2; scene.add(sun);
  sun.add(new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), phong({ color: 0x9fb4c8, shininess: 120 })));
  for (let k = 0; k < 24; k++) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(k % 2 ? 0.34 : 0.5, 0.025, 0.02), gold);
    const a = (k / 24) * Math.PI * 2, r = 0.3 + (k % 2 ? 0.17 : 0.25);
    ray.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.01); ray.rotation.z = a; sun.add(ray);
  }

  // --- Television console on the left wall, facing the pit -----------------------------
  const tvGroup = new THREE.Group(); tvGroup.position.set(-5.4, 0, 0); tvGroup.rotation.y = Math.PI / 2; scene.add(tvGroup);
  const cab = act(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 0.9), lam({ map: wood })), { go: 'tv' }, clickables);
  cab.position.set(0, 0.75, 0); tvGroup.add(cab);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.12, 0.04), lam({ color: 0x111111 })); bez.position.set(-0.3, 0.8, 0.45); tvGroup.add(bez);
  const screenSize: [number, number] = [1.45, 1.0];
  const screen = act(new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ color: 0x000000 })), { tv: 'screen' }, clickables);
  screen.position.set(-0.3, 0.8, 0.472); tvGroup.add(screen);
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ transparent: true }));
  overlay.position.set(-0.3, 0.8, 0.476); tvGroup.add(overlay);
  overlay.raycast = () => {};
  const dial = act(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 20), lam({ color: 0xe8a92a })), { tv: 'dial' }, clickables);
  dial.rotation.x = Math.PI / 2; dial.position.set(0.8, 1.0, 0.48); tvGroup.add(dial);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.12), lam({ color: 0x1d120b })); tick.position.set(0, 0.04, -0.06); dial.add(tick);
  const vol = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16), lam({ color: 0xcdb79a })); vol.rotation.x = Math.PI / 2; vol.position.set(0.8, 0.6, 0.47); tvGroup.add(vol);
  for (const [x, z] of [[-1.05, -0.3], [1.05, -0.3], [-1.05, 0.3], [1.05, 0.3]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), lam({ color: 0x2a160b })); l.position.set(x, 0.09, z); tvGroup.add(l);
  }

  // --- Record wall: one ledge per row, sleeves leaning on it ----------------------------
  const sleeves: THREE.Mesh[] = [];
  const sleeveHomes: Pose[] = [];
  const SIZE = 0.56, STEP = 0.7, TOP = 2.62, ROW_GAP = 0.7;
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.07, 0, 0));
  const sleeveGeo = new THREE.PlaneGeometry(SIZE, SIZE);
  WALL.forEach((row, r) => {
    const y = TOP - r * ROW_GAP;
    add(new THREE.Mesh(new THREE.BoxGeometry(STEP * PER_ROW + 0.2, 0.035, 0.12), lam({ color: 0x3b2312 })), 0, y - SIZE / 2 - 0.02, -5.92);
    add(new THREE.Mesh(new THREE.BoxGeometry(STEP * PER_ROW + 0.2, 0.05, 0.015), lam({ color: 0x2e1b0f })), 0, y - SIZE / 2 - 0.0, -5.86);
    // Brass plaque with the row's name at the left end of the ledge.
    const plaque = canvasTexture(512, 64, (g, w, h) => {
      g.fillStyle = '#c9a24a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8a6a2a'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
      const text = row.name.toUpperCase();
      let size = 34;
      do { g.font = `bold ${size}px Georgia, serif`; size -= 2; } while (g.measureText(text).width > w - 36 && size > 12);
      g.fillStyle = '#2e1b0f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
    });
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1125), lam({ map: plaque })), -(STEP * PER_ROW) / 2 - 0.55, y - SIZE / 2 + 0.04, -5.95);
    for (let c = 0; c < PER_ROW; c++) {
      const slot = r * PER_ROW + c;
      const m = act(new THREE.Mesh(sleeveGeo, lam({ color: 0xffffff, side: THREE.DoubleSide })), { go: 'wall' }, clickables);
      const home = { pos: new THREE.Vector3(-((PER_ROW - 1) * STEP) / 2 + c * STEP, y, -5.9), quat: lean.clone() };
      m.position.copy(home.pos); m.quaternion.copy(home.quat); scene.add(m);
      m.userData.slot = slot;
      sleeves.push(m); sleeveHomes.push(home);
    }
  });

  // --- Hi-fi credenza: speakers, receiver, turntable --------------------------------------
  const walnut = lam({ map: wood });
  add(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 0.62), walnut), 0, 0.45, -5.6);
  for (const x of [-1.7, 1.7]) for (const z of [-5.82, -5.38]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.2, 8), lam({ color: 0x1d120b })), x, 0.1, z);
  for (const x of [-0.9, 0, 0.9]) add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.4, 0.01), lam({ color: 0x4a2c16 })), x, 0.45, -5.285);
  const grille = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#3a2a1e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { g.fillStyle = 'rgba(255,220,170,.06)'; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
  });
  grille.wrapS = grille.wrapT = THREE.RepeatWrapping; grille.repeat.set(3, 5);
  for (const x of [-2.35, 2.35]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 0.42), walnut), x, 0.525, -5.7);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9), lam({ map: grille })), x, 0.54, -5.485);
  }
  // Receiver with a glowing tuning dial.
  const tuner = canvasTexture(256, 32, (g, w, h) => {
    g.fillStyle = '#1a0f05'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb648'; g.font = '11px ui-monospace, monospace';
    [88, 92, 96, 100, 104, 108].forEach((f, i) => g.fillText(String(f), 14 + i * 40, 20));
    g.fillStyle = '#ff4a1a'; g.fillRect(150, 4, 2, 24);
  });
  add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.42), phong({ color: 0xc0c4c8, shininess: 70 })), 1.15, 0.78, -5.62);
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.06), new THREE.MeshBasicMaterial({ map: tuner })), 1.05, 0.8, -5.405);
  for (const x of [1.4, 1.5]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), lam({ color: 0x222222 })), x, 0.79, -5.4).rotation.x = Math.PI / 2;

  // Turntable.
  const deckGroup = new THREE.Group(); deckGroup.position.set(-0.15, 0.7, -5.58); scene.add(deckGroup);
  const plinth = act(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.6), walnut), { deck: 'body' }, clickables);
  plinth.position.set(0, 0.05, 0); deckGroup.add(plinth);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.008, 0.56), phong({ color: 0xb9bdc2, shininess: 60 }));
  plate.position.set(0, 0.104, 0); deckGroup.add(plate);
  const platterCenter = new THREE.Vector3(-0.1, 0.12, 0.0);
  const strobe = canvasTexture(256, 8, (g, w, h) => { g.fillStyle = '#c7cbd0'; g.fillRect(0, 0, w, h); g.fillStyle = '#555'; for (let x = 0; x < w; x += 4) g.fillRect(x, 2, 2, 4); });
  const platter = act(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 64), [phong({ map: strobe, shininess: 80 }), lam({ color: 0x1a1a1a }), lam({ color: 0x1a1a1a })]), { deck: 'body' }, clickables);
  platter.position.copy(platterCenter); deckGroup.add(platter);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), phong({ color: 0xdddddd }));
  spindle.position.set(0, 0.025, 0); platter.add(spindle);
  const record = act(new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.006, 96), [phong({ color: 0x111111, shininess: 60 }), phong({ color: 0x111111, shininess: 60 }), phong({ color: 0x111111 })]), { deck: 'groove' }, clickables);
  record.position.set(0, 0.016, 0); record.visible = false; platter.add(record);

  // Tonearm: pivot base, then yaw, then lift, then the arm itself along +x.
  const armPivot = new THREE.Vector3(0.28, 0.165, -0.2), armLength = 0.36;
  const metal = phong({ color: 0xd8dbe0, shininess: 100 });
  const pivotBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 20), phong({ color: 0x2a2a2a, shininess: 50 }));
  pivotBase.position.set(armPivot.x, 0.135, armPivot.z); deckGroup.add(pivotBase);
  const armYaw = new THREE.Group(); armYaw.position.copy(armPivot); deckGroup.add(armYaw);
  const armLift = new THREE.Group(); armYaw.add(armLift);
  const rod = act(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, armLength, 8), metal), { deck: 'arm' }, clickables);
  rod.rotation.z = Math.PI / 2; rod.position.set(armLength / 2, 0, 0); armLift.add(rod);
  const head = act(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.03), phong({ color: 0x222222, shininess: 40 })), { deck: 'arm' }, clickables);
  head.position.set(armLength, -0.008, 0); armLift.add(head);
  const stylus = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.006), metal); stylus.position.set(armLength, -0.018, 0); armLift.add(stylus);
  const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 16), phong({ color: 0x333333, shininess: 50 }));
  weight.rotation.z = Math.PI / 2; weight.position.set(-0.06, 0, 0); armLift.add(weight);
  const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), metal); rest.position.set(0.363, 0.13, 0.057); // under the arm when it is parked (72 degrees) deckGroup.add(rest);

  // Start/stop button with a light.
  const startLight = new THREE.MeshBasicMaterial({ color: 0x401008 });
  const startButton = act(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.04), startLight), { deck: 'start' }, clickables);
  startButton.position.set(0.32, 0.115, 0.22); deckGroup.add(startButton);
  for (const x of [0.2, 0.25]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.03), lam({ color: 0xcfcfcf })); b.position.set(x, 0.112, 0.23); deckGroup.add(b); }

  // The playing record's sleeve leans against the front of the credenza, below the turntable.
  const sleeveStand: Pose = { pos: new THREE.Vector3(-0.15, SIZE / 2 - 0.01, -5.2), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, 0, 0)) };

  return {
    scene, clickables,
    tv: { group: tvGroup, screen, overlay, dial, screenSize },
    sleeves, sleeveHomes,
    deck: { group: deckGroup, platterCenter, platter, record, armYaw, armLift, armPivot, armLength, startButton, startLight, sleeveStand },
    lavaLamps,
  };
}

export const STATIONS: Record<StationName, { pos: THREE.Vector3; look: THREE.Vector3; hint: string }> = {
  room: { pos: new THREE.Vector3(0, 2.1, 5.4), look: new THREE.Vector3(0, 0.4, -2), hint: 'The living room. The pit is in the middle, the TV on the left, records and the turntable on the back wall.' },
  pit: { pos: new THREE.Vector3(1.9, 0.5, 1.0), look: new THREE.Vector3(-5.4, 0.85, 0), hint: 'In the pit, facing the TV. Tap the screen to change the channel.' },
  tv: { pos: new THREE.Vector3(-2.7, 0.95, 0), look: new THREE.Vector3(-5.4, 0.78, 0), hint: 'Tap the screen or the gold dial to change channel. Everyone on a channel sees the same second.' },
  wall: { pos: new THREE.Vector3(0, 1.85, -1.7), look: new THREE.Vector3(0, 1.75, -6), hint: 'The record wall. Tap a sleeve to take it down and look at it.' },
  // Aimed a little right of the turntable so the panel on the right does not cover the tonearm.
  deck: { pos: new THREE.Vector3(0.3, 1.62, -4.3), look: new THREE.Vector3(0.28, 0.66, -5.6), hint: 'The turntable. Tap the record to drop the needle on a song, then press the red button to start.' },
};
