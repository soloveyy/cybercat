import * as THREE from 'three';
import { GRID, HEX, NO_REFLECT, PITCH } from '../config';
import { clamp, damp, rng, wrapAngle } from '../core/util';
import { boxAt, extrudeSide, merge, tint } from '../core/geo';
import { glowMaterial } from '../render/glsl';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import type { Obstacle } from '../player/vehicle';
import { GROUP, type Physics, RAPIER } from '../physics/world';
import { type CityMap, edgeKey } from './map';
import { tramStreet } from './trams';

const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1], STOP = 15.6, LANES = [2.7, 6.4];
type P2 = [number, number];
interface Seg { key: number; p0: P2; p1: P2; p2: P2 | null; len: number }
interface Car extends Obstacle {
  type: number; idx: number; i: number; j: number; d: number; next: number; lane: number;
  seg: Seg; s: number; v: number; max: number; ox: number; oz: number; kx: number; kz: number; spin: number; stun: number; honk: number; passed: number; tint: THREE.Color;
  slot: number; body: RAPIER.RigidBody | null; dyn: boolean; dynT: number; hurt: number; dents: number; lit: number;
}

/** Потоки машин по полосам: светофоры, дистанция, повороты. Живут вокруг игрока. */
export class Traffic {
  readonly group = new THREE.Group();
  readonly cars: Car[] = [];
  private bodies: THREE.InstancedMesh[] = [];
  private glows: THREE.InstancedMesh[] = [];
  private pools!: THREE.InstancedMesh;
  private lights!: THREE.InstancedMesh;
  private lightDefs: { i: number; j: number; axis: number }[] = [];
  private phaseKey = '';
  private r = rng(31337);
  private t = 0;
  /** Доля машин на улицах: урок просит дороги посвободнее. */
  share = 1;
  /** Перекрытые улицы. */
  closed = new Set<string>();
  /** Кому уступают: трамваи. */
  yieldTo: Obstacle[] = [];
  /** Скутер задел машину: водитель это так не оставит. */
  onHit: (x: number, z: number, h: number, p: number) => void = () => {};
  onHonk: (c: Car) => void = () => {};
  /** Удар машины обо что-то: сила и место — для звука, искр и тряски камеры. */
  onCrash: (p: number, x: number, y: number, z: number) => void = () => {};
  onScrape: (x: number, y: number, z: number) => void = () => {};
  private byCol = new Map<number, Car>();
  private dents: THREE.InstancedBufferAttribute[][] = [];

  constructor(private map: CityMap, private phys: Physics, n = 126) {
    const types = [sedan(), van(), hauler()];
    const dims = [[0.95, 2.25, 1.5], [1.0, 2.5, 2.3], [1.2, 4.2, 3.4]];
    const per = [Math.round(n * 0.62), Math.round(n * 0.25), 0];
    per[2] = n - per[0] - per[1];
    const paints = ['#1a1d26', '#0f2a3a', '#3a0f2c', '#c9ccd4', '#b3240f', '#e8a010', '#163d33', '#2a1650'];
    types.forEach((g, type) => {
      // Мелкая сетка нужна, чтобы кузов мялся в месте удара.
      const fine = new TessellateModifier(0.42, 4).modify(g.body);
      const attrs = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(per[type] * 4), 4));
      for (const q of [fine, g.glow]) attrs.forEach((a, i) => q.setAttribute('aDent' + i, a));
      this.dents.push(attrs);
      const body = new THREE.InstancedMesh(fine, dentable(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.65, roughness: 0.27 })), per[type]);
      const glow = new THREE.InstancedMesh(g.glow, dentable(new THREE.MeshBasicMaterial({ vertexColors: true })), per[type]);
      body.frustumCulled = glow.frustumCulled = false;
      this.bodies.push(body);
      this.glows.push(glow);
      this.group.add(body, glow);
      for (let k = 0; k < per[type]; k++) {
        const [hw, hl, h] = dims[type];
        const c: Car = {
          type, idx: k, i: 0, j: 0, d: 0, next: 0, lane: 0, seg: null!, s: 0, v: 8, max: type === 2 ? 9 : 10 + this.r() * 5,
          x: 0, z: 0, yaw: 0, hw, hl, h, vx: 0, vz: 0, ox: 0, oz: 0, kx: 0, kz: 0, spin: 0, stun: 0, honk: 0, passed: 0, tint: new THREE.Color(paints[Math.floor(this.r() * paints.length)]),
          slot: this.cars.length, body: null, dyn: false, dynT: 0, hurt: 0, dents: 0, lit: 1,
          bump: (nx, nz, p, px, py, pz) => this.hit(c, nx, nz, p, px, py, pz),
        };
        glow.setColorAt(k, new THREE.Color(1, 1, 1));
        body.setColorAt(k, c.tint);
        this.cars.push(c);
      }
    });
    this.buildPools();
    this.buildLights();
  }

  private edgeOk(i: number, j: number, d: number) {
    return this.map.hasNode(i, j) && this.map.hasNode(i + DX[d], j + DZ[d]) && !(this.closed.size && this.closed.has(edgeKey(i, j, i + DX[d], j + DZ[d])));
  }
  private line(i: number, j: number, d: number, lane: number): Seg {
    const fx = DX[d], fz = DZ[d], o = LANES[lane], rx = -fz * o, rz = fx * o, x = i * PITCH, z = j * PITCH;
    return {
      key: (((i + GRID) * 9 + j + GRID) * 4 + d) * 2 + lane, len: PITCH - STOP * 2, p2: null,
      p0: [x + fx * STOP + rx, z + fz * STOP + rz], p1: [x + fx * (PITCH - STOP) + rx, z + fz * (PITCH - STOP) + rz],
    };
  }
  private choose(c: Car) {
    const ni = c.i + DX[c.d], nj = c.j + DZ[c.d];
    // По рельсам машины не ездят: на улицу с трамваем сворачивают только с внешней полосы.
    const ok = (d: number) => this.edgeOk(ni, nj, d) && !(c.lane === 0 && tramStreet(ni, nj, DX[d], DZ[d]));
    const opts = [c.d, c.d, (c.d + (c.lane ? 1 : 3)) % 4].filter(ok);
    if (!opts.length) for (const d of [(c.d + 1) % 4, (c.d + 3) % 4]) if (ok(d)) opts.push(d);
    c.next = opts.length ? opts[Math.floor(this.r() * opts.length)] : (c.d + 2) % 4;
  }
  private spawn(c: Car, px: number, pz: number, rMin: number, rMax: number) {
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(this.r() * 9) - 4, j = Math.floor(this.r() * 9) - 4, d = Math.floor(this.r() * 4);
      if (!this.edgeOk(i, j, d)) continue;
      const lane = this.r() < 0.5 && !tramStreet(i, j, DX[d], DZ[d]) ? 0 : 1, seg = this.line(i, j, d, lane), s = this.r() * seg.len;
      const x = seg.p0[0] + (DX[d] * s), z = seg.p0[1] + DZ[d] * s, q = Math.hypot(x - px, z - pz);
      if (q < rMin || q > rMax) continue;
      if (this.cars.some((o) => o !== c && o.seg && o.seg.key === seg.key && Math.abs(o.s - s) < 11)) continue;
      this.release(c);
      Object.assign(c, { i, j, d, lane, seg, s, x, z, v: c.max * 0.8, ox: 0, oz: 0, kx: 0, kz: 0, spin: 0, stun: 0, passed: 0, yaw: Math.atan2(DX[d], DZ[d]) });
      this.choose(c);
      return;
    }
    if (!c.seg) Object.assign(c, { seg: this.line(4, 4, 2, 0), i: 4, j: 4, d: 2, lane: 0, s: 0 }), this.choose(c);
  }
  reset(px: number, pz: number) {
    for (const c of this.cars) if (!this.parked(c)) this.spawn(c, px, pz, 26, 270);
  }

  /** Лишнюю машину убираем далеко за город. */
  private parked(c: Car) {
    if ((c.slot * 0.618) % 1 < this.share) return false;
    if (c.x === 9999) return true;
    this.release(c);
    c.x = c.z = 9999;
    c.vx = c.vz = 0;
    return true;
  }

  /** Для повторов: место каждой машины как матрица 3×4. */
  get poseSize() {
    return this.cars.length * 12;
  }
  snapshot(out: Float32Array, o: number) {
    for (const c of this.cars) {
      const m = this.bodies[c.type].instanceMatrix.array, k = c.idx * 16;
      for (let q = 0; q < 16; q++) if (q % 4 < 3) out[o++] = m[k + q];
    }
  }
  pose(d: Float32Array, a: number, b: number, k: number) {
    let n = 0;
    const m = new THREE.Matrix4(), e = m.elements, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), v = new THREE.Vector3();
    for (const c of this.cars) {
      // Машину переставили в другой квартал: между кадрами не тянем.
      const u = Math.abs(d[a + 9] - d[b + 9]) + Math.abs(d[a + 11] - d[b + 11]) > 6 ? 0 : k;
      for (let i = 0, w = 0; i < 16; i++) if (i % 4 < 3) (e[i] = d[a + w] + (d[b + w] - d[a + w]) * u), w++;
      a += 12;
      b += 12;
      this.bodies[c.type].setMatrixAt(c.idx, m);
      this.glows[c.type].setMatrixAt(c.idx, m);
      const yaw = Math.atan2(e[8], e[10]), s = Math.sin(yaw), z = Math.cos(yaw), x0 = e[12] - e[4] * e[13], z0 = e[14] - e[6] * e[13], f = c.lit > 0 && e[5] > 0.7 ? 1 : 0;
      q.setFromAxisAngle(up, yaw);
      this.pools.setMatrixAt(n++, m.compose(p.set(x0 + s * (c.hl + 4.6), 0.035, z0 + z * (c.hl + 4.6)), q, v.set(5.2 * f, 1, 10.5 * f)));
      this.pools.setMatrixAt(n++, m.compose(p.set(x0 - s * (c.hl + 1.3), 0.035, z0 - z * (c.hl + 1.3)), q, v.set(4.2 * f, 1, 4.5 * f)));
      e[3] = e[7] = e[11] = 0;
      e[15] = 1;
    }
    for (const x of [...this.bodies, ...this.glows, this.pools]) x.instanceMatrix.needsUpdate = true;
  }

  /** 1 — зелёный, 0 — красный, 2 — жёлтый. axis 0 — вдоль x, 1 — вдоль z. */
  signal(i: number, j: number, axis: number) {
    const t = (this.t + ((i + j) & 1) * 9) % 18, a = axis ? t : (t + 9) % 18;
    return a < 6.6 ? 1 : a < 7.8 ? 2 : 0;
  }

  update(dt: number, p: THREE.Vector3, vel: THREE.Vector3) {
    this.t += dt;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
    let n = 0;
    for (const c of this.cars) {
      if (this.share < 1 && this.parked(c)) {
        m.makeTranslation(9999, -50, 9999);
        this.bodies[c.type].setMatrixAt(c.idx, m);
        this.glows[c.type].setMatrixAt(c.idx, m);
        this.pools.setMatrixAt(n++, m);
        this.pools.setMatrixAt(n++, m);
        continue;
      }
      const far = c.seg ? Math.hypot(c.x - p.x, c.z - p.z) : 1e9;
      if (far > (c.dyn ? 190 : 300)) this.spawn(c, p.x, p.z, 170, 285);
      let yaw: number;
      if (c.dyn) {
        this.fromBody(c, dt, p, m);
        yaw = c.yaw;
      } else {
        this.drive(c, dt, p, vel);
        yaw = c.yaw + c.spin;
        q.setFromAxisAngle(up, yaw);
        m.compose(v3.set(c.x, 0, c.z), q, one);
        // Твёрдое тело нужно только рядом с игроком.
        if (far < 80) {
          const b = this.ensure(c);
          b.setNextKinematicTranslation({ x: c.x, y: MID, z: c.z });
          b.setNextKinematicRotation(q);
        } else if (far > 100) this.release(c);
      }
      this.bodies[c.type].setMatrixAt(c.idx, m);
      this.glows[c.type].setMatrixAt(c.idx, m);
      this.hazard(c);
      q.setFromAxisAngle(up, yaw);
      const flat = c.lit > 0 ? 1 : 0;
      const s = Math.sin(yaw), k = Math.cos(yaw);
      m.compose(v3.set(c.x + s * (c.hl + 4.6), 0.035, c.z + k * (c.hl + 4.6)), q, new THREE.Vector3(5.2 * flat, 1, 10.5 * flat));
      this.pools.setMatrixAt(n++, m);
      m.compose(v3.set(c.x - s * (c.hl + 1.3), 0.035, c.z - k * (c.hl + 1.3)), q, new THREE.Vector3(4.2 * flat, 1, 4.5 * flat));
      this.pools.setMatrixAt(n++, m);
    }
    for (const x of [...this.bodies, ...this.glows, this.pools]) x.instanceMatrix.needsUpdate = true;
    this.updateLights();
  }

  private drive(c: Car, dt: number, p: THREE.Vector3, vel: THREE.Vector3) {
    let want = c.seg.p2 ? Math.min(c.max, 7.5) : c.max;
    const gapTo = (g: number) => (want = Math.min(want, Math.max(0, (g - 2.2) * 1.15)));
    const line = this.line(c.i, c.j, c.d, c.lane), toEnd = c.seg.p2 ? 999 : c.seg.len - c.s;
    const nKey = this.line(c.i + DX[c.d], c.j + DZ[c.d], c.next, c.lane).key;
    for (const o of this.cars) {
      if (o === c || !o.seg || Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > 46) continue;
      if (o.dyn) {
        // Авария впереди: останавливаемся, собирается затор.
        const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), ax = o.x - c.x, az = o.z - c.z, ah = ax * sn + az * cs, lt = Math.abs(ax * cs - az * sn);
        if (ah > 0 && ah < 26 && lt < c.hw + o.hl * 0.75) gapTo(ah - c.hl - o.hl);
      } else if (o.seg.key === c.seg.key && o.s > c.s) gapTo(o.s - c.s - o.hl - c.hl);
      else if (!c.seg.p2 && toEnd < 22 && o.seg.key === nKey && !o.seg.p2 && o.s < 16) gapTo(toEnd + 22 + o.s - o.hl - c.hl);
    }
    for (const o of this.yieldTo) {
      const ax = o.x - c.x, az = o.z - c.z;
      if (Math.abs(ax) + Math.abs(az) > 40) continue;
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), ah = ax * sn + az * cs, lt = Math.abs(ax * cs - az * sn), k = Math.abs(Math.cos(o.yaw - c.yaw)), q = Math.abs(Math.sin(o.yaw - c.yaw));
      if (ah > 0 && ah < 26 && lt < c.hw + 0.3 + o.hl * q + o.hw * k) gapTo(ah - c.hl - o.hl * k - o.hw * q);
    }
    if (!c.seg.p2) {
      const sg = this.signal(c.i + DX[c.d], c.j + DZ[c.d], c.d % 2 ? 1 : 0);
      if (sg !== 1 && toEnd < 30 && (sg === 0 || toEnd > 9)) want = Math.min(want, Math.max(0, (toEnd - c.hl - 0.4) * 1.0));
    }
    // Тормозят перед игроком и сигналят.
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z, f = dx * s + dz * k, l = dx * k - dz * s;
    if (f > 0 && f < 17 && Math.abs(l) < 1.9 && p.y < c.h) {
      const pv = vel.x * s + vel.z * k;
      if (pv < c.v) gapTo(f - c.hl - 0.8);
      if (f < 11 && pv < 2 && c.honk <= 0) (c.honk = 5 + this.r() * 5), this.onHonk(c);
    }
    c.honk -= dt;
    if (c.stun > 0) (c.stun -= dt), (want = 0);
    c.v += clamp(want - c.v, -22 * dt, 6 * dt);
    c.s += c.v * dt;
    if (c.s >= c.seg.len) this.advance(c, line);
    // Положение на отрезке или кривой Безье.
    const g = c.seg, u = clamp(c.s / g.len, 0, 1);
    let x: number, z: number, tx: number, tz: number;
    if (g.p2) {
      const w = 1 - u;
      x = w * w * g.p0[0] + 2 * w * u * g.p1[0] + u * u * g.p2[0];
      z = w * w * g.p0[1] + 2 * w * u * g.p1[1] + u * u * g.p2[1];
      tx = w * (g.p1[0] - g.p0[0]) + u * (g.p2[0] - g.p1[0]);
      tz = w * (g.p1[1] - g.p0[1]) + u * (g.p2[1] - g.p1[1]);
    } else {
      x = g.p0[0] + (g.p1[0] - g.p0[0]) * u;
      z = g.p0[1] + (g.p1[1] - g.p0[1]) * u;
      tx = g.p1[0] - g.p0[0];
      tz = g.p1[1] - g.p0[1];
    }
    c.yaw += wrapAngle(Math.atan2(tx, tz) - c.yaw) * (1 - Math.exp(-9 * dt));
    c.ox += c.kx * dt;
    c.oz += c.kz * dt;
    c.kx = damp(c.kx, 0, 4, dt);
    c.kz = damp(c.kz, 0, 4, dt);
    if (c.stun <= 0) (c.ox = damp(c.ox, 0, 1.6, dt)), (c.oz = damp(c.oz, 0, 1.6, dt)), (c.spin = damp(c.spin, 0, 2, dt));
    c.vx = Math.sin(c.yaw) * c.v;
    c.vz = Math.cos(c.yaw) * c.v;
    c.x = x + c.ox;
    c.z = z + c.oz;
  }

  // --- Твёрдые тела ---
  private ensure(c: Car) {
    if (c.body) return c.body;
    const w = this.phys.world, half = (c.yaw + c.spin) / 2;
    const b = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(c.x, MID, c.z).setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }).setLinearDamping(0.12).setAngularDamping(0.35).setCcdEnabled(true));
    // Низ тяжёлый, крыша лёгкая: машина переворачивается, но не от каждого толчка.
    const box = (hx: number, hy: number, hz: number, y: number, z: number, mass: number) => {
      const col = w.createCollider(RAPIER.ColliderDesc.roundCuboid(hx - 0.07, hy - 0.07, hz - 0.07, 0.07).setTranslation(0, y - MID, z).setMass(mass).setFriction(0.42).setRestitution(0.18).setCollisionGroups(GROUP.car), b);
      this.byCol.set(col.handle, c);
    };
    if (c.type === 0) box(0.95, 0.38, 2.22, 0.56, 0, 1150), box(0.74, 0.22, 1.1, 1.14, -0.4, 120);
    else if (c.type === 1) box(1.0, 0.5, 2.45, 0.66, 0, 1600), box(0.98, 0.5, 1.95, 1.64, -0.45, 280);
    else box(1.2, 0.9, 4.15, 1.1, 0, 7600), box(1.2, 0.6, 3.9, 2.6, -0.2, 1500);
    return (c.body = b);
  }
  private release(c: Car) {
    if (c.body) {
      for (let i = 0; i < c.body.numColliders(); i++) this.byCol.delete(c.body.collider(i).handle);
      this.phys.world.removeRigidBody(c.body);
    }
    c.body = null;
    c.dyn = false;
    c.hurt = c.dents = 0;
    this.dents[c.type].forEach((a) => (a.setXYZW(c.idx, 0, 0, 0, 0), (a.needsUpdate = true)));
  }

  /** Скутер ударил машину: (nx, nz) — направление толчка, p — скорость удара. */
  private hit(c: Car, nx: number, nz: number, p: number, px: number, py: number, pz: number) {
    if (p > 2.5) this.onHit(c.x, c.z, c.h, p);
    if (p < 6 && !c.dyn) {
      c.kx += nx * p * 0.3 * (c.type === 2 ? 0.2 : 1);
      c.kz += nz * p * 0.3 * (c.type === 2 ? 0.2 : 1);
      c.stun = 1.6;
      this.dent(c, px, py, pz, p / 26);
      return;
    }
    this.wreck(c);
    // Масса скутера завышена: иначе седан почти не сдвинулся бы.
    const J = p * 720, b = c.body!;
    b.applyImpulseAtPoint({ x: nx * J, y: J * 0.2, z: nz * J }, { x: px, y: Math.max(0.25, py - 0.25), z: pz }, true);
    this.dent(c, px, py, pz, Math.min(1, p / 21));
  }
  /** Освобождает место: машины в радиусе r уезжают в другой район. */
  clear(x: number, z: number, r: number) {
    for (const c of this.cars) if (Math.hypot(c.x - x, c.z - z) < r) this.spawn(c, x, z, 120, 260);
  }
  /** Улицу перекрыли: кто на ней — уезжает, кто собирался — выбирает другую. */
  vacate(i: number, j: number, di: number, dj: number) {
    const a = this.map.closed, x = (i + di / 2) * PITCH, z = (j + dj / 2) * PITCH;
    this.closed = a;
    for (const c of this.cars) {
      if (c.x === 9999 || !c.seg) continue;
      if (Math.abs(c.x - x) < (di ? PITCH / 2 : 11) && Math.abs(c.z - z) < (di ? 11 : PITCH / 2)) this.spawn(c, x, z, 130, 270);
      else if (a.has(edgeKey(c.i + DX[c.d], c.j + DZ[c.d], c.i + DX[c.d] + DX[c.next], c.j + DZ[c.d] + DZ[c.next]))) this.choose(c);
    }
  }
  /** Авария: самые далёкие от игрока машины стоят разбитыми поперёк улицы. */
  pileup(x: number, z: number, yaw: number, n: number, p: THREE.Vector3) {
    const far = this.cars.filter((c) => !c.dyn && c.type < 2 && c.x !== 9999 && Math.hypot(c.x - p.x, c.z - p.z) > 60).sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z)).slice(0, n);
    const at = [[-1.4, -1.8, 0.7], [1.6, 1.5, 2.5], [-4.8, 6.4, -0.5]], s = Math.sin(yaw), k = Math.cos(yaw);
    return far.map((c, i) => {
      const [a, b, t] = at[i];
      this.release(c);
      Object.assign(c, { x: x + a * k + b * s, z: z - a * s + b * k, yaw: yaw + t, spin: 0, ox: 0, oz: 0, kx: 0, kz: 0, vx: 0, vz: 0, v: 0 });
      this.wreck(c);
      this.dent(c, x, 0.7, z, 1);
      this.dent(c, c.x + Math.sin(c.yaw) * c.hl, 0.8, c.z + Math.cos(c.yaw) * c.hl, 0.9);
      c.hurt = 0.95 + i * 0.04;
      return { x: c.x + Math.sin(c.yaw) * 1.4, z: c.z + Math.cos(c.yaw) * 1.4 };
    });
  }
  /** Взрыв: машины в радиусе r получают скорость до v м/с от центра. */
  blast(x: number, z: number, r: number, v: number) {
    for (const c of this.cars) {
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
      if (d > r) continue;
      this.wreck(c);
      const b = c.body!, k = (1 - d / r) * v * (c.type === 2 ? 0.35 : 1) * b.mass(), n = d || 1;
      b.applyImpulseAtPoint({ x: (dx / n) * k, y: k * 0.75, z: (dz / n) * k }, { x: c.x - (dx / n) * c.hw, y: 0.3, z: c.z - (dz / n) * c.hl * 0.6 }, true);
      this.dent(c, x + (dx / n) * (d - 1), 0.7, z + (dz / n) * (d - 1), 1 - d / r);
    }
  }
  private wreck(c: Car) {
    if (c.dyn) return;
    const b = this.ensure(c);
    b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    b.setLinvel({ x: c.vx, y: 0, z: c.vz }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    c.dyn = true;
    c.dynT = 0;
  }

  private fromBody(c: Car, dt: number, p: THREE.Vector3, out: THREE.Matrix4) {
    const b = c.body!, t = b.translation(), r = b.rotation(), v = b.linvel();
    _q.set(r.x, r.y, r.z, r.w);
    out.compose(_p.set(t.x, t.y, t.z), _q, _one).multiply(_down);
    const f = _f.set(0, 0, 1).applyQuaternion(_q), upY = _u.set(0, 1, 0).applyQuaternion(_q).y;
    c.yaw = Math.atan2(f.x, f.z);
    c.x = t.x;
    c.z = t.z;
    c.dynT += dt;
    const speed = Math.hypot(v.x, v.y, v.z), jolt = Math.hypot(v.x - c.vx, v.z - c.vz);
    // Резкая потеря скорости — удар о стену, столб или другую машину.
    if (c.dynT > 0.12 && jolt > 4.5) {
      const k = 1 / (jolt || 1), hx = t.x - (v.x - c.vx) * k * c.hl * 0.8, hz = t.z - (v.z - c.vz) * k * c.hl * 0.8;
      this.dent(c, hx, t.y, hz, Math.min(0.9, jolt / 20));
      this.onCrash(jolt, hx, t.y, hz);
    }
    c.vx = v.x;
    c.vz = v.z;
    if (speed > 3.5 && t.y < c.h && this.r() < 0.5) this.onScrape(t.x + (this.r() - 0.5) * c.hw * 2, 0.12, t.z + (this.r() - 0.5) * c.hl);
    // Цепная авария: задетая машина тоже становится твёрдым телом.
    if (speed > 1.5)
      for (let i = 0; i < b.numColliders(); i++)
        this.phys.world.contactPairsWith(b.collider(i), (o) => {
          const k = this.byCol.get(o.handle);
          if (!k || k === c || k.dyn) return;
          const rel = Math.hypot(v.x - k.vx, v.z - k.vz);
          if (rel < 2.5 || Math.hypot(k.x - c.x, k.z - c.z) > c.hl + k.hl + 0.6) return;
          this.queue.push([k, c, rel]);
        });
    // Лёгкая авария: постояла, моргнула и поехала дальше.
    if (c.dynT > 8 && speed < 0.2 && upY > 0.98 && c.hurt < 0.95 && Math.hypot(t.x - p.x, t.z - p.z) > 14) {
      const g = c.seg, u = clamp(c.s / g.len, 0, 1), w = 1 - u;
      const bx = g.p2 ? w * w * g.p0[0] + 2 * w * u * g.p1[0] + u * u * g.p2[0] : g.p0[0] + (g.p1[0] - g.p0[0]) * u;
      const bz = g.p2 ? w * w * g.p0[1] + 2 * w * u * g.p1[1] + u * u * g.p2[1] : g.p0[1] + (g.p1[1] - g.p0[1]) * u;
      if (Math.hypot(t.x - bx, t.z - bz) > 9) return;
      const lane = Math.atan2(DX[c.d], DZ[c.d]);
      Object.assign(c, { dyn: false, ox: t.x - bx, oz: t.z - bz, kx: 0, kz: 0, spin: wrapAngle(c.yaw - lane), yaw: lane, v: 0, stun: 0.3 });
      b.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    }
  }
  private queue: [Car, Car, number][] = [];
  /** После шага физики: превращаем задетые машины в твёрдые тела. */
  settle() {
    for (const [k, c, rel] of this.queue) {
      if (k.dyn || !k.body) continue;
      this.wreck(k);
      const x = (k.x + c.x) / 2, z = (k.z + c.z) / 2, dx = k.x - c.x, dz = k.z - c.z, L = Math.hypot(dx, dz) || 1, J = rel * 420;
      k.body.applyImpulseAtPoint({ x: (dx / L) * J, y: J * 0.12, z: (dz / L) * J }, { x, y: 0.6, z }, true);
      this.dent(k, x, 0.7, z, Math.min(0.8, rel / 18));
      this.onCrash(rel, x, 0.7, z);
    }
    this.queue.length = 0;
  }

  /** Вмятина: точка удара в координатах машины и глубина. */
  private dent(c: Car, x: number, y: number, z: number, k: number) {
    if (k < 0.08) return;
    const s = Math.sin(c.yaw + c.spin), q = Math.cos(c.yaw + c.spin), dx = x - c.x, dz = z - c.z;
    const l = clamp(dx * q - dz * s, -c.hw, c.hw), f = clamp(dx * s + dz * q, -c.hl, c.hl), a = this.dents[c.type][c.dents++ % 2];
    a.setXYZW(c.idx, l, clamp(y, 0.4, c.h * 0.7), f, Math.min(1, k));
    a.needsUpdate = true;
    c.hurt = Math.min(1, c.hurt + k * 0.7);
  }
  /** Аварийка: у разбитых машин мигают огни, у убитых — гаснут. */
  private hazard(c: Car) {
    const lit = !c.dyn ? 1 : c.hurt > 0.95 && c.dynT > 2 ? (Math.sin(c.dynT * 37) > 0.93 ? 0.5 : 0) : Math.sin(this.t * 8.5) > 0 ? 1.15 : 0.12;
    if (lit === c.lit) return;
    c.lit = lit;
    _c.setRGB(lit, c.dyn ? lit * 0.62 : lit, c.dyn ? lit * 0.2 : lit);
    this.glows[c.type].setColorAt(c.idx, _c);
    this.glows[c.type].instanceColor!.needsUpdate = true;
  }

  private advance(c: Car, line: Seg) {
    if (!c.seg.p2) {
      const n = this.line(c.i + DX[c.d], c.j + DZ[c.d], c.next, c.lane);
      const a = line.p1, b = n.p0;
      const mid: P2 = c.next === c.d ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : DX[c.d] ? [b[0], a[1]] : [a[0], b[1]];
      const len = c.next === c.d ? STOP * 2 : (Math.hypot(mid[0] - a[0], mid[1] - a[1]) + Math.hypot(b[0] - mid[0], b[1] - mid[1])) * 0.82;
      c.s -= c.seg.len;
      c.seg = { key: 100000 + line.key * 4 + c.next, p0: a, p1: mid, p2: b, len: Math.max(6, len) };
    } else {
      c.s -= c.seg.len;
      c.i += DX[c.d];
      c.j += DZ[c.d];
      c.d = c.next;
      c.seg = this.line(c.i, c.j, c.d, c.lane);
      this.choose(c);
    }
  }

  private buildPools() {
    const n = this.cars.length * 2, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI), t = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 2) t.set([1.0, 0.9, 0.7, -1, 0, 0], i * 3);
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    const mat = glowMaterial(/* glsl */ `
      vec2 q = vUv - vec2(.5, 0.0);
      if (vC.x > 0.0) { float w = .16 + vUv.y*.34; c = vC * exp(-(q.x*q.x)/(w*w)*2.4) * smoothstep(0.0,.12,vUv.y) * safePow(1.0-vUv.y,1.4) * .42; }
      else { vec2 e = (vUv - vec2(.5,.62))*2.0; c = vec3(1.0,.04,.02)*safePow(max(1.0-length(e),0.0),1.8)*.42; }`);
    this.pools = new THREE.InstancedMesh(g, mat, n);
    this.pools.frustumCulled = false;
    this.pools.layers.set(NO_REFLECT);
    this.group.add(this.pools);
  }

  private buildLights() {
    const poles: THREE.BufferGeometry[] = [], mats: THREE.Matrix4[] = [];
    for (let i = -GRID; i <= GRID; i++)
      for (let j = -GRID; j <= GRID; j++) {
        if (!this.map.hasNode(i, j)) continue;
        for (let d = 0; d < 4; d++) {
          if (!this.map.hasNode(i - DX[d], j - DZ[d])) continue;
          // Светофор на дальней стороне перекрёстка, лицом к подъезжающим.
          const fx = DX[d], fz = DZ[d], rx = -fz, rz = fx, x = i * PITCH + fx * 11.4, z = j * PITCH + fz * 11.4;
          const px = x + rx * 11.6, pz = z + rz * 11.6;
          poles.push(boxAt(0.18, 6.4, 0.18, px, 3.2, pz));
          poles.push(boxAt(rx ? 7.6 : 0.12, 0.12, rz ? 7.6 : 0.12, px - rx * 3.8, 6.35, pz - rz * 3.8));
          poles.push(boxAt(rx ? 1.5 : 0.24, 0.5, rz ? 1.5 : 0.24, x + rx * 4.7, 6.05, z + rz * 4.7));
          mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x + rx * 4.7 - fx * 0.14, 6.05, z + rz * 4.7 - fz * 0.14), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(fx, fz)), new THREE.Vector3(1.3, 0.26, 0.05)));
          this.lightDefs.push({ i, j, axis: d % 2 ? 1 : 0 });
        }
      }
    this.lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), mats.length);
    mats.forEach((m, k) => this.lights.setMatrixAt(k, m));
    this.lights.frustumCulled = false;
    const pole = new THREE.Mesh(merge(poles), new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.7, roughness: 0.5 }));
    this.group.add(this.lights, pole);
  }
  private updateLights() {
    const key = [0, 1].flatMap((n) => [this.signal(n, 0, 0), this.signal(n, 0, 1)]).join();
    if (key === this.phaseKey) return;
    this.phaseKey = key;
    const C = [new THREE.Color(7, 0.25, 0.2), new THREE.Color(0.15, 5, 2.6), new THREE.Color(6, 2.6, 0.2)];
    this.lightDefs.forEach((l, k) => this.lights.setColorAt(k, C[this.signal(l.i, l.j, l.axis)]));
    this.lights.instanceColor!.needsUpdate = true;
  }

  /** Точка внутри машины: камере туда нельзя. */
  covers(x: number, y: number, z: number, m = 0.35) {
    return this.cars.some((c) => {
      const dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx) > 6 || Math.abs(dz) > 6 || y > c.h + m) return false;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      return Math.abs(dx * s + dz * k) < c.hl + m && Math.abs(dx * k - dz * s) < c.hw + m;
    });
  }

  near(p: THREE.Vector3, r = 14) {
    return this.cars.filter((c) => Math.abs(c.x - p.x) < r && Math.abs(c.z - p.z) < r);
  }
}

const MID = 0.5; // высота центра твёрдого тела над дорогой
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _down = new THREE.Matrix4().makeTranslation(0, -MID, 0);

/** Добавляет материалу вмятины: вершины у точки удара уходят внутрь, металл морщится. */
function dentable<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aDent0; attribute vec4 aDent1;
        float dentK(vec4 d, vec3 p){ return d.w * smoothstep(1.75, .1, length((p - d.xyz)*vec3(1.0,.9,.8))); }
        vec3 dentN(vec3 p){ return fract(sin(vec3(dot(p,vec3(12.9,78.2,37.7)), dot(p,vec3(39.3,11.1,83.1)), dot(p,vec3(73.1,52.2,9.7))))*43758.5) - .5; }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { float k = dentK(aDent0, position) + dentK(aDent1, position); objectNormal = normalize(objectNormal + dentN(floor(position*5.0))*k*1.7); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float k0 = dentK(aDent0, position), k1 = dentK(aDent1, position);
          transformed -= normalize(aDent0.xyz*vec3(1.0,.35,1.0) + 1e-4)*k0*.62 + normalize(aDent1.xyz*vec3(1.0,.35,1.0) + 1e-4)*k1*.62;
          transformed += dentN(floor(position*4.0))*(k0 + k1)*.20; }`);
  };
  return m;
}

const W = new THREE.Color(1, 1, 1), G = new THREE.Color(0.02, 0.03, 0.045), D = new THREE.Color(0.05, 0.05, 0.06);
const HL = new THREE.Color(8, 7.2, 6), TL = new THREE.Color(7, 0.22, 0.12), CY = new THREE.Color(HEX.cyan).multiplyScalar(2.2), OR = new THREE.Color(HEX.ember).multiplyScalar(2.6), MG = new THREE.Color(HEX.magenta).multiplyScalar(1.8);

function wheels(zs: number[], hw: number, r = 0.36) {
  const b: THREE.BufferGeometry[] = [], g: THREE.BufferGeometry[] = [];
  for (const z of zs)
    for (const s of [-1, 1]) {
      b.push(tint(new THREE.CylinderGeometry(r, r, 0.26, 18).rotateZ(Math.PI / 2).translate(s * (hw - 0.12), r, z), D));
      g.push(tint(new THREE.TorusGeometry(r * 0.62, 0.016, 5, 20).rotateY(Math.PI / 2).translate(s * (hw + 0.02), r, z), CY.clone().multiplyScalar(0.6)));
    }
  return { b, g };
}
function sedan() {
  const w = wheels([1.38, -1.4], 0.95);
  const body = merge([
    tint(extrudeSide([[-2.2, 0.32], [2.1, 0.26], [2.24, 0.5], [1.5, 0.76], [0.8, 0.86], [-1.7, 0.94], [-2.24, 0.82]], 1.9, 0.07), W),
    tint(extrudeSide([[1.05, 0.84], [0.15, 1.34], [-0.95, 1.38], [-1.75, 0.96]], 1.56, 0.07), G),
    tint(boxAt(1.1, 0.04, 1.0, 0, 1.44, -0.4), W), tint(boxAt(1.84, 0.05, 0.3, 0, 1.06, -2.1), W), ...w.b,
  ]);
  const glow = merge([
    tint(boxAt(0.5, 0.055, 0.05, 0.62, 0.62, 2.12), HL), tint(boxAt(0.5, 0.055, 0.05, -0.62, 0.62, 2.12), HL),
    tint(boxAt(1.66, 0.06, 0.05, 0, 0.8, -2.29), TL), tint(boxAt(0.03, 0.03, 3.0, 0.98, 0.36, 0), CY), tint(boxAt(0.03, 0.03, 3.0, -0.98, 0.36, 0), CY), ...w.g,
  ]);
  return { body, glow };
}
function van() {
  const w = wheels([1.55, -1.55], 1.0, 0.38);
  const body = merge([
    tint(extrudeSide([[-2.45, 0.36], [2.4, 0.3], [2.5, 0.7], [2.1, 1.1], [1.35, 2.1], [-2.35, 2.2], [-2.48, 1.9]], 2.0, 0.09), W),
    tint(extrudeSide([[2.08, 1.16], [1.42, 1.98], [0.7, 2.0], [0.7, 1.16]], 2.03, 0.02), G), tint(boxAt(1.5, 0.14, 1.6, 0, 2.3, -1.0), D), ...w.b,
  ]);
  const glow = merge([
    tint(boxAt(0.4, 0.09, 0.05, 0.72, 0.78, 2.5), HL), tint(boxAt(0.4, 0.09, 0.05, -0.72, 0.78, 2.5), HL),
    tint(boxAt(0.1, 0.8, 0.05, 0.9, 1.4, -2.55), TL), tint(boxAt(0.1, 0.8, 0.05, -0.9, 1.4, -2.55), TL),
    tint(boxAt(0.03, 0.06, 2.6, 1.02, 1.62, -0.9), OR), tint(boxAt(0.03, 0.06, 2.6, -1.02, 1.62, -0.9), OR), tint(boxAt(1.2, 0.05, 0.05, 0, 2.2, 1.36), OR), ...w.g,
  ]);
  return { body, glow };
}
function hauler() {
  const w = wheels([3.1, -1.9, -3.0], 1.2, 0.48);
  const body = merge([
    tint(extrudeSide([[2.0, 0.45], [4.1, 0.4], [4.25, 1.2], [3.9, 2.5], [3.3, 2.9], [2.0, 2.9]], 2.4, 0.1), W),
    tint(extrudeSide([[4.12, 1.5], [3.92, 2.35], [2.9, 2.4], [2.9, 1.5]], 2.43, 0.02), G),
    tint(boxAt(2.4, 2.6, 5.9, 0, 2.05, -1.2), D), tint(boxAt(2.3, 0.3, 8, 0, 0.6, 0), D), ...[-3.4, -1.9, -0.4, 1.0].map((z) => tint(boxAt(2.5, 2.66, 0.14, 0, 2.05, z), W)), ...w.b,
  ]);
  const glow = merge([
    tint(boxAt(0.5, 0.12, 0.05, 0.85, 0.95, 4.26), HL), tint(boxAt(0.5, 0.12, 0.05, -0.85, 0.95, 4.26), HL), tint(boxAt(2.0, 0.07, 0.05, 0, 2.98, 3.4), OR),
    tint(boxAt(2.3, 0.1, 0.05, 0, 0.85, -4.18), TL), tint(boxAt(2.3, 0.06, 0.05, 0, 3.28, -4.18), TL),
    tint(boxAt(0.04, 0.07, 5.8, 1.23, 0.82, -1.2), MG), tint(boxAt(0.04, 0.07, 5.8, -1.23, 0.82, -1.2), MG),
    tint(boxAt(0.04, 0.07, 5.8, 1.23, 3.3, -1.2), MG), tint(boxAt(0.04, 0.07, 5.8, -1.23, 3.3, -1.2), MG), ...w.g,
  ]);
  return { body, glow };
}
