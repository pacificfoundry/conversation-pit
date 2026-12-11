# Plan

These artifacts are private to the owner's Claude account:

- [Plan, storyboard and pressure test](https://claude.ai/artifact/AQ6axoZkPVvuoLo3PR5be3)
- [3D greybox](https://claude.ai/artifact/8AEat9C2hwYz3Ztv5o6pAS): the room this code was ported from
- [Scrum board](https://claude.ai/artifact/344iedA5TSLA7Qzx7qYPCf)

## Sprints

| Sprint | Goal | Status |
|---|---|---|
| 0 | Spikes and decisions: Spotify limits, Spelunkr framing, Archive sources | Done (11 Dec 2026) |
| 1 | Walking skeleton (v0.1): door, room, Pit TV, jukebox, Spotify sign-in, demo mode | This branch |
| 2 | Feel: art pass, lighting, sound of the room, TV and jukebox polish | Next |
| 3 | Vinyl wall: pick up a sleeve, place it on the turntable, needle position picks the track | |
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
