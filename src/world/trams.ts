import * as THREE from 'three';
import { HEX, NO_REFLECT, PITCH, col } from '../config';
import { canvas, canvasTexture, clamp } from '../core/util';
import { boxAt, extrudeSide, merge, tint } from '../core/geo';
import { GROUP, type Physics, RAPIER } from '../physics/world';
import type { Obstacle } from '../player/vehicle';
import { glowMaterial } from '../render/glsl';
import type { Traffic } from './traffic';

/** Кольцо трамвая: два квартала от центра в каждую сторону, рельсы во внутренних полосах. */
const RING = 2, H = RING * PITCH, LANE = 2.7, STOP = 15.6, C = H - STOP;
const CARS = 3, LEN = 8.7, VMAX = 12.5;

/** Улица с рельсами: машины там держатся внешней полосы. */
export const tramStreet = (i: number, j: number, di: number, dj: number) => {
  const a = i + di, b = j + dj, m = Math.max(Math.abs(i), Math.abs(j), Math.abs(a), Math.abs(b));
  return m === RING && (di ? Math.abs(j) === RING : Math.abs(i) === RING);
};

/** Путь по кольцу: dir 0 — по внутренней стороне, 1 — навстречу по внешней. */
class Track {
  readonly r: number;
  readonly half: number;
  readonly side: number;
  readonly len: number;
  /** Стоп-линии: где по пути, какой перекрёсток, вдоль какой оси едем. */
  readonly stops: { s: number; i: number; j: number; axis: number }[] = [];
  constructor(readonly dir: number) {
    this.half = dir ? H + LANE : H - LANE;
    this.r = this.half - C;
    this.side = 2 * C + (this.r * Math.PI) / 2;
    this.len = this.side * 4;
    for (let k = 0; k < 4; k++)
      for (const n of [-1, 0, 1, 2]) {
        const [x, z] = this.turn(n * PITCH, -H, k), [dx] = this.turn(1, 0, k);
        this.stops.push({ s: k * this.side + n * PITCH - STOP + C, i: Math.round(x / PITCH), j: Math.round(z / PITCH), axis: Math.abs(dx) > 0.5 ? 0 : 1 });
      }
  }
  private turn(x: number, z: number, k: number): [number, number] {
    for (let n = 0; n < k; n++) [x, z] = [-z, x];
    return this.dir ? [-x, z] : [x, z];
  }
  /** Точка пути: x, z. */
  at(s: number): [number, number] {
    s = ((s % this.len) + this.len) % this.len;
    const k = Math.floor(s / this.side), t = s - k * this.side;
    if (t < 2 * C) return this.turn(t - C, -this.half, k);
    const a = (t - 2 * C) / this.r;
    return this.turn(C + this.r * Math.sin(a), -C - this.r * Math.cos(a), k);
  }
}

interface Tram { track: Track; s: number; v: number; wait: number; bell: number; segs: Seg[] }
interface Seg extends Obstacle { body: RAPIER.RigidBody; o: THREE.Object3D; end: number }

const DARK = new THREE.Color(0.03, 0.035, 0.045), BLUE = new THREE.Color('#1c4fa8'), WHITE = new THREE.Color(0.62, 0.65, 0.7), GLASS = new THREE.Color(0.015, 0.02, 0.03);
const WARM = new THREE.Color(0.85, 0.5, 0.2), CYAN = col(HEX.cyan, 2.4), PINK = col(HEX.magenta, 2.2), LAMP = new THREE.Color(8, 7.2, 6), RED = new THREE.Color(6, 0.2, 0.1);

/** Секция: кабина (кривой нос спереди) или средний вагон. */
function section(cab: boolean) {
  const F = cab ? 4.15 : 4.05, w = 2.42;
  const hull: [number, number][] = cab ? [[-4.05, 0.34], [3.75, 0.3], [4.15, 0.62], [4.18, 1.25], [3.55, 3.0], [3.2, 3.18], [-4.05, 3.18]] : [[-4.05, 0.34], [4.05, 0.34], [4.05, 3.18], [-4.05, 3.18]];
  const b = [tint(extrudeSide(hull, w, 0.1), BLUE), tint(boxAt(w + 0.03, 0.3, 7.7, 0, 2.86, -0.1), WHITE), tint(boxAt(w - 0.5, 0.26, 6.2, 0, 3.32, -0.4), DARK), tint(boxAt(w - 0.3, 2.5, 0.7, 0, 1.75, -4.3), DARK)];
  // Тележки под юбкой.
  for (const z of [-2.7, 2.6]) b.push(tint(boxAt(w - 0.3, 0.34, 1.9, 0, 0.24, z), DARK));
  // Лобовое стекло и белая маска.
  if (cab) b.push(tint(extrudeSide([[4.3, 1.42], [3.79, 2.72], [3.3, 2.72], [3.3, 1.42]], w - 0.24, 0.04), GLASS), tint(extrudeSide([[4.29, 0.7], [4.31, 1.3], [3.6, 1.3], [3.6, 0.7]], w - 0.5, 0.04), WHITE));
  else {
    // Пантограф: две тяги до контактного провода.
    const bar = (x: number, y0: number, z0: number, y1: number, z1: number) => tint(boxAt(0.05, 0.05, Math.hypot(y1 - y0, z1 - z0), 0, 0, 0).rotateX(-Math.atan2(y1 - y0, z1 - z0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2), DARK);
    for (const x of [-0.4, 0.4]) b.push(bar(x, 3.42, 0.9, 4.5, -0.4), bar(x * 0.7, 4.5, -0.4, 5.52, 0.5));
    b.push(tint(boxAt(1.6, 0.05, 0.14, 0, 5.54, 0.5), DARK), tint(boxAt(1.2, 0.22, 1.9, 0, 3.4, 0.3), DARK));
  }
  const g: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.012);
    // Окна с тёплым светом и силуэты пассажиров.
    for (let k = 0; k < 5; k++) {
      const z = -3.25 + k * 1.42;
      if (cab && z > 3) continue;
      b.push(tint(boxAt(0.03, 1.36, 1.34, x, 2.0, z), GLASS));
      g.push(tint(boxAt(0.034, 1.16, 1.16, x, 2.02, z), WARM));
      if ((k * 7 + (s > 0 ? 3 : 0) + (cab ? 1 : 0)) % 3) {
        b.push(tint(new THREE.SphereGeometry(0.13, 8, 6).scale(0.2, 1.1, 1).translate(x + s * 0.02, 1.98, z + 0.16 * s), GLASS), tint(boxAt(0.036, 0.46, 0.44, x + s * 0.004, 1.62, z + 0.16 * s), GLASS));
      }
    }
    g.push(tint(boxAt(0.03, 0.05, 7.8, x, 1.12, -0.05), CYAN), tint(boxAt(0.03, 0.05, 7.8, x, 0.42, -0.05), PINK), tint(boxAt(0.03, 0.05, 7.4, x, 3.06, -0.2), CYAN));
    if (cab) g.push(tint(boxAt(0.46, 0.12, 0.05, s * 0.78, 0.86, F + 0.12), LAMP), tint(boxAt(0.1, 0.42, 0.05, s * 1.06, 0.86, F + 0.1), CYAN), tint(boxAt(0.4, 0.07, 0.05, s * 0.82, 0.6, F + 0.1), RED));
  }
  return { body: merge(b), glow: merge(g) };
}

/** Трамваи по кольцу: едут по рельсам, стоят на светофорах, звонят и не сворачивают. */
export class Trams {
  readonly group = new THREE.Group();
  readonly segs: Seg[] = [];
  onBell: (d: number) => void = () => {};
  /** Кот стоит на рельсах, вожатый не выдержал. */
  onAngry: (x: number, z: number) => void = () => {};
  private list: Tram[] = [];
  private tracks = [new Track(0), new Track(1)];
  private meshes: THREE.InstancedMesh[] = [];
  private signs: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh;

  constructor(phys: Physics, private traffic: Traffic) {
    const cab = section(true), mid = section(false), per = 2;
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3 }), light = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const t of this.tracks)
      for (let k = 0; k < per; k++) {
        const tram: Tram = { track: t, s: (k * t.len) / per + t.dir * 180 + 60, v: 0, wait: 0, bell: 0, segs: [] };
        for (let q = 0; q < CARS; q++) {
          const body = phys.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -30, 0));
          phys.world.createCollider(RAPIER.ColliderDesc.cuboid(1.2, 1.45, 4.2).setTranslation(0, 1.75, 0).setFriction(0.3).setCollisionGroups(GROUP.car), body);
          const s: Seg = { x: 0, z: 0, yaw: 0, hw: 1.24, hl: 4.35, h: 3.3, vx: 0, vz: 0, bump: () => {}, body, o: new THREE.Object3D(), end: q === 0 ? 1 : q === CARS - 1 ? -1 : 0 };
          tram.segs.push(s);
          this.segs.push(s);
        }
        this.list.push(tram);
      }
    const n = this.segs.length;
    for (const [g, count] of [[cab, (n / CARS) * 2], [mid, n / CARS]] as const)
      for (const [geo, m] of [[g.body, paint], [g.glow, light]] as const) this.meshes.push(new THREE.InstancedMesh(geo, m, count));
    // Маршрутное табло над кабиной.
    const [cv, x] = canvas(512, 96);
    x.fillStyle = '#080604';
    x.fillRect(0, 0, 512, 96);
    x.fillStyle = '#ffb03a';
    x.font = '800 60px "Tektur Variable", sans-serif';
    x.textBaseline = 'middle';
    x.fillText('4', 22, 50);
    x.font = '700 46px "Tektur Variable", sans-serif';
    x.fillText('NOWA HUTA', 96, 51, 396);
    x.globalCompositeOperation = 'destination-out';
    x.globalAlpha = 0.5;
    for (let q = 0; q < 512; q += 6) x.fillRect(q, 0, 1.5, 96);
    for (let q = 0; q < 96; q += 6) x.fillRect(0, q, 512, 1.5);
    this.signs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 0.32).rotateX(-0.36).translate(0, 2.98, 3.79), new THREE.MeshBasicMaterial({ map: canvasTexture(cv), color: new THREE.Color(2.6, 2.6, 2.6) }), (n / CARS) * 2);
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.045, 10.4), glowMaterial(/* glsl */ `
      vec2 q = vUv - vec2(.5, 0.0); float w = .2 + vUv.y*.3; c = vec3(1.0,.9,.7)*exp(-(q.x*q.x)/(w*w)*2.4)*smoothstep(0.0,.1,vUv.y)*safePow(1.0 - vUv.y, 1.3)*.5;`), n / CARS);
    this.pools.layers.set(NO_REFLECT);
    this.meshes.push(this.signs, this.pools);
    for (const m of this.meshes) m.frustumCulled = false;
    this.group.add(...this.meshes, ...this.rails());
    this.place(0);
    this.sync();
  }

  /** Рельсы и контактный провод. */
  private rails() {
    const strip = (t: Track, off: number, w: number, y: number, pos: number[]) => {
      const s: number[] = [];
      for (let k = 0; k < 4; k++) {
        s.push(k * t.side);
        for (let q = 0; q <= 12; q++) s.push(k * t.side + 2 * C + ((t.r * Math.PI) / 2) * (q / 12) - (q === 12 ? 0.001 : 0));
      }
      s.push(t.len - 0.0005);
      let px: number[] | null = null;
      for (const v of s) {
        const [x, z] = t.at(v), [ax, az] = t.at(v - 0.05), [bx, bz] = t.at(v + 0.05), L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
        const q = [x + nx * (off - w), z + nz * (off - w), x + nx * (off + w), z + nz * (off + w)];
        if (px) pos.push(px[0], y, px[1], px[2], y, px[3], q[0], y, q[1], px[2], y, px[3], q[2], y, q[3], q[0], y, q[1]);
        px = q;
      }
    };
    const mesh = (pos: number[], m: THREE.Material) => {
      const g = new THREE.BufferGeometry(), up = new Float32Array(pos.length);
      for (let i = 1; i < up.length; i += 3) up[i] = 1;
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
      const o = new THREE.Mesh(g, m);
      o.frustumCulled = false;
      o.layers.set(NO_REFLECT);
      return o;
    };
    const bed: number[] = [], rail: number[] = [], wire: number[] = [];
    for (const t of this.tracks) {
      strip(t, 0, 1.12, 0.008, bed);
      for (const s of [-0.72, 0.72]) strip(t, s, 0.055, 0.014, rail);
      strip(t, 0, 0.02, 5.6, wire);
    }
    const off = (m: THREE.Material, k: number) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 2, side: THREE.DoubleSide });
    return [
      mesh(bed, off(new THREE.MeshStandardMaterial({ color: 0x17161b, metalness: 0.2, roughness: 0.55, transparent: true, opacity: 0.5, depthWrite: false }), 1)),
      mesh(rail, off(new THREE.MeshStandardMaterial({ color: 0x6d737d, metalness: 0.9, roughness: 0.42, envMapIntensity: 0.5 }), 3)),
      mesh(wire, new THREE.MeshBasicMaterial({ color: 0x0a0b10, side: THREE.DoubleSide })),
    ];
  }

  get actors() {
    return this.segs.map((s) => s.o);
  }
  private place(dt: number) {
    for (const t of this.list)
      t.segs.forEach((g, q) => {
        const mid = t.s - LEN * (q + 0.5), [ax, az] = t.track.at(mid - 2.7), [bx, bz] = t.track.at(mid + 2.7), x = (ax + bx) / 2, z = (az + bz) / 2;
        if (dt > 0) (g.vx = (x - g.x) / dt), (g.vz = (z - g.z) / dt);
        if (Math.hypot(g.vx, g.vz) > 30) g.vx = g.vz = 0;
        g.x = x;
        g.z = z;
        g.yaw = Math.atan2(bx - ax, bz - az);
        g.o.position.set(x, 0, z);
        g.o.rotation.set(0, g.yaw + (g.end < 0 ? Math.PI : 0), 0);
        g.body.setNextKinematicTranslation({ x, y: 0, z });
        g.body.setNextKinematicRotation(g.o.quaternion);
      });
  }
  /** Переносит позы в общие меши. В повторе позы ставит запись. */
  sync() {
    const [cb, cg, mb, mg] = this.meshes;
    let a = 0, b = 0, p = 0;
    for (const s of this.segs) {
      s.o.updateMatrix();
      if (!s.end) mb.setMatrixAt(b, s.o.matrix), mg.setMatrixAt(b++, s.o.matrix);
      else {
        for (const m of [cb, cg, this.signs]) m.setMatrixAt(a, s.o.matrix);
        a++;
        if (s.end > 0) this.pools.setMatrixAt(p++, s.o.matrix);
      }
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  near(p: THREE.Vector3, r = 16): Obstacle[] {
    return this.segs.filter((s) => Math.abs(s.x - p.x) < r && Math.abs(s.z - p.z) < r);
  }
  covers(x: number, y: number, z: number, m = 0.35) {
    return y < 3.5 + m && this.segs.some((c) => {
      const dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx) > 7 || Math.abs(dz) > 7) return false;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      return Math.abs(dx * s + dz * k) < c.hl + m && Math.abs(dx * k - dz * s) < c.hw + m;
    });
  }

  update(dt: number, p: THREE.Vector3, fallen: boolean) {
    for (const t of this.list) {
      const T = t.track, s = ((t.s % T.len) + T.len) % T.len;
      let want = VMAX;
      // Светофоры: как у машин, но тормозной путь длиннее.
      for (const q of T.stops) {
        let d = q.s - s - 0.6;
        if (d < -T.len / 2) d += T.len;
        if (d < -0.4 || d > 46) continue;
        if (this.traffic.signal(q.i, q.j, q.axis) !== 1 && !(d < 6 && t.v > 7)) want = Math.min(want, Math.sqrt(Math.max(0, d) * 4.4));
      }
      // Второй трамвай на том же пути.
      for (const o of this.list) {
        if (o === t || o.track !== T) continue;
        const gap = ((((o.s - t.s) % T.len) + T.len) % T.len) - LEN * CARS;
        if (gap > 0 && gap < 40) want = Math.min(want, Math.max(0, gap - 6) * 0.6);
      }
      // Кто стоит на рельсах впереди.
      t.bell -= dt;
      let stop = 99;
      for (let d = 1; d < 27; d += 2.6) {
        const [x, z] = T.at(t.s + d);
        if (p.y < 3 && Math.hypot(p.x - x, p.z - z) < 1.9) {
          stop = Math.min(stop, d);
          if (t.bell <= 0) (t.bell = 2.2), this.onBell(Math.hypot(p.x - x, p.z - z) + d), t.wait > 1.5 && !fallen && this.onAngry(x, z);
        }
        if (t.wait < 9) for (const c of this.traffic.cars) if (Math.abs(c.x - x) < 6 && Math.abs(c.z - z) < 6 && Math.hypot(c.x - x, c.z - z) < 1.7 + c.hl * (c.dyn ? 0.55 : 0.4)) stop = Math.min(stop, d);
      }
      if (stop < 90) want = Math.min(want, Math.sqrt(Math.max(0, stop - 2.4) * 7));
      t.wait = t.v < 0.4 && stop < 90 ? t.wait + dt : Math.max(0, t.wait - dt * 0.5);
      t.v += clamp(want - t.v, -5.5 * dt, 1.7 * dt);
      t.s = (t.s + Math.max(0, t.v) * dt) % T.len;
    }
    this.place(dt);
    this.sync();
  }
}
