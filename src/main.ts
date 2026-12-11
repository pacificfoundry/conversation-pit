import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { buildRoom, STATIONS, type Action, type StationName } from './scene/room';
import { PitTV } from './tv/tv';
import { CHANNELS } from './tv/channels';
import { JukeboxPanel } from './jukebox/panel';
import { RecordWall } from './wall/record-wall';
import { MusicController } from './ui/music-controller';
import { completeSignInIfReturning } from './music/spotify-auth';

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

  const room = buildRoom();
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
  addEventListener('resize', () => { resize(); goal.pos.copy(framed(station)); });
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
      p.sub(st.look).multiplyScalar(name === 'wall' ? 1.8 : 1.4).add(st.look);
      p.x = THREE.MathUtils.clamp(p.x, -7.4, 7.4); p.z = THREE.MathUtils.clamp(p.z, -5.4, 5.6);
    }
    return p;
  };
  const go = (name: StationName) => {
    station = name;
    goal.pos.copy(framed(name)); goal.look.copy(STATIONS[name].look);
    if (reducedMotion) { pos.copy(goal.pos); look.copy(goal.look); }
    $('hint').textContent = STATIONS[name].hint;
    document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === name)));
    $('tvbar').hidden = !(name === 'tv' || name === 'pit');
    $('juke').hidden = name !== 'jukebox';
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
  $('tv-next').addEventListener('click', () => tv.nextChannel());
  tv.setChannel(0);

  // Jukebox.
  const panel = new JukeboxPanel(room.jukebox.screen);
  const music = new MusicController();
  music.onState((s, name) => { panel.setState(s, name); tv.setDucked(s.playing); });
  music.onPlaylists((p, cur) => panel.setPlaylists(p, cur));

  // Record wall.
  const wall = new RecordWall(room.sleeves);
  music.onAlbums((a) => wall.setAlbums(a));
  void music.start();

  // Clicks and taps in the room.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(room.clickables, false)[0];
    if (hit) act(hit.object.userData.action as Action);
  });
  const act = (a: Action) => {
    if ('go' in a) go(a.go);
    else if ('tv' in a) { if (station === 'tv' || station === 'pit' || a.tv === 'dial') tv.nextChannel(); else go('tv'); }
    else if ('jukebox' in a) go('jukebox');
    else if ('record' in a) {
      const album = wall.albums[a.record];
      go('wall');
      if (album) {
        wall.markPlaying(a.record);
        $('hint').textContent = `On the turntable: ${album.name}${album.owner ? `, ${album.owner}` : ''}.`;
        void music.playAlbum(album);
      }
    } else if ('platter' in a) go('wall');
  };
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const keys: Record<string, StationName> = { '1': 'room', '2': 'pit', '3': 'tv', '4': 'jukebox', '5': 'wall' };
    if (keys[e.key]) go(keys[e.key]);
    if (e.key === 'c' || e.key === 'C') tv.nextChannel();
  });

  // Front door.
  if (returning === 'signed-in') $('door-note').textContent = 'Spotify is connected. Knock to come back in.';
  if (returning === 'error') $('door-note').textContent = 'Spotify sign-in did not finish. Knock to come in; you can try again at the jukebox.';
  $('knock').addEventListener('click', () => {
    tv.unlock();
    void music.unlock();
    $('door').classList.add('open');
    $('hud').hidden = false;
    go(returning === 'signed-in' ? 'jukebox' : 'room');
    setTimeout(() => { $('door').hidden = true; }, reducedMotion ? 0 : 650);
  }, { once: true });

  // Frame loop.
  const tmp = new THREE.Vector3();
  renderer.setAnimationLoop((t) => {
    pos.lerp(goal.pos, 0.06); look.lerp(goal.look, 0.06);
    camera.position.copy(pos); camera.lookAt(tmp.copy(look));
    tv.tick();
    panel.tick(t);
    renderer.render(room.scene, camera);
    if (tv.css3d) cssRenderer.render(cssScene, camera);
  });

  // Hooks for the headless smoke test.
  const screenOf = (o: THREE.Object3D) => {
    const v = o.getWorldPosition(new THREE.Vector3()).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  };
  (window as unknown as { pit: object }).pit = {
    go, tv, music, wall, get station() { return station; },
    sleeveOnScreen: (i: number) => screenOf(room.sleeves[i]),
  };
}

void main();
