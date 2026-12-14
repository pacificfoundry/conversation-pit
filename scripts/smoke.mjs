/**
 * Headless smoke test: door, room, TV sync and channel change; the record
 * wall (pull a sleeve, flip it, put it on, start, drag the needle, track list,
 * stop, swap records); Spotify setup screens; phone layout; and the TV's CSS3D
 * path for video hosts without CORS headers (the Internet Archive's case).
 *
 *   npm run build && scripts/make-fixtures.sh .smoke/site/fixtures && npm run smoke
 *
 * Needs Chrome (CHROME=/path/to/chrome) and playwright-core. Screenshots go to .smoke/shots.
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const OUT = '.smoke/shots';
const SITE = '.smoke/site';
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync('dist', SITE, { recursive: true });
if (!fs.existsSync(`${SITE}/fixtures/Exercise1949.mp4`)) throw new Error('Run scripts/make-fixtures.sh .smoke/site/fixtures first');

function serve(dir, port, cors) {
  const p = spawn('node', ['scripts/serve.mjs', dir, String(port), ...(cors ? ['cors'] : [])]);
  return new Promise((resolve, reject) => {
    p.stdout.once('data', () => resolve(p));
    p.stderr.on('data', (d) => reject(new Error(`port ${port}: ${d}`)));
    p.once('exit', (code) => reject(new Error(`server on ${port} exited (${code}); is the port in use?`)));
  });
}
const servers = [
  await serve(SITE, 4173, true),
  await serve(`${SITE}/fixtures`, 4174, false), // no CORS header, like archive.org downloads
];
// Make sure we are testing this build, not something else on the port.
const served = await (await fetch('http://127.0.0.1:4173/index.html')).text();
if (served !== fs.readFileSync('dist/index.html', 'utf8')) throw new Error('Port 4173 is not serving the current dist/ build');

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--no-proxy-server'],
});
const failures = [];
const check = (name, ok, detail) => { if (!ok) failures.push(`${name}: ${JSON.stringify(detail)}`); console.log(ok ? 'ok  ' : 'FAIL', name); };

async function run(name, url, viewport, steps) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { timeout: 60000 });
  await page.waitForSelector('#knock:not([disabled])', { timeout: 60000 });
  await page.waitForTimeout(300);
  await steps(page);
  check(`${name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}
const tv = (page) => page.evaluate(() => {
  const t = window.pit.tv; const v = t.video;
  return { t: v.currentTime, ready: v.readyState, paused: v.paused, css3d: !!t.css3d, label: document.getElementById('tv-label').textContent };
});
const shot = (page, n) => page.screenshot({ path: `${OUT}/${n}.png` });

const deck = (page) => page.evaluate(() => {
  const t = window.pit.turntable, m = window.pit.music.source?.getState();
  return { record: t.record?.title, state: t.state, track: t.track, spin: t.platter.rotation.y, playing: !!m?.playing, song: m?.track?.title, station: window.pit.station };
});
const tapSleeve = async (page, i) => {
  const pt = await page.evaluate((n) => window.pit.sleeveOnScreen(n), i);
  await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(400);
};

// Software rendering here is slow, so the walk-throughs use the phone texture set (q=lo);
// the full desktop look gets its own run at the end.
await run('desktop', 'http://127.0.0.1:4173/?tapes=./fixtures/&q=lo', { width: 1280, height: 800 }, async (page) => {
  await shot(page, 'd0_door');
  await page.click('#knock');
  await page.waitForTimeout(2500);
  await shot(page, 'd1_room');
  const a = await tv(page);
  check('tv plays after knock', a.ready >= 2 && !a.paused, a);
  await page.click('[data-go="tv"]'); await page.waitForTimeout(500);
  await shot(page, 'd2_tv');
  const before = await page.textContent('#tv-ch');
  await page.mouse.click(640, 420); await page.waitForTimeout(1500);
  check('tapping the screen changes channel', (await page.textContent('#tv-ch')) !== before, before);
  await page.click('#tv-voldown'); await page.click('#tv-voldown');
  check('volume down lowers the TV', (await page.textContent('#tv-vol')) === 'Volume 8 of 10' && Math.abs((await page.evaluate(() => window.pit.tv.video.volume)) - 0.8) < 0.01, await page.textContent('#tv-vol'));
  await page.click('#tv-mute');
  check('mute silences the TV', await page.evaluate(() => window.pit.tv.video.muted), null);
  await page.click('#tv-mute'); await page.click('#tv-volup'); await page.click('#tv-volup');
  await page.click('#tv-power'); await page.waitForTimeout(300);
  check('turn off darkens the set', (await page.evaluate(() => !window.pit.tv.on && window.pit.tv.video.muted)) && (await page.textContent('#tv-vol')) === 'The set is off', null);
  await page.click('#tv-power'); await page.waitForTimeout(3500); // the seek back to the schedule decodes on a busy CPU here
  const on = await tv(page);
  check('turn on resumes the channel', on.ready >= 2 && !on.paused, on);

  // The record wall: two curated rows from crates.ts; "Your Records" fills after Spotify sign-in.
  await page.click('[data-go="wall"]'); await page.waitForTimeout(800);
  await shot(page, 'd3_wall');
  const rows = await page.evaluate(() => window.pit.wall.slots.map((s) => (s.sleeve.visible ? s.record?.title ?? '?' : null)));
  check('wall shows the 16 crate records', rows.slice(0, 16).every(Boolean) && rows.slice(16).every((r) => r === null), rows);
  check('row 1 starts with Ready to Die', rows[0] === 'Ready to Die', rows[0]);

  // Pull a record off the wall, flip it, flip it back.
  await tapSleeve(page, 0);
  await page.waitForTimeout(800);
  check('tapping a sleeve takes it off the wall', await page.isVisible('#card') && (await page.textContent('#card-title')) === 'Ready to Die', await page.textContent('#card-title'));
  await shot(page, 'd4_in_hand');
  await page.mouse.click(400, 400); await page.waitForTimeout(700);
  await shot(page, 'd5_back_cover');
  await page.mouse.click(400, 400); await page.waitForTimeout(700);

  // Put it on the turntable.
  await page.click('#put-on'); await page.waitForTimeout(1800);
  let d = await deck(page);
  check('record goes on the turntable', d.record === 'Ready to Die' && d.state === 'loaded' && d.station === 'turntable', d);
  check('sleeve stands on the credenza', await page.evaluate(() => window.pit.wall.slots[0].sleeve.parent?.type === 'Scene'), null);
  check('deck lists the tracks', (await page.locator('#tracks li').count()) === 8, await page.locator('#tracks li').count());
  await shot(page, 'd6_turntable');

  // Start (demo music), then move the needle by dragging across the record.
  await page.click('#start'); await page.waitForTimeout(1200);
  d = await deck(page);
  const spin0 = d.spin;
  check('start plays the record', d.state === 'playing' && d.playing, d);
  check('tv ducks under music', (await page.evaluate(() => window.pit.tv.video.volume)) === 0.15, null);
  await page.waitForTimeout(2500); // software rendering draws a frame every ~1.7 s
  check('platter spins', (await deck(page)).spin < spin0 - 0.5, { spin0, now: (await deck(page)).spin });
  const from = await page.evaluate(() => window.pit.grooveOnScreen(0.14));
  const to = await page.evaluate(() => window.pit.grooveOnScreen(0.09));
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(1000);
  d = await deck(page);
  check('dragging the needle inward cues a later track', d.track >= 3 && d.playing, d);
  await shot(page, 'd7_playing');
  await page.click('#tracks li:nth-child(2) button'); await page.waitForTimeout(800);
  d = await deck(page);
  check('track list cues track 2', d.track === 1 && d.song === 'Avocado Afternoon', d);
  check('sleeve stands on the easel', await page.isVisible('#shelve'), null);
  await page.click('#shelve'); await page.waitForTimeout(1200);
  d = await deck(page);
  const shelved = await page.evaluate(() => window.pit.wall.slots[0].sleeve.parent === window.pit.wall.group);
  check('sleeve goes back on the shelf while the record plays', shelved && d.state === 'playing' && d.playing && !(await page.isVisible('#shelve')), { shelved, d });
  await shot(page, 'd8_shelved');
  const sb = await page.evaluate(() => window.pit.startOnScreen());
  await page.mouse.click(sb.x, sb.y); await page.waitForTimeout(800);
  d = await deck(page);
  check('the start button on the turntable stops it', d.state === 'loaded' && !d.playing, d);

  // Sound settings live on the turntable panel.
  await page.click('details#source summary'); await page.waitForTimeout(200);
  await page.click('#src-spotify'); await page.waitForTimeout(300);
  check('spotify setup asks for client id', await page.isVisible('#sp-setup'), null);
  await page.fill('#sp-client', '0123456789abcdef0123456789abcdef'); await page.click('#sp-save');
  check('then offers sign-in', await page.isVisible('#sp-signin'), null);
  await page.click('#src-demo'); await page.waitForTimeout(800);

  // Swap records: the first sleeve goes home.
  await page.click('[data-go="wall"]'); await page.waitForTimeout(800);
  await tapSleeve(page, 9); await page.waitForTimeout(800);
  await page.click('#put-on'); await page.waitForTimeout(1800);
  d = await deck(page);
  const home = await page.evaluate(() => window.pit.wall.slots[0].sleeve.parent === window.pit.wall.group);
  check('swapping records puts the first sleeve back', d.record === 'Superfly' && home, { d, home });
  // Floor pads: from the front door, tap the fireplace pad and arrive there.
  await page.click('[data-go="room"]'); await page.waitForTimeout(2500);
  const pad = await page.evaluate(() => window.pit.padOnScreen('fire'));
  await page.mouse.click(pad.x, pad.y); await page.waitForTimeout(2500);
  check('tapping a floor pad walks there', await page.evaluate(() => window.pit.station) === 'fire', pad);
  await shot(page, 'd8_fire');
  await page.click('[data-go="window"]'); await page.waitForTimeout(3000);
  await shot(page, 'd9_window');
  const sky = await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('/sky/milkyway_lo.jpg')));
  check('the night sky loads for the window', sky, null);
  await page.click('[data-go="lava"]'); await page.waitForTimeout(3000);
  await shot(page, 'd10_lava');
  check('lava lamp pad', await page.evaluate(() => window.pit.station) === 'lava', null);
  // Drag to look: the view turns and the station stays.
  const here = await page.evaluate(() => window.pit.station);
  await page.mouse.move(640, 400); await page.mouse.down(); await page.mouse.move(760, 380, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(400);
  check('dragging looks around without moving', await page.evaluate(() => window.pit.station) === here, null);
});

await run('no-cors video host', 'http://127.0.0.1:4173/?tapes=http://127.0.0.1:4174/&q=lo', { width: 1280, height: 800 }, async (page) => {
  await page.click('#knock'); await page.click('[data-go="tv"]'); await page.waitForTimeout(4000);
  const s = await tv(page);
  check('falls back to CSS3D and plays', s.css3d && s.ready >= 2 && !s.paused, s);
  await shot(page, 'n1_tv_css3d');
});

await run('phone', 'http://127.0.0.1:4173/?tapes=./fixtures/', { width: 390, height: 844 }, async (page) => {
  await page.tap('#knock'); await page.waitForTimeout(1500);
  for (const st of ['room', 'pit', 'tv', 'wall']) { await page.tap(`[data-go="${st}"]`); await page.waitForTimeout(600); await shot(page, `p_${st}`); }
  const pt = await page.evaluate(() => window.pit.sleeveOnScreen(3));
  await page.touchscreen.tap(pt.x, pt.y); await page.waitForTimeout(1200);
  check('phone: record in hand', await page.isVisible('#card'), null);
  await shot(page, 'p_in_hand');
  await page.tap('#put-on'); await page.waitForTimeout(1800);
  await page.tap('#start'); await page.waitForTimeout(1000);
  const d = await deck(page);
  check('phone: record plays', d.state === 'playing' && d.record === 'Enter the Wu-Tang (36 Chambers)', d);
  await shot(page, 'p_turntable');
});

await run('desktop, full quality', 'http://127.0.0.1:4173/?tapes=./fixtures/&q=hi', { width: 1280, height: 800 }, async (page) => {
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/tex/')).length);
  check('full quality: texture sets load', loaded >= 25, loaded);
  // Clicked from the page: software rendering is too slow for the "stable element" wait.
  await page.evaluate(() => document.getElementById('knock').click());
  await page.waitForTimeout(6000);
  await shot(page, 'h1_room_full');
  const sky = await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('/sky/milkyway_hi.jpg')));
  check('full quality: the night sky loads', sky, null);
  await page.evaluate(() => window.pit.lookFrom([-0.6, 0.1, 0.9], [-2.2, -0.3, -1.6], true));
  await page.waitForTimeout(6000);
  await shot(page, 'h2_seat_full');
});

await browser.close();
servers.forEach((s) => s.kill());
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('smoke test passed');
