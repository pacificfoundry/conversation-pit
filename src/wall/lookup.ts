import type { AlbumTrack, MusicSource, PlaylistInfo } from '../music/source';
import { norm } from '../music/norm';
import type { CrateAlbum } from './crate';

/**
 * Finds the real album behind each curated sleeve.
 *
 * - Signed in to Spotify: the Spotify album (its URI plays it, its cover hangs on the wall).
 * - Not signed in yet: the cover and track list from Apple's public iTunes Search API,
 *   so the wall shows real covers before anyone connects Spotify. Both hosts send
 *   CORS headers, so WebGL can draw the images (checked 11 Dec 2026).
 *
 * Results are cached in localStorage so the wall fills instantly on the next visit.
 */

const CACHE_KEY = 'pit.crate.v1';

interface Cached {
  spotify?: PlaylistInfo;
  preview?: { art?: string; tracks?: AlbumTrack[]; id?: number };
}

let cache: Record<string, Cached> | null = null;
function store(): Record<string, Cached> {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, Cached>; } catch { cache = {}; }
  return cache;
}
function save(): void {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(store())); } catch { /* private mode */ }
}

export const crateKey = (a: CrateAlbum) => norm(`${a.artist}|${a.title}`);

export function cached(a: CrateAlbum): Cached {
  return store()[crateKey(a)] ?? {};
}

/** The Spotify album for a curated sleeve, or undefined if Spotify has no match. */
export async function spotifyAlbum(source: MusicSource, a: CrateAlbum): Promise<PlaylistInfo | undefined> {
  const c = cached(a);
  if (c.spotify) return c.spotify;
  const found = await source.findAlbum(a.artist, a.title);
  if (found) { store()[crateKey(a)] = { ...c, spotify: found }; save(); }
  return found;
}

interface ITunesAlbum { collectionId: number; collectionName: string; artistName: string; artworkUrl100?: string }
interface ITunesSong { wrapperType: string; trackName: string; trackTimeMillis?: number; discNumber?: number; trackNumber?: number }

/** Cover art (600 px) from the iTunes Search API, for the wall before Spotify is connected. */
export async function previewAlbum(a: CrateAlbum): Promise<Cached['preview']> {
  const c = cached(a);
  if (c.preview?.art) return c.preview;
  const t = norm(a.title), ar = norm(a.artist);
  const byArtist = (x: ITunesAlbum) => norm(x.artistName).includes(ar) || ar.includes(norm(x.artistName));
  const pick = (items: ITunesAlbum[]) =>
    items.find((x) => norm(x.collectionName) === t && byArtist(x)) ??
    items.find((x) => norm(x.collectionName).startsWith(t) && byArtist(x)) ??
    items.find((x) => norm(x.collectionName).includes(t) && byArtist(x));
  // Artist and title first; then the title alone, for artists listed under another name.
  let best: ITunesAlbum | undefined;
  for (const term of [`${a.artist} ${a.title}`, a.title]) {
    const q = new URLSearchParams({ term, entity: 'album', media: 'music', limit: '25' });
    const r = await fetch(`https://itunes.apple.com/search?${q}`);
    if (!r.ok) return undefined;
    const items: ITunesAlbum[] = (await r.json()).results ?? [];
    best = pick(items);
    if (best) break;
  }
  if (!best?.artworkUrl100) return undefined;
  const preview = { art: best.artworkUrl100.replace(/100x100bb/, '600x600bb'), id: best.collectionId };
  store()[crateKey(a)] = { ...c, preview };
  save();
  return preview;
}

/** Track list from iTunes, used for the grooves when Spotify is not connected. */
export async function previewTracks(a: CrateAlbum): Promise<AlbumTrack[]> {
  const c = cached(a);
  if (c.preview?.tracks?.length) return c.preview.tracks;
  const p = c.preview?.id ? c.preview : await previewAlbum(a);
  if (!p?.id) return [];
  const r = await fetch(`https://itunes.apple.com/lookup?id=${p.id}&entity=song`);
  if (!r.ok) return [];
  const songs: ITunesSong[] = ((await r.json()).results ?? []).filter((x: ITunesSong) => x.wrapperType === 'track');
  songs.sort((x, y) => (x.discNumber ?? 1) - (y.discNumber ?? 1) || (x.trackNumber ?? 0) - (y.trackNumber ?? 0));
  const tracks = songs.map((s) => ({ title: s.trackName, durationMs: s.trackTimeMillis ?? 180000 }));
  store()[crateKey(a)] = { ...cached(a), preview: { ...p, tracks } };
  save();
  return tracks;
}
