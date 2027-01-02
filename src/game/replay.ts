import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/util';
import type { Tumble } from '../physics/world';
import type { Mood } from '../player/cat';
import type { Game } from './ctx';

const RATE = 1 / 30, KEEP = 225, BASE = 17, PRE = 4.4, POST = 1.9;
const MOODS: Mood[] = ['smirk', 'angry', 'happy', 'shock'];
type Log = { t: number; run: () => void };
/** Название момента, как его прочтёт игрок: язык за это время мог поменяться. */
type Title = () => string;
interface Clip { kind: string; title: Title; score: number; mark: number; dur: number; n: number; data: Float32Array; logs: Log[]; side: number }
interface Pending { kind: string; title: Title; score: number; at: number; end: number }

/** Состояние кота в кадре повтора. */
export interface Shot { speed: number; steer: number; boost: number; grounded: boolean; drifting: boolean; braking: boolean; fallen: boolean; boosting: boolean; mood: Mood }

/** Чёрный ящик: пишет последние секунды и вырезает из них лучшие моменты смены. */
export class Replay {
  clips: Clip[] = [];
  /** Скорость показа: у самого момента время замедляется. */
  rate = 1;
  readonly shot: Shot = { speed: 0, steer: 0, boost: 0, grounded: true, drifting: false, braking: false, fallen: false, boosting: false, mood: 'smirk' };
  onTitle: (title: string, i: number, n: number) => void = () => {};
  private S: number;
  private ring: Float32Array;
  private head = 0;
  private count = 0;
  private t = 0;
  private acc = 0;
  private logs: Log[] = [];
  private want: Pending | null = null;
  private home: Float32Array;
  private i = 0;
  private at = 0;
  private logI = 0;
  private yaw = 0;
  private eye = new THREE.Vector3();
  private look = new THREE.Vector3();
  private cut = -1;
  /** Вертикальный кадр уже обычного: камера берёт шире, чтобы скутер поместился. */
  tall = false;

  constructor(private g: Game, private tumble: Tumble, private rig: THREE.Object3D, private tilt: THREE.Object3D, private actors: THREE.Object3D[]) {
    this.S = BASE + tumble.poseSize + actors.length * 8 + g.traffic.poseSize;
    this.ring = new Float32Array(this.S * KEEP);
    this.home = new Float32Array(this.S);
    // Искры и звуки записываем вместе с движением, чтобы повтор не был немым.
    g.fx.onBurst = (...a) => this.log(() => g.fx.burst(...a));
    g.sound.onPlay = (k, p) => ['crash', 'boom', 'glass', 'thud', 'land', 'jump', 'gate', 'turbo', 'deliver', 'near', 'emp'].includes(k) && this.log(() => g.sound.play(k, p));
  }
  private on = false;
  private log(run: () => void) {
    if (this.on) this.logs.push({ t: this.t, run });
  }

  reset() {
    this.clips = [];
    this.want = null;
    this.drop();
  }
  /** Обрыв записи: телепорт или конец смены. Момент до обрыва сохраняем. */
  drop() {
    if (this.want) this.save(this.want);
    this.want = null;
    this.count = this.acc = 0;
    this.logs = [];
    this.on = false;
  }
  /** Случилось что-то яркое. */
  mark(kind: string, title: Title, score: number) {
    if (this.want && this.want.score >= score) return;
    this.want = { kind, title, score, at: this.t, end: this.t + POST };
  }

  private write(o: number, a: Float32Array, s: Shot) {
    const { pos, heading } = this.g.car, r = this.tilt.rotation;
    a.set([this.t, pos.x, pos.y, pos.z, heading, r.x, r.y, r.z, this.tilt.position.y, this.tilt.position.z, s.speed, s.steer, s.boost,
      Number(s.grounded) | (Number(s.drifting) << 1) | (Number(s.braking) << 2) | (Number(s.fallen) << 3) | (Number(s.boosting) << 4), MOODS.indexOf(s.mood), this.g.car.vel.x, this.g.car.vel.z], o);
    o += BASE;
    this.tumble.snapshot(a, o);
    o += this.tumble.poseSize;
    for (const q of this.actors) {
      a.set([Number(q.visible), q.position.x, q.position.y, q.position.z, q.quaternion.x, q.quaternion.y, q.quaternion.z, q.quaternion.w], o);
      o += 8;
    }
    this.g.traffic.snapshot(a, o);
  }
  record(dt: number, s: Shot) {
    this.on = true;
    this.t += dt;
    this.acc += dt;
    if (this.acc < RATE) return;
    this.acc %= RATE;
    this.write(this.head * this.S, this.ring, s);
    this.head = (this.head + 1) % KEEP;
    this.count = Math.min(KEEP, this.count + 1);
    if (this.logs.length > 40) this.logs = this.logs.filter((l) => l.t > this.t - KEEP * RATE);
    if (this.want && this.t >= this.want.end) {
      this.save(this.want);
      this.want = null;
    }
  }
  private save(w: Pending) {
    const same = this.clips.findIndex((c) => c.kind === w.kind);
    if (same >= 0 && this.clips[same].score >= w.score) return;
    if (same < 0 && this.clips.length === 3 && this.clips[2].score >= w.score) return;
    const from = Math.max(0, this.count - Math.ceil((this.t - w.at + PRE) / RATE)), n = this.count - from;
    if (n < 45) return;
    const data = new Float32Array(n * this.S);
    for (let k = 0; k < n; k++) {
      const q = (this.head - this.count + from + k + KEEP * 2) % KEEP;
      data.set(this.ring.subarray(q * this.S, (q + 1) * this.S), k * this.S);
    }
    const t0 = data[0], dur = data[(n - 1) * this.S] - t0;
    for (let k = 0; k < n; k++) data[k * this.S] -= t0;
    const logs = this.logs.filter((l) => l.t >= t0 && l.t <= t0 + dur).map((l) => ({ t: l.t - t0, run: l.run }));
    if (same >= 0) this.clips.splice(same, 1);
    this.clips.push({ kind: w.kind, title: w.title, score: w.score, mark: clamp(w.at - t0, 0, dur), dur, n, data, logs, side: 1 });
    this.clips.sort((a, b) => b.score - a.score).splice(3);
  }

  // ---------- показ ----------
  start() {
    this.write(0, this.home, { ...this.shot, speed: 0, steer: 0, boost: 0, fallen: false, drifting: false, boosting: false, braking: false, grounded: true });
    // Лучшее — напоследок.
    this.order = [...this.clips].reverse();
    this.i = 0;
    this.open();
  }
  private order: Clip[] = [];
  private open() {
    const c = this.order[this.i];
    this.at = this.logI = 0;
    this.cut = -1;
    this.pose(c, 0);
    this.yaw = this.g.car.heading;
    this.onTitle(c.title(), this.i + 1, this.order.length);
  }
  /** Тот же момент с начала. */
  again() {
    this.open();
  }
  /** Следующий момент; false — всё показано. */
  next() {
    if (++this.i >= this.order.length) return false;
    this.open();
    return true;
  }
  stop() {
    this.order = [];
    this.rate = 1;
    this.apply(this.home, 0, 0, 0);
    this.tumble.puppet(null, 0, 0, 0);
  }
  /** Кадр повтора. false — клип кончился. dt уже замедлено. */
  update(dt: number) {
    const c = this.order[this.i];
    this.at += dt;
    const d = this.at - c.mark, slow = d > -0.3 && d < 0.85 ? 0.28 : 1;
    this.rate = damp(this.rate, slow, 14, dt / Math.max(0.1, this.rate));
    while (this.logI < c.logs.length && c.logs[this.logI].t <= this.at) c.logs[this.logI++].run();
    this.pose(c, Math.min(this.at, c.dur));
    this.film(c, dt / Math.max(0.1, this.rate));
    return this.at < c.dur;
  }
  private pose(c: Clip, t: number) {
    const S = this.S;
    let k = clamp(Math.floor(t / RATE), 0, c.n - 2);
    while (k > 0 && c.data[k * S] > t) k--;
    while (k < c.n - 2 && c.data[(k + 1) * S] <= t) k++;
    const a = c.data[k * S], b = c.data[(k + 1) * S];
    this.apply(c.data, k * S, (k + 1) * S, clamp((t - a) / Math.max(1e-4, b - a)));
  }
  private apply(d: Float32Array, a: number, b: number, k: number) {
    const L = (i: number) => lerp(d[a + i], d[b + i], k), W = (i: number) => d[a + i] + wrapAngle(d[b + i] - d[a + i]) * k;
    const { car, traffic } = this.g, s = this.shot, f = d[a + 13];
    car.pos.set(L(1), L(2), L(3));
    car.heading = wrapAngle(W(4));
    car.vel.set(L(15), 0, L(16));
    car.lean = L(7);
    this.rig.position.copy(car.pos);
    this.rig.rotation.set(0, car.heading, 0);
    this.tilt.rotation.set(W(5), W(6), L(7));
    this.tilt.position.set(0, L(8), L(9));
    Object.assign(s, { speed: L(10), steer: L(11), boost: L(12), grounded: !!(f & 1), drifting: !!(f & 2), braking: !!(f & 4), fallen: !!(f & 8), boosting: !!(f & 16), mood: MOODS[d[a + 14]] ?? 'smirk' });
    Object.assign(car, { speed: s.speed, steer: s.steer, grounded: s.grounded, drifting: s.drifting, braking: s.braking, boosting: s.boosting });
    a += BASE;
    b += BASE;
    this.tumble.puppet(s.fallen ? d : null, a, b, k);
    a += this.tumble.poseSize;
    b += this.tumble.poseSize;
    for (const q of this.actors) {
      q.visible = !!d[a];
      if (q.visible && d[b]) {
        q.position.set(lerp(d[a + 1], d[b + 1], k), lerp(d[a + 2], d[b + 2], k), lerp(d[a + 3], d[b + 3], k));
        q.quaternion.set(d[a + 4], d[a + 5], d[a + 6], d[a + 7]).slerp(_q.set(d[b + 4], d[b + 5], d[b + 6], d[b + 7]), k);
      }
      a += 8;
      b += 8;
    }
    traffic.pose(d, a, b, k);
  }

  /** Куда смотрит камера: на скутер или на летящего кота. */
  private subject(out: THREE.Vector3) {
    return this.shot.fallen ? out.copy(this.tumble.seen) : out.set(this.g.car.pos.x, this.g.car.pos.y + 0.95, this.g.car.pos.z);
  }
  private free = (x: number, y: number, z: number) => !this.g.city.map.blocked(x, z, y, 0.4);
  private clear(a: THREE.Vector3, b: THREE.Vector3) {
    for (let k = 1; k < 24; k++) if (this.g.city.map.blocked(a.x + ((b.x - a.x) * k) / 24, a.z + ((b.z - a.z) * k) / 24, a.y + ((b.y - a.y) * k) / 24)) return false;
    return true;
  }
  private spot: { c: Clip; p: THREE.Vector3 } | null = null;
  /** Камера стоит там, где всё случится, на свободной стороне. */
  private post(c: Clip) {
    if (this.spot?.c === c) return this.spot.p;
    const map = this.g.city.map, f = Math.floor(clamp(c.mark / RATE + 5, 0, c.n - 1)) * this.S, h = c.data[f + 4], y = c.data[f + 2], x = c.data[f + 1], z = c.data[f + 3], sn = Math.sin(h), cs = Math.cos(h);
    const p = new THREE.Vector3(x + sn * 4, y + 2.4, z + cs * 4), at = new THREE.Vector3(x, y + 1, z);
    for (const [a, b, up] of [[4.5, 4.6, 0.8], [4.5, -4.6, 0.8], [7.5, 2.4, 1.1], [7.5, -2.4, 1.1], [-3, 4.4, 1.6], [-3, -4.4, 1.6], [6, 0.8, 2.6]]) {
      const ex = x + sn * a - cs * b, ez = z + cs * a + sn * b, ground = map.heightAt(ex, ez, y + 0.6), ey = Math.max(ground + 0.5, y * 0.55 + ground * 0.45 + up);
      if (!this.free(ex, ey, ez) || !this.clear(new THREE.Vector3(ex, ey, ez), at)) continue;
      p.set(ex, ey, ez);
      break;
    }
    this.spot = { c, p };
    return p;
  }
  /** Три плана: проезд сбоку, точка у дороги, облёт спереди. */
  private film(c: Clip, dt: number) {
    const { camera: cam, city, car } = this.g, p = this.subject(_a), t = this.at;
    let shot = t < Math.max(0.9, c.mark - 1.5) ? 0 : t < c.mark + 1.05 ? 1 : 2;
    // Точка у дороги не должна снимать сквозь дом: пока кота не видно, едем рядом.
    if (shot === 1 && !this.clear(this.post(c), p)) shot = 0;
    const fresh = shot !== this.cut;
    this.yaw += wrapAngle(car.heading - this.yaw) * (fresh ? 1 : 1 - Math.exp(-3 * dt));
    const free = this.free;
    let fov = 46;
    if (shot === 1) {
      if (fresh) this.eye.copy(this.post(c));
      cam.position.copy(this.eye);
      const d = Math.max(1.5, cam.position.distanceTo(p));
      fov = clamp((Math.atan(2.1 / d) * 2 * 180) / Math.PI, 17, 64);
    } else {
      if (fresh && !shot) c.side = [1, -1].find((s) => free(p.x + Math.sin(this.yaw + s * 1.9) * 4.4, p.y, p.z + Math.cos(this.yaw + s * 1.9) * 4.4)) ?? 1;
      const a = this.yaw + c.side * (shot ? 0.55 + (t - c.mark) * 0.35 : 2.25 - t * 0.16), L = shot ? 3.7 : 4.3;
      let R = L;
      for (let q = 1; q < L; q += 0.3) if (!free(p.x + Math.sin(a) * q, p.y + 0.3, p.z + Math.cos(a) * q)) { R = Math.max(1.6, q - 0.5); break; }
      _b.set(p.x + Math.sin(a) * R, p.y + (shot ? 0.35 : 0.1) + (L - R) * 0.4, p.z + Math.cos(a) * R);
      if (fresh) cam.position.copy(_b);
      else cam.position.lerp(_b, 1 - Math.exp(-9 * dt));
      _b.sub(cam.position);
      cam.position.y = Math.max(cam.position.y, 0.4);
    }
    if (fresh) this.look.copy(p);
    else this.look.lerp(p, 1 - Math.exp(-16 * dt));
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    if (this.tall) fov = (Math.atan(Math.tan((fov * Math.PI) / 360) * 1.55) * 360) / Math.PI;
    cam.fov = fresh ? fov : damp(cam.fov, fov, 6, dt);
    cam.updateProjectionMatrix();
    this.cut = shot;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
