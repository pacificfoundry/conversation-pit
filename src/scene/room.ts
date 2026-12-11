import * as THREE from 'three';

/**
 * The living room: floor with the sunken pit, wood-panel walls, the TV console,
 * the jukebox and the record wall. Greybox geometry; art comes in Sprint 2.
 */

export type Action =
  | { go: StationName }
  | { tv: 'dial' | 'screen' }
  | { jukebox: true }
  | { record: number }
  | { platter: true };

export type StationName = 'room' | 'pit' | 'tv' | 'jukebox' | 'wall';

export interface Room {
  scene: THREE.Scene;
  clickables: THREE.Object3D[];
  tv: { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; screenSize: [number, number] };
  jukebox: { group: THREE.Group; screen: THREE.Mesh };
  sleeves: THREE.Mesh[];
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

  scene.add(new THREE.AmbientLight(0xffe2b8, 1.1));
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x3a1a0a, 0.8));
  const key = new THREE.PointLight(0xffc070, 30, 18, 1.6); key.position.set(0, 2.8, 0.5); scene.add(key);
  const warm = new THREE.PointLight(0xff9a50, 12, 9, 1.6); warm.position.set(4.5, 2, 0); scene.add(warm);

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
  const pitFloor = act(new THREE.Mesh(new THREE.CircleGeometry(3, 48), lam({ color: 0x3f2a17 })), { go: 'pit' }, clickables);
  pitFloor.rotation.x = -Math.PI / 2; pitFloor.position.y = -0.7; scene.add(pitFloor);
  const pitWall = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.7, 48, 1, true), lam({ color: 0x6e2e10, side: THREE.BackSide }));
  pitWall.position.y = -0.35; scene.add(pitWall);
  const gap = 0.75, V = (x: number, y: number) => new THREE.Vector2(x, y);
  const seat = act(new THREE.Mesh(
    new THREE.LatheGeometry([V(2.15, -0.7), V(2.98, -0.7), V(2.98, -0.25), V(2.15, -0.25), V(2.15, -0.7)], 64, gap / 2, Math.PI * 2 - gap),
    lam({ color: 0x76822a, side: THREE.DoubleSide })), { go: 'pit' }, clickables);
  scene.add(seat);
  scene.add(new THREE.Mesh(
    new THREE.LatheGeometry([V(2.72, -0.25), V(2.98, -0.25), V(2.98, 0.14), V(2.72, 0.14), V(2.72, -0.25)], 64, gap / 2, Math.PI * 2 - gap),
    lam({ color: 0x5f6a1f, side: THREE.DoubleSide })));
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.5), lam({ color: 0x9c4518 })); step.position.set(0, -0.525, 2.72); scene.add(step);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 32), lam({ color: 0x3a2414 })); table.position.set(0, -0.55, 0); scene.add(table);

  // Walls, ceiling, front door, floor lamp.
  const wall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), lam({ map: wood })); m.position.set(x, 1.6, z); m.rotation.y = ry; scene.add(m);
  };
  wall(16, 0, -6, 0); wall(12, -8, 0, Math.PI / 2); wall(12, 8, 0, -Math.PI / 2); wall(16, 0, 6, Math.PI);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), lam({ color: 0x24150b })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; scene.add(ceil);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.05), lam({ color: 0xd0561c })); door.position.set(0, 1.05, 5.97); scene.add(door);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), lam({ color: 0xc9a24a })); pole.position.set(-6.9, 0.95, -4.9); scene.add(pole);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.45, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xe8a92a, side: THREE.DoubleSide })); shade.position.set(-6.9, 1.95, -4.9); scene.add(shade);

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

  // Jukebox on the right wall.
  const jb = new THREE.Group(); jb.position.set(5.4, 0, 0); jb.rotation.y = -Math.PI / 2; scene.add(jb);
  const body = act(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 0.8), lam({ color: 0x8a2f1a })), { jukebox: true }, clickables);
  body.position.set(0, 0.75, 0); jb.add(body);
  const archS = new THREE.Shape(); archS.absarc(0, 0, 0.7, 0, Math.PI, false);
  const arch = act(new THREE.Mesh(new THREE.ExtrudeGeometry(archS, { depth: 0.8, bevelEnabled: false, curveSegments: 24 }), lam({ color: 0x8a2f1a })), { jukebox: true }, clickables);
  arch.position.set(0, 1.5, -0.4); jb.add(arch);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 32, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffcf6a })); glow.position.set(0, 1.5, 0.41); jb.add(glow);
  const jscreen = act(new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.02), new THREE.MeshBasicMaterial({ color: 0x120b06 })), { jukebox: true }, clickables);
  jscreen.position.set(0, 1.02, 0.41); jb.add(jscreen);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0xe8a92a })); b.position.set(0, 0.2 + i * 0.09, 0.41); jb.add(b);
  }

  // Record wall (covers set by RecordWall) and the console with the turntable.
  const sleeves: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const col = i % 6, row = Math.floor(i / 6);
    const m = act(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), lam({ color: 0xffffff })), { go: 'wall' }, clickables);
    // Reading order: top-left sleeve first.
    m.position.set(-2.2 + col * 0.88, 2.65 - row * 0.7, -5.93); scene.add(m); sleeves.push(m);
  }
  const con = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.8, 0.7), lam({ color: 0x3a2414 })); con.position.set(-0.4, 0.4, -5.55); scene.add(con);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.72), lam({ color: 0x6b4426 })); base.position.set(1.05, 0.84, -5.55); scene.add(base);
  const platter = act(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 40), lam({ color: 0x222222 })), { platter: true }, clickables);
  platter.position.set(0.95, 0.895, -5.55); scene.add(platter);

  return { scene, clickables, tv: { group: tvGroup, screen, overlay, dial, screenSize }, jukebox: { group: jb, screen: jscreen }, sleeves };
}

export const STATIONS: Record<StationName, { pos: THREE.Vector3; look: THREE.Vector3; hint: string }> = {
  room: { pos: new THREE.Vector3(0, 2.1, 5.4), look: new THREE.Vector3(0, 0.2, -2), hint: 'The living room. Pit in the middle, TV on the left, jukebox on the right, records on the back wall.' },
  pit: { pos: new THREE.Vector3(1.9, 0.5, 1.0), look: new THREE.Vector3(-5.4, 0.85, 0), hint: 'In the pit, facing the TV. Tap the screen to change the channel.' },
  tv: { pos: new THREE.Vector3(-2.7, 0.95, 0), look: new THREE.Vector3(-5.4, 0.78, 0), hint: 'Tap the screen or the gold dial to change channel. Everyone on a channel sees the same second.' },
  jukebox: { pos: new THREE.Vector3(2.9, 1.15, 0), look: new THREE.Vector3(5.4, 1.05, 0), hint: 'The jukebox. Pick a playlist below.' },
  wall: { pos: new THREE.Vector3(0, 1.75, -1.9), look: new THREE.Vector3(0, 1.7, -6), hint: 'Your saved Spotify albums. Tap a sleeve to play it. The turntable and needle come next.' },
};
