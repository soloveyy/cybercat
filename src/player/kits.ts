import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HEX, neonMat } from '../config';
import { loft } from '../core/geo';

type Mats = Record<'paint' | 'panel' | 'trim' | 'dark' | 'chrome' | 'seam' | 'light', THREE.Material>;
type P3 = [number, number, number];
/** Ось руля: части на руле заданы в координатах скутера. */
const PIVOT: P3 = [0, 0.72, 0.5];

function tools(root: THREE.Object3D, off: P3 = [0, 0, 0]) {
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x - off[0], y - off[1], z - off[2]);
    root.add(o);
    return o;
  };
  const tube = (pts: P3[], r: number, m: THREE.Material) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 28, r, 8), m);
  /** Плоская деталь с фаской: контур в плоскости борта [z, y], толщина по x. */
  const plate = (pts: [number, number][], t: number, m: THREE.Material, x = 0, bevel = 0.006) => {
    // Контур рисуем в (-z, y): после поворота на 90° он встаёт вдоль борта.
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
    return add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -t / 2).rotateY(Math.PI / 2), m, x);
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.008) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);
  return { add, tube, plate, box };
}
const both = (f: (s: number) => void) => (f(-1), f(1));

/** Диск колеса вокруг оси x: снаружи обод радиусом 0.165. */
export function buildRim(root: THREE.Object3D, id: string, m: Mats) {
  const { add } = tools(root);
  const spin = (o: THREE.Mesh, a: number) => ((o.rotation.x = a), o);
  if (id === 'rims:turbine') {
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2, g = new THREE.BoxGeometry(0.07, 0.125, 0.016, 1, 5, 1), p = g.attributes.position;
      // Лопатка загибается назад к ободу.
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.0625; p.setZ(i, p.getZ(i) + (y / 0.125) ** 2 * 0.062); }
      g.computeVertexNormals();
      spin(add(g.translate(0, 0.105, 0), k % 2 ? m.chrome : m.trim), a);
    }
    both((s) => add(new THREE.TorusGeometry(0.066, 0.006, 8, 32).rotateY(Math.PI / 2), m.light, s * 0.062));
  } else if (id === 'rims:disc' || id === 'rims:paw') {
    both((s) => {
      add(new THREE.CylinderGeometry(0.163, 0.163, 0.012, 48).rotateZ(Math.PI / 2), id === 'rims:disc' ? m.paint : m.dark, s * 0.05);
      if (id === 'rims:disc') {
        for (let k = 0; k < 3; k++) spin(add(new THREE.TorusGeometry(0.118, 0.007, 6, 20, 1.45).rotateY(Math.PI / 2), m.light, s * 0.058), (k / 3) * Math.PI * 2);
        for (let k = 0; k < 9; k++) spin(add(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 8).rotateZ(Math.PI / 2).translate(0, 0.146, 0), m.chrome, s * 0.058), (k / 9) * Math.PI * 2);
      } else
        for (let k = 0; k < 3; k++) {
          // Лапа: подушечка у ступицы, пальцы к ободу.
          const paw = (y: number, z: number, ry: number, rz: number) => spin(add(new THREE.SphereGeometry(1, 14, 8).scale(0.006, ry, rz).translate(0, y, z), m.light, s * 0.057), (k / 3) * Math.PI * 2);
          paw(0.088, 0, 0.02, 0.027);
          for (const [y, z] of [[0.112, -0.038], [0.13, -0.014], [0.13, 0.014], [0.112, 0.038]]) paw(y, z, 0.012, 0.009);
        }
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24).rotateZ(Math.PI / 2), m.chrome, s * 0.056);
    });
  } else
    for (let k = 0; k < 5; k++) spin(add(new THREE.BoxGeometry(0.05, 0.13, 0.036).translate(0, 0.095, 0), m.chrome), (k / 5) * Math.PI * 2);
}

export function buildKit(id: string, frame: THREE.Object3D, bars: THREE.Object3D, m: Mats) {
  const F = tools(frame), B = tools(bars, PIVOT);
  if (id === 'kit:cage') {
    // Дуги вокруг обтекателя, решётка на глазах, защита рук и рамка вокруг кофра.
    both((s) => {
      F.tube([[s * 0.17, 0.25, 0.4], [s * 0.36, 0.3, 0.43], [s * 0.4, 0.47, 0.5], [s * 0.36, 0.64, 0.56], [s * 0.2, 0.66, 0.62]], 0.0145, m.chrome);
      F.tube([[s * 0.17, 0.25, 0.4], [s * 0.31, 0.24, 0.12], [s * 0.33, 0.28, -0.12], [s * 0.2, 0.33, -0.36]], 0.0135, m.chrome);
      F.tube([[s * 0.36, 0.3, 0.43], [s * 0.36, 0.42, 0.3], [s * 0.25, 0.5, 0.34]], 0.011, m.dark);
      F.box(0.03, 0.16, 0.05, m.trim, s * 0.402, 0.47, 0.5, 0.012);
      F.tube([[s * 0.17, 0.79, -0.5], [s * 0.3, 0.84, -0.6], [s * 0.305, 0.86, -0.96], [s * 0.2, 0.83, -1.06]], 0.011, m.chrome);
      F.tube([[s * 0.305, 0.86, -0.96], [s * 0.3, 1.06, -1.03], [s * 0.285, 1.24, -1.02]], 0.01, m.chrome);
      for (let k = 0; k < 3; k++) F.tube([[s * (0.045 + k * 0.062), 0.755 - k * 0.006, 0.86 - k * 0.055], [s * (0.05 + k * 0.066), 0.69, 0.935 - k * 0.06], [s * (0.045 + k * 0.062), 0.625 + k * 0.004, 0.905 - k * 0.055]], 0.0055, m.dark);
      B.tube([[s * 0.39, 0.988, 0.285], [s * 0.41, 0.99, 0.37], [s * 0.3, 0.985, 0.42], [s * 0.18, 0.99, 0.36]], 0.011, m.dark);
      B.box(0.15, 0.085, 0.022, m.trim, s * 0.32, 0.99, 0.425, 0.01);
    });
    F.tube([[-0.36, 0.55, 0.53], [-0.2, 0.52, 0.78], [0, 0.51, 0.9], [0.2, 0.52, 0.78], [0.36, 0.55, 0.53]], 0.0135, m.chrome);
    F.box(0.2, 0.024, 0.02, neonMat('#fff0c8', 3.4), 0, 0.51, 0.915);
  } else if (id === 'kit:aero') {
    // Крылышки, высокий щиток, юбки между колёсами и спойлер под кофром.
    both((s) => {
      for (const [y, w, z] of [[0.7, 0.15, 0.62], [0.6, 0.115, 0.6]]) {
        const g = loft([{ z: 0.11, y: 0, w: w / 2, h: 0.006, a: -6 }, { z: 0.02, y: 0.006, w: w / 2, h: 0.013 }, { z: -0.1, y: 0.022, w: w / 2, h: 0.004, a: 10 }], 16, 4);
        F.add(g, m.paint, s * (0.262 + w / 2), y, z).rotation.z = s * -0.14;
        F.plate([[0.1, -0.02], [0.05, 0.05], [-0.12, 0.05], [-0.09, -0.025]], 0.008, m.trim, s * (0.262 + w)).position.set(s * (0.262 + w), y - 0.012, z);
      }
      F.plate([[0.42, 0.17], [0.38, 0.3], [0.05, 0.27], [-0.34, 0.31], [-0.4, 0.22], [0, 0.145]], 0.014, m.paint, s * 0.285);
      F.plate([[0.4, 0.176], [0, 0.153], [-0.39, 0.226], [-0.4, 0.213], [0, 0.139], [0.4, 0.163]], 0.02, m.light, s * 0.287, 0.002);
      F.plate([[-0.86, 0.83], [-1.16, 0.93], [-1.2, 0.82], [-1.14, 0.76], [-0.9, 0.76]], 0.012, m.trim, s * 0.29);
      F.plate([[0.98, 0.5], [0.8, 0.6], [0.52, 0.52], [0.7, 0.545]], 0.01, m.paint, s * 0.105);
    });
    F.add(loft([{ z: 0.08, y: -0.012, w: 0.29, h: 0.006, n: 4, a: 12 }, { z: 0.0, y: 0, w: 0.29, h: 0.016, n: 4, a: 8 }, { z: -0.11, y: 0.03, w: 0.29, h: 0.005, n: 4, a: 20 }], 24, 4), m.paint, 0, 0.845, -1.1);
    F.box(0.5, 0.008, 0.012, m.light, 0, 0.872, -1.212, 0.003);
    for (const x of [-0.12, -0.04, 0.04, 0.12]) F.plate([[-0.8, 0.5], [-1.04, 0.62], [-1.02, 0.46], [-0.86, 0.42]], 0.007, m.dark, x, 0.003);
    // Высокий тёмный щиток поверх штатного.
    const ws = F.add(new THREE.CylinderGeometry(0.135, 0.235, 0.34, 24, 1, true, -0.8, 1.6), SMOKE, 0, 1.055, 0.345);
    ws.rotation.x = -0.56;
  } else if (id === 'kit:tomcat') {
    // Кошачий обвес: гребни-лопатки, клыки под клювом, когти на днище и светящиеся рёбра.
    both((s) => {
      F.plate([[-0.5, 0.62], [-0.72, 0.99], [-0.98, 1.08], [-0.92, 0.86], [-1.0, 0.72]], 0.014, m.paint, s * 0.3);
      F.plate([[-0.56, 0.68], [-0.74, 0.945], [-0.92, 1.015], [-0.905, 0.995], [-0.755, 0.925], [-0.585, 0.67]], 0.02, m.light, s * 0.301, 0.002);
      F.box(0.1, 0.05, 0.2, m.dark, s * 0.25, 0.7, -0.74, 0.012);
      const fang = F.add(new THREE.ConeGeometry(0.026, 0.13, 10).rotateX(Math.PI), m.chrome, s * 0.1, 0.475, 0.84);
      fang.rotation.set(-0.2, 0, s * 0.12);
      for (let k = 0; k < 3; k++) F.plate([[0.36 - k * 0.2, 0.3], [0.24 - k * 0.2, 0.31], [0.08 - k * 0.2, 0.155], [0.22 - k * 0.2, 0.2]], 0.014, k === 1 ? m.trim : m.paint, s * (0.275 + (k === 1 ? 0.008 : 0)));
      for (let k = 0; k < 3; k++) F.tube([[s * (0.268 + k * 0.001), 0.585 + k * 0.045, 0.6 - k * 0.02], [s * 0.283, 0.62 + k * 0.045, 0.48], [s * 0.262, 0.66 + k * 0.045, 0.36]], 0.0065, m.light);
      B.plate([[0.3, 0], [0.42, 0.14], [0.36, 0.0], [0.4, -0.06]], 0.008, m.trim, s * 0.22).position.y += 1.03;
    });
    // Гребень на переднем крыле.
    B.plate([[0.98, 0.49], [0.9, 0.66], [0.72, 0.62], [0.6, 0.56], [0.72, 0.585], [0.88, 0.57]], 0.012, m.light, 0, 0.003);
  }
}
const SMOKE = new THREE.MeshPhysicalMaterial({ color: 0x07131a, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });

/** Улучшения видно на скутере: трубы, батареи, катушка, радар, углы кофра. */
export function buildUpgrades(lv: Record<string, number>, frame: THREE.Object3D, bars: THREE.Object3D, m: Mats) {
  const F = tools(frame), B = tools(bars, PIVOT), l = (id: string) => lv[id] ?? 0;
  if (l('motor') >= 2) {
    // Вторая труба над штатной, на четвёртом уровне — турбина.
    F.add(loft([{ z: -0.3, y: 0.42, w: 0.03, h: 0.03 }, { z: -0.5, y: 0.45, w: 0.042, h: 0.046 }, { z: -0.86, y: 0.535, w: 0.045, h: 0.05 }, { z: -0.92, y: 0.55, w: 0.034, h: 0.038 }], 20, 4), m.chrome, -0.21);
    F.add(new THREE.TorusGeometry(0.036, 0.006, 8, 20), m.trim, -0.21, 0.55, -0.92);
  }
  if (l('motor') >= 4) {
    F.add(new THREE.TorusGeometry(0.045, 0.024, 10, 24).rotateY(Math.PI / 2), m.chrome, 0.2, 0.42, -0.34);
    F.add(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 16).rotateZ(Math.PI / 2), m.light, 0.2, 0.42, -0.34);
  }
  // Ячейки батареи на полу: сколько уровней, столько горит.
  if (l('cell')) both((s) => {
    F.box(0.03, 0.062, 0.3, m.dark, s * 0.115, 0.44, 0.13, 0.01);
    for (let k = 0; k < 4; k++) F.box(0.014, 0.036, 0.05, k < l('cell') ? neonMat(HEX.cyan, 3) : m.panel, s * 0.128, 0.44, 0.235 - k * 0.07, 0.005);
  });
  if (l('coil')) for (let k = 0; k < l('coil'); k++) F.add(new THREE.TorusGeometry(0.036, 0.007, 8, 20).rotateY(Math.PI / 2), neonMat(HEX.ember, 2.6), 0.166 + k * 0.016, 0.265, -0.7);
  if (l('tires') >= 2) both((s) => F.add(new THREE.TorusGeometry(0.205, 0.0035, 6, 40).rotateY(Math.PI / 2), m.trim, s * 0.058, 0.265, -0.7));
  if (l('eye')) {
    // Радар на правом зеркале: чем выше уровень, тем выше штырь.
    const h = 0.05 + l('eye') * 0.03;
    B.box(0.008, h, 0.008, m.dark, -0.21, 1.02 + h / 2, 0.32, 0.002);
    B.add(new THREE.SphereGeometry(0.017, 14, 10), neonMat(HEX.cyan, 3.4), -0.21, 1.03 + h, 0.32);
    if (l('eye') >= 3) B.add(new THREE.TorusGeometry(0.036, 0.004, 6, 28).rotateX(Math.PI / 2), neonMat(HEX.cyan, 2.4), -0.21, 1.03 + h, 0.32);
  }
  if (l('case') >= 1)
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of l('case') >= 3 ? [-1, 1] : [-1]) F.box(0.075, 0.075, 0.075, l('case') >= 4 ? m.trim : m.chrome, x * 0.232, 1.03 + y * 0.192, -0.8 + z * 0.182, 0.018);
}
