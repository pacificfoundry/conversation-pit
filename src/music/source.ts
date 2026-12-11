/**
 * Everything the jukebox needs from a music service, in one place.
 *
 * Spotify sits behind this interface so the room keeps working if Spotify's
 * developer rules change again: swap in another source (demo mode today).
 */

export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  /** Album art URL, largest available. */
  art?: string;
  durationMs: number;
}

export interface PlayerState {
  ready: boolean;
  playing: boolean;
  positionMs: number;
  /** performance.now() when positionMs was measured, to extrapolate between updates. */
  measuredAt: number;
  track?: TrackInfo;
  /** Short status line for the jukebox glass, such as an error. */
  status?: string;
}

export interface PlaylistInfo {
  id: string;
  uri: string;
  name: string;
  art?: string;
  owner?: string;
}

export interface AlbumTrack {
  name: string;
  durationMs: number;
}

export interface AlbumDetails {
  id: string;
  uri: string;
  name: string;
  artist: string;
  year?: string;
  /** Cover art URL, largest available. */
  art?: string;
  tracks: AlbumTrack[];
}

export interface MusicSource {
  readonly name: string;
  getState(): PlayerState;
  onChange(fn: (s: PlayerState) => void): void;
  /** Must be called from a user gesture on iOS. */
  unlock(): Promise<void>;
  listPlaylists(): Promise<PlaylistInfo[]>;
  /** Albums for the record wall, newest saved first. */
  listAlbums(limit: number): Promise<PlaylistInfo[]>;
  /** Plays a playlist or an album (anything with a context URI). */
  playPlaylist(p: PlaylistInfo): Promise<void>;
  /** Album with its track list, or null when the source cannot look it up. */
  getAlbum(id: string): Promise<AlbumDetails | null>;
  /** Find an album's id by title and artist, or null. */
  findAlbum(title: string, artist: string): Promise<string | null>;
  /** Play an album from a track (0-based): what the needle drop does. */
  playAlbum(uri: string, trackIndex: number): Promise<void>;
  pause(): Promise<void>;
  togglePlay(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  setVolume(v: number): Promise<void>;
  /** Stop sound and release the device when switching sources. */
  dispose(): void;
}

export function extrapolatedPosition(s: PlayerState): number {
  if (!s.playing) return s.positionMs;
  return s.positionMs + (performance.now() - s.measuredAt);
}
