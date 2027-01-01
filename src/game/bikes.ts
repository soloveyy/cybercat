import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/util';
import { GROUP, RAPIER } from '../physics/world';
import type { Obstacle } from '../player/vehicle';
import type { Game } from './ctx';
import type { Rider } from './rider';

export interface Bike extends Obstacle {
  r: Rider; on: boolean; v: number; steer: number; cp: number; lane: number; dodge: number; prog: number; place: number; done: number;
  body: RAPIER.RigidBody | null; down: number; ram: number; side: number; px: number; pz: number; stuck: number;
}

/** Чужие скутеры на улицах: езда, объезд машин, падения. На этом стоят гонки, налёты и охрана. */
export abstract class Bikes {
  readonly group = new THREE.Group();
  readonly list: Bike[] = [];
  constructor(protected g: Game) {}

  /** Обычные препятствия для физики игрока. */
  get near(): Obstacle[] {
    return this.list.filter((c) => c.on && !c.body);
  }
  protected add(r: Rider) {
    r.group.visible = false;
    this.group.add(r.group);
    const c: Bike = {
      r, on: false, x: 0, z: 0, yaw: 0, hw: 0.36, hl: 0.95, h: 1.7, vx: 0, vz: 0, v: 0, steer: 0, cp: 0, lane: 0, dodge: 0, prog: 0, place: 1, done: 0, body: null, down: 0, ram: 0, side: 1, px: 0, pz: 0, stuck: 0,
      bump: (nx, nz, p) => this.bumped(c, nx, nz, p),
    };
    this.list.push(c);
    return c;
  }
  protected abstract bumped(c: Bike, nx: number, nz: number, p: number): void;
  /** Упёрся в стену и не может выбраться. */
  protected abstract stuck(c: Bike): void;

  protected hide(c: Bike) {
    c.on = c.r.group.visible = false;
    if (c.body) this.g.phys.world.removeRigidBody(c.body);
    c.body = null;
    c.down = 0;
  }

  /** Едет к точке, объезжая машины. */
  protected steerTo(c: Bike, dt: number, tx: number, tz: number, ux: number, uz: number, want: number, base = c.lane) {
    const { traffic, city } = this.g;
    let dodge = base;
    for (const o of traffic.near({ x: c.x, y: 0, z: c.z } as THREE.Vector3, 26)) {
      const dx = o.x - c.x, dz = o.z - c.z, f = dx * ux + dz * uz, l = dx * -uz + dz * ux;
      const rel = c.v - (o.vx * ux + o.vz * uz);
      if (f < -1 || f > 8 + rel * 0.9 || rel < 1) continue;
      // Боковое смещение считаем вправо от направления езды.
      const cur = c.dodge, need = o.hw + 1.25;
      if (Math.abs(l - 0) < need + 0.6) dodge = cur + (l > 0 ? -(need + 0.8 - l) : need + 0.8 + l);
    }
    c.dodge = damp(c.dodge, clamp(dodge, -4.6, 4.6), 2.6, dt);
    const gx = tx - uz * c.dodge, gz = tz + ux * c.dodge;
    const d = wrapAngle(Math.atan2(gx - c.x, gz - c.z) - c.yaw);
    c.steer = damp(c.steer, clamp(-d * 1.8, -1, 1), 8, dt);
    c.yaw = wrapAngle(c.yaw - c.steer * lerp(2.9, 1.7, clamp(c.v / 30)) * dt);
    if (c.v < want) c.v = Math.min(want, c.v + 15 * dt);
    else c.v = damp(c.v, want, 2.4, dt);
    const nx = c.x + Math.sin(c.yaw) * c.v * dt, nz = c.z + Math.cos(c.yaw) * c.v * dt;
    if (city.map.blocked(nx, nz, 0.6, 0.45)) {
      c.v *= 0.4 ** (dt * 8);
      c.yaw = wrapAngle(c.yaw + d * 0.1);
      c.stuck += dt;
    } else (c.x = nx), (c.z = nz), (c.stuck = Math.max(0, c.stuck - dt * 0.5));
    c.vx = Math.sin(c.yaw) * c.v;
    c.vz = Math.cos(c.yaw) * c.v;
    // Не разминулся с машиной — летит.
    for (const o of traffic.near({ x: c.x, y: 0, z: c.z } as THREE.Vector3, 7)) {
      const s = Math.sin(o.yaw), k = Math.cos(o.yaw), dx = c.x - o.x, dz = c.z - o.z;
      if (Math.abs(dx * s + dz * k) > o.hl + 0.5 || Math.abs(dx * k - dz * s) > o.hw + 0.25) continue;
      const rel = Math.hypot(c.vx - o.vx, c.vz - o.vz);
      if (rel > 9) return this.knock(c, -dx * 0.6, -dz * 0.6, rel * 0.6);
      c.x += dx * 2.5 * dt;
      c.z += dz * 2.5 * dt;
    }
    if (c.stuck > 1.2) (c.stuck = 0), this.stuck(c);
  }

  protected pose(c: Bike, dt: number) {
    const g = c.r.group, y = this.g.city.map.heightAt(c.x, c.z);
    g.visible = Math.hypot(c.x - this.g.car.pos.x, c.z - this.g.car.pos.z) < 230;
    g.position.set(c.x, damp(g.position.y, y, 18, dt), c.z);
    g.rotation.set(0, c.yaw, 0);
    c.r.tilt.rotation.set(0, 0, damp(c.r.tilt.rotation.z, c.steer * clamp(c.v / 16) * 0.62, 9, dt));
    c.r.pcat.update(dt, { speed: c.v, steer: c.steer, brake: false, boost: clamp((c.v - 27) / 6) });
  }

  protected knock(c: Bike, ix: number, iz: number, p: number) {
    if (c.body) return;
    const w = this.g.phys.world, q = c.r.group.quaternion;
    c.r.group.updateMatrixWorld();
    c.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, 0.75, c.z).setRotation(q).setLinvel(c.vx * 0.75 + ix, 2.4 + p * 0.12, c.vz * 0.75 + iz).setAngvel({ x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 10 }).setCcdEnabled(true));
    w.createCollider(RAPIER.ColliderDesc.roundCuboid(0.24, 0.5, 0.8, 0.08).setMass(190).setFriction(0.5).setRestitution(0.25).setCollisionGroups(GROUP.prop), c.body);
    c.down = 0.001;
    c.px = c.x;
    c.pz = c.z;
    this.g.sound.play('crash', clamp(1 - Math.hypot(c.x - this.g.car.pos.x, c.z - this.g.car.pos.z) / 60, 0, 0.8));
    this.g.fx.burst(30, c.x, 0.7, c.z, 6, [6, 2.4, 0.5], 0.045);
  }
  protected tumbling(c: Bike, dt: number, end: () => void) {
    const b = c.body!, t = b.translation(), r = b.rotation(), v = b.linvel();
    c.down += dt;
    _q.set(r.x, r.y, r.z, r.w);
    c.r.group.quaternion.copy(_q);
    c.r.group.position.copy(_v.set(0, -0.75, 0).applyQuaternion(_q)).add(t as THREE.Vector3);
    c.px = t.x;
    c.pz = t.z;
    c.vx = c.vz = 0;
    if (t.y < 0.8 && Math.hypot(v.x, v.z) > 3 && Math.random() < 0.5) this.g.fx.burst(1, t.x, 0.1, t.z, 3.5, [6, 2.4, 0.5], 0.032);
    if (c.down > 2.6) end();
  }
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
