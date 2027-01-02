import { PITCH } from '../config';
import type { CityMap } from '../world/map';

/** Поворот на перекрёстке с точки зрения кота: −1 налево, 0 прямо, 1 направо. */
export type Turn = -1 | 0 | 1;
/** Полоса справа от оси дороги и расстояние от перекрёстка, на котором кончается прямая. */
const LANE = 4.8;
export const GATE = 16.8;
/** Радиусы: направо круто, налево широко. */
const RIGHT = 6, LEFT = 12;
type V = [number, number];
const right = ([x, z]: V): V => [-z, x];
/** Куда смотрит улица после поворота. */
export const turned = (d: V, t: Turn): V => (t > 0 ? right(d) : t < 0 ? [d[1], -d[0]] : d);

interface Piece { s: number; len: number; /** Прямая из точки p по d или дуга вокруг c. */ p: V; d: V; c?: V; r?: number; turn: Turn }
export interface Spot { x: number; z: number; yaw: number }
export interface Cross { /** Где на пути дуга поворота. */ from: number; to: number; turn: Turn; i: number; j: number }

/** Путь по правой полосе улиц. Растёт от перекрёстка к перекрёстку: кто выбирает поворот, решает игра. */
export class Rail {
  /** Сколько пути уже проложено. */
  len = 0;
  /** Перекрёсток впереди проложенного и направление, по которому к нему подъезжаем. */
  node: V;
  dir: V;
  readonly crosses: Cross[] = [];
  /** Улицы пути по порядку: от какого перекрёстка и куда. */
  readonly streets: [number, number, number, number][] = [];
  private list: Piece[] = [];

  constructor(private map: CityMap, i: number, j: number, dir: V) {
    this.dir = dir;
    this.node = [i + dir[0], j + dir[1]];
    const r = right(dir);
    this.streets.push([i, j, ...dir]);
    this.line([i * PITCH + r[0] * LANE + dir[0] * GATE, j * PITCH + r[1] * LANE + dir[1] * GATE], dir, PITCH - GATE * 2);
  }
  private line(p: V, d: V, len: number, turn: Turn = 0) {
    this.list.push({ s: this.len, len, p, d, turn });
    this.len += len;
  }
  /** Можно ли с ближайшего перекрёстка повернуть туда. */
  open(t: Turn) {
    const d = turned(this.dir, t);
    return this.map.hasNode(this.node[0] + d[0], this.node[1] + d[1]);
  }
  /** Проложить перекрёсток и следующую улицу. */
  push(t: Turn) {
    const [i, j] = this.node, d = this.dir, r = right(d), n: V = [i * PITCH, j * PITCH], e = turned(d, t), q = right(e), from = this.len;
    const at = (along: number): V => [n[0] + r[0] * LANE + d[0] * along, n[1] + r[1] * LANE + d[1] * along];
    if (!t) this.line(at(-GATE), d, GATE * 2);
    else {
      // Дуга касается обеих полос.
      const R = t > 0 ? RIGHT : LEFT, start = t > 0 ? -LANE - R : LANE - R, p = at(start), side = t > 0 ? r : ([-r[0], -r[1]] as V);
      this.line(at(-GATE), d, GATE + start);
      this.list.push({ s: this.len, len: (R * Math.PI) / 2, p, d, c: [p[0] + side[0] * R, p[1] + side[1] * R], r: R, turn: t });
      this.crosses.push({ from: this.len, to: this.len + (R * Math.PI) / 2, turn: t, i, j });
      this.len += (R * Math.PI) / 2;
      const out = t > 0 ? LANE + R : R - LANE;
      this.line([n[0] + q[0] * LANE + e[0] * out, n[1] + q[1] * LANE + e[1] * out], e, GATE - out);
    }
    if (!t) this.crosses.push({ from, to: this.len, turn: 0, i, j });
    this.node = [i + e[0], j + e[1]];
    this.dir = e;
    this.streets.push([i, j, ...e]);
    this.line([n[0] + q[0] * LANE + e[0] * GATE, n[1] + q[1] * LANE + e[1] * GATE], e, PITCH - GATE * 2);
    // Хвост далеко позади не нужен.
    while (this.list.length > 24) this.list.shift();
    while (this.crosses.length > 12) this.crosses.shift();
    while (this.streets.length > 6) this.streets.shift();
  }
  /** Точка пути: место и куда смотрит скутер. */
  at(s: number, out: Spot = { x: 0, z: 0, yaw: 0 }) {
    let k = this.list.length - 1;
    while (k > 0 && this.list[k].s > s) k--;
    const q = this.list[k], t = s - q.s;
    if (q.c) {
      const a = (t / q.r!) * -q.turn, dx = q.p[0] - q.c[0], dz = q.p[1] - q.c[1], sn = Math.sin(a), cs = Math.cos(a);
      out.x = q.c[0] + dx * cs + dz * sn;
      out.z = q.c[1] - dx * sn + dz * cs;
      out.yaw = Math.atan2(q.d[0], q.d[1]) + a;
    } else {
      out.x = q.p[0] + q.d[0] * t;
      out.z = q.p[1] + q.d[1] * t;
      out.yaw = Math.atan2(q.d[0], q.d[1]);
    }
    return out;
  }
  /** На дуге ли точка пути: −1, 0 или 1. */
  bend(s: number): Turn {
    for (const c of this.crosses) if (c.turn && s >= c.from && s <= c.to) return c.turn;
    return 0;
  }
  /** Ближайший поворот не дальше d метров. */
  ahead(s: number, d: number) {
    return this.crosses.find((c) => c.turn && c.from > s && c.from < s + d) ?? null;
  }
}
/** Случайная прогулка: без тупиков, за край города не заезжает. chance — как часто сворачивать. */
export function wander(rail: Rail, r: () => number, chance = 0.5, edge = 3) {
  const fits = ([-1, 0, 1] as Turn[]).filter((t) => {
    const d = turned(rail.dir, t);
    return rail.open(t) && Math.abs(rail.node[0] + d[0]) <= edge && Math.abs(rail.node[1] + d[1]) <= edge;
  });
  const all = fits.length ? fits : ([-1, 1, 0] as Turn[]).filter((t) => rail.open(t)), bends = all.filter((t) => t), list = bends.length && (r() < chance || !all.includes(0)) ? bends : all.includes(0) ? [0 as Turn] : all;
  rail.push(list[Math.floor(r() * list.length)]);
}
