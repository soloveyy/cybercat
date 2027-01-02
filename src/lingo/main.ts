import * as THREE from 'three';
import './lingo.css';
import { PITCH } from '../config';
import { clamp, damp, rng, wrapAngle } from '../core/util';
import type { Take } from '../core/voice';
import { speech } from '../extra/lang';
import { GATE, Rail, type Spot, type Turn, turned } from '../extra/rail';
import { openCity } from '../extra/scene';
import { pageSound } from '../extra/sound';
import { drawPortrait } from '../game/portraits';
import { Boards, unname } from './boards';
import { type Ask, LESSONS, type Option, type Order, type Phrase, type Step, type Voice, clock, lesson, voiceOf } from './phrases';
import { OOPS, TITLES, WORDS, YES } from './words';
import { lockZoom } from '../core/zoom';

lockZoom();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'cybercat.polski', CRUISE = 13, STOPLINE = 0.6;
interface Save { stars: Record<string, number>; /** Фраза и сколько раз понята без ошибок. */ known: Record<string, number> }
const load = (): Save => {
  try {
    const q = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { stars: q.stars ?? {}, known: q.known ?? {} };
  } catch {
    return { stars: {}, known: {} };
  }
};
const save = load(), store = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Хранилище закрыто: звёзды до закрытия вкладки.
  }
};

const L = speech(WORDS), town = await openCity(70), { rig, tilt, cat, camera, pipe, fx } = town, sound = pageSound($('mute'), 'kazimierz'), boards = new Boards(), r = rng((Date.now() & 0xfffff) + 1);
town.scene.add(boards.group);
unname(town.city.signs.group);
town.front = -1;

type Street = [number, number, number, number];
type Phase = 'menu' | 'ride' | 'oops' | 'ask' | 'leave' | 'sum';
let phase: Phase = 'menu', num = 1, orders: Order[] = [], at = 0, stepAt = 0, nodes = 0, marks: (boolean | null)[] = [], misses = 0, slips = 0, book = new Map<string, { p: Phrase; miss: boolean; voice: Voice }>();
let rail: Rail, s = 12, speed = 0, steer = 0, t = 0, timer = 0, chosen: Turn | null = null, wrong = false, target = Infinity, orbit = 0, talk = 0, after: (() => void) | null = null, plan: Street[] = [], saying: Phrase = YES[0], looking = 0;
const spot: Spot = { x: 0, z: 0, yaw: 0 }, eye: Spot = { x: 0, z: 0, yaw: 0 }, cam = new THREE.Vector3();
let camYaw = 0;
const means = (p: Phrase) => (L.lang === 'pl' ? p.plain ?? '' : p[L.lang]);
const order = () => orders[at], step = (): Step | undefined => order()?.steps[stepAt];

// --- Дорога
/** Улицы верного пути: заказ начинаем там, где на каждом перекрёстке можно ехать в любую сторону. */
function route(o: Order, i: number, j: number, d: [number, number]): Street[] | null {
  const out: Street[] = [[i, j, ...d]], m = town.city.map;
  let n: [number, number] = [i + d[0], j + d[1]], dir = d;
  if (!m.hasNode(i, j) || !m.hasNode(...n)) return null;
  for (const q of o.steps) for (let k = 1; k <= q.at; k++) {
    for (const a of [-1, 0, 1] as Turn[]) {
      const e = turned(dir, a);
      if (!m.hasNode(n[0] + e[0], n[1] + e[1])) return null;
    }
    dir = turned(dir, k === q.at ? q.turn : 0);
    out.push([...n, ...dir]);
    n = [n[0] + dir[0], n[1] + dir[1]];
  }
  return out;
}
const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function start() {
  const o = order();
  let way: Street[] | null = null;
  for (let k = 0; k < 4000 && !way; k++) way = route(o, Math.floor(r() * 9) - 4, Math.floor(r() * 9) - 4, DIRS[Math.floor(r() * 4)]);
  // Длинный маршрут может не влезть в город: тогда разбиваем заказ на части.
  if (!way) {
    o.steps.length = Math.max(1, o.steps.length - 1);
    return start();
  }
  plan = way;
  speaker = voiceOf(o.who);
  ready(speaker, [...o.steps, ...(o.ask ? [o.ask] : []), ...OOPS, ...YES]);
  stepAt = nodes = 0;
  boards.clear(true);
  orbit = 0;
  drop(way[0], 9);
  tell(0);
}
/** Поставить кота на улицу. */
function drop([i, j, dx, dz]: Street, from: number) {
  rail = new Rail(town.city.map, i, j, [dx, dz]);
  s = from;
  rail.at(s, spot);
  camYaw = spot.yaw;
  town.place(spot.x, spot.z, spot.yaw);
  guard();
  cam.set(0, 0, 0);
  chosen = null;
  wrong = false;
  target = Infinity;
  speed = CRUISE * 0.7;
  cat.setMood('smirk');
}
function guard() {
  const [i, j] = rail.node;
  town.escort(rail, ([-1, 0, 1] as Turn[]).filter((a) => rail.open(a)).map((a) => [i, j, ...turned(rail.dir, a)]));
}
/** На какой улице верного пути начинается указание. */
const first = () => order().steps.slice(0, stepAt).reduce((n, q) => n + q.at, 0);

// --- Разговор
/** Кто сейчас говорит и его запись: рот двигается, пока она звучит. */
let speaker: Voice = 'f', take: Take | null = null;
const aloud = (p: Phrase, v = speaker) => (take = sound.voice.say(`lesson-${v}`, p.pl, 2.5, 1.5));
const ready = (v: Voice, list: Phrase[]) => sound.voice.prepare(`lesson-${v}`, list.map((p) => p.pl));
function say(p: Phrase, tone: '' | 'ok' | 'no' = '', show = false) {
  saying = p;
  const c = $('call');
  c.className = tone;
  void c.offsetWidth;
  c.classList.add('pop');
  $('say').textContent = p.pl;
  $('mean').textContent = show ? means(p) : '';
  talk = 0.5 + p.pl.length * 0.045;
  aloud(p);
}
/** Повторить последнюю фразу, сколько угодно раз и без потери звезды. */
$('hear').onclick = () => ($('hear').blur(), (talk = 0.5 + saying.pl.length * 0.045), aloud(saying));
function tell(back: number) {
  const q = step()!;
  phase = 'ride';
  nodes = back;
  // Самые первые слова показываем сразу с переводом.
  const fresh = num === 1 && at === 0 && !order().extra;
  say(q, '', fresh);
  hint(!fresh);
  note(q, false);
  const from = first();
  boards.clear();
  for (const b of q.signs ?? []) if (b.street >= back && plan[from + b.street]) boards.place(plan[from + b.street], b.place, b.street % 2 ? -1 : 1);
  $('options').hidden = true;
  $('turns').hidden = false;
  choice(null);
}
const hint = (on: boolean) => (($('help') as HTMLButtonElement).disabled = !on);
function note(p: Phrase, miss: boolean) {
  const q = book.get(p.pl);
  if (q) q.miss ||= miss;
  else book.set(p.pl, { p, miss, voice: speaker });
}
$('help').onclick = () => {
  $('help').blur();
  $('mean').textContent = means(saying) || saying.en;
  hint(false);
  slips++;
  sound.play('blip');
};

// --- Повороты
const buttons = [...document.querySelectorAll<HTMLButtonElement>('#turns button')];
function choice(v: Turn | null) {
  chosen = v;
  for (const b of buttons) b.classList.toggle('on', v !== null && Number(b.dataset.turn) === v), (b.disabled = v !== null);
}
function go(v: Turn) {
  if (phase !== 'ride' || chosen !== null || !step() || !rail.open(v)) return;
  const q = step()!, right = nodes + 1 === q.at ? q.turn : 0;
  wrong = v !== right;
  rail.push(v);
  guard();
  choice(v);
  sound.play('ui');
  if (!wrong && nodes + 1 === q.at) {
    $('call').classList.add('ok');
    $('mean').textContent = means(q);
    hint(false);
    sound.play('gate');
  }
}
buttons.forEach((b) => (b.onclick = () => (go(Number(b.dataset.turn) as Turn), b.blur())));
/** Проехали перекрёсток. */
function crossed() {
  const q = step()!;
  if (wrong) return oops();
  nodes++;
  choice(null);
  if (nodes < q.at) return;
  stepAt++;
  nodes = 0;
  if (step()) return tell(0);
  arrive();
}
function fault(p: Phrase) {
  misses++;
  marks[at] = false;
  note(p, true);
  cat.setMood('shock');
  sound.play('fail');
}
function oops() {
  const q = step()!, back = nodes;
  phase = 'oops';
  fault(q);
  say(OOPS[Math.floor(r() * OOPS.length)], 'no', true);
  hint(false);
  later(1.9, () => cut(() => {
    drop(plan[first() + back], 20);
    tell(back);
    // После ошибки перевод виден сразу.
    $('mean').textContent = means(q) || q.en;
    hint(false);
  }));
}
function later(sec: number, f: () => void) {
  timer = sec;
  after = f;
}
/** Склейка через чёрный кадр. */
function cut(f: () => void) {
  $('cut').classList.add('on');
  later(0.2, () => (f(), $('cut').classList.remove('on')));
}

// --- У двери
/** Сколько проехать по последней улице: m метров от перекрёстка. */
const along = (m: number) => rail.len - PITCH + GATE + m;
function arrive() {
  const a = order().ask;
  boards.clear();
  $('turns').hidden = true;
  if (!a) {
    target = along(34);
    return finish();
  }
  phase = 'ask';
  say(a);
  hint(true);
  note(a, false);
  const st = plan[plan.length - 1];
  target = along(29);
  // Дома стоят вдоль улицы: номера по порядку вариантов или по три с каждой стороны.
  a.options.forEach((o, i) => o.kind === 'number' && boards.house(st, 34 + i * 9, i % 2 ? 1 : -1, o.n));
  if (a.options[0].kind === 'house') for (let n = 0; n < 3; n++) for (const e of [-1, 1]) boards.house(st, 34 + n * 11, e, null);
  const box = $('options');
  box.replaceChildren(...a.options.map((o, i) => {
    const b = document.createElement('button');
    b.append(...face(o));
    if (o.kind === 'house') b.setAttribute('aria-label', L.t.house(o.side < 0 ? L.t.left : L.t.right, o.nth + 1));
    b.onclick = () => (b.blur(), answer(i));
    return b;
  }));
  box.hidden = false;
}
function face(o: Option): Node[] {
  if (o.kind === 'text') return [document.createTextNode(L.lang === 'pl' ? o.text.pl : o.text[L.lang])];
  if (o.kind !== 'house') {
    const b = document.createElement('b');
    b.textContent = o.kind === 'number' ? String(o.n) : clock(o.h, o.m);
    return [b];
  }
  // Улица сверху: кот внизу, по три дома с каждой стороны.
  const tpl = document.createElement('template'), homes = [0, 1, 2].flatMap((n) => [-1, 1].map((e) => `<rect x="${e < 0 ? 8 : 66}" y="${50 - n * 21}" width="22" height="16" fill="${e === o.side && n === o.nth ? '#ff9347' : 'rgba(255,233,214,.2)'}"/>`)).join('');
  tpl.innerHTML = `<svg viewBox="0 0 96 84" aria-hidden="true">${homes}<path d="M48 66V12M41 20l7-8 7 8" fill="none" stroke="#ffe9d6" stroke-width="3" stroke-dasharray="5 4"/><path d="M40 82v-9l-2-8 6 4h8l6-4-2 8v9z" fill="#ff9347"/></svg>`;
  return [tpl.content.firstElementChild!];
}
function answer(i: number) {
  const a = order().ask as Ask;
  if (phase !== 'ask') return;
  const box = [...$('options').children] as HTMLButtonElement[], good = i === a.right, o = a.options[a.right];
  box.forEach((b, k) => ((b.disabled = true), b.classList.toggle('yes', k === a.right), b.classList.toggle('nope', k === i && !good)));
  phase = 'leave';
  $('call').classList.remove('pop');
  $('call').classList.add(good ? 'ok' : 'no');
  $('mean').textContent = means(a) || a.en;
  hint(false);
  if (!good) fault(a);
  else sound.play('gate');
  // Кот подъезжает к нужному дому.
  if (o.kind === 'number') target = along(33 + a.right * 9);
  if (o.kind === 'house') target = along(33 + o.nth * 11);
  later(good ? 1.7 : 3.4, finish);
}
function finish() {
  phase = 'leave';
  $('options').hidden = true;
  const ok = marks[at] !== false;
  marks[at] = ok;
  if (ok) {
    cat.setMood('happy');
    sound.play('deliver');
    say(YES[Math.floor(r() * YES.length)], 'ok', true);
    fx.burst(40, rig.position.x, 1.4, rig.position.z, 5, [2.6, 1.2, 0.2], 0.07);
  } else say(OOPS[2], '', true);
  hint(false);
  // Ошибся — такой же заказ вернётся в конце, но не больше двух раз за урок.
  if (!ok && orders.filter((o) => o.extra).length < 2 && !order().extra) {
    orders.push({ ...order(), extra: true });
    marks.push(null);
  }
  dots();
  later(1.9, () => cut(() => {
    at++;
    dots();
    if (order()) start();
    else result();
  }));
}
function dots() {
  $('dots').replaceChildren(...orders.map((_, i) => {
    const e = document.createElement('i');
    e.className = i === at ? 'now' : marks[i] === true ? 'ok' : marks[i] === false ? 'no' : '';
    return e;
  }));
}

// --- Урок от начала до конца
function begin(n: number) {
  sound.start();
  num = n;
  orders = lesson(n, r);
  marks = orders.map(() => null);
  at = misses = slips = 0;
  book = new Map();
  $('menu').hidden = $('sum').hidden = true;
  $('ride').hidden = false;
  $('turns').hidden = false;
  dots();
  cut(start);
}
function result() {
  phase = 'sum';
  const stars = misses === 0 && slips < 2 ? 3 : misses + slips * 0.5 <= 2.5 ? 2 : 1;
  save.stars[num] = Math.max(save.stars[num] ?? 0, stars);
  for (const [k, q] of book) if (!q.miss) save.known[k] = (save.known[k] ?? 0) + 1;
  store();
  $('ride').hidden = true;
  $('sum').hidden = false;
  $('next').hidden = num >= LESSONS;
  sound.play('deliver');
  cat.setMood('happy');
  boards.clear();
  target = Infinity;
  home();
  sheet(stars);
}
let won = 0;
function sheet(stars: number) {
  won = stars;
  $('title').textContent = TITLES[num - 1];
  const box = $('stars'), b = document.createElement('b');
  b.textContent = '★'.repeat(stars);
  box.replaceChildren(b, '★'.repeat(3 - stars));
  box.setAttribute('aria-label', L.t.stars(stars));
  $('miss').textContent = misses ? L.t.skipped(misses) : '';
  $('book').replaceChildren(...[...book.values()].map(({ p, miss, voice }) => {
    const li = document.createElement('li'), a = document.createElement('button'), c = document.createElement('span');
    a.lang = 'pl';
    a.textContent = p.pl;
    a.onclick = () => aloud(p, voice);
    c.textContent = means(p) || p.en;
    li.className = miss ? 'miss' : '';
    li.append(a, c);
    return li;
  }));
  $('book').scrollTop = 0;
}
function menu() {
  sound.voice.stop();
  phase = 'menu';
  after = null;
  $('cut').classList.remove('on');
  $('menu').hidden = false;
  $('ride').hidden = $('sum').hidden = true;
  boards.clear();
  home();
  list();
}
function list() {
  const now = Array.from({ length: LESSONS }, (_, i) => i + 1).find((n) => !save.stars[n]) ?? LESSONS;
  $('lessons').replaceChildren(...TITLES.map((title, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), a = document.createElement('span'), st = document.createElement('i'), sub = document.createElement('small'), k = save.stars[i + 1] ?? 0;
    n.textContent = String(i + 1);
    a.lang = 'pl';
    a.textContent = title;
    st.textContent = '★'.repeat(k);
    if (k) st.setAttribute('aria-label', L.t.stars(k));
    sub.textContent = L.lang === 'pl' ? '' : L.t.lessons[i];
    sub.hidden = L.lang === 'pl';
    b.className = i + 1 === now ? 'now' : '';
    b.append(n, a, st, sub);
    b.onclick = () => begin(i + 1);
    li.append(b);
    return li;
  }));
  const k = Object.keys(save.known).length;
  $('known').textContent = k ? L.t.known(k) : '';
}
/** За меню кот просто катается. */
function home() {
  drop([-2, 2, 1, 0], 20);
  rail.push(0);
  guard();
}
$('quit').onclick = () => ($('quit').blur(), menu());
$('back').onclick = menu;
$('again').onclick = () => begin(num);
$('next').onclick = () => begin(num + 1);
L.onChange(() => {
  list();
  if (phase === 'sum') sheet(won);
});
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const k = ({ ArrowLeft: -1, KeyA: -1, ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1 } as Record<string, Turn>)[e.code];
  if (phase === 'ride' && k !== undefined) go(k), e.preventDefault();
  if (phase === 'ask' && /^(Digit|Numpad)[1-4]$/.test(e.code)) ($('options').children[Number(e.code.slice(-1)) - 1] as HTMLElement | undefined)?.click();
  if (e.code === 'KeyR' && !$('ride').hidden) $('hear').click();
  if (e.code === 'KeyH' && !($('help') as HTMLButtonElement).disabled && !$('ride').hidden) $('help').click();
  if (e.code === 'Escape' && !$('ride').hidden) menu();
});

// --- Кадр
function frame(raw: number) {
  const dt = Math.min(raw, 1 / 20);
  t += dt;
  const idle = phase === 'menu' || phase === 'sum';
  if (idle) while (rail.len < s + 60) rail.push(rail.open(1) && r() < 0.4 ? 1 : rail.open(0) ? 0 : rail.open(-1) ? -1 : 1), guard();
  // Не выбрал поворот — кот ждёт у стоп-линии: спешить на уроке некуда.
  const end = Math.min(target, rail.len - STOPLINE), room = end - s, want = Math.min(idle ? 9 : CRUISE, Math.sqrt(Math.max(0, room) * 2 * 7));
  speed = want < speed ? Math.max(want, speed - 22 * dt) : damp(speed, want, 1.6, dt);
  const was = s;
  s = Math.min(end, s + speed * dt);
  rail.at(s, spot);
  rig.position.set(spot.x, 0, spot.z);
  rig.rotation.y = spot.yaw;
  steer = damp(steer, rail.bend(s + 1.5), 5, dt);
  tilt.rotation.z = steer * 0.3 * clamp(speed / 9);
  const c = rail.crosses[rail.crosses.length - 1];
  if (phase === 'ride' && chosen !== null && c && (wrong ? was <= c.from + 9 && s > c.from + 9 : was <= c.to && s > c.to)) crossed();
  if (phase === 'ride') $('turns').classList.toggle('beg', chosen === null && speed < 2), ($('which').textContent = chosen === null && speed < 2 ? L.t.waiting : '');
  else $('which').textContent = '';
  if (timer > 0 && (timer -= dt) <= 0) {
    const f = after;
    after = null;
    f?.();
  }
  boards.update(dt);
  const o = order()?.ask?.options[0].kind, close = phase === 'ask' || phase === 'leave' ? (o === 'text' || o === 'time' || phase === 'leave' ? 1 : 0) : 0;
  orbit = damp(orbit, close, 2.2, dt);
  looking = damp(looking, close ? 0.25 : 0, 3, dt);
  town.live(dt, { speed, steer, boost: 0, look: looking, brake: want < speed - 0.5 });
  aim(dt, idle);
  talk = take?.state === 'on' ? 0.15 : take?.state === 'end' ? 0 : talk - dt;
  if (!$('ride').hidden) drawPortrait($<HTMLCanvasElement>('face'), order()?.who ?? 'halina', t, talk > 0 ? 0.5 + 0.5 * Math.sin(t * 21) : 0);
  sound.update({ speed: speed * 1.3, throttle: speed > 2 ? 0.4 : 0, boost: false, slip: 0, drift: false, active: !idle });
  pipe.render(raw);
  pipe.adapt(raw);
}
/** Камера сзади, а на разговоре объезжает кота и смотрит в лицо. */
function aim(dt: number, idle: boolean) {
  const tallScreen = camera.aspect < 0.9, fov = tallScreen ? 62 : 52;
  camYaw += wrapAngle(spot.yaw - camYaw) * (1 - Math.exp(-4.5 * dt));
  const a = camYaw + (idle ? 2.5 + Math.sin(t * 0.13) * 0.25 : orbit * 2.55), D = idle ? 4.6 : 5.6 - orbit * 1.5, h = idle ? 1.5 : 2.75 - orbit * 1.35;
  const px = spot.x - Math.sin(a) * D, pz = spot.z - Math.cos(a) * D;
  if (cam.lengthSq() === 0) cam.set(px, h, pz);
  else cam.set(damp(cam.x, px, 14, dt), damp(cam.y, h, 6, dt), damp(cam.z, pz, 14, dt));
  camera.position.copy(cam);
  const f = (1 - orbit) * (idle ? 0 : 7), rx = Math.cos(a), rz = -Math.sin(a), off = idle && !tallScreen ? 1.3 : 0;
  camera.lookAt(spot.x + Math.sin(camYaw) * f + rx * off, (idle ? (tallScreen ? 0.1 : 0.95) : tallScreen ? 0.75 + orbit * 0.5 : 1.25 - orbit * 0.3), spot.z + Math.cos(camYaw) * f + rz * off);
  if (camera.fov !== fov) (camera.fov = fov), camera.updateProjectionMatrix();
}

menu();
if (import.meta.env.DEV) Object.assign(window, { lingo: { route, begin, go, answer, town, get phase() { return phase; }, get order() { return order(); }, get step() { return step(); }, get nodes() { return nodes; }, get chosen() { return chosen; }, get s() { return s; }, get rail() { return rail; }, get misses() { return misses; }, get at() { return at; }, get orders() { return orders; }, lesson, r, save, sound } });
let last = performance.now();
const loop = (now: number) => {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (dt > 0) frame(dt);
};
frame(1 / 60);
requestAnimationFrame(loop);
$('wait').classList.add('off');
