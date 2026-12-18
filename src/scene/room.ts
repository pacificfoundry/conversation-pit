import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, shagPile } from './textures';
import { artGlassPane } from './outside';
import { woodBox, woodMat } from './woods';
import { currentQuality, fabric, shadow, SHAG_SPAN, shagTextures, surface } from './materials';
import { arcPiping, cappedLathe, seatCushionGeometry, tuftedBackGeometry } from './upholstery';
import { Turntable } from '../turntable/turntable';
import { RecordWall } from '../wall/record-wall';
import { arcLamp, beams, coffeeTable, fireplace, hifiFurniture, plants, stoneRim, type Decor, type Fire } from './decor';
import { lavaLamp, type LavaLamp } from './lava';
import { buildPillows, type Pillows } from './pillows';
import { buildBar, type Bar, type Spot } from './bar';
import { buildFireside, FIRESIDE_VIEW, type Fireside } from './fireside';
import { contactShadows } from './contact';
import { buildCabinet, type Cabinet } from './cabinet';
import { tableAshtray } from './cigar';
import { buildEntry } from './entry';
import type { RestPlace, SmokeAct } from './smoking';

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
  | { start: true }
  | { pillow: number }
  | { cabinet: true }
  | { smoke: SmokeAct }
  | { lava: true };

export type StationName = 'room' | 'pit' | 'tv' | 'wall' | 'turntable' | 'fire' | 'fireside' | 'window' | 'lava' | 'bar' | 'cabinet';

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; power: THREE.Mesh; screenSize: [number, number] };
  wall: RecordWall;
  turntable: Turntable;
  /** Where the playing record's sleeve stands, on the credenza. */
  nowPlaying: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  decor: Decor[];
  fire: Fire;
  lava: LavaLamp;
  pillows: Pillows;
  bar: Bar;
  cabinet: Cabinet;
  fireside: Fireside;
  /** Everywhere a drink can be set down: the bar mat, the coffee table, the side table, the hearth. */
  spots: Spot[];
  /** Where a cigar can rest: the stand by the fireside chair and the ashtray on the coffee table. */
  ashtrays: RestPlace[];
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

export function buildRoom(opts: { pileLayers: number; reduced?: boolean; lavaColors?: number } = { pileLayers: 12 }): Room {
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
  const rug = shagPile(new THREE.ShapeGeometry(rugShape, 48), shagTextures('rug'), 1 / SHAG_SPAN, opts.pileLayers, 0.085, q.physical, 0xb5541f);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, 0.2); scene.add(rug);

  // The conversation pit: shag runs down into it.
  const pitPile = shagPile(new THREE.CircleGeometry(3, 48), shagTextures('pit'), 6 / SHAG_SPAN, opts.pileLayers, 0.07, q.physical);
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
  const pillows = buildPillows(scene, gap);
  clickables.push(...pillows.meshes);
  stoneRim(scene, 3);
  coffeeTable(scene, -0.7);
  // A smoked-glass ashtray on the coffee table, its rest turned to the seat facing the TV.
  const pitTray = tableAshtray(scene, -0.12, -0.318, 0.18, 1.2);

  // Walls: horizontal cypress board-and-batten, a dark band at door height and a
  // baseboard, wood ceiling. Wright ran the lines of a room horizontally to keep it low.
  const panelWall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), woodMat('cypress', w, 3.2)); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  panelWall(16, 0, -6, 0); panelWall(12, -8, 0, Math.PI / 2); panelWall(16, 0, 6, Math.PI);
  // The fireplace wall has two real window openings. Its local x is world z.
  const WINDOWS = [-1.85, 3.05], WIN_W = 1.2, WIN_Y0 = 0.825, WIN_Y1 = 2.175;
  {
    const sh = new THREE.Shape(); sh.moveTo(-6, -1.6); sh.lineTo(6, -1.6); sh.lineTo(6, 1.6); sh.lineTo(-6, 1.6); sh.lineTo(-6, -1.6);
    for (const z of WINDOWS) {
      const h = new THREE.Path(); const x0 = z - WIN_W / 2, x1 = z + WIN_W / 2, y0 = WIN_Y0 - 1.6, y1 = WIN_Y1 - 1.6;
      h.moveTo(x0, y0); h.lineTo(x0, y1); h.lineTo(x1, y1); h.lineTo(x1, y0); h.lineTo(x0, y0); sh.holes.push(h);
    }
    const geo = new THREE.ShapeGeometry(sh);
    // Same UVs a 12 x 3.2 m plane would have, so the boards line up with the other walls.
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 6) / 12, (p.getY(i) + 1.6) / 3.2);
    const m = new THREE.Mesh(geo, woodMat('cypress', 12, 3.2)); m.position.set(8, 1.6, 0); m.rotation.y = -Math.PI / 2; scene.add(m);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), woodMat('cypress', 16, 12, 0x8a6a58)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; scene.add(ceil);
  const trim = woodMat('walnut', 4, 0.1, 0x6a5040);
  // The dark band at door height; on the fireplace wall it stops at the window casings.
  const bandRuns: [number, number, number, number][] = [[12, -7.98, 0, Math.PI / 2], [16, 0, 5.98, 0]];
  for (const [z0, z1] of [[-6, -2.5], [-1.2, 2.4], [3.7, 6]]) bandRuns.push([z1 - z0, 7.98, (z0 + z1) / 2, Math.PI / 2]);
  for (const [len, x, z, ry] of bandRuns) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.04), trim); band.position.set(x, 2.1, z); band.rotation.y = ry; scene.add(band);
  }
  for (const [len, x, z, ry] of [[16, 0, -5.98, 0], [12, -7.98, 0, Math.PI / 2], [12, 7.98, 0, Math.PI / 2], [16, 0, 5.98, 0]] as const) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.03), trim); base.position.set(x, 0.06, z); base.rotation.y = ry; scene.add(base);
  }
  const door = woodBox('teak', 1.0, 2.1, 0.05, 0xd06030); door.position.set(0, 1.05, 5.97); scene.add(door);
  buildEntry(scene);

  // Art glass windows either side of the fireplace: leaded colour round the edge,
  // clear glass in the middle, set in a deep reveal, with the night beyond.
  const sillMat = woodMat('walnut', 1.4, 0.45, 0x6a5040);
  for (const [i, z] of WINDOWS.entries()) {
    const pane = artGlassPane(5 + i).color;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN_W, WIN_Y1 - WIN_Y0), new THREE.MeshStandardMaterial({
      map: pane, transparent: true, depthWrite: false, roughness: 0.06, metalness: 0, emissive: 0xffffff, emissiveMap: pane, emissiveIntensity: 0.18,
    }));
    glass.position.set(8.1, (WIN_Y0 + WIN_Y1) / 2, z); glass.rotation.y = -Math.PI / 2; glass.renderOrder = 1; scene.add(glass);
    // Reveal: jambs and head lining the opening through the wall, and a deep walnut sill.
    for (const dz of [-WIN_W / 2 - 0.02, WIN_W / 2 + 0.02]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.26, WIN_Y1 - WIN_Y0, 0.04), trim); jamb.position.set(8.13, (WIN_Y0 + WIN_Y1) / 2, z + dz); scene.add(jamb);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, WIN_W + 0.08), trim); head.position.set(8.13, WIN_Y1 + 0.02, z); scene.add(head);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, WIN_W + 0.26), sillMat); sill.position.set(8.02, WIN_Y0 - 0.022, z); scene.add(sill);
    // Casing on the room side: sides and top (the sill is the bottom).
    for (const [h, w, y, dz] of [[0.06, 1.36, WIN_Y1 + 0.03, 0], [1.4, 0.06, 1.5, -0.63], [1.4, 0.06, 1.5, 0.63]] as const) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, w), trim); f.position.set(7.97, y, z + dz); scene.add(f);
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

  const fire = fireplace(scene);
  const lava = lavaLamp(scene, new THREE.Vector3(3.55, 0, -3.1), opts.lavaColors ?? 0);
  clickables.push(...lava.clickables);
  // The corner bar and, beside it, the smoking cabinet.
  const bar = buildBar(scene, !!opts.reduced, clickables);
  const cabinet = buildCabinet(scene, !!opts.reduced);
  clickables.push(...cabinet.clickables);
  // A leather chair by the fire.
  const fireside = buildFireside(scene);
  clickables.push(...fireside.clickables);
  // Places to set a drink down. The coffee table's glass top is at -0.32; the hearth's ledge at 0.35.
  const spot = (x: number, y: number, z: number, label: string): Spot => ({ pos: new THREE.Vector3(x, y, z), drink: null, label });
  const spots: Spot[] = [
    ...bar.spots,
    spot(0.5, -0.318, 0.42, 'the coffee table'), spot(-0.45, -0.318, 0.5, 'the coffee table'), spot(0.58, -0.318, -0.45, 'the coffee table'), spot(-0.52, -0.318, -0.36, 'the coffee table'),
    ...fireside.spots,
    spot(7.02, 0.351, 1.78, 'the hearth'), spot(7.02, 0.351, -0.56, 'the hearth'),
    // The credenza top (0.62): between the easel and the turntable (clear of the record panel on screen), and to the right of the deck.
    spot(0.69, 0.621, -5.45, 'the credenza, by the turntable'), spot(1.4, 0.621, -5.52, 'the credenza, by the turntable'),
  ];
  // Drinks that are set down keep their surface level (the bar ticks its own).
  const others = spots.filter((sp) => !bar.spots.includes(sp));
  const drinks: Decor = { tick() { for (const sp of others) sp.drink?.update(); } };
  contactShadows(scene);
  const decor: Decor[] = [fire, lava, pillows, bar, cabinet, drinks];
  finish(scene);

  const ashtrays: RestPlace[] = [{ tray: fireside.ashtray, label: 'the smoking stand by the chair' }, { tray: pitTray, label: 'the ashtray on the coffee table' }];
  return { scene, clickables, tv: { group: tvGroup, screen, overlay, dial, power, screenSize }, wall, turntable, nowPlaying, decor, fire, lava, pillows, bar, cabinet, fireside, spots, ashtrays };
}

/**
 * Camera stations. `pad` is the glowing spot on the floor that takes you there
 * (its y sits on whatever is underfoot: concrete 0, rug pile 0.09, pit shag -0.63).
 * phoneDrop aims lower on a portrait phone so the subject clears the panel.
 * fov widens the view (degrees, landscape) where you sit close among furniture;
 * seated stations keep the camera where it is on a phone (backing away would
 * put you behind the chair) and widen the view instead.
 */
export interface Station { pos: THREE.Vector3; look: THREE.Vector3; pad: THREE.Vector3; label: string; hint: string; phoneDrop?: number; fov?: number; seated?: boolean }
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const STATIONS: Record<StationName, Station> = {
  room: { pos: V3(-2.9, 2.45, 5.1), look: V3(1.7, 0.45, -2.6), pad: V3(-2.9, 0.005, 5.1), label: 'Front door', hint: 'The living room. Tap a glowing pad on the floor to walk there; drag to look around.' },
  pit: { pos: V3(1.9, 0.5, 1.0), look: V3(-5.4, 0.85, 0), pad: V3(1.2, -0.625, 0.7), label: 'The pit', hint: 'In the pit, facing the TV. Tap the screen to change the channel; drag a pillow to move it.' },
  tv: { pos: V3(-3.35, 1.12, 0), look: V3(-5.4, 0.92, 0), pad: V3(-3.45, 0.092, 0.0), label: 'TV', hint: 'A 1950s set. Tap the screen or the dial to change channel; the cream knob turns it on and off.' },
  wall: { pos: V3(0, 1.9, -3.45), look: V3(0, 1.75, -6), pad: V3(0, 0.092, -3.55), label: 'Records', hint: 'Tap a record to pull it off the wall.', phoneDrop: 0.25 },
  turntable: { pos: V3(0.92, 1.3, -4.88), look: V3(0.92, 0.66, -5.68), pad: V3(0.92, 0.005, -4.78), label: 'Turntable', hint: 'Drag the needle onto a track, then press Start.', phoneDrop: 0.42 },
  fire: { pos: V3(5.45, 0.98, 0.6), look: V3(7.5, 0.68, 0.6), pad: V3(5.45, 0.15, 0.6), label: 'Fireplace', hint: 'By the fire. Drag to look around.' },
  fireside: { pos: FIRESIDE_VIEW.pos, look: FIRESIDE_VIEW.look, pad: FIRESIDE_VIEW.pad, label: 'Fireside', hint: 'In the leather chair by the fire, feet up. Your side table is at your right hand.', fov: 66, seated: true },
  window: { pos: V3(6.6, 1.25, -1.85), look: V3(8.6, 1.98, -1.85), pad: V3(6.6, 0.005, -1.85), label: 'Window', hint: 'The night sky over the hills. Sit a while: shooting stars, crows, an owl, the odd plane. (Milky Way photo: ESO/S. Brunier, CC BY 4.0)' },
  lava: { pos: V3(3.02, 0.86, -2.58), look: V3(3.55, 0.8, -3.1), pad: V3(2.95, 0.092, -2.5), label: 'Lava lamp', hint: 'The lava lamp, up close. The wax rises as the bulb warms it. Tap the lamp to change its colours.' },
  bar: { pos: V3(6.1, 1.5, -3.2), look: V3(6.1, 1.1, -5.5), pad: V3(6.1, 0.005, -3.35), label: 'Bar', hint: 'The bar. Pick a drink and watch it made.' },
  cabinet: { pos: V3(3.3, 1.42, -4.3), look: V3(3.3, 1.12, -5.9), pad: V3(3.3, 0.005, -4.5), label: 'Cabinet', hint: 'The smoking cabinet. 21+ adults only. Tap the glass to open it: cigars in the humidor, a cutter and a lighter.' },
};
