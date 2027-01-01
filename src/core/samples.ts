/** Записанные звуки из public/audio. Подгружаются по ходу игры. Любого файла может не быть: тогда load отдаёт null и играет синтез. */
export class Samples {
  private got = new Map<string, Promise<AudioBuffer | null>>();
  private fails = 0;
  private rest = 0;

  constructor(private ctx: AudioContext) {}

  load(file: string) {
    let p = this.got.get(file);
    // Подряд не нашлось несколько файлов — значит, эта версия без них или пропала сеть. Минуту не спрашиваем.
    if (!p && performance.now() < this.rest) return Promise.resolve(null);
    if (!p) this.got.set(file, (p = this.fetch(file)));
    return p;
  }
  /** Фраза сказана: в памяти она занимает около мегабайта, а второй раз её отдаст кэш браузера. */
  drop(file: string) {
    this.got.delete(file);
  }
  private async fetch(file: string) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}audio/${file}`);
      // Вместо файла, которого нет, хостинг может ответить самой страницей игры.
      if (!r.ok || r.headers.get('content-type')?.includes('html')) return this.miss();
      const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
      this.fails = 0;
      return b;
    } catch {
      this.got.delete(file);
      return this.miss();
    }
  }
  private miss() {
    if (++this.fails >= 4) (this.rest = performance.now() + 60_000), (this.fails = 0);
    return null;
  }
}
