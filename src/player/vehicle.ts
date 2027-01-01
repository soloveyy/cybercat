import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/util';
import type { CityMap } from '../world/map';

export interface Controls { throttle: number; brake: number; steer: number; drift: boolean; boost: boolean }
export interface Obstacle { x: number; z: number; yaw: number; hw: number; hl: number; h: number; vx: number; vz: number; bump(nx: number, nz: number, p: number, px: number, py: number, pz: number): void }
export interface VehicleEvents {
  /** vx, vz — скорость до удара: с ней кот вылетает из седла. */
  crash(power: number, x: number, y: number, z: number, vx: number, vz: number): void;
  jump(): void;
  land(air: number): void;
  driftEnd(points: number, turbo: boolean): void;
}

const VMAX = 30, VBOOST = 47, R = 0.62;

/** Аркадная физика: сцепление как трение вбок, дрифт — его снижение, занос заряжает ускорение. */
export class Vehicle {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  heading = 0;
  steer = 0;
  speed = 0;
  slip = 0;
  boost = 0.6;
  boosting = false;
  drifting = false;
  driftPts = 0;
  grounded = true;
  air = 0;
  lean = 0;
  pitch = 0;
  wobble = 0;
  braking = false;
  /** Множители от тюнинга, погоды и помех. */
  tune = { top: 1, accel: 1, grip: 1, drift: 1, cell: 1 };
  /** Помеха двигателю после импульса дрона: 0–1. */
  jam = 0;
  private driftDir = 0;
  private driftTime = 0;
  private acc = 0;

  constructor(private map: CityMap, private ev: VehicleEvents) {}

  reset(x: number, z: number, heading: number, boost = 0.6) {
    this.pos.set(x, this.map.heightAt(x, z), z);
    this.vel.set(0, 0, 0);
    this.heading = heading;
    this.steer = this.speed = this.slip = this.lean = this.pitch = this.air = this.driftPts = this.driftTime = 0;
    this.boost = boost;
    this.drifting = this.boosting = false;
    this.grounded = true;
  }

  /** Скорость вдоль руля: меньше нуля — едем задом. */
  get forward() {
    return this.vel.x * Math.sin(this.heading) + this.vel.z * Math.cos(this.heading);
  }

  /** Фиксированный шаг 1/120 с: на любой частоте экрана едет одинаково. */
  update(dt: number, c: Controls, near: Obstacle[]) {
    this.acc = Math.min(this.acc + dt, 0.1);
    const h = 1 / 120;
    while (this.acc >= h) {
      this.step(h, c, near);
      this.acc -= h;
    }
    const lat = this.steer * clamp(this.speed / 18, 0, 1) * (this.drifting ? 0.72 : 0.56);
    this.lean = damp(this.lean, this.grounded ? lat : lat * 0.4, 9, dt);
    const push = c.throttle ? (this.boosting ? -0.17 : -0.025) : this.braking ? 0.05 : 0;
    const g = this.grounded ? this.map.grade(this.pos.x, this.pos.z) : null;
    const slope = g ? -Math.atan(g[0] * Math.sin(this.heading) + g[1] * Math.cos(this.heading)) : 0;
    this.pitch = damp(this.pitch, this.grounded ? push + slope : clamp(-this.vel.y * 0.028, -0.35, 0.3), this.grounded ? 9 : 4, dt);
    this.wobble = damp(this.wobble, 0, 3.2, dt);
  }

  private step(dt: number, c: Controls, near: Obstacle[]) {
    const sn = Math.sin(this.heading), cs = Math.cos(this.heading);
    let vf = this.vel.x * sn + this.vel.z * cs, vr = -this.vel.x * cs + this.vel.z * sn;
    const v = Math.abs(vf);
    this.steer = damp(this.steer, c.steer, c.steer ? 7.5 : 10, dt);

    // Дрифт: пробел в повороте.
    const want = c.drift && v > 9 && this.grounded;
    if (want && !this.drifting && Math.abs(c.steer) > 0) {
      this.drifting = true;
      this.driftDir = Math.sign(c.steer);
      this.driftTime = this.driftPts = 0;
    } else if (this.drifting && (!c.drift || v < 7 || !this.grounded)) this.endDrift(sn, cs);

    this.boosting = c.boost && this.boost > 0.01 && vf > 3 && (this.boosting || this.boost > 0.08);
    if (this.boosting) this.boost = Math.max(0, this.boost - (dt * 0.3) / this.tune.cell);

    if (this.grounded) {
      const top = (this.boosting ? VBOOST : VMAX) * this.tune.top * (1 - this.jam * 0.45);
      this.braking = !!c.brake && vf > 0.5;
      if (this.boosting) vf += 34 * dt * clamp(1 - vf / top, 0, 1) + 9 * dt * (vf < top ? 1 : 0);
      else if (c.throttle && vf < top) vf += (17 * (1 - (vf / top) ** 2) + 1.2) * this.tune.accel * dt;
      if (c.brake) vf = vf > 0.4 ? Math.max(0, vf - 30 * dt) : Math.max(-6, vf - 9 * dt);
      else if (!c.throttle && !this.boosting) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.4 + 0.22 * v) * dt);
      if (vf > top) vf = damp(vf, top, 1.1, dt);

      // Упёрлись носом и газуем: скутер понемногу доворачивает на месте, иначе от стены можно только пятиться.
      const pivot = !!c.throttle && !c.brake && v < 1.6;
      let turn = this.steer * Math.max(pivot ? 0.34 : 0, Math.min(1, v / 5.5)) * lerp(2.5, 1.42, clamp(v / VMAX, 0, 1));
      if (this.drifting) {
        // В заносе скутер сам держит дугу, рулём её сужают или раскрывают.
        turn = (this.driftDir * 1.15 + this.steer * 1.05) * lerp(1.45, 1.12, clamp(v / VMAX, 0, 1));
        this.driftTime += dt;
        const q = clamp(Math.abs(vr) / 9, 0, 1);
        this.driftPts += q * v * dt * 1.6;
        this.boost = Math.min(1, this.boost + dt * 0.26 * q * this.tune.drift);
      }
      this.heading = wrapAngle(this.heading - turn * dt * (pivot ? 1 : Math.sign(vf || 1)));
      const grip = (this.drifting ? 1.9 : c.drift ? 5 : 9.5) * this.tune.grip;
      const before = Math.abs(vr);
      vr *= Math.exp(-grip * dt);
      // Погашенный занос частично возвращается в ход.
      if (vf > 4) vf += (before - Math.abs(vr)) * (this.drifting ? 0.62 : 0.35);
    } else {
      // Во время трюка руль крутит скутер, а не траекторию.
      if (!c.drift) this.heading = wrapAngle(this.heading - this.steer * 0.8 * dt);
      this.air += dt;
    }
    this.vel.x = sn * vf - cs * vr;
    this.vel.z = cs * vf + sn * vr;

    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    // Высокий торец трамплина — стена.
    if (this.map.heightAt(this.pos.x, this.pos.z, this.pos.y) - this.pos.y > 0.55) {
      this.pos.x = ox;
      this.pos.z = oz;
      const p = Math.hypot(this.vel.x, this.vel.z), bx = this.vel.x, bz = this.vel.z;
      this.vel.x *= -0.3;
      this.vel.z *= -0.3;
      if (p > 4) this.crash(p, ox + sn, oz + cs, bx, bz);
    }
    this.walls();
    this.cars(near);
    this.vertical(dt);

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.slip = this.speed > 2 ? vr / Math.max(6, this.speed) : 0;
  }

  private endDrift(sn: number, cs: number) {
    const turbo = this.driftTime > 0.9;
    if (turbo) {
      this.vel.x += sn * 5;
      this.vel.z += cs * 5;
      this.boost = Math.min(1, this.boost + 0.06);
    }
    this.drifting = false;
    if (this.driftPts > 14) this.ev.driftEnd(this.driftPts, turbo);
    this.driftPts = 0;
  }

  private vertical(dt: number) {
    const h = this.map.heightAt(this.pos.x, this.pos.z, this.pos.y), g = this.map.grade(this.pos.x, this.pos.z);
    // Скорость подъёма вдоль склона.
    const rise = g ? (g[0] * this.vel.x + g[1] * this.vel.z) * 1.12 : 0;
    if (this.grounded) {
      // Склон уходит вниз быстрее, чем падает скутер: отрываемся с гребня.
      if (this.pos.y - h > 0.35 || (g && rise < this.vel.y - 19 * dt - 0.02)) {
        this.grounded = false;
        this.air = 0;
        this.ev.jump();
      } else {
        this.vel.y = rise;
        this.pos.y = g ? h : damp(this.pos.y, h, 30, dt);
      }
    }
    if (!this.grounded) {
      this.vel.y -= 19 * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= h) {
        this.pos.y = h;
        this.vel.y = Math.min(0, rise);
        this.grounded = true;
        this.ev.land(this.air);
      }
    }
  }

  private bounce(nx: number, nz: number, vn: number, px: number, pz: number, loss: number) {
    // vn < 0 — скорость внутрь стены.
    const bx = this.vel.x, bz = this.vel.z;
    this.vel.x -= nx * vn * 1.28;
    this.vel.z -= nz * vn * 1.28;
    const p = -vn, sp = Math.hypot(this.vel.x, this.vel.z);
    const k = 1 - clamp(p / 30, 0, 0.5) * loss;
    this.vel.x *= k;
    this.vel.z *= k;
    // По касательной доворачиваем вдоль стены, чтобы не залипать.
    if (sp > 3 && p < sp * 1.1) {
      const want = Math.atan2(this.vel.x, this.vel.z), d = wrapAngle(want - this.heading);
      if (Math.abs(d) < 1.6) this.heading = wrapAngle(this.heading + d * 0.42);
    }
    if (p > 3.5) this.crash(p, px, pz, bx, bz);
  }

  private crash(p: number, x: number, z: number, bx: number, bz: number) {
    this.wobble = Math.min(1, this.wobble + p / 22);
    if (p > 8) {
      this.drifting = false;
      this.driftPts = 0;
    }
    this.ev.crash(p, x, this.pos.y + 0.6, z, bx, bz);
  }

  private walls() {
    for (const b of this.map.near(this.pos.x, this.pos.z)) {
      if (this.pos.y > b.h - 0.35) continue;
      const qx = clamp(this.pos.x, b.x0, b.x1), qz = clamp(this.pos.z, b.z0, b.z1);
      let dx = this.pos.x - qx, dz = this.pos.z - qz, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d < 1e-5) {
        // Оказались внутри: выходим через ближайшую грань.
        const e = [this.pos.x - b.x0, b.x1 - this.pos.x, this.pos.z - b.z0, b.z1 - this.pos.z], m = Math.min(...e), i = e.indexOf(m);
        dx = i === 0 ? -1 : i === 1 ? 1 : 0;
        dz = i === 2 ? -1 : i === 3 ? 1 : 0;
        this.pos.x += dx * (m + R);
        this.pos.z += dz * (m + R);
        d = 1;
      } else {
        dx /= d;
        dz /= d;
        this.pos.x = qx + dx * R;
        this.pos.z = qz + dz * R;
      }
      const vn = this.vel.x * dx + this.vel.z * dz;
      if (vn < 0) this.bounce(dx, dz, vn, qx, qz, 1);
    }
  }

  private cars(near: Obstacle[]) {
    for (const o of near) {
      if (this.pos.y > o.h) continue;
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), dx = this.pos.x - o.x, dz = this.pos.z - o.z;
      const f = dx * s + dz * c, l = dx * c - dz * s;
      const qf = clamp(f, -o.hl, o.hl), ql = clamp(l, -o.hw, o.hw);
      let ef = f - qf, el = l - ql, d = Math.hypot(ef, el);
      if (d >= R) continue;
      if (d < 1e-5) {
        const side = o.hw - Math.abs(l) < o.hl - Math.abs(f);
        ef = side ? 0 : Math.sign(f) || 1;
        el = side ? Math.sign(l) || 1 : 0;
        d = -(side ? o.hw - Math.abs(l) : o.hl - Math.abs(f));
      } else {
        ef /= d;
        el /= d;
      }
      const nx = ef * s + el * c, nz = ef * c - el * s;
      this.pos.x += nx * (R - d);
      this.pos.z += nz * (R - d);
      const vn = (this.vel.x - o.vx) * nx + (this.vel.z - o.vz) * nz;
      if (vn < 0) {
        const px = this.pos.x - nx * R, pz = this.pos.z - nz * R;
        o.bump(-nx, -nz, -vn, px, this.pos.y + 0.55, pz);
        this.bounce(nx, nz, vn, px, pz, 0.8);
      }
    }
  }
}
