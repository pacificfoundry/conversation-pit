import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { buildRoom, STATIONS, type Action, type StationName } from './scene/room';
import { PitTV } from './tv/tv';
import { CHANNELS } from './tv/channels';
import { RECIPES } from './scene/bar';
import { MusicController, connectSpotify } from './ui/music-controller';
import { clientId, completeSignInIfReturning, isSignedIn } from './music/spotify-auth';
import { Vinyl } from './vinyl';
import { loadSurfaces, QUALITY_HIGH, QUALITY_PHONE, type Quality } from './scene/materials';
import { buildPads } from './scene/pads';
import { buildOutside } from './scene/outside';
import { captureRoom } from './scene/capture';
import { ease, Governor, shadowEvery } from './scene/governor';
import { buildHand } from './scene/hand';
import { Smoking } from './scene/smoking';
import { visitPhase } from './scene/sky-life';
import { visitColors } from './scene/lava';
import { CABINET_CLOSE } from './scene/cabinet';
import type { Drink } from './scene/drink';
import type { Spot } from './scene/bar';
import { route } from './nav/path';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function main(): Promise<void> {
  const returning = await completeSignInIfReturning();
  // Spotify is connected from the front door, before going in, so the trip to
  // Spotify's sign-in page never takes anyone out of the room.
  $('door-spotify').hidden = !(clientId() && !isSignedIn());
  if (returning === 'signed-in') $('door-note').textContent = 'Spotify is connected. Coming in…';
  $('door-connect').addEventListener('click', () => { void connectSpotify(); });

  // Renderers: WebGL on top (transparent where the TV punches a hole), CSS3D beneath.
  const canvas = $<HTMLCanvasElement>('gl');
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    // No 3D graphics here (switched off, or a very old device): say so instead of a dead Knock.
    $('door-note').textContent = 'This room is drawn in 3D, and this browser has 3D graphics switched off. Try Chrome, Safari or Edge on a recent phone or computer, or turn on hardware acceleration in the browser settings.';
    $('knock').hidden = true;
    return;
  }
  // Drinks at the bar fill by moving a clipping plane up the liquid.
  renderer.localClippingEnabled = true;
  // Phones get half-size textures, fewer shadows and plainer shaders (see materials.ts).
  // ?q=lo or ?q=hi overrides, for testing.
  const qParam = new URLSearchParams(location.search).get('q');
  const phone = matchMedia('(pointer: coarse)').matches;
  const quality: Quality = qParam === 'lo' ? QUALITY_PHONE : qParam === 'hi' ? QUALITY_HIGH : phone ? QUALITY_PHONE : QUALITY_HIGH;
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === QUALITY_PHONE ? 1.75 : 2));
  renderer.setClearColor(0x000000, 0);
  // Film-like response: highlights roll off instead of clipping, as a camera sees a lamp-lit room.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = quality === QUALITY_PHONE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the room barely moves; shadows are redrawn a few times a second
  const cssRenderer = new CSS3DRenderer({ element: $('css-layer') });
  const cssScene = new THREE.Scene();

  // Let the front door paint first; the textures load and the room builds behind it.
  const knock = $<HTMLButtonElement>('knock');
  knock.disabled = true; knock.textContent = 'Lighting the fire…';
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  // How long each part of getting ready takes (ms), for the smoke test and for tuning.
  const timings: Record<string, number> = {};
  let tMark = performance.now();
  const mark = (k: string) => { const n = performance.now(); timings[k] = Math.round(n - tMark); timings[k + '@'] = Math.round(n); tMark = n; };
  await loadSurfaces(quality, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  mark('textures');
  // Each visit is a little different: the moon's phase and the lava lamp's colours change.
  let visit = 0;
  try { visit = (Number(localStorage.getItem('pit.visits')) || 0) + 1; localStorage.setItem('pit.visits', String(visit)); } catch { visit = Math.floor(Math.random() * 1000); }
  const phase = visitPhase(visit);
  STATIONS.window.hint = `Tonight, ${phase.name} over the hills. Sit a while: shooting stars, crows, an owl, the odd plane. (Milky Way photo: ESO/S. Brunier, CC BY 4.0)`;
  const room = buildRoom({ pileLayers: quality.pileLayers, reduced: reducedMotion, lavaColors: visitColors(visit) });
  room.scene.background = null; // keep the canvas clear so the CSS layer can show through
  mark('room');
  const outside = buildOutside(room.scene, quality.tex, phase.age);
  mark('outside');
  // Bounce light: the room photographs itself for its reflections (see capture.ts).
  knock.textContent = 'Warming up the room…';
  await new Promise((r) => setTimeout(r, 0));
  room.scene.environment = captureRoom(renderer, room.scene);
  timings.programs0 = renderer.info.programs?.length ?? 0;
  room.scene.environmentIntensity = 0.55;
  // Metal shows nothing but reflections, so brass, chrome and the mirror get the full room.
  room.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && 'metalness' in m && m.metalness > 0.5) { m.envMap = room.scene.environment; m.envMapIntensity = 1.3; }
  });
  mark('reflections');
  renderer.shadowMap.needsUpdate = true;
  $('stage').style.background = '#140c07';
  // Floor pads go in after the room's reflections are captured, so they do not glow in the varnish.
  const pads = buildPads(room.scene, STATIONS);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
  // The drink in your hand, drawn over the room at the bottom right.
  const hand = buildHand(reducedMotion);
  hand.scene.environment = room.scene.environment;
  hand.scene.environmentIntensity = 0.8;
  // The cigar: from the humidor in the cabinet to your left hand and the ashtrays.
  const smoking = new Smoking(room.scene, room.cabinet.props, room.ashtrays, hand.scene, hand.camera, reducedMotion, (s) => { hint(s); smokeUi(); });

  // Portrait phones need a wider view; some stations (a seat) want one too.
  const fovFor = (name: StationName) => Math.max(innerWidth / innerHeight < 1 ? 72 : 55, (STATIONS[name].fov ?? 0) + (innerWidth / innerHeight < 1 ? 12 : 0));
  let station: StationName = 'room';
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    cssRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = fovFor(station);
    camera.updateProjectionMatrix();
    hand.resize(w, h);
    smoking.resize(w, h, renderer.getPixelRatio(), camera.fov);
  };
  addEventListener('resize', () => { resize(); const f = framed(station); goal.pos.copy(f.pos); goal.look.copy(f.look); });
  resize();

  // Camera stations.
  const pos = STATIONS.room.pos.clone(), look = STATIONS.room.look.clone();
  const goal = { pos: pos.clone(), look: look.clone() };
  camera.position.copy(pos); camera.lookAt(look);
  const framed = (name: StationName) => {
    const st = STATIONS[name];
    const p = st.pos.clone(), l = st.look.clone();
    if (innerWidth / innerHeight < 0.8 && name !== 'room' && !st.seated) {
      // Portrait phones: back away from the subject so it fits the narrow view,
      // and aim low so it sits above the panel at the bottom of the screen.
      p.sub(st.look).multiplyScalar(name === 'wall' ? 1.8 : 1.4).add(st.look);
      p.x = THREE.MathUtils.clamp(p.x, -7.4, 7.4); p.z = THREE.MathUtils.clamp(p.z, -5.4, 5.6);
      l.y -= st.phoneDrop ?? 0;
    }
    return { pos: p, look: l };
  };
  const hint = (text: string) => { $('hint').textContent = text; };
  const go = (name: StationName) => {
    station = name;
    vinyl.station = name;
    const f = framed(name);
    goal.pos.copy(f.pos); goal.look.copy(f.look);
    yaw = pitch = 0;
    startWalk();
    room.lava.focus(name === 'lava');
    pads.show(name);
    $('padlabel').hidden = true;
    hint(STATIONS[name].hint);
    document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === name)));
    $('tvbar').hidden = !(name === 'tv' || name === 'pit');
    $('barpanel').hidden = name !== 'bar';
    room.bar.closeUp(name === 'bar');
    drinkUi();
    if (name !== 'cabinet') room.cabinet.toggle(false);
    smokeUi();
    if (name !== 'wall' && vinyl.inspecting) void vinyl.putBack(vinyl.inspecting);
    vinyl.renderPanel();
  };
  // Walking: from where the camera is to the station, round the pit rather than over
  // it, at eye height, looking where you are going and turning to the view at the end.
  // Timed by the clock, not by frames, so a slow device walks no slower, just choppier.
  let walk: { curve: THREE.CatmullRomCurve3; t0: number; dur: number; fromLook: THREE.Vector3 } | null = null;
  const startWalk = () => {
    walk = null;
    if (reducedMotion || !$('door').hidden) { pos.copy(goal.pos); look.copy(goal.look); return; }
    const pts = route({ x: pos.x, z: pos.z }, { x: goal.pos.x, z: goal.pos.z });
    const path = pts.map((p, i) => i === 0 ? pos.clone() : i === pts.length - 1 ? goal.pos.clone() : new THREE.Vector3(p.x, Math.hypot(p.x, p.z) < 3 ? 0.9 : 1.6, p.z))
      .filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 0.05);
    if (path.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const length = curve.getLength();
    if (length < 0.3) return; // a small shift: the usual easing does it
    // A brisk indoor walk, about 2.6 m a second: across the room in three seconds at most.
    walk = { curve, t0: performance.now(), dur: THREE.MathUtils.clamp(length / 2.6, 0.7, 3.4) * 1000, fromLook: look.clone() };
  };
  const smooth = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const tangent = new THREE.Vector3(), ahead = new THREE.Vector3();
  const stepWalk = (now: number): boolean => {
    if (!walk) return false;
    const u = Math.min(1, (now - walk.t0) / walk.dur);
    const e = smooth(0, 1, u);
    walk.curve.getPointAt(e, pos);
    walk.curve.getTangentAt(Math.min(e, 0.995), tangent); tangent.y = 0;
    if (tangent.lengthSq() > 1e-6) tangent.normalize();
    ahead.copy(pos).addScaledVector(tangent, 2.5); ahead.y = pos.y - 0.2;
    look.copy(walk.fromLook).lerp(ahead, smooth(0, 0.25, u)).lerp(goal.look, smooth(0.55, 1, u));
    if (u >= 1) { pos.copy(goal.pos); look.copy(goal.look); walk = null; }
    return true;
  };
  // Drag to look around: an offset from the station's view, eased, cleared on the next move.
  let yaw = 0, pitch = 0, yawNow = 0, pitchNow = 0;
  const sph = new THREE.Spherical(), dir = new THREE.Vector3();
  const viewer = new THREE.Object3D();
  const view = () => {
    viewer.position.copy(goal.pos);
    viewer.lookAt(goal.look); // Object3D.lookAt points +z; the camera looks down -z
    viewer.rotateY(Math.PI);
    return { position: viewer.position.clone(), quaternion: viewer.quaternion.clone() };
  };
  document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => b.addEventListener('click', () => go(b.dataset.go as StationName)));

  // TV.
  const tv = new PitTV(room.tv, CHANNELS);
  tv.onCssLayer = (o) => cssScene.add(o);
  tv.onInfo((i) => {
    $('tv-ch').textContent = `CH ${i.channel.number} ${i.channel.name}`;
    $('tv-label').textContent = i.signal === 'none' ? 'No signal on this tape. Try another channel.' : i.label;
    $<HTMLAnchorElement>('tv-link').href = i.link;
  });
  const renderTv = () => {
    $('tv-vol').textContent = !tv.on ? 'The set is off' : tv.muted ? 'Muted' : `Volume ${Math.round(tv.volume * 10)} of 10`;
    $('tv-mute').setAttribute('aria-pressed', String(tv.muted));
    $('tv-mute').textContent = tv.muted ? 'Unmute' : 'Mute';
    $('tv-power').setAttribute('aria-pressed', String(tv.on));
    $('tv-power').textContent = tv.on ? 'Turn off' : 'Turn on';
    room.tv.power.rotation.y = tv.on ? 0 : 0.6;
  };
  const tvDo = (f: () => void) => () => { f(); renderTv(); };
  $('tv-next').addEventListener('click', tvDo(() => tv.nextChannel()));
  $('tv-prev').addEventListener('click', tvDo(() => tv.prevChannel()));
  $('tv-volup').addEventListener('click', tvDo(() => tv.changeVolume(0.1)));
  $('tv-voldown').addEventListener('click', tvDo(() => tv.changeVolume(-0.1)));
  $('tv-mute').addEventListener('click', tvDo(() => tv.toggleMute()));
  $('tv-power').addEventListener('click', tvDo(() => tv.togglePower()));
  tv.setChannel(0);

  // The bar: pick a drink; the recipe's steps light up as it is made.
  const steps = $('bar-steps');
  for (const r of RECIPES) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = r.name; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      document.querySelectorAll('#bar-drinks button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('bar-title').textContent = r.name;
      steps.replaceChildren(...r.steps.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
      steps.hidden = false;
      room.bar.make(r.name, (i) => {
        [...steps.children].forEach((li, k) => { li.className = i === -1 || k < i ? 'done' : k === i ? 'now' : ''; });
        if (i === -1) { hint(`${r.name}, made. Tap the glass, or Take, to pick it up.`); drinkUi(); }
      });
    });
    $('bar-drinks').append(b);
  }

  // Drinks: take a finished one from the bar (or any table), carry it, sip it, set it down.
  const REACH = 2.6;
  const place = (d: Drink, sp: Spot) => {
    sp.drink = d; d.group.position.copy(sp.pos); d.group.rotation.set(0, (d.id * 1.7) % (Math.PI * 2), 0); d.body.position.set(0, 0, 0);
    room.scene.add(d.group); d.update();
  };
  const take = (sp: Spot) => {
    const d = sp.drink;
    if (!d || room.bar.busy(d)) return;
    sp.drink = null; d.group.removeFromParent();
    const prev = hand.release();
    if (prev) place(prev, sp); // a swap: the one you had goes where this one was
    hand.hold(d);
    hint(d.empty ? 'An empty glass. The bar can make another.' : `The ${d.recipe.name} is yours. Tap the glass to take a sip; it goes where you go.`);
    drinkUi();
  };
  const setDown = () => {
    const d = hand.held; if (!d) return;
    const here = camera.position;
    const open = room.spots.filter((sp) => !sp.drink);
    if (!open.length) { hint('Every table is full.'); return; }
    // Somewhere within arm's reach (a step or two), never across the room; of those,
    // the nearest place you can see, so the glass does not vanish below the view.
    const near = open.filter((sp) => sp.pos.distanceTo(here) <= REACH).sort((a, b) => a.pos.distanceTo(here) - b.pos.distanceTo(here));
    const panel = openPanel();
    const seen = (sp: Spot) => {
      const v = sp.pos.clone().project(camera);
      if (!(v.z < 1 && Math.abs(v.x) < 0.92 && v.y > -0.84 && v.y < 0.9)) return false;
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
      return !panel || x < panel.left || x > panel.right || y < panel.top || y > panel.bottom;
    };
    const free = near.find(seen) ?? near[0];
    if (!free) { hint('Nothing within reach to set it on. Try the coffee table in the pit, the credenza, the side table or the hearth.'); return; }
    hand.release(); place(d, free);
    hint(`Set down on ${free.label}.`);
    drinkUi();
  };
  const sip = () => {
    const d = hand.held; if (!d) return;
    if (d.empty) { hint('Empty. The bar can make another.'); return; }
    hand.sip();
    setTimeout(() => { if (hand.held === d) hint(d.empty ? `That was the last of the ${d.recipe.name}.` : `${d.recipe.name}: ${Math.round(d.remaining * 100)}% left.`); drinkUi(); }, 900);
  };
  function drinkUi(): void {
    const ready = room.bar.ready();
    $('bar-take').hidden = !ready || station !== 'bar';
    if (ready) $('bar-take').textContent = hand.held ? `Swap for the ${ready.recipe.name}` : `Take the ${ready.recipe.name}`;
    $('drink-down').hidden = !hand.held;
    hand.avoid(openPanel());
  }
  /** The panel open on screen, if any, so the hand keeps clear of it. */
  const openPanel = (): DOMRect | null => {
    const p = [...document.querySelectorAll<HTMLElement>('.panel')].find((el) => !el.hidden && el.offsetParent !== null);
    return p ? p.getBoundingClientRect() : null;
  };
  $('bar-take').addEventListener('click', () => { const sp = room.spots.find((x) => x.drink === room.bar.ready()); if (sp) take(sp); });
  $('drink-down').addEventListener('click', setDown);

  // The cigar: the panel at the cabinet walks through the ritual; a button rests it.
  const REACH_SMOKE = 2.4;
  const nearestTray = () => {
    const here = camera.position;
    return room.ashtrays.filter((p) => p.tray.rest.pos.distanceTo(here) <= REACH_SMOKE).sort((a, b) => a.tray.rest.pos.distanceTo(here) - b.tray.rest.pos.distanceTo(here))[0];
  };
  function smokeUi(): void {
    const atCabinet = station === 'cabinet' && room.cabinet.open;
    $('smokepanel').hidden = !atCabinet;
    if (atCabinet) {
      const list = $('smoke-steps');
      const steps = smoking.steps();
      list.replaceChildren(...steps.map((st, i) => { const li = document.createElement('li'); li.textContent = st.label; li.className = st.done ? 'done' : steps.findIndex((x) => !x.done) === i ? 'now' : ''; return li; }));
      const next = smoking.nextLabel();
      $('smoke-next').hidden = !next; if (next) $('smoke-next').textContent = next;
      $('smoke-note').textContent = smoking.phase === 'held' ? 'Your cigar is lit, in your left hand.' : smoking.phase === 'resting' ? `Your cigar is resting on ${smoking.restingAt?.label}.` : '';
    }
    $('cigar-down').hidden = !smoking.holding;
    smoking.avoid(openPanel());
  }
  $('smoke-next').addEventListener('click', () => { smoking.next(); smokeUi(); });
  $('cigar-down').addEventListener('click', () => {
    const p = nearestTray();
    if (!p) { hint('No ashtray within reach. There is a smoking stand by the fireside chair and an ashtray on the coffee table in the pit.'); return; }
    smoking.restIn(p); smokeUi();
  });
  /** At the cabinet with its doors open, lean in to the humidor and the tray. */
  const lean = () => {
    if (station !== 'cabinet') return;
    const f = room.cabinet.open ? CABINET_CLOSE : framed('cabinet');
    goal.pos.copy(f.pos); goal.look.copy(f.look); yaw = pitch = 0;
    smokeUi();
  };

  // Music and the record ritual. The jukebox is paused; the turntable is the player.
  const music = new MusicController();
  music.onState((s) => tv.setDucked(s.playing));
  const { wall, turntable } = room;
  const vinyl = new Vinyl({ scene: room.scene, camera, wall, turntable, music, nowPlaying: room.nowPlaying, go, view, hint, reduced: reducedMotion });
  vinyl.loadCrates();
  void music.start();

  // Pointer: tap to act, drag on the record to move the needle.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (e: PointerEvent, list: THREE.Object3D[]) => {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // The raycaster also reports hidden objects (empty slots), so skip them.
    return ray.intersectObjects(list, false).find((h) => isShown(h.object));
  };
  const isShown = (o: THREE.Object3D | null): boolean => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  let downAt: { x: number; y: number; yaw: number; pitch: number } | null = null;
  let dragging = false, looking = false;
  // A pillow under the finger: tapped, it is tossed; dragged, it is carried.
  let pillowDown: { i: number; point: THREE.Vector3 } | null = null, carrying = false;
  const label = $('padlabel');
  const glasses = () => room.spots.flatMap((sp) => (sp.drink ? [sp.drink.glass] : []));
  const tappable = () => [...room.clickables, ...smoking.clickables, ...pads.targets, ...glasses()];
  canvas.addEventListener('pointerdown', (e) => {
    downAt = { x: e.clientX, y: e.clientY, yaw, pitch };
    looking = false;
    // The needle's grab area is generous; a glass standing in front of it wins.
    const needle = station === 'turntable' && turntable.state !== 'empty' ? pick(e, [turntable.needleTarget]) : undefined;
    const glass = needle ? pick(e, glasses()) : undefined;
    dragging = !!needle && needle.object === turntable.needleTarget && (!glass || needle.distance < glass.distance);
    if (dragging) canvas.setPointerCapture(e.pointerId);
    const h = dragging ? undefined : pick(e, tappable());
    pillowDown = h && typeof h.object.userData.pillow === 'number' ? { i: h.object.userData.pillow as number, point: h.point.clone() } : null;
    carrying = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const h = pick(e, [turntable.needleTarget]);
      if (h) turntable.needleTo(h.point);
      return;
    }
    if (pillowDown && downAt && (e.buttons & 1 || e.pointerType === 'touch')) {
      if (!carrying && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) {
        carrying = true; canvas.setPointerCapture(e.pointerId); label.hidden = true;
        room.pillows.grab(pillowDown.i, pillowDown.point, camera);
      }
      if (carrying) {
        ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        room.pillows.drag(ray.ray);
      }
      return;
    }
    if (downAt && (e.buttons & 1 || e.pointerType === 'touch')) {
      // Drag to look: the room follows the finger, as in a photo you can turn.
      const dx = e.clientX - downAt.x, dy = e.clientY - downAt.y;
      if (!looking && Math.hypot(dx, dy) > 8) { looking = true; canvas.setPointerCapture(e.pointerId); label.hidden = true; }
      if (looking) {
        const k = 2.6 / Math.max(innerWidth, innerHeight);
        yaw = THREE.MathUtils.clamp(downAt.yaw + dx * k, -1.5, 1.5);
        pitch = THREE.MathUtils.clamp(downAt.pitch + dy * k, -0.7, station === 'window' ? 1.05 : 0.7);
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    // Hover: name the pad under the pointer.
    const h = pick(e, tappable());
    const name = h?.object.userData.pad as StationName | undefined;
    const pillow = typeof h?.object.userData.pillow === 'number';
    if (typeof h?.object.userData.drink === 'number' && !hand.hit(e.clientX, e.clientY)) {
      canvas.style.cursor = 'grab'; label.hidden = false; label.textContent = 'Pick up the drink';
      label.style.left = `${e.clientX + 14}px`; label.style.top = `${e.clientY - 10}px`; pads.hover(null); return;
    }
    if (smoking.hit(e.clientX, e.clientY)) { canvas.style.cursor = 'pointer'; label.hidden = false; label.textContent = 'Take a draw'; label.style.left = `${e.clientX + 14}px`; label.style.top = `${e.clientY - 30}px`; pads.hover(null); return; }
    if (hand.hit(e.clientX, e.clientY)) { canvas.style.cursor = 'pointer'; label.hidden = false; label.textContent = 'Take a sip'; label.style.left = `${e.clientX - 90}px`; label.style.top = `${e.clientY - 30}px`; pads.hover(null); return; }
    pads.hover(name ?? null);
    canvas.style.cursor = pillow ? 'grab' : h ? 'pointer' : '';
    label.hidden = !name && !pillow;
    if (name || pillow) { label.textContent = name ? STATIONS[name].label : 'Drag to move it, tap to toss it'; label.style.left = `${e.clientX + 14}px`; label.style.top = `${e.clientY - 10}px`; }
  });
  canvas.addEventListener('pointerleave', () => { pads.hover(null); label.hidden = true; });
  canvas.addEventListener('pointercancel', () => { if (carrying) room.pillows.release(); carrying = false; pillowDown = null; downAt = null; looking = false; });
  canvas.addEventListener('pointerup', (e) => {
    if (carrying) { carrying = false; pillowDown = null; downAt = null; room.pillows.release(); return; }
    pillowDown = null;
    if (looking) { looking = false; downAt = null; return; }
    if (dragging) {
      dragging = false;
      const h = pick(e, [turntable.needleTarget]);
      if (h) turntable.needleTo(h.point);
      void vinyl.needleDropped();
      return;
    }
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    downAt = null;
    if (smoking.hit(e.clientX, e.clientY)) { smoking.puff(); return; }
    if (hand.hit(e.clientX, e.clientY)) { sip(); return; }
    const hit = pick(e, tappable());
    if (hit && typeof hit.object.userData.drink === 'number') { const sp = room.spots.find((x) => x.drink?.id === hit.object.userData.drink); if (sp) take(sp); return; }
    if (hit) act(hit.object.userData.action as Action, hit.point, hit.object);
  });
  const act = (a: Action, point: THREE.Vector3, obj?: THREE.Object3D) => {
    if ('go' in a) go(a.go);
    else if ('tv' in a) {
      if (a.tv === 'power') tv.togglePower();
      else if (station === 'tv' || station === 'pit' || a.tv === 'dial') tv.nextChannel();
      else go('tv');
      renderTv();
    }
    else if ('record' in a) void vinyl.pick(a.record);
    else if ('needle' in a) {
      if (station !== 'turntable') go('turntable');
      else { turntable.needleTo(point); void vinyl.needleDropped(); }
    } else if ('start' in a) {
      if (station !== 'turntable') go('turntable');
      void vinyl.toggle();
    } else if ('pillow' in a) room.pillows.toss(a.pillow);
    else if ('cabinet' in a) {
      if (station !== 'cabinet') go('cabinet');
      else { room.cabinet.toggle(); lean(); }
    } else if ('smoke' in a) {
      const atCabinet = a.smoke === 'humidor' || a.smoke === 'cigar' || a.smoke === 'cut' || a.smoke === 'light';
      if (atCabinet) {
        if (station !== 'cabinet') { go('cabinet'); return; }
        if (!room.cabinet.open) { room.cabinet.toggle(true); lean(); }
      } else if (point.distanceTo(camera.position) > REACH_SMOKE + 0.6) { hint('Too far to reach from here. Walk over first.'); return; }
      smoking.act(a.smoke, obj);
      smokeUi();
    } else if ('lava' in a) {
      if (station !== 'lava') { go('lava'); return; }
      hint(`The lava lamp, now ${room.lava.nextColors()}. Tap it again for another.`);
    }
  };
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const keys: Record<string, StationName> = { '1': 'room', '2': 'pit', '3': 'tv', '4': 'wall', '5': 'turntable', '6': 'fire', '7': 'window', '8': 'lava', '9': 'bar', '0': 'cabinet' };
    if (keys[e.key]) go(keys[e.key]);
    if (e.key === 'c' || e.key === 'C') { tv.nextChannel(); renderTv(); }
    if (e.key === '+' || e.key === '=') { tv.changeVolume(0.1); renderTv(); }
    if (e.key === '-' || e.key === '_') { tv.changeVolume(-0.1); renderTv(); }
    if (e.key === 'm' || e.key === 'M') { tv.toggleMute(); renderTv(); }
    if (e.key === 'Escape' && vinyl.inspecting) void vinyl.putBack(vinyl.inspecting);
  });

  // Front door. Sound may only start from a tap or a key, so the Knock starts it.
  let soundOn = false;
  const startSound = () => {
    if (soundOn) return;
    soundOn = true;
    tv.unlock();
    room.fire.unlock();
    void music.unlock();
  };
  const enter = (to: StationName) => {
    $('door').classList.add('open');
    $('hud').hidden = false;
    go(to);
    setTimeout(() => { $('door').hidden = true; }, reducedMotion ? 0 : 650);
  };
  // Build every shader before the door opens, off the main thread where the browser
  // can (KHR_parallel_shader_compile), so the first steps inside do not stutter.
  camera.position.copy(STATIONS.room.pos); camera.lookAt(STATIONS.room.look); camera.updateMatrixWorld();
  try {
    await renderer.compileAsync(room.scene, camera);
    await renderer.compileAsync(hand.scene, hand.camera);
    //SMOKE
  } catch { /* an older browser: the first frame builds them instead */ }
  mark('compile');
  if (returning === 'signed-in') {
    // Back from Spotify's sign-in: straight in to the records, no second knock.
    // There has been no tap on this page yet, so the sound starts on the first one.
    for (const ev of ['click', 'keydown'] as const) addEventListener(ev, startSound, { once: true, capture: true });
    enter('turntable');
    hint('Spotify is connected. Pick a record from the wall; the sound comes on with your first tap.');
  } else {
    if (returning === 'error') $('door-note').textContent = 'Spotify sign-in did not finish. Try again below, or knock to come in with the demo music.';
    mark('door'); knock.disabled = false; knock.textContent = 'Knock';
    knock.addEventListener('click', () => {
      startSound();
      enter(returning === 'none' ? 'room' : 'turntable');
    }, { once: true });
  }

  // Frame loop.
  const tmp = new THREE.Vector3();
  const lastPos = camera.position.clone();
  let lastHeading = 0;
  let last = performance.now();
  let frame = 0;
  // On a slow machine the governor steps the drawing down (see governor.ts).
  const governor = new Governor();
  let shadowRate = shadowEvery(0);
  const pileShells: THREE.Object3D[] = [];
  room.scene.traverse((o) => { if (o.userData.pile && o.parent && o.parent.children.indexOf(o) % 2 === 0 && o.parent.children.indexOf(o) > 0) pileShells.push(o); });
  const stepDown = (tier: number) => {
    const pr = renderer.getPixelRatio();
    if (tier === 1 && pr > 1) renderer.setPixelRatio(Math.max(1, pr * 0.75));
    if (tier === 2) room.scene.traverse((o) => { if (o.userData.extraShadow) (o as THREE.PointLight).shadow.autoUpdate = false; });
    if (tier === 3) for (const o of pileShells) o.visible = false;
    if (tier === 4) renderer.setPixelRatio(Math.max(0.75, Math.min(pr, 1) * 0.8));
    shadowRate = shadowEvery(tier);
    resize();
    timings.tier = tier;
  };
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    ++frame;
    if (shadowRate && frame % shadowRate === 0) renderer.shadowMap.needsUpdate = true;
    if ($('door').hidden) { const tier = governor.sample(dt); if (tier !== null) stepDown(tier); }
    // Easing by the clock, so a slow machine eases as quickly as a fast one, only choppier.
    const k = reducedMotion ? 1 : ease(5, dt);
    if (!stepWalk(performance.now())) { pos.lerp(goal.pos, k); look.lerp(goal.look, k); }
    const kl = reducedMotion ? 1 : ease(16, dt);
    yawNow += (yaw - yawNow) * kl; pitchNow += (pitch - pitchNow) * kl;
    const fov = fovFor(station);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (reducedMotion ? 1 : ease(4, dt)); camera.updateProjectionMatrix(); }
    camera.position.copy(pos);
    sph.setFromVector3(dir.copy(look).sub(pos));
    sph.theta += yawNow; sph.phi = THREE.MathUtils.clamp(sph.phi - pitchNow, 0.15, Math.PI - 0.15);
    camera.lookAt(tmp.copy(pos).add(dir.setFromSpherical(sph)));
    pads.tick(t / 1000);
    outside.tick(camera, dt, station === 'window');
    // The hand sways with walking and turning.
    const heading = Math.atan2(dir.x, dir.z);
    let turn = heading - lastHeading; if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
    lastHeading = heading;
    const moving = camera.position.distanceTo(lastPos) / Math.max(dt, 1e-3), turning = turn / Math.max(dt, 1e-3);
    hand.tick(dt, moving, turning);
    smoking.tick(dt, moving, turning);
    if (frame % 6 === 3 && smoking.holding) {
      // The rest button rides above the cigar.
      const g = smoking.onScreen(), b = $('cigar-down');
      b.style.bottom = 'auto'; b.style.left = `${Math.round(Math.max(8, g.x - b.offsetWidth / 2))}px`; b.style.top = `${Math.round(Math.max(60, g.y - 70))}px`;
    }
    if (frame % 30 === 0) smoking.resize(innerWidth, innerHeight, renderer.getPixelRatio(), camera.fov);
    lastPos.copy(camera.position);
    if (frame % 30 === 0 && hand.held) hand.avoid(openPanel());
    if (frame % 6 === 0 && hand.held) {
      // The set-down button rides above the glass.
      const g = hand.onScreen(), b = $('drink-down');
      b.style.left = `${Math.round(g.x - b.offsetWidth / 2)}px`; b.style.top = `${Math.round(g.y - 150)}px`; b.style.right = 'auto'; b.style.bottom = 'auto';
    }
    tv.tick();
    vinyl.tick();
    turntable.tick(dt, reducedMotion);
    room.decor.forEach((d) => d.tick(t / 1000, dt));
    renderer.render(room.scene, camera);
    if (frame === 1) { mark('first frame'); timings.programs = renderer.info.programs?.length ?? 0; }
    if (hand.held || smoking.holding || smoking.handSmoke.active) {
      // Over the room, with its own depth, so the glass never sinks into a wall.
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(hand.scene, hand.camera); renderer.autoClear = true;
    }
    if (tv.css3d) cssRenderer.render(cssScene, camera);
  });

  // Hooks for the headless smoke test.
  const screenOf = (o: THREE.Object3D | THREE.Vector3) => {
    const v = (o instanceof THREE.Vector3 ? o.clone() : o.getWorldPosition(new THREE.Vector3())).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, behind: v.z > 1 };
  };
  (window as unknown as { pit: object }).pit = {
    renderer, timings, go, tv, music, wall, turntable, vinyl, screenOf, get station() { return station; },
    /** Any point in the room, on screen. */
    pointOnScreen: (x: number, y: number, z: number) => screenOf(new THREE.Vector3(x, y, z)),
    sleeveOnScreen: (i: number) => screenOf(wall.slots[i].sleeve),
    /** A point on the record over track i's grooves, on screen. */
    grooveOnScreen: (frac: number) => screenOf(turntable.group.localToWorld(new THREE.Vector3(frac, 0.072, 0.0))),
    startOnScreen: () => screenOf(turntable.startButton),
    /** A floor pad's centre, on screen. */
    padOnScreen: (n: StationName) => screenOf(STATIONS[n].pad),
    smoking, lava: room.lava, fire: room.fire, pillows: room.pillows, bar: room.bar, cabinet: room.cabinet,
    hand, sky: outside.life, spots: room.spots, moonPhase: phase,
    /** The finished drink on the bar mat, on screen. */
    readyOnScreen: () => { const d = room.bar.ready(); return d ? screenOf(d.group.localToWorld(new THREE.Vector3(0, 0.05, 0))) : null; },
    handOnScreen: () => hand.onScreen(),
    pillowOnScreen: (i: number) => screenOf(room.pillows.meshes[i]),
    /** What a tap at (x, y) would land on. */
    pickAt: (x: number, y: number) => { const h = pick({ clientX: x, clientY: y } as PointerEvent, tappable()); return h ? { pillow: (h.object.userData.pillow as number | undefined) ?? null, action: h.object.userData.action ?? null, drink: (h.object.userData.drink as number | undefined) ?? null, name: h.object.name || h.object.type } : null; },
    /** A point on the cabinet's right-hand glass door, on screen. */
    cabinetOnScreen: () => screenOf(room.cabinet.group.localToWorld(new THREE.Vector3(0.22, 1.25, 0.22))),
    /** Point the camera anywhere (for screenshots). */
    lookFrom: (p: [number, number, number], l: [number, number, number], snap = false) => {
      goal.pos.set(...p); goal.look.set(...l);
      walk = null; yaw = pitch = yawNow = pitchNow = 0;
      if (snap) { pos.copy(goal.pos); look.copy(goal.look); }
    },
  };
}

void main();
