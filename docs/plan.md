# Plan

These artifacts are private to the owner's Claude account:

- [Plan, storyboard and pressure test](https://claude.ai/artifact/AQ6axoZkPVvuoLo3PR5be3)
- [3D greybox](https://claude.ai/artifact/8AEat9C2hwYz3Ztv5o6pAS): the room this code was ported from
- [Scrum board](https://claude.ai/artifact/344iedA5TSLA7Qzx7qYPCf)

## Sprints

| Sprint | Goal | Status |
|---|---|---|
| 0 | Spikes and decisions: Spotify limits, Spelunkr framing, Archive sources | Done (11 Dec 2026) |
| 1 | Walking skeleton (v0.1): door, room, Pit TV, jukebox, Spotify sign-in, demo mode | Done |
| 3 | Vinyl wall: curated rows with real covers, pick up a sleeve, place it on the turntable, needle position picks the track. Jukebox paused. | Built 11 Dec 2026, on `sprint-3/vinyl-wall` |
| 2 | Feel: first interior pass done with Sprint 3 (pit cushions and pillows, arc lamp, lava lamps, window, plants, sunburst mirror). Still to do: sound of the room, textures, TV polish | Next |
| 4 | Friends: invite link, presence, shared jukebox and TV (Supabase Realtime) | |

## Facts this build relies on

| Fact | Checked |
|---|---|
| Spotify development mode: one Client ID, at most five users, Premium required | Spotify blog, 6 Feb 2026 |
| Apps created after Nov 2024 get no audio features or analysis, so the visualizer is choreographed | Spotify, 27 Nov 2024 |
| `GET /me/playlists`, `GET /me/albums` and the player endpoints are still available | Feb 2026 migration guide |
| Web Playback SDK lists mobile browsers as supported; iOS needs a tap first | SDK docs |
| spelunkr.tv sends `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'`, so it cannot be framed | 11 Dec 2026 |
| archive.org metadata API sends `Access-Control-Allow-Origin: *`; video downloads do not | 11 Dec 2026 |
| i.scdn.co (Spotify cover art) sends `Access-Control-Allow-Origin: *` | 11 Dec 2026 |
| itunes.apple.com Search API and mzstatic.com cover images send `Access-Control-Allow-Origin: *` | 11 Dec 2026 |

## Interior references

Sunken conversation pits ran from the 1950s into the 1970s. The best known is the Miller House in Columbus, Indiana (Eero Saarinen, interior by Alexander Girard, 1957): a sunken square lined with built-in cushions and many throw pillows. Bruce Goff's pits were hexagonal and octagonal, some carpeted in shag. 1970s rooms leaned on shag carpet, macrame plant hangers, lava lamps on side tables, and earth tones: orange, harvest gold, avocado and brown. Refresh 2 adds two more threads. Mixed-age technology: a 70s household often kept a 1950s TV, a piece of furniture with a wood cabinet, a rounded-corner tube, knobs beside the screen and rabbit ears ([Click Americana](https://clickamericana.com/eras/1950s/vintage-television-sets-from-the-1950s), [MeTV](https://metv.com/stories/remember-when-televisions-were-furniture)). Frank Lloyd Wright: the hearth as the centre of the house, horizontal lines, natural wood and stone, built-ins, coloured concrete floors and art glass ([History Colorado on Usonian houses](https://historycolorado.org/usonian), [homes.com on Prairie style](https://www.homes.com/learn/what-is-a-prairie-style-home)). Sources for the pit: [Wikipedia](https://en.wikipedia.org/wiki/Conversation_pit), [Vitra](https://www.vitra.com/en-ch/magazine/details/a-pit-for-conversation), [Mental Floss](https://www.mentalfloss.com/culture/design/sunken-living-room-history), [Angi](https://angi.com/articles/70s-decor.htm).
