import * as THREE from 'three';
import type { Station, StationName } from './room';

/**
 * Floor pads: a soft amber pool of light on the floor at each place you can go,
 * like light from a downlight. Tap one to walk there. The pad you stand on is hidden.
 */

export interface Pads {
  group: THREE.Group;
  /** Invisible discs that catch taps, one per pad. */
  targets: THREE.Mesh[];
  show(current: StationName): void;
  hover(name: StationName | null): void;
  tick(t: number): void;
}

function poolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const fill = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  fill.addColorStop(0, 'rgba(255,214,150,0.55)'); fill.addColorStop(0.55, 'rgba(255,190,110,0.28)'); fill.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = fill; g.fillRect(0, 0, 256, 256);
  // A crisper ring near the edge, so it reads as a place to stand.
  g.strokeStyle = 'rgba(255,224,170,0.85)'; g.lineWidth = 5; g.filter = 'blur(1.5px)';
  g.beginPath(); g.arc(128, 128, 92, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildPads(scene: THREE.Scene, stations: Record<StationName, Station>): Pads {
  const group = new THREE.Group(); group.name = 'pads'; scene.add(group);
  const tex = poolTexture();
  const glowGeo = new THREE.PlaneGeometry(0.8, 0.8);
  const hitGeo = new THREE.CircleGeometry(0.42, 24);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const pads = new Map<StationName, { glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; hit: THREE.Mesh; phase: number }>();
  const targets: THREE.Mesh[] = [];
  let i = 0;
  for (const [name, st] of Object.entries(stations) as [StationName, Station][]) {
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    glow.rotation.x = -Math.PI / 2; glow.position.copy(st.pad).y += 0.004; glow.renderOrder = 2;
    glow.raycast = () => {};
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.rotation.x = -Math.PI / 2; hit.position.copy(st.pad).y += 0.01;
    hit.userData.action = { go: name };
    hit.userData.pad = name;
    group.add(glow, hit);
    targets.push(hit);
    pads.set(name, { glow, hit, phase: i++ * 1.3 });
  }
  let current: StationName | null = null, hovered: StationName | null = null;
  return {
    group, targets,
    show(name) {
      current = name;
      for (const [n, p] of pads) { p.glow.visible = p.hit.visible = n !== name; }
    },
    hover(name) { hovered = name; },
    tick(t) {
      for (const [n, p] of pads) {
        if (n === current) continue;
        const on = n === hovered;
        p.glow.material.opacity = on ? 1 : 0.55 + 0.15 * Math.sin(t * 1.6 + p.phase);
        p.glow.scale.setScalar(on ? 1.12 : 1);
      }
    },
  };
}
