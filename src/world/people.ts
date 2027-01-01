import * as THREE from 'three';
import { NEON, NO_REFLECT, PITCH, col } from '../config';
import { damp, rng } from '../core/util';
import { merge, tint } from '../core/geo';
import type { CityMap } from './map';

interface Walker { x: number; z: number; axis: number; dir: number; v: number; off: number; ph: number; jump: number }

/** Прохожие в плащах с неоновой отделкой. Перед скутером отпрыгивают. */
export class People {
  readonly group = new THREE.Group();
  private list: Walker[] = [];
  private body: THREE.InstancedMesh;
  private glow: THREE.InstancedMesh;
  private r = rng(512);
  /** Прохожий отпрыгнул от скутера в точке (x, y, z). */
  onScare: (x: number, y: number, z: number) => void = () => {};
  constructor(private map: CityMap, n = 130) {
    const coat = new THREE.Color(1, 1, 1), dark = new THREE.Color(0.12, 0.12, 0.16), skin = new THREE.Color(0.55, 0.36, 0.26);
    // Идёт вперёд по +z: ноги в шаге, плечи шире талии, руки отдельно от корпуса, через плечо сумка.
    const limb = (r: number, len: number, rx: number, rz: number, x: number, y: number, z: number, c: THREE.Color) => tint(new THREE.CapsuleGeometry(r, len, 2, 6).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
    const g = merge([
      limb(0.075, 0.62, -0.24, 0, 0.1, 0.46, 0.09, dark), limb(0.075, 0.62, 0.26, 0, -0.1, 0.46, -0.1, dark),
      box(0.12, 0.09, 0.27, 0.1, 0.05, 0.22, dark), box(0.12, 0.09, 0.27, -0.1, 0.05, -0.17, dark),
      tint(new THREE.CylinderGeometry(0.235, 0.165, 0.44, 10).scale(1, 1, 0.64).translate(0, 1.25, 0), coat), tint(new THREE.CylinderGeometry(0.165, 0.235, 0.36, 10).scale(1, 1, 0.76).translate(0, 0.86, 0), coat),
      tint(new THREE.SphereGeometry(0.235, 10, 5).scale(1.04, 0.42, 0.66).translate(0, 1.46, 0), coat), tint(new THREE.CylinderGeometry(0.062, 0.075, 0.12, 7).translate(0, 1.57, 0.01), skin),
      tint(new THREE.SphereGeometry(0.118, 9, 7).scale(0.92, 1.12, 1).translate(0, 1.71, 0.02), skin), tint(new THREE.SphereGeometry(0.135, 9, 7).scale(0.98, 1.06, 0.96).translate(0, 1.745, -0.025), dark),
      limb(0.058, 0.24, 0.3, -0.16, -0.285, 1.29, -0.04, coat), limb(0.05, 0.22, -0.35, -0.06, -0.325, 1.01, -0.03, coat), limb(0.058, 0.24, -0.35, 0.16, 0.285, 1.29, 0.05, coat), limb(0.05, 0.22, -0.95, 0.06, 0.325, 1.05, 0.19, coat),
      tint(new THREE.SphereGeometry(0.052, 6, 5).translate(-0.335, 0.86, 0.03), skin), tint(new THREE.SphereGeometry(0.052, 6, 5).translate(0.33, 0.95, 0.33), skin),
      tint(new THREE.BoxGeometry(0.035, 0.74, 0.012).rotateZ(0.62).translate(0, 1.24, -0.155), dark), box(0.1, 0.26, 0.3, -0.27, 0.8, -0.06, dark),
    ]);
    // Свет: подол и ворот плаща, очки, кромка сумки и подошвы. По нему прохожего видно издалека.
    const white = new THREE.Color(1, 1, 1);
    const e = merge([
      tint(new THREE.TorusGeometry(0.237, 0.013, 3, 14).rotateX(Math.PI / 2).scale(1, 1, 0.77).translate(0, 0.685, 0), white), tint(new THREE.TorusGeometry(0.098, 0.014, 3, 12).rotateX(Math.PI / 2).translate(0, 1.545, 0.005), white),
      box(0.18, 0.034, 0.03, 0, 1.735, 0.125, white), box(0.012, 0.022, 0.3, -0.325, 0.92, -0.06, white),
      box(0.124, 0.018, 0.274, 0.1, 0.014, 0.22, white), box(0.124, 0.018, 0.274, -0.1, 0.014, -0.17, white),
    ]);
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
  /** Ближайший прохожий не дальше r метров. */
  closest(p: { x: number; z: number }, r: number) {
    let best = -1, bd = r;
    for (let i = 0; i < this.body.count; i++) {
      const w = this.list[i], d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < bd) (bd = d), (best = i);
    }
    return best < 0 ? null : { x: this.list[best].x, y: 2.2, z: this.list[best].z };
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
        if (w.jump < 0.03) this.onScare(lx, y + 2.1, lz);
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
