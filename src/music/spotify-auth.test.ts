import { beforeEach, describe, expect, it, vi } from 'vitest';

// The room's own Client ID, as client-id.ts will hold it once the host's is filled in.
vi.mock('./client-id', () => ({ ROOM_CLIENT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }));

const ROOM = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const MINE = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}

const signedInAs = (id?: string) => localStorage.setItem('pit.spotify.token', JSON.stringify({
  access_token: 't', refresh_token: 'r', expires_at: Date.now() + 3_600_000, ...(id ? { client_id: id } : {}),
}));

describe('Spotify Client ID', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    vi.unstubAllEnvs();
  });

  it("uses the room's own Client ID when none is pasted", async () => {
    const a = await import('./spotify-auth');
    expect(a.clientId()).toBe(ROOM);
    expect(a.typedClientId()).toBe('');
  });

  it('a pasted Client ID wins on this device, and the room one comes back on reset', async () => {
    const a = await import('./spotify-auth');
    a.setClientId(MINE);
    expect(a.clientId()).toBe(MINE);
    a.resetClientId();
    expect(a.clientId()).toBe(ROOM);
  });

  it('ignores a pasted value that is not a Client ID', async () => {
    const a = await import('./spotify-auth');
    localStorage.setItem('pit.spotify.clientId', 'not-an-id');
    expect(a.clientId()).toBe(ROOM);
  });

  it('a build setting wins over the room default', async () => {
    vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', 'cccccccccccccccccccccccccccccccc');
    const a = await import('./spotify-auth');
    expect(a.builtInClientId()).toBe('cccccccccccccccccccccccccccccccc');
  });

  it('stays signed in across visits, and signs out when the Client ID changes', async () => {
    const a = await import('./spotify-auth');
    signedInAs(ROOM);
    expect(a.isSignedIn()).toBe(true);
    a.setClientId(ROOM); // same ID: nothing changes
    expect(a.isSignedIn()).toBe(true);
    a.setClientId(MINE);
    expect(a.isSignedIn()).toBe(false);
  });

  it('keeps a sign-in made before Client IDs were recorded', async () => {
    const a = await import('./spotify-auth');
    signedInAs();
    expect(a.isSignedIn()).toBe(true);
    expect(JSON.parse(localStorage.getItem('pit.spotify.token')!).client_id).toBe(ROOM);
  });
});
