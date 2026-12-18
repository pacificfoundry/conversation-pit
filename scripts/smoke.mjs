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
  // With the room's own Client ID built in, pasting another is one link away.
  const builtIn = await page.isVisible('#sp-change');
  if (builtIn) await page.click('#sp-change');
  check('spotify setup asks for client id', await page.isVisible('#sp-setup'), { builtIn });
  await page.fill('#sp-client', '0123456789abcdef0123456789abcdef'); await page.click('#sp-save'); await page.waitForTimeout(300);
  check('then offers sign-in', await page.isVisible('#sp-signin') && (await page.textContent('#sp-which')).includes('cdef'), null);
  if (builtIn) {
    await page.click('#sp-change'); await page.click('#sp-reset'); await page.waitForTimeout(300);
    check("back to the room's own client id", (await page.textContent('#sp-which')).includes("room's"), null);
  }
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
  // Pillows: they lie still in the pit; a tap tosses one, a drag carries one.
  const poses = () => page.evaluate(() => window.pit.pillows.meshes.map((_, i) => window.pit.pillows.pose(i)));
  const rest = await poses();
  check('pillows rest inside the pit', rest.length === 20 && rest.every((p) => Math.hypot(p.x, p.z) < 3 && p.y > -0.7 && p.y < 0.5), rest.length);
  await page.click('[data-go="pit"]'); await page.waitForTimeout(2500);
  const onScreen = await page.evaluate(() => window.pit.pillows.meshes.map((_, i) => ({ i, ...window.pit.pillowOnScreen(i), x3: window.pit.pillows.pose(i).x })));
  const target = onScreen.find((p) => p.x3 < -1.8 && p.x > 200 && p.x < 1080 && p.y > 150 && p.y < 650);
  const moved = (a, b) => a.some((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y, p.z - b[i].z) > 0.03);
  const before2 = await poses();
  await page.mouse.click(target.x, target.y); await page.waitForTimeout(4000);
  check('tapping a pillow tosses it', moved(await poses(), before2), target);
  await page.waitForTimeout(3000);
  // A resting pillow (not the one just tossed: software rendering is slow, so it may
  // still be in the air) whose middle, on screen, is not hidden behind anything else.
  const t2 = await page.evaluate((tossed) => window.pit.pillows.meshes.map((_, i) => ({ i, ...window.pit.pillowOnScreen(i) }))
    .find((p) => p.i !== tossed && window.pit.pillows.pose(p.i).still && p.x > 200 && p.x < 1080 && p.y > 150 && p.y < 650
      && document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS' && window.pit.pickAt(p.x, p.y)?.pillow === p.i), target.i);
  const before3 = await poses();
  await page.mouse.move(t2.x, t2.y); await page.mouse.down(); await page.mouse.move(t2.x + 90, t2.y - 60, { steps: 5 });
  await page.waitForTimeout(3500);
  const held = await page.evaluate(() => window.pit.pillows.held);
  await page.mouse.up(); await page.waitForTimeout(3000);
  const after3 = await poses();
  check('dragging a pillow carries it', held === t2.i && moved([after3[t2.i]], [before3[t2.i]]) && await page.evaluate(() => window.pit.station) === 'pit', { t2, held });
  // The bar: its pad, the drinks menu, a drink made start to finish.
  await page.click('[data-go="bar"]'); await page.waitForTimeout(3000);
  check('bar pad and drinks menu', await page.evaluate(() => window.pit.station) === 'bar' && await page.isVisible('#barpanel') && (await page.locator('#bar-drinks button').count()) === 7, null);
  await page.click('#bar-drinks button >> nth=0'); await page.waitForTimeout(2500);
  const bar = await page.evaluate(() => window.pit.bar.state());
  check('making a drink pours it and shows the recipe', bar.drinks[0] === 'Old Fashioned' && bar.making === null && (await page.locator('#bar-steps li.done').count()) === 4, bar);
  await shot(page, 'd11_bar');
  // Carry the drink: take it, walk with it, sip it, set it down.
  await page.click('#bar-take'); await page.waitForTimeout(2500);
  const inHand = await page.evaluate(() => ({ held: window.pit.hand.held?.recipe.name ?? null, down: !document.getElementById('drink-down').hidden, left: window.pit.spots.filter((sp) => sp.drink).length }));
  check('Take puts the drink in your hand', inHand.held === 'Old Fashioned' && inHand.down && inHand.left === 0, inHand);
  await page.click('[data-go="pit"]'); await page.waitForTimeout(3000);
  const carried = await page.evaluate(() => ({ held: window.pit.hand.held?.recipe.name ?? null, at: window.pit.handOnScreen(), station: window.pit.station }));
  check('the drink stays in your hand as you walk', carried.held === 'Old Fashioned' && carried.station === 'pit' && carried.at.x > 640 && carried.at.x < 1280 && carried.at.y > 400 && carried.at.y < 800, carried);
  await shot(page, 'd11b_drink_in_hand');
  await page.mouse.click(carried.at.x, carried.at.y); await page.waitForTimeout(2500);
  const sipped = await page.evaluate(() => window.pit.hand.held?.remaining ?? null);
  check('tapping the glass in your hand takes a sip', sipped !== null && sipped < 1, sipped);
  await page.click('#drink-down'); await page.waitForTimeout(2500);
  const put = await page.evaluate(() => ({ held: !!window.pit.hand.held, on: window.pit.spots.filter((sp) => sp.drink).map((sp) => sp.label) }));
  check('set your drink down puts it on the nearest table', !put.held && put.on.length === 1 && !put.on[0].startsWith('bar'), put);
  // Pick it back up in the pit, carry it to the turntable and set it on the credenza.
  const onTable = await page.evaluate(() => { const sp = window.pit.spots.find((x) => x.drink); return window.pit.pointOnScreen(sp.pos.x, sp.pos.y + 0.05, sp.pos.z); });
  await page.mouse.click(onTable.x, onTable.y); await page.waitForTimeout(2500);
  check('tapping a set-down drink in the pit picks it up', await page.evaluate(() => !!window.pit.hand.held && window.pit.spots.every((x) => !x.drink)), onTable);
  await page.click('[data-go="turntable"]'); await page.waitForTimeout(3500);
  await page.click('#drink-down'); await page.waitForTimeout(2500);
  const byDeck = await page.evaluate(() => window.pit.spots.filter((x) => x.drink).map((x) => ({ label: x.label, ...window.pit.screenOf(x.pos) })));
  check('at the turntable the drink goes on the credenza, in view', byDeck.length === 1 && byDeck[0].label.startsWith('the credenza') && !byDeck[0].behind && byDeck[0].x > 0 && byDeck[0].x < 1280 && byDeck[0].y > 0 && byDeck[0].y < 800, byDeck);
  await shot(page, 'd11e_drink_by_turntable');
  const deckGlass = await page.evaluate(() => { const sp = window.pit.spots.find((x) => x.drink); return window.pit.pointOnScreen(sp.pos.x, sp.pos.y + 0.05, sp.pos.z); });
  await page.mouse.click(deckGlass.x, deckGlass.y); await page.waitForTimeout(2500);
  check('tapping the drink on the credenza picks it back up', await page.evaluate(() => !!window.pit.hand.held), deckGlass);
  // Nothing within reach at the TV: the drink stays in hand rather than landing across the room.
  await page.click('[data-go="tv"]'); await page.waitForTimeout(3500);
  await page.click('#drink-down'); await page.waitForTimeout(1500);
  check('no table in reach: the drink stays in your hand', await page.evaluate(() => !!window.pit.hand.held && window.pit.spots.every((x) => !x.drink) && document.getElementById('hint').textContent.startsWith('Nothing within reach')), null);
  // The fireside seat, from its floor pad.
  // From the first place where its pad is in view.
  let seat = null;
  for (const from of ['room', 'lava', 'window', 'bar']) {
    await page.click(`[data-go="${from}"]`); await page.waitForTimeout(3000);
    const p = await page.evaluate(() => window.pit.padOnScreen('fireside'));
    if (p && !p.behind && p.x > 60 && p.x < 1220 && p.y > 80 && p.y < 700) { seat = { from, ...p }; break; }
  }
  if (seat) { await page.mouse.click(seat.x, seat.y); await page.waitForTimeout(3000); }
  check('the fireside chair has its own pad', await page.evaluate(() => window.pit.station) === 'fireside', seat);
  // Seated: the ottoman in front, the side table (and the drink set on it) at your right hand, all in view.
  await page.waitForTimeout(3000);
  await page.click('#drink-down'); await page.waitForTimeout(2500);
  const sat = await page.evaluate(() => {
    const sp = window.pit.spots.find((x) => x.drink);
    return { label: sp?.label, drink: sp ? window.pit.screenOf(sp.pos) : null, fire: window.pit.pointOnScreen(7.55, 0.74, 0.6) };
  });
  check('in the chair: drink set on the side table at your right, the fire ahead', !!sat && sat.label === 'the side table' && !sat.drink.behind && sat.drink.x > 760 && sat.drink.x < 1280 && sat.drink.y < 800 && sat.fire.x > 200 && sat.fire.x < 900, sat);
  await shot(page, 'd11c_fireside');
  // The window: something comes by within seconds of sitting down, unprompted.
  await page.click('[data-go="window"]'); await page.waitForTimeout(3000);
  await page.waitForFunction(() => window.pit.sky.lastEvent !== null, null, { timeout: 60000 }).catch(() => {});
  check('at the window the sky puts on a show unprompted', await page.evaluate(() => window.pit.sky.lastEvent) !== null, await page.evaluate(() => window.pit.sky.lastEvent));
  await page.evaluate(() => { window.pit.sky.crowsNow(0.5); window.pit.sky.planeNow(0.5); });
  await page.waitForTimeout(1500);
  check('crows and a plane can cross the window', await page.evaluate(() => window.pit.sky.crows >= 1 && window.pit.sky.planes >= 1), null);
  // Moon at tonight's phase, shooting stars and the owl come by.
  const life = await page.evaluate(() => {
    window.pit.sky.shootNow(0.5, true); window.pit.sky.owlNow(0.5);
    // Each visit has its own phase (the visit count is kept in localStorage).
    const age = window.pit.moonPhase.age;
    return { moon: window.pit.sky.moon, phase: window.pit.moonPhase.name, expect: (1 - Math.cos(2 * Math.PI * age / 29.530588853)) / 2, stars: window.pit.sky.stars, owls: window.pit.sky.owls, hint: document.getElementById('hint').textContent };
  });
  await page.waitForTimeout(2500);
  check('the window sky: this visit\'s moon, a shooting star, an owl', Math.abs(life.moon.lit - life.expect) < 0.01 && life.stars >= 1 && life.owls >= 1, life);
  await shot(page, 'd11d_window_life');
  // The cabinet: tap the glass and the doors open.
  await page.click('[data-go="cabinet"]'); await page.waitForTimeout(3000);
  const door = await page.evaluate(() => window.pit.cabinetOnScreen());
  await page.mouse.click(door.x, door.y); await page.waitForTimeout(2500);
  check('tapping the cabinet glass opens it', await page.evaluate(() => window.pit.cabinet.open), door);
  await shot(page, 'd12_cabinet');
  // The cigar, step by step from the panel: open the humidor, take one, cut it, light it.
  const hintNow = () => page.evaluate(() => document.getElementById('hint').textContent);
  const nextStep = async () => {
    await page.click('#smoke-next');
    await page.waitForFunction(() => !window.pit.smoking.busy, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(1200);
  };
  check('at the cabinet the cigar panel starts with the humidor', await page.isVisible('#smokepanel') && (await page.textContent('#smoke-next')) === 'Open the humidor', await page.textContent('#smoke-next').catch(() => null));
  await nextStep();
  check('Open the humidor: the lid comes up', await page.evaluate(() => window.pit.smoking.lidOpen), await hintNow());
  await nextStep();
  const onTray = await page.evaluate(() => ({ phase: window.pit.smoking.phase, out: window.pit.cabinet.props.humidor.cigars.filter((c) => !c.group.visible).length }));
  check('Take a cigar: one comes out of the box onto the tray', onTray.phase === 'tray' && onTray.out === 1, onTray);
  await nextStep();
  check('Cut it: the cutter takes the cap off', await page.evaluate(() => window.pit.smoking.state.cut && !window.pit.smoking.state.lit), await hintNow());
  await nextStep();
  await page.waitForFunction(() => window.pit.smoking.phase === 'held', null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const lit = await page.evaluate(() => ({ phase: window.pit.smoking.phase, lit: window.pit.smoking.state.lit, flame: window.pit.cabinet.props.lighter.flame.visible, lid: window.pit.cabinet.props.lighter.lid.rotation.x, at: window.pit.smoking.onScreen(), down: !document.getElementById('cigar-down').hidden, hint: document.getElementById('hint').textContent }));
  check('Light it: lit, the lighter shuts by itself, the cigar in your left hand', lit.phase === 'held' && lit.lit && !lit.flame && lit.down && lit.at.x < 640 && lit.at.y > 300, lit);
  const ember = await page.evaluate(() => window.pit.smoking.onScreen());
  await page.mouse.click(ember.x, ember.y); await page.waitForTimeout(2500);
  const drew = await page.evaluate(() => ({ burnt: window.pit.smoking.state.burnt, hint: document.getElementById('hint').textContent }));
  check('tapping the cigar in your hand takes a draw', drew.burnt > 0 && drew.hint.startsWith('A good draw'), { ember, drew });
  await shot(page, 'd12b_cigar_lit');
  // In the fireside chair: rest it on the stand at your left, in view; take up the drink
  // from the table at your right; then pick the cigar back up, drink and cigar together.
  await page.click('[data-go="fireside"]'); await page.waitForTimeout(4000);
  await page.click('#cigar-down'); await page.waitForTimeout(2500);
  const stand = await page.evaluate(() => {
    const s = window.pit.smoking, at = s.restingAt ? window.pit.screenOf(s.restingAt.tray.rest.pos) : null;
    return { phase: s.phase, label: s.restingAt?.label ?? null, at };
  });
  check('in the chair: the cigar rests on the stand at your left, in view', stand.phase === 'resting' && stand.label === 'the smoking stand by the chair' && !!stand.at && !stand.at.behind && stand.at.x > 0 && stand.at.x < 640 && stand.at.y > 0 && stand.at.y < 800, stand);
  await shot(page, 'd12c_fireside_stand');
  const glassAt = await page.evaluate(() => { const sp = window.pit.spots.find((x) => x.drink); return sp ? window.pit.screenOf(sp.pos.clone().setY(sp.pos.y + 0.05)) : null; });
  if (glassAt) { await page.mouse.click(glassAt.x, glassAt.y); await page.waitForTimeout(2500); }
  const cigarAt = await page.evaluate(() => {
    const g = window.pit.smoking.room.group;
    for (const k of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const p = window.pit.screenOf(g.localToWorld(g.position.clone().set(0, 0.127 * k, 0)));
      if (!p.behind && window.pit.pickAt(p.x, p.y)?.action?.smoke === 'pickup') return p;
    }
    return null;
  });
  if (cigarAt) { await page.mouse.click(cigarAt.x, cigarAt.y); await page.waitForTimeout(2500); }
  const both = await page.evaluate(() => ({ drink: !!window.pit.hand.held, cigar: window.pit.smoking.holding, lit: window.pit.smoking.state.lit }));
  check('a drink in the right hand and the cigar in the left, together', both.drink && both.cigar && both.lit, { glassAt, cigarAt, both });
  await shot(page, 'd12d_drink_and_cigar');
  // In the pit: the ashtray on the coffee table.
  await page.click('[data-go="pit"]'); await page.waitForTimeout(4000);
  await page.click('#cigar-down'); await page.waitForTimeout(2500);
  const tray = await page.evaluate(() => {
    const s = window.pit.smoking, at = s.restingAt ? window.pit.screenOf(s.restingAt.tray.rest.pos) : null;
    return { label: s.restingAt?.label ?? null, at };
  });
  check('in the pit: the cigar rests in the ashtray on the coffee table, in view', tray.label === 'the ashtray on the coffee table' && !!tray.at && !tray.at.behind && tray.at.x > 0 && tray.at.x < 1280 && tray.at.y > 0 && tray.at.y < 800, tray);
  await shot(page, 'd12e_pit_ashtray');
});

// Spotify from the front door: Connect, sign in (Spotify's pages are stood in for
// here), and come straight back in at the turntable with no second knock. On the
// next visit the room remembers the sign-in.
await (async () => {
  const BASE = 'http://127.0.0.1:4173/';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('pit.spotify.clientId')) localStorage.setItem('pit.spotify.clientId', 'fedcba9876543210fedcba9876543210'); });
  let asked = null;
  await ctx.route('https://accounts.spotify.com/authorize**', (r) => {
    asked = new URL(r.request().url());
    return r.fulfill({ status: 302, headers: { location: `${BASE}?code=test-code&q=lo&tapes=./fixtures/` } });
  });
  await ctx.route('https://accounts.spotify.com/api/token', (r) => r.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ access_token: 'test-token', refresh_token: 'test-refresh', expires_in: 3600 }),
  }));
  await ctx.route('https://sdk.scdn.co/**', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://api.spotify.com/**', (r) => r.fulfill(r.request().url().endsWith('/me/player')
    ? { status: 204, headers: { 'access-control-allow-origin': '*' } }
    : { status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"items":[]}' }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}?q=lo&tapes=./fixtures/`, { timeout: 60000 });
  check('front door offers Connect Spotify', await page.isVisible('#door-connect'), null);
  await page.click('#door-connect');
  await page.waitForFunction(() => window.pit?.station === 'turntable' && document.getElementById('door').hidden, null, { timeout: 120000 });
  check('sign-in goes to Spotify with the Client ID', asked?.searchParams.get('client_id') === 'fedcba9876543210fedcba9876543210' && asked?.searchParams.get('code_challenge_method') === 'S256', asked?.search);
  const back = await page.evaluate(() => ({ url: location.search, token: !!localStorage.getItem('pit.spotify.token'), source: document.getElementById('source-name').textContent }));
  check('back from Spotify: straight in at the turntable, no second knock', back.token && !back.url.includes('code=') && back.source.startsWith('Spotify'), back);
  await shot(page, 'd13_spotify_back');
  await page.reload({ timeout: 60000 });
  await page.waitForSelector('#knock:not([disabled])', { timeout: 120000 });
  check('next visit: still connected, just knock', !(await page.isVisible('#door-connect')), null);
  check('spotify door: no page errors', errors.length === 0, errors);
  await ctx.close();
})();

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
