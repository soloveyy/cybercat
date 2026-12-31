import { clamp } from './util';

/** Ввод: физические клавиши в любой раскладке и сенсорный джойстик. */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Во время езды перехватываем пробел и стрелки, в меню они управляют кнопками. */
  capture = false;
  /** Джойстик под левым пальцем: x — руль, y — вниз на тормоз. Пока палец на экране, скутер едет. */
  readonly pad = { on: false, x: 0, y: 0 };
  constructor() {
    addEventListener('keydown', (e) => {
      if (this.capture && !(e.target instanceof HTMLInputElement) && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
  }
  clear() {
    this.down.clear();
    this.pad.on = false;
    this.pad.x = this.pad.y = 0;
  }
  private any(...c: string[]) {
    return c.some((k) => this.down.has(k)) ? 1 : 0;
  }
  private get pull() {
    return this.pad.on && this.pad.y > 0.62;
  }
  get throttle() {
    return this.any('KeyW', 'ArrowUp') || Number(this.pad.on && !this.pull && !this.any('KeyS'));
  }
  get brake() {
    return this.any('KeyS', 'ArrowDown') || Number(this.pull);
  }
  get steer() {
    return clamp(this.any('KeyD', 'ArrowRight') - this.any('KeyA', 'ArrowLeft') + this.pad.x, -1, 1);
  }
  get drift() {
    return !!this.any('Space');
  }
  get boost() {
    return !!this.any('ShiftLeft', 'ShiftRight');
  }
  get hack() {
    return !!this.any('KeyE');
  }
  get purr() {
    return !!this.any('KeyQ');
  }
  get lookBack() {
    return !!this.any('KeyC');
  }
  held(code: string) {
    return this.any(code);
  }
  hit(code: string) {
    return this.pressed.has(code);
  }
  endFrame() {
    this.pressed.clear();
  }
  /** Зажать или отпустить клавишу из кода: экранные кнопки и автопроверки. */
  set(code: string, on: boolean) {
    if (on) this.down.add(code);
    else this.down.delete(code);
  }
  /** Короткое нажатие из кода. */
  tap(code: string) {
    this.pressed.add(code);
  }
}
