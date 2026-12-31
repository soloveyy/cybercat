import * as THREE from 'three';
import { COMMON, shared } from '../render/glsl';

/** Стили коробок: 0–3 — фасады с окнами, 4 — глухой бетон, 5 — чистое свечение. */
export const PLAIN = 4;
export const GLOW = 5;

export interface Box { x: number; y: number; z: number; sx: number; sy: number; sz: number; style: number; seed: number; accent: THREE.Color; yaw?: number; tilt?: number }

/** Все коробки города — дома, карнизы, кондиционеры, неоновые трубки — одним вызовом отрисовки. */
export function buildBoxes(list: Box[]) {
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(), list.length);
  const data = new Float32Array(list.length * 3), acc = new Float32Array(list.length * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((b, i) => {
    q.setFromEuler(e.set(b.tilt ?? 0, b.yaw ?? 0, 0, 'YXZ'));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.sx, b.sy, b.sz)));
    data.set([b.seed, b.style, b.y], i * 3);
    acc.set([b.accent.r, b.accent.g, b.accent.b], i * 3);
  });
  geo.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 3));
  geo.setAttribute('aAccent', new THREE.InstancedBufferAttribute(acc, 3));
  mesh.frustumCulled = false;
  return mesh;
}

function facadeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared },
    vertexShader: /* glsl */ `
      attribute vec3 aData; attribute vec3 aAccent;
      varying vec3 vL; varying vec3 vW; varying vec3 vNo; varying vec3 vNw;
      flat varying vec3 vS; flat varying vec3 vData; flat varying vec3 vAccent;
      void main(){
        vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * vS; vNo = normal; vData = aData; vAccent = aAccent;
        vNw = normalize(mat3(instanceMatrix) * (normal / vS));
        vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D tNoise;
      varying vec3 vL; varying vec3 vW; varying vec3 vNo; varying vec3 vNw;
      flat varying vec3 vS; flat varying vec3 vData; flat varying vec3 vAccent;
      ${COMMON}

      vec3 roomTint(float h){
        if (h < .50) return vec3(1.0,.56,.24);
        if (h < .72) return vec3(.42,.78,1.0);
        if (h < .86) return vec3(1.0,.16,.62);
        if (h < .94) return vec3(.10,.95,.85);
        return vec3(1.0,.24,.08);
      }
      /** Комната за стеклом: луч идёт внутрь и попадает в стену, пол или потолок. */
      vec3 room(vec2 f, vec3 dir, vec2 cell, float h, vec3 tint){
        vec3 ro = vec3(f, 0.0);
        vec3 rd = vec3(dir.xy / cell, max(dir.z, .05) / 4.5) + 1e-4;
        vec3 t1 = (step(0.0, rd) - ro) / rd;
        float t = min(t1.x, min(t1.y, t1.z));
        vec3 p = ro + rd*t;
        float s = .42;
        if (t == t1.z) { s = .75; s *= .55 + .45*step(.35, hash12(floor(p.xy*vec2(5.0,4.0)) + h*90.0)); }
        else if (t == t1.y) s = rd.y > 0.0 ? .5 + 2.2*smoothstep(.12,.04,abs(p.x-.5)) : .22;
        s *= mix(1.25, .55, p.z);
        return tint * s;
      }

      /** Магазин: полки с товаром, лампы на потолке, силуэт покупателя. */
      vec3 shopRoom(vec2 f, vec3 dir, vec2 cell, float h, vec3 tint){
        vec3 ro = vec3(f, 0.0), rd = vec3(dir.xy / cell, max(dir.z, .05) / 6.0) + 1e-4;
        vec3 t1 = (step(0.0, rd) - ro) / rd; float t = min(t1.x, min(t1.y, t1.z)); vec3 p = ro + rd*t;
        vec3 warm = mix(tint, vec3(1.0,.80,.58), .35), c;
        if (t == t1.y) c = rd.y > 0.0 ? warm*(.25 + 3.0*smoothstep(.10,.03,abs(fract(p.x*3.0)-.5))) : warm*(.12 + .30*p.z);
        else {
          vec2 q = t == t1.z ? vec2(p.x*cell.x, p.y) : vec2(p.z*6.0, p.y);
          float row = q.y*5.2, id = floor(row), fy = fract(row); float ix = q.x*4.6; vec2 it = vec2(floor(ix), id + floor(h*97.0));
          float k = hash12(it), fx = abs(fract(ix) - .5);
          vec3 hue = .5 + .5*cos(6.283*(k*1.3 + vec3(0.0,.33,.62)));
          float item = step(fx, .22 + .2*k)*step(fy, .28 + .5*hash12(it + 7.0))*step(.16, k);
          c = warm*.16 + mix(hue, warm, .35)*item*.50 + warm*smoothstep(.90,.97,fy)*1.1;
          if (id < .5) c = warm*.20;
          if (id > 3.5) c = tint*(.55 + .75*smoothstep(.32,.18,abs(fy-.5))*step(.4, hash12(vec2(floor(q.x*3.0), h*40.0))));
        }
        c *= mix(1.15, .60, p.z);
        // Человек на полпути вглубь.
        if (h > .52) {
          vec3 s = ro + rd*(.42/rd.z); vec2 b = vec2((s.x - .25 - .5*fract(h*13.0 + uTime*.012))*cell.x, s.y*cell.y);
          float man = max(1.0 - smoothstep(.13,.16,length(b - vec2(0.0,1.62))), (1.0 - smoothstep(.20,.24,abs(b.x) + .05*b.y))*step(b.y,1.48));
          if (s.y > 0.0 && s.y < 1.0 && rd.z > .02) c *= 1.0 - .88*man;
        }
        return c;
      }

      void main(){
        float style = vData.y;
        if (style > 4.5) {
          gl_FragColor = vec4(atmoApply(vAccent, vW, cameraPosition), 1.0); return;
        }
        vec3 V = normalize(vW - cameraPosition);
        vec3 N = vNw;
        float seed = vData.x;
        vec3 T = abs(vNo.x) > .5 ? vec3(0.0,0.0,-sign(vNo.x)) : vec3(sign(vNo.z),0.0,0.0);
        float W = abs(vNo.x) > .5 ? vS.z : vS.x;
        float H = vS.y;
        vec2 uv = clamp(vec2(dot(vL, T) + W*.5, vL.y), vec2(0.0), vec2(W, H));
        float hw = max(vW.y, 0.0);

        float grime = texture2D(tNoise, vec2(uv.x*.031 + seed*7.0, uv.y*.011)).r;
        vec3 conc = mix(vec3(.016,.019,.030), vec3(.046,.036,.050), hash11(seed*311.0));
        conc *= .45 + grime*1.1;

        vec2 cs = style < .5 ? vec2(2.7,3.3) : style < 1.5 ? vec2(5.6,3.7) : style < 2.5 ? vec2(1.7,6.8) : vec2(3.4,3.4);
        vec2 cnt = max(floor(vec2(W,H)/cs), 1.0); cs = vec2(W,H)/cnt;
        vec2 q = uv/cs, id = floor(q), f = fract(q);
        vec2 fw = max(fwidth(q), vec2(1e-4));
        vec2 fwm = max(fwidth(uv), vec2(1e-4));

        vec3 col = conc;
        // Зарево улицы ложится на нижние этажи.
        vec3 street = neonField(vW.xz);
        float side = .55 + .45*texture2D(tNoise, vW.xz*.013 + .3).g;
        col += conc * street * (9.0*exp(-hw/9.0) + 1.6*exp(-hw/45.0)) * side;
        col += conc * atmoAmb() * (.55 + .45*N.y + .35*N.z*uAtm.x);
        // Мокрый бетон ловит блик от неба под скользящим углом.
        float fres = safePow(1.0 - abs(dot(V, N)), 4.0);
        col += atmoSky(reflect(V, N)) * (.06 + .5*fres);

        if (abs(vNo.y) > .5) {
          col = conc*.6 + atmoSky(vec3(0.0,.25,1.0))*.25 + conc*atmoAmb();
          col += conc * street * 5.0 * exp(-hw/9.0);
        } else if (style < 3.5) {
          vec2 pad = style < .5 ? vec2(.17,.22) : style < 1.5 ? vec2(.03,.26) : style < 2.5 ? vec2(.24,.05) : vec2(.10,.16);
          vec2 e = smoothstep(pad - fw, pad + fw, f) * smoothstep(pad - fw, pad + fw, 1.0 - f);
          float win = e.x*e.y;
          float floorLit = hash12(vec2(id.y, seed*91.0));
          float prob = mix(.10, .52, floorLit*floorLit) + .12*step(.5, hash11(seed*57.0));
          float h = hash12(id + seed*173.0 + abs(vNo.x)*31.0 + sign(vNo.x+vNo.z)*17.0);
          float lit = step(h, prob);
          float h2 = hash12(id*1.7 + seed*39.0);
          vec3 tint = roomTint(fract(h2*.75 + hash11(seed*23.0)*.4));
          float gain = .5 + 1.5*h2*h2;
          float tv = step(.965, h2) * (.5 + .5*sin(uTime*(7.0+h*9.0)+h*40.0));

          float near = 1.0 - smoothstep(.10, .45, max(fw.x, fw.y));
          vec3 glass = vec3(.004,.006,.010) + atmoSky(reflect(V,N))*(.25+.75*fres) + street*.030*exp(-hw/20.0);
          vec3 litc = tint * .42;
          if (near > .01 && lit > .5) {
            vec3 dir = vec3(dot(V,T), V.y, -dot(V,N));
            litc = mix(litc, room((f-pad)/(1.0-2.0*pad), dir, cs, h2, tint), near);
          }
          vec3 w = mix(glass, litc*gain + tint*tv, lit);
          float cover = (1.0-2.0*pad.x)*(1.0-2.0*pad.y);
          float far = smoothstep(.45, 1.1, max(fw.x, fw.y));
          vec3 avg = mix(col, tint*.42*.8*prob + glass*(1.0-prob), cover);
          col = mix(mix(col, w, win), avg, far);

          // Первый этаж — витрины и рольставни.
          if (vData.z < .5 && vL.y < 4.7) {
            float n = max(floor(W/4.4), 1.0); float sx = uv.x/W*n; float sid = floor(sx); float fx = fract(sx);
            float sh = hash12(vec2(sid + sign(vNo.x+vNo.z)*13.0, seed*211.0 + abs(vNo.x)*7.0));
            float fr = smoothstep(.03,.06,fx)*smoothstep(.03,.06,1.0-fx)*step(.35,vL.y)*step(vL.y,3.75);
            vec3 shop;
            if (sh > .34) {
              vec3 st = mix(vAccent/max(max(vAccent.r,vAccent.g),vAccent.b), roomTint(sh), .55);
              vec3 dir = vec3(dot(V,T), V.y, -dot(V,N));
              shop = shopRoom(vec2(fx, clamp(vL.y/3.75,0.0,1.0)), dir, vec2(W/n, 3.75), sh, st) * 1.25;
              shop += atmoSky(reflect(V,N))*.8 + street*.02;
            } else {
              float rib = .6 + .4*sin(vL.y*32.0);
              float graf = smoothstep(.52,.6, texture2D(tNoise, vec2(uv.x*.09, vL.y*.12) + sh*9.0).r);
              shop = conc*rib*2.0 + conc*street*4.0 + graf*vAccent*.10;
            }
            col = mix(conc*.8 + conc*street*4.0, shop, fr);
            float tube = smoothstep(.10+fwm.y, .10, abs(vL.y-4.25));
            col += vAccent * tube * 3.2;
            col += vAccent * .22 * exp(-abs(vL.y-4.25)*2.2);
          }
          // Неоновые рёбра башен.
          if (hash11(seed*777.0) > .56) {
            float d = min(uv.x, W-uv.x);
            float wd = max(.13, fwm.x*.8);
            float run = .65 + .35*sin(vW.y*.12 - uTime*2.4 + seed*20.0);
            col += vAccent * smoothstep(wd*1.6, wd*.5, d) * 3.0 * (.13/wd) * run * step(4.7, hw);
            col += vAccent * conc * 9.0 * exp(-d*.7);
          }
          // Светящиеся пояса.
          if (hash11(seed*555.0) > .62) {
            float per = 17.0 + 14.0*hash11(seed*99.0);
            float d = abs(mod(vL.y + 3.0, per) - per*.5);
            float wd = max(.12, fwm.y*.8);
            col += vAccent * smoothstep(wd*1.6, wd*.5, d) * 2.4 * (.12/wd);
          }
        }
        gl_FragColor = vec4(atmoApply(col, vW, cameraPosition), 1.0);
      }`,
  });
}
