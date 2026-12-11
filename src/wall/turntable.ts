import * as THREE from 'three';
import type { AlbumTrack } from '../music/source';
import type { DeckParts } from '../scene/room';

/**
 * The turntable: the record on the platter, the tonearm and the start button.
 *
 * Songs are laid out on the record like a real LP: the first song at the outer
 * edge, each song a band as wide as it is long, with a quiet gap between songs.
 * Where the needle lands picks the song, and the needle creeps inward as it plays.
 */

const DISC = 0.255, OUTER = 0.245, INNER = 0.105, LABEL = 0.088;
const RPM33 = (33.333 / 60) * Math.PI * 2;
const TEX = 1024;

export class Turntable {
  tracks: AlbumTrack[] = [];
  /** Song under the needle, or null when the arm is up on its rest. */
  needle: number | null = null;
  running = false;
  hasRecord = false;
  private frac = 0;
  private armAngle: number;
  private lift = 1;
  private speed = 0;
  private drop = 1;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private label?: HTMLImageElement;
  private title = '';
  private center: THREE.Vector2;
  private pivot: THREE.Vector2;
  private phi: number;
  private dist: number;

  constructor(private p: DeckParts) {
    this.canvas.width = this.canvas.height = TEX;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const mats = p.record.material as THREE.MeshPhongMaterial[];
    mats[1] = new THREE.MeshPhongMaterial({ map: this.texture, shininess: 70, specular: 0x444444 });
    this.center = new THREE.Vector2(p.platterCenter.x, p.platterCenter.z);
    this.pivot = new THREE.Vector2(p.armPivot.x, p.armPivot.z);
    const v = this.center.clone().sub(this.pivot);
    this.phi = Math.atan2(v.y, v.x);
    this.dist = v.length();
    this.armAngle = this.restAngle();
    this.applyArm();
  }

  /** Put a record on the platter. tracks may arrive later through setTracks. */
  load(title: string, art: string | undefined, tracks: AlbumTrack[]): void {
    this.title = title;
    this.tracks = tracks;
    this.hasRecord = true;
    this.needle = null;
    this.frac = 0;
    this.label = undefined;
    this.drop = 0;
    this.p.record.visible = true;
    this.draw();
    if (art) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { if (this.title === title) { this.label = img; this.draw(); } };
      img.src = art;
    }
  }

  setTracks(tracks: AlbumTrack[]): void {
    this.tracks = tracks;
    if (this.needle !== null && this.needle >= tracks.length) this.needle = tracks.length ? 0 : null;
    this.draw();
  }

  clear(): void {
    this.hasRecord = false;
    this.needle = null;
    this.tracks = [];
    this.p.record.visible = false;
  }

  /** Which song lies under a point on the record (a raycast hit, world space). */
  trackAt(world: THREE.Vector3): number | null {
    const local = this.p.group.worldToLocal(world.clone());
    const r = Math.hypot(local.x - this.center.x, local.z - this.center.y);
    if (r > OUTER + 0.006) return 0; // the lead-in counts as the first song
    if (r < INNER) return Math.max(0, this.count() - 1);
    const t = (OUTER - r) / (OUTER - INNER) * this.total();
    let acc = 0;
    for (let i = 0; i < this.count(); i++) { acc += this.len(i); if (t < acc) return i; }
    return this.count() - 1;
  }

  dropNeedle(i: number): void {
    this.needle = Math.max(0, Math.min(i, this.count() - 1));
    this.frac = 0;
  }

  liftNeedle(): void { this.needle = null; }

  setRunning(on: boolean): void {
    this.running = on;
    this.p.startLight.color.setHex(on ? 0xff3a1a : 0x401008);
  }

  /** How far through the current song, 0 to 1, so the needle creeps inward. */
  setProgress(f: number): void { this.frac = Math.max(0, Math.min(1, f)); }

  tick(dt: number, still: boolean): void {
    // Platter: spins up and down like a belt drive.
    const target = this.running ? RPM33 : 0;
    this.speed = still ? target : this.speed + (target - this.speed) * Math.min(1, dt * 2.5);
    this.p.platter.rotation.y -= this.speed * dt;
    // Record drops onto the platter.
    if (this.drop < 1) {
      this.drop = still ? 1 : Math.min(1, this.drop + dt * 1.6);
      const e = 1 - (1 - this.drop) ** 3;
      this.p.record.position.y = 0.016 + (1 - e) * 0.25;
    }
    // Tonearm: swing over, then lower; lift first, then swing back.
    const down = this.needle !== null && this.hasRecord;
    const goal = down ? this.angleFor(this.radiusFor(this.needle!, this.frac)) : this.restAngle();
    const swing = Math.abs(goal - this.armAngle) > 0.01;
    const liftGoal = down && !swing ? 0 : 1;
    const k = still ? 1 : Math.min(1, dt * 4);
    if (this.lift > 0.95 || !swing || still) this.armAngle += (goal - this.armAngle) * k;
    this.lift += (liftGoal - this.lift) * k;
    this.applyArm();
  }

  private applyArm(): void {
    this.p.armYaw.rotation.y = -this.armAngle;
    this.p.armLift.rotation.z = this.lift * 0.12;
  }

  private count(): number { return this.tracks.length || 1; }
  private len(i: number): number { return this.tracks[i]?.durationMs ?? 1; }
  private total(): number { let s = 0; for (let i = 0; i < this.count(); i++) s += this.len(i); return s; }

  private radiusFor(i: number, f: number): number {
    let acc = 0;
    for (let k = 0; k < i; k++) acc += this.len(k);
    acc += this.len(i) * f;
    return OUTER - (OUTER - INNER) * (acc / this.total());
  }

  /** Arm yaw that puts the stylus at radius r from the spindle. */
  private angleFor(r: number): number {
    const L = this.p.armLength, d = this.dist;
    const c = Math.max(-1, Math.min(1, (L * L + d * d - r * r) / (2 * L * d)));
    return this.phi - Math.acos(c);
  }

  private restAngle(): number { return 72 * Math.PI / 180; }

  /** Paint the record's face: grooves, gaps between songs, and the label. */
  private draw(): void {
    const g = this.canvas.getContext('2d')!;
    const S = TEX / 2, px = (r: number) => (r / DISC) * S;
    g.clearRect(0, 0, TEX, TEX);
    g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(S, S, S, 0, Math.PI * 2); g.fill();
    // Grooves.
    for (let r = px(INNER); r < px(OUTER); r += 1.6) {
      g.strokeStyle = `rgba(200,200,200,${0.025 + 0.05 * Math.abs(Math.sin(r * 7.3))})`;
      g.lineWidth = 0.8;
      g.beginPath(); g.arc(S, S, r, 0, Math.PI * 2); g.stroke();
    }
    // Gaps between songs: smooth, darker, with a faint sheen.
    let acc = 0;
    const total = this.total();
    for (let i = 0; i < this.count() - 1; i++) {
      acc += this.len(i);
      const r = px(OUTER - (OUTER - INNER) * (acc / total));
      g.strokeStyle = '#000'; g.lineWidth = 5; g.beginPath(); g.arc(S, S, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.beginPath(); g.arc(S, S, r - 1.5, 0, Math.PI * 2); g.stroke();
    }
    // Label.
    const lr = px(LABEL);
    g.save();
    g.beginPath(); g.arc(S, S, lr, 0, Math.PI * 2); g.clip();
    if (this.label) {
      g.drawImage(this.label, S - lr, S - lr, lr * 2, lr * 2);
    } else {
      g.fillStyle = '#c9a24a'; g.fillRect(S - lr, S - lr, lr * 2, lr * 2);
      g.fillStyle = '#2e1b0f'; g.font = `bold ${Math.round(lr / 6)}px Georgia, serif`; g.textAlign = 'center';
      g.fillText(this.title.slice(0, 28), S, S - lr * 0.35);
    }
    g.restore();
    g.fillStyle = '#ddd'; g.beginPath(); g.arc(S, S, 5, 0, Math.PI * 2); g.fill();
    this.texture.needsUpdate = true;
  }
}
