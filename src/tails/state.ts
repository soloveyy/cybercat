import { LIST } from '../player/stray';
import { COSY, type CatId, DEBUT, FINDS, FIRST, type FindId, SPARE, THINGS, TRAIT, TRIPS, type ThingId, type TripId } from './data';

/** База хранится отдельно. Сохранение большой игры только читаем: прирученные там коты приходят и сюда. */
const KEY = 'cybercat.tails';
export interface Trip { cat: CatId; id: TripId; start: number; end: number; fed: boolean }
export interface Base { coins: number; cats: CatId[]; own: ThingId[]; finds: Partial<Record<FindId, number>>; trips: Trip[]; /** День, когда кормили, и у кого ещё не потрачена сытость. */ day: string; fed: CatId[]; done: number; row: number }
export interface Haul { cat: CatId; coins: number; find: FindId | null; spare: boolean }

const known = (id: string): id is CatId => LIST.some((d) => d.id === id);
const fresh = (): Base => ({ coins: 40, cats: [...FIRST], own: [], finds: {}, trips: [], day: '', fed: [], done: 0, row: 0 });
function read(): Base {
  try {
    const q = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Base;
    q.cats = q.cats.filter(known);
    q.own = q.own.filter((id) => THINGS.some((t) => t.id === id));
    q.trips = q.trips.filter((t) => q.cats.includes(t.cat) && TRIPS.some((x) => x.id === t.id) && t.end > t.start);
    return q;
  } catch {
    return fresh();
  }
}
export const base = read();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(base));
  } catch {
    // Хранилище закрыто: база живёт до закрытия вкладки.
  }
}
/** Кто прирученный в большой игре ещё не здесь. */
export function guests(): CatId[] {
  try {
    const q = JSON.parse(localStorage.getItem('cybercat.save') ?? '{}').cats;
    return Array.isArray(q) ? q.filter((id): id is CatId => typeof id === 'string' && known(id) && !base.cats.includes(id)) : [];
  } catch {
    return [];
  }
}
export const today = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export const trip = (cat: CatId) => base.trips.find((t) => t.cat === cat);
export const away = (cat: CatId, now = Date.now()) => {
  const t = trip(cat);
  return !!t && t.end > now;
};
/** Секунды в пути с учётом того, какой это кот. */
export const lasts = (cat: CatId, id: TripId) => (base.done === 0 && !base.trips.length && id === 'corner' ? DEBUT : TRIPS.find((t) => t.id === id)!.min * 60 * (TRAIT[cat] === 'quick' ? 0.75 : 1));
export const pays = (cat: CatId, id: TripId) => Math.round(TRIPS.find((t) => t.id === id)!.pay * (TRAIT[cat] === 'charming' ? 1.3 : 1) * (base.fed.includes(cat) ? 2 : 1));

export function send(cat: CatId, id: TripId) {
  if (trip(cat)) return false;
  const now = Date.now(), fed = base.fed.includes(cat);
  base.trips.push({ cat, id, start: now, end: now + lasts(cat, id) * 1000, fed });
  base.fed = base.fed.filter((c) => c !== cat);
  persist();
  return true;
}
/** Кот вернулся: деньги, а иногда и находка. */
export function collect(t: Trip, r: () => number = Math.random): Haul {
  const q = TRIPS.find((x) => x.id === t.id)!, tr = TRAIT[t.cat], coins = Math.round(q.pay * (tr === 'charming' ? 1.3 : 1) * (t.fed ? 2 : 1) * (0.9 + r() * 0.2));
  base.trips = base.trips.filter((x) => x !== t);
  let find: FindId | null = null, spare = false;
  // Первая находка приходит рано, чтобы стена не пустовала.
  if (r() < q.find * (tr === 'lucky' ? 1.5 : 1) || base.done === 1) {
    const missing = FINDS.filter((f) => !base.finds[f]), pool = missing.length && r() < 0.72 ? missing : FINDS;
    find = pool[Math.floor(r() * pool.length)];
    spare = !!base.finds[find];
    base.finds[find] = (base.finds[find] ?? 0) + 1;
  }
  base.coins += coins + (spare ? SPARE : 0);
  base.done++;
  persist();
  return { cat: t.cat, coins: coins + (spare ? SPARE : 0), find, spare };
}
export function buy(id: ThingId) {
  const t = THINGS.find((q) => q.id === id)!;
  if (base.own.includes(id) || base.coins < t.price) return false;
  base.coins -= t.price;
  base.own.push(id);
  persist();
  return true;
}
/** Кто скребётся в дверь: следующий кот, если на базе уже достаточно уютно. */
export function knocking(): CatId | null {
  const n = base.cats.length, next = LIST.find((d) => !base.cats.includes(d.id));
  return next && base.own.length >= COSY[n] ? next.id : null;
}
/** Сколько вещей ещё не хватает до следующего кота. */
export const missing = () => (base.cats.length >= LIST.length ? 0 : Math.max(0, COSY[base.cats.length] - base.own.length));
export function adopt(id: CatId) {
  if (!base.cats.includes(id)) base.cats.push(id);
  persist();
}
/** Миски раз в день: сытый кот за следующую поездку получает вдвое больше. */
export const hungry = () => base.day !== today();
export function feed() {
  if (!hungry()) return 0;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  base.row = base.day === today(y) ? base.row + 1 : 1;
  base.day = today();
  base.fed = base.cats.filter((c) => !trip(c));
  const gift = 20 + Math.min(base.row, 7) * 10;
  base.coins += gift;
  persist();
  return gift;
}
