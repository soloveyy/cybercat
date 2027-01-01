import * as THREE from 'three';
import { GRID, HEX, NO_REFLECT, PITCH, col } from '../config';
import { type Dict, T } from '../i18n';
import { clamp, rng, smooth } from '../core/util';
import { glowMaterial } from '../render/glsl';
import { type ZoneId, zoneOf } from '../world/district';
import type { CityMap } from '../world/map';
import { armorMaterial } from '../player/materials';
import { CARGO, type Cargo } from './cargo';

/** y и via есть у крыш: высота и путь по пандусу. */
export interface Stop { x: number; z: number; y?: number; via?: [number, number][]; a: [number, number]; b: [number, number]; side: [number, number]; /** Название на текущем языке. Пустое нигде не рисуется. */ name: () => string }
export interface Offer { stop: Stop; dest: Stop; /** Номер вещи в T.cargo, у заказа урока −1. */ item: number; cargo: Cargo; client: Client | Hero; dist: number; pay: number; time: number; /** Номер главы, если клиент сюжетный. */ story?: number }
export interface Result { offer: Offer; pay: number; tip: number; style: number; total: number; ratio: number; combo: number; bonus: number; mood: Mood }
/** ok — доволен, calm — злился, но его успокоили мурчанием, angry — так и остался злым. */
export type Mood = 'ok' | 'calm' | 'angry';
/** Доля оплаты в зависимости от настроения клиента. */
const SHARE: Record<Mood, number> = { ok: 1, calm: 1.15, angry: 0.5 };

type Client = keyof Dict['clients'];
/** Сюжетные клиенты: у них свои имя и посылка. */
export type Hero = keyof Dict['story'];
const CLIENTS: readonly Client[] = ['halina', 'hacker', 'smok', 'dj', 'barista', 'boris', 'nowak', 'grandma', 'piwnica', 'twins', 'captain', 'basement'];
/** Кто заказал и что внутри — на текущем языке. */
export const clientOf = (o: Offer) => (o.story === undefined ? T.clients[o.client as Client] : T.story[o.client as Hero].name);
export const itemOf = (o: Offer) => (o.story === undefined ? (o.item < 0 ? T.lessonItem : (T.cargo[o.cargo].items as readonly string[])[o.item]) : T.story[o.client as Hero].item);

export const REACH = 9;
/** Цвет сюжетных заказов. */
export const GOLD = '#ffd23e';
/** Цвет ночного зрения. */
export const NIGHT = '#5dff93';
/** Сколько секунд клиент ещё ждёт после конца таймера. */
export const LATE = 20;

/** Заказы смены: три предложения на карте, потом один адрес и таймер. */
export class Orders {
  readonly group = new THREE.Group();
  offers: Offer[] = [];
  current: Offer | null = null;
  left = 0;
  combo = 0;
  done = 0;
  failed = 0;
  style = 0;
  /** Целость посылки: падает от аварий и уменьшает оплату. */
  intact = 1;
  /** Время вышло, но клиент ещё ждёт и злится. */
  late = false;
  route: [number, number][] = [];
  /** Маршрут сейчас идёт короткой дорогой ночного зрения. */
  cut = false;
  /** Ночное зрение предлагает путь короче обычного. */
  scout: (p: THREE.Vector3, t: Stop, usual: [number, number][]) => [number, number][] | null = () => null;
  /** Встреча у двери: настроение клиента или null, пока разговор не окончен. */
  greet: (dt: number, o: Offer, here: boolean) => Mood | null = () => 'ok';
  private met = false;
  /** Испытание ведёт своим путём, а не по дорогам. */
  track: [number, number][] | null = null;
  /** Помощники: запас времени, множитель чаевых, доплата за крыши и терпение клиента. */
  slack = 1;
  tips = 1;
  roofPay = 1;
  wait = 1;
  /** Урок: заказ не остывает. */
  calm = false;
  /** Чужая цель для навигатора: ворота гонки. Пока она есть, заказы скрыты. */
  guide: Stop | null = null;
  /** Даёт сюжету заменить одно из предложений. */
  decorate: (o: Offer[]) => void = () => {};
  private stops: Stop[] = [];
  private roofs: Stop[] = [];
  private r = rng((Date.now() % 100000) + 1);
  private beacons: Beacon[] = [];
  private chev: THREE.InstancedMesh;
  private parcel: THREE.Mesh;
  private fly = { t: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), follow: false };
  private routeT = 0;

  constructor(private map: CityMap) {
    let n = 0;
    for (let i = -GRID; i <= GRID; i++)
      for (let j = -GRID; j <= GRID; j++)
        for (const [di, dj] of [[1, 0], [0, 1]]) {
          if (!map.hasNode(i, j) || !map.hasNode(i + di, j + dj)) continue;
          for (const s of [-1, 1]) {
            const o = 7 * s, x = (i + di / 2) * PITCH + (di ? 0 : o), z = (j + dj / 2) * PITCH + (dj ? 0 : o);
            const shop = n++ % T.shops.length;
            this.stops.push({ x, z, a: [i, j], b: [i + di, j + dj], side: di ? [0, s] : [s, 0], name: () => T.shops[shop] });
          }
        }
    this.roofs = map.roofs.map((f, i) => ({ ...f, name: () => T.depot(i + 1) }));
    for (let k = 0; k < 3; k++) {
      const b = new Beacon();
      this.beacons.push(b);
      this.group.add(b.group);
    }
    // Маршрут: две дорожки стрелок по бокам от колёс. Одну по центру кот закрывал бы собой.
    const wing = (k: number) => new THREE.Shape([[2.35, 0], [1.2, 0.95], [1.2, 1.75], [2.35, 0.8]].map(([x, y]) => new THREE.Vector2(x * k, y)));
    const g = new THREE.ShapeGeometry([wing(1), wing(-1)]).rotateX(-Math.PI / 2 + 0.1).rotateY(Math.PI);
    const N = 30, t = new Float32Array(N * 3).fill(1);
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    this.chev = new THREE.InstancedMesh(g, glowMaterial('c = uCol * vC.x;', { uCol: { value: new THREE.Color() } }, { side: THREE.DoubleSide }), N);
    this.chev.frustumCulled = false;
    this.chev.layers.set(NO_REFLECT);
    this.parcel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), armorMaterial(1, 1, 8, 9));
    this.parcel.visible = false;
    this.group.add(this.chev, this.parcel);
  }

  /** Одинаковое зерно даёт одинаковые заказы: нужно для гонки с призраком. */
  seed(n: number) {
    this.r = rng(n);
  }
  reset(p: THREE.Vector3) {
    this.current = this.guide = null;
    this.late = this.met = this.cut = false;
    this.combo = this.done = this.failed = this.style = 0;
    this.offers = [];
    this.refill(p, true);
  }
  get accent() {
    return this.guide ? HEX.amber : this.current ? HEX.magenta : HEX.cyan;
  }

  /** Цвет стрелок и линии на карте. */
  get trail() {
    return this.cut ? HEX.orange : this.accent;
  }
  /** Пересчитать маршрут на следующем кадре. */
  refresh() {
    this.routeT = 0;
  }

  private pick<T>(a: readonly T[]) {
    return a[Math.floor(this.r() * a.length)];
  }
  private near(x: number, z: number, a: number, b: number, avoid: Stop[] = []) {
    const list = this.stops.filter((s) => {
      const d = Math.abs(s.x - x) + Math.abs(s.z - z);
      return d >= a && d <= b && !avoid.some((o) => Math.abs(o.x - s.x) + Math.abs(o.z - s.z) < 60);
    });
    return list.length ? this.pick(list) : this.pick(this.stops);
  }
  /** Случайная точка у дороги на расстоянии a–b от p. zone — желательно в этом районе. */
  somewhere(p: THREE.Vector3, a: number, b: number, zone?: ZoneId) {
    const home = this.stops.filter((s) => {
      const d = Math.abs(s.x - p.x) + Math.abs(s.z - p.z);
      return zoneOf(s.x, s.z) === zone && d >= a && d <= b * 1.4;
    });
    if (home.length) return this.pick(home);
    return this.near(p.x, p.z, a, b, this.offers.map((o) => o.stop));
  }
  private refill(p: { x: number; z: number }, first = false) {
    const ranges = [[180, 280], [290, 420], [430, 620]];
    this.offers = [];
    for (let k = 0; k < 3; k++) {
      const stop = this.near(p.x, p.z, first && !k ? 50 : 70, first && !k ? 120 : 260, this.offers.map((o) => o.stop));
      // Иногда клиент ждёт на крыше депо.
      const top = this.done > 0 && this.r() < 0.24 ? this.roofs.filter((q) => Math.abs(q.x - stop.x) + Math.abs(q.z - stop.z) > 150).sort((p, q) => Math.abs(p.x - stop.x) + Math.abs(p.z - stop.z) - Math.abs(q.x - stop.x) - Math.abs(q.z - stop.z))[0] : undefined;
      const dest = top ?? this.near(stop.x, stop.z, ranges[k][0], ranges[k][1]);
      const dist = Math.abs(dest.x - stop.x) + Math.abs(dest.z - stop.z);
      // Первый заказ смены простой, дальше особые грузы попадаются всё чаще.
      const cargo: Cargo = this.done && this.r() < 0.35 + k * 0.2 ? this.pick(['soup', 'glass', 'bomb', 'fuel'] as const) : 'plain', c = CARGO[cargo];
      this.offers.push({ stop, dest, item: Math.floor(this.r() * T.cargo[cargo].items.length), cargo, client: this.pick(CLIENTS), dist, pay: Math.round((18 + dist * 0.24) * c.pay * (top ? 1.5 * this.roofPay : 1) * (zoneOf(dest.x, dest.z) === 'huta' ? 1.25 : 1)), time: Math.round((top ? 18 : 9) + dist / (cargo === 'soup' ? 12 : 13.5)) });
    }
    this.decorate(this.offers);
    this.show();
  }
  /** Кот уже у клиента, идёт разговор. */
  get arrived() {
    return this.met;
  }
  /** Единственный заказ между двумя точками: для урока. */
  only(from: { x: number; z: number }, to: { x: number; z: number }, client: Client) {
    const at = (p: { x: number; z: number }) => this.stops.reduce((a, s) => (Math.hypot(s.x - p.x, s.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? s : a));
    const stop = at(from), dest = at(to), dist = Math.abs(dest.x - stop.x) + Math.abs(dest.z - stop.z);
    this.offers = [{ stop, dest, item: -1, cargo: 'plain', client, dist, pay: 80, time: 60 }];
    this.show();
  }
  /** Счёт доставок с нуля и новые заказы рядом: конец урока. */
  fresh(p: { x: number; z: number }) {
    this.done = this.combo = this.failed = this.style = 0;
    this.refill(p, true);
  }
  /** Ближайшая крыша, но не вплотную к точке s. */
  roofNear(s: Stop) {
    const d = (q: Stop) => Math.abs(q.x - s.x) + Math.abs(q.z - s.z);
    return this.roofs.filter((q) => d(q) > 130).sort((a, b) => d(a) - d(b))[0];
  }
  /** Груз потерян: взрыв или кража. */
  lose(p: THREE.Vector3) {
    if (!this.current) return;
    this.current = null;
    this.late = this.met = false;
    this.combo = this.style = 0;
    this.failed++;
    this.refill(p);
  }
  private show() {
    this.beacons.forEach((b, i) => {
      const s = this.current ? (i ? null : this.current.dest) : this.offers[i]?.stop;
      b.group.visible = !!s;
      const o = this.current ?? this.offers[i];
      if (s) b.place(s.x, s.z, s.y ?? this.map.heightAt(s.x, s.z), o?.story !== undefined ? GOLD : this.accent);
    });
    this.routeT = 0;
  }
  /** Куда сейчас ведёт навигатор. */
  target(p: THREE.Vector3): Stop {
    if (this.guide) return this.guide;
    if (this.current) return this.current.dest;
    return this.offers.reduce((a, o) => (Math.hypot(o.stop.x - p.x, o.stop.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? o.stop : a), this.offers[0].stop);
  }

  update(dt: number, t: number, p: THREE.Vector3, ev: { pickup(o: Offer): void; deliver(r: Result): void; late(o: Offer): void; fail(o: Offer): void }) {
    this.beacons.forEach((b, i) => {
      b.update(t, p);
      b.group.visible = !this.guide && (this.current ? !i : !!this.offers[i]);
    });
    (this.chev.material as THREE.ShaderMaterial).uniforms.uCol.value.copy(col(this.trail, this.cut ? 2 : 1.5));
    const inside = (s: Stop) => Math.hypot(s.x - p.x, s.z - p.z) < REACH && (!s.y || p.y > s.y - 1);
    if (this.guide) {
      // Идёт гонка: заказы ждут.
    } else if (this.current) {
      const o = this.current, here = inside(o.dest);
      if (here) this.met = true;
      else if (!this.met && !this.calm) this.left -= dt;
      const mood = this.met ? this.greet(dt, o, here) : null;
      if (mood) {
        const ratio = this.late ? 0 : clamp(this.left / o.time), combo = ++this.combo;
        const mult = 1 + Math.min(combo - 1, 8) * 0.15;
        const tip = Math.round(o.pay * ratio * 1.1 * this.tips), style = Math.round(this.style * 0.12);
        const total = Math.round((o.pay + tip + style) * mult * this.intact * SHARE[mood]);
        this.done++;
        this.toss(p, new THREE.Vector3(o.dest.x + o.dest.side[0] * 6, (o.dest.y ?? 0) + 1.1, o.dest.z + o.dest.side[1] * 6), false);
        this.current = null;
        this.late = this.met = false;
        if (mood === 'angry') this.combo = 0;
        const bonus = mood === 'angry' ? 4 : Math.max(7, Math.round(8 + o.dist / 30 - this.done * 0.7));
        this.refill(o.dest);
        ev.deliver({ offer: o, pay: o.pay, tip, style, total, ratio, combo, bonus, mood });
        this.style = 0;
      } else if (this.left <= 0 && !this.met && !this.late) {
        this.late = true;
        this.left = LATE * this.wait;
        ev.late(o);
      } else if (this.left <= 0 && !this.met) {
        this.current = null;
        this.late = false;
        this.combo = 0;
        this.failed++;
        this.style = 0;
        this.refill(p);
        ev.fail(o);
      }
    } else
      for (const o of this.offers)
        if (inside(o.stop)) {
          this.current = o;
          this.left = o.time * this.slack;
          this.late = this.met = false;
          this.style = 0;
          this.intact = 1;
          this.toss(new THREE.Vector3(o.stop.x + o.stop.side[0] * 6, 1.6, o.stop.z + o.stop.side[1] * 6), p, true);
          this.show();
          ev.pickup(o);
          break;
        }

    this.routeT -= dt;
    if (this.routeT <= 0) {
      this.routeT = 0.25;
      const t = this.target(p), v = t.via;
      if (this.track) this.route = this.track.map((q) => [...q]);
      else if (!v) this.route = rightLane([p.x, p.z], this.map.route(p.x, p.z, t));
      // На крышу ведём через пандус; кто уже наверху или на пандусе, тому прямо.
      else if (p.y > 4) this.route = [[t.x, t.z]];
      else if (p.y > 0.4 || Math.hypot(p.x - v[1][0], p.z - v[1][1]) < 13) this.route = [v[2], [t.x, t.z]];
      else this.route = [...rightLane([p.x, p.z], this.map.route(p.x, p.z, { ...t, x: v[0][0], z: v[0][1] })), v[1], v[2], [t.x, t.z]];
      const short = this.track ? null : this.scout(p, t, this.route);
      this.cut = !!short;
      if (short) this.route = short;
    }
    this.layChevrons(p, t);
    this.updateParcel(dt, p);
  }

  private toss(a: THREE.Vector3, b: THREE.Vector3, follow: boolean) {
    this.fly = { t: 0, from: a.clone(), to: b.clone(), follow };
    if (!follow) this.fly.from.y += 1.3;
    this.parcel.visible = true;
  }
  updateParcel(dt: number, p: THREE.Vector3) {
    const f = this.fly;
    if (f.t >= 1) return;
    f.t = Math.min(1, f.t + dt / (f.follow ? 0.42 : 0.8));
    if (f.follow) f.to.set(p.x, p.y + 1.2, p.z);
    this.parcel.position.lerpVectors(f.from, f.to, f.t);
    this.parcel.position.y += Math.sin(f.t * Math.PI) * 2.2;
    this.parcel.rotation.set(f.t * 7, f.t * 5, 0);
    if (f.t >= 1) this.parcel.visible = false;
  }

  private layChevrons(p: THREE.Vector3, t: number) {
    const pts: [number, number][] = [[p.x, p.z], ...this.route], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const tint = this.chev.geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute;
    let n = 0, run = 0, next = 2.2, y = p.y;
    const step = 4.6;
    for (let i = 0; i < pts.length - 1 && n < 30; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      while (next <= run + L && n < 30) {
        const k = (next - run) / L, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        y = this.map.heightAt(x, z, y + 1.6);
        m.compose(new THREE.Vector3(x, y + 0.08, z), q.setFromAxisAngle(up, Math.atan2(bx - ax, bz - az)), one);
        this.chev.setMatrixAt(n, m);
        const w = 0.4 + 0.75 * Math.max(0, Math.sin(t * 8 - n * 0.9)) ** 2;
        tint.setXYZ(n, w * clamp(1.15 - n / 30) * clamp(next / 5, 0.45, 1), 0, 0);
        n++;
        next += step;
      }
      run += L;
    }
    this.chev.count = n;
    this.chev.instanceMatrix.needsUpdate = true;
    tint.needsUpdate = true;
  }
}

/** Сдвигает маршрут с оси дороги в правую полосу: на оси стоят опоры монорельса. */
export function rightLane(from: [number, number], pts: [number, number][]): [number, number][] {
  const o = 3.6;
  const right = (a: [number, number], b: [number, number]): [number, number] => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    return Math.abs(dx) > Math.abs(dz) ? [0, Math.sign(dx)] : [-Math.sign(dz), 0];
  };
  return pts.map((p, i) => {
    if (i === pts.length - 1) return p;
    const a = right(i ? pts[i - 1] : from, p), b = right(p, pts[i + 1]);
    return [p[0] + (a[0] || b[0]) * o, p[1] + (a[1] || b[1]) * o];
  });
}

/** Столб света над точкой. */
export class Beacon {
  readonly group = new THREE.Group();
  private c = new THREE.Color();
  /** Яркость стенки: изнутри она гаснет, чтобы не слепить. */
  private k = { value: 1 };
  private box: THREE.Mesh;
  constructor() {
    const u = { uCol: { value: this.c }, uK: this.k };
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(REACH - 0.6, REACH - 0.6, 5.5, 48, 1, true).translate(0, 2.75, 0), glowMaterial(/* glsl */ `
      float h = vUv.y; float s = smoothstep(.5,.0,abs(fract(vUv.x*24.0 + h*2.0 - uTime*.5)-.5)-.22);
      c = uCol*(safePow(1.0-h,2.6)*(.22 + .55*s) + smoothstep(.03,.0,h)*2.0)*uK;`, u, { side: THREE.DoubleSide }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 130, 20, 1, true).translate(0, 65, 0), glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition-vW); float e = safePow(abs(dot(normalize(vN),V)),2.0);
      c = uCol*e*(.55*safePow(1.0-vUv.y,1.3))*(.75+.25*sin(vW.y*.9-uTime*7.0)) * smoothstep(3.0,14.0,distance(vW.xz,cameraPosition.xz));`, u, { side: THREE.DoubleSide }));
    this.box = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition-vW); c = uCol*(.35 + 2.2*safePow(1.0-abs(dot(normalize(vN),V)),2.0));`, u));
    this.box.position.y = 3.4;
    this.group.add(wall, beam, this.box);
  }
  place(x: number, z: number, y: number, hex: string) {
    this.group.position.set(x, y, z);
    this.c.copy(col(hex, 1.5));
  }
  update(t: number, p?: THREE.Vector3) {
    if (p) this.k.value = 0.16 + 0.84 * smooth(REACH * 0.75, REACH * 1.7, Math.hypot(p.x - this.group.position.x, p.z - this.group.position.z));
    this.box.rotation.y = t * 1.8;
    this.box.position.y = 3.4 + Math.sin(t * 2.4) * 0.25;
  }
}
