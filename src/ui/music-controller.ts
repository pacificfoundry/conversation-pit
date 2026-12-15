import type { MusicSource, PlayerState, PlaylistInfo } from '../music/source';
import { DemoSource } from '../music/demo';
import { SpotifySource } from '../music/spotify';
import { beginSignIn, builtInClientId, clientId, isClientId, isSignedIn, redirectUri, resetClientId, setClientId, signOut, typedClientId } from '../music/spotify-auth';

/**
 * Owns the current music source (Spotify or demo) and the "Sound" controls on
 * the record player panel: source tabs, Spotify setup and sign-in, volume.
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

/** Go to Spotify to sign in (from the front door or the turntable); the room comes back on Spotify. */
export async function connectSpotify(): Promise<void> {
  try { localStorage.setItem(KEY, 'spotify'); } catch { /* private mode */ }
  await beginSignIn();
}

export class MusicController {
  kind: SourceKind = savedKind();
  source?: MusicSource;
  /** The account's saved albums, for the wall's last row. */
  saved: PlaylistInfo[] = [];
  private unlocked = false;
  /** Showing the box to paste a different Client ID. */
  private editingId = false;
  private stateListeners: ((s: PlayerState, name: string) => void)[] = [];
  private readyListeners: ((src: MusicSource | undefined) => void)[] = [];

  constructor() {
    $('src-spotify').addEventListener('click', () => { void this.use('spotify'); });
    $('src-demo').addEventListener('click', () => { void this.use('demo'); });
    $('sp-redirect').textContent = redirectUri();
    $<HTMLInputElement>('sp-client').value = typedClientId();
    $('sp-save').addEventListener('click', () => {
      const v = $<HTMLInputElement>('sp-client').value.trim();
      if (!isClientId(v)) { this.status('That does not look like a Client ID (32 letters and digits).'); return; }
      this.editingId = false;
      this.status('');
      setClientId(v);
      void this.use('spotify');
    });
    $('sp-reset').addEventListener('click', () => {
      this.editingId = false;
      $<HTMLInputElement>('sp-client').value = '';
      resetClientId();
      void this.use('spotify');
    });
    $('sp-change').addEventListener('click', () => { this.editingId = true; this.render(); $('sp-client').focus(); });
    $('sp-login').addEventListener('click', () => { void connectSpotify(); });
    $('sp-logout').addEventListener('click', () => { signOut(); void this.use('demo'); });
    $<HTMLInputElement>('vol').addEventListener('input', (e) => {
      void this.source?.setVolume(Number((e.target as HTMLInputElement).value));
    });
  }

  onState(fn: (s: PlayerState, name: string) => void): void { this.stateListeners.push(fn); }
  /** Called whenever the source changes and is ready (or undefined when Spotify needs setup). */
  onReady(fn: (src: MusicSource | undefined) => void): void { this.readyListeners.push(fn); }

  get spotifyReady(): boolean { return this.source instanceof SpotifySource; }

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
    this.saved = [];
    const idle: PlayerState = { ready: false, playing: false, positionMs: 0, measuredAt: performance.now() };
    this.stateListeners.forEach((f) => f(idle, kind === 'spotify' ? 'Spotify' : 'Demo mode'));
    this.render();

    if (kind === 'spotify' && !(clientId() && isSignedIn())) {
      this.status('');
      this.readyListeners.forEach((f) => f(undefined));
      return;
    }

    const src: MusicSource = kind === 'spotify' ? new SpotifySource() : new DemoSource();
    this.source = src;
    src.onChange((s) => { this.status(s.status ?? ''); this.stateListeners.forEach((f) => f(s, src.name)); });
    this.status(src.getState().status ?? '');
    if (src instanceof SpotifySource) await src.start();
    if (this.unlocked) await src.unlock();
    if (src instanceof SpotifySource) {
      try { this.saved = await src.listAlbums(8); } catch (e) { this.status((e as Error).message); }
    }
    if (this.source !== src) return; // switched sources while loading
    this.render();
    this.readyListeners.forEach((f) => f(src));
  }

  /** Run a playback command, surfacing errors on the panel. */
  async run(fn: (s: MusicSource) => Promise<void>): Promise<boolean> {
    if (!this.source) {
      this.status(this.kind === 'spotify' ? 'Connect Spotify below, or switch to Demo music.' : 'No sound source yet.');
      return false;
    }
    try {
      if (!this.unlocked) await this.unlock();
      await fn(this.source);
      return true;
    } catch (e) {
      this.status((e as Error).message);
      return false;
    }
  }

  status(text: string): void { $('status').textContent = text; }

  private render(): void {
    const sp = this.kind === 'spotify';
    $('src-spotify').setAttribute('aria-selected', String(sp));
    $('src-demo').setAttribute('aria-selected', String(!sp));
    $('source-name').textContent = sp ? (isSignedIn() ? 'Spotify' : 'Spotify (not connected)') : 'Demo music';
    const hasId = !!clientId();
    const signed = isSignedIn();
    const editing = sp && (!hasId || this.editingId);
    const typed = typedClientId();
    $('sp-setup').hidden = !editing;
    $('sp-reset').hidden = !(builtInClientId() && (typed || this.editingId));
    $('sp-signin').hidden = !(sp && hasId && !signed && !editing);
    $('sp-logout').hidden = !(sp && signed && !editing);
    $('sp-change').hidden = !(sp && hasId && !editing);
    $('sp-which').textContent = !hasId ? '' : typed ? `Using your Client ID (…${typed.slice(-4)}) on this device.` : "Using the room's Client ID.";
    $('sp-which').hidden = !(sp && hasId && !editing);
    ($('source') as HTMLDetailsElement).open = sp && !(hasId && signed);
  }
}
