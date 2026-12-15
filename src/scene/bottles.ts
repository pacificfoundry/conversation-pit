import * as THREE from 'three';
import { rng } from './textures';

/**
 * Back-bar bottles, built like the real thing: each one turned from its own
 * profile (round, square-shouldered, flask, decanter), in tinted glass with the
 * spirit inside at its own level, a closure (screw cap, cork, foil capsule), and
 * a paper label printed at high resolution, with gold foil where a label has it.
 *
 * The labels are period lookalikes with invented names: the shapes, colours and
 * layouts of 1970s bottles, never a real brand's name or logo.
 */

export type BottleKey =
  | 'rye' | 'tennessee' | 'gin' | 'vodka' | 'rum' | 'liquore' | 'tequila' | 'sweetVermouth' | 'dryVermouth'
  | 'bourbon' | 'menthe' | 'cacao' | 'bitter' | 'tripleSec' | 'grenadine' | 'scotch' | 'bitters';

type Closure = 'screwBlack' | 'screwGold' | 'screwRed' | 'cork' | 'foilGold' | 'foilRed' | 'stopper';

interface Form {
  h: number; r: number;
  /** Top of the straight body, start and end of the shoulder (fractions of h). */
  body: number; shoulder: number;
  neckR: number;
  /** Superellipse exponent of the body (2 = round, 6+ = square with soft corners) and depth/width. */
  n?: number; aspect?: number;
  /** Body radius at the shoulder as a fraction of r (a taper). */
  taper?: number;
  lip?: number;
}

export interface BottleSpec {
  key: BottleKey;
  /** What the bottle is, for the recipe's pour step. */
  kind: string;
  form: Form;
  glass: number;
  liquid: number;
  fill: number;
  closure: Closure;
  /** Label: y band (fractions of body height), width in radians round the bottle. */
  band: [number, number];
  arc: number;
  paint: LabelPainter;
  neckBand?: string;
}

type Ink = { g: CanvasRenderingContext2D; m: CanvasRenderingContext2D; w: number; h: number };
type LabelPainter = (k: Ink) => void;

// ---------- geometry ----------

/** Outer profile of a bottle, bottom to top, as [radius, y] pairs. */
export function profile(f: Form): [number, number][] {
  const pts: [number, number][] = [];
  const { h, r } = f;
  const yb = f.body * h, ys = f.shoulder * h, taper = f.taper ?? 1;
  const lip = f.lip ?? 0.012;
  // Rounded heel.
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); pts.push([r - 0.006 + Math.sin(a) * 0.006, 0.006 - Math.cos(a) * 0.006]); }
  pts[0][0] = 0.0005; // close the base
  // Body, with an optional straight taper.
  for (let i = 1; i <= 6; i++) { const t = i / 6; pts.push([r * (1 + (taper - 1) * t), 0.006 + (yb - 0.006) * t]); }
  // Shoulder: an eased curve from the body radius into the neck.
  const r1 = r * taper;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12, e = 0.5 - 0.5 * Math.cos(Math.PI * t);
    pts.push([r1 + (f.neckR - r1) * e, yb + (ys - yb) * t]);
  }
  // Neck, then a rolled lip.
  pts.push([f.neckR, h - lip - 0.004]);
  pts.push([f.neckR * 1.12, h - lip]);
  pts.push([f.neckR * 1.12, h - 0.002]);
  pts.push([f.neckR * 1.02, h]);
  return pts;
}

/** A bottle surface turned from a profile, with a superellipse cross-section that rounds into the neck. */
export function bottleGeometry(f: Form, opts: { segments?: number; inset?: number; yMax?: number; arc?: [number, number]; y?: [number, number]; cap?: boolean } = {}): THREE.BufferGeometry {
  const segs = opts.segments ?? 64, inset = opts.inset ?? 0;
  let prof = profile(f);
  if (opts.yMax !== undefined) {
    const cut: [number, number][] = [];
    for (let i = 0; i < prof.length; i++) {
      const [r, y] = prof[i];
      if (y <= opts.yMax) { cut.push([r, y]); continue; }
      const [r0, y0] = prof[i - 1];
      cut.push([r0 + ((r - r0) * (opts.yMax - y0)) / (y - y0), opts.yMax]); break;
    }
    prof = cut;
  }
  if (opts.y) {
    // Only a band of the surface (a label): resample the profile between two heights.
    const [ya, yb] = opts.y, rows = 12, out: [number, number][] = [];
    for (let i = 0; i <= rows; i++) {
      const y = ya + ((yb - ya) * i) / rows;
      let k = 1; while (k < prof.length - 1 && prof[k][1] < y) k++;
      const [r0, y0] = prof[k - 1], [r1, y1] = prof[k];
      out.push([r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0), y]);
    }
    prof = out;
  }
  const n = f.n ?? 2, aspect = f.aspect ?? 1, yNeck = f.shoulder * f.h, yBody = f.body * f.h;
  const [a0, a1] = opts.arc ?? [0, Math.PI * 2];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const cols = segs + 1;
  for (let i = 0; i < prof.length; i++) {
    const [r, y] = prof[i];
    // The square section relaxes to round through the shoulder.
    const t = THREE.MathUtils.clamp((y - yBody) / Math.max(1e-6, yNeck - yBody), 0, 1);
    const e = n + (2 - n) * t, asp = aspect + (1 - aspect) * t, p = 2 / e;
    for (let j = 0; j <= segs; j++) {
      const a = a0 + ((a1 - a0) * j) / segs, c = Math.cos(a), s = Math.sin(a);
      const rr = Math.max(0, r - inset);
      pos.push(rr * Math.sign(c) * Math.abs(c) ** p, y, rr * asp * Math.sign(s) * Math.abs(s) ** p);
      uv.push(opts.arc ? 1 - j / segs : j / segs, opts.y ? i / (prof.length - 1) : y / f.h);
    }
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * cols + j, b = a + cols;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (opts.cap) {
    // A flat top (the surface of the liquid).
    const top = (prof.length - 1) * cols, c = pos.length / 3;
    pos.push(0, prof[prof.length - 1][1], 0); uv.push(0.5, 1);
    for (let j = 0; j < segs; j++) idx.push(c, top + j + 1, top + j);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------- labels ----------

const SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';
const DIDONE = '"Bodoni MT", "Didot", Georgia, "Times New Roman", serif';
const SANS = '"Futura", "Century Gothic", "Trebuchet MS", "DejaVu Sans", sans-serif';
const SLAB = '"Rockwell", "Clarendon", "Courier New", serif';

/** Paper: a flat colour with fibre, a little foxing and a darker edge, as printed stock ages. */
function paper(k: Ink, color: string, seed: number, age = 0.5): void {
  const { g, w, h } = k, r = rng(seed);
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,250,235,${0.02 + r() * 0.03})` : `rgba(60,40,20,${0.015 + r() * 0.03})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 7, 1);
  }
  for (let i = 0; i < 8 * age; i++) {
    const x = r() * w, y = r() * h, rad = 6 + r() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(140,100,50,${0.05 * age})`); gr.addColorStop(1, 'rgba(140,100,50,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const v = g.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, `rgba(40,25,10,${0.18 * age})`); v.addColorStop(0.12, 'rgba(0,0,0,0)'); v.addColorStop(0.88, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(40,25,10,${0.2 * age})`);
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  // Paper is matt: roughness high, no metal (green = roughness, blue = metalness).
  k.m.fillStyle = 'rgb(0,215,0)'; k.m.fillRect(0, 0, w, h);
}

/** Use a colour that is printed in gold foil: shiny and metallic in the material maps. */
function foil(k: Ink, draw: (g: CanvasRenderingContext2D) => void, color = '#c9a24a'): void {
  k.g.save(); k.g.fillStyle = color; k.g.strokeStyle = color; draw(k.g); k.g.restore();
  k.m.save(); k.m.fillStyle = 'rgb(0,70,255)'; k.m.strokeStyle = 'rgb(0,70,255)'; draw(k.m); k.m.restore();
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, spacing = 0, maxW?: number): void {
  g.save(); g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
  const m = g.measureText(s).width;
  if (maxW && m > maxW) { g.translate(x, y); g.scale(maxW / m, 1); g.fillText(s, 0, 0); } else g.fillText(s, x, y);
  g.restore();
}

/** Text set round an arc, centred on the top of a circle. */
function arcText(g: CanvasRenderingContext2D, s: string, cx: number, cy: number, rad: number, font: string, color: string, spread: number, below = false): void {
  g.save(); g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = s.length;
  for (let i = 0; i < n; i++) {
    const a = (below ? Math.PI / 2 : -Math.PI / 2) + (below ? -1 : 1) * (((i + 0.5) / n) - 0.5) * spread;
    g.save(); g.translate(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); g.rotate(a + (below ? -Math.PI / 2 : Math.PI / 2)); g.fillText(s[i], 0, 0); g.restore();
  }
  g.restore();
}

function frame(g: CanvasRenderingContext2D, inset: number, w: number, h: number, color: string, lw: number, round = 0): void {
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
  if (round) g.roundRect(inset, inset, w - inset * 2, h - inset * 2, round); else g.rect(inset, inset, w - inset * 2, h - inset * 2);
  g.stroke(); g.restore();
}

/** A fine engraved rule with a diamond in the middle. */
function rule(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, color: string): void {
  const cx = (x0 + x1) / 2;
  g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0, y); g.lineTo(cx - 16, y); g.moveTo(cx + 16, y); g.lineTo(x1, y); g.stroke();
  g.beginPath(); g.moveTo(cx, y - 7); g.lineTo(cx + 9, y); g.lineTo(cx, y + 7); g.lineTo(cx - 9, y); g.closePath(); g.fill();
  g.restore();
}

/** Guilloche: the fine looping engraving on labels and banknotes. */
function guilloche(g: CanvasRenderingContext2D, cx: number, cy: number, rad: number, color: string, lw = 0.8): void {
  g.save(); g.strokeStyle = color; g.lineWidth = lw;
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2, rr = rad * (0.82 + 0.1 * Math.sin(a * 18 + k * 2.1) + 0.06 * Math.sin(a * 7 - k));
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, points = 5): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / points, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}

function shield(g: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  g.beginPath(); g.moveTo(cx - s, cy - s); g.lineTo(cx + s, cy - s); g.lineTo(cx + s, cy + s * 0.2);
  g.quadraticCurveTo(cx + s, cy + s * 1.1, cx, cy + s * 1.4); g.quadraticCurveTo(cx - s, cy + s * 1.1, cx - s, cy + s * 0.2); g.closePath();
}

const PAINTERS: Record<BottleKey, LabelPainter> = {
  // Square Tennessee whiskey: black label, white engraved type, a filigree border.
  tennessee: (k) => {
    const { g, w, h } = k; paper(k, '#111', 11, 0.2);
    frame(g, 18, w, h, '#e8e2d2', 3, 10); frame(g, 28, w, h, '#e8e2d2', 1);
    for (let i = 0; i < 60; i++) { const x = 40 + (i / 59) * (w - 80); g.fillStyle = '#d8d2c2'; g.beginPath(); g.arc(x, 44, 2.2, 0, 7); g.fill(); g.beginPath(); g.arc(x, h - 44, 2.2, 0, 7); g.fill(); }
    text(g, 'OLD No. 12', w / 2, h * 0.24, `bold 46px ${DIDONE}`, '#f2ecdc', 6);
    text(g, 'Hollis Ridge', w / 2, h * 0.47, `italic bold 104px ${SERIF}`, '#f6f0e2', 0, w - 120);
    rule(g, 120, w - 120, h * 0.63, '#d8d2c2');
    text(g, 'TENNESSEE SOUR MASH WHISKEY', w / 2, h * 0.73, `bold 34px ${DIDONE}`, '#e8e2d2', 3, w - 140);
    text(g, 'CHARCOAL MELLOWED · DROP BY DROP', w / 2, h * 0.84, `22px ${SERIF}`, '#bfb8a8', 4);
  },
  // Straight rye: cream stock, a red banner, black wood type.
  rye: (k) => {
    const { g, w, h } = k; paper(k, '#efe4c6', 12);
    frame(g, 16, w, h, '#2a1a10', 4); frame(g, 26, w, h, '#a52a1a', 2);
    text(g, 'OLD OVERLAND', w / 2, h * 0.27, `bold 92px ${SLAB}`, '#2a1a10', 2, w - 100);
    g.fillStyle = '#a52a1a'; g.beginPath(); g.moveTo(60, h * 0.42); g.lineTo(w - 60, h * 0.42); g.lineTo(w - 90, h * 0.51); g.lineTo(w - 60, h * 0.6); g.lineTo(60, h * 0.6); g.lineTo(90, h * 0.51); g.closePath(); g.fill();
    text(g, 'STRAIGHT RYE WHISKEY', w / 2, h * 0.51, `bold 44px ${SERIF}`, '#f6ead0', 3, w - 200);
    text(g, 'Bottled in Bond · 100 Proof', w / 2, h * 0.71, `italic 34px ${SERIF}`, '#2a1a10');
    text(g, 'PENNSYLVANIA', w / 2, h * 0.84, `bold 26px ${SERIF}`, '#6a4a2a', 8);
  },
  // London dry gin on green glass: white label, red seal, a crest.
  gin: (k) => {
    const { g, w, h } = k; paper(k, '#f3efe4', 13, 0.3);
    frame(g, 14, w, h, '#1e4a2a', 3);
    g.fillStyle = '#1e4a2a'; shield(g, w / 2, h * 0.2, 34); g.fill();
    g.fillStyle = '#f3efe4'; star(g, w / 2, h * 0.24, 18);
    text(g, "Wexley's", w / 2, h * 0.48, `italic bold 96px ${SERIF}`, '#1e3a24');
    text(g, 'LONDON DRY GIN', w / 2, h * 0.67, `bold 48px ${DIDONE}`, '#1e3a24', 5, w - 120);
    g.fillStyle = '#b0201a'; g.beginPath(); g.arc(w - 110, h * 0.8, 38, 0, 7); g.fill();
    text(g, 'W', w - 110, h * 0.8, `bold 40px ${SERIF}`, '#f6e6c8');
    text(g, 'DISTILLED · 1769', w / 2 - 40, h * 0.84, `24px ${SERIF}`, '#4a5a4a', 5);
  },
  // Vodka: white, a red band and an engraved double-eagle-like crest (a sunburst here).
  vodka: (k) => {
    const { g, w, h } = k; paper(k, '#f7f5f0', 14, 0.15);
    g.fillStyle = '#b3141c'; g.fillRect(0, h * 0.56, w, h * 0.2);
    foil(k, (c) => { c.fillRect(0, h * 0.545, w, 6); c.fillRect(0, h * 0.76, w, 6); });
    foil(k, (c) => { for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; c.save(); c.translate(w / 2, h * 0.24); c.rotate(a); c.fillRect(-2, 26, 4, 22); c.restore(); } c.beginPath(); c.arc(w / 2, h * 0.24, 22, 0, 7); c.fill(); });
    text(g, 'PETROVNA', w / 2, h * 0.45, `bold 92px ${DIDONE}`, '#1a1a1a', 10, w - 80);
    text(g, 'No. 21 VODKA', w / 2, h * 0.66, `bold 54px ${DIDONE}`, '#fff', 6);
    text(g, 'TRIPLE DISTILLED · 80 PROOF', w / 2, h * 0.87, `24px ${SERIF}`, '#555', 4);
  },
  // Dark rum: black stock, gold foil, a ship's wheel.
  rum: (k) => {
    const { g, w, h } = k; paper(k, '#151210', 15, 0.1);
    foil(k, (c) => { c.lineWidth = 4; c.beginPath(); c.roundRect(20, 20, w - 40, h - 40, 24); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.roundRect(32, 32, w - 64, h - 64, 18); c.stroke(); });
    foil(k, (c) => { c.lineWidth = 5; c.beginPath(); c.arc(w / 2, h * 0.24, 34, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.beginPath(); c.moveTo(w / 2, h * 0.24); c.lineTo(w / 2 + Math.cos(a) * 50, h * 0.24 + Math.sin(a) * 50); c.stroke(); } });
    foil(k, (c) => { c.font = `bold 82px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BAHÍA REAL', w / 2, h * 0.5); });
    text(g, 'Añejo · Dark Rum of the Islands', w / 2, h * 0.68, `italic 38px ${SERIF}`, '#d9c48a');
    text(g, 'AGED IN OAK', w / 2, h * 0.83, `bold 26px ${SERIF}`, '#a08a5a', 8);
  },
  // A tall golden Italian liqueur: yellow stock, red and gold, a column.
  liquore: (k) => {
    const { g, w, h } = k; paper(k, '#f4e39a', 16, 0.35);
    foil(k, (c) => { c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); });
    g.fillStyle = '#8a1a14'; g.fillRect(40, h * 0.36, w - 80, h * 0.26);
    text(g, 'Aurelio', w / 2, h * 0.2, `italic bold 76px ${SERIF}`, '#6a3a08');
    foil(k, (c) => { c.font = `bold 62px ${DIDONE}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText("LIQUORE D'ORO", w / 2, h * 0.49); });
    text(g, 'Vaniglia · Anice · Erbe', w / 2, h * 0.73, `italic 34px ${SERIF}`, '#6a3a08');
    text(g, 'LIVORNO', w / 2, h * 0.86, `bold 24px ${SERIF}`, '#8a5a18', 10);
  },
  // Tequila: terracotta and a drawn agave.
  tequila: (k) => {
    const { g, w, h } = k; paper(k, '#f1dcb2', 17);
    frame(g, 14, w, h, '#8a3414', 5, 6);
    g.fillStyle = '#5a6a3a';
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28; g.save(); g.translate(w / 2, h * 0.36); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(-9, 0); g.quadraticCurveTo(-4, -70 + Math.abs(i - 4) * 8, 0, -96 + Math.abs(i - 4) * 12); g.quadraticCurveTo(4, -70 + Math.abs(i - 4) * 8, 9, 0); g.fill(); g.restore(); }
    g.fillStyle = '#c8501a'; g.beginPath(); g.arc(w - 120, h * 0.2, 34, 0, 7); g.fill();
    arcText(g, 'DESTILERÍA DEL VALLE', w / 2, h * 0.4, 150, `bold 24px ${SERIF}`, '#8a3414', 2.0);
    text(g, 'SOL DE JALISCO', w / 2, h * 0.55, `bold 70px ${SLAB}`, '#6a2a10', 2, w - 80);
    text(g, 'TEQUILA · 100% AGAVE', w / 2, h * 0.71, `bold 36px ${SERIF}`, '#8a3414', 4);
    text(g, 'Hecho en México', w / 2, h * 0.85, `italic 28px ${SERIF}`, '#6a4a2a');
  },
  // Sweet vermouth: deep red stock, cream type, a medallion.
  sweetVermouth: (k) => {
    const { g, w, h } = k; paper(k, '#7a1a14', 18, 0.2);
    foil(k, (c) => { c.lineWidth = 3; c.strokeRect(16, 16, w - 32, h - 32); });
    guilloche(g, w / 2, h * 0.27, 52, 'rgba(240,216,176,.7)');
    foil(k, (c) => { c.beginPath(); c.arc(w / 2, h * 0.27, 26, 0, 7); c.fill(); });
    text(g, 'ROSSO DI TORINO', w / 2, h * 0.56, `bold 60px ${DIDONE}`, '#f0d8b0', 4, w - 90);
    text(g, 'Vermouth', w / 2, h * 0.72, `italic 52px ${SERIF}`, '#f0d8b0');
    text(g, 'DAL 1863', w / 2, h * 0.86, `24px ${SERIF}`, '#e0b89a', 10);
  },
  // Dry vermouth: pale green and white.
  dryVermouth: (k) => {
    const { g, w, h } = k; paper(k, '#eef0e0', 19, 0.25);
    frame(g, 16, w, h, '#2a5a3a', 3); frame(g, 24, w, h, '#2a5a3a', 1);
    guilloche(g, w / 2, h * 0.26, 50, 'rgba(42,90,58,.6)');
    text(g, 'CHAMBÉRY', w / 2, h * 0.53, `bold 70px ${DIDONE}`, '#2a5a3a', 6, w - 90);
    text(g, 'Extra Dry Vermouth', w / 2, h * 0.7, `italic 44px ${SERIF}`, '#2a4a30');
    text(g, 'FRANCE', w / 2, h * 0.85, `bold 24px ${SERIF}`, '#5a7a5a', 12);
  },
  // Bourbon decanter: gold label, black type, a horse and rider (a star here).
  bourbon: (k) => {
    const { g, w, h } = k; paper(k, '#e6c26a', 20, 0.3);
    g.fillStyle = '#2a1a10'; g.fillRect(24, 24, w - 48, h - 48);
    foil(k, (c) => { c.fillRect(34, 34, w - 68, h - 68); });
    g.fillStyle = '#2a1a10'; star(g, w / 2, h * 0.22, 30);
    text(g, 'BARDSTOWN', w / 2, h * 0.44, `bold 80px ${DIDONE}`, '#2a1a10', 6, w - 120);
    text(g, 'Reserve', w / 2, h * 0.6, `italic bold 60px ${SERIF}`, '#2a1a10');
    text(g, 'KENTUCKY STRAIGHT BOURBON', w / 2, h * 0.76, `bold 30px ${SERIF}`, '#2a1a10', 2, w - 140);
  },
  menthe: (k) => {
    const { g, w, h } = k; paper(k, '#e6f0de', 21, 0.3);
    frame(g, 14, w, h, '#1a5a2a', 4, 30);
    text(g, 'Delacroix', w / 2, h * 0.27, `italic bold 74px ${SERIF}`, '#1a4a22');
    g.fillStyle = '#2aa04a'; g.fillRect(50, h * 0.42, w - 100, h * 0.22);
    text(g, 'CRÈME DE MENTHE', w / 2, h * 0.53, `bold 52px ${DIDONE}`, '#f4fbf0', 3, w - 130);
    text(g, 'Liqueur · Paris', w / 2, h * 0.78, `italic 34px ${SERIF}`, '#1a4a22');
  },
  cacao: (k) => {
    const { g, w, h } = k; paper(k, '#efe0c4', 22, 0.35);
    frame(g, 14, w, h, '#3a2010', 4, 30);
    text(g, 'Delacroix', w / 2, h * 0.27, `italic bold 74px ${SERIF}`, '#3a2010');
    g.fillStyle = '#4a2a14'; g.fillRect(50, h * 0.42, w - 100, h * 0.22);
    text(g, 'CRÈME DE CACAO', w / 2, h * 0.53, `bold 52px ${DIDONE}`, '#f6e6c8', 3, w - 130);
    text(g, 'Liqueur · Paris', w / 2, h * 0.78, `italic 34px ${SERIF}`, '#3a2010');
  },
  // Red aperitivo bitter: white with a big red name.
  bitter: (k) => {
    const { g, w, h } = k; paper(k, '#f6efe0', 23, 0.25);
    g.fillStyle = '#b01020'; g.fillRect(0, 0, w, 40); g.fillRect(0, h - 40, w, 40);
    text(g, 'Rossetti', w / 2, h * 0.38, `italic bold 110px ${SERIF}`, '#b01020');
    text(g, 'AMARO · APERITIVO', w / 2, h * 0.62, `bold 42px ${SANS}`, '#1a1a1a', 6, w - 100);
    text(g, 'MILANO', w / 2, h * 0.78, `bold 26px ${SANS}`, '#6a6a6a', 14);
  },
  tripleSec: (k) => {
    const { g, w, h } = k; paper(k, '#f6efe0', 24, 0.2);
    g.fillStyle = '#e86a10'; g.beginPath(); g.arc(w / 2, h * 0.27, 46, 0, 7); g.fill();
    g.strokeStyle = '#f6efe0'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(w / 2, h * 0.27); g.lineTo(w / 2 + Math.cos(a) * 40, h * 0.27 + Math.sin(a) * 40); g.stroke(); }
    text(g, 'MARCHAND', w / 2, h * 0.56, `bold 70px ${DIDONE}`, '#c85a10', 6, w - 100);
    text(g, 'Triple Sec · Curaçao', w / 2, h * 0.73, `italic 40px ${SERIF}`, '#6a3a10');
    text(g, 'ANGERS', w / 2, h * 0.86, `24px ${SERIF}`, '#8a5a2a', 12);
  },
  grenadine: (k) => {
    const { g, w, h } = k; paper(k, '#f6e6c8', 25, 0.3);
    frame(g, 16, w, h, '#9a0a1a', 6, 40);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#9a0a1a'; g.beginPath(); g.arc(w / 2 - 60 + i * 30, h * 0.25 + (i % 2) * 10, 14, 0, 7); g.fill(); }
    text(g, 'Rosée', w / 2, h * 0.52, `italic bold 88px ${SERIF}`, '#9a0a1a');
    text(g, 'GRENADINE SYRUP', w / 2, h * 0.73, `bold 38px ${SERIF}`, '#5a0a10', 4, w - 140);
  },
  // Blended Scotch: cream, a tartan band and a stag's head (a crest).
  scotch: (k) => {
    const { g, w, h } = k; paper(k, '#ece0c0', 26);
    const tartan = (y: number, hh: number) => {
      g.fillStyle = '#1a3a2a'; g.fillRect(0, y, w, hh);
      for (let x = 0; x < w; x += 24) { g.fillStyle = 'rgba(160,30,30,.55)'; g.fillRect(x, y, 6, hh); g.fillStyle = 'rgba(20,20,60,.5)'; g.fillRect(x + 12, y, 3, hh); }
      for (let yy = y; yy < y + hh; yy += 12) { g.fillStyle = 'rgba(160,30,30,.4)'; g.fillRect(0, yy, w, 3); }
    };
    tartan(0, 46); tartan(h - 46, 46);
    foil(k, (c) => { shield(c, w / 2, h * 0.24, 30); c.fill(); });
    text(g, 'STRATHMORE', w / 2, h * 0.5, `bold 78px ${DIDONE}`, '#2a1a10', 6, w - 100);
    text(g, '12 Years Old · Blended Scotch Whisky', w / 2, h * 0.67, `italic 34px ${SERIF}`, '#3a2a14', 0, w - 100);
    text(g, 'PERTH', w / 2, h * 0.8, `bold 24px ${SERIF}`, '#6a4a2a', 12);
  },
  // Aromatic bitters: a small dasher, yellow and red.
  bitters: (k) => {
    const { g, w, h } = k; paper(k, '#f6e8a8', 27, 0.4);
    g.fillStyle = '#a01a14'; g.fillRect(0, h * 0.4, w, h * 0.22);
    text(g, 'PORT ROYAL', w / 2, h * 0.24, `bold 70px ${DIDONE}`, '#3a1a10', 4, w - 80);
    text(g, 'AROMATIC BITTERS', w / 2, h * 0.51, `bold 48px ${DIDONE}`, '#f6e8a8', 3, w - 80);
    text(g, 'A few dashes · since 1824', w / 2, h * 0.76, `italic 34px ${SERIF}`, '#3a1a10');
  },
};

// ---------- the stock ----------

const F = {
  square: { h: 0.27, r: 0.044, body: 0.6, shoulder: 0.72, neckR: 0.014, n: 7 },
  round: { h: 0.29, r: 0.04, body: 0.6, shoulder: 0.78, neckR: 0.0135 },
  gin: { h: 0.27, r: 0.043, body: 0.66, shoulder: 0.76, neckR: 0.016, n: 3.2 },
  vodka: { h: 0.32, r: 0.037, body: 0.58, shoulder: 0.74, neckR: 0.013 },
  flask: { h: 0.23, r: 0.052, body: 0.6, shoulder: 0.76, neckR: 0.014, n: 2.6, aspect: 0.42 },
  tall: { h: 0.44, r: 0.042, body: 0.62, shoulder: 0.8, neckR: 0.012, taper: 0.68 },
  bordeaux: { h: 0.31, r: 0.037, body: 0.62, shoulder: 0.7, neckR: 0.0135 },
  decanter: { h: 0.2, r: 0.054, body: 0.7, shoulder: 0.8, neckR: 0.017, n: 6, aspect: 0.82, lip: 0.008 },
  dumpy: { h: 0.27, r: 0.045, body: 0.55, shoulder: 0.74, neckR: 0.014, n: 2.4 },
  squat: { h: 0.21, r: 0.048, body: 0.56, shoulder: 0.74, neckR: 0.013 },
  dasher: { h: 0.17, r: 0.027, body: 0.6, shoulder: 0.76, neckR: 0.009, lip: 0.006 },
} satisfies Record<string, Form>;

export const STOCK: BottleSpec[] = [
  { key: 'tennessee', kind: 'whiskey', form: F.square, glass: 0xece6d8, liquid: 0x8a3a0a, fill: 0.66, closure: 'screwBlack', band: [0.18, 0.92], arc: 1.5, paint: PAINTERS.tennessee, neckBand: '#111' },
  { key: 'gin', kind: 'gin', form: F.gin, glass: 0x3f7a4a, liquid: 0xe8efe0, fill: 0.8, closure: 'screwGold', band: [0.12, 0.9], arc: 2.0, paint: PAINTERS.gin },
  { key: 'vodka', kind: 'vodka', form: F.vodka, glass: 0xf0f4f6, liquid: 0xf2f6f6, fill: 0.6, closure: 'screwRed', band: [0.14, 0.92], arc: 2.2, paint: PAINTERS.vodka, neckBand: '#b3141c' },
  { key: 'rum', kind: 'rum', form: F.flask, glass: 0xd8c4a0, liquid: 0x4a1a06, fill: 0.75, closure: 'screwGold', band: [0.15, 0.9], arc: 1.3, paint: PAINTERS.rum },
  { key: 'liquore', kind: 'Galliano-style liqueur', form: F.tall, glass: 0xf4ecc0, liquid: 0xf2d43a, fill: 0.85, closure: 'foilGold', band: [0.1, 0.62], arc: 2.0, paint: PAINTERS.liquore },
  { key: 'tequila', kind: 'tequila', form: F.round, glass: 0xece2c8, liquid: 0xd8a03a, fill: 0.6, closure: 'cork', band: [0.14, 0.9], arc: 2.1, paint: PAINTERS.tequila },
  { key: 'sweetVermouth', kind: 'sweet vermouth', form: F.bordeaux, glass: 0x3a2a18, liquid: 0x7a1410, fill: 0.7, closure: 'foilRed', band: [0.16, 0.86], arc: 2.0, paint: PAINTERS.sweetVermouth },
  { key: 'dryVermouth', kind: 'dry vermouth', form: F.bordeaux, glass: 0x6a8a5a, liquid: 0xe8eac8, fill: 0.55, closure: 'foilGold', band: [0.16, 0.86], arc: 2.0, paint: PAINTERS.dryVermouth },
  { key: 'rye', kind: 'rye', form: F.round, glass: 0xe2d8c0, liquid: 0x8a3a0a, fill: 0.7, closure: 'screwBlack', band: [0.12, 0.92], arc: 2.2, paint: PAINTERS.rye },
  { key: 'bourbon', kind: 'bourbon', form: F.decanter, glass: 0xe8dcc8, liquid: 0x9a4a12, fill: 0.5, closure: 'stopper', band: [0.22, 0.86], arc: 1.4, paint: PAINTERS.bourbon },
  { key: 'menthe', kind: 'crème de menthe', form: F.round, glass: 0xe8f0e8, liquid: 0x2aa04a, fill: 0.65, closure: 'screwGold', band: [0.14, 0.88], arc: 2.0, paint: PAINTERS.menthe },
  { key: 'cacao', kind: 'crème de cacao', form: F.round, glass: 0xe2d8c0, liquid: 0x4a2008, fill: 0.55, closure: 'screwGold', band: [0.14, 0.88], arc: 2.0, paint: PAINTERS.cacao },
  { key: 'bitter', kind: 'bitter aperitivo', form: F.vodka, glass: 0xf0e8e0, liquid: 0xb01020, fill: 0.7, closure: 'screwBlack', band: [0.16, 0.86], arc: 2.0, paint: PAINTERS.bitter },
  { key: 'tripleSec', kind: 'triple sec', form: F.squat, glass: 0xece6dc, liquid: 0xf0e2b8, fill: 0.6, closure: 'cork', band: [0.14, 0.9], arc: 2.2, paint: PAINTERS.tripleSec },
  { key: 'grenadine', kind: 'grenadine', form: F.round, glass: 0xe8dcd8, liquid: 0x9a0a1a, fill: 0.55, closure: 'screwRed', band: [0.14, 0.86], arc: 2.0, paint: PAINTERS.grenadine },
  { key: 'scotch', kind: 'Scotch', form: F.dumpy, glass: 0x5a4a2a, liquid: 0xa85a16, fill: 0.4, closure: 'screwGold', band: [0.14, 0.88], arc: 2.0, paint: PAINTERS.scotch },
  { key: 'bitters', kind: 'aromatic bitters', form: F.dasher, glass: 0x5a3a20, liquid: 0x4a0a06, fill: 0.7, closure: 'screwBlack', band: [0.08, 0.92], arc: 2.6, paint: PAINTERS.bitters },
];

// ---------- materials and assembly ----------

export interface BottleMats {
  /** See-through glass that refracts what is behind it (desktop, close up). */
  fine: boolean;
  env?: number;
  labelRes: number;
}

export interface BuiltBottle {
  group: THREE.Group;
  spec: BottleSpec;
  /** Glass materials, so they can be switched between plain and refracting. */
  glass: THREE.MeshPhysicalMaterial;
  /** The tip of the neck, in the bottle's own frame. */
  lip: THREE.Vector3;
}

const labelCache = new Map<string, { map: THREE.CanvasTexture; rm: THREE.CanvasTexture }>();

function labelMaps(spec: BottleSpec, res: number): { map: THREE.CanvasTexture; rm: THREE.CanvasTexture } {
  const id = `${spec.key}@${res}`;
  const hit = labelCache.get(id); if (hit) return hit;
  // Labels are wider than tall in the same proportion as the band they wrap.
  const w = res, h = res / 2;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cm = document.createElement('canvas'); cm.width = w; cm.height = h;
  const k: Ink = { g: c.getContext('2d')!, m: cm.getContext('2d')!, w, h };
  // Painters work on a 1024 x 512 page.
  const s = w / 1024; k.g.scale(s, s); k.m.scale(s, s); k.w = 1024; k.h = 512;
  spec.paint(k);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const rm = new THREE.CanvasTexture(cm); rm.anisotropy = 8;
  const out = { map, rm }; labelCache.set(id, out); return out;
}

function closureMesh(kind: Closure, f: Form, mats: { brass: THREE.Material; black: THREE.Material; red: THREE.Material; cork: THREE.Material; wood: THREE.Material }): THREE.Object3D {
  const g = new THREE.Group(), R = f.neckR * 1.18;
  if (kind.startsWith('screw')) {
    // A ribbed screw cap.
    const geo = new THREE.CylinderGeometry(R, R, 0.026, 72, 1);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z); if (r > R * 0.9) { const k = 1 + 0.025 * Math.cos(a * 36); p.setX(i, x * k); p.setZ(i, z * k); } }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, kind === 'screwGold' ? mats.brass : kind === 'screwRed' ? mats.red : mats.black);
    m.position.y = f.h + 0.009; g.add(m);
  } else if (kind === 'cork' || kind === 'stopper') {
    // A bar-top cork: wooden head on a cork shank.
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(f.neckR * 0.95, f.neckR * 0.9, 0.02, 24), mats.cork); shank.position.y = f.h + 0.004; g.add(shank);
    const head = kind === 'stopper'
      ? new THREE.Mesh(new THREE.SphereGeometry(f.neckR * 2.1, 28, 16), mats.wood)
      : new THREE.Mesh(new THREE.CylinderGeometry(R * 1.12, R * 1.18, 0.018, 32), mats.wood);
    if (kind === 'stopper') head.scale.y = 0.75;
    head.position.y = f.h + (kind === 'stopper' ? 0.026 : 0.02); g.add(head);
  } else {
    // A foil capsule over the cork, down the neck.
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.05, 0.07, 40), kind === 'foilGold' ? mats.brass : mats.red);
    cap.position.y = f.h - 0.03; g.add(cap);
    const top = new THREE.Mesh(new THREE.CircleGeometry(R * 1.02, 40), kind === 'foilGold' ? mats.brass : mats.red); top.rotation.x = -Math.PI / 2; top.position.y = f.h + 0.0052; g.add(top);
  }
  return g;
}

/** Build one bottle. Its origin is the middle of its base. */
export function buildBottle(spec: BottleSpec, opts: BottleMats, shared: { brass: THREE.Material; black: THREE.Material; red: THREE.Material; cork: THREE.Material; wood: THREE.Material }): BuiltBottle {
  const f = spec.form, group = new THREE.Group(); group.name = `bottle:${spec.key}`;
  const glass = new THREE.MeshPhysicalMaterial({
    color: spec.glass, roughness: 0.04, metalness: 0, ior: 1.5, thickness: 0.004, envMapIntensity: opts.env ?? 1.4,
    transparent: true, opacity: 0.34, depthWrite: false, specularIntensity: 1, side: THREE.FrontSide,
    attenuationColor: new THREE.Color(spec.glass), attenuationDistance: 0.25,
  });
  group.add(new THREE.Mesh(bottleGeometry(f), glass));
  // The spirit inside: the same shape, a wall's thickness in, cut off at its level.
  const level = f.body * f.h * spec.fill + (spec.fill > 0.95 ? (f.shoulder - f.body) * f.h : 0);
  const liq = new THREE.MeshStandardMaterial({ color: spec.liquid, roughness: 0.15, metalness: 0, emissive: spec.liquid, emissiveIntensity: 0.18 });
  const liquid = new THREE.Mesh(bottleGeometry(f, { inset: 0.0032, yMax: Math.max(0.01, level), cap: true, segments: 40 }), liq);
  liquid.position.y = 0.002; liquid.renderOrder = -1; group.add(liquid);
  // The label, a hair proud of the glass, wrapped round the front.
  const { map, rm } = labelMaps(spec, opts.labelRes);
  const y0 = spec.band[0] * f.body * f.h + 0.004, y1 = spec.band[1] * f.body * f.h;
  const labelMat = new THREE.MeshStandardMaterial({ map, roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, envMapIntensity: 1.2 });
  const label = new THREE.Mesh(bottleGeometry(f, { inset: -0.0007, y: [y0, y1], arc: [Math.PI / 2 - spec.arc / 2, Math.PI / 2 + spec.arc / 2], segments: 48 }), labelMat);
  group.add(label);
  if (spec.neckBand) {
    const yn0 = f.shoulder * f.h + 0.006, yn1 = yn0 + 0.03;
    const band = new THREE.Mesh(bottleGeometry(f, { inset: -0.0007, y: [yn0, yn1], segments: 40 }), new THREE.MeshStandardMaterial({ color: spec.neckBand, roughness: 0.6 }));
    group.add(band);
  }
  group.add(closureMesh(spec.closure, f, shared));
  return { group, spec, glass, lip: new THREE.Vector3(0, f.h, 0) };
}
