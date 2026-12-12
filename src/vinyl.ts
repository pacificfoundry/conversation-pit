import * as THREE from 'three';
import type { MusicController } from './ui/music-controller';
import type { Turntable } from './turntable/turntable';
import type { RecordWall, Slot } from './wall/record-wall';
import type { StationName } from './scene/room';
import { Tweens } from './scene/tween';
import { CRATES, SLOTS_PER_ROW } from './wall/crates';
import { coverFor, coverUrls, knownId, rememberId, type RecordInfo } from './wall/catalog';
import { bands, RECORD_R } from './turntable/grooves';
import { loadImage, recordFace, UNKNOWN_BANDS } from './turntable/textures';
import { extrapolatedPosition, type MusicSource } from './music/source';

/**
 * The record ritual: pull a sleeve off the wall, look at it (tap to flip it),
 * slide the record onto the platter, set the needle, press Start.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)|\[.*?\]|- .*remaster.*$/g, '').replace(/[^a-z0-9]/g, '');

interface Deps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  wall: RecordWall;
  turntable: Turntable;
  music: MusicController;
  nowPlaying: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  go: (s: StationName) => void;
  /** Where the camera is heading: the record is held up in front of that view. */
  view: () => { position: THREE.Vector3; quaternion: THREE.Quaternion };
  hint: (text: string) => void;
  reduced: boolean;
}

export class Vinyl {
  readonly tweens: Tweens;
  inspecting?: Slot;
  playing?: Slot;
  station: StationName = 'room';
  private loose?: THREE.Mesh;
  /** Whether the playing record's sleeve is on the easel (or back on the shelf). */
  private onEasel = false;
  private flipped = false;
  private startedAt = 0;
  private lookups = 0;

  constructor(private d: Deps) {
    this.tweens = new Tweens(d.reduced);
    $('put-on').addEventListener('click', () => { void this.putOn(); });
    $('put-back').addEventListener('click', () => { if (this.inspecting) void this.putBack(this.inspecting); });
    $('start').addEventListener('click', () => { void this.toggle(); });
    $('shelve').addEventListener('click', () => { void this.shelveSleeve(); });
    d.turntable.onChange(() => this.renderDeck());
    d.music.onReady((src) => { void this.onSource(src); });
  }

  /** Fill the crate rows from crates.ts and fetch covers (no sign-in needed). */
  loadCrates(): void {
    CRATES.forEach((crate, row) => {
      if (!crate.albums) return;
      const recs: RecordInfo[] = crate.albums.slice(0, SLOTS_PER_ROW).map((a) => {
        const id = a.id ?? knownId(a.title, a.artist);
        return { key: id ?? `${a.title}|${a.artist}`, title: a.title, artist: a.artist, year: String(a.year), id, uri: id ? `spotify:album:${id}` : undefined };
      });
      this.d.wall.setRow(row, recs);
      for (const r of recs) if (r.id) void this.fetchCover(r);
    });
  }

  private async fetchCover(r: RecordInfo): Promise<void> {
    if (!r.id || r.cover) return;
    const c = await coverFor(r.id);
    if (!c) return;
    Object.assign(r, c);
    const slot = this.d.wall.slotOf(r);
    if (slot) await this.d.wall.paint(slot);
  }

  /** When Spotify is ready: find albums that had no id, fill "Your Records", load track lists. */
  private async onSource(src: MusicSource | undefined): Promise<void> {
    const savedRow = CRATES.findIndex((c) => c.source === 'saved');
    if (savedRow >= 0) {
      const recs: RecordInfo[] = this.d.music.saved.map((p) => ({
        key: p.id, id: p.id, uri: p.uri, title: p.name, artist: p.owner ?? '', ...(p.art ? coverUrls(p.art) : {}),
      }));
      this.d.wall.setRow(savedRow, recs);
    }
    if (!src || !this.d.music.spotifyReady) return;
    const run = ++this.lookups;
    for (const slot of this.d.wall.slots) {
      const r = slot.record;
      if (!r || r.id) continue;
      try {
        const id = await src.findAlbum(r.title, r.artist);
        if (run !== this.lookups) return;
        if (!id) continue;
        rememberId(r.title, r.artist, id);
        r.id = id; r.key = id; r.uri = `spotify:album:${id}`;
        await this.fetchCover(r);
      } catch { /* leave the placeholder sleeve */ }
    }
    if (this.playing?.record) await this.ensureTracks(this.playing.record);
  }

  /** Track names and lengths from Spotify, which also size the grooves. */
  private async ensureTracks(r: RecordInfo): Promise<void> {
    if (r.tracks || !r.id || !this.d.music.spotifyReady || !this.d.music.source) return;
    try {
      const a = await this.d.music.source.getAlbum(r.id);
      if (!a) return;
      r.tracks = a.tracks;
      r.year ??= a.year;
      if (!r.cover && a.art) Object.assign(r, coverUrls(a.art));
      const slot = this.d.wall.slotOf(r);
      if (slot) await this.d.wall.paint(slot);
      if (this.d.turntable.record === r) await this.d.turntable.setTracks(r);
      this.renderDeck();
    } catch { /* keep the generic grooves */ }
  }

  /** Tap on a sleeve: take it off the wall, or flip it if it is already in hand. */
  async pick(index: number): Promise<void> {
    const slot = this.d.wall.slots[index];
    if (!slot?.record || this.tweens.busy) return;
    if (slot === this.playing) { this.d.go('turntable'); return; }
    if (slot === this.inspecting) { await this.flip(); return; }
    if (this.inspecting) await this.putBack(this.inspecting);
    if (this.station !== 'wall') this.d.go('wall');
    this.inspecting = slot;
    this.flipped = false;
    const { scene } = this.d;
    scene.attach(slot.sleeve);
    const hold = this.holdPose();
    const loose = await this.makeLooseRecord(slot.record);
    loose.position.set(0, 0, -0.004);
    slot.sleeve.add(loose);
    this.loose = loose;
    this.renderPanel();
    this.d.hint('Tap the sleeve to flip it over.');
    void this.ensureTracks(slot.record);
    await this.tweens.to(slot.sleeve, hold, 700);
    await this.tweens.to(loose, { position: new THREE.Vector3(0.14, 0, -0.004) }, 500);
  }

  /**
   * In front of the camera, clear of the panel: left of it on a wide screen,
   * above it on a phone held upright. The record slides out to the right.
   */
  private holdPose(): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
    const { camera } = this.d;
    const v = this.d.view();
    const portrait = camera.aspect < 0.8;
    const d = portrait ? 0.8 : 0.6;
    const half = d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const local = new THREE.Vector3((portrait ? -0.25 : -0.3) * half * camera.aspect, (portrait ? 0.4 : 0.05) * half, -d);
    return { position: local.applyQuaternion(v.quaternion).add(v.position), quaternion: v.quaternion.clone() };
  }

  private async flip(): Promise<void> {
    const s = this.inspecting?.sleeve;
    if (!s) return;
    this.flipped = !this.flipped;
    const q = this.d.view().quaternion.clone();
    if (this.flipped) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    if (this.loose) this.loose.visible = !this.flipped;
    await this.tweens.to(s, { quaternion: q }, 500);
  }

  private async makeLooseRecord(r: RecordInfo): Promise<THREE.Mesh> {
    const img = r.cover ? await loadImage(r.cover) : null;
    const b = r.tracks?.length ? bands(r.tracks.map((t) => t.durationMs)) : UNKNOWN_BANDS;
    const face = new THREE.MeshStandardMaterial({ map: recordFace(r, b, img), roughness: 0.35, metalness: 0.1 });
    const edge = new THREE.MeshStandardMaterial({ color: 0x050505 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(RECORD_R, RECORD_R, 0.0016, 64), [edge, face, edge]);
    m.rotation.x = Math.PI / 2; // face the viewer, inside the sleeve
    return m;
  }

  async putBack(slot: Slot): Promise<void> {
    if (this.loose) { this.loose.removeFromParent(); this.loose = undefined; }
    if (this.inspecting === slot) this.inspecting = undefined;
    this.renderPanel();
    this.d.wall.group.attach(slot.sleeve);
    await this.tweens.to(slot.sleeve, { ...slot.home }, 600);
  }

  /** Slide the record onto the platter and stand its sleeve on the credenza. */
  async putOn(): Promise<void> {
    const slot = this.inspecting, loose = this.loose, r = slot?.record;
    if (!slot || !loose || !r || this.tweens.busy) return;
    const { scene, turntable } = this.d;
    if (this.playing) {
      if (turntable.state === 'playing') await this.stop();
      turntable.unload();
      const prev = this.playing;
      this.playing = undefined;
      this.d.wall.group.attach(prev.sleeve);
      void this.tweens.to(prev.sleeve, { ...prev.home }, 600);
    }
    this.inspecting = undefined;
    this.renderPanel();
    // Lay the record flat over the platter.
    scene.attach(loose);
    const anchor = turntable.recordAnchor();
    anchor.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    anchor.matrixWorld.decompose(pos, quat, new THREE.Vector3());
    // The anchor is hidden until a record loads; turn the platter's angle away.
    quat.copy(turntable.group.getWorldQuaternion(new THREE.Quaternion()));
    this.d.go('turntable');
    scene.attach(slot.sleeve);
    void this.tweens.to(slot.sleeve, { position: this.d.nowPlaying.position.clone(), quaternion: this.d.nowPlaying.quaternion.clone() }, 900);
    await this.tweens.to(loose, { position: pos.clone().add(new THREE.Vector3(0, 0.08, 0)), quaternion: quat }, 700);
    await this.tweens.to(loose, { position: pos }, 300);
    loose.removeFromParent();
    this.loose = undefined;
    this.playing = slot;
    this.onEasel = true;
    await turntable.load(r);
    void this.ensureTracks(r);
    this.d.hint('Drag the needle onto a track, then press Start.');
    this.renderPanel();
  }

  /** Put the playing record's sleeve back on its shelf; the record keeps playing. */
  async shelveSleeve(): Promise<void> {
    const slot = this.playing;
    if (!slot || !this.onEasel) return;
    this.onEasel = false;
    this.renderDeck();
    this.d.wall.group.attach(slot.sleeve);
    await this.tweens.to(slot.sleeve, { ...slot.home }, 800);
  }

  /** Start or stop the record. */
  async toggle(): Promise<void> {
    const { turntable, music } = this.d;
    const r = turntable.record;
    if (!r) { this.d.hint('Pick a record from the wall first.'); return; }
    if (turntable.state === 'playing') { await this.stop(); return; }
    if (music.spotifyReady && !r.uri) { music.status(`"${r.title}" was not found on Spotify.`); return; }
    turntable.setPlaying(true);
    this.startedAt = performance.now();
    const ok = await music.run((s) => s.playAlbum(r.uri ?? 'demo', turntable.track));
    if (!ok) turntable.setPlaying(false);
  }

  async stop(): Promise<void> {
    this.d.turntable.setPlaying(false);
    await this.d.music.run((s) => s.pause());
  }

  /** After the needle is moved by hand: if the record is playing, play from that track. */
  async needleDropped(): Promise<void> {
    const { turntable, music } = this.d;
    if (turntable.state !== 'playing' || !turntable.record) return;
    this.startedAt = performance.now();
    await music.run((s) => s.playAlbum(turntable.record!.uri ?? 'demo', turntable.track));
  }

  /** Keep the needle in step with the music. Call every frame. */
  tick(): void {
    this.tweens.update();
    const { turntable, music } = this.d;
    if (turntable.state !== 'playing' || !music.source) return;
    const st = music.source.getState();
    const r = turntable.record;
    if (!st.playing) {
      if (performance.now() - this.startedAt > 5000) turntable.setPlaying(false);
      return;
    }
    if (!st.track || !r) return;
    let i = turntable.track;
    if (r.tracks) {
      const n = norm(st.track.title);
      const found = r.tracks.findIndex((t) => norm(t.name) === n);
      if (found >= 0) i = found;
    }
    turntable.follow(i, extrapolatedPosition(st) / Math.max(1, st.track.durationMs));
  }

  /** Show the card (record in hand) or the deck (record on the turntable). */
  renderPanel(): void {
    const show = this.station === 'turntable' || (this.station === 'wall' && !!this.inspecting);
    $('deck').hidden = !show;
    const r = this.inspecting?.record;
    $('card').hidden = !r;
    if (r) {
      $('card-year').textContent = r.year ?? '';
      $('card-title').textContent = r.title;
      $('card-artist').textContent = r.artist;
    }
    const onDeck = this.station === 'turntable';
    $('now').hidden = !(onDeck && this.d.turntable.record);
    $('empty-deck').hidden = !(onDeck && !this.d.turntable.record);
    ($('source') as HTMLElement).hidden = !onDeck;
    this.renderDeck();
  }

  private renderDeck(): void {
    const t = this.d.turntable, r = t.record;
    $('start').textContent = t.state === 'playing' ? 'Stop' : 'Start';
    $('shelve').hidden = !(this.playing && this.onEasel);
    if (!r) return;
    $('now-title').textContent = r.title;
    $('now-artist').textContent = `${r.artist}${r.year ? ` · ${r.year}` : ''}`;
    const ol = $('tracks');
    const names = r.tracks?.map((x) => x.name) ?? t.bands.map((_, i) => `Track ${i + 1}`);
    const fresh = ol.childElementCount !== names.length || ol.dataset.key !== r.key + (r.tracks ? 't' : '');
    if (fresh) {
      ol.replaceChildren();
      ol.dataset.key = r.key + (r.tracks ? 't' : '');
      names.forEach((name, i) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        const n = document.createElement('span'); n.className = 'n'; n.textContent = String(i + 1);
        const label = document.createElement('span'); label.textContent = name;
        b.append(n, label);
        const ms = r.tracks?.[i]?.durationMs;
        if (ms) { const d = document.createElement('span'); d.className = 'd'; d.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`; b.append(d); }
        b.addEventListener('click', () => { t.cueTrack(i); void this.needleDropped(); });
        li.append(b); ol.append(li);
      });
    }
    [...ol.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-current', String(i === t.track)));
  }
}
