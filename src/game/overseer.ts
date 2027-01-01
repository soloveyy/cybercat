import * as THREE from 'three';
import { NO_REFLECT } from '../config';
import { bake, loft } from '../core/geo';
import { canvas, canvasTexture, clamp, damp } from '../core/util';
import { COMMON, glowMaterial, shared } from '../render/glsl';
import type { Particles } from '../render/fx';

const EYE = new THREE.Vector3(0, 0, 4.2);
interface Chunk { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; t: number }

/** Надзиратель KRAKORP: дрон размером с автобус. Один глаз и три щита вокруг него. */
export class Overseer {
  readonly obj = new THREE.Group();
  /** Куски, которые отлетели: живут в мире, а не на дроне. */
  readonly junk = new THREE.Group();
  private rotors: THREE.Object3D[] = [];
  private plates: THREE.Mesh[] = [];
  private chunks: Chunk[] = [];
  private eyeMat: THREE.ShaderMaterial;
  private lamp = new THREE.MeshBasicMaterial();
  private cone: THREE.Mesh;
  private coneMat: THREE.ShaderMaterial;
  private gap = 0;
  private spinK = 1;

  constructor() {
    const hull = new THREE.MeshStandardMaterial({ color: 0x15171f, metalness: 0.85, roughness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.7, roughness: 0.45 });
    const white = new THREE.MeshPhysicalMaterial({ color: 0xb9bfca, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, p: THREE.Object3D = this.obj) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      p.add(o);
      return o;
    };
    const both = (f: (s: number) => void) => (f(-1), f(1));
    // Корпус: тёмная туша, белая спина, рёбра.
    add(loft([{ z: 4.1, y: 0, w: 1.5, h: 1.45, n: 2.4 }, { z: 3.2, y: 0.05, w: 2.3, h: 1.75 }, { z: 1, y: 0.15, w: 2.9, h: 1.95, n: 3 }, { z: -2, y: 0.25, w: 2.5, h: 1.7, n: 3 }, { z: -4.6, y: 0.6, w: 1.3, h: 0.9 }, { z: -6, y: 0.9, w: 0.3, h: 0.25 }], 36, 6), hull);
    add(loft([{ z: 3.3, y: 1.5, w: 0.9, h: 0.25 }, { z: 1.6, y: 1.95, w: 1.7, h: 0.42 }, { z: -1.6, y: 1.9, w: 1.6, h: 0.42 }, { z: -4.4, y: 1.4, w: 0.7, h: 0.25 }, { z: -5.8, y: 1.15, w: 0.15, h: 0.08 }], 28, 5), white);
    for (let k = 0; k < 5; k++) add(new THREE.TorusGeometry(1, 0.05, 8, 40).scale(2.98 - k * 0.12, 2.02 - k * 0.06, 1), dark, 0, 0.16, 1.7 - k * 0.95);
    both((s) => {
      add(loft([{ z: 2.8, y: -0.9, w: 0.2, h: 0.2 }, { z: 1.6, y: -1.2, w: 0.55, h: 0.5 }, { z: -1.6, y: -1.1, w: 0.5, h: 0.45 }, { z: -3, y: -0.7, w: 0.2, h: 0.2 }], 20, 4), white, s * 1.9);
      const gun = add(new THREE.CylinderGeometry(0.2, 0.26, 2.3, 16).rotateX(Math.PI / 2), dark, s * 1.7, -1.65, 2.7);
      add(new THREE.TorusGeometry(0.24, 0.05, 8, 20), this.lamp, 0, 0, 1.15, gun);
      add(new THREE.BoxGeometry(0.06, 0.1, 4.6), this.lamp, s * 2.86, 0.55, -0.3);
      add(new THREE.BoxGeometry(0.08, 0.08, 3.2), this.lamp, s * 0.9, -1.72, -0.5);
      add(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), dark, s * 0.6, 2.9, -3.2);
      add(new THREE.SphereGeometry(0.09, 10, 8), this.lamp, s * 0.6, 4.1, -3.2);
    });
    // Имя на бортах.
    const [c, g] = canvas(1024, 256);
    g.fillStyle = '#0a0c12';
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#ff2a1c';
    g.fillRect(0, 0, 26, 256);
    g.textBaseline = 'middle';
    g.font = '800 150px "Tektur Variable", sans-serif';
    g.fillText('KRAKORP', 66, 104, 900);
    g.fillStyle = '#ffd6c8';
    g.font = '700 56px "Tektur Variable", sans-serif';
    g.fillText('OVERSEER 01 · OBEY THE ROUTE', 70, 210, 890);
    const sign = new THREE.MeshBasicMaterial({ map: canvasTexture(c), color: new THREE.Color(1.8, 1.8, 1.8) });
    both((s) => (add(new THREE.PlaneGeometry(4.2, 1.05), sign, s * 3.02, 0.02, -0.6).rotation.y = (s * Math.PI) / 2));
    // Четыре винта в кольцах.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * 5.3, z = sz * 3 - 0.4, y = 0.9;
        const arm = add(new THREE.CylinderGeometry(0.28, 0.42, 3.7, 12).rotateZ(Math.PI / 2), hull, sx * 3.4, 0.7, z * 0.72);
        arm.rotation.y = -sx * sz * 0.3;
        add(new THREE.TorusGeometry(2.25, 0.24, 12, 48).rotateX(Math.PI / 2), hull, x, y, z);
        add(new THREE.TorusGeometry(2.02, 0.045, 8, 48).rotateX(Math.PI / 2), this.lamp, x, y, z);
        for (const a of [0, Math.PI / 2]) add(new THREE.BoxGeometry(4.2, 0.12, 0.16).rotateY(a), dark, x, y - 0.16, z);
        const r = new THREE.Group();
        r.position.set(x, y + 0.1, z);
        r.add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.4, 16), white));
        for (let k = 0; k < 5; k++) r.add(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 0.3).translate(1.02, 0, 0).rotateX(0.24).rotateY((k / 5) * Math.PI * 2), white));
        bake(r);
        this.obj.add(r);
        this.rotors.push(r);
      }
    // Глазница и глаз.
    add(new THREE.TorusGeometry(1.42, 0.24, 14, 48), dark, 0, 0, 4.15);
    add(new THREE.TorusGeometry(1.66, 0.05, 8, 48), this.lamp, 0, 0, 4.3);
    this.eyeMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uOpen: { value: 0 }, uHack: { value: 0 } },
      vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = normalize(position); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying vec3 vW; uniform float uTime, uOpen, uHack; ${COMMON}
        void main(){
          float r = acos(clamp(vP.z,-1.0,1.0)), a = atan(vP.y, vP.x);
          vec3 red = vec3(1.0,.07,.03), cy = vec3(.05,.85,1.0), k = mix(red, cy, uOpen);
          float pup = mix(.16, .36, uOpen);
          float iris = smoothstep(pup, pup+.03, r) * smoothstep(.80,.74,r);
          float ray = .55 + .45*sin(a*38.0 + sin(r*22.0)*1.4);
          float ring = smoothstep(.02,.0,abs(r-.88)) + smoothstep(.02,.0,abs(r-1.06))*.6;
          float scan = smoothstep(.07,.0,abs(fract(r*1.6 - uTime*.9)-.5));
          vec3 c = k*(iris*(1.1 + 2.2*ray*smoothstep(.8,.2,r)) + ring*3.0 + scan*iris*2.0);
          c += k*smoothstep(pup,.0,r)*mix(.2, 5.0, uOpen);
          // Взлом закрашивает глаз по кругу.
          c = mix(c, vec3(.4,3.2,4.2)*(.6+.4*sin(r*70.0 - uTime*30.0)), step((a+3.14159)/6.28318, uHack)*step(r,1.12)*.85);
          c += vec3(.012,.014,.02);
          gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
        }`,
    });
    const eye = add(new THREE.SphereGeometry(1.32, 40, 28), this.eyeMat, 0, 0, 3.55);
    bake(this.obj, [...this.rotors, eye]);
    // Щиты: три дуги вокруг глаза, сегмент — 104°.
    const arc = new THREE.Shape(), A = 0.91;
    arc.absarc(0, 0, 3.15, -A, A, false);
    arc.absarc(0, 0, 1.85, A, -A, true);
    const seg = new THREE.ExtrudeGeometry(arc, { depth: 0.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 20 });
    const rim = new THREE.TorusGeometry(2.5, 0.05, 6, 30, A * 1.7).rotateZ(-A * 0.85).translate(0, 0, 0.4);
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(seg, white);
      p.add(new THREE.Mesh(rim, this.lamp));
      p.rotation.z = Math.PI / 2 + (k * Math.PI * 2) / 3;
      this.plates.push(p);
      this.obj.add(p);
    }
    this.coneMat = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW); float e = pow(abs(dot(normalize(vN), V)), 1.5), h = 1.0 - vUv.y;
      c = mix(vec3(1.0,.05,.02), vec3(.05,.8,1.0), uOpen) * e * (.30*pow(1.0-h,1.3) + .05) * (.8 + .2*sin(h*46.0 - uTime*12.0));`, { uOpen: { value: 0 } }, { side: THREE.DoubleSide });
    this.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 2.6, 1, 32, 1, true).translate(0, -0.5, 0), this.coneMat);
    this.cone.position.copy(EYE);
    this.cone.layers.set(NO_REFLECT);
    this.obj.add(this.cone);
    this.obj.traverse((o) => (o.frustumCulled = false));
    this.obj.visible = false;
  }

  reset() {
    this.obj.visible = false;
    this.junk.clear();
    this.chunks = [];
    this.gap = 0;
    this.spinK = 1;
    this.plates.forEach((p) => (p.visible = true));
    this.rotors.forEach((r) => (r.visible = true));
  }
  /** Сколько щитов ещё на месте. */
  set shields(n: number) {
    this.plates.forEach((p, i) => (p.visible = i < n));
  }
  eye(out: THREE.Vector3) {
    return this.obj.localToWorld(out.copy(EYE));
  }
  /** Точка под левым или правым орудием. */
  gun(s: number, out: THREE.Vector3) {
    return this.obj.localToWorld(out.set(s * 1.7, -1.65, 3.9));
  }

  /** open — глаз перегрелся и открыт, hack — доля взлома, look — куда светит прожектор. */
  update(dt: number, t: number, open: number, hack: number, look: THREE.Vector3) {
    this.gap = damp(this.gap, open, 7, dt);
    this.eyeMat.uniforms.uOpen.value = this.coneMat.uniforms.uOpen.value = this.gap;
    this.eyeMat.uniforms.uHack.value = hack;
    const p = 0.8 + 0.2 * Math.sin(t * 9);
    this.lamp.color.setRGB((6 - 5.6 * this.gap) * p, (0.25 + 3 * this.gap) * p, (0.15 + 4 * this.gap) * p);
    for (const [i, r] of this.rotors.entries()) r.rotation.y += dt * 31 * this.spinK * (i % 2 ? 1 : -1);
    this.plates.forEach((q, i) => {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3 + Math.sin(t * 0.7) * 0.3 * (1 - this.gap), out = this.gap * 1.15;
      q.position.set(Math.cos(a) * out, Math.sin(a) * out, 3.95 - this.gap * 0.5);
      q.rotation.set(0, 0, a);
    });
    this.obj.updateMatrixWorld();
    _v.copy(look);
    this.obj.worldToLocal(_v).sub(EYE);
    const L = Math.min(34, _v.length());
    this.cone.quaternion.setFromUnitVectors(DOWN, _v.normalize());
    this.cone.scale.set(L / 16, L, L / 16);
    this.fly(dt);
  }

  private fling(o: THREE.Object3D, v: THREE.Vector3, w: number) {
    o.updateWorldMatrix(true, false);
    o.matrixWorld.decompose(_v, _q, _s);
    const c = o.clone();
    c.position.copy(_v);
    c.quaternion.copy(_q);
    c.scale.copy(_s);
    c.visible = true;
    this.junk.add(c);
    this.chunks.push({ o: c, v, w: new THREE.Vector3((Math.random() - 0.5) * w, (Math.random() - 0.5) * w, (Math.random() - 0.5) * w), t: 0 });
  }
  /** Щит номер i срывает и уносит в сторону. */
  shed(i: number) {
    const p = this.plates[i], a = p.rotation.z, c = Math.cos(this.obj.rotation.y), s = Math.sin(this.obj.rotation.y), k = Math.cos(a) * 9;
    this.fling(p, new THREE.Vector3(k * c, 7 + Math.sin(a) * 5, -k * s), 9);
    p.visible = false;
  }
  /** Взрыв: винты и обшивка разлетаются, туша падает в реку. */
  wreck(base: THREE.Vector3) {
    for (const r of this.rotors) {
      const v = new THREE.Vector3(r.position.x * 2.4 + (Math.random() - 0.5) * 6, 8 + Math.random() * 9, r.position.z * 2.4 + (Math.random() - 0.5) * 6).add(base);
      this.fling(r, v, 16);
      r.visible = false;
    }
    this.fling(this.obj, new THREE.Vector3(0, 3, 5).add(base), 1.6);
    this.obj.visible = false;
  }
  splash: (x: number, z: number, big: boolean) => void = () => {};
  private fly(dt: number) {
    for (const c of this.chunks) {
      c.t += dt;
      c.v.y -= 13 * dt;
      c.o.position.addScaledVector(c.v, dt);
      c.o.rotation.x += c.w.x * dt;
      c.o.rotation.y += c.w.y * dt;
      c.o.rotation.z += c.w.z * dt;
      if (c.o.position.y < -1 && c.o.visible) (c.o.visible = false), this.splash(c.o.position.x, c.o.position.z, c.o.children.length > 6);
    }
    this.chunks = this.chunks.filter((c) => c.o.visible || (this.junk.remove(c.o), false));
  }
  /** Дым и огонь от подбитой туши. */
  smoke(fx: Particles, k: number) {
    for (const c of this.chunks) if (Math.random() < k) fx.emit(c.o.position.x, c.o.position.y, c.o.position.z, 0, 1.5, 0, 2.4 * clamp(1.6 - c.t), 0.8 * clamp(1.4 - c.t), 0.2, 0.9, 0.9, -1);
  }
  /** Двигает обломки, когда самого дрона уже нет. */
  drift(dt: number) {
    this.fly(dt);
  }
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
