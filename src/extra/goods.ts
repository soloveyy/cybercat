import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HEX, col } from '../config';
import { merge, tint } from '../core/geo';
import { rng } from '../core/util';

/** Что кот везёт на багажнике. */
export type GoodId = 'pizza' | 'aquarium' | 'ficus' | 'fridge' | 'box' | 'tv' | 'washer' | 'cake' | 'chair' | 'duck' | 'pot' | 'donut' | 'case' | 'piano' | 'lamp';
export interface Good { id: GoodId; /** Место в башне: ширина, высота, глубина. */ w: number; h: number; d: number; mass: number; obj: THREE.Group; /** Бьётся со звоном. */ glass?: boolean }

const C = (hex: string) => new THREE.Color(hex);
const rb = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, c: THREE.Color) => tint(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z), c);
const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
const cy = (a: number, b: number, h: number, x: number, y: number, z: number, c: THREE.Color, n = 24) => tint(new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), c);
const sp = (r: number, x: number, y: number, z: number, c: THREE.Color, sx = 1, sy = 1, sz = 1, n = 18) => tint(new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(sx, sy, sz).translate(x, y, z), c);
const ring = (R: number, r: number, x: number, y: number, z: number, c: THREE.Color, flat = true) => tint((flat ? new THREE.TorusGeometry(R, r, 10, 32).rotateX(Math.PI / 2) : new THREE.TorusGeometry(R, r, 10, 32)).translate(x, y, z), c);

const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
const gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15 });
const light = new THREE.MeshBasicMaterial({ vertexColors: true });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false });
const water = new THREE.MeshBasicMaterial({ color: col('#0fb6d8', 0.75), transparent: true, opacity: 0.55, depthWrite: false });
const ember = col(HEX.ember, 2.6), cyan = col(HEX.cyan, 2.2), pink = col(HEX.magenta, 2.2), warm = new THREE.Color(3.4, 2.1, 0.9);

/** Части: краска, свет, лак, стекло. y = 0 — дно. Лицо вещи смотрит вперёд, на камеру. */
interface Parts { w: number; h: number; d: number; mass: number; body?: THREE.BufferGeometry[]; shine?: THREE.BufferGeometry[]; glow?: THREE.BufferGeometry[]; extra?: [THREE.BufferGeometry, THREE.Material][]; glass?: boolean }
const MAKE: Record<GoodId, () => Parts> = {
  pizza: () => {
    const body: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], tilt = [0.05, -0.07, 0.03, 0.1];
    for (let i = 0; i < 4; i++) {
      const y = 0.035 + i * 0.07;
      body.push(tint(new RoundedBoxGeometry(0.56, 0.064, 0.56, 2, 0.008).rotateY(tilt[i]).translate(0, y, 0), C(i % 2 ? '#e8d7b8' : '#d93a22')), tint(new THREE.BoxGeometry(0.2, 0.03, 0.565).rotateY(tilt[i]).translate(0, y, 0), C(i % 2 ? '#d93a22' : '#f6e8cc')));
    }
    glow.push(bx(0.12, 0.012, 0.01, 0, 0.245, 0.288, ember));
    return { w: 0.56, h: 0.28, d: 0.56, mass: 3, body, glow };
  },
  aquarium: () => ({
    w: 0.64, h: 0.44, d: 0.4, mass: 9, glass: true,
    body: [
      rb(0.66, 0.045, 0.42, 0.012, 0, 0.022, 0, C('#15161c')), rb(0.66, 0.04, 0.42, 0.012, 0, 0.42, 0, C('#15161c')),
      bx(0.6, 0.045, 0.36, 0, 0.065, 0, C('#c9a26a')),
      // Рыбка: тело, хвост, глаз.
      sp(0.062, 0.06, 0.24, 0.05, C('#ff7a1a'), 1.5, 1, 0.55), tint(new THREE.ConeGeometry(0.055, 0.09, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-0.06, 0.24, 0.05), C('#ffb347')),
      bx(0.026, 0.11, 0.07, 0.05, 0.24, 0.05, C('#fff4e6')), sp(0.016, 0.12, 0.255, 0.08, C('#050507')),
      sp(0.032, -0.18, 0.17, -0.05, C('#ffd23e'), 1.5, 1, 0.5), tint(new THREE.ConeGeometry(0.03, 0.05, 4).rotateZ(Math.PI / 2).scale(1, 1, 0.3).translate(-0.115, 0.17, -0.05), C('#ffe9a0')),
      ...[-0.24, -0.2, 0.22, 0.26].map((x, i) => tint(new THREE.ConeGeometry(0.022, 0.2 + (i % 2) * 0.07, 6).translate(x, 0.18, -0.08 + (i % 3) * 0.05), C('#2fae5a'))),
    ],
    glow: [bx(0.58, 0.012, 0.03, 0, 0.395, 0, new THREE.Color(1.6, 3, 3.4))],
    extra: [[new THREE.BoxGeometry(0.61, 0.28, 0.37).translate(0, 0.22, 0), water], [new THREE.BoxGeometry(0.64, 0.36, 0.4).translate(0, 0.222, 0), glass]],
  }),
  ficus: () => {
    const r = rng(41), body = [cy(0.17, 0.125, 0.24, 0, 0.12, 0, C('#c9552f')), cy(0.185, 0.185, 0.05, 0, 0.24, 0, C('#dd6a3e')), cy(0.15, 0.15, 0.02, 0, 0.26, 0, C('#2a1a10')), cy(0.018, 0.03, 0.34, 0, 0.42, 0, C('#6b4526'), 8)];
    // Листья по шару: каждый — сплющенный эллипсоид, повёрнутый наружу.
    for (let i = 0; i < 64; i++) {
      const a = i * 2.4, u = 1 - (i / 63) * 1.75, s = Math.sqrt(Math.max(0, 1 - u * u)), R = 0.235 + r() * 0.05, g = new THREE.SphereGeometry(0.085, 8, 5).scale(0.55, 0.13, 1).translate(0, 0, 0.05);
      g.rotateX(-u * 0.9 + (r() - 0.5) * 0.7).rotateY(a).translate(Math.sin(a) * s * R * 0.9, 0.62 + u * R * 0.72, Math.cos(a) * s * R * 0.9);
      body.push(tint(g, C('#1e7a3a').lerp(C('#7fd34a'), r() * 0.75)));
    }
    return { w: 0.52, h: 0.8, d: 0.52, mass: 6, body };
  },
  fridge: () => ({
    w: 0.62, h: 1.18, d: 0.56, mass: 30,
    shine: [rb(0.62, 1.14, 0.54, 0.07, 0, 0.6, 0, C('#7fd6c2')), rb(0.6, 0.34, 0.06, 0.03, 0, 0.98, 0.27, C('#93e6d2')), rb(0.6, 0.72, 0.06, 0.03, 0, 0.43, 0.27, C('#93e6d2')), rb(0.03, 0.2, 0.035, 0.012, -0.23, 0.97, 0.32, C('#e8ecf2')), rb(0.03, 0.34, 0.035, 0.012, -0.23, 0.6, 0.32, C('#e8ecf2'))],
    body: [bx(0.09, 0.09, 0.008, 0.12, 0.62, 0.305, C('#ffd23e')), bx(0.07, 0.1, 0.008, 0.02, 0.5, 0.305, C('#ff6b8a')), sp(0.03, 0.17, 0.44, 0.304, C('#ff6b1a'), 1, 1, 0.3), bx(0.5, 0.04, 0.46, 0, 0.02, 0, C('#15161c'))],
    glow: [bx(0.14, 0.022, 0.008, 0.16, 1.06, 0.304, ember)],
  }),
  box: () => ({
    w: 0.52, h: 0.38, d: 0.44, mass: 5,
    body: [rb(0.52, 0.376, 0.44, 0.012, 0, 0.19, 0, C('#b5824c')), bx(0.07, 0.38, 0.446, 0, 0.192, 0, C('#e0bd84')), bx(0.16, 0.11, 0.008, 0.15, 0.24, 0.22, C('#fff4e6')), ...[0, 1, 2, 3, 4].map((i) => bx(0.01 + (i % 2) * 0.008, 0.05, 0.01, 0.095 + i * 0.026, 0.225, 0.221, C('#111')))],
    glow: [bx(0.1, 0.022, 0.01, -0.15, 0.1, 0.221, ember)],
  }),
  tv: () => ({
    w: 0.62, h: 0.52, d: 0.46, mass: 12, glass: true,
    shine: [rb(0.62, 0.48, 0.42, 0.06, 0, 0.27, -0.01, C('#d9481f')), rb(0.44, 0.4, 0.05, 0.05, -0.06, 0.27, 0.19, C('#1a1b22')), cy(0.03, 0.03, 0.05, 0, 0, 0, C('#e8ecf2')).rotateX(Math.PI / 2).translate(0.235, 0.37, 0.2), cy(0.03, 0.03, 0.05, 0, 0, 0, C('#e8ecf2')).rotateX(Math.PI / 2).translate(0.235, 0.28, 0.2)],
    body: [...[-0.2, 0.2].flatMap((x) => [-0.12, 0.12].map((z) => cy(0.016, 0.022, 0.06, x, 0.02, z, C('#1a1b22'), 8))), ...[0.17, 0.14, 0.11].map((y) => bx(0.07, 0.012, 0.01, 0.235, y, 0.2, C('#3a1408')))],
    // Мордочка кота на экране.
    glow: [rb(0.38, 0.32, 0.03, 0.03, -0.06, 0.27, 0.205, new THREE.Color(0.1, 0.75, 0.95)), ...[-1, 1].flatMap((s) => [sp(0.026, -0.06 + s * 0.075, 0.29, 0.222, new THREE.Color(4, 4, 4), 1, 1.35, 0.3), tint(new THREE.ConeGeometry(0.045, 0.07, 3).scale(1, 1, 0.15).translate(-0.06 + s * 0.11, 0.38, 0.222), new THREE.Color(4, 2.2, 0.6))]), sp(0.016, -0.06, 0.235, 0.222, new THREE.Color(4, 1, 2), 1.4, 0.9, 0.3)],
  }),
  washer: () => ({
    w: 0.6, h: 0.66, d: 0.54, mass: 28,
    shine: [rb(0.6, 0.64, 0.52, 0.035, 0, 0.33, 0, C('#e9ecf2')), ring(0.19, 0.035, 0, 0.29, 0.265, C('#9aa2b2'), false), cy(0.035, 0.035, 0.05, 0, 0, 0, C('#2a2d38')).rotateX(Math.PI / 2).translate(0.2, 0.575, 0.26)],
    body: [bx(0.56, 0.11, 0.01, 0, 0.575, 0.258, C('#c6ccd8')), bx(0.15, 0.07, 0.012, -0.18, 0.575, 0.262, C('#2a2d38'))],
    glow: [cy(0.165, 0.165, 0.02, 0, 0, 0, new THREE.Color(0.12, 0.85, 1.3), 32).rotateX(Math.PI / 2).translate(0, 0.29, 0.27), ...[[-0.06, 0.25, 0.05], [0.05, 0.31, 0.045], [0.01, 0.2, 0.04], [0.09, 0.22, 0.03], [-0.08, 0.34, 0.03]].map(([x, y, r], i) => sp(r, x, y, 0.28, [new THREE.Color(2.4, 0.9, 1.6), new THREE.Color(2.6, 2, 0.5), new THREE.Color(2, 2, 2.2)][i % 3], 1, 1, 0.25)), bx(0.06, 0.02, 0.01, 0.06, 0.58, 0.266, ember)],
  }),
  cake: () => {
    const body: THREE.BufferGeometry[] = [cy(0.29, 0.29, 0.02, 0, 0.01, 0, C('#e8ecf2'), 36)], glow: THREE.BufferGeometry[] = [];
    [[0.26, 0.15, 0.09, '#ff9cc2'], [0.19, 0.14, 0.235, '#fff1dc'], [0.12, 0.12, 0.365, '#ff9cc2']].forEach(([r, h, y, c]) => {
      body.push(cy(r as number, r as number, h as number, 0, y as number, 0, C(c as string), 36), ring(r as number, 0.018, 0, (y as number) + (h as number) / 2, 0, C('#fff8ee')));
      for (let i = 0, n = Math.round((r as number) * 46); i < n; i++) body.push(sp(0.018, Math.sin((i / n) * 6.283) * (r as number), (y as number) - (h as number) / 2 + 0.02, Math.cos((i / n) * 6.283) * (r as number), C(i % 2 ? '#d93a5a' : '#ffd23e'), 1, 1, 1, 8));
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283, x = Math.sin(a) * 0.07, z = Math.cos(a) * 0.07;
      body.push(cy(0.008, 0.008, 0.07, x, 0.46, z, C(i % 2 ? '#19c8ff' : '#ffd23e'), 8));
      glow.push(sp(0.013, x, 0.51, z, warm, 0.8, 1.7, 0.8, 8));
    }
    return { w: 0.56, h: 0.5, d: 0.56, mass: 4, body, glow };
  },
  chair: () => ({
    w: 0.78, h: 0.76, d: 0.64, mass: 16,
    body: [rb(0.76, 0.24, 0.6, 0.07, 0, 0.21, 0, C('#6a2fb8')), rb(0.5, 0.13, 0.5, 0.06, 0, 0.36, 0.05, C('#8f4fe0')), rb(0.74, 0.6, 0.18, 0.08, 0, 0.45, -0.22, C('#6a2fb8')), ...[-1, 1].flatMap((s) => [rb(0.16, 0.36, 0.6, 0.07, s * 0.31, 0.34, 0.01, C('#7a3bcc')), cy(0.022, 0.014, 0.1, s * 0.3, 0.05, 0.22, C('#d9a25a'), 8), cy(0.022, 0.014, 0.1, s * 0.3, 0.05, -0.22, C('#d9a25a'), 8)]), rb(0.26, 0.24, 0.09, 0.04, 0.07, 0.53, -0.07, C('#ffaa00'))],
    glow: [bx(0.5, 0.014, 0.01, 0, 0.14, 0.302, pink)],
  }),
  duck: () => ({
    w: 0.56, h: 0.56, d: 0.6, mass: 2,
    shine: [sp(0.27, 0, 0.2, -0.02, C('#ffc81a'), 0.98, 0.74, 1.12, 28), sp(0.17, 0, 0.43, 0.13, C('#ffd23e'), 1, 0.95, 1, 24), tint(new THREE.ConeGeometry(0.1, 0.18, 12).rotateX(-2.2).translate(0, 0.3, -0.3), C('#ffc81a')), ...[-1, 1].map((s) => sp(0.13, s * 0.22, 0.24, -0.04, C('#ffb800'), 0.35, 0.7, 1.15)), sp(0.075, 0, 0.395, 0.29, C('#ff6b1a'), 1.25, 0.42, 1), ...[-1, 1].map((s) => sp(0.026, s * 0.075, 0.475, 0.265, C('#08080a')))],
    glow: [...[-1, 1].map((s) => sp(0.008, s * 0.07, 0.487, 0.288, new THREE.Color(5, 5, 5)))],
  }),
  pot: () => ({
    w: 0.54, h: 0.4, d: 0.46, mass: 7,
    shine: [cy(0.225, 0.2, 0.27, 0, 0.14, 0, C('#1f6fd1'), 36), ring(0.226, 0.012, 0, 0.275, 0, C('#eef2fa')), tint(new THREE.SphereGeometry(0.225, 32, 10, 0, 6.2832, 0, 1.4).scale(1, 0.42, 1).translate(0, 0.262, 0), C('#3f8ff0')), sp(0.03, 0, 0.375, 0, C('#15161c')), ...[-1, 1].map((s) => ring(0.055, 0.014, s * 0.235, 0.2, 0, C('#15161c')))],
    body: [0, 1, 2, 3, 4, 5].flatMap((i) => [sp(0.045, Math.sin(i * 1.05 - 1.3) * 0.216, 0.12, Math.cos(i * 1.05 - 1.3) * 0.213, C('#fff4dc'), 1, 0.62, 0.4)]),
  }),
  donut: () => {
    const r = rng(8), body = [tint(new THREE.TorusGeometry(0.19, 0.105, 16, 40).rotateX(Math.PI / 2).scale(1, 0.95, 1).translate(0, 0.1, 0), C('#d08a3c'))];
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.283, q = 0.19 + (r() - 0.5) * 0.13, lift = Math.sqrt(Math.max(0, 0.105 ** 2 - (q - 0.19) ** 2));
      body.push(tint(new THREE.CapsuleGeometry(0.007, 0.03, 2, 6).rotateZ(1.57).rotateY(r() * 3).translate(Math.sin(a) * q, 0.118 + lift, Math.cos(a) * q), C(['#19c8ff', '#ffd23e', '#fff4e6', '#8dff6a'][i % 4])));
    }
    return { w: 0.58, h: 0.23, d: 0.58, mass: 3, body, shine: [tint(new THREE.TorusGeometry(0.19, 0.109, 16, 40, 6.2832).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.145, 0), C('#ff5fae'))] };
  },
  case: () => ({
    w: 0.68, h: 0.3, d: 0.46, mass: 10,
    body: [rb(0.68, 0.28, 0.44, 0.045, 0, 0.145, 0, C('#8a3b1e')), ...[-0.22, 0.22].map((x) => bx(0.05, 0.29, 0.446, x, 0.145, 0, C('#e2b25c'))), rb(0.2, 0.035, 0.03, 0.012, 0, 0.19, 0.24, C('#2a1206')), sp(0.05, 0.08, 0.1, 0.22, C('#19c8ff'), 1, 1, 0.12), bx(0.1, 0.07, 0.008, -0.08, 0.09, 0.221, C('#ffe9d6'))],
    glow: [...[-0.22, 0.22].map((x) => bx(0.04, 0.03, 0.012, x, 0.15, 0.224, warm))],
  }),
  piano: () => ({
    w: 1.0, h: 0.86, d: 0.46, mass: 40,
    shine: [rb(1.0, 0.82, 0.24, 0.02, 0, 0.43, -0.1, C('#121318')), rb(1.0, 0.07, 0.44, 0.02, 0, 0.4, 0.02, C('#1a1c24')), bx(0.9, 0.03, 0.14, 0, 0.445, 0.15, C('#f6f2ea')), ...[-1, 1].map((s) => rb(0.07, 0.38, 0.12, 0.02, s * 0.45, 0.2, 0.17, C('#121318')))],
    body: [...Array.from({ length: 19 }, (_, i) => i).filter((i) => i % 7 !== 2 && i % 7 !== 6).map((i) => bx(0.024, 0.03, 0.08, -0.42 + i * 0.0468, 0.465, 0.125, C('#0a0a0c'))), ...Array.from({ length: 19 }, (_, i) => bx(0.004, 0.032, 0.14, -0.443 + i * 0.0468, 0.446, 0.151, C('#8d8880')))],
    glow: [bx(0.7, 0.014, 0.01, 0, 0.66, 0.024, pink), bx(0.26, 0.1, 0.006, 0, 0.56, 0.024, new THREE.Color(0.7, 0.65, 0.55))],
  }),
  lamp: () => ({
    w: 0.46, h: 0.74, d: 0.46, mass: 4, glass: true,
    body: [cy(0.15, 0.17, 0.05, 0, 0.025, 0, C('#2a2d38')), cy(0.02, 0.02, 0.4, 0, 0.24, 0, C('#d9a25a'), 10), sp(0.07, 0, 0.17, 0, C('#19a88f'))],
    extra: [[new THREE.CylinderGeometry(0.13, 0.22, 0.28, 32, 1, true).translate(0, 0.58, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.05, 0.42), side: THREE.DoubleSide })]],
    glow: [ring(0.221, 0.008, 0, 0.44, 0, cyan), ring(0.131, 0.008, 0, 0.72, 0, cyan)],
  }),
};

const ready = new Map<GoodId, Parts & { parts: [THREE.BufferGeometry, THREE.Material][] }>();
export function makeGood(id: GoodId): Good {
  let p = ready.get(id);
  if (!p) {
    const q = MAKE[id](), parts: [THREE.BufferGeometry, THREE.Material][] = [];
    if (q.body) parts.push([merge(q.body), matte]);
    if (q.shine) parts.push([merge(q.shine), gloss]);
    if (q.glow) parts.push([merge(q.glow), light]);
    ready.set(id, (p = { ...q, parts: [...parts, ...(q.extra ?? [])] }));
  }
  const obj = new THREE.Group();
  for (const [g, m] of p.parts) {
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    obj.add(o);
  }
  return { id, w: p.w, h: p.h, d: p.d, mass: p.mass, glass: p.glass, obj };
}

/** Порядок погрузки: начало всегда одно, дальше вперемешку и без повторов подряд. wish — вещь из заказа: её привезут пораньше. */
const FIRST: GoodId[] = ['pizza', 'aquarium', 'ficus', 'fridge'], REST: GoodId[] = ['box', 'tv', 'washer', 'cake', 'chair', 'duck', 'pot', 'donut', 'case', 'piano', 'lamp'];
export function loadingList(r: () => number, wish?: GoodId) {
  const out: GoodId[] = [...FIRST];
  if (wish) {
    const bag = REST.filter((g) => g !== wish), some = () => bag.splice(Math.floor(r() * bag.length), 1)[0];
    for (let n = Math.floor(r() * 3); n > 0; n--) out.push(some());
    out.push(wish);
    while (bag.length) out.push(some());
  }
  return (i: number): GoodId => {
    while (out.length <= i) {
      const bag: GoodId[] = [...REST, ...(out.length > 12 ? FIRST : [])];
      while (bag.length) out.push(...bag.splice(Math.floor(r() * bag.length), 1));
    }
    return out[i];
  };
}
