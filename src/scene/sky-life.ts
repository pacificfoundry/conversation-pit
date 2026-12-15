import * as THREE from 'three';
import { rng } from './textures';

/**
 * What moves in the night outside: clouds drifting across the Milky Way and lit
 * by the moon; the moon itself at tonight's real phase, crossing the window as
 * the night goes on; now and then a shooting star; once in a while an owl.
 * All of it is drawn live, so it never loops like a video would.
 */

// ---------- the moon's phase (pure, tested) ----------

/** A new moon: 6 Jan 2000, 18:14 UTC. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
export const SYNODIC_DAYS = 29.530588853;

/** Days since the last new moon, 0 to 29.53. */
export function moonAge(date: Date): number {
  const days = (date.getTime() - NEW_MOON_MS) / 86_400_000;
  return ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
}

/** Fraction of the moon's face that is lit, 0 (new) to 1 (full). */
export function moonLit(date: Date): number {
  return (1 - Math.cos((2 * Math.PI * moonAge(date)) / SYNODIC_DAYS)) / 2;
}

/** Waxing (growing, lit on the right as seen from the northern hemisphere) or waning. */
export function moonWaxing(date: Date): boolean {
  return moonAge(date) < SYNODIC_DAYS / 2;
}

/**
 * Where the moon stands in the window, from the clock: it crosses from left to right
 * over twelve hours and is highest in the middle. Bearing is relative to the window
 * (radians, + to the right); height is above the horizon (radians).
 */
export function moonPlace(date: Date): { bearing: number; height: number } {
  const h = date.getHours() + date.getMinutes() / 60;
  const p = (((h - 6) % 12) + 12) % 12 / 12;
  return { bearing: (p - 0.5) * 0.62, height: 0.24 + 0.24 * Math.sin(Math.PI * p) };
}

// ---------- drawing ----------

/** A grey moon: bright highlands, darker seas, a few rayed craters. */
function moonTexture(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(1969);
  g.fillStyle = '#cfcac0'; g.fillRect(0, 0, S, S);
  // The seas, roughly where they are on the near side.
  const maria: [number, number, number][] = [[0.36, 0.3, 0.13], [0.5, 0.36, 0.1], [0.62, 0.3, 0.09], [0.3, 0.48, 0.12], [0.44, 0.52, 0.08], [0.62, 0.46, 0.07], [0.27, 0.36, 0.08], [0.55, 0.6, 0.06]];
  for (const [x, y, rad] of maria) for (let k = 0; k < 14; k++) {
    const cx = (x + (r() - 0.5) * rad) * S, cy = (y + (r() - 0.5) * rad) * S, rr = rad * S * (0.35 + r() * 0.5);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
    gr.addColorStop(0, 'rgba(90,92,96,.32)'); gr.addColorStop(1, 'rgba(90,92,96,0)');
    g.fillStyle = gr; g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 160; i++) {
    const cx = r() * S, cy = r() * S, rr = 2 + r() ** 3 * 16;
    g.fillStyle = 'rgba(70,70,72,.22)'; g.beginPath(); g.arc(cx, cy, rr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,250,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(cx - 0.5, cy - 0.5, rr, 3.6, 5.6); g.stroke();
  }
  // Tycho, with its rays, low on the face.
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, len = 40 + r() * 140; g.strokeStyle = 'rgba(255,255,250,.08)'; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(S * 0.47, S * 0.78); g.lineTo(S * 0.47 + Math.cos(a) * len, S * 0.78 + Math.sin(a) * len); g.stroke(); }
  g.fillStyle = 'rgba(255,255,250,.6)'; g.beginPath(); g.arc(S * 0.47, S * 0.78, 6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function radialTexture(stops: [number, string][]): THREE.CanvasTexture {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** An owl seen from below, in four wingbeat frames side by side. */
function owlFrames(): THREE.CanvasTexture {
  const F = 256, c = document.createElement('canvas'); c.width = F * 4; c.height = F;
  const g = c.getContext('2d')!;
  g.fillStyle = '#05070a';
  const wing = (cx: number, cy: number, dir: number, lift: number) => {
    // Broad, rounded owl wing with a fringed trailing edge.
    const tipX = cx + dir * 118, tipY = cy - lift * 90;
    g.beginPath(); g.moveTo(cx, cy - 10);
    g.quadraticCurveTo(cx + dir * 60, cy - 26 - lift * 50, tipX, tipY);
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, x = tipX + (cx + dir * 14 - tipX) * t, y = tipY + (cy + 16 - tipY) * t + Math.sin(t * Math.PI) * 26;
      g.lineTo(x + dir * (k % 2 ? 4 : 0), y + (k % 2 ? 6 : 0));
    }
    g.closePath(); g.fill();
  };
  [0.9, 0.3, -0.55, 0.3].forEach((lift, i) => {
    const cx = F * i + F / 2, cy = F / 2 + 10;
    wing(cx, cy, -1, lift); wing(cx, cy, 1, lift);
    // Body, round head with ear tufts, a short square tail.
    g.beginPath(); g.ellipse(cx, cy + 4, 20, 34, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx, cy - 36, 19, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(cx - 15, cy - 46); g.lineTo(cx - 12, cy - 64); g.lineTo(cx - 5, cy - 50); g.fill();
    g.beginPath(); g.moveTo(cx + 15, cy - 46); g.lineTo(cx + 12, cy - 64); g.lineTo(cx + 5, cy - 50); g.fill();
    g.fillRect(cx - 12, cy + 30, 24, 20);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const CLOUD_FRAG = /* glsl */ `
varying vec3 vDir;
uniform float uTime, uCover, uMoonLight, uOctaves;
uniform vec3 uMoon;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { if (float(i) >= uOctaves) break; v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  if (d.y < 0.01) discard;
  // A flat layer of cloud overhead, seen in perspective: it bunches up towards the horizon.
  vec2 uv = d.xz / (d.y + 0.1) * 0.9 + vec2(uTime * 0.010, uTime * 0.0035);
  float n = fbm(uv);
  float c = smoothstep(uCover, uCover + 0.3, n);
  if (c < 0.003) discard;
  // Thinner edges catch the moonlight; the side towards the moon is brighter.
  float n2 = fbm(uv + normalize(uMoon.xz + 1e-4) * 0.08);
  float edge = clamp((n - n2) * 4.0 + 0.5, 0.0, 1.0);
  float toward = pow(max(dot(d, uMoon), 0.0), 6.0);
  vec3 col = vec3(0.035, 0.04, 0.052) + vec3(0.26, 0.28, 0.32) * uMoonLight * (0.25 + 0.5 * edge * (1.0 - c) + 1.6 * toward);
  float fade = smoothstep(0.01, 0.14, d.y);
  gl_FragColor = vec4(col, c * 0.9 * fade);
  #include <colorspace_fragment>
}`;

const MOON_VERT = /* glsl */ `
varying vec3 vN; varying vec2 vUv;
void main() { vN = normalize(mat3(modelMatrix) * normal); vUv = position.xy * 0.5 + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const MOON_FRAG = /* glsl */ `
varying vec3 vN; varying vec2 vUv;
uniform sampler2D uMap; uniform vec3 uSun;
void main() {
  float l = max(dot(normalize(vN), uSun), 0.0);
  // A soft terminator, and a trace of earthshine on the dark side.
  l = smoothstep(0.0, 0.18, l) * (0.55 + 0.45 * l);
  vec3 tex = texture2D(uMap, vUv).rgb;
  gl_FragColor = vec4(tex * (l * 1.25 + 0.022), 1.0);
  #include <colorspace_fragment>
}`;

export interface SkyLife {
  group: THREE.Group;
  /** For tests and pictures: a shooting star or an owl now, from part-way through (0 to 1). */
  shootNow(k?: number, hold?: boolean): void;
  owlNow(k?: number): void;
  readonly moon: { lit: number; waxing: boolean; bearing: number; height: number };
  readonly stars: number;
  readonly owls: number;
  tick(camera: THREE.Camera, dt: number, atWindow: boolean): void;
}

/** `out` is the direction the windows face (horizontal, world). */
export function buildSkyLife(out: THREE.Vector3, quality: 'hi' | 'lo', now = () => new Date()): SkyLife {
  const group = new THREE.Group(); group.name = 'sky-life';
  const r = rng(Date.now() & 0xffff);
  const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(out, up).normalize();
  /** A direction from a bearing (right of the window) and a height above the horizon. */
  const dirOf = (bearing: number, height: number, v = new THREE.Vector3()) =>
    v.copy(out).multiplyScalar(Math.cos(bearing)).addScaledVector(right, Math.sin(bearing)).multiplyScalar(Math.cos(height)).addScaledVector(up, Math.sin(height)).normalize();

  // Clouds.
  const cloudU = { uTime: { value: r() * 1000 }, uCover: { value: 0.52 }, uMoonLight: { value: 1 }, uMoon: { value: new THREE.Vector3(1, 0.3, 0) }, uOctaves: { value: quality === 'hi' ? 6 : 4 } };
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(42, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: cloudU, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: CLOUD_FRAG,
  }));
  clouds.renderOrder = -9.5; clouds.raycast = () => {}; group.add(clouds);

  // The moon, about four times its true size so it reads through a window, and its glow.
  const moonU = { uMap: { value: moonTexture() }, uSun: { value: new THREE.Vector3(0, 0, 1) } };
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.75, 48, 32), new THREE.ShaderMaterial({ uniforms: moonU, vertexShader: MOON_VERT, fragmentShader: MOON_FRAG, depthWrite: false, transparent: true }));
  // Drawn over its own glow (the dark limb hides the sky behind it), under the clouds.
  moon.renderOrder = -9.7; moon.raycast = () => {}; group.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture([[0, 'rgba(220,226,240,.5)'], [0.15, 'rgba(200,210,230,.18)'], [1, 'rgba(180,190,220,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(9); halo.renderOrder = -9.75; halo.raycast = () => {}; group.add(halo);

  // A shooting star: a short bright streak with a fading tail.
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  streakGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2));
  streakGeo.setIndex([0, 2, 1, 2, 3, 1]);
  const streakTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 16; const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(200,220,255,.35)'); gr.addColorStop(0.92, 'rgba(235,242,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(0, 3, 256, 10);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const streakMat = new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
  const streak = new THREE.Mesh(streakGeo, streakMat);
  streak.frustumCulled = false; streak.renderOrder = -9.6; streak.raycast = () => {}; group.add(streak);
  let shot: { a: THREE.Vector3; b: THREE.Vector3; t: number; dur: number; hold: boolean } | null = null;
  let nextShot = 4 + r() * 10, stars = 0;

  // The owl: a silhouette that flies past, in front of the trees.
  const owlTex = owlFrames(); owlTex.repeat.set(0.25, 1);
  const owl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ map: owlTex, transparent: true, depthWrite: false, alphaTest: 0.05, toneMapped: false }));
  owl.renderOrder = -7.5; owl.visible = false; owl.raycast = () => {}; group.add(owl);
  let flight: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; flap: number } | null = null;
  let nextOwl = 30 + r() * 40, owls = 0;

  const camPos = new THREE.Vector3(), tmp = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  let moonInfo = { lit: 0, waxing: true, bearing: 0, height: 0 };

  const launchStar = (k = 0, hold = false) => {
    const bearing = (r() - 0.5) * 0.7, height = 0.3 + r() * 0.35, ang = (r() - 0.5) * 1.6 + (r() < 0.5 ? 0 : Math.PI);
    dirOf(bearing, height, a);
    dirOf(bearing + Math.cos(ang) * 0.4, height - Math.abs(Math.sin(ang)) * 0.25 - 0.06, b);
    const dur = 0.7 + r() * 0.6;
    shot = { a: a.clone(), b: b.clone(), t: k * dur, dur, hold }; stars++;
  };
  const launchOwl = (k = 0) => {
    // Across the view, 14 to 20 m out, a few metres above the ground.
    const dist = 14 + r() * 6, side = r() < 0.5 ? -1 : 1, hgt = 4 + r() * 3;
    const base = new THREE.Vector3().copy(out).multiplyScalar(dist);
    const from = base.clone().addScaledVector(right, -side * 9).setY(hgt), to = base.clone().addScaledVector(right, side * 9).setY(hgt + (r() - 0.5) * 2);
    const dur = 3.6 + r() * 1.6;
    flight = { from, to, t: k * dur, dur, flap: 0 }; owls++;
  };

  return {
    group,
    shootNow: (k, hold) => launchStar(k, hold),
    owlNow: (k) => launchOwl(k),
    get moon() { return moonInfo; },
    get stars() { return stars; },
    get owls() { return owls; },
    tick(camera, dt, atWindow) {
      camera.getWorldPosition(camPos);
      const date = now();
      // The moon: placed by the clock, lit by tonight's phase.
      const lit = moonLit(date), waxing = moonWaxing(date), place = moonPlace(date);
      moonInfo = { lit, waxing, ...place };
      const md = dirOf(place.bearing, place.height, tmp);
      moon.position.copy(camPos).addScaledVector(md, 38);
      moon.lookAt(camPos);
      // The sun, as seen from the moon: behind us at full, behind the moon when new,
      // to the right while waxing.
      const toUs = md.clone().negate(), side = new THREE.Vector3().crossVectors(toUs, up).normalize().multiplyScalar(waxing ? -1 : 1);
      const phase = Math.acos(1 - 2 * lit); // 0 new .. pi full
      moonU.uSun.value.copy(toUs).multiplyScalar(-Math.cos(phase)).addScaledVector(side, Math.sin(phase)).normalize();
      halo.position.copy(moon.position);
      (halo.material as THREE.SpriteMaterial).opacity = 0.15 + 0.85 * lit;
      halo.visible = lit > 0.04;
      // Clouds drift; the moon lights them as bright as it is.
      clouds.position.copy(camPos);
      cloudU.uTime.value += dt;
      cloudU.uMoon.value.copy(md);
      cloudU.uMoonLight.value = 0.25 + 0.75 * lit;
      // Shooting stars: every so often, more often if you are at the window looking.
      nextShot -= dt;
      if (nextShot <= 0 && !shot) { launchStar(0); nextShot = atWindow ? 7 + r() * 14 : 20 + r() * 40; }
      if (shot) {
        if (!shot.hold) shot.t += dt;
        const k = shot.t / shot.dur;
        if (k >= 1) { shot = null; streakMat.opacity = 0; }
        else {
          const head = a.copy(shot.a).lerp(shot.b, k).normalize().multiplyScalar(39).add(camPos);
          const tail = b.copy(shot.a).lerp(shot.b, Math.max(0, k - 0.35)).normalize().multiplyScalar(39).add(camPos);
          const view = tmp.copy(head).sub(camPos).normalize();
          const across = new THREE.Vector3().subVectors(head, tail).cross(view).normalize().multiplyScalar(0.11);
          const p = streakGeo.attributes.position as THREE.BufferAttribute;
          p.setXYZ(0, tail.x - across.x, tail.y - across.y, tail.z - across.z); p.setXYZ(1, tail.x + across.x, tail.y + across.y, tail.z + across.z);
          p.setXYZ(2, head.x - across.x, head.y - across.y, head.z - across.z); p.setXYZ(3, head.x + across.x, head.y + across.y, head.z + across.z);
          p.needsUpdate = true;
          streakMat.opacity = Math.sin(Math.PI * k) * 0.95;
        }
      }
      // The owl: now and then, more often at the window.
      nextOwl -= dt;
      if (nextOwl <= 0 && !flight) { launchOwl(0); nextOwl = atWindow ? 25 + r() * 35 : 60 + r() * 90; }
      if (flight) {
        flight.t += dt;
        const k = flight.t / flight.dur;
        if (k >= 1) { flight = null; owl.visible = false; }
        else {
          owl.visible = true;
          owl.position.lerpVectors(flight.from, flight.to, k).add(new THREE.Vector3(0, Math.sin(k * 9) * 0.25, 0));
          owl.lookAt(camPos);
          // Beats in bursts, then glides with wings out.
          const beating = Math.sin(flight.t * 1.3) > -0.2;
          if (beating) flight.flap += dt * 3.2;
          const frame = beating ? Math.floor(flight.flap * 4) % 4 : 1;
          owlTex.offset.x = frame * 0.25;
          const dirX = tmp.copy(flight.to).sub(flight.from).dot(right) > 0 ? 1 : -1;
          owl.scale.x = dirX;
        }
      }
    },
  };
}
