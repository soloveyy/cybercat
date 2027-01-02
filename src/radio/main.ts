import './radio.css';
import { PITCH } from '../config';
import { STATIONS, type Station, type StationId } from '../core/stations';
import { clamp, damp, rng } from '../core/util';
import type { Take } from '../core/voice';
import { speech } from '../extra/lang';
import { Rail, type Spot, wander } from '../extra/rail';
import { openCity } from '../extra/scene';
import { pageSound } from '../extra/sound';
import { dj as en } from '../i18n/en-story';
import { dj as pl } from '../i18n/pl-story';
import { dj as uk } from '../i18n/uk-story';
import { Midnight } from './music';
import { Director } from './shots';
import { WORDS } from './words';
import { lockZoom } from '../core/zoom';

lockZoom();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const L = speech(WORDS), midnight = new Midnight(WORDS.en.songs.length), sound = pageSound($('mute'), midnight, true);
sound.studio = true;
const town = await openCity(70), { rig, tilt, camera, pipe } = town, r = rng((Date.now() & 0xfffff) + 5), shots = new Director();
/** Для трансляции: radio.html?stream включается сам и прячет кнопки. */
const live = new URLSearchParams(location.search).has('stream');

// --- Что звучит
type Channel = 'midnight' | Exclude<StationId, 'boss'>;
const CHANNELS: Channel[] = ['midnight', 'old', 'kazimierz', 'podgorze', 'huta'], station = (c: Channel): Station => (c === 'midnight' ? midnight : STATIONS[c]);
let channel: Channel = 'midnight', song: [number, number] = [midnight.no, 1], on = false;
const roman = (n: number) => ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'][n] ?? ` ${n}`;
function label() {
  const q = station(channel), name = channel === 'midnight' ? L.t.songs[song[0]] + roman(song[1]) : q.name;
  $('station').textContent = channel === 'midnight' ? `${q.name} ${q.freq}` : q.freq;
  if ($('title').textContent !== name) {
    $('title').textContent = name;
    $('title').classList.remove('in');
    void $('title').offsetWidth;
    $('title').classList.add('in');
  }
  for (const b of $('dial').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.c === channel));
  $<HTMLButtonElement>('skip').disabled = channel !== 'midnight';
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: name, artist: 'Radio Midnight', album: 'CYBERCAT' });
}
midnight.onTrack = (no, round, at) => {
  // Ноты расписаны чуть вперёд: название меняем, когда песню услышат.
  setTimeout(() => {
    song = [no, round];
    label();
    talkIn(2.5, 0.75);
  }, Math.max(0, at - sound.clock) * 1000);
};
midnight.onBreak = () => talkIn(3, 0.5);
function tune(c: Channel) {
  channel = c;
  sound.tune(station(c));
  label();
  hush();
  if (c !== 'midnight') talkIn(3, 1, c);
}
$('dial').append(...CHANNELS.map((c) => {
  const b = document.createElement('button');
  b.dataset.c = c;
  b.textContent = c === 'midnight' ? 'Midnight' : STATIONS[c].name;
  b.onclick = () => (tune(c), b.blur());
  return b;
}));

// --- Ведущий
type Topic = keyof typeof en;
/** Только то, что годится для ночного эфира без погонь и заказов. */
const TOPICS: Topic[] = ['idle', 'idle', 'idle', 'start', 'night', 'tram', 'cat', 'jam', 'fog', 'old', 'kazimierz', 'podgorze', 'huta'];
const DICT = { en, pl, uk };
let host = true, take: Take | null = null, told = 0, hold = 0, due = Infinity, about: Topic | null = null, line: [Topic, number] | null = null;
const used: string[] = [];
/** Сказать что-нибудь через n секунд с вероятностью chance. */
function talkIn(n: number, chance: number, topic: Topic | null = null) {
  if (r() > chance) return;
  due = performance.now() + n * 1000;
  about = topic;
}
function talk() {
  if (!host || take) return;
  let pick: [Topic, number] | null = null;
  for (let k = 0; k < 40 && !pick; k++) {
    const t = about ?? TOPICS[Math.floor(r() * TOPICS.length)], i = Math.floor(r() * en[t].length);
    if (!used.includes(t + i) || k > 30) pick = [t, i];
  }
  if (!pick) return;
  used.push(pick[0] + pick[1]);
  if (used.length > 20) used.shift();
  line = pick;
  utter();
  $('word').classList.add('on');
}
/** Сказать выбранное на языке страницы. Язык сменили на полуслове — ведущий начинает фразу заново. */
function utter() {
  if (!line) return;
  const text = (DICT[L.lang] as Record<Topic, readonly string[]>)[line[0]][line[1]];
  sound.voice.stop('dj');
  $('word').textContent = text;
  take = sound.voice.say('dj', text, 3, 1.5);
  told = performance.now();
  hold = 2200 + text.length * 62;
}
function hush() {
  sound.voice.stop('dj');
  take = null;
  $('word').classList.remove('on');
}
/** Эфир живёт и в свёрнутой вкладке, поэтому он не привязан к кадрам. */
function air() {
  if (!on) return;
  sound.pump(document.hidden ? 2.6 : 0.3);
  const now = performance.now();
  if (now > due) (due = Infinity), talk();
  if (take && take.state !== 'on' && take.state !== 'wait' && now > told + (take.state === 'end' ? 0 : hold)) {
    take = null;
    $('word').classList.remove('on');
  }
  // На районных станциях песен нет, ведущий говорит по часам.
  if (channel !== 'midnight' && due === Infinity && !take) talkIn(80 + r() * 60, 1);
}
setInterval(air, 200);

// --- Кнопки
function begin() {
  on = true;
  sound.start();
  $('door').hidden = true;
  $('studio').hidden = false;
  label();
}
$('on').onclick = begin;
$('skip').onclick = () => (hush(), midnight.skip());
$('view').onclick = () => shots.next();
const showHost = () => $('host').setAttribute('aria-pressed', String(host));
$('host').onclick = () => {
  host = !host;
  if (!host) hush();
  else talk();
  showHost();
};
$('full').onclick = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
$('full').hidden = !document.documentElement.requestFullscreen;
const clean = (v: boolean) => document.body.classList.toggle('clean', v);
$('clean').onclick = (e) => {
  e.stopPropagation();
  clean(true);
  // Подсказка на пару секунд занимает место реплики.
  if (!take) {
    line = null;
    $('word').textContent = L.t.back;
    $('word').classList.add('on');
    setTimeout(() => !take && $('word').classList.remove('on'), 2600);
  }
};
document.addEventListener('click', () => document.body.classList.contains('clean') && clean(false), true);
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !on) return;
  if (e.code === 'KeyH' || (e.code === 'Escape' && document.body.classList.contains('clean'))) clean(!document.body.classList.contains('clean'));
  if (e.code === 'KeyN') midnight.skip();
  if (e.code === 'KeyC') shots.next();
  if (e.code === 'KeyF') $('full').click();
});
if ('mediaSession' in navigator) navigator.mediaSession.setActionHandler('nexttrack', () => channel === 'midnight' && midnight.skip());
L.onChange(() => (label(), take && utter()));
showHost();

// --- Дорога без конца
const spot: Spot = { x: 0, z: 0, yaw: 0 };
let rail!: Rail, s = 8, speed = 11, steer = 0, look = 0;
const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]], map = town.city.map;
for (let k = 0; k < 400; k++) {
  const i = Math.floor(r() * 5) - 2, j = Math.floor(r() * 5) - 2, d = DIRS[Math.floor(r() * 4)];
  if (!map.hasNode(i, j) || !map.hasNode(i + d[0], j + d[1]) || (!i && !j)) continue;
  rail = new Rail(map, i, j, d);
  if ([-1, 0, 1].some((t) => rail.open(t as -1 | 0 | 1))) break;
}
const ahead = () => {
  let more = false;
  while (rail.len < s + PITCH * 1.6) wander(rail, r, 0.3), (more = true);
  if (more) town.escort(rail);
};
ahead();
rail.at(s, spot);
town.place(spot.x, spot.z, spot.yaw);

// --- Индикатор
const bars = $<HTMLCanvasElement>('bars'), pen = bars.getContext('2d')!, heard = new Uint8Array(256), tops = new Float32Array(32);
function meter(dt: number) {
  sound.levels(heard);
  pen.clearRect(0, 0, 640, 96);
  for (let i = 0; i < 32; i++) {
    // Полосы распределены по слуху: басам и верхам поровну.
    const a = Math.floor(1 * 1.17 ** i), b = Math.max(a + 1, Math.floor(1.17 ** (i + 1)));
    let v = 0;
    for (let k = a; k < b && k < 256; k++) v = Math.max(v, heard[k]);
    tops[i] = Math.max(v / 255, tops[i] - dt * 1.3);
    const h = Math.max(4, tops[i] ** 1.5 * 92);
    pen.fillStyle = i < 11 ? '#ff6b1a' : i < 22 ? '#ff3fe9' : '#00e5ff';
    pen.fillRect(i * 20, 94 - h, 13, h);
  }
}

function frame(raw: number) {
  const dt = Math.min(raw, 1 / 20), bend = rail.ahead(s, 16);
  speed = damp(speed, bend || rail.bend(s) ? 9.5 : 13, 0.9, dt);
  s += speed * dt;
  ahead();
  rail.at(s, spot);
  rig.position.set(spot.x, 0, spot.z);
  rig.rotation.y = spot.yaw;
  steer = damp(steer, rail.bend(s + 1.5), 4, dt);
  tilt.rotation.z = steer * 0.3 * clamp(speed / 9);
  // Кот поглядывает по сторонам.
  look = damp(look, Math.sin(town.time * 0.23) > 0.72 ? Math.sign(Math.sin(town.time * 0.071)) * 0.5 : 0, 2.4, dt);
  town.front = shots.name === 'chase' || shots.name === 'high' || shots.name === 'low' ? -1 : 1;
  town.live(dt, { speed, steer, boost: 0, look });
  shots.update(dt, camera, rail, s, spot);
  sound.update({ speed: speed * 1.1, throttle: 0, boost: false, slip: 0, drift: false, active: false });
  if (on) meter(dt);
  pipe.render(raw);
  pipe.adapt(raw);
}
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
if (live) {
  begin();
  clean(true);
  // Обычный браузер не даёт звук без нажатия: тогда показываем кнопку.
  setTimeout(() => sound.clock || ((on = false), ($('door').hidden = false), ($('studio').hidden = true), clean(false)), 6000);
}
if (import.meta.env.DEV) Object.assign(window, { radio: { sound, midnight, shots, town, talk, tune, get s() { return s; }, get take() { return take; }, get song() { return song; } } });
