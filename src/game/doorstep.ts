import * as THREE from 'three';
import { HEX, NO_REFLECT, neonMat } from '../config';
import { merge, tint } from '../core/geo';
import { T } from '../i18n';
import { en } from '../i18n/en';
import { canvas, clamp, damp, wrapAngle } from '../core/util';
import type { Moment } from './clients';
import type { Game } from './ctx';
import type { Mood, Offer } from './orders';

type Kind = 'human' | 'robot' | 'cat';
interface Look { kind: Kind; coat: string; hair: string; trim: string; skin: string; size?: number; bun?: boolean }
const LOOKS: { [K in Offer['client']]?: Partial<Look> } = {
  halina: { coat: '#6d2b52', hair: '#cfc6d6', trim: HEX.magenta, bun: true, size: 0.92 },
  grandma: { coat: '#4a5160', hair: '#e2dde8', trim: HEX.ember, bun: true, size: 1.24 },
  barista: { kind: 'robot', coat: '#7c5a3a', trim: HEX.cyan },
  boris: { kind: 'cat', coat: '#1d2432', hair: '#8c95a6', trim: '#ff2d55', skin: '#8c95a6', size: 0.86 },
  smok: { coat: '#23402f', hair: '#8a5a2c', trim: '#19ffb2' },
  hacker: { coat: '#15171f', hair: '#1a1d29', trim: '#19ffb2' },
  dj: { coat: '#2b1650', hair: '#00a5c9', trim: HEX.cyan },
  nowak: { coat: '#39404f', hair: '#2a211d', trim: HEX.amber },
  captain: { coat: '#1c3658', hair: '#d8d2c8', trim: HEX.amber, size: 1.05 },
};
const COATS = ['#5a2433', '#1f4a52', '#54431d', '#3a2b5e', '#2c4a2e'], HAIRS = ['#2b1a12', '#8f2f18', '#15151c', '#7a35e0'], SKINS = ['#c98f6d', '#e0b08e', '#8a5a3e', '#b87a58'], TRIMS = [HEX.magenta, HEX.cyan, HEX.ember, HEX.amber];

/** Кто не описан в LOOKS, того одеваем по имени. Имя всегда английское, чтобы клиент выглядел одинаково на всех языках. */
function look(who: Offer['client']): Look {
  let h = 7;
  for (const c of who === 'zofia' ? en.story.zofia.name : en.clients[who]) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { kind: 'human', coat: COATS[h % 5], hair: HAIRS[(h >> 3) % 4], trim: TRIMS[(h >> 5) % 4], skin: SKINS[(h >> 7) % 4], ...LOOKS[who] };
}

/** Материалы бровей по цвету волос: клиенты меняются часто, а цветов мало. */
const browMats = new Map<string, THREE.MeshStandardMaterial>();
const browMat = (hex: string) => browMats.get(hex) ?? browMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 })).get(hex)!;
const lipMat = new THREE.MeshStandardMaterial({ color: '#6b2430', roughness: 0.6 });
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });

/** Клиент у двери: пальто с неоновой каймой, живые руки и брови. */
function person(l: Look) {
  const g = new THREE.Group(), c = (h: string, k = 1) => new THREE.Color(h).multiplyScalar(k), coat = c(l.coat, 1.25), deep = c(l.coat, 0.5), dark = c('#1b1d26'), skin = c(l.skin, 0.5), hair = c(l.hair, 0.6);
  const cap = (r: number, L: number) => new THREE.CapsuleGeometry(r, L, 4, 12), ball = (r: number, a = 18, b = 14) => new THREE.SphereGeometry(r, a, b);
  const coatShape = new THREE.LatheGeometry([[0.001, 0.52], [0.31, 0.5], [0.3, 0.62], [0.235, 0.98], [0.225, 1.12], [0.245, 1.3], [0.225, 1.42], [0.12, 1.5], [0.085, 1.53], [0.001, 1.53]].map(([x, y]) => new THREE.Vector2(x, y)), 26).scale(1, 1, 0.74);
  const still = [
    tint(cap(0.075, 0.46).translate(0.105, 0.36, 0), dark), tint(cap(0.075, 0.46).translate(-0.105, 0.36, 0), dark),
    tint(ball(0.1).scale(0.86, 0.62, 1.5).translate(0.105, 0.07, 0.05), dark), tint(ball(0.1).scale(0.86, 0.62, 1.5).translate(-0.105, 0.07, 0.05), dark),
    tint(coatShape, coat), tint(new THREE.TorusGeometry(0.115, 0.048, 8, 22).rotateX(Math.PI / 2).scale(1.05, 1, 0.95).translate(0, 1.5, 0), c(l.trim, 0.32)),
    // Лацканы, пояс с пряжкой, карманы и сумка через плечо.
    ...[-1, 1].map((s) => tint(new THREE.BoxGeometry(0.075, 0.34, 0.016).rotateZ(s * 0.3).rotateX(-0.1).translate(s * 0.072, 1.29, 0.176), deep)),
    tint(new THREE.TorusGeometry(0.238, 0.021, 8, 36).rotateX(Math.PI / 2).scale(1, 1.5, 0.76).translate(0, 1.0, 0), dark), tint(new THREE.BoxGeometry(0.062, 0.06, 0.022).translate(0, 1.0, 0.186), c('#b9a06a')),
    ...[-1, 1].map((s) => tint(new THREE.BoxGeometry(0.105, 0.024, 0.03).rotateY(s * 0.5).translate(s * 0.165, 0.86, 0.158), deep)),
    tint(new THREE.BoxGeometry(0.1, 0.24, 0.25).translate(-0.31, 0.78, -0.03), dark), tint(new THREE.TorusGeometry(0.4, 0.013, 6, 40).scale(0.72, 1, 0.52).rotateZ(-0.52).translate(-0.02, 1.14, 0), dark),
  ];
  g.add(new THREE.Mesh(merge(still.map((x) => x.toNonIndexed())), cloth));
  // Кайма пальто и застёжка светятся.
  const glow = merge([new THREE.TorusGeometry(0.305, 0.011, 6, 44).rotateX(Math.PI / 2).scale(1, 1, 0.74).translate(0, 0.53, 0), new THREE.CylinderGeometry(0.009, 0.009, 0.78, 6).rotateX(-0.055).translate(0.035, 1.0, 0.192)].map((x) => x.toNonIndexed()));
  g.add(new THREE.Mesh(glow, neonMat(l.trim, 2.2)));

  const head = new THREE.Group();
  head.position.y = 1.55;
  const parts: THREE.BufferGeometry[] = [], add = (x: THREE.BufferGeometry, k: THREE.Color) => parts.push(tint(x.toNonIndexed(), k));
  if (l.kind === 'robot') {
    add(new THREE.CapsuleGeometry(0.135, 0.09, 6, 20).translate(0, 0.17, 0), c('#c9ced8'));
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6).translate(0, 0.42, 0), dark);
    add(ball(0.13).scale(0.98, 0.72, 0.5).translate(0, 0.18, 0.085), c('#0b0e13'));
  } else {
    add(ball(0.148, 24, 18).scale(0.93, 1.1, 0.98).translate(0, 0.17, 0), skin);
    if (l.kind === 'cat') {
      for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.06, 0.13, 12).rotateZ(-s * 0.3).translate(s * 0.088, 0.345, 0), skin);
      add(ball(0.055).scale(1.35, 0.8, 0.9).translate(0, 0.115, 0.125), c('#dfe3ea'));
      add(ball(0.016).translate(0, 0.142, 0.172), c('#ff7f8e'));
    } else {
      add(ball(0.158, 24, 18).scale(0.98, 1.0, 1.0).translate(0, 0.222, -0.028), hair);
      add(ball(0.02).scale(0.9, 1.2, 1.1).translate(0, 0.15, 0.145), skin);
      for (const s of [-1, 1]) add(ball(0.03).scale(0.6, 1, 0.8).translate(s * 0.138, 0.16, 0), skin);
      if (l.bun) add(ball(0.075).translate(0, 0.4, -0.06), hair);
    }
  }
  if (l.kind !== 'robot') for (const s of [-1, 1]) add(ball(0.021).scale(1, 1.12, 0.6).translate(s * 0.052, 0.178, 0.131), c('#f4efe9')), add(ball(0.0125).translate(s * 0.052, 0.177, 0.1425), c('#0c0a10'));
  head.add(new THREE.Mesh(merge(parts), cloth));
  // Брови, а у робота глаза: ими играется настроение.
  const brows = [-1, 1].map((s) => {
    const m = new THREE.Mesh(l.kind === 'robot' ? new THREE.CapsuleGeometry(0.013, 0.036, 4, 10).rotateZ(Math.PI / 2) : new THREE.CapsuleGeometry(0.0085, 0.043, 4, 8).rotateZ(Math.PI / 2), l.kind === 'robot' ? neonMat(l.trim, 3) : browMat(l.hair));
    m.position.set(s * 0.053, l.kind === 'robot' ? 0.19 : 0.218, l.kind === 'robot' ? 0.152 : 0.138);
    m.userData.y = m.position.y;
    head.add(m);
    return m;
  });
  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0062, 6, 14, Math.PI), l.kind === 'robot' ? neonMat(l.trim, 3) : lipMat);
  lips.position.set(0, 0.092, l.kind === 'cat' ? 0.172 : 0.141);
  head.add(lips);
  g.add(head);

  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group(), fore = new THREE.Group();
    a.position.set(s * 0.235, 1.4, 0);
    a.add(new THREE.Mesh(tint(cap(0.062, 0.2).translate(0, -0.14, 0), coat), cloth));
    fore.position.y = -0.29;
    fore.add(new THREE.Mesh(merge([tint(cap(0.052, 0.17).translate(0, -0.11, 0).toNonIndexed(), coat), tint(ball(0.052, 12, 10).scale(0.9, 1.15, 0.8).translate(0, -0.255, 0).toNonIndexed(), l.kind === 'robot' ? c('#c9ced8') : skin)]), cloth));
    fore.add(new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.008, 6, 20).rotateX(Math.PI / 2).translate(0, -0.195, 0), neonMat(l.trim, 2.2)));
    a.add(fore);
    g.add(a);
    return { a, fore, s };
  });
  g.scale.setScalar(1.06 * (l.size ?? 1));
  return { g, head, brows, lips, arms };
}

/** Голографический значок над головой. */
function badge(kind: 'mad' | 'love') {
  const [c, g] = canvas(192, 192), col = kind === 'mad' ? '#ff3a24' : '#ff7fd0';
  g.translate(96, 88);
  g.fillStyle = 'rgba(11,14,19,.82)';
  g.strokeStyle = col;
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(-74, -74, 148, 136, 26);
  g.moveTo(-18, 62);
  g.lineTo(0, 88);
  g.lineTo(18, 62);
  g.fill();
  g.stroke();
  g.fillStyle = g.strokeStyle = col;
  if (kind === 'love') {
    g.beginPath();
    g.moveTo(0, 42);
    g.bezierCurveTo(-78, -8, -40, -62, 0, -24);
    g.bezierCurveTo(40, -62, 78, -8, 0, 42);
    g.fill();
  } else {
    // Знак злости из комиксов: четыре вздувшиеся дуги.
    g.lineWidth = 13;
    g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(12, -46);
      g.quadraticCurveTo(13, -13, 46, -12);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(0.62);
  s.layers.set(NO_REFLECT);
  return s;
}

type Phase = 'wait' | 'mad' | 'glad' | 'sulk';
/** Сколько секунд злой клиент стоит и ждёт извинений. */
const PATIENCE = 6;

/** Встреча у двери: клиент ждёт, машет, злится и оттаивает от мурчания. */
export class Doorstep {
  readonly group = new THREE.Group();
  calmed = 0;
  /** Во сколько раз быстрее успокаиваются клиенты. */
  soft = 1;
  private who: ReturnType<typeof person> | null = null;
  private at: Offer | null = null;
  private phase: Phase = 'wait';
  private t = 0;
  private k = 0;
  private purrT = 0;
  private told = false;
  /** Урок: клиент злится всегда, но ждёт сколько нужно. */
  lesson = false;
  /** Клиент говорит вслух. */
  onSay: (o: Offer, m: Moment) => void = () => {};
  private yaw = 0;
  private y = 0;
  private spot = { x: 0, z: 0 };
  private mad = badge('mad');
  private love = badge('love');

  constructor(private g: Game) {
    this.group.add(this.mad, this.love);
    g.orders.greet = (dt, o, here) => this.greet(dt, o, here);
  }
  reset() {
    this.leave();
    this.calmed = 0;
  }
  private leave() {
    this.at = null;
    this.k = 0;
    this.phase = 'wait';
    this.group.visible = false;
    this.g.hud.prompt('calm', '');
  }
  private arrive(o: Offer) {
    if (this.who) {
      this.group.remove(this.who.g);
      this.who.g.traverse((m) => m instanceof THREE.Mesh && m.geometry.dispose());
    }
    this.g.hud.charge('calm', 0);
    this.g.hud.prompt('calm', '');
    this.at = o;
    this.who = person(look(o.client));
    this.group.add(this.who.g);
    this.phase = 'wait';
    this.t = this.k = 0;
    const d = o.dest, { map, posts } = this.g.city;
    // Чуть в сторону от стены, чтобы стоять на свободном месте.
    for (const [along, out] of [[0, 5.7], [1.5, 5.7], [-1.5, 5.7], [3, 5.7], [-3, 5.7], [0, 4.6]]) {
      this.spot = { x: d.x + d.side[0] * out + d.side[1] * along, z: d.z + d.side[1] * out + d.side[0] * along };
      if (!map.blocked(this.spot.x, this.spot.z, (d.y ?? 0) + 0.5, 0.35) && !posts.some((q) => Math.hypot(q.x - this.spot.x, q.z - this.spot.z) < 0.9)) break;
    }
    this.y = map.heightAt(this.spot.x, this.spot.z, (d.y ?? 0) + 1);
    this.yaw = Math.atan2(-d.side[0], -d.side[1]);
    this.group.visible = true;
  }

  private greet(dt: number, o: Offer, here: boolean): Mood | null {
    const { orders, sound, hud, car, input, fx, fallen } = this.g;
    if (this.phase !== 'mad') {
      if (!this.lesson && (o.story !== undefined || (!orders.late && orders.intact >= 0.6))) return this.onSay(o, !orders.late && orders.left / o.time > 0.5 ? 'fast' : 'glad'), this.end('glad'), 'ok';
      this.phase = 'mad';
      this.t = this.k = 0;
      sound.play('grump');
      hud.pop(orders.late || this.lesson ? T.door.angry : T.door.mess, 'mid', 'red');
      hud.face('worried', 2);
      this.onSay(o, orders.late || this.lesson ? 'mad' : 'mess');
      // Клавиши клиент не назовёт, поэтому первый раз совет остаётся подписью.
      if (!this.told && !this.lesson) hud.hint(T.tips.calm), (this.told = true);
    }
    const slow = car.speed < 4, purr = here && slow && input.purr && !fallen;
    hud.prompt('calm', here ? (slow ? T.door.purr : T.door.stop) : '', slow ? 'Q' : '');
    if (purr) {
      this.k += (dt / 1.5) * this.soft;
      this.purrT -= dt;
      if (this.purrT <= 0) (this.purrT = 0.044), sound.play('purr', 0.6 + this.k * 0.5);
      if (Math.random() < dt * 16) fx.emit(this.spot.x + (Math.random() - 0.5) * 0.6, this.y + 1.5, this.spot.z + (Math.random() - 0.5) * 0.6, 0, 0.9, 0, 3.2, 0.7, 1.7, 0.9, 0.08, -0.4);
    } else this.k = Math.max(0, this.k - dt * 0.6);
    hud.charge('calm', this.k);
    if (this.k >= 1) {
      this.calmed++;
      fx.burst(30, this.spot.x, this.y + 1.6, this.spot.z, 2.6, [4, 0.9, 2.2], 0.05);
      return this.onSay(o, 'calm'), this.end('glad'), 'calm';
    }
    const away = Math.hypot(car.pos.x - o.dest.x, car.pos.z - o.dest.z) > 15;
    if (!this.lesson && (away || (this.t > PATIENCE && !purr))) return this.onSay(o, 'sulk'), this.end('sulk'), 'angry';
    return null;
  }
  private end(p: Phase) {
    this.phase = p;
    this.t = this.k = 0;
    this.g.hud.charge('calm', 0);
    this.g.hud.prompt('calm', '');
  }

  update(dt: number, t: number) {
    const { orders, car, city } = this.g, o = orders.current;
    if (o && o !== this.at) this.arrive(o);
    // Груз взорвался, украден или остыл: ждать больше нечего.
    if (!o && (this.phase === 'wait' || this.phase === 'mad') && this.at) return this.leave();
    if (!this.at || !this.who) return;
    this.t += dt;
    if (!o && this.t > 7) return this.leave();
    const { g, head, brows, lips, arms } = this.who, p = car.pos;
    let dx = p.x - this.spot.x, dz = p.z - this.spot.z, d = Math.hypot(dx, dz);
    // Отскакивает, если скутер едет прямо на него.
    if (d < 1.7 && Math.abs(p.y - this.y) < 1.5) {
      const nx = this.spot.x - (dx / (d || 1)) * (1.7 - d), nz = this.spot.z - (dz / (d || 1)) * (1.7 - d);
      if (!city.map.blocked(nx, nz, this.y + 0.5, 0.3)) (this.spot.x = nx), (this.spot.z = nz), (dx = p.x - nx), (dz = p.z - nz), (d = 1.7);
    }
    this.group.visible = d < 170;
    if (!this.group.visible) return;
    this.yaw += wrapAngle(Math.atan2(dx, dz) - this.yaw) * (1 - Math.exp(-5 * dt));
    // Пока опаздывают, злится уже издалека.
    const cross = this.phase === 'mad' || this.phase === 'sulk' || (this.phase === 'wait' && orders.late), glad = this.phase === 'glad', near = d < 45;
    const rage = this.phase === 'mad' ? 1 - this.k : cross ? 0.7 : 0;
    const hop = glad ? Math.abs(Math.sin(t * 7)) * 0.13 * clamp(2.4 - this.t) : this.phase === 'mad' ? Math.abs(Math.sin(t * 13)) * 0.035 * rage : 0;
    g.position.set(this.spot.x, this.y + hop, this.spot.z);
    g.rotation.set(rage * 0.07, this.yaw, Math.sin(t * 1.4) * 0.012);
    head.rotation.set(rage * 0.1 + Math.sin(t * 1.1) * 0.03, this.phase === 'sulk' ? Math.sin(t * 5.5) * 0.34 : 0, glad ? Math.sin(t * 3.2) * 0.1 : 0);
    for (const [i, b] of brows.entries()) {
      const s = i ? 1 : -1;
      b.rotation.z = damp(b.rotation.z, s * (cross ? 0.52 * Math.max(0.35, rage) : glad ? -0.3 : -0.06), 9, dt);
      b.position.y = (b.userData.y as number) + (cross ? -0.012 : glad ? 0.014 : 0);
    }
    lips.rotation.z = damp(lips.rotation.z, cross && rage > 0.35 ? 0 : Math.PI, 8, dt);
    lips.position.y = cross && rage > 0.35 ? 0.076 : 0.1;
    // Правая машет, у злого трясутся оба кулака.
    for (const { a, fore, s } of arms) {
      const wave = s > 0 && near && !cross, up = glad || wave;
      const az = cross ? s * 0.5 : up ? s * 2.35 : s * 0.1, ax = cross ? -0.75 + Math.sin(t * 15 + s) * 0.13 * rage : 0, fx2 = cross ? -1.75 + Math.sin(t * 15 + s) * 0.24 * rage : 0, fz = up ? Math.sin(t * (glad ? 11 : 6.5) + s) * 0.42 + s * 0.35 : s * 0.05;
      a.rotation.z = damp(a.rotation.z, az, 9, dt);
      a.rotation.x = damp(a.rotation.x, ax, 12, dt);
      fore.rotation.x = damp(fore.rotation.x, fx2, 14, dt);
      fore.rotation.z = damp(fore.rotation.z, fz, 14, dt);
    }
    const top = this.y + 2.1 * g.scale.y + 0.3 * clamp(0.9 + d * 0.07, 1.1, 3.4);
    this.mad.visible = cross;
    this.love.visible = glad && this.t < 3.2;
    const pulse = 0.6 + Math.sin(t * 9) * 0.05;
    this.mad.position.set(this.spot.x, top + Math.sin(t * 3) * 0.03, this.spot.z);
    this.love.position.set(this.spot.x, top + this.t * 0.12, this.spot.z);
    this.mad.scale.setScalar(pulse * clamp(0.9 + d * 0.07, 1.1, 3.4));
    this.love.scale.setScalar(pulse * clamp(this.t * 5) * clamp(0.9 + d * 0.07, 1.1, 3.4));
  }
}
