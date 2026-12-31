/** Прогресс игрока между сменами. Хранится в браузере. */
export interface Save {
  bank: number;
  best: number;
  shifts: number;
  levels: Record<string, number>;
  paint: string;
  owned: string[];
  cats: string[];
  story: { step: number; flags: Record<string, string> };
  races: Record<string, number>;
  /** Первая поездка с подсказками пройдена или пропущена. */
  taught: boolean;
  /** Имя в таблице заезда дня. */
  name: string;
  /** auto сам решает по устройству и скорости кадров. */
  gfx: 'auto' | 'high' | 'light';
}
const KEY = 'cybercat.save';
const fresh = (): Save => ({ bank: 0, best: 0, shifts: 0, levels: {}, paint: 'ember', owned: ['ember'], cats: [], story: { step: 0, flags: {} }, races: {}, taught: false, name: '', gfx: 'auto' });

function read(): Save {
  try {
    const s = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Save;
    s.best = Math.max(s.best, Number(localStorage.getItem('cybercat.best') ?? 0));
    return s;
  } catch {
    return fresh();
  }
}
export const save = read();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Хранилище закрыто или переполнено: играем без сохранения.
  }
}
