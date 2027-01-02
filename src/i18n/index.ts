import { type Dict, type Tip, en } from './en';
import { pl } from './pl';
import { uk } from './uk';

export type { Dict, Tip };
/** Языки игры. Имя каждого написано на нём самом: так его найдут, даже если сейчас включён чужой. */
export const LANGS = { en: 'English', pl: 'Polski', uk: 'Українська' } as const;
export type Lang = keyof typeof LANGS;
const ALL: Record<Lang, Dict> = { en, pl, uk };
const LOCALE: Record<Lang, string> = { en: 'en-US', pl: 'pl-PL', uk: 'uk-UA' };

/**
 * Словарь текущего языка. Читать его надо в момент показа: T.hud.client. В переменные, заказы и сохранения
 * кладём ключи и номера, а не готовый текст, иначе после смены языка останется старый, а случай начнёт зависеть от перевода.
 */
export let T: Dict = en;
export let lang: Lang = 'en';
const digits = (l: Lang, d?: number) => new Intl.NumberFormat(LOCALE[l], { minimumFractionDigits: d, maximumFractionDigits: d ?? 0 });
let whole = digits('en'), tenth = digits('en', 1), cent = digits('en', 2);

/** Целое по правилам языка: 12,500, 12 500. */
export const num = (n: number) => whole.format(Math.round(n));
/** Дробь с одним или двумя знаками: 1.5 или 1,5. */
export const dec = (n: number, d: 1 | 2 = 1) => (d === 1 ? tenth : cent).format(n);
/** Знак котокоина: монета с кошачьими ушами. Своя буква в шрифте, её рисует scripts/letters.mjs. */
export const COIN = '\ue000';
/** Деньги. Знак одинаковый на всех языках, а вслух, для чтения с экрана, сумму называет T.unit.coins. */
export const coins = (n: number) => `${num(n)}\u00a0${COIN}`;
/** Сумма словами для чтения с экрана: 5 котокоинов. */
export const spoken = (n: number) => T.unit.coins(n, num(n));
/** Разница со знаком: −40 котокоинов. */
export const diff = (n: number) => `${n < 0 ? '−' : '+'}${coins(Math.abs(n))}`;
export const secs = (n: number) => T.unit.s(dec(n));

/** Буквы, которых нет в латинице: по ним браузер понимает, какие файлы шрифта нужны холстам ещё до первого кадра. */
export const GLYPHS = `AдżĄІіЇїЄєҐґ’${COIN}`;

/** Включить язык: словарь, числа и всё, что стоит прямо в index.html. */
export function speak(l: Lang) {
  lang = l;
  T = ALL[l];
  [whole, tenth, cent] = [digits(l), digits(l, 1), digits(l, 2)];
  document.documentElement.lang = l;
  document.title = T.title;
  const word = (k?: string) => T.page[k as keyof Dict['page']];
  for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = word(e.dataset.t);
  for (const e of document.querySelectorAll<HTMLElement>('[data-aria]')) e.setAttribute('aria-label', word(e.dataset.aria));
  for (const e of document.querySelectorAll<HTMLImageElement>('[data-alt]')) e.alt = word(e.dataset.alt);
}
