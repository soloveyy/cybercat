import { HALF_ROAD, LIMIT, PITCH, PLAZA } from '../config';
import { toAxis } from '../core/util';
import type { CityMap } from './map';

/** Шаг сетки. Кратен 3 м, чтобы центры переулков попадали ровно в клетку. */
const C = 3, R = Math.ceil((LIMIT + 12) / C), N = R * 2 + 1;
const NEAR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

/** Короткие пути по всему городу: переулки, площадь, дворы. */
export class Paths {
  /** Цена клетки: 0 — не проехать, 1 — дорога, больше — тротуар и тесные места. */
  private cost = new Float32Array(N * N);
  /** Двойная точность обязательна: с округлением сравнение «стало короче» зацикливается. */
  private dist = new Float64Array(N * N);
  private next = new Int32Array(N * N);
  private goal = '';

  constructor(map: CityMap) {
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const x = (i - R) * C, z = (j - R) * C;
        if (map.blocked(x, z, 0.5, 1)) continue;
        const road = Math.min(Math.abs(toAxis(x, PITCH)), Math.abs(toAxis(z, PITCH))) < HALF_ROAD && Math.max(Math.abs(x), Math.abs(z)) > PLAZA;
        // Трамплин с торца — стена, поэтому объезжаем его стороной.
        this.cost[i * N + j] = map.rampAt(x, z) ? 9 : (road ? 1 : 1.12) * (map.blocked(x, z, 0.5, 2.2) ? 1.5 : 1);
      }
  }
  private cell(x: number, z: number) {
    const i = Math.min(N - 1, Math.max(0, Math.round(x / C) + R)), j = Math.min(N - 1, Math.max(0, Math.round(z / C) + R));
    if (this.cost[i * N + j]) return i * N + j;
    // Точка у самой стены: берём ближайшую свободную клетку.
    for (let r = 1; r < 5; r++)
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++) {
          const p = i + a, q = j + b;
          if (Math.max(Math.abs(a), Math.abs(b)) === r && p >= 0 && q >= 0 && p < N && q < N && this.cost[p * N + q]) return p * N + q;
        }
    return -1;
  }

  /** Расстояния от цели до всех клеток. Считается один раз на цель. */
  private flood(x: number, z: number) {
    const { cost, dist, next } = this, s = this.cell(x, z);
    dist.fill(Infinity);
    next.fill(-1);
    if (s < 0) return;
    const heap: number[] = [s], key: number[] = [0];
    const push = (v: number, k: number) => {
      let i = heap.length;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (key[p] <= k) break;
        heap[i] = heap[p];
        key[i] = key[p];
        i = p;
      }
      heap[i] = v;
      key[i] = k;
    };
    const pop = () => {
      const v = heap[0], k = key[0], lv = heap.pop()!, lk = key.pop()!, n = heap.length;
      if (n) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= n) break;
          if (c + 1 < n && key[c + 1] < key[c]) c++;
          if (key[c] >= lk) break;
          heap[i] = heap[c];
          key[i] = key[c];
          i = c;
        }
        heap[i] = lv;
        key[i] = lk;
      }
      return [v, k] as const;
    };
    dist[s] = 0;
    while (heap.length) {
      const [u, d] = pop();
      if (d > dist[u]) continue;
      const i = Math.floor(u / N), j = u % N;
      for (const [a, b, w] of NEAR) {
        const p = i + a, q = j + b;
        if (p < 0 || q < 0 || p >= N || q >= N) continue;
        const v = p * N + q;
        // По диагонали не срезаем углы домов.
        if (!cost[v] || (a && b && (!cost[i * N + q] || !cost[p * N + j]))) continue;
        const e = d + w * C * (cost[u] + cost[v]) * 0.5;
        if (e < dist[v]) (dist[v] = e), (next[v] = u), push(v, e);
      }
    }
  }
  /** Прямая видна, если по пути нет стен и трамплинов. */
  private clear(ax: number, az: number, bx: number, bz: number) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 1.4);
    for (let k = 1; k < n; k++) {
      const c = this.cost[(Math.round((ax + ((bx - ax) * k) / n) / C) + R) * N + Math.round((az + ((bz - az) * k) / n) / C) + R];
      if (!c || c > 1.45) return false;
    }
    return true;
  }

  /** Путь от точки до цели: только повороты, без лишних точек. */
  find(x: number, z: number, tx: number, tz: number): [number, number][] | null {
    const g = `${tx},${tz}`;
    if (g !== this.goal) this.flood(tx, tz), (this.goal = g);
    let u = this.cell(x, z);
    if (u < 0 || this.dist[u] === Infinity) return null;
    const out: [number, number][] = [];
    let a: [number, number] = [x, z], prev: [number, number] | null = null;
    for (u = this.next[u]; u >= 0; u = this.next[u]) {
      const p: [number, number] = [(Math.floor(u / N) - R) * C, ((u % N) - R) * C];
      if (prev && !this.clear(a[0], a[1], p[0], p[1])) out.push((a = prev));
      prev = p;
    }
    if (prev && !this.clear(a[0], a[1], tx, tz)) out.push(prev);
    out.push([tx, tz]);
    return out;
  }
}

/** Длина ломаной от точки p. */
export function pathLength(p: { x: number; z: number }, pts: [number, number][]) {
  let L = 0, x = p.x, z = p.z;
  for (const [a, b] of pts) (L += Math.hypot(a - x, b - z)), (x = a), (z = b);
  return L;
}
