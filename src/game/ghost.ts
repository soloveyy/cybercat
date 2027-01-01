import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../core/util';
import { GINGER } from '../player/cat';
import { glowMaterial } from '../render/glsl';
import type { Game } from './ctx';
import { Rider } from './rider';

const STEP = 0.1, W = 6, KEY = 'cybercat.ghost', MAX = 12000;
const SCALE = [80, 1000, 80, 10000, 10000, 1];
/** Планировка города: записи со старой ехали бы сквозь новые стены. */
const CITY = 3;

/** Записанная смена: путь скутера и выручка по времени. step — секунд между отсчётами. */
export interface Run { seed: number; shift: number; sum: number; step: number; data: Int16Array }

/** Запись в вид, который можно хранить и пересылать. Прореживаем вдвое: на глаз не отличить. */
export function pack(run: Run, thin = run.step < 0.15) {
  let d = run.data;
  if (thin) {
    const n = Math.ceil(d.length / W / 2);
    d = new Int16Array(n * W);
    for (let i = 0; i < n; i++) d.set(run.data.subarray(i * 2 * W, i * 2 * W + W), i * W);
  }
  const u = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return { v: CITY, seed: run.seed, shift: run.shift, sum: run.sum, step: run.step * (thin ? 2 : 1), data: btoa(s) };
}
/** Обратно. Запись могла прийти от другого игрока, поэтому проверяем каждое поле. */
export function unpack(o: Record<string, unknown>): Run | null {
  try {
    const { seed, shift, sum, data } = o, step = Number(o.step);
    if (o.v !== CITY || typeof data !== 'string' || data.length > 260000 || ![seed, shift, sum].every(Number.isFinite) || !(step >= 0.05 && step <= 1)) return null;
    const u = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), n = Math.floor(u.length / 2 / W) * W;
    return n >= W * 2 ? { seed: Number(seed), shift: Number(shift), sum: Number(sum), step, data: new Int16Array(u.buffer, 0, n) } : null;
  } catch {
    return null;
  }
}

/** Призрак рекордной смены: голограмма едет ваш лучший маршрут с теми же заказами и погодой. */
export class Ghost {
  readonly group = new THREE.Group();
  best: Run | null = null;
  private foe: Run | null = null;
  racing = false;
  /** Смена началась с урока или идёт по другим правилам: в рекорд призрака не идёт. */
  skip = false;
  /** Насколько вы впереди призрака, в котокоинах. */
  delta = 0;
  private rider = new Rider('ember', GINGER);
  private rec: number[] = [];
  private t = 0;
  private uK = { value: 0 };
  private seed = 1;
  private shift = 0;

  constructor(private g: Game) {
    const mat = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW); float e = pow(1.0 - abs(dot(normalize(vN), V)), 1.7);
      float s = .62 + .38*sin(vW.y*70.0 - uTime*7.0); c = mix(vec3(.05,.9,1.6), vec3(.7,.35,2.2), e) * (e*2.1 + .10) * s * uK * step(.04, hash11(floor(uTime*13.0)));`, { uK: this.uK });
    mat.depthWrite = true;
    this.rider.group.traverse((o) => {
      if (o instanceof THREE.Mesh) (o.material = mat), (o.renderOrder = 3);
    });
    this.group.add(this.rider.group);
    this.group.visible = false;
    this.best = this.load();
  }

  /** foe — чья запись едет рядом. */
  start(foe: Run | null, seed: number, shift: number) {
    this.foe = foe;
    this.racing = !!foe;
    this.skip = false;
    this.seed = seed;
    this.shift = shift;
    this.rec = [];
    this.t = this.delta = 0;
    this.group.visible = false;
  }
  /** Каждый кадр смены: пишем свой путь и двигаем голограмму. */
  update(dt: number, lean: number) {
    const { car, fallen } = this.g, p = car.pos;
    this.t += dt;
    if (this.rec.length < MAX * W)
      while ((this.rec.length / W) * STEP <= this.t) this.rec.push(p.x, p.y, p.z, wrapAngle(car.heading), fallen ? 1.45 : lean, Math.min(32000, this.g.cash));
    if (!this.racing) return;
    const { data: d, step } = this.foe!, n = d.length / W, f = this.t / step, i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), k = clamp(f - i);
    const at = (c: number, q: number) => d[c * W + q] / SCALE[q];
    this.delta = Math.round(this.g.cash - at(i, 5));
    const g = this.rider.group, jump = Math.hypot(at(i, 0) - at(j, 0), at(i, 2) - at(j, 2)) > 8 ? 0 : k;
    this.group.visible = i < n - 1;
    g.position.set(lerp(at(i, 0), at(j, 0), jump), lerp(at(i, 1), at(j, 1), jump), lerp(at(i, 2), at(j, 2), jump));
    g.rotation.y = at(i, 3) + wrapAngle(at(j, 3) - at(i, 3)) * jump;
    this.rider.tilt.rotation.z = lerp(at(i, 4), at(j, 4), jump);
    // Вплотную к коту голограмма тает, чтобы не закрывать дорогу.
    const far = Math.hypot(g.position.x - p.x, g.position.z - p.z);
    this.uK.value = 0.12 + 0.88 * clamp((far - 1.5) / 5);
    if (this.group.visible) this.g.hud.marks.push({ x: g.position.x, z: g.position.z, c: '#7de8ff', r: 8 });
  }
  /** Смена окончена: лучший заезд становится новым призраком. */
  finish(sum: number) {
    this.group.visible = false;
    if (this.skip || sum <= 0 || sum <= (this.best?.sum ?? 0)) return false;
    this.best = this.record(sum);
    this.store();
    return true;
  }

  /** Только что проеханная смена. */
  record(sum: number): Run {
    this.group.visible = false;
    return { seed: this.seed, shift: this.shift, sum, step: STEP, data: Int16Array.from(this.rec, (v, i) => clamp(Math.round(v * SCALE[i % W]), -32767, 32767)) };
  }

  private store() {
    try {
      localStorage.setItem(KEY, JSON.stringify(pack(this.best!)));
    } catch {
      // Не влезло в хранилище: призрак проживёт до закрытия вкладки.
    }
  }
  private load(): Run | null {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      return o && unpack(o);
    } catch {
      return null;
    }
  }
}
