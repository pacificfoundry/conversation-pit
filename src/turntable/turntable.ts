import * as THREE from 'three';
import { armSwing, bands as makeBands, radiusFor, RECORD_R, trackAt, OUTER, INNER, type Band } from './grooves';
import { loadImage, recordFace, sheenTexture, UNKNOWN_BANDS } from './textures';
import type { RecordInfo } from '../wall/catalog';

/**
 * A belt-drive turntable at real size (the plinth is about 46 x 36 cm).
 * Local axes: platter center at the origin, +x right, +z toward the listener.
 */

const PIVOT = new THREE.Vector2(0.175, -0.095); // tonearm pivot (x, z)
const D = PIVOT.length();
const L = 0.215; // pivot to stylus
const REST = (96 * Math.PI) / 180; // parked angle, off the record
const RPM33 = (33.333 / 60) * Math.PI * 2;
const TOP = 0.072; // record surface height above the plinth base

const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

export type DeckState = 'empty' | 'loaded' | 'playing';

export class Turntable {
  readonly group = new THREE.Group();
  /** Invisible disc over the record that catches taps and drags for the needle. */
  readonly needleTarget: THREE.Mesh;
  readonly startButton: THREE.Mesh;
  readonly platter = new THREE.Group();
  record?: RecordInfo;
  state: DeckState = 'empty';
  track = 0;
  private recordMesh: THREE.Mesh;
  private faceMat: THREE.MeshStandardMaterial;
  private arm = new THREE.Group();
  private armLift = 0.012; // raised while not playing
  private armAngle = REST;
  private armGoal = REST;
  private speed = 0;
  private b: Band[] = UNKNOWN_BANDS;
  private listeners: (() => void)[] = [];

  constructor() {
    const g = this.group;
    // Plinth: walnut with a brushed top plate.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.36), lam({ color: 0x5a3519 }));
    plinth.position.set(0.05, 0.025, 0.02); g.add(plinth);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.004, 0.34), std({ color: 0x9a948a, metalness: 0.6, roughness: 0.45 }));
    plate.position.set(0.05, 0.052, 0.02); g.add(plate);
    for (const [x, z] of [[-0.15, -0.13], [0.25, -0.13], [-0.15, 0.17], [0.25, 0.17]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.012, 16), lam({ color: 0x111111 }));
      foot.position.set(x, -0.006, z); g.add(foot);
    }

    // Platter with a rubber mat; it carries the record and spins.
    this.platter.position.y = 0.054; g.add(this.platter);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.014, 72), std({ color: 0xb8b4ac, metalness: 0.8, roughness: 0.3 }));
    rim.position.y = 0.007; this.platter.add(rim);
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.003, 72), lam({ color: 0x1a1a1a }));
    mat.position.y = 0.0155; this.platter.add(mat);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 12), std({ color: 0xdddddd, metalness: 0.9, roughness: 0.2 }));
    spindle.position.y = 0.025; this.platter.add(spindle);

    this.faceMat = std({ color: 0xffffff, roughness: 0.35, metalness: 0.1 });
    const edge = std({ color: 0x050505, roughness: 0.4 });
    this.recordMesh = new THREE.Mesh(new THREE.CylinderGeometry(RECORD_R, RECORD_R, 0.0016, 96), [edge, this.faceMat, edge]);
    this.recordMesh.position.y = TOP - 0.054;
    this.recordMesh.visible = false;
    this.platter.add(this.recordMesh);

    // Fixed sheen over the record so the light seems to stay put as it spins.
    const sheen = new THREE.Mesh(new THREE.CircleGeometry(RECORD_R * 0.99, 64), new THREE.MeshBasicMaterial({ map: sheenTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sheen.rotation.x = -Math.PI / 2; sheen.position.y = TOP + 0.0012; sheen.visible = false;
    sheen.name = 'sheen'; g.add(sheen);

    this.needleTarget = new THREE.Mesh(new THREE.CircleGeometry(RECORD_R + 0.01, 48), new THREE.MeshBasicMaterial({ visible: false }));
    this.needleTarget.rotation.x = -Math.PI / 2; this.needleTarget.position.y = TOP + 0.002;
    g.add(this.needleTarget);

    // Tonearm: base, pivot, arm tube, headshell, counterweight, and an arm rest.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.03, 24), std({ color: 0x2a2a2a, metalness: 0.5, roughness: 0.5 }));
    base.position.set(PIVOT.x, 0.068, PIVOT.y); g.add(base);
    this.arm.position.set(PIVOT.x, 0.102, PIVOT.y); g.add(this.arm);
    const chrome = std({ color: 0xd8d8d8, metalness: 0.95, roughness: 0.18 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, L - 0.02, 12), chrome);
    tube.rotation.z = Math.PI / 2; tube.position.x = (L - 0.02) / 2; this.arm.add(tube);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.018), std({ color: 0x222222, metalness: 0.4, roughness: 0.4 }));
    shell.position.set(L - 0.008, -0.004, 0); this.arm.add(shell);
    const stylus = new THREE.Mesh(new THREE.ConeGeometry(0.0025, 0.012, 8), std({ color: 0xc9a24a, metalness: 0.7, roughness: 0.3 }));
    stylus.rotation.x = Math.PI; stylus.position.set(L, -0.012, 0); this.arm.add(stylus);
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 20), chrome);
    weight.rotation.z = Math.PI / 2; weight.position.x = -0.04; this.arm.add(weight);
    const restPost = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.035, 8), std({ color: 0x333333 }));
    const restAt = new THREE.Vector2(PIVOT.x + L * 0.62 * Math.cos(REST), PIVOT.y + L * 0.62 * Math.sin(REST));
    restPost.position.set(restAt.x, 0.07, restAt.y); g.add(restPost);

    // Start/stop button, front-left of the plate.
    this.startButton = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 20), std({ color: 0xd0561c, roughness: 0.5 }));
    this.startButton.position.set(-0.14, 0.058, 0.16); g.add(this.startButton);
    const speedKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.01, 16), chrome);
    speedKnob.position.set(-0.1, 0.058, 0.16); g.add(speedKnob);
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private emit(): void { this.listeners.forEach((f) => f()); }

  get bands(): Band[] { return this.b; }

  /** World position of the record's resting place, for the hand-off animation. */
  recordAnchor(): THREE.Object3D { return this.recordMesh; }

  /** Put a record on the platter. The needle starts at track 1. */
  async load(r: RecordInfo): Promise<void> {
    this.record = r;
    this.b = r.tracks?.length ? makeBands(r.tracks.map((t) => t.durationMs)) : UNKNOWN_BANDS;
    this.track = 0;
    this.state = 'loaded';
    this.armGoal = REST;
    const img = r.cover ? await loadImage(r.cover) : null;
    if (this.record !== r) return;
    this.faceMat.map?.dispose();
    this.faceMat.map = recordFace(r, this.b, img);
    this.faceMat.needsUpdate = true;
    this.recordMesh.visible = true;
    this.group.getObjectByName('sheen')!.visible = true;
    this.emit();
  }

  /** Update the grooves once the track list arrives from Spotify. */
  async setTracks(r: RecordInfo): Promise<void> {
    if (this.record !== r || !r.tracks?.length) return;
    const keep = this.track;
    await this.load(r);
    this.track = Math.min(keep, this.b.length - 1);
    this.emit();
  }

  unload(): void {
    this.record = undefined;
    this.state = 'empty';
    this.recordMesh.visible = false;
    this.group.getObjectByName('sheen')!.visible = false;
    this.armGoal = REST;
    this.emit();
  }

  /** Move the needle over a groove, from a point on the record in world space. */
  needleTo(world: THREE.Vector3): void {
    if (this.state === 'empty') return;
    const p = this.group.worldToLocal(world.clone());
    const r = Math.hypot(p.x, p.z);
    this.cueTrack(trackAt(this.b, Math.min(OUTER, Math.max(INNER, r))));
  }

  /** Cue a track by number (0-based): swing the arm over its first groove. */
  cueTrack(i: number): void {
    if (this.state === 'empty') return;
    this.track = Math.max(0, Math.min(this.b.length - 1, i));
    this.armGoal = this.angleFor(radiusFor(this.b, this.track));
    this.emit();
  }

  setPlaying(on: boolean): void {
    if (this.state === 'empty') return;
    this.state = on ? 'playing' : 'loaded';
    if (on && this.armGoal === REST) this.armGoal = this.angleFor(radiusFor(this.b, this.track));
    if (!on) this.armGoal = REST;
    this.emit();
  }

  /** While playing, follow the music: which track, and how far through it. */
  follow(track: number, frac: number): void {
    if (this.state !== 'playing') return;
    if (track !== this.track) { this.track = track; this.emit(); }
    this.armGoal = this.angleFor(radiusFor(this.b, track, frac));
  }

  private angleFor(r: number): number {
    // Angle of the pivot-to-spindle direction, measured from +x toward +z.
    const toCenter = Math.atan2(-PIVOT.y, -PIVOT.x);
    return toCenter - armSwing(r, D, L);
  }

  tick(dt: number, reduced: boolean): void {
    const k = reduced ? 1 : Math.min(1, dt * 4);
    this.armAngle += (this.armGoal - this.armAngle) * k;
    this.arm.rotation.y = -this.armAngle;
    const down = this.state === 'playing' && Math.abs(this.armGoal - this.armAngle) < 0.02;
    this.armLift += ((down ? 0 : 0.012) - this.armLift) * k;
    this.arm.position.y = 0.09 + this.armLift; // stylus tip meets the record at TOP when lowered
    const target = this.state === 'playing' ? RPM33 : 0;
    this.speed += (target - this.speed) * Math.min(1, dt * (target ? 1.5 : 0.8));
    this.platter.rotation.y -= this.speed * dt; // clockwise seen from above
  }
}
