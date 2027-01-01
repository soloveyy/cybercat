import { clamp } from '../core/util';
import type { Game } from './ctx';
import type { Drones } from './drones';
import type { Orders } from './orders';
import { persist, save } from './save';

/** Что умеет каждый прирученный кот. */
export const TALENT: Record<string, { title: string; text: string }> = {
  paczek: { title: 'Soft landing', text: 'Sits on the parcel: cargo takes 45% less damage' },
  kluska: { title: 'Lucky charm', text: 'Once a minute keeps you in the saddle after a hard hit' },
  zurek: { title: 'Dry paws', text: 'Wet roads and storms no longer steal your grip' },
  pixel: { title: 'Drone tease', text: 'Lures a drone away every 20 seconds' },
  ogorek: { title: 'Alley guide', text: 'Shortcuts stay on the map without night vision' },
  kefir: { title: 'Peacemaker', text: 'Clients calm down twice as fast, late orders wait longer' },
  sezam: { title: 'Roof cat', text: 'Forgives botched tricks, rooftop orders pay +40%' },
  szprotka: { title: 'Good nose', text: 'Finds the address early: +20% time on every order' },
  mruczek: { title: 'Night eyes', text: 'Night vision lasts longer and charges twice as fast' },
  bigos: { title: 'Brawler', text: 'Bikers fall from lighter hits and pay double' },
  neon: { title: 'Live wire', text: 'Boost slowly charges on its own' },
  krolowa: { title: 'Royal smile', text: 'Tips are half as big again' },
};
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
    this.g.hud.pop('Kluska pulled you back up', 'mid', 'orange');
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
      if (this.drones.lure()) hud.pop('Pixel lured a drone away', 'mid', 'cyan'), sound.play('meow');
    }
  }
}
