import * as THREE from 'three';
import { extrapolatedPosition, type PlayerState, type PlaylistInfo } from '../music/source';

/**
 * The jukebox glass: a Winamp-era player face in the spirit of Soranix, drawn on
 * a canvas and used as a texture. Spotify gives no audio data to new apps, so the
 * spectrum is choreographed from the clock and the track, not measured.
 */

const W = 512, H = 464;
const LCD = '#7dff7a', LCD_DIM = '#163a17', AMBER = '#e8a92a', CREAM = '#f3e2c0';

// Seven-segment digits: segments a b c d e f g.
const SEG: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg',
  '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '',
};

function digit(g: CanvasRenderingContext2D, ch: string, x: number, y: number, w: number, h: number): void {
  const t = Math.max(3, w * 0.18), on = SEG[ch] ?? '';
  const seg = (k: string, sx: number, sy: number, sw: number, sh: number) => {
    g.fillStyle = on.includes(k) ? LCD : LCD_DIM; g.fillRect(sx, sy, sw, sh);
  };
  const hh = h / 2;
  seg('a', x + t, y, w - 2 * t, t);
  seg('b', x + w - t, y + t, t, hh - t);
  seg('c', x + w - t, y + hh, t, hh - t);
  seg('d', x + t, y + h - t, w - 2 * t, t);
  seg('e', x, y + hh, t, hh - t);
  seg('f', x, y + t, t, hh - t);
  seg('g', x + t, y + hh - t / 2, w - 2 * t, t);
}

function hash(n: number): number { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

export class JukeboxPanel {
  readonly texture: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private state: PlayerState = { ready: false, playing: false, positionMs: 0, measuredAt: 0 };
  private playlists: PlaylistInfo[] = [];
  private current?: string;
  private sourceName = '';
  private bars = new Float32Array(20);
  private lastDraw = 0;

  constructor(screen: THREE.Mesh) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    this.g = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const m = screen.material as THREE.MeshBasicMaterial;
    m.map = this.texture; m.color.set(0xffffff); m.needsUpdate = true;
  }

  setState(s: PlayerState, sourceName: string): void { this.state = s; this.sourceName = sourceName; }
  setPlaylists(p: PlaylistInfo[], current?: string): void { this.playlists = p; this.current = current; }

  /** Redraw at up to 30 fps. */
  tick(t: number): void {
    if (t - this.lastDraw < 33) return;
    this.lastDraw = t;
    const g = this.g, s = this.state;
    g.fillStyle = '#1b1410'; g.fillRect(0, 0, W, H);

    // Title bar.
    g.fillStyle = '#3a2414'; g.fillRect(0, 0, W, 28);
    g.fillStyle = AMBER; g.font = 'bold 15px monospace'; g.textAlign = 'left';
    g.fillText('PIT JUKEBOX', 12, 19);
    g.textAlign = 'right'; g.fillStyle = CREAM; g.fillText(this.sourceName.toUpperCase(), W - 12, 19);

    // LCD well.
    g.fillStyle = '#050805'; g.fillRect(12, 40, W - 24, 150);
    g.strokeStyle = '#4a3020'; g.lineWidth = 2; g.strokeRect(12, 40, W - 24, 150);

    // Time, m:ss in seven segments.
    const pos = s.track ? extrapolatedPosition(s) : 0;
    const sec = Math.floor(pos / 1000);
    const mm = String(Math.min(99, Math.floor(sec / 60))).padStart(2, ' ');
    const ss = String(sec % 60).padStart(2, '0');
    const dw = 26, dh = 46, dy = 56;
    digit(g, mm[0], 28, dy, dw, dh); digit(g, mm[1], 60, dy, dw, dh);
    g.fillStyle = Math.floor(t / 500) % 2 || s.playing ? LCD : LCD_DIM; g.fillRect(93, dy + 12, 5, 5); g.fillRect(93, dy + 30, 5, 5);
    digit(g, ss[0], 104, dy, dw, dh); digit(g, ss[1], 136, dy, dw, dh);

    // Play state glyph.
    g.fillStyle = LCD;
    if (s.playing) { g.beginPath(); g.moveTo(28, 116); g.lineTo(28, 132); g.lineTo(42, 124); g.fill(); }
    else { g.fillRect(28, 116, 5, 16); g.fillRect(37, 116, 5, 16); }

    // Kbps / kHz labels, Winamp-style.
    g.font = 'bold 12px monospace'; g.textAlign = 'left';
    g.fillStyle = LCD; g.fillText(s.track ? '320' : '---', 56, 128); g.fillStyle = '#5fa85c'; g.fillText('KBPS', 84, 128);
    g.fillStyle = LCD; g.fillText(s.track ? '44' : '--', 124, 128); g.fillStyle = '#5fa85c'; g.fillText('KHZ', 144, 128);

    // Scrolling title.
    const title = s.track ? `${s.track.artist} - ${s.track.title}  ***  ` : `${s.status ?? 'No record playing'}  ***  `;
    g.save(); g.beginPath(); g.rect(184, 52, W - 208, 24); g.clip();
    g.font = 'bold 16px monospace'; g.fillStyle = LCD;
    const tw = g.measureText(title).width;
    const off = s.track || title.length > 34 ? (t / 40) % tw : 0;
    g.fillText(title, 188 - off, 70); if (off) g.fillText(title, 188 - off + tw, 70);
    g.restore();
    if (s.track) { g.font = '12px monospace'; g.fillStyle = '#5fa85c'; g.fillText(s.track.album.slice(0, 38), 188, 92); }

    // Choreographed spectrum: a beat at ~112 bpm, shaped per bar, seeded by the track.
    const seed = s.track ? s.track.title.length * 7 + s.track.artist.length : 1;
    const beat = (pos / 1000) * (112 / 60);
    const pulse = Math.pow(1 - (beat % 1), 3);
    const bx = 188, by = 182, bw = 13, gap = 3;
    for (let i = 0; i < this.bars.length; i++) {
      const shape = 0.35 + 0.65 * Math.exp(-((i - 4) ** 2) / 30);
      const wob = 0.5 + 0.5 * Math.sin(pos / (180 + hash(i + seed) * 260) + i);
      const target = s.playing ? Math.min(1, shape * (0.35 * wob + 0.55 * pulse * (0.6 + 0.4 * hash(i * 3 + Math.floor(beat)))) + 0.05) : 0;
      this.bars[i] += (target - this.bars[i]) * (target > this.bars[i] ? 0.6 : 0.12);
      const hgt = Math.round(this.bars[i] * 80 / 4) * 4;
      for (let y = 0; y < hgt; y += 4) {
        const k = y / 80;
        g.fillStyle = k > 0.75 ? '#ff5a36' : k > 0.5 ? AMBER : LCD;
        g.fillRect(bx + i * (bw + gap), by - y - 3, bw, 3);
      }
    }

    // Progress bar.
    const dur = s.track?.durationMs ?? 0;
    g.fillStyle = '#2a1b10'; g.fillRect(12, 202, W - 24, 10);
    if (dur) { g.fillStyle = AMBER; g.fillRect(12, 202, (W - 24) * Math.min(1, pos / dur), 10); }

    // Playlist window.
    g.fillStyle = '#050805'; g.fillRect(12, 224, W - 24, 228);
    g.strokeStyle = '#4a3020'; g.strokeRect(12, 224, W - 24, 228);
    g.font = 'bold 15px monospace'; g.textAlign = 'left';
    if (!this.playlists.length) {
      g.fillStyle = '#5fa85c'; g.fillText('Walk up to the jukebox to pick music.', 24, 252);
    }
    this.playlists.slice(0, 9).forEach((p, i) => {
      const y = 250 + i * 23;
      const on = p.id === this.current;
      if (on) { g.fillStyle = '#16351a'; g.fillRect(14, y - 16, W - 28, 21); }
      g.fillStyle = on ? CREAM : LCD;
      g.fillText(`${i + 1}. ${p.name}`.slice(0, 44), 24, y);
    });
    this.texture.needsUpdate = true;
  }
}
