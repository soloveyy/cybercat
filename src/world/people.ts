import * as THREE from 'three';
import { NEON, NO_REFLECT, PITCH, col } from '../config';
import { damp, rng } from '../core/util';
import { merge, tint } from '../core/geo';
import type { CityMap } from './map';

interface Walker { x: number; z: number; axis: number; dir: number; v: number; off: number; ph: number; jump: number }

/** Прохожие под неоновыми зонтами. Перед скутером отпрыгивают. */
export class People {
  readonly group = new THREE.Group();
  private list: Walker[] = [];
  private body: THREE.InstancedMesh;
  private glow: THREE.InstancedMesh;
  private r = rng(512);
  constructor(private map: CityMap, n = 130) {
    const coat = new THREE.Color(1, 1, 1), dark = new THREE.Color(0.12, 0.12, 0.16), skin = new THREE.Color(0.55, 0.36, 0.26);
    const g = merge([
      tint(new THREE.CapsuleGeometry(0.075, 0.62, 2, 6).translate(0.09, 0.42, 0.06), dark), tint(new THREE.CapsuleGeometry(0.075, 0.62, 2, 6).translate(-0.09, 0.42, -0.06), dark),
      tint(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 10).scale(1, 1, 0.72).translate(0, 1.22, 0), coat), tint(new THREE.CylinderGeometry(0.22, 0.3, 0.42, 10).scale(1, 1, 0.8).translate(0, 0.84, 0), coat),
      tint(new THREE.SphereGeometry(0.2, 8, 5).scale(1.05, 0.6, 0.75).translate(0, 1.46, 0), coat), tint(new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.66, -0.02), coat), tint(new THREE.SphereGeometry(0.105, 7, 5).translate(0, 1.64, 0.06), skin),
      tint(new THREE.CapsuleGeometry(0.06, 0.5, 2, 6).rotateZ(-0.12).translate(-0.27, 1.14, 0), coat), tint(new THREE.CapsuleGeometry(0.055, 0.26, 2, 6).rotateX(-1.0).translate(0.24, 1.26, 0.08), coat),
      tint(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 5).translate(0.22, 1.6, 0.1), dark), tint(new THREE.ConeGeometry(0.62, 0.24, 10, 1, true).translate(0.12, 2.16, 0.06), dark),
    ]);
    const e = tint(new THREE.TorusGeometry(0.615, 0.014, 3, 16).rotateX(Math.PI / 2).translate(0.12, 2.05, 0.06), new THREE.Color(1, 1, 1));
    this.body = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }), n);
    this.glow = new THREE.InstancedMesh(e, new THREE.MeshBasicMaterial({ vertexColors: true }), n);
    const coats = ['#231a30', '#12262f', '#301318', '#17171d', '#3a2c0e', '#4a4e58'];
    for (let i = 0; i < n; i++) {
      this.list.push({ x: 0, z: 0, axis: 0, dir: 1, v: 1 + this.r() * 0.8, off: 0, ph: this.r() * 9, jump: 0 });
      this.body.setColorAt(i, new THREE.Color(coats[i % coats.length]));
      this.glow.setColorAt(i, col(NEON[i % NEON.length], 2.6));
    }
    this.body.frustumCulled = this.glow.frustumCulled = false;
    // Отражения прохожих почти не видны, а стоят дорого.
    this.body.layers.set(NO_REFLECT);
    this.glow.layers.set(NO_REFLECT);
    this.group.add(this.body, this.glow);
  }
  /** Сколько прохожих рисовать: на телефонах меньше. */
  crowd(k: number) {
    this.body.count = this.glow.count = Math.round(this.list.length * k);
  }
  private place(w: Walker, px: number, pz: number, a: number, b: number) {
    for (let k = 0; k < 40; k++) {
      const an = this.r() * 6.28, d = a + this.r() * (b - a), axis = this.r() < 0.5 ? 0 : 1;
      let x = px + Math.cos(an) * d, z = pz + Math.sin(an) * d;
      const side = (this.r() < 0.5 ? -1 : 1) * (12.6 + this.r() * 1.6);
      if (axis) x = Math.round(x / PITCH) * PITCH + side;
      else z = Math.round(z / PITCH) * PITCH + side;
      if (Math.max(Math.abs(x), Math.abs(z)) > 349 || this.map.slabHeight(x, z) < 0.1 || this.map.blocked(x, z, 0.5, 0.4)) continue;
      Object.assign(w, { x, z, axis, dir: this.r() < 0.5 ? -1 : 1, off: 0, jump: 0 });
      return;
    }
  }
  reset(p: THREE.Vector3) {
    for (const w of this.list) this.place(w, p.x, p.z, 8, 130);
  }
  update(dt: number, t: number, p: THREE.Vector3, speed: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    this.list.forEach((w, i) => {
      if (Math.hypot(w.x - p.x, w.z - p.z) > 150) this.place(w, p.x, p.z, 90, 145);
      if (w.axis) w.z += w.dir * w.v * dt;
      else w.x += w.dir * w.v * dt;
      const y = this.map.slabHeight(w.x, w.z);
      const lx = w.axis ? w.x + w.off : w.x, lz = w.axis ? w.z : w.z + w.off;
      const d = Math.hypot(lx - p.x, lz - p.z);
      if (d < 3.4 && speed > 3) {
        const s = Math.sign(w.axis ? lx - p.x : lz - p.z) || 1;
        w.off += s * dt * 9;
        w.jump = Math.min(0.5, w.jump + dt * 4);
      } else {
        w.jump = damp(w.jump, 0, 6, dt);
        w.off = damp(w.off, 0, 0.5, dt);
      }
      const yaw = w.axis ? (w.dir > 0 ? 0 : Math.PI) : (w.dir * Math.PI) / 2;
      const b = Math.abs(Math.sin(t * w.v * 4.2 + w.ph)) * 0.045;
      m.compose(new THREE.Vector3(lx, y + b + w.jump, lz), q.setFromEuler(e.set(0, yaw, Math.sin(t * w.v * 4.2 + w.ph) * 0.035 + w.jump * 0.5)), one);
      this.body.setMatrixAt(i, m);
      this.glow.setMatrixAt(i, m);
    });
    this.body.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
  }
}
