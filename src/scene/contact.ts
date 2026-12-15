import * as THREE from 'three';

/**
 * Soft contact shadows: the darkening where furniture meets the floor and where
 * walls meet each other and the floor, which the lights' shadow maps are too
 * coarse to catch. Each is a blurred dark shape laid just above the surface.
 */

let blobTex: THREE.Texture | null = null;
/** A blurred rounded rectangle, white on black, for use as an alpha map. */
function blob(): THREE.Texture {
  if (blobTex) return blobTex;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.filter = 'blur(22px)';
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(S * 0.2, S * 0.2, S * 0.6, S * 0.6, S * 0.08); g.fill();
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

let edgeTex: THREE.Texture | null = null;
/** A gradient from dark at v = 0 to clear at v = 1, for along a wall. */
function edge(): THREE.Texture {
  if (edgeTex) return edgeTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, '#6a6a6a'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  edgeTex = new THREE.CanvasTexture(c);
  return edgeTex;
}

let acrossTex: THREE.Texture | null = null;
/** The same gradient running across (dark at u = 0), for up a corner. */
function edgeAcross(): THREE.Texture {
  if (acrossTex) return acrossTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 4;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 128, 0);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, '#6a6a6a'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 4);
  acrossTex = new THREE.CanvasTexture(c);
  return acrossTex;
}

const mat = (alpha: THREE.Texture, opacity: number) => new THREE.MeshBasicMaterial({
  color: 0x0a0604, alphaMap: alpha, transparent: true, opacity, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});

export function contactShadows(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group(); group.name = 'contact-shadows'; scene.add(group);
  const add = (m: THREE.Mesh) => { m.raycast = () => {}; m.userData.noShadow = true; m.renderOrder = 1; group.add(m); return m; };

  // Under furniture: footprint (centre, size), turned, and how dark.
  const under = (x: number, z: number, w: number, d: number, ry = 0, k = 0.55, y = 0.004) => {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w / 0.6 * 1.15, d / 0.6 * 1.15), mat(blob(), k)));
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, y, z);
  };
  under(0, -5.68, 3.0, 0.5, 0, 0.6);            // credenza under the record wall
  under(6.07, -4.66, 2.75, 0.55, 0, 0.6);       // bar counter
  under(5.0, -5.3, 0.55, 1.3, 0, 0.55);         // the bar's return
  under(6.62, -5.77, 2.65, 0.4, 0, 0.5);        // back bar
  under(3.3, -5.75, 1.0, 0.45, 0, 0.55);        // smoking cabinet
  under(7.13, 0.6, 0.6, 3.0, 0, 0.45);          // hearth
  for (const x of [5.4, 6.1, 6.8]) under(x, -4.0, 0.42, 0.42, 0, 0.4); // stools
  under(5.3, 1.95, 0.9, 0.9, 0, 0.5);           // fireside chair
  under(5.9, 1.6, 0.6, 0.5, 0, 0.4);            // its ottoman

  // Along the foot of each wall, and up each corner.
  const strip = (len: number, wide: number, x: number, z: number, ry: number, k: number) => {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(len, wide), mat(edge(), k)));
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, 0.003, z);
    // The plane's v runs across the strip: dark edge against the wall.
    return m;
  };
  // ry turns the strip so its dark edge lies against the wall: back, front, left, right.
  strip(16, 0.5, 0, -5.75, Math.PI, 0.5);
  strip(16, 0.5, 0, 5.75, 0, 0.5);
  strip(12, 0.5, -7.75, 0, -Math.PI / 2, 0.5);
  strip(12, 0.5, 7.75, 0, Math.PI / 2, 0.5);
  // Up each corner of the room, on both walls, dark into the corner.
  for (const [x0, z0] of [[-8, -6], [8, -6], [-8, 6], [8, 6]] as const) {
    const sx = Math.sign(x0), sz = Math.sign(z0);
    const both = mat(edgeAcross(), 0.35); both.side = THREE.DoubleSide;
    const a = add(new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.2), both));
    a.position.set(x0 - sx * 0.225, 1.6, z0 - sz * 0.004); a.rotation.y = x0 < 0 ? 0 : Math.PI;
    const b = add(new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.2), both));
    b.position.set(x0 - sx * 0.004, 1.6, z0 - sz * 0.225); b.rotation.y = z0 > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  return group;
}
