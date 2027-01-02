import * as THREE from 'three';
import { neonMat } from '../config';
import { loft, merge } from '../core/geo';
import { clamp } from '../core/util';
import type { Dict } from '../i18n';

/** Имя и талант — в T.cats. */
export interface Def { id: keyof Dict['cats']; x: number; z: number; y?: number; a: string; b: string; eye: string }
export const LIST: Def[] = [
  { id: 'paczek', x: 13, z: 96, a: '#d98a3a', b: '#8a4a1c', eye: '#8dff1f' },
  { id: 'kluska', x: 21, z: -24, a: '#e9e4dc', b: '#b9a894', eye: '#00e5ff' },
  { id: 'zurek', x: -97, z: -52, a: '#8b8f98', b: '#4a4e57', eye: '#ffd23e' },
  { id: 'pixel', x: 126, z: 97, a: '#15161c', b: '#15161c', eye: '#ff3fe9' },
  { id: 'ogorek', x: -222, z: 112, a: '#6f6a4c', b: '#37351f', eye: '#8dff1f' },
  { id: 'kefir', x: 181, z: -210, a: '#f2f2f5', b: '#f2f2f5', eye: '#38a8ff' },
  { id: 'sezam', x: -152, z: 222, y: 6.2, a: '#c9a26a', b: '#7a5628', eye: '#00e5ff' },
  { id: 'szprotka', x: 58, z: 347, a: '#5c6675', b: '#c9d2de', eye: '#19ffb2' },
  { id: 'mruczek', x: 152, z: -134, y: 6.2, a: '#3a2a22', b: '#1c130f', eye: '#ffb02e' },
  { id: 'bigos', x: -265, z: -181, a: '#a5552a', b: '#f0dcc4', eye: '#ffd23e' },
  { id: 'neon', x: 282, z: 57, a: '#1b1030', b: '#5a2a9c', eye: '#ff3fe9' },
  { id: 'krolowa', x: -44, z: 14, a: '#d9d2c8', b: '#4d3a2e', eye: '#38a8ff' },
];

const fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.85, sheen: 1, sheenRoughness: 0.45, sheenColor: 0xffe2c8 });
/** Красим по вершинам: полосы, светлая грудка, носочки. */
function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => THREE.Color) {
  const q = g.index ? g.toNonIndexed() : g, p = q.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k);
  return q;
}
/** Сидящий кот: тело, голова и хвост отдельно, чтобы жили. */
export function strayModel(d: Pick<Def, 'a' | 'b' | 'eye'>) {
  const A = new THREE.Color(d.a), B = new THREE.Color(d.b), L = A.clone().lerp(new THREE.Color('#fff4e6'), 0.55), pink = new THREE.Color('#e8839a'), M = new THREE.Color();
  const obj = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, n = 26) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75)).scale(sx, sy, sz).translate(x, y, z);
  const band = (v: number, w: number) => clamp((Math.sin(v) - w) * 5);
  const coat = (x: number, y: number, z: number) => M.copy(A).lerp(B, band(y * 62 + Math.abs(x) * 16 - z * 26, 0.25) * clamp(0.75 - z * 9)).lerp(L, clamp((z - 0.02) * 22) * clamp(1.5 - Math.abs(x) * 22) * clamp((y - 0.08) * 14));
  const sock = (x: number, y: number, z: number) => coat(x, y, z).lerp(L, clamp((0.075 - y) * 40));
  const body = merge([
    paint(loft([{ z: -0.105, y: 0.02, w: 0.095, h: 0.1, a: 90 }, { z: -0.1, y: 0.07, w: 0.128, h: 0.135, a: 90 }, { z: -0.075, y: 0.17, w: 0.108, h: 0.112, a: 80 }, { z: -0.03, y: 0.27, w: 0.08, h: 0.085, a: 70 }, { z: 0.0, y: 0.36, w: 0.06, h: 0.062, a: 72 }], 30, 8), coat),
    ...[-1, 1].flatMap((s) => [
      paint(ball(0.074, s * 0.082, 0.078, -0.03, 0.72, 1, 1.32), coat),
      paint(ball(0.032, s * 0.088, 0.02, 0.085, 0.95, 0.68, 1.7), sock),
      paint(new THREE.CapsuleGeometry(0.024, 0.2, 6, 14).rotateX(-0.1).translate(s * 0.04, 0.13, 0.068), sock),
      paint(ball(0.029, s * 0.04, 0.02, 0.094, 1, 0.7, 1.35), sock),
    ]),
    paint(ball(0.066, 0, 0.27, 0.018, 1, 1.35, 0.8), coat),
  ]);
  const face = (x: number, y: number, z: number) => {
    const top = clamp((y - 0.015) * 24);
    M.copy(A).lerp(B, Math.max(band(Math.abs(x) * 128 + 1.9, 0.35) * top, band(y * 105 + 0.6, 0.45) * clamp((Math.abs(x) - 0.062) * 40) * clamp(1 - z * 9)));
    return M.lerp(L, clamp((z - 0.062) * 30) * clamp((0.012 - y) * 55));
  };
  const ear = (s: number, k: number, c: THREE.Color | null) => paint(new THREE.ConeGeometry(0.047 * k, 0.098 * k, 18, 3).scale(1, 1, 0.42).rotateZ(-s * 0.3).rotateY(s * 0.25).translate(s * 0.064, 0.112 - (1 - k) * 0.03, 0.004 + (1 - k) * 0.034), c ? () => c : (_x, y) => M.copy(A).lerp(B, clamp((y - 0.11) * 14)));
  const skull = merge([
    paint(ball(0.102, 0, 0, 0, 1.13, 0.9, 0.94, 44), face),
    ...[-1, 1].flatMap((s) => [ear(s, 1, null), ear(s, 0.66, pink), paint(ball(0.031, s * 0.021, -0.034, 0.083, 1.05, 0.8, 0.72, 16), () => L), paint(ball(0.04, s * 0.076, -0.032, 0.03, 0.9, 0.85, 1.05, 16), face)]),
    paint(ball(0.0125, 0, -0.012, 0.1, 1.3, 0.75, 0.8, 12), () => pink),
  ]);
  const wire = new THREE.MeshBasicMaterial({ color: 0xcfc8c0 });
  head.add(new THREE.Mesh(skull, fur), new THREE.Mesh(merge([-1, 1].flatMap((s) => [-1, 0, 1].map((k) => new THREE.CylinderGeometry(0.0008, 0.0014, 0.11, 4).rotateZ(Math.PI / 2 + s * k * 0.16).rotateY(-s * 0.35).translate(s * 0.092, -0.03 + k * 0.009, 0.075)))), wire));
  const eye = neonMat(d.eye, 1.25), black = new THREE.MeshBasicMaterial({ color: 0x050507 }), glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.add(new THREE.Mesh(ball(0.0235, 0, 0, -0.004, 1, 0.98, 0.4, 20), black), new THREE.Mesh(ball(0.0205, 0, 0, 0, 1, 0.98, 0.42, 20), eye), new THREE.Mesh(ball(0.0165, 0, 0, 0.0046, 0.4, 1, 0.3, 14), black), new THREE.Mesh(ball(0.0042, 0.006, 0.009, 0.0085, 1, 1, 0.5, 8), glint));
    e.position.set(s * 0.045, 0.014, 0.08);
    e.rotation.set(-0.12, s * 0.5, s * 0.16);
    head.add(e);
  }
  head.position.set(0, 0.435, 0.03);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.1, 0.0, -0.05], [0.19, 0.005, 0.02], [0.2, 0.012, 0.14], [0.13, 0.03, 0.23]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const rings = (x: number, _y: number, z: number) => M.copy(A).lerp(B, Math.max(band((x + z) * 88, 0.1), clamp((z - 0.17) * 30)));
  tail.add(new THREE.Mesh(merge([paint(new THREE.TubeGeometry(curve, 40, 0.023, 10), rings), paint(ball(0.0235, 0.13, 0.03, 0.23, 1, 1, 1, 12), rings)]), fur));
  tail.position.set(0, 0.03, -0.17);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.007, 8, 30).rotateX(1.3).translate(0, 0.352, 0.006), neonMat(d.eye, 1.7));
  obj.add(new THREE.Mesh(body, fur), head, tail, collar);
  return { obj, head, tail };
}
