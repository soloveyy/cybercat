import { T } from '../i18n';
import { clamp } from '../core/util';
import type { Game } from './ctx';
import type { Drones } from './drones';
import type { Orders } from './orders';
import { persist, save } from './save';

export const SEATS = 2;
const PIXEL = 20, LUCK = 60;

/** Экипаж: два прирученных кота едут на кофре и помогают всю смену. */
export class Crew {
  /** Заезд дня и урок: помощники отдыхают. */
  off = false;
  onChange: () => void = () => {};
  private tease = 0;
  private luck = 0;
  constructor(private g: Game, private drones: Drones) {
    // Старые сохранения: в экипаже двое последних.
    if (!save.crew) save.crew = save.cats.slice(-SEATS);
  }
  get ids() {
    return (save.crew ?? []).filter((id) => save.cats.includes(id));
  }
  has(id: string) {
    return !this.off && this.ids.includes(id);
  }
  /** Взять в экипаж или высадить. Третий сменяет того, кто сел раньше. */
  toggle(id: string) {
    const now = this.ids;
    save.crew = now.includes(id) ? now.filter((q) => q !== id) : [...now, id].slice(-SEATS);
    persist();
    this.apply();
  }
  /** Нового кота сразу сажаем, если есть место. */
  join(id: string) {
    if (this.ids.length < SEATS) this.toggle(id);
    else this.onChange();
  }
  apply() {
    const o: Orders = this.g.orders;
    o.slack = this.has('szprotka') ? 1.2 : 1;
    o.tips = this.has('krolowa') ? 1.5 : 1;
    o.roofPay = this.has('sezam') ? 1.4 : 1;
    o.wait = this.has('kefir') ? 1.6 : 1;
    this.onChange();
  }
  reset() {
    this.tease = 6;
    this.luck = 0;
  }
  /** Клуска ловит кота за шиворот. true — падения не будет. */
  save() {
    if (!this.has('kluska') || this.luck > 0) return false;
    this.luck = LUCK;
    this.g.hud.pop(T.strays.kluska, 'mid', 'orange');
    this.g.sound.play('meow');
    return true;
  }
  update(dt: number) {
    const { car, hud, sound } = this.g;
    this.luck -= dt;
    this.tease -= dt;
    if (this.has('neon') && !car.boosting) car.boost = clamp(car.boost + 0.04 * dt);
    if (this.has('pixel') && this.tease <= 0 && this.drones.chasing) {
      this.tease = PIXEL;
      if (this.drones.lure()) hud.pop(T.strays.pixel, 'mid', 'cyan'), sound.play('meow');
    }
  }
}
