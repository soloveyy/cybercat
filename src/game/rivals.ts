import * as THREE from 'three';
import { GRID, PITCH, col } from '../config';
import { clamp, damp, lerp, rng, wrapAngle } from '../core/util';
import { GROUP, RAPIER } from '../physics/world';
import type { Fur } from '../player/cat';
import type { Obstacle } from '../player/vehicle';
import { glowMaterial } from '../render/glsl';
import type { Game } from './ctx';
import { Beacon, rightLane, type Stop } from './orders';
import { Rider } from './rider';
import { persist, save } from './save';
import { type ZoneId, zoneOf } from '../world/district';

interface Gang { id: string; home: ZoneId; name: string; look: string; fur: Fur; color: string; prize: number; skill: number; taunt: string }
const GANGS: Gang[] = [
  { id: 'magpies', home: 'kazimierz', name: 'Kazimierz Magpies', look: 'mirror', fur: { base: '#3a3d46', edge: '#1c1e25', stripe: '#d9dde6', cheek: '#767d8c' }, color: '#dfe6f2', prize: 240, skill: 0, taunt: 'Shiny scooter. We’ll take it.' },
  { id: 'rats', home: 'huta', name: 'Huta Rats', look: 'toxic', fur: { base: '#8f8d84', edge: '#6b695f', stripe: '#3f4038', cheek: '#7fae3a' }, color: '#8dff1f', prize: 320, skill: 1.2, taunt: 'Nobody outruns Huta.' },
  { id: 'dragons', home: 'podgorze', name: 'Podgórze Dragons', look: 'vistula', fur: { base: '#4a78c9', edge: '#2d4f97', stripe: '#132a5e', cheek: '#39d0e8' }, color: '#00b4ff', prize: 420, skill: 2.4, taunt: 'We breathe fire, kitten.' },
];
interface Racer extends Obstacle {
  r: Rider; on: boolean; v: number; steer: number; cp: number; lane: number; dodge: number; prog: number; place: number; done: number;
  body: RAPIER.RigidBody | null; down: number; ram: number; side: number; px: number; pz: number; stuck: number;
}
interface Gate { x: number; z: number; dx: number; dz: number; node: [number, number] }
export type RaceState = 'off' | 'grid' | 'run';

const RUNNERS = 3, LAPS_NODES = 8;

/** Банды курьеров: гонки по воротам и налёты на скутер с посылкой. */
export class Rivals {
  readonly group = new THREE.Group();
  state: RaceState = 'off';
  time = 0;
  gate = 0;
  place = 1;
  /** Старт гонки, куда можно подъехать. */
  spot: Stop | null = null;
  gang = GANGS[0];
  onFinish: (place: number, gang: Gang, time: number, record: boolean) => void = () => {};
  readonly list: Racer[] = [];
  gates: Gate[] = [];
  private path: [number, number][] = [];
  private arches: THREE.Mesh[] = [];
  private archCol = col('#ffffff');
  private beacon = new Beacon();
  private count = 0;
  private lastN = 0;
  /** Множитель паузы между налётами: меняет сюжет. */
  pace = 1;
  private raid = 0;
  private raidIn = 40;
  private finished = 0;
  private r = rng((Date.now() % 9973) + 7);

  constructor(private g: Game) {
    for (let i = 0; i < RUNNERS; i++) {
      const r = new Rider(GANGS[0].look, GANGS[0].fur);
      r.group.visible = false;
      this.group.add(r.group);
      const c: Racer = {
        r, on: false, x: 0, z: 0, yaw: 0, hw: 0.36, hl: 0.95, h: 1.7, vx: 0, vz: 0, v: 0, steer: 0, cp: 0, lane: 0, dodge: 0, prog: 0, place: 1, done: 0, body: null, down: 0, ram: 0, side: 1, px: 0, pz: 0, stuck: 0,
        bump: (nx, nz, p) => this.bumped(c, nx, nz, p),
      };
      this.list.push(c);
    }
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
  get near(): Obstacle[] {
    return this.list.filter((c) => c.on && !c.body);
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
  private hide(c: Racer) {
    c.on = c.r.group.visible = false;
    if (c.body) this.g.phys.world.removeRigidBody(c.body);
    c.body = null;
    c.down = 0;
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
    hud.hint(`“${this.gang.taunt}” First place takes ${this.gang.prize} zł. The shift clock is stopped`);
    sound.play('ui');
  }
  private guide(): Stop {
    const g = this.gates[this.gate];
    return { x: g.x, z: g.z, a: g.node, b: g.node, side: [0, 0], name: 'Gate' };
  }

  update(dt: number) {
    const { car, hud, sound, input, orders } = this.g;
    if (this.state === 'off') {
      this.beacon.group.visible = !orders.current && !!this.spot;
      this.beacon.update(this.g.time, this.g.car.pos);
      const s = this.spot;
      const here = !!s && !orders.current && Math.hypot(s.x - car.pos.x, s.z - car.pos.z) < 11 && !this.raid;
      hud.prompt('race', here ? `Race the ${this.gang.name} for ${this.gang.prize} zł` : '');
      if (here && input.hit('KeyF') && !this.g.fallen) return this.start();
      this.raiding(dt);
      return;
    }
    hud.prompt('race', '');
    if (this.state === 'grid') {
      this.count -= dt;
      const n = Math.ceil(this.count - 0.4);
      if (n !== this.lastN) {
        this.lastN = n;
        hud.pop(n > 0 ? String(n) : 'Go', 'big', n > 0 ? 'orange' : 'cyan');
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
  private race(c: Racer, dt: number) {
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

  /** Едет к точке, объезжая машины. */
  private steerTo(c: Racer, dt: number, tx: number, tz: number, ux: number, uz: number, want: number) {
    const { traffic, city } = this.g;
    let dodge = c.lane;
    for (const o of traffic.near({ x: c.x, y: 0, z: c.z } as THREE.Vector3, 26)) {
      const dx = o.x - c.x, dz = o.z - c.z, f = dx * ux + dz * uz, l = dx * -uz + dz * ux;
      const rel = c.v - (o.vx * ux + o.vz * uz);
      if (f < -1 || f > 8 + rel * 0.9 || rel < 1) continue;
      // Боковое смещение считаем вправо от направления езды.
      const cur = c.dodge, need = o.hw + 1.25;
      if (Math.abs(l - 0) < need + 0.6) dodge = cur + (l > 0 ? -(need + 0.8 - l) : need + 0.8 + l);
    }
    c.dodge = damp(c.dodge, clamp(dodge, -4.6, 4.6), 2.6, dt);
    const gx = tx - uz * c.dodge, gz = tz + ux * c.dodge;
    const d = wrapAngle(Math.atan2(gx - c.x, gz - c.z) - c.yaw);
    c.steer = damp(c.steer, clamp(-d * 1.8, -1, 1), 8, dt);
    c.yaw = wrapAngle(c.yaw - c.steer * lerp(2.9, 1.7, clamp(c.v / 30)) * dt);
    if (c.v < want) c.v = Math.min(want, c.v + 15 * dt);
    else c.v = damp(c.v, want, 2.4, dt);
    const nx = c.x + Math.sin(c.yaw) * c.v * dt, nz = c.z + Math.cos(c.yaw) * c.v * dt;
    if (city.map.blocked(nx, nz, 0.6, 0.45)) {
      c.v *= 0.4 ** (dt * 8);
      c.yaw = wrapAngle(c.yaw + d * 0.1);
      c.stuck += dt;
    } else (c.x = nx), (c.z = nz), (c.stuck = Math.max(0, c.stuck - dt * 0.5));
    c.vx = Math.sin(c.yaw) * c.v;
    c.vz = Math.cos(c.yaw) * c.v;
    // Не разминулся с машиной — летит.
    for (const o of traffic.near({ x: c.x, y: 0, z: c.z } as THREE.Vector3, 7)) {
      const s = Math.sin(o.yaw), k = Math.cos(o.yaw), dx = c.x - o.x, dz = c.z - o.z;
      if (Math.abs(dx * s + dz * k) > o.hl + 0.5 || Math.abs(dx * k - dz * s) > o.hw + 0.25) continue;
      const rel = Math.hypot(c.vx - o.vx, c.vz - o.vz);
      if (rel > 9) return this.knock(c, -dx * 0.6, -dz * 0.6, rel * 0.6);
      c.x += dx * 2.5 * dt;
      c.z += dz * 2.5 * dt;
    }
    if (c.stuck > 1.2) (c.stuck = 0), this.active ? this.respawn(c) : this.hide(c);
  }

  private pose(c: Racer, dt: number) {
    const g = c.r.group, y = this.g.city.map.heightAt(c.x, c.z);
    g.visible = Math.hypot(c.x - this.g.car.pos.x, c.z - this.g.car.pos.z) < 230;
    g.position.set(c.x, damp(g.position.y, y, 18, dt), c.z);
    g.rotation.set(0, c.yaw, 0);
    c.r.tilt.rotation.set(0, 0, damp(c.r.tilt.rotation.z, c.steer * clamp(c.v / 16) * 0.62, 9, dt));
    c.r.pcat.update(dt, { speed: c.v, steer: c.steer, brake: false, boost: clamp((c.v - 27) / 6) });
  }

  private respawn(c: Racer) {
    const i = clamp(c.cp, 0, this.path.length - 1), [x, z] = this.path[i], [ox, oz] = i ? this.path[i - 1] : [this.gates[0].x - this.gates[0].dx * 50, this.gates[0].z - this.gates[0].dz * 50];
    const L = Math.hypot(x - ox, z - oz) || 1, k = clamp(((c.px - ox) * (x - ox) + (c.pz - oz) * (z - oz)) / L / L, 0, 0.9);
    if (c.body) this.g.phys.world.removeRigidBody(c.body);
    Object.assign(c, { body: null, down: 0, x: ox + (x - ox) * k, z: oz + (z - oz) * k, yaw: Math.atan2(x - ox, z - oz), v: 9, dodge: 0, steer: 0 });
    c.r.group.position.y = 0;
    c.r.tilt.rotation.set(0, 0, 0);
  }

  // --- Удары и падения ---
  private bumped(c: Racer, nx: number, nz: number, p: number) {
    // Бросок соперника сам по себе не сбивает его: нужен ответный удар.
    if (p > (this.raid && c.ram < 0.5 ? 9 : 6) || (this.g.car.boosting && p > 4.5)) {
      this.knock(c, nx * p * 0.8, nz * p * 0.8, p);
      this.g.earn(40);
      this.g.style(30);
      this.g.hud.pop('Rival down +40 zł', 'mid', 'cyan');
      this.g.hud.face('angry', 1.4);
    } else {
      c.x += nx * 0.25;
      c.z += nz * 0.25;
      c.dodge += 0.4;
    }
  }
  private knock(c: Racer, ix: number, iz: number, p: number) {
    if (c.body) return;
    const w = this.g.phys.world, q = c.r.group.quaternion;
    c.r.group.updateMatrixWorld();
    c.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, 0.75, c.z).setRotation(q).setLinvel(c.vx * 0.75 + ix, 2.4 + p * 0.12, c.vz * 0.75 + iz).setAngvel({ x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 10 }).setCcdEnabled(true));
    w.createCollider(RAPIER.ColliderDesc.roundCuboid(0.24, 0.5, 0.8, 0.08).setMass(190).setFriction(0.5).setRestitution(0.25).setCollisionGroups(GROUP.prop), c.body);
    c.down = 0.001;
    c.px = c.x;
    c.pz = c.z;
    this.g.sound.play('crash', clamp(1 - Math.hypot(c.x - this.g.car.pos.x, c.z - this.g.car.pos.z) / 60, 0, 0.8));
    this.g.fx.burst(30, c.x, 0.7, c.z, 6, [6, 2.4, 0.5], 0.045);
  }
  private tumbling(c: Racer, dt: number, end: () => void) {
    const b = c.body!, t = b.translation(), r = b.rotation(), v = b.linvel();
    c.down += dt;
    _q.set(r.x, r.y, r.z, r.w);
    c.r.group.quaternion.copy(_q);
    c.r.group.position.copy(_v.set(0, -0.75, 0).applyQuaternion(_q)).add(t as THREE.Vector3);
    c.px = t.x;
    c.pz = t.z;
    c.vx = c.vz = 0;
    if (t.y < 0.8 && Math.hypot(v.x, v.z) > 3 && Math.random() < 0.5) this.g.fx.burst(1, t.x, 0.1, t.z, 3.5, [6, 2.4, 0.5], 0.032);
    if (c.down > 2.6) end();
  }

  // --- Налёт ---
  /** Время от времени банда догоняет курьера с посылкой и бьёт по кофру. */
  private raiding(dt: number) {
    const { car, orders, hud, sound, fallen, city } = this.g;
    if (!this.raid) {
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
      hud.pop(`${gang.name} want your package`, 'mid', 'red');
      hud.hint('Ram them sideways or boost into them to knock them down');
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
        hud.pop('They hit the box', 'small', 'red');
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
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
