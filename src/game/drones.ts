import * as THREE from 'three';
import { NO_REFLECT } from '../config';
import { clamp, damp } from '../core/util';
import { bake, loft } from '../core/geo';
import { glowMaterial } from '../render/glsl';
import { GROUP, RAPIER } from '../physics/world';
import type { Game } from './ctx';

interface Drone {
  obj: THREE.Group; rotors: THREE.Object3D[]; cone: THREE.Mesh; coneMat: THREE.ShaderMaterial; lamp: THREE.MeshBasicMaterial;
  on: boolean; p: THREE.Vector3; v: THREE.Vector3; seat: number; lock: number; cool: number; hack: number; crumb: number;
  body: RAPIER.RigidBody | null; dead: number; lost: number;
}

/** Перехватчики корпорации KRAKORP: ловят прожектором, бьют импульсом. Кибер-глаз их взламывает. */
export class Drones {
  readonly group = new THREE.Group();
  /** Уровень тревоги 0–4: столько дронов в погоне. */
  heat = 0;
  hacked = 0;
  slow = 0;
  /** Настройки кибер-глаза, их меняет гараж. */
  range = 34;
  hackTime = 1.15;
  /** Дальность прожектора: в тумане меньше. */
  sight = 12;
  private list: Drone[] = [];
  private crumbs: THREE.Vector3[] = [];
  private crumbT = 0;
  private wave = 0;
  private beam: THREE.Mesh;
  private beamMat: THREE.ShaderMaterial;
  private target: Drone | null = null;
  private tip = false;
  private beepT = 0;

  constructor(private g: Game) {
    for (let i = 0; i < 4; i++) this.list.push(this.make(i));
    this.beamMat = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vN), V)), 1.5);
      c = mix(vec3(3.2,.9,.1), vec3(.1,2.6,3.4), uK) * e * (.55 + .45*sin(vUv.y*60.0 - uTime*38.0));`, { uK: { value: 0 } }, { side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1, true).translate(0, 0.5, 0), this.beamMat);
    this.beam.frustumCulled = false;
    this.beam.visible = false;
    this.group.add(this.beam);
  }

  private make(seat: number): Drone {
    const obj = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial({ color: 0x14161d, metalness: 0.85, roughness: 0.28 }), white = new THREE.MeshStandardMaterial({ color: 0xaeb4c0, metalness: 0.5, roughness: 0.35 });
    const lamp = new THREE.MeshBasicMaterial();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, p: THREE.Object3D = obj) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      p.add(o);
      return o;
    };
    add(loft([{ z: 0.62, y: 0, w: 0.05, h: 0.03 }, { z: 0.4, y: 0.02, w: 0.24, h: 0.12 }, { z: 0, y: 0.04, w: 0.33, h: 0.17 }, { z: -0.4, y: 0.05, w: 0.22, h: 0.12 }, { z: -0.62, y: 0.09, w: 0.07, h: 0.05 }], 24, 4), hull);
    add(loft([{ z: 0.3, y: 0.15, w: 0.1, h: 0.05 }, { z: 0, y: 0.19, w: 0.19, h: 0.07 }, { z: -0.4, y: 0.17, w: 0.1, h: 0.04 }], 20, 4), white);
    add(new THREE.SphereGeometry(0.1, 18, 12), lamp, 0, -0.1, 0.34);
    add(new THREE.TorusGeometry(0.12, 0.022, 8, 24), hull, 0, -0.1, 0.36);
    const rotors: THREE.Object3D[] = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * 0.62, z = sz * 0.46;
        const arm = add(new THREE.CylinderGeometry(0.032, 0.045, 0.62, 8).rotateZ(Math.PI / 2), hull, sx * 0.36, 0.06, z * 0.72);
        arm.rotation.y = -sx * sz * 0.42;
        add(new THREE.TorusGeometry(0.29, 0.026, 8, 30).rotateX(Math.PI / 2), hull, x, 0.1, z);
        add(new THREE.TorusGeometry(0.262, 0.008, 6, 30).rotateX(Math.PI / 2), lamp, x, 0.1, z);
        const r = add(new THREE.BoxGeometry(0.5, 0.008, 0.045), white, x, 0.1, z);
        add(new THREE.BoxGeometry(0.045, 0.008, 0.5), white, 0, 0, 0, r);
        rotors.push(r);
      }
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.02, 0.02, 0.5), lamp, s * 0.3, 0.02, 0);
    bake(obj, rotors);
    const coneMat = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vN), V)), 1.4);
      float h = 1.0 - vUv.y; c = mix(vec3(1.0,.05,.03), vec3(1.4,.9,.1), uLock) * e * (.24*pow(1.0-h,1.2) + .05 + .10*uLock) * (.8 + .2*sin(h*40.0 - uTime*14.0));`, { uLock: { value: 0 } }, { side: THREE.DoubleSide });
    const cone = add(new THREE.CylinderGeometry(0.08, 2.3, 1, 28, 1, true).translate(0, -0.5, 0), coneMat, 0, -0.1, 0.34);
    cone.layers.set(NO_REFLECT);
    obj.visible = false;
    obj.traverse((o) => (o.frustumCulled = false));
    this.group.add(obj);
    return { obj, rotors, cone, coneMat, lamp, on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), seat, lock: 0, cool: 0, hack: 0, crumb: 0, body: null, dead: 0, lost: 0 };
  }

  get bodies() {
    return this.list.map((d) => d.obj);
  }
  reset() {
    this.heat = this.hacked = this.slow = 0;
    this.wave = 0;
    this.crumbs = [];
    for (const d of this.list) this.remove(d);
    this.beam.visible = false;
    this.target = null;
    this.g.hud.reticle(null, 0, 0);
  }
  private remove(d: Drone) {
    d.on = d.obj.visible = false;
    d.dead = d.hack = d.lock = d.lost = 0;
    if (d.body) this.g.phys.world.removeRigidBody(d.body);
    d.body = null;
  }

  /** Поднимает тревогу: добавляет перехватчиков. */
  /** Небо чистое: дроны ослеплены или кот на службе у корпорации. */
  off = false;
  alert(n: number) {
    if (this.off) return;
    const before = this.heat;
    this.heat = clamp(this.heat + n, 0, 4);
    if (this.heat > before) {
      this.wave = 0.4;
      this.g.sound.play('siren');
      this.g.hud.pop(before ? 'More interceptors' : 'KRAKORP drones on your tail', 'mid', 'red');
      if (!this.tip) {
        this.tip = true;
        this.g.hud.hint('Hold E to hack a drone with the cyber eye, or lose them in the alleys');
      }
    }
  }
  get spots() {
    return this.list.filter((d) => d.on && !d.dead).map((d) => ({ x: d.p.x, z: d.p.z, c: '#ff3a24', r: 8 }));
  }
  get chasing() {
    return this.list.filter((d) => d.on && !d.dead).length;
  }

  private spawn(d: Drone) {
    const { car, city } = this.g, a = car.heading + Math.PI + (Math.random() - 0.5) * 0.9;
    this.remove(d);
    d.p.set(car.pos.x + Math.sin(a) * 58, 26, car.pos.z + Math.cos(a) * 58);
    if (city.map.blocked(d.p.x, d.p.z, d.p.y, 1)) d.p.y = 70;
    d.v.set(0, 0, 0);
    d.on = d.obj.visible = true;
    d.cool = 2;
    d.crumb = Math.max(0, this.crumbs.length - 12);
  }

  update(dt: number) {
    const { car, input, hud } = this.g;
    this.slow = Math.max(0, this.slow - dt);
    // След из точек: по нему дроны идут за угол, не пролетая сквозь дома.
    this.crumbT -= dt;
    if (this.crumbT <= 0) {
      this.crumbT = 0.25;
      this.crumbs.push(car.pos.clone());
      if (this.crumbs.length > 60) {
        this.crumbs.shift();
        for (const d of this.list) d.crumb = Math.max(0, d.crumb - 1);
      }
    }
    this.wave -= dt;
    if (this.wave <= 0 && this.chasing < Math.round(this.heat)) {
      const d = this.list.find((q) => !q.on);
      if (d) this.spawn(d);
      this.wave = 1.6;
    }

    const eye = this.g.eye(_e);
    let best: Drone | null = null, bd = this.range;
    for (const d of this.list) {
      if (!d.on) continue;
      if (d.dead) {
        this.fall(d, dt);
        continue;
      }
      this.fly(d, dt);
      const q = d.p.distanceTo(eye);
      if (q < bd && this.clear(eye, d.p)) (bd = q), (best = d);
      if (d.lost > 6) {
        // Оторвались: тревога падает.
        this.remove(d);
        this.heat = Math.max(0, this.heat - 1);
        car.boost = Math.min(1, car.boost + 0.15);
        hud.pop('Lost them', 'small', 'cyan');
      }
    }
    // Взлом держит выбранную цель, пока она видна.
    if (this.target && (!this.target.on || this.target.dead || this.target.p.distanceTo(eye) > this.range * 1.15)) this.target = null;
    const want = input.hack && !this.g.fallen;
    if (!want || !this.target) this.target = best;
    const t = this.target;
    this.beam.visible = false;
    if (t) {
      if (want) {
        t.hack = Math.min(1, t.hack + dt / this.hackTime);
        this.link(t.p, t.hack, dt);
        if (t.hack >= 1) this.kill(t);
      } else t.hack = Math.max(0, t.hack - dt * 0.7);
    }
    hud.reticle(t && !t.dead ? t.p : null, t?.hack ?? 0, want ? 1 : 0, this.g.camera);
  }

  /** Луч взлома из глаза в цель: им же пользуется финал. null — погасить. */
  link(p: THREE.Vector3 | null, k: number, dt: number) {
    this.beam.visible = !!p;
    if (!p) return;
    const eye = this.g.eye(_e2);
    this.beam.position.copy(eye);
    _d.subVectors(p, eye);
    this.beam.scale.set(1, _d.length(), 1);
    this.beam.quaternion.setFromUnitVectors(_up, _d.normalize());
    this.beamMat.uniforms.uK.value = k;
    this.beepT -= dt;
    if (this.beepT <= 0) (this.beepT = 0.11 - k * 0.06), this.g.sound.play('hack', 0.5 + k);
  }

  /** Кот-помощник уводит один дрон прочь. */
  lure() {
    const d = this.list.find((q) => q.on && !q.dead);
    if (!d) return false;
    this.g.fx.burst(26, d.p.x, d.p.y, d.p.z, 5, [4, 0.8, 3], 0.05);
    if (this.target === d) this.target = null;
    this.remove(d);
    this.heat = Math.max(0, this.heat - 1);
    return true;
  }

  /** Молния сбивает случайный дрон. */
  zap() {
    const d = this.list.find((q) => q.on && !q.dead);
    if (!d || Math.random() < 0.45) return;
    this.g.fx.burst(60, d.p.x, d.p.y, d.p.z, 9, [3, 4, 8], 0.07);
    this.kill(d, 'Lightning got a drone +25 zł');
  }

  private clear(a: THREE.Vector3, b: THREE.Vector3) {
    for (let i = 1; i < 8; i++) {
      _q.lerpVectors(a, b, i / 8);
      if (this.g.city.map.blocked(_q.x, _q.z, _q.y)) return false;
    }
    return true;
  }

  private fly(d: Drone, dt: number) {
    const { car, city, sound, hud, chase, fx } = this.g, map = city.map, t = this.g.time;
    const seatA = d.seat * 1.57 + t * 0.35, ahead = clamp(car.speed / 30, 0, 1);
    // Держатся впереди кота, чтобы игрок видел, кого взламывать.
    const goal = _g.set(car.pos.x + Math.sin(car.heading) * 6.5 + car.vel.x * 0.28 + Math.cos(seatA) * (3.4 - ahead), car.pos.y + 4.7 + Math.sin(t * 1.7 + d.seat) * 0.5, car.pos.z + Math.cos(car.heading) * 6.5 + car.vel.z * 0.28 + Math.sin(seatA) * (3.4 - ahead));
    const see = this.clear(d.p, _q2.copy(car.pos).setY(car.pos.y + 2));
    if (!see && this.crumbs.length) {
      // Не видим кота — идём по следу.
      d.crumb = Math.min(d.crumb, this.crumbs.length - 1);
      const c = this.crumbs[d.crumb];
      if (Math.hypot(c.x - d.p.x, c.z - d.p.z) < 7 && d.crumb < this.crumbs.length - 1) d.crumb++;
      goal.set(c.x, c.y + 6.5, c.z);
    } else d.crumb = Math.max(d.crumb, this.crumbs.length - 2);
    const dist = Math.hypot(car.pos.x - d.p.x, car.pos.z - d.p.z);
    d.lost = !see && dist > 32 ? d.lost + dt : dist > 130 ? d.lost + dt : Math.max(0, d.lost - dt * 2);
    _d.subVectors(goal, d.p);
    const far = _d.length(), top = 33 + this.heat * 0.8, sp = Math.min(top, far * 3.2);
    _d.normalize().multiplyScalar(sp);
    d.v.x = damp(d.v.x, _d.x, 3.4, dt);
    d.v.y = damp(d.v.y, _d.y, 3.4, dt);
    d.v.z = damp(d.v.z, _d.z, 3.4, dt);
    for (const o of this.list) if (o !== d && o.on && !o.dead) {
      const q = _q.subVectors(d.p, o.p), l = q.length();
      if (l < 2.4 && l > 0.01) d.v.addScaledVector(q, (2.4 - l) * 4 * dt * 5);
    }
    const nx = d.p.x + d.v.x * dt, nz = d.p.z + d.v.z * dt;
    if (!map.blocked(nx, d.p.z, d.p.y, 0.7)) d.p.x = nx;
    else (d.v.x *= -0.2), (d.p.y += 9 * dt);
    if (!map.blocked(d.p.x, nz, d.p.y, 0.7)) d.p.z = nz;
    else (d.v.z *= -0.2), (d.p.y += 9 * dt);
    d.p.y = Math.max(2.4, d.p.y + d.v.y * dt);

    // Прожектор и захват.
    d.cool -= dt;
    const seen = see && dist < this.sight && !this.g.fallen;
    const was = d.lock;
    d.lock = clamp(d.lock + (seen && d.cool <= 0 ? dt / 2.3 : -dt / 1.2), 0, 1);
    if (d.lock > 0.5 && was <= 0.5) sound.play('lock');
    if (d.lock >= 1) {
      d.lock = 0;
      d.cool = 4.5;
      this.slow = 1.7;
      car.boost = Math.max(0, car.boost - 0.25);
      this.g.clock -= 3;
      hud.pop('EMP hit: −3 s, boost drained', 'mid', 'red');
      hud.face('worried', 1.6);
      sound.play('emp');
      chase.kick(0.5);
      fx.burst(36, car.pos.x, car.pos.y + 1, car.pos.z, 6, [0.4, 1.6, 5], 0.05);
    }
    const o = d.obj;
    o.position.copy(d.p);
    const yaw = Math.atan2(car.pos.x - d.p.x, car.pos.z - d.p.z);
    o.rotation.set(clamp((d.v.x * Math.sin(yaw) + d.v.z * Math.cos(yaw)) * 0.016, -0.5, 0.5), yaw, clamp((-d.v.x * Math.cos(yaw) + d.v.z * Math.sin(yaw)) * -0.018, -0.5, 0.5), 'YXZ');
    for (const r of d.rotors) r.rotation.y += dt * 47;
    const h = clamp(d.hack);
    d.lamp.color.setRGB(7 * (1 - h) + d.lock * 3, 0.3 + d.lock * 2.4 + h * 5, 0.2 + h * 7);
    if (h > 0 && Math.random() < h * 0.5) fx.burst(1, d.p.x, d.p.y, d.p.z, 3, [0.3, 3, 4], 0.04);
    // Луч смотрит на кота.
    const L = Math.min(14, d.p.distanceTo(car.pos));
    d.cone.visible = dist < 26;
    d.coneMat.uniforms.uLock.value = d.lock;
    o.updateMatrixWorld();
    _q.copy(car.pos).setY(car.pos.y + 0.4);
    o.worldToLocal(_q).sub(d.cone.position).normalize();
    d.cone.quaternion.setFromUnitVectors(_down, _q);
    d.cone.scale.set(L / 9, L + 0.6, L / 9);
  }

  /** Взломан: теряет тягу, падает твёрдым телом и взрывается. */
  private kill(d: Drone, text = 'Drone hacked +25 zł') {
    const { sound, hud, car, chase, phys } = this.g;
    d.dead = 0.001;
    d.hack = 1;
    d.cone.visible = false;
    this.hacked++;
    this.heat = Math.max(0, this.heat - 1);
    d.lamp.color.setRGB(0.2, 5, 6);
    d.body = phys.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(d.p.x, d.p.y, d.p.z).setRotation(d.obj.quaternion).setLinvel(d.v.x * 0.7, 2, d.v.z * 0.7).setAngvel({ x: Math.random() * 12 - 6, y: 9, z: Math.random() * 12 - 6 }));
    phys.world.createCollider(RAPIER.ColliderDesc.cuboid(0.7, 0.16, 0.6).setMass(18).setRestitution(0.3).setFriction(0.5).setCollisionGroups(GROUP.prop), d.body);
    this.g.earn(25);
    this.g.style(40);
    car.boost = Math.min(1, car.boost + 0.3);
    chase.kick(0.12);
    sound.play('hacked');
    hud.pop(text, 'mid', 'cyan');
    hud.face('wink', 1.6);
    this.target = null;
  }
  private fall(d: Drone, dt: number) {
    const { fx, sound } = this.g, t = d.body!.translation(), r = d.body!.rotation(), was = d.dead;
    d.dead += dt;
    d.p.set(t.x, t.y, t.z);
    d.obj.position.copy(d.p);
    d.obj.quaternion.set(r.x, r.y, r.z, r.w);
    if (Math.random() < 0.6) fx.emit(t.x, t.y, t.z, 0, 1.5, 0, 0.25, 0.28, 0.34, 0.8, 0.35, -1);
    if (d.dead > 1.5 && was <= 1.5) {
      sound.play('boom', clamp(1.2 - d.p.distanceTo(this.g.car.pos) / 70, 0.1, 1));
      fx.burst(70, t.x, t.y + 0.2, t.z, 9, [7, 2.6, 0.4], 0.07);
      fx.burst(24, t.x, t.y + 0.2, t.z, 4, [1.2, 3, 4], 0.05);
      this.remove(d);
    }
  }
}
const _e = new THREE.Vector3(), _e2 = new THREE.Vector3(), _d = new THREE.Vector3(), _g = new THREE.Vector3(), _q = new THREE.Vector3(), _q2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _down = new THREE.Vector3(0, -1, 0);
