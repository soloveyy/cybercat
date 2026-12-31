import type { Input } from './input';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** Ход джойстика в пикселях и мёртвая зона. */
const REACH = 58, DEAD = 0.14;

/** Управление пальцами: слева руль и газ, справа кнопки. Включается само по первому касанию. */
export class Touch {
  on = false;
  onChange: () => void = () => {};
  private id = -1;
  private ox = 0;
  private oy = 0;

  constructor(private input: Input) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    if (coarse) this.enable();
    addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.enable(), { capture: true });
    // Подключили клавиатуру — экранные кнопки больше не нужны.
    addEventListener('keydown', (e) => e.isTrusted && this.on && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.disable());

    const zone = $('stick'), knob = zone.firstElementChild as HTMLElement;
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

    // data-key: короткое нажатие. data-hold: клавиша держится, пока палец на кнопке.
    for (const b of document.querySelectorAll<HTMLElement>('[data-key]')) b.addEventListener('click', () => (input.tap(b.dataset.key!), b.blur()));
    for (const b of document.querySelectorAll<HTMLElement>('[data-hold]')) this.button(b, () => b.dataset.hold!);
    // Подсказка действия сама становится кнопкой.
    this.button($('ask'), () => ($('ask-key').textContent ? `Key${$('ask-key').textContent}` : ''));
  }
  private hold(el: HTMLElement, e: PointerEvent) {
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Указатель уже отпущен: просто не захватываем.
    }
  }
  private button(b: HTMLElement, code: () => string) {
    let now = '';
    b.addEventListener('pointerdown', (e) => {
      this.hold(b, e);
      if (now) this.input.set(now, false);
      now = code();
      if (!now) return;
      this.input.set(now, true);
      this.input.tap(now);
      b.classList.add('act');
    });
    const up = () => {
      if (now) this.input.set(now, false);
      now = '';
      b.classList.remove('act');
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(n, up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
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
    document.body.classList.remove('touch');
    this.onChange();
  }
  /** Во весь экран и горизонтально, если браузер умеет. Вызывать только по касанию. */
  immerse() {
    if (!this.on || document.fullscreenElement) return;
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => o?.lock?.('landscape')).catch(() => {});
  }
}
