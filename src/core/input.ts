/** Клавиатура по физическим клавишам: работает в любой раскладке. */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Во время езды перехватываем пробел и стрелки, в меню они управляют кнопками. */
  capture = false;
  constructor() {
    addEventListener('keydown', (e) => {
      if (this.capture && !(e.target instanceof HTMLInputElement) && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }
  private any(...c: string[]) {
    return c.some((k) => this.down.has(k)) ? 1 : 0;
  }
  get throttle() {
    return this.any('KeyW', 'ArrowUp');
  }
  get brake() {
    return this.any('KeyS', 'ArrowDown');
  }
  get steer() {
    return this.any('KeyD', 'ArrowRight') - this.any('KeyA', 'ArrowLeft');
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
  /** Для автопроверок: зажать или отпустить клавишу из кода. */
  set(code: string, on: boolean) {
    if (on) this.down.add(code);
    else this.down.delete(code);
  }
}
