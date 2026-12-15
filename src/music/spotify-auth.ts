/**
 * Spotify sign-in with Authorization Code + PKCE.
 *
 * Runs entirely in the browser and needs only the app's Client ID, which is
 * public. The client secret is never used and must never be added to this repo.
 * Tokens live in localStorage on the guest's own device.
 */

import { ROOM_CLIENT_ID } from './client-id';

const AUTH_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const STORE = 'pit.spotify.token';
const VERIFIER = 'pit.spotify.verifier';
const CLIENT_KEY = 'pit.spotify.clientId';
const ID_PATTERN = /^[0-9a-f]{32}$/i;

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
  /** The Client ID the token was issued to; a token only refreshes with that ID. */
  client_id?: string;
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

/** The Client ID the room comes with: the build's VITE_SPOTIFY_CLIENT_ID, else the host's (client-id.ts). */
export function builtInClientId(): string {
  const env = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim() ?? '';
  return ID_PATTERN.test(env) ? env : ROOM_CLIENT_ID;
}

/** A Client ID pasted on this device, which wins over the built-in one. */
export function typedClientId(): string {
  const v = safe.get(CLIENT_KEY)?.trim() ?? '';
  return ID_PATTERN.test(v) ? v : '';
}

/** The Client ID in use: one pasted on this device, else the room's own. Empty if neither. */
export function clientId(): string {
  return typedClientId() || builtInClientId();
}

export function isClientId(v: string): boolean {
  return ID_PATTERN.test(v.trim());
}

/** Use a different Client ID on this device. Signs out if it changes, since a sign-in belongs to one app. */
export function setClientId(id: string): void {
  const before = clientId();
  safe.set(CLIENT_KEY, id.trim());
  if (clientId() !== before) signOut();
}

/** Go back to the room's own Client ID on this device. */
export function resetClientId(): void {
  const before = clientId();
  safe.del(CLIENT_KEY);
  if (clientId() !== before) signOut();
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

function store(j: { access_token: string; refresh_token?: string; expires_in: number }, id: string, prev?: Token): Token {
  const t: Token = {
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (j.expires_in - 60) * 1000,
    client_id: id,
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
  store(await r.json(), clientId());
  return 'signed-in';
}

/** The stored sign-in, if it belongs to the Client ID now in use. */
function load(): Token | null {
  const raw = safe.get(STORE);
  if (!raw) return null;
  let t: Token;
  try { t = JSON.parse(raw) as Token; } catch { return null; }
  // Older sign-ins did not record their Client ID; keep them under the ID in use.
  if (!t.client_id) { t.client_id = clientId(); safe.set(STORE, JSON.stringify(t)); }
  return t.client_id === clientId() ? t : null;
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
    body: new URLSearchParams({ client_id: t.client_id ?? clientId(), grant_type: 'refresh_token', refresh_token: t.refresh_token }),
  });
  if (!r.ok) { signOut(); return null; }
  return store(await r.json(), t.client_id ?? clientId(), t).access_token;
}
