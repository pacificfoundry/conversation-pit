/**
 * The room's own Spotify Client ID: the host's developer app, used by everyone
 * unless they paste a different one at the turntable (Sound, Spotify tab).
 *
 * A Client ID is public by design (it is sent in every sign-in link). The app's
 * Client Secret is NOT, and must never be put here or anywhere else in this repo:
 * sign-in uses PKCE, which does not need it.
 *
 * A build can also set VITE_SPOTIFY_CLIENT_ID; that wins over this default.
 */
export const ROOM_CLIENT_ID = '76ade207f1cd4d6ba390f9371143304e';
