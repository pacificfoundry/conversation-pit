import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { artGlassTexture, rng, shagPile } from './textures';
import { woodBox, woodMat } from './woods';
import { currentQuality, fabric, shadow, SHAG_SPAN, shagTextures, surface } from './materials';
import { arcPiping, cappedLathe, seatCushionGeometry, tuftedBackGeometry } from './upholstery';
import { Turntable } from '../turntable/turntable';
import { RecordWall } from '../wall/record-wall';
import { arcLamp, beams, coffeeTable, cushions, fireplace, hifiFurniture, lavaLamp, plants, stoneRim, type Decor } from './decor';

/**
 * The living room: floor with the sunken pit, wood-panel walls, the TV console,
 * the record wall over a walnut credenza with the turntable, a stone fireplace,
 * an arc lamp and a lava lamp. The jukebox is paused (see src/jukebox).
 */

export type Action =
  | { go: StationName }
  | { tv: 'dial' | 'screen' | 'power' }
  | { record: number }
  | { needle: true }
  | { start: true };

export type StationName = 'room' | 'pit' | 'tv' | 'wall' | 'turntable';

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; power: THREE.Mesh; screenSize: [number, number] };
  wall: RecordWall;
  turntable: Turntable;
  /** Where the playing record's sleeve stands, on the credenza. */
  nowPlaying: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  decor: Decor[];
}

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
const phong = (o: THREE.MeshPhongMaterialParameters) => new THREE.MeshPhongMaterial(o);

/** A rounded rectangle path centred on 0,0. */
function roundRect(s: THREE.Shape | THREE.Path, w: number, h: number, r: number): void {
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const roughFromShine = (s: number) => THREE.MathUtils.clamp(1 - Math.min(s, 100) / 125, 0.15, 0.95);

/**
 * Last pass over the room: any plain Lambert or Phong material left becomes a
 * physically based one (so everything answers the same light), and solid things
 * cast shadows. The shag pile keeps its cheaper material: it is many layers deep.
 */
function finish(scene: THREE.Scene): void {
  const swapped = new Map<THREE.Material, THREE.Material>();
  const upgrade = (m: THREE.Material): THREE.Material => {
    if (swapped.has(m)) return swapped.get(m)!;
    let out = m;
    if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshPhongMaterial) {
      const phongish = m instanceof THREE.MeshPhongMaterial;
      out = new THREE.MeshStandardMaterial({
        color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap,
        bumpMap: m.bumpMap, bumpScale: m.bumpScale,
        roughness: phongish ? roughFromShine((m as THREE.MeshPhongMaterial).shininess) : 0.88,
        metalness: 0, side: m.side, transparent: m.transparent, opacity: m.opacity,
      });
    }
    swapped.set(m, out);
    return out;
  };
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.pile) { mesh.receiveShadow = currentQuality().physical; return; } // phones: too many layers to shade
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(upgrade) : upgrade(mesh.material);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const solid = mats.every((m) => !m.transparent && !(m instanceof THREE.MeshBasicMaterial));
    const flat = mesh.geometry instanceof THREE.PlaneGeometry || mesh.geometry instanceof THREE.ShapeGeometry;
    mesh.receiveShadow = solid;
    mesh.castShadow = solid && !flat && !mesh.userData.noShadow;
  });
}

function act<T extends THREE.Object3D>(o: T, a: Action, list: THREE.Object3D[]): T {
  o.userData.action = a;
  list.push(o);
  return o;
}

export function buildRoom(opts: { pileLayers: number } = { pileLayers: 12 }): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x140c07);
  const clickables: THREE.Object3D[] = [];

  // Light: a recessed ceiling light over the pit and a wash on the record wall,
  // both casting soft shadows; the rest is bounce light, which comes from an
  // environment map of the room itself (see main.ts).
  const q = currentQuality();
  scene.add(new THREE.AmbientLight(0xffe2b8, 0.12));
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x3a1a0a, 0.22));
  const key = new THREE.SpotLight(0xffc98a, 46, 0, 1.0, 0.85, 1.5); key.position.set(0, 3.12, 0.4); key.target.position.set(0, -0.7, 0); scene.add(key, key.target);
  shadow(key, q.shadowSize, 0.4, 8);
  const fill = new THREE.PointLight(0xffc070, 6, 14, 1.6); fill.position.set(0, 2.6, 2.5); scene.add(fill);
  const wallWash = new THREE.SpotLight(0xffe0b0, 16, 8, 0.75, 0.6, 1.2); wallWash.position.set(0, 2.95, -3.6); wallWash.target.position.set(0, 1.6, -6); scene.add(wallWash, wallWash.target);
  shadow(wallWash, q.shadowSize / 2, 0.5, 8);

  // Floor: Wright's Cherokee red concrete, with a deep shag rug around the pit.
  const fsh = new THREE.Shape();
  fsh.moveTo(-8, -6); fsh.lineTo(8, -6); fsh.lineTo(8, 6); fsh.lineTo(-8, 6); fsh.lineTo(-8, -6);
  const hole = new THREE.Path(); hole.absarc(0, 0, 3, 0, Math.PI * 2, true); fsh.holes.push(hole);
  // ShapeGeometry UVs are the shape's own coordinates (metres), so one tile = 1 m here.
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(fsh, 48), surface('concrete', 1, 1, { clearcoat: 0.5, clearcoatRoughness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const rugShape = new THREE.Shape(); roundRect(rugShape, 10.4, 8.6, 0.6);
  const rugHole = new THREE.Path(); rugHole.absarc(0, 0, 3.18, 0, Math.PI * 2, true); rugShape.holes.push(rugHole);
  // ShapeGeometry UVs are in metres; CircleGeometry's span its diameter.
  const rug = shagPile(new THREE.ShapeGeometry(rugShape, 48), shagTextures('rug'), 1 / SHAG_SPAN, opts.pileLayers, 0.06, q.physical, 0xb5541f);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, 0.2); scene.add(rug);

  // The conversation pit: shag runs down into it.
  const pitPile = shagPile(new THREE.CircleGeometry(3, 48), shagTextures('pit'), 6 / SHAG_SPAN, opts.pileLayers, 0.05, q.physical);
  pitPile.rotation.x = -Math.PI / 2; pitPile.position.y = -0.7; scene.add(pitPile);
  const pitFloor = act(new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshBasicMaterial({ visible: false })), { go: 'pit' }, clickables);
  pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.y = -0.65; scene.add(pitFloor);
  const pitWall = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.7, 64, 1, true), fabric('boucle', 0x4a2412, Math.PI * 6, 0.7, false));
  pitWall.material.side = THREE.BackSide;
  pitWall.position.y = -0.35; scene.add(pitWall);
  // The seat: cognac boucle cushions on an upholstered plinth, and a channel-tufted
  // back with a rolled top, all the way round but for the way in.
  const gap = 0.75, V = (x: number, y: number) => new THREE.Vector2(x, y);
  const span = Math.PI * 2 - gap;
  const cognac = 0x7a3a1a;
  const plinth = new THREE.Mesh(
    cappedLathe([V(2.98, -0.7), V(2.12, -0.7), V(2.12, -0.43), V(2.98, -0.43), V(2.98, -0.7)].reverse(), 96, gap / 2, span),
    fabric('boucle', 0x4a2412, span * 2.5, 0.6));
  scene.add(plinth);
  const back = new THREE.Mesh(tuftedBackGeometry(2.74, 2.99, -0.43, 0.16, gap / 2, span), fabric('boucle', cognac, span * 2.85, 0.75));
  scene.add(back);
  const seats = 9, seatGap = 0.006, seatLen = (span - seatGap * (seats - 1)) / seats;
  const seatMat = fabric('boucle', cognac, seatLen * 2.45, 0.7);
  const welt = fabric('boucle', 0x5a2a12, 0.05, 2, true);
  for (let i = 0; i < seats; i++) {
    const a0 = gap / 2 + i * (seatLen + seatGap);
    const c = act(new THREE.Mesh(seatCushionGeometry(2.13, 2.745, -0.43, -0.27, a0, seatLen), seatMat), { go: 'pit' }, clickables);
    scene.add(c);
    // Piping along the cushion's front edges, top and bottom.
    for (const y of [-0.283, -0.417]) scene.add(new THREE.Mesh(arcPiping(2.143, y, a0 + 0.004, seatLen - 0.008), welt));
  }
  scene.add(new THREE.Mesh(arcPiping(2.83, 0.16, gap / 2, span, 0.008), welt));
  const step = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.35, 0.5, 3, 0.03), fabric('boucle', 0x4a2412, 1.4, 0.5)); step.position.set(0, -0.525, 2.72); scene.add(step);
  cushions(scene, gap);
  stoneRim(scene, 3);
  coffeeTable(scene, -0.7);

  // Walls: horizontal cypress board-and-batten, a dark band at door height and a
  // baseboard, wood ceiling. Wright ran the lines of a room horizontally to keep it low.
  const panelWall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), woodMat('cypress', w, 3.2)); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  panelWall(16, 0, -6, 0); panelWall(12, -8, 0, Math.PI / 2); panelWall(12, 8, 0, -Math.PI / 2); panelWall(16, 0, 6, Math.PI);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), woodMat('cypress', 16, 12, 0x8a6a58)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; scene.add(ceil);
  const trim = woodMat('walnut', 4, 0.1, 0x6a5040);
  for (const [len, x, z, ry] of [[12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2], [16, 0, 5.98, 0]] as const) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.04), trim); band.position.set(x, 2.1, z); band.rotation.y = ry; scene.add(band);
  }
  for (const [len, x, z, ry] of [[16, 0, -5.98, 0], [12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2], [16, 0, 5.98, 0]] as const) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.03), trim); base.position.set(x, 0.06, z); base.rotation.y = ry; scene.add(base);
  }
  const door = woodBox('teak', 1.0, 2.1, 0.05, 0xd06030); door.position.set(0, 1.05, 5.97); scene.add(door);

  // Art glass windows either side of the fireplace, with the night outside.
  for (const [z, seed] of [[-1.85, 5], [3.05, 6]] as const) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.35), new THREE.MeshBasicMaterial({ map: artGlassTexture(seed) }));
    glass.position.set(7.965, 1.5, z); glass.rotation.y = -Math.PI / 2; scene.add(glass);
    for (const [h, w, y, dz] of [[0.06, 1.36, 2.175, 0], [0.08, 1.36, 0.805, 0], [1.43, 0.06, 1.5, -0.63], [1.43, 0.06, 1.5, 0.63]] as const) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, w), trim); f.position.set(7.94, y, z + dz); scene.add(f);
    }
  }
  const moon = new THREE.PointLight(0x7f9cff, 2.5, 6, 1.6); moon.position.set(7.0, 1.6, 3.05); scene.add(moon);

  beams(scene);
  arcLamp(scene);
  plants(scene);

  // A 1950s television on splayed legs, with rabbit ears: a hand-me-down, older
  // than everything else in the room.
  const tvGroup = new THREE.Group(); tvGroup.position.set(-5.4, 0, 0); tvGroup.rotation.y = Math.PI / 2; scene.add(tvGroup);
  const tvAdd = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); tvGroup.add(o); return o; };
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 });
  const LEG = 0.3, CW = 1.45, CH = 1.15, CD = 0.7, FRONT = CD / 2;
  act(tvAdd(new THREE.Mesh(new RoundedBoxGeometry(CW, CH, CD, 4, 0.06), woodMat('mahogany', CW, CH)), 0, LEG + CH / 2, 0), { go: 'tv' }, clickables);
  for (const [x, z] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]] as const) {
    const leg = tvAdd(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.014, LEG + 0.04, 10), trim), x * 1.05, LEG / 2, z * 1.1);
    leg.rotation.set(z * 0.5, 0, -x * 0.25);
    tvAdd(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.04, 8), gold), x * 1.09, 0.02, z * 1.16);
  }
  const screenSize: [number, number] = [0.84, 0.63];
  const SX = -0.17, SY = LEG + 0.74;
  const screen = act(new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false })), { tv: 'screen' }, clickables);
  tvAdd(screen, SX, SY, FRONT + 0.002);
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
  tvAdd(overlay, SX, SY, FRONT + 0.004);
  overlay.raycast = () => {};
  // Rounded mask over the tube, with a thin gold trim.
  const mask = new THREE.Shape(); roundRect(mask, 1.0, 0.78, 0.05);
  const maskHole = new THREE.Path(); roundRect(maskHole, screenSize[0], screenSize[1], 0.08); mask.holes.push(maskHole);
  tvAdd(new THREE.Mesh(new THREE.ShapeGeometry(mask, 12), phong({ color: 0x1c130c, shininess: 60 })), SX, SY, FRONT + 0.006).raycast = () => {};
  const rim = new THREE.Shape(); roundRect(rim, screenSize[0] + 0.035, screenSize[1] + 0.035, 0.095);
  const rimHole = new THREE.Path(); roundRect(rimHole, screenSize[0], screenSize[1], 0.08); rim.holes.push(rimHole);
  tvAdd(new THREE.Mesh(new THREE.ShapeGeometry(rim, 12), gold), SX, SY, FRONT + 0.008).raycast = () => {};
  // Channel dial with its number ring, and the cream on/off knob.
  const ring = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#d9c9a0'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1a10'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let c = 2; c <= 13; c++) { const a = -Math.PI / 2 + (c - 2) / 12 * Math.PI * 2; g.fillText(String(c), w / 2 + Math.cos(a) * 100, h / 2 + Math.sin(a) * 100); }
  });
  tvAdd(new THREE.Mesh(new THREE.CircleGeometry(0.14, 40), lam({ map: ring })), 0.5, SY + 0.14, FRONT + 0.003);
  const dial = act(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 24), phong({ color: 0x2a1a10, shininess: 70 })), { tv: 'dial' }, clickables);
  dial.rotation.x = Math.PI / 2; tvAdd(dial, 0.5, SY + 0.14, FRONT + 0.03);
  const tick = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.09), gold); tick.position.set(0, 0.031, -0.035); dial.add(tick);
  const power = act(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 20), phong({ color: 0xe8dcc0, shininess: 70 })), { tv: 'power' }, clickables);
  power.rotation.x = Math.PI / 2; tvAdd(power, 0.5, SY - 0.2, FRONT + 0.025);
  // Speaker cloth under the screen.
  const r9 = rng(9);
  const cloth = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#7a6040'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? 'rgba(0,0,0,.18)' : 'rgba(255,230,170,.12)'; g.fillRect(x, 0, 1, h); }
    for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, w, 1); }
    for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(230,190,90,.5)'; g.fillRect(r9() * w, r9() * h, 1, 1); }
  });
  tvAdd(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.24), lam({ map: cloth })), 0, LEG + 0.18, FRONT + 0.002);
  for (const y of [LEG + 0.31, LEG + 0.05]) tvAdd(new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.012, 0.01), gold), 0, y, FRONT + 0.006);
  // Rabbit ears.
  tvAdd(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), phong({ color: 0x2a1a10, shininess: 60 })), 0.2, LEG + CH, -0.05);
  for (const sgn of [-1, 1]) {
    const rod = new THREE.Group(); rod.position.set(0.2, LEG + CH + 0.05, -0.05); rod.rotation.set(-0.2, 0, sgn * 0.62); tvGroup.add(rod);
    const len = 0.78;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, len, 6), phong({ color: 0xdadde2, shininess: 100 })); m.position.y = len / 2; rod.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), phong({ color: 0xdadde2 })); tip.position.y = len; rod.add(tip);
  }

  // Record wall over the credenza, with the turntable and a stand for the playing sleeve.
  hifiFurniture(scene);
  const wall = new RecordWall(clickables);
  scene.add(wall.group);
  const turntable = new Turntable();
  turntable.group.position.set(0.95, 0.626, -5.66);
  scene.add(turntable.group);
  act(turntable.needleTarget, { needle: true }, clickables);
  act(turntable.startButton, { start: true }, clickables);
  // A teak easel on the credenza for the sleeve of the record that is playing.
  const EX = 0.42, EZ = -5.6, TOPY = 0.62, tilt = 0.24, yaw = 0.2;
  const easel = new THREE.Group(); easel.position.set(EX, TOPY, EZ); easel.rotation.y = yaw; scene.add(easel);
  const eAdd = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); easel.add(m); return m; };
  eAdd(woodBox('teak', 0.36, 0.022, 0.07), 0, 0.011, 0.1); // foot with a lip that holds the sleeve
  eAdd(woodBox('teak', 0.36, 0.03, 0.012), 0, 0.03, 0.135);
  // Back rest right behind the sleeve, on the same lean, and a rear leg propping it up.
  eAdd(woodBox('teak', 0.04, 0.34, 0.018), 0, 0.03 + 0.17 * Math.cos(tilt) - 0.011 * Math.sin(tilt), 0.12 - 0.17 * Math.sin(tilt) - 0.011 * Math.cos(tilt)).rotation.x = -tilt;
  eAdd(woodBox('teak', 0.025, 0.3, 0.02), 0, 0.14, -0.02).rotation.x = 0.45;
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, yaw, 0, 'YXZ'));
  const nowPlaying = {
    position: new THREE.Vector3(0, 0.03 + 0.315 / 2 * Math.cos(tilt), 0.12 - 0.315 / 2 * Math.sin(tilt)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(EX, TOPY, EZ)),
    quaternion: lean,
  };

  const decor = [fireplace(scene), lavaLamp(scene, new THREE.Vector3(3.55, 0, -3.1))];
  finish(scene);

  return { scene, clickables, tv: { group: tvGroup, screen, overlay, dial, power, screenSize }, wall, turntable, nowPlaying, decor };
}

/** Camera stations. phoneDrop aims lower on a portrait phone so the subject clears the panel. */
export const STATIONS: Record<StationName, { pos: THREE.Vector3; look: THREE.Vector3; hint: string; phoneDrop?: number }> = {
  room: { pos: new THREE.Vector3(-2.9, 2.45, 5.1), look: new THREE.Vector3(1.7, 0.45, -2.6), hint: 'The living room. Records on the back wall, the fire on the right, the TV behind you.' },
  pit: { pos: new THREE.Vector3(1.9, 0.5, 1.0), look: new THREE.Vector3(-5.4, 0.85, 0), hint: 'In the pit, facing the TV. Tap the screen to change the channel.' },
  tv: { pos: new THREE.Vector3(-3.35, 1.12, 0), look: new THREE.Vector3(-5.4, 0.92, 0), hint: 'A 1950s set. Tap the screen or the dial to change channel; the cream knob turns it on and off.' },
  wall: { pos: new THREE.Vector3(0, 1.9, -3.45), look: new THREE.Vector3(0, 1.75, -6), hint: 'Tap a record to pull it off the wall.', phoneDrop: 0.25 },
  turntable: { pos: new THREE.Vector3(0.92, 1.3, -4.88), look: new THREE.Vector3(0.92, 0.66, -5.68), hint: 'Drag the needle onto a track, then press Start.', phoneDrop: 0.42 },
};
