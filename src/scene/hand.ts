import * as THREE from 'three';
import type { Drink, GlassKind } from './drink';

/**
 * The drink in your hand: a hand and cuff in near-silhouette at the bottom right
 * of the view, holding the glass, drawn over the room with its own camera so it
 * stays put as you walk and look about. It sways a little as you move, and lifts
 * the glass to your lips when you tap it.
 */

export interface Hand {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  readonly held: Drink | null;
  hold(d: Drink): void;
  /** Let go of the drink (it is the caller's to put somewhere). */
  release(): Drink | null;
  /** A tap at these client coordinates lands on the glass or the hand. */
  hit(x: number, y: number): boolean;
  /** Raise the glass and take a sip. */
  sip(): void;
  readonly sipping: boolean;
  /** Where on screen the glass is (for tests and labels). */
  onScreen(): { x: number; y: number };
  /** Keep clear of a panel on screen: its rectangle, or null. */
  avoid(rect: DOMRect | null): void;
  resize(w: number, h: number): void;
  tick(dt: number, moving: number, turning: number): void;
}

// The silhouette is painted on two cards in hand space (metres, glass base at the
// origin): fingers on a card behind the glass, seen through it and peeking past its
// left edge; the thumb, hand, cuff and sleeve on a card in front.
export const X0 = -0.12, X1 = 0.3, Y0 = -0.3, Y1 = 0.12, SIZE = X1 - X0;
export type Grip = { R: number; gy: number; stem: boolean };
const GRIPS: Record<GlassKind, Grip> = {
  rocks: { R: 0.044, gy: 0.044, stem: false },
  highball: { R: 0.0335, gy: 0.072, stem: false },
  coupe: { R: 0.005, gy: 0.05, stem: true },
  martini: { R: 0.005, gy: 0.052, stem: true },
};

function card(px: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d')!;
  const S = px / SIZE;
  g.setTransform(S, 0, 0, -S, -X0 * S, Y1 * S);
  return { c, g };
}

/** Dark skin, lit along its upper-left edges by the lamps and the fire. */
function ink(g: CanvasRenderingContext2D, path: Path2D, x0: number, y0: number, x1: number, y1: number): void {
  const fill = g.createLinearGradient(x0, y1, x1, y0);
  fill.addColorStop(0, '#3b2517'); fill.addColorStop(0.5, '#25170e'); fill.addColorStop(1, '#130b06');
  g.fillStyle = fill; g.fill(path);
  g.save(); g.clip(path);
  const rim = g.createLinearGradient(x0, y1, x0 + (x1 - x0) * 0.6, y0 + (y1 - y0) * 0.4);
  rim.addColorStop(0, 'rgba(255,178,104,0.85)'); rim.addColorStop(0.55, 'rgba(230,140,70,0.35)'); rim.addColorStop(1, 'rgba(200,110,50,0)');
  g.strokeStyle = rim; g.lineJoin = 'round';
  g.lineWidth = 0.0042; g.stroke(path);
  g.globalAlpha = 0.35; g.lineWidth = 0.011; g.stroke(path);
  g.restore();
}

/** Fingers wrapped round the far side of the glass (or the stem). */
export function paintBack(grip: Grip, px: number): HTMLCanvasElement {
  const { c, g } = card(px);
  const { R, gy, stem } = grip;
  const th = [0.0172, 0.0178, 0.0164, 0.0138];
  const reach = stem ? [0.014, 0.017, 0.006, -0.004] : [0.006, 0.008, 0.004, -0.006];
  let y = gy + (stem ? 0.024 : 0.03);
  for (let i = 0; i < 4; i++) {
    const t = th[i], xr = R + 0.012, xl = -R - 0.002 - reach[i], drop = 0.004;
    const p = new Path2D();
    p.moveTo(xr, y);
    p.quadraticCurveTo((xr + xl) / 2, y + 0.0015, xl + t / 2, y - drop);
    p.arc(xl + t / 2, y - drop - t / 2, t / 2, Math.PI / 2, Math.PI * 1.5, false);
    p.quadraticCurveTo((xr + xl) / 2, y - t + 0.0015, xr, y - t);
    p.closePath();
    ink(g, p, xl, y - t - drop, xr, y);
    y -= t + 0.0012;
  }
  return c;
}

/** Thumb across the near side, the hand on the right, then wrist, cuff and sleeve off the corner. */
export function paintFront(grip: Grip, px: number): HTMLCanvasElement {
  const { c, g } = card(px);
  const { R, gy, stem } = grip;
  // Thumb: from the ball of the hand to a tip resting across the glass (or the stem).
  const B = stem ? [0.016, gy - 0.016] : [R - 0.006, gy - 0.014];
  const T = stem ? [-0.009, gy + 0.014] : [-0.16 * R, gy + 0.006];
  const dx = T[0] - B[0], dy = T[1] - B[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
  const nx = uy, ny = -ux; // right of the thumb's direction (it points left): its upper edge
  const wB = 0.0205, wT = 0.0168;
  const p = new Path2D();
  // Where the index finger turns behind the glass, then over the knuckle and the back of the hand.
  p.moveTo(R - 0.004, gy + 0.025);
  p.quadraticCurveTo(R - 0.001, gy + 0.034, R + 0.014, gy + 0.034);
  p.quadraticCurveTo(R + 0.034, gy + 0.033, R + 0.042, gy + 0.014);
  p.quadraticCurveTo(R + 0.058, gy - 0.016, R + 0.088, gy - 0.07);
  // The forearm and sleeve, out past the corner.
  p.lineTo(R + 0.2, gy - 0.25);
  p.lineTo(R + 0.24, gy - 0.4);
  p.lineTo(R + 0.08, gy - 0.4);
  p.quadraticCurveTo(R + 0.055, gy - 0.16, R + 0.036, gy - 0.088);
  // The ball of the thumb, up to the thumb's lower edge.
  p.quadraticCurveTo(R + 0.006, gy - 0.062, B[0] - nx * wB * 0.5 - 0.004, B[1] - ny * wB * 0.5 - 0.004);
  p.quadraticCurveTo(B[0] + dx * 0.55 - nx * wB * 0.47, B[1] + dy * 0.55 - ny * wB * 0.47, T[0] - nx * wT / 2, T[1] - ny * wT / 2);
  // The tip, then back along the top of the thumb to the web.
  const a0 = Math.atan2(-ny, -nx);
  p.arc(T[0], T[1], wT / 2, a0, a0 - Math.PI, true);
  p.quadraticCurveTo(B[0] + dx * 0.4 + nx * wB * 0.42, B[1] + dy * 0.4 + ny * wB * 0.42 + 0.002, R - 0.006, gy + 0.006);
  p.closePath();
  ink(g, p, T[0] - 0.01, gy - 0.12, R + 0.12, gy + 0.04);
  // The nail, a faint sheen near the tip.
  g.save();
  g.translate(T[0] + ux * 0.002 + nx * 0.003, T[1] + uy * 0.002 + ny * 0.003); g.rotate(Math.atan2(uy, ux));
  g.fillStyle = 'rgba(255,190,140,0.10)'; g.beginPath(); g.ellipse(0, 0, 0.0075, 0.0045, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  // A cream shirt cuff, then a brown corduroy sleeve, across the forearm.
  g.save(); g.clip(p);
  const ax = 0.42, ay = -0.908; // down the forearm
  const W0 = [R + 0.062, gy - 0.08];
  const band = (s0: number, s1: number, fill: string | CanvasGradient) => {
    const q = new Path2D();
    const at = (s: number, side: number) => [W0[0] + ax * s - ay * side, W0[1] + ay * s + ax * side] as const;
    const pts = [at(s0, -0.12), at(s0, 0.12), at(s1, 0.12), at(s1, -0.12)];
    q.moveTo(pts[0][0], pts[0][1]); for (const v of pts.slice(1)) q.lineTo(v[0], v[1]); q.closePath();
    g.fillStyle = fill; g.fill(q);
  };
  const cuffG = g.createLinearGradient(W0[0] - 0.04, W0[1], W0[0] + 0.05, W0[1] - 0.06);
  cuffG.addColorStop(0, '#d8c7a4'); cuffG.addColorStop(0.6, '#8f7d60'); cuffG.addColorStop(1, '#4a3d2c');
  band(0.062, 0.086, cuffG);
  const sl = g.createLinearGradient(W0[0] - 0.05, W0[1] - 0.08, W0[0] + 0.1, W0[1] - 0.2);
  sl.addColorStop(0, '#4a2412'); sl.addColorStop(0.5, '#2c140a'); sl.addColorStop(1, '#180b05');
  band(0.086, 0.5, sl);
  // Corduroy wales along the sleeve.
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.0016;
  for (let k = -0.1; k <= 0.1; k += 0.0045) {
    g.beginPath();
    g.moveTo(W0[0] + ax * 0.086 - ay * k, W0[1] + ay * 0.086 + ax * k);
    g.lineTo(W0[0] + ax * 0.5 - ay * k, W0[1] + ay * 0.5 + ax * k); g.stroke();
  }
  g.restore();
  // The edge of the cuff and sleeve catches the light too.
  g.save(); g.clip(p);
  g.strokeStyle = 'rgba(255,190,120,0.25)'; g.lineWidth = 0.003;
  g.beginPath(); g.moveTo(W0[0] + ax * 0.062 + ay * 0.12, W0[1] + ay * 0.062 - ax * 0.12); g.lineTo(W0[0] + ax * 0.062 - ay * 0.12, W0[1] + ay * 0.062 + ax * 0.12); g.stroke();
  g.restore();
  return c;
}

export function buildHand(reduced = false): Hand {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 5);
  // Lit like the room: warm from the lamps above and in front, a rim of firelight behind.
  scene.add(new THREE.HemisphereLight(0xffd9a0, 0x2a1408, 0.5));
  const key = new THREE.DirectionalLight(0xffc98a, 1.4); key.position.set(-0.4, 1, 0.6); scene.add(key);
  // A strong rim from behind and above: it draws the hand's outline against the room.
  const rim = new THREE.DirectionalLight(0xffa860, 3.2); rim.position.set(0.6, 0.8, -1); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffd0a0, 1.2); rim2.position.set(-0.8, 0.2, -0.6); scene.add(rim2);

  // The rig: the glass at its origin, the hand drawn round it.
  const rig = new THREE.Group(); scene.add(rig);
  const cardGeo = new THREE.PlaneGeometry(SIZE, SIZE).translate((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
  const cardMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.01 });
  const back = new THREE.Mesh(cardGeo, cardMat()), front = new THREE.Mesh(cardGeo, cardMat());
  back.renderOrder = -1; front.renderOrder = 2;
  back.raycast = () => {}; front.raycast = () => {};
  rig.add(back, front);
  // What a tap on the hand hits: the knuckles and the thumb, not the whole card.
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
  rig.add(hitBox);
  const cards = new Map<GlassKind, { back: THREE.CanvasTexture; front: THREE.CanvasTexture }>();
  /** The hand, shaped to the glass: fingers round a tumbler, or closed on a stem. */
  const shape = (kind: GlassKind) => {
    const grip = GRIPS[kind];
    let t = cards.get(kind);
    if (!t) {
      const px = 1024;
      const tex = (c: HTMLCanvasElement) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
      t = { back: tex(paintBack(grip, px)), front: tex(paintFront(grip, px)) };
      cards.set(kind, t);
    }
    (back.material as THREE.MeshBasicMaterial).map = t.back; (back.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (front.material as THREE.MeshBasicMaterial).map = t.front; (front.material as THREE.MeshBasicMaterial).needsUpdate = true;
    back.position.z = -(grip.R + 0.004);
    front.position.z = grip.R + 0.008;
    hitBox.position.set(grip.R + 0.02, grip.gy, 0);
  };

  const glassSlot = new THREE.Group(); rig.add(glassSlot);
  let held: Drink | null = null;
  let sipT = -1;
  // Placement on screen: the glass near the bottom right corner, the arm running off it.
  const ndc = new THREE.Vector2(0.72, -0.6);
  let avoidRect: DOMRect | null = null, W = 1, H = 1;
  const base = new THREE.Vector3();
  const place = () => {
    let nx = ndc.x, ny = ndc.y;
    if (avoidRect) {
      // Sit to the left of a panel on the right, or above one along the bottom.
      const wide = avoidRect.width > W * 0.6;
      if (wide) ny = Math.max(ny, 1 - ((avoidRect.top - 40) / H) * 2 + 0.25);
      else if (avoidRect.left < W * (1 + nx) / 2 + 80) { nx = ((avoidRect.left - 80) / W) * 2 - 1; ny = -0.72; }
    }
    const d = 1.05;
    base.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    base.multiplyScalar(d / -base.z).add(camera.position);
  };
  const ray = new THREE.Raycaster();
  let walk = 0, sway = 0;

  return {
    scene, camera,
    get held() { return held; },
    get sipping() { return sipT >= 0; },
    hold(d) {
      if (held) glassSlot.remove(held.group);
      held = d; d.group.position.set(0, 0, 0); d.group.rotation.set(0, 0, 0); d.body.position.set(0, 0, 0);
      glassSlot.add(d.group);
      // Tumblers are held round the glass, stemmed glasses by the stem.
      shape(d.recipe.glass);
      rig.visible = true;
    },
    release() {
      const d = held; if (!d) return null;
      glassSlot.remove(d.group); held = null; rig.visible = false; sipT = -1;
      return d;
    },
    hit(x, y) {
      if (!held || !rig.visible) return false;
      ray.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), camera);
      return ray.intersectObject(rig, true).length > 0;
    },
    // With reduced motion the glass stays put and the level just drops.
    sip() { if (held && sipT < 0 && !held.empty) { if (reduced) held.sip(); else sipT = 0; } },
    onScreen() {
      const p = new THREE.Vector3(0, 0.06, 0); glassSlot.localToWorld(p); p.project(camera);
      return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
    },
    avoid(rect) { avoidRect = rect && rect.width > 0 ? rect : null; place(); },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); place(); },
    tick(dt, moving, turning) {
      if (!held) { rig.visible = false; return; }
      rig.visible = true;
      // Walking bob and a lag as you turn, as an arm follows the body.
      walk += dt * (4 + moving * 3) * Math.min(1, moving);
      sway += (THREE.MathUtils.clamp(-turning * 0.06, -0.04, 0.04) - sway) * Math.min(1, dt * 6);
      rig.position.copy(base);
      rig.position.x += sway + Math.sin(walk) * 0.004 * Math.min(1, moving);
      rig.position.y += Math.abs(Math.cos(walk)) * 0.006 * Math.min(1, moving);
      // Turned to face you, tipped a little so you see into the glass.
      rig.lookAt(camera.position); rig.rotateX(-0.16); rig.rotateZ(0.05 + sway * 2);
      if (sipT >= 0) {
        // Up to the lips, tip, back down: about a second and a half.
        sipT += dt;
        const k = Math.min(1, sipT / 1.5), up = Math.sin(Math.PI * k);
        rig.position.lerp(new THREE.Vector3(0.0, -0.05, -0.2), up * 0.85);
        rig.rotation.x += up * 0.85; rig.rotation.y += up * 0.3;
        if (k > 0.45 && !rig.userData.sipped) { held.sip(); rig.userData.sipped = true; }
        if (k >= 1) { sipT = -1; rig.userData.sipped = false; }
      }
      held.update();
    },
  };
}
