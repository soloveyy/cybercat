import { clamp, damp } from '../core/util';
import type { Controls } from './vehicle';

type Kind = 'Backflip' | 'Front flip' | 'Spin';
const TURN = Math.PI * 2, TIME = 0.66;
const PTS: Record<Kind, number> = { Backflip: 90, 'Front flip': 80, Spin: 60 };

/** Трюки в прыжке: пробел с направлением крутит скутер, приземляться надо на колёса. */
export class Tricks {
  pitch = 0;
  yaw = 0;
  private kind: Kind | null = null;
  private a = 0;
  private done: Kind[] = [];
  get active() {
    return !!this.kind;
  }
  reset() {
    this.kind = null;
    this.a = this.pitch = this.yaw = 0;
    this.done = [];
  }
  /** Возвращает имя трюка, если оборот только что закрыт. */
  update(dt: number, c: Controls, air: boolean): Kind | null {
    let out: Kind | null = null;
    if (air) {
      const want: Kind | null = !c.drift ? null : c.brake ? 'Backflip' : Math.abs(c.steer) > 0.5 ? 'Spin' : c.throttle ? 'Front flip' : null;
      if (!this.kind && want) (this.kind = want), (this.a = 0), (this.sign = want === 'Spin' ? -Math.sign(c.steer) : want === 'Backflip' ? -1 : 1);
      if (this.kind) {
        // Отпустил рано — докручивает сам, если прошёл хотя бы треть.
        const on = c.drift || this.a > TURN * 0.33;
        this.a += (on ? 1 : -1) * (TURN / TIME) * dt;
        if (this.a >= TURN) {
          out = this.kind;
          this.done.push(out);
          this.kind = null;
          this.a = 0;
        } else if (this.a <= 0) (this.kind = null), (this.a = 0);
      }
    }
    const v = this.a * this.sign, flip = this.kind && this.kind !== 'Spin';
    if (air || this.kind) (this.pitch = flip ? v : 0), (this.yaw = this.kind === 'Spin' ? v : 0);
    else (this.pitch = damp(this.pitch, 0, 14, dt)), (this.yaw = damp(this.yaw, 0, 14, dt));
    return out;
  }
  private sign = 1;
  /** Приземление: сколько очков и удержался ли кот. */
  land() {
    const left = Math.min(this.a, TURN - this.a), bad = !!this.kind && left > 1.15, list = this.done;
    const pts = bad ? 0 : list.reduce((s, k, i) => s + PTS[k] * (1 + i * 0.5), 0);
    // Недокрученный остаток плавно гасим.
    const v = this.kind ? (this.a > Math.PI ? this.a - TURN : this.a) * this.sign : 0;
    if (this.kind === 'Spin') this.yaw = v;
    else if (this.kind) this.pitch = v;
    this.kind = null;
    this.a = 0;
    this.done = [];
    return { bad, pts: Math.round(pts), n: list.length, name: clamp(list.length, 0, 9) ? list[list.length - 1] : '' };
  }
}
