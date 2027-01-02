import * as THREE from 'three';
import { armorMaterial } from '../src/player/materials';
import { faceTexture } from '../src/player/cat';
import { canvas, canvasTexture } from '../src/core/util';
import { HEX, neonMat } from '../src/config';

/**
 * Лапы с жестами и наряды для стикеров. В игре у кота перчатки на руле, пальцев у них почти нет,
 * поэтому жесты лепим отдельно: три пальца, большой, подушечки и манжета от брони.
 */
type P3 = [number, number, number];
const V = (p: P3) => new THREE.Vector3(...p);
const plush = (c: THREE.ColorRepresentation) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, clearcoat: 0.2, envMapIntensity: 0.5 });
const ink = new THREE.MeshBasicMaterial({ color: 0x2a0d04, side: THREE.BackSide });

/** Палец или рукав: труба по кривой с круглыми концами, толщина меняется по длине. */
function limb(points: P3[], radii: number[], seg = 44, ring = 22) {
  const curve = new THREE.CatmullRomCurve3(points.map(V)), fr = curve.computeFrenetFrames(seg), pos: number[] = [], idx: number[] = [], n = new THREE.Vector3();
  const size = (t: number) => {
    const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f));
    return radii[i] + (radii[i + 1] - radii[i]) * (f - i);
  };
  const row = (c: THREE.Vector3, i: number, r: number) => {
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r).add(c);
      pos.push(n.x, n.y, n.z);
    }
  };
  const caps = 9;
  for (let j = 0; j < caps; j++) {
    const a = (j / caps) * Math.PI * 0.5, r = size(0);
    row(curve.getPointAt(0).addScaledVector(fr.tangents[0], -Math.cos(a) * r), 0, Math.max(0.0005, Math.sin(a) * r));
  }
  for (let i = 0; i <= seg; i++) row(curve.getPointAt(i / seg), i, size(i / seg));
  for (let j = caps - 1; j >= 0; j--) {
    const a = (j / caps) * Math.PI * 0.5, r = size(1);
    row(curve.getPointAt(1).addScaledVector(fr.tangents[seg], Math.cos(a) * r), seg, Math.max(0.0005, Math.sin(a) * r));
  }
  const rows = pos.length / 3 / ring;
  for (let i = 0; i < rows - 1; i++) for (let k = 0; k < ring; k++) {
    const a = i * ring + k, b = i * ring + ((k + 1) % ring), c = a + ring, d = b + ring;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const blob = (r: number, s: P3, at: P3, turn: P3 = [0, 0, 0]) => new THREE.SphereGeometry(r, 40, 30).scale(...s).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at);

/** Деталь с тёмным контуром: между пальцами одного цвета видна граница. */
function part(g: THREE.BufferGeometry, m: THREE.Material, line = 0.022) {
  const o = new THREE.Group();
  o.add(new THREE.Mesh(g, m));
  if (line) {
    const h = g.clone(), p = h.getAttribute('position'), n = h.getAttribute('normal');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * line, p.getY(i) + n.getY(i) * line, p.getZ(i) + n.getZ(i) * line);
    o.add(new THREE.Mesh(h, ink));
  }
  return o;
}
export interface Coat { fur: string; bean: string; glow: string }
export const RUDY: Coat = { fur: '#ff8412', bean: '#4a1a10', glow: HEX.ember }, KEFIR: Coat = { fur: '#e9e6ee', bean: '#e8839a', glow: HEX.cyan };
/** Манжета: броня от from к to, у запястья светящееся кольцо. */
function cuff(o: THREE.Group, from: P3, to: P3, c: Coat) {
  const dir = V(to).sub(V(from)), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), len = dir.length();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, k: number) => {
    const x = part(g, m, 0);
    x.quaternion.copy(q);
    x.position.copy(V(from)).addScaledVector(dir, k);
    o.add(x);
  };
  put(new THREE.CylinderGeometry(0.5, 0.42, len, 48, 1), armorMaterial(2, 1, 9, 1), 0.5);
  put(new THREE.TorusGeometry(0.43, 0.085, 18, 56).rotateX(Math.PI / 2), armorMaterial(0.6, 0.6, 5, 2), 0);
  put(new THREE.TorusGeometry(0.475, 0.022, 10, 64).rotateX(Math.PI / 2), neonMat(c.glow, 3), 0.16);
  put(new THREE.TorusGeometry(0.5, 0.06, 16, 56).rotateX(Math.PI / 2), armorMaterial(0.6, 0.6, 5, 2), 1);
}

/** 👌 Ладонь к зрителю, большой и указательный сошлись в кольцо. */
export function okPaw(c = RUDY) {
  const o = new THREE.Group(), fur = plush(c.fur), bean = plush(c.bean);
  o.add(part(blob(0.5, [0.98, 1, 0.6], [0.08, 0, 0]), fur));
  o.add(part(limb([[0.44, 0.16, -0.06], [0.68, 0.5, -0.04], [0.86, 0.84, 0.06]], [0.19, 0.18, 0.165]), fur));
  o.add(part(limb([[0.25, 0.3, -0.06], [0.4, 0.78, -0.05], [0.47, 1.2, 0.06]], [0.2, 0.19, 0.175]), fur));
  o.add(part(limb([[0.02, 0.34, -0.05], [0.04, 0.86, -0.06], [0.02, 1.28, 0.05]], [0.2, 0.19, 0.175]), fur));
  // Указательный впереди среднего: кольцо читается и в размере смайлика.
  o.add(part(limb([[-0.22, 0.3, 0.06], [-0.44, 0.72, 0.12], [-0.8, 0.84, 0.2], [-1.0, 0.56, 0.27]], [0.2, 0.185, 0.175, 0.165]), fur));
  o.add(part(limb([[-0.22, -0.16, 0.16], [-0.6, -0.14, 0.24], [-0.9, 0.08, 0.3], [-0.99, 0.34, 0.3]], [0.23, 0.2, 0.18, 0.17]), fur));
  o.add(part(blob(0.25, [1.12, 0.86, 0.34], [0.14, -0.06, 0.27]), bean, 0));
  for (const [x, y, z] of [[0.87, 0.86, 0.19], [0.475, 1.2, 0.2], [0.02, 1.28, 0.19]] as P3[]) o.add(part(blob(0.1, [1, 1.15, 0.5], [x, y, z]), bean, 0));
  cuff(o, [0.16, -0.5, -0.06], [0.34, -1.25, -0.16], c);
  return o;
}
/** 👍 Кулак пальцами к зрителю, большой вверх. */
export function thumbPaw(c = RUDY) {
  const o = new THREE.Group(), fur = plush(c.fur);
  o.add(part(blob(0.5, [1.05, 1, 0.72], [0.06, 0, -0.06]), fur));
  for (const [y, k] of [[-0.34, 0.9], [-0.03, 1], [0.28, 1]] as const) o.add(part(limb([[0.42 * k, y, 0.16], [0.16, y + 0.01, 0.42], [-0.22 * k, y, 0.38], [-0.4 * k, y, 0.14]], [0.18, 0.185, 0.18, 0.165]), fur));
  o.add(part(limb([[0.16, 0.3, 0.1], [-0.06, 0.62, 0.16], [-0.14, 1.0, 0.12], [-0.06, 1.34, 0.02]], [0.24, 0.215, 0.2, 0.18]), fur));
  o.add(part(blob(0.1, [1, 1.2, 0.5], [-0.09, 1.26, 0.2], [0.1, 0, 0]), plush(c.bean), 0));
  cuff(o, [0.3, -0.5, -0.12], [0.68, -1.06, -0.26], c);
  return o;
}
/** 🤝 Слева лапа Руди, справа белая. Большие пальцы сверху, остальные обхватили чужую ладонь. */
export function shakePaws(a = RUDY, b = KEFIR) {
  const o = new THREE.Group(), A = plush(a.fur), B = plush(b.fur);
  o.add(part(blob(0.5, [1.12, 0.84, 0.6], [0.44, 0.02, -0.16], [0, 0, 0.16]), B));
  o.add(part(blob(0.5, [1.12, 0.84, 0.6], [-0.44, 0.02, 0.06], [0, 0, -0.16]), A));
  // Пальцы белой лапы выходят снизу из-под рыжей.
  for (const [x, y] of [[-0.62, -0.4], [-0.34, -0.5], [-0.06, -0.54]] as const) o.add(part(limb([[x + 0.34, y + 0.2, -0.16], [x + 0.12, y + 0.02, 0.0], [x, y + 0.06, 0.24]], [0.17, 0.165, 0.15]), B));
  for (const [y, l] of [[-0.3, 0.46], [-0.02, 0.62], [0.25, 0.6]] as const) o.add(part(limb([[-0.34, y * 0.8 + 0.02, 0.26], [0.1, y + 0.02, 0.36], [l, y - 0.06, 0.3]], [0.2, 0.185, 0.165]), A));
  o.add(part(limb([[0.4, 0.3, 0.02], [0.12, 0.56, 0.16], [-0.24, 0.56, 0.22]], [0.21, 0.19, 0.17]), B));
  o.add(part(limb([[-0.46, 0.3, 0.06], [-0.26, 0.66, 0.02], [0.08, 0.78, -0.02]], [0.21, 0.19, 0.17]), A));
  cuff(o, [-0.94, -0.1, 0.02], [-1.42, -0.3, -0.04], a);
  cuff(o, [0.94, -0.1, -0.18], [1.42, -0.3, -0.24], b);
  return o;
}

// ---------- лица и наряды ----------
/** Лицо поверх той же шерсти. Координаты как в игре: от -1 до 1. */
function face(draw: (g: CanvasRenderingContext2D, X: (v: number) => number, Y: (v: number) => number, K: number) => void) {
  const base = faceTexture('back').image as HTMLCanvasElement, S = base.width, [c, g] = canvas(S, S), K = S / 2;
  g.drawImage(base, 0, 0);
  g.lineCap = g.lineJoin = 'round';
  draw(g, (v) => ((v + 1) / 2) * S, (v) => ((1 - v) / 2) * S, K);
  return canvasTexture(c);
}
const BLACK = '#0c0b0d';
/** Пасть нараспашку: зубы, язык. */
function grin(g: CanvasRenderingContext2D, X: (v: number) => number, Y: (v: number) => number, K: number, top: number, w: number, low: number) {
  const shape = () => (g.beginPath(), g.moveTo(X(-w), Y(top)), g.quadraticCurveTo(X(0), Y(top - 0.1), X(w), Y(top)), g.bezierCurveTo(X(w * 0.96), Y(low + 0.06), X(w * 0.45), Y(low), X(0), Y(low)), g.bezierCurveTo(X(-w * 0.45), Y(low), X(-w * 0.96), Y(low + 0.06), X(-w), Y(top)), g.closePath());
  g.save();
  shape();
  g.fillStyle = '#3a0712';
  g.fill();
  g.clip();
  g.fillStyle = '#ff6a5a';
  g.beginPath();
  g.ellipse(X(0), Y(low + 0.03), w * 0.66 * K, 0.17 * K, 0, 0, 7);
  g.fill();
  g.fillStyle = '#fff';
  for (const s of [-1, 1]) g.beginPath(), g.moveTo(X(s * w * 0.78), Y(top)), g.lineTo(X(s * w * 0.4), Y(top)), g.lineTo(X(s * w * 0.56), Y(top - 0.19)), g.fill();
  g.restore();
  g.strokeStyle = BLACK;
  g.lineWidth = 0.05 * K;
  shape();
  g.stroke();
}
const cheeks = (g: CanvasRenderingContext2D, X: (v: number) => number, Y: (v: number) => number, K: number, c: string) => {
  g.fillStyle = c;
  for (const s of [-1, 1]) g.beginPath(), g.ellipse(X(s * 0.72), Y(-0.4), 0.16 * K, 0.19 * K, 0, 0, 7), g.fill();
};
export const laughFace = () => face((g, X, Y, K) => {
  cheeks(g, X, Y, K, 'rgba(226,40,16,.8)');
  g.strokeStyle = BLACK;
  g.lineWidth = 0.085 * K;
  g.beginPath(), g.moveTo(X(0.27), Y(-0.08)), g.quadraticCurveTo(X(0.47), Y(0.26), X(0.67), Y(-0.08)), g.stroke();
  grin(g, X, Y, K, -0.43, 0.42, -0.95);
});
export const clownFace = () => face((g, X, Y, K) => {
  // Белила вокруг рта и глаза, румянец кругами.
  g.fillStyle = '#fff6ec';
  g.beginPath(), g.ellipse(X(0), Y(-0.66), 0.53 * K, 0.3 * K, 0, 0, 7), g.fill();
  g.beginPath(), g.ellipse(X(0.47), Y(0.02), 0.25 * K, 0.33 * K, 0, 0, 7), g.fill();
  g.fillStyle = '#ff2f5e';
  for (const s of [-1, 1]) g.beginPath(), g.arc(X(s * 0.75), Y(-0.34), 0.13 * K, 0, 7), g.fill();
  g.fillStyle = '#00b8d9';
  for (const s of [-1, 1]) g.beginPath(), g.moveTo(X(0.47), Y(0.02 + s * 0.4)), g.lineTo(X(0.4), Y(0.02 + s * 0.16)), g.lineTo(X(0.54), Y(0.02 + s * 0.16)), g.fill();
  g.fillStyle = BLACK;
  g.beginPath(), g.ellipse(X(0.47), Y(0), 0.125 * K, 0.145 * K, 0, 0, 7), g.fill();
  g.fillStyle = '#fff';
  g.beginPath(), g.arc(X(0.515), Y(0.055), 0.04 * K, 0, 7), g.fill();
  g.strokeStyle = '#ff2f5e';
  g.lineWidth = 0.1 * K;
  g.beginPath(), g.moveTo(X(-0.4), Y(-0.52)), g.quadraticCurveTo(X(0), Y(-1.0), X(0.4), Y(-0.52)), g.stroke();
  g.strokeStyle = BLACK;
  g.lineWidth = 0.035 * K;
  g.beginPath(), g.moveTo(X(-0.36), Y(-0.55)), g.quadraticCurveTo(X(0), Y(-0.93), X(0.36), Y(-0.55)), g.stroke();
});

/** Кибер-глаз жмурится от смеха: на линзе горит дужка. */
export function eyeSmile() {
  const o = new THREE.Group(), lid = new THREE.Mesh(new THREE.CircleGeometry(0.08, 40), new THREE.MeshStandardMaterial({ color: 0x0b0c0f, metalness: 0.5, roughness: 0.4 }));
  lid.position.z = 0.028;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0115, 12, 40, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.5, 0.3) }));
  arc.position.set(0, -0.022, 0.036);
  o.add(lid, arc);
  o.position.set(-0.163, 0.002, 0.238);
  o.rotation.y = -0.34;
  return o;
}
export function tears() {
  const o = new THREE.Group(), water = new THREE.MeshPhysicalMaterial({ color: 0x35a8ff, roughness: 0.08, clearcoat: 1, emissive: 0x0a66d8, emissiveIntensity: 0.55 });
  const drop = (k: number) => new THREE.LatheGeometry([[0, -1], [0.5, -0.88], [0.86, -0.5], [0.95, -0.1], [0.78, 0.32], [0.46, 0.85], [0.18, 1.4], [0, 1.7]].map(([x, y]) => new THREE.Vector2(x * k, y * k)), 40);
  for (const [x, y, z, k, a] of [[0.3, -0.12, 0.2, 0.066, 0.5], [0.43, -0.02, 0.1, 0.038, 1.05], [-0.3, -0.16, 0.2, 0.066, -0.5], [-0.44, -0.06, 0.1, 0.038, -1.05]] as const) {
    const d = part(drop(k), water, 0.006);
    d.position.set(x, y, z);
    d.rotation.z = a;
    o.add(d);
  }
  return o;
}
export function clownKit() {
  const o = new THREE.Group(), nose = new THREE.Mesh(new THREE.SphereGeometry(0.062, 40, 30), new THREE.MeshPhysicalMaterial({ color: 0xff1638, roughness: 0.12, clearcoat: 1, emissive: 0x8a0010, emissiveIntensity: 0.5 }));
  nose.position.set(0, -0.085, 0.315);
  o.add(nose);
  // Кудри по бокам: уши остаются сверху, иначе это уже не кот.
  const paint = [plush('#ff2fd0'), plush('#12c8ee'), plush('#ffd21f')];
  for (const s of [-1, 1])
    for (const [i, [x, y, z, r]] of ([[0.3, 0.15, -0.02, 0.085], [0.375, 0.07, -0.02, 0.095], [0.39, -0.045, -0.03, 0.095], [0.345, -0.15, -0.03, 0.085], [0.445, 0.0, -0.08, 0.075], [0.42, 0.14, -0.08, 0.075], [0.425, -0.13, -0.08, 0.07]] as const).entries())
      o.add(at(part(new THREE.SphereGeometry(r, 28, 20), paint[i % 3], 0.007), s * x, y, z));
  const hat = new THREE.Group(), [c, g] = canvas(256, 256);
  g.fillStyle = '#12c8ee';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffd21f';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) g.beginPath(), g.arc(x * 43 + (y % 2) * 21, 30 + y * 62, 13, 0, 7), g.fill();
  hat.add(part(new THREE.CylinderGeometry(0.006, 0.1, 0.24, 48, 1), new THREE.MeshPhysicalMaterial({ map: canvasTexture(c), roughness: 0.5, clearcoat: 0.3 }), 0.006));
  hat.add(at(part(new THREE.SphereGeometry(0.04, 24, 18), paint[0], 0.006), 0, 0.13, 0), at(part(new THREE.TorusGeometry(0.1, 0.02, 14, 48).rotateX(Math.PI / 2), paint[0], 0.005), 0, -0.118, 0));
  hat.position.set(0.02, 0.37, 0.02);
  hat.rotation.set(-0.05, 0, -0.12);
  o.add(hat);
  return o;
}
function at<T extends THREE.Object3D>(m: T, x: number, y: number, z: number) {
  m.position.set(x, y, z);
  return m;
}
