import * as THREE from 'three';
import { PITCH } from '../config';
import { T, coins } from '../i18n';
import { clamp, damp, toAxis, wrapAngle } from '../core/util';
import type { Game } from './ctx';
import { persist, save } from './save';
import { type Def, LIST, strayModel } from '../player/stray';
import { zoneOf } from '../world/district';

export const STRAYS = LIST.length;

type Mode = 'sit' | 'flee' | 'gone' | 'home';
interface Stray { d: Def; obj: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D; x: number; z: number; y: number; yaw: number; home: number; mode: Mode; t: number; hop: number }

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
      const m = strayModel(d), p = this.spot(d), yaw = Math.atan2(toAxis(p.x, PITCH) * -1, toAxis(p.z, PITCH) * -1);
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
    return LIST.map((d) => ({ id: d.id, a: d.a, b: d.b, eye: d.eye, on: save.cats.includes(d.id), where: ((z: string) => (d.y ? T.strays.roof(z) : z))(T.zones[zoneOf(d.x, d.z)].name) }));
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
      const m = strayModel(d), two = who.length > 1;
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
        hud.pop(T.strays.scared(T.cats[s.d.id].name), 'small', 'red');
        if (!this.told) hud.hint(T.strays.slowly), (this.told = true);
      } else if (level && d < 5.2 && !this.g.fallen) here = s;
    }
    const slow = car.speed < 4;
    hud.prompt('purr', here ? (slow ? T.strays.purr(T.cats[here.d.id].name) : T.strays.slow) : '', here && slow ? 'Q' : '');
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
    const { hud, sound, fx } = this.g, cat = T.cats[s.d.id];
    this.k = 0;
    s.mode = 'home';
    s.obj.visible = false;
    save.cats.push(s.d.id);
    persist();
    this.onTame(s.d.id);
    this.seat();
    fx.burst(40, s.x, s.y + 0.5, s.z, 3.5, [4, 0.9, 2.2], 0.05);
    sound.play('meow');
    hud.pop(T.strays.joined(cat.name), 'big', 'orange');
    hud.pop(cat.title, 'mid', 'cyan');
    hud.hint(T.strays.about(cat.name, cat.text, this.count, STRAYS));
    hud.face('happy', 2.5);
    if (this.count === STRAYS) {
      save.bank += 1500;
      persist();
      hud.pop(T.strays.family(coins(1500)), 'mid', 'orange');
    }
  }
}
