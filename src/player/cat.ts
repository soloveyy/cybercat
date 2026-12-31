import * as THREE from 'three';
import { HEX, neonMat } from '../config';
import { canvas, canvasTexture, clamp, damp } from '../core/util';
import { bake, loft } from '../core/geo';
import { armorMaterial } from './materials';

export type Mood = 'smirk' | 'angry' | 'happy' | 'shock';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Часть тела для падения: отрезок a–b с радиусом r, сустав anchor с родителем. */
export interface BodyPart { name: string; obj: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; r: number; mass: number; parent?: string; anchor?: THREE.Vector3; hinge?: [number, number] }

export interface Fur { base: string; edge: string; stripe: string; cheek: string }
export const GINGER: Fur = { base: '#ff8f10', edge: '#f07206', stripe: '#cc3006', cheek: 'rgba(214,48,10,.70)' };

/** Кот CE-86 в посадке на скутере. Начало координат — у земли под скутером, вперёд — +Z. */
export class Cat {
  readonly group = new THREE.Group();
  readonly head = new THREE.Group();
  private torso = new THREE.Group();
  private face: THREE.MeshPhysicalMaterial;
  private faces: Record<Mood, THREE.Texture>;
  private eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3, 0.6) });
  private tail: THREE.Mesh[] = [];
  private tailPts: THREE.Vector3[] = [];
  private armor = armorMaterial(1, 1, 9, 1);
  private plate = armorMaterial(0.6, 0.6, 5, 2);
  private dark = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, metalness: 0.6, roughness: 0.42 });
  private mood: Mood = 'smirk';
  private yaw = 0;
  readonly parts: BodyPart[] = [];

  private back: THREE.MeshPhysicalMaterial;
  private furA = new THREE.MeshPhysicalMaterial({ color: 0xff8412, roughness: 0.55, clearcoat: 0.2, envMapIntensity: 0.5 });
  private furB = new THREE.MeshPhysicalMaterial({ color: 0xc93208, roughness: 0.55, clearcoat: 0.2, envMapIntensity: 0.5 });

  constructor(private fur: Fur = GINGER) {
    // Соперникам хватает одного злого лица, герою нужны все.
    this.faces = faceSet(fur);
    this.face = skin(this.faces.smirk);
    this.back = skin(faceTexture('back', fur));
    if (fur !== GINGER) this.furA.color.set(fur.base), this.furB.color.set(fur.stripe);
    this.group.add(this.torso);
    this.parts.push({ name: 'torso', obj: this.torso, a: V(0, 0.86, -0.22), b: V(0, 1.12, -0.15), r: 0.16, mass: 14 });
    this.buildHead();
    this.parts.push({ name: 'head', obj: this.head, a: V(0, 1.5, -0.1), b: V(0, 1.5, -0.1), r: 0.27, mass: 5, parent: 'torso', anchor: V(0, 1.27, -0.11) });
    this.buildBody();
    this.buildTail();
    const objs = this.parts.map((p) => p.obj);
    for (const p of this.parts) bake(p.obj, [...objs, ...this.tail]);
    this.group.traverse((o) => (o.frustumCulled = false));
  }

  setFur(f: Fur) {
    if (f === this.fur) return;
    this.fur = f;
    this.faces = faceSet(f);
    this.face.map = this.faces[this.mood];
    this.back.map = faceTexture('back', f);
    this.furA.color.set(f.base);
    this.furB.color.set(f.stripe);
  }
  setMood(m: Mood) {
    if (m === this.mood) return;
    this.mood = m;
    this.face.map = this.faces[m];
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }

  private buildHead() {
    const H = this.head, R = V(0.315, 0.268, 0.285);
    // Две полусферы с плоской проекцией: лицо не искажается, шов прячет обруч.
    const half = (front: boolean) => {
      const g = new THREE.SphereGeometry(1, 48, 40, front ? 0 : Math.PI, Math.PI);
      const p = g.getAttribute('position'), u = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) * (front ? 1 : -1) + 1) / 2, (p.getY(i) + 1) / 2);
      return g;
    };
    const f = this.mesh(half(true), this.face, H), b = this.mesh(half(false), this.back, H);
    f.scale.copy(R);
    b.scale.copy(R);

    // Бронированный обруч за ушами.
    const ring = [[0.985, 0.03], [1.055, 0.02], [1.085, -0.04], [1.085, -0.12], [1.05, -0.165], [0.9, -0.17]].reverse().map(([r, z]) => new THREE.Vector2(r, z));
    const band = this.mesh(new THREE.LatheGeometry(ring, 64).rotateX(Math.PI / 2), this.plate, H);
    band.scale.set(R.x, R.y, 1);
    band.rotation.y = 0;
    const led = this.mesh(new THREE.TorusGeometry(1.092, 0.006, 6, 80), neonMat(HEX.ember, 3), H, 0, 0, -0.08);
    led.scale.set(R.x, R.y, 1);

    // Уши: чёрная рамка, оранжевая вставка, красная середина.
    const tri = (w: number, h: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w, 0);
      s.quadraticCurveTo(-w * 0.72, h * 0.62, -w * 0.1, h * 0.97);
      s.quadraticCurveTo(0, h * 1.04, w * 0.1, h * 0.97);
      s.quadraticCurveTo(w * 0.72, h * 0.62, w, 0);
      s.quadraticCurveTo(0, -h * 0.14, -w, 0);
      return s;
    };
    const ex = (w: number, h: number, d: number) => new THREE.ExtrudeGeometry(tri(w, h), { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 14 });
    const orange = this.furA;
    const red = new THREE.MeshPhysicalMaterial({ color: 0xe03a12, roughness: 0.55, emissive: 0xff3300, emissiveIntensity: 0.12 });
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      this.mesh(ex(0.118, 0.205, 0.07), this.plate, e, 0, 0, -0.05);
      this.mesh(ex(0.088, 0.152, 0.01), orange, e, 0, 0.014, 0.024);
      this.mesh(ex(0.064, 0.112, 0.006), this.dark, e, 0, 0.02, 0.037);
      this.mesh(ex(0.048, 0.086, 0.006), red, e, 0, 0.026, 0.046);
      e.position.set(s * 0.198, 0.176, -0.05);
      e.rotation.set(-0.06, s * 0.16, -s * 0.5);
      H.add(e);
    }

    // Кибер-глаз.
    const eye = new THREE.Group();
    const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 48).rotateX(Math.PI / 2);
    this.mesh(lathe([[0.0, -0.05], [0.1, -0.05], [0.106, 0.0], [0.1, 0.024], [0.083, 0.032], [0.078, 0.02], [0.07, 0.014], [0.064, 0.022], [0.056, 0.022], [0.05, 0.006], [0.034, 0.0], [0, 0]]), this.dark, eye);
    this.mesh(new THREE.TorusGeometry(0.06, 0.0035, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.6, 0.08) }), eye, 0, 0, 0.022);
    this.mesh(new THREE.TorusGeometry(0.036, 0.003, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.7, 0.1) }), eye, 0, 0, 0.004);
    this.mesh(new THREE.SphereGeometry(0.02, 20, 14).scale(1, 1, 0.6), this.eye, eye, 0, 0, 0.006);
    this.mesh(new THREE.TorusGeometry(0.093, 0.005, 8, 24, 1.3), neonMat(HEX.cyan, 3), eye, 0, 0, 0.026).rotation.z = 1.5;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      this.mesh(new THREE.BoxGeometry(0.016, 0.02, 0.018), this.dark, eye, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.008).rotation.z = a;
    }
    eye.position.set(-0.163, 0.002, 0.238);
    eye.rotation.y = -0.34;
    H.add(eye);
    const strap = this.mesh(new THREE.BoxGeometry(0.035, 0.045, 0.24), this.plate, H, -0.296, 0.0, 0.1);
    strap.rotation.y = 0.34;

    // Нос и усы.
    const black = new THREE.MeshPhysicalMaterial({ color: 0x08080a, roughness: 0.25, clearcoat: 1 });
    this.mesh(new THREE.SphereGeometry(0.033, 20, 14).scale(1.25, 0.82, 0.8), black, H, 0, -0.085, 0.276);
    for (const s of [-1, 1])
      for (const k of [0, 1]) {
        const w = this.mesh(new THREE.CylinderGeometry(0.0035, 0.0048, 0.2, 6), black, H, s * 0.335, -0.075 - k * 0.052, 0.13);
        w.rotation.z = s * (Math.PI / 2 - 0.12 + k * 0.16);
      }
    H.position.set(0, 1.5, -0.1);
    this.torso.add(H);
  }

  /** Сегмент конечности между двумя точками с шаром в суставе. */
  private limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, parent: THREE.Object3D, m = this.armor) {
    const d = b.clone().sub(a), len = d.length();
    const g = loft([{ z: 0, y: 0, w: ra * 0.9, h: ra * 0.9, n: 2.4 }, { z: len * 0.18, y: 0, w: ra * 1.12, h: ra * 1.12, n: 2.8 }, { z: len * 0.6, y: 0, w: (ra + rb) * 0.54, h: (ra + rb) * 0.54, n: 2.8 }, { z: len, y: 0, w: rb, h: rb, n: 2.4 }], 20, 3);
    const o = this.mesh(g, m, parent);
    o.position.copy(a);
    o.quaternion.setFromUnitVectors(V(0, 0, 1), d.normalize());
    this.mesh(new THREE.SphereGeometry(ra * 1.0, 16, 12), this.dark, parent, a.x, a.y, a.z);
    return o;
  }

  private buildBody() {
    const T = this.torso;
    // Корпус: таз, талия, грудь.
    this.mesh(loft([{ z: -0.24, y: 0.74, w: 0.15, h: 0.13, a: 90 }, { z: -0.24, y: 0.84, w: 0.175, h: 0.15, a: 90 }, { z: -0.21, y: 0.95, w: 0.155, h: 0.13, a: 84 }, { z: -0.17, y: 1.07, w: 0.195, h: 0.155, a: 80 }, { z: -0.13, y: 1.18, w: 0.185, h: 0.145, a: 78 }, { z: -0.11, y: 1.25, w: 0.11, h: 0.1, a: 78 }], 32, 4), this.armor, T);
    // Ворот со светодиодами.
    const collar = this.mesh(new THREE.LatheGeometry([[0.12, -0.03], [0.185, -0.03], [0.2, 0.0], [0.19, 0.035], [0.13, 0.035]].map(([r, y]) => new THREE.Vector2(r, y)), 40), this.plate, T, 0, 1.27, -0.11);
    collar.rotation.x = 0.12;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const c = k % 6 === 0 ? neonMat(HEX.cyan, 3) : neonMat(HEX.ember, 3);
      const l = this.mesh(new THREE.BoxGeometry(0.045, 0.012, 0.01), c, collar, Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2);
      l.rotation.y = a;
    }
    // Пояс и энергоядро на груди.
    this.mesh(new THREE.TorusGeometry(1, 0.13, 8, 32).rotateX(Math.PI / 2).scale(0.165, 0.2, 0.14), this.plate, T, 0, 0.88, -0.225);
    const core = this.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 24).rotateX(Math.PI / 2), this.eye, T, 0, 1.1, 0.0);
    core.rotation.x = -0.2;

    const limbPart = (name: string, parent: string, home: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mass: number, hinge?: [number, number]) => {
      const g = new THREE.Group();
      home.add(g);
      this.parts.push({ name, obj: g, a, b, r, mass, parent, anchor: a, hinge });
      return g;
    };
    for (const s of [-1, 1]) {
      const sh = V(s * 0.225, 1.17, -0.13), el = V(s * 0.355, 0.985, 0.03), ha = V(s * 0.3, 0.99, 0.265);
      const U = limbPart('upper' + s, 'torso', T, sh, el, 0.07, 1.6), F = limbPart('fore' + s, 'upper' + s, T, el, ha, 0.06, 1.3, [-1.1, 0.9]);
      this.limb(sh, el, 0.072, 0.058, U);
      this.limb(el, ha, 0.066, 0.05, F);
      const pad = this.mesh(new THREE.SphereGeometry(0.115, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), this.plate, U, s * 0.235, 1.165, -0.13);
      pad.rotation.z = -s * 0.75;
      const rim = this.mesh(new THREE.TorusGeometry(0.108, 0.005, 6, 32).rotateX(Math.PI / 2), neonMat(HEX.ember, 2.6), pad, 0, -0.022, 0);
      rim.scale.setScalar(1);
      this.mesh(new THREE.SphereGeometry(0.066, 16, 12), this.plate, F, el.x, el.y, el.z);
      // Перчатки на руле.
      const glove = this.mesh(new THREE.SphereGeometry(0.058, 16, 12).scale(1.15, 0.95, 1), this.dark, F, ha.x, ha.y + 0.005, ha.z + 0.02);
      glove.rotation.x = 0.4;
      for (let k = 0; k < 4; k++) this.mesh(new THREE.CapsuleGeometry(0.014, 0.036, 4, 8), this.dark, F, ha.x + (k - 1.5) * 0.027, ha.y - 0.004, ha.z + 0.068).rotation.x = 0.5;

      const hip = V(s * 0.115, 0.8, -0.2), kn = V(s * 0.235, 0.735, 0.13), an = V(s * 0.225, 0.42, 0.2);
      const TH = limbPart('thigh' + s, 'torso', this.group, hip, kn, 0.09, 2.6), SH = limbPart('shin' + s, 'thigh' + s, this.group, kn, an, 0.085, 2.4, [-0.5, 1.3]);
      this.limb(hip, kn, 0.098, 0.074, TH);
      this.limb(kn, an, 0.08, 0.066, SH);
      const cap = this.mesh(new THREE.SphereGeometry(0.09, 20, 14).scale(0.95, 1.05, 0.7), this.plate, SH, kn.x, kn.y - 0.005, kn.z + 0.035);
      cap.rotation.x = -0.3;
      this.mesh(new THREE.BoxGeometry(0.05, 0.01, 0.01), neonMat(HEX.ember, 3.4), SH, kn.x, kn.y, kn.z + 0.1);
      this.mesh(loft([{ z: 0.09, y: 0.36, w: 0.06, h: 0.05, n: 3 }, { z: 0.14, y: 0.38, w: 0.082, h: 0.075, n: 3 }, { z: 0.26, y: 0.365, w: 0.084, h: 0.065, n: 3 }, { z: 0.36, y: 0.345, w: 0.072, h: 0.042, n: 2.8 }, { z: 0.4, y: 0.34, w: 0.04, h: 0.025, n: 2.4 }], 24, 3), this.plate, SH, s * 0.225, 0, 0);
    }
  }

  private buildTail() {
    const N = 15;
    const a = this.furA, b = this.furB;
    for (let i = 0; i < N; i++) {
      const r = 0.05 + 0.012 * Math.sin((i / N) * Math.PI);
      const m = new THREE.Mesh(i === N - 1 ? new THREE.SphereGeometry(r, 18, 14) : new THREE.CylinderGeometry(r, r, 1, 18, 1), i % 4 < 2 ? a : b);
      this.tail.push(m);
      this.torso.add(m);
    }
    for (let i = 0; i <= N; i++) this.tailPts.push(V(0, 0, 0));
  }

  update(dt: number, t: number, s: { steer: number; speed: number; boost: number; air: boolean; look: number; fallen?: boolean }) {
    const k = clamp(s.speed / 28, 0, 1.6);
    if (!s.fallen) this.ride(dt, t, s, k);
    this.wagTail(t, s, k);
  }

  private ride(dt: number, t: number, s: { steer: number; boost: number; air: boolean; look: number }, k: number) {
    this.torso.position.y = Math.sin(t * 9) * 0.004 * k + Math.sin(t * 2) * 0.004;
    this.torso.rotation.z = damp(this.torso.rotation.z, s.steer * 0.12, 8, dt);
    this.torso.rotation.x = 0;
    this.yaw = damp(this.yaw, -s.steer * 0.42 + s.look, 7, dt);
    this.head.rotation.set(0.05 + s.boost * 0.1 - (s.air ? 0.2 : 0), this.yaw, -s.steer * 0.14 + Math.sin(t * 1.7) * 0.015);
    this.head.position.z = -0.1 + s.boost * 0.05;
    this.eye.color.setRGB(9 + Math.sin(t * 5) * 1.5, 3, 0.6);
  }

  private wagTail(t: number, s: { steer: number; air: boolean }, k: number) {
    // Хвост выходит сбоку от кофра и живёт своей волной.
    const w = 5 + k * 5;
    this.tailPts.forEach((p, i) => {
      const u = i / (this.tailPts.length - 1);
      const lift = 1 - k * 0.42;
      p.set(
        0.14 + 0.36 * Math.sin(u * 2.1) + Math.sin(t * w - u * 4.5) * 0.085 * u - s.steer * 0.22 * u * u,
        0.8 - 0.1 * Math.sin(u * 3) + 0.62 * u * u * lift + Math.sin(t * w * 0.7 - u * 4) * 0.04 * u + (s.air ? 0.16 * u : 0),
        -0.36 - u * (0.52 + k * 0.32) + 0.22 * u * u * lift,
      );
    });
    const d = new THREE.Vector3(), up = V(0, 1, 0);
    this.tail.forEach((m, i) => {
      const a = this.tailPts[i], b = this.tailPts[Math.min(i + 1, this.tailPts.length - 1)];
      d.subVectors(b, a);
      const len = d.length();
      if (i === this.tail.length - 1) m.position.copy(a);
      else {
        m.position.addVectors(a, b).multiplyScalar(0.5);
        m.scale.set(1, len * 1.14, 1);
        m.quaternion.setFromUnitVectors(up, d.normalize());
      }
    });
  }
}

function skin(map: THREE.Texture) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(150,150,150,.25)' : 'rgba(100,100,100,.25)';
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 5, 0, 7);
    g.fill();
  }
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: canvasTexture(c, false), bumpScale: 0.5, roughness: 0.52, clearcoat: 0.22, clearcoatRoughness: 0.4, envMapIntensity: 0.45, specularIntensity: 0.45 });
}

function faceSet(f: Fur): Record<Mood, THREE.Texture> {
  const angry = faceTexture('angry', f);
  return f === GINGER ? { smirk: faceTexture('smirk', f), angry, happy: faceTexture('happy', f), shock: faceTexture('shock', f) } : { smirk: angry, angry, happy: angry, shock: angry };
}
const cache = new Map<string, THREE.Texture>();
/** Лицо в плоской проекции: x и y от -1 до 1 — доли полуосей головы. */
export function faceTexture(kind: Mood | 'back', f: Fur = GINGER) {
  const id = kind + f.base + f.stripe;
  if (!cache.has(id)) cache.set(id, drawFace(kind, f));
  return cache.get(id)!;
}
function drawFace(kind: Mood | 'back', f: Fur) {
  const S = 1024, [c, g] = canvas(S, S);
  const X = (v: number) => ((v + 1) / 2) * S, Y = (v: number) => ((1 - v) / 2) * S, K = S / 2;
  const base = g.createRadialGradient(X(0), Y(0.15), 50, X(0), Y(0), K);
  base.addColorStop(0, f.base);
  base.addColorStop(1, f.edge);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  g.fillStyle = f.stripe;
  for (const [x, b] of [[-0.27, 0.5], [0, 0.34], [0.27, 0.5]] as const) {
    const w = 0.082 * K;
    g.beginPath();
    g.moveTo(X(x) - w, 0);
    g.lineTo(X(x) + w, 0);
    g.lineTo(X(x) + w * 0.86, Y(b));
    g.arc(X(x), Y(b), w * 0.86, 0, Math.PI);
    g.fill();
  }
  if (kind === 'back') return canvasTexture(c);
  g.fillStyle = f.cheek;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(X(s * 0.72), Y(-0.42), 0.15 * K, 0.19 * K, 0, 0, 7);
    g.fill();
  }
  g.strokeStyle = g.fillStyle = '#0c0b0d';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (w: number, f: () => void) => ((g.lineWidth = w * K), g.beginPath(), f(), g.stroke());
  const ex = 0.47, ey = 0.0;
  if (kind === 'happy') line(0.075, () => g.arc(X(ex), Y(ey - 0.1), 0.19 * K, Math.PI * 1.08, Math.PI * 1.92));
  else {
    const r = kind === 'shock' ? 0.17 : 0.13;
    g.beginPath();
    g.ellipse(X(ex), Y(ey - 0.02), r * K, r * 1.12 * K, 0, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(X(ex + 0.045), Y(ey + 0.045), 0.032 * K, 0, 7);
    g.fill();
    g.fillStyle = '#0c0b0d';
    if (kind === 'angry') line(0.075, () => (g.moveTo(X(ex - 0.2), Y(ey + 0.1)), g.lineTo(X(ex + 0.2), Y(ey + 0.26))));
    if (kind === 'smirk') line(0.045, () => (g.moveTo(X(ex - 0.17), Y(ey + 0.2)), g.quadraticCurveTo(X(ex), Y(ey + 0.3), X(ex + 0.17), Y(ey + 0.25))));
    if (kind === 'shock') line(0.045, () => (g.moveTo(X(ex - 0.12), Y(ey + 0.33)), g.quadraticCurveTo(X(ex), Y(ey + 0.42), X(ex + 0.14), Y(ey + 0.33))));
  }
  if (kind === 'angry') line(0.055, () => (g.moveTo(X(-0.19), Y(-0.66)), g.quadraticCurveTo(X(-0.1), Y(-0.52), X(0), Y(-0.5)), g.quadraticCurveTo(X(0.1), Y(-0.52), X(0.19), Y(-0.66))));
  else if (kind === 'shock') {
    g.beginPath();
    g.ellipse(X(0), Y(-0.62), 0.09 * K, 0.12 * K, 0, 0, 7);
    g.fill();
  } else {
    if (kind === 'happy') {
      g.beginPath();
      g.moveTo(X(-0.17), Y(-0.55));
      g.quadraticCurveTo(X(0), Y(-1.02), X(0.17), Y(-0.55));
      g.fill();
      g.fillStyle = '#ff6a4a';
      g.beginPath();
      g.ellipse(X(0), Y(-0.71), 0.07 * K, 0.055 * K, 0, 0, 7);
      g.fill();
    }
    line(0.055, () => {
      g.moveTo(X(-0.27), Y(-0.53));
      g.bezierCurveTo(X(-0.24), Y(-0.68), X(-0.04), Y(-0.68), X(0), Y(-0.45));
      g.bezierCurveTo(X(0.04), Y(-0.68), X(0.24), Y(-0.68), X(0.27), Y(-0.53));
    });
  }
  return canvasTexture(c);
}
