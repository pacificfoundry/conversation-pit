# The Conversation Pit

A 1970s living room in the browser. Knock on the front door, sink into the pit, flip through the Pit TV, take a record off the wall and put it on the turntable. It is a personal, non-commercial project. Music comes from the owner's Spotify account.

**What is in the room:**

- **Front door and room.** The door has a Knock button, and the camera moves between five stations: Room, Pit, TV, Records and Turntable.
- **The room.** A round conversation pit with built-in cushions and throw pillows in a deep shag rug, on a Cherokee red concrete floor. The house borrows from Frank Lloyd Wright: horizontal board-and-batten walls with a wood band at door height, a stone hearth with a fire and a cantilevered stone ledge, art glass windows on each side, a Prairie-style floor lamp, and built-ins. The 70s layer adds an arc lamp over the pit, two lava lamps, a sunburst mirror and plants.
- **Pit TV.** A 1950s set on splayed legs, with rabbit ears, a channel dial and a cream on/off knob: in a 70s house not everything was new. It plays clock-synced channels of public-domain Prelinger films from the Internet Archive, with real 1950s commercials in the breaks. Every guest on a channel sees the same second. The TV panel has channel up and down, volume up and down, mute, and on/off (keys: C, + and -, M). Tap the screen or the dial to change channels, or the cream knob to switch it off.
- **Record wall.** Rows of real album covers on ledges. The rows are listed in `src/wall/crate.ts` (90s hip hop, 70s soul, then your saved Spotify albums).
- **Turntable.** Tap a sleeve to take it down and look at it, put it on the turntable, tap the record where you want the needle, and press the red button. Spotify plays that song of that album. The sleeve stands on an easel next to the turntable; use "Put the sleeve on the shelf" (or take it off the wall and put it back) to shelve it while the record keeps playing. Each song is a band on the record as wide as it is long, so the needle position picks the song, and the needle creeps inward as it plays.
- **Phone and desktop.** Touch works, and the layout handles portrait screens.

The jukebox from v0.1 is paused: its code is still in `src/jukebox/` but it is not in the room.

## Change the records

Edit `src/wall/crate.ts`. Each row has a name and up to eight albums, given by artist, title and year. The room finds each album on Spotify and uses its real cover. Before Spotify is connected, covers and track lists come from Apple's public iTunes Search API, so the wall is never blank. Lookups are cached in the browser; clear site data to force a fresh lookup.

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
5. Copy the app's **Client ID**. Either paste it into the turntable panel (Turntable, then the Spotify tab), or put it in `.env.local` as `VITE_SPOTIFY_CLIENT_ID=...`.

**Never put the client secret in this project.** Sign-in uses PKCE, which needs only the Client ID.

If the in-page player cannot start on a device, the turntable switches to remote mode: it controls the Spotify app the guest already has open.

Spotify plays on one device at a time per account, so starting a record here pauses Spotify anywhere else on the same account.

## How the TV works

- `src/tv/channels.ts` lists the channels. Each tape is an Archive identifier plus its runtime.
- `src/tv/schedule.ts` turns the clock into "this tape, this many seconds in". No server is needed.
- **Video playback.** The Archive's metadata API sends CORS headers, but its video downloads do not (checked 11 Dec 2026). WebGL therefore cannot draw the video as a texture. Instead, the video plays in a CSS3D layer that sits behind a transparent "hole" cut in the WebGL TV screen. The static and channel number are still drawn on top in WebGL.
- **Adding a channel.** Add a `Channel` to `CHANNELS`. Only use public-domain items. Do not frame or proxy other sites' players.

## Layout

```
src/
  main.ts                 renderer, camera stations, input, frame loop
  scene/room.ts           room geometry, furniture and the station table
  scene/textures.ts       painted textures: wood grain, shag pile layers, concrete, stone, art glass
  scene/lava-lamp.ts      lava lamps (marching-cubes wax)
  tv/                     channels, schedule (tested), Archive lookup, TV player
  wall/crate.ts           which records hang on the wall
  wall/lookup.ts          finds each record on Spotify (or iTunes for covers before sign-in)
  wall/record-wall.ts     sleeves: on the wall, in your hands, or by the turntable
  wall/turntable.ts       platter, record face, tonearm and start button
  wall/deck.ts            the record ritual: pick, place, needle, start, follow the song
  jukebox/panel.ts        the jukebox glass (paused, not in the room)
  music/                  MusicSource interface, Spotify (PKCE + SDK + remote mode), demo synth
  ui/                     styles and the music connection controls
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

## Known limits

- Spotify playback has not been tested against a live account from this repo yet. The first real sign-in is the next check.
- In demo mode every record plays the generated lounge band; the needle still picks the song.
- Some albums are not in Apple's catalog (for example Doggystyle), so they show a printed stand-in cover until Spotify is connected.
- Friends do not see each other yet. Shared presence and a shared turntable come in Sprint 4.
- The shag rug is drawn as stacked layers (12 on a computer, 6 on a phone). If the room runs slowly, it drops to half; `?pile=0` turns the pile off.
- On a portrait phone, the Room view shows the pit and the record wall. Use the TV and Turntable buttons to see those.
