import * as THREE from 'three';
import { NO_REFLECT } from '../config';
import { glowMaterial, shared, COMMON } from './glsl';

/** Световой шлейф заднего фонаря. */
export class Trail {
  /** Цвет шлейфа — в тон краске скутера. */
  readonly tint = new THREE.Color(2.6, 0.3, 0.05);
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private pos: THREE.BufferAttribute;
  private mat: THREE.ShaderMaterial;
  private acc = 0;
  constructor(private n = 46) {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(n * 4), ix: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3);
    for (let i = 0; i < n; i++) {
      uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4);
      if (i < n - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6).fill(1), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(ix);
    this.mat = glowMaterial(/* glsl */ `
      float a = 1.0 - vUv.y; float e = 1.0 - abs(vUv.x*2.0-1.0);
      c = mix(uTint, vec3(.1,1.3,3.0), uMix) * a*a * smoothstep(0.0,.5,e) * uPow;`,
      { uPow: { value: 0 }, uMix: { value: 0 }, uTint: { value: this.tint } }, { side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
  }
  reset(p: THREE.Vector3) {
    this.pts = Array.from({ length: this.n }, () => p.clone());
  }
  update(dt: number, p: THREE.Vector3, right: THREE.Vector3, pow: number, mix: number) {
    if (!this.pts.length) this.reset(p);
    this.acc += dt;
    while (this.acc > 1 / 75) {
      this.acc -= 1 / 75;
      const l = this.pts.pop()!;
      this.pts.unshift(l.copy(p));
    }
    this.pts[0].copy(p);
    this.mat.uniforms.uPow.value = pow;
    this.mat.uniforms.uMix.value = mix;
    this.pts.forEach((q, i) => {
      const w = 0.045 * (1 - (i / this.n) * 0.7);
      this.pos.setXYZ(i * 2, q.x - right.x * w, q.y, q.z - right.z * w);
      this.pos.setXYZ(i * 2 + 1, q.x + right.x * w, q.y + 0.02, q.z + right.z * w);
    });
    this.pos.needsUpdate = true;
  }
}

/** Искры, водяная пыль, осколки ускорения. */
export class Particles {
  readonly mesh: THREE.Points;
  private i = 0;
  private p: Float32Array;
  private v: Float32Array;
  private c: Float32Array;
  private l: Float32Array; // жизнь, размер, полная жизнь, гравитация
  constructor(private n = 900) {
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.c = new Float32Array(n * 3);
    this.l = new Float32Array(n * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aC', new THREE.BufferAttribute(this.c, 3));
    g.setAttribute('aL', new THREE.BufferAttribute(this.l, 4));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...shared, uH: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aC; attribute vec4 aL; varying vec3 vC; uniform float uH;
        void main(){ float k = aL.z > 0.0 ? clamp(aL.x/aL.z,0.0,1.0) : 0.0; vC = aC*k*k; vec4 m = viewMatrix*vec4(position,1.0);
        gl_Position = projectionMatrix*m; gl_PointSize = k > 0.0 ? min(aL.y*(1.6-k*.6)*uH/max(.4,-m.z), 220.0) : 0.0; }`,
      fragmentShader: `varying vec3 vC; ${COMMON} void main(){ float d = length(gl_PointCoord-.5)*2.0; gl_FragColor = vec4(vC*pow(max(1.0-d,0.0),1.8),1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(NO_REFLECT);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, g: number, b: number, life: number, size: number, grav: number) {
    const i = (this.i = (this.i + 1) % this.n);
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.c.set([r, g, b], i * 3);
    this.l.set([life, size, life, grav], i * 4);
  }
  onBurst: ((...a: Parameters<Particles['burst']>) => void) | null = null;
  burst(n: number, x: number, y: number, z: number, spd: number, c: [number, number, number], size = 0.045) {
    this.onBurst?.(n, x, y, z, spd, c, size);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, e = Math.random() * 1.2, s = spd * (0.3 + Math.random());
      this.emit(x, y, z, Math.cos(a) * s * Math.cos(e), Math.sin(e) * s, Math.sin(a) * s * Math.cos(e), ...c, 0.35 + Math.random() * 0.5, size, 14);
    }
  }
  update(dt: number, h: number) {
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uH.value = h;
    for (let i = 0; i < this.n; i++) {
      if (this.l[i * 4] <= 0) continue;
      this.l[i * 4] -= dt;
      this.v[i * 3 + 1] -= this.l[i * 4 + 3] * dt;
      for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt;
      if (this.p[i * 3 + 1] < 0.03 && this.l[i * 4 + 3] > 1) {
        this.p[i * 3 + 1] = 0.03;
        this.v[i * 3 + 1] *= -0.35;
      }
    }
    for (const k of ['position', 'aC', 'aL']) this.mesh.geometry.getAttribute(k).needsUpdate = true;
  }
}
