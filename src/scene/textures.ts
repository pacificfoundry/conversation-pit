import * as THREE from 'three';

/**
 * Canvas helpers, the art glass windows, and the shell-textured shag pile. Wood,
 * fabric, stone, concrete and the shag's own maps are baked by
 * scripts/make-textures.py and loaded in materials.ts.
 */

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Deterministic noise so the room looks the same on every visit. */
export function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/**
 * Shag pile by shell texturing: stacked copies of a flat floor, each cut away
 * where the strands are shorter than its height, darker toward the base. Reads
 * as real deep pile from any angle, for the cost of a few extra flat layers.
 */
export function shagPile(geo: THREE.BufferGeometry, maps: { color: THREE.Texture; height: THREE.Texture } | null, repeat: number, layers: number, depth: number, pbr = false, fallback = 0x8a3a15): THREE.Group {
  // On computers the pile is physically based, so it takes bounce light from the
  // room's environment map; phones keep Lambert, with a little glow standing in for it.
  const mat = (o: { map: THREE.Texture; color: THREE.Color; alphaMap?: THREE.Texture; alphaTest?: number }) => pbr
    ? new THREE.MeshStandardMaterial({ ...o, roughness: 1, metalness: 0 })
    : new THREE.MeshLambertMaterial({ ...o, emissive: 0x3a2012, emissiveMap: o.map });
  const group = new THREE.Group();
  if (!maps) {
    // Textures did not load: a plain carpet colour rather than nothing.
    const flat = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: fallback, roughness: 1 }));
    flat.userData.pile = true; group.add(flat); return group;
  }
  maps.color.repeat.set(repeat, repeat);
  maps.height.repeat.set(repeat, repeat);
  const base = new THREE.Mesh(geo, mat({ map: maps.color, color: new THREE.Color(0x6a6a6a) }));
  base.userData.pile = true; // keeps its cheap material: see finish() in room.ts
  group.add(base);
  for (let i = 1; i <= layers; i++) {
    const f = i / layers;
    const lean = 0.0006 * i; // a slight common lean; the tufts' own flop is in the height map
    const color = maps.color.clone(); color.offset.set(lean, lean * 0.6);
    const alpha = maps.height.clone(); alpha.offset.copy(color.offset);
    const shade = 0.42 + 0.58 * f;
    const m = new THREE.Mesh(geo, mat({ map: color, alphaMap: alpha, alphaTest: 0.08 + 0.85 * f, color: new THREE.Color(shade, shade, shade) }));
    m.position.z = depth * f; // geometry lies in its own XY plane; the caller rotates the group flat
    m.raycast = () => {};
    m.userData.pile = true;
    group.add(m);
  }
  return group;
}

/**
 * A tall art glass window, in the spirit of Prairie houses: clear panes and a
 * geometric pattern of lead lines with a few small coloured squares, with the
 * night outside showing through.
 */
export function artGlassTexture(seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  return canvasTexture(256, 640, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1030'); sky.addColorStop(0.7, '#24224a'); sky.addColorStop(1, '#4a2c3a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,240,${0.3 + r() * 0.6})`; g.fillRect(r() * w, r() * h * 0.6, 1.5, 1.5); }
    g.fillStyle = '#120d1a'; g.fillRect(0, h * 0.86, w, h * 0.14);
    // Colour panes, then the lead lines over them.
    const pane = (x: number, y: number, s: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, s, s); };
    const amber = 'rgba(232,169,42,.75)', red = 'rgba(178,52,30,.8)', green = 'rgba(95,130,60,.75)', clear = 'rgba(255,255,255,.04)';
    for (let k = 0; k < 4; k++) { pane(w / 2 - 14, 90 + k * 34, 28, k % 2 ? amber : red); }
    pane(40, 60, 22, green); pane(w - 62, 60, 22, green);
    pane(w / 2 - 10, h - 160, 20, amber);
    for (let k = 0; k < 3; k++) { pane(34 + k * 26, 260, 16, k === 1 ? red : amber); pane(w - 82 + k * 26, 260, 16, k === 1 ? red : amber); }
    g.fillStyle = clear; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1a1410'; g.lineCap = 'square';
    const line = (x1: number, y1: number, x2: number, y2: number, lw = 3) => { g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    line(0, 0, w, 0, 10); line(0, h, w, h, 10); line(0, 0, 0, h, 10); line(w, 0, w, h, 10);
    line(24, 24, w - 24, 24); line(24, h - 24, w - 24, h - 24); line(24, 24, 24, h - 24); line(w - 24, 24, w - 24, h - 24);
    for (const x of [w / 2 - 14, w / 2 + 14]) line(x, 24, x, h - 24, 2);
    for (let k = 0; k <= 4; k++) line(w / 2 - 14, 90 + k * 34, w / 2 + 14, 90 + k * 34, 2);
    line(24, 250, w - 24, 250, 2); line(24, 286, w - 24, 286, 2);
    line(24, 50, 72, 50, 2); line(72, 24, 72, 92, 2); line(24, 92, 72, 92, 2);
    line(w - 72, 50, w - 24, 50, 2); line(w - 72, 24, w - 72, 92, 2); line(w - 72, 92, w - 24, 92, 2);
    line(24, h - 180, w - 24, h - 180, 2);
    g.globalAlpha = 0.5; line(24, h * 0.62, w - 24, h * 0.62, 1.5);
  });
}
