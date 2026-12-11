# The Conversation Pit

A 1970s living room in the browser. Knock on the front door, sink into the pit, flip through the Pit TV, play the jukebox, and pull a record off the wall. It is a personal, non-commercial project. Music comes from the owner's Spotify account.

**v0.1 (walking skeleton) includes:**

- **Front door and room.** The door has a Knock button, and the camera moves between five stations: Room, Pit, TV, Jukebox and Records.
- **Pit TV.** Clock-synced channels of public-domain Prelinger films from the Internet Archive, with real 1950s commercials in the breaks. Every guest on a channel sees the same second. Tap the screen or the dial to change channels.
- **Jukebox.** A Winamp-era face in the spirit of [Soranix](https://github.com/mixooo/Soranix), drawn on the jukebox glass. It plays Spotify playlists, or generated demo music when Spotify is not connected.
- **Record wall.** Your saved Spotify albums as sleeves. Tap one to play it. The turntable and needle come in Sprint 3.
- **Phone and desktop.** Touch works, and the layout handles portrait screens.

## Run it

```sh
npm ci
npm run dev          # http://127.0.0.1:5173/
```

Use `127.0.0.1`, not `localhost`. Spotify only accepts loopback IP addresses for local sign-in.

## Connect Spotify

1. Open the app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard).
2. Under **Redirect URIs**, add `http://127.0.0.1:5173/`. When the site is deployed, also add its address, for example `https://pit.example.com/`.
3. Under **APIs used**, enable both **Web API** and **Web Playback SDK**.
4. Under **User Management**, add each guest's Spotify email. Development mode allows at most five users, and each one needs Premium.
5. Copy the app's **Client ID**. Either paste it into the jukebox panel, or put it in `.env.local` as `VITE_SPOTIFY_CLIENT_ID=...`.

**Never put the client secret in this project.** Sign-in uses PKCE, which needs only the Client ID.

If the in-page player cannot start on a device, the jukebox switches to remote mode: it controls the Spotify app the guest already has open.

## How the TV works

- `src/tv/channels.ts` lists the channels. Each tape is an Archive identifier plus its runtime.
- `src/tv/schedule.ts` turns the clock into "this tape, this many seconds in". No server is needed.
- **Video playback.** The Archive's metadata API sends CORS headers, but its video downloads do not (checked 11 Dec 2026). WebGL therefore cannot draw the video as a texture. Instead, the video plays in a CSS3D layer that sits behind a transparent "hole" cut in the WebGL TV screen. The static and channel number are still drawn on top in WebGL.
- **Adding a channel.** Add a `Channel` to `CHANNELS`. Only use public-domain items. Do not frame or proxy other sites' players.

## Layout

```
src/
  main.ts                 renderer, camera stations, input, frame loop
  scene/room.ts           room geometry and the station table
  tv/                     channels, schedule (tested), Archive lookup, TV player
  jukebox/panel.ts        the jukebox glass (canvas texture)
  wall/record-wall.ts     album sleeves on the back wall
  music/                  MusicSource interface, Spotify (PKCE + SDK + remote mode), demo synth
  ui/                     styles and the jukebox controls
scripts/                  smoke test, local test server, test-tape generator
docs/plan.md              plan, storyboard and board links
```

## Tests

```sh
npm test                                   # schedule unit tests
npm run build                              # typecheck + production build
scripts/make-fixtures.sh .smoke/site/fixtures   # needs ffmpeg
npm run smoke                              # headless Chrome: desktop, phone, no-CORS video host
```

The smoke test uses generated test-pattern "tapes", so it runs without reaching the Archive or Spotify.

## Known limits in v0.1

- Spotify playback has not been tested against a live account from this repo yet. The first real sign-in is the next check.
- Friends do not see each other yet. Shared presence and a shared jukebox come in Sprint 4.
- On a portrait phone, the Room view shows the pit and the record wall. Use the TV and Jukebox buttons to see those.
- The visualizer is choreographed rather than driven by the audio, because Spotify does not give new apps any audio data.
