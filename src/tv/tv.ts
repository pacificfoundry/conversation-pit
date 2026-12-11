import * as THREE from 'three';
import { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import type { Channel } from './channels';
import { nowPlaying, clock, type NowPlaying } from './schedule';
import { resolveVideo, detailsUrl } from './archive';

/**
 * The Pit TV.
 *
 * Plays the clock-synced schedule for the current channel. The video is drawn
 * as a WebGL texture when the Archive answers with CORS headers. If it does not,
 * the same <video> is shown through a CSS3D layer behind a hole in the WebGL
 * canvas, so the room still works either way.
 */

export interface TvInfo {
  channel: Channel;
  np: NowPlaying;
  label: string;
  link: string;
  signal: 'tuning' | 'ok' | 'none';
}

interface TvParts { group: THREE.Group; screen: THREE.Mesh; overlay: THREE.Mesh; dial: THREE.Mesh; screenSize: [number, number] }

const SYNC_EVERY_MS = 5000;
const MAX_DRIFT_S = 2;
const OSD_MS = 3500;

/** `?tapes=/fixtures/` swaps the Archive for a local folder of <id>.mp4 files (headless tests). */
const LOCAL_TAPES = new URLSearchParams(location.search).get('tapes');

/**
 * Archive video downloads send no Access-Control-Allow-Origin header (checked
 * 11 Dec 2026; the metadata API does send one). WebGL cannot draw such video, so
 * Archive tapes go straight to the CSS3D layer. Local test tapes try WebGL first.
 */
const TRY_WEBGL_VIDEO = !!LOCAL_TAPES;

export class PitTV {
  readonly video: HTMLVideoElement;
  /** Present only when CORS blocks the WebGL texture. Add to a CSS3D scene. */
  css3d?: CSS3DObject;
  private index: number;
  private loadedId?: string;
  private loadedSlot = -1;
  private lastSync = 0;
  private signal: TvInfo['signal'] = 'tuning';
  private osdUntil = 0;
  private overlayCtx: CanvasRenderingContext2D;
  private overlayTex: THREE.CanvasTexture;
  private videoTex?: THREE.VideoTexture;
  private useCss = !TRY_WEBGL_VIDEO;
  private corsTried = false;
  private ducked = false;
  private listeners: ((i: TvInfo) => void)[] = [];
  private lastNoise = 0;

  constructor(private parts: TvParts, private channels: Channel[], start = 0) {
    this.index = start % channels.length;
    const v = document.createElement('video');
    v.playsInline = true;
    v.muted = true;
    v.preload = 'auto';
    if (TRY_WEBGL_VIDEO) v.crossOrigin = 'anonymous';
    v.setAttribute('playsinline', '');
    v.addEventListener('playing', () => this.setSignal('ok'));
    v.addEventListener('waiting', () => this.setSignal('tuning'));
    // An Archive file can be shorter than its listed runtime: show static until the next slot.
    v.addEventListener('ended', () => this.setSignal('tuning'));
    v.addEventListener('error', () => this.onVideoError());
    this.video = v;

    const c = document.createElement('canvas');
    c.width = 320; c.height = 220;
    this.overlayCtx = c.getContext('2d')!;
    this.overlayTex = new THREE.CanvasTexture(c);
    this.overlayTex.colorSpace = THREE.SRGBColorSpace;
    const om = parts.overlay.material as THREE.MeshBasicMaterial;
    om.map = this.overlayTex; om.transparent = true; om.needsUpdate = true;
    this.osdUntil = performance.now() + OSD_MS;
  }

  get channel(): Channel { return this.channels[this.index]; }

  onInfo(fn: (i: TvInfo) => void): void { this.listeners.push(fn); }

  /** Call from a user gesture (the Knock) so sound is allowed. */
  unlock(): void {
    this.video.muted = false;
    this.applyVolume();
    void this.video.play().catch(() => {});
  }

  /** Lower the TV under the jukebox. */
  setDucked(d: boolean): void { this.ducked = d; this.applyVolume(); }

  private applyVolume(): void { this.video.volume = this.ducked ? 0.15 : 1; }

  setChannel(i: number): void {
    this.index = ((i % this.channels.length) + this.channels.length) % this.channels.length;
    this.loadedId = undefined;
    this.loadedSlot = -1;
    this.osdUntil = performance.now() + OSD_MS;
    this.setSignal('tuning');
    this.parts.dial.rotation.y = -this.index * 0.9;
    void this.sync(true);
  }

  nextChannel(): void { this.setChannel(this.index + 1); }

  /** Called every frame. */
  tick(nowMs = Date.now()): void {
    const t = performance.now();
    if (t - this.lastSync > SYNC_EVERY_MS) void this.sync(false, nowMs);
    else {
      // Switch tapes exactly at slot boundaries, not up to 5 s late.
      const np = nowPlaying(this.channel, nowMs);
      if (np.slotIndex !== this.loadedSlot && this.loadedSlot !== -1) void this.sync(true, nowMs);
    }
    this.drawOverlay(t, nowMs);
  }

  private async sync(force: boolean, nowMs = Date.now()): Promise<void> {
    this.lastSync = performance.now();
    const ch = this.channel;
    const np = nowPlaying(ch, nowMs);
    const v = this.video;
    if (np.slot.tape.id !== this.loadedId) {
      this.loadedId = np.slot.tape.id;
      this.loadedSlot = np.slotIndex;
      const src = LOCAL_TAPES ? `${LOCAL_TAPES}${np.slot.tape.id}.mp4` : await resolveVideo(np.slot.tape.id);
      if (this.loadedId !== np.slot.tape.id) return; // channel changed while resolving
      this.setSignal('tuning');
      if (this.useCss) this.enableCssLayer();
      v.src = src;
      v.addEventListener('loadedmetadata', () => {
        const fresh = nowPlaying(this.channel, Date.now());
        v.currentTime = Math.min(fresh.tapeTime, Math.max(0, (v.duration || fresh.tapeTime + 1) - 0.5));
        this.attachTexture();
        void v.play().catch(() => {});
      }, { once: true });
      v.load();
    } else {
      if (force || np.slotIndex !== this.loadedSlot) this.loadedSlot = np.slotIndex;
      if (v.readyState >= 1 && Math.abs(v.currentTime - np.tapeTime) > MAX_DRIFT_S) v.currentTime = np.tapeTime;
      if (v.paused && v.readyState >= 2) void v.play().catch(() => {});
    }
    this.emit(np);
  }

  private attachTexture(): void {
    if (this.useCss || this.videoTex) return;
    this.videoTex = new THREE.VideoTexture(this.video);
    this.videoTex.colorSpace = THREE.SRGBColorSpace;
    const m = this.parts.screen.material as THREE.MeshBasicMaterial;
    m.map = this.videoTex; m.color.set(0xffffff); m.needsUpdate = true;
  }

  /**
   * With crossOrigin set, a host without CORS headers makes the load fail.
   * Retry once without it and show the video through the CSS3D layer.
   */
  private onVideoError(): void {
    if (!this.corsTried && this.video.crossOrigin) {
      this.corsTried = true;
      this.useCss = true;
      const src = this.video.currentSrc || this.video.src;
      this.video.removeAttribute('crossorigin');
      this.videoTex?.dispose(); this.videoTex = undefined;
      this.enableCssLayer();
      this.loadedId = undefined;
      if (src) void this.sync(true);
      return;
    }
    this.setSignal('none');
  }

  private enableCssLayer(): void {
    if (this.css3d) return;
    const [w, h] = this.parts.screenSize;
    const px = 480; // CSS pixels across the screen; scaled to world units below.
    const box = document.createElement('div');
    box.style.width = `${px}px`; box.style.height = `${Math.round(px * h / w)}px`; box.style.background = '#000';
    const v = this.video;
    v.style.width = '100%'; v.style.height = '100%'; v.style.objectFit = 'cover';
    box.appendChild(v);
    const obj = new CSS3DObject(box);
    const s = w / px; obj.scale.set(s, s, s);
    // Place the CSS plane exactly where the screen mesh is, in world space.
    this.parts.screen.updateWorldMatrix(true, false);
    this.parts.screen.matrixWorld.decompose(obj.position, obj.quaternion, new THREE.Vector3());
    this.css3d = obj;
    // Punch a hole in the WebGL canvas so the CSS layer shows through.
    this.parts.screen.material = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, transparent: true, blending: THREE.NoBlending });
    this.onCssLayer?.(obj);
  }

  /** Set by main.ts: adds the CSS3D object to its CSS scene. */
  onCssLayer?: (o: CSS3DObject) => void;

  private setSignal(s: TvInfo['signal']): void {
    if (this.signal === s) return;
    this.signal = s;
    this.emit(nowPlaying(this.channel, Date.now()));
  }

  private emit(np: NowPlaying): void {
    const ch = this.channel;
    const tape = np.slot.tape;
    const label = np.slot.kind === 'break'
      ? `Commercial break · back in ${clock(np.remaining)}`
      : `${tape.title}${tape.year ? ` (${tape.year})` : ''} · ${clock(np.remaining)} left`;
    const info: TvInfo = { channel: ch, np, label, link: detailsUrl(tape.id), signal: this.signal };
    this.listeners.forEach((f) => f(info));
  }

  private drawOverlay(t: number, nowMs: number): void {
    const g = this.overlayCtx, W = 320, H = 220;
    const osd = t < this.osdUntil;
    const noisy = this.signal !== 'ok';
    if (!osd && !noisy) {
      if (this.lastNoise !== -1) { g.clearRect(0, 0, W, H); this.overlayTex.needsUpdate = true; this.lastNoise = -1; }
      return;
    }
    if (noisy && t - this.lastNoise < 60 && !osd) return; // ~16 fps static is enough
    this.lastNoise = t;
    g.clearRect(0, 0, W, H);
    if (noisy) {
      const img = g.createImageData(W / 2, H / 2);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = Math.random() * 200 | 0;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = n; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.drawImage(g.canvas, 0, 0, W / 2, H / 2, 0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H - 40, W, 40);
      g.fillStyle = '#f3e2c0'; g.font = 'bold 18px monospace'; g.textAlign = 'center';
      g.fillText(this.signal === 'none' ? 'NO SIGNAL' : 'TUNING…', W / 2, H - 14);
    }
    if (osd) {
      const ch = this.channel;
      g.textAlign = 'right'; g.font = 'bold 44px monospace';
      g.fillStyle = '#000'; g.fillText(`CH ${ch.number}`, W - 14, 52);
      g.fillStyle = '#7dff7a'; g.fillText(`CH ${ch.number}`, W - 16, 50);
      g.font = 'bold 18px monospace'; g.fillText(ch.name.toUpperCase(), W - 16, 76);
      const np = nowPlaying(ch, nowMs);
      if (np.slot.kind === 'break') { g.fillStyle = '#e8a92a'; g.fillText('COMMERCIALS', W - 16, 98); }
    }
    this.overlayTex.needsUpdate = true;
  }
}
