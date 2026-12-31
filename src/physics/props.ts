import * as THREE from 'three';
import { HEX, PITCH, col } from '../config';
import { rng } from '../core/util';
import { boxAt, merge, tint } from '../core/geo';
import type { CityMap } from '../world/map';
import { GROUP, type Physics, RAPIER } from './world';

type Kind = 'cone' | 'crate' | 'bin' | 'barrel' | 'carton';
interface Prop { kind: Kind; idx: number; body: RAPIER.RigidBody; x: number; y: number; z: number; yaw: number; hitT: number }

/** Уличный хлам, который разлетается от удара: конусы, ящики, урны, бочки, коробки. */
export class Props {
  readonly group = new THREE.Group();
  private list: Prop[] = [];
  private byCol = new Map<number, Prop>();
  private meshes = {} as Record<Kind, { body: THREE.InstancedMesh; glow: THREE.InstancedMesh }>;
  private r = rng(2077);

  constructor(private phys: Physics, private map: CityMap) {
    const at: Record<Kind, [number, number, number, number][]> = { cone: [], crate: [], bin: [], barrel: [], carton: [] };
    const put = (k: Kind, x: number, z: number, y = 0, yaw = this.r() * 6.28) => at[k].push([x, map.slabHeight(x, z) + y, z, yaw]);
    const r = this.r;
    // Переулки: ящики, бочки и коробки вдоль стен.
    for (const [key, way] of map.alleys) {
      const [i, j] = key.split(',').map(Number), cx = (i + 0.5) * PITCH, cz = (j + 0.5) * PITCH;
      for (let n = 0; n < 5; n++) {
        const dir = way === '+' ? (n % 2 ? 'x' : 'z') : way, t = way === '+' ? (r() < 0.5 ? -1 : 1) * (6 + r() * 18) : (r() - 0.5) * 48, s = (r() < 0.5 ? -1 : 1) * (2.6 + r() * 0.5), k = (['crate', 'barrel', 'carton', 'carton'] as const)[Math.floor(r() * 4)];
        const [x, z] = dir === 'x' ? [cx + t, cz + s] : [cx + s, cz + t];
        if (map.rampAt(x, z)) continue;
        put(k, x, z);
        if (k === 'carton' && r() < 0.7) put('carton', x, z, 0.56);
      }
    }
    // Урны на тротуарах и дорожные работы с конусами.
    for (let n = 0; n < 60; n++) {
      const a = Math.floor(r() * 9 - 4) * PITCH + (r() < 0.5 ? -1 : 1) * 11.9, t = (Math.floor(r() * 8 - 4) + 0.25 + r() * 0.5) * PITCH;
      const [x, z] = r() < 0.5 ? [a, t] : [t, a];
      if (map.slabHeight(x, z) > 0.1 && Math.max(Math.abs(x), Math.abs(z)) > 80) put('bin', x, z, 0, 0);
    }
    for (let n = 0; n < 11; n++) {
      const a = Math.floor(r() * 9 - 4) * PITCH, t0 = (Math.floor(r() * 8 - 4) + 0.5) * PITCH, s = r() < 0.5 ? -1 : 1, h = r() < 0.5;
      if (Math.abs(a) < 90 && Math.abs(t0) < 90) continue;
      for (let k = 0; k < 6; k++) {
        const lat = a + s * (k === 0 || k === 5 ? 9.3 : 7.6), t = t0 + (k - 2.5) * 2.4;
        put('cone', h ? lat : t, h ? t : lat);
      }
      for (let k = 0; k < 2; k++) put('barrel', h ? a + s * 9.0 : t0 + k * 2 - 1, h ? t0 + k * 2 - 1 : a + s * 9.0);
    }
    // Пирамиды коробок там, где приземляются с трамплинов.
    for (const q of map.ramps) {
      if (q.y0 || q.hump || q.h > 5) continue;
      const s = Math.sin(q.yaw), c = Math.cos(q.yaw), d = q.len + 15;
      for (let row = 0; row < 4; row++)
        for (let k = 0; k < 4 - row; k++) {
          const la = (k - (3 - row) / 2) * 0.86, x = q.x + s * d + c * la, z = q.z + c * d - s * la;
          if (!map.blocked(x, z, 0.5, 0.6)) put('carton', x, z, row * 0.56, q.yaw);
        }
    }
    // На крышах депо — коробки и бочки по краям.
    for (const f of map.roofs)
      for (let k = 0; k < 7; k++) {
        const x = f.x + (r() - 0.5) * 22, z = f.z + (r() - 0.5) * 22;
        if (map.heightAt(x, z, 7) > 5 && Math.hypot(x - f.x, z - f.z) > 8 && !map.rampAt(x, z)) put((['crate', 'barrel', 'carton', 'cone'] as const)[k % 4], x, z, f.y - map.slabHeight(x, z));
      }
    const def: Record<Kind, { g: THREE.BufferGeometry; e: THREE.BufferGeometry; c: () => RAPIER.ColliderDesc; h: number }> = {
      cone: { ...cone(), c: () => RAPIER.ColliderDesc.cone(0.36, 0.24).setMass(3), h: 0.36 },
      crate: { ...crate(), c: () => RAPIER.ColliderDesc.roundCuboid(0.42, 0.3, 0.32, 0.02).setMass(22), h: 0.32 },
      bin: { ...bin(), c: () => RAPIER.ColliderDesc.cylinder(0.5, 0.29).setMass(16), h: 0.5 },
      barrel: { ...barrel(), c: () => RAPIER.ColliderDesc.cylinder(0.45, 0.3).setMass(28), h: 0.45 },
      carton: { ...carton(), c: () => RAPIER.ColliderDesc.roundCuboid(0.38, 0.265, 0.34, 0.015).setMass(5), h: 0.28 },
    };
    for (const k of Object.keys(def) as Kind[]) {
      const d = def[k], n = at[k].length;
      const body = new THREE.InstancedMesh(d.g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: k === 'barrel' || k === 'bin' ? 0.6 : 0.1 }), n);
      const glow = new THREE.InstancedMesh(d.e, new THREE.MeshBasicMaterial({ vertexColors: true }), n);
      body.frustumCulled = glow.frustumCulled = false;
      this.meshes[k] = { body, glow };
      this.group.add(body, glow);
      at[k].forEach(([x, y, z, yaw], idx) => {
        const b = phys.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + d.h + 0.01, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setLinearDamping(0.15).setAngularDamping(0.5).setSleeping(true));
        const c = phys.world.createCollider(d.c().setFriction(0.65).setRestitution(0.28).setCollisionGroups(GROUP.prop), b);
        const p: Prop = { kind: k, idx, body: b, x, y: y + d.h + 0.01, z, yaw, hitT: -9 };
        this.list.push(p);
        this.byCol.set(c.handle, p);
      });
    }
    this.sync(true);
  }

  reset() {
    for (const p of this.list) {
      p.body.setTranslation({ x: p.x, y: p.y, z: p.z }, false);
      p.body.setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }, false);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      p.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      p.body.sleep();
    }
    this.sync(true);
  }

  /** Что сбил скутер: каждый предмет сообщает об ударе один раз в секунду. */
  hits(t: number, speed: number, f: (x: number, y: number, z: number, kind: Kind) => void) {
    if (speed < 3) return;
    this.phys.touched((h) => {
      const p = this.byCol.get(h);
      if (!p || t - p.hitT < 1) return;
      p.hitT = t;
      const c = p.body.translation(), v = p.body.linvel();
      // Подбрасываем: иначе лёгкие предметы просто скользят перед колесом.
      p.body.setLinvel({ x: v.x + (Math.random() - 0.5) * 4, y: Math.max(v.y, 1.5 + speed * 0.13 * Math.random()), z: v.z + (Math.random() - 0.5) * 4 }, true);
      p.body.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 14 }, true);
      f(c.x, c.y, c.z, p.kind);
    });
  }

  sync(all = false) {
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), dirty = new Set<Kind>();
    for (const p of this.list) {
      if (!all && p.body.isSleeping()) continue;
      const t = p.body.translation(), r = p.body.rotation();
      m.compose(v.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), one);
      const k = this.meshes[p.kind];
      k.body.setMatrixAt(p.idx, m);
      k.glow.setMatrixAt(p.idx, m);
      dirty.add(p.kind);
    }
    for (const k of dirty) this.meshes[k].body.instanceMatrix.needsUpdate = this.meshes[k].glow.instanceMatrix.needsUpdate = true;
  }
}

const C = (h: string) => new THREE.Color(h);
const cone = () => ({
  g: merge([tint(new THREE.ConeGeometry(0.17, 0.66, 14).translate(0, 0.02, 0), C('#ff4a0a')), tint(boxAt(0.44, 0.05, 0.44, 0, -0.33, 0), C('#1a1a1e'))]),
  e: merge([tint(new THREE.CylinderGeometry(0.078, 0.112, 0.12, 14, 1, true).translate(0, 0.06, 0).scale(1.05, 1, 1.05), new THREE.Color(1.5, 1.4, 1.2))]),
});
const crate = () => ({
  g: merge([tint(boxAt(0.84, 0.6, 0.64, 0, 0, 0), C('#23262e')), ...[-1, 1].map((s) => tint(boxAt(0.88, 0.07, 0.68, 0, s * 0.27, 0), C('#3d424e'))), tint(boxAt(0.4, 0.2, 0.66, 0, 0, 0), C('#ff6b1a'))]),
  e: merge([tint(boxAt(0.7, 0.025, 0.69, 0, 0.17, 0), col(HEX.ember, 2.2))]),
});
const bin = () => ({
  g: merge([tint(new THREE.CylinderGeometry(0.29, 0.25, 0.92, 16).translate(0, -0.04, 0), C('#1b2029')), tint(new THREE.SphereGeometry(0.3, 16, 8, 0, 6.3, 0, 1.5).scale(1, 0.4, 1).translate(0, 0.41, 0), C('#3a4150'))]),
  e: merge([tint(new THREE.CylinderGeometry(0.293, 0.293, 0.03, 16, 1, true).translate(0, 0.3, 0), col(HEX.cyan, 1.8))]),
});
const barrel = () => ({
  g: merge([tint(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 18), C('#b04a0c')), ...[-0.42, -0.15, 0.15, 0.42].map((y) => tint(new THREE.CylinderGeometry(0.305, 0.305, 0.045, 18).translate(0, y, 0), C('#2a2a30')))]),
  e: merge([tint(new THREE.CylinderGeometry(0.294, 0.294, 0.06, 18, 1, true), new THREE.Color(1.9, 1.3, 0.1))]),
});
const carton = () => ({
  g: merge([tint(boxAt(0.78, 0.55, 0.7, 0, 0, 0), C('#a8713c')), tint(boxAt(0.79, 0.56, 0.1, 0, 0, 0), C('#d9b27c'))]),
  e: merge([tint(boxAt(0.24, 0.12, 0.712, 0.2, -0.1, 0), new THREE.Color(1.3, 0.35, 0.05))]),
});
