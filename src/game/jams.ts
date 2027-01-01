import * as THREE from 'three';
import { GRID, NO_REFLECT, PITCH, col } from '../config';
import { canvas, canvasTexture } from '../core/util';
import { boxAt, merge, tint } from '../core/geo';
import type { Obstacle } from '../player/vehicle';
import { edgeKey } from '../world/map';
import { tramStreet } from '../world/trams';
import type { Game } from './ctx';

/** Половина закрытого участка: заграждения стоят у перекрёстков. */
const HALF = PITCH / 2 - 17, BOARDS = [-7.7, -2.6, 2.6, 7.7];

/** Аварии: разбитые машины, заграждения, объезд. Машинам дороги нет, скутер протиснется. */
export class Jams {
  readonly group = new THREE.Group();
  /** Урок, призрак и заезд дня: улицы открыты. */
  off = false;
  /** Закрытый участок для карты: x0, z0, x1, z1. */
  line: [number, number, number, number] | null = null;
  onStart: () => void = () => {};
  onThrough: () => void = () => {};
  private at = { x: 0, z: 0, alongZ: false };
  private boards: Obstacle[] = [];
  private rows: THREE.Group[] = [];
  private lamp = new THREE.MeshBasicMaterial();
  private wait = 0;
  private t = 0;
  private side = 0;
  private paid = false;
  private wrecks: { x: number; z: number }[] = [];

  constructor(private g: Game) {
    const dark = new THREE.Color(0.04, 0.04, 0.05), red = new THREE.Color(0.62, 0.05, 0.03), white = new THREE.Color(0.75, 0.75, 0.78);
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.5 });
    const [c, x] = canvas(512, 224);
    x.fillStyle = '#160500';
    x.fillRect(0, 0, 512, 224);
    x.strokeStyle = x.fillStyle = '#ff9a2a';
    x.lineWidth = 8;
    x.strokeRect(10, 10, 492, 204);
    x.textAlign = 'center';
    x.font = '800 92px "Tektur Variable", sans-serif';
    x.fillText('OBJAZD', 256, 104);
    x.font = '700 44px "Tektur Variable", sans-serif';
    x.fillText('WYPADEK  迂回', 256, 178);
    const sign = new THREE.MeshBasicMaterial({ map: canvasTexture(c), color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide });
    for (let e = 0; e < 2; e++) {
      const row = new THREE.Group(), parts: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
      for (const b of BOARDS) {
        for (const s of [-1.05, 1.05]) parts.push(tint(boxAt(0.09, 1.1, 0.09, b + s, 0.55, 0), dark), tint(boxAt(0.14, 0.08, 0.8, b + s, 0.04, 0), dark));
        for (let q = 0; q < 6; q++) for (const y of [0.52, 0.92]) parts.push(tint(boxAt(0.44, 0.26, 0.06, b - 1.1 + q * 0.44, y, 0), (q + (y > 0.7 ? 1 : 0)) % 2 ? red : white));
        for (const s of [-1.05, 1.05]) lamps.push(tint(boxAt(0.17, 0.2, 0.17, b + s, 1.2, 0), new THREE.Color(1, 1, 1)));
      }
      for (const s of [-1, 1]) parts.push(tint(boxAt(0.14, 4.6, 0.14, s * 10.6, 2.3, 0), dark));
      parts.push(tint(boxAt(21.2, 0.12, 0.12, 0, 4.6, 0), dark));
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.84), sign);
      plate.position.set(0, 5.6, 0);
      plate.rotation.y = e ? 0 : Math.PI;
      row.add(new THREE.Mesh(merge(parts), solid), new THREE.Mesh(merge(lamps), this.lamp), plate);
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(24, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowDot(), color: col('#ff8a1f', 0.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      wash.position.y = 0.04;
      wash.layers.set(NO_REFLECT);
      row.add(wash);
      this.rows.push(row);
      this.group.add(row);
      for (let k = 0; k < BOARDS.length; k++) this.boards.push({ x: 0, z: 0, yaw: 0, hw: 1.15, hl: 0.1, h: 1.05, vx: 0, vz: 0, bump: () => {} });
    }
    this.group.visible = false;
  }
  get active() {
    return !!this.line;
  }
  get near(): Obstacle[] {
    return this.line ? this.boards : [];
  }
  reset() {
    this.clear();
    this.wait = 14 + Math.random() * 14;
  }
  clear() {
    this.line = null;
    this.group.visible = false;
    this.g.city.map.closed.clear();
    this.g.traffic.closed = this.g.city.map.closed;
    this.wait = 28 + Math.random() * 30;
  }

  /** Подбирает улицу поблизости, где никого не ждут. */
  start(force = false) {
    const { car, city, orders, traffic } = this.g, map = city.map;
    const goals = [...orders.offers.map((o) => o.stop), ...(orders.current ? [orders.current.dest] : [])];
    for (let k = 0; k < 40; k++) {
      const alongZ = Math.random() < 0.5, i = Math.floor(Math.random() * (2 * GRID + (alongZ ? 1 : 0))) - GRID, j = Math.floor(Math.random() * (2 * GRID + (alongZ ? 0 : 1))) - GRID;
      const di = alongZ ? 0 : 1, dj = alongZ ? 1 : 0;
      if (!map.hasNode(i, j) || !map.hasNode(i + di, j + dj) || tramStreet(i, j, di, dj)) continue;
      const x = (i + di / 2) * PITCH, z = (j + dj / 2) * PITCH, d = Math.hypot(x - car.pos.x, z - car.pos.z);
      if (d < 75 || d > 170) continue;
      const inside = (p: { x: number; z: number }, m: number) => Math.abs(p.x - x) < (alongZ ? 14 : PITCH / 2 + m) && Math.abs(p.z - z) < (alongZ ? PITCH / 2 + m : 14);
      if (goals.some((q) => inside(q, 4)) || map.ramps.some((r) => inside(r, 10)) || inside(car.pos, 20)) continue;
      this.at = { x, z, alongZ };
      this.line = alongZ ? [x, z - HALF, x, z + HALF] : [x - HALF, z, x + HALF, z];
      map.closed.add(edgeKey(i, j, i + di, j + dj));
      traffic.vacate(i, j, di, dj);
      this.rows.forEach((row, e) => {
        const s = e ? 1 : -1;
        row.position.set(x + di * HALF * s, 0, z + dj * HALF * s);
        row.rotation.y = alongZ ? 0 : Math.PI / 2;
        BOARDS.forEach((b, q) => {
          const o = this.boards[e * BOARDS.length + q];
          o.x = row.position.x + (alongZ ? b : 0);
          o.z = row.position.z + (alongZ ? 0 : -b);
          o.yaw = row.rotation.y;
        });
      });
      this.wrecks = traffic.pileup(x, z, alongZ ? 0 : Math.PI / 2, force ? 2 : 2 + Math.round(Math.random()), car.pos);
      this.group.visible = true;
      this.t = this.side = 0;
      this.paid = false;
      this.onStart();
      return true;
    }
    return false;
  }

  update(dt: number) {
    const { car, fx, time, orders } = this.g;
    if (!this.line) {
      if (this.off || orders.done < 1) return;
      this.wait -= dt;
      if (this.wait <= 0 && !this.start()) this.wait = 3;
      return;
    }
    this.t += dt;
    const blink = Math.sin(time * 7) > 0 ? 1 : 0.12;
    this.lamp.color.setRGB(9 * blink, 3.4 * blink, 0.3);
    const { x, z, alongZ } = this.at, d = Math.hypot(x - car.pos.x, z - car.pos.z);
    if (d > 185 || (this.t > 55 && d > 120)) return this.clear();
    if (d < 130) for (const w of this.wrecks) if (Math.random() < dt * 16) fx.emit(w.x + (Math.random() - 0.5) * 0.8, 1.1, w.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.5, 1.3 + Math.random(), 0, 0.2, 0.15, 0.13, 1.7, 0.9, -0.6);
    // Проехал участок насквозь.
    const al = alongZ ? car.pos.z - z : car.pos.x - x, la = Math.abs(alongZ ? car.pos.x - x : car.pos.z - z);
    if (la > 16 || Math.abs(al) > HALF + 6) this.side = 0;
    else if (Math.abs(al) > HALF - 3) {
      const s = Math.sign(al);
      if (this.side && this.side !== s && !this.paid) (this.paid = true), this.onThrough();
      this.side ||= s;
    }
  }
}

/** Мягкое пятно света. */
function glowDot() {
  const [c, g] = canvas(64, 64), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.5, '#555');
  r.addColorStop(1, '#000');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return canvasTexture(c);
}
