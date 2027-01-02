import * as THREE from 'three';
import { NO_REFLECT, PITCH } from '../config';
import { canvas, canvasTexture, clamp } from '../core/util';
import { PLACES, type PlaceId } from './phrases';

type G = CanvasRenderingContext2D;
const path = (g: G, pts: number[][], close = false) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
  g.stroke();
};
const arc = (g: G, x: number, y: number, r: number, a = 0, b = 6.2832, ry = r) => {
  g.beginPath();
  g.ellipse(x, y, r, ry, 0, a, b);
  g.stroke();
};
/** Неоновые значки: центр в нуле, размер примерно от −100 до 100. */
const ICON: Record<PlaceId, (g: G) => void> = {
  apteka: (g) => path(g, [[-32, -95], [32, -95], [32, -32], [95, -32], [95, 32], [32, 32], [32, 95], [-32, 95], [-32, 32], [-95, 32], [-95, -32], [-32, -32]], true),
  piekarnia(g) {
    arc(g, 0, 12, 105, Math.PI, 6.2832, 78);
    path(g, [[-105, 12], [-92, 72], [92, 72], [105, 12]]);
    for (const x of [-45, 0, 45]) path(g, [[x - 14, -32], [x + 14, 14]]);
  },
  szkola(g) {
    path(g, [[0, -72], [118, -22], [0, 28], [-118, -22]], true);
    path(g, [[-66, 4], [-66, 58], [0, 86], [66, 58], [66, 4]]);
    path(g, [[118, -22], [118, 52]]);
  },
  kosciol(g) {
    path(g, [[-72, 98], [-72, 16], [0, -42], [72, 16], [72, 98]], true);
    path(g, [[0, -42], [0, -112]]);
    path(g, [[-22, -88], [22, -88]]);
    path(g, [[-20, 98], [-20, 52], [20, 52], [20, 98]]);
  },
  bank(g) {
    path(g, [[-105, -28], [0, -92], [105, -28]], true);
    for (const x of [-70, -23, 23, 70]) path(g, [[x, -8], [x, 58]]);
    path(g, [[-105, 80], [105, 80]]);
  },
  poczta(g) {
    path(g, [[-108, -68], [108, -68], [108, 72], [-108, 72]], true);
    path(g, [[-108, -68], [0, 20], [108, -68]]);
  },
  kino(g) {
    path(g, [[-98, -22], [98, -22], [98, 84], [-98, 84]], true);
    path(g, [[-98, -30], [88, -84]]);
    path(g, [[-98, -30], [-106, -62], [80, -114], [88, -84]]);
    path(g, [[-18, 6], [32, 32], [-18, 58]], true);
  },
  kwiaciarnia(g) {
    for (let i = 0; i < 6; i++) arc(g, Math.cos(i * 1.047) * 40, -36 + Math.sin(i * 1.047) * 40, 25);
    path(g, [[0, 30], [0, 104]]);
    path(g, [[0, 84], [42, 52]]);
  },
  sklep(g) {
    path(g, [[-112, -72], [-80, -72], [-54, 34], [72, 34], [98, -42], [-72, -42]]);
    arc(g, -36, 72, 16);
    arc(g, 54, 72, 16);
  },
  kawiarnia(g) {
    path(g, [[-82, -28], [-70, 72], [42, 72], [54, -28]], true);
    arc(g, 62, 14, 32, -1.3, 1.7);
    for (const x of [-46, -14, 18]) path(g, [[x, -92], [x + 12, -74], [x, -56]]);
  },
  fryzjer(g) {
    arc(g, -52, 62, 28);
    arc(g, 52, 62, 28);
    path(g, [[-36, 38], [52, -100]]);
    path(g, [[36, 38], [-52, -100]]);
  },
  park(g) {
    arc(g, 0, -34, 66);
    path(g, [[0, 100], [0, -30]]);
    path(g, [[0, 30], [30, 0]]);
    path(g, [[-60, 100], [60, 100]]);
  },
};
const plate = (color: string) => {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#07090e';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = color;
  g.lineWidth = 12;
  g.shadowColor = color;
  g.shadowBlur = 26;
  g.strokeRect(20, 20, 472, 472);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = g.lineCap = 'round';
  return [c, g] as const;
};
const faces = new Map<string, THREE.Material>();
const face = (key: string, draw: () => HTMLCanvasElement) => {
  if (!faces.has(key)) faces.set(key, new THREE.MeshBasicMaterial({ map: canvasTexture(draw()), color: new THREE.Color(1.5, 1.5, 1.5), fog: false }));
  return faces.get(key)!;
};
const placeFace = (id: PlaceId) => face(id, () => {
  const { sign, color } = PLACES[id], [c, g] = plate(color);
  g.lineWidth = 15;
  g.save();
  g.translate(256, 196);
  ICON[id](g);
  g.restore();
  g.fillStyle = '#fff6ea';
  g.shadowBlur = 14;
  let px = 84;
  g.font = `800 ${px}px "Tektur Variable", sans-serif`;
  px = Math.min(px, (px * 430) / g.measureText(sign).width);
  g.font = `800 ${px}px "Tektur Variable", sans-serif`;
  g.fillText(sign, 256, 410);
  return c;
});
const numberFace = (n: number | null) => face(`n${n}`, () => {
  const [c, g] = plate('#00e5ff');
  g.fillStyle = '#fff6ea';
  g.font = `900 ${n === null ? 300 : 290}px "Tektur Variable", sans-serif`;
  if (n !== null) g.fillText(String(n), 256, 272);
  else {
    // Дом без номера: крыша, стены, дверь.
    g.lineWidth = 18;
    path(g, [[110, 250], [256, 110], [402, 250]]);
    path(g, [[146, 226], [146, 400], [366, 400], [366, 226]]);
    path(g, [[226, 400], [226, 310], [286, 310], [286, 400]]);
  }
  return c;
});

interface Board { obj: THREE.Group; t: number; /** Уходит. */ bye: boolean }
/** Вывески у дороги: места для «за» и «перед», номера домов. Вырастают из тротуара, пока кот их ещё не проехал. */
export class Boards {
  readonly group = new THREE.Group();
  private list: Board[] = [];
  private plane = new THREE.PlaneGeometry(1, 1);
  private back = new THREE.BoxGeometry(1.06, 1.06, 0.06).translate(0, 0, -0.05);
  private pole = new THREE.CylinderGeometry(0.09, 0.12, 1, 10).translate(0, 0.5, 0);
  private dark = new THREE.MeshStandardMaterial({ color: 0x14161d, metalness: 0.6, roughness: 0.4 });

  /** Улица [i, j, dx, dz], сколько метров от её начала, сторона: −1 слева, 1 справа. */
  private put(st: [number, number, number, number], along: number, side: number, mat: THREE.Material, size: number, y: number, off: number) {
    const [i, j, dx, dz] = st, o = new THREE.Group(), m = new THREE.Mesh(this.plane, mat), b = new THREE.Mesh(this.back, this.dark), p = new THREE.Mesh(this.pole, this.dark);
    o.position.set(i * PITCH + dx * along - dz * off * side, 0.15, j * PITCH + dz * along + dx * off * side);
    // Чуть довёрнута к дороге, чтобы читалась и сбоку.
    o.rotation.y = Math.atan2(-dx, -dz) + side * 0.22;
    m.scale.setScalar(size);
    b.scale.set(size, size, 1);
    m.position.y = b.position.y = y;
    p.scale.y = y - size / 2;
    for (const q of [m, b, p]) (q.frustumCulled = false), q.layers.enable(0);
    m.layers.enable(NO_REFLECT);
    o.add(m, b, p);
    o.scale.setScalar(0.001);
    this.group.add(o);
    this.list.push({ obj: o, t: -Math.random() * 0.15, bye: false });
  }
  place(st: [number, number, number, number], id: PlaceId, side: number) {
    this.put(st, 31, side, placeFace(id), 6, 6.4, 11.8);
  }
  house(st: [number, number, number, number], along: number, side: number, n: number | null) {
    this.put(st, along, side, numberFace(n), 3.4, 3.9, 11.2);
  }
  clear(now = false) {
    for (const b of this.list) b.bye = true;
    if (now) this.group.clear(), (this.list = []);
  }
  update(dt: number) {
    for (const b of this.list) {
      b.t += b.bye ? -dt * 3 : dt * 2.2;
      const k = clamp(b.t), e = b.bye ? k : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
      b.t = Math.min(b.t, 1);
      b.obj.scale.setScalar(Math.max(0.001, e));
      if (b.bye && b.t <= 0) this.group.remove(b.obj);
    }
    this.list = this.list.filter((b) => !(b.bye && b.t <= 0));
  }
}

/** На домах города и так висят «APTEKA» и «KINO». Ученика они бы сбили, поэтому меняем их на другие вывески. */
export function unname(signs: THREE.Object3D) {
  const swap: Record<number, [number, number][]> = { 2: [[7, 3]], 8: [[11, 8]] };
  signs.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh)) return;
    const grid = (o.material as THREE.ShaderMaterial).uniforms?.uGrid?.value as THREE.Vector2 | undefined, a = o.geometry.getAttribute('aSign');
    for (const [from, to] of (grid && swap[grid.x]) || []) {
      const cell = (n: number): [number, number] => [n % grid!.x, grid!.y - 1 - Math.floor(n / grid!.x)], [x, y] = cell(from), [u, v] = cell(to);
      for (let i = 0; i < a.count; i++) if (a.getX(i) === x && a.getY(i) === y) a.setX(i, u), a.setY(i, v);
    }
    if (a) a.needsUpdate = true;
  });
}
