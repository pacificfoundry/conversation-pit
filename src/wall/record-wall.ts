import * as THREE from 'three';
import type { RecordInfo } from './catalog';
import { CRATES, SLOTS_PER_ROW } from './crates';
import { loadImage, sleeveBack, sleeveFront } from '../turntable/textures';
import { woodMat } from '../scene/woods';

/**
 * The record wall: walnut ledges on the back wall, one row per crate, with
 * 12-inch sleeves (31.5 cm) leaning on them, covers out. Real size, like the
 * turntable, so a record pulled from its sleeve fits the platter.
 */

export const SLEEVE = 0.315;
const WALL_Z = -5.93;
const COL_STEP = 0.38;
const ROW_Y = [2.42, 1.96, 1.5];
const LEAN = -0.07;

export interface Slot {
  index: number;
  row: number;
  sleeve: THREE.Mesh;
  record?: RecordInfo;
  home: { position: THREE.Vector3; quaternion: THREE.Quaternion };
}

const edgeMat = new THREE.MeshLambertMaterial({ color: 0xd9ccb0 });

/** A small engraved brass plate for the front of a ledge, sized to its text. */
function plaque(text: string): THREE.Mesh {
  const c = document.createElement('canvas');
  const g0 = c.getContext('2d')!;
  const font = 'bold 32px Georgia, "Times New Roman", serif';
  g0.font = font;
  const label = text.toUpperCase();
  c.width = Math.ceil(g0.measureText(label).width + 48); c.height = 48;
  const g = c.getContext('2d')!;
  const brass = g.createLinearGradient(0, 0, 0, 48);
  brass.addColorStop(0, '#e3c477'); brass.addColorStop(0.5, '#b8913a'); brass.addColorStop(1, '#8a6a26');
  g.fillStyle = brass; g.fillRect(0, 0, c.width, 48);
  g.strokeStyle = 'rgba(60,40,10,.6)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, c.width - 3, 45);
  g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillStyle = 'rgba(255,240,200,.5)'; g.fillText(label, c.width / 2, 26);
  g.fillStyle = '#2a1a0c'; g.fillText(label, c.width / 2, 25);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const h = 0.036;
  return new THREE.Mesh(new THREE.PlaneGeometry((h * c.width) / c.height, h), new THREE.MeshLambertMaterial({ map: t }));
}

export class RecordWall {
  readonly group = new THREE.Group();
  readonly slots: Slot[] = [];

  constructor(clickables: THREE.Object3D[]) {
    const walnut = woodMat('walnut', 3.2, 0.1);
    const x0 = -((SLOTS_PER_ROW - 1) * COL_STEP) / 2;
    ROW_Y.forEach((y, row) => {
      const ledgeY = y - SLEEVE / 2 - 0.012;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(SLOTS_PER_ROW * COL_STEP + 0.1, 0.02, 0.1), walnut);
      ledge.position.set(0, ledgeY, WALL_Z + 0.05); this.group.add(ledge);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(SLOTS_PER_ROW * COL_STEP + 0.1, 0.04, 0.012), walnut);
      lip.position.set(0, ledgeY + 0.007, WALL_Z + 0.1); this.group.add(lip);
      const label = plaque(CRATES[row]?.label ?? '');
      label.position.set(0, ledgeY + 0.007, WALL_Z + 0.1065);
      this.group.add(label);

      for (let col = 0; col < SLOTS_PER_ROW; col++) {
        const index = row * SLOTS_PER_ROW + col;
        const mats = [edgeMat, edgeMat, edgeMat, edgeMat, new THREE.MeshLambertMaterial({ color: 0x24150b }), new THREE.MeshLambertMaterial({ color: 0xe9dcc2 })];
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(SLEEVE, SLEEVE, 0.004), mats);
        sleeve.position.set(x0 + col * COL_STEP, y + 0.004, WALL_Z + 0.04);
        sleeve.rotation.x = LEAN;
        sleeve.userData.action = { record: index };
        sleeve.visible = false;
        clickables.push(sleeve);
        this.group.add(sleeve);
        this.slots.push({ index, row, sleeve, home: { position: sleeve.position.clone(), quaternion: sleeve.quaternion.clone() } });
      }
    });
  }

  /** Fill a row with records; slots beyond the list stay empty. */
  setRow(row: number, records: RecordInfo[]): void {
    for (let col = 0; col < SLOTS_PER_ROW; col++) {
      const slot = this.slots[row * SLOTS_PER_ROW + col];
      slot.record = records[col];
      slot.sleeve.visible = !!slot.record;
      if (slot.record) void this.paint(slot);
    }
  }

  slotOf(r: RecordInfo): Slot | undefined { return this.slots.find((s) => s.record === r); }

  /** Redraw a sleeve after its cover or track list arrives. */
  async paint(slot: Slot): Promise<void> {
    const r = slot.record;
    if (!r) return;
    const img = r.cover ? await loadImage(r.cover) : null;
    if (slot.record !== r) return;
    const mats = slot.sleeve.material as THREE.MeshLambertMaterial[];
    mats[4].map?.dispose(); mats[5].map?.dispose();
    mats[4].map = sleeveFront(r, img); mats[4].color.set(0xffffff); mats[4].needsUpdate = true;
    mats[5].map = sleeveBack(r); mats[5].color.set(0xffffff); mats[5].needsUpdate = true;
  }
}
