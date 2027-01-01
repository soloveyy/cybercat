import * as THREE from 'three';
import { HEX, RIVER_Z, col } from '../config';
import { boxAt, extrudeSide, merge, tint } from '../core/geo';

const HULL = new THREE.Color(0.05, 0.055, 0.07), DECK = new THREE.Color(0.1, 0.09, 0.09), GLASS = new THREE.Color(0.02, 0.03, 0.04), BOX = ['#7a2a12', '#0f3f52', '#4a1240', '#5a4210', '#143c2c'];
const WARM = new THREE.Color(2.2, 1.4, 0.6);
/** Скорость и расстояние от берега. */
const LINES = [{ v: 2.6, z: RIVER_Z + 56 }, { v: -2.1, z: RIVER_Z + 112 }, { v: 1.7, z: RIVER_Z + 168 }];
const SPAN = 420;

/** Баржи на Висле: идут мимо города с контейнерами и огнями. */
export class Barges {
  readonly group = new THREE.Group();
  /** Баржа поравнялась с котом на набережной. */
  onHorn: (x: number, z: number) => void = () => {};
  private x = [-60, 150, -260];
  private honked = [false, false, false];
  private meshes: THREE.InstancedMesh[];
  constructor() {
    const b = [
      tint(extrudeSide([[-23, 0.5], [-22, -1], [21, -1], [25.5, 1.9], [21, 1.5], [-23, 1.5]], 8.4, 0.2), HULL),
      tint(boxAt(7.6, 0.14, 42, 0, 1.56, -1), DECK),
      tint(boxAt(5.4, 3.4, 5.6, 0, 3.2, -18.6), HULL), tint(boxAt(4.4, 2.0, 4.0, 0, 5.8, -18.4), HULL), tint(boxAt(4.46, 0.9, 4.06, 0, 6.1, -18.4), GLASS), tint(boxAt(5.2, 0.16, 5, 0, 6.9, -18.4), DECK),
      tint(new THREE.CylinderGeometry(0.06, 0.08, 1.6, 6).translate(0, 7.6, -18.4), DECK), tint(new THREE.CylinderGeometry(0.34, 0.4, 2, 10).translate(1.6, 7.6, -20.6), HULL),
    ];
    const g = [
      tint(boxAt(4.5, 0.5, 0.06, 0, 6.12, -16.34), WARM), tint(boxAt(0.06, 0.5, 3.6, 2.25, 6.12, -18.4), WARM), tint(boxAt(0.06, 0.5, 3.6, -2.25, 6.12, -18.4), WARM),
      tint(boxAt(0.3, 0.3, 0.3, 0, 8.5, -18.4), new THREE.Color(6, 6, 5)), tint(boxAt(0.3, 0.3, 0.3, 4.1, 2, 20), new THREE.Color(0.2, 6, 1.4)), tint(boxAt(0.3, 0.3, 0.3, -4.1, 2, 20), new THREE.Color(6, 0.2, 0.1)),
    ];
    for (const s of [-1, 1]) g.push(tint(boxAt(0.06, 0.12, 43, s * 4.22, 1.3, -1), col(s > 0 ? HEX.cyan : HEX.ember, 2.2)), tint(boxAt(0.06, 0.08, 43, s * 4.22, 0.25, -1), col(HEX.magenta, 1.4)));
    // Контейнеры в два яруса.
    for (let r = 0; r < 5; r++)
      for (const s of [-1, 1])
        for (let y = 0; y < (r === 4 ? 1 : 2); y++) {
          if ((r * 5 + y * 3 + s) % 7 === 0) continue;
          const z = -11.5 + r * 6.5, x = s * 1.75, c = new THREE.Color(BOX[(r * 3 + y + (s > 0 ? 2 : 0)) % BOX.length]);
          b.push(tint(boxAt(3.2, 2.5, 6.1, x, 2.95 + y * 2.6, z), c));
          for (const e of [-3.02, 3.02]) b.push(tint(boxAt(3.26, 0.14, 0.1, x, 4.14 + y * 2.6, z + e), DECK));
          if ((r + y) % 2) g.push(tint(boxAt(0.05, 0.36, 2.6, x + s * 1.63, 3.1 + y * 2.6, z), col([HEX.amber, HEX.cyan, HEX.magenta][(r + y) % 3], 1.5)));
        }
    this.meshes = [new THREE.InstancedMesh(merge(b), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.5 }), 3), new THREE.InstancedMesh(merge(g), new THREE.MeshBasicMaterial({ vertexColors: true }), 3)];
    for (const m of this.meshes) (m.frustumCulled = false), this.group.add(m);
    this.update(0, 0, new THREE.Vector3());
  }
  update(dt: number, t: number, p: THREE.Vector3) {
    LINES.forEach((l, i) => {
      this.x[i] += l.v * dt;
      if (Math.abs(this.x[i]) > SPAN) (this.x[i] = -Math.sign(l.v) * SPAN), (this.honked[i] = false);
      _e.set(Math.sin(t * 0.5 + i) * 0.008, l.v > 0 ? Math.PI / 2 : -Math.PI / 2, Math.sin(t * 0.37 + i * 2) * 0.014);
      _m.compose(_p.set(this.x[i], Math.sin(t * 0.6 + i * 1.7) * 0.12, l.z), _q.setFromEuler(_e), _one);
      for (const m of this.meshes) m.setMatrixAt(i, _m);
      if (!this.honked[i] && p.z > RIVER_Z - 60 && Math.abs(p.x - this.x[i]) < 70) (this.honked[i] = true), this.onHorn(this.x[i], l.z);
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
