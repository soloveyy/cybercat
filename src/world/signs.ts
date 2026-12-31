import * as THREE from 'three';
import { HEX, NEON } from '../config';
import { canvas, canvasTexture, rng } from '../core/util';
import { COMMON, shared } from '../render/glsl';

const FONT = '"Tektur Variable", "Hiragino Sans", "Noto Sans JP", sans-serif';

const WIDE: [string, string][] = [
  ['PIEROGI 24/7', 'ピエロギ'], ['BEZPOSREDNIK', 'DIRECT DELIVERY'], ['BAR MLECZNY', 'MLEKO · KAWA'], ['CAT FUEL', '猫の燃料'],
  ['RAMEN KAZIMIERZ', 'ラーメン'], ['NOWA HUTA', 'STEEL & SYNTH'], ['OBWARZANEK', '3000'], ['APTEKA', 'NOCNA'],
  ['HOTEL WAWEL', 'KAPSUŁY'], ['ZAPIEKANKI', 'GORĄCE'], ['SMOK ENERGY', '竜エネルギー'], ['CYBER LOMBARD', 'SKUP CZĘŚCI'],
  ['KLUB PIWNICA', 'UNDERGROUND'], ['PLANTY NET', 'SIEĆ MIEJSKA'], ['NAPRAWA', 'OCZU I ŁAP'], ['MIAU MARKET', '猫市場'],
];
const TALL = ['未来は猫', 'ラーメン', 'KRAKÓW', 'HOTEL', '配達中', 'KAWA', 'PIWO', '猫の街', 'NEON', 'SMOK', '夜市', 'KINO', '電脳', 'TAXI', '薬局', 'KLUB'];

/** Цвета вывесок по номерам: у районов свои палитры. */
const WIDE_C = [HEX.magenta, HEX.cyan, HEX.ember, '#8dff1f', '#FF2D55', HEX.amber, HEX.amber, '#19FFB2', HEX.cyan, HEX.ember, '#ffb21f', '#FF2D55', '#ff4fa0', '#3a9bff', '#ff7a1e', '#19FFB2'];
const GATES: [string, string][] = [['NOWA HUTA', HEX.amber], ['KAZIMIERZ', '#ff5a4a'], ['PODGÓRZE', '#19ffd0'], ['STARE MIASTO', HEX.magenta]];

function neonText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, maxW: number, hollow = false) {
  g.font = `800 ${size}px ${FONT}`;
  const w = g.measureText(text).width;
  if (w > maxW) g.font = `800 ${(size * maxW) / w}px ${FONT}`;
  g.shadowColor = color;
  g.shadowBlur = size * 0.35;
  g.lineWidth = size * 0.05;
  g.strokeStyle = g.fillStyle = color;
  if (hollow) g.strokeText(text, x, y);
  else g.fillText(text, x, y);
  g.shadowBlur = 0;
  if (!hollow) {
    g.globalAlpha = 0.45;
    g.fillStyle = '#fff';
    g.fillText(text, x, y);
    g.globalAlpha = 1;
  }
}

/** Морда кота с логотипа: плоский знак службы доставки. */
export function catLogo(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, eyes = '#0b0e13') {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(0, r * 0.12, r, r * 0.86, 0, 0, 7);
  g.fill();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * r * 0.98, r * 0.1);
    g.lineTo(s * r * 0.86, -r * 1.12);
    g.lineTo(s * r * 0.18, -r * 0.6);
    g.fill();
  }
  g.fillStyle = eyes;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * r * 0.42, 0, r * 0.12, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, r * 0.26, r * 0.1, r * 0.07, 0, 0, 7);
  g.fill();
  g.strokeStyle = eyes;
  g.lineWidth = r * 0.07;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(-r * 0.15, r * 0.36, r * 0.15, 0.1, Math.PI - 0.2);
  g.moveTo(r * 0.3, r * 0.38);
  g.arc(r * 0.15, r * 0.36, r * 0.15, 0.2, Math.PI - 0.1);
  g.stroke();
  g.restore();
}

function wideAtlas() {
  const [c, g] = canvas(2048, 2048);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  WIDE.forEach(([a, b], i) => {
    const x = (i % 2) * 1024, y = (i >> 1) * 256, color = WIDE_C[i], second = WIDE_C[(i + 3) % 16];
    g.save();
    g.beginPath();
    g.rect(x, y, 1024, 256);
    g.clip();
    g.fillStyle = '#07070c';
    g.fillRect(x, y, 1024, 256);
    g.globalAlpha = 0.16;
    g.fillStyle = color;
    g.fillRect(x, y, 1024, 256);
    g.globalAlpha = 1;
    g.shadowColor = color;
    g.shadowBlur = 20;
    g.strokeStyle = color;
    g.lineWidth = 7;
    g.strokeRect(x + 18, y + 18, 988, 220);
    neonText(g, a, x + 512, y + 108, 128, color, 900, i % 5 === 4);
    neonText(g, b, x + 512, y + 200, 46, second, 800);
    g.restore();
  });
  return canvasTexture(c);
}

function tallAtlas() {
  const [c, g] = canvas(2048, 2048);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TALL.forEach((word, i) => {
    const x = (i % 8) * 256, y = (i >> 3) * 1024, color = NEON[(i * 3 + 1) % NEON.length];
    g.save();
    g.beginPath();
    g.rect(x, y, 256, 1024);
    g.clip();
    g.fillStyle = '#07070c';
    g.fillRect(x, y, 256, 1024);
    g.globalAlpha = 0.18;
    g.fillStyle = color;
    g.fillRect(x, y, 256, 1024);
    g.globalAlpha = 1;
    g.strokeStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.lineWidth = 7;
    g.strokeRect(x + 16, y + 16, 224, 992);
    const chars = [...word], step = 900 / chars.length;
    chars.forEach((ch, k) => neonText(g, ch, x + 128, y + 62 + step * (k + 0.5), Math.min(190, step * 0.92), color, 200));
    g.restore();
  });
  return canvasTexture(c);
}

/** Табло на въездах в районы. */
function gateAtlas() {
  const [c, g] = canvas(1024, 512);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  GATES.forEach(([name, color], i) => {
    const y = i * 128;
    g.fillStyle = '#07070c';
    g.fillRect(0, y, 1024, 128);
    g.globalAlpha = 0.14;
    g.fillStyle = color;
    g.fillRect(0, y, 1024, 128);
    g.globalAlpha = 1;
    neonText(g, name, 512, y + 68, 96, color, 700);
    g.fillStyle = color;
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const x = 512 + s * (396 + k * 34);
        g.beginPath();
        g.moveTo(x - 16, y + 32);
        g.lineTo(x, y + 32);
        g.lineTo(x + 16, y + 96);
        g.lineTo(x, y + 96);
        g.fill();
      }
  });
  return canvasTexture(c);
}

export interface Cutouts { wink: HTMLCanvasElement; ride: HTMLCanvasElement; happy: HTMLCanvasElement; pack: HTMLCanvasElement }

function boardAtlas(img: Cutouts) {
  const [c, g] = canvas(2048, 2048);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cell = (i: number, a: string, b: string, art: HTMLCanvasElement, t1: string, t2: string, tc: string, crop: [number, number, number]) => {
    const x = (i % 2) * 1024, y = (i >> 1) * 1024;
    g.save();
    g.beginPath();
    g.rect(x, y, 1024, 1024);
    g.clip();
    const gr = g.createLinearGradient(x, y, x + 500, y + 1024);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.fillRect(x, y, 1024, 1024);
    g.globalAlpha = 0.22;
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    for (let r = 120; r < 1100; r += 90) {
      g.beginPath();
      g.arc(x + 512, y + 430, r, 0, 7);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.drawImage(art, x + crop[0], y + crop[1], crop[2], crop[2]);
    g.fillStyle = 'rgba(6,7,12,.88)';
    g.fillRect(x, y + 810, 1024, 214);
    neonText(g, t1, x + 512, y + 880, 110, tc, 960);
    neonText(g, t2, x + 512, y + 975, 48, '#ffffff', 940);
    g.restore();
  };
  cell(0, '#5a0a6e', '#0a2d63', img.wink, 'CatEthnoAI', '未来は猫のもの · THE FUTURE IS MEOWS', HEX.magenta, [92, 20, 840]);
  cell(1, '#07465e', '#071a3a', img.ride, 'BEZPOSREDNIK', 'DIRECT DELIVERY · NO MIDDLEMEN', HEX.ember, [92, 0, 860]);
  cell(2, '#7a1445', '#2a0a55', img.happy, 'BORN TO DELIVER', '配達のために生まれた', HEX.cyan, [92, 10, 860]);
  cell(3, '#0c5560', '#3a0a4a', img.pack, 'DELIVERY UNIT', 'CE-86 · KRAKÓW · 24/7', HEX.amber, [92, 0, 840]);
  return canvasTexture(c);
}

type Kind = 'wide' | 'tall' | 'board' | 'gate';
interface Item { m: THREE.Matrix4; cell: number; gain: number; seed: number }

/** Все вывески города: по одному вызову отрисовки на тип. */
export class Signs {
  readonly group = new THREE.Group();
  private items: Record<Kind, Item[]> = { wide: [], tall: [], board: [], gate: [] };
  private r = rng(4242);

  add(kind: Kind, x: number, y: number, z: number, w: number, h: number, yaw: number, cell?: number, depth = 0.22) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
      new THREE.Vector3(w, h, depth),
    );
    const n = kind === 'board' || kind === 'gate' ? 4 : 16;
    this.items[kind].push({ m, cell: cell ?? Math.floor(this.r() * n), gain: kind === 'board' ? 1.15 : 2.1 + this.r() * 0.9, seed: this.r() });
  }

  build(img: Cutouts) {
    const spec: Record<Kind, [THREE.Texture, number, number]> = {
      wide: [wideAtlas(), 2, 8], tall: [tallAtlas(), 8, 2], board: [boardAtlas(img), 2, 2], gate: [gateAtlas(), 1, 4],
    };
    for (const kind of Object.keys(spec) as Kind[]) {
      const list = this.items[kind], [tex, cols, rows] = spec[kind];
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const data = new Float32Array(list.length * 4);
      const mesh = new THREE.InstancedMesh(geo, signMaterial(tex, cols, rows, kind === 'board'), list.length);
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m);
        data.set([it.cell % cols, rows - 1 - Math.floor(it.cell / cols), it.gain, it.seed], i * 4);
      });
      geo.setAttribute('aSign', new THREE.InstancedBufferAttribute(data, 4));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }
}

export function signMaterial(tex: THREE.Texture, cols: number, rows: number, screen: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, tMap: { value: tex }, uGrid: { value: new THREE.Vector2(cols, rows) } },
    defines: screen ? { SCREEN: '' } : {},
    vertexShader: /* glsl */ `
      attribute vec4 aSign; varying vec2 vUv; varying vec3 vW; varying vec3 vL; varying vec2 vD; uniform vec2 uGrid;
      void main(){
        vUv = (uv*.996+.002 + aSign.xy) / uGrid; vL = normal; vD = aSign.zw;
        vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tMap; uniform float uTime; uniform vec2 uGrid;
      varying vec2 vUv; varying vec3 vW; varying vec3 vL; varying vec2 vD;
      ${COMMON}
      void main(){
        vec3 c = vec3(.012,.013,.018);
        if (abs(vL.z) > .5) {
          vec2 uv = vUv;
          #ifdef SCREEN
            float g = step(.985, hash11(floor(uTime*9.0) + vD.y*70.0));
            uv.x += g * (hash11(floor(vW.y*2.0) + floor(uTime*20.0)) - .5) * .04;
            vec3 t = texture2D(tMap, uv).rgb;
            t.r = texture2D(tMap, uv + vec2(.0012,0.0)).r;
            float px = fwidth(vW.y);
            float scan = mix(.72 + .28*sin(vW.y*36.0 - uTime*5.0), .72, smoothstep(.02,.09,px));
            float sweep = smoothstep(.06,.0, abs(fract(vW.y*.04 - uTime*.12 + vD.y) - .5));
            c = t * vD.x * scan * (1.0 + sweep*.7);
          #else
            vec3 t = texture2D(tMap, uv).rgb;
            float dead = step(.93, vD.y);
            float fl = mix(1.0, step(.35, hash11(floor(uTime*14.0)+vD.y*91.0)) , dead);
            c = t * vD.x * (.35 + .65*fl) * (.94 + .06*sin(uTime*40.0 + vD.y*50.0));
          #endif
        }
        gl_FragColor = vec4(atmoApply(c, vW, cameraPosition), 1.0);
      }`,
  });
}
