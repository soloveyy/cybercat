import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Slab } from '../world/ground';
import type { CityMap } from '../world/map';
import type { BodyPart } from '../player/cat';
import { CURB } from '../config';

export { RAPIER };
const bit = { fixed: 1, car: 2, prop: 4, player: 8, rag: 16, bike: 32 };
const groups = (me: number, hits: number) => (me << 16) | hits;
export const GROUP = {
  fixed: groups(bit.fixed, 0xffff),
  car: groups(bit.car, bit.fixed | bit.car | bit.prop | bit.rag | bit.bike),
  prop: groups(bit.prop, 0xffff),
  player: groups(bit.player, bit.prop),
  rag: groups(bit.rag, bit.fixed | bit.car | bit.prop),
  bike: groups(bit.bike, bit.fixed | bit.car | bit.prop),
};

/** Мир твёрдых тел: город неподвижен, машины, предметы, скутер и кот — тела. */
export class Physics {
  readonly world: RAPIER.World;
  private player: RAPIER.RigidBody;
  private playerCol: RAPIER.Collider;
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);

  static async create(map: CityMap, slabs: Slab[], posts: { x: number; z: number }[]) {
    await RAPIER.init();
    return new Physics(map, slabs, posts);
  }

  private constructor(map: CityMap, slabs: Slab[], posts: { x: number; z: number }[]) {
    const w = (this.world = new RAPIER.World({ x: 0, y: -15, z: 0 }));
    const fixed = (d: RAPIER.ColliderDesc, x: number, y: number, z: number) => w.createCollider(d.setTranslation(x, y, z).setFriction(0.7).setRestitution(0.12).setCollisionGroups(GROUP.fixed));
    fixed(RAPIER.ColliderDesc.cuboid(900, 2, 900), 0, -2, 0);
    for (const s of slabs) fixed(RAPIER.ColliderDesc.cuboid((s.x1 - s.x0) / 2, CURB / 2, (s.z1 - s.z0) / 2), (s.x0 + s.x1) / 2, CURB / 2, (s.z0 + s.z1) / 2);
    for (const b of map.boxes) fixed(RAPIER.ColliderDesc.cuboid((b.x1 - b.x0) / 2, b.h / 2, (b.z1 - b.z0) / 2), (b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2);
    for (const p of posts) fixed(RAPIER.ColliderDesc.cylinder(3.7, 0.11), p.x, 3.7, p.z);
    for (const r of map.ramps) {
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw), pts: number[] = [];
      for (const la of [-r.w / 2, r.w / 2]) for (const [al, y] of [[0, 0], [r.len, 0], [r.len, r.h]]) pts.push(r.x + s * al + c * la, y + CURB + (r.y0 ?? 0), r.z + c * al - s * la);
      const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (d) fixed(d, 0, 0, 0);
    }
    for (const m of map.mounds) {
      const pts: number[] = [];
      for (let i = 0; i <= 6; i++) for (let k = 0; k < 20; k++) pts.push(m.x + Math.sin((k / 20) * 6.2832) * m.r * (1 - i / 6), CURB + m.h * (0.5 + 0.5 * Math.cos(Math.PI * (1 - i / 6))), m.z + Math.cos((k / 20) * 6.2832) * m.r * (1 - i / 6));
      const ix: number[] = [];
      for (let i = 0; i < 6; i++) for (let k = 0; k < 20; k++) {
        const a = i * 20 + k, b = i * 20 + ((k + 1) % 20);
        ix.push(a, b, a + 20, b, b + 20, a + 20);
      }
      fixed(RAPIER.ColliderDesc.trimesh(new Float32Array(pts), new Uint32Array(ix)), 0, 0, 0);
    }
    this.player = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -40, 0));
    this.playerCol = w.createCollider(RAPIER.ColliderDesc.cuboid(0.36, 0.7, 0.95).setTranslation(0, 0.8, 0).setFriction(0.3).setCollisionGroups(GROUP.player), this.player);
  }

  /** Кинематический двойник скутера: раскидывает предметы, пока кот едет. */
  movePlayer(p: THREE.Vector3, heading: number, active: boolean) {
    this.q.setFromAxisAngle(this.up, heading);
    const cur = this.player.translation();
    if (!active || cur.y < -20 || Math.hypot(cur.x - p.x, cur.z - p.z) > 4) this.player.setTranslation(active ? p : { x: 0, y: -40, z: 0 }, true);
    if (active) this.player.setNextKinematicTranslation(p);
    this.player.setNextKinematicRotation(this.q);
  }
  /** Предметы, которых скутер касается прямо сейчас. */
  touched(f: (handle: number) => void) {
    this.world.contactPairsWith(this.playerCol, (c) => f(c.handle));
  }

  step(dt: number) {
    if (dt <= 0) return;
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step();
  }
}

const v3 = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z });

interface Loose { obj: THREE.Object3D; body: RAPIER.RigidBody; off: THREE.Matrix4; home: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion }

/** Авария: кот летит тряпичной куклой, скутер кувыркается отдельно. */
export class Tumble {
  active = false;
  t = 0;
  readonly pos = new THREE.Vector3();
  speed = 0;
  private loose: Loose[] = [];
  private bike: RAPIER.RigidBody | null = null;

  constructor(private phys: Physics, private scene: THREE.Scene, private parts: BodyPart[], private cat: THREE.Object3D, private bikeObj: THREE.Object3D) {}

  start(vel: THREE.Vector3, power: number) {
    const w = this.phys.world;
    this.active = true;
    this.t = 0;
    this.cat.updateWorldMatrix(true, true);
    this.bikeObj.updateWorldMatrix(true, true);
    const M = this.cat.matrixWorld, rot = new THREE.Quaternion().setFromRotationMatrix(M);
    const made = new Map<string, { body: RAPIER.RigidBody; c: THREE.Vector3 }>();
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rot), side = new THREE.Vector3(1, 0, 0).applyQuaternion(rot);
    const lift = 2.6 + Math.min(4.2, power * 0.13);
    const fly = vel.clone().multiplyScalar(0.62);
    // Сначала вынимаем все части из иерархии, запоминая место посадки.
    const homes = [...this.parts.map((p) => p.obj), this.bikeObj].map((o) => ({ o, home: o.parent!, pos: o.position.clone(), quat: o.quaternion.clone() }));
    for (const h of homes) this.scene.attach(h.o);

    const register = (o: THREE.Object3D, body: RAPIER.RigidBody, at: THREE.Vector3) => {
      const B = new THREE.Matrix4().compose(at, rot, new THREE.Vector3(1, 1, 1)).invert();
      o.updateMatrixWorld(true);
      const h = homes.find((q) => q.o === o)!;
      this.loose.push({ obj: o, body, off: B.multiply(o.matrixWorld), home: h.home, pos: h.pos, quat: h.quat });
    };

    for (const p of this.parts) {
      const c = p.a.clone().add(p.b).multiplyScalar(0.5), at = c.clone().applyMatrix4(M);
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(rot).setLinvel(fly.x, fly.y + lift, fly.z).setLinearDamping(0.08).setAngularDamping(p.name === 'torso' ? 0.7 : 2.6).setCcdEnabled(true));
      const d = p.b.clone().sub(p.a), len = d.length();
      const col = len < 0.02 ? RAPIER.ColliderDesc.ball(p.r) : RAPIER.ColliderDesc.capsule(len / 2, p.r);
      if (len >= 0.02) col.setRotation(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      w.createCollider(col.setMass(p.mass).setFriction(0.75).setRestitution(0.22).setCollisionGroups(GROUP.rag), body);
      made.set(p.name, { body, c });
      register(p.obj, body, at);
      if (p.parent) {
        const q = made.get(p.parent)!, a1 = p.anchor!.clone().sub(q.c), a2 = p.anchor!.clone().sub(c);
        const data = p.hinge ? RAPIER.JointData.revolute(v3(a1), v3(a2), { x: 1, y: 0, z: 0 }) : RAPIER.JointData.spherical(v3(a1), v3(a2));
        const j = w.createImpulseJoint(data, q.body, body, true);
        if (p.hinge) (j as RAPIER.RevoluteImpulseJoint).setLimits(p.hinge[0], p.hinge[1]);
      }
    }
    // Кувырок вперёд через руль.
    const spin = side.clone().multiplyScalar(3.4 + power * 0.1).addScaledVector(fwd, (Math.random() - 0.5) * 5);
    made.get('torso')!.body.setAngvel(v3(spin), true);

    const at = new THREE.Vector3(0, 0.5, 0).applyMatrix4(this.bikeObj.matrixWorld);
    this.bike = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 0.05, at.z).setRotation(rot).setLinvel(-vel.x * 0.18, 1.2 + power * 0.07, -vel.z * 0.18).setAngvel({ x: side.x * 2.4, y: (Math.random() - 0.5) * 7, z: side.z * 2.4 + (Math.random() - 0.5) * 6 }).setCcdEnabled(true));
    w.createCollider(RAPIER.ColliderDesc.roundCuboid(0.2, 0.24, 0.88, 0.04).setMass(120).setFriction(0.5).setRestitution(0.25).setCollisionGroups(GROUP.bike), this.bike);
    w.createCollider(RAPIER.ColliderDesc.cuboid(0.24, 0.2, 0.2).setTranslation(0, 0.53, -0.8).setMass(10).setFriction(0.5).setCollisionGroups(GROUP.bike), this.bike);
    register(this.bikeObj, this.bike, at);
    this.sync();
  }

  get bikePos() {
    return this.bike?.translation() ?? null;
  }
  get bikeSpeed() {
    const v = this.bike?.linvel();
    return v ? Math.hypot(v.x, v.y, v.z) : 0;
  }

  update(dt: number) {
    if (!this.active) return;
    this.t += dt;
    this.sync();
  }

  private sync() {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const l of this.loose) {
      const t = l.body.translation(), r = l.body.rotation();
      m.compose(p.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), one).multiply(l.off).decompose(l.obj.position, l.obj.quaternion, s);
    }
    const t = this.loose[0].body.translation(), v = this.loose[0].body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.speed = Math.hypot(v.x, v.y, v.z);
  }

  // ---------- повторы: те же части, но по записи, а не по физике ----------
  private get objs() {
    return (this.all ??= [...this.parts.map((p) => p.obj), this.bikeObj]);
  }
  private all: THREE.Object3D[] | null = null;
  private strings: { o: THREE.Object3D; home: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion }[] = [];
  /** Где кот в кадре повтора. */
  readonly seen = new THREE.Vector3();
  get poseSize() {
    return this.objs.length * 7;
  }
  snapshot(out: Float32Array, o: number) {
    if (this.active) for (const q of this.objs) out.set([q.position.x, q.position.y, q.position.z, q.quaternion.x, q.quaternion.y, q.quaternion.z, q.quaternion.w], (o += 7) - 7);
  }
  puppet(d: Float32Array | null, a: number, b: number, k: number) {
    if (!d) {
      for (const h of this.strings) {
        h.home.add(h.o);
        h.o.position.copy(h.pos);
        h.o.quaternion.copy(h.quat);
      }
      this.strings = [];
      return;
    }
    if (!this.strings.length) {
      this.strings = this.objs.map((o) => ({ o, home: o.parent!, pos: o.position.clone(), quat: o.quaternion.clone() }));
      for (const h of this.strings) this.scene.attach(h.o);
    }
    const q = new THREE.Quaternion();
    this.objs.forEach((o, i) => {
      const x = a + i * 7, y = b + i * 7;
      // Следующий кадр может быть уже без падения: там нули.
      const u = d[y + 3] || d[y + 4] || d[y + 5] || d[y + 6] ? k : 0;
      o.position.set(d[x] + (d[y] - d[x]) * u, d[x + 1] + (d[y + 1] - d[x + 1]) * u, d[x + 2] + (d[y + 2] - d[x + 2]) * u);
      o.quaternion.set(d[x + 3], d[x + 4], d[x + 5], d[x + 6]).slerp(q.set(d[y + 3], d[y + 4], d[y + 5], d[y + 6]), u);
    });
    this.objs[0].updateWorldMatrix(true, false);
    this.seen.set(0, 1, -0.18).applyMatrix4(this.objs[0].matrixWorld);
  }

  /** Собираем кота обратно на скутер. */
  stop() {
    for (const l of this.loose) {
      l.home.add(l.obj);
      l.obj.position.copy(l.pos);
      l.obj.quaternion.copy(l.quat);
      this.phys.world.removeRigidBody(l.body);
    }
    this.loose = [];
    this.bike = null;
    this.active = false;
  }
}
