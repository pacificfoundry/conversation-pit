import * as THREE from 'three';

/**
 * The room's bounce light: photograph the lit room once from head height over the
 * pit and use that as the environment, so varnish, brass and glass reflect the room
 * itself and shadows are filled with its warm light rather than flat grey.
 *
 * The photograph is taken with plain matte stand-ins: one cheap shader for every
 * opaque surface, each in its texture's average colour, no shadows, and nothing
 * see-through. The room's own seventy shaders would take twenty seconds to build on
 * a slow machine just for this; the reflections are blurred, so nobody can tell.
 */

const avg = new Map<unknown, THREE.Color>();
const probe = document.createElement('canvas');
probe.width = probe.height = 4;
const pctx = probe.getContext('2d', { willReadFrequently: true });

/** The average colour of a texture's image (white if it cannot be read). */
function averageOf(t: THREE.Texture | null | undefined): THREE.Color {
  const img = t?.image as CanvasImageSource | undefined;
  if (!img || !pctx) return new THREE.Color(1, 1, 1);
  let c = avg.get(img);
  if (!c) {
    c = new THREE.Color(1, 1, 1);
    try {
      pctx.clearRect(0, 0, 4, 4);
      pctx.drawImage(img, 0, 0, 4, 4);
      const d = pctx.getImageData(0, 0, 4, 4).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = (d.length / 4) * 255;
      // The image is sRGB; the material colour is linear.
      c.setRGB(r / n, g / n, b / n, THREE.SRGBColorSpace);
    } catch { /* unreadable: leave it white */ }
    avg.set(img, c);
  }
  return c;
}

export function captureRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const meshes = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const hidden: THREE.Object3D[] = [];
  const standIns = new Map<string, THREE.MeshLambertMaterial>();
  const standIn = (m: THREE.Material): THREE.Material | null => {
    if (m instanceof THREE.MeshBasicMaterial) return m.transparent ? null : m;
    if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshPhongMaterial)) return null;
    if (m.transparent || m.alphaMap || !m.visible) return null;
    const color = m.color.clone().multiply(averageOf(m.map));
    const glow = m.emissive.clone().multiply(averageOf(m.emissiveMap)).multiplyScalar(m.emissiveIntensity);
    const key = `${color.getHexString()}${glow.getHexString()}${m.side}`;
    let s = standIns.get(key);
    if (!s) { s = new THREE.MeshLambertMaterial({ color, emissive: glow, side: m.side }); standIns.set(key, s); }
    return s;
  };
  scene.traverse((o) => {
    if ((o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine) { if (o.visible) { hidden.push(o); } return; }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material || !mesh.visible) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const swapped = list.map(standIn);
    if (swapped.some((x) => !x)) { hidden.push(mesh); return; }
    meshes.set(mesh, mesh.material);
    mesh.material = Array.isArray(mesh.material) ? (swapped as THREE.Material[]) : swapped[0]!;
  });
  for (const o of hidden) o.visible = false;
  const shadows = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  const y = scene.position.y;
  scene.position.y = -1.25; scene.updateMatrixWorld(true);
  const env = pmrem.fromScene(scene, 0.03, 0.05, 30).texture;
  scene.position.y = y; scene.updateMatrixWorld(true);
  renderer.shadowMap.enabled = shadows;
  for (const [mesh, m] of meshes) mesh.material = m;
  for (const o of hidden) o.visible = true;
  for (const s of standIns.values()) s.dispose();
  pmrem.dispose();
  return env;
}
