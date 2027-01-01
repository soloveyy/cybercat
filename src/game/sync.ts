import { type Db, type User, inClaude, use } from '../core/host';
import { adopt, blend, onPersist, settle, shared } from './save';

const $ = (id: string) => document.getElementById(id)!;
/** Пауза перед отправкой: за это время события одной покупки успевают собраться. */
const LAG = 1500, FRESH = 20000;
/** Порядок ключей база не обещает: сравниваем по содержанию. */
const canon = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, q]) => q !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, q]) => `${k}:${canon(q)}`)}}` : JSON.stringify(v) ?? 'null');

/** Общий прогресс: личный документ игрока, который видит только он сам. */
export class Sync {
  /** Можно ли подменить прогресс прямо сейчас: посреди смены нельзя. */
  idle: () => boolean = () => true;
  onChange: () => void = () => {};
  state: 'off' | 'wait' | 'live' | 'closed' = 'off';
  private db: Db | null = null;
  private path = '';
  private timer = 0;
  private busy = false;
  private again = false;
  private seen = 0;

  async start() {
    settle();
    if (!inClaude()) return;
    this.state = 'wait';
    const [db, user] = await Promise.all([use<Db>('db'), use<User>('user')]);
    const id = await user?.id().catch(() => null);
    if (!db || !id) return void ((this.state = 'off'), this.draw());
    this.db = db;
    this.path = `data/users/${id}/save`;
    onPersist(() => this.later());
    document.addEventListener('visibilitychange', () => !document.hidden && this.look());
    await this.run();
  }
  /** Открыли меню или вернулись на вкладку: вдруг на другом устройстве играли. */
  look() {
    if (this.db && performance.now() - this.seen > FRESH) void this.run();
  }
  private later() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.run(), LAG);
  }

  /** Прочитать, слить, записать. Пишем только после ответа сервера и только если есть что. */
  private async run(): Promise<void> {
    if (!this.db) return;
    if (this.busy) return void (this.again = true);
    this.busy = true;
    try {
      for (let k = 0; k < 4; k++) {
        try {
          const doc = this.db.doc(this.path), s = await doc.get();
          if (s.metadata.fromCache) throw { code: 'unavailable' };
          const there = s.exists ? (s.data() ?? {}) : {}, m = blend(shared(), there);
          if (this.idle() && adopt(m)) this.onChange();
          this.seen = performance.now();
          const mine = this.idle() ? shared() : m;
          if (canon(mine) !== canon(there) && this.state !== 'closed') await doc.set(mine as unknown as Record<string, unknown>);
          if (this.state !== 'closed') this.state = 'live';
          break;
        } catch (e) {
          // Нет связи — ещё раз позже. Отказ в записи окончательный: дальше только читаем.
          if ((e as { code?: string }).code !== 'unavailable') {
            this.state = 'closed';
            break;
          }
          await new Promise((ok) => setTimeout(ok, 1500 * 2 ** k));
        }
      }
    } finally {
      this.busy = false;
      this.draw();
      if (this.again) (this.again = false), this.later();
    }
  }
  private draw() {
    $('sync').textContent = this.state === 'live' ? 'Progress is shared between your devices' : this.state === 'closed' ? 'Progress stays on this device' : '';
  }
}
