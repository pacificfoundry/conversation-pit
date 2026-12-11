import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';

/**
 * A lava lamp: metal base and cap, tinted glass, and wax blobs that rise, merge
 * and sink. The wax is a marching-cubes metaball field, rebuilt a few times a second.
 */

interface Colors { wax: number; liquid: number; body: number }

const BLOBS = 5;
const BASE_H = 0.18, GLASS_H = 0.3, CAP_H = 0.08;

export class LavaLamp {
  readonly group = new THREE.Group();
  readonly light: THREE.PointLight;
  private wax: MarchingCubes;
  private seeds = Array.from({ length: BLOBS }, (_, i) => ({ speed: 0.08 + 0.05 * ((i * 7) % 5) / 4, phase: i * 1.9, wobble: 0.6 + i * 0.37 }));
  private last = -1;

  constructor(c: Colors) {
    const V = (x: number, y: number) => new THREE.Vector2(x, y);
    const body = new THREE.MeshPhongMaterial({ color: c.body, shininess: 90 });
    // Base flares out at the floor, narrows to meet the glass.
    this.group.add(new THREE.Mesh(new THREE.LatheGeometry([V(0, 0), V(0.11, 0), V(0.1, 0.03), V(0.055, BASE_H), V(0, BASE_H)], 32), body));
    // Glass: widest a third of the way up, narrow at the top.
    const glass = new THREE.Mesh(
      new THREE.LatheGeometry([V(0.055, 0), V(0.08, GLASS_H * 0.35), V(0.07, GLASS_H * 0.7), V(0.04, GLASS_H)], 32),
      new THREE.MeshBasicMaterial({ color: c.liquid, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
    );
    glass.position.y = BASE_H; glass.renderOrder = 2; this.group.add(glass);
    const cap = new THREE.Mesh(new THREE.LatheGeometry([V(0.04, 0), V(0.018, CAP_H), V(0, CAP_H)], 24), body);
    cap.position.y = BASE_H + GLASS_H; this.group.add(cap);

    const waxMat = new THREE.MeshLambertMaterial({ color: c.wax, emissive: c.wax, emissiveIntensity: 0.55 });
    this.wax = new MarchingCubes(28, waxMat, false, false, 6000);
    this.wax.isolation = 30;
    // The field spans -1..1 locally; squeeze it into the glass.
    this.wax.scale.set(0.068, GLASS_H / 2, 0.068);
    this.wax.position.y = BASE_H + GLASS_H / 2;
    this.group.add(this.wax);

    this.light = new THREE.PointLight(c.wax, 1.6, 2.8, 1.5);
    this.tick(0);
  }

  /** t in milliseconds. Rebuilds the wax about 20 times a second. */
  tick(t: number, still = false): void {
    if (this.last >= 0 && (still || t - this.last < 50)) return;
    this.last = t;
    const s = t / 1000;
    const f = this.wax;
    f.reset();
    this.seeds.forEach((b, i) => {
      // Rise and fall on a slow cycle; drift a little sideways.
      const y = 0.14 + 0.72 * (0.5 - 0.5 * Math.cos(s * b.speed + b.phase));
      const x = 0.5 + 0.07 * Math.sin(s * 0.21 * b.wobble + i);
      const z = 0.5 + 0.07 * Math.cos(s * 0.17 * b.wobble + i * 2);
      f.addBall(x, y, z, 0.8 + 0.15 * (i % 3), 12);
    });
    f.addBall(0.5, 0.0, 0.5, 2.4, 12); // the pool of wax at the bottom
    f.update();
  }
}
