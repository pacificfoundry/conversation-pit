import * as THREE from 'three';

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
  | { tv: 'dial' | 'screen' }
  | { record: number }
  | { needle: true }
  | { start: true };

export type StationName = 'room' | 'pit' | 'tv' | 'wall' | 'turntable';

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; screenSize: [number, number] };
  wall: RecordWall;
  turntable: Turntable;
  /** Where the playing record's sleeve stands, on the credenza. */
  nowPlaying: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  decor: Decor[];
}

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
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

  scene.add(new THREE.AmbientLight(0xffe2b8, 0.8));
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x3a1a0a, 0.7));
  const key = new THREE.PointLight(0xffc070, 24, 18, 1.6); key.position.set(0, 2.8, 0.5); scene.add(key);
  const wallWash = new THREE.SpotLight(0xffe0b0, 14, 7, 0.75, 0.6, 1.2); wallWash.position.set(0, 2.95, -3.6); wallWash.target.position.set(0, 1.6, -6); scene.add(wallWash, wallWash.target);

  const wood = canvasTexture(256, 256, (g, w, h) => {
    const cs = ['#5e381f', '#6b4426', '#563219', '#704829'];
    for (let x = 0; x < w; x += 32) { g.fillStyle = cs[(x / 32) % 4]; g.fillRect(x, 0, 32, h); g.fillStyle = '#2e1b0f'; g.fillRect(x, 0, 2, h); }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 1);
  const shag = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#b5541f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) { g.fillStyle = Math.random() < 0.5 ? '#9c4518' : '#c9662a'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  shag.wrapS = shag.wrapT = THREE.RepeatWrapping; shag.repeat.set(0.5, 0.5);

  // Floor with a round hole for the pit.
  const fsh = new THREE.Shape();
  fsh.moveTo(-8, -6); fsh.lineTo(8, -6); fsh.lineTo(8, 6); fsh.lineTo(-8, 6); fsh.lineTo(-8, -6);
  const hole = new THREE.Path(); hole.absarc(0, 0, 3, 0, Math.PI * 2, true); fsh.holes.push(hole);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(fsh, 48), lam({ map: shag }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // The conversation pit.
  const pitShag = shag.clone(); pitShag.repeat.set(1.2, 1.2); // the carpet runs down into the pit
  const pitFloor = act(new THREE.Mesh(new THREE.CircleGeometry(3, 48), lam({ map: pitShag, color: 0xd8c8b8 })), { go: 'pit' }, clickables);
  pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.y = -0.7; scene.add(pitFloor);
  const pitWall = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.7, 48, 1, true), lam({ color: 0x6e2e10, side: THREE.BackSide }));
  pitWall.position.y = -0.35; scene.add(pitWall);
  const gap = 0.75, V = (x: number, y: number) => new THREE.Vector2(x, y);
  const seat = act(new THREE.Mesh(
    new THREE.LatheGeometry([V(2.15, -0.7), V(2.98, -0.7), V(2.98, -0.25), V(2.15, -0.25), V(2.15, -0.7)], 64, gap / 2, Math.PI * 2 - gap),
    lam({ color: 0x6b3a1c, side: THREE.DoubleSide })), { go: 'pit' }, clickables);
  scene.add(seat);
  scene.add(new THREE.Mesh(
    new THREE.LatheGeometry([V(2.72, -0.25), V(2.98, -0.25), V(2.98, 0.14), V(2.72, 0.14), V(2.72, -0.25)], 64, gap / 2, Math.PI * 2 - gap),
    lam({ color: 0x5a2f16, side: THREE.DoubleSide })));
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.5), lam({ color: 0x9c4518 })); step.position.set(0, -0.525, 2.72); scene.add(step);
  cushions(scene, gap);
  stoneRim(scene, 3);
  coffeeTable(scene, -0.7);

  // Walls, ceiling, front door, floor lamp.
  const panelWall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), lam({ map: wood })); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  panelWall(16, 0, -6, 0); panelWall(12, -8, 0, Math.PI / 2); panelWall(12, 8, 0, -Math.PI / 2); panelWall(16, 0, 6, Math.PI);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), lam({ color: 0x24150b })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; scene.add(ceil);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.05), lam({ color: 0xd0561c })); door.position.set(0, 1.05, 5.97); scene.add(door);
  beams(scene);
  arcLamp(scene);
  plants(scene);

  // Television console on the left wall, facing the pit.
  const tvGroup = new THREE.Group(); tvGroup.position.set(-5.4, 0, 0); tvGroup.rotation.y = Math.PI / 2; scene.add(tvGroup);
  const cab = act(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 0.9), lam({ color: 0x5e381f })), { go: 'tv' }, clickables);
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

  // Record wall over the credenza, with the turntable and a stand for the playing sleeve.
  hifiFurniture(scene);
  const wall = new RecordWall(clickables);
  scene.add(wall.group);
  const turntable = new Turntable();
  turntable.group.position.set(0.95, 0.626, -5.66);
  scene.add(turntable.group);
  act(turntable.needleTarget, { needle: true }, clickables);
  act(turntable.startButton, { start: true }, clickables);
  const nowPlaying = {
    position: new THREE.Vector3(0.44, 0.62 + 0.16, -5.84),
    quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.22, 0, 'YXZ')),
  };

  const decor = [fireplace(scene), lavaLamp(scene, new THREE.Vector3(3.55, 0, -3.1))];

  return { scene, clickables, tv: { group: tvGroup, screen, overlay, dial, screenSize }, wall, turntable, nowPlaying, decor };
}

/** Camera stations. phoneDrop aims lower on a portrait phone so the subject clears the panel. */
export const STATIONS: Record<StationName, { pos: THREE.Vector3; look: THREE.Vector3; hint: string; phoneDrop?: number }> = {
  room: { pos: new THREE.Vector3(-2.9, 2.45, 5.1), look: new THREE.Vector3(1.7, 0.45, -2.6), hint: 'The living room. Records on the back wall, the fire on the right, the TV behind you.' },
  pit: { pos: new THREE.Vector3(1.9, 0.5, 1.0), look: new THREE.Vector3(-5.4, 0.85, 0), hint: 'In the pit, facing the TV. Tap the screen to change the channel.' },
  tv: { pos: new THREE.Vector3(-2.7, 0.95, 0), look: new THREE.Vector3(-5.4, 0.78, 0), hint: 'Tap the screen or the gold dial to change channel. Everyone on a channel sees the same second.' },
  wall: { pos: new THREE.Vector3(0, 1.9, -3.45), look: new THREE.Vector3(0, 1.75, -6), hint: 'Tap a record to pull it off the wall.', phoneDrop: 0.25 },
  turntable: { pos: new THREE.Vector3(0.92, 1.3, -4.88), look: new THREE.Vector3(0.92, 0.66, -5.68), hint: 'Drag the needle onto a track, then press Start.', phoneDrop: 0.42 },
};
