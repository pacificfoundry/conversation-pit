import * as THREE from 'three';
import { ink } from './hand';
import { CIGAR, Smoke, type Cigar } from './cigar';

/**
 * The cigar in your left hand: the hand in the same near-silhouette as the one
 * holding your drink, at the bottom left of the view, the cigar pinched between
 * thumb and fingers with its foot towards the room. It cuts and lights in your
 * hand: the cutter comes in and takes the cap, the lighter comes up under the foot,
 * toasts it until it catches, and goes out by itself. Tap the hand to draw on it:
 * the hand comes up, the foot glows, and you let the smoke out.
 */

export type CigarStep = 'cut' | 'light' | 'puff';

export interface CigarHand {
  readonly held: Cigar | null;
  hold(c: Cigar): void;
  /** Let go of the cigar (it is the caller's to put somewhere). */
  release(): Cigar | null;
  /** A tap at these client coordinates lands on the hand or the cigar. */
  hit(x: number, y: number): boolean;
  /** Take the cap off with the cutter (a copy of `cutter` is shown doing it). */
  cut(cutter: THREE.Object3D): boolean;
  /** Light it with the lighter (a copy is shown, which goes out on its own). */
  light(lighter: THREE.Object3D): boolean;
  /** Draw on it. */
  puff(): boolean;
  /** What it is busy with, if anything. */
  readonly busy: CigarStep | null;
  /** Called when a step finishes. */
  onDone: (step: CigarStep, ashDropped: boolean) => void;
  /** Where on screen the cigar is (for the rest button, tests and labels). */
  onScreen(): { x: number; y: number };
  avoid(rect: DOMRect | null): void;
  resize(w: number, h: number): void;
  tick(dt: number, moving: number, turning: number): void;
  readonly smoke: Smoke;
}

// The silhouette is painted on a card in hand space (metres, the pinch at the
// origin), in the drinking hand's manner, drawn over the cigar: where the thumb and
// the index finger cover it, it is pinched between them.
const X0 = -0.3, X1 = 0.12, Y0 = -0.3, Y1 = 0.12, SIZE = X1 - X0;
/** Which way the cigar points from the pinch: right, up a little, and away into the room. */
const AIM = new THREE.Vector3(0.6, 0.36, -0.72).normalize();
/** The head sits this far behind the pinch. */
const GRIP = 0.022;

function card(px: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d')!;
  const S = px / SIZE;
  g.setTransform(S, 0, 0, -S, -X0 * S, Y1 * S);
  return { c, g };
}

type P = [number, number];

/**
 * The hand seen from the thumb side, in one outline: the forearm up from the
 * corner, the back of the hand rising to the thumb, which lies along the top of the
 * cigar, the index finger curled under it from below, and the other three fingers
 * folded into the palm as a row of knuckles. Then the cuff and the sleeve.
 */
function paintFront(px: number): HTMLCanvasElement {
  const { c, g } = card(px);
  const p = new Path2D();
  p.moveTo(-0.36, -0.2);
  p.quadraticCurveTo(-0.2, -0.07, -0.125, 0.0); // the top of the forearm to the wrist
  p.quadraticCurveTo(-0.1, 0.03, -0.072, 0.037); // the back of the hand, rising to the thumb
  p.quadraticCurveTo(-0.032, 0.04, -0.006, 0.024); // along the top of the thumb
  p.quadraticCurveTo(0.008, 0.019, 0.014, 0.012); // the thumb's last joint, pressing down on the cigar
  p.quadraticCurveTo(0.019, 0.004, 0.011, 0.002); // round the thumb tip
  p.quadraticCurveTo(0.002, 0.0, -0.008, 0.002); // under the thumb, back to the web
  p.quadraticCurveTo(-0.014, -0.003, -0.006, -0.007); // the web dips to the index finger
  p.quadraticCurveTo(0.006, -0.009, 0.016, -0.005); // the top of the index, its tip against the cigar
  p.quadraticCurveTo(0.026, -0.008, 0.022, -0.018); // round the index tip
  p.quadraticCurveTo(0.01, -0.031, -0.012, -0.031); // under the curled index
  p.quadraticCurveTo(-0.017, -0.043, -0.031, -0.044); // middle finger's knuckle
  p.quadraticCurveTo(-0.036, -0.056, -0.05, -0.056); // ring finger's
  p.quadraticCurveTo(-0.055, -0.067, -0.069, -0.066); // little finger's
  p.quadraticCurveTo(-0.088, -0.078, -0.104, -0.082); // the heel of the hand
  p.quadraticCurveTo(-0.17, -0.16, -0.24, -0.36); // the underside of the forearm, off the corner
  p.lineTo(-0.36, -0.36);
  p.closePath();
  ink(g, p, -0.12, -0.09, 0.025, 0.04);
  // Creases where the fingers fold, faint, and a sheen on the thumbnail.
  g.save(); g.clip(p);
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.0018;
  for (const [x0, y0, x1, y1, cx, cy] of [[-0.012, -0.031, -0.03, -0.012, -0.028, -0.026], [-0.031, -0.044, -0.05, -0.026, -0.046, -0.04], [-0.05, -0.056, -0.068, -0.04, -0.064, -0.054]]) {
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
  }
  g.strokeStyle = 'rgba(255,170,100,0.18)'; g.lineWidth = 0.002;
  g.beginPath(); g.moveTo(-0.06, 0.03); g.quadraticCurveTo(-0.03, 0.032, -0.01, 0.02); g.stroke(); // light along the thumb
  g.fillStyle = 'rgba(255,190,140,0.12)'; g.beginPath(); g.ellipse(0.006, 0.016, 0.0065, 0.0035, -0.5, 0, Math.PI * 2); g.fill();
  // A cream cuff and the brown corduroy sleeve across the forearm.
  const ax = -0.63, ay = -0.776, W0: P = [-0.115, -0.04];
  const at = (s: number, side: number): P => [W0[0] + ax * s - ay * side, W0[1] + ay * s + ax * side];
  const band = (s0: number, s1: number, fill: string | CanvasGradient) => {
    const q = new Path2D(); const pts = [at(s0, -0.14), at(s0, 0.14), at(s1, 0.14), at(s1, -0.14)];
    q.moveTo(...pts[0]); for (const v of pts.slice(1)) q.lineTo(...v); q.closePath(); g.fillStyle = fill; g.fill(q);
  };
  const cuffG = g.createLinearGradient(W0[0] + 0.03, W0[1] + 0.03, W0[0] - 0.05, W0[1] - 0.08);
  cuffG.addColorStop(0, '#d8c7a4'); cuffG.addColorStop(0.6, '#8f7d60'); cuffG.addColorStop(1, '#4a3d2c');
  band(0.035, 0.06, cuffG);
  const sl = g.createLinearGradient(W0[0] + 0.03, W0[1] - 0.04, W0[0] - 0.12, W0[1] - 0.2);
  sl.addColorStop(0, '#4a2412'); sl.addColorStop(0.5, '#2c140a'); sl.addColorStop(1, '#180b05');
  band(0.06, 0.6, sl);
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.0016;
  for (let k = -0.14; k <= 0.14; k += 0.0045) { g.beginPath(); g.moveTo(...at(0.06, k)); g.lineTo(...at(0.6, k)); g.stroke(); }
  g.strokeStyle = 'rgba(255,190,120,0.25)'; g.lineWidth = 0.003;
  g.beginPath(); g.moveTo(...at(0.035, -0.14)); g.lineTo(...at(0.035, 0.14)); g.stroke();
  g.restore();
  return c;
}

/** On top of everything in the overlay, so a tool in the hand is never lost behind a card. */
function onTop(o: THREE.Object3D): THREE.Object3D {
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    const lift = (x: THREE.Material) => { const y = x.clone(); y.depthTest = false; return y; };
    // Keep a single material single: a list on a geometry without groups draws nothing.
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(lift);
    else if (mesh.material) mesh.material = lift(mesh.material);
    m.renderOrder = 4; m.raycast = () => {};
  });
  return o;
}

export function buildCigarHand(scene: THREE.Scene, camera: THREE.PerspectiveCamera, reduced = false): CigarHand {
  const rig = new THREE.Group(); rig.visible = false; scene.add(rig);
  const cardGeo = new THREE.PlaneGeometry(SIZE, SIZE).translate((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
  const tex = (cv: HTMLCanvasElement) => { const x = new THREE.CanvasTexture(cv); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  let painted = false;
  const frontMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, alphaTest: 0.01 });
  const front = new THREE.Mesh(cardGeo, frontMat);
  front.renderOrder = 2; front.position.z = 0.02; front.raycast = () => {};
  rig.add(front);
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(-0.04, -0.01, 0); rig.add(hitBox);
  // The cigar's own place in the hand: head just behind the pinch, pointing along AIM.
  const slot = new THREE.Group(); rig.add(slot);
  slot.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), AIM);
  slot.position.copy(AIM).multiplyScalar(-GRIP);
  // Smoke in the overlay: from the foot as you hold it, and what you breathe out.
  const smoke = new Smoke(72); scene.add(smoke.group);

  let held: Cigar | null = null;
  let busy: CigarStep | null = null, T = 0, ashDropped = false;
  let tool: THREE.Object3D | null = null, toolSrc: THREE.Object3D | null = null;
  const tools = new Map<THREE.Object3D, THREE.Object3D>();
  const capBits: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  const ndc = new THREE.Vector2(-0.66, -0.56);
  let avoidRect: DOMRect | null = null, W = 1, H = 1;
  const base = new THREE.Vector3();
  const place = () => {
    let ny = ndc.y;
    // Above a panel that runs along the bottom of the screen.
    if (avoidRect && avoidRect.width > W * 0.6) ny = Math.max(ny, 1 - ((avoidRect.top - 40) / H) * 2 + 0.25);
    base.set(ndc.x, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    base.multiplyScalar(1.05 / -base.z).add(camera.position);
  };
  const ray = new THREE.Raycaster();
  let walk = 0, sway = 0, emitT = 0, exhaleT = -1;
  const tmp = new THREE.Vector3(), v = new THREE.Vector3(), mouth = new THREE.Vector3(0.02, -0.1, -0.3);
  const done = (step: CigarStep) => { busy = null; T = 0; hand.onDone(step, ashDropped); ashDropped = false; };
  const showTool = (src: THREE.Object3D) => {
    let t = tools.get(src);
    if (!t) { t = onTop(src.clone(true)); t.rotation.set(0, 0, 0); t.position.set(0, 0, 0); tools.set(src, t); }
    toolSrc = src; src.visible = false;
    tool = t; slot.add(t); t.visible = true;
    return t;
  };
  const hideTool = () => { if (tool) { tool.removeFromParent(); tool = null; } if (toolSrc) { toolSrc.visible = true; toolSrc = null; } };

  const hand: CigarHand = {
    get held() { return held; },
    get busy() { return busy; },
    smoke,
    onDone: () => {},
    hold(c) {
      if (!painted) { frontMat.map = tex(paintFront(1024)); frontMat.needsUpdate = true; painted = true; }
      if (held) slot.remove(held.group);
      held = c; c.group.position.set(0, 0, 0); c.group.rotation.set(0, 0, 0);
      c.group.traverse((m) => { m.castShadow = false; });
      slot.add(c.group); rig.visible = true; c.update();
    },
    release() {
      const c = held; if (!c) return null;
      if (busy) { hideTool(); busy = null; }
      slot.remove(c.group); held = null; rig.visible = false;
      c.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
      return c;
    },
    hit(x, y) {
      if (!held || !rig.visible) return false;
      ray.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), camera);
      return ray.intersectObject(rig, true).length > 0;
    },
    cut(src) {
      if (!held || busy || held.burn.cut) return false;
      if (reduced) { held.burn.cut = true; held.update(); hand.onDone('cut', false); return true; }
      busy = 'cut'; T = 0;
      const t = showTool(src);
      // The cutter's mouth round the cigar, a few millimetres from the head.
      t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
      return true;
    },
    light(src) {
      if (!held || busy || !held.burn.cut || held.burn.lit) return false;
      if (reduced) { held.burn.lit = true; held.heat = 0.3; held.update(); hand.onDone('light', false); return true; }
      busy = 'light'; T = 0;
      showTool(src);
      return true;
    },
    puff() {
      if (!held || busy || !held.burn.lit || held.burn.spent) return false;
      if (reduced) { ashDropped = held.burn.puff(); held.heat = 1; held.update(); done('puff'); return true; }
      busy = 'puff'; T = 0;
      return true;
    },
    onScreen() {
      const p = new THREE.Vector3(CIGAR.L * 0.55, 0, 0); slot.localToWorld(p); p.project(camera);
      return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
    },
    avoid(rect) { avoidRect = rect && rect.width > 0 ? rect : null; place(); },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); place(); },
    tick(dt, moving, turning) {
      smoke.tick(dt);
      for (let i = capBits.length - 1; i >= 0; i--) {
        const b = capBits[i]; b.t += dt; b.v.y -= dt * 0.6; b.m.position.addScaledVector(b.v, dt);
        if (b.t > 0.9) { b.m.removeFromParent(); capBits.splice(i, 1); }
      }
      if (!held) { rig.visible = false; return; }
      rig.visible = true;
      const c = held;
      walk += dt * (4 + moving * 3) * Math.min(1, moving);
      sway += (THREE.MathUtils.clamp(-turning * 0.06, -0.04, 0.04) - sway) * Math.min(1, dt * 6);
      rig.position.copy(base);
      rig.position.x += sway + Math.sin(walk + 1) * 0.004 * Math.min(1, moving);
      rig.position.y += Math.abs(Math.cos(walk + 1)) * 0.006 * Math.min(1, moving);
      rig.lookAt(camera.position); rig.rotateX(-0.1); rig.rotateZ(-0.04 + sway * 2);
      let heatGoal = c.burn.lit ? 0.28 + Math.sin(performance.now() / 650) * 0.03 : 0;
      if (busy) T += dt;
      if (busy === 'cut' && tool) {
        // In from below, the blades close, the cap drops, the cutter goes.
        const k = Math.min(1, T / 0.35), out = T > 0.75 ? Math.min(1, (T - 0.75) / 0.35) : 0;
        tool.position.set(-0.003, -0.05 * (1 - k) - 0.06 * out, 0.02 * (1 - k));
        const close = THREE.MathUtils.clamp((T - 0.38) / 0.16, 0, 1) * (1 - out);
        tool.getObjectByName('blade-1')?.position.setX(-0.016 + close * 0.011);
        tool.getObjectByName('blade1')?.position.setX(0.016 - close * 0.011);
        if (T > 0.54 && !c.burn.cut) {
          c.burn.cut = true; c.update();
          const bit = new THREE.Mesh(new THREE.SphereGeometry(CIGAR.R * 0.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a341c, roughness: 0.7 }));
          bit.rotation.z = Math.PI / 2; bit.scale.y = 0.45; slot.add(bit); bit.position.set(-0.002, 0, 0);
          capBits.push({ m: bit, v: new THREE.Vector3(-0.04, 0.02, 0.01), t: 0 });
        }
        if (T > 1.15) { hideTool(); done('cut'); }
      } else if (busy === 'light' && tool) {
        // The lighter comes up under the foot, the flame toasts it until it catches,
        // then the lighter goes out by itself and drops away.
        const fx = c.footX, flame = tool.getObjectByName('flame') as THREE.Sprite | undefined;
        const k = Math.min(1, T / 0.4), out = T > 2.7 ? Math.min(1, (T - 2.7) / 0.4) : 0;
        tool.position.set(fx + 0.004, -0.085 - 0.03 * (1 - k) - 0.08 * out, 0.0);
        tool.quaternion.copy(slot.quaternion).invert(); // stand the lighter upright in the hand's view
        if (flame) {
          flame.visible = T > 0.45 && T < 2.65;
          flame.scale.set(0.016 + Math.sin(T * 40) * 0.002, 0.042 + Math.sin(T * 23) * 0.006, 1);
        }
        if (T > 0.45 && T < 2.65) heatGoal = Math.min(0.9, (T - 0.45) / 1.6);
        if (T > 1.1 && !c.burn.lit) c.burn.lit = true;
        if (T > 3.1) { hideTool(); done('light'); }
      } else if (busy === 'puff') {
        // Up to the lips, draw, down again; the smoke comes out as the hand drops.
        const up = T < 0.55 ? THREE.MathUtils.smoothstep(T, 0, 0.55) : T < 1.3 ? 1 : 1 - THREE.MathUtils.smoothstep(T, 1.3, 1.95);
        rig.position.lerp(mouth, up * 0.8);
        rig.rotateY(-up * 0.85); rig.rotateX(up * 0.35);
        if (T > 0.55 && T < 1.3) heatGoal = 1;
        if (T > 0.8 && !rig.userData.drawn) { ashDropped = c.burn.puff(); rig.userData.drawn = true; }
        if (T > 1.45 && exhaleT < 0) exhaleT = 0;
        if (T > 2.0) { rig.userData.drawn = false; done('puff'); }
      }
      // The ember follows the draw quickly, and cools slowly.
      c.heat += (heatGoal - c.heat) * Math.min(1, dt * (heatGoal > c.heat ? 6 : 1.5));
      c.burn.idle(dt);
      c.update();
      // A wisp from the foot while it burns, and the breath let out after a puff.
      emitT += dt;
      if (c.burn.lit && emitT > 0.13) {
        emitT = 0;
        c.group.localToWorld(c.tip(tmp));
        smoke.emit(tmp, v.set((Math.random() - 0.5) * 0.008, 0.04 + Math.random() * 0.015, 0), 0.006, 0.065, 2.6, 0.3);
      }
      if (exhaleT >= 0) {
        exhaleT += dt;
        // A few puffs a frame on a slow machine, so the cloud is as full at any frame rate.
        for (let n = Math.round(dt * 45 + Math.random() * 0.6); n > 0; n--) {
          tmp.set((Math.random() - 0.5) * 0.03, -0.075 + Math.random() * 0.02, -0.28);
          smoke.emit(tmp, v.set((Math.random() - 0.5) * 0.09, 0.025 + Math.random() * 0.03, -0.2 - Math.random() * 0.12), 0.05, 0.4, 3.0, 0.5);
        }
        if (exhaleT > 0.7) exhaleT = -1;
      }
    },
  };
  return hand;
}
