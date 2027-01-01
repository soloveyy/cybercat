import * as THREE from 'three';
import { PITCH, neonMat } from '../config';
import { loft, merge } from '../core/geo';
import { clamp, damp, toAxis, wrapAngle } from '../core/util';
import type { Game } from './ctx';
import { TALENT } from './crew';
import { persist, save } from './save';
import { DISTRICTS, zoneOf } from '../world/district';

interface Def { id: string; name: string; x: number; z: number; y?: number; a: string; b: string; eye: string }
const LIST: Def[] = [
  { id: 'paczek', name: 'Pączek', x: 13, z: 96, a: '#d98a3a', b: '#8a4a1c', eye: '#8dff1f' },
  { id: 'kluska', name: 'Kluska', x: 21, z: -24, a: '#e9e4dc', b: '#b9a894', eye: '#00e5ff' },
  { id: 'zurek', name: 'Żurek', x: -97, z: -52, a: '#8b8f98', b: '#4a4e57', eye: '#ffd23e' },
  { id: 'pixel', name: 'Pixel', x: 126, z: 97, a: '#15161c', b: '#15161c', eye: '#ff3fe9' },
  { id: 'ogorek', name: 'Ogórek', x: -222, z: 112, a: '#6f6a4c', b: '#37351f', eye: '#8dff1f' },
  { id: 'kefir', name: 'Kefir', x: 181, z: -210, a: '#f2f2f5', b: '#f2f2f5', eye: '#38a8ff' },
  { id: 'sezam', name: 'Sezam', x: -152, z: 222, y: 6.2, a: '#c9a26a', b: '#7a5628', eye: '#00e5ff' },
  { id: 'szprotka', name: 'Szprotka', x: 58, z: 347, a: '#5c6675', b: '#c9d2de', eye: '#19ffb2' },
  { id: 'mruczek', name: 'Mruczek', x: 152, z: -134, y: 6.2, a: '#3a2a22', b: '#1c130f', eye: '#ffb02e' },
  { id: 'bigos', name: 'Bigos', x: -265, z: -181, a: '#a5552a', b: '#f0dcc4', eye: '#ffd23e' },
  { id: 'neon', name: 'Neon', x: 282, z: 57, a: '#1b1030', b: '#5a2a9c', eye: '#ff3fe9' },
  { id: 'krolowa', name: 'Królowa', x: -44, z: 14, a: '#d9d2c8', b: '#4d3a2e', eye: '#38a8ff' },
];
export const STRAYS = LIST.length;
type Mode = 'sit' | 'flee' | 'gone' | 'home';
interface Stray { d: Def; obj: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D; x: number; z: number; y: number; yaw: number; home: number; mode: Mode; t: number; hop: number }

const fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.85, sheen: 1, sheenRoughness: 0.45, sheenColor: 0xffe2c8 });
/** Красим по вершинам: полосы, светлая грудка, носочки. */
function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => THREE.Color) {
  const q = g.index ? g.toNonIndexed() : g, p = q.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k);
  return q;
}
/** Сидящий кот: тело, голова и хвост отдельно, чтобы жили. */
function model(d: Def) {
  const A = new THREE.Color(d.a), B = new THREE.Color(d.b), L = A.clone().lerp(new THREE.Color('#fff4e6'), 0.55), pink = new THREE.Color('#e8839a'), M = new THREE.Color();
  const obj = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, n = 26) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75)).scale(sx, sy, sz).translate(x, y, z);
  const band = (v: number, w: number) => clamp((Math.sin(v) - w) * 5);
  const coat = (x: number, y: number, z: number) => M.copy(A).lerp(B, band(y * 62 + Math.abs(x) * 16 - z * 26, 0.25) * clamp(0.75 - z * 9)).lerp(L, clamp((z - 0.02) * 22) * clamp(1.5 - Math.abs(x) * 22) * clamp((y - 0.08) * 14));
  const sock = (x: number, y: number, z: number) => coat(x, y, z).lerp(L, clamp((0.075 - y) * 40));
  const body = merge([
    paint(loft([{ z: -0.105, y: 0.02, w: 0.095, h: 0.1, a: 90 }, { z: -0.1, y: 0.07, w: 0.128, h: 0.135, a: 90 }, { z: -0.075, y: 0.17, w: 0.108, h: 0.112, a: 80 }, { z: -0.03, y: 0.27, w: 0.08, h: 0.085, a: 70 }, { z: 0.0, y: 0.36, w: 0.06, h: 0.062, a: 72 }], 30, 8), coat),
    ...[-1, 1].flatMap((s) => [
      paint(ball(0.074, s * 0.082, 0.078, -0.03, 0.72, 1, 1.32), coat),
      paint(ball(0.032, s * 0.088, 0.02, 0.085, 0.95, 0.68, 1.7), sock),
      paint(new THREE.CapsuleGeometry(0.024, 0.2, 6, 14).rotateX(-0.1).translate(s * 0.04, 0.13, 0.068), sock),
      paint(ball(0.029, s * 0.04, 0.02, 0.094, 1, 0.7, 1.35), sock),
    ]),
    paint(ball(0.066, 0, 0.27, 0.018, 1, 1.35, 0.8), coat),
  ]);
  const face = (x: number, y: number, z: number) => {
    const top = clamp((y - 0.015) * 24);
    M.copy(A).lerp(B, Math.max(band(Math.abs(x) * 128 + 1.9, 0.35) * top, band(y * 105 + 0.6, 0.45) * clamp((Math.abs(x) - 0.062) * 40) * clamp(1 - z * 9)));
    return M.lerp(L, clamp((z - 0.062) * 30) * clamp((0.012 - y) * 55));
  };
  const ear = (s: number, k: number, c: THREE.Color | null) => paint(new THREE.ConeGeometry(0.047 * k, 0.098 * k, 18, 3).scale(1, 1, 0.42).rotateZ(-s * 0.3).rotateY(s * 0.25).translate(s * 0.064, 0.112 - (1 - k) * 0.03, 0.004 + (1 - k) * 0.034), c ? () => c : (_x, y) => M.copy(A).lerp(B, clamp((y - 0.11) * 14)));
  const skull = merge([
    paint(ball(0.102, 0, 0, 0, 1.13, 0.9, 0.94, 44), face),
    ...[-1, 1].flatMap((s) => [ear(s, 1, null), ear(s, 0.66, pink), paint(ball(0.031, s * 0.021, -0.034, 0.083, 1.05, 0.8, 0.72, 16), () => L), paint(ball(0.04, s * 0.076, -0.032, 0.03, 0.9, 0.85, 1.05, 16), face)]),
    paint(ball(0.0125, 0, -0.012, 0.1, 1.3, 0.75, 0.8, 12), () => pink),
  ]);
  const wire = new THREE.MeshBasicMaterial({ color: 0xcfc8c0 });
  head.add(new THREE.Mesh(skull, fur), new THREE.Mesh(merge([-1, 1].flatMap((s) => [-1, 0, 1].map((k) => new THREE.CylinderGeometry(0.0008, 0.0014, 0.11, 4).rotateZ(Math.PI / 2 + s * k * 0.16).rotateY(-s * 0.35).translate(s * 0.092, -0.03 + k * 0.009, 0.075)))), wire));
  const eye = neonMat(d.eye, 1.25), black = new THREE.MeshBasicMaterial({ color: 0x050507 }), glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.add(new THREE.Mesh(ball(0.0235, 0, 0, -0.004, 1, 0.98, 0.4, 20), black), new THREE.Mesh(ball(0.0205, 0, 0, 0, 1, 0.98, 0.42, 20), eye), new THREE.Mesh(ball(0.0165, 0, 0, 0.0046, 0.4, 1, 0.3, 14), black), new THREE.Mesh(ball(0.0042, 0.006, 0.009, 0.0085, 1, 1, 0.5, 8), glint));
    e.position.set(s * 0.045, 0.014, 0.08);
    e.rotation.set(-0.12, s * 0.5, s * 0.16);
    head.add(e);
  }
  head.position.set(0, 0.435, 0.03);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.1, 0.0, -0.05], [0.19, 0.005, 0.02], [0.2, 0.012, 0.14], [0.13, 0.03, 0.23]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const rings = (x: number, _y: number, z: number) => M.copy(A).lerp(B, Math.max(band((x + z) * 88, 0.1), clamp((z - 0.17) * 30)));
  tail.add(new THREE.Mesh(merge([paint(new THREE.TubeGeometry(curve, 40, 0.023, 10), rings), paint(ball(0.0235, 0.13, 0.03, 0.23, 1, 1, 1, 12), rings)]), fur));
  tail.position.set(0, 0.03, -0.17);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.007, 8, 30).rotateX(1.3).translate(0, 0.352, 0.006), neonMat(d.eye, 1.7));
  obj.add(new THREE.Mesh(body, fur), head, tail, collar);
  return { obj, head, tail };
}

/** Бездомные коты: подъехать тихо, помурчать, и кот ваш. */
export class Strays {
  readonly group = new THREE.Group();
  /** Экипаж едет на кофре. */
  readonly buddy = new THREE.Group();
  /** Кто сейчас в экипаже. */
  crew: () => string[] = () => [];
  onTame: (id: string) => void = () => {};
  private riders: { head: THREE.Object3D; tail: THREE.Object3D }[] = [];
  private list: Stray[] = [];
  private k = 0;
  private purrT = 0;
  private told = false;

  constructor(private g: Game) {
    for (const d of LIST) {
      const m = model(d), p = this.spot(d), yaw = Math.atan2(toAxis(p.x, PITCH) * -1, toAxis(p.z, PITCH) * -1);
      m.obj.position.set(p.x, p.y, p.z);
      m.obj.scale.setScalar(1.35);
      this.group.add(m.obj);
      this.list.push({ d, ...m, ...p, yaw, home: yaw, mode: 'sit', t: 0, hop: 0 });
    }
    this.buddy.position.set(0, 1.16, -0.83);
    this.reset();
  }
  /** Ближайшее свободное место: не в стене, не на дороге, не на трамплине. */
  private spot(d: Def) {
    const map = this.g.city.map, h = d.y ?? 0;
    for (let k = 0; k < 220; k++) {
      const r = k * 0.09, a = k * 2.4, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      const road = !h && Math.max(Math.abs(x), Math.abs(z)) > 74 && Math.min(Math.abs(toAxis(x, PITCH)), Math.abs(toAxis(z, PITCH))) < 11 && Math.abs(z) < 346;
      if (road || map.blocked(x, z, h + 0.3, 0.7) || map.rampAt(x, z)) continue;
      return { x, z, y: map.heightAt(x, z, h) };
    }
    return { x: d.x, z: d.z, y: h };
  }
  get count() {
    return save.cats.length;
  }
  /** Прибавка к чаевым и оплате. */
  /** Заезд дня: прибавка за котов не считается. */
  off = false;
  get bonus() {
    return this.off ? 1 : 1 + this.count * 0.02;
  }
  names() {
    return LIST.map((d) => ({ id: d.id, name: d.name, a: d.a, b: d.b, eye: d.eye, on: save.cats.includes(d.id), where: `${DISTRICTS[zoneOf(d.x, d.z)].name}${d.y ? ', on a roof' : ''}` }));
  }
  reset() {
    this.k = 0;
    this.g.hud.prompt('purr', '');
    for (const s of this.list) {
      s.mode = save.cats.includes(s.d.id) ? 'home' : 'sit';
      this.put(s);
    }
    this.seat();
  }
  private put(s: Stray) {
    const p = this.spot(s.d);
    Object.assign(s, p, { yaw: s.home, t: 0, hop: 0 });
    s.obj.position.set(p.x, p.y, p.z);
    s.obj.rotation.set(0, s.yaw, 0);
    s.obj.visible = s.mode === 'sit';
  }
  seat() {
    this.buddy.clear();
    const who = this.off ? [] : LIST.filter((q) => this.crew().includes(q.id));
    this.riders = who.map((d, i) => {
      const m = model(d), two = who.length > 1;
      m.obj.scale.setScalar(two ? 0.68 : 0.76);
      if (two) m.obj.position.x = i ? 0.15 : -0.15;
      this.buddy.add(m.obj);
      return m;
    });
  }

  /** Ночное зрение показывает котов на карте издалека. */
  scan = false;
  update(dt: number, t: number) {
    const { car, hud, input, sound, fx, city } = this.g, p = car.pos;
    let here: Stray | null = null;
    for (const s of this.list) {
      if (s.mode === 'home') continue;
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), level = Math.abs(p.y - s.y) < 2;
      s.t += dt;
      if (s.mode === 'gone') {
        if (s.t > 9 && d > 40) (s.mode = 'sit'), this.put(s);
        continue;
      }
      s.obj.visible = d < 130;
      if (d < (this.scan ? 300 : 110) && (this.scan || s.y < 1 || p.y > 3 || d < 60)) hud.marks.push({ x: s.x, z: s.z, c: '#ffdcb0', r: 7 });
      if (d > 60) continue;
      if (s.mode === 'flee') {
        // Прыжками прочь от скутера, по пути огибая стены.
        const v = 8.5 * dt;
        let a = s.yaw;
        for (const o of [0, 0.6, -0.6, 1.2, -1.2, 2]) if (!city.map.blocked(s.x + Math.sin(s.yaw + o) * 0.9, s.z + Math.cos(s.yaw + o) * 0.9, s.y + 0.3, 0.2)) { a = s.yaw + o; break; }
        s.yaw = a;
        s.x += Math.sin(a) * v;
        s.z += Math.cos(a) * v;
        s.hop = Math.abs(Math.sin(s.t * 11)) * 0.24;
        s.obj.position.set(s.x, city.map.heightAt(s.x, s.z, s.y) + s.hop, s.z);
        s.obj.rotation.set(-Math.cos(s.t * 11) * 0.3, a, 0);
        if (s.t > 1.7) (s.mode = 'gone'), (s.t = 0), (s.obj.visible = false), fx.burst(14, s.x, s.y + 0.3, s.z, 2.2, [0.5, 1.6, 2.4], 0.03);
        continue;
      }
      // Сидит, смотрит на гостя, машет хвостом.
      const look = d < 24 ? clamp(wrapAngle(Math.atan2(dx, dz) - s.yaw), -1.25, 1.25) : Math.sin(t * 0.4 + s.x) * 0.6;
      s.head.rotation.set(d < 24 ? -0.12 : 0, damp(s.head.rotation.y, look, 6, dt), Math.sin(t * 0.8 + s.z) * 0.06);
      s.tail.rotation.y = Math.sin(t * 1.9 + s.x) * 0.35;
      if (level && d < 9.5 && car.speed > 9) {
        s.mode = 'flee';
        s.t = 0;
        s.yaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5);
        sound.play('hiss');
        hud.pop(`${s.d.name} got scared`, 'small', 'red');
        if (!this.told) hud.hint('Ride up to stray cats slowly'), (this.told = true);
      } else if (level && d < 5.2 && !this.g.fallen) here = s;
    }
    const slow = car.speed < 4;
    hud.prompt('purr', here ? (slow ? `Hold to purr to ${here.d.name}` : 'Slow down, don’t scare the cat') : '', here && slow ? 'Q' : '');
    if (here && slow && input.purr) {
      this.k += dt / 1.9;
      this.purrT -= dt;
      if (this.purrT <= 0) (this.purrT = 0.044), sound.play('purr', 0.6 + this.k * 0.5);
      if (Math.random() < dt * 14) fx.emit(here.x + (Math.random() - 0.5) * 0.4, here.y + 0.7, here.z + (Math.random() - 0.5) * 0.4, 0, 0.9, 0, 3.2, 0.7, 1.7, 0.8, 0.07, -0.4);
      if (this.k >= 1) this.tame(here);
    } else this.k = Math.max(0, this.k - dt * 0.7);
    hud.charge('purr', this.k);
    this.riders.forEach((b, i) => {
      b.head.rotation.set(-0.05, Math.sin(t * (0.7 + i * 0.13) + i * 2) * 0.8, car.steer * -0.2);
      b.tail.rotation.y = Math.sin(t * 2.6 + i) * 0.4;
    });
  }
  private tame(s: Stray) {
    const { hud, sound, fx } = this.g;
    this.k = 0;
    s.mode = 'home';
    s.obj.visible = false;
    save.cats.push(s.d.id);
    persist();
    this.onTame(s.d.id);
    this.seat();
    fx.burst(40, s.x, s.y + 0.5, s.z, 3.5, [4, 0.9, 2.2], 0.05);
    sound.play('meow');
    hud.pop(`${s.d.name} is coming with you`, 'big', 'orange');
    hud.pop(TALENT[s.d.id].title, 'mid', 'cyan');
    hud.hint(`${s.d.name}: ${TALENT[s.d.id].text}. Strays ${this.count} of ${STRAYS}`);
    hud.face('happy', 2.5);
    if (this.count === STRAYS) {
      save.bank += 1500;
      persist();
      hud.pop('The whole family is here · +1,500 zł to your bank', 'mid', 'orange');
    }
  }
}
