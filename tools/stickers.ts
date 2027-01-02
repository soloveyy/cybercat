import '../src/style.css';
import * as THREE from 'three';
import { HEX, NO_REFLECT } from '../src/config';
import { canvas, cutout, loadImage, noiseTexture } from '../src/core/util';
import { COIN, GLYPHS, type Lang } from '../src/i18n';
import { STICKERS, type StickerId } from '../src/i18n/stickers';
import { Cat, type Mood } from '../src/player/cat';
import { neonEnvironment } from '../src/player/materials';
import { Pcat } from '../src/player/pcat';
import { LIST, strayModel } from '../src/player/stray';
import { shared } from '../src/render/glsl';
import { clownFace, clownKit, eyeSmile, laughFace, okPaw, shakePaws, tears, thumbPaw } from './paws';

/**
 * Мастерская стикеров: рисует набор и отдаёт готовые картинки скрипту scripts/stickers.mjs.
 * Часть стикеров — портреты кота, часть снята с его 3D-модели. В саму игру эта страница не попадает.
 */
const SIZE = 512, EDGE = 10;
type Layer = HTMLCanvasElement;
type G = CanvasRenderingContext2D;

// ---------- портреты ----------
/** Во сколько раз голова на портрете меньше, чем на крупном wink: там уши целые. */
const EARS: Record<string, number> = { angry: 0.436, happy: 0.42, smirk: 0.436, worried: 0.45, ride: 0.44 };
/** Здесь у края портрета уши почти слились с головой: границы заданы вручную. */
const BY_HAND: Record<string, [number, number][]> = { ride: [[119, 168], [292, 340]], worried: [[136, 200], [308, 374]] };
/** Запас над портретом и строка, с которой начинается сам портрет: самый край у него рваный. */
const UP = 40, topOf = (name: string) => (name in BY_HAND ? 1 : 6);
/** Непрозрачные отрезки строки y. */
function runs(c: Layer, y: number) {
  const d = c.getContext('2d')!.getImageData(0, y, c.width, 1).data, out: [number, number][] = [];
  for (let x = 0, on = false; x < c.width; x++) {
    const v = d[x * 4 + 3] > 128;
    if (v && !on) out.push([x, x]);
    if (v) out[out.length - 1][1] = x;
    on = v;
  }
  return out.filter(([l, r]) => r - l > 5);
}
/** Кончики ушей срезаны краем портрета: пришиваем их с крупного. Ищем там строку, где ухо той же ширины. */
async function tips(g: G, src: Layer, k: number, y: number, hand?: [number, number][]) {
  const big = cutout(await loadImage('/img/wink.webp')), top = hand ?? runs(src, y);
  for (const side of [0, 1]) {
    const mine = side ? top[top.length - 1] : top[0], want = (mine[1] - mine[0]) / k;
    let v = 0, at: [number, number] | null = null;
    for (; v < 150; v++) {
      const q = runs(big, v), e = side ? q[q.length - 1] : q[0];
      if (e && e[1] - e[0] >= want) {
        at = e;
        break;
      }
    }
    if (!at) continue;
    const x0 = Math.max(0, at[0] - 8), w = Math.min(512 - x0, at[1] - x0 + 8);
    g.drawImage(big, x0, 0, w, v + 3, mine[0] - (at[0] - x0) * k, UP + y - v * k, w * k, (v + 3) * k);
  }
}
/** Серый фон между рулём и ногой: до него заливка от краёв не дошла. */
function holes(c: Layer) {
  const w = c.width, h = c.height, g = c.getContext('2d')!, id = g.getImageData(0, 0, w, h), d = id.data, seen = new Uint8Array(w * h);
  const grey = (p: number) => {
    const a = d[p * 4], b = d[p * 4 + 1], e = d[p * 4 + 2], mx = Math.max(a, b, e);
    return d[p * 4 + 3] > 0 && mx > 84 && mx < 140 && mx - Math.min(a, b, e) < 14;
  };
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !grey(s)) continue;
    const spot = [s];
    seen[s] = 1;
    for (let i = 0; i < spot.length; i++) for (const q of [spot[i] - 1, spot[i] + 1, spot[i] - w, spot[i] + w]) if (q >= 0 && q < w * h && !seen[q] && grey(q)) (seen[q] = 1), spot.push(q);
    if (spot.length > 260) for (const q of spot) d[q * 4 + 3] = 0;
  }
  g.putImageData(id, 0, 0);
  return c;
}
async function art(name: string, bottom = 512) {
  const cut = cutout(await loadImage(`/img/${name}.webp`)), src = name === 'ride' ? holes(cut) : cut, [c, g] = canvas(512, bottom + UP);
  g.imageSmoothingQuality = 'high';
  if (EARS[name]) await tips(g, src, EARS[name], topOf(name), BY_HAND[name]);
  const from = EARS[name] ? topOf(name) : 0;
  g.drawImage(src, 0, from, 512, 512 - from, 0, UP + from, 512, 512 - from);
  return trim(c);
}
/** Убирает пустые поля. */
function trim(c: Layer) {
  const g = c.getContext('2d')!, d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  const [o, q] = canvas(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
  q.drawImage(c, -x0, -y0);
  return o;
}

// ---------- 3D ----------
const SHOT = 1100;
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setSize(SHOT, SHOT, false);
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.02;
shared.tNoise.value = noiseTexture();
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
cam.layers.enable(NO_REFLECT);
scene.environment = neonEnvironment(gl);
scene.environmentIntensity = 0.75;
const key = new THREE.DirectionalLight(0xfff4e6, 1.9), fill = new THREE.HemisphereLight(0xbfd0ff, 0x553344, 0.55), rimA = new THREE.PointLight('#ff5fa0', 4, 14, 1.7), rimB = new THREE.PointLight(HEX.cyan, 6, 14, 1.7);
scene.add(key, key.target, fill, rimA, rimB);

const bike = new Pcat('ember'), cat = new Cat(), pair = new THREE.Group();
pair.add(bike.group, cat.group);
interface Pose { mood: Mood; eye: [number, number, number]; at: [number, number, number]; fov?: number; steer?: number; boost?: number; air?: boolean; look?: number; lean?: number; pitch?: number }
function shoot(what: THREE.Object3D, eye: number[], at: number[], fov = 28) {
  scene.add(what);
  cam.position.set(eye[0], eye[1], eye[2]);
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.lookAt(at[0], at[1], at[2]);
  // Ключевой свет всегда из-за плеча камеры, цветные — с боков.
  const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld.compose(cam.position, cam.quaternion, cam.scale), 0);
  key.position.set(eye[0] + r.x * 1.5, eye[1] + 3, eye[2] + r.z * 1.5);
  key.target.position.set(at[0], at[1], at[2]);
  rimA.position.set(at[0] - r.x * 2.4, at[1] + 1, at[2] - r.z * 2.4);
  rimB.position.set(at[0] + r.x * 2.4, at[1] + 1, at[2] + r.z * 2.4);
  gl.render(scene, cam);
  scene.remove(what);
  const [c, g] = canvas(SHOT, SHOT);
  g.drawImage(gl.domElement, 0, 0);
  return trim(c);
}
function riding(p: Pose) {
  cat.setMood(p.mood);
  bike.group.visible = true;
  for (let i = 0; i < 40; i++) {
    const s = { speed: 18, steer: p.steer ?? 0, boost: p.boost ?? 0 };
    bike.update(0.03, { ...s, brake: false });
    cat.update(0.03, 3 + i * 0.03, { ...s, air: p.air ?? false, look: p.look ?? 0 });
  }
  pair.rotation.set(p.pitch ?? 0, 0, p.lean ?? 0);
  return shoot(pair, p.eye, p.at, p.fov);
}
/** Кот отдельно, скутер отдельно: бух. */
function crashed() {
  riding({ mood: 'shock', eye: [0, 1, 5], at: [0, 1, 0], air: true });
  pair.rotation.set(0, 0, 0);
  cat.group.rotation.set(0.25, 0.35, 2.2);
  cat.group.position.set(0.75, 2.25, 0.35);
  bike.group.rotation.set(0.1, 1.25, -0.42);
  bike.group.position.set(-0.1, 0.12, -0.3);
  const c = shoot(pair, [0.4, 1.5, 8], [0, 1.25, 0], 28);
  for (const o of [cat.group, bike.group]) o.rotation.set(0, 0, 0), o.position.set(0, 0, 0);
  return c;
}
function head(mood: Mood, yaw: number, pitch: number, roll = 0) {
  cat.setMood(mood);
  const home = cat.head.parent!, g = new THREE.Group(), was = cat.head.position.clone();
  cat.head.position.set(0, 0, 0);
  cat.head.rotation.set(0, 0, 0);
  g.add(cat.head);
  g.rotation.set(pitch, yaw, roll);
  const c = shoot(g, [0, 0.06, 2.4], [0, 0.03, 0], 26);
  home.add(cat.head);
  cat.head.position.copy(was);
  return c;
}
/** Голова и всё, что к ней добавлено: лапа рядом, слёзы, парик. face — своё лицо вместо игрового. */
function dressed(mood: Mood, turn: [number, number, number], worn: THREE.Object3D[], near: THREE.Object3D[] = [], face?: THREE.Texture, view: [number, number, number, number] = [0, 0.03, 2.9, 26]) {
  cat.setMood(mood);
  const own = cat as unknown as { face: THREE.MeshPhysicalMaterial }, was = own.face.map, home = cat.head.parent!, place = cat.head.position.clone(), g = new THREE.Group(), all = new THREE.Group();
  cat.head.position.set(0, 0, 0);
  cat.head.rotation.set(0, 0, 0);
  if (face) own.face.map = face;
  g.add(cat.head, ...worn);
  g.rotation.set(...turn);
  all.add(g, ...near);
  const c = shoot(all, [view[0], view[1] + 0.03, view[2]], [view[0], view[1], 0], view[3]);
  own.face.map = was;
  home.add(cat.head);
  cat.head.position.copy(place);
  return c;
}
/** Лапа рядом с головой: размер, место и поворот. */
function put(o: THREE.Object3D, k: number, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]) {
  o.scale.setScalar(k);
  o.position.set(...at);
  o.rotation.set(...turn);
  return o;
}
function strays(ids: string[], at = 0.45) {
  const g = new THREE.Group();
  ids.forEach((id, i) => {
    const m = strayModel(LIST.find((d) => d.id === id)!), k = i - (ids.length - 1) / 2;
    m.obj.position.set(k * 0.3, 0, -Math.abs(k) * 0.12);
    m.obj.rotation.y = -k * 0.35;
    m.head.rotation.set(-0.08, -k * 0.2, k ? k * 0.22 : 0.16);
    m.tail.rotation.y = k * 0.6;
    g.add(m.obj);
  });
  // Шерсть светлее брони: ей хватает половины света.
  gl.toneMappingExposure = 0.5;
  const c = shoot(g, [0, at + 0.1, 2.6], [0, at - 0.17, 0], 24);
  gl.toneMappingExposure = 1.02;
  return c;
}

/** Голова с портрета без шеи: подбородок скругляем сами. */
async function dozing() {
  const src = cutout(await loadImage('/img/wink.webp')), [c, g] = canvas(512, 512);
  g.beginPath();
  g.rect(0, 0, 512, 400);
  g.ellipse(259, 278, 244, 192, 0, 0, Math.PI);
  g.clip();
  g.drawImage(src, 0, 0);
  return trim(c);
}

// ---------- сборка ----------
const INK = '#0b0e13';
interface Look { pic: () => Promise<Layer> | Layer; bg: string; tilt?: number; turn?: number; /** Высота картинки в наборе и её сдвиг. */ h?: number; y?: number; extra?: (g: G) => void; /** Рисовать extra позади кота. */ behind?: boolean }
const speed = (g: G) => {
  for (const [x, y, w, c] of [[14, 150, 120, HEX.cyan], [44, 196, 74, '#ffffff'], [6, 244, 104, HEX.magenta], [36, 292, 70, HEX.cyan]] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x, y + 7), g.lineTo(x + w, y), g.lineTo(x + w, y + 14);
    g.fill();
  }
};
/** Пламя: языки трёх цветов друг за другом и искры. */
const flames = (g: G) => {
  const tongues: [number, number, number, number][] = [[84, 110, 205, -18], [144, 150, 320, 14], [226, 170, 412, -18], [310, 170, 380, 22], [378, 140, 305, -12], [432, 104, 195, 14]];
  for (const [c, k, dy] of [['#ff2e10', 1, 0], ['#ff7a12', 0.8, 8], ['#ffc92e', 0.56, 14]] as const) {
    g.fillStyle = c;
    for (const [x, w0, h0, sway] of tongues) {
      const w = w0 * k, h = h0 * k, y = 440 + dy, tip = y - h;
      g.beginPath();
      g.moveTo(x - w / 2, y);
      g.bezierCurveTo(x - w * 0.72, y - h * 0.42, x - w * 0.02 + sway, y - h * 0.5, x + sway, tip);
      g.bezierCurveTo(x + w * 0.2 + sway, y - h * 0.62, x + w * 0.72, y - h * 0.46, x + w / 2, y);
      g.fill();
    }
  }
  for (const [x, y, r, c] of [[34, 150, 9, '#ff7a12'], [82, 92, 7, '#ffc92e'], [470, 132, 9, '#ff7a12'], [418, 66, 7, '#ffc92e']] as const) {
    g.fillStyle = c;
    g.beginPath(), g.moveTo(x, y - r * 1.7), g.lineTo(x + r, y), g.lineTo(x, y + r * 1.7), g.lineTo(x - r, y), g.fill();
  }
};
/** Зелёная галочка на значке. */
const tick = (x: number, y: number, r: number) => (g: G) => {
  g.save();
  g.translate(x, y);
  g.rotate(-0.1);
  g.fillStyle = INK;
  g.beginPath(), g.arc(0, 0, r, 0, 7), g.fill();
  g.fillStyle = '#19e36b';
  g.beginPath(), g.arc(0, 0, r * 0.87, 0, 7), g.fill();
  g.strokeStyle = INK;
  g.lineWidth = r * 0.3;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath(), g.moveTo(-r * 0.42, r * 0.04), g.lineTo(-r * 0.1, r * 0.36), g.lineTo(r * 0.46, -r * 0.32), g.stroke();
  g.restore();
};
const letters = (list: [string, number, number, number, number][], c: string) => (g: G) => {
  for (const [t, x, y, size, a] of list) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.font = `900 ${size}px "Tektur Variable"`;
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.2;
    g.strokeStyle = INK;
    g.strokeText(t, 0, 0);
    g.fillStyle = c;
    g.fillText(t, 0, 0);
    g.restore();
  }
};
const LOOKS: Record<StickerId, Look> = {
  ride: { pic: () => art('ride'), bg: HEX.ember, h: 440 },
  wink: { pic: () => art('wink', 500), bg: HEX.cyan, h: 420 },
  happy: { pic: () => art('happy', 330), bg: HEX.amber, h: 420 },
  thanks: { pic: () => head('happy', 0.3, 0.1, -0.1), bg: HEX.ember, h: 400, extra: letters([['♥', 78, 108, 92, -0.3], ['♥', 440, 86, 64, 0.3]], '#ff4f7b') },
  smirk: { pic: () => art('smirk', 360), bg: HEX.cyan, h: 430 },
  worried: { pic: () => art('worried', 360), bg: '#ffd23e', h: 430 },
  angry: { pic: () => art('angry', 360), bg: '#ff4a2e', h: 430 },
  no: { pic: () => head('angry', -0.28, 0.06, 0.08), bg: '#ff4a2e', h: 410 },
  what: { pic: () => head('shock', 0.2, -0.06, -0.06), bg: HEX.magenta, h: 410, extra: letters([['!', 462, 120, 130, 0.25], ['?', 62, 120, 120, -0.25]], '#ffd23e') },
  pack: { pic: () => art('pack'), bg: HEX.ember, h: 420 },
  fast: { pic: () => riding({ mood: 'angry', eye: [4.6, 1.15, 1.9], at: [0, 0.92, -0.05], boost: 1, look: 0.75, pitch: 0.02, lean: 0.06 }), bg: HEX.cyan, h: 380, y: 26, extra: speed, behind: true },
  jump: { pic: () => riding({ mood: 'happy', eye: [3.4, 0.5, 3.4], at: [0, 1, 0], boost: 1, air: true, look: 0.5, pitch: -0.5, lean: -0.1 }), bg: HEX.magenta, h: 430 },
  oops: { pic: crashed, bg: '#ffd23e', h: 440, extra: letters([['★', 74, 130, 84, -0.2], ['★', 448, 90, 60, 0.3], ['★', 452, 250, 40, 0.1]], '#ffd23e') },
  bye: { pic: () => riding({ mood: 'happy', eye: [3.1, 1.5, -3.6], at: [0, 0.95, 0], look: 1.7, steer: -0.1 }), bg: HEX.ember, h: 430 },
  coins: { pic: () => head('smirk', 0.24, 0.02), bg: HEX.amber, h: 380, extra: letters([[COIN, 70, 190, 110, -0.25], [COIN, 452, 150, 92, 0.3], [COIN, 428, 320, 120, 0.1], [COIN, 84, 330, 84, 0.2]], '#ffc21a') },
  strays: { pic: () => strays(['paczek', 'krolowa', 'kefir']), bg: HEX.cyan, h: 400, y: 34 },
  spy: { pic: () => strays(['pixel']), bg: HEX.magenta, h: 420 },
  okay: { pic: () => dressed('smirk', [0.02, 0.06, 0.1], [], [put(okPaw(), 0.25, [0.475, -0.2, 0.36], [0, -0.1, -0.06])], undefined, [0.16, 0, 3.2, 28]), bg: HEX.ember, h: 400 },
  shake: { pic: () => shoot(shakePaws(), [0, 0.25, 7], [0, 0.05, 0], 30), bg: HEX.cyan, h: 360, y: 52, extra: letters([['★', 76, 84, 76, -0.2], ['★', 256, 62, 52, 0.1], ['★', 432, 92, 84, 0.2]], '#ffd23e') },
  laugh: { pic: () => dressed('happy', [-0.02, 0.1, -0.14], [eyeSmile(), tears()], [], laughFace()), bg: '#ffd23e', h: 400 },
  clown: { pic: () => dressed('happy', [-0.06, 0.12, 0.08], [clownKit()], [], clownFace()), bg: HEX.magenta, h: 384, tilt: -0.03 },
  fire: { pic: () => head('smirk', 0.16, 0.05, -0.05), bg: '#ff4a2e', h: 296, y: 84, extra: flames, behind: true },
  done: { pic: () => dressed('happy', [0.03, 0.06, 0.1], [], [put(thumbPaw(), 0.28, [0.36, -0.25, 0.38], [0, -0.1, 0.02])], undefined, [0.14, 0, 3.2, 28]), bg: '#19e36b', h: 400, extra: tick(436, 74, 52) },
  night: { pic: dozing, bg: '#7a8cff', h: 350, turn: -1.15, y: 30, extra: letters([['Z', 398, 128, 96, 0.14], ['Z', 452, 62, 62, 0.2], ['z', 340, 62, 46, -0.1]], '#9fd8ff') },
};

/** Подпись на бирке: две косые стороны, как у накладной. */
function label(g: G, text: string, bg: string, tilt: number) {
  const max = 462;
  let size = 84;
  const font = () => (g.font = `900 ${size}px "Tektur Variable"`);
  for (font(); g.measureText(text).width > max - 54 && size > 30; font()) size -= 2;
  const w = Math.max(200, g.measureText(text).width + 54), h = size * 1.24 + 8, s = 16;
  g.save();
  g.translate(SIZE / 2, SIZE - EDGE - 10 - h / 2 - Math.abs(Math.sin(tilt)) * w * 0.5);
  g.rotate(tilt);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-w / 2 + s, -h / 2), g.lineTo(w / 2, -h / 2), g.lineTo(w / 2, h / 2 - s), g.lineTo(w / 2 - s, h / 2), g.lineTo(-w / 2, h / 2), g.lineTo(-w / 2, -h / 2 + s);
  g.fill();
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(text, 0, size * 0.35);
  g.restore();
}
/** Белая кайма по контуру и мягкая тень под ней. */
function diecut(layer: Layer) {
  const [m, a] = canvas(SIZE, SIZE), [c, g] = canvas(SIZE, SIZE);
  for (let i = 0; i < 48; i++) a.drawImage(layer, Math.cos((i / 24) * Math.PI) * EDGE, Math.sin((i / 24) * Math.PI) * EDGE);
  // Размываем и снова делаем край резким: мелкие зазубрины и точки пропадают.
  const [b, q] = canvas(SIZE, SIZE);
  q.filter = 'blur(5px)';
  q.drawImage(m, 0, 0);
  const id = q.getImageData(0, 0, SIZE, SIZE), d = id.data;
  for (let i = 0; i < d.length; i += 4) (d[i] = d[i + 1] = d[i + 2] = 255), (d[i + 3] = Math.max(0, Math.min(255, (d[i + 3] - 118) * 9)));
  q.putImageData(id, 0, 0);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = 6;
  g.shadowOffsetY = 2;
  g.drawImage(b, 0, 0);
  g.restore();
  g.drawImage(b, 0, 0);
  g.drawImage(layer, 0, 0);
  return c;
}
async function sticker(id: StickerId, lang: Lang, pic: Layer) {
  const l = LOOKS[id], [c, g] = canvas(SIZE, SIZE), pad = EDGE + 8, text = STICKERS[id][lang];
  const h = l.h ?? 400, turn = l.turn ?? 0, cs = Math.abs(Math.cos(turn)), sn = Math.abs(Math.sin(turn));
  const bw = pic.width * cs + pic.height * sn, bh = pic.width * sn + pic.height * cs, k = Math.min((SIZE - pad * 2) / bw, h / bh);
  g.imageSmoothingQuality = 'high';
  g.save();
  g.translate(SIZE / 2, pad + (bh * k) / 2 + (l.y ?? 0));
  g.rotate(turn);
  g.drawImage(pic, (-pic.width * k) / 2, (-pic.height * k) / 2, pic.width * k, pic.height * k);
  g.restore();
  if (l.extra) {
    const [u, q] = canvas(SIZE, SIZE);
    l.extra(q);
    if (l.behind) (g.globalCompositeOperation = 'destination-over'), g.drawImage(u, 0, 0), (g.globalCompositeOperation = 'source-over');
    else g.drawImage(u, 0, 0);
  }
  label(g, text, l.bg, l.tilt ?? -0.045);
  return diecut(c);
}

async function main() {
  await Promise.all([900].map((w) => document.fonts.load(`${w} 40px "Tektur Variable"`, GLYPHS)));
  document.body.style.overflow = 'auto';
  document.documentElement.style.overflow = 'auto';
  const q = new URLSearchParams(location.search), langs = (q.get('lang')?.split(',') ?? ['en', 'pl', 'uk']) as Lang[], send = q.has('send');
  let n = 0;
  // Номер берём из списка подписей, там же порядок набора. only — посмотреть или пересобрать часть.
  const only = q.get('only')?.split(',');
  for (const id of Object.keys(STICKERS) as StickerId[]) {
    n++;
    if (only && !only.includes(id)) continue;
    const pic = await LOOKS[id].pic();
    for (const lang of langs) {
      const c = await sticker(id, lang, pic);
      document.body.append(c);
      if (!send) continue;
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
      await fetch(`/__sticker?file=${lang}/${String(n).padStart(2, '0')}-${id}`, { method: 'POST', body: blob });
    }
  }
  document.title = 'done';
  if (send) await fetch('/__sticker?done', { method: 'POST' });
}
main().catch((e) => {
  document.body.textContent = String(e?.stack ?? e);
  void fetch(`/__sticker?error=${encodeURIComponent(String(e))}`, { method: 'POST' });
});
