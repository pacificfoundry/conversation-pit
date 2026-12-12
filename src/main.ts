import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { buildRoom, STATIONS, type Action, type StationName } from './scene/room';
import { PitTV } from './tv/tv';
import { CHANNELS } from './tv/channels';
import { RecordWall } from './wall/record-wall';
import { Turntable } from './wall/turntable';
import { Deck } from './wall/deck';
import { MusicController } from './ui/music-controller';
import { completeSignInIfReturning } from './music/spotify-auth';

// The jukebox (src/jukebox) is paused while the record wall and turntable take over the music.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function main(): Promise<void> {
  const returning = await completeSignInIfReturning();

  // Renderers: WebGL on top (transparent where the TV punches a hole), CSS3D beneath.
  const canvas = $<HTMLCanvasElement>('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const cssRenderer = new CSS3DRenderer({ element: $('css-layer') });
  const cssScene = new THREE.Scene();

  // Shag pile layers: fewer on phones, where every layer costs more.
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700;
  const pileParam = new URLSearchParams(location.search).get('pile'); // ?pile=0 for slow test machines
  const pileLayers = pileParam !== null ? Number(pileParam) : phone ? 6 : 12;
  const room = buildRoom({ pileLayers });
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
  addEventListener('resize', () => { resize(); goal.pos.copy(framed(station)); goal.look.copy(aimed(station)); });
  resize();

  // Camera stations.
  let station: StationName = 'room';
  const pos = STATIONS.room.pos.clone(), look = STATIONS.room.look.clone();
  const goal = { pos: pos.clone(), look: look.clone() };
  camera.position.copy(pos); camera.lookAt(look);
  const framed = (name: StationName) => {
    const st = STATIONS[name];
    const p = st.pos.clone();
    if (innerWidth / innerHeight < 0.8 && name !== 'room') {
      // Portrait phones: back away from the subject so it fits the narrow view.
      p.sub(st.look).multiplyScalar(name === 'wall' ? 1.9 : name === 'deck' ? 1.3 : 1.4).add(st.look);
      p.x = THREE.MathUtils.clamp(p.x, -7.4, 7.4); p.z = THREE.MathUtils.clamp(p.z, -5.4, 5.6);
      if (name === 'deck') p.x = -0.15; // the panel sits below on phones, so centre the turntable
    }
    return p;
  };
  const aimed = (name: StationName) => {
    const l = STATIONS[name].look.clone();
    if (innerWidth / innerHeight < 0.8 && name === 'deck') l.x = -0.15;
    return l;
  };
  const hint = (text: string) => { $('hint').textContent = text; };
  const go = (name: StationName) => {
    if (name !== 'wall' && deck.holding) deck.putBack();
    station = name;
    goal.pos.copy(framed(name)); goal.look.copy(aimed(name));
    if (reducedMotion) { pos.copy(goal.pos); look.copy(goal.look); }
    hint(STATIONS[name].hint);
    document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === name)));
    $('tvbar').hidden = !(name === 'tv' || name === 'pit');
    $('deck').hidden = name !== 'deck';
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
  renderTv();

  // Music, the record wall and the turntable.
  const music = new MusicController();
  music.onState((s) => tv.setDucked(s.playing));
  const wall = new RecordWall(room.sleeves, room.sleeveHomes, room.deck.sleeveStand);
  const turntable = new Turntable(room.deck);
  const deck = new Deck(wall, turntable, music, { go: (s) => { if (station !== s) go(s); }, hint });
  void music.start();

  // Clicks and taps in the room.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(room.clickables.filter((o) => o.visible), false)[0];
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
    else if ('record' in a) deck.pick(a.record);
    else if ('deck' in a) {
      if (station !== 'deck' && a.deck !== 'start') { go('deck'); return; }
      if (a.deck === 'groove') deck.tapGroove(point);
      else if (a.deck === 'arm') deck.tapArm();
      else if (a.deck === 'start') deck.pressStart();
    }
  };
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const keys: Record<string, StationName> = { '1': 'room', '2': 'pit', '3': 'tv', '4': 'wall', '5': 'deck' };
    if (keys[e.key]) go(keys[e.key]);
    if (e.key === 'c' || e.key === 'C') { tv.nextChannel(); renderTv(); }
    if (e.key === '+' || e.key === '=') { tv.changeVolume(0.1); renderTv(); }
    if (e.key === '-' || e.key === '_') { tv.changeVolume(-0.1); renderTv(); }
    if (e.key === 'm' || e.key === 'M') { tv.toggleMute(); renderTv(); }
    if (e.key === 'Escape' && deck.holding) deck.putBack();
  });

  // Front door.
  if (returning === 'signed-in') $('door-note').textContent = 'Spotify is connected. Knock to come back in.';
  if (returning === 'error') $('door-note').textContent = 'Spotify sign-in did not finish. Knock to come in; you can try again at the turntable.';
  $('knock').addEventListener('click', () => {
    tv.unlock();
    void music.unlock();
    $('door').classList.add('open');
    $('hud').hidden = false;
    go(returning === 'signed-in' ? 'wall' : 'room');
    setTimeout(() => { $('door').hidden = true; }, reducedMotion ? 0 : 650);
  }, { once: true });

  // Frame loop.
  const tmp = new THREE.Vector3();
  let last = performance.now();
  let thinned = false, frames = 0, slowTime = 0;
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    // Ease toward the goal at the same speed whatever the frame rate.
    const k = 1 - Math.exp(-dt * 3.6);
    pos.lerp(goal.pos, k); look.lerp(goal.look, k);
    // Slow machine: after the first few seconds, thin the shag to half its layers.
    if (!thinned && t > 4000) {
      frames++; slowTime += dt;
      if (frames === 60) { thinned = true; if (slowTime / frames > 1 / 28) room.setPile(Math.floor(pileLayers / 2)); }
    }
    camera.position.copy(pos); camera.lookAt(tmp.copy(look));
    tv.tick();
    wall.tick(camera, t, reducedMotion);
    deck.tick(dt, reducedMotion);
    for (const l of room.lavaLamps) l.tick(reducedMotion ? 0 : t, reducedMotion);
    room.animate(t, reducedMotion);
    renderer.render(room.scene, camera);
    if (tv.css3d) cssRenderer.render(cssScene, camera);
  });

  // Hooks for the headless smoke test.
  const screenOf = (o: THREE.Object3D) => {
    const v = o.getWorldPosition(new THREE.Vector3()).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  };
  (window as unknown as { pit: object }).pit = {
    go, tv, music, wall, turntable, deck, get station() { return station; },
    /** Point the camera anywhere (screenshots of corners no station frames). */
    view: (p: number[], l: number[]) => { goal.pos.set(p[0], p[1], p[2]); goal.look.set(l[0], l[1], l[2]); pos.copy(goal.pos); look.copy(goal.look); },
    sleeveOnScreen: (i: number) => screenOf(room.sleeves[i]),
    onScreen: (name: 'start' | 'record' | 'arm') => screenOf(name === 'start' ? room.deck.startButton : name === 'record' ? room.deck.record : room.deck.armLift.children[1]),
  };
}

void main();
