/**
 * Headless smoke test: door, room, TV sync, channel change, demo jukebox,
 * Spotify setup screens, record wall, phone layout, and the TV's CSS3D path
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
  await page.click('[data-go="jukebox"]'); await page.waitForTimeout(500);
  await page.click('#playlists button'); await page.waitForTimeout(1500);
  const m = await page.evaluate(() => window.pit.music.source.getState());
  check('demo music plays', m.playing && !!m.track, m);
  check('tv ducks under music', (await page.evaluate(() => window.pit.tv.video.volume)) === 0.15, null);
  await shot(page, 'd3_jukebox');
  await page.click('#src-spotify'); await page.waitForTimeout(300);
  check('spotify setup asks for client id', await page.isVisible('#sp-setup'), null);
  await page.fill('#sp-client', '0123456789abcdef0123456789abcdef'); await page.click('#sp-save');
  check('then offers sign-in', await page.isVisible('#sp-signin'), null);
  await page.click('#src-demo'); await page.waitForTimeout(800);
  await page.click('[data-go="wall"]'); await page.waitForTimeout(800);
  const pt = await page.evaluate(() => window.pit.sleeveOnScreen(1)).catch(() => ({ x: 0, y: 0 }));
  await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(1500);
  const w = await page.evaluate(() => window.pit.music.source.getState().track?.title);
  check('tapping a sleeve plays that album', w === 'Avocado Afternoon', w);
  check('wall shows the demo albums', (await page.evaluate(() => window.pit.wall.albums.length)) === 3, null);
  await shot(page, 'd4_wall');
});

await run('no-cors video host', 'http://127.0.0.1:4173/?tapes=http://127.0.0.1:4174/', { width: 1280, height: 800 }, async (page) => {
  await page.click('#knock'); await page.click('[data-go="tv"]'); await page.waitForTimeout(4000);
  const s = await tv(page);
  check('falls back to CSS3D and plays', s.css3d && s.ready >= 2 && !s.paused, s);
  await shot(page, 'n1_tv_css3d');
});

await run('phone', 'http://127.0.0.1:4173/?tapes=./fixtures/', { width: 390, height: 844 }, async (page) => {
  await page.tap('#knock'); await page.waitForTimeout(1500);
  for (const st of ['room', 'tv', 'jukebox', 'wall']) { await page.tap(`[data-go="${st}"]`); await page.waitForTimeout(600); await shot(page, `p_${st}`); }
});

await browser.close();
servers.forEach((s) => s.kill());
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log('smoke test passed');
