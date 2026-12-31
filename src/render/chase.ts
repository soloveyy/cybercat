import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/util';
import type { Vehicle } from '../player/vehicle';
import type { CityMap } from '../world/map';

/** Камера погони: отстаёт в повороте, расширяет угол на скорости, не залезает в стены. */
export class ChaseCamera {
  private yaw = 0;
  private dist = 5;
  private y = 0;
  private shake = 0;
  private back = 0;
  private angle = 0.6;
  /** Занята ли точка стеной или машиной. */
  private solid: (x: number, y: number, z: number) => boolean;
  private look = new THREE.Vector3();
  constructor(readonly cam: THREE.PerspectiveCamera, private map: CityMap, inCar: (x: number, y: number, z: number) => boolean) {
    this.solid = (x, y, z) => map.blocked(x, z, y, 0.3) || inCar(x, y, z);
  }

  kick(p: number) {
    this.shake = Math.min(1, this.shake + p);
  }
  snap(v: Vehicle) {
    this.yaw = v.heading;
    this.y = v.pos.y;
    this.shake = 0;
  }

  /** Съёмка падения: камера догоняет кота сбоку и смотрит на него. */
  crash(dt: number, t: number, p: THREE.Vector3, heading: number, age: number) {
    // Из нескольких ракурсов берём самый свободный и держимся его.
    const free = (o: number) => {
      const a = heading + o, s = Math.sin(a), c = Math.cos(a);
      for (let i = 1; i <= 12; i++) if (this.solid(p.x - s * 0.45 * i, 1.7, p.z - c * 0.45 * i)) return 0.45 * (i - 1);
      return 5.4;
    };
    if (age < 0.05 || free(this.angle) < 2.6) this.angle = [0.6, -0.6, 0.1, 1.3, -1.3, 2.4, -2.4, Math.PI].reduce((q, o) => (free(o) > free(q) + 0.5 ? o : q), 0.6);
    const L = Math.max(2.2, free(this.angle)), s = Math.sin(heading + this.angle), c = Math.cos(heading + this.angle);
    this.shake = damp(this.shake, 0, 4, dt);
    const n = (f: number, o: number) => Math.sin(t * f + o) * this.shake * 0.25;
    _v.set(p.x - s * L + n(43, 1), Math.max(1.45, p.y + 1.25) + n(51, 2), p.z - c * L + n(39, 5));
    this.cam.position.lerp(_v, 1 - Math.exp(-5.5 * dt));
    // Машину могло занести прямо в камеру: поднимаемся над ней.
    const cp = this.cam.position;
    for (let i = 0; i < 12 && this.solid(cp.x, cp.y, cp.z); i++) cp.y += 0.35;
    this.look.lerp(_v.set(p.x, p.y + 0.25, p.z), 1 - Math.exp(-13 * dt));
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.look);
    this.cam.fov = damp(this.cam.fov, 58, 3, dt);
    this.cam.updateProjectionMatrix();
  }
  aim(p: THREE.Vector3) {
    this.look.copy(p);
  }

  update(dt: number, t: number, v: Vehicle, lookBack: boolean) {
    const k = clamp(v.speed / 30, 0, 1), b = v.boosting ? 1 : 0;
    // В заносе камера смотрит между носом и направлением движения.
    const travel = v.speed > 4 ? Math.atan2(v.vel.x, v.vel.z) : v.heading;
    const d = clamp(wrapAngle(travel - v.heading), -0.9, 0.9);
    const want = v.heading + (v.speed > 4 && Math.abs(wrapAngle(travel - v.heading)) < 1.7 ? d * 0.55 : 0);
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-lerp(4.5, 7.5, k) * dt));
    this.back = damp(this.back, lookBack ? Math.PI : 0, 16, dt);
    this.y = damp(this.y, v.pos.y, v.grounded ? 12 : 7, dt);
    this.dist = damp(this.dist, 3.7 + k * 0.75 + b * 0.7, 4, dt);
    const yaw = this.yaw + this.back, s = Math.sin(yaw), c = Math.cos(yaw);
    const px = v.pos.x, pz = v.pos.z, y = this.y + 1.95 - k * 0.2;
    let L = this.dist;
    for (let i = 1; i <= 10; i++) {
      const q = (this.dist * i) / 10;
      if (this.solid(px - s * q, y, pz - c * q)) {
        L = Math.max(1.3, q - this.dist / 10);
        break;
      }
    }
    this.shake = damp(this.shake, 0, 5, dt);
    const sh = this.shake * 0.35 + k * k * 0.008 + b * 0.02;
    const n = (f: number, o: number) => Math.sin(t * f + o) * Math.sin(t * f * 0.63 + o * 2);
    const cx = px - s * L + n(41, 1) * sh, cz = pz - c * L + n(38, 7) * sh;
    // На склоне камера не уходит под землю.
    this.cam.position.set(cx, Math.max(y + n(47, 4) * sh, this.map.heightAt(cx, cz, y) + 0.7), cz);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(px + s * 4.2, this.y + 1.18, pz + c * 4.2);
    this.cam.rotateZ(-v.lean * 0.13 + n(33, 2) * sh * 0.12);
    // Вертикальный экран узкий: раскрываем угол, чтобы видеть перекрёстки.
    const fov = 62 + k * 15 + b * 13 + clamp((1 - this.cam.aspect) * 1.8, 0, 1) * 15;
    if (Math.abs(this.cam.fov - fov) > 0.01) {
      this.cam.fov = damp(this.cam.fov, fov, 4.5, dt);
      this.cam.updateProjectionMatrix();
    }
  }
}

const _v = new THREE.Vector3();
