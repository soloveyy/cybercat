import * as THREE from 'three';
import { PITCH, col } from '../config';
import { clamp } from '../core/util';
import { glowMaterial } from '../render/glsl';
import { DISTRICTS, type ZoneId, zoneOf } from '../world/district';
import type { Game } from './ctx';
import { Beacon, type Stop } from './orders';
import { persist, save } from './save';

export type Medal = 0 | 1 | 2 | 3;
export const MEDALS = ['No medal', 'Bronze', 'Silver', 'Gold'];
interface Trial {
  id: ZoneId; name: string; brief: string;
  /** Где стоит отметка и как ставим скутер на старте. */
  at: [number, number]; yaw: number;
  time: number;
  /** Бронза, серебро, золото. low — чем меньше, тем лучше. */
  marks: [number, number, number]; low?: boolean;
  unit: (v: number) => string;
  /** Что дают за серебро и золото: номера вещей в save.owned. */
  silver: string; gold: string;
}
const m = (v: number) => `${v.toFixed(1)} m`, s = (v: number) => `${v.toFixed(1)} s`, n = (v: number) => Math.round(v).toLocaleString('en-US');
export const TRIALS: Trial[] = [
  { id: 'kazimierz', name: 'Drift night', brief: 'Drift through Kazimierz. Slides close together multiply', at: [PITCH - 7, 210], yaw: 0, time: 45, marks: [400, 900, 1600], unit: n, silver: 'sticker:lantern', gold: 'cabaret' },
  { id: 'podgorze', name: 'Mound jump', brief: 'Ride over Krakus Mound and fly. Three tries, the longest counts', at: [-3 * PITCH - 5, 341], yaw: Math.PI * 0.75, time: 70, marks: [25, 50, 85], unit: m, silver: 'sticker:mound', gold: 'aurora' },
  { id: 'huta', name: 'Works sprint', brief: 'Ten gates through the steelworks. Mind the chimneys', at: [2 * PITCH + 14, -331], yaw: Math.PI / 2, time: 75, marks: [56, 44, 35], low: true, unit: s, silver: 'sticker:gear', gold: 'foundry' },
  { id: 'old', name: 'Traffic run', brief: 'Pass cars as close as you dare. Chains multiply', at: [-PITCH - 7, -126], yaw: 0, time: 45, marks: [300, 700, 1300], unit: n, silver: 'sticker:trumpet', gold: 'bugler' },
];
/** Ворота через цеха: точка, направление, полуширина. */
const WORKS: [number, number, number, number, number][] = [
  [211.5, -306, 0, 1, 3.5], [211, -256, 0, 1, 8], [210, -196, 0, 1, 8], [211, -156, 0, 1, 5], [228, -127.5, 1, 0, 3.5],
  [252, -92, 0, 1, 9], [292.5, -62, 0, 1, 3.5], [292, -8, 0, 1, 7], [240, -43.5, -1, 0, 3.5], [184, -43.5, -1, 0, 3.8],
];

/** Испытания районов: у каждого своё умение, за медали — вещи, которых нет в продаже. */
export class Trials {
  readonly group = new THREE.Group();
  /** Урок и заезд дня: испытаний нет. */
  off = false;
  /** Сейчас не до того: погоня, гонка или заказ в руках. */
  busy = false;
  state: 'off' | 'grid' | 'run' = 'off';
  trial: Trial = TRIALS[0];
  onEnd: (t: Trial, medal: Medal, value: number, better: boolean, prizes: string[]) => void = () => {};
  value = 0;
  private near: Trial | null = null;
  private beacon = new Beacon();
  private count = 0;
  private lastN = 0;
  private left = 0;
  private chain = 0;
  private chainT = 0;
  private tries = 0;
  private from: THREE.Vector3 | null = null;
  private gate = 0;
  private arches: THREE.Mesh[] = [];
  private tint = new THREE.Color();

  constructor(private g: Game) {
    this.group.add(this.beacon.group);
    const k = [1, 0.35].map((v) => glowMaterial(/* glsl */ `
      float q = smoothstep(.35,.5,abs(fract(vUv.x*9.0 - uTime*1.4)-.5)); c = uCol*(.55 + 2.6*q)*uK;`, { uCol: { value: this.tint }, uK: { value: v } }, { side: THREE.DoubleSide }));
    for (const mat of k) {
      const a = new THREE.Mesh(new THREE.TorusGeometry(1, 0.026, 10, 64, Math.PI), mat);
      a.visible = false;
      this.arches.push(a);
      this.group.add(a);
    }
  }
  get active() {
    return this.state !== 'off';
  }
  medal(id: ZoneId): Medal {
    return (save.medals[id] ?? 0) as Medal;
  }
  /** Для карты: старты испытаний, где ещё нет золота. */
  get spots() {
    if (this.off || this.busy || this.active || this.g.orders.current) return [];
    return TRIALS.filter((t) => this.medal(t.id) < 3).map((t) => ({ x: t.at[0], z: t.at[1], c: DISTRICTS[t.id].color, r: 9 }));
  }
  reset() {
    this.stop();
    this.near = null;
    this.beacon.group.visible = false;
  }
  private stop() {
    this.state = 'off';
    this.from = null;
    this.g.orders.guide = this.g.orders.track = null;
    for (const a of this.arches) a.visible = false;
    this.g.hud.trial(null);
  }
  abort() {
    if (this.active) this.stop();
  }

  private place() {
    const { car, chase, traffic } = this.g, t = this.trial;
    traffic.clear(t.at[0], t.at[1], 26);
    car.reset(t.at[0], t.at[1], t.yaw, 1);
    chase.snap(car);
  }
  start(t: Trial) {
    const { hud, sound } = this.g;
    this.stop();
    this.trial = t;
    this.state = 'grid';
    this.count = 3.4;
    this.lastN = 4;
    this.left = t.time;
    this.value = this.chain = this.chainT = this.gate = 0;
    this.tries = 3;
    this.beacon.group.visible = false;
    this.tint.copy(col(DISTRICTS[t.id].color, 1.3));
    this.place();
    this.guide();
    hud.clear();
    hud.pop(t.name, 'mid', 'cyan');
    // На телефоне подсказка стоит над кнопками: там хватит последней фразы.
    hud.hint(document.body.classList.contains('touch') ? t.brief.split('. ').pop()! : `${t.brief}. The shift clock is stopped`);
    sound.play('ui');
  }
  private guide() {
    const { orders } = this.g, node = (v: number) => clamp(Math.round(v / PITCH), -4, 4);
    const stop = (x: number, z: number, name: string): Stop => ({ x, z, a: [node(x), node(z)], b: [node(x), node(z)], side: [0, 0], name });
    if (this.trial.id === 'huta') {
      const q = WORKS[this.gate];
      orders.guide = stop(q[0], q[1], 'Gate');
      orders.track = WORKS.slice(this.gate).map((w) => [w[0], w[1]]);
    } else if (this.trial.id === 'podgorze') {
      const h = this.g.city.map.mounds[0];
      orders.guide = stop(h.x, h.z, 'Top of the mound');
      orders.track = [[h.x, h.z]];
    } else {
      // Свободные испытания: вести некуда, но и заказы не отвлекают. Точка без имени нигде не рисуется.
      orders.guide = stop(this.trial.at[0], this.trial.at[1], '');
      orders.track = [];
    }
  }

  // --- События езды ---
  drift(pts: number) {
    if (this.state !== 'run' || this.trial.id !== 'kazimierz' || zoneOf(this.g.car.pos.x, this.g.car.pos.z) !== 'kazimierz') return;
    this.chain = this.chainT > 0 ? Math.min(5, this.chain + 1) : 1;
    this.chainT = 3.4;
    this.add(pts);
  }
  miss() {
    if (this.state !== 'run' || this.trial.id !== 'old') return;
    this.chain = this.chainT > 0 ? Math.min(10, this.chain + 1) : 1;
    this.chainT = 4;
    this.add(20);
  }
  private add(v: number) {
    const got = v * (1 + (this.chain - 1) * (this.trial.id === 'old' ? 0.5 : 0.25));
    this.value += got;
    this.g.hud.pop(`+${n(got)}${this.chain > 1 ? ` · chain ${this.chain}` : ''}`, 'mid', 'orange');
  }
  jump() {
    const p = this.g.car.pos, h = this.g.city.map.mounds[0];
    this.from = this.state === 'run' && this.trial.id === 'podgorze' && Math.hypot(p.x - h.x, p.z - h.z) < h.r ? p.clone() : null;
  }
  /** Приземлился: считаем дальность, если взлетел с кургана. */
  land(ok: boolean) {
    const a = this.from;
    this.from = null;
    if (!a || this.state !== 'run') return;
    const p = this.g.car.pos, d = Math.hypot(p.x - a.x, p.z - a.z);
    if (d < 6) return;
    this.tries--;
    if (ok) {
      const best = d > this.value;
      if (best) this.value = d;
      this.g.hud.pop(m(d), 'big', best ? 'orange' : 'cyan');
      this.g.hud.pop(best ? 'Your best so far' : `Best is ${m(this.value)}`, 'mid', 'cyan');
    } else this.g.hud.pop('Fell, no distance', 'mid', 'red');
    if (this.tries <= 0) this.finish();
  }

  private rank(v: number): Medal {
    const t = this.trial;
    return t.marks.reduce((k, q, i) => ((t.low ? v > 0 && v <= q : v >= q) ? i + 1 : k), 0) as Medal;
  }
  private finish(done = true) {
    const t = this.trial, v = this.value, medal = done ? this.rank(v) : 0, old = save.trials[t.id], was = this.medal(t.id), prizes: string[] = [];
    const better = done && v > 0 && (old === undefined || (t.low ? v < old : v > old));
    if (better) save.trials[t.id] = Math.round(v * 10) / 10;
    if (medal > was) save.medals[t.id] = medal;
    for (const [k, id] of [[2, t.silver], [3, t.gold]] as const) if (medal >= k && !save.owned.includes(id)) save.owned.push(id), prizes.push(id);
    persist();
    this.stop();
    this.onEnd(t, medal, v, better, prizes);
  }

  update(dt: number) {
    const { car, hud, sound, input, orders } = this.g;
    if (!this.active) {
      const free = !this.off && !this.busy && !orders.current;
      this.near = free ? (TRIALS.find((t) => Math.hypot(t.at[0] - car.pos.x, t.at[1] - car.pos.z) < 260) ?? null) : null;
      this.beacon.group.visible = !!this.near;
      if (!this.near) return hud.prompt('trial', '');
      const t = this.near, best = save.trials[t.id];
      this.beacon.place(t.at[0], t.at[1], this.g.city.map.heightAt(t.at[0], t.at[1]), DISTRICTS[t.id].color);
      this.beacon.update(this.g.time, car.pos);
      const here = Math.hypot(t.at[0] - car.pos.x, t.at[1] - car.pos.z) < 9 && !this.g.fallen, next = Math.min(2, this.medal(t.id));
      hud.prompt('trial', here ? `${t.name}: ${t.unit(t.marks[next])} for ${MEDALS[next + 1].toLowerCase()}${best !== undefined ? `, your best is ${t.unit(best)}` : ''}` : '');
      if (here && input.hit('KeyF')) this.start(t);
      return;
    }
    hud.prompt('trial', '');
    const t = this.trial;
    if (this.state === 'grid') {
      this.count -= dt;
      const k = Math.ceil(this.count - 0.4);
      if (k !== this.lastN) {
        this.lastN = k;
        hud.pop(k > 0 ? String(k) : 'Go', 'big', k > 0 ? 'orange' : 'cyan');
        sound.play(k > 0 ? 'tick' : 'turbo');
        if (k <= 0) this.state = 'run';
      }
    } else {
      this.chainT -= dt;
      // Прыжок считаем до конца, даже если время вышло в воздухе.
      if (!this.from) this.left -= dt;
      if (t.id === 'huta') this.value = t.time - this.left;
      if (Math.ceil(this.left) !== this.lastN && this.left < 6) (this.lastN = Math.ceil(this.left)), sound.play('tick');
      if (t.id === 'huta') this.gates();
      if (!this.active) return;
      if (this.left <= 0) return this.finish(t.id !== 'huta');
    }
    this.arches.forEach((a, i) => {
      const q = t.id === 'huta' ? WORKS[this.gate + i] : undefined;
      a.visible = !!q;
      if (q) a.position.set(q[0], 0, q[1]), (a.rotation.y = Math.atan2(q[2], q[3])), a.scale.set(q[4], Math.max(5.4, q[4] * 0.92), 5);
    });
    // Следующая медаль: сколько до неё осталось.
    const now = this.rank(this.value), goal = t.low ? t.marks.filter((q) => this.value <= q).length - 1 : Math.min(2, now);
    const live = t.id === 'kazimierz' && car.drifting ? ` +${n(car.driftPts * 2)}` : '';
    hud.trial({
      name: t.name, color: DISTRICTS[t.id].color, score: t.id === 'huta' ? `Gate ${this.gate + 1} of ${WORKS.length}` : t.unit(this.value) + live,
      time: t.id === 'huta' ? s(this.value) : t.id === 'podgorze' ? `${this.tries} ${this.tries === 1 ? 'try' : 'tries'} left` : s(Math.max(0, this.left)),
      goal: t.low ? (goal < 0 ? 'No medal in this run' : `${MEDALS[goal + 1]} until ${t.unit(t.marks[goal])}`) : now === 3 ? 'Gold is yours' : `${MEDALS[goal + 1]} at ${t.unit(t.marks[goal])}`,
      k: t.low ? 1 - clamp(this.value / t.marks[0]) : clamp(this.value / t.marks[goal]),
    });
  }
  private gates() {
    const { car, sound } = this.g, [x, z, dx, dz, w] = WORKS[this.gate];
    const al = (car.pos.x - x) * dx + (car.pos.z - z) * dz, la = Math.abs((car.pos.x - x) * dz - (car.pos.z - z) * dx);
    if (al < -1.5 || al > 18 || la > w + 0.8) return;
    this.gate++;
    sound.play('gate');
    car.boost = Math.min(1, car.boost + 0.14);
    if (this.gate >= WORKS.length) return this.finish();
    this.guide();
  }
}
