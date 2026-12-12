import * as THREE from 'three';

/**
 * Painted textures for the room: wood grain, shag pile, scored concrete, ledgestone
 * and art glass. All are drawn on canvases at load, so the room needs no image files.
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

export interface WoodOptions {
  /** Base colours, one per board (cycled). */
  tones: string[];
  /** Grain line colour. */
  grain: string;
  /** Boards across the texture, separated by recessed battens. 0 for one continuous piece. */
  boards?: number;
  seed: number;
  size?: number;
}

/**
 * Wood with flowing grain along the texture's width: wavy grain lines, a few
 * cathedral arches, and pores. With boards, horizontal planks with dark battens
 * between them, like Wright's board-and-batten walls.
 */
export function woodTexture(o: WoodOptions): THREE.CanvasTexture {
  const S = o.size ?? 1024;
  const r = rng(o.seed);
  return canvasTexture(S, S, (g) => {
    const n = Math.max(1, o.boards ?? 1);
    const bh = S / n;
    for (let b = 0; b < n; b++) {
      const y0 = b * bh;
      g.save();
      g.beginPath(); g.rect(0, y0, S, bh); g.clip();
      g.fillStyle = o.tones[b % o.tones.length]; g.fillRect(0, y0, S, bh);
      // Long grain lines.
      const lines = Math.round(bh / 3);
      for (let i = 0; i < lines; i++) {
        const y = y0 + r() * bh, a1 = 2 + r() * 6, f1 = 0.002 + r() * 0.004, p1 = r() * 6.28, a2 = r() * 2, f2 = 0.02 + r() * 0.03;
        g.strokeStyle = o.grain; g.globalAlpha = 0.06 + r() * 0.22; g.lineWidth = 0.5 + r() * 2;
        g.beginPath();
        for (let x = -8; x <= S + 8; x += 8) {
          const yy = y + a1 * Math.sin(x * f1 + p1) + a2 * Math.sin(x * f2);
          if (x < 0) g.moveTo(x, yy); else g.lineTo(x, yy);
        }
        g.stroke();
      }
      // Cathedral arches.
      for (let k = 0; k < 2; k++) {
        const cx = r() * S, cy = y0 + bh * (0.3 + r() * 0.4), w = 80 + r() * 160;
        for (let j = 1; j < 9; j++) {
          g.globalAlpha = 0.07 + 0.03 * (j % 2); g.lineWidth = 1 + r();
          g.beginPath(); g.ellipse(cx, cy, w * j / 6, bh * 0.05 * j, 0, 0, Math.PI * 2); g.stroke();
        }
      }
      // Pores.
      g.fillStyle = o.grain;
      for (let i = 0; i < S * bh / 400; i++) { g.globalAlpha = 0.12 + r() * 0.2; g.fillRect(r() * S, y0 + r() * bh, 2 + r() * 4, 1); }
      g.restore();
      g.globalAlpha = 1;
      if (o.boards) {
        // Recessed batten between boards: shadow, then a thin lit edge.
        g.fillStyle = 'rgba(20,10,4,.85)'; g.fillRect(0, y0, S, 5);
        g.fillStyle = 'rgba(255,220,170,.12)'; g.fillRect(0, y0 + 5, S, 1);
      }
    }
  });
}

/** Shag: a colour map and a matching height map for the pile layers. */
export function shagMaps(tones: string[], seed: number): { color: THREE.CanvasTexture; height: THREE.CanvasTexture } {
  const S = 512;
  const strands: { x: number; y: number; r: number; h: number; c: string; a: number }[] = [];
  const r = rng(seed);
  for (let i = 0; i < 5200; i++) strands.push({ x: r() * S, y: r() * S, r: 3 + r() * 4, h: 0.45 + r() * 0.55, c: tones[1 + Math.floor(r() * (tones.length - 1))], a: r() * Math.PI });
  const wrapDraw = (f: (x: number, y: number) => void, s: (typeof strands)[number]) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const x = s.x + dx, y = s.y + dy;
      if (x > -12 && x < S + 12 && y > -12 && y < S + 12) f(x, y);
    }
  };
  const color = canvasTexture(S, S, (g) => {
    g.fillStyle = tones[0]; g.fillRect(0, 0, S, S);
    for (const s of strands) wrapDraw((x, y) => {
      g.fillStyle = s.c;
      g.beginPath(); g.ellipse(x, y, s.r, s.r * 0.6, s.a, 0, Math.PI * 2); g.fill();
    }, s);
  });
  const height = canvasTexture(S, S, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'lighten';
    for (const s of strands) wrapDraw((x, y) => {
      const v = Math.round(255 * s.h);
      const grad = g.createRadialGradient(x, y, 0, x, y, s.r);
      grad.addColorStop(0, `rgb(${v},${v},${v})`); grad.addColorStop(1, 'rgb(0,0,0)');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(x, y, s.r, s.r * 0.6, s.a, 0, Math.PI * 2); g.fill();
    }, s);
  }, false);
  return { color, height };
}

/**
 * Shag pile by shell texturing: stacked copies of a flat floor, each cut away
 * where the strands are shorter than its height, darker toward the base. Reads
 * as real deep pile from any angle, for the cost of a few extra flat layers.
 */
export function shagPile(geo: THREE.BufferGeometry, maps: { color: THREE.CanvasTexture; height: THREE.CanvasTexture }, repeat: number, layers: number, depth: number): THREE.Group {
  const group = new THREE.Group();
  maps.color.repeat.set(repeat, repeat);
  maps.height.repeat.set(repeat, repeat);
  group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: maps.color, color: 0x6a6a6a })));
  for (let i = 1; i <= layers; i++) {
    const f = i / layers;
    const lean = 0.004 * i;
    const color = maps.color.clone(); color.offset.set(lean, lean * 0.6);
    const alpha = maps.height.clone(); alpha.offset.copy(color.offset);
    const shade = 0.42 + 0.58 * f;
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      map: color, alphaMap: alpha, alphaTest: 0.08 + 0.85 * f, color: new THREE.Color(shade, shade, shade),
    }));
    m.position.z = depth * f; // geometry lies in its own XY plane; the caller rotates the group flat
    m.raycast = () => {};
    group.add(m);
  }
  return group;
}

/** Wright's Cherokee red: coloured concrete, waxed, scored on a 1.2 m grid. */
export function concreteTexture(): THREE.CanvasTexture {
  const r = rng(29);
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#8f3524'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,10,5' : '220,140,110'},${0.03 + r() * 0.06})`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
    g.fillStyle = 'rgba(30,8,4,.75)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
  });
}

/** Horizontal ledgestone: long thin courses of buff, grey and tan stone with deep joints. */
export function stoneTexture(): THREE.CanvasTexture {
  const r = rng(41);
  const tones = ['#9c8a74', '#b2a088', '#857563', '#a89276', '#8e8172', '#c0ab8c', '#7a6a58'];
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a2018'; g.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const ch = 10 + r() * 26;
      let x = -r() * 120;
      while (x < w) {
        const len = 60 + r() * 220;
        g.fillStyle = tones[Math.floor(r() * tones.length)];
        g.fillRect(x + 2, y + 2, len - 4, ch - 4);
        // Light on the top edge, shadow under the stone.
        g.fillStyle = 'rgba(255,240,210,.18)'; g.fillRect(x + 2, y + 2, len - 4, 2);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 2, y + ch - 5, len - 4, 3);
        for (let k = 0; k < len / 6; k++) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; g.fillRect(x + r() * len, y + r() * ch, 2 + r() * 5, 1 + r() * 2); }
        x += len;
      }
      y += ch;
    }
  });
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
