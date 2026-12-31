import * as THREE from 'three';
import { canvas, canvasTexture, rng } from '../core/util';

/** Броня как на концепте: неровные плиты, тёмные швы, короткие оранжевые огоньки. */
export function armorMaterial(repeatU = 1, repeatV = 1, lights = 9, seed = 1) {
  const id = [repeatU, repeatV, lights, seed].join();
  if (!cache.has(id)) cache.set(id, drawArmor(repeatU, repeatV, lights, seed));
  return cache.get(id)!;
}
const cache = new Map<string, THREE.MeshStandardMaterial>();
function drawArmor(repeatU: number, repeatV: number, lights: number, seed: number) {
  const S = 512, r = rng(seed * 97);
  const [cm, m] = canvas(S, S), [cb, b] = canvas(S, S), [ce, e] = canvas(S, S);
  m.fillStyle = '#050506';
  m.fillRect(0, 0, S, S);
  b.fillStyle = '#000';
  b.fillRect(0, 0, S, S);
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  const N = 6, c = S / N;
  // Узлы решётки сдвинуты, края совпадают — текстура бесшовная.
  const jit = Array.from({ length: N * N }, () => [(r() - 0.5) * c * 0.55, (r() - 0.5) * c * 0.55]);
  const pt = (i: number, j: number) => {
    const q = jit[((j + N) % N) * N + ((i + N) % N)];
    return [i * c + q[0], j * c + q[1]];
  };
  for (let j = -1; j <= N; j++)
    for (let i = -1; i <= N; i++) {
      const P = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
      const mx = P.reduce((s, p) => s + p[0], 0) / 4, my = P.reduce((s, p) => s + p[1], 0) / 4;
      const v = 26 + ((((i + N) % N) * 7 + ((j + N) % N) * 13) % 5) * 5;
      for (const [g, k, fill] of [[m, 0.93, `rgb(${v},${v},${v + 2})`], [b, 0.95, '#777'], [b, 0.86, '#ccc']] as const) {
        g.fillStyle = fill;
        g.beginPath();
        P.forEach((p, q) => g[q ? 'lineTo' : 'moveTo'](mx + (p[0] - mx) * k, my + (p[1] - my) * k));
        g.fill();
      }
    }
  m.globalAlpha = 0.12;
  for (let i = 0; i < 260; i++) {
    m.fillStyle = r() < 0.5 ? '#8a7a68' : '#000';
    m.fillRect(r() * S, r() * S, 1 + r() * 14, 1);
  }
  e.shadowColor = '#ff6b1a';
  e.shadowBlur = 16;
  for (let i = 0; i < lights; i++) {
    const x = 40 + r() * (S - 90), y = 40 + r() * (S - 90), w = 22 + r() * 26;
    e.fillStyle = '#ffa64d';
    if (r() < 0.7) e.fillRect(x, y, w, 8);
    else e.fillRect(x, y, 8, w);
  }
  const wrap = (t: THREE.Texture) => (t.repeat.set(repeatU, repeatV), t);
  return new THREE.MeshStandardMaterial({
    map: wrap(canvasTexture(cm)), bumpMap: wrap(canvasTexture(cb, false)), bumpScale: 2.2,
    emissiveMap: wrap(canvasTexture(ce)), emissive: new THREE.Color(1, 0.5, 0.15), emissiveIntensity: 5,
    metalness: 0.72, roughness: 0.4,
  });
}

/** Студия из неоновых панелей: даёт блики на краске и броне. */
export function neonEnvironment(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0.012, 0.014, 0.03);
  const panel = (c: [number, number, number], w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel([5, 0.25, 3], 3, 9, -9, 3, -2);
  panel([0.2, 3.6, 5.4], 3, 9, 9, 3, -1);
  panel([6, 2.1, 0.35], 8, 1.4, 0, 6, 8);
  panel([1.5, 1.7, 2.4], 5, 1.2, 0, 9, 0);
  panel([4, 1.3, 0.25], 2, 5, -6, 1, 8);
  panel([0.25, 2.2, 3.4], 2, 5, 6, 2, 8);
  panel([3, 0.3, 2.4], 9, 1, 2, 5, -9);
  panel([0.4, 0.42, 0.55], 14, 14, 0, -9, 0);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    panel(i % 3 ? [2.4, 1.2, 0.5] : [0.5, 1.8, 2.6], 0.5, 1.6, Math.sin(a) * 11, 0.6 + (i % 4), Math.cos(a) * 11);
  }
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
}
