import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { buildRoom, STATIONS, type Action, type StationName } from './scene/room';
import { PitTV } from './tv/tv';
import { CHANNELS } from './tv/channels';
import { MusicController } from './ui/music-controller';
import { completeSignInIfReturning } from './music/spotify-auth';
import { Vinyl } from './vinyl';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function main(): Promise<void> {
  const returning = await completeSignInIfReturning();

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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const cssRenderer = new CSS3DRenderer({ element: $('css-layer') });
  const cssScene = new THREE.Scene();

  // Shag is drawn as stacked layers; phones get fewer so they stay smooth.
  // Let the front door paint first; the room takes a moment to build on slower phones.
  const knock = $<HTMLButtonElement>('knock');
  knock.disabled = true; knock.textContent = 'Lighting the fire…';
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const room = buildRoom({ pileLayers: matchMedia('(pointer: coarse)').matches ? 7 : 12 });
  room.scene.background = null; // keep the canvas clear so the CSS layer can show through
  $('stage').style.background = '#140c07';
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    cssRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 72 : 55; // portrait phones need a wider view
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', () => { resize(); const f = framed(station); goal.pos.copy(f.pos); goal.look.copy(f.look); });
  resize();

  // Camera stations.
  let station: StationName = 'room';
  const pos = STATIONS.room.pos.clone(), look = STATIONS.room.look.clone();
  const goal = { pos: pos.clone(), look: look.clone() };
  camera.position.copy(pos); camera.lookAt(look);
  const framed = (name: StationName) => {
    const st = STATIONS[name];
    const p = st.pos.clone(), l = st.look.clone();
    if (innerWidth / innerHeight < 0.8 && name !== 'room') {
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
    if (reducedMotion) { pos.copy(goal.pos); look.copy(goal.look); }
    hint(STATIONS[name].hint);
    document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === name)));
    $('tvbar').hidden = !(name === 'tv' || name === 'pit');
    if (name !== 'wall' && vinyl.inspecting) void vinyl.putBack(vinyl.inspecting);
    vinyl.renderPanel();
  };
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
  let downAt: { x: number; y: number } | null = null;
  let dragging = false;
  canvas.addEventListener('pointerdown', (e) => {
    downAt = { x: e.clientX, y: e.clientY };
    dragging = station === 'turntable' && turntable.state !== 'empty' && pick(e, [turntable.needleTarget])?.object === turntable.needleTarget;
    if (dragging) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const h = pick(e, [turntable.needleTarget]);
    if (h) turntable.needleTo(h.point);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (dragging) {
      dragging = false;
      const h = pick(e, [turntable.needleTarget]);
      if (h) turntable.needleTo(h.point);
      void vinyl.needleDropped();
      return;
    }
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    const hit = pick(e, room.clickables);
    if (hit) act(hit.object.userData.action as Action, hit.point);
  });
  const act = (a: Action, point: THREE.Vector3) => {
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
    }
  };
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const keys: Record<string, StationName> = { '1': 'room', '2': 'pit', '3': 'tv', '4': 'wall', '5': 'turntable' };
    if (keys[e.key]) go(keys[e.key]);
    if (e.key === 'c' || e.key === 'C') { tv.nextChannel(); renderTv(); }
    if (e.key === '+' || e.key === '=') { tv.changeVolume(0.1); renderTv(); }
    if (e.key === '-' || e.key === '_') { tv.changeVolume(-0.1); renderTv(); }
    if (e.key === 'm' || e.key === 'M') { tv.toggleMute(); renderTv(); }
    if (e.key === 'Escape' && vinyl.inspecting) void vinyl.putBack(vinyl.inspecting);
  });

  // Front door.
  if (returning === 'signed-in') $('door-note').textContent = 'Spotify is connected. Knock to come back in.';
  if (returning === 'error') $('door-note').textContent = 'Spotify sign-in did not finish. Knock to come in; you can try again at the turntable.';
  knock.disabled = false; knock.textContent = 'Knock';
  knock.addEventListener('click', () => {
    tv.unlock();
    void music.unlock();
    $('door').classList.add('open');
    $('hud').hidden = false;
    go(returning === 'none' ? 'room' : 'turntable');
    setTimeout(() => { $('door').hidden = true; }, reducedMotion ? 0 : 650);
  }, { once: true });

  // Frame loop.
  const tmp = new THREE.Vector3();
  let last = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    pos.lerp(goal.pos, 0.06); look.lerp(goal.look, 0.06);
    camera.position.copy(pos); camera.lookAt(tmp.copy(look));
    tv.tick();
    vinyl.tick();
    turntable.tick(dt, reducedMotion);
    room.decor.forEach((d) => d.tick(t / 1000, dt));
    renderer.render(room.scene, camera);
    if (tv.css3d) cssRenderer.render(cssScene, camera);
  });

  // Hooks for the headless smoke test.
  const screenOf = (o: THREE.Object3D | THREE.Vector3) => {
    const v = (o instanceof THREE.Vector3 ? o.clone() : o.getWorldPosition(new THREE.Vector3())).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  };
  (window as unknown as { pit: object }).pit = {
    go, tv, music, wall, turntable, vinyl, screenOf, get station() { return station; },
    sleeveOnScreen: (i: number) => screenOf(wall.slots[i].sleeve),
    /** A point on the record over track i's grooves, on screen. */
    grooveOnScreen: (frac: number) => screenOf(turntable.group.localToWorld(new THREE.Vector3(frac, 0.072, 0.0))),
    startOnScreen: () => screenOf(turntable.startButton),
    /** Point the camera anywhere (for screenshots). */
    lookFrom: (p: [number, number, number], l: [number, number, number]) => { goal.pos.set(...p); goal.look.set(...l); },
  };
}

void main();
