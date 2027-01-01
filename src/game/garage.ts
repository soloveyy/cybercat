import { type Dict, T, coins, spoken } from '../i18n';
import type { Pcat } from '../player/pcat';
import { type Item, KITS, LIGHTS, itemName, RIMS, type Slot, stickerIcon, STICKERS, STICKERS_MAX } from '../player/looks';
import { PAINTS } from '../player/paints';
import type { Vehicle } from '../player/vehicle';
import type { Sound } from '../core/audio';
import type { CargoWatch } from './cargo';
import type { Drones } from './drones';
import { SEATS, type Crew } from './crew';
import { persist, save } from './save';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const PRICE = [120, 240, 420, 700];
const PARTS = ['motor', 'tires', 'cell', 'coil', 'eye', 'case'] as const satisfies readonly (keyof Dict['garage']['parts'])[];

/** Значки обвесов: скутер в профиль и то, что на него добавлено. */
const BODY = '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="13" cy="26" r="5.5"/><circle cx="51" cy="26" r="5.5"/><path d="M13 20l4-8h9M51 21l-7-13-5 1M44 13l2 11H25l-4-6 6-5h11"/></g>';
const KIT_ART: Record<string, string> = {
  'kit:stock': BODY,
  'kit:cage': `${BODY}<path d="M46 9l10 5v7l-9 5-20 3M10 11V2h15v10" fill="none" stroke="#ff9b45" stroke-width="2.4"/>`,
  'kit:aero': `${BODY}<path d="M47 12l12-4-2 6zM4 11l12-1-3 4zM24 25h21l-4 4H28zM40 8l5-7 1 9z" fill="#ff9b45"/>`,
  'kit:tomcat': `${BODY}<path d="M20 13L8 1l3 14zM47 17l9 1-6 7zM26 25l5 6 2-6zM35 25l5 6 2-6z" fill="#ff9b45"/>`,
};
const ring = (n: number, d: string) => Array.from({ length: n }, (_, k) => `<g transform="rotate(${(k * 360) / n})">${d}</g>`).join('');
const RIM_ART: Record<string, string> = {
  'rims:stock': ring(5, '<rect x="-1.8" y="-13" width="3.6" height="13" fill="currentColor"/>'),
  'rims:turbine': ring(9, '<path d="M0-3Q1-9 6-12" fill="none" stroke="#ff9b45" stroke-width="2"/>') + '<circle r="3.4" fill="currentColor"/>',
  'rims:disc': '<circle r="12" fill="currentColor" opacity=".35"/>' + ring(3, '<path d="M0-9A9 9 0 0 1 8.9-1" fill="none" stroke="#ff9b45" stroke-width="2"/>') + '<circle r="3.4" fill="currentColor"/>',
  'rims:paw': ring(3, '<g fill="#ff9b45"><ellipse cy="-6.5" rx="2.4" ry="1.9"/><circle cx="-3.4" cy="-8.8" r="1"/><circle cx="-1.2" cy="-10.6" r="1"/><circle cx="1.2" cy="-10.6" r="1"/><circle cx="3.4" cy="-8.8" r="1"/></g>') + '<circle r="3" fill="currentColor"/>',
};

/** Гараж: узлы PCAT и внешность за заработанное. */
export class Garage {
  /** Заезд дня: у всех одинаковый скутер без улучшений. */
  stock = false;
  /** Базовое сцепление от шин: погода умножает его на своё. */
  grip = 1;
  /** Прирученные коты для полки в гараже. */
  cats: () => { id: keyof Dict['cats']; a: string; b: string; eye: string; on: boolean; where: string }[] = () => [];
  crew: Crew | null = null;
  private tab = 'up';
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
    this.cargo.guard = (1 - l('case') * 0.15) * (this.crew?.has('paczek') ? 0.55 : 1);
    this.pcat.setPaint(save.paint);
    this.pcat.setLook(save.look, save.levels);
  }
  private spend(n: number) {
    if (save.bank < n) return false;
    save.bank -= n;
    return true;
  }
  render() {
    $('bank').textContent = coins(save.bank);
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
      ...PARTS.map((id) => {
        const li = document.createElement('li'), p = T.garage.parts[id], l = this.lvl(id), price = PRICE[l];
        const d = document.createElement('div'), n = document.createElement('strong'), s = document.createElement('small'), pips = document.createElement('span');
        n.textContent = p.name;
        s.textContent = p.text;
        d.append(n, s);
        pips.className = 'pips';
        for (let i = 0; i < 4; i++) pips.append(Object.assign(document.createElement('i'), { className: i < l ? 'on' : '' }));
        li.append(d, pips, l >= 4 ? btn(T.garage.max, false, () => {}, T.garage.maxAria(p.name)) : btn(coins(price), save.bank >= price, () => this.spend(price) && (save.levels[id] = l + 1), T.garage.buyAria(p.name, spoken(price))));
        return li;
      }),
    );
    this.renderCats();
    this.renderLooks();
  }
  /** Одна вещь на полке: надеть, купить или узнать, за что её дают. */
  private wear(id: string, it: Item, on: boolean, pick: () => void) {
    const own = !it.price && !it.win || save.owned.includes(id), b = document.createElement('button'), label = document.createElement('span'), pic = document.createElement('i'), name = itemName(id), win = it.win ? T.wins[id as keyof Dict['wins']] : '';
    b.className = 'paint';
    b.setAttribute('aria-pressed', String(on));
    b.disabled = !own && !it.win && save.bank < it.price;
    if (!own && it.win) b.classList.add('locked');
    label.textContent = name;
    if (!own) label.append(Object.assign(document.createElement('small'), { textContent: it.win ? T.garage.prize : coins(it.price) }));
    b.setAttribute('aria-label', own ? name : it.win ? T.garage.prizeAria(name, win) : `${name}, ${spoken(it.price)}`);
    b.append(pic, label);
    b.onclick = () => {
      this.sound.play('ui');
      if (!own && it.win) return void ($('look-tip').textContent = `${name}: ${win}`);
      if (!own && !this.spend(it.price)) return;
      if (!own) save.owned.push(id);
      $('look-tip').textContent = '';
      pick();
      persist();
      this.apply();
      this.render();
    };
    return { b, pic };
  }
  private renderLooks() {
    const L = save.look;
    $('paints').replaceChildren(
      ...Object.entries(PAINTS).map(([id, p]) => {
        const { b } = this.wear(id, p, save.paint === id, () => (save.paint = id));
        b.style.setProperty('--p', `#${p.body.toString(16).padStart(6, '0')}`);
        b.style.setProperty('--q', p.trim);
        return b;
      }),
    );
    const shelf = (box: string, slot: Slot, items: Record<string, Item>, art: (id: string) => string) =>
      $(box).replaceChildren(
        ...Object.entries(items).map(([id, it]) => {
          const { b, pic } = this.wear(id, it, L[slot] === id, () => (L[slot] = id));
          pic.innerHTML = art(id);
          pic.className = 'pic';
          return b;
        }),
      );
    shelf('kits', 'kit', KITS, (id) => `<svg viewBox="0 0 64 34" aria-hidden="true">${KIT_ART[id]}</svg>`);
    shelf('rims', 'rims', RIMS, (id) => `<svg viewBox="-17 -17 34 34" aria-hidden="true"><circle r="14.5" fill="none" stroke="currentColor" stroke-width="3"/>${RIM_ART[id]}</svg>`);
    shelf('lights', 'light', LIGHTS, (id) => {
      const h = LIGHTS[id].hex, c = h === 'prism' ? 'conic-gradient(#ff2d55,#ffb020,#8dff1f,#00e5ff,#7a3cff,#ff2d55)' : h || (PAINTS[save.paint] ?? PAINTS.ember).seam;
      return `<b style="background:${c}"></b>`;
    });
    $('stick-cap').textContent = T.garage.stickers(L.stickers.length, STICKERS_MAX);
    $('stickers').replaceChildren(
      ...Object.entries(STICKERS).map(([id, it]) => {
        const on = L.stickers.includes(id);
        const { b, pic } = this.wear(id, it, on, () => {
          // Место кончилось — снимается самая старая.
          L.stickers = on ? L.stickers.filter((s) => s !== id) : [...L.stickers, id].slice(-STICKERS_MAX);
        });
        pic.className = 'pic';
        pic.innerHTML = `<img src="${stickerIcon(id)}" alt="">`;
        return b;
      }),
    );
  }
  /** Вкладки: улучшения, внешний вид, коты. */
  open(tab = this.tab) {
    this.tab = tab;
    for (const b of document.querySelectorAll<HTMLElement>('#g-tabs button')) {
      const on = b.dataset.tab === tab;
      b.setAttribute('aria-selected', String(on));
      $(`g-${b.dataset.tab}`).hidden = !on;
    }
  }
  private renderCats() {
    const cats = this.cats(), n = cats.filter((c) => c.on).length, crew = this.crew?.ids ?? [];
    $('cats-cap').textContent = n ? T.garage.crew(SEATS, n, cats.length, n * 2) : T.garage.noCats(cats.length);
    $('cats').replaceChildren(
      ...cats.map((c) => {
        const li = document.createElement('li'), b = document.createElement('button'), t = T.cats[c.id], on = crew.includes(c.id);
        b.className = 'cat';
        b.disabled = !c.on;
        if (c.on) b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg viewBox="0 0 32 30" aria-hidden="true"><path d="M4 2l7 6h10l7-6v14a12 12 0 0 1-24 0z" fill="${c.on ? c.a : 'rgba(255,233,214,.13)'}"/>${c.on ? `<path d="M13 8h6l-3 6z" fill="${c.b}"/><circle cx="11" cy="16" r="2.4" fill="${c.eye}"/><circle cx="21" cy="16" r="2.4" fill="${c.eye}"/>` : ''}</svg><span><strong></strong><small></small></span>`;
        b.querySelector('strong')!.textContent = c.on ? `${t.name} · ${t.title}` : t.title;
        b.querySelector('small')!.textContent = c.on ? t.text : T.garage.notFound(c.where);
        b.onclick = () => {
          this.crew?.toggle(c.id);
          this.sound.play(on ? 'ui' : 'meow');
          this.apply();
          this.renderCats();
        };
        li.append(b);
        return li;
      }),
    );
  }
}
