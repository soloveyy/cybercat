import { PORTAL } from '../portal';
import type { Input } from './input';
import { zoomed } from './zoom';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Ход джойстика в пикселях и мёртвая зона. */
const REACH = 58, DEAD = 0.14;
/** Палец считается стоящим на кнопке и чуть за её краем. */
const SLOP = 5;
/** Кнопкам хватает pointer-событий. Без этого частые нажатия браузер читает как двойное касание, то есть «увеличить». */
const still = (e: TouchEvent) => void (e.cancelable && !zoomed() && e.preventDefault());

/**
 * Управление пальцами. Включается само по первому касанию.
 * Кнопки: слева стрелки, справа газ, тормоз и остальное. Джойстик: слева руль вместе с газом, справа остальное.
 */
export class Touch {
  on = false;
  onChange: () => void = () => {};
  private id = -1;
  private ox = 0;
  private oy = 0;
  /** Какой палец на какой кнопке и какие клавиши он держит. */
  private fingers = new Map<number, { b: HTMLElement; codes: string[] }>();
  private sent = new Set<string>();
  private buttons: HTMLElement[] = [];

  constructor(private input: Input) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    if (coarse) this.enable();
    addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.enable(), { capture: true });
    // Подключили клавиатуру — экранные кнопки больше не нужны.
    addEventListener('keydown', (e) => e.isTrusted && this.on && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.disable());
    this.stick();

    // data-key: короткое нажатие. data-hold: клавиша держится, пока палец на кнопке.
    for (const b of document.querySelectorAll<HTMLElement>('[data-key]')) b.addEventListener('click', () => (input.tap(b.dataset.key!), b.blur()));
    const slides = [...document.querySelectorAll<HTMLElement>('[data-slide]')];
    for (const b of document.querySelectorAll<HTMLElement>('[data-hold]'))
      // С газа на дрифт и обратно можно съехать, не отрывая пальца. Мимо кнопок держится последняя: палец на ходу гуляет.
      this.pad(b, () => b, 'slide' in b.dataset ? (e) => slides.find((s) => this.over(s, e)) : undefined);
    // Подсказка действия сама становится кнопкой.
    this.pad($('ask'), () => $('ask'));
    // Стрелкам отдан весь левый нижний угол: важно только, с какой стороны от середины палец.
    const left = $('pad-left'), right = $('pad-right'), side = (e: PointerEvent) => (e.clientX < (left.getBoundingClientRect().right + right.getBoundingClientRect().left) / 2 ? left : right);
    this.pad($('steer'), side, side);
    this.buttons = [...document.querySelectorAll<HTMLElement>('[data-hold]'), $('ask'), left, right];
  }
  /** Кнопки или джойстик. */
  set pads(v: boolean) {
    if (v === this.pads) return;
    this.release();
    document.body.classList.toggle('pads', v);
  }
  get pads() {
    return document.body.classList.contains('pads');
  }
  /** На стоящем скутере тормоз становится задним ходом. call — упёрлись и газуем зря, кнопка зовёт нажать. */
  gear(back: boolean, call: boolean) {
    const c = $('pad-brake').classList;
    c.toggle('back', back);
    c.toggle('call', call);
  }
  /** Отпустить всё: игра ушла с дороги в паузу или разговор. */
  release() {
    this.fingers.clear();
    this.press();
  }

  private over(b: HTMLElement, e: PointerEvent) {
    const r = b.getBoundingClientRect();
    return r.width > 0 && e.clientX > r.left - SLOP && e.clientX < r.right + SLOP && e.clientY > r.top - SLOP && e.clientY < r.bottom + SLOP;
  }
  private codes(b: HTMLElement) {
    if (b.id === 'ask') return $('ask-key').textContent ? [`Key${$('ask-key').textContent}`] : [];
    if (!b.dataset.hold) return [];
    // Газ и дрифт под одним большим пальцем, поэтому дрифт, турбо и взлом газуют сами.
    return 'gas' in b.dataset && this.pads ? [b.dataset.hold, 'KeyW'] : [b.dataset.hold];
  }
  /** Область, где палец нажимает кнопку. slide говорит, на какую он съехал. */
  private pad(zone: HTMLElement, first: (e: PointerEvent) => HTMLElement, slide?: (e: PointerEvent) => HTMLElement | undefined) {
    const put = (e: PointerEvent, b: HTMLElement) => (this.fingers.set(e.pointerId, { b, codes: this.codes(b) }), this.press());
    zone.addEventListener('pointerdown', (e) => (this.hold(zone, e), put(e, first(e))));
    zone.addEventListener('touchstart', still, { passive: false });
    if (slide)
      zone.addEventListener('pointermove', (e) => {
        const now = this.fingers.get(e.pointerId)?.b, b = now && slide(e);
        if (b && b !== now) put(e, b);
      });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(n, (e) => this.fingers.delete(e.pointerId) && this.press());
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** Собрать нажатое со всех пальцев и передать игре, что изменилось. */
  private press() {
    const on = new Set<HTMLElement>(), want = new Set<string>();
    for (const f of this.fingers.values()) on.add(f.b), f.codes.forEach((c) => want.add(c));
    // Тормоз главнее газа.
    if (want.has('KeyS')) want.delete('KeyW');
    for (const c of this.sent) if (!want.has(c)) this.input.set(c, false);
    for (const c of want) if (!this.sent.has(c)) this.input.set(c, true), this.input.tap(c);
    this.sent = want;
    this.input.arrow = Number(on.has($('pad-right'))) - Number(on.has($('pad-left')));
    for (const b of this.buttons) b.classList.toggle('act', on.has(b));
  }
  private hold(el: HTMLElement, e: PointerEvent) {
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Указатель уже отпущен: просто не захватываем.
    }
  }

  private stick() {
    const { input } = this, zone = $('stick'), knob = zone.firstElementChild as HTMLElement;
    zone.addEventListener('pointerdown', (e) => {
      if (this.id >= 0) return;
      this.id = e.pointerId;
      this.hold(zone, e);
      this.ox = e.clientX;
      this.oy = e.clientY;
      input.pad.on = true;
      input.pad.x = input.pad.y = 0;
      const r = zone.getBoundingClientRect();
      knob.style.left = `${e.clientX - r.left}px`;
      knob.style.top = `${e.clientY - r.top}px`;
      zone.classList.add('act');
      this.draw(knob);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.id) return;
      const f = (v: number) => {
        const k = Math.max(-1, Math.min(1, v / REACH)), a = Math.abs(k);
        return a < DEAD ? 0 : (Math.sign(k) * (a - DEAD)) / (1 - DEAD);
      };
      // Палец ушёл дальше края: центр едет за ним, и обратный руль срабатывает сразу.
      const over = Math.abs(e.clientX - this.ox) - REACH * 1.15;
      if (over > 0) this.ox += Math.sign(e.clientX - this.ox) * over;
      input.pad.x = f(e.clientX - this.ox);
      input.pad.y = f(e.clientY - this.oy);
      this.draw(knob);
    });
    const drop = (e: PointerEvent) => {
      if (e.pointerId !== this.id) return;
      this.id = -1;
      input.pad.on = false;
      input.pad.x = input.pad.y = 0;
      zone.classList.remove('act');
      knob.classList.remove('stop');
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(n, drop);
    zone.addEventListener('touchstart', still, { passive: false });
  }
  private draw(knob: HTMLElement) {
    const { x, y } = this.input.pad;
    knob.style.setProperty('--x', `${(x * 34).toFixed(1)}px`);
    knob.style.setProperty('--y', `${(Math.max(-0.4, y) * 34).toFixed(1)}px`);
    knob.classList.toggle('stop', y > 0.62);
  }

  private enable() {
    if (this.on) return;
    this.on = true;
    document.body.classList.add('touch');
    this.onChange();
  }
  private disable() {
    this.on = false;
    this.input.pad.on = false;
    this.release();
    document.body.classList.remove('touch');
    this.onChange();
  }
  /** Во весь экран и горизонтально, если браузер умеет. Вызывать только по касанию. */
  immerse() {
    // На портале весь экран включает сам портал.
    if (!this.on || PORTAL || document.fullscreenElement) return;
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => o?.lock?.('landscape')).catch(() => {});
  }
}
