import * as THREE from 'three';

/** Minimal tweens for object poses, in each object's parent space. */

interface Pose { position?: THREE.Vector3; quaternion?: THREE.Quaternion; scale?: THREE.Vector3 }
interface Job {
  obj: THREE.Object3D;
  from: Required<Pose>;
  to: Pose;
  t0: number;
  dur: number;
  done: () => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Tweens {
  private jobs: Job[] = [];
  constructor(private reduced: boolean) {}

  to(obj: THREE.Object3D, to: Pose, ms = 600): Promise<void> {
    this.jobs = this.jobs.filter((j) => {
      if (j.obj !== obj) return true;
      j.done();
      return false;
    });
    return new Promise((done) => {
      this.jobs.push({
        obj, to, done, t0: performance.now(), dur: this.reduced ? 0 : ms,
        from: { position: obj.position.clone(), quaternion: obj.quaternion.clone(), scale: obj.scale.clone() },
      });
    });
  }

  get busy(): boolean { return this.jobs.length > 0; }

  update(now = performance.now()): void {
    this.jobs = this.jobs.filter((j) => {
      const t = j.dur ? Math.min(1, (now - j.t0) / j.dur) : 1;
      const k = ease(t);
      if (j.to.position) j.obj.position.lerpVectors(j.from.position, j.to.position, k);
      if (j.to.quaternion) j.obj.quaternion.slerpQuaternions(j.from.quaternion, j.to.quaternion, k);
      if (j.to.scale) j.obj.scale.lerpVectors(j.from.scale, j.to.scale, k);
      if (t >= 1) { j.done(); return false; }
      return true;
    });
  }
}

/** World pose of an object, expressed in another parent's local space. */
export function poseIn(parent: THREE.Object3D, worldPos: THREE.Vector3, worldQuat: THREE.Quaternion): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  parent.updateWorldMatrix(true, false);
  const inv = parent.matrixWorld.clone().invert();
  const m = new THREE.Matrix4().compose(worldPos, worldQuat, new THREE.Vector3(1, 1, 1)).premultiply(inv);
  const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(position, quaternion, s);
  return { position, quaternion };
}
