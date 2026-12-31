import type { Pcat } from '../player/pcat';
import { PAINTS } from '../player/pcat';
import type { Vehicle } from '../player/vehicle';
import type { Sound } from '../core/audio';
import type { CargoWatch } from './cargo';
import type { Drones } from './drones';
import { persist, save } from './save';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const PRICE = [120, 240, 420, 700];
const PARTS = [
  { id: 'motor', name: 'Motor', text: 'Stronger pull, higher top speed' },
  { id: 'tires', name: 'Tires', text: 'More grip, especially in the rain' },
  { id: 'cell', name: 'Power cell', text: 'Boost lasts longer' },
  { id: 'coil', name: 'Drift coil', text: 'Drifts charge boost faster' },
  { id: 'eye', name: 'Cyber eye', text: 'Hacks drones faster, from farther away' },
  { id: 'case', name: 'Topcase', text: 'Cargo takes less damage' },
] as const;

/** Гараж: узлы PCAT и краски за заработанное. */
export class Garage {
  /** Заезд дня: у всех одинаковый скутер без улучшений. */
  stock = false;
  /** Базовое сцепление от шин: погода умножает его на своё. */
  grip = 1;
  /** Прирученные коты для полки в гараже. */
  cats: () => { name: string; a: string; b: string; eye: string; on: boolean }[] = () => [];
  constructor(private car: Vehicle, private pcat: Pcat, private drones: Drones, private cargo: CargoWatch, private sound: Sound) {
    this.apply();
  }
  private lvl(id: string) {
    return save.levels[id] ?? 0;
  }
  apply() {
    const t = this.car.tune, l = (id: string) => (this.stock ? 0 : this.lvl(id));
    t.accel = 1 + l('motor') * 0.08;
    t.top = 1 + l('motor') * 0.025;
    this.grip = 1 + l('tires') * 0.08;
    t.cell = 1 + l('cell') * 0.22;
    t.drift = 1 + l('coil') * 0.22;
    this.drones.range = 34 + l('eye') * 6;
    this.drones.hackTime = 1.15 * 0.84 ** l('eye');
    this.cargo.guard = 1 - l('case') * 0.15;
    this.pcat.setPaint(save.paint);
  }
  private spend(n: number) {
    if (save.bank < n) return false;
    save.bank -= n;
    return true;
  }
  render() {
    $('bank').textContent = `${Math.round(save.bank).toLocaleString('en-US')} zł`;
    const btn = (label: string, on: boolean, f: () => void, name: string) => {
      const b = document.createElement('button');
      b.className = 'buy';
      b.textContent = label;
      b.disabled = !on;
      b.setAttribute('aria-label', name);
      b.onclick = () => {
        f();
        this.sound.play('turbo');
        persist();
        this.apply();
        this.render();
      };
      return b;
    };
    $('parts').replaceChildren(
      ...PARTS.map((p) => {
        const li = document.createElement('li'), l = this.lvl(p.id), price = PRICE[l];
        const d = document.createElement('div'), n = document.createElement('strong'), s = document.createElement('small'), pips = document.createElement('span');
        n.textContent = p.name;
        s.textContent = p.text;
        d.append(n, s);
        pips.className = 'pips';
        for (let i = 0; i < 4; i++) pips.append(Object.assign(document.createElement('i'), { className: i < l ? 'on' : '' }));
        li.append(d, pips, l >= 4 ? btn('Maxed', false, () => {}, `${p.name}: maxed`) : btn(`${price} zł`, save.bank >= price, () => this.spend(price) && (save.levels[p.id] = l + 1), `Upgrade ${p.name} for ${price} zł`));
        return li;
      }),
    );
    const cats = this.cats(), n = cats.filter((c) => c.on).length;
    $('cats-cap').textContent = n ? `Strays: ${n} of ${cats.length}, +${n * 2}% to every order` : `Strays: 0 of ${cats.length}. Find them around the city and purr`;
    $('cats').innerHTML = cats.map((c) => `<li><svg viewBox="0 0 32 30" role="img" aria-label="${c.on ? c.name : 'Not found yet'}"><title>${c.on ? c.name : 'Not found yet'}</title><path d="M4 2l7 6h10l7-6v14a12 12 0 0 1-24 0z" fill="${c.on ? c.a : 'rgba(255,233,214,.13)'}"/>${c.on ? `<path d="M13 8h6l-3 6z" fill="${c.b}"/><circle cx="11" cy="16" r="2.4" fill="${c.eye}"/><circle cx="21" cy="16" r="2.4" fill="${c.eye}"/>` : ''}</svg></li>`).join('');
    $('paints').replaceChildren(
      ...Object.entries(PAINTS).map(([id, p]) => {
        const own = save.owned.includes(id), b = document.createElement('button');
        b.className = 'paint';
        b.setAttribute('aria-pressed', String(save.paint === id));
        b.disabled = !own && save.bank < p.price;
        b.style.setProperty('--p', `#${p.body.toString(16).padStart(6, '0')}`);
        b.style.setProperty('--q', p.trim);
        const label = document.createElement('span');
        label.textContent = own ? p.name : `${p.price} zł`;
        b.setAttribute('aria-label', own ? p.name : `${p.name}, ${p.price} zł`);
        b.append(document.createElement('i'), label);
        b.onclick = () => {
          if (!own && !this.spend(p.price)) return;
          if (!own) save.owned.push(id);
          save.paint = id;
          this.sound.play('ui');
          persist();
          this.apply();
          this.render();
        };
        return b;
      }),
    );
  }
}
