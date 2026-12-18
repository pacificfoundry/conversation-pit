import * as THREE from 'three';
import { fabric } from './materials';
import { pillowGeometry, wearPillow } from './upholstery';
import { BACK_CUSHION, PitPhysics, pillowLayout, THROW_PILLOW, type PillowPose } from './pillow-physics';
import { PALETTE, type Decor } from './decor';

/**
 * The loose cushions in the pit: eighteen back cushions and six throw pillows in
 * wide-wale corduroy, each worn in its own way (wearPillow), lying where physics
 * lets them settle. Tap one to toss it; drag one to carry it and let go to throw it.
 */
export interface Pillows extends Decor {
  meshes: THREE.Mesh[];
  toss(i: number): void;
  grab(i: number, point: THREE.Vector3, camera: THREE.Camera): void;
  drag(ray: THREE.Ray): void;
  release(): void;
  readonly held: number;
  pose(i: number): PillowPose;
}

/** Corduroy that takes each pillow's wear from its vertex colours; piping a shade darker. */
const mats = new Map<string, THREE.Material[]>();
function wornCorduroy(color: number, w: number, h: number): THREE.Material[] {
  const key = `${color}:${w}:${h}`;
  if (!mats.has(key)) {
    const cloth = fabric('corduroy', color, w, h); cloth.vertexColors = true;
    const piping = fabric('corduroy', new THREE.Color(color).multiplyScalar(0.72).getHex(), 0.05, 2, true);
    mats.set(key, [cloth, piping]);
  }
  return mats.get(key)!;
}

export function buildPillows(scene: THREE.Scene, gap: number): Pillows {
  const physics = new PitPhysics(gap);
  // A calmer rhythm than a rainbow: the backs in two warm tones with cream between,
  // and only a few throws, so the eye rests (ma, the Japanese idea of empty space).
  const backColors = [PALETTE.rust, PALETTE.cream, PALETTE.mustard, PALETTE.cream];
  const throwColors = [PALETTE.avocado, PALETTE.cream, PALETTE.rust];
  const baseBack = pillowGeometry(...BACK_CUSHION), baseThrow = pillowGeometry(...THROW_PILLOW);
  const meshes: THREE.Mesh[] = [];
  let nBack = 0, nThrow = 0, seen = 0;
  for (const { kind, spec } of pillowLayout(gap)) {
    // Every third throw pillow only.
    if (kind !== 'back' && seen++ % 3 !== 0) continue;
    const [w, h, d] = spec.size;
    const color = kind === 'back' ? backColors[nBack++ % backColors.length] : throwColors[nThrow++ % throwColors.length];
    const i = physics.add(spec);
    const m = new THREE.Mesh(wearPillow(kind === 'back' ? baseBack : baseThrow, w, h, d, i + 11), wornCorduroy(color, w, h));
    m.userData.action = { pillow: i };
    m.userData.pillow = i;
    scene.add(m);
    meshes.push(m);
  }
  const sync = () => {
    meshes.forEach((m, i) => {
      const p = physics.pose(i);
      m.position.set(p.x, p.y, p.z);
      m.quaternion.set(p.qx, p.qy, p.qz, p.qw);
    });
  };
  // Let them fall into place before anyone comes in.
  physics.settle(3);
  sync();

  const plane = new THREE.Plane(), hit = new THREE.Vector3(), lift = new THREE.Vector3();
  return {
    meshes,
    toss: (i) => physics.toss(i),
    grab(i, point, camera) {
      // Carry it in the plane facing the camera, through where it was picked up.
      camera.getWorldDirection(hit);
      plane.setFromNormalAndCoplanarPoint(hit, point);
      physics.grab(i, point);
      // Lift it clear of its neighbours as it is picked up.
      lift.set(0, 0.18, 0);
      physics.holdAt({ x: point.x, y: point.y + lift.y, z: point.z });
    },
    drag(ray) {
      if (physics.held < 0 || !ray.intersectPlane(plane, hit)) return;
      physics.holdAt({ x: hit.x, y: hit.y + lift.y, z: hit.z });
    },
    release: () => physics.release(),
    get held() { return physics.held; },
    pose: (i) => physics.pose(i),
    tick(_t, dt) {
      physics.step(dt);
      sync();
    },
  };
}
