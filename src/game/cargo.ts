import { clamp, damp } from '../core/util';
import type { Game } from './ctx';

export type Cargo = 'plain' | 'soup' | 'glass' | 'bomb' | 'fuel';
interface Kind { label: string; color: string; pay: number; tip: string; items: string[] }

export const CARGO: Record<Cargo, Kind> = {
  plain: { label: '', color: '#00e5ff', pay: 1, tip: '', items: ['plasma pierogi', 'poppy seed obwarzanek', 'a paw for a cyberdog', 'an unlabeled flash drive', 'a sock. Just one', 'zapiekanka XXL', 'a build-your-own drone kit', 'night-shift medicine'] },
  soup: { label: 'Do not spill', color: '#ffb23e', pay: 1.35, tip: 'Soup on board: hard turns, drifts and jumps spill it', items: ['ramen, filled to the brim', 'żurek in an open pot', 'four coffees, no lids', 'barszcz, dangerously red'] },
  glass: { label: 'Fragile', color: '#8fe9ff', pay: 1.3, tip: 'Fragile cargo: every bump costs three times more', items: ['a Wawel layer cake', 'grandma’s crystal vase', 'a rack of vintage CRT tubes', 'an aquarium. Occupied'] },
  bomb: { label: 'Ticking', color: '#ff3a24', pay: 1.9, tip: 'It’s ticking! Stay above 40 km/h or it goes off', items: ['a suspiciously warm box', 'a box that hums back', 'an alarm clock. Probably'] },
  fuel: { label: 'Volatile', color: '#b4ff39', pay: 1.5, tip: 'Volatile fuel: free boost from the fumes, but one hard crash and it blows', items: ['a crate of CAT FUEL', 'plasma cells, no paperwork', 'homemade rocket fuel'] },
};
/** Ниже этой скорости коробка начинает отсчёт: 40 км/ч. */
const FUSE_SPEED = 11.1;

/** Поведение особого груза в пути: плеск, бой, часовой механизм, пары топлива. */
export class CargoWatch {
  /** Заряд часового механизма: 1 — спокойно, 0 — взрыв. */
  fuse = 1;
  /** Защита кофра из гаража: доля урона, которая доходит до груза. */
  guard = 1;
  onBlast: () => void = () => {};
  private px = 0;
  private pz = 0;
  private a = 0;
  private hold = 0;
  private tickT = 0;
  private seen = new Set<Cargo>();
  constructor(private g: Game) {}

  get kind(): Cargo {
    return this.g.orders.current?.cargo ?? 'plain';
  }
  start() {
    this.fuse = 1;
    this.hold = 5;
    this.a = 0;
    this.px = this.g.car.vel.x;
    this.pz = this.g.car.vel.z;
    const k = CARGO[this.kind];
    if (k.tip) {
      this.g.hud.pop(k.label, 'mid', this.kind === 'bomb' ? 'red' : 'orange');
      if (!this.seen.has(this.kind)) this.g.hud.hint(k.tip);
      this.seen.add(this.kind);
    }
  }
  hurt(k: number) {
    const o = this.g.orders;
    if (o.current) o.intact = Math.max(0.1, o.intact - k * this.guard * (this.kind === 'glass' ? 3 : 1));
  }
  /** Удар силой p. Возвращает true, если груз взорвался. */
  crash(p: number) {
    if (this.kind === 'fuel' && p > 11) return this.blast(), true;
    if (p > 9) this.hurt(0.05);
    else if (this.kind === 'glass' && p > 4.5) this.hurt(0.02);
    if (this.kind === 'glass' && p > 4.5) this.g.sound.play('glass', 0.5);
    if (this.kind === 'soup' && p > 4) this.spill(clamp(p / 90, 0, 0.18));
    return false;
  }
  land(air: number) {
    if (this.kind === 'soup') this.spill(clamp(air * 0.12, 0, 0.2));
    if (this.kind === 'glass' && air > 0.7) this.hurt(0.03 * air);
  }
  private spill(k: number) {
    const { orders, fx, car } = this.g;
    if (k < 0.001) return;
    orders.intact = Math.max(0.1, orders.intact - k * this.guard);
    const s = Math.sin(car.heading), c = Math.cos(car.heading), n = Math.min(14, 1 + k * 90);
    for (let i = 0; i < n; i++) fx.emit(car.pos.x - s * 0.7, car.pos.y + 1.35, car.pos.z - c * 0.7, car.vel.x * 0.75 + (Math.random() - 0.5) * 2.5, 1.2 + Math.random() * 1.6, car.vel.z * 0.75 + (Math.random() - 0.5) * 2.5, 1.5, 0.62, 0.12, 0.7, 0.06, 9);
  }

  update(dt: number) {
    const { car, orders, sound, fx, hud } = this.g;
    const ax = (car.vel.x - this.px) / Math.max(dt, 1e-3), az = (car.vel.z - this.pz) / Math.max(dt, 1e-3);
    this.px = car.vel.x;
    this.pz = car.vel.z;
    this.a = damp(this.a, Math.min(70, Math.hypot(ax, az)), 7, dt);
    this.hold -= dt;
    if (!orders.current) return hud.cargo(null);
    const k = CARGO[this.kind];
    if (this.kind === 'soup' && !this.g.fallen) this.spill(clamp((this.a - 27) / 40, 0, 1) * (car.drifting ? 0.34 : 0.22) * dt);
    if (this.kind === 'fuel') {
      car.boost = Math.min(1, car.boost + 0.11 * dt);
      if (Math.random() < 0.25) fx.emit(car.pos.x - Math.sin(car.heading) * 0.7, car.pos.y + 1.4, car.pos.z - Math.cos(car.heading) * 0.7, car.vel.x * 0.6, 1.4, car.vel.z * 0.6, 0.5, 1.4, 0.1, 0.7, 0.09, -0.6);
    }
    if (this.kind === 'bomb') {
      const calm = car.speed > FUSE_SPEED || this.hold > 0;
      this.fuse = clamp(this.fuse + (calm ? dt / 9 : -dt / 6));
      this.tickT -= dt;
      if (this.tickT <= 0) {
        this.tickT = 0.1 + this.fuse * 0.75;
        sound.play('beep', 1.6 - this.fuse);
        fx.burst(2 + Math.round((1 - this.fuse) * 6), car.pos.x - Math.sin(car.heading) * 0.75, car.pos.y + 1.3, car.pos.z - Math.cos(car.heading) * 0.75, 1.4, [8, 0.4, 0.2], 0.05);
      }
      if (this.fuse <= 0) return this.blast();
    }
    hud.cargo(k.label ? { label: k.label, color: k.color, v: this.kind === 'bomb' ? this.fuse : orders.intact } : null);
  }

  /** Взрыв: груз потерян, машины вокруг разлетаются, кот летит. */
  blast() {
    const { car, fx, sound, chase, traffic, orders, hud } = this.g, p = car.pos;
    orders.lose(p);
    this.fuse = 1;
    sound.play('boom', 1);
    chase.kick(1);
    fx.burst(120, p.x, p.y + 1, p.z, 15, [8, 3, 0.4], 0.09);
    fx.burst(60, p.x, p.y + 1, p.z, 8, [6, 1, 0.2], 0.14);
    for (let i = 0; i < 26; i++) fx.emit(p.x, p.y + 1, p.z, (Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7, 0.2, 0.18, 0.18, 1.4, 0.9, -1.2);
    traffic.blast(p.x, p.z, 15, 13);
    hud.pop('Boom', 'big', 'red');
    this.g.fall(17, car.vel.x * 0.7, car.vel.z * 0.7, 6.5);
    this.onBlast();
  }
}
