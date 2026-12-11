import type { AlbumTrack } from '../music/source';

/**
 * Record metadata for the wall.
 *
 * Cover art comes from Spotify's public oEmbed endpoint, which needs no sign-in
 * and sends CORS headers (checked 11 Dec 2026). Its thumbnail points at
 * image-cdn-*.spotifycdn.com; the same image id is served by i.scdn.co, which
 * also sends CORS headers, so WebGL can draw it. Track lists need sign-in.
 */

export interface RecordInfo {
  /** Stable key for caching: the album id, or "title|artist" until one is known. */
  key: string;
  title: string;
  artist: string;
  year?: string;
  id?: string;
  uri?: string;
  cover?: string;
  coverLarge?: string;
  tracks?: AlbumTrack[];
}

const CACHE = 'pit.cover.';
const SMALL = 'ab67616d00001e02'; // 300 px
const LARGE = 'ab67616d0000b273'; // 640 px

/** Turn any Spotify album image URL into i.scdn.co URLs at 300 and 640 px. */
export function coverUrls(url: string): { cover: string; coverLarge: string } {
  const m = /\/image\/([0-9a-f]{40})/i.exec(url);
  if (!m) return { cover: url, coverLarge: url };
  const id = m[1];
  const tail = id.slice(16);
  const known = [SMALL, LARGE, 'ab67616d00004851'].includes(id.slice(0, 16));
  return known
    ? { cover: `https://i.scdn.co/image/${SMALL}${tail}`, coverLarge: `https://i.scdn.co/image/${LARGE}${tail}` }
    : { cover: `https://i.scdn.co/image/${id}`, coverLarge: `https://i.scdn.co/image/${id}` };
}

/** Cover art for a Spotify album id, without sign-in. Cached in localStorage. */
export async function coverFor(id: string): Promise<{ cover: string; coverLarge: string } | null> {
  try {
    const hit = localStorage.getItem(CACHE + id);
    if (hit) return JSON.parse(hit);
  } catch { /* private mode */ }
  try {
    const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/album/${id}`)}`);
    if (!r.ok) return null;
    const j: { thumbnail_url?: string } = await r.json();
    if (!j.thumbnail_url) return null;
    const urls = coverUrls(j.thumbnail_url);
    try { localStorage.setItem(CACHE + id, JSON.stringify(urls)); } catch { /* full */ }
    return urls;
  } catch {
    return null;
  }
}

const IDS = 'pit.albumid.';

/** Remember an album id found by search, so the lookup happens once. */
export function rememberId(title: string, artist: string, id: string): void {
  try { localStorage.setItem(IDS + `${title}|${artist}`, id); } catch { /* full */ }
}

export function knownId(title: string, artist: string): string | undefined {
  try { return localStorage.getItem(IDS + `${title}|${artist}`) ?? undefined; } catch { return undefined; }
}
