import * as THREE from 'three';
import type { PlaylistInfo } from '../music/source';

/**
 * The record wall: 18 sleeves on the back wall. Filled with the account's saved
 * Spotify albums (cover art from i.scdn.co, which sends CORS headers, so WebGL
 * can draw it). Tap a sleeve to play the album. The turntable, the needle and
 * track-by-needle-position arrive in Sprint 3.
 */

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

/** A generated cover for albums with no art (demo mode). */
function generated(name: string, artist: string, i: number): THREE.CanvasTexture {
  return cover((g) => {
    g.fillStyle = PALETTE[i % PALETTE.length]; g.fillRect(0, 0, 256, 256);
    g.fillStyle = PALETTE[(i + 3) % PALETTE.length];
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(128, 300, 220 - k * 36, Math.PI, 0); g.lineTo(128, 300); g.fill(); g.fillStyle = k % 2 ? PALETTE[(i + 3) % PALETTE.length] : PALETTE[(i + 5) % PALETTE.length]; }
    g.fillStyle = '#f3e2c0'; g.font = 'bold 24px Georgia, serif'; g.textAlign = 'left';
    const words = name.split(' '); let line = '', y = 40;
    for (const w of words) { if (g.measureText(line + w).width > 220) { g.fillText(line, 16, y); y += 28; line = ''; } line += w + ' '; }
    g.fillText(line, 16, y);
    g.font = '14px sans-serif'; g.fillText(artist, 16, y + 22);
  });
}

export class RecordWall {
  albums: PlaylistInfo[] = [];
  private loader = new THREE.TextureLoader();
  private playing = -1;

  constructor(private sleeves: THREE.Mesh[]) {
    this.loader.setCrossOrigin('anonymous');
    sleeves.forEach((m) => { m.material = new THREE.MeshLambertMaterial({ map: emptyTex }); });
  }

  setAlbums(albums: PlaylistInfo[]): void {
    this.albums = albums.slice(0, this.sleeves.length);
    this.playing = -1;
    this.sleeves.forEach((m, i) => {
      const a = this.albums[i];
      const mat = m.material as THREE.MeshLambertMaterial;
      m.position.z = -5.93; m.scale.setScalar(1);
      if (!a) { mat.map = emptyTex; mat.needsUpdate = true; m.userData.action = { go: 'wall' }; return; }
      m.userData.action = { record: i };
      mat.map = generated(a.name, a.owner ?? '', i); mat.needsUpdate = true;
      if (a.art) {
        this.loader.load(a.art, (tex) => {
          if (this.albums[i] !== a) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          mat.map = tex; mat.needsUpdate = true;
        }, undefined, () => { /* keep the generated cover */ });
      }
    });
  }

  /** Pull the playing sleeve slightly off the wall. */
  markPlaying(i: number): void {
    if (this.playing >= 0) { const m = this.sleeves[this.playing]; m.position.z = -5.93; m.scale.setScalar(1); }
    this.playing = i;
    if (i >= 0) { const m = this.sleeves[i]; m.position.z = -5.8; m.scale.setScalar(1.12); }
  }
}
