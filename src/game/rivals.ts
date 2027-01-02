import * as THREE from 'three';
import { GRID, PITCH, col } from '../config';
import { type Dict, T, coins } from '../i18n';
import { clamp, rng, wrapAngle } from '../core/util';
import { ON_ROAD } from '../core/voice';
import type { Fur } from '../player/cat';
import { glowMaterial } from '../render/glsl';
import { type Bike, Bikes } from './bikes';
import type { Game } from './ctx';
import { Beacon, rightLane, type Stop } from './orders';
import { Rider } from './rider';
import { persist, save } from './save';
import { type ZoneId, zoneOf } from '../world/district';

/** Названия банд не переводятся, насмешки — в T.race.taunts. */
interface Gang { id: keyof Dict['race']['taunts']; home: ZoneId; name: string; look: string; fur: Fur; color: string; prize: number; skill: number }
const GANGS: Gang[] = [
  { id: 'magpies', home: 'kazimierz', name: 'Kazimierz Magpies', look: 'mirror', fur: { base: '#3a3d46', edge: '#1c1e25', stripe: '#d9dde6', cheek: '#767d8c' }, color: '#dfe6f2', prize: 240, skill: 0 },
  { id: 'rats', home: 'huta', name: 'Huta Rats', look: 'toxic', fur: { base: '#8f8d84', edge: '#6b695f', stripe: '#3f4038', cheek: '#7fae3a' }, color: '#8dff1f', prize: 320, skill: 1.2 },
  { id: 'dragons', home: 'podgorze', name: 'Podgórze Dragons', look: 'vistula', fur: { base: '#4a78c9', edge: '#2d4f97', stripe: '#132a5e', cheek: '#39d0e8' }, color: '#00b4ff', prize: 420, skill: 2.4 },
];
interface Gate { x: number; z: number; dx: number; dz: number; node: [number, number] }
export type RaceState = 'off' | 'grid' | 'run';

const RUNNERS = 3, LAPS_NODES = 8;

/** Банды курьеров: гонки по воротам и налёты на скутер с посылкой. */
export class Rivals extends Bikes {
  state: RaceState = 'off';
  time = 0;
  gate = 0;
  place = 1;
  /** Старт гонки, куда можно подъехать. */
  spot: Stop | null = null;
  gang = GANGS[0];
  onFinish: (place: number, gang: Gang, time: number, record: boolean) => void = () => {};
  gates: Gate[] = [];
  private path: [number, number][] = [];
  private arches: THREE.Mesh[] = [];
  private archCol = col('#ffffff');
  private beacon = new Beacon();
  private count = 0;
  private lastN = 0;
  /** Множитель паузы между налётами: меняет сюжет. */
  pace = 1;
  /** С котом-драчуном соперники падают легче и платят больше. */
  brawl = false;
  /** Идёт погоня охраны: банды ждут. */
  hold = false;
  private raid = 0;
  private raidIn = 40;
  private finished = 0;
  private r = rng((Date.now() % 9973) + 7);

  constructor(g: Game) {
    super(g);
    for (let i = 0; i < RUNNERS; i++) this.add(new Rider(GANGS[0].look, GANGS[0].fur));
    const mat = glowMaterial(/* glsl */ `
      float s = smoothstep(.35,.5,abs(fract(vUv.x*9.0 - uTime*1.4)-.5)); c = uCol*(.55 + 2.6*s)*uK;`, { uCol: { value: this.archCol }, uK: { value: 1 } }, { side: THREE.DoubleSide });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(9.4, 0.2, 10, 72, Math.PI), i ? Object.assign(mat.clone(), { uniforms: { ...mat.uniforms, uK: { value: 0.35 } } }) : mat);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(8.7, 0.05, 8, 72, Math.PI), m.material);
      m.add(inner);
      m.visible = false;
      this.arches.push(m);
      this.group.add(m);
    }
    this.group.add(this.beacon.group);
  }

  get active() {
    return this.state !== 'off';
  }

  reset() {
    this.stop();
    if (this.daily) this.r = rng(this.daily);
    this.raidIn = (45 + this.r() * 20) * this.pace;
    this.newSpot();
  }
  private stop() {
    this.state = 'off';
    this.gates = [];
    for (const c of this.list) this.hide(c);
    for (const a of this.arches) a.visible = false;
    this.g.orders.guide = null;
    this.raid = 0;
    this.beacon.group.visible = false;
  }
  /** Заезд дня: только налёты, одинаково случайные для всех. 0 — обычная смена. */
  daily = 0;
  private newSpot() {
    if (this.daily) return void (this.spot = null);
    // Банды по очереди, от слабой к сильной; место — в паре кварталов от игрока.
    const wins = GANGS.filter((q) => save.races[q.id]).length;
    this.gang = GANGS[wins < 3 && this.r() < 0.7 ? wins : Math.floor(this.r() * 3)];
    this.spot = this.g.orders.somewhere(this.g.car.pos, 120, 330, this.gang.home);
    this.beacon.place(this.spot.x, this.spot.z, this.g.city.map.heightAt(this.spot.x, this.spot.z), this.gang.color);
  }

  /** Строит трассу: восемь перекрёстков с поворотами. */
  private course(from: Stop) {
    const map = this.g.city.map, end = this.r() < 0.5 ? from.a : from.b, start = end === from.a ? from.b : from.a;
    let node = end, d: [number, number] = [end[0] - start[0], end[1] - start[1]];
    const seen = new Set<string>([start.join()]);
    this.gates = [];
    const used: [number, number][] = [];
    for (let i = 0; i < LAPS_NODES; i++) {
      this.gates.push({ x: node[0] * PITCH - d[0] * 11, z: node[1] * PITCH - d[1] * 11, dx: d[0], dz: d[1], node: [...node] });
      used.push([...node]);
      seen.add(node.join());
      const opts = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]).filter(([x, y]) => !(x === -d[0] && y === -d[1]) && map.hasNode(node[0] + x, node[1] + y));
      const rank = opts.map((o) => ({ o, w: this.r() + (seen.has([node[0] + o[0], node[1] + o[1]].join()) ? -2 : 0) + (o[0] === d[0] && o[1] === d[1] ? -0.15 : 0) + (Math.max(Math.abs(node[0] + o[0]), Math.abs(node[1] + o[1])) === GRID ? -0.2 : 0) })).sort((a, b) => b.w - a.w);
      d = rank[0].o;
      node = [node[0] + d[0], node[1] + d[1]];
    }
    const last = this.gates[this.gates.length - 1];
    const pts = used.map((n) => [n[0] * PITCH, n[1] * PITCH] as [number, number]);
    pts.push([last.x + last.dx * 60, last.z + last.dz * 60]);
    this.path = rightLane([start[0] * PITCH, start[1] * PITCH], pts);
    return start;
  }

  start() {
    const { car, chase, hud, sound, orders, traffic } = this.g, s = this.spot!;
    this.stop();
    this.course(s);
    const g0 = this.gates[0], yaw = Math.atan2(g0.dx, g0.dz), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    // Старт за 50 м до первых ворот, по центру своей половины дороги.
    const bx = g0.x - g0.dx * 40, bz = g0.z - g0.dz * 40;
    traffic.clear(bx, bz, 34);
    car.reset(bx + rx * 7.2, bz + rz * 7.2, yaw, 0.6);
    chase.snap(car);
    this.list.forEach((c, i) => {
      this.hide(c);
      c.r.setGang(this.gang.look, this.gang.fur);
      const o = 5.2 - i * 2.1;
      Object.assign(c, { on: true, x: bx + rx * o - g0.dx * i * 0.6, z: bz + rz * o - g0.dz * i * 0.6, yaw, v: 0, steer: 0, cp: 0, lane: (1 - i) * 2.1, dodge: 0, done: 0, prog: 0, vx: 0, vz: 0, stuck: 0 });
      c.r.group.visible = true;
    });
    this.state = 'grid';
    this.count = 3.4;
    this.lastN = 4;
    this.gate = this.finished = 0;
    this.time = 0;
    this.beacon.group.visible = false;
    this.archCol.copy(col(this.gang.color, 1.25));
    orders.guide = this.guide();
    hud.pop(this.gang.name, 'mid', 'cyan');
    hud.hint(T.race.brief(T.race.taunts[this.gang.id], coins(this.gang.prize)));
    this.g.sound.voice.say(this.gang.id, T.race.taunts[this.gang.id], 1.5, ON_ROAD);
    sound.play('ui');
  }
  private guide(): Stop {
    const g = this.gates[this.gate];
    return { x: g.x, z: g.z, a: g.node, b: g.node, side: [0, 0], name: () => T.race.gate };
  }

  update(dt: number) {
    const { car, hud, sound, input, orders } = this.g;
    if (this.state === 'off') {
      this.beacon.group.visible = !orders.current && !!this.spot;
      this.beacon.update(this.g.time, this.g.car.pos);
      const s = this.spot;
      const here = !!s && !orders.current && Math.hypot(s.x - car.pos.x, s.z - car.pos.z) < 11 && !this.raid && !this.hold;
      hud.prompt('race', here ? T.race.offer(this.gang.name, coins(this.gang.prize)) : '');
      if (here && input.hit('KeyF') && !this.g.fallen) return this.start();
      this.attack(dt);
      return;
    }
    hud.prompt('race', '');
    if (this.state === 'grid') {
      this.count -= dt;
      const n = Math.ceil(this.count - 0.4);
      if (n !== this.lastN) {
        this.lastN = n;
        hud.pop(n > 0 ? String(n) : T.ride.go, 'big', n > 0 ? 'orange' : 'cyan');
        sound.play(n > 0 ? 'tick' : 'turbo');
        if (n <= 0) this.state = 'run';
      }
    } else {
      this.time += dt;
      const g = this.gates[this.gate];
      const al = (car.pos.x - g.x) * g.dx + (car.pos.z - g.z) * g.dz, la = Math.abs((car.pos.x - g.x) * g.dz - (car.pos.z - g.z) * g.dx);
      if (al > -1.5 && al < 22 && la < 11) {
        this.gate++;
        sound.play('gate');
        car.boost = Math.min(1, car.boost + 0.12);
        if (this.gate >= this.gates.length) return this.finish();
        orders.guide = this.guide();
      }
    }
    for (const c of this.list) if (c.on) this.race(c, dt);
    // Место: пройденные ворота плюс близость к следующим.
    const g = this.gates[Math.min(this.gate, this.gates.length - 1)], mine = this.gate * 1000 - Math.hypot(g.x - car.pos.x, g.z - car.pos.z);
    this.place = 1 + this.finished + this.list.filter((c) => c.on && !c.done && c.prog > mine).length;
    this.arches.forEach((a, i) => {
      const q = this.gates[this.gate + i];
      a.visible = !!q;
      if (q) a.position.set(q.x, 0, q.z), (a.rotation.y = Math.atan2(q.dx, q.dz));
    });
    hud.race({ place: this.place, of: RUNNERS + 1, gate: this.gate, gates: this.gates.length, time: this.time, color: this.gang.color });
  }
  private finish() {
    const place = 1 + this.finished + this.list.filter((c) => c.on && !c.done && c.cp >= this.gates.length).length;
    const prev = save.races[this.gang.id], rec = place === 1 && (!prev || this.time < prev);
    if (rec) save.races[this.gang.id] = Math.round(this.time * 100) / 100;
    persist();
    const gang = this.gang, t = this.time;
    this.stop();
    this.g.hud.race(null);
    this.newSpot();
    this.onFinish(place, gang, t, rec);
  }
  /** Сдаться: уехал слишком далеко или смена кончилась. */
  abort() {
    this.stop();
    this.g.hud.race(null);
    this.newSpot();
  }

  // --- Езда соперников ---
  private race(c: Bike, dt: number) {
    if (c.body) return this.tumbling(c, dt, () => this.respawn(c));
    if (this.state === 'grid') return this.pose(c, dt);
    const i = Math.min(c.cp, this.path.length - 1), [px, pz] = this.path[i], n = this.path[Math.min(i + 1, this.path.length - 1)];
    const prev = i ? this.path[i - 1] : [px - this.gates[0].dx * 50, pz - this.gates[0].dz * 50];
    let ux = px - prev[0], uz = pz - prev[1];
    const L = Math.hypot(ux, uz) || 1;
    ux /= L;
    uz /= L;
    const left = (px - c.x) * ux + (pz - c.z) * uz;
    if (left < 7 && c.cp < this.path.length) {
      c.cp++;
      if (c.cp === this.gates.length && !c.done) (c.done = this.time), this.finished++;
      if (c.cp >= this.path.length) return this.hide(c);
    }
    const g = this.gates[Math.min(c.cp, this.gates.length - 1)];
    c.prog = Math.min(c.cp, this.gates.length) * 1000 - Math.hypot(g.x - c.x, g.z - c.z);
    // Скорость: сброс перед поворотом и лёгкая подстройка под игрока.
    const turn = Math.abs(wrapAngle(Math.atan2(n[0] - px, n[1] - pz) - Math.atan2(ux, uz))) > 0.5 && i < this.path.length - 1;
    const car = this.g.car, me = this.gates[Math.min(this.gate, this.gates.length - 1)];
    const lead = (c.prog - (this.gate * 1000 - Math.hypot(me.x - car.pos.x, me.z - car.pos.z))) % 1000 / 84 + (Math.min(c.cp, this.gates.length) - this.gate) * 0;
    const ahead = Math.min(c.cp, this.gates.length) - this.gate + clamp(lead, -1, 1) * 0.5;
    const cruise = 27.6 + this.gang.skill - this.list.indexOf(c) * 1.15 - clamp(ahead, -1.6, 1.6) * 3.4;
    const want = turn ? Math.min(cruise, Math.sqrt(16.5 ** 2 + 2 * 13 * Math.max(0, left - 6))) : cruise;
    this.steerTo(c, dt, px - ux * Math.max(0, left - 13), pz - uz * Math.max(0, left - 13), ux, uz, want);
    this.pose(c, dt);
  }

  private respawn(c: Bike) {
    const i = clamp(c.cp, 0, this.path.length - 1), [x, z] = this.path[i], [ox, oz] = i ? this.path[i - 1] : [this.gates[0].x - this.gates[0].dx * 50, this.gates[0].z - this.gates[0].dz * 50];
    const L = Math.hypot(x - ox, z - oz) || 1, k = clamp(((c.px - ox) * (x - ox) + (c.pz - oz) * (z - oz)) / L / L, 0, 0.9);
    if (c.body) this.g.phys.world.removeRigidBody(c.body);
    Object.assign(c, { body: null, down: 0, x: ox + (x - ox) * k, z: oz + (z - oz) * k, yaw: Math.atan2(x - ox, z - oz), v: 9, dodge: 0, steer: 0 });
    c.r.group.position.y = 0;
    c.r.tilt.rotation.set(0, 0, 0);
  }

  // --- Удары и падения ---
  protected stuck(c: Bike) {
    if (this.active) this.respawn(c);
    else this.hide(c);
  }
  protected bumped(c: Bike, nx: number, nz: number, p: number) {
    // Бросок соперника сам по себе не сбивает его: нужен ответный удар.
    if (p > (this.raid && c.ram < 0.5 ? 9 : 6) * (this.brawl ? 0.6 : 1) || (this.g.car.boosting && p > 4.5)) {
      const pay = this.brawl ? 80 : 40;
      this.knock(c, nx * p * 0.8, nz * p * 0.8, p);
      this.g.earn(pay);
      this.g.style(30);
      this.g.hud.pop(T.race.down(coins(pay)), 'mid', 'cyan');
      this.g.hud.face('angry', 1.4);
    } else {
      c.x += nx * 0.25;
      c.z += nz * 0.25;
      c.dodge += 0.4;
    }
  }
  // --- Налёт ---
  /** Время от времени банда догоняет курьера с посылкой и бьёт по кофру. */
  get raiding() {
    return this.raid > 0;
  }
  private attack(dt: number) {
    const { car, orders, hud, sound, fallen, city } = this.g;
    if (!this.raid) {
      if (this.hold) return;
      if (orders.current && orders.done > 1) this.raidIn -= dt;
      if (this.raidIn > 0 || !orders.current || fallen || car.speed < 12) return;
      // На своей улице нападают хозяева района, в центре — кто угодно.
      const any = GANGS[Math.floor(this.r() * 3)], at = zoneOf(car.pos.x, car.pos.z), gang = GANGS.find((q) => q.home === at) ?? any;
      let n = 0;
      for (const c of this.list.slice(0, orders.done > 5 ? 3 : 2)) {
        const back = 26 + n * 5, o = n % 2 ? -2.4 : 2.4, x = car.pos.x - Math.sin(car.heading) * back - Math.cos(car.heading) * o, z = car.pos.z - Math.cos(car.heading) * back + Math.sin(car.heading) * o;
        if (city.map.blocked(x, z, 0.6, 0.8)) continue;
        this.hide(c);
        c.r.setGang(gang.look, gang.fur);
        Object.assign(c, { on: true, x, z, yaw: car.heading, v: car.speed + 6, steer: 0, dodge: 0, lane: 0, side: n % 2 ? -1 : 1, ram: 1.5 + n * 1.2, stuck: 0 });
        n++;
      }
      if (!n) return void (this.raidIn = 3);
      this.raid = 24;
      this.gang = gang;
      hud.pop(T.race.want(gang.name), 'mid', 'red');
      hud.hint(T.race.ram);
      sound.voice.bark(gang.id, T.says.gangs[gang.id].want);
      sound.play('honk', 1);
      return;
    }
    this.raid -= dt;
    let alive = 0;
    for (const c of this.list) {
      if (!c.on) continue;
      if (c.body) {
        this.tumbling(c, dt, () => this.hide(c));
        continue;
      }
      const dist = Math.hypot(car.pos.x - c.x, car.pos.z - c.z);
      if (dist > 95 || (this.raid <= 0 && dist > 25) || (!orders.current && dist > 18)) {
        this.hide(c);
        continue;
      }
      alive++;
      const s = Math.sin(car.heading), k = Math.cos(car.heading), leave = this.raid <= 0 || !orders.current || fallen;
      c.ram -= dt;
      // Держится сбоку, потом резко бросается на скутер.
      const lunge = c.ram < 0.45 && !leave, off = lunge ? 0.1 : 2.3;
      const f = (c.x - car.pos.x) * s + (c.z - car.pos.z) * k;
      const lead = lunge ? 3 : 5;
      const tx = car.pos.x + s * lead - k * c.side * off, tz = car.pos.z + k * lead + s * c.side * off;
      const want = leave ? 14 : clamp(car.speed + clamp(-f * 0.9, -7, 10), 6, 45);
      const L = Math.hypot(tx - c.x, tz - c.z) || 1;
      this.steerTo(c, dt, c.x + ((tx - c.x) / L) * Math.max(6, L), c.z + ((tz - c.z) / L) * Math.max(6, L), s, k, want);
      if (!c.on) continue;
      if (c.body) continue;
      if (c.ram < 0 && dist < 1.75 && !leave && !fallen) {
        c.ram = 2.6 + this.r() * 1.6;
        const nx = (car.pos.x - c.x) / dist, nz = (car.pos.z - c.z) / dist;
        car.vel.x += nx * 5;
        car.vel.z += nz * 5;
        car.wobble = 1;
        this.g.hurt(0.07);
        hud.pop(T.race.box, 'small', 'red');
        sound.play('crash', 0.5);
        this.g.chase.kick(0.35);
        this.g.fx.burst(16, (car.pos.x + c.x) / 2, 0.9, (car.pos.z + c.z) / 2, 4, [6, 2.4, 0.5]);
      } else if (c.ram < -1) (c.ram = 1.4), (c.side *= -1);
      this.pose(c, dt);
    }
    if (!alive && !this.list.some((c) => c.on)) {
      this.raid = 0;
      this.raidIn = (40 + this.r() * 30) * this.pace;
    }
  }
}
