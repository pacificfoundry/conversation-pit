import { accessToken } from './spotify-auth';
import type { AlbumDetails, AlbumTrack, MusicSource, PlayerState, PlaylistInfo, TrackInfo } from './source';

/**
 * Spotify as a jukebox source.
 *
 * Plays inside the page through the Web Playback SDK (Premium required). If the
 * SDK cannot start on a device, the room falls back to "remote" mode: it tells
 * the guest's own Spotify app what to play through the Web API (Spotify Connect).
 */

/* Minimal typings for the parts of the Web Playback SDK this file uses. */
interface SdkTrack { name: string; duration_ms: number; artists: { name: string }[]; album: { name: string; images: { url: string; width?: number }[] } }
interface SdkState { paused: boolean; position: number; track_window: { current_track: SdkTrack | null } }
interface SdkPlayer {
  connect(): Promise<boolean>;
  addListener(ev: string, fn: (arg: never) => void): void;
  togglePlay(): Promise<void>;
  nextTrack(): Promise<void>;
  previousTrack(): Promise<void>;
  setVolume(v: number): Promise<void>;
  activateElement(): Promise<void>;
  pause(): Promise<void>;
  disconnect(): void;
}
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: { Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => SdkPlayer };
  }
}

const API = 'https://api.spotify.com/v1';

function bestImage(imgs: { url: string; width?: number }[] = []): string | undefined {
  return [...imgs].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
}

function toTrack(t: SdkTrack | null | undefined): TrackInfo | undefined {
  if (!t) return undefined;
  return {
    title: t.name,
    artist: t.artists.map((a) => a.name).join(', '),
    album: t.album.name,
    art: bestImage(t.album.images),
    durationMs: t.duration_ms,
  };
}

function loadSdk(): Promise<void> {
  if (window.Spotify) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.async = true;
    s.onerror = () => reject(new Error('Spotify player script did not load'));
    document.head.appendChild(s);
  });
}

export class SpotifySource implements MusicSource {
  readonly name = 'Spotify';
  private player?: SdkPlayer;
  private deviceId?: string;
  private state: PlayerState = { ready: false, playing: false, positionMs: 0, measuredAt: performance.now(), status: 'Connecting to Spotify…' };
  private listeners: ((s: PlayerState) => void)[] = [];
  private pollTimer?: number;

  getState(): PlayerState { return this.state; }
  onChange(fn: (s: PlayerState) => void): void { this.listeners.push(fn); }

  private set(patch: Partial<PlayerState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  private async api(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await accessToken();
    if (!token) throw new Error('Signed out of Spotify');
    const r = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
    if (r.status === 401) throw new Error('Spotify sign-in expired');
    if (r.status === 403) throw new Error('Spotify refused: Premium, or this account on the app\'s user list, is required');
    return r;
  }

  /** Start the in-page player. Resolves either way; falls back to remote mode on failure. */
  async start(): Promise<void> {
    try {
      await loadSdk();
      const Player = window.Spotify!.Player;
      const player = new Player({
        name: 'Conversation Pit jukebox',
        volume: 0.8,
        getOAuthToken: (cb) => { void accessToken().then((t) => t && cb(t)); },
      });
      player.addListener('ready', (({ device_id }: { device_id: string }) => {
        this.deviceId = device_id;
        this.set({ ready: true, status: 'Ready. Pick a playlist.' });
      }) as (arg: never) => void);
      player.addListener('not_ready', (() => this.set({ ready: false, status: 'Spotify player went offline' })) as (arg: never) => void);
      player.addListener('player_state_changed', ((s: SdkState | null) => {
        if (!s) return;
        this.set({ playing: !s.paused, positionMs: s.position, measuredAt: performance.now(), track: toTrack(s.track_window.current_track), status: undefined });
      }) as (arg: never) => void);
      for (const ev of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
        player.addListener(ev, (({ message }: { message: string }) => {
          this.set({ status: `${ev.replace('_', ' ')}: ${message}` });
          if (ev !== 'playback_error') this.startRemoteMode();
        }) as (arg: never) => void);
      }
      this.player = player;
      const ok = await player.connect();
      if (!ok) this.startRemoteMode();
    } catch (e) {
      this.set({ status: (e as Error).message });
      this.startRemoteMode();
    }
  }

  /** Remote mode: control whatever Spotify app this account has open. */
  private startRemoteMode(): void {
    if (this.pollTimer) return;
    this.player = undefined;
    this.deviceId = undefined;
    this.set({ ready: true, status: 'Remote mode: music plays in your Spotify app' });
    const poll = async () => {
      try {
        const r = await this.api('/me/player');
        if (r.status === 204) return;
        const j = await r.json();
        this.set({ playing: j.is_playing, positionMs: j.progress_ms ?? 0, measuredAt: performance.now(), track: j.item ? toTrack(j.item) : undefined });
      } catch { /* keep last state */ }
    };
    void poll();
    this.pollTimer = window.setInterval(poll, 5000);
  }

  async unlock(): Promise<void> {
    try { await this.player?.activateElement(); } catch { /* not needed outside iOS */ }
  }

  async listPlaylists(): Promise<PlaylistInfo[]> {
    const r = await this.api('/me/playlists?limit=50');
    const j = await r.json();
    return (j.items ?? []).filter(Boolean).map((p: { id: string; uri: string; name: string; images?: { url: string; width?: number }[]; owner?: { display_name?: string } }) => ({
      id: p.id, uri: p.uri, name: p.name, art: bestImage(p.images ?? []), owner: p.owner?.display_name,
    }));
  }

  async listAlbums(limit: number): Promise<PlaylistInfo[]> {
    const r = await this.api(`/me/albums?limit=${Math.min(50, limit)}`);
    const j = await r.json();
    return (j.items ?? []).map((it: { album: { id: string; uri: string; name: string; images?: { url: string; width?: number }[]; artists?: { name: string }[] } }) => ({
      id: it.album.id, uri: it.album.uri, name: it.album.name, art: bestImage(it.album.images ?? []),
      owner: (it.album.artists ?? []).map((a) => a.name).join(', '),
    }));
  }

  async getAlbum(id: string): Promise<AlbumDetails | null> {
    const r = await this.api(`/albums/${encodeURIComponent(id)}`);
    if (!r.ok) return null;
    const a = await r.json();
    const tracks: AlbumTrack[] = (a.tracks?.items ?? []).map((t: { name: string; duration_ms: number }) => ({ name: t.name, durationMs: t.duration_ms }));
    return {
      id: a.id, uri: a.uri, name: a.name,
      artist: (a.artists ?? []).map((x: { name: string }) => x.name).join(', '),
      year: typeof a.release_date === 'string' ? a.release_date.slice(0, 4) : undefined,
      art: bestImage(a.images ?? []), tracks,
    };
  }

  async findAlbum(title: string, artist: string): Promise<string | null> {
    const q = `album:"${title}" artist:"${artist}"`;
    const r = await this.api(`/search?type=album&limit=5&q=${encodeURIComponent(q)}`);
    if (!r.ok) return null;
    const items: { id: string; name: string }[] = (await r.json()).albums?.items ?? [];
    const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exact = items.find((i) => norm(i.name).startsWith(norm(title)));
    return (exact ?? items[0])?.id ?? null;
  }

  async playAlbum(uri: string, trackIndex: number): Promise<void> {
    const q = this.deviceId ? `?device_id=${encodeURIComponent(this.deviceId)}` : '';
    const r = await this.api(`/me/player/play${q}`, {
      method: 'PUT',
      body: JSON.stringify({ context_uri: uri, offset: { position: trackIndex }, position_ms: 0 }),
    });
    if (r.status === 404) this.set({ status: 'Open Spotify on this device first, then try again' });
  }

  async pause(): Promise<void> {
    if (this.player) return this.player.pause();
    await this.api('/me/player/pause', { method: 'PUT' });
  }

  async playPlaylist(p: PlaylistInfo): Promise<void> {
    const q = this.deviceId ? `?device_id=${encodeURIComponent(this.deviceId)}` : '';
    const r = await this.api(`/me/player/play${q}`, { method: 'PUT', body: JSON.stringify({ context_uri: p.uri }) });
    if (r.status === 404) this.set({ status: 'Open Spotify on this device first, then try again' });
  }

  async togglePlay(): Promise<void> {
    if (this.player) return this.player.togglePlay();
    await this.api(this.state.playing ? '/me/player/pause' : '/me/player/play', { method: 'PUT' });
  }

  async next(): Promise<void> {
    if (this.player) return this.player.nextTrack();
    await this.api('/me/player/next', { method: 'POST' });
  }

  async previous(): Promise<void> {
    if (this.player) return this.player.previousTrack();
    await this.api('/me/player/previous', { method: 'POST' });
  }

  async setVolume(v: number): Promise<void> {
    if (this.player) return this.player.setVolume(v);
  }

  dispose(): void {
    if (this.pollTimer) window.clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    if (this.player) { void this.player.pause().catch(() => {}); this.player.disconnect(); }
    this.player = undefined;
    this.listeners = [];
  }
}
