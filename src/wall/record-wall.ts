import * as THREE from 'three';
import type { PlaylistInfo } from '../music/source';
import type { Pose } from '../scene/room';
import type { CrateAlbum } from './crate';

/**
 * The record wall: sleeves leaning on ledges, one row per entry in crate.ts.
 *
 * A sleeve can be on the wall, in your hands (held up in front of the camera),
 * or standing on the easel beside the turntable while its record plays (or back
 * on the shelf, if you put it there; the record keeps playing). Sleeves glide between
 * those places. Cover art comes from Spotify or iTunes, both of which send CORS
 * headers, so WebGL can draw it.
 */

export interface WallRecord {
  slot: number;
  rowName: string;
  title: string;
  artist: string;
  year?: number;
  art?: string;
  /** The Spotify (or demo) album to play. Unknown until it has been looked up. */
  album?: PlaylistInfo;
  /** Set for curated sleeves, so the album can be looked up later. */
  crate?: CrateAlbum;
}

const PALETTE = ['#d0561c', '#e8a92a', '#5f6a1f', '#8a2f1a', '#2f5d62', '#b5541f', '#6e2e10', '#c9a24a'];

function cover(draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** An empty slot: dark sleeve with the ghost of a record. */
const emptyTex = cover((g) => {
  g.fillStyle = '#24150b'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(243,226,192,.12)'; g.lineWidth = 2;
  for (const r of [110, 80, 30]) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = 'rgba(243,226,192,.25)'; g.strokeRect(6, 6, 244, 244);
});

/** A printed stand-in sleeve, shown until the real cover arrives (or if there is none). */
function generated(name: string, artist: string, i: number): THREE.CanvasTexture {
  return cover((g) => {
    g.fillStyle = PALETTE[i % PALETTE.length]; g.fillRect(0, 0, 256, 256);
    g.fillStyle = PALETTE[(i + 3) % PALETTE.length];
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(128, 300, 220 - k * 36, Math.PI, 0); g.lineTo(128, 300); g.fill(); g.fillStyle = k % 2 ? PALETTE[(i + 3) % PALETTE.length] : PALETTE[(i + 5) % PALETTE.length]; }
    g.fillStyle = '#f3e2c0'; g.font = 'bold 24px Georgia, serif'; g.textAlign = 'left';
    const words = name.split(' '); let line = '', y = 40;
    for (const w of words) { if (line && g.measureText(line + w).width > 220) { g.fillText(line, 16, y); y += 28; line = ''; } line += w + ' '; }
    g.fillText(line, 16, y);
    g.font = '14px sans-serif'; g.fillText(artist, 16, y + 22);
  });
}

type Place = 'wall' | 'held' | 'deck';

export class RecordWall {
  records: (WallRecord | undefined)[];
  /** Slot in your hands, or -1. */
  held = -1;
  /** Slot whose record is on the turntable, or -1. */
  onDeck = -1;
  /** Whether the playing record's sleeve stands on the easel (true) or went back on the shelf. */
  standing = true;
  private places: Place[];
  private loads: number[];
  private loader = new THREE.TextureLoader();
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpScale = new THREE.Vector3();
  private turn = new THREE.Quaternion();
  private axis = new THREE.Vector3(0, 1, 0);

  constructor(private sleeves: THREE.Mesh[], private homes: Pose[], private easel: Pose) {
    this.loader.setCrossOrigin('anonymous');
    this.records = sleeves.map(() => undefined);
    this.places = sleeves.map(() => 'wall');
    this.loads = sleeves.map(() => 0);
    sleeves.forEach((m) => { m.material = new THREE.MeshLambertMaterial({ map: emptyTex, side: THREE.DoubleSide }); });
  }

  /** Hang a record in a slot (or empty it). Keeps the current cover if nothing changed. */
  set(slot: number, rec: WallRecord | undefined): void {
    const prev = this.records[slot];
    this.records[slot] = rec;
    const m = this.sleeves[slot];
    const mat = m.material as THREE.MeshLambertMaterial;
    m.userData.action = rec ? { record: slot } : { go: 'wall' };
    if (!rec) { mat.map = emptyTex; mat.needsUpdate = true; this.loads[slot]++; return; }
    if (prev && prev.title === rec.title && prev.art === rec.art) return;
    if (!prev || prev.title !== rec.title || !rec.art) { mat.map = generated(rec.title, rec.artist, slot); mat.needsUpdate = true; }
    if (rec.art) this.loadArt(slot, rec.art);
  }

  private loadArt(slot: number, url: string): void {
    const ticket = ++this.loads[slot];
    const mat = this.sleeves[slot].material as THREE.MeshLambertMaterial;
    this.loader.load(url, (tex) => {
      if (this.loads[slot] !== ticket) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace;
      mat.map = tex; mat.needsUpdate = true;
    }, undefined, () => { /* keep the printed stand-in */ });
  }

  /** Take a sleeve off the wall and hold it up. Any other held sleeve goes back. */
  pick(slot: number): void {
    if (this.held >= 0 && this.held !== slot) this.places[this.held] = this.restPlace(this.held);
    this.held = slot;
    this.places[slot] = 'held';
  }

  putBack(): void {
    if (this.held < 0) return;
    this.places[this.held] = this.restPlace(this.held);
    this.held = -1;
  }

  private restPlace(slot: number): Place { return slot === this.onDeck && this.standing ? 'deck' : 'wall'; }

  /** The playing record's sleeve goes back on the shelf; the record keeps playing. */
  shelve(): void {
    if (this.onDeck < 0) return;
    this.standing = false;
    if (this.held === this.onDeck) this.held = -1;
    this.places[this.onDeck] = 'wall';
  }

  /** The playing record's sleeve stands on the easel by the turntable. */
  stand(): void {
    if (this.onDeck < 0) return;
    this.standing = true;
    if (this.held === this.onDeck) this.held = -1;
    this.places[this.onDeck] = 'deck';
  }

  /** The held sleeve goes to the stand by the turntable; the last one goes home. */
  toDeck(): number {
    const slot = this.held;
    if (slot < 0) return -1;
    if (this.onDeck >= 0 && this.onDeck !== slot) this.places[this.onDeck] = 'wall';
    this.onDeck = slot;
    this.standing = true;
    this.places[slot] = 'deck';
    this.held = -1;
    return slot;
  }

  /** Clear the turntable: its sleeve goes back on the wall. */
  clearDeck(): void {
    if (this.onDeck >= 0 && this.onDeck !== this.held) this.places[this.onDeck] = 'wall';
    this.onDeck = -1;
  }

  /** Glide every sleeve toward its place. Call once per frame. */
  tick(camera: THREE.PerspectiveCamera, t: number, still: boolean): void {
    const k = still ? 1 : 0.12;
    this.sleeves.forEach((m, i) => {
      const place = this.places[i];
      if (place === 'held') {
        // Held up in front of you, a little above the panel at the bottom of the screen.
        const dist = camera.aspect < 0.8 ? 1.45 : 1.15;
        camera.getWorldDirection(this.tmpPos).multiplyScalar(dist).add(camera.position);
        this.tmpPos.y += dist * 0.09;
        this.turn.setFromAxisAngle(this.axis, still ? 0 : Math.sin(t / 900) * 0.18);
        this.tmpQuat.copy(camera.quaternion).multiply(this.turn);
      } else {
        const p = place === 'deck' ? this.easel : this.homes[i];
        this.tmpPos.copy(p.pos); this.tmpQuat.copy(p.quat);
      }
      const s = place === 'deck' ? this.easel.scale ?? 1 : 1;
      m.scale.lerp(this.tmpScale.set(s, s, s), k);
      m.position.lerp(this.tmpPos, k);
      m.quaternion.slerp(this.tmpQuat, k);
    });
  }
}
