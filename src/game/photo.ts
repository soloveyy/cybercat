import { inClaude, use } from '../core/host';
import { T } from '../i18n';
import { clamp, damp, wrapAngle } from '../core/util';
import type { Mood } from '../player/cat';
import type { Pipeline } from '../render/pipeline';
import type { Game } from './ctx';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MOODS: readonly Mood[] = ['smirk', 'angry', 'happy', 'shock'];

/** Сохранение файлов, когда игра открыта как артефакт Claude: обычное скачивание там запрещено. */
interface Saver { save(f: { filename: string; data: Blob }): Promise<unknown> }

/** Фоторежим: мир замер, камера свободна. */
export class Photo {
  mood: Mood | null = null;
  onClose: () => void = () => {};
  private on = false;
  private yaw = 0;
  private pitch = 0.2;
  private dist = 4;
  private pan = { x: 0, y: 0 };
  private to = { yaw: 0, pitch: 0.2, dist: 4 };
  private filter = 0;
  private saver: Saver | null = null;

  constructor(private g: Game, private pipe: Pipeline, private subject: () => { x: number; y: number; z: number }) {
    const chips = (id: string, n: number, f: (i: number) => void) =>
      $(id).replaceChildren(...Array.from({ length: n }, (_, i) => {
        const b = document.createElement('button');
        b.onclick = () => (f(i), b.blur());
        return b;
      }));
    chips('photo-filters', T.photo.filters.length, (i) => this.setFilter(i));
    chips('photo-moods', MOODS.length, (i) => this.setMood(MOODS[i]));
    this.relabel();
    for (const id of ['photo-fov', 'photo-roll', 'photo-speed']) $(id).addEventListener('input', () => this.lens());
    $('photo-save').onclick = () => ($('photo-save').blur(), void this.save());
    $('photo-close').onclick = () => this.onClose();
    $('shot-close').onclick = () => this.unshow();
    void use<Saver>('downloads').then((d) => (this.saver = d));
    const stage = $('stage');
    let drag: { x: number; y: number; pan: boolean } | null = null, gap = 0;
    const fingers = new Map<number, { x: number; y: number }>(), span = () => {
      const [a, b] = [...fingers.values()];
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    stage.addEventListener('pointerdown', (e) => {
      if (!this.on) return;
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      gap = span();
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!this.on || !drag) return;
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size > 1) {
        // Два пальца: щипок приближает.
        const g = span();
        if (gap && g) this.to.dist = clamp((this.to.dist * gap) / g, 1.1, 16);
        gap = g;
        return;
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.pan) (this.pan.x = clamp(this.pan.x - dx * 0.0016 * this.dist, -3, 3)), (this.pan.y = clamp(this.pan.y + dy * 0.0016 * this.dist, -1.2, 3));
      else (this.to.yaw -= dx * 0.006), (this.to.pitch = clamp(this.to.pitch + dy * 0.005, -0.32, 1.35));
    });
    for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, (e) => (fingers.delete((e as PointerEvent).pointerId), (gap = 0), (drag = null)));
    stage.addEventListener('contextmenu', (e) => this.on && e.preventDefault());
    addEventListener('wheel', (e) => this.on && (this.to.dist = clamp(this.to.dist * Math.exp(e.deltaY * 0.0011), 1.1, 16)), { passive: true });
  }

  /** Подписи кнопок на текущем языке. */
  relabel() {
    [...$('photo-filters').children].forEach((b, i) => (b.textContent = T.photo.filters[i]));
    [...$('photo-moods').children].forEach((b, i) => (b.textContent = T.photo.moods[MOODS[i]]));
  }

  open() {
    const p = this.subject(), c = this.g.camera.position, dx = c.x - p.x, dz = c.z - p.z, dy = c.y - p.y;
    this.on = true;
    this.dist = this.to.dist = clamp(Math.hypot(dx, dy, dz), 1.6, 9);
    this.yaw = this.to.yaw = Math.atan2(dx, dz);
    this.pitch = this.to.pitch = clamp(Math.asin(dy / this.to.dist), -0.3, 1.3);
    this.pan.x = this.pan.y = 0;
    this.mood = null;
    $<HTMLInputElement>('photo-fov').value = String(Math.round(clamp(this.g.camera.fov, 18, 95)));
    $<HTMLInputElement>('photo-roll').value = '0';
    $<HTMLInputElement>('photo-speed').value = '0';
    $('photo').classList.remove('bare');
    this.setFilter(this.filter);
    this.setMood(null);
  }
  close() {
    this.unshow();
    this.on = false;
    this.mood = null;
    this.pipe.lens.uniforms.uFilter.value = 0;
  }
  private setFilter(i: number) {
    this.filter = i;
    this.pipe.lens.uniforms.uFilter.value = i;
    [...$('photo-filters').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  }
  private setMood(m: Mood | null) {
    this.mood = m;
    [...$('photo-moods').children].forEach((b, k) => b.setAttribute('aria-pressed', String(MOODS[k] === m)));
  }
  private lens() {
    this.g.camera.fov = Number($<HTMLInputElement>('photo-fov').value);
    this.g.camera.updateProjectionMatrix();
  }
  get blur() {
    return Number($<HTMLInputElement>('photo-speed').value) / 100;
  }

  update(dt: number) {
    const { input, camera: cam, city } = this.g;
    this.to.yaw += (input.held('KeyA') - input.held('KeyD')) * 1.5 * dt;
    this.to.pitch = clamp(this.to.pitch + (input.held('KeyW') - input.held('KeyS')) * 0.9 * dt, -0.32, 1.35);
    for (let i = 0; i < T.photo.filters.length; i++) if (input.hit(`Digit${i + 1}`)) this.setFilter(i);
    if (input.hit('KeyH')) $('photo').classList.toggle('bare');
    if (input.hit('Enter') && !(document.activeElement instanceof HTMLButtonElement)) void this.save();
    this.yaw += wrapAngle(this.to.yaw - this.yaw) * (1 - Math.exp(-12 * dt));
    this.pitch = damp(this.pitch, this.to.pitch, 12, dt);
    this.dist = damp(this.dist, this.to.dist, 12, dt);
    const p = this.subject(), s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const tx = p.x + c * this.pan.x, ty = p.y + this.pan.y, tz = p.z - s * this.pan.x;
    // Не влетаем в дома и под асфальт.
    let L = this.dist;
    for (let q = 0.4; q <= this.dist; q += 0.25) if (city.map.blocked(tx + s * cp * q, tz + c * cp * q, ty + sp * q, 0.2)) {
      L = Math.max(0.8, q - 0.3);
      break;
    }
    const x = tx + s * cp * L, z = tz + c * cp * L;
    cam.position.set(x, Math.max(city.map.heightAt(x, z, p.y) + 0.22, ty + sp * L), z);
    cam.up.set(0, 1, 0);
    cam.lookAt(tx, ty, tz);
    cam.rotateZ((Number($<HTMLInputElement>('photo-roll').value) * Math.PI) / 180);
  }

  /** Снимок в повышенном разрешении с подписью службы. */
  shoot() {
    const c = this.pipe.capture(2), g = c.getContext('2d')!, k = c.height / 1000;
    g.font = `800 ${26 * k}px "Tektur Variable", sans-serif`;
    g.textAlign = 'right';
    g.shadowColor = 'rgba(0,0,0,.7)';
    g.shadowBlur = 8 * k;
    g.fillStyle = '#ff9347';
    g.fillText('CYBERCAT', c.width - 28 * k, c.height - 46 * k);
    g.font = `600 ${15 * k}px "Tektur Variable", sans-serif`;
    g.fillStyle = '#ffe9d6';
    g.fillText(T.photo.sign, c.width - 28 * k, c.height - 24 * k);
    return new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  }
  private busy = false;
  private async save() {
    if (this.busy) return;
    this.busy = true;
    const b = await this.shoot(), f = $('photo-flash');
    this.busy = false;
    if (!b) return;
    this.g.sound.play('ui');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
    const filename = `cybercat-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    if (this.saver) {
      // Отказ игрока уважаем, при любой другой ошибке показываем снимок на экране.
      return void this.saver.save({ filename, data: b }).catch((e: { code?: string }) => e?.code !== 'declined' && this.show(b));
    }
    if (inClaude()) return this.show(b);
    const a = document.createElement('a'), url = URL.createObjectURL(b);
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  /** Снимок во весь экран: его можно сохранить долгим нажатием или правой кнопкой. */
  private show(b: Blob) {
    this.unshow();
    $<HTMLImageElement>('shot-img').src = URL.createObjectURL(b);
    $('shot').hidden = false;
  }
  private unshow() {
    const i = $<HTMLImageElement>('shot-img');
    if (i.src) URL.revokeObjectURL(i.src);
    i.removeAttribute('src');
    $('shot').hidden = true;
  }
}
