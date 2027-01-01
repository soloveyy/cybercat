import { CURB, GRID, HALF_ROAD, LIMIT, PITCH, PLAZA } from '../config';
import { clamp, smooth, toAxis } from '../core/util';

/** deck — по крыше можно ездить. */
export interface AABB { x0: number; x1: number; z0: number; z1: number; h: number; deck?: boolean }
/** Трамплин: (x, z) — нижний край, yaw — направление подъёма. */
export interface Ramp { x: number; z: number; yaw: number; len: number; w: number; h: number; /** Высота основания: у трамплинов на крышах. */ y0?: number; /** Половина горба в переулке: ящики за ней не ставим. */ hump?: boolean }
/** Курган: плавный холм, на который можно заехать. */
export interface Mound { x: number; z: number; r: number; h: number }
/** Крыша депо, куда принимают заказы: via — въезд на пандус и его верх. */
export interface Roof { x: number; z: number; y: number; a: [number, number]; b: [number, number]; via: [number, number][]; side: [number, number] }

/** Имя улицы между двумя перекрёстками, одинаковое в обе стороны. */
export const edgeKey = (a: number, b: number, c: number, d: number) => (a < c || b < d ? `${a},${b},${c},${d}` : `${c},${d},${a},${b}`);

const CELL = 24;

/** Геометрия города для физики: стены, высота земли, граф дорог. */
export class CityMap {
  readonly boxes: AABB[] = [];
  readonly ramps: Ramp[] = [];
  readonly roofs: Roof[] = [];
  readonly mounds: Mound[] = [];
  /** Стена вдоль Вислы: в финале она становится низким парапетом. */
  quay: AABB | null = null;
  /** Перекрытые улицы: маршрут идёт в объезд. */
  readonly closed = new Set<string>();
  /** Переулок квартала: 'x' — идёт вдоль x, 'z' — вдоль z, '+' — крест. */
  readonly alleys = new Map<string, 'x' | 'z' | '+'>();
  private hash = new Map<number, AABB[]>();

  private key(x: number, z: number) {
    return (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
  }
  addBox(b: AABB) {
    this.boxes.push(b);
    for (let x = Math.floor((b.x0 - 3) / CELL); x <= Math.floor((b.x1 + 3) / CELL); x++)
      for (let z = Math.floor((b.z0 - 3) / CELL); z <= Math.floor((b.z1 + 3) / CELL); z++) {
        const k = (x + 500) * 1000 + z + 500;
        if (!this.hash.has(k)) this.hash.set(k, []);
        this.hash.get(k)!.push(b);
      }
  }
  /** Стены рядом с точкой (в пределах 3 м). */
  near(x: number, z: number): AABB[] {
    return this.hash.get(this.key(x, z)) ?? [];
  }
  blocked(x: number, z: number, y: number, r = 0) {
    for (const b of this.near(x, z)) if (y < b.h && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    return false;
  }
  rampAt(x: number, z: number): { ramp: Ramp; h: number } | null {
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z, s = Math.sin(r.yaw), c = Math.cos(r.yaw);
      const al = dx * s + dz * c, la = dx * c - dz * s;
      if (al >= 0 && al <= r.len && Math.abs(la) <= r.w / 2) return { ramp: r, h: (al / r.len) * r.h + (r.y0 ?? 0) };
    }
    return null;
  }
  slabHeight(x: number, z: number) {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m < PLAZA) return CURB * smooth(0, 0.5, PLAZA - m);
    if (m > LIMIT + HALF_ROAD) return CURB * smooth(0, 0.5, m - LIMIT - HALF_ROAD);
    const ax = Math.abs(toAxis(x, PITCH)), az = Math.abs(toAxis(z, PITCH));
    if (ax < HALF_ROAD || az < HALF_ROAD) return 0;
    let d = Math.min(ax, az) - HALF_ROAD;
    const bi = Math.floor(x / PITCH), bj = Math.floor(z / PITCH);
    const al = this.alleys.get(bi + ',' + bj);
    const lx = Math.abs(x - (bi + 0.5) * PITCH) - 3, lz = Math.abs(z - (bj + 0.5) * PITCH) - 3;
    if (al) d = Math.min(d, al === 'z' ? lx : al === 'x' ? lz : Math.min(lx, lz));
    return CURB * smooth(0, 0.5, clamp(d, 0, 1)) + this.hill(x, z);
  }
  private hill(x: number, z: number) {
    for (const m of this.mounds) {
      const d = Math.hypot(x - m.x, z - m.z);
      if (d < m.r) return m.h * (0.5 + 0.5 * Math.cos((Math.PI * d) / m.r));
    }
    return 0;
  }
  /** Уклон под точкой: насколько растёт высота вдоль x и z. На ровном месте null. */
  grade(x: number, z: number): [number, number] | null {
    const r = this.rampAt(x, z)?.ramp;
    if (r) return [(r.h / r.len) * Math.sin(r.yaw), (r.h / r.len) * Math.cos(r.yaw)];
    for (const m of this.mounds) {
      const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
      if (d >= m.r) continue;
      const k = d < 0.01 ? 0 : (-m.h * Math.PI * 0.5 * Math.sin((Math.PI * d) / m.r)) / m.r / d;
      return [dx * k, dz * k];
    }
    return null;
  }
  /** Высота опоры под точкой. y — откуда смотрим: крыша считается, только если мы не ниже неё. */
  heightAt(x: number, z: number, y = 0) {
    const r = this.rampAt(x, z);
    if (r?.ramp.y0) return r.h;
    if (y > 2) for (const b of this.near(x, z)) if (b.deck && y > b.h - 0.7 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b.h;
    return this.slabHeight(x, z) * (r ? 0.5 : 1) + (r?.h ?? 0);
  }

  // --- Граф перекрёстков ---
  hasNode(i: number, j: number) {
    return Math.abs(i) <= GRID && Math.abs(j) <= GRID && !(i === 0 && j === 0);
  }
  /** Кратчайший маршрут по дорогам: точки перекрёстков и цель. */
  route(x: number, z: number, t: { x: number; z: number; a: [number, number]; b: [number, number] }): [number, number][] {
    const N = 2 * GRID + 1, id = (i: number, j: number) => (i + GRID) * N + j + GRID;
    const man = (ax: number, az: number, bx: number, bz: number) => Math.abs(ax - bx) + Math.abs(az - bz);
    // Уже на нужной улице — едем прямо.
    const [ax, az] = [t.a[0] * PITCH, t.a[1] * PITCH], [bx, bz] = [t.b[0] * PITCH, t.b[1] * PITCH];
    if (x > Math.min(ax, bx) - 11 && x < Math.max(ax, bx) + 11 && z > Math.min(az, bz) - 11 && z < Math.max(az, bz) + 11) return [[t.x, t.z]];
    const dist = new Float64Array(N * N).fill(Infinity), prev = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N);
    // Поиск от цели, чтобы цепочка prev сразу шла от игрока.
    dist[id(...t.a)] = man(t.x, t.z, ax, az);
    dist[id(...t.b)] = man(t.x, t.z, bx, bz);
    for (;;) {
      let u = -1;
      for (let k = 0; k < N * N; k++) if (!done[k] && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k;
      if (u < 0) break;
      done[u] = 1;
      const i = Math.floor(u / N) - GRID, j = (u % N) - GRID;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!this.hasNode(i + di, j + dj) || (this.closed.size && this.closed.has(edgeKey(i, j, i + di, j + dj)))) continue;
        const v = id(i + di, j + dj);
        if (dist[u] + PITCH < dist[v]) (dist[v] = dist[u] + PITCH), (prev[v] = u);
      }
    }
    let best = -1, bd = Infinity;
    for (let i = -GRID; i <= GRID; i++)
      for (let j = -GRID; j <= GRID; j++) {
        if (!this.hasNode(i, j)) continue;
        const d = man(x, z, i * PITCH, j * PITCH);
        if (d < 92 && d + dist[id(i, j)] < bd) (bd = d + dist[id(i, j)]), (best = id(i, j));
      }
    const out: [number, number][] = [];
    for (let u = best; u >= 0; u = prev[u]) out.push([(Math.floor(u / N) - GRID) * PITCH, ((u % N) - GRID) * PITCH]);
    out.push([t.x, t.z]);
    return out;
  }
}
