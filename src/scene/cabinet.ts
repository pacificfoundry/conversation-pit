import * as THREE from 'three';
import { woodBox, woodMat } from './woods';
import { canvasTexture } from './textures';
import type { Decor } from './decor';
import { buildCutter, buildHumidor, buildLighter } from './cigar';
import type { CabinetProps } from './smoking';

/**
 * A walnut smoking cabinet against the back wall: closed cupboard below with a
 * brass "21+ ADULTS ONLY" plate, a glass-fronted case above lined in green felt.
 * Inside: a hookah with its hose coiled, a humidor of cigars with a cutter and a
 * lighter on a brass tray beside it, a glazed tobacco jar, and three pipes on a
 * rack. Tap the glass doors to open or close them; the cigar ritual is in smoking.ts.
 */

export const CABINET = { x: 3.3, z: -5.97, w: 1.0, d: 0.45, h: 1.75, split: 0.85 };

/** Leaning in to the open cabinet: close enough to see the humidor and the tray. */
export const CABINET_CLOSE = { pos: new THREE.Vector3(3.55, 1.3, -5.24), look: new THREE.Vector3(3.55, 0.84, -5.76) };

export interface Cabinet extends Decor {
  group: THREE.Group;
  clickables: THREE.Object3D[];
  props: CabinetProps;
  toggle(open?: boolean): void;
  readonly open: boolean;
}

const V = (x: number, y: number) => new THREE.Vector2(x, y);
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

export function buildCabinet(scene: THREE.Scene, reduced: boolean): Cabinet {
  const { w, d, h, split } = CABINET;
  const group = new THREE.Group(); group.name = 'cabinet';
  group.position.set(CABINET.x, 0, CABINET.z + d / 2); scene.add(group);
  const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent: THREE.Object3D = group): T => { o.position.set(x, y, z); parent.add(o); return o; };
  const clickables: THREE.Object3D[] = [];
  const brass = std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 });
  const felt = std({ color: 0x2c5236, roughness: 1 });

  // Lower cupboard.
  add(woodBox('walnut', w, split, d), 0, split / 2, 0);
  for (const s of [-1, 1]) {
    const door = add(woodBox('teak', w / 2 - 0.03, split - 0.14, 0.015), s * (w / 4), split / 2 - 0.01, d / 2 + 0.008);
    clickables.push(door);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8), brass), s * 0.05, split / 2 + 0.05, d / 2 + 0.025);
  }
  // The plate: engraved brass, screwed to the top rail.
  const plateTex = canvasTexture(512, 160, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#d8b45e'); gr.addColorStop(0.5, '#f0d488'); gr.addColorStop(1, '#b8923e');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6a4a14'; g.lineWidth = 6; g.strokeRect(12, 12, W - 24, H - 24);
    g.fillStyle = '#2a1a06'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 72px Georgia, serif'; g.fillText('21+', W * 0.17, H / 2 + 4);
    g.font = 'bold 40px Georgia, serif'; g.fillText('ADULTS ONLY', W * 0.64, H / 2 + 2);
    for (const [x, y] of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26]]) { g.fillStyle = '#8a6a2a'; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
  });
  const plate = add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.125, 0.004), [brass, brass, brass, brass, std({ map: plateTex, metalness: 0.7, roughness: 0.3 }), brass]), 0, split - 0.04, d / 2 + 0.018);
  clickables.push(plate);

  // Upper case: walnut frame, felt-lined back, a shelf on the right.
  const caseH = h - split, inner = w - 0.05;
  add(woodBox('walnut', 0.025, caseH, d - 0.04), -w / 2 + 0.0125, split + caseH / 2, -0.02);
  add(woodBox('walnut', 0.025, caseH, d - 0.04), w / 2 - 0.0125, split + caseH / 2, -0.02);
  add(woodBox('walnut', w + 0.04, 0.04, d), 0, h - 0.02, 0);
  add(woodBox('walnut', w + 0.07, 0.025, d + 0.03), 0, h + 0.012, 0.01); // crown
  add(new THREE.Mesh(new THREE.PlaneGeometry(inner, caseH - 0.04), felt), 0, split + caseH / 2 - 0.02, -d / 2 + 0.03);
  add(woodBox('walnut', inner / 2, 0.02, d - 0.1), inner / 4, split + 0.45, -0.04);
  add(new THREE.Mesh(new THREE.BoxGeometry(inner - 0.04, 0.008, 0.01), new THREE.MeshBasicMaterial({ color: 0xffc070, toneMapped: false })), 0, h - 0.046, d / 2 - 0.08);

  // Glass doors on the upper case, hinged at the outer edges.
  const glassMat = std({ color: 0xe0ece8, transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.1, envMapIntensity: 2, depthWrite: false });
  const frameMat = woodMat('walnut', 0.5, 0.9);
  const doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hinge = add(new THREE.Group(), s * (w / 2 - 0.02), split + caseH / 2 - 0.01, d / 2 - 0.01);
    const dw = w / 2 - 0.025, dh = caseH - 0.06;
    const pane = add(new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.06, dh - 0.06), glassMat), -s * dw / 2, 0, 0, hinge);
    clickables.push(pane);
    for (const [fw, fh, fx, fy] of [[dw, 0.03, -s * dw / 2, dh / 2 - 0.015], [dw, 0.03, -s * dw / 2, -dh / 2 + 0.015], [0.03, dh, -s * 0.015, 0], [0.03, dh, -s * (dw - 0.015), 0]] as const) {
      const f = add(new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.02), frameMat), fx, fy, 0, hinge);
      clickables.push(f);
    }
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8), brass), -s * (dw - 0.04), 0, 0.02, hinge);
    doors.push(hinge);
  }

  // The hookah: glass base half full of water, brass stem with rings, tray, clay bowl, hose.
  const hk = add(new THREE.Group(), -0.24, split, 0.0);
  const vaseMat = std({ color: 0x5aa0a8, transparent: true, opacity: 0.45, roughness: 0.04, metalness: 0.1, envMapIntensity: 2, depthWrite: false });
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.05, 0), V(0.085, 0.05), V(0.09, 0.09), V(0.07, 0.15), V(0.03, 0.2), V(0.026, 0.235), V(0.03, 0.24)], 36), vaseMat), 0, 0, 0, hk);
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0.004), V(0.05, 0.004), V(0.08, 0.05), V(0.086, 0.085), V(0.001, 0.085)], 30), std({ color: 0x8ac8d0, transparent: true, opacity: 0.35, roughness: 0.02 })), 0, 0, 0, hk);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.4, 16), brass), 0, 0.42, 0, hk);
  for (const [y, r] of [[0.255, 0.032], [0.3, 0.026], [0.37, 0.02], [0.46, 0.022], [0.55, 0.018]] as const) add(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), brass), 0, y, 0, hk).scale.y = 0.55;
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.07, 0), V(0.078, 0.012), V(0.072, 0.012), V(0.066, 0.004), V(0.001, 0.004)], 32), brass), 0, 0.57, 0, hk);
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.008, 0), V(0.016, 0), V(0.03, 0.04), V(0.036, 0.055), V(0.03, 0.058), V(0.001, 0.058)], 24), std({ color: 0x9a4a24, roughness: 0.85 })), 0, 0.6, 0, hk);
  add(new THREE.Mesh(new THREE.CircleGeometry(0.031, 24), std({ color: 0xc8c8c8, metalness: 0.9, roughness: 0.4 })), 0, 0.6585, 0, hk).rotation.x = -Math.PI / 2;
  // Hose: out of the stem's port, down to the cupboard top, coiled, mouthpiece last.
  const pts: THREE.Vector3[] = [V3(0.015, 0.33, 0.0), V3(0.06, 0.34, 0.03), V3(0.12, 0.28, 0.07), V3(0.15, 0.12, 0.1), V3(0.16, 0.025, 0.11)];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2 * 1.2; pts.push(V3(0.16 + Math.cos(a) * 0.065 - 0.065, 0.018 + i * 0.0012, 0.11 + Math.sin(a) * 0.065 * 0.6)); }
  pts.push(V3(0.06, 0.03, 0.15));
  add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.011, 10), std({ color: 0x2a3a5a, roughness: 0.55 })), 0, 0, 0, hk);
  const mouth = add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.12, 14), brass), 0.03, 0.035, 0.155, hk);
  mouth.rotation.set(0, 0, Math.PI / 2 - 0.2);

  // The cigars: a humidor in the middle, and on a brass tray to its right the
  // cutter and the lighter, with the tobacco jar behind.
  const humidor = buildHumidor();
  add(humidor.group, 0.07, split, 0.0);
  const trayAt = new THREE.Vector3(0.335, split, 0.085);
  const tray = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.12), brass), trayAt.x, split + 0.004, trayAt.z);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.004, 0.11), std({ color: 0x1e3a28, roughness: 1 })), trayAt.x, split + 0.009, trayAt.z); // a felt pad
  tray.userData.noShadow = true;
  const cutter = buildCutter();
  add(cutter.group, trayAt.x - 0.055, split + 0.013, trayAt.z - 0.03);
  cutter.group.rotation.set(-Math.PI / 2, 0, 0.3);
  const lighter = buildLighter();
  add(lighter.group, trayAt.x + 0.065, split + 0.011, trayAt.z - 0.035);
  lighter.group.rotation.set(0, -0.3, 0);
  const props: CabinetProps = { group, humidor, cutter, lighter, split, tray: new THREE.Vector3(trayAt.x, split, trayAt.z) };
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.05, 0), V(0.062, 0.05), V(0.06, 0.12), V(0.045, 0.135), V(0.045, 0.14), V(0.001, 0.14)], 30), std({ color: 0x5a3418, roughness: 0.25 })), 0.4, split, -0.08);
  add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.05, 0), V(0.05, 0.012), V(0.03, 0.03), V(0.012, 0.034), V(0.014, 0.05), V(0.001, 0.052)], 30), std({ color: 0x6a4020, roughness: 0.25 })), 0.4, split + 0.14, -0.08);

  // Three briar pipes resting on a walnut rack on the shelf, and a tin of pipe tobacco.
  const shelfY = split + 0.46;
  add(woodBox('walnut', 0.34, 0.02, 0.1), 0.24, shelfY + 0.01, 0.06);
  add(woodBox('walnut', 0.34, 0.06, 0.015), 0.24, shelfY + 0.05, 0.02);
  const briar = std({ color: 0x6a3418, roughness: 0.3 }), vulcanite = std({ color: 0x111111, roughness: 0.2 });
  for (let i = 0; i < 3; i++) {
    const p = add(new THREE.Group(), 0.13 + i * 0.11, shelfY + 0.02, 0.08);
    add(new THREE.Mesh(new THREE.LatheGeometry([V(0.001, 0), V(0.012, 0), V(0.018, 0.014), V(0.019, 0.045), V(0.013, 0.045), V(0.012, 0.01), V(0.001, 0.01)], 20), briar), 0, 0, 0, p);
    const stem = new THREE.CatmullRomCurve3([V3(0, 0.012, -0.012), V3(0, 0.02, -0.04), V3(0, 0.035, -0.07), V3(0, 0.045, -0.1)]);
    add(new THREE.Mesh(new THREE.TubeGeometry(stem, 16, 0.0055, 8), i === 1 ? briar : vulcanite), 0, 0, 0, p);
    p.rotation.y = (i - 1) * 0.12;
  }
  const tin = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.08), [brass, brass, std({ map: canvasTexture(256, 160, (g, W, H) => { g.fillStyle = '#1e3a5a'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8d8a8'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.fillText('PIPE', W / 2, H / 2 - 10); g.fillText('TOBACCO', W / 2, H / 2 + 30); }), metalness: 0.4, roughness: 0.45 }), brass, brass, brass]), 0.24, shelfY + 0.0325, -0.12);
  tin.rotation.y = 0.15;
  for (const o of [...clickables]) o.userData.action = { cabinet: true };

  // A warm puck light under the shelf, as in a display cabinet. It fades up with the
  // doors (its intensity changes, never its presence, so no shader rebuilds).
  const puck = new THREE.PointLight(0xffc890, 0, 1.3, 1.6);
  puck.position.set(0.05, split + 0.4, 0.12); group.add(puck);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.006, 20), std({ color: 0xfff0d0, emissive: 0xffd8a0, emissiveIntensity: 0.4 })), 0.05, split + 0.425, 0.12);

  let open = false, angle = 0;
  return {
    group, clickables, props,
    get open() { return open; },
    toggle(v) { open = v ?? !open; },
    tick(_t, dt) {
      const target = open ? 1.75 : 0;
      angle += (target - angle) * (reduced ? 1 : Math.min(1, dt * 4));
      doors[0].rotation.y = -angle; doors[1].rotation.y = angle;
      puck.intensity = 1.6 * (angle / 1.75);
    },
  };
}

function V3(x: number, y: number, z: number): THREE.Vector3 { return new THREE.Vector3(x, y, z); }
