import type { MusicSource, PlayerState } from '../music/source';
import { DemoSource } from '../music/demo';
import { SpotifySource } from '../music/spotify';
import { beginSignIn, clientId, isSignedIn, redirectUri, setClientId, signOut } from '../music/spotify-auth';

/**
 * Owns the current music source (Spotify or demo music) and the connection
 * controls in the turntable panel. The record wall and the turntable read the
 * same state through onState and onSource.
 */

export type SourceKind = 'spotify' | 'demo';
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
  private unlocked = false;
  private stateListeners: ((s: PlayerState, name: string) => void)[] = [];
  private sourceListeners: ((src: MusicSource | undefined, kind: SourceKind) => void)[] = [];

  constructor() {
    $('src-spotify').addEventListener('click', () => { void this.use('spotify'); });
    $('src-demo').addEventListener('click', () => { void this.use('demo'); });
    $('sp-redirect').textContent = redirectUri();
    $<HTMLInputElement>('sp-client').value = clientId();
    $('sp-save').addEventListener('click', () => {
      const v = $<HTMLInputElement>('sp-client').value.trim();
      if (!/^[0-9a-z]{32}$/i.test(v)) { this.status('That does not look like a Client ID (32 letters and digits).'); return; }
      setClientId(v);
      this.render();
    });
    $('sp-login').addEventListener('click', () => { void beginSignIn(); });
    $('sp-logout').addEventListener('click', () => { signOut(); void this.use('demo'); });
    $<HTMLInputElement>('vol').addEventListener('input', (e) => {
      void this.source?.setVolume(Number((e.target as HTMLInputElement).value));
    });
  }

  onState(fn: (s: PlayerState, name: string) => void): void { this.stateListeners.push(fn); }
  onSource(fn: (src: MusicSource | undefined, kind: SourceKind) => void): void { this.sourceListeners.push(fn); }

  /** True when Spotify is chosen but not connected yet. */
  get needsSpotify(): boolean { return this.kind === 'spotify' && !this.source; }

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
    const idle: PlayerState = { ready: false, playing: false, positionMs: 0, measuredAt: performance.now() };
    this.stateListeners.forEach((f) => f(idle, kind === 'spotify' ? 'Spotify' : 'Demo music'));
    this.render();

    if (kind === 'spotify' && !(clientId() && isSignedIn())) {
      this.status('');
      this.sourceListeners.forEach((f) => f(undefined, kind));
      return;
    }

    const src: MusicSource = kind === 'spotify' ? new SpotifySource() : new DemoSource();
    this.source = src;
    src.onChange((s) => { this.status(s.status ?? ''); this.stateListeners.forEach((f) => f(s, src.name)); });
    this.stateListeners.forEach((f) => f(src.getState(), src.name));
    this.status(src.getState().status ?? '');
    this.render();
    if (src instanceof SpotifySource) await src.start();
    if (this.source !== src) return; // switched sources while starting
    if (this.unlocked) await src.unlock();
    this.sourceListeners.forEach((f) => f(src, kind));
  }

  /** Run a player command, showing any error in the panel. */
  async run(fn: (src: MusicSource) => Promise<void>): Promise<void> {
    const src = this.source;
    if (!src) return;
    try {
      if (!this.unlocked) await this.unlock();
      await fn(src);
    } catch (e) { this.status((e as Error).message); }
  }

  status(text: string): void { $('status').textContent = text; }

  private render(): void {
    const sp = this.kind === 'spotify';
    $('src-spotify').setAttribute('aria-selected', String(sp));
    $('src-demo').setAttribute('aria-selected', String(!sp));
    const hasId = !!clientId();
    const signed = isSignedIn();
    $('sp-setup').hidden = !(sp && !hasId);
    $('sp-signin').hidden = !(sp && hasId && !signed);
    $('sp-logout').hidden = !(sp && signed);
  }
}
