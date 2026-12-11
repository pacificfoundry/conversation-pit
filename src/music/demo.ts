import type { AlbumTrack, MusicSource, PlayerState, PlaylistInfo } from './source';

/**
 * Demo mode: a small generated lounge loop, so the jukebox works with no
 * Spotify account and keeps working if Spotify access ever breaks.
 * Every sound is synthesized here; there is no recorded music to license.
 */

const SONGS = [
  { title: 'Shag Carpet Shuffle', chords: [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]], bpm: 92 },
  { title: 'Avocado Afternoon', chords: [[53, 57, 60, 64], [55, 58, 62, 65], [52, 55, 59, 62], [57, 60, 64, 67]], bpm: 80 },
  { title: 'Wood Panel Waltz', chords: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [53, 57, 60, 64]], bpm: 104 },
];
const SONG_SECONDS = 96;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class DemoSource implements MusicSource {
  readonly name = 'Demo mode';
  private ctx?: AudioContext;
  private gain?: GainNode;
  private song = 0;
  private startedAt = 0;
  private timer?: number;
  private nodes: AudioScheduledSourceNode[] = [];
  private state: PlayerState = { ready: true, playing: false, positionMs: 0, measuredAt: performance.now(), status: 'Demo mode: generated music' };
  private listeners: ((s: PlayerState) => void)[] = [];
  private volume = 0.6;

  getState(): PlayerState { return this.state; }
  onChange(fn: (s: PlayerState) => void): void { this.listeners.push(fn); }
  private set(p: Partial<PlayerState>): void { this.state = { ...this.state, ...p }; this.listeners.forEach((f) => f(this.state)); }

  async unlock(): Promise<void> {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume * 0.25;
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  async listPlaylists(): Promise<PlaylistInfo[]> {
    return [{ id: 'demo', uri: 'demo:lounge', name: 'Pit Lounge (demo)', owner: 'Conversation Pit' }];
  }

  async listAlbums(): Promise<PlaylistInfo[]> {
    return SONGS.map((s, i) => ({ id: `demo-${i}`, uri: `demo:${i}`, name: s.title, owner: 'The Pit Lounge Band' }));
  }

  async playPlaylist(p?: PlaylistInfo): Promise<void> {
    const m = /^demo-(\d+)$/.exec(p?.id ?? '');
    this.song = m ? Number(m[1]) : 0;
    await this.play();
  }

  async findAlbum(): Promise<PlaylistInfo | undefined> { return undefined; }

  async albumTracks(p: PlaylistInfo): Promise<AlbumTrack[]> {
    const m = /^demo-(\d+)$/.exec(p.id);
    if (!m) return [];
    // Same order playAlbumAt uses: the album's own song first, then the others.
    return SONGS.map((_, k) => ({ title: SONGS[(Number(m[1]) + k) % SONGS.length].title, durationMs: SONG_SECONDS * 1000 }));
  }

  /** Any record plays the lounge band in demo mode; the song follows the needle. */
  async playAlbumAt(p: PlaylistInfo, index: number): Promise<void> {
    const m = /^demo-(\d+)$/.exec(p.id);
    this.song = ((m ? Number(m[1]) : 0) + index) % SONGS.length;
    await this.play();
  }

  async pause(): Promise<void> {
    if (this.state.playing) await this.togglePlay();
  }

  private stopNodes(): void {
    this.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
    this.nodes = [];
    if (this.timer) window.clearTimeout(this.timer);
  }

  private async play(offset = 0): Promise<void> {
    await this.unlock();
    const ctx = this.ctx!, out = this.gain!;
    this.stopNodes();
    const s = SONGS[this.song % SONGS.length];
    const beat = 60 / s.bpm, bar = beat * 4;
    const t0 = ctx.currentTime + 0.05 - offset;
    const bars = Math.ceil(SONG_SECONDS / bar);
    for (let b = 0; b < bars; b++) {
      const start = t0 + b * bar;
      if (start + bar < ctx.currentTime) continue;
      const chord = s.chords[b % s.chords.length];
      chord.forEach((m, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = hz(m);
        g.gain.setValueAtTime(0, Math.max(start, ctx.currentTime));
        g.gain.linearRampToValueAtTime(i === 0 ? 0.5 : 0.18, Math.max(start, ctx.currentTime) + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, start + bar * 0.95);
        o.connect(g).connect(out);
        o.start(Math.max(start, ctx.currentTime));
        o.stop(start + bar);
        this.nodes.push(o);
      });
      for (let k = 0; k < 4; k++) {
        const at = start + k * beat;
        if (at < ctx.currentTime) continue;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = hz(chord[0] - 12 + (k % 2 ? 7 : 0));
        g.gain.setValueAtTime(0.12, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + beat * 0.6);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + beat);
        this.nodes.push(o);
      }
    }
    this.startedAt = performance.now() - offset * 1000;
    this.set({
      playing: true, positionMs: offset * 1000, measuredAt: performance.now(), status: undefined,
      track: { title: s.title, artist: 'The Pit Lounge Band', album: 'Demo Mode', durationMs: SONG_SECONDS * 1000 },
    });
    this.timer = window.setTimeout(() => { void this.next(); }, (SONG_SECONDS - offset) * 1000);
  }

  async togglePlay(): Promise<void> {
    if (this.state.playing) {
      const pos = (performance.now() - this.startedAt) / 1000;
      this.stopNodes();
      this.set({ playing: false, positionMs: pos * 1000, measuredAt: performance.now() });
    } else {
      await this.play(this.state.track ? this.state.positionMs / 1000 : 0);
    }
  }

  async next(): Promise<void> { this.song++; await this.play(); }
  async previous(): Promise<void> { this.song = Math.max(0, this.song - 1); await this.play(); }
  async setVolume(v: number): Promise<void> { this.volume = v; if (this.gain) this.gain.gain.value = v * 0.25; }

  dispose(): void {
    this.stopNodes();
    this.listeners = [];
    void this.ctx?.close();
    this.ctx = undefined;
  }
}
