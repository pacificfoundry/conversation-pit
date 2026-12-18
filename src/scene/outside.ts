import * as THREE from 'three';
import { rng } from './textures';
import { buildSkyLife, type SkyLife } from './sky-life';

/**
 * The night outside the art-glass windows: a sky dome of the Milky Way that
 * follows the camera (so the stars sit at infinity), hills and a tree line some
 * way off, and dark ground. Seen through real openings in the wall, it shifts
 * against the window frame as you move, as a view through a window does.
 */

export interface Outside { group: THREE.Group; sky: THREE.Mesh; life: SkyLife; tick(camera: THREE.Camera, dt: number, atWindow: boolean): void }

/** A silhouette band of pines and oaks against a faint horizon glow, for the inside of a cylinder. */
function treeLine(seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  const c = document.createElement('canvas'); c.width = 4096; c.height = 256;
  const g = c.getContext('2d')!;
  const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  // Far hills, a little lighter than the trees (air between).
  g.fillStyle = '#0d1016';
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 16) g.lineTo(x, H * 0.58 - 38 * Math.sin(x / 610 + 1.3) - 22 * Math.sin(x / 233) - 9 * Math.sin(x / 71));
  g.lineTo(W, H); g.fill();
  // Two rows of trees: a farther, paler one and a near, black one. Pines are ragged
  // spires of drooping tiers; oaks are crowns built from many small clumps.
  const pine = (x: number, base: number, h: number) => {
    const w = h * (0.22 + r() * 0.1);
    g.beginPath(); g.moveTo(x, base - h);
    const tiers = 7 + Math.floor(r() * 5);
    const side = (dir: number) => {
      for (let k = 1; k <= tiers; k++) {
        const y = base - h + (h * k) / (tiers + 0.6);
        const ww = w * Math.pow(k / tiers, 0.85) * (0.75 + r() * 0.5);
        g.lineTo(x + dir * ww, y + 2 + r() * 3);
        g.lineTo(x + dir * ww * (0.35 + r() * 0.2), y - 1);
      }
    };
    side(1); g.lineTo(x + w * 0.15, base); g.lineTo(x - w * 0.15, base);
    const pts: [number, number][] = [];
    for (let k = tiers; k >= 1; k--) {
      const y = base - h + (h * k) / (tiers + 0.6);
      const ww = w * Math.pow(k / tiers, 0.85) * (0.75 + r() * 0.5);
      pts.push([x - ww * (0.35 + r() * 0.2), y - 1], [x - ww, y + 2 + r() * 3]);
    }
    for (const [px, py] of pts) g.lineTo(px, py);
    g.closePath(); g.fill();
  };
  const oak = (x: number, base: number, h: number) => {
    const rad = h * (0.35 + r() * 0.15);
    for (let k = 0; k < 40; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
      const cy = base - h + rad + Math.sin(a) * d * 0.8, cx = x + Math.cos(a) * d * 1.2;
      g.beginPath(); g.arc(cx, cy, rad * (0.12 + r() * 0.18), 0, Math.PI * 2); g.fill();
    }
    g.fillRect(x - 1.5, base - h * 0.4, 3, h * 0.4);
  };
  const row = (colour: string, base: number, hMin: number, hVar: number, gap: number, wave: number) => {
    g.fillStyle = colour;
    g.fillRect(0, base - 4, W, H - base + 4);
    for (let x = -30; x < W + 30; x += gap * (0.4 + r() * 1.2)) {
      const h = hMin + r() * hVar + wave * (Math.sin(x / 410 + 2) + 0.6 * Math.sin(x / 157));
      if (h < 6) continue;
      (r() < 0.55 ? pine : oak)(x, base, h);
    }
  };
  row('#0a0d12', H * 0.8, 18, 26, 10, 10);
  row('#030405', H * 0.9, 26, 52, 9, 18);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** How the night sky sits outside (radians): band tilt, core height, core bearing. */
export const SKY = { tilt: 0.85, lift: 0.26, azimuth: -0.16 };

export function buildOutside(scene: THREE.Scene, quality: 'hi' | 'lo', moonAge?: number): Outside {
  const group = new THREE.Group(); group.name = 'outside'; scene.add(group);
  // Sky: an all-sky photo in galactic coordinates, the galactic centre in the middle of
  // the image. On a sphere that puts the centre due +x (out of the windows) on the
  // horizon, with the band lying flat. The image is drawn as seen from inside, so z is
  // mirrored to keep east and west the right way round. Then, in this order: tilt the
  // band about the line of sight so it climbs to the left (Aquila and Cygnus above
  // Sagittarius, as facing south on a summer night), lift the core just clear of the
  // hills, and swing it a little right of the window's centre bar.
  const skyMat = new THREE.MeshBasicMaterial({ color: 0x9aa0b0, side: THREE.BackSide, toneMapped: false, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 96, 48), skyMat);
  sky.scale.z = -1;
  sky.rotation.order = 'YZX';
  sky.rotation.set(SKY.tilt, SKY.azimuth, SKY.lift);
  sky.renderOrder = -10;
  sky.raycast = () => {};
  group.add(sky);
  new THREE.TextureLoader().load(new URL(`sky/milkyway_${quality}.jpg`, document.baseURI).href, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    skyMat.map = t; skyMat.color.set(0xffffff); skyMat.needsUpdate = true;
  });
  // Airglow: a faint band of light just above the horizon, all round.
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const g = c.getContext('2d')!; const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(40,52,70,0)'); grad.addColorStop(0.75, 'rgba(46,58,78,.55)'); grad.addColorStop(1, 'rgba(30,36,48,.9)');
    g.fillStyle = grad; g.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const airglow = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 12, 64, 1, true), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, side: THREE.BackSide, depthWrite: false, toneMapped: false }));
  airglow.position.y = 4; airglow.renderOrder = -9; airglow.raycast = () => {};
  group.add(airglow);
  // Hills and trees, about 30 m out: near enough to shift a little against the stars.
  const trees = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 9, 96, 1, true), new THREE.MeshBasicMaterial({ map: treeLine(21), transparent: true, side: THREE.BackSide, depthWrite: false, toneMapped: false }));
  (trees.material as THREE.MeshBasicMaterial).map!.repeat.set(2, 1);
  trees.position.y = 2.6; trees.renderOrder = -8; trees.raycast = () => {};
  group.add(trees);
  // Ground: dark meadow under starlight, all round the house but not under it
  // (the pit is sunk below the ground line).
  const gs = new THREE.Shape(); gs.moveTo(-40, -40); gs.lineTo(40, -40); gs.lineTo(40, 40); gs.lineTo(-40, 40); gs.lineTo(-40, -40);
  const foot = new THREE.Path(); foot.moveTo(-8.3, -6.3); foot.lineTo(-8.3, 6.3); foot.lineTo(8.3, 6.3); foot.lineTo(8.3, -6.3); foot.lineTo(-8.3, -6.3); gs.holes.push(foot);
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs), new THREE.MeshBasicMaterial({ color: 0x07090b, toneMapped: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.raycast = () => {};
  group.add(ground);
  // Clouds, the moon, shooting stars and the odd owl. The windows look out along +x.
  const life = buildSkyLife(new THREE.Vector3(1, 0, 0), quality, undefined, moonAge);
  group.add(life.group);
  return {
    group, sky, life,
    tick(camera, dt, atWindow) {
      sky.position.copy(camera.position); airglow.position.set(camera.position.x, 4, camera.position.z);
      life.tick(camera, dt, atWindow);
    },
  };
}

/** Leaded art glass for a window: coloured panes round the edge, clear glass in the middle. */
export function artGlassPane(seed: number): { color: THREE.CanvasTexture } {
  const r = rng(seed);
  const c = document.createElement('canvas'); c.width = 512; c.height = 576;
  const g = c.getContext('2d')!;
  const W = c.width, H = c.height, m = 46; // border width in pixels
  g.clearRect(0, 0, W, H);
  // Clear centre: almost nothing, a breath of tint so it reads as glass.
  g.fillStyle = 'rgba(200,215,225,0.06)'; g.fillRect(m, m, W - 2 * m, H - 2 * m);
  // Border panes: Wright-style geometry, amber and rust with a green accent, in a rhythm.
  const cols = ['rgba(214,150,40,.82)', 'rgba(170,58,28,.85)', 'rgba(222,190,120,.6)', 'rgba(86,118,58,.82)'];
  const pane = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  for (let x = 0; x < W; x += 32) { const k = (x / 32) % 4; pane(x, 0, 32, m, cols[k === 3 ? 2 : k % 2]); pane(x, H - m, 32, m, cols[k === 3 ? 2 : k % 2]); }
  for (let y = m; y < H - m; y += 32) { const k = (y / 32) % 4; pane(0, y, m, 32, cols[k === 1 ? 0 : 2]); pane(W - m, y, m, 32, cols[k === 1 ? 0 : 2]); }
  // Corner blocks, a little richer, and a small motif inset at the top centre.
  for (const [x, y] of [[0, 0], [W - m, 0], [0, H - m], [W - m, H - m]] as const) pane(x, y, m, m, cols[1]);
  for (const [x, y] of [[m + 8, m + 8], [W - m - 30, m + 8]] as const) pane(x, y, 22, 22, cols[3]);
  pane(W / 2 - 14, m + 8, 28, 28, cols[0]); pane(W / 2 - 8, m + 40, 16, 16, cols[1]);
  // Slight variation in each pane, as old glass has.
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,240,210,${r() * 0.05})`; g.fillRect(r() * W, r() * H, 6 + r() * 20, 2 + r() * 4); }
  // Lead cames over everything, including a sparse grid across the clear centre.
  g.strokeStyle = 'rgba(28,22,18,1)'; g.lineCap = 'square';
  const line = (x1: number, y1: number, x2: number, y2: number, lw = 4) => { g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  line(0, 0, W, 0, 10); line(0, H, W, H, 10); line(0, 0, 0, H, 10); line(W, 0, W, H, 10);
  line(m, m, W - m, m); line(m, H - m, W - m, H - m); line(m, m, m, H - m); line(W - m, m, W - m, H - m);
  for (let x = 32; x < W; x += 32) { line(x, 0, x, m, 2.5); line(x, H - m, x, H, 2.5); }
  for (let y = m + 32; y < H - m; y += 32) { line(0, y, m, y, 2.5); line(W - m, y, W, y, 2.5); }
  line(W / 2, m, W / 2, H - m, 3); line(m, H * 0.42, W - m, H * 0.42, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { color: t };
}
