# The Conversation Pit

A 1970s living room in the browser. Knock on the front door, sink into the pit, flip through the Pit TV, pull a record off the wall and put it on the turntable. It is a personal, non-commercial project. Music comes from the owner's Spotify account.

**v0.1 (walking skeleton) includes:**

- **Front door and room.** The door has a Knock button, and a Connect Spotify button for anyone not yet signed in. Glowing pads on the floor mark eleven places to go (Front door, Pit, TV, Records, Turntable, Fireplace, Fireside, Window, Lava lamp, Bar, Cabinet). Tap one and you walk there at eye height, round the pit rather than over it (`src/nav/path.ts`). Drag anywhere to look around. The button row at the bottom is a backup; keys 1 to 9 and 0 work too.
- **Pit TV.** Six clock-synced channels of public-domain film from the Internet Archive: 02 Cartoons (Fleischer Superman, Popeye), 04 Classroom and 07 Tomorrowland (Prelinger), 09 Drive-In (intermission reels), 11 Newsreel (Universal-International stories) and 13 Jukebox (1940s Soundies), with real 1950s commercials in the breaks on the first three. Every guest on a channel sees the same second. Tap the screen or the dial to change channels.
- **Jukebox (paused).** The code stays in `src/jukebox/`, but the jukebox is out of the room. The turntable is the player.
- **Record wall.** Three walnut ledges with brass labels. The first two rows are curated in `src/wall/crates.ts` (90s hip hop, 70s soul); the third fills with your saved Spotify albums. Covers are the real album art, fetched from Spotify's public oEmbed endpoint, so they show before sign-in.
- **Turntable.** Tap a sleeve to take it off the wall, tap it again to read the back, then put it on. The record lands on the platter with grooves sized to each track's length. Drag the needle (or tap a track) to choose where to start, then press Start or the red button. Spotify plays that album from that track, and the needle follows the music inward.
- **Pillows.** Eighteen back cushions and six throw pillows, each worn its own way (a dent where someone leans, one side faded, now and then a stain), lying where physics settles them (`src/scene/pillow-physics.ts`, cannon-es). Tap one to toss it; drag one to carry it and let go to throw it.
- **Bar.** A corner cocktail bar: button-tufted vinyl front, walnut top, brass foot rail, swivel stools, a smoked gold-veined mirror and shelves of bottles under two amber pendants. Seventeen bottles of period spirits, each turned from its own profile (square Tennessee, flat flask, tall gin, squat liqueur) with see-through glass, the spirit inside and a painted label with gold foil (`src/scene/bottles.ts`). The brands are invented lookalikes, not real logos. At the Bar pad, pick one of seven classic drinks and it is made on the counter while the recipe's steps light up: the glass is set down, ice goes in, each bottle in the recipe lifts off its shelf and pours, then the garnish (`src/scene/bar.ts`, recipes in `src/scene/drink.ts`).
- **Drink in hand.** Tap the finished glass (or Take) to pick it up. It sits in your hand at the bottom right of the screen, a silhouette of hand, cuff and corduroy sleeve, and goes wherever you walk. Tap it to take a sip; "Set your drink down" puts it on the nearest free table (bar, coffee table, fireside table or hearth) (`src/scene/hand.ts`).
- **Fireside.** A leather lounge chair in front of the fire with an ottoman, a sheepskin, and a side table with a brass ashtray and a matchbook. Its pad sits you in the chair facing the fire (`src/scene/fireside.ts`).
- **Smoking cabinet.** Walnut, with a brass "21+ ADULTS ONLY" plate. Behind its glass doors: a hookah, tins of shisha, a tobacco jar and pipes on a rack. Tap the glass to open it (`src/scene/cabinet.ts`).
- **Decor.** Shag carpet, a channel-tufted boucle seat, a ledgestone rim, a smoked-glass coffee table, ceiling beams, an arc lamp, a ledgestone fireplace with a sunburst mirror, a lava lamp and plants. See `docs/design.md`.
- **Fire.** The firebox plays `public/media/fire.mp4`: real footage of burning logs, cropped and looped by `scripts/make-fire.sh`, laid in with additive blending so its black drops away. The firelight on the room follows the footage's brightness. If the file cannot play, animated flames stand in.
- **Windows.** The two art-glass windows are real openings: leaded colour round the edge, clear glass in the middle. Outside is a sky dome of the Milky Way (`public/sky/`, made by `scripts/make-sky.py` from ESO's all-sky panorama), a tree line and hills. The sky is turned so the band climbs out of the hills with the bright core low, as on a summer night (`SKY` in `src/scene/outside.ts`). The dome follows the camera, so the stars sit at infinity and the trees shift against the frame. The night moves (`src/scene/sky-life.ts`): clouds drift across the stars and catch the moonlight; the moon shows tonight's real phase and crosses the window over twelve hours; a shooting star now and then (more often while you stand at the window); once in a while an owl flies past.
- **Lava lamp.** The wax is simulated by heat (`src/scene/lava-sim.ts`): it warms over the bulb, rises, cools under the cap and sinks, clinging at each end until warm or cool enough to let go. It is drawn as one surface (marching cubes) so blobs neck, pinch off and merge.
- **Look.** Physically based materials at true scale (walnut, teak, mahogany, cypress board-and-batten in 8 ft lengths with staggered butt joints, Cherokee red concrete, ledgestone, corduroy, boucle, shag), filmic tone mapping, soft shadows, contact shadows under furniture and along the foot of each wall (`src/scene/contact.ts`), and bounce light from an environment map of the room itself. Phones get half-size textures, fewer shadows and plainer shaders, and the room drops its resolution if a device runs slowly. `?q=lo` or `?q=hi` forces a level.

To change the albums on the wall, edit `src/wall/crates.ts`: a row label and up to 8 albums (title, artist, year, and the Spotify album id if you have it; without an id, the album is looked up after sign-in).
- **Phone and desktop.** Touch works, and the layout handles portrait screens.

## Run it

```sh
npm ci
npm run dev          # http://127.0.0.1:5173/
```

Use `127.0.0.1`, not `localhost`. Spotify only accepts loopback IP addresses for local sign-in.

## Connect Spotify

1. Open the app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard).
2. Under **Redirect URIs**, add `http://127.0.0.1:5173/` and the live address, `https://conversation-pit.vercel.app/`. They must match exactly, trailing slash included.
3. Under **APIs used**, enable both **Web API** and **Web Playback SDK**.
4. Under **User Management**, add each guest's Spotify email. Development mode allows at most five users, and each one needs Premium.
5. Copy the app's **Client ID** into `src/music/client-id.ts` (`ROOM_CLIENT_ID`). That is the room's own ID, used by everyone. A build can override it with `VITE_SPOTIFY_CLIENT_ID=...` in `.env.local`, and anyone can paste a different one on their own device (Turntable, Sound, Spotify tab, "Use a different Client ID"). Changing the ID signs that device out, since a sign-in belongs to one app.

**Never put the client secret in this project.** Sign-in uses PKCE, which needs only the Client ID. The Client ID itself is public: it is part of every sign-in link.

Sign-in starts at the front door (**Connect Spotify first**), so the trip to Spotify's page never takes anyone out of the room: they come back in at the turntable without knocking again, and the sound comes on with their first tap. After that the device stays signed in (the refresh token is kept in the browser), so the next visit is just a knock. Each web address keeps its own sign-in, so a preview link needs its own.

If the in-page player cannot start on a device, the turntable switches to remote mode: it controls the Spotify app the guest already has open.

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
  vinyl.ts                the record ritual: pick, flip, put on, needle, start, follow
  scene/decor.ts          fireplace, arc lamp, hi-fi, plants
  scene/pillows.ts        the loose cushions: worn meshes on physics bodies
  scene/pillow-physics.ts the pit as physics, tossing and carrying (tested)
  scene/bar.ts            the corner bar: shelves, making a drink, pouring
  scene/bottles.ts        bottle shapes and painted labels (tested)
  scene/drink.ts          recipes, glasses, the drink's level and sips (tested)
  scene/hand.ts           the drink in your hand, drawn over the room
  scene/fireside.ts       the leather chair by the fire
  scene/sky-life.ts       clouds, moon phase (tested), shooting stars, the owl
  scene/contact.ts        soft contact shadows
  scene/cabinet.ts        the smoking cabinet
  scene/materials.ts      texture sets, true-scale PBR surfaces, quality levels
  scene/upholstery.ts     pillows, seat cushions, tufted seat back, piping (tested)
  scene/woods.ts          the four woods and their finishes
  scene/tween.ts          small pose tweens
  wall/crates.ts          the albums on the wall (edit this)
  wall/catalog.ts         cover art from Spotify oEmbed, cached
  wall/record-wall.ts     ledges, plaques and sleeves
  turntable/              turntable model, groove maths (tested), sleeve and label textures
  jukebox/panel.ts        paused
  music/                  MusicSource interface, Spotify (PKCE + SDK + remote mode), demo synth;
                          client-id.ts holds the room's own Spotify Client ID
  ui/                     styles and the Sound controls
scripts/                  smoke test, local test server, test-tape generator, texture baker
public/tex/               baked textures (scripts/make-textures.py; numpy + Pillow)
docs/plan.md              plan, storyboard and board links
```

## Tests

```sh
npm test                                   # schedule, groove, upholstery, pillow, moon, bottle and drink unit tests
npm run build                              # typecheck + production build
scripts/make-fixtures.sh .smoke/site/fixtures   # needs ffmpeg
npm run smoke                              # headless Chrome: desktop, phone, no-CORS video host
```

The smoke test uses generated test-pattern "tapes", so it runs without reaching the Archive or Spotify. Headless Chrome renders in software, so the walk-throughs use the phone texture set; one last run loads the full desktop set and checks it renders without errors.

To retune a surface, edit `scripts/make-textures.py` and run `python3 scripts/make-textures.py public/tex [name ...]`.

## Known limits

- Spotify playback has not been tested against a live account from this repo yet. The first real sign-in is the next check.
- Five albums on the wall have no Spotify id yet (they did not show in one market's search). They are looked up by title after sign-in; until then they show a generated sleeve.
- Friends do not see each other yet. Shared presence comes in Sprint 4.
- On a portrait phone, use the TV button to see the TV; the Room view faces the records and the fire.

## Credits

- Milky Way panorama: ESO/S. Brunier, [eso0932a](https://www.eso.org/public/images/eso0932a/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Resized for the sky dome.
- Fire footage: "Close-up shot of a wood burning" by Jonathan on [Pexels](https://www.pexels.com/video/close-up-shot-of-a-wood-burning-6937884/), under the Pexels License. Cropped, recoloured at the black point and looped.
- The raw files are kept on the `assets/raw` branch, which is never merged.
