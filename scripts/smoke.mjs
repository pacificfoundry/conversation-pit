/**
 * Headless smoke test: door, room, TV sync, channel change, record wall,
 * turntable (needle, start, song change) in demo mode, Spotify setup screens,
 * phone layout, and the TV's CSS3D path
 * for video hosts without CORS headers (the Internet Archive's case).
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
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForTimeout(800);
  await steps(page);
  check(`${name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}
const tv = (page) => page.evaluate(() => {
  const t = window.pit.tv; const v = t.video;
  return { t: v.currentTime, ready: v.readyState, paused: v.paused, css3d: !!t.css3d, label: document.getElementById('tv-label').textContent };
});
const shot = (page, n) => page.screenshot({ path: `${OUT}/${n}.png` });

await run('desktop', 'http://127.0.0.1:4173/?tapes=./fixtures/', { width: 1280, height: 800 }, async (page) => {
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
  // Record wall: the curated rows hang straight away; demo mode fills the library row.
  await page.click('[data-go="wall"]'); await page.waitForTimeout(800);
  await shot(page, 'd3_wall');
  const recs = await page.evaluate(() => window.pit.wall.records.map((r) => r?.title ?? null));
  check('wall hangs the 90s hip hop row', recs[0] === 'Ready to Die' && recs[1] === 'Illmatic', recs.slice(0, 8));
  check('library row shows the demo albums', recs[17] === 'Avocado Afternoon', recs.slice(16, 24));
  // Take a library record down, put it on the turntable, drop the needle, press start.
  const pt = await page.evaluate(() => window.pit.sleeveOnScreen(17));
  await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(600);
  check('tapping a sleeve takes it off the wall', await page.isVisible('#sleeve') && (await page.textContent('#sl-title')) === 'Avocado Afternoon', null);
  await page.click('#sl-play'); await page.waitForTimeout(1200);
  check('the record goes on the turntable', await page.evaluate(() => window.pit.station === 'deck' && window.pit.turntable.hasRecord), null);
  await page.click('#deck-arm');
  await page.click('#deck-start'); await page.waitForTimeout(1500);
  const m = await page.evaluate(() => window.pit.music.source.getState());
  check('needle down and start plays the record', m.playing && m.track?.title === 'Avocado Afternoon', m);
  check('tv ducks under music', (await page.evaluate(() => window.pit.tv.video.volume)) === 0.15, null);
  await page.click('#tracks li:nth-child(2) button'); await page.waitForTimeout(1200);
  const m2 = await page.evaluate(() => window.pit.music.source.getState().track?.title);
  check('moving the needle changes the song', m2 === 'Wood Panel Waltz', m2);
  await shot(page, 'd4_turntable');
  await page.click('#deck-arm'); await page.waitForTimeout(500);
  check('lifting the needle pauses', !(await page.evaluate(() => window.pit.music.source.getState().playing)), null);
  await page.click('#src-spotify'); await page.waitForTimeout(300);
  check('spotify setup asks for client id', await page.isVisible('#sp-setup'), null);
  await page.fill('#sp-client', '0123456789abcdef0123456789abcdef'); await page.click('#sp-save');
  check('then offers sign-in', await page.isVisible('#sp-signin'), null);
  await page.click('#src-demo'); await page.waitForTimeout(800);
});

await run('no-cors video host', 'http://127.0.0.1:4173/?tapes=http://127.0.0.1:4174/', { width: 1280, height: 800 }, async (page) => {
  await page.click('#knock'); await page.click('[data-go="tv"]'); await page.waitForTimeout(4000);
  const s = await tv(page);
  check('falls back to CSS3D and plays', s.css3d && s.ready >= 2 && !s.paused, s);
  await shot(page, 'n1_tv_css3d');
});

await run('phone', 'http://127.0.0.1:4173/?tapes=./fixtures/', { width: 390, height: 844 }, async (page) => {
  await page.tap('#knock'); await page.waitForTimeout(1500);
  for (const st of ['room', 'tv', 'wall', 'deck']) { await page.tap(`[data-go="${st}"]`); await page.waitForTimeout(600); await shot(page, `p_${st}`); }
});

await browser.close();
servers.forEach((s) => s.kill());
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('smoke test passed');
