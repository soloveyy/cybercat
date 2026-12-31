import { type Db, type User, inClaude, use } from '../core/host';
import { rng } from '../core/util';
import { Weather } from '../world/weather';
import { type Run, pack, unpack } from './ghost';
import { persist, save } from './save';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const DAY = 864e5, KEY = 'cybercat.daily', SHOWN = 8, NAME = 16;
/** Сколько ждём ответа базы, прежде чем признаться, что её нет. */
const PATIENCE = 10000;
const zl = (n: number) => `${n.toLocaleString('en-US')}\u00a0zł`;
export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** Условия дня: одинаковые у всех, потому что выводятся из даты по Гринвичу. */
export interface Today { day: string; seed: number; shift: number; start: [number, number, number] }
/** Старты у площади, каждый в своей правой полосе. */
const STARTS: [number, number, number][] = [[2.8, 132, Math.PI], [-2.8, -132, 0], [-132, 2.8, Math.PI / 2], [132, -2.8, -Math.PI / 2]];
export function today(now = Date.now()): Today {
  const n = Math.floor(now / DAY), r = rng(n * 7919 + 86);
  return { day: new Date(n * DAY).toISOString().slice(0, 10), seed: Math.floor(r() * 1e6) + 1, shift: Math.floor(r() * 60), start: STARTS[Math.floor(r() * 4)] };
}

const MOODS = ['Neon', 'Rainy', 'Midnight', 'Turbo', 'Rusty', 'Velvet', 'Lucky', 'Silent'], CATS = ['Paws', 'Whisker', 'Tail', 'Pierogi', 'Meow', 'Claw', 'Kitten', 'Mruczek'];
const callsign = () => `${MOODS[Math.floor(Math.random() * 8)]} ${CATS[Math.floor(Math.random() * 8)]}`;
/** Чужие имена приходят из общей базы: только строка и только короткая. */
const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, NAME) : '');

interface Row { id: string; name: string; sum: number; me: boolean; /** Результат живёт только на этом устройстве. */ local?: boolean }

/** Заезд дня: условия, таблица и чей призрак едет рядом. */
export class Daily {
  now = today();
  /** Кого догоняем. */
  foe: { name: string; run: Run } | null = null;
  onPlay: () => void = () => {};
  private rows: Row[] = [];
  private mine: { day: string; run: Run } | null = this.load();
  private db: Db | null = null;
  private uid: string | null = null;
  private state: 'idle' | 'wait' | 'live' | 'off' = 'idle';
  /** База не пустила записать результат: этот зритель может только смотреть. */
  private closed = false;
  private stop: (() => void) | null = null;
  private ask = 0;

  constructor() {
    if (!save.name) save.name = callsign();
    const n = $<HTMLInputElement>('daily-name');
    n.maxLength = NAME;
    n.value = save.name;
    n.addEventListener('change', () => {
      save.name = clean(n.value) || callsign();
      n.value = save.name;
      persist();
      this.rename();
      this.draw();
    });
    // Enter в поле имени не должен запускать смену.
    n.addEventListener('keydown', (e) => (e.stopPropagation(), e.key === 'Enter' && n.blur()));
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
    if (this.state === 'idle') void this.connect();
    this.draw();
    void this.pick();
  }

  private async connect() {
    if (!inClaude()) return void (this.state = 'off');
    this.state = 'wait';
    const late = setTimeout(() => this.state === 'wait' && ((this.state = 'off'), this.draw()), PATIENCE);
    const [db, user] = await Promise.all([use<Db>('db'), use<User>('user')]);
    this.db = db;
    this.uid = (await user?.id().catch(() => null)) ?? null;
    this.closed = !this.uid || (await user?.can('data.write').catch(() => null)) === false;
    if (!db) return void (clearTimeout(late), (this.state = 'off'), this.draw());
    this.stop = db.collection('daily').where('day', '==', this.now.day).orderBy('sum', 'desc').limit(50).onSnapshot(
      (s) => {
        if (!s.metadata.fromCache || s.docs.length) clearTimeout(late), (this.state = 'live');
        this.rows = s.docs.flatMap((d) => {
          const v = d.data(), sum = Math.round(Number(v?.sum));
          return Number.isFinite(sum) && sum > 0 && sum < 1e6 ? [{ id: d.id, name: clean(v?.name) || 'Someone', sum, me: d.id === this.uid }] : [];
        });
        this.draw();
        void this.pick();
      },
      () => (clearTimeout(late), (this.state = 'off'), this.draw()),
    );
  }

  /** Таблица вместе со своим результатом, даже если он не попал в общую базу. */
  get table(): Row[] {
    const own = this.mine?.run.sum ?? 0, row = this.rows.find((r) => r.me);
    if (!own || (row && row.sum >= own)) return this.rows;
    return [...this.rows.filter((r) => !r.me), { id: 'me', name: save.name, sum: own, me: true, local: !row }].sort((a, b) => b.sum - a.sum);
  }
  get place() {
    return this.table.findIndex((r) => r.me) + 1;
  }
  get best() {
    return this.table.find((r) => r.me)?.sum ?? 0;
  }

  /** Соперник на шаг выше в таблице. Без соседей едем против себя. */
  private async pick() {
    const t = this.table, i = t.findIndex((r) => r.me), up = t.length ? t[i < 0 ? t.length - 1 : i - 1] : undefined, turn = ++this.ask, day = this.now.day;
    this.foe = this.mine ? { name: 'your best run', run: this.mine.run } : null;
    if (up && this.db) {
      const s = await Promise.race([this.db.doc(`ghosts/${up.id}`).get().catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 5000))]);
      if (turn !== this.ask) return;
      const v = s?.data(), run = v?.day === day ? unpack(v) : null;
      if (run && run.seed === this.now.seed) this.foe = { name: up.name, run };
    }
    this.drawFoe();
  }

  /** Заезд окончен. Возвращает true, если это лучший результат дня. */
  finish(run: Run): boolean {
    if (run.sum <= this.best || !run.sum) return false;
    this.mine = { day: this.now.day, run };
    try {
      localStorage.setItem(KEY, JSON.stringify({ day: this.now.day, ...pack(run) }));
    } catch {
      // Не влезло: результат проживёт до закрытия вкладки.
    }
    void this.send(run);
    void this.pick();
    return true;
  }
  private async send(run: Run) {
    if (!this.db || !this.uid || this.closed) return;
    const day = this.now.day, name = save.name;
    for (let k = 0; k < 2; k++) {
      try {
        // Сначала призрак: строка в таблице без него бесполезна.
        await this.db.doc(`ghosts/${this.uid}`).set({ day, ...pack(run) });
        await this.db.doc(`daily/${this.uid}`).set({ day, name, sum: run.sum });
        return;
      } catch (e) {
        if ((e as { code?: string }).code !== 'unavailable') return void ((this.closed = true), this.draw());
        await new Promise((ok) => setTimeout(ok, 800 + Math.random() * 900));
      }
    }
  }
  private rename() {
    if (this.db && this.uid && !this.closed && this.rows.some((r) => r.me)) this.db.doc(`daily/${this.uid}`).update({ name: save.name }).catch(() => {});
  }

  private load() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'), run = o && unpack(o);
      return run ? { day: String(o.day), run } : null;
    } catch {
      return null;
    }
  }

  private drawFoe() {
    $('daily-foe').textContent = this.foe ? `Ghost to beat: ${this.foe.name}, ${zl(this.foe.run.sum)}` : 'No ghost yet. Set the first time';
  }
  draw() {
    const left = Math.ceil((DAY - (Date.now() % DAY)) / 6e4), t = this.table, i = this.place - 1;
    $('daily-cond').textContent = Weather.preview(this.now.shift);
    $('daily-left').textContent = `New run in ${left >= 60 ? `${Math.floor(left / 60)} h ` : ''}${left % 60} min`;
    this.drawFoe();
    // Первые места, а если сам ниже, то последняя строка своя.
    const top = t.slice(0, i >= SHOWN ? SHOWN - 1 : SHOWN).map((r, k) => [r, k + 1] as const);
    if (i >= SHOWN) top.push([t[i], i + 1]);
    $('daily-board').replaceChildren(
      ...top.map(([r, n]) => {
        const li = document.createElement('li'), a = document.createElement('i'), b = document.createElement('span'), c = document.createElement('b');
        a.textContent = String(n);
        b.textContent = r.name;
        c.textContent = zl(r.sum);
        if (r.me) li.className = 'me';
        li.append(a, b, c);
        return li;
      }),
    );
    const only = t.some((r) => r.local);
    $('daily-note').textContent =
      this.state === 'wait' ? 'Loading the board…'
      : this.state === 'off' ? 'The shared board is not reachable here. Your runs are saved on this device'
      : this.closed ? `You can race everyone’s ghosts. Your own score ${only ? 'is' : 'will be'} kept on this device only`
      : t.length ? '' : 'Nobody has ridden today. Be the first on the board';
  }
}
