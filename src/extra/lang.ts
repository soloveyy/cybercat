import type { Lang } from '../i18n';

/** Общее для маленьких страниц кота: язык и слова. Словарь большой игры сюда не тянем, он тяжёлый. */
const NAMES: Record<Lang, string> = { en: 'English', pl: 'Polski', uk: 'Українська' };
/** Кнопка назад есть на каждой странице, поэтому её слово общее: data-w="home". */
const HOME: Record<Lang, string> = { en: 'Back', pl: 'Wróć', uk: 'Назад' };
const KEY = 'cybercat.lang';
const known = (l: unknown): l is Lang => typeof l === 'string' && l in NAMES;

/** Сначала выбор на самих страницах, потом язык игры, потом язык браузера. Сохранения игры только читаем. */
function first(): Lang {
  try {
    const own = localStorage.getItem(KEY), game = JSON.parse(localStorage.getItem('cybercat.save') ?? '{}')?.lang;
    if (known(own)) return own;
    if (known(game)) return game;
  } catch {
    // Хранилище закрыто или испорчено: берём язык браузера.
  }
  const l = navigator.language.slice(0, 2).toLowerCase();
  return known(l) ? l : 'en';
}

type Same<T> = T extends string ? string : T extends (...a: infer A) => string ? (...a: A) => string : { readonly [K in keyof T]: Same<T[K]> };
/** Английский задаёт форму, остальные языки обязаны её повторить: пропущенная строка не даст собрать игру. */
export type Like<T> = Same<T>;

/**
 * Слова страницы на трёх языках. В html у элемента стоит data-w="ключ", у подписи — data-wa="ключ".
 * Кнопки выбора языка рисуются в элемент с id="langs".
 */
export function speech<T extends { title: string }>(all: { en: T; pl: Like<T>; uk: Like<T> }) {
  let lang = first();
  const heard: (() => void)[] = [], out = { lang, t: all[lang] as Like<T>, onChange: (f: () => void) => void heard.push(f) };
  const box = document.getElementById('langs');
  const put = () => {
    const word = (k?: string) => String((out.t as Record<string, unknown>)[k ?? ''] ?? (k === 'home' ? HOME[lang] : ''));
    document.documentElement.lang = lang;
    document.title = out.t.title;
    for (const e of document.querySelectorAll<HTMLElement>('[data-w]')) e.textContent = word(e.dataset.w);
    for (const e of document.querySelectorAll<HTMLElement>('[data-wa]')) e.setAttribute('aria-label', word(e.dataset.wa));
    box?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.lang === lang)));
  };
  box?.replaceChildren(...(Object.keys(NAMES) as Lang[]).map((l) => {
    const b = document.createElement('button');
    b.lang = l;
    b.textContent = NAMES[l];
    b.onclick = () => {
      out.lang = lang = l;
      out.t = all[l] as Like<T>;
      try {
        localStorage.setItem(KEY, l);
      } catch {
        // Не запомнится, но сейчас переключится.
      }
      put();
      heard.forEach((f) => f());
      b.blur();
    };
    return b;
  }));
  put();
  return out;
}
