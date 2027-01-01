import * as THREE from 'three';
import { GRID, HEX, LIMIT, PITCH, PLAZA } from '../config';
import { clamp, cutout, loadImage } from '../core/util';
import { DISTRICTS, zoneOf } from '../world/district';
import type { CityMap } from '../world/map';
import { CARGO } from './cargo';
import { GOLD, LATE, type Orders } from './orders';

export type Mug = 'wink' | 'angry' | 'happy' | 'smirk' | 'worried';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Подсказки называют клавиши, а на телефоне у кнопок свои имена. */
const FINGER = [
  ['Left thumb steers and rides, pull it down to brake', 'Left thumb rides and steers. Pull down to brake'],
  ['Hold E to hack a drone with the cyber eye, or lose them in the alleys', 'Hold Hack to drop a drone, or lose them in alleys'],
  ['Stop and hold Q: a good purr calms anyone. Leave and you get half pay', 'Stop and hold the purr button to calm the client'],
  ['Hold Space in a turn to drift. Drifting charges your Shift boost', 'Hold Drift in a turn: drifting charges boost'],
  ['Their bikes don’t fit in alleys and can’t climb roofs. Get out of sight, or ram them', 'Hide in an alley or on a roof, or ram them'],
  ['Hold E to', 'Hold Hack to'], ['hold E ', 'hold Hack '],
  ['Hold Space', 'Hold Drift'], ['your Shift boost', 'your boost'], ['hold Q:', 'hold the purr button:'],
] as const;

/** Интерфейс поверх сцены: обычные HTML и CSS, карта и портрет — на canvas. */
export class Hud {
  private mugs = {} as Record<Mug, HTMLCanvasElement>;
  private mug: Mug = 'smirk';
  private mugHold = 0;
  private base: HTMLCanvasElement;
  private tags: HTMLDivElement[] = [];
  private last: Record<string, string> = {};
  private v = new THREE.Vector3();
  private prompts = new Map<string, { text: string; key: string }>();
  /** Метки на карте: дроны, соперники, гонки, коты. */
  /** Перекрытая улица. */
  closed: [number, number, number, number] | null = null;
  marks: { x: number; z: number; c: string; r: number; edge?: boolean }[] = [];

  constructor(private map: CityMap) {
    $('boost').innerHTML = '<i></i>'.repeat(16);
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('div');
      $('tags').append(d);
      this.tags.push(d);
    }
    this.base = this.drawBase();
  }
  async load() {
    await Promise.all((['wink', 'angry', 'happy', 'smirk', 'worried'] as Mug[]).map(async (k) => (this.mugs[k] = cutout(await loadImage(`./img/${k}.webp`)))));
  }

  private set(id: string, v: string) {
    if (this.last[id] === v) return;
    this.last[id] = v;
    $(id).textContent = v;
  }
  face(m: Mug, hold = 0) {
    if (hold) this.mugHold = hold;
    else if (this.mugHold > 0) return;
    this.mug = m;
  }
  pop(text: string, size: 'big' | 'mid' | 'small', color: 'orange' | 'cyan' | 'magenta' | 'red') {
    const d = document.createElement('div');
    d.className = `${size} ${color}`;
    d.textContent = text;
    const p = $('pop');
    while (p.children.length > 3) p.firstChild!.remove();
    p.append(d);
    d.addEventListener('animationend', () => d.remove());
  }
  /** Убирает всплывшие слова: начинается что-то важнее. */
  clear() {
    $('pop').replaceChildren();
  }
  addTime(s: number) {
    const e = $('clock-add');
    e.textContent = `+${s} s`;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  /** Прицел кибер-глаза на дроне: кольцо заполняется по ходу взлома. */
  reticle(p: THREE.Vector3 | null, k: number, active: number, cam?: THREE.PerspectiveCamera) {
    const e = $('eye');
    $('pad-hack').hidden = !p;
    if (!p || !cam) return void (e.hidden = true);
    const v = this.v.copy(p).project(cam);
    e.hidden = v.z > 1;
    e.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px)`;
    e.style.setProperty('--k', `${Math.round(k * 360)}deg`);
    e.classList.toggle('act', !!active);
  }
  heat(n: number) {
    if (this.last.heat === String(n)) return;
    this.last.heat = String(n);
    const e = $('pips');
    e.hidden = !n;
    [...e.querySelectorAll('i')].forEach((c, i) => c.classList.toggle('on', i < n));
  }
  /** Охрана KRAKORP: терпение города, погоня, прятки, задержание. */
  wanted(w: { text: string; k: number; mode: 'warn' | 'hunt' | 'hide' | 'bust' } | null) {
    const e = $('wanted');
    e.hidden = !w;
    if (!w) return;
    this.set('wanted-text', w.text);
    if (e.dataset.mode !== w.mode) e.dataset.mode = w.mode;
    $('wanted-bar').style.transform = `scaleX(${clamp(w.k).toFixed(3)})`;
  }
  /** Состояние особого груза в накладной. */
  cargo(c: { label: string; color: string; v: number } | null) {
    const e = $('cargo');
    e.hidden = !c;
    if (!c) return;
    this.set('cargo-name', c.label);
    this.set('cargo-v', `${Math.round(c.v * 100)}%`);
    e.style.setProperty('--c', c.color);
    e.classList.toggle('bad', c.v < 0.35);
    $('cargo-bar').style.transform = `scaleX(${c.v.toFixed(3)})`;
  }
  /** Подсказка действия на клавишу F. Каждый модуль ставит свою. */
  prompt(id: string, text: string, key = 'F') {
    if (text) this.prompts.set(id, { text, key });
    else if (!this.prompts.delete(id)) return;
    const t = [...this.prompts.values()].pop();
    $('ask').hidden = !t;
    this.set('ask-text', t?.text ?? '');
    this.set('ask-key', t?.key ?? '');
  }
  /** Заполнение подсказки, пока держат клавишу. Видно только у той, что сейчас на экране. */
  charge(id: string, k: number) {
    if ([...this.prompts.keys()].pop() === id) $('ask').style.setProperty('--k', `${Math.round(k * 100)}%`);
  }
  /** Заряд ночного зрения. */
  vision(k: number, on: boolean) {
    $('eye-bar').style.transform = `scaleX(${k.toFixed(3)})`;
    $('vision').classList.toggle('act', on);
    $('vision').classList.toggle('low', !on && k < 0.2);
  }
  /** Счёт против призрака. */
  versus(d: number | null) {
    $('vs').hidden = d === null;
    if (d === null) return;
    $('vs').classList.toggle('bad', d < 0);
    this.set('vs', `Ghost ${d < 0 ? '−' : '+'}${Math.abs(d).toLocaleString('en-US')} zł`);
  }
  race(r: { place: number; of: number; gate: number; gates: number; time: number; color: string } | null) {
    $('race').hidden = !r;
    $('bill').hidden = !!r;
    if (!r) return;
    $('race').style.setProperty('--a', r.color);
    this.set('race-place', String(r.place));
    this.set('race-of', `/${r.of}`);
    this.set('race-gate', `Gate ${Math.min(r.gate + 1, r.gates)} of ${r.gates}`);
    this.set('race-time', `${r.time.toFixed(1)} s`);
  }
  /** Испытание района: счёт, время и ближайшая медаль. */
  trial(t: { name: string; score: string; time: string; goal: string; k: number; color: string } | null) {
    $('trial').hidden = !t;
    $('bill').hidden = !!t;
    if (!t) return;
    $('trial').style.setProperty('--a', t.color);
    this.set('trial-name', t.name);
    this.set('trial-score', t.score);
    this.set('trial-time', t.time);
    this.set('trial-goal', t.goal);
    $('trial-bar').style.transform = `scaleX(${clamp(t.k).toFixed(3)})`;
  }
  /** Погоня с боссом: щиты, жизни кота и что делать. Стоит на месте накладной. */
  boss(b: { shields: number; lives: number; max: number; task: string; hot: boolean } | null) {
    $('boss').hidden = !b;
    $('bill').hidden = !!b;
    if (!b) return;
    $('boss').classList.toggle('hot', b.hot);
    this.set('boss-task', b.task);
    const k = `${b.shields}|${b.lives}|${b.max}`;
    if (this.last.boss === k) return;
    this.last.boss = k;
    $('boss-shields').innerHTML = [0, 1, 2].map((i) => `<i class="${i < b.shields ? 'on' : ''}"></i>`).join('');
    $('boss-lives').innerHTML = Array.from({ length: b.max }, (_, i) => `<i class="${i < b.lives ? 'on' : ''}"></i>`).join('');
    $('boss-lives').setAttribute('aria-label', `${b.lives} of ${b.max} lives`);
  }
  /** Идёт урок: обычные советы молчат. */
  quiet = false;
  hint(t: string) {
    if (this.quiet) t = '';
    if (document.body.classList.contains('touch')) for (const [a, b] of FINGER) t = t.replace(a, b);
    this.set('hint', t);
    // Успели прочитать — и убираем: совет не должен закрывать дорогу.
    this.hintT = 2.4 + t.length * 0.055;
    $('hint').classList.toggle('gone', !t);
  }
  private hintT = 0;

  update(dt: number, t: number, s: { clock: number; cash: number; speed: number; boost: number; boosting: boolean; pos: THREE.Vector3; heading: number; cam: THREE.PerspectiveCamera; cars: { x: number; z: number }[] }, o: Orders) {
    this.mugHold -= dt;
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) $('hint').classList.add('gone');
    this.set('clock', String(Math.max(0, Math.ceil(s.clock))));
    $('clock').parentElement!.classList.toggle('low', s.clock < 10);
    this.set('cash', Math.round(s.cash).toLocaleString('en-US'));
    this.set('combo', o.combo > 1 ? `Streak ${o.combo} · ×${(1 + Math.min(o.combo - 1, 8) * 0.15).toFixed(2)}` : '');
    this.set('speed', String(Math.round(s.speed * 3.6)));
    const seg = $('boost'), n = Math.ceil(s.boost * 16 - 0.01);
    if (this.last.seg !== String(n)) {
      this.last.seg = String(n);
      [...seg.children].forEach((c, i) => c.classList.toggle('on', i < n));
    }
    seg.classList.toggle('hot', s.boosting);

    const c = o.current, bill = $('bill');
    bill.classList.toggle('drop', !!c);
    const near = c ?? o.offers.find((q) => q.stop === o.target(s.pos)) ?? o.offers[0];
    bill.classList.toggle('late', !!c && o.late);
    this.set('bill-cap', c ? (o.late ? 'Late! The client is furious' : 'Deliver to') : 'Nearest pickup');
    this.set('bill-to', c ? c.client : near.stop.name);
    this.set('bill-item', c ? `Inside: ${c.item}${o.intact < 0.995 ? `. ${Math.round(o.intact * 100)}% intact` : ''}` : `Pick up: ${near.item}${CARGO[near.cargo].label ? `. ${CARGO[near.cargo].label}` : ''}`);
    const k = c ? clamp(o.left / (o.late ? LATE * o.wait : c.time * o.slack)) : 1;
    $('bill-bar').style.transform = `scaleX(${k.toFixed(3)})`;
    this.set('bill-time', c ? (o.calm ? 'No rush' : `${Math.max(0, o.left).toFixed(1)} s`) : `${Math.round(near.dist)} m trip`);
    this.set('bill-pay', o.late ? `${near.pay} zł, no tips` : `${near.pay} zł + tips`);

    this.drawMug(t);
    this.drawMap(s, o);
    this.drawTags(s, o);
  }

  private drawMug(t: number) {
    const g = $<HTMLCanvasElement>('mug').getContext('2d')!, S = 176, img = this.mugs[this.mug];
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, '#3b0d44');
    gr.addColorStop(1, '#06364a');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    if (img) {
      const [x, y, w] = this.mug === 'wink' ? [0, 10, 512] : [104, -8, 300];
      g.drawImage(img, x, y, w, w, 2, 6 + Math.sin(t * 2.2) * 2, S - 4, S - 4);
    }
    g.fillStyle = 'rgba(0,0,0,.2)';
    for (let y = (t * 22) % 5; y < S; y += 5) g.fillRect(0, y, S, 1.6);
  }

  private drawBase() {
    const R = LIMIT + 40, c = document.createElement('canvas');
    c.width = c.height = R * 2;
    const g = c.getContext('2d')!;
    g.translate(R, R);
    g.fillStyle = '#0a0d14';
    g.fillRect(-R, -R, R * 2, R * 2);
    g.fillStyle = '#0a3547';
    g.fillRect(-R, LIMIT + 16, R * 2, 60);
    g.strokeStyle = '#5b6577';
    g.lineWidth = 17;
    for (let i = -GRID; i <= GRID; i++) {
      g.beginPath();
      g.moveTo(i * PITCH, -LIMIT - 8);
      g.lineTo(i * PITCH, LIMIT + 8);
      g.moveTo(-LIMIT - 8, i * PITCH);
      g.lineTo(LIMIT + 8, i * PITCH);
      g.stroke();
    }
    g.fillStyle = '#4a3a2e';
    g.fillRect(-PLAZA, -PLAZA, PLAZA * 2, PLAZA * 2);
    for (const [k, d] of this.map.alleys) {
      const [i, j] = k.split(',').map(Number), x = (i + 0.5) * PITCH, z = (j + 0.5) * PITCH;
      g.strokeStyle = '#2f6b7a';
      g.lineWidth = 5;
      g.beginPath();
      if (d !== 'z') g.moveTo(x - 32, z), g.lineTo(x + 32, z);
      if (d !== 'x') g.moveTo(x, z - 32), g.lineTo(x, z + 32);
      g.stroke();
    }
    for (const b of this.map.boxes) {
      if (Math.max(Math.abs(b.x0), Math.abs(b.z0)) > LIMIT + 14 || b.h < 1) continue;
      g.fillStyle = b.deck ? '#5a3a1c' : DISTRICTS[zoneOf((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)].map;
      g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    }
    for (const m of this.map.mounds)
      for (const k of [1, 0.66, 0.33]) {
        g.fillStyle = k > 0.9 ? '#0d4a44' : k > 0.5 ? '#147066' : '#1f9d8c';
        g.beginPath();
        g.arc(m.x, m.z, m.r * k, 0, 7);
        g.fill();
      }
    g.strokeStyle = '#ff8a2a';
    for (const r of this.map.ramps) {
      g.lineWidth = r.w * 0.7;
      g.beginPath();
      g.moveTo(r.x, r.z);
      g.lineTo(r.x + Math.sin(r.yaw) * r.len, r.z + Math.cos(r.yaw) * r.len);
      g.stroke();
    }
    return c;
  }
  private drawMap(s: { pos: THREE.Vector3; heading: number; cars: { x: number; z: number }[]; speed: number }, o: Orders) {
    const g = $<HTMLCanvasElement>('map').getContext('2d')!, S = 440, z = 1.75 - clamp(s.speed / 47) * 0.35, R = LIMIT + 40;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0a0d14';
    g.fillRect(0, 0, S, S);
    // Вперёд — вверх. На карте x вправо, z вниз, поэтому поворот на heading - π.
    g.translate(S / 2, S * 0.62);
    g.scale(z, z);
    g.rotate(s.heading - Math.PI);
    g.translate(-s.pos.x, -s.pos.z);
    g.globalAlpha = 0.95;
    g.drawImage(this.base, -R, -R);
    g.globalAlpha = 1;
    g.strokeStyle = o.trail;
    g.lineWidth = o.cut ? 8 : 6;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(s.pos.x, s.pos.z);
    for (const [x, y] of o.route) g.lineTo(x, y);
    g.stroke();
    if (this.closed) {
      const [x0, z0, x1, z1] = this.closed;
      g.strokeStyle = '#ff3a24';
      g.lineWidth = 9;
      g.setLineDash([9, 6]);
      g.beginPath();
      g.moveTo(x0, z0);
      g.lineTo(x1, z1);
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = '#ffffff66';
    for (const c of s.cars) if (Math.abs(c.x - s.pos.x) + Math.abs(c.z - s.pos.z) < 240) g.fillRect(c.x - 2, c.z - 2, 4, 4);
    const m = g.getTransform();
    const list = o.guide ? (o.guide.name ? [o.guide] : []) : o.current ? [o.current.dest] : o.offers.map((q) => q.stop);
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const q of this.marks) {
      let x = m.a * q.x + m.c * q.z + m.e, y = m.b * q.x + m.d * q.z + m.f;
      if (q.edge) (x = clamp(x, 18, S - 18)), (y = clamp(y, 18, S - 18));
      g.fillStyle = q.c;
      g.beginPath();
      g.arc(x, y, q.r, 0, 7);
      g.fill();
    }
    for (const q of list) {
      const x = clamp(m.a * q.x + m.c * q.z + m.e, 22, S - 22), y = clamp(m.b * q.x + m.d * q.z + m.f, 22, S - 22);
      g.fillStyle = o.accent;
      g.beginPath();
      g.moveTo(x, y - 15);
      g.lineTo(x + 15, y);
      g.lineTo(x, y + 15);
      g.lineTo(x - 15, y);
      g.fill();
    }
    // Название района: всегда на карте, дорогу не закрывает.
    const zone = DISTRICTS[zoneOf(s.pos.x, s.pos.z)];
    g.fillStyle = 'rgba(10, 13, 20, 0.86)';
    g.fillRect(0, S - 66, S, 66);
    g.fillStyle = zone.color;
    g.font = '800 46px "Tektur Variable", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(zone.name, S / 2, S - 32, S - 60);
    // Игрок — оранжевая кошачья голова.
    g.translate(S / 2, S * 0.62);
    g.fillStyle = HEX.ember;
    g.strokeStyle = '#0b0e13';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-15, 11);
    g.lineTo(-14, -18);
    g.lineTo(-5, -9);
    g.lineTo(5, -9);
    g.lineTo(14, -18);
    g.lineTo(15, 11);
    g.quadraticCurveTo(0, 21, -15, 11);
    g.stroke();
    g.fill();
  }

  private drawTags(s: { pos: THREE.Vector3; cam: THREE.PerspectiveCamera }, o: Orders) {
    const goal = o.target(s.pos);
    const list = o.guide ? (o.guide.name ? [{ s: o.guide, n: o.guide.name }] : []) : o.current ? [{ s: o.current.dest, n: o.current.dest.y ? 'Client on the roof' : 'Client' }] : o.offers.map((q) => ({ s: q.stop, n: `${q.story !== undefined ? `★ ${q.client} · ` : ''}${q.pay} zł${CARGO[q.cargo].label ? ` · ${CARGO[q.cargo].label}` : ''}` }));
    const slim = innerWidth < 520, low = innerHeight < 520 || slim, tiny = innerHeight < 340 && !slim, high = low ? 22 : 31, put: [number, number, number][] = [];
    // Первой ставим метку цели, остальные уступают ей место.
    const order = this.tags.map((_, i) => i).sort((a, b) => Number(list[b]?.s === goal) - Number(list[a]?.s === goal) || a - b);
    for (const i of order) {
      const el = this.tags[i], q = list[i];
      el.hidden = !q;
      if (!q) continue;
      const v = this.v.set(q.s.x, 7 + (q.s.y ?? 0), q.s.z).applyMatrix4(s.cam.matrixWorldInverse), behind = v.z > 0;
      const main = q.s === goal;
      v.applyMatrix4(s.cam.projectionMatrix);
      let x = behind ? -v.x : v.x, y = behind ? -1 : v.y;
      if (behind) x = Math.sign(x) || 1;
      // За кадром подсказываем направление только к текущей цели.
      if (!main && (low || behind || Math.abs(v.x) > 0.96)) {
        el.hidden = true;
        continue;
      }
      // Не заезжаем на приборы: на низком экране телефона они стоят теснее.
      const px = clamp((x * 0.5 + 0.5) * innerWidth, slim ? 78 : tiny ? 150 : low ? 210 : 270, innerWidth - (slim ? 78 : tiny ? 250 : low ? 330 : 310)), y0 = tiny ? innerHeight * 0.43 : slim ? Math.max(326, innerHeight * 0.4) : low ? 124 : 150, top = clamp((0.5 - y * 0.5) * innerHeight, y0, Math.max(y0, innerHeight - (slim ? 340 : tiny ? 130 : low ? 170 : 270)));
      const txt = `${q.n}|${Math.round(Math.hypot(q.s.x - s.pos.x, q.s.z - s.pos.z))} m`, half = txt.length * (low ? 3.9 : 4.6) + 8;
      let py = top;
      for (let n = 0; n < 3; n++) for (const [ax, ay, ah] of put) if (Math.abs(ax - px) < half + ah && Math.abs(ay - py) < high) py = ay + high;
      put.push([px, py, half]);
      el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`;
      el.style.setProperty('--t', !o.guide && (o.current ?? o.offers[i])?.story !== undefined ? GOLD : o.accent);
      if (el.dataset.t !== txt) {
        el.dataset.t = txt;
        const [a, b] = txt.split('|');
        el.textContent = a;
        const sm = document.createElement('small');
        sm.textContent = b;
        el.append(sm);
      }
    }
  }
}
