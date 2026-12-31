import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Section { z: number; y: number; w: number; h: number; n?: number; a?: number }

/**
 * Обтекаемая форма по сечениям-суперэллипсам вдоль плоскости YZ.
 * w и h — полуразмеры, n — «квадратность», a — наклон сечения в градусах.
 */
export function loft(sections: Section[], seg = 28, smoothSteps = 4) {
  const S = resample(sections, smoothSteps);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  let run = 0;
  S.forEach((s, i) => {
    if (i) run += Math.hypot(s.z - S[i - 1].z, s.y - S[i - 1].y);
    const a = ((s.a ?? 0) * Math.PI) / 180, e = 2 / (s.n ?? 2.6);
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * Math.PI * 2;
      const u = pw(Math.sin(t), e) * s.h;
      pos.push(pw(Math.cos(t), e) * s.w, s.y + u * Math.cos(a), s.z + u * Math.sin(a));
      uv.push(k / seg, run);
    }
  });
  const row = seg + 1;
  for (let i = 0; i < S.length - 1; i++)
    for (let k = 0; k < seg; k++) {
      const a = i * row + k, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  for (const i of [0, S.length - 1]) {
    const c = pos.length / 3;
    pos.push(0, S[i].y, S[i].z);
    uv.push(0.5, i ? run : 0);
    for (let k = 0; k < seg; k++) {
      const a = i * row + k;
      if (i) idx.push(a, a + 1, c);
      else idx.push(a + 1, a, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Сечения могут идти в обе стороны: проверяем, что нормали смотрят наружу.
  g.computeVertexNormals();
  const n = g.getAttribute('normal'), p = g.getAttribute('position');
  let out = 0;
  S.forEach((s, i) => {
    for (let k = 0; k < seg; k++) {
      const j = i * row + k;
      out += p.getX(j) * n.getX(j) + (p.getY(j) - s.y) * n.getY(j) + (p.getZ(j) - s.z) * n.getZ(j);
    }
  });
  if (out < 0) {
    const ix = g.getIndex()!;
    for (let i = 0; i < ix.count; i += 3) {
      const t = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, t);
    }
    g.computeVertexNormals();
  }
  // Сглаживаем шов первой и последней вершины кольца.
  const nn = g.getAttribute('normal');
  S.forEach((_, i) => {
    const a = i * row, b = a + seg;
    const v = new THREE.Vector3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize();
    nn.setXYZ(a, v.x, v.y, v.z);
    nn.setXYZ(b, v.x, v.y, v.z);
  });
  return g;
}

function resample(s: Section[], steps: number): Required<Section>[] {
  const f = s.map((q) => ({ n: 2.6, a: 0, ...q }));
  if (steps <= 1) return f;
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const out: Required<Section>[] = [];
  for (let i = 0; i < f.length - 1; i++) {
    const p = [f[Math.max(0, i - 1)], f[i], f[i + 1], f[Math.min(f.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const g = (key: keyof Section) => cr(p[0][key]!, p[1][key]!, p[2][key]!, p[3][key]!, t);
      out.push({ z: g('z'), y: g('y'), w: Math.max(0.002, g('w')), h: Math.max(0.002, g('h')), n: g('n'), a: g('a') });
    }
  }
  out.push(f[f.length - 1]);
  return out;
}

/** Профиль сбоку (z, y), выдавленный по ширине и отцентрованный по x. */
export function extrudeSide(pts: [number, number][], width: number, bevel = 0.06) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

/** Красит геометрию вершинным цветом и приводит к общему виду для склейки. */
export function tint(g: THREE.BufferGeometry, c: THREE.Color) {
  const q = g.index ? g.toNonIndexed() : g;
  const n = q.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k);
  return q;
}
export const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list, false)!;
export const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Склеивает неподвижные части модели по материалам: вместо сотен вызовов отрисовки — десяток. */
export function bake(root: THREE.Object3D, keep: THREE.Object3D[] = []) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), by = new Map<THREE.Material, THREE.BufferGeometry[]>(), gone: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (keep.includes(c)) continue;
      if (c instanceof THREE.Mesh && !Array.isArray(c.material)) {
        const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        g.morphAttributes = {};
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        if (!by.has(c.material)) by.set(c.material, []);
        by.get(c.material)!.push(g);
        gone.push(c);
      }
      walk(c);
    }
  };
  walk(root);
  for (const m of gone) m.visible = false;
  for (const m of gone) if (!keep.some((k) => isUnder(k, m))) m.removeFromParent();
  by.forEach((list, mat) => {
    const m = new THREE.Mesh(merge(list), mat);
    m.frustumCulled = false;
    root.add(m);
  });
}
const isUnder = (o: THREE.Object3D, p: THREE.Object3D): boolean => !!o.parent && (o.parent === p || isUnder(o.parent, p));
