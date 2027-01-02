import { canvas, clamp } from '../core/util';
import type { Pipeline } from './pipeline';

/** Форматы по порядку: mp4 принимают все ленты, webm — запасной. */
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
/** Сколько держится заставка в конце. */
const CARD = 1.5;

/** Пишет повтор в вертикальный ролик: своя рамка кадра, подпись и заставка в конце. */
export class Reel {
  /** off — не пишем, roll — идёт повтор, card — заставка поверх последнего кадра. */
  phase: 'off' | 'roll' | 'card' = 'off';
  private rec: MediaRecorder | null = null;
  private parts: Blob[] = [];
  private c!: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private last!: HTMLCanvasElement;
  private t = 0;
  private title = '';
  private sign = '';
  private kind = '';
  private end: (b: Blob | null) => void = () => {};

  constructor(private pipe: Pipeline, private sound: () => MediaStream | null) {}

  /** Умеет ли браузер записывать видео. */
  static get can() {
    return typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && KINDS.some((k) => MediaRecorder.isTypeSupported(k));
  }

  /** Начать запись. Промис отдаёт готовый ролик или null, если запись оборвали. */
  start(title: string, sign: string) {
    const light = this.pipe.quality === 'light', w = light ? 720 : 1080, h = (w * 16) / 9;
    [this.c, this.g] = canvas(w, h);
    this.last = canvas(w, h)[0];
    this.title = title;
    this.sign = sign;
    this.t = 0;
    this.parts = [];
    this.pipe.frame = [w, h];
    this.phase = 'roll';
    this.kind = KINDS.find((k) => MediaRecorder.isTypeSupported(k))!;
    const stream = this.c.captureStream(60), audio = this.sound();
    for (const t of audio?.getAudioTracks() ?? []) stream.addTrack(t);
    const rec = (this.rec = new MediaRecorder(stream, { mimeType: this.kind, videoBitsPerSecond: light ? 7e6 : 14e6, audioBitsPerSecond: 160e3 }));
    return new Promise<Blob | null>((ok) => {
      this.end = ok;
      rec.ondataavailable = (e) => e.data.size && this.parts.push(e.data);
      rec.onerror = () => this.abort();
      rec.onstop = () => this.end(this.parts.length ? new Blob(this.parts, { type: this.kind.split(';')[0] }) : null);
      rec.start(500);
    });
  }
  get ext() {
    return this.kind.startsWith('video/mp4') ? 'mp4' : 'webm';
  }
  /** Повтор кончился: замираем на последнем кадре и показываем заставку. */
  card() {
    if (this.phase !== 'roll') return;
    this.phase = 'card';
    this.t = 0;
  }
  /** Бросить запись без ролика. */
  abort() {
    if (this.phase === 'off') return;
    this.parts = [];
    this.stop();
  }
  private stop() {
    this.phase = 'off';
    this.pipe.frame = null;
    if (this.rec?.state === 'recording') {
      if (!this.parts.length) this.rec.ondataavailable = null;
      this.rec.stop();
    } else this.end(null);
    this.rec = null;
  }

  /** Вызывать сразу после отрисовки кадра. */
  frame(dt: number) {
    if (this.phase === 'off') return;
    const { g, c } = this, k = c.width / 1080, text = (s: string, x: number, y: number, size: number, fill: string, w = 800) => {
      g.font = `${w} ${size * k}px "Tektur Variable", sans-serif`;
      // Длинное название ужимаем под ширину кадра.
      const room = (c.width - 120 * k) / Math.max(1, g.measureText(s).width);
      if (room < 1) g.font = `${w} ${size * k * room}px "Tektur Variable", sans-serif`;
      g.fillStyle = fill;
      g.fillText(s, x * k, y * k);
    };
    // Картинка с видеокарты жива только сразу после отрисовки, поэтому последний кадр запоминаем здесь.
    if (this.phase === 'card' && !this.t) this.last.getContext('2d')!.drawImage(this.pipe.renderer.domElement, 0, 0, c.width, c.height);
    this.t += dt;
    g.drawImage(this.phase === 'card' ? this.last : this.pipe.renderer.domElement, 0, 0, c.width, c.height);
    g.save();
    g.shadowColor = 'rgba(0,0,0,.75)';
    g.shadowBlur = 18 * k;
    if (this.phase === 'roll') {
      // Низ и верх заняты кнопками самих лент, поэтому подпись стоит выше.
      const a = clamp(this.t * 3);
      g.globalAlpha = a;
      g.textAlign = 'left';
      text(this.title, 60 - (1 - a) * 60, 1440, 84, '#ff9347', 900);
      text('CYBERCAT', 60, 1500, 40, '#ffe9d6', 700);
    } else {
      const a = clamp(this.t * 4);
      g.fillStyle = `rgba(11,14,19,${0.62 * a})`;
      g.fillRect(0, 0, c.width, c.height);
      g.globalAlpha = a;
      g.textAlign = 'center';
      text('CYBER', 540, 900 + (1 - a) * 60, 230, '#ff9347', 900);
      text('CAT', 540, 1110 + (1 - a) * 60, 230, '#ff9347', 900);
      text(this.sign, 540, 1210, 46, '#ffe9d6', 700);
    }
    g.restore();
    if (this.phase === 'card' && this.t > CARD) this.stop();
  }
}
