import * as THREE from 'three';
import { GRID, HALF_ROAD, NO_REFLECT, PITCH, PLAZA } from '../config';
import { T, coins } from '../i18n';
import { clamp, toAxis, wrapAngle } from '../core/util';
import { voiceFile } from '../core/voice-id';
import type { Fur } from '../player/cat';
import { glowMaterial } from '../render/glsl';
import { type Bike, Bikes } from './bikes';
import type { Game } from './ctx';
import { rightLane } from './orders';
import { Rider } from './rider';

const FUR: Fur = { base: '#1b1c22', edge: '#0d0e12', stripe: '#5c0f1c', cheek: '#3a1018' };
const SQUAD = 3, COLD = 7;
export type ChaseEnd = 'free' | 'busted' | 'down';

/** Ближайшая улица к точке: отрезок между двумя перекрёстками и правая полоса. */
function street(x: number, z: number, tx: number, tz: number) {
  const g = (v: number) => clamp(Math.round(v / PITCH), -GRID, GRID), f = (v: number) => clamp(Math.floor(v / PITCH), -GRID, GRID - 1);
  const alongZ = Math.abs(toAxis(x, PITCH)) < Math.abs(toAxis(z, PITCH));
  const a: [number, number] = alongZ ? [g(x), f(z)] : [f(x), g(z)], b: [number, number] = alongZ ? [a[0], a[1] + 1] : [a[0] + 1, a[1]];
  const dir = Math.sign(alongZ ? tz - z : tx - x) || 1;
  return alongZ ? { x: a[0] * PITCH - dir * 4.4, z, a, b, yaw: dir > 0 ? 0 : Math.PI } : { x, z: a[1] * PITCH + dir * 4.4, a, b, yaw: (dir * Math.PI) / 2 };
}
/** Дорога или тротуар: туда мотоциклы доезжают, в переулки и на крыши — нет. */
const open = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < PLAZA + 6 || Math.min(Math.abs(toAxis(x, PITCH)), Math.abs(toAxis(z, PITCH))) < HALF_ROAD + 4.5;

/** Охрана KRAKORP на мотоциклах: приезжает к тому, кто едет слишком нагло. */
export class Guards extends Bikes {
  /** Урок и заезд дня: улицы спокойные. */
  off = false;
  /** Корпорация сейчас не трогает кота. */
  calm = false;
  state: 'off' | 'hunt' | 'search' = 'off';
  /** Терпение города: на единице выезжает погоня. */
  rage = 0;
  /** Едем с ночным зрением: огни погашены, заметить труднее. */
  dark = false;
  fog = false;
  brawl = false;
  onStart: () => void = () => {};
  onEnd: (how: ChaseEnd, fine: number) => void = () => {};
  private force = 0;
  private more = 0;
  private spawnT = 0;
  private cold = 0;
  private bust = 0;
  private rest = 0;
  private wail = 0;
  private told = false;
  private seenAt = new THREE.Vector3();
  private nav: { pts: [number, number][]; t: number }[] = [];
  private red = new THREE.MeshBasicMaterial();
  private blue = new THREE.MeshBasicMaterial();
  private pools: THREE.Mesh[] = [];

  constructor(g: Game) {
    super(g);
    const box = new THREE.BoxGeometry(0.2, 0.055, 0.09), pole = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), dark = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.7, roughness: 0.4 });
    const wash = glowMaterial(/* glsl */ `
      float b = step(0.0, sin(uTime*13.0 + vC.x)), d = max(0.0, 1.0 - length(vUv - .5)*2.0);
      c = mix(vec3(1.9,.04,.04), vec3(.05,.26,2.3), b) * d*d*d * .62;`, {}, {});
    for (let i = 0; i < SQUAD; i++) {
      const c = this.add(new Rider('krakorp', FUR, ['KRAKORP', 'SECURITY · STAY WHERE YOU ARE', '#ff2d3f']));
      for (const s of [-1, 1]) {
        const l = new THREE.Mesh(box, s < 0 ? this.red : this.blue), p = new THREE.Mesh(pole, dark);
        l.position.set(s * 0.11, 1.46, -0.8);
        p.position.set(s * 0.18, 1.34, -0.8);
        c.r.tilt.add(l, p);
      }
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), wash);
      pool.position.y = 0.05;
      pool.layers.set(NO_REFLECT);
      c.r.group.add(pool);
      this.pools.push(pool);
      this.nav.push({ pts: [], t: 0 });
    }
  }

  get active() {
    return this.state !== 'off';
  }
  reset() {
    this.stop();
    this.rage = 0;
    this.rest = 12;
  }
  private stop() {
    this.state = 'off';
    this.rage = this.bust = this.cold = this.more = this.force = 0;
    for (const c of this.list) this.hide(c);
    this.g.hud.wanted(null);
  }

  /** Город заметил выходку: n — насколько она наглая. */
  bother(n: number) {
    if (this.off || this.calm) return;
    if (!this.active) {
      this.rage += this.rest > 0 ? n * 0.25 : n;
      if (this.rage >= 1) this.start();
      return;
    }
    // Погоня идёт, а кот продолжает: зовут подкрепление.
    this.more += n * 0.55;
    if (this.more < 1 || this.force >= SQUAD) return;
    this.more = 0;
    this.force++;
    this.g.hud.pop(T.guards.backup, 'mid', 'red');
    this.g.sound.voice.bark('guard', T.says.guard.backup);
  }
  start() {
    this.state = 'hunt';
    this.force = this.g.orders.done > 4 ? 3 : 2;
    this.rage = 1;
    this.spawnT = this.cold = this.bust = this.more = 0;
    this.seenAt.copy(this.g.car.pos);
    this.g.hud.pop(T.guards.start, 'mid', 'red');
    this.g.sound.voice.bark('guard', T.says.guard.start[Math.floor(Math.random() * 2)]);
    for (const text of [T.says.guard.hit, T.says.guard.down]) this.g.sound.ready(voiceFile('guard', text));
    if (!this.told) this.g.hud.hint(T.tips.bikes), (this.told = true);
    this.onStart();
  }
  private end(how: ChaseEnd, fine = 0) {
    this.stop();
    this.rest = 40;
    this.onEnd(how, fine);
  }

  /** Выезжает из-за спины, с ближайшей улицы. */
  private enter(c: Bike) {
    const { car, city, traffic } = this.g, i = this.list.indexOf(c);
    for (let k = 0; k < 26; k++) {
      const a = car.heading + Math.PI + (Math.random() - 0.5) * (0.8 + k * 0.2), d = 44 + Math.random() * 34;
      const px = car.pos.x + Math.sin(a) * d, pz = car.pos.z + Math.cos(a) * d;
      if (Math.max(Math.abs(px), Math.abs(pz)) > GRID * PITCH + 4) continue;
      const s = street(px, pz, car.pos.x, car.pos.z), x = s.x, z = s.z;
      if (!city.map.hasNode(...s.a) || !city.map.hasNode(...s.b) || city.map.blocked(x, z, 0.6, 0.8) || city.map.rampAt(x, z)) continue;
      if (traffic.cars.some((o) => Math.hypot(o.x - x, o.z - z) < o.hl + 2.5) || this.list.some((o) => o !== c && o.on && Math.hypot(o.x - x, o.z - z) < 4)) continue;
      const ahead = (x - car.pos.x) * Math.sin(car.heading) + (z - car.pos.z) * Math.cos(car.heading);
      if (ahead > 0 && k < 16) continue;
      Object.assign(c, { on: true, x, z, yaw: s.yaw, v: 20, steer: 0, dodge: 0, lane: 0, side: i % 2 ? -1 : 1, ram: 2 + i, stuck: 0, vx: 0, vz: 0 });
      c.r.group.position.y = city.map.heightAt(x, z);
      c.r.tilt.rotation.set(0, 0, 0);
      this.nav[i] = { pts: [], t: 0 };
      return true;
    }
    return false;
  }

  private sees(c: Bike, dist: number) {
    const p = this.g.car.pos;
    if (p.y > 3.2 || dist > (this.dark ? 22 : this.fog ? 34 : 78)) return false;
    const n = Math.ceil(dist / 3);
    for (let i = 1; i < n; i++) if (this.g.city.map.blocked(c.x + ((p.x - c.x) * i) / n, c.z + ((p.z - c.z) * i) / n, 1.4)) return false;
    return true;
  }

  update(dt: number) {
    const { car, hud, sound, fallen, time } = this.g;
    this.rest -= dt;
    if (!this.active) {
      this.rage = Math.max(0, this.rage - dt * 0.022);
      hud.wanted(this.rage > 0.3 ? { text: T.guards.trouble, k: this.rage, mode: 'warn' } : null);
      return;
    }
    const on = Math.sin(time * 13) > 0;
    this.red.color.setRGB(on ? 0.5 : 11, on ? 0.02 : 0.25, 0.1);
    this.blue.color.setRGB(0.05, on ? 0.9 : 0.05, on ? 12 : 0.5);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.list.filter((c) => c.on && !c.body).length < this.force) {
      const c = this.list.find((q) => !q.on);
      this.spawnT = c && this.enter(c) ? 1.3 : 0.4;
    }
    const reach = open(car.pos.x, car.pos.z) && car.pos.y < 3;
    let seen = false, close = 0, near = 999;
    this.list.forEach((c, i) => {
      this.pools[i].visible = c.on && !c.body;
      if (!c.on) return;
      if (c.body) return this.tumbling(c, dt, () => this.hide(c));
      const dist = Math.hypot(car.pos.x - c.x, car.pos.z - c.z), see = this.sees(c, dist);
      near = Math.min(near, dist);
      if (see) (seen = true), reach && this.seenAt.copy(car.pos);
      if (dist < 4.6 && see) close++;
      // Отстал на пару кварталов: выедет ближе.
      if (dist > 135) return this.hide(c);
      if (see && reach && dist < 46) this.press(c, i, dt, dist);
      else this.hunt(c, i, dt);
      if (c.on && !c.body) this.pose(c, dt);
    });

    // Сирена слышнее, когда они рядом.
    this.wail -= dt;
    if (this.wail <= 0 && near < 110) (this.wail = 1.25), sound.play('wail', clamp(1.15 - near / 110, 0.12, 1));

    const caught = close > 0 && car.speed < 4.5 && !fallen;
    this.bust = caught ? this.bust + dt * (0.2 + 0.15 * close) : Math.max(0, this.bust - dt * 0.9);
    if (this.bust >= 1) return this.busted();
    if (seen) {
      this.cold = Math.max(0, this.cold - dt * 2.5);
      if (this.cold <= 0) this.state = 'hunt';
    } else if (!this.list.some((c) => c.body)) {
      if (this.state === 'hunt' && this.cold > 0.6) this.state = 'search';
      this.cold += dt * (this.dark ? 1.7 : 1) * (reach ? 1 : 1.35);
      if (this.cold >= COLD) return this.end('free');
    }
    hud.wanted(this.bust > 0.08 ? { text: T.guards.move, k: this.bust, mode: 'bust' } : this.state === 'search' ? { text: T.guards.hide, k: this.cold / COLD, mode: 'hide' } : { text: T.guards.wanted, k: 1, mode: 'hunt' });
  }

  private busted() {
    const { car, hud, sound } = this.g, fine = Math.min(Math.round(this.g.cash), clamp(Math.round((this.g.cash * 0.2) / 5) * 5, 20, 200));
    this.g.cash -= fine;
    this.g.clock -= 4;
    car.vel.set(0, 0, 0);
    hud.face('worried', 3);
    sound.play('fail');
    this.end('busted', fine);
  }

  /** Видит кота: двое идут по бокам и бьют, третий выезжает вперёд и тормозит. */
  private press(c: Bike, i: number, dt: number, dist: number) {
    const { car, fallen, hud, sound, chase, fx } = this.g, s = Math.sin(car.heading), k = Math.cos(car.heading);
    c.ram -= dt;
    const front = i === 2, lunge = c.ram < 0.45 && !fallen && !front, off = front || lunge ? 0.1 : 2.2, lead = front ? 9 : lunge ? 3 : 5;
    const f = (c.x - car.pos.x) * s + (c.z - car.pos.z) * k;
    const slow = car.speed < 6;
    const tx = car.pos.x + s * (slow ? 1.6 : lead) - k * c.side * off, tz = car.pos.z + k * (slow ? 1.6 : lead) + s * c.side * off;
    const want = slow ? clamp((dist - 2.2) * 2.2, 0, 24) : clamp(car.speed + clamp(((front ? 5 : 0) - f) * 0.9, -9, 11), 5, 37);
    const L = Math.hypot(tx - c.x, tz - c.z) || 1;
    this.steerTo(c, dt, c.x + ((tx - c.x) / L) * Math.max(6, L), c.z + ((tz - c.z) / L) * Math.max(6, L), s, k, want, 0);
    if (!c.on || c.body) return;
    if (c.ram < 0 && dist < 1.8 && !fallen && !slow) {
      c.ram = 2.4 + Math.random() * 1.6;
      const nx = (car.pos.x - c.x) / dist, nz = (car.pos.z - c.z) / dist;
      car.vel.x += nx * 5;
      car.vel.z += nz * 5;
      car.wobble = 1;
      this.g.hurt(0.05);
      hud.pop(T.guards.hit, 'small', 'red');
      if (Math.random() < 0.5) sound.shout(voiceFile('guard', T.says.guard.hit), 0, 1.5);
      sound.play('crash', 0.5);
      chase.kick(0.35);
      fx.burst(16, (car.pos.x + c.x) / 2, 0.9, (car.pos.z + c.z) / 2, 4, [6, 2.4, 0.5]);
    } else if (c.ram < -1) (c.ram = 1.4), (c.side *= -1);
  }

  /** Не видит: едет по улицам туда, где видел в последний раз. */
  private hunt(c: Bike, i: number, dt: number) {
    const n = this.nav[i], map = this.g.city.map;
    n.t -= dt;
    if (n.t <= 0) {
      n.t = 0.7 + i * 0.1;
      const t = street(this.seenAt.x, this.seenAt.z, this.seenAt.x + Math.sin(this.g.car.heading), this.seenAt.z + Math.cos(this.g.car.heading));
      if (Math.hypot(t.x - c.x, t.z - c.z) < 10) {
        // Приехал, а кота нет: проверяет соседний квартал.
        const e = Math.random() < 0.5 ? t.a : t.b;
        this.seenAt.set(e[0] * PITCH + (Math.random() - 0.5) * 120, 0, e[1] * PITCH + (Math.random() - 0.5) * 120);
      }
      n.pts = rightLane([c.x, c.z], map.route(c.x, c.z, t));
    }
    let p = n.pts[0];
    if (!p) return;
    if (Math.hypot(p[0] - c.x, p[1] - c.z) < 7 && n.pts.length > 1) n.pts.shift(), (p = n.pts[0]);
    const dx = p[0] - c.x, dz = p[1] - c.z, L = Math.hypot(dx, dz) || 1, q = n.pts[1];
    const turn = q ? Math.abs(wrapAngle(Math.atan2(q[0] - p[0], q[1] - p[1]) - Math.atan2(dx, dz))) > 0.5 : false;
    const bend = Math.abs(wrapAngle(Math.atan2(dx, dz) - c.yaw));
    const want = Math.min(33, turn || !q ? Math.sqrt(13 ** 2 + 26 * Math.max(0, L - 6)) : 33, bend > 1 ? 7 : 33);
    this.steerTo(c, dt, p[0], p[1], dx / L, dz / L, want, 0);
  }

  protected stuck(c: Bike) {
    this.hide(c);
    this.spawnT = 0.8;
  }
  protected bumped(c: Bike, nx: number, nz: number, p: number) {
    if (p <= (c.ram < 0.5 ? 9 : 6) * (this.brawl ? 0.6 : 1) && !(this.g.car.boosting && p > 4.5)) {
      c.x += nx * 0.25;
      c.z += nz * 0.25;
      return;
    }
    const pay = this.brawl ? 100 : 50;
    this.knock(c, nx * p * 0.8, nz * p * 0.8, p);
    this.g.earn(pay);
    this.g.style(35);
    this.g.hud.pop(T.guards.down(coins(pay)), 'mid', 'cyan');
    this.g.sound.shout(voiceFile('guard', T.says.guard.down), 0, 1.5);
    this.g.hud.face('angry', 1.4);
    if (--this.force <= 0) this.lastDown();
  }
  /** Последний охранник упал: даём ему долететь и заканчиваем погоню. */
  private lastDown() {
    this.state = 'off';
    this.rage = 0;
    this.rest = 40;
    this.g.hud.wanted(null);
    this.onEnd('down', 0);
  }
  /** Упавшие докатываются и после конца погони. */
  sweep(dt: number) {
    if (this.active) return;
    this.list.forEach((c, i) => {
      if (!c.on) return;
      this.pools[i].visible = false;
      if (c.body) this.tumbling(c, dt, () => this.hide(c));
      else this.hide(c);
    });
  }
}
