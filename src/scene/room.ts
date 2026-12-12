import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LavaLamp } from './lava-lamp';
import { PER_ROW, WALL } from '../wall/crate';
import { artGlassTexture, canvasTexture, concreteTexture, rng, shagMaps, shagPile, stoneTexture, woodTexture } from './textures';

/**
 * The living room: a 1970s conversation pit inside a house that borrows from
 * Frank Lloyd Wright. Wright's ideas used here: the hearth at the centre (a
 * stone fireplace with a cantilevered hearth), strong horizontal lines
 * (board-and-batten walls, a continuous wood band at door height, long record
 * ledges), natural materials (wood, stone), Cherokee red floors, built-in
 * seating, and art glass windows. The 70s layer sits on top: shag, the pit,
 * lava lamps and an arc lamp. The TV is a 1950s hand-me-down, because not
 * everything in a 70s house was new.
 */

export type Action =
  | { go: StationName }
  | { tv: 'dial' | 'screen' | 'power' }
  | { record: number }
  | { deck: 'body' | 'groove' | 'arm' | 'start' };

export type StationName = 'room' | 'pit' | 'tv' | 'wall' | 'deck';

export interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; scale?: number }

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
  /** The easel on the credenza where the playing record's sleeve stands. */
  sleeveStand: Pose;
}

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; power: THREE.Mesh; screenSize: [number, number] };
  sleeves: THREE.Mesh[];
  sleeveHomes: Pose[];
  deck: DeckParts;
  lavaLamps: LavaLamp[];
  /** Show only the first n shag layers (drops pile on slow machines). */
  setPile(n: number): void;
  /** Per-frame animation for the fire. t in milliseconds. */
  animate(t: number, still: boolean): void;
}

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
const phong = (o: THREE.MeshPhongMaterialParameters) => new THREE.MeshPhongMaterial(o);

function act<T extends THREE.Object3D>(o: T, a: Action, list: THREE.Object3D[]): T {
  o.userData.action = a;
  list.push(o);
  return o;
}

/** A rounded rectangle path centred on 0,0. */
function roundRect(s: THREE.Shape | THREE.Path, w: number, h: number, r: number): void {
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
}

/** Box with wood grain scaled to its size, so the grain is not stretched. */
function woodBox(w: number, h: number, d: number, tex: THREE.Texture, tint = 0xffffff): THREE.Mesh {
  const t = tex.clone(); t.repeat.set(Math.max(w, d) / 1.6, Math.max(h, 0.2) / 1.6); t.needsUpdate = true;
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam({ map: t, color: tint }));
}

export function buildRoom(opts: { pileLayers: number }): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x140c07);
  const clickables: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T => { o.position.set(x, y, z); scene.add(o); return o; };
  const animations: ((t: number, still: boolean) => void)[] = [];

  // Light: a low warm fill, the arc lamp over the pit, the Prairie lamp, the fire, moonlight.
  scene.add(new THREE.AmbientLight(0xffe2b8, 0.5));
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x3a1a0a, 0.5));
  add(new THREE.PointLight(0xffb060, 24, 9, 1.4), 0.9, 2.2, 0.6); // arc lamp
  add(new THREE.PointLight(0xffc070, 7, 10, 1.6), 0, 2.9, -3.6); // over the record wall
  add(new THREE.PointLight(0xffa860, 7, 7, 1.6), -6.9, 1.6, -4.9); // Prairie lamp
  add(new THREE.PointLight(0x7f9cff, 3, 6, 1.6), 7.0, 1.6, 2.7); // moonlight through the glass

  // --- Materials ------------------------------------------------------------------------
  const cypress = woodTexture({ tones: ['#a0663a', '#93592f', '#a96f40', '#9a6236'], grain: '#4a2a14', boards: 4, seed: 3 });
  const walnut = woodTexture({ tones: ['#5e3a20'], grain: '#24130a', seed: 8 });
  const teak = woodTexture({ tones: ['#8a5428'], grain: '#3c1f0c', seed: 12 });
  const mahogany = woodTexture({ tones: ['#6a2e18'], grain: '#2a0f06', seed: 17 });
  const darkTrim = lam({ color: 0x3a2112 });

  // --- Floor: Cherokee red concrete, a deep shag rug, the pit -------------------------------
  const fsh = new THREE.Shape();
  fsh.moveTo(-8, -6); fsh.lineTo(8, -6); fsh.lineTo(8, 6); fsh.lineTo(-8, 6); fsh.lineTo(-8, -6);
  const hole = new THREE.Path(); hole.absarc(0, 0, 3, 0, Math.PI * 2, true); fsh.holes.push(hole);
  const concrete = concreteTexture(); concrete.repeat.set(1 / 1.2, 1 / 1.2);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(fsh, 48), phong({ map: concrete, shininess: 35, specular: 0x302018 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // The rug: rounded rectangle around the pit, thick shag pile.
  const rugShape = new THREE.Shape(); roundRect(rugShape, 10.4, 8.6, 0.6);
  const rugHole = new THREE.Path(); rugHole.absarc(0, 0, 3.0, 0, Math.PI * 2, true); rugShape.holes.push(rugHole);
  const rug = shagPile(new THREE.ShapeGeometry(rugShape, 48), shagMaps(['#b99561', '#d9bb84', '#c7a46c', '#e6cf9f', '#a8834f'], 7), 1 / 0.9, opts.pileLayers, 0.06);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, 0.2); scene.add(rug);
  const piles: THREE.Group[] = [rug];

  // The conversation pit: rust shag floor and walls, carpeted lip.
  const pitMaps = shagMaps(['#6e2a0e', '#8a3a15', '#7a3010', '#a2461b', '#5e220a'], 11);
  const pitFloor = shagPile(new THREE.CircleGeometry(3, 48), pitMaps, 1 / 0.9, opts.pileLayers, 0.05);
  pitFloor.rotation.x = -Math.PI / 2; add(pitFloor, 0, -0.7, 0);
  piles.push(pitFloor);
  const pitHit = act(new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshBasicMaterial({ visible: false })), { go: 'pit' }, clickables);
  pitHit.rotation.x = -Math.PI / 2; add(pitHit, 0, -0.65, 0);
  const pitWallTex = pitMaps.color.clone(); pitWallTex.repeat.set(20, 0.8); pitWallTex.needsUpdate = true;
  add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.7, 64, 1, true), lam({ map: pitWallTex, color: 0x9a9a9a, side: THREE.BackSide })), 0, -0.35, 0);
  add(new THREE.Mesh(new THREE.TorusGeometry(3.03, 0.06, 8, 64), lam({ color: 0x6a280c })), 0, 0.03, 0).rotation.x = Math.PI / 2;

  // Built-in seating: separate seat and back cushions, with a gap at the front for the step.
  const corduroy = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#c8901f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = '#a8741a'; g.fillRect(0, y, w, 1.5); }
  });
  corduroy.repeat.set(6, 1);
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
  const pillowColors = [0xe8a92a, 0xf3e2c0, 0xd0561c, 0x5f6a1f, 0xb5541f, 0xf3e2c0, 0x8a2f1a, 0xe8a92a, 0x5f6a1f, 0xd0561c, 0xf3e2c0];
  const pillowGeo = new THREE.SphereGeometry(0.24, 16, 10);
  pillowColors.forEach((c, i) => {
    const a = opening / 2 + 0.25 + (i / pillowColors.length) * (Math.PI * 2 - opening - 0.4);
    const p = add(new THREE.Mesh(pillowGeo, lam({ color: c })), Math.sin(a) * 2.55, -0.05, Math.cos(a) * 2.55);
    p.scale.set(1, 0.95, 0.42);
    p.lookAt(0, -0.05, 0);
    p.rotateX(-0.25); p.rotateZ((i % 3 - 1) * 0.18);
  });
  add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 0.55), lam({ map: pitMaps.color, color: 0x9a9a9a })), 0, -0.525, 2.7);
  // Round walnut coffee table.
  const tableTop = walnut.clone(); tableTop.repeat.set(1, 1); tableTop.needsUpdate = true;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 48), [lam({ color: 0x3a2112 }), phong({ map: tableTop, shininess: 50 }), lam({ color: 0x3a2112 })]), 0, -0.3, 0);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.34, 32), darkTrim), 0, -0.5, 0);

  // --- Walls: horizontal board-and-batten, wood bands, wood ceiling ----------------------
  const wall = (w: number, x: number, z: number, ry: number) => {
    const t = cypress.clone(); t.repeat.set(w / 4, 3); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), lam({ map: t })); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  wall(16, 0, -6, 0); wall(12, -8, 0, Math.PI / 2); wall(12, 8, 0, -Math.PI / 2); wall(16, 0, 6, Math.PI);
  const ceilTex = cypress.clone(); ceilTex.repeat.set(4, 6); ceilTex.needsUpdate = true;
  add(new THREE.Mesh(new THREE.PlaneGeometry(16, 12), lam({ map: ceilTex, color: 0x6a5040 })), 0, 3.2, 0).rotation.x = Math.PI / 2;
  for (let x = -6; x <= 6; x += 2.4) add(woodBox(0.22, 0.2, 12, walnut), x, 3.1, 0);
  // The band at door height and the frieze under the ceiling, on the side and front walls.
  for (const y of [2.1, 2.98]) {
    for (const [len, x, z, ry] of [[12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2], [16, 0, 5.98, 0]] as const) {
      const b = add(new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.04), darkTrim), x, y, z); b.rotation.y = ry;
    }
  }
  for (const [w, x, z, ry] of [[16, 0, -5.98, 0], [12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2]] as const) {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.03), darkTrim), x, 0.06, z); b.rotation.y = ry;
  }
  add(woodBox(1.0, 2.1, 0.05, teak, 0xd06030), 0, 1.05, 5.97);

  // --- The hearth: a stone mass on the right wall with a cantilevered stone hearth --------
  const stone = stoneTexture();
  const stoneMat = (w: number, h: number) => { const t = stone.clone(); t.repeat.set(w / 1.4, h / 1.4); t.needsUpdate = true; return lam({ map: t, bumpMap: t, bumpScale: 2 }); };
  const stoneBox = (dx: number, h: number, dz: number, x: number, y: number, z: number, tint?: number) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(dx, h, dz), stoneMat(dz, h)), x, y, z);
    if (tint) (m.material as THREE.MeshLambertMaterial).color.setHex(tint);
    return m;
  };
  const FX = 7.35; // the stone face
  stoneBox(0.65, 1.25, 1.0, FX + 0.325, 0.625, -1.1); // left pier
  stoneBox(0.65, 1.25, 1.0, FX + 0.325, 0.625, 1.1); // right pier
  stoneBox(0.65, 1.95, 3.2, FX + 0.325, 2.225, 0); // above the opening, to the ceiling
  stoneBox(0.2, 0.85, 1.2, 7.9, 0.825, 0, 0x4a3c32); // sooty back of the firebox
  stoneBox(0.6, 0.4, 1.2, FX + 0.3, 0.2, 0, 0x6a5a4a); // firebox floor
  for (const z of [-0.6, 0.6]) stoneBox(0.5, 0.85, 0.02, FX + 0.3, 0.825, z, 0x3a2e26); // firebox sides
  stoneBox(0.62, 0.1, 4.2, FX - 0.21, 0.35, 0); // hearth slab, longer than the mass
  // Logs and fire.
  const logMat = lam({ color: 0x3a2412 });
  for (const [z, ry] of [[-0.15, 0.3], [0.15, -0.3]] as const) {
    const log = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 10), logMat), FX + 0.3, 0.47, z);
    log.rotation.set(Math.PI / 2, 0, ry); // lying along the firebox, a little crossed
  }
  const flameTex = canvasTexture(64, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h * 0.85, 2, w / 2, h * 0.7, h * 0.7);
    grad.addColorStop(0, 'rgba(255,240,180,1)'); grad.addColorStop(0.3, 'rgba(255,160,40,.9)'); grad.addColorStop(0.7, 'rgba(200,60,10,.4)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(w * 0.1, h); g.quadraticCurveTo(0, h * 0.4, w / 2, 0); g.quadraticCurveTo(w, h * 0.4, w * 0.9, h); g.fill();
  });
  flameTex.wrapS = flameTex.wrapT = THREE.ClampToEdgeWrapping;
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const f = add(new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.5), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), FX + 0.3 - i * 0.02, 0.7, -0.36 + i * 0.18);
    f.rotation.y = -Math.PI / 2 + (i % 2 ? 0.4 : -0.4);
    flames.push(f);
  }
  const fireLight = add(new THREE.PointLight(0xff8a30, 8, 7, 1.5), FX - 0.4, 0.8, 0);
  const fr = rng(77);
  const flick = flames.map(() => ({ a: fr() * 6, b: 0.8 + fr() * 1.5 }));
  animations.push((t, still) => {
    const s = still ? 0 : t / 1000;
    flames.forEach((f, i) => {
      const k = flick[i];
      f.scale.y = 0.8 + 0.3 * Math.sin(s * 7 * k.b + k.a) + 0.15 * Math.sin(s * 13 + k.a);
      f.scale.x = 0.9 + 0.1 * Math.sin(s * 5 + k.a);
      f.position.y = 0.48 + 0.25 * f.scale.y;
    });
    fireLight.intensity = 7 + 1.5 * Math.sin(s * 11) + Math.sin(s * 23 + 1);
  });

  // --- Art glass windows on each side of the hearth ------------------------------------------
  for (const [z, seed] of [[-2.75, 5], [2.75, 6]] as const) {
    const g = add(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.35), new THREE.MeshBasicMaterial({ map: artGlassTexture(seed) })), 7.965, 1.425, z);
    g.rotation.y = -Math.PI / 2;
    for (const [h, w, y, dz] of [[0.06, 1.36, 2.1, 0], [0.08, 1.36, 0.73, 0], [1.43, 0.06, 1.425, -0.63], [1.43, 0.06, 1.425, 0.63]] as const) {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.07, h, w), darkTrim), 7.94, y, z + dz);
    }
  }

  // --- Lamps ----------------------------------------------------------------------------------
  const lavaLamps = [
    new LavaLamp({ wax: 0xff5a1f, liquid: 0xffd25a, body: 0xd9b45a }),
    new LavaLamp({ wax: 0x9d3cff, liquid: 0x3fd0ff, body: 0xb8bcc4 }),
  ];
  // On the coffee table, off the line of sight from the pit seat to the TV.
  add(lavaLamps[0].group, 0.1, -0.27, -0.45).scale.setScalar(1.5);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 28), phong({ color: 0x4a2c16, shininess: 40 })), 6.6, 0.62, 3.9);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.6, 12), darkTrim), 6.6, 0.3, 3.9);
  add(lavaLamps[1].group, 6.6, 0.64, 3.9).scale.setScalar(1.5);
  for (const l of lavaLamps) scene.add(l.light);
  lavaLamps[0].light.position.set(0.1, 0.3, -0.45);
  lavaLamps[1].light.position.set(6.6, 1.2, 3.9);

  // Arc lamp: marble block, steel arc over the pit, dome shade.
  add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.28), phong({ color: 0xe9e4da, shininess: 60 })), 4.1, 0.2, 2.9);
  const arc = new THREE.CubicBezierCurve3(new THREE.Vector3(4.1, 0.3, 2.9), new THREE.Vector3(4.0, 3.2, 2.6), new THREE.Vector3(1.6, 3.4, 1.0), new THREE.Vector3(0.9, 2.55, 0.6));
  add(new THREE.Mesh(new THREE.TubeGeometry(arc, 48, 0.025, 8, false), phong({ color: 0xc9ccd2, shininess: 90 })));
  const dome = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), phong({ color: 0xd6d9de, shininess: 90, side: THREE.DoubleSide })), 0.9, 2.45, 0.6);
  dome.scale.y = 0.7;
  add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffe6b0 })), 0.9, 2.44, 0.6).rotation.x = Math.PI / 2;

  // Prairie floor lamp: square oak post and three stacked square shades with amber glass.
  add(woodBox(0.36, 0.06, 0.36, teak), -6.9, 0.03, -4.9);
  add(woodBox(0.06, 1.55, 0.06, teak), -6.9, 0.8, -4.9);
  const glass = new THREE.MeshBasicMaterial({ color: 0xf0b050, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  for (const [s, y] of [[0.5, 1.2], [0.4, 1.45], [0.3, 1.66]] as const) {
    for (let k = 0; k < 4; k++) {
      const p = add(new THREE.Mesh(new THREE.PlaneGeometry(s, 0.12), glass), -6.9 + Math.sin(k * Math.PI / 2) * s / 2, y, -4.9 + Math.cos(k * Math.PI / 2) * s / 2);
      p.rotation.y = k * Math.PI / 2;
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.02, s + 0.04), darkTrim), -6.9, y + 0.07, -4.9);
    add(new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.02, s + 0.04), darkTrim), -6.9, y - 0.07, -4.9);
  }

  // --- Plants -----------------------------------------------------------------------------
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
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 20), lam({ color: 0xe9dcc0 })), -7.2, 0.25, 4.6);
  for (let i = 0; i < 11; i++) {
    const a = lr() * Math.PI * 2, tilt = 0.3 + lr() * 0.6;
    const l = add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), leaf), -7.2 + Math.cos(a) * tilt * 0.5, 0.75 + lr() * 0.7, 4.6 + Math.sin(a) * tilt * 0.5);
    l.scale.set(1, 0.18, 0.6); l.rotation.set(tilt, a, 0);
  }

  // Sunburst mirror on the wall behind the TV.
  const gold = phong({ color: 0xc9a24a, shininess: 80 });
  const sun = new THREE.Group(); sun.position.set(-7.95, 2.45, 0); sun.rotation.y = Math.PI / 2; scene.add(sun);
  sun.add(new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), phong({ color: 0x9fb4c8, shininess: 120 })));
  for (let k = 0; k < 24; k++) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(k % 2 ? 0.34 : 0.5, 0.025, 0.02), gold);
    const a = (k / 24) * Math.PI * 2, r = 0.3 + (k % 2 ? 0.17 : 0.25);
    ray.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.01); ray.rotation.z = a; sun.add(ray);
  }

  // --- The 1950s television, on splayed legs with rabbit ears --------------------------------
  const tvGroup = new THREE.Group(); tvGroup.position.set(-5.4, 0, 0); tvGroup.rotation.y = Math.PI / 2; scene.add(tvGroup);
  const tvAdd = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); tvGroup.add(o); return o; };
  const LEG = 0.3, CW = 1.45, CH = 1.15, CD = 0.7, FRONT = CD / 2;
  const cabTex = mahogany.clone(); cabTex.repeat.set(1, 1); cabTex.needsUpdate = true;
  act(tvAdd(new THREE.Mesh(new RoundedBoxGeometry(CW, CH, CD, 4, 0.06), phong({ map: cabTex, shininess: 45, specular: 0x2a1a10 })), 0, LEG + CH / 2, 0), { go: 'tv' }, clickables);
  for (const [x, z] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]] as const) {
    const leg = tvAdd(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.014, LEG + 0.04, 10), darkTrim), x * 1.05, LEG / 2, z * 1.1);
    leg.rotation.set(z * 0.5, 0, -x * 0.25);
    tvAdd(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.04, 8), gold), x * 1.09, 0.02, z * 1.16);
  }
  const screenSize: [number, number] = [0.84, 0.63];
  const SX = -0.17, SY = LEG + 0.74;
  const screen = act(new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ color: 0x000000 })), { tv: 'screen' }, clickables);
  tvAdd(screen, SX, SY, FRONT + 0.002);
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ transparent: true }));
  tvAdd(overlay, SX, SY, FRONT + 0.004);
  overlay.raycast = () => {};
  // Rounded-corner mask over the tube, with a thin gold trim.
  const mask = new THREE.Shape(); roundRect(mask, 1.0, 0.78, 0.05);
  const maskHole = new THREE.Path(); roundRect(maskHole, screenSize[0], screenSize[1], 0.08); mask.holes.push(maskHole);
  tvAdd(new THREE.Mesh(new THREE.ShapeGeometry(mask, 12), phong({ color: 0x1c130c, shininess: 60 })), SX, SY, FRONT + 0.006).raycast = () => {};
  const trim = new THREE.Shape(); roundRect(trim, screenSize[0] + 0.035, screenSize[1] + 0.035, 0.095);
  const trimHole = new THREE.Path(); roundRect(trimHole, screenSize[0], screenSize[1], 0.08); trim.holes.push(trimHole);
  tvAdd(new THREE.Mesh(new THREE.ShapeGeometry(trim, 12), gold), SX, SY, FRONT + 0.008).raycast = () => {};
  // Channel dial with its number ring, and the pull-on volume knob.
  const ring = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#d9c9a0'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1a10'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let c = 2; c <= 13; c++) { const a = -Math.PI / 2 + (c - 2) / 12 * Math.PI * 2; g.fillText(String(c), w / 2 + Math.cos(a) * 100, h / 2 + Math.sin(a) * 100); }
  });
  ring.wrapS = ring.wrapT = THREE.ClampToEdgeWrapping;
  tvAdd(new THREE.Mesh(new THREE.CircleGeometry(0.14, 40), lam({ map: ring })), 0.5, SY + 0.14, FRONT + 0.003);
  const dial = act(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 24), phong({ color: 0x2a1a10, shininess: 70 })), { tv: 'dial' }, clickables);
  dial.rotation.x = Math.PI / 2; tvAdd(dial, 0.5, SY + 0.14, FRONT + 0.03);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.09), gold); tick.position.set(0, 0.031, -0.035); dial.add(tick);
  const power = act(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 20), phong({ color: 0xe8dcc0, shininess: 70 })), { tv: 'power' }, clickables);
  power.rotation.x = Math.PI / 2; tvAdd(power, 0.5, SY - 0.2, FRONT + 0.025);
  // Speaker grille under the screen.
  const cloth = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#7a6040'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? 'rgba(0,0,0,.18)' : 'rgba(255,230,170,.12)'; g.fillRect(x, 0, 1, h); }
    for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, w, 1); }
    const r = rng(9); for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(230,190,90,.5)'; g.fillRect(r() * w, r() * h, 1, 1); }
  });
  tvAdd(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.24), lam({ map: cloth })), 0, LEG + 0.18, FRONT + 0.002);
  for (const y of [LEG + 0.31, LEG + 0.05]) tvAdd(new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.012, 0.01), gold), 0, y, FRONT + 0.006);
  // Rabbit ears.
  tvAdd(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), phong({ color: 0x2a1a10, shininess: 60 })), 0.2, LEG + CH, -0.05);
  for (const s of [-1, 1]) {
    const rod = new THREE.Group(); rod.position.set(0.2, LEG + CH + 0.05, -0.05); rod.rotation.set(-0.2, 0, s * 0.62); tvGroup.add(rod);
    const len = 0.78;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, len, 6), phong({ color: 0xdadde2, shininess: 100 })); m.position.y = len / 2; rod.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), phong({ color: 0xdadde2 })); tip.position.y = len; rod.add(tip);
  }

  // --- Record wall: one ledge per row, sleeves leaning on it ------------------------------
  const sleeves: THREE.Mesh[] = [];
  const sleeveHomes: Pose[] = [];
  const SIZE = 0.56, STEP = 0.7, TOP = 2.66, ROW_GAP = 0.66;
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.07, 0, 0));
  const sleeveGeo = new THREE.PlaneGeometry(SIZE, SIZE);
  WALL.forEach((row, r) => {
    const y = TOP - r * ROW_GAP;
    add(woodBox(STEP * PER_ROW + 0.2, 0.035, 0.12, walnut), 0, y - SIZE / 2 - 0.02, -5.92);
    add(new THREE.Mesh(new THREE.BoxGeometry(STEP * PER_ROW + 0.2, 0.05, 0.015), darkTrim), 0, y - SIZE / 2, -5.86);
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

  // --- Hi-fi credenza: low and long, with speakers, receiver, easel and turntable ----------
  const TOPY = 0.62;
  add(woodBox(3.6, 0.44, 0.62, walnut), 0, 0.4, -5.6);
  add(woodBox(3.7, 0.03, 0.66, walnut), 0, TOPY - 0.015, -5.6); // top overhangs, Wright-style
  for (const x of [-1.7, 1.7]) for (const z of [-5.82, -5.38]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.18, 8), darkTrim), x, 0.09, z);
  for (const x of [-0.9, 0, 0.9]) add(woodBox(0.86, 0.36, 0.01, teak), x, 0.4, -5.285);
  const grille = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#3a2a1e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { g.fillStyle = 'rgba(255,220,170,.06)'; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
  });
  grille.repeat.set(3, 5);
  for (const x of [-2.35, 2.35]) {
    add(woodBox(0.62, 1.0, 0.42, walnut), x, 0.5, -5.7);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.84), lam({ map: grille })), x, 0.52, -5.485);
  }
  // Receiver with a glowing tuning dial.
  const tuner = canvasTexture(256, 32, (g, w, h) => {
    g.fillStyle = '#1a0f05'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb648'; g.font = '11px ui-monospace, monospace';
    [88, 92, 96, 100, 104, 108].forEach((f, i) => g.fillText(String(f), 14 + i * 40, 20));
    g.fillStyle = '#ff4a1a'; g.fillRect(150, 4, 2, 24);
  });
  tuner.wrapS = tuner.wrapT = THREE.ClampToEdgeWrapping;
  add(woodBox(0.8, 0.16, 0.42, teak), 1.15, TOPY + 0.08, -5.62);
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.06), new THREE.MeshBasicMaterial({ map: tuner })), 1.05, TOPY + 0.1, -5.405);
  for (const x of [1.4, 1.5]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), lam({ color: 0x222222 })), x, TOPY + 0.09, -5.4).rotation.x = Math.PI / 2;

  // Easel for the sleeve of the record that is playing.
  const EZ = -0.9, tilt = 0.3, SS = 0.75;
  add(woodBox(0.48, 0.03, 0.06, teak), EZ, TOPY + 0.015, -5.44);
  add(woodBox(0.48, 0.04, 0.012, teak), EZ, TOPY + 0.04, -5.415);
  const back = add(woodBox(0.06, 0.44, 0.02, teak), EZ, TOPY + 0.2, -5.6); back.rotation.x = -tilt;
  const sleeveStand: Pose = {
    pos: new THREE.Vector3(EZ, TOPY + 0.035 + (SIZE * SS / 2) * Math.cos(tilt), -5.44 - (SIZE * SS / 2) * Math.sin(tilt) - 0.02),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, 0, 0)),
    scale: SS,
  };

  // Turntable.
  const deckGroup = new THREE.Group(); deckGroup.position.set(-0.15, TOPY, -5.58); scene.add(deckGroup);
  const plinth = act(woodBox(0.9, 0.1, 0.6, walnut), { deck: 'body' }, clickables);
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
  const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), metal); rest.position.set(0.363, 0.13, 0.057); deckGroup.add(rest); // under the parked arm

  const startLight = new THREE.MeshBasicMaterial({ color: 0x401008 });
  const startButton = act(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.04), startLight), { deck: 'start' }, clickables);
  startButton.position.set(0.32, 0.115, 0.22); deckGroup.add(startButton);
  for (const x of [0.2, 0.25]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.03), lam({ color: 0xcfcfcf })); b.position.set(x, 0.112, 0.23); deckGroup.add(b); }

  return {
    scene, clickables,
    tv: { group: tvGroup, screen, overlay, dial, power, screenSize },
    sleeves, sleeveHomes,
    deck: { group: deckGroup, platterCenter, platter, record, armYaw, armLift, armPivot, armLength, startButton, startLight, sleeveStand },
    lavaLamps,
    animate: (t, still) => animations.forEach((f) => f(t, still)),
    setPile: (n) => {
      const step = n > 0 ? Math.ceil(opts.pileLayers / n) : Infinity;
      piles.forEach((g) => g.children.forEach((c, i) => { c.visible = i === 0 || i % step === 0; }));
    },
  };
}

export const STATIONS: Record<StationName, { pos: THREE.Vector3; look: THREE.Vector3; hint: string }> = {
  room: { pos: new THREE.Vector3(0, 2.1, 5.4), look: new THREE.Vector3(0, 0.4, -2), hint: 'The living room. The pit is in the middle, the TV on the left, the hearth on the right, records and the turntable on the back wall.' },
  pit: { pos: new THREE.Vector3(1.9, 0.5, 1.0), look: new THREE.Vector3(-5.4, 0.95, 0), hint: 'In the pit, facing the TV. Tap the screen to change the channel.' },
  tv: { pos: new THREE.Vector3(-3.0, 1.12, 0), look: new THREE.Vector3(-5.4, 0.98, 0), hint: 'A 1950s set. Tap the screen or the dial to change channel; the cream knob turns it on and off.' },
  wall: { pos: new THREE.Vector3(0, 1.85, -1.7), look: new THREE.Vector3(0, 1.75, -6), hint: 'The record wall. Tap a sleeve to take it down and look at it.' },
  // Aimed a little right of the turntable so the panel on the right does not cover the tonearm.
  deck: { pos: new THREE.Vector3(0.1, 1.6, -3.95), look: new THREE.Vector3(0.05, 0.6, -5.6), hint: 'The turntable. Tap the record to drop the needle on a song, then press the red button to start.' },
};
