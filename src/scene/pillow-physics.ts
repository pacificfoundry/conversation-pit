import * as CANNON from 'cannon-es';

/**
 * Physics for the loose pillows in the pit (cannon-es). The pit is built from
 * static pieces that match the room's furniture: the shag floor, a ring of seat
 * cushions, the tufted back, the stone rim and rug around it, the step down and
 * the coffee table. Pillows are light boxes with heavy damping, so they flop
 * and slump rather than bounce. They can be tossed, or held and thrown.
 *
 * Kept free of three.js so it can be tested on its own.
 */

/** Heights and radii of the pit, in metres (pit centre at the origin). */
export const PIT = {
  floor: -0.63, // top of the shag in the pit
  seatTop: -0.27,
  seatIn: 2.13,
  backIn: 2.76,
  backTop: 0.16,
  wall: 3.0,
  floorOut: 0.07, // top of the rim stones and rug outside
  roomR: 5.9,
};

export interface PillowSpec {
  /** Width, height and thickness at the middle (the pillow faces +z). */
  size: [number, number, number];
  mass: number;
  pos: [number, number, number];
  quat: [number, number, number, number];
}

export interface PillowPose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; still: boolean }

const STEP = 1 / 60;

export class PitPhysics {
  readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0), allowSleep: true });
  readonly bodies: CANNON.Body[] = [];
  private homes: PillowSpec[] = [];
  private hand = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 });
  private handTarget = new CANNON.Vec3();
  private joint: CANNON.PointToPointConstraint | null = null;
  private heldIndex = -1;
  private fabric = new CANNON.Material('fabric');
  /** A tossed pillow slips free of what it was resting on for its first moments in the air. */
  private slick = new CANNON.Material('slick');
  private airborne: number[] = [];
  private rand: () => number;
  /** Frame time not yet simulated: the world only ever steps a whole STEP. */
  private acc = 0;
  private tmpP = new CANNON.Vec3();
  private tmpQ = new CANNON.Quaternion();

  constructor(gap: number, seed = 7) {
    let s = seed >>> 0;
    this.rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const w = this.world;
    w.broadphase = new CANNON.SAPBroadphase(w);
    (w.solver as CANNON.GSSolver).iterations = 12;
    w.defaultContactMaterial.friction = 0.6;
    w.addContactMaterial(new CANNON.ContactMaterial(this.fabric, this.fabric, { friction: 0.75, restitution: 0.02, contactEquationStiffness: 4e6, contactEquationRelaxation: 4 }));
    const solid = new CANNON.Material('solid');
    w.addContactMaterial(new CANNON.ContactMaterial(this.fabric, solid, { friction: 0.65, restitution: 0.04 }));
    for (const m of [this.fabric, solid]) w.addContactMaterial(new CANNON.ContactMaterial(this.slick, m, { friction: 0, restitution: 0.02 }));
    const fixed = (shape: CANNON.Shape, x: number, y: number, z: number, rotY = 0, mat = solid) => {
      const b = new CANNON.Body({ mass: 0, material: mat, type: CANNON.Body.STATIC });
      b.addShape(shape); b.position.set(x, y, z); b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotY);
      w.addBody(b);
      return b;
    };
    // Shag floor of the pit.
    const floor = new CANNON.Body({ mass: 0, material: this.fabric, type: CANNON.Body.STATIC });
    floor.addShape(new CANNON.Plane()); floor.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2); floor.position.y = PIT.floor;
    w.addBody(floor);
    // A ring of pieces round the seat (all but the way in), angle phi from +z towards +x.
    const ring = (r0: number, r1: number, y0: number, y1: number, a0: number, a1: number, n: number, mat = solid) => {
      for (let i = 0; i < n; i++) {
        const phi = a0 + ((a1 - a0) * (i + 0.5)) / n;
        const half = (Math.abs(a1 - a0) / n) * r1 * 0.5 * 1.08;
        const rc = (r0 + r1) / 2;
        fixed(new CANNON.Box(new CANNON.Vec3(half, (y1 - y0) / 2, (r1 - r0) / 2)), rc * Math.sin(phi), (y0 + y1) / 2, rc * Math.cos(phi), phi, mat);
      }
    };
    const a0 = gap / 2, a1 = Math.PI * 2 - gap / 2;
    ring(PIT.seatIn, PIT.backIn, -0.72, PIT.seatTop, a0, a1, 40, this.fabric); // seat cushions
    ring(PIT.backIn, PIT.wall, -0.72, PIT.backTop, a0, a1, 40, this.fabric); // tufted back
    ring(PIT.wall, PIT.roomR, -0.72, PIT.floorOut, 0, Math.PI * 2, 56); // pit wall, rim and rug
    fixed(new CANNON.Box(new CANNON.Vec3(0.7, 0.175, 0.25)), 0, -0.525, 2.72, 0, this.fabric); // the step down
    fixed(new CANNON.Cylinder(0.85, 0.85, 0.38, 20), 0, -0.7 + 0.19, 0); // coffee table
    this.hand.collisionResponse = false;
    w.addBody(this.hand);
  }

  /** Add a pillow at its place; returns its index. */
  add(spec: PillowSpec): number {
    const [w, h, d] = spec.size;
    const b = new CANNON.Body({
      mass: spec.mass, material: this.fabric,
      // Pillows are draggy: they slump and settle instead of skidding or spinning on.
      linearDamping: 0.32, angularDamping: 0.55,
      // Settled pillows go to sleep: below this speed they stop being simulated, so no twitching.
      sleepSpeedLimit: 0.1, sleepTimeLimit: 0.5,
    });
    // A knife-edge pillow is thinner at its edges than its middle: collide as a box
    // a little under the full thickness.
    b.addShape(new CANNON.Box(new CANNON.Vec3(w / 2 * 0.96, h / 2 * 0.96, d / 2 * 0.78)));
    b.position.set(...spec.pos); b.quaternion.set(...spec.quat);
    this.world.addBody(b);
    this.bodies.push(b); this.homes.push(spec); this.airborne.push(0);
    return this.bodies.length - 1;
  }

  /** Run the world forward (seconds), e.g. to let pillows settle before the first frame. */
  settle(seconds: number): void {
    for (let t = 0; t < seconds; t += STEP) this.world.step(STEP);
  }

  private moveHand(dt: number): void {
    if (!this.joint) return;
    // Ease the hand towards the pointer; the joint drags the pillow after it.
    const p = this.hand.position, k = Math.min(1, dt * 30);
    this.hand.velocity.set((this.handTarget.x - p.x) * k / dt, (this.handTarget.y - p.y) * k / dt, (this.handTarget.z - p.z) * k / dt);
  }

  /**
   * Advance by one frame's time. The world always steps exactly STEP and carries the
   * remainder to the next frame: a short leftover step makes the contact solver push
   * resting pillows apart hard (it corrects overlap over one step), and on a real
   * screen, where frame times wobble, that set them hopping. Poses are blended
   * between the last two steps so motion stays smooth on fast screens.
   */
  step(dt: number): void {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= STEP && n < 6) {
      this.moveHand(STEP);
      this.world.step(STEP);
      this.acc -= STEP; n++;
    }
    if (this.acc >= STEP) this.acc = 0; // too far behind: let it go rather than spiral
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (this.airborne[i] > 0 && (this.airborne[i] -= dt) <= 0) b.material = this.fabric;
      // Never let a throw get wild.
      const v = b.velocity.length(); if (v > 7) b.velocity.scale(7 / v, b.velocity);
      // Anything that escapes the room goes back to its place.
      const r = Math.hypot(b.position.x, b.position.z);
      if (b.position.y < -1.2 || b.position.y > 3.2 || r > PIT.roomR + 0.3) this.home(i);
    }
  }

  home(i: number): void {
    const b = this.bodies[i], s = this.homes[i];
    if (i === this.heldIndex) this.release();
    b.position.set(...s.pos); b.quaternion.set(...s.quat);
    b.previousPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion);
    b.velocity.setZero(); b.angularVelocity.setZero(); b.wakeUp();
  }

  /** A tap: the pillow flops over, a little way towards the middle of the pit. */
  toss(i: number): void {
    const b = this.bodies[i]; if (!b) return;
    const r = this.rand;
    const len = Math.hypot(b.position.x, b.position.z) || 1;
    const ang = (r() - 0.5) * 0.8, sp = 0.35 + r() * 0.35;
    const ux = -b.position.x / len, uz = -b.position.z / len;
    b.velocity.set((ux * Math.cos(ang) - uz * Math.sin(ang)) * sp, 1.3 + r() * 0.4, (ux * Math.sin(ang) + uz * Math.cos(ang)) * sp);
    b.angularVelocity.set((r() - 0.5) * 5, (r() - 0.5) * 2, (r() - 0.5) * 5);
    b.material = this.slick; this.airborne[i] = 0.2;
    b.wakeUp();
  }

  /** Take hold of pillow i at a point on it (world coordinates). */
  grab(i: number, p: { x: number; y: number; z: number }): void {
    const b = this.bodies[i]; if (!b) return;
    this.release();
    this.hand.position.set(p.x, p.y, p.z); this.hand.velocity.setZero();
    this.handTarget.set(p.x, p.y, p.z);
    const local = b.pointToLocalFrame(new CANNON.Vec3(p.x, p.y, p.z));
    this.joint = new CANNON.PointToPointConstraint(b, local, this.hand, new CANNON.Vec3(0, 0, 0), 40);
    this.world.addConstraint(this.joint);
    this.heldIndex = i;
    b.wakeUp();
  }

  /** Where the held pillow should go: kept inside the room and above the floors. */
  holdAt(p: { x: number; y: number; z: number }): void {
    if (!this.joint) return;
    let { x, z } = p; const r = Math.hypot(x, z);
    if (r > PIT.wall + 1.2) { x *= (PIT.wall + 1.2) / r; z *= (PIT.wall + 1.2) / r; }
    const minY = Math.hypot(x, z) < PIT.wall ? PIT.floor + 0.2 : PIT.floorOut + 0.2;
    this.handTarget.set(x, Math.min(1.6, Math.max(minY, p.y)), z);
  }

  release(): void {
    if (this.joint) this.world.removeConstraint(this.joint);
    this.joint = null; this.heldIndex = -1;
    this.hand.velocity.setZero();
  }

  get held(): number { return this.heldIndex; }

  pose(i: number): PillowPose {
    const b = this.bodies[i];
    // Between the last two steps, by how far this frame is into the next one.
    const t = Math.min(1, this.acc / STEP), p = this.tmpP, q = this.tmpQ;
    b.previousPosition.lerp(b.position, t, p);
    b.previousQuaternion.slerp(b.quaternion, t, q); q.normalize();
    return { x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, still: b.sleepState === CANNON.Body.SLEEPING || (b.velocity.length() < 0.02 && b.angularVelocity.length() < 0.05) };
  }
}

/** Back cushion and throw pillow sizes (w, h, thickness), as in decor.ts. */
export const BACK_CUSHION: [number, number, number] = [0.64, 0.46, 0.2];
export const THROW_PILLOW: [number, number, number] = [0.4, 0.4, 0.15];

const q = (axis: [number, number, number], a: number) => new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(...axis), a);
const quat = (c: CANNON.Quaternion): [number, number, number, number] => [c.x, c.y, c.z, c.w];

/**
 * Where the pillows start: back cushions round the seat leaning on the back, not
 * quite in line, a few slumped; throw pillows dropped about, one on the floor of
 * the pit and one on the step. Physics then lets them settle as they would.
 */
export function pillowLayout(gap: number): { kind: 'back' | 'throw'; spec: PillowSpec }[] {
  const out: { kind: 'back' | 'throw'; spec: PillowSpec }[] = [];
  const n = 18, span = Math.PI * 2 - gap - 0.3;
  for (let i = 0; i < n; i++) {
    const wob = ((i * 7) % 5) - 2, slump = i % 6 === 4;
    const phi = gap / 2 + 0.15 + (span * (i + 0.5)) / n + wob * 0.012;
    const lean = slump ? -0.75 : -0.22 - ((i * 3) % 4) * 0.03;
    const r = slump ? 2.5 : 2.58;
    const rot = q([0, 1, 0], phi + Math.PI).mult(q([1, 0, 0], lean)).mult(q([0, 0, 1], wob * 0.04 + (slump ? 0.3 : 0)));
    out.push({ kind: 'back', spec: { size: BACK_CUSHION, mass: 0.9, pos: [r * Math.sin(phi), -0.02, r * Math.cos(phi)], quat: quat(rot) } });
  }
  const throws: [number, number, number, number, number][] = [
    // phi, radius, height, tilt, spin
    [1.2, 2.35, -0.1, -0.5, 0.25],
    [2.4, 2.3, -0.1, -0.9, -0.4],
    [3.1, 2.4, -0.05, -0.4, 0.6],
    [4.0, 2.3, -0.1, -1.2, 0.2],
    [5.0, 2.35, -0.1, -0.6, -0.3],
    [2.0, 1.4, -0.45, -1.45, 0.9], // dropped on the floor of the pit
  ];
  for (const [phi, r, y, tilt, spin] of throws) {
    const rot = q([1, 0, 0], tilt).mult(q([0, 1, 0], phi + Math.PI + 0.3)).mult(q([0, 0, 1], spin));
    out.push({ kind: 'throw', spec: { size: THROW_PILLOW, mass: 0.45, pos: [r * Math.sin(phi), y, r * Math.cos(phi)], quat: quat(rot) } });
  }
  return out;
}
