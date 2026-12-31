import * as THREE from 'three';
import { NO_REFLECT, col } from '../config';
import { COMMON, glowMaterial, shared } from '../render/glsl';
import type { Mound } from './map';

/** Круглые детали районов: трубы и факелы Новой Хуты, градирни, курган Подгуже. */
export class Works {
  readonly group = new THREE.Group();
  private tubes: { a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number; kind: number }[] = [];
  private fires: { p: THREE.Vector3; s: number }[] = [];
  private steam: { p: THREE.Vector3; w: number; h: number }[] = [];

  /** Труба от a до b. kind: 0 — ржавая, 1 — дымовая с красно-белыми поясами, 2 — бак. */
  tube(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1 = r0, kind = 0) {
    this.tubes.push({ a: new THREE.Vector3(ax, ay, az), b: new THREE.Vector3(bx, by, bz), r0, r1, kind });
  }
  stack(x: number, z: number, h: number, fire: boolean) {
    this.tube(x, 0, z, x, h, z, 1.7, 1.05, 1);
    if (fire) this.fires.push({ p: new THREE.Vector3(x, h, z), s: 0.8 + ((x * 7.3 + z * 3.1) % 1) * 0.5 });
    else this.steam.push({ p: new THREE.Vector3(x, h, z), w: 1.5, h: 16 });
  }

  build(mounds: Mound[], ground: THREE.ShaderMaterial) {
    this.group.add(this.buildTubes(), this.buildFires(), this.buildSteam(), this.towers());
    for (const m of mounds) this.group.add(this.mound(m, ground));
  }

  private buildTubes() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aTube; varying vec3 vW; varying vec3 vN; varying vec2 vL; flat varying vec4 vT;
        void main(){
          vec3 p = position; p.xz *= mix(aTube.x, aTube.y, position.y); vT = aTube; vL = vec2(uv.x, position.y*aTube.w);
          vec4 w = modelMatrix * instanceMatrix * vec4(p,1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D tNoise; varying vec3 vW; varying vec3 vN; varying vec2 vL; flat varying vec4 vT; ${COMMON}
        void main(){
          vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (dot(N,V) > 0.0) N = -N;
          float n = texture2D(tNoise, vec2(vL.x*.9 + vT.w, vL.y*.045)).r, kind = vT.z;
          vec3 alb = kind < .5 ? mix(vec3(.11,.052,.022), vec3(.050,.046,.050), n) : kind < 1.5 ? vec3(.050,.044,.044) : vec3(.066,.060,.054);
          if (kind > .5 && kind < 1.5) {
            float top = vT.w - vL.y, band = step(fract(top/7.0), .5)*step(top, 17.5);
            alb = mix(alb, mix(vec3(.30,.27,.24), vec3(.34,.030,.014), band), step(top, 21.0)*.8);
          }
          alb *= .5 + n;
          vec3 street = neonField(vW.xz); float up = max(vW.y, 0.0), side = .55 + .45*N.x*sign(sin(vW.z*.02));
          vec3 c = alb*(street*(4.6*exp(-up/14.0) + 1.5*exp(-up/60.0))*side + atmoAmb()*.6 + vec3(.05,.05,.08));
          c += atmoSky(reflect(V,N))*(.10 + .55*safePow(1.0-abs(dot(V,N)),3.0));
          // Швы и кольца огней.
          float per = kind < .5 ? 5.2 : kind < 1.5 ? 13.0 : 99.0, d = abs(mod(vL.y, per) - per*.5), fw = max(fwidth(vL.y), .01);
          c *= 1.0 - .5*(1.0 - smoothstep(.10, .16 + fw, d));
          if (kind > .5 && kind < 1.5) c += vec3(3.4,.22,.06)*(1.0 - smoothstep(.10, .14 + fw, d))*(.14/max(.14,fw))*step(.62, fract(vL.x*7.0))*(.55 + .45*sin(uTime*2.2 + vT.w));
          if (kind > 1.5) c += vec3(1.7,.62,.05)*(1.0 - smoothstep(.06, .10 + fw, abs(vL.y - vT.w + .5)))*(.10/max(.10,fw));
          gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
        }`,
    });
    const m = new THREE.InstancedMesh(g, mat, this.tubes.length), data = new Float32Array(this.tubes.length * 4);
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), M = new THREE.Matrix4();
    this.tubes.forEach((t, i) => {
      const L = d.subVectors(t.b, t.a).length();
      m.setMatrixAt(i, M.compose(t.a, q.setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, L, 1)));
      data.set([t.r0, t.r1, t.kind, L], i * 4);
    });
    g.setAttribute('aTube', new THREE.InstancedBufferAttribute(data, 4));
    m.frustumCulled = false;
    return m;
  }

  /** Факелы: шумовое пламя на поверхности веретена. */
  private buildFires() {
    const pts = [[0.5, 0], [1.05, 0.16], [1.15, 0.32], [0.8, 0.6], [0.34, 0.85], [0.02, 1]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 14);
    const mat = glowMaterial(/* glsl */ `
      float n = texture2D(tNoise, vec2(vUv.x*.5 + vC.x*3.7, vUv.y*.35 - uTime*.55)).r*.65 + texture2D(tNoise, vec2(vUv.x*1.5, vUv.y*.9 - uTime*1.1 + vC.x)).g*.45;
      float k = smoothstep(vUv.y*.80 + .10, vUv.y*.80 + .42, n);
      float e = safePow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.4);
      c = mix(vec3(1.0,.20,.02), vec3(1.0,.72,.26), k*(1.0 - vUv.y))*k*e*5.5;`, {}, { side: THREE.DoubleSide }, /* glsl */ `
      float sw = position.y*position.y*.9; p.x += sin(uTime*2.3 + instanceMatrix[3].x)*sw*.6; p.z += cos(uTime*1.7 + instanceMatrix[3].z)*sw*.5;`);
    const m = new THREE.InstancedMesh(g, mat, this.fires.length), t = new Float32Array(this.fires.length * 3);
    this.fires.forEach((f, i) => (m.setMatrixAt(i, new THREE.Matrix4().compose(f.p, new THREE.Quaternion(), new THREE.Vector3(2.5 * f.s, 17 * f.s, 2.5 * f.s))), t.set([(i * 0.37) % 1, 0, 0], i * 3)));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    m.frustumCulled = false;
    return m;
  }

  private buildSteam() {
    for (const [x, z, r, h] of COOLING) this.steam.push({ p: new THREE.Vector3(x, h, z), w: r * 0.62, h: 70 });
    const g = new THREE.CylinderGeometry(2.1, 0.75, 1, 16, 1, true).translate(0, 0.5, 0);
    const mat = glowMaterial(/* glsl */ `
      float n = texture2D(tNoise, vec2(vUv.x*.5 + vC.x, vUv.y*.30 - uTime*.035)).r;
      float e = safePow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.8);
      c = mix(vec3(.34,.13,.03), vec3(.10,.07,.09), vUv.y)*smoothstep(.36,.75,n)*e*(1.0 - vUv.y)*smoothstep(0.0,.08,vUv.y);`, {}, { side: THREE.DoubleSide }, 'p.x += position.y*position.y*1.6;');
    const m = new THREE.InstancedMesh(g, mat, this.steam.length), t = new Float32Array(this.steam.length * 3);
    this.steam.forEach((f, i) => (m.setMatrixAt(i, new THREE.Matrix4().compose(f.p, new THREE.Quaternion(), new THREE.Vector3(f.w, f.h, f.w))), t.set([(i * 0.29) % 1, 0, 0], i * 3)));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    m.frustumCulled = false;
    m.layers.set(NO_REFLECT);
    return m;
  }

  /** Градирни комбината за восточной границей города. */
  private towers() {
    const pts = Array.from({ length: 19 }, (_, i) => new THREE.Vector2(0.6 + 0.4 * ((i / 18 - 0.76) / 0.76) ** 2, i / 18));
    const g = new THREE.LatheGeometry(pts, 40);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; varying vec3 vN; varying vec2 vUv; void main(){ vUv = vec2(uv.x, position.y); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D tNoise; varying vec3 vW; varying vec3 vN; varying vec2 vUv; ${COMMON}
        void main(){
          vec3 N = normalize(vN); float n = texture2D(tNoise, vec2(vUv.x*3.0, vUv.y*.4)).r, y = vUv.y;
          vec3 alb = vec3(.060,.050,.046)*(.45 + n)*(.86 + .14*sin(vUv.x*6.2832*48.0));
          float lamp = safePow(.5 + .5*sin(vUv.x*6.2832*8.0), 3.0);
          vec3 c = alb*(vec3(1.0,.42,.08)*(.6 + 5.0*lamp*exp(-y*3.6)) + atmoAmb()*.7);
          for (int k = 0; k < 3; k++) { float d = abs(y - (.36 + float(k)*.31)); c += vec3(2.6,.14,.05)*smoothstep(.010,.003,d)*step(.72, fract(vUv.x*22.0))*(.5 + .5*sin(uTime*1.8 + float(k)*2.0)); }
          gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
        }`,
    });
    const grp = new THREE.Group();
    for (const [x, z, r, h] of COOLING) {
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, 0, z);
      m.scale.set(r, h, r);
      grp.add(m);
    }
    return grp;
  }

  /** Курган: тёмный дёрн, светящиеся горизонтали и кольца над вершиной. */
  private mound(o: Mound, ground: THREE.ShaderMaterial) {
    const N = 26, pts = Array.from({ length: N + 1 }, (_, i) => new THREE.Vector2(Math.max(0.001, o.r * (1 - i / N)), o.h * (0.5 + 0.5 * Math.cos(Math.PI * (1 - i / N))) + 0.155));
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uPlayer: ground.uniforms.uPlayer, uHead: ground.uniforms.uHead }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D tNoise; uniform vec4 uPlayer; uniform vec2 uHead; varying vec3 vW; varying vec3 vN; ${COMMON}
        void main(){
          vec3 N = normalize(vN); if (N.y < 0.0) N = -N; vec2 p = vW.xz, d = p - uPlayer.xz;
          float n = texture2D(tNoise, p*.06).r, g = texture2D(tNoise, p*.9).b, dist = distance(vW, cameraPosition);
          vec3 alb = mix(vec3(.012,.034,.024), vec3(.030,.052,.030), n)*(.55 + .9*mix(g, .5, smoothstep(12.0,60.0,dist)));
          float al = dot(d, uHead), la = dot(d, vec2(-uHead.y, uHead.x));
          float beam = smoothstep(.6,3.5,al)*exp(-max(al-3.0,0.0)*.085); float wB = max(.3, .55 + al*.13), t = (abs(la) - .22 - al*.10)/wB;
          vec3 light = neonField(p)*1.1 + atmoAmb()*.6 + vec3(1.0,.86,.62)*beam*exp(-t*t)*7.5 + vec3(1.0,.32,.05)*exp(-dot(d,d)*.9)*3.0*uPlayer.w;
          vec3 c = alb*light*(.55 + .45*N.y);
          float y = vW.y - .155, per = 1.5, q = abs(mod(y, per) - per*.5), fw = max(fwidth(y), .004);
          float line = (1.0 - smoothstep(.035, .035 + fw*1.5, q))*(.05/max(.05,fw));
          c += mix(vec3(.02,.95,.72), vec3(.10,.42,1.0), y/${o.h.toFixed(1)})*line*(.55 + .45*sin(atan(d.x, d.y) + y*1.3 - uTime*1.6))*1.5;
          gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
        }`,
    });
    const grp = new THREE.Group(), hill = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), mat);
    hill.layers.set(NO_REFLECT);
    grp.add(hill);
    for (const [r, y, k] of [[6.5, 5.6, 2.6], [5, 7.4, 2], [3.4, 9, 1.5]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col('#19ffd0', k) }));
      ring.position.y = o.h + y;
      grp.add(ring);
    }
    grp.position.set(o.x, 0, o.z);
    return grp;
  }
}
/** x, z, радиус, высота. */
const COOLING: [number, number, number, number][] = [[452, -168, 34, 80], [446, -84, 32, 76], [446, 2, 34, 80]];
