import * as THREE from 'three';
import { rng } from '../core/util';
import { COMMON, glowMaterial, shared } from '../render/glsl';

export function buildSky() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: shared, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position*900.0,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uTime, uCloud; uniform sampler2D tNoise; ${COMMON}
        void main(){
          vec3 d = normalize(vD); vec3 c = atmoSky(d);
          if (d.y > .02) {
            vec2 p = d.xz/(d.y+.16);
            float n = texture2D(tNoise, p*.05 + uTime*.0016).r*.65 + texture2D(tNoise, p*.13 - uTime*.0022).g*.35;
            float cl = smoothstep(.38,.72,n + (uCloud - 1.0)*.10);
            // Звёзды видны, когда небо чистое.
            vec3 g = d*170.0, gi = floor(g); float st = hash12(gi.xy + gi.z*17.0);
            c += vec3(.75,.85,1.0)*step(.9965, st)*smoothstep(.5,.1,length(fract(g)-.5))*(1.0-clamp(uCloud*1.4,0.0,1.0))*(1.0-cl)*(1.0-max(uAtm.x,uAtm.z)*.8)*smoothstep(.05,.3,d.y)*(.6+.4*sin(uTime*2.0+st*900.0));
            c += vec3(.55,.65,1.0)*uAtm.y*cl*.8;
            c += mix(vec3(.045,.008,.045), vec3(.008,.026,.046), smoothstep(.3,.7,texture2D(tNoise,p*.02+.4).g)) * (1.0 + uAtm.x*vec3(5.0,2.2,1.4) + uAtm.z*vec3(3.0,3.0,2.4)) * cl * exp(-d.y*2.2) * .9;
            // Лучи прожекторов по облакам.
            float a = atan(d.x,d.z);
            for (int i=0;i<4;i++){ float s = float(i); float b = sin(uTime*.11+s*2.1)*.5 + s*1.57; float w = abs(mod(a-b+3.1416,6.2832)-3.1416 - d.y*.35*sin(uTime*.17+s)); c += vec3(.035,.055,.085)*(1.0-smoothstep(0.0,.03,w))*exp(-d.y*2.4)*.55; }
          }
          gl_FragColor = vec4(c,1.0);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** Воздушный трафик: потоки огней между башнями, движение целиком в шейдере. */
export function buildAirTraffic() {
  const n = 420, r = rng(99);
  const g = new THREE.BoxGeometry(1, 1, 1);
  const tint = new Float32Array(n * 3), lane = new Float32Array(n * 4);
  const mat = glowMaterial('c = vC * 1.0;', {}, {}, /* glsl */ `
    float t = mod(aLane.x + uTime*aLane.y, 1.0)*1300.0 - 650.0;
    float ax = step(.5, aLane.w);
    vec3 off = ax > .5 ? vec3(t, 0.0, aLane.z) : vec3(aLane.z, 0.0, t);
    vec3 q = ax > .5 ? p.zyx : p; p = vec3(0.0); m = mat4(1.0);
    m[3] = vec4(0.0,0.0,0.0,1.0); p = q*(ax > .5 ? vec3(3.4,.35,1.5) : vec3(1.5,.35,3.4)) + off + instanceMatrix[3].xyz;`);
  mat.vertexShader = 'attribute vec4 aLane;\n' + mat.vertexShader;
  const m = new THREE.InstancedMesh(g, mat, n), t = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const L = Math.floor(r() * 10), dir = L % 2 ? 1 : -1, ax = L % 4 < 2 ? 1 : 0;
    lane.set([r(), (dir * (22 + r() * 6)) / 1300, (L - 4.5) * 84 * 0.9 + dir * 4 + (r() - 0.5) * 3, ax], i * 4);
    const c = r() < 0.5 ? [2.6, 2.2, 1.7] : r() < 0.75 ? [3.2, 0.22, 0.12] : [0.2, 1.6, 2.6];
    tint.set(c, i * 3);
    m.setMatrixAt(i, t.makeTranslation(0, 40 + (L % 5) * 15 + r() * 3, 0));
  }
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  g.setAttribute('aLane', new THREE.InstancedBufferAttribute(lane, 4));
  m.frustumCulled = false;
  return m;
}
