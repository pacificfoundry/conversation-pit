import type * as THREE from 'three';
import { extrapolatedPosition, type AlbumTrack, type MusicSource, type PlayerState, type PlaylistInfo } from '../music/source';
import { norm } from '../music/norm';
import type { MusicController, SourceKind } from '../ui/music-controller';
import { PER_ROW, WALL, type CrateAlbum } from './crate';
import { cached, previewAlbum, previewTracks, spotifyAlbum } from './lookup';
import type { RecordWall, WallRecord } from './record-wall';
import type { Turntable } from './turntable';

/**
 * The record ritual, start to finish:
 *
 *   1. Tap a sleeve on the wall: you take it down and look at it.
 *   2. "Put it on the turntable": the sleeve goes on the stand and the record drops onto the platter.
 *   3. Tap the record where you want the needle (or tap the arm for the first song).
 *   4. Press the red button: the platter spins and Spotify plays that song of that album.
 *
 * Moving the needle while it plays jumps to the song under it. Lifting the needle
 * or pressing the button again pauses. When Spotify moves on to the next song,
 * the needle follows.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Ui {
  go(station: 'wall' | 'deck'): void;
  hint(text: string): void;
}

export class Deck {
  private kind: SourceKind = 'demo';
  private source?: MusicSource;
  private generation = 0;
  /** What we last asked the player for: record slot and song index. */
  private requested: { slot: number; index: number } | null = null;
  private state?: PlayerState;

  constructor(private wall: RecordWall, private tt: Turntable, private music: MusicController, private ui: Ui) {
    this.hangCrate();
    music.onSource((src, kind) => { this.source = src; this.kind = kind; void this.refill(); });
    music.onState((s) => this.onState(s));
    $('sl-play').addEventListener('click', () => { void this.putOnTurntable(); });
    $('sl-back').addEventListener('click', () => this.putBack());
    $('deck-sleeve').addEventListener('click', () => this.toggleSleeve());
    $('deck-start').addEventListener('click', () => this.pressStart());
    $('deck-arm').addEventListener('click', () => this.tapArm());
    $('deck-eject').addEventListener('click', () => this.eject());
  }

  // --- The wall ----------------------------------------------------------------------

  /** Hang the curated rows straight away, with any covers cached from last time. */
  private hangCrate(): void {
    WALL.forEach((row, r) => {
      if (!('albums' in row)) return;
      row.albums.slice(0, PER_ROW).forEach((a, c) => {
        const slot = r * PER_ROW + c;
        const hit = cached(a);
        this.wall.set(slot, { slot, rowName: row.name, title: a.title, artist: a.artist, year: a.year, crate: a, art: hit.spotify?.art ?? hit.preview?.art });
      });
    });
  }

  /** The music source changed: find each curated album on it and fill the library row. */
  private async refill(): Promise<void> {
    const gen = ++this.generation;
    const src = this.source, spotify = this.kind === 'spotify' && !!src;
    // Library rows.
    for (const [r, row] of WALL.entries()) {
      if (!('library' in row)) continue;
      let albums: PlaylistInfo[] = [];
      if (src) { try { albums = await src.listAlbums(PER_ROW); } catch { /* row stays empty */ } }
      if (gen !== this.generation) return;
      for (let c = 0; c < PER_ROW; c++) {
        const slot = r * PER_ROW + c, a = albums[c];
        this.wall.set(slot, a ? { slot, rowName: row.name, title: a.name, artist: a.owner ?? '', art: a.art, album: a } : undefined);
      }
    }
    // Curated rows, a few at a time.
    const jobs: (() => Promise<void>)[] = [];
    WALL.forEach((row, r) => {
      if (!('albums' in row)) return;
      row.albums.slice(0, PER_ROW).forEach((a, c) => {
        const slot = r * PER_ROW + c;
        jobs.push(async () => {
          const base: WallRecord = { slot, rowName: row.name, title: a.title, artist: a.artist, year: a.year, crate: a };
          if (spotify) {
            const album = await spotifyAlbum(src!, a).catch(() => undefined);
            if (gen !== this.generation) return;
            this.wall.set(slot, { ...base, album, art: album?.art ?? this.wall.records[slot]?.art });
            if (!album) void this.previewInto(slot, a, gen);
          } else {
            await this.previewInto(slot, a, gen);
          }
        });
      });
    });
    const next = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await j(); };
    await Promise.all([next(), next(), next()]);
  }

  private async previewInto(slot: number, a: CrateAlbum, gen: number): Promise<void> {
    const p = await previewAlbum(a).catch(() => undefined);
    const rec = this.wall.records[slot];
    if (gen !== this.generation || !rec || !p?.art) return;
    if (!rec.art || this.kind !== 'spotify') this.wall.set(slot, { ...rec, art: p.art });
  }

  // --- In your hands -----------------------------------------------------------------

  pick(slot: number): void {
    const rec = this.wall.records[slot];
    if (!rec) return;
    this.ui.go('wall');
    this.wall.pick(slot);
    $('sl-row').textContent = rec.rowName;
    $('sl-title').textContent = rec.title;
    $('sl-artist').textContent = rec.year ? `${rec.artist}, ${rec.year}` : rec.artist;
    const playing = slot === this.wall.onDeck;
    $('sl-play').textContent = playing ? 'Stand it by the turntable' : 'Put it on the turntable';
    $('sl-back').textContent = playing ? 'Put it back on the shelf' : 'Put it back';
    $('sleeve').hidden = false;
    this.ui.hint('You take it off the wall. Put it on the turntable, or put it back.');
  }

  putBack(): void {
    // The sleeve of the record that is playing goes to the shelf; the record keeps playing.
    if (this.wall.held >= 0 && this.wall.held === this.wall.onDeck) this.wall.shelve();
    else this.wall.putBack();
    $('sleeve').hidden = true;
    this.render();
  }

  /** Move the playing record's sleeve between the easel and its place on the shelf. */
  toggleSleeve(): void {
    if (this.wall.onDeck < 0) return;
    if (this.wall.standing) { this.wall.shelve(); this.ui.hint('The sleeve is back on the shelf. The record keeps playing.'); }
    else { this.wall.stand(); this.ui.hint('The sleeve stands on the easel by the turntable.'); }
    this.render();
  }

  get holding(): boolean { return this.wall.held >= 0; }

  // --- On the turntable --------------------------------------------------------------

  async putOnTurntable(): Promise<void> {
    const slot = this.wall.held;
    const rec = this.wall.records[slot];
    $('sleeve').hidden = true;
    if (!rec) return;
    if (slot === this.wall.onDeck) { this.wall.stand(); this.render(); this.ui.go('deck'); return; }
    if (this.requested) { await this.music.run((s) => s.pause()); this.requested = null; }
    this.tt.setRunning(false);
    this.wall.toDeck();
    this.tt.load(rec.title, rec.art, []);
    this.ui.go('deck');
    this.render();
    this.ui.hint(`${rec.title} is on the platter. Tap the record where you want the needle, then press the red button.`);
    const tracks = await this.tracksFor(rec);
    if (this.wall.onDeck === slot) { this.tt.setTracks(tracks); this.render(); }
  }

  /** Put the record back in its sleeve and the sleeve back on the wall. */
  eject(): void {
    if (this.requested) void this.music.run((s) => s.pause());
    this.requested = null;
    this.tt.setRunning(false);
    this.tt.clear();
    this.wall.clearDeck();
    this.render();
    this.ui.hint('The turntable is empty. Pick a record off the wall.');
  }

  /** A tap on the record surface: move the needle to the song under it. */
  tapGroove(point: THREE.Vector3): void {
    if (!this.tt.hasRecord) return;
    const i = this.tt.trackAt(point);
    if (i !== null) this.needleTo(i);
  }

  needleTo(i: number): void {
    if (!this.tt.hasRecord) return;
    this.tt.dropNeedle(i);
    this.sync();
  }

  tapArm(): void {
    if (!this.tt.hasRecord) { this.ui.hint('Put a record on first. Tap a sleeve on the wall.'); return; }
    if (this.tt.needle === null) this.tt.dropNeedle(0); else this.tt.liftNeedle();
    this.sync();
  }

  pressStart(): void {
    this.tt.setRunning(!this.tt.running);
    this.sync();
  }

  // --- Playback ----------------------------------------------------------------------

  /** Make the music match the turntable: spinning with the needle down means playing. */
  private sync(): void {
    const slot = this.wall.onDeck, rec = this.wall.records[slot];
    const want = this.tt.running && this.tt.needle !== null && !!rec ? { slot, index: this.tt.needle } : null;
    if (want && (!this.requested || this.requested.slot !== want.slot || this.requested.index !== want.index)) {
      this.requested = want;
      void this.play(rec!, want.index);
    } else if (!want && this.requested) {
      this.requested = null;
      void this.music.run((s) => s.pause());
    }
    this.render();
    this.ui.hint(this.hintText());
  }

  private async play(rec: WallRecord, index: number): Promise<void> {
    if (this.music.needsSpotify) { this.ui.hint('Connect Spotify in the panel to hear this record.'); return; }
    const album = await this.albumFor(rec);
    if (!album) { this.music.status(`Could not find ${rec.title} on ${this.kind === 'spotify' ? 'Spotify' : 'this source'}.`); return; }
    await this.music.run((s) => s.playAlbumAt(album, index));
  }

  private async albumFor(rec: WallRecord): Promise<PlaylistInfo | undefined> {
    if (rec.album) return rec.album;
    const src = this.source;
    if (src && this.kind === 'spotify' && rec.crate) {
      const album = await spotifyAlbum(src, rec.crate).catch(() => undefined);
      if (album) rec.album = album;
      return album;
    }
    // Demo music: every record plays the lounge band.
    return { id: `crate-${rec.slot}`, uri: '', name: rec.title };
  }

  private async tracksFor(rec: WallRecord): Promise<AlbumTrack[]> {
    const src = this.source;
    if (src && this.kind === 'spotify') {
      const album = await this.albumFor(rec);
      if (album) { try { const t = await src.albumTracks(album); if (t.length) return t; } catch { /* fall back */ } }
    }
    if (rec.album && src) { try { const t = await src.albumTracks(rec.album); if (t.length) return t; } catch { /* fall back */ } }
    if (rec.crate) return previewTracks(rec.crate).catch(() => []);
    return [];
  }

  private onState(s: PlayerState): void {
    const prevTitle = this.state?.track?.title;
    this.state = s;
    if (!this.requested || !s.track) return;
    // Spotify moved on to another song of the record: the needle follows.
    if (s.track.title !== prevTitle) {
      const j = this.tt.tracks.findIndex((t) => norm(t.title) === norm(s.track!.title));
      if (j >= 0 && j !== this.tt.needle) { this.tt.dropNeedle(j); this.requested.index = j; this.render(); }
      this.ui.hint(this.hintText());
    }
  }

  /** Call once per frame. */
  tick(dt: number, still: boolean): void {
    const s = this.state;
    if (this.requested && s?.track && s.playing) this.tt.setProgress(extrapolatedPosition(s) / s.track.durationMs);
    this.tt.tick(dt, still);
  }

  private hintText(): string {
    const rec = this.wall.records[this.wall.onDeck];
    if (!rec || !this.tt.hasRecord) return 'The turntable is empty. Pick a record off the wall.';
    const song = this.tt.needle !== null ? this.tt.tracks[this.tt.needle]?.title : undefined;
    if (this.tt.needle === null) return this.tt.running ? 'The platter is spinning. Tap the record to drop the needle on a song.' : `${rec.title} is on the platter. Tap the record where you want the needle, then press the red button.`;
    if (!this.tt.running) return `Needle down${song ? ` on "${song}"` : ''}. Press the red button to start.`;
    if (this.music.needsSpotify) return 'Connect Spotify in the panel to hear this record.';
    if (this.kind === 'demo') return `Needle on ${song ? `"${song}"` : rec.title}. Demo music is playing; choose Spotify in the panel to hear the real record.`;
    const playing = this.state?.track?.title ?? song;
    return playing ? `Now playing "${playing}" from ${rec.title}.` : `Playing ${rec.title}.`;
  }

  private render(): void {
    const has = this.tt.hasRecord;
    const rec = this.wall.records[this.wall.onDeck];
    $('deck-now').textContent = has && rec ? `On the platter: ${rec.title}, ${rec.artist}` : 'The turntable is empty.';
    $('deck-start').textContent = this.tt.running ? 'Stop' : 'Start';
    $('deck-start').setAttribute('aria-pressed', String(this.tt.running));
    $('deck-arm').textContent = this.tt.needle === null ? 'Drop the needle' : 'Lift the needle';
    $<HTMLButtonElement>('deck-arm').disabled = !has;
    $<HTMLButtonElement>('deck-eject').disabled = !has;
    $<HTMLButtonElement>('deck-sleeve').disabled = !has || this.wall.onDeck < 0;
    $('deck-sleeve').textContent = this.wall.standing ? 'Put the sleeve on the shelf' : 'Stand the sleeve by the deck';
    const ol = $('tracks');
    ol.replaceChildren();
    this.tt.tracks.forEach((t, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      if (i === this.tt.needle) b.setAttribute('aria-current', 'true');
      const m = Math.floor(t.durationMs / 60000), sec = Math.floor(t.durationMs / 1000) % 60;
      b.innerHTML = '<span class="n"></span><span class="t"></span><span class="d"></span>';
      (b.children[0] as HTMLElement).textContent = String(i + 1);
      (b.children[1] as HTMLElement).textContent = t.title;
      (b.children[2] as HTMLElement).textContent = `${m}:${String(sec).padStart(2, '0')}`;
      b.addEventListener('click', () => this.needleTo(i));
      li.append(b); ol.append(li);
    });
  }
}
