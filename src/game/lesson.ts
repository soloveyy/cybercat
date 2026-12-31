import type { Game } from './ctx';
import type { Doorstep } from './doorstep';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** keys — клавиши на компьютере, text — что делать ими, touch — то же для пальцев, lit — кнопка, которую подсветить. */
interface Step { keys: string[]; text: string; touch: string; lit: string }
const STEPS: Step[] = [
  { keys: ['W'], text: 'Hold to ride', touch: 'Put your left thumb down to ride', lit: 'stick' },
  { keys: ['A', 'D'], text: 'Steer along the cyan arrows into the light', touch: 'Slide your thumb to steer. Follow the cyan arrows', lit: 'stick' },
  { keys: ['Space'], text: 'Hold it as you turn the corner', touch: 'Hold Drift as you turn the corner', lit: 'pad-drift' },
  { keys: ['Shift'], text: 'That drift charged your boost. Hold to use it', touch: 'That drift charged your boost. Hold Boost', lit: 'pad-boost' },
  { keys: ['S'], text: 'Brake and stop in the pink light', touch: 'Pull your thumb down and stop in the pink light', lit: 'stick' },
  { keys: ['Q'], text: 'She waited all night. Stop next to her and hold to purr', touch: 'She waited all night. Stop and hold the purr button', lit: 'ask' },
];
const RIDE = 0, PICK = 1, DRIFT = 2, BOOST = 3, STOP = 4, PURR = 5;
/** Дальше этого от клиента про торможение не говорим, а просто ведём. */
const NEAR = 75;

/** Старт урока и его единственный заказ: прямая, правый поворот, длинная прямая, левый поворот. */
export const LESSON_START: [number, number, number] = [2.8, 318, Math.PI];
const FROM = { x: 7, z: 210 }, TO = { x: 175, z: 126 };

/** Первая поездка: шесть действий по одному, без часов, дронов и банд. */
export class Lesson {
  on = false;
  onDone: () => void = () => {};
  private i = 0;
  private held = 0;
  private x = 0;
  private z = 0;
  private shown = '';

  constructor(private g: Game, private door: Doorstep) {
    $('lesson-pips').innerHTML = '<i></i>'.repeat(STEPS.length);
  }

  start() {
    const { car, orders, traffic } = this.g;
    this.on = true;
    this.x = car.pos.x;
    this.z = car.pos.z;
    orders.calm = true;
    orders.only(FROM, TO, 'Grandma in an exosuit');
    this.door.lesson = true;
    traffic.share = 0.4;
    traffic.reset(car.pos.x, car.pos.z);
    this.go(RIDE);
  }
  /** Урок пройден, пропущен или прерван. */
  stop() {
    if (!this.on) return;
    this.on = false;
    this.g.orders.calm = this.door.lesson = false;
    this.g.traffic.share = 1;
    this.light('');
    $('lesson').hidden = true;
    delete document.body.dataset.lesson;
  }

  private light(id: string) {
    document.querySelectorAll('.lit').forEach((e) => e.classList.remove('lit'));
    if (id) $(id).classList.add('lit');
  }
  private go(i: number) {
    const s = STEPS[i], card = $('lesson');
    this.i = i;
    this.held = 0;
    document.body.dataset.lesson = String(i + 1);
    [...$('lesson-pips').children].forEach((p, k) => (p.className = k < i ? 'on' : k === i ? 'now' : ''));
    this.light(s.lit);
    this.say(s.keys, s.text, s.touch);
    card.hidden = false;
    card.classList.remove('go');
    void card.offsetWidth;
    card.classList.add('go');
  }
  private say(keys: string[], text: string, touch: string) {
    if (this.shown === text + this.i) return;
    this.shown = text + this.i;
    $('lesson-keys').replaceChildren(...keys.map((k) => Object.assign(document.createElement('kbd'), { textContent: k })));
    $('lesson-text').textContent = document.body.classList.contains('touch') ? touch : text;
  }
  private next(i: number) {
    this.g.sound.play('gate');
    this.g.car.boost = Math.max(this.g.car.boost, i === BOOST ? 0.6 : 0);
    this.go(i);
  }

  update(dt: number) {
    if (!this.on) return;
    const { car, orders } = this.g, o = orders.current;
    if (this.i === RIDE) {
      if (Math.hypot(car.pos.x - this.x, car.pos.z - this.z) > 18) this.next(PICK);
      return;
    }
    if (this.i === PICK) {
      if (o) this.next(DRIFT);
      return;
    }
    if (!o) return;
    // Приехал к клиенту раньше, чем всё попробовал: дальше только мурчание.
    if (this.i < PURR && orders.arrived) return this.next(PURR);
    if (this.i === DRIFT) {
      if (car.drifting) this.held += dt;
      if (this.held > 0.4 && !car.drifting) this.next(BOOST);
    } else if (this.i === BOOST) {
      if (car.boosting) this.held += dt;
      if (this.held > 0.8) this.next(STOP);
    } else if (this.i === STOP) {
      const far = Math.hypot(car.pos.x - o.dest.x, car.pos.z - o.dest.z) > NEAR;
      this.light(far ? '' : STEPS[STOP].lit);
      if (far) this.say([], 'Now follow the pink arrows to your client', 'Follow the pink arrows to your client');
      else this.say(STEPS[STOP].keys, STEPS[STOP].text, STEPS[STOP].touch);
    }
  }
  /** Посылка отдана: урок окончен. */
  delivered() {
    if (!this.on) return;
    this.stop();
    this.onDone();
  }
}
