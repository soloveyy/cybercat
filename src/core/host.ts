/** Напрямую, а не через PORTAL: только так сборка портала выкидывает Firebase целиком. */
declare const __PORTAL__: string;

/** Возможности страницы внутри Claude: сохранение файлов, общая база, кто смотрит. Снаружи их нет. */
interface Host { use(name: string): Promise<unknown> }
export const inClaude = () => !!(window as { claude?: Host }).claude;
export async function use<T>(name: string): Promise<T | null> {
  try {
    return ((await (window as { claude?: Host }).claude?.use(name)) as T) ?? null;
  } catch {
    return null;
  }
}

export interface Snap { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
export interface DocRef { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void>; update(d: Record<string, unknown>): Promise<void> }
export interface Query {
  where(f: string, op: string, v: unknown): Query;
  orderBy(f: string, dir?: 'asc' | 'desc'): Query;
  limit(n: number): Query;
  /** Сколько всего подходит, не читая сами записи. Умеет не каждая база. */
  count?(): Promise<number>;
  onSnapshot(next: (s: { docs: Snap[]; metadata: { fromCache: boolean } }) => void, error?: (e: { code: string }) => void): () => void;
}
export interface Db { doc(path: string): DocRef; collection(path: string): Query }
export interface User { id(): Promise<string | null>; can(what: string): Promise<boolean | null>; /** Завести номер перед первой записью, если его ещё нет. */ join?(): Promise<string | null> }

/** Общая таблица: внутри Claude его база, на своём сайте Firebase. Порталы чужие адреса не пускают, там её нет. */
export const online = () => inClaude() || !__PORTAL__;
export async function board(): Promise<{ db: Db | null; user: User | null }> {
  if (inClaude()) {
    const [db, user] = await Promise.all([use<Db>('db'), use<User>('user')]);
    return { db, user };
  }
  if (!__PORTAL__)
    try {
      return await import('./cloud');
    } catch {
      // Нет сети или блокировщик не пустил: играем без таблицы.
    }
  return { db: null, user: null };
}
