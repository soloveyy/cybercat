import * as THREE from 'three';

/** Общие юниформы: одни и те же объекты во всех шейдерах. */
export const shared = {
  uTime: { value: 0 },
  tNoise: { value: null as THREE.Texture | null },
  /** Небо: x — закат, y — вспышка молнии, z — рассвет. */
  uAtm: { value: new THREE.Vector3() },
  uFogK: { value: 1 },
  uWet: { value: 1 },
  uCloud: { value: 1 },
};

/** Небо и туман считаются одной функцией, поэтому дальние дома растворяются в небе без шва. */
const ATMOSPHERE = /* glsl */ `
// Интерполяция на краях даёт чуть отрицательные значения, а pow от них — NaN.
#define safePow(a, b) pow(max(a, 1e-5), b)
/** Доля районов в точке: x — Нова-Хута, y — Казимеж, z — Подгуже. Пара к zoneOf из district.ts. */
vec3 zoneAt(vec2 p){
  float s = smoothstep(68.0, 100.0, p.y), e = smoothstep(152.0, 184.0, p.x)*(1.0 - s), k = smoothstep(-16.0, 16.0, p.x);
  return vec3(e, s*k, s*(1.0 - k));
}
vec3 atmoSky(vec3 d){
  float h = max(d.y, 0.0);
  float a = atan(d.x, d.z);
  vec3 hor = mix(vec3(.060,.010,.062), vec3(.006,.034,.064), .5 + .5*sin(a*2.0 + .6));
  hor += vec3(.10,.030,.006) * safePow(max(d.z, 0.0), 5.0);
  vec3 zen = vec3(.0022,.0028,.0085);
  // Закат стоит над рекой, рассвет — с другой стороны.
  float s = .5 + .5*d.z, q = 1.0 - s;
  hor = mix(hor, mix(vec3(.105,.022,.105), vec3(.62,.175,.045), s*s*s), uAtm.x);
  zen = mix(zen, vec3(.016,.010,.050), uAtm.x);
  hor = mix(hor, mix(vec3(.060,.095,.185), vec3(.42,.215,.245), q*q*q), uAtm.z);
  zen = mix(zen, vec3(.018,.036,.095), uAtm.z);
  // Дымка своего цвета в каждом районе: ржавая, янтарная, речная.
  vec3 zc = zoneAt(cameraPosition.xz)*(1.0 - .6*max(uAtm.x, uAtm.z));
  hor = mix(hor, vec3(.138,.058,.014), zc.x*.82);
  hor = mix(hor, vec3(.108,.034,.024), zc.y*.68);
  hor = mix(hor, vec3(.005,.054,.064), zc.z*.62);
  // Туман подсвечен неоном города.
  hor *= 1.0 + 1.5*clamp((uFogK - 1.0)*.5, 0.0, 1.0);
  vec3 c = mix(zen, hor, exp(-h*mix(4.2, 2.9, max(uAtm.x, uAtm.z))));
  return c + vec3(.30,.36,.55)*uAtm.y*exp(-h*1.3);
}
/** Рассеянный свет неба на бетоне и асфальте. */
vec3 atmoAmb(){ return vec3(1.05,.42,.34)*uAtm.x + vec3(.50,.66,1.05)*uAtm.z + vec3(5.0,6.0,8.5)*uAtm.y; }
float atmoFog(float dist){ return 1.0 - exp(-safePow(dist*uFogK/430.0, 1.35)); }
vec3 atmoApply(vec3 c, vec3 w, vec3 cam){
  vec3 v = w - cam; float dist = length(v);
  // Потолок яркости: иначе один бликующий пиксель раздувается свечением на пол-экрана.
  return clamp(mix(c, atmoSky(v/dist)*.85, atmoFog(dist)), 0.0, 14.0);
}
`;

export const COMMON = /* glsl */ `
uniform vec3 uAtm; uniform float uFogK;
${ATMOSPHERE}
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
float hash11(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
/** Цвет неонового зарева улицы в этой точке города. */
vec3 neonField(vec2 p){
  float a = sin(p.x*.023+1.3) + sin(p.y*.019-.7) + sin((p.x+p.y)*.014);
  float b = sin(p.x*.017-2.0) + sin(p.y*.026+.4) + sin((p.x-p.y)*.011+1.0);
  vec3 c = mix(vec3(.95,.05,.62), vec3(.02,.62,.95), smoothstep(-.8,.8,a));
  c = mix(c, vec3(1.0,.36,.06), smoothstep(.5,1.7,b)*.85);
  vec3 z = zoneAt(p); float m = smoothstep(-.8,.8,a);
  c = mix(c, mix(vec3(1.0,.45,.05), vec3(.50,.80,.10), smoothstep(.6,1.4,a)*.5), z.x*.85);
  c = mix(c, mix(vec3(1.0,.36,.07), vec3(1.0,.09,.30), m), z.y*.85);
  return mix(c, mix(vec3(.02,.86,.74), vec3(.08,.36,1.0), m), z.z*.85);
}
`;

// Встроенные материалы Three.js получают тот же туман, что и собственные шейдеры.
const C = THREE.ShaderChunk as unknown as Record<string, string>;
C.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogW;\n#endif`;
C.fog_vertex = `#ifdef USE_FOG\n vFogW = (inverse(viewMatrix) * mvPosition).xyz;\n#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogW;\n uniform vec3 fogColor; uniform float fogDensity;\n#define uAtm fogColor\n#define uFogK fogDensity\n${ATMOSPHERE}\n#endif`;
C.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = atmoApply(gl_FragColor.rgb, vFogW, cameraPosition);\n#endif`;

/** Светящийся аддитивный материал: в тумане гаснет, а не светлеет. */
export function glowMaterial(fragment: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}, vertexExtra = '') {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...uniforms },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUvRaw; varying vec3 vW; varying vec3 vC; varying vec3 vN;
      uniform float uTime;
      #ifdef USE_INSTANCING
        attribute vec3 aTint;
      #endif
      void main(){
        vUvRaw = uv; vec3 p = position; vC = vec3(1.0);
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix; vC = aTint;
        #endif
        ${vertexExtra}
        vec4 w = m * vec4(p, 1.0); vW = w.xyz;
        vN = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUvRaw; varying vec3 vW; varying vec3 vC; varying vec3 vN;
      uniform float uTime; uniform sampler2D tNoise;
      ${COMMON}
      ${Object.keys(uniforms).map((k) => uniformDecl(k, uniforms[k].value)).join('\n')}
      void main(){
        vec2 vUv = clamp(vUvRaw, 0.0, 1.0); // сглаживание краёв выводит координаты за 0..1
        vec3 c = vec3(0.0);
        ${fragment}
        float f = 1.0 - atmoFog(distance(vW, cameraPosition));
        gl_FragColor = vec4(clamp(c * f, 0.0, 14.0), 1.0);
      }`,
    ...extra,
  });
}

function uniformDecl(name: string, v: unknown) {
  if (typeof v === 'number') return `uniform float ${name};`;
  if (v instanceof THREE.Color || v instanceof THREE.Vector3) return `uniform vec3 ${name};`;
  if (v instanceof THREE.Vector2) return `uniform vec2 ${name};`;
  return `uniform sampler2D ${name};`;
}
