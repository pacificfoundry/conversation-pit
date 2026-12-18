import * as THREE from 'three';
import { BURN_MAX, CIGAR_LEN, CIGAR_R, CigarModel, freshCigar, Smoke, type Ashtray, type CigarState, type Cutter, type Humidor, type Lighter } from './cigar';
import { paintBack, paintFront, SIZE, X0, X1, Y0, Y1, type Grip } from './hand';

/**
 * The cigar, from the humidor to the ashtray. At the cabinet: open the humidor,
 * take a cigar (it is laid on the brass tray), cut it (the guillotine comes over
 * and snips the cap), light it (the lighter flips open, toasts the foot until it
 * catches, and snaps shut by itself). Then it is in your left hand: tap it to take
 * a draw, the coal brightens, you let the smoke out. Rest it in an ashtray (at the
 * fireside chair or in the pit) and it smoulders there until you pick it up.
 */

export type SmokeAct = 'humidor' | 'cigar' | 'cut' | 'light' | 'pickup' | 'ashtray';
export type Phase = 'none' | 'tray' | 'held' | 'resting';

export interface CabinetProps { group: THREE.Group; humidor: Humidor; cutter: Cutter; lighter: Lighter; split: number; tray: THREE.Vector3 }
export interface RestPlace { tray: Ashtray; label: string }

interface Anim { t: number; dur: number; step(k: number): void; done?(): void }

const ease = (k: number) => k * k * (3 - 2 * k);
const lerp = THREE.MathUtils.lerp;

/** The grip: fingers closed round a cigar a little above its head. */
const GRIP: Grip = { R: CIGAR_R, gy: 0.028, stem: false };

export class Smoking {
  phase: Phase = 'none';
  state: CigarState = freshCigar();
  lidOpen = false;
  /** Which ashtray the cigar is resting in, when it is resting. */
  restingAt: RestPlace | null = null;
  readonly clickables: THREE.Object3D[] = [];
  readonly roomSmoke = new Smoke(70, 900);
  readonly handSmoke = new Smoke(110, 900);
  private room = new CigarModel();
  private inHand = new CigarModel();
  /** Steps of the ritual, one after another. */
  private anims: Anim[] = [];
  /** Things that run alongside (a falling cap). */
  private free: Anim[] = [];
  private taken = -1;
  private rig = new THREE.Group();
  private hitBox: THREE.Mesh;
  private puffT = -1;
  private puffs = 0;
  private emitAcc = 0;
  private ndc = new THREE.Vector2(-0.74, -0.62);
  private base = new THREE.Vector3();
  private avoidRect: DOMRect | null = null;
  private W = 1; private H = 1;
  private bob = 0; private sway = 0;
  private enter = 0;
  private lidAngle = 0;
  private tmp = new THREE.Vector3();

  constructor(
    private scene: THREE.Scene,
    private props: CabinetProps,
    readonly places: RestPlace[],
    handScene: THREE.Scene,
    private handCamera: THREE.PerspectiveCamera,
    private reduced: boolean,
    private say: (s: string) => void,
  ) {
    // The cigar out of the box lives in the cabinet while it is being made ready.
    this.room.group.visible = false;
    // Turned on its own axis first, then tipped: so a turn in the flame rolls it, not swings it.
    this.room.group.rotation.order = 'ZYX';
    this.room.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.userData.action = { smoke: 'pickup' }; this.clickables.push(o); } });
    props.group.add(this.room.group);
    scene.add(this.roomSmoke.points);
    // Taps on the humidor, the cigars in it, the cutter and the lighter.
    for (const o of props.humidor.clickables) o.userData.action = { smoke: o.parent && props.humidor.cigars.some((c) => c.group === o.parent) ? 'cigar' : 'humidor' };
    props.cutter.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.userData.action = { smoke: 'cut' }; this.clickables.push(o); } });
    props.lighter.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.userData.action = { smoke: 'light' }; this.clickables.push(o); } });
    this.clickables.push(...props.humidor.clickables);
    places.forEach((p) => p.tray.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.userData.action = { smoke: 'ashtray' }; o.userData.ashtray = p; this.clickables.push(o); } }));

    // The left hand: the right hand's silhouette, mirrored, closed round the cigar.
    const cardGeo = new THREE.PlaneGeometry(SIZE, SIZE).translate((X0 + X1) / 2, (Y0 + Y1) / 2, 0);
    const tex = (c: HTMLCanvasElement) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
    const card = (c: HTMLCanvasElement) => new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.01 });
    const back = new THREE.Mesh(cardGeo, card(paintBack(GRIP, 1024))), front = new THREE.Mesh(cardGeo, card(paintFront(GRIP, 1024)));
    back.position.z = -(GRIP.R + 0.004); front.position.z = GRIP.R + 0.008;
    back.renderOrder = -1; front.renderOrder = 2; back.raycast = () => {}; front.raycast = () => {};
    const mirror = new THREE.Group(); mirror.scale.x = -1;
    mirror.add(back, front, this.inHand.group);
    this.hitBox = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitBox.position.set(-0.01, 0.06, 0);
    this.rig.add(mirror, this.hitBox);
    this.rig.visible = false;
    handScene.add(this.rig, this.handSmoke.points);
    this.update();
  }

  get holding(): boolean { return this.phase === 'held'; }
  get busy(): boolean { return this.anims.length > 0 || this.puffT >= 0; }

  /** The steps at the cabinet, for the panel: what is done and what is next. */
  steps(): { label: string; done: boolean }[] {
    const out = this.phase !== 'none' && this.phase !== 'tray';
    return [
      { label: 'Open the humidor', done: this.lidOpen || out || this.phase === 'tray' },
      { label: 'Take a cigar', done: this.phase !== 'none' },
      { label: 'Cut the cap', done: this.state.cut },
      { label: 'Light it', done: this.state.lit },
    ];
  }

  /** What the panel's main button would do now, or null. */
  nextLabel(): string | null {
    if (this.busy) return null;
    if (this.phase === 'held') return null;
    if (this.phase === 'resting') return null;
    if (this.phase === 'none') return this.lidOpen ? 'Take a cigar' : 'Open the humidor';
    if (!this.state.cut) return 'Cut it';
    if (!this.state.lit) return 'Light it';
    return null;
  }

  next(): void {
    if (this.busy) return;
    if (this.phase === 'none') { if (!this.lidOpen) this.humidor(); else this.take(); }
    else if (this.phase === 'tray') { if (!this.state.cut) this.cut(); else if (!this.state.lit) this.light(); }
  }

  act(a: SmokeAct, hitObject?: THREE.Object3D): void {
    if (a === 'humidor') { if (this.lidOpen && this.phase === 'none') this.take(); else this.humidor(); }
    else if (a === 'cigar') { if (!this.lidOpen) this.humidor(); else this.take(); }
    else if (a === 'cut') this.cut();
    else if (a === 'light') this.light();
    else if (a === 'pickup') this.pickUp();
    else if (a === 'ashtray') {
      const p = hitObject?.userData.ashtray as RestPlace | undefined;
      if (this.phase === 'held' && p) this.restIn(p);
      else if (this.phase === 'resting' && p === this.restingAt) this.pickUp();
      else this.say(this.phase === 'none' ? 'An ashtray. The cigars are in the humidor, in the smoking cabinet.' : 'An ashtray.');
    }
  }

  humidor(): void {
    if (this.busy) return;
    this.lidOpen = !this.lidOpen;
    this.say(this.lidOpen ? 'Five robustos in cedar. Tap one, or Take a cigar.' : 'The humidor is shut.');
  }

  take(): void {
    if (this.busy) return;
    if (this.phase === 'held') { this.say('You have one going already, in your left hand.'); return; }
    if (this.phase === 'resting') { this.say(`Your cigar is resting on ${this.restingAt?.label}.`); return; }
    if (this.phase === 'tray') { this.say('One is out on the tray, ready to cut.'); return; }
    if (!this.lidOpen) { this.humidor(); return; }
    // The cigar nearest the front comes out and is laid on the tray.
    const cigars = this.props.humidor.cigars;
    let k = cigars.length - 1; while (k >= 0 && !cigars[k].group.visible) k--;
    if (k < 0) k = cigars.length - 1;
    this.taken = k;
    const from = cigars[k].group;
    const c = this.room.group;
    this.state = freshCigar();
    this.phase = 'tray';
    from.updateWorldMatrix(true, false);
    this.props.group.updateWorldMatrix(true, false);
    const start = this.props.group.worldToLocal(from.getWorldPosition(new THREE.Vector3()));
    from.visible = false;
    c.visible = true; c.rotation.set(0, 0, -Math.PI / 2);
    const end = this.trayHead();
    this.run(0.9, (k2) => {
      const e = ease(k2);
      c.position.lerpVectors(start, end, e);
      c.position.y += Math.sin(Math.PI * e) * 0.08;
      c.rotation.x = Math.sin(Math.PI * e) * 0.4;
    }, () => this.say('A robusto on the tray. Cut the cap off: tap the cutter, or Cut it.'));
    this.update();
  }

  /** Where the cigar's head lies on the tray (cabinet space): lying left to right, foot towards the lighter. */
  private trayHead(): THREE.Vector3 {
    const t = this.props.tray;
    return new THREE.Vector3(t.x - CIGAR_LEN / 2, t.y + 0.012 + CIGAR_R, t.z + 0.028);
  }

  cut(): void {
    if (this.busy) return;
    if (this.phase !== 'tray') { this.say(this.phase === 'none' ? 'Take a cigar from the humidor first.' : 'That one is cut and lit.'); return; }
    if (this.state.cut) { this.say('It is cut. Light it: tap the lighter.'); return; }
    const cut = this.props.cutter, g = cut.group;
    const home = g.position.clone(), homeRot = g.rotation.clone();
    const head = this.trayHead();
    // Upright, hole facing along the cigar, over its head.
    const at = new THREE.Vector3(head.x + 0.005, head.y, head.z);
    this.run(0.6, (k) => {
      const e = ease(k);
      g.position.lerpVectors(home, at, e); g.position.y += Math.sin(Math.PI * e) * 0.05;
      g.rotation.set(lerp(homeRot.x, 0, e), lerp(homeRot.y, Math.PI / 2, e), 0);
    });
    this.run(0.22, (k) => cut.snip(ease(k)), () => { this.state.cut = true; this.update(); this.dropCap(head); });
    this.run(0.25, (k) => cut.snip(1 - ease(k)));
    this.run(0.6, (k) => {
      const e = ease(k);
      g.position.lerpVectors(at, home, e); g.position.y += Math.sin(Math.PI * e) * 0.05;
      g.rotation.set(lerp(0, homeRot.x, e), lerp(Math.PI / 2, homeRot.y, e), 0);
    }, () => this.say('A clean cut. Now light it: tap the lighter, or Light it.'));
  }

  /** The snipped cap falls onto the tray and is gone a moment later. */
  private dropCap(head: THREE.Vector3): void {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(CIGAR_R * 0.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5e3a1f, roughness: 0.7 }));
    cap.position.copy(head); cap.rotation.z = Math.PI / 2;
    this.props.group.add(cap);
    const y0 = head.y;
    this.free.push({ t: 0, dur: 1.4, step: (k) => { cap.position.y = Math.max(this.props.tray.y + 0.014, y0 - k * k * 0.4); cap.position.x = head.x - k * 0.01; }, done: () => { cap.removeFromParent(); cap.geometry.dispose(); } });
  }

  light(): void {
    if (this.busy) return;
    if (this.phase !== 'tray') { this.say(this.phase === 'none' ? 'Take a cigar from the humidor first.' : 'It is lit.'); return; }
    if (!this.state.cut) { this.say('Cut the cap off first, or it will not draw.'); return; }
    if (this.state.lit) return;
    const lt = this.props.lighter, g = lt.group, c = this.room.group;
    const home = g.position.clone(), homeRot = g.rotation.clone();
    const head = this.trayHead();
    // The cigar is lifted, foot tipped down; the lighter comes up under the foot.
    const lifted = head.clone().add(new THREE.Vector3(-0.03, 0.17, 0.02));
    const tip = -0.55;
    const footAt = (rz: number) => lifted.clone().add(new THREE.Vector3(Math.sin(-rz), Math.cos(rz), 0).multiplyScalar(CIGAR_LEN));
    const foot = footAt(-Math.PI / 2 + tip);
    const flameTip = new THREE.Vector3(-0.006, 0.04 + 0.045, 0); // in the lighter's space, open
    const lightAt = foot.clone().sub(flameTip).add(new THREE.Vector3(0, -0.004, 0));
    this.run(0.6, (k) => { const e = ease(k); c.position.lerpVectors(head, lifted, e); c.rotation.z = -Math.PI / 2 + tip * e; });
    this.run(0.6, (k) => { const e = ease(k); g.position.lerpVectors(home, lightAt, e); g.rotation.set(lerp(homeRot.x, 0, e), lerp(homeRot.y, 0, e), 0); });
    this.run(0.25, (k) => lt.set(ease(k), 0));
    // Strike: the flame, and the foot toasting as the cigar turns in it.
    this.run(2.2, (k) => {
      lt.set(1, 0.85 + 0.15 * Math.sin(k * 40));
      c.rotation.y = k * Math.PI * 1.5;
      this.state.lit = k > 0.35;
      this.state.heat = Math.min(1, k * 1.4);
      this.state.ash = 0;
      if (k > 0.3 && Math.random() < 0.5) this.roomSmoke.emit(this.props.group.localToWorld(foot.clone()), 1.2);
      this.update();
    });
    // It has caught: the lid snaps shut on its own and the lighter goes back.
    this.run(0.18, (k) => lt.set(1 - ease(k), 0), () => this.say('It has caught. The lighter snaps shut.'));
    this.run(0.55, (k) => { const e = ease(k); g.position.lerpVectors(lightAt, home, e); g.rotation.set(lerp(0, homeRot.x, e), lerp(0, homeRot.y, e), 0); });
    // Then into your left hand.
    this.run(0.5, (k) => { c.position.y = lifted.y + ease(k) * 0.25; c.position.z = lifted.z + ease(k) * 0.3; }, () => {
      c.visible = false; c.rotation.set(0, 0, -Math.PI / 2);
      this.phase = 'held'; this.enter = 0;
      this.say('Lit, and in your left hand. Tap it to take a draw. Rest it in an ashtray at the fireside chair or in the pit.');
      this.update();
    });
  }

  /** Take a draw: up to the lips, the coal flares, then let the smoke out. */
  puff(): void {
    if (this.phase !== 'held' || this.puffT >= 0 || this.anims.length) return;
    if (this.reduced) { this.draw(); this.exhale(); return; }
    this.puffT = 0;
  }

  private draw(): void {
    this.state.heat = 1;
    this.state.burnt = Math.min(BURN_MAX, this.state.burnt + 0.0032);
    this.state.ash += 0.0032;
    this.puffs++;
  }

  private exhale(): void {
    // Let out in front of your face, drifting off into the room.
    this.handSmoke.burst(new THREE.Vector3(0.02, -0.12, -0.42), new THREE.Vector3(0.05, 0.12, -1).normalize(), 24);
    if (this.state.burnt >= BURN_MAX) this.finish();
    else this.say(this.puffs === 1 ? 'A good draw. The coal glows; the smoke curls away.' : `${Math.round((1 - this.state.burnt / BURN_MAX) * 100)}% of the cigar left.`);
  }

  private finish(): void {
    this.say('Smoked down to the band. There are more in the humidor.');
    if (this.taken >= 0) this.props.humidor.cigars[this.taken].group.visible = true;
    this.taken = -1;
    this.phase = 'none'; this.restingAt = null; this.state = freshCigar();
    this.room.group.visible = false;
    this.update();
  }

  /** Set the cigar down in the nearest ashtray in reach (main.ts picks it). */
  restIn(p: RestPlace): void {
    if (this.phase !== 'held' || this.busy) return;
    this.phase = 'resting'; this.restingAt = p;
    const c = this.room.group;
    this.scene.attach(c);
    c.visible = true;
    this.placeResting();
    this.say(`Resting on ${p.label}. It keeps smouldering; tap it to pick it back up.`);
    this.update();
  }

  private placeResting(): void {
    const p = this.restingAt; if (!p) return;
    const c = this.room.group, u = p.tray.rest.inward;
    // The lit end over the bowl, the head out over the table, tipped a little down.
    const axis = u.clone().setY(0.12).normalize();
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    c.position.copy(p.tray.rest.pos).addScaledVector(axis, 0.035 - (CIGAR_LEN - this.state.burnt));
    c.position.y += CIGAR_R * 0.7;
  }

  pickUp(): void {
    if (this.phase !== 'resting' || this.busy) return;
    this.props.group.attach(this.room.group);
    this.room.group.visible = false;
    this.phase = 'held'; this.restingAt = null; this.enter = 0;
    this.say('Back in your left hand. Tap it to take a draw.');
    this.update();
  }

  /** A tap at these client coordinates lands on the left hand or the cigar. */
  hit(x: number, y: number): boolean {
    if (this.phase !== 'held' || !this.rig.visible) return false;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1), this.handCamera);
    return ray.intersectObject(this.hitBox, false).length > 0;
  }

  onScreen(): { x: number; y: number } {
    const p = this.inHand.ember.getWorldPosition(new THREE.Vector3()).project(this.handCamera);
    return { x: ((p.x + 1) / 2) * this.W, y: ((1 - p.y) / 2) * this.H };
  }

  avoid(rect: DOMRect | null): void { this.avoidRect = rect && rect.width > 0 ? rect : null; this.place(); }

  /** w, h: CSS pixels; pr: device pixels per CSS pixel; roomFov: the room camera's vertical field of view. */
  resize(w: number, h: number, pr: number, roomFov: number): void {
    this.W = w; this.H = h;
    const px = (fov: number) => (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    this.roomSmoke.setScale(px(roomFov));
    this.handSmoke.setScale(px(this.handCamera.fov));
    this.place();
  }

  private place(): void {
    let nx = this.ndc.x, ny = this.ndc.y;
    const r = this.avoidRect;
    if (r) {
      // A panel along the bottom (phones): sit above it.
      if (r.width > this.W * 0.6) ny = Math.max(ny, 1 - ((r.top - 40) / this.H) * 2 + 0.25);
    }
    const cam = this.handCamera;
    this.base.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    this.base.multiplyScalar(1.05 / -this.base.z).add(cam.position);
  }

  private run(dur: number, step: (k: number) => void, done?: () => void): void {
    this.anims.push({ t: 0, dur: this.reduced ? 0.001 : dur, step, done });
  }

  private update(): void {
    this.room.update(this.state);
    this.inHand.update(this.state);
    this.props.humidor.lid.rotation.x = -this.lidAngle;
  }

  tick(dt: number, moving: number, turning: number): void {
    // Animations run one after another.
    if (this.anims.length) {
      const a = this.anims[0];
      a.t += dt;
      a.step(Math.min(1, a.t / a.dur));
      if (a.t >= a.dur) { this.anims.shift(); a.done?.(); }
    }
    for (const b of this.free) { b.t += dt; b.step(Math.min(1, b.t / b.dur)); if (b.t >= b.dur) b.done?.(); }
    this.free = this.free.filter((b) => b.t < b.dur);
    // The humidor lid swings on its hinge.
    const target = this.lidOpen ? 1.75 : 0;
    this.lidAngle += (target - this.lidAngle) * (this.reduced ? 1 : 1 - Math.exp(-dt * 6));
    this.props.humidor.lid.rotation.x = -this.lidAngle;

    const s = this.state;
    if (s.lit) {
      // Between draws the coal cools to a dull glow and the cigar burns slowly on its own.
      s.heat = Math.max(0.12, s.heat - dt * 0.45);
      s.burnt = Math.min(BURN_MAX, s.burnt + dt * 0.00008);
      s.ash += dt * 0.00008;
      if (s.ash > 0.018) s.ash = 0.004; // the ash drops off
      // A thread of smoke off the coal.
      this.emitAcc += dt;
      const every = 0.28 / (0.6 + s.heat);
      while (this.emitAcc > every) {
        this.emitAcc -= every;
        if (this.phase === 'held' && this.rig.visible) this.handSmoke.emit(this.inHand.ember.getWorldPosition(this.tmp), 0.8 + s.heat);
        else if (this.room.group.visible) this.roomSmoke.emit(this.room.ember.getWorldPosition(this.tmp), 0.8 + s.heat);
      }
      if (this.phase === 'resting') { this.placeResting(); if (s.burnt >= BURN_MAX) this.finish(); }
      this.update();
    }
    this.roomSmoke.tick(dt);
    this.handSmoke.tick(dt);

    // The left hand.
    const held = this.phase === 'held';
    this.rig.visible = held;
    if (!held) return;
    this.enter = Math.min(1, this.enter + dt * 3);
    this.bob += dt * (4 + moving * 3) * Math.min(1, moving);
    this.sway += (THREE.MathUtils.clamp(-turning * 0.06, -0.04, 0.04) - this.sway) * Math.min(1, dt * 6);
    const r = this.rig;
    r.position.copy(this.base);
    r.position.y -= (1 - ease(this.enter)) * 0.25;
    r.position.x += this.sway + Math.sin(this.bob + 1.3) * 0.004 * Math.min(1, moving);
    r.position.y += Math.abs(Math.cos(this.bob + 1.3)) * 0.006 * Math.min(1, moving);
    r.lookAt(this.handCamera.position); r.rotateX(-0.12); r.rotateZ(-0.32 + this.sway * 2);
    if (this.puffT >= 0) {
      // Up to the lips (0.7 s), draw (0.7 s), down (0.6 s); the smoke goes out on the way down.
      this.puffT += dt;
      const t = this.puffT;
      const up = t < 0.7 ? ease(t / 0.7) : t < 1.4 ? 1 : t < 2.0 ? 1 - ease((t - 1.4) / 0.6) : 0;
      r.position.lerp(this.tmp.set(-0.02, -0.07, -0.3), up * 0.85);
      r.rotateZ(0.32 * up); r.rotateX(-1.15 * up);
      if (t >= 0.7 && !r.userData.drawn) { this.draw(); r.userData.drawn = true; }
      if (t >= 1.55 && !r.userData.out) { this.exhale(); r.userData.out = true; }
      if (t >= 2.0) { this.puffT = -1; r.userData.drawn = r.userData.out = false; }
    }
  }
}
