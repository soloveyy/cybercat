import { STATIONS, type StationId } from '../core/stations';
import { type Dict, T } from '../i18n';
import { damp } from '../core/util';
import { THEME } from '../radio/music';
import { ON_ROAD, type Take } from '../core/voice';
import type { ZoneId } from '../world/district';
import type { Game } from './ctx';
import { SETTINGS, type Save, persist, save } from './save';

/** Повод для реплики. Сами слова — в T.dj. */
export type DjEvent = keyof Dict['dj'];
/** Насколько важна реплика: важная перебивает паузу между репликами. */
const LOUD: Partial<Record<DjEvent, number>> = { start: 2, chase: 1, bikes: 2, busted: 2, boss: 3, win: 3, race: 1, cat: 1, trial: 2, fall: 1 };
const CHANCE: Partial<Record<DjEvent, number>> = { fall: 0.55, fast: 0.45, drift: 0.4, near: 0.6, clear: 0.5, late: 0.7, swear: 0.5, night: 0.25, trick: 0.6 };

/** Как режим радио называется в настройках. */
export const radioName = (m: Save['radio']) => (m === 'auto' || m === 'off' ? T.set.radio[m] : STATIONS[m].name);
const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** Радио: у каждого района своя станция, в погоне музыка ускоряется, ведущий комментирует поездку. */
export class Radio {
  /** Ведущий молчит: урок. */
  quiet = false;
  private now: StationId | 'theme' | null = null;
  private gap = 6;
  private idle = 40;
  private lineT = 0;
  private line: [DjEvent, number] = ['start', 0];
  private take: Take | null = null;
  /** Важная новость, которая ждёт, пока договорят. */
  private later: { e: DjEvent; t: number } | null = null;
  private used = new Map<DjEvent, number[]>();
  private was = '';

  constructor(private g: Game) {}

  reset() {
    this.gap = 0;
    this.idle = 34 + Math.random() * 20;
    this.later = null;
    this.shut();
  }
  get label() {
    return T.set.station(radioName(save.radio));
  }
  /** Следующая станция по кругу. */
  next() {
    const all = SETTINGS.radio;
    save.radio = all[(all.indexOf(save.radio) + 1) % all.length];
    persist();
  }
  private shut() {
    this.lineT = 0;
    this.take = null;
    this.g.sound.voice.stop('dj');
    $('dj').classList.remove('on');
  }

  /** Сменился язык: подпись под голосом тоже. */
  relabel() {
    $('dj-text').textContent = T.dj[this.line[0]][this.line[1]];
  }

  /**
   * Повод сказать пару слов. Ведущий не болтает без остановки, не повторяется подряд и не перебивает ни себя, ни персонажей.
   * wait — если сейчас говорит клиент или охрана, ответить сразу после них.
   */
  on(e: DjEvent, wait = false) {
    if (this.quiet || save.radio === 'off' || this.g.sound.muted) return;
    const loud = LOUD[e] ?? 0, { voice } = this.g.sound;
    if (this.lineT > 0 || voice.busy) {
      if (loud === 3 || (wait && voice.cast && LOUD[this.later?.e ?? e] !== 3)) this.later = { e, t: loud === 3 ? 12 : 6 };
      return;
    }
    if (loud < 3 && this.gap > [0, 6, 14][loud]) return;
    if (Math.random() > (CHANCE[e] ?? 1)) return;
    let bag = this.used.get(e) ?? [];
    if (!bag.length) bag = T.dj[e].map((_, i) => i).sort(() => Math.random() - 0.5);
    const i = bag.pop()!, text = T.dj[e][i];
    this.used.set(e, bag);
    this.gap = 24;
    this.idle = 45 + Math.random() * 30;
    this.lineT = 2.2 + text.length * 0.062;
    $('dj-text').textContent = text;
    $('dj').classList.add('on');
    this.line = [e, i];
    this.take = voice.say('dj', text, 2.5, ON_ROAD);
  }

  /** zone — где кот, heat — накал, boss — корпорация глушит эфир, lounge — открыто меню: там заглавная тема. */
  update(dt: number, zone: ZoneId, heat: number, boss: boolean, live: boolean, lounge: boolean) {
    const { sound } = this.g, id = save.radio === 'off' ? null : boss ? 'boss' : save.radio !== 'auto' ? save.radio : lounge ? 'theme' : zone;
    sound.heat = damp(sound.heat, live ? heat : 0, 1.4, dt);
    if (id !== this.now) {
      const first = (this.now === null && this.was === '') || this.now === 'theme';
      this.now = id;
      this.was = id ?? 'off';
      sound.tune(id === 'theme' ? THEME : id);
      $('radio').hidden = !id || id === 'theme';
      if (id && id !== 'theme') {
        $('radio-name').textContent = STATIONS[id].name;
        $('radio-freq').textContent = STATIONS[id].freq;
        if (!first && live && id !== 'boss' && save.radio === 'auto') this.on(id);
      }
    }
    if (!id && this.lineT > 0) this.shut();
    if (!live) return;
    this.gap -= dt;
    // Подпись держится, пока ведущий говорит, и уходит вслед за голосом.
    const said = this.take?.state;
    if (said === 'cut') this.shut();
    else if (said === 'on') this.lineT = Math.max(this.lineT, 0.7);
    else if (said === 'end') (this.lineT = Math.min(this.lineT, 0.7)), (this.take = null);
    if (this.lineT > 0 && (this.lineT -= dt) <= 0) this.shut();
    if (this.later && (this.later.t -= dt) <= 0) this.later = null;
    if (this.later && this.lineT <= 0 && !sound.voice.busy) {
      const { e } = this.later;
      this.later = null;
      this.on(e);
    }
    if ((this.idle -= dt) <= 0) (this.idle = 50), !boss && this.on('idle');
  }
}
