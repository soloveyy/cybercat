import type { PerspectiveCamera } from 'three';
import { clamp, damp, wrapAngle } from '../core/util';
import type { Rail, Spot } from '../extra/rail';

/** Режиссёр: меняет планы, пока кот едет. Каждый план знает, где стоит камера и куда смотрит. */
interface Shot { /** Сколько держать, с. */ hold: number; fov: number; begin?(d: Director): boolean; aim(d: Director, age: number, tall: boolean): void }
const SHOTS: Record<string, Shot> = {
  // Сзади, низко, с дорогой впереди.
  chase: { hold: 19, fov: 50, aim: (d, a) => (d.from(Math.sin(a * 0.16) * 1.1, 1.75 + Math.sin(a * 0.11) * 0.4, -5.2), d.to(0, 1.35, 7)) },
  // Сбоку, рядом с котом: город проносится за ним.
  side: { hold: 15, fov: 40, aim: (d, a) => (d.from(-5.4, 1.05, 1.4 - a * 0.1), d.to(0, 0.98, 0.15)) },
  // Впереди, смотрит коту в лицо.
  face: { hold: 16, fov: 36, aim: (d, a) => (d.from(-1.5 + Math.sin(a * 0.14) * 1.3, 1.0, 5.6), d.to(0, 1.05, -0.3)) },
  // Сверху, как с дрона.
  high: { hold: 18, fov: 46, aim: (d, a) => (d.from(-2 + Math.sin(a * 0.09) * 4, 13 - a * 0.16, -14), d.to(0, 0.4, 7)) },
  // Крупно: голова и руль.
  near: { hold: 11, fov: 30, aim: (d, a) => (d.from(-2.5, 1.62, 1.9 - a * 0.05), d.to(0, 1.22, 0.05)) },
  // У самого асфальта, где видны отражения.
  low: { hold: 13, fov: 54, aim: (d, a) => (d.from(-1.7, 0.34, -3.1 + a * 0.06), d.to(0.1, 0.95, 2.6)) },
  // Камера стоит на дороге, кот проезжает мимо.
  pass: {
    hold: 30, fov: 34,
    begin(d) {
      for (let k = 0; k <= 58; k += 4) if (d.rail.bend(d.s + k)) return false;
      d.rail.at(d.s + 34, d.still);
      return true;
    },
    aim(d) {
      const q = d.still, c = Math.cos(q.yaw), s = Math.sin(q.yaw);
      d.pos[0] = q.x + c * 3.6;
      d.pos[1] = 0.8;
      d.pos[2] = q.z - s * 3.6;
      d.to(0, 1.0, 0.1);
    },
  },
};
const NAMES = Object.keys(SHOTS);

export class Director {
  rail!: Rail;
  s = 0;
  spot!: Spot;
  still: Spot = { x: 0, z: 0, yaw: 0 };
  pos = [0, 0, 0];
  eye = [0, 0, 0];
  name = 'face';
  private yaw = 0;
  private age = 0;
  private bag: string[] = [];
  private fresh = true;

  /** Точка относительно кота: x вправо, z вперёд. */
  from(x: number, y: number, z: number) {
    this.pos = this.local(x, y, z);
  }
  to(x: number, y: number, z: number) {
    this.eye = this.local(x, y, z);
  }
  private local(x: number, y: number, z: number) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.spot.x + x * -c + z * s, y, this.spot.z + x * s + z * c];
  }
  /** Следующий план. Два похожих подряд не ставим. */
  next() {
    for (let k = 0; k < 12; k++) {
      if (!this.bag.length) this.bag = NAMES.filter((n) => n !== this.name).sort(() => Math.random() - 0.5);
      const n = this.bag.pop()!, q = SHOTS[n];
      if (n === this.name || (q.begin && !q.begin(this))) continue;
      this.name = n;
      break;
    }
    this.age = 0;
    this.fresh = true;
  }
  update(dt: number, camera: PerspectiveCamera, rail: Rail, s: number, spot: Spot): void {
    Object.assign(this, { rail, s, spot });
    this.age += dt;
    const q = SHOTS[this.name], tall = camera.aspect < 0.9;
    // Стоящая камера отпускает кота, когда он уехал.
    const gone = this.name === 'pass' && this.age > 2 && Math.hypot(spot.x - this.still.x, spot.z - this.still.z) > 30 && Math.sin(this.still.yaw) * (spot.x - this.still.x) + Math.cos(this.still.yaw) * (spot.z - this.still.z) > 0;
    if (this.age > q.hold || gone) return this.next(), this.update(0, camera, rail, s, spot);
    // В повороте камера чуть отстаёт, иначе картинку дёргает.
    this.yaw += wrapAngle(spot.yaw - this.yaw) * (this.fresh ? 1 : 1 - Math.exp(-3.6 * dt));
    q.aim(this, this.age, tall);
    const p = camera.position;
    if (this.fresh || this.name === 'pass') p.set(this.pos[0], this.pos[1], this.pos[2]);
    else p.set(damp(p.x, this.pos[0], 20, dt), damp(p.y, this.pos[1], 20, dt), damp(p.z, this.pos[2], 20, dt));
    camera.lookAt(this.eye[0], this.eye[1], this.eye[2]);
    // На вертикальном экране кадр уже: отъезжаем углом, а не местом.
    const dist = Math.hypot(this.eye[0] - p.x, this.eye[1] - p.y, this.eye[2] - p.z), fov = this.name === 'pass' ? clamp(1150 / (dist + 14), 16, 62) : q.fov * (tall ? 1.42 : 1);
    camera.fov = this.fresh ? fov : damp(camera.fov, fov, 5, dt);
    // Низ вертикального экрана занят кнопками: кота поднимаем над ними.
    if (tall) camera.setViewOffset(camera.aspect * 1000, 1000, 0, 130, camera.aspect * 1000, 1000);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    this.fresh = false;
  }
}
