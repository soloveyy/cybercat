import { type Db, type Query, type User, board, online } from '../core/host';
import { T, coins } from '../i18n';
import { rng } from '../core/util';
import { Weather } from '../world/weather';
import { type Run, pack, unpack } from './ghost';
import { persist, save } from './save';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAY = 864e5, KEY = 'cybercat.daily', SHOWN = 8;
/** Строк за раз. Каждая — одно чтение базы, а бесплатных в день 50 000: места ниже узнаём счётом, он почти ничего не стоит. */
const LIMIT = 20;
/** Через сколько таблица считается устаревшей. */
const FRESH = 30000;
/** Сколько ждём ответа базы, прежде чем признаться, что её нет. */
const PATIENCE = 10000;

/** Условия дня: одинаковые у всех, потому что выводятся из даты по Гринвичу. */
export interface Today { day: string; /** Тот же день числом: так его проверяют правила базы. */ n: number; seed: number; shift: number; start: [number, number, number] }
/** Старты у площади, каждый в своей правой полосе. */
const STARTS: [number, number, number][] = [[2.8, 132, Math.PI], [-2.8, -132, 0], [-132, 2.8, Math.PI / 2], [132, -2.8, -Math.PI / 2]];
export function today(now = Date.now()): Today {
  const n = Math.floor(now / DAY), r = rng(n * 7919 + 86);
  return { n, day: new Date(n * DAY).toISOString().slice(0, 10), seed: Math.floor(r() * 1e6) + 1, shift: Math.floor(r() * 60), start: STARTS[Math.floor(r() * 4)] };
}

/**
 * Позывной: два слова и номер, хранится кодом «3-5-47» и читается на языке того, кто смотрит.
 * Своего текста нет нарочно: таблицу видят дети, а проверять чужие имена некому.
 */
const NICK = /^([0-7])-([0-7])-([1-9]\d?)$/;
const any = (n: number) => Math.floor(Math.random() * n);
const callsign = () => `${any(8)}-${any(8)}-${any(99) + 1}`;
const read = (code: unknown) => {
  const m = typeof code === 'string' ? NICK.exec(code) : null;
  return m ? `${T.daily.nick[0][+m[1]]} ${T.daily.nick[1][+m[2]]} ${m[3]}` : '';
};
/** День и сумма одним числом: базе хватает обычного индекса, а вчерашние результаты отсекаются сами. */
const SPAN = 1e6, key = (n: number, sum: number) => n * SPAN + sum;
/** Ответы базы, после которых повторять бесполезно. */
const DENIED = ['permission-denied', 'unauthenticated', 'invalid-argument', 'auth/operation-not-allowed', 'auth/admin-restricted-operation'];
const codeOf = (e: unknown) => (e as { code?: string })?.code ?? '';
/** Лучший заезд дня на этом устройстве. sent — он уже в общей таблице. */
interface Mine { day: string; run: Run; sent: boolean }

interface Row { id: string; /** Позывной кодом: чужое, проверяется при чтении. */ code: unknown; sum: number; me: boolean; /** Результат живёт только на этом устройстве. */ local?: boolean }

/** Заезд дня: условия, таблица и чей призрак едет рядом. */
export class Daily {
  now = today();
  /** Кого догоняем. Без имени — себя самого. */
  foe: { name?: string; run: Run } | null = null;
  onPlay: () => void = () => {};
  private rows: Row[] = [];
  private mine: Mine | null = this.load();
  private db: Db | null = null;
  private user: User | null = null;
  private uid: string | null = null;
  /** Сколько всего ехало сегодня и какое место у того, кто не попал в строки. */
  private all = 0;
  private rank = 0;
  private state: 'idle' | 'wait' | 'live' | 'off' = 'idle';
  /** База не пустила записать результат: этот зритель может только смотреть. */
  private closed = false;
  private stop: (() => void) | null = null;
  private ask = 0;
  private seen = 0;
  private busy = false;
  private naming = 0;

  constructor() {
    // Раньше имя писали сами: такое в общую таблицу не пускаем.
    if (!NICK.test(save.name)) save.name = callsign();
    const b = $('daily-name');
    b.addEventListener('click', () => {
      b.blur();
      save.name = callsign();
      persist();
      this.draw();
      // Кубик крутят подряд: в базу уходит только то имя, на котором остановились.
      clearTimeout(this.naming);
      this.naming = window.setTimeout(() => this.rename(), 1200);
    });
  }

  /** Пока играли, наступил новый день. */
  get stale() {
    return today().day !== this.now.day;
  }
  /** Экран открыли: новый день, свежая таблица. */
  open() {
    const t = today();
    if (t.day !== this.now.day) (this.now = t), (this.rows = []), this.stop?.(), (this.stop = null), (this.state = 'idle');
    if (this.mine?.day !== t.day) this.mine = null;
    if (this.state === 'idle' || this.state === 'off') void this.connect();
    else if (this.state === 'live') {
      if (performance.now() - this.seen > FRESH) this.look();
      // Прошлая отправка могла сорваться, хотя таблица читается.
      void this.send();
    }
    this.draw();
    void this.pick();
  }

  private async connect() {
    if (!online()) return void (this.state = 'off');
    this.state = 'wait';
    const late = setTimeout(() => this.state === 'wait' && ((this.state = 'off'), this.draw()), PATIENCE);
    const { db, user } = await board();
    this.db = db;
    this.user = user;
    this.uid = (await user?.id().catch(() => null)) ?? null;
    // Без номера писать можно, если его заведут перед первой записью.
    this.closed = (!this.uid && !user?.join) || (await user?.can('data.write').catch(() => null)) === false;
    if (!db) return void (clearTimeout(late), (this.state = 'off'), this.draw());
    this.look(() => clearTimeout(late));
    void this.send();
  }
  /** Сегодняшние результаты от first и выше. */
  private since(first: number): Query {
    return this.db!.collection('daily').where('key', '>=', first).where('key', '<', key(this.now.n + 1, 0));
  }
  private look(done?: () => void) {
    this.stop?.();
    this.seen = performance.now();
    this.stop = this.since(key(this.now.n, 1)).orderBy('key', 'desc').limit(LIMIT).onSnapshot(
      (s) => {
        if (!s.metadata.fromCache || s.docs.length) done?.(), (this.state = 'live');
        this.rows = s.docs.flatMap((d) => {
          const v = d.data(), sum = Number(v?.key) - key(this.now.n, 0);
          return Number.isInteger(sum) && sum > 0 && sum < SPAN ? [{ id: d.id, code: v?.name, sum, me: d.id === this.uid }] : [];
        });
        this.draw();
        void this.pick();
        void this.measure();
      },
      () => (done?.(), (this.state = 'off'), this.draw()),
    );
  }
  /** Строк хватило не всем: остальных считаем, не читая. */
  private async measure() {
    const own = this.mine?.run.sum ?? 0;
    this.all = this.rows.length;
    this.rank = 0;
    if (!this.db || this.rows.length < LIMIT) return;
    try {
      const top = 1000, count = (first: number) => this.since(first).orderBy('key', 'desc').limit(top).count?.() ?? 0;
      const [all, ahead] = await Promise.all([count(key(this.now.n, 1)), this.outside ? count(key(this.now.n, own + 1)) : 0]);
      this.all = Math.max(this.rows.length, all);
      this.rank = this.outside && ahead && ahead < top ? ahead + 1 : 0;
      this.draw();
    } catch {
      // Счёт не удался: место покажем как «20+».
    }
  }
  /** Свой результат ниже последней прочитанной строки. */
  private get outside() {
    const own = this.mine?.run.sum ?? 0, others = this.rows.filter((r) => !r.me);
    return !!own && others.length >= LIMIT && own <= others[others.length - 1].sum;
  }

  /** Таблица вместе со своим результатом, даже если он не попал в общую базу. */
  get table(): Row[] {
    const own = this.mine?.run.sum ?? 0, row = this.rows.find((r) => r.me);
    if (!own || (row && row.sum >= own)) return this.rows;
    return [...this.rows.filter((r) => !r.me), { id: 'me', code: save.name, sum: own, me: true, local: !row }].sort((a, b) => b.sum - a.sum);
  }
  /** Место сегодня. 0 — ещё не сосчитано. */
  get place() {
    return this.outside ? this.rank : this.table.findIndex((r) => r.me) + 1;
  }
  get riders() {
    return Math.max(this.all, this.table.length);
  }
  get best() {
    return this.table.find((r) => r.me)?.sum ?? 0;
  }

  /** Как назвать соперника игроку. */
  get rival() {
    return this.foe?.name === undefined ? T.daily.own : this.foe.name || T.daily.someone;
  }
  /** Соперник на шаг выше в таблице. Без соседей едем против себя. */
  private async pick() {
    const t = this.table, i = t.findIndex((r) => r.me), up = t.length ? t[i < 0 ? t.length - 1 : i - 1] : undefined, turn = ++this.ask, { n } = this.now;
    this.foe = this.mine ? { run: this.mine.run } : null;
    if (up && this.db) {
      const s = await Promise.race([this.db.doc(`ghosts/${up.id}`).get().catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 5000))]);
      if (turn !== this.ask) return;
      const v = s?.data(), run = v?.n === n ? unpack(v) : null;
      if (run && run.seed === this.now.seed) this.foe = { name: read(up.code), run };
    }
    this.drawFoe();
  }

  /** Заезд окончен. Возвращает true, если это лучший результат дня. */
  finish(run: Run): boolean {
    if (run.sum <= this.best || !run.sum) return false;
    this.mine = { day: this.now.day, run, sent: false };
    this.keep();
    void this.send();
    void this.pick();
    return true;
  }
  private keep() {
    if (!this.mine) return;
    const { day, sent, run } = this.mine;
    try {
      localStorage.setItem(KEY, JSON.stringify({ day, sent, ...pack(run) }));
    } catch {
      // Не влезло: результат проживёт до закрытия вкладки.
    }
  }
  /** Отправить лучший заезд. Нет связи — останется неотправленным и уйдёт при следующем открытии таблицы. */
  private async send(): Promise<void> {
    const m = this.mine, { n, day } = this.now;
    if (!m || m.sent || m.day !== day || !this.db || this.closed || this.busy) return;
    this.busy = true;
    try {
      this.uid ??= (await this.user?.join?.()) ?? null;
      if (!this.uid) return;
      for (let k = 0; !m.sent && k < 3; k++)
        try {
          // Сначала призрак: строка в таблице без него бесполезна, и правила базы сверяют сумму с ним.
          await this.db.doc(`ghosts/${this.uid}`).set({ n, ...pack(m.run) });
          await this.db.doc(`daily/${this.uid}`).set({ key: key(n, m.run.sum), name: save.name });
          m.sent = true;
        } catch (e) {
          if (DENIED.includes(codeOf(e))) throw e;
          await new Promise((ok) => setTimeout(ok, 800 * (k + 1) + any(900)));
        }
      if (m.sent) this.keep(), this.look();
    } catch (e) {
      if (DENIED.includes(codeOf(e))) (this.closed = true), this.draw();
    } finally {
      this.busy = false;
    }
    // Пока отправляли, проехали ещё лучше.
    if (this.mine !== m) void this.send();
  }
  private rename() {
    if (!this.db || !this.uid || this.closed || !this.mine?.sent) return;
    this.db.doc(`daily/${this.uid}`).update({ name: save.name }).then(() => this.look(), () => {});
  }

  private load(): Mine | null {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'), run = o && unpack(o);
      return run ? { day: String(o.day), run, sent: o.sent === true } : null;
    } catch {
      return null;
    }
  }

  private drawFoe() {
    $('daily-foe').textContent = this.foe ? T.daily.foe(this.rival, coins(this.foe.run.sum)) : T.daily.none;
  }
  draw() {
    const left = Math.ceil((DAY - (Date.now() % DAY)) / 6e4), t = this.table, i = t.findIndex((r) => r.me);
    $('daily-cond').textContent = Weather.preview(this.now.shift);
    $('daily-left').textContent = T.daily.left(Math.floor(left / 60), left % 60);
    this.drawFoe();
    $('daily-name').firstElementChild!.textContent = read(save.name);
    // Первые места, а если сам ниже, то последняя строка своя.
    const top = t.slice(0, i >= SHOWN ? SHOWN - 1 : SHOWN).map((r, k) => [r, String(k + 1)] as const);
    if (i >= SHOWN) top.push([t[i], String(this.place || `${LIMIT}+`)]);
    $('daily-board').replaceChildren(
      ...top.map(([r, n]) => {
        const li = document.createElement('li'), a = document.createElement('i'), b = document.createElement('span'), c = document.createElement('b');
        a.textContent = n;
        b.textContent = read(r.me ? save.name : r.code) || T.daily.someone;
        c.textContent = coins(r.sum);
        if (r.me) li.className = 'me';
        li.append(a, b, c);
        return li;
      }),
    );
    const only = t.some((r) => r.local);
    $('daily-note').textContent =
      this.state === 'wait' ? T.daily.loading
      : this.state === 'off' ? T.daily.off
      : this.closed ? T.daily.closed(only)
      : t.length ? '' : T.daily.empty;
  }
}
