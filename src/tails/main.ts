import './tails.css';
import { speech } from '../extra/lang';
import { pageSound } from '../extra/sound';
import { LIST } from '../player/stray';
import { type CatId, FINDS, type FindId, THINGS, TRAIT, TRIPS, type ThingId, type TripId } from './data';
import { drawFace } from './face';
import { findPlate } from './icons';
import { Room } from './room';
import { type Haul, adopt, away, base, buy, collect, feed, guests, hungry, knocking, lasts, missing, pays, persist, send, trip } from './state';
import { WORDS, money } from './words';
import { lockZoom } from '../core/zoom';

lockZoom();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
await document.fonts.load('800 40px "Tektur Variable"');
const L = speech(WORDS), room = new Room($('stage')), sound = pageSound($('mute'), 'old'), coins = (n: number) => money(n, L.lang), nameOf = (c: CatId) => L.t.names[c];
type View = { kind: 'cat'; id: CatId } | { kind: 'shop' } | { kind: 'wall' } | null;
let view: View = null, shown = base.coins, arrived = false;

// --- Слова о времени: «7 ч 20 мин», «45 с»
function span(ms: number) {
  const s = Math.max(1, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), q = L.t.time, sp = '\u00a0';
  if (h) return `${h}${sp}${q.h}${m ? ` ${m}${sp}${q.m}` : ''}`;
  return m ? `${m}${sp}${q.m}${s % 60 && m < 10 ? ` ${s % 60}${sp}${q.s}` : ''}` : `${s}${sp}${q.s}`;
}
/** В нижнем ряду места мало: 7:20:05 или 0:45. */
function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

// --- Всплывающие строчки идут по очереди, чтобы ни одна не потерялась
const queue: string[] = [];
let free = 0;
function say(text: string) {
  queue.push(text);
  next();
}
function next() {
  const now = performance.now();
  if (!queue.length || now < free) return;
  const text = queue.shift()!, stay = 1500 + text.length * 42;
  $('note').textContent = text;
  $('note').classList.add('on');
  free = now + stay;
  setTimeout(() => {
    if (queue.length) next();
    else $('note').classList.remove('on');
  }, stay + 20);
}

// --- Верх и низ экрана
const face = (id: CatId, asleep = false) => {
  const c = make('canvas', { width: 104, height: 104 });
  drawFace(c, LIST.find((d) => d.id === id)!, asleep);
  return c;
};
const chips = new Map<CatId, { b: HTMLButtonElement; s: HTMLElement }>();
function roster() {
  chips.clear();
  $('roster').replaceChildren(...[...LIST].sort((a, b) => Number(base.cats.includes(b.id)) - Number(base.cats.includes(a.id))).map((d) => {
    const id = d.id as CatId;
    if (!base.cats.includes(id)) return make('div', { className: 'nobody', textContent: '?' });
    const s = make('small'), b = make('button', { onclick: () => open({ kind: 'cat', id }) }, face(id), nameOf(id), s);
    chips.set(id, { b, s });
    return b;
  }));
  ticks();
}
/** Раз в секунду: сколько кому осталось в пути. */
function ticks() {
  const now = Date.now();
  for (const [id, { b, s }] of chips) {
    const t = trip(id), out = !!t && t.end > now, fed = base.fed.includes(id);
    const text = out ? clock(t!.end - now) : fed ? '×2' : '';
    if (s.textContent !== text) s.textContent = text;
    b.classList.toggle('out', out);
    b.classList.toggle('fed', !out && fed);
    b.setAttribute('aria-pressed', String(view?.kind === 'cat' && view.id === id));
  }
  if (view?.kind === 'cat') {
    const t = trip(view.id), left = document.getElementById('left'), bar = document.getElementById('went');
    if (t && left && bar) (left.textContent = L.t.away(span(t.end - now))), (bar.style.transform = `scaleX(${Math.min(1, (now - t.start) / (t.end - t.start))})`);
  }
}
function top() {
  const more = missing(), all = base.cats.length === LIST.length;
  $('tally').replaceChildren(make('b', { textContent: L.t.cats(base.cats.length) }), !base.done && !base.trips.length ? L.t.hello : all ? L.t.family : more ? L.t.more(more) : '');
  const b = $<HTMLButtonElement>('bowls'), h = hungry();
  b.textContent = h ? L.t.feed : L.t.full;
  b.disabled = !h;
  b.classList.toggle('hungry', h);
  room.bowls(!h);
  const who = knocking();
  $('knock').hidden = !who || !!view;
  room.knocking = !!who;
}

// --- Карточка справа или снизу
function open(v: View) {
  const same = v && view && v.kind === view.kind && (v.kind !== 'cat' || v.id === (view as { id: CatId }).id);
  view = same ? null : v;
  sound.start();
  sound.play('ui');
  draw();
  if (view) $('inside').scrollTop = 0;
}
function draw() {
  const p = $('panel'), box = $('inside');
  p.hidden = !view;
  document.body.classList.toggle('busy', !!view);
  room.chosen = view?.kind === 'cat' ? view.id : null;
  $('shop').setAttribute('aria-pressed', String(view?.kind === 'shop'));
  $('wall').setAttribute('aria-pressed', String(view?.kind === 'wall'));
  p.classList.toggle('fit', view?.kind === 'cat');
  if (view?.kind === 'cat') catCard(view.id, box);
  if (view?.kind === 'shop') shop(box);
  if (view?.kind === 'wall') wall(box);
  top();
  ticks();
  fit();
}
/** Тот же порог, что в tails.css: узкий экран стоя, панель выезжает снизу. */
const slim = matchMedia('(max-width: 820px) and (orientation: portrait)');
/** Комната отодвигается от карточки, чтобы коты оставались видны. */
function fit() {
  const p = $('panel'), narrow = slim.matches, r = p.getBoundingClientRect(), low = $('floor').offsetHeight - 30;
  room.cover = view && narrow ? r.height : low * 0.95;
  room.lid = narrow ? $('roof').getBoundingClientRect().height - 20 : 0;
  room.side = narrow ? 0 : view ? r.width + 10 : -130;
}
function catCard(id: CatId, box: HTMLElement) {
  $('what').textContent = nameOf(id);
  const kids: Node[] = [make('p', { textContent: L.t.trait[TRAIT[id]] })];
  if (away(id)) kids.push(make('div', { className: 'road' }, make('i', { id: 'went' })), make('p', { id: 'left' }));
  else {
    if (base.fed.includes(id)) kids.push(make('p', { className: 'gold', textContent: L.t.hungry }));
    const list = make('div', { className: 'trips' });
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', L.t.send);
    for (const t of TRIPS) list.append(make('button', { onclick: () => go(id, t.id) }, L.t.trips[t.id], make('b', { textContent: `+${coins(pays(id, t.id))}` }), make('small', { textContent: span(lasts(id, t.id) * 1000) })));
    kids.push(list, make('button', { id: 'pet', textContent: L.t.pet, onclick: () => pet(id) }));
  }
  box.replaceChildren(...kids);
}
function go(id: CatId, t: TripId) {
  if (!send(id, t)) return;
  sound.start();
  sound.play('pickup');
  room.leave(id);
  view = null;
  draw();
}
let purring = 0;
function pet(id: CatId) {
  sound.start();
  room.pet(id);
  clearInterval(purring);
  let n = 0;
  purring = window.setInterval(() => (n++ > 46 ? clearInterval(purring) : sound.play('purr', 0.6 + Math.min(1, n / 40) * 0.5)), 44);
}
const shots = new Map<ThingId, HTMLCanvasElement>();
function shop(box: HTMLElement) {
  $('what').textContent = L.t.shop;
  // Сначала то, чего ещё нет, по цене.
  const list = [...THINGS].sort((a, b) => Number(base.own.includes(a.id)) - Number(base.own.includes(b.id)) || a.price - b.price);
  box.replaceChildren(make('ul', { className: 'things' }, ...list.map((t) => {
    let pic = shots.get(t.id);
    if (!pic) shots.set(t.id, (pic = room.shot(t.id)));
    const have = base.own.includes(t.id), poor = base.coins < t.price, name = L.t.things[t.id];
    const b = make('button', { textContent: coins(t.price), disabled: poor, title: poor ? L.t.poor(coins(t.price - base.coins)) : L.t.buy, onclick: () => take(t.id) });
    b.setAttribute('aria-label', `${L.t.buy}: ${name}, ${t.price} ${L.t.coins}`);
    return make('li', {}, pic, make('span', { textContent: name }), have ? make('em', { textContent: L.t.here }) : b);
  })));
}
function take(id: ThingId) {
  const before = knocking();
  if (!buy(id)) return;
  sound.play('deliver');
  room.put(id);
  // На телефоне карточка закрывает комнату: убираем, чтобы покупку было видно.
  if (slim.matches) view = null;
  draw();
  if (!before && knocking()) setTimeout(() => sound.play('thud', 0.7), 700);
}
function wall(box: HTMLElement) {
  $('what').textContent = `${L.t.wall}: ${FINDS.filter((f) => base.finds[f]).length} / ${FINDS.length}`;
  box.replaceChildren(make('ul', { className: 'plates' }, ...FINDS.map((f) => {
    const n = base.finds[f] ?? 0, [name, about] = L.t.finds[f];
    return make('li', { className: n ? '' : 'none' }, findPlate(f, !!n), make('b', { textContent: n ? name + (n > 1 ? ` ×${n}` : '') : L.t.unknown }), ...(n ? [make('span', { textContent: about })] : []));
  })));
}

// --- Возвращения
const findName = (f: FindId) => L.t.finds[f][0], loot = (h: Haul) => (h.find ? (h.spare ? L.t.spare(findName(h.find)) : L.t.found(findName(h.find))) : '');
function home() {
  const now = Date.now();
  for (const t of base.trips.filter((q) => q.end <= now)) {
    const h = collect(t);
    room.enter(h.cat);
    sound.play('meow', 0.8);
    setTimeout(() => sound.play(h.find && !h.spare ? 'deliver' : 'pickup'), 420);
    say(L.t.back(nameOf(h.cat), coins(h.coins)) + (h.find ? `. ${loot(h)}` : ''));
    room.wall((f) => !!base.finds[f]);
    draw();
  }
}
function welcome(list: Haul[]) {
  if (!list.length) return;
  const sum = list.reduce((n, h) => n + h.coins, 0);
  $('news').replaceChildren(...list.map((h) => make('li', {}, face(h.cat), make('span', { textContent: nameOf(h.cat) }), make('b', { textContent: `+${coins(h.coins)}` }), ...(h.find ? [make('small', { textContent: loot(h) })] : []))));
  $('total').textContent = `+${coins(sum)}`;
  $('recap').hidden = false;
  $('fine').focus();
}

// --- Нажатия
$('shop').onclick = () => open({ kind: 'shop' });
$('wall').onclick = () => open({ kind: 'wall' });
$('shut').onclick = () => open(null);
$('fine').onclick = () => {
  sound.start();
  sound.play('pickup');
  $('recap').hidden = true;
};
$('bowls').onclick = () => {
  const n = feed();
  if (!n) return;
  sound.start();
  sound.play('gate');
  for (const c of base.fed) room.pet(c);
  say(L.t.fed(coins(n)));
  draw();
};
function letIn() {
  const id = knocking();
  if (!id) return;
  sound.start();
  sound.play('meow');
  adopt(id);
  room.add(id, 'enter');
  say(L.t.joined(nameOf(id)));
  roster();
  top();
}
$('let').onclick = letIn;
let down: [number, number] | null = null;
$('stage').addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
$('stage').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 12) return;
  const q = room.pick(e.clientX, e.clientY);
  if (q === 'door') return letIn();
  // Второе нажатие на того же кота — погладить.
  if (q && view?.kind === 'cat' && view.id === q) return pet(q);
  if (q || view) open(q ? { kind: 'cat', id: q } : null);
});
$('stage').addEventListener('pointermove', (e) => e.pointerType === 'mouse' && ($('stage').style.cursor = room.pick(e.clientX, e.clientY) ? 'pointer' : ''));
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('recap').hidden) $('fine').click();
  else if (view) open(null);
});
addEventListener('resize', fit);
L.onChange(() => (roster(), draw()));

// --- Начало: кто пришёл, пока нас не было
for (const id of base.own) room.put(id, true);
const late = base.trips.filter((t) => t.end <= Date.now()).map((t) => collect(t)), friends = guests();
for (const id of friends) adopt(id);
for (const id of base.cats) room.add(id, away(id) ? 'gone' : 'here');
room.wall((f) => !!base.finds[f]);
persist();
roster();
draw();
welcome(late);
shown = base.coins - late.reduce((n, h) => n + h.coins, 0);
if (friends.length) say(L.t.fromGame(friends.map(nameOf).join(', ')));

let last = performance.now(), sec = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  room.update(dt);
  sound.update({ speed: 0, throttle: 0, boost: false, slip: 0, drift: false, active: false });
  // Монеты досчитываются на глазах.
  if (shown !== base.coins && $('recap').hidden) {
    const d = base.coins - shown;
    shown += Math.sign(d) * Math.min(Math.abs(d), Math.max(1, Math.round(Math.abs(d) * dt * 7)));
  }
  const text = coins(shown);
  if ($('money').textContent !== text) $('money').textContent = text;
  if ((sec += dt) > 0.25) (sec = 0), ticks(), home();
  if (!arrived) (arrived = true), $('wait').classList.add('off');
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { tails: { base, room, persist, open, go, take, letIn, sound } });
