import { ADULT } from '../config';
import { type Lang, LANGS } from '../i18n';
import { type Look, STOCK } from '../player/looks';

/** Прогресс игрока между сменами. Хранится в браузере. */
export interface Save {
  bank: number;
  best: number;
  shifts: number;
  levels: Record<string, number>;
  paint: string;
  owned: string[];
  /** Что надето на скутер, кроме краски. */
  look: Look;
  cats: string[];
  /** Кто из прирученных едет в экипаже. */
  crew?: string[];
  story: { step: number; flags: Record<string, string> };
  races: Record<string, number>;
  /** Испытания районов: лучший результат и медаль 0–3. */
  trials: Record<string, number>;
  medals: Record<string, number>;
  /** Первая поездка с подсказками пройдена или пропущена. */
  taught: boolean;
  /** Имя в таблице заезда дня. */
  name: string;
  lang: Lang;
  /** auto сам решает по устройству и скорости кадров. */
  gfx: 'auto' | 'high' | 'light';
  /** auto — станция района, по которому едешь. */
  radio: 'auto' | 'old' | 'huta' | 'kazimierz' | 'podgorze' | 'off';
  sound: 'on' | 'off';
  /** Чем рулить на телефоне: стрелки с педалями или джойстик. */
  pad: 'buttons' | 'stick';
  /** Реплики улицы: мягкие или с настоящим матом (18+). */
  talk: 'mild' | 'raw';
  /** Счётчики общего прогресса. */
  ledger?: Ledger;
}
const KEY = 'cybercat.save';
/** Язык браузера, если игра на него переведена. Тот же выбор делает строчка в index.html, пока игра грузится. */
const native = (): Lang => {
  const l = navigator.language.slice(0, 2).toLowerCase();
  return l in LANGS ? (l as Lang) : 'en';
};
const fresh = (): Save => ({ bank: 0, best: 0, shifts: 0, levels: {}, paint: 'ember', owned: ['ember'], look: { ...STOCK, stickers: [] }, cats: [], story: { step: 0, flags: {} }, races: {}, trials: {}, medals: {}, taught: false, name: '', lang: native(), gfx: 'auto', radio: 'auto', sound: 'on', pad: 'buttons', talk: 'mild' });
type Setting = 'lang' | 'pad' | 'gfx' | 'radio' | 'sound' | 'talk';
/** Настройки этого устройства и их допустимые значения. */
export const SETTINGS: { [K in Setting]: readonly Save[K][] } = {
  lang: ['en', 'pl', 'uk'],
  pad: ['buttons', 'stick'],
  gfx: ['auto', 'high', 'light'],
  radio: ['auto', 'old', 'kazimierz', 'podgorze', 'huta', 'off'],
  sound: ['on', 'off'],
  talk: ['mild', 'raw'],
};

function read(): Save {
  try {
    // Раньше звук хранился отдельно.
    const s = { ...fresh(), sound: localStorage.getItem('cybercat.muted') === '1' ? 'off' : 'on', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Save;
    // Незнакомое значение настройки — значит, по умолчанию.
    for (const k of Object.keys(SETTINGS) as Setting[]) if (!(SETTINGS[k] as readonly string[]).includes(s[k])) Object.assign(s, { [k]: fresh()[k] });
    // Мат включали раньше, а теперь он закрыт: возвращаем мягкие реплики.
    if (!ADULT) s.talk = 'mild';
    s.best = Math.max(s.best, Number(localStorage.getItem('cybercat.best') ?? 0));
    return s;
  } catch {
    return fresh();
  }
}
export const save = read();

/**
 * Общий прогресс двух устройств. Деньги нельзя ни брать «последние», ни складывать заново,
 * поэтому у каждого устройства свой счётчик: сколько оно всего заработало за вычетом трат.
 * Банк — сумма счётчиков, и повторное слияние ничего не меняет.
 */
export interface Ledger {
  me: string;
  /** Устройство → [номер записи, счётчик]. */
  parts: Record<string, [number, number]>;
  /** Когда в последний раз меняли наряд, экипаж или имя. */
  worn: number;
}
const wearing = () => JSON.stringify([save.paint, save.look, save.crew, save.name]);
const ledger: Ledger = save.ledger ?? { me: Math.random().toString(36).slice(2, 10), parts: {}, worn: 0 };
save.ledger = ledger;
const total = (p: Ledger['parts']) => Object.values(p).reduce((a, [, v]) => a + v, 0);
let outfit = wearing();
/** Записать в свой счётчик всё, что с прошлого раза пришло или ушло. */
function tally() {
  const d = save.bank - total(ledger.parts), mine = ledger.parts[ledger.me];
  if (d || !mine) ledger.parts[ledger.me] = [(mine?.[0] ?? 0) + 1, (mine?.[1] ?? 0) + d];
  const w = wearing();
  if (w !== outfit) (outfit = w), (ledger.worn = Date.now());
}
/** Имя и экипаж по умолчанию — ещё не выбор игрока: чужой наряд они перебивать не должны. */
export const settle = () => void (outfit = wearing());
let watcher: (() => void) | null = null;
/** Кому сообщать, что прогресс изменился. */
export const onPersist = (f: () => void) => void (watcher = f);
function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Хранилище закрыто или переполнено: играем без сохранения.
  }
}
export function persist() {
  tally();
  store();
  watcher?.();
}

/** Что уходит на другие устройства. Настройки (SETTINGS) у каждого свои. */
export type Shared = Pick<Save, 'best' | 'shifts' | 'levels' | 'paint' | 'owned' | 'look' | 'cats' | 'crew' | 'story' | 'races' | 'trials' | 'medals' | 'taught' | 'name'> & { v: 1; parts: Ledger['parts']; worn: number };
export function shared(): Shared {
  tally();
  const { best, shifts, levels, paint, owned, look, cats, crew, story, races, trials, medals, taught, name } = save;
  return structuredClone({ v: 1, best, shifts, levels, paint, owned, look, cats, crew: crew ?? [], story, races, trials, medals, taught, name, parts: ledger.parts, worn: ledger.worn });
}
type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {});
const num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
const nums = (v: unknown) => Object.fromEntries(Object.entries(bag(v)).filter(([, q]) => typeof q === 'number' && Number.isFinite(q))) as Record<string, number>;
const words = (v: unknown) => (Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string' && q.length < 40) : []);
const text = (v: unknown, or: string) => (typeof v === 'string' && v.length < 60 ? v : or);
/** Лучшее из двух по каждому ключу. */
function best(a: Record<string, number>, b: Record<string, number>, low: (k: string) => boolean = () => false) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? (low(k) ? Math.min(out[k], v) : Math.max(out[k], v)) : v;
  return out;
}
/** Слить своё с тем, что лежит в базе. Порядок и повторы не важны. */
export function blend(a: Shared, raw: Bag): Shared {
  const s = bag(raw.story), flags = Object.fromEntries(Object.entries(bag(s.flags)).filter(([, v]) => typeof v === 'string')) as Record<string, string>, step = num(s.step);
  const parts = { ...a.parts }, worn = num(raw.worn), newer = worn > a.worn, look = bag(raw.look);
  for (const [k, v] of Object.entries(bag(raw.parts))) if (Array.isArray(v) && (!parts[k] || num(v[0]) > parts[k][0])) parts[k] = [num(v[0]), num(v[1])];
  return {
    v: 1, parts, worn: Math.max(a.worn, worn),
    best: Math.max(a.best, num(raw.best)), shifts: Math.max(a.shifts, num(raw.shifts)), taught: a.taught || raw.taught === true,
    levels: best(a.levels, nums(raw.levels)), medals: best(a.medals, nums(raw.medals)),
    races: best(a.races, nums(raw.races), () => true), trials: best(a.trials, nums(raw.trials), (k) => k === 'huta'),
    owned: [...new Set([...a.owned, ...words(raw.owned)])], cats: [...new Set([...a.cats, ...words(raw.cats)])],
    // Кто дальше в истории, у того и решения.
    story: step > a.story.step ? { step, flags: { ...a.story.flags, ...flags } } : { step: a.story.step, flags: { ...flags, ...a.story.flags } },
    paint: newer ? text(raw.paint, a.paint) : a.paint, name: newer ? text(raw.name, a.name) : a.name, crew: newer ? words(raw.crew) : a.crew,
    look: newer ? { kit: text(look.kit, a.look.kit), rims: text(look.rims, a.look.rims), light: text(look.light, a.look.light), stickers: words(look.stickers) } : a.look,
  };
}
/** Принять слитый прогресс. true — на этом устройстве что-то поменялось. */
export function adopt(m: Shared) {
  const { v: _, parts, worn, ...rest } = m, was = JSON.stringify([save.bank, shared()]);
  Object.assign(save, structuredClone(rest));
  ledger.parts = structuredClone(parts);
  ledger.worn = worn;
  outfit = wearing();
  save.bank = Math.max(0, Math.round(total(ledger.parts)));
  tally();
  store();
  return was !== JSON.stringify([save.bank, shared()]);
}
