import * as THREE from 'three';
import { CURB, LIMIT, NO_REFLECT, RIVER_Z } from '../config';
import type { Reflection } from '../render/reflection';
import { COMMON, shared } from '../render/glsl';
import { DISTRICTS, EAST, SOUTH, type ZoneId } from './district';
import { merge } from '../core/geo';

export interface Slab { x0: number; x1: number; z0: number; z1: number }

export class Ground {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;

  constructor(slabs: Slab[], refl: Reflection) {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        tRefl: { value: refl.target.texture },
        uRefl: { value: refl.matrix },
        uPlayer: { value: new THREE.Vector4() },
        uHead: { value: new THREE.Vector2(0, 1) },
        uBoost: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying vec4 vR; uniform mat4 uRefl;
        void main(){
          vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normal;
          vR = uRefl * vec4(w.x, 0.0, w.z, 1.0);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: FRAG,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 24, 24).rotateX(-Math.PI / 2), this.material);
    const geos = slabs.map((s) => new THREE.BoxGeometry(s.x1 - s.x0, CURB, s.z1 - s.z0).translate((s.x0 + s.x1) / 2, CURB / 2, (s.z0 + s.z1) / 2));
    const slab = new THREE.Mesh(merge(geos), this.material);
    for (const m of [plane, slab]) {
      m.layers.set(NO_REFLECT);
      m.frustumCulled = false;
      this.group.add(m);
    }
  }
}

const lampOf = (id: ZoneId) => `vec3(${DISTRICTS[id].lamp!.map((v) => v.toFixed(3)).join(',')})`;

const FRAG = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec4 vR;
uniform sampler2D tRefl, tNoise; uniform float uTime, uBoost, uWet, uRain; uniform vec4 uPlayer; uniform vec2 uHead;
${COMMON}
float sq(float x){ return x*x; }
float band(float d, float w, float fw){ return 1.0 - smoothstep(w - fw*.5, w + fw, abs(d)); }

/** Круги от капель: решётка ячеек, в каждой своё кольцо. */
vec2 ripples(vec2 p){
  vec2 n = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p*(1.6 + float(k)*1.1) + float(k)*17.3; vec2 id = floor(q), f = fract(q) - .5;
    float h = hash12(id + float(k)*31.0); float t = fract(uTime*(.9 + h*.5) + h*7.0);
    vec2 d = f - (vec2(hash12(id+3.1), hash12(id+8.7)) - .5)*.4; float r = length(d);
    float ring = sin((r - t*.46)*46.0) * smoothstep(.07,.0,abs(r - t*.46)) * (1.0-t)*(1.0-t);
    n += d/(r+1e-3) * ring;
  }
  return n;
}
/** Цвет фонаря, стоящего в точке at: по району, а в Старом городе по улице. Пара к lamps() из city.ts. */
vec3 lampColor(float road, vec2 at){
  if (at.y > ${SOUTH.toFixed(1)}) return at.x > 0.0 ? ${lampOf('kazimierz')} : ${lampOf('podgorze')};
  if (at.x > ${EAST.toFixed(1)}) return ${lampOf('huta')};
  float h = hash11(road*7.13 + 3.7);
  return h < .55 ? vec3(1.0,.50,.18) : h < .80 ? vec3(.22,.72,1.0) : vec3(1.0,.20,.62);
}

void main(){
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam/dist;
  vec2 p = vW.xz;
  vec2 g = mod(p + 42.0, 84.0) - 42.0, ag = abs(g);
  vec2 roadId = floor((p + 42.0)/84.0);
  float mx = max(abs(p.x), abs(p.y));
  float plaza = step(mx, 74.0);
  float inside = step(mx, ${(LIMIT + 10).toFixed(1)});
  float water = step(${RIVER_Z.toFixed(1)}, p.y) * step(vW.y, .05);
  float alongZ = step(ag.x, 10.0) * inside, alongX = step(ag.y, 10.0) * inside; // дороги
  if (plaza > .5) { alongZ = 0.0; alongX = 0.0; }
  float slab = step(.05, vW.y);
  float cross_ = alongZ*alongX;
  vec2 fw2 = max(fwidth(p), vec2(1e-3)); float fw = max(fw2.x, fw2.y);

  vec4 nz = texture2D(tNoise, p*.0125); vec4 nd = texture2D(tNoise, p*.11); vec4 ng = texture2D(tNoise, p*.9);
  float grain = mix(ng.b, .5, smoothstep(.05,.4,fw));

  vec3 alb = vec3(.020,.021,.026)*(.6 + .5*nd.r + .5*grain);
  vec3 emi = vec3(0.0);
  // Сухой асфальт: луж меньше, блеск слабее.
  float dry = 1.0 - uWet;
  float puddle = smoothstep(.50 + dry*.22,.60 + dry*.22, nz.r*.75 + nd.g*.25);
  float gloss = .62*(1.0 - dry*.45);

  if (slab > .5) {
    vec2 t = plaza > .5 ? p/1.2 : p/2.0;
    if (plaza > .5) t.x += .5*mod(floor(t.y),2.0);
    vec2 f = abs(fract(t) - .5); float tf = plaza > .5 ? fw/1.2 : fw/2.0;
    float seam = smoothstep(.47 - tf, .49, max(f.x,f.y)) * (1.0 - smoothstep(.15,.6,tf));
    alb = vec3(.038,.036,.044)*(.6+.4*hash12(floor(t)))*(.6+.6*nd.r);
    alb *= 1.0 - .7*seam; puddle *= .55; gloss = .48*(1.0 - dry*.45);
    // Бордюр со светодиодной лентой.
    float ed = plaza > .5 ? 74.0 - mx : min(ag.x, ag.y) - 10.0;
    if (mx > ${(LIMIT + 10).toFixed(1)}) ed = 9.0;
    alb = mix(alb, vec3(.075), band(ed - .17, .17, fw));
    vec2 bid = floor(p/84.0); float led = step(.42, hash12(bid + 5.0));
    vec3 lc = neonField(bid*84.0 + 42.0);
    emi += lc * led * band(ed - .06, .05, fw) * 1.5 * (.05/max(.05, fw)) * step(-.5, ed);
    if (plaza > .5) {
      float rr = length(p); float rings = band(mod(rr + 7.0, 14.0) - 7.0, .06, fw) * (.06/max(.06,fw));
      emi += mix(vec3(1.0,.35,.06), vec3(.0,.75,1.0), step(.5, fract(rr/28.0))) * rings * 1.2 * (.5+.5*sin(rr*.18 - uTime*1.6));
    }
  } else if (water < .5) {
    float mark = 0.0, warm = 0.0;
    float wear = smoothstep(.22,.5, nd.r + .25*grain);
    // a — поперёк дороги, b — вдоль неё от перекрёстка.
    for (int k = 0; k < 2; k++) {
      float on = k == 0 ? alongZ*(1.0-cross_) : alongX*(1.0-cross_);
      if (on < .5) continue;
      float a = k == 0 ? g.x : g.y, b = k == 0 ? ag.y : ag.x, w = k == 0 ? p.y : p.x;
      float body = step(15.0, b);
      warm += body*(band(abs(a) - .22, .07, fw)) * (.07/max(.07,fw));
      float dash = step(fract(w/7.0), .5);
      mark += body*band(abs(a) - 4.5, .07, fw)*dash * (.07/max(.07,fw));
      mark += body*band(abs(a) - 8.35, .07, fw) * (.07/max(.07,fw));
      mark += band(b - 15.0, .22, fw)*step(abs(a), 8.4);
      mark += step(10.9, b)*step(b, 13.7)*step(fract(a/1.15), .5)*step(abs(a), 8.6)*.8;
    }
    alb = mix(alb, vec3(.30,.31,.33), clamp(mark,0.0,1.0)*wear*.8);
    alb = mix(alb, vec3(.42,.18,.03), clamp(warm,0.0,1.0)*wear*.9);
    emi += vec3(.9,.28,.03)*clamp(warm,0.0,1.0)*wear*.10;
    puddle *= 1.0 - .4*clamp(mark,0.0,1.0);
    if (cross_ < .5 && alongX + alongZ < .5) { alb *= .75; puddle = max(puddle, smoothstep(.42 + dry*.25,.55 + dry*.25,nz.g)); }
  }

  // Фонари стоят периодически, поэтому пятна света считаются прямо здесь.
  vec3 light = vec3(.012,.014,.024) + neonField(p)*.34 + atmoAmb()*.42;
  if (inside > .5) {
    vec2 q = mod(p, 28.0) - 14.0;
    float dz = (ag.x-8.4)*(ag.x-8.4) + q.y*q.y, dx = (ag.y-8.4)*(ag.y-8.4) + q.x*q.x;
    float pl = 1.0 - plaza*step(mx, 60.0);
    // Район берём у самих фонарей по обе стороны улицы: на границе цвета смешиваются у осевой, без шва.
    vec2 c0 = roadId*84.0, at = p - q, side = smoothstep(-4.0, 4.0, g);
    light += mix(lampColor(roadId.x, vec2(c0.x - 11.0, at.y)), lampColor(roadId.x, vec2(c0.x + 11.0, at.y)), side.x)*2.3*exp(-dz/46.0)*pl;
    light += mix(lampColor(roadId.y + 20.0, vec2(at.x, c0.y - 11.0)), lampColor(roadId.y + 20.0, vec2(at.x, c0.y + 11.0)), side.y)*2.3*exp(-dx/46.0)*pl;
    if (plaza > .5) light += vec3(1.0,.45,.14)*1.5*exp(-abs(abs(p.x)-12.0)*.16)*step(abs(p.y),46.0);
  }
  // Фара PCAT: два пятна, как кошачьи глаза.
  vec2 d = p - uPlayer.xz; float al = dot(d, uHead), la = dot(d, vec2(-uHead.y, uHead.x));
  float beam = smoothstep(.6,3.5,al)*exp(-max(al-3.0,0.0)*.085);
  float wB = max(.3, .55 + al*.13);
  beam *= exp(-sq((abs(la) - .22 - al*.10)/wB));
  light += vec3(1.0,.86,.62)*beam*7.5;
  // Подсветка днища.
  float under = exp(-dot(d,d)*.9);
  light += mix(vec3(1.0,.32,.05), vec3(.05,.7,1.0), uBoost)*under*3.2*uPlayer.w;
  float shade = 1.0 - .75*exp(-dot(d,d)*2.6)*uPlayer.w;

  vec3 c = alb*light*shade;

  // Отражение города: чем суше асфальт, тем сильнее размыто.
  vec2 rp = ripples(p) * (1.0 - smoothstep(12.0, 34.0, dist)) * min(uRain, 1.7);
  vec2 nrm = (vec2(nd.r, nd.g) - .5)*mix(.055,.012,puddle) + rp*mix(.004,.022,puddle);
  if (water > .5) {
    vec2 a = texture2D(tNoise, p*.02 + uTime*.010).rg - .5, b = texture2D(tNoise, p*.047 - uTime*.016).gr - .5;
    nrm = (a + b)*.085; puddle = .82; gloss = 1.0; alb = vec3(0.0); c = vec3(.001,.003,.006);
  }
  vec2 uv = vR.xy/vR.w + nrm*vec2(1.0,1.7);
  float lod = mix(3.4, .4, puddle);
  float spread = mix(.066,.007,puddle);
  float j = nd.a - .5;
  vec3 r = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float o = (float(i) - 2.0 + j*.8)*spread;
    r += textureLod(tRefl, clamp(uv + vec2(o*.12, o), .002, .998), lod).rgb * (1.0 - abs(float(i)-2.0)*.22);
  }
  r /= 3.68;
  float fr = safePow(1.0 - clamp(V.y,0.0,1.0), 3.0);
  float k = mix(gloss*.42, .62, puddle)*(.22 + .95*fr);
  c = c*(1.0 - k*.55) + min(r, vec3(7.0))*k;
  c += emi;
  if (vN.y < .5) c = alb*light*.8 + emi;
  gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
}`;
