import type { MusicSource, PlayerState, PlaylistInfo } from '../music/source';
import { DemoSource } from '../music/demo';
import { SpotifySource } from '../music/spotify';
import { beginSignIn, clientId, isSignedIn, redirectUri, setClientId, signOut } from '../music/spotify-auth';

/**
 * Owns the current music source and the jukebox drawer (the HTML controls).
 * The 3D jukebox glass reads the same state through onState.
 */

type SourceKind = 'spotify' | 'demo';
const KEY = 'pit.music.source';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function savedKind(): SourceKind {
  try {
    const k = localStorage.getItem(KEY);
    if (k === 'spotify' || k === 'demo') return k;
  } catch { /* private mode */ }
  return isSignedIn() ? 'spotify' : 'demo';
}

export class MusicController {
  kind: SourceKind = savedKind();
  source?: MusicSource;
  playlists: PlaylistInfo[] = [];
  albums: PlaylistInfo[] = [];
  current?: string;
  private unlocked = false;
  private stateListeners: ((s: PlayerState, name: string) => void)[] = [];
  private listListeners: ((p: PlaylistInfo[], current?: string) => void)[] = [];
  private albumListeners: ((a: PlaylistInfo[]) => void)[] = [];

  constructor() {
    $('src-spotify').addEventListener('click', () => this.use('spotify'));
    $('src-demo').addEventListener('click', () => this.use('demo'));
    $('sp-redirect').textContent = redirectUri();
    $<HTMLInputElement>('sp-client').value = clientId();
    $('sp-save').addEventListener('click', () => {
      const v = $<HTMLInputElement>('sp-client').value.trim();
      if (!/^[0-9a-f]{32}$/i.test(v)) { this.status('That does not look like a Client ID (32 letters and digits).'); return; }
      setClientId(v);
      this.render();
    });
    $('sp-login').addEventListener('click', () => { void beginSignIn(); });
    $('sp-logout').addEventListener('click', () => { signOut(); this.use('demo'); });
    $('play').addEventListener('click', () => { void this.run(() => this.source!.togglePlay()); });
    $('next').addEventListener('click', () => { void this.run(() => this.source!.next()); });
    $('prev').addEventListener('click', () => { void this.run(() => this.source!.previous()); });
    $<HTMLInputElement>('vol').addEventListener('input', (e) => {
      void this.source?.setVolume(Number((e.target as HTMLInputElement).value));
    });
  }

  onState(fn: (s: PlayerState, name: string) => void): void { this.stateListeners.push(fn); }
  onPlaylists(fn: (p: PlaylistInfo[], current?: string) => void): void { this.listListeners.push(fn); }
  onAlbums(fn: (a: PlaylistInfo[]) => void): void { this.albumListeners.push(fn); }

  /** Play a sleeve from the record wall. */
  async playAlbum(a: PlaylistInfo): Promise<void> { await this.play(a); }

  /** Start the saved source. Safe to call before the Knock. */
  async start(): Promise<void> { await this.use(this.kind); }

  /** Call from the Knock (a user gesture) so audio may start, iOS included. */
  async unlock(): Promise<void> {
    this.unlocked = true;
    await this.source?.unlock();
  }

  async use(kind: SourceKind): Promise<void> {
    this.kind = kind;
    try { localStorage.setItem(KEY, kind); } catch { /* private mode */ }
    this.source?.dispose();
    this.source = undefined;
    this.playlists = []; this.albums = []; this.current = undefined;
    const idle: PlayerState = { ready: false, playing: false, positionMs: 0, measuredAt: performance.now() };
    this.stateListeners.forEach((f) => f(idle, kind === 'spotify' ? 'Spotify' : 'Demo mode'));
    this.albumListeners.forEach((f) => f([]));
    this.renderPlaylists();
    this.render();

    if (kind === 'spotify' && !(clientId() && isSignedIn())) { this.emitList(); return; }

    const src: MusicSource = kind === 'spotify' ? new SpotifySource() : new DemoSource();
    this.source = src;
    src.onChange((s) => { this.status(s.status ?? ''); this.stateListeners.forEach((f) => f(s, src.name)); });
    this.stateListeners.forEach((f) => f(src.getState(), src.name));
    this.status(src.getState().status ?? '');
    if (src instanceof SpotifySource) await src.start();
    if (this.unlocked) await src.unlock();
    try {
      this.playlists = await src.listPlaylists();
    } catch (e) {
      this.status((e as Error).message);
    }
    try {
      this.albums = await src.listAlbums(18);
    } catch { /* the wall stays empty */ }
    if (this.source !== src) return; // switched sources while loading
    this.albumListeners.forEach((f) => f(this.albums));
    this.renderPlaylists();
    this.emitList();
    this.render();
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    if (!this.source) return;
    try {
      if (!this.unlocked) await this.unlock();
      await fn();
    } catch (e) { this.status((e as Error).message); }
  }

  private async play(p: PlaylistInfo): Promise<void> {
    this.current = p.id;
    this.renderPlaylists();
    this.emitList();
    await this.run(() => this.source!.playPlaylist(p));
  }

  private emitList(): void { this.listListeners.forEach((f) => f(this.playlists, this.current)); }

  private status(text: string): void { $('status').textContent = text; }

  private render(): void {
    const sp = this.kind === 'spotify';
    $('src-spotify').setAttribute('aria-selected', String(sp));
    $('src-demo').setAttribute('aria-selected', String(!sp));
    const hasId = !!clientId();
    const signed = isSignedIn();
    $('sp-setup').hidden = !(sp && !hasId);
    $('sp-signin').hidden = !(sp && hasId && !signed);
    $('player').hidden = sp && !(hasId && signed);
    $('sp-logout').hidden = !(sp && signed);
  }

  private renderPlaylists(): void {
    const ul = $('playlists');
    ul.replaceChildren();
    if (!this.playlists.length) {
      const li = document.createElement('li');
      li.className = 'fine';
      li.textContent = this.source ? 'No playlists found on this account.' : '';
      ul.append(li);
      return;
    }
    for (const p of this.playlists) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      if (p.id === this.current) b.setAttribute('aria-current', 'true');
      if (p.art) { const img = document.createElement('img'); img.src = p.art; img.alt = ''; img.loading = 'lazy'; b.append(img); }
      const span = document.createElement('span'); span.textContent = p.name; b.append(span);
      b.addEventListener('click', () => { void this.play(p); });
      li.append(b); ul.append(li);
    }
  }
}
