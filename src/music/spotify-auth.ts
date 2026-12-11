/**
 * Spotify sign-in with Authorization Code + PKCE.
 *
 * Runs entirely in the browser and needs only the app's Client ID, which is
 * public. The client secret is never used and must never be added to this repo.
 * Tokens live in localStorage on the guest's own device.
 */

const AUTH_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const STORE = 'pit.spotify.token';
const VERIFIER = 'pit.spotify.verifier';
const CLIENT_KEY = 'pit.spotify.clientId';

export const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

interface Token {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
}

const safe = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string): void {
    try { localStorage.setItem(k, v); } catch { /* private mode: sign-in lasts for this page only */ }
  },
  del(k: string): void {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  },
};

/** Client ID from the build (VITE_SPOTIFY_CLIENT_ID) or typed into the room's settings. */
export function clientId(): string {
  return (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim() || safe.get(CLIENT_KEY) || '';
}

export function setClientId(id: string): void {
  safe.set(CLIENT_KEY, id.trim());
}

/** The page itself is the redirect target. Register this exact URL in the Spotify dashboard. */
export function redirectUri(): string {
  const u = new URL(window.location.href);
  return `${u.origin}${u.pathname}`;
}

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  arr.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function beginSignIn(): Promise<void> {
  const id = clientId();
  if (!id) throw new Error('No Spotify Client ID set');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(VERIFIER, verifier);
  const q = new URLSearchParams({
    client_id: id,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SCOPES,
  });
  window.location.assign(`${AUTH_URL}?${q}`);
}

function store(j: { access_token: string; refresh_token?: string; expires_in: number }, prev?: Token): Token {
  const t: Token = {
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (j.expires_in - 60) * 1000,
  };
  safe.set(STORE, JSON.stringify(t));
  return t;
}

/** Call once at startup. Finishes a sign-in if Spotify just redirected back here. */
export async function completeSignInIfReturning(): Promise<'signed-in' | 'error' | 'none'> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const err = url.searchParams.get('error');
  if (!code && !err) return 'none';
  url.searchParams.delete('code');
  url.searchParams.delete('error');
  url.searchParams.delete('state');
  window.history.replaceState(null, '', url.toString());
  if (err || !code) return 'error';
  const verifier = sessionStorage.getItem(VERIFIER);
  if (!verifier) return 'error';
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
    }),
  });
  sessionStorage.removeItem(VERIFIER);
  if (!r.ok) return 'error';
  store(await r.json());
  return 'signed-in';
}

function load(): Token | null {
  const raw = safe.get(STORE);
  if (!raw) return null;
  try { return JSON.parse(raw) as Token; } catch { return null; }
}

export function isSignedIn(): boolean {
  return !!load();
}

export function signOut(): void {
  safe.del(STORE);
}

/** A valid access token, refreshed if needed. Null when signed out. */
export async function accessToken(): Promise<string | null> {
  const t = load();
  if (!t) return null;
  if (Date.now() < t.expires_at) return t.access_token;
  if (!t.refresh_token) { signOut(); return null; }
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), grant_type: 'refresh_token', refresh_token: t.refresh_token }),
  });
  if (!r.ok) { signOut(); return null; }
  return store(await r.json(), t).access_token;
}
