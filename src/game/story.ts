import { clamp } from '../core/util';
import { ON_ROAD, type Take } from '../core/voice';
import { type Dict, T, coins } from '../i18n';
import { en } from '../i18n/en';
import { type Chapter, type Effect, type Phrase, STORY } from './chapters';
import type { Game } from './ctx';
import type { Hero, Offer } from './orders';
import { drawPortrait } from './portraits';
import { persist, save } from './save';

/** Фраза по-английски: по ней ищется запись голоса. */
const aloud = (who: Hero, p: Phrase) => p(en.story[who] as Dict['story'][Hero]);
const call: Phrase = (s) => s.call, line = (i: number): Phrase => (s) => s.lines[i], reply = (i: number): Phrase => (s) => s.choices[i].reply;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Сюжетные клиенты: заказ с золотым столбом света, разговор и выбор с последствиями. */
export class Story {
  /** Идёт разговор: мир стоит. */
  open = false;
  calm = 0;
  /** Заезд дня: сюжетных заказов нет, условия не зависят от прошлых решений. */
  off = false;
  onOpen: (open: boolean) => void = () => {};
  onLevel: () => void = () => {};
  private ch: Chapter | null = null;
  private lines: Phrase[] = [];
  private i = 0;
  private shown = 0;
  private phase: 'lines' | 'choice' | 'reply' = 'lines';
  private fx: Effect | null = null;
  private note = '';
  private pick = 0;
  private wait = 0;
  private blip = 0;
  private take: Take | null = null;

  constructor(private g: Game) {
    g.orders.decorate = (o) => this.offer(o);
    $('talk').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.choose(Number(b.dataset.i));
      else this.next();
    });
  }
  get flags() {
    return save.story.flags;
  }
  /** Доля выручки, которая остаётся коту: после сделки с KRAKORP меньше. */
  get share() {
    return this.flags.end === 'corp' && !this.off ? 0.7 : 1;
  }
  get peace() {
    return this.calm > 0 || (this.flags.end === 'corp' && !this.off);
  }
  reset() {
    this.end = null;
    this.calm = 0;
    this.wait = 0;
    this.close();
  }
  /** Раз в пару доставок одно из предложений — сюжетное. */
  private offer(list: Offer[]) {
    const c = STORY[save.story.step];
    if (!c || this.off || this.g.orders.done < 1 || this.wait-- > 0) return;
    const o = list[1], roof = c.roof ? this.g.orders.roofNear(o.stop) : null;
    Object.assign(o, { story: save.story.step, client: c.who, cargo: c.cargo, pay: Math.round(o.pay * 1.4), time: Math.round(o.time * 1.25 + (roof ? 16 : 0)) });
    if (roof) o.dest = roof;
    this.g.sound.voice.prepare(c.who, [aloud(c.who, call)]);
  }
  pickup(o: Offer) {
    if (o.story === undefined) return;
    const c = STORY[o.story], { voice } = this.g.sound;
    this.g.hud.hint(T.quote(T.story[c.who].sign, T.story[c.who].call));
    voice.say(c.who, aloud(c.who, call), 2, ON_ROAD);
    voice.prepare(c.who, c.lines(this.flags).map((i) => aloud(c.who, line(i))));
  }
  deliver(o: Offer) {
    if (o.story === undefined || o.story !== save.story.step) return;
    const c = (this.ch = STORY[o.story]);
    this.lines = c.lines(this.flags).map(line);
    this.i = this.shown = 0;
    this.phase = 'lines';
    this.wait = 1;
    this.open = true;
    $('talk').hidden = false;
    $('talk-name').textContent = T.story[c.who].name;
    $('talk-options').replaceChildren();
    this.onOpen(true);
    this.speak();
    this.g.sound.voice.prepare(c.who, [...this.lines, reply(0), reply(1)].map((p) => aloud(c.who, p)));
  }

  /** Произнести текущую реплику. Прошлая при этом обрывается. */
  private speak() {
    this.take = this.g.sound.voice.say(this.ch!.who, aloud(this.ch!.who, this.phrase()));
  }
  private next() {
    if (!this.open || !this.ch) return;
    const text = this.text();
    // Любой пропуск останавливает голос: и «покажи всё сразу», и «дальше».
    this.g.sound.voice.stop('cast');
    if (this.shown < text.length) return void (this.shown = text.length);
    if (this.phase === 'lines') {
      if (this.i < this.lines.length - 1) (this.i++, (this.shown = 0), this.speak());
      else this.ask();
    } else if (this.phase === 'reply') this.finish();
  }
  private ask() {
    this.phase = 'choice';
    this.pick = 0;
    $('talk-options').replaceChildren(
      ...T.story[this.ch!.who].choices.map((c, i) => {
        const b = document.createElement('button'), k = document.createElement('kbd');
        k.textContent = String(i + 1);
        b.dataset.i = String(i);
        b.append(k, c.text);
        return b;
      }),
    );
    this.mark();
  }
  private mark() {
    [...$('talk-options').children].forEach((b, i) => b.classList.toggle('on', i === this.pick));
  }
  private choose(i: number) {
    if (this.phase !== 'choice') return;
    const c = this.ch!.choices[i];
    this.flags[c.flag[0]] = c.flag[1];
    save.story.step++;
    persist();
    this.fx = c.fx;
    this.note = T.story[this.ch!.who].choices[i].note;
    this.phase = 'reply';
    this.lines = [reply(i)];
    this.i = this.shown = 0;
    $('talk-options').replaceChildren();
    this.g.sound.play('ui');
    this.speak();
  }
  private finish() {
    const f = this.fx!, { hud } = this.g;
    this.close();
    if (f.cash) this.g.earn(f.cash);
    if (f.time) this.g.addTime(f.time);
    if (f.calm) this.calm = f.calm;
    if (f.level) (save.levels[f.level] = Math.min(4, (save.levels[f.level] ?? 0) + 1)), this.onLevel();
    if (f.paint && !save.owned.includes(f.paint)) save.owned.push(f.paint);
    persist();
    this.heat = f.heat ?? 0;
    if (f.cash) hud.pop(`+${coins(f.cash)}`, 'big', 'orange');
    if (this.note) hud.pop(this.note, 'mid', 'cyan');
    if (save.story.step >= STORY.length) this.end = this.flags.end === 'free' ? 'free' : 'corp';
  }
  /** История решена: дальше погоня с боссом или концовка. Забирает главный цикл. */
  end: 'free' | 'corp' | null = null;
  /** Сколько дронов поднять после разговора: забирает главный цикл. */
  heat = 0;
  private close() {
    this.open = false;
    this.ch = null;
    this.take = null;
    this.g.sound.voice.stop('cast');
    $('talk').hidden = true;
    this.onOpen(false);
  }
  private text() {
    return this.phrase()(T.story[this.ch!.who]);
  }
  private phrase() {
    return this.phase === 'choice' ? this.lines[this.lines.length - 1] : this.lines[this.i];
  }

  update(dt: number, t: number) {
    if (!this.open || !this.ch) return;
    const { input, sound } = this.g, text = this.text(), take = this.take;
    // С голосом текст идёт чуть впереди речи. Без записи печатается сам и пищит, как раньше.
    if (take?.state === 'on') this.shown = Math.max(this.shown, Math.min(text.length, (take.at / (take.dur * 0.8)) * text.length));
    else if (this.shown < text.length && take?.state !== 'wait') {
      this.shown = Math.min(text.length, this.shown + dt * 46);
      this.blip -= dt;
      if (this.blip <= 0 && /[\p{L}\d]/u.test(text[Math.floor(this.shown) - 1] ?? '')) (this.blip = 0.062), sound.play('blip', this.ch.voice * (0.92 + Math.random() * 0.16));
    }
    if (this.phase === 'choice') {
      if (input.hit('Digit1')) return this.choose(0);
      if (input.hit('Digit2')) return this.choose(1);
      const d = Number(input.hit('KeyS') || input.hit('ArrowDown')) - Number(input.hit('KeyW') || input.hit('ArrowUp'));
      if (d) (this.pick = clamp(this.pick + d, 0, 1)), this.mark(), sound.play('tick');
      if (input.hit('Enter') || input.hit('KeyF')) return this.choose(this.pick);
    } else if (input.hit('Enter') || input.hit('Space') || input.hit('KeyF')) this.next();
    if (!this.open) return;
    const s = this.text().slice(0, Math.floor(this.shown));
    if ($('talk-text').textContent !== s) $('talk-text').textContent = s;
    $('talk-next').hidden = this.phase === 'choice' || this.shown < this.text().length;
    drawPortrait($<HTMLCanvasElement>('talk-face'), this.ch.who, t, this.take?.state === 'on' || this.shown < this.text().length ? 0.5 + 0.5 * Math.sin(t * 23) : 0);
  }
}
