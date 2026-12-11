import * as THREE from 'three';
import type { RecordInfo } from '../wall/catalog';
import { bands as makeBands, LABEL_R, RECORD_R, type Band } from './grooves';

/** Canvas textures for sleeves and records. */

const PALETTE = ['#d0561c', '#e8a92a', '#5f6a1f', '#8a2f1a', '#2f5d62', '#b5541f', '#6e2e10', '#c9a24a'];

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function hashColor(s: string, k = 0): string {
  let h = k;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** Load an image with CORS so WebGL and canvas can use it. Null on failure. */
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines = 3): number {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y); y += lh; line = w;
      if (++lines >= maxLines - 1) { line = words.slice(words.indexOf(w)).join(' '); break; }
    } else line = test;
  }
  g.fillText(line, x, y);
  return y + lh;
}

/** Front of the sleeve: the album cover, or a period-style placeholder. */
export function sleeveFront(r: RecordInfo, img: HTMLImageElement | null): THREE.CanvasTexture {
  const [c, g] = canvas(512);
  if (img) {
    g.drawImage(img, 0, 0, 512, 512);
  } else {
    const a = hashColor(r.title), b = hashColor(r.artist, 3);
    g.fillStyle = a; g.fillRect(0, 0, 512, 512);
    g.fillStyle = b;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(256, 620, 470 - k * 62, Math.PI, 0); g.fill(); g.fillStyle = k % 2 ? b : '#f3e2c0'; }
    g.fillStyle = 'rgba(20,12,7,.82)'; g.fillRect(0, 0, 512, 190);
    g.fillStyle = '#f3e2c0'; g.textAlign = 'left';
    g.font = 'bold 44px Georgia, serif';
    const y = wrap(g, r.title, 30, 70, 452, 48, 2);
    g.font = '28px sans-serif'; g.fillText(r.artist, 30, y + 4);
  }
  // Ring wear: the faint circle a record leaves on its sleeve over the years.
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 6;
  g.beginPath(); g.arc(256, 256, 236, 0, Math.PI * 2); g.stroke();
  return tex(c);
}

/** Back of the sleeve: cardboard with the track list once it is known. */
export function sleeveBack(r: RecordInfo): THREE.CanvasTexture {
  const [c, g] = canvas(512);
  g.fillStyle = '#e9dcc2'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#3a2414'; g.textAlign = 'left';
  g.font = 'bold 26px Georgia, serif'; wrap(g, r.title.toUpperCase(), 28, 48, 456, 28, 2);
  g.font = '18px sans-serif'; g.fillText(`${r.artist}${r.year ? ` · ${r.year}` : ''}`, 28, 110);
  g.font = '16px sans-serif';
  (r.tracks ?? []).slice(0, 18).forEach((t, i) => {
    const m = Math.floor(t.durationMs / 60000), s = String(Math.floor(t.durationMs / 1000) % 60).padStart(2, '0');
    g.fillText(`${i + 1}. ${t.name}`.slice(0, 44), 28, 150 + i * 19);
    g.textAlign = 'right'; g.fillText(`${m}:${s}`, 484, 150 + i * 19); g.textAlign = 'left';
  });
  if (!r.tracks) { g.fillStyle = '#8a6a4a'; g.fillText('Sign in to Spotify to see the track list.', 28, 150); }
  return tex(c);
}

/** The record's playing surface: grooves, track gaps, and the center label. */
export function recordFace(r: RecordInfo, b: Band[], label: HTMLImageElement | null): THREE.CanvasTexture {
  const S = 1024, C = S / 2, px = (m: number) => (m / RECORD_R) * C;
  const [c, g] = canvas(S);
  g.fillStyle = '#070707'; g.beginPath(); g.arc(C, C, C, 0, Math.PI * 2); g.fill();
  // Grooves: fine rings with slight variation, so the surface catches light.
  for (const band of b) {
    for (let rr = px(band.outer); rr > px(band.inner); rr -= 1.5) {
      g.strokeStyle = Math.random() < 0.5 ? '#141414' : '#0c0c0c';
      g.lineWidth = 1;
      g.beginPath(); g.arc(C, C, rr, 0, Math.PI * 2); g.stroke();
    }
  }
  // Gaps between tracks: smooth vinyl reads lighter.
  for (let i = 0; i < b.length - 1; i++) {
    g.strokeStyle = '#262626'; g.lineWidth = Math.max(2, px(b[i].inner) - px(b[i + 1].outer));
    g.beginPath(); g.arc(C, C, (px(b[i].inner) + px(b[i + 1].outer)) / 2, 0, Math.PI * 2); g.stroke();
  }
  // Label.
  const lr = px(LABEL_R);
  g.save(); g.beginPath(); g.arc(C, C, lr, 0, Math.PI * 2); g.clip();
  if (label) {
    g.drawImage(label, C - lr, C - lr, lr * 2, lr * 2);
  } else {
    g.fillStyle = hashColor(r.title); g.fillRect(C - lr, C - lr, lr * 2, lr * 2);
    g.fillStyle = '#f3e2c0'; g.textAlign = 'center'; g.font = 'bold 26px Georgia, serif';
    wrap(g, r.title, C, C - 50, lr * 1.6, 28, 2);
    g.font = '20px sans-serif'; g.fillText(r.artist, C, C + 70);
  }
  g.restore();
  g.fillStyle = '#000'; g.beginPath(); g.arc(C, C, 7, 0, Math.PI * 2); g.fill();
  return tex(c);
}

/** A fixed highlight laid over the spinning record, like a lamp reflected in vinyl. */
export function sheenTexture(): THREE.CanvasTexture {
  const S = 512, C = S / 2;
  const [c, g] = canvas(S);
  for (const a0 of [-0.5, Math.PI - 0.5]) {
    const grad = g.createRadialGradient(C, C, 30, C, C, C);
    grad.addColorStop(0, 'rgba(255,240,220,0)');
    grad.addColorStop(0.5, 'rgba(255,240,220,.16)');
    grad.addColorStop(1, 'rgba(255,240,220,.04)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(C, C); g.arc(C, C, C, a0, a0 + 0.45); g.closePath(); g.fill();
  }
  return tex(c);
}

/** Default bands when the track list is unknown: eight equal tracks. */
export const UNKNOWN_BANDS = makeBands(new Array(8).fill(1));
