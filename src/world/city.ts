import * as THREE from 'three';
import { HALF_ROAD, HEX, LIMIT, NEON, PITCH, PLAZA, RIVER_Z, col } from '../config';
import { canvas, canvasTexture, rng } from '../core/util';
import { glowMaterial } from '../render/glsl';
import type { Reflection } from '../render/reflection';
import { type Box, GLOW, PLAIN, buildBoxes } from './facade';
import { Ground, type Slab } from './ground';
import { Landmarks } from './landmarks';
import { CityMap, type Ramp } from './map';
import { type Cutouts, Signs } from './signs';

const IN = 27; // полуразмер застройки квартала
/** Депо парами: axis — ось прыжка, dir — в сторону пары, side — откуда заезд. */
const DEPOTS: Record<string, { axis: 'x' | 'z'; dir: 1 | -1; side: 1 | -1 }> = {
  '-4,-2': { axis: 'x', dir: 1, side: 1 }, '-3,-2': { axis: 'x', dir: -1, side: 1 },
  '1,-2': { axis: 'z', dir: 1, side: -1 }, '1,-1': { axis: 'z', dir: -1, side: -1 },
  '-2,2': { axis: 'z', dir: 1, side: 1 }, '-2,3': { axis: 'z', dir: -1, side: 1 },
};
const ROOF = 6.2;
const YARDS = new Set(['-3,1', '2,-3', '1,2', '-2,-4', '3,0']);

export class City {
  readonly group = new THREE.Group();
  readonly map = new CityMap();
  readonly ground: Ground;
  readonly signs = new Signs();
  private boxes: Box[] = [];
  private decks: { x: number; z: number; yaw: number }[] = [];
  readonly slabs: Slab[] = [];
  /** Фонарные столбы: в них врезаются отлетевшие машины. */
  readonly posts: { x: number; z: number }[] = [];
  private lanterns: { p: THREE.Vector3; c: THREE.Color }[] = [];
  private cones: { p: THREE.Vector3; c: THREE.Color }[] = [];
  private r = rng(8686);

  constructor(refl: Reflection, art: Cutouts) {
    this.blocks();
    this.outskirts();
    this.lamps();
    this.bridges();
    this.plazaProps();
    Landmarks.addBoxes(this);
    this.ground = new Ground(this.slabs, refl);
    this.signs.build(art);
    this.group.add(this.ground.group, this.signs.group, buildBoxes(this.boxes), this.buildLanterns(), this.buildCones(), this.buildRamps(), this.buildDecks());
  }

  private pick<T>(a: readonly T[]) {
    return a[Math.floor(this.r() * a.length)];
  }
  private neon(k = 1) {
    return col(this.pick(NEON), k);
  }
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, style = PLAIN, accent = new THREE.Color(0, 0, 0), yaw = 0, tilt = 0, seed = this.r()) {
    this.boxes.push({ x, y, z, sx, sy, sz, style, seed, accent, yaw, tilt });
  }

  private blocks() {
    for (let i = -4; i < 4; i++)
      for (let j = -4; j < 4; j++) {
        if ((i === 0 || i === -1) && (j === 0 || j === -1)) continue;
        const cx = (i + 0.5) * PITCH, cz = (j + 0.5) * PITCH, s = PITCH / 2 - HALF_ROAD;
        if (YARDS.has(i + ',' + j)) {
          this.slabs.push({ x0: cx - s, x1: cx + s, z0: cz - s, z1: cz + s });
          this.yard(cx, cz);
          continue;
        }
        if (DEPOTS[i + ',' + j]) {
          this.slabs.push({ x0: cx - s, x1: cx + s, z0: cz - s, z1: cz + s });
          this.depot(i, j, cx, cz);
          continue;
        }
        const roll = this.r();
        const tall = Math.max(0, 1 - Math.hypot(cx, cz) / 420);
        if (roll < 0.62) {
          const dir = roll < 0.31 ? 'x' : 'z';
          this.map.alleys.set(i + ',' + j, dir);
          for (const k of [-1, 1]) {
            const a0 = k < 0 ? -s : 3, a1 = k < 0 ? -3 : s;
            this.slabs.push(dir === 'x' ? { x0: cx - s, x1: cx + s, z0: cz + a0, z1: cz + a1 } : { x0: cx + a0, x1: cx + a1, z0: cz - s, z1: cz + s });
            const b0 = k < 0 ? -IN : 4, b1 = k < 0 ? -4 : IN;
            let t = -IN;
            while (t < IN - 1) {
              let len = 14 + this.r() * 12;
              if (IN - (t + len) < 12) len = IN - t;
              if (dir === 'x') this.building(cx + t, cx + t + len, cz + b0, cz + b1, tall);
              else this.building(cx + b0, cx + b1, cz + t, cz + t + len, tall);
              t += len;
            }
          }
          this.alley(cx, cz, dir);
        } else {
          this.slabs.push({ x0: cx - s, x1: cx + s, z0: cz - s, z1: cz + s });
          const mx = (this.r() - 0.5) * 14, mz = (this.r() - 0.5) * 14;
          this.building(cx - IN, cx + mx, cz - IN, cz + mz, tall);
          this.building(cx + mx, cx + IN, cz - IN, cz + mz, tall);
          this.building(cx - IN, cx + mx, cz + mz, cz + IN, tall);
          this.building(cx + mx, cx + IN, cz + mz, cz + IN, tall);
        }
      }
    this.slabs.push({ x0: -PLAZA, x1: PLAZA, z0: -PLAZA, z1: PLAZA });
  }

  /** Дом: подиум, башня с отступом, крыша, вывески на уличных фасадах. */
  building(x0: number, x1: number, z0: number, z1: number, tall: number, hFix = 0) {
    const r = this.r, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const h = hFix || 16 + r() * 22 + (r() < 0.55 ? tall * 95 * (0.4 + r() * 0.8) : 0);
    const style = this.pick([0, 0, 1, 1, 2, 3]), seed = r(), accent = this.neon(1);
    this.map.addBox({ x0, x1, z0, z1, h });
    if (h > 42) {
      const p = 11 + r() * 8, i1 = 1.5 + r() * 2.5;
      this.box(cx, 0, cz, w, p, d, this.pick([0, 1, 3]), accent, 0, 0, seed);
      this.box(cx, p, cz, w + 0.6, 0.5, d + 0.6);
      const cut = r() < 0.6 ? h * (0.62 + r() * 0.2) : h;
      this.box(cx, p + 0.5, cz, w - i1 * 2, cut - p, d - i1 * 2, style, accent, 0, 0, seed);
      if (cut < h) this.box(cx, cut + 0.5, cz, (w - i1 * 2) * 0.66, h - cut, (d - i1 * 2) * 0.66, style, accent, 0, 0, seed + 0.01);
      // Вертикальный киль башни.
      if (r() < 0.45) this.box(cx + (r() - 0.5) * w * 0.4, p, z1 - i1 + 0.1, 1.2, h - p + 5, 1.6);
      this.roof(cx, h + 0.5, cz, (w - i1 * 2) * 0.6, (d - i1 * 2) * 0.6);
    } else {
      this.box(cx, 0, cz, w, h, d, style, accent, 0, 0, seed);
      this.box(cx, h, cz, w + 0.5, 0.7, d + 0.5);
      this.roof(cx, h + 0.7, cz, w * 0.8, d * 0.8);
    }
    const bi = Math.floor(cx / PITCH), bj = Math.floor(cz / PITCH), bx = (bi + 0.5) * PITCH, bz = (bj + 0.5) * PITCH;
    const outer = Math.abs(cx) > LIMIT || Math.abs(cz) > LIMIT;
    const e = 0.2;
    if (outer) {
      if (cx > LIMIT) this.face(-1, 0, x0, z0, z1, h, accent);
      else if (cx < -LIMIT) this.face(1, 0, x1, z0, z1, h, accent);
      else if (cz < -LIMIT) this.face(0, 1, z1, x0, x1, h, accent);
      return;
    }
    if (x1 > bx + IN - e) this.face(1, 0, x1, z0, z1, h, accent);
    if (x0 < bx - IN + e) this.face(-1, 0, x0, z0, z1, h, accent);
    if (z1 > bz + IN - e) this.face(0, 1, z1, x0, x1, h, accent);
    if (z0 < bz - IN + e) this.face(0, -1, z0, x0, x1, h, accent);
  }

  private roof(x: number, y: number, z: number, w: number, d: number) {
    const r = this.r;
    for (let k = 0; k < 3; k++) this.box(x + (r() - 0.5) * w * 0.7, y, z + (r() - 0.5) * d * 0.7, 1.5 + r() * 3.5, 1 + r() * 2.6, 1.5 + r() * 3.5);
    if (r() < 0.55) {
      const h = 6 + r() * 12, ax = x + (r() - 0.5) * w * 0.4, az = z + (r() - 0.5) * d * 0.4;
      this.box(ax, y, az, 0.18, h, 0.18);
      this.box(ax, y + h, az, 0.45, 0.45, 0.45, GLOW, new THREE.Color(5, 0.25, 0.12));
    }
  }

  /** Уличный фасад: (nx, nz) — нормаль, plane — координата стены, a0..a1 — протяжённость. */
  private face(nx: number, nz: number, plane: number, a0: number, a1: number, h: number, accent: THREE.Color) {
    const r = this.r, span = a1 - a0, mid = (a0 + a1) / 2, yaw = Math.atan2(nx, nz);
    const at = (a: number, out: number): [number, number] => (nx ? [plane + nx * out, a] : [a, plane + nz * out]);
    const flat = (a: number, y: number, out: number, along: number, sy: number, depth: number, style = PLAIN, c?: THREE.Color) => {
      const [x, z] = at(a, out);
      this.box(x, y, z, nx ? depth : along, sy, nx ? along : depth, style, c);
    };
    // Козырёк первого этажа.
    flat(mid, 4.62, 0.55, span * 0.96, 0.16, 1.1);
    flat(mid, 4.56, 1.08, span * 0.96, 0.07, 0.07, GLOW, accent.clone().multiplyScalar(3));
    if (r() < 0.75 && span > 9) {
      const w = Math.min(9.5, span * 0.62), a = mid + (r() - 0.5) * (span - w) * 0.8, [x, z] = at(a, 0.45);
      this.signs.add('wide', x, 4.95 + w / 8, z, w, w / 4, yaw);
    }
    if (r() < 0.72 && h > 17) {
      const w = 1.5 + r() * 1.0, a = r() < 0.5 ? a0 + 1.2 : a1 - 1.2, y = 7.6 + w * 2 + r() * 3, [x, z] = at(a, w / 2 + 0.5);
      if (y + w * 2 < h) {
        this.signs.add('tall', x, y, z, w, w * 4, yaw + Math.PI / 2, undefined, 0.3);
        for (const k of [-1.4, 1.4]) flat(a, y + k * w, 0.3, 0.1, 0.1, 0.7);
      }
    }
    if (r() < 0.32 && span > 13 && h > 34) {
      const w = Math.min(15, span * 0.72), y = 14 + w / 2 + r() * Math.max(0, h - 24 - w), [x, z] = at(mid, 0.7);
      this.signs.add('board', x, y, z, w, w, yaw, undefined, 0.6);
      flat(mid, y - w / 2 - 0.35, 0.8, w + 0.6, 0.3, 0.7);
      flat(mid, y + w / 2 + 0.05, 0.8, w + 0.6, 0.3, 0.7);
    }
    // Кондиционеры, трубы, балконы.
    const n = Math.floor(span / 3.2);
    for (let k = 0; k < n; k++) {
      const a = a0 + 1.5 + r() * (span - 3), y = 6 + r() * Math.min(26, h - 9);
      if (r() < 0.55) flat(a, y, 0.35, 1.1, 0.8, 0.7);
      else if (r() < 0.4) flat(a, y, 0.6, 2.6, 0.15, 1.2), flat(a, y + 0.15, 1.15, 2.6, 0.9, 0.06);
      else flat(a, 5, 0.12, 0.16, Math.min(h - 6, 10 + r() * 20), 0.16);
    }
    // Автоматы с напитками у стены.
    if (r() < 0.5) {
      const a = a0 + 2 + r() * (span - 4), c = this.neon(2.2);
      flat(a, 0.15, 0.45, 1.1, 1.95, 0.8);
      flat(a - 0.1, 0.75, 0.87, 0.75, 1.1, 0.04, GLOW, c);
      flat(a, 0.4, 0.87, 0.9, 0.16, 0.04, GLOW, c.clone().multiplyScalar(0.4));
    }
  }

  private alley(cx: number, cz: number, dir: 'x' | 'z') {
    const r = this.r;
    for (let t = -24; t <= 24; t += 6) {
      const c = r() < 0.75 ? new THREE.Color(3.2, 0.75, 0.12) : this.neon(2);
      const n = 4, y = 5.2 + r() * 1.5;
      for (let k = 0; k < n; k++) {
        const a = -3.2 + (6.4 * (k + 0.5)) / n, dy = -0.55 * (1 - (a / 3.6) ** 2);
        this.lanterns.push({ p: dir === 'x' ? new THREE.Vector3(cx + t, y + dy, cz + a) : new THREE.Vector3(cx + a, y + dy, cz + t), c });
      }
      if (dir === 'x') this.box(cx + t, y + 0.3, cz, 0.04, 0.04, 8);
      else this.box(cx, y + 0.3, cz + t, 8, 0.04, 0.04);
      if (r() < 0.6) {
        const s = r() < 0.5 ? -1 : 1, w = 1.4;
        const yaw = dir === 'x' ? Math.PI / 2 : 0;
        const [x, z] = dir === 'x' ? [cx + t + 3, cz + s * 3.2] : [cx + s * 3.2, cz + t + 3];
        this.signs.add('tall', x, 8 + r() * 3, z, w, w * 4, yaw, undefined, 0.2);
      }
    }
    // Арка на входе показывает, что здесь можно срезать.
    for (const s of [-1, 1]) {
      const c = col(HEX.cyan, 2.6);
      const [x, z] = dir === 'x' ? [cx + s * 28, cz] : [cx, cz + s * 28];
      if (dir === 'x') this.box(x, 6.9, z, 0.3, 0.12, 7.4, GLOW, c), this.box(x, 0.1, z - 3.7, 0.2, 6.9, 0.12, GLOW, c), this.box(x, 0.1, z + 3.7, 0.2, 6.9, 0.12, GLOW, c);
      else this.box(x, 6.9, z, 7.4, 0.12, 0.3, GLOW, c), this.box(x - 3.7, 0.1, z, 0.12, 6.9, 0.2, GLOW, c), this.box(x + 3.7, 0.1, z, 0.12, 6.9, 0.2, GLOW, c);
    }
  }

  /** Ночной рынок: ларьки по периметру и трамплины посередине. */
  private yard(cx: number, cz: number) {
    const r = this.r;
    for (let k = 0; k < 14; k++) {
      const side = k % 4, a = -22 + Math.floor(k / 4) * 13 + (r() - 0.5) * 2;
      if (Math.abs(a) < 6) continue;
      const [x, z] = side === 0 ? [cx + a, cz - 24] : side === 1 ? [cx + a, cz + 24] : side === 2 ? [cx - 24, cz + a] : [cx + 24, cz + a];
      const w = 5, d = 4, c = this.neon(1);
      const sx = side < 2 ? w : d, sz = side < 2 ? d : w;
      this.box(x, 0, z, sx, 3.1, sz, 3, c);
      this.box(x, 3.1, z, sx + 1.6, 0.2, sz + 1.6);
      this.box(x, 3.02, z, sx + 1.7, 0.09, sz + 1.7, GLOW, c.clone().multiplyScalar(2.6));
      this.map.addBox({ x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2, h: 3.3 });
      const nx = side === 2 ? 1 : side === 3 ? -1 : 0, nz = side === 0 ? 1 : side === 1 ? -1 : 0;
      this.signs.add('wide', x + nx * (sx / 2 + 0.6), 4.1, z + nz * (sz / 2 + 0.6), 5, 1.25, Math.atan2(nx, nz));
      this.signs.add('wide', x - nx * (sx / 2 + 0.6), 4.1, z - nz * (sz / 2 + 0.6), 5, 1.25, Math.atan2(-nx, -nz));
    }
    for (let t = -16; t <= 16; t += 8)
      for (let k = -3; k <= 3; k++) this.lanterns.push({ p: new THREE.Vector3(cx + k * 6, 6.4 + Math.abs(k) * 0.35, cz + t), c: new THREE.Color(3.2, 0.8, 0.14) });
    const along = r() < 0.5 ? 0 : Math.PI / 2;
    this.ramp({ x: cx - Math.sin(along) * 14, z: cz - Math.cos(along) * 14, yaw: along, len: 9, w: 6, h: 2.3 });
  }

  /** Депо: низкое здание с проезжей крышей, пандусом и трамплином к соседнему депо. */
  private depot(i: number, j: number, cx: number, cz: number) {
    const { axis, dir, side } = DEPOTS[i + ',' + j], X = axis === 'x', acc = col(this.pick([HEX.cyan, HEX.magenta, HEX.ember]), 1);
    // u — вдоль прыжка (к паре), w — к улице с пандусом.
    const at = (u: number, w: number): [number, number] => (X ? [cx + u * dir, cz + w * side] : [cx + w * side, cz + u * dir]);
    const slab = (u: number, w: number, y: number, su: number, h: number, sw: number, style = PLAIN, c?: THREE.Color) => {
      const [x, z] = at(u, w);
      this.box(x, y, z, X ? su : sw, h, X ? sw : su, style, c);
    };
    const solid = (u: number, w: number, su: number, sw: number, h: number, deck = false) => {
      const [x, z] = at(u, w), hx = (X ? su : sw) / 2, hz = (X ? sw : su) / 2;
      this.map.addBox({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, h, deck });
    };
    slab(0, -13, 0, 54, ROOF - 0.12, 28, 3, acc);
    solid(0, -13, 54, 28, ROOF, true);
    const [dx, dz] = at(0, -13);
    this.decks.push({ x: dx, z: dz, yaw: X ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? -Math.PI / 2 : Math.PI / 2 });
    // Неоновая кромка крыши.
    for (const w of [-27.05, 1.05]) slab(0, w, ROOF - 0.2, 54.2, 0.16, 0.12, GLOW, acc.clone().multiplyScalar(3));
    for (const u of [-27.05, 27.05]) slab(u, -13, ROOF - 0.2, 0.12, 0.16, 28.2, GLOW, acc.clone().multiplyScalar(3));
    // Пандус с улицы: подальше от трамплина, чтобы хватило разгона.
    const [rx, rz] = at(-17, 27), yaw = X ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.ramp({ x: rx, z: rz, yaw, len: 26, w: 9, h: ROOF });
    for (const s of [-1, 1]) slab(-17 + s * 5.1, 27, 0, 0.24, 5.6, 0.24, GLOW, new THREE.Color(3.4, 1.2, 0.2));
    slab(-17, 27, 5.6, 10.44, 0.24, 0.24, GLOW, new THREE.Color(3.4, 1.2, 0.2));
    // Трамплин на краю крыши.
    const [kx, kz] = at(20, -13);
    this.ramp({ x: kx, z: kz, yaw: X ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI, len: 7, w: 9, h: 2.4, y0: ROOF });
    // Двор: контейнеры и гирлянды.
    for (const [u, w, c] of [[4, 9, HEX.cyan], [14, 16, HEX.magenta], [22, 8, HEX.ember]] as const) {
      slab(u, w, 0, 6.4, 2.7, 2.6);
      slab(u, w, 2.55, 6.46, 0.07, 2.66, GLOW, col(c, 1.8));
      solid(u, w, 6.4, 2.6, 2.7);
    }
    for (let w = 4; w <= 24; w += 5)
      for (let k = 0; k < 8; k++) {
        const [x, z] = at(-6 + k * 4.4, w);
        this.lanterns.push({ p: new THREE.Vector3(x, 5.6 - Math.sin((k / 7) * Math.PI) * 0.7, z), c: new THREE.Color(3.2, 0.8, 0.14) });
      }
    const n: [number, number] = X ? [0, side] : [side, 0], [sx, sz] = at(6, 1.3);
    this.signs.add('wide', sx, 4.6, sz, 9, 2.25, Math.atan2(n[0], n[1]));
    // Улица, с которой заезжают.
    const a: [number, number] = X ? [i, side > 0 ? j + 1 : j] : [side > 0 ? i + 1 : i, j], b: [number, number] = X ? [i + 1, a[1]] : [a[0], j + 1];
    const [px, pz] = at(2, -13);
    this.map.roofs.push({ x: px, z: pz, y: ROOF, a, b, via: [at(-17, 36), at(-17, 27), at(-17, -8)], side: [-n[0], -n[1]] });
  }

  private ramp(r: Ramp) {
    this.map.ramps.push(r);
  }

  /** Стена мегабашен по краям района, на юге — Висла. */
  private outskirts() {
    const r = this.r, E = LIMIT + HALF_ROAD, F = E + SIDE;
    const A = LIMIT + 420;
    this.slabs.push({ x0: E, x1: A, z0: -A, z1: RIVER_Z - 2 }, { x0: -A, x1: -E, z0: -A, z1: RIVER_Z - 2 });
    this.slabs.push({ x0: -E, x1: E, z0: -A, z1: -E }, { x0: -E, x1: E, z0: E, z1: RIVER_Z - 2 });
    for (const side of [0, 1, 2]) {
      let t = -E - 20;
      while (t < E + 10) {
        const len = 20 + r() * 16, h = 45 + r() * 95, dep = 26 + r() * 14;
        if (side === 0) this.building(F, F + dep, t, t + len, 0, h);
        if (side === 1) this.building(-F - dep, -F, t, t + len, 0, h);
        if (side === 2) this.building(t, t + len, -F - dep, -F, 0, h);
        t += len;
      }
    }
    // Набережная.
    this.map.addBox({ x0: -500, x1: 500, z0: RIVER_Z - 4, z1: RIVER_Z + 6, h: 50 });
    this.box(0, 0, RIVER_Z - 2.6, 760, 1.05, 0.35);
    this.box(0, 1.05, RIVER_Z - 2.6, 760, 0.08, 0.4, GLOW, col(HEX.cyan, 1.8));
    for (let x = -372; x <= 372; x += 12) this.box(x, 0, RIVER_Z - 2.6, 0.5, 1.5, 0.6), this.box(x, 1.5, RIVER_Z - 2.6, 0.3, 0.3, 0.3, GLOW, new THREE.Color(4, 1.5, 0.35));
    // Дальний план.
    for (let k = 0; k < 300; k++) {
      const a = r() * Math.PI * 2, d = 470 + r() * 480, x = Math.sin(a) * d, z = Math.cos(a) * d;
      const south = z > 300 && Math.abs(x) < 260;
      if (Math.max(Math.abs(x), Math.abs(z)) < 425 || (z > RIVER_Z - 20 && z < 640)) continue;
      const w = 24 + r() * 44, h = (south ? 40 : 90) + r() * r() * 330;
      this.box(x, 0, z, w, h, 24 + r() * 44, this.pick([0, 1, 2, 3]), this.neon(1));
      if (r() < 0.4) this.box(x, h, z, 0.8, 26, 0.8), this.box(x, h + 26, z, 2, 2, 2, GLOW, new THREE.Color(6, 0.3, 0.1));
    }
  }

  private lamps() {
    const post = (x: number, z: number, dx: number, dz: number, road: number) => {
      const h = frac11(road * 7.13 + 3.7);
      const c = h < 0.55 ? new THREE.Color(1, 0.5, 0.18) : h < 0.8 ? new THREE.Color(0.22, 0.72, 1) : new THREE.Color(1, 0.2, 0.62);
      this.box(x, 0, z, 0.2, 7.6, 0.2);
      this.posts.push({ x, z });
      this.box(x + dx * 1.3, 7.55, z + dz * 1.3, dx ? 2.8 : 0.14, 0.14, dz ? 2.8 : 0.14);
      this.box(x + dx * 2.4, 7.4, z + dz * 2.4, dx ? 1.3 : 0.3, 0.12, dz ? 1.3 : 0.3, GLOW, c.clone().multiplyScalar(9));
      this.cones.push({ p: new THREE.Vector3(x + dx * 2.4, 3.75, z + dz * 2.4), c });
    };
    for (let k = -4; k <= 4; k++)
      for (let t = -322; t <= 322; t += 28)
        for (const s of [-1, 1]) {
          const L = k * PITCH + s * 11;
          if (Math.abs(L) < PLAZA && Math.abs(t) < PLAZA + 2) continue;
          // Перед въездом в переулок фонарь не ставим.
          const mid = Math.abs(t - (Math.floor(t / PITCH) + 0.5) * PITCH) < 5, b = Math.floor((L + s * 6) / PITCH), a = Math.floor(t / PITCH);
          if (!(mid && this.map.alleys.get(b + ',' + a) === 'x')) post(L, t, -s, 0, k);
          if (!(mid && this.map.alleys.get(a + ',' + b) === 'z')) post(t, L, 0, -s, k + 20);
        }
  }

  /** Крытые переходы между домами над улицей. */
  private bridges() {
    const m = this.map;
    let n = 0;
    for (let k = -3; k <= 3; k++)
      for (let t = -4; t < 4; t++)
        for (const horiz of [true, false]) {
          if (this.r() > 0.42 || n > 17) continue;
          const a = (t + 0.5) * PITCH + (this.r() < 0.5 ? -15 : 15), y = 15 + this.r() * 9, L = k * PITCH;
          const ends = [-17, 17].map((o) => (horiz ? m.near(L + o, a).some((b) => b.h > y + 7 && L + o > b.x0 && L + o < b.x1 && a - 3 > b.z0 && a + 3 < b.z1) : m.near(a, L + o).some((b) => b.h > y + 7 && L + o > b.z0 && L + o < b.z1 && a - 3 > b.x0 && a + 3 < b.x1)));
          if (!ends.every(Boolean)) continue;
          n++;
          const c = this.neon(1), sx = horiz ? 36 : 5, sz = horiz ? 5 : 36;
          const [x, z] = horiz ? [L, a] : [a, L];
          this.box(x, y, z, sx, 4.4, sz, 1, c);
          this.box(x, y - 0.4, z, sx, 0.4, sz + (horiz ? 0.6 : 0));
          for (const s of [-1, 1]) this.box(x + (horiz ? 0 : s * 2.6), y - 0.35, z + (horiz ? s * 2.6 : 0), horiz ? 30 : 0.12, 0.12, horiz ? 0.12 : 30, GLOW, c.clone().multiplyScalar(3.4));
          if (this.r() < 0.6) for (const s of [-1, 1]) this.signs.add('wide', x + (horiz ? 0 : s * 2.85), y + 2.2, z + (horiz ? s * 2.85 : 0), 12, 3, horiz ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2);
        }
  }

  private plazaProps() {
    // Трамплины на площади и бетонные клумбы.
    this.ramp({ x: -46, z: 30, yaw: Math.PI, len: 10, w: 7, h: 2.6 });
    this.ramp({ x: 44, z: 6, yaw: 0, len: 10, w: 7, h: 2.6 });
    for (const [x, z] of [[-60, -60], [-60, 60], [60, 60], [-30, 62], [30, 62], [-62, 0]]) {
      this.box(x, 0, z, 6, 0.8, 6);
      this.box(x, 0.76, z, 6.1, 0.06, 6.1, GLOW, col(HEX.cyan, 1.6));
      this.box(x, 0.8, z, 5.9, 0.06, 5.9);
      this.map.addBox({ x0: x - 3, x1: x + 3, z0: z - 3, z1: z + 3, h: 0.9 });
      for (let k = 0; k < 7; k++) {
        const h = 2.5 + this.r() * 4.5;
        this.box(x + (this.r() - 0.5) * 4, 0.8, z + (this.r() - 0.5) * 4, 0.09, h, 0.09, GLOW, (this.r() < 0.5 ? new THREE.Color(0.02, 1.1, 0.6) : new THREE.Color(0.0, 0.7, 1.3)), 0, (this.r() - 0.5) * 0.3);
      }
    }
  }

  private buildLanterns() {
    const g = new THREE.SphereGeometry(0.24, 7, 5).scale(1, 1.15, 1);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), this.lanterns.length);
    const t = new THREE.Matrix4();
    this.lanterns.forEach((l, i) => (m.setMatrixAt(i, t.makeTranslation(l.p)), m.setColorAt(i, l.c)));
    m.frustumCulled = false;
    return m;
  }

  private buildCones() {
    const g = new THREE.CylinderGeometry(0.25, 3.6, 7.3, 20, 1, true);
    const tint = new Float32Array(this.cones.length * 3);
    const mat = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW);
      float e = safePow(abs(dot(normalize(vN), V)), 2.2);
      c = vC * e * safePow(vUv.y, 1.7) * .16 * (.75 + .5*texture2D(tNoise, vW.xy*.05 + uTime*.03).r);
      c *= smoothstep(1.0, 7.0, distance(vW, cameraPosition));`, {}, { side: THREE.DoubleSide });
    const m = new THREE.InstancedMesh(g, mat, this.cones.length), t = new THREE.Matrix4();
    this.cones.forEach((l, i) => (m.setMatrixAt(i, t.makeTranslation(l.p)), tint.set([l.c.r, l.c.g, l.c.b], i * 3)));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    m.frustumCulled = false;
    m.layers.set(1);
    return m;
  }

  /** Настил крыш: разметка парковки, круг доставки, стрелки к трамплину. */
  private buildDecks() {
    const [c, g] = canvas(1728, 896), k = 32, grp = new THREE.Group();
    const [ec, eg] = canvas(1728, 896);
    g.fillStyle = '#17191f';
    g.fillRect(0, 0, 1728, 896);
    const r = rng(41);
    for (let n = 0; n < 1400; n++) {
      g.fillStyle = n % 3 ? 'rgba(0,0,0,.16)' : 'rgba(140,150,170,.05)';
      g.fillRect(r() * 1728, r() * 896, 6 + r() * 70, 2 + r() * 9);
    }
    eg.fillStyle = '#000';
    eg.fillRect(0, 0, 1728, 896);
    g.strokeStyle = 'rgba(200,205,215,.5)';
    g.lineWidth = 5;
    for (let x = 0; x <= 13; x++) for (const [y0, y1] of [[20, 150], [746, 876]]) g.strokeRect(60 + x * 88, y0, 88, y1 - y0);
    for (const q of [g, eg]) {
      q.fillStyle = q.strokeStyle = '#ff7a1e';
      q.lineWidth = 12;
      q.strokeRect(10, 10, 1708, 876);
      // Круг доставки — в 2 м от центра.
      q.beginPath();
      q.arc(864 + 2 * k, 448, 6.5 * k, 0, 7);
      q.stroke();
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.font = '800 150px "Tektur Variable", sans-serif';
      q.fillText('CE-86', 864 + 2 * k, 456);
      for (let n = 0; n < 5; n++) {
        const x = 1180 + n * 62;
        q.beginPath();
        q.moveTo(x, 448 - 110);
        q.lineTo(x + 56, 448);
        q.lineTo(x, 448 + 110);
        q.lineTo(x + 26, 448 + 110);
        q.lineTo(x + 82, 448);
        q.lineTo(x + 26, 448 - 110);
        q.fill();
      }
    }
    const mat = new THREE.MeshStandardMaterial({ map: canvasTexture(c), emissiveMap: canvasTexture(ec), emissive: 0xffffff, emissiveIntensity: 1.5, metalness: 0.1, roughness: 0.55, envMapIntensity: 0.35 });
    for (const d of this.decks) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(54, 28).rotateX(-Math.PI / 2), mat);
      m.position.set(d.x, ROOF, d.z);
      m.rotation.y = d.yaw;
      grp.add(m);
    }
    return grp;
  }

  private buildRamps() {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x15171d, metalness: 0.7, roughness: 0.45 });
    const top = glowMaterial(/* glsl */ `
      float a = fract(vUv.y*4.0 - abs(vUv.x-.5)*1.3 - uTime*1.6);
      float e = smoothstep(.46,.485,abs(vUv.x-.5));
      c = vec3(1.0,.36,.05)*(smoothstep(.55,.6,a)*smoothstep(.95,.9,a)*1.5 + e*4.0);`);
    // Торец и борта: предупреждающие полосы и неоновый кант.
    const back = glowMaterial(/* glsl */ `
      vec2 q = vUv - .5; float s = smoothstep(.46,.5,fract((vUv.x*uR + vUv.y)*1.6))*smoothstep(1.0,.96,fract((vUv.x*uR + vUv.y)*1.6));
      float b = max(smoothstep(.485,.492,abs(q.x)), smoothstep(.44,.47,abs(q.y)));
      c = vec3(1.0,.36,.05)*(s*.42*(1.0-b) + b*2.6);`, { uR: { value: 3 } }, { polygonOffset: true, polygonOffsetFactor: -2 });
    const kant = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.2, 0.2) });
    for (const r of this.map.ramps) {
      const g = new THREE.Group();
      const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(r.len, r.h), new THREE.Vector2(r.len, 0)]);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: false }).translate(0, 0, -r.w / 2).rotateY(-Math.PI / 2), mat);
      const L = Math.hypot(r.len, r.h);
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(r.w, L).rotateX(-Math.PI / 2).rotateY(Math.PI), top);
      deck.position.set(0, r.h / 2 + 0.04, r.len / 2);
      deck.rotation.x = -Math.atan2(r.h, r.len);
      g.add(body, deck);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), back);
      wall.position.set(0, r.h / 2, r.len + 0.02);
      g.add(wall);
      for (const q of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, L), kant);
        e.position.set((q * r.w) / 2, r.h / 2 - 0.1, r.len / 2);
        e.rotation.x = deck.rotation.x;
        g.add(e);
      }
      g.position.set(r.x, 0.14 + (r.y0 ? r.y0 - 0.12 : 0), r.z);
      g.rotation.y = r.yaw;
      grp.add(g);
    }
    return grp;
  }
}

const SIDE = 5;
/** Та же hash11, что в шейдере асфальта: цвет фонаря и пятна под ним должны совпадать. */
function frac11(p: number) {
  const f = Math.fround;
  p = f(p * 0.1031);
  p = p - Math.floor(p);
  p *= p + 33.33;
  p *= p + p;
  return p - Math.floor(p);
}
