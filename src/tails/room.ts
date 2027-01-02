import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { HEX, col } from '../config';
import { merge, tint } from '../core/geo';
import { canvas, canvasTexture, clamp, damp, rng } from '../core/util';
import { makeGood } from '../extra/goods';
import { Cat } from '../player/cat';
import { neonEnvironment } from '../player/materials';
import { Pcat } from '../player/pcat';
import { LIST, strayModel } from '../player/stray';
import { Particles } from '../render/fx';
import { shared } from '../render/glsl';
import { type CatId, EXIT, FINDS, FLOOR, type FindId, THINGS, type Thing, type ThingId } from './data';
import { plateTexture } from './icons';

/** Во сколько раз коты крупнее своей модели. */
const CAT = 1.5;
const W = 7.6, D = 6, H = 3.7, X0 = -W / 2, Z0 = -D / 2;
const C = (h: string) => new THREE.Color(h);

/** Кирпич, доски и вид из окна рисуем сами: картинок странице не нужно. */
function brick() {
  const [c, g] = canvas(1024, 512), r = rng(5);
  g.fillStyle = '#2a1712';
  g.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 16; y++) for (let x = -1; x < 12; x++) {
    const v = 0.78 + r() * 0.4;
    g.fillStyle = `rgb(${128 * v},${66 * v},${48 * v})`;
    g.fillRect(x * 86 + (y % 2) * 43 + 3, y * 32 + 3, 80, 26);
    g.fillStyle = `rgba(255,220,190,${r() * 0.08})`;
    g.fillRect(x * 86 + (y % 2) * 43 + 3, y * 32 + 3, 80, 4);
  }
  return canvasTexture(c);
}
function planks() {
  const [c, g] = canvas(1024, 1024), r = rng(9);
  for (let i = 0; i < 12; i++) {
    const y = (i * 1024) / 12, cut = r() * 1024;
    for (const [a, b] of [[0, cut], [cut, 1024]]) {
      const v = 0.8 + r() * 0.34;
      g.fillStyle = `rgb(${142 * v},${92 * v},${54 * v})`;
      g.fillRect(a, y, b - a, 86);
      g.fillStyle = 'rgba(40,18,6,.16)';
      for (let k = 0; k < 7; k++) g.fillRect(a, y + r() * 84, b - a, 1 + r() * 2);
      g.fillStyle = '#26140a';
      g.fillRect(b - 2, y, 3, 86);
    }
    g.fillStyle = '#26140a';
    g.fillRect(0, y, 1024, 3);
  }
  return canvasTexture(c);
}
/** Нео-Краков за окном. Небо зависит от часа на часах игрока. */
function view(hour: number) {
  const [c, g] = canvas(1024, 640), r = rng(31), day = hour >= 8 && hour < 17, dawn = hour >= 5 && hour < 8, dusk = hour >= 17 && hour < 21, sky = g.createLinearGradient(0, 0, 0, 640);
  const [a, b, d] = day ? ['#3b6ea8', '#8fb7d8', '#f0c9a0'] : dawn ? ['#1f2f5e', '#a8668e', '#ffb37a'] : dusk ? ['#1a1240', '#8a2f6e', '#ff7a3a'] : ['#050818', '#1a1038', '#57205a'];
  sky.addColorStop(0, a);
  sky.addColorStop(0.6, b);
  sky.addColorStop(1, d);
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 640);
  if (!day) for (let i = 0; i < 90; i++) (g.fillStyle = `rgba(255,255,255,${r() * 0.7})`), g.fillRect(r() * 1024, r() * 300, 2, 2);
  for (let L = 0; L < 3; L++) {
    const base = day ? ['#5c7690', '#42566e', '#2a3648'][L] : ['#2a1a4a', '#1a1232', '#0c0a1a'][L];
    for (let x = -20; x < 1024; ) {
      const w = 46 + r() * 70, h = 130 + r() * (300 - L * 60) + (L ? 0 : 60), y = 640 - h;
      g.fillStyle = base;
      g.fillRect(x, y, w, h);
      for (let k = 0; k < (w * h) / 420; k++) if (r() < (day ? 0.12 : 0.5)) (g.fillStyle = ['#ffb25a', '#ffd9a0', '#58d8ff', '#ff6fd0'][Math.floor(r() * 4)]), (g.globalAlpha = 0.35 + r() * 0.5), g.fillRect(x + 6 + Math.floor(r() * ((w - 12) / 10)) * 10, y + 8 + Math.floor(r() * (h / 14)) * 14, 5, 7);
      g.globalAlpha = 1;
      if (!day && r() < 0.5) (g.fillStyle = [HEX.cyan, HEX.magenta, HEX.ember][Math.floor(r() * 3)]), g.fillRect(x + w - 5, y + 10, 3, h * 0.6);
      x += w + r() * 14;
    }
    // Две неравные башни Мариацкого костёла.
    if (L === 1) for (const [x, h] of [[596, 420], [668, 360]]) {
      g.fillStyle = day ? '#3a4a60' : '#120c26';
      g.fillRect(x, 640 - h, 48, h);
      g.beginPath();
      g.moveTo(x - 4, 640 - h);
      g.lineTo(x + 24, 640 - h - 96);
      g.lineTo(x + 52, 640 - h);
      g.fill();
      g.fillStyle = '#ffb347';
      for (const q of [60, 130, 200]) g.fillRect(x + 20, 640 - h + q, 8, 22);
    }
  }
  return [canvasTexture(c), day ? 1.1 : dawn || dusk ? 1.25 : 1.5] as const;
}

interface Seat { x: number; y: number; z: number; yaw: number; floor: boolean; who: CatId | null }
type Mode = 'sit' | 'walk' | 'leave' | 'enter' | 'gone';
interface Kitty { id: CatId; obj: THREE.Group; head: THREE.Group; tail: THREE.Group; lids: THREE.Object3D[]; mode: Mode; seat: Seat | null; path: THREE.Vector3[]; yaw: number; t: number; wait: number; sleep: number; love: number; /** Полёт с места на место: 0–1. */ hop: number; from: THREE.Vector3; to: THREE.Vector3; then: (() => void) | null; phase: number }

/** Мансарда, где живут коты: комната без двух стен, вещи на своих местах и сами коты. */
export class Room {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.5, 60);
  readonly kitties: Kitty[] = [];
  /** Сколько экрана снизу занято карточкой: комнату сдвигаем выше. */
  cover = 0;
  /** Сколько экрана сверху занято подписью. */
  lid = 0;
  /** Сколько экрана справа занято карточкой. Меньше нуля — место занято слева. */
  side = 0;
  private composer: EffectComposer;
  private fx = new Particles(300);
  private seats: Seat[] = FLOOR.map(([x, z, yaw]) => ({ x, y: 0, z, yaw, floor: true, who: null }));
  private things = new Map<ThingId, { obj: THREE.Object3D; t: number }>();
  private frames = new Map<FindId, THREE.Mesh>();
  private door = new THREE.Group();
  private ajar = 0;
  private knock = new THREE.PointLight(0xffb060, 0, 4, 1.6);
  private bulbs: THREE.MeshBasicMaterial[] = [];
  private friend: { cat: Cat; pcat: Pcat } | null = null;
  private lampLight = new THREE.PointLight(0xffa860, 0, 7, 1.5);
  private tvLight = new THREE.PointLight(0x58d8ff, 0, 3.4, 1.6);
  private ring: THREE.Mesh;
  private t = 0;
  private r = rng((Date.now() & 0xffff) + 3);
  private shiftY = 0;
  private shiftX = 0;
  private dist = 0;
  private food: THREE.Mesh | null = null;
  private fur: THREE.MeshPhysicalMaterial | null = null;
  knocking = false;
  chosen: CatId | null = null;

  constructor(stage: HTMLElement) {
    const { renderer, scene, camera } = this;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    stage.append(renderer.domElement);
    scene.background = this.dusk();
    scene.environment = neonEnvironment(renderer);
    scene.environmentIntensity = 0.42;
    camera.layers.enable(1);
    const sun = new THREE.DirectionalLight(0xffd2a0, 2.3);
    sun.position.set(4.5, 7.5, 5.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    const cool = new THREE.DirectionalLight(0x6fa8ff, 0.7);
    cool.position.set(-5, 5, 3);
    scene.add(sun, cool, new THREE.HemisphereLight(0xffe0c0, 0x3a2030, 0.75), this.knock, this.lampLight, this.tvLight);
    this.shell();
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col(HEX.cyan, 1.8), transparent: true, depthWrite: false }));
    scene.add(this.ring, this.fx.mesh);
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 0.92));
    this.composer.addPass(new OutputPass());
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** За стенами — тёплый свет ночного города, а не чернота. */
  private dusk() {
    const [c, g] = canvas(256, 256), q = g.createRadialGradient(128, 118, 10, 128, 128, 170);
    q.addColorStop(0, '#5a2f4e');
    q.addColorStop(0.45, '#2c1b3c');
    q.addColorStop(1, '#0b0e16');
    g.fillStyle = q;
    g.fillRect(0, 0, 256, 256);
    return canvasTexture(c);
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = this.scene, cast = true) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    p.add(o);
    return o;
  }
  private shell() {
    const wall = brick(), floor = planks(), trim = new THREE.MeshStandardMaterial({ color: 0x3a2218, roughness: 0.7 }), wallM = (w: number) => {
      const t = wall.clone();
      t.repeat.set(w / 4.4, H / 2.2);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 });
    };
    floor.repeat.set(1.5, 1.2);
    this.mesh(new THREE.BoxGeometry(W + 0.3, 0.3, D + 0.3).translate(0, -0.15, 0), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.55 }), this.scene, false);
    // Стены с вырезом под окно: собираем из четырёх кусков.
    const win = { x: -0.6, w: 2.7, y0: 1.72, y1: 3.15 }, back = new THREE.Shape([[X0, 0], [X0 + W, 0], [X0 + W, H], [X0, H]].map(([x, y]) => new THREE.Vector2(x, y)));
    back.holes.push(new THREE.Path([[win.x - win.w / 2, win.y0], [win.x - win.w / 2, win.y1], [win.x + win.w / 2, win.y1], [win.x + win.w / 2, win.y0]].map(([x, y]) => new THREE.Vector2(x, y))));
    const bm = wallM(4.4), bt = (bm.map as THREE.Texture);
    bt.repeat.set(1 / 4.4, 1 / 2.2);
    this.mesh(new THREE.ExtrudeGeometry(back, { depth: 0.2, bevelEnabled: false }).translate(0, 0, Z0 - 0.2), bm);
    this.mesh(new THREE.BoxGeometry(0.2, H, D + 0.2).translate(X0 - 0.1, H / 2, -0.1), wallM(D));
    this.mesh(merge([new THREE.BoxGeometry(W, 0.14, 0.05).translate(0, 0.07, Z0 + 0.025), new THREE.BoxGeometry(0.05, 0.14, D).translate(X0 + 0.025, 0.07, 0), new THREE.BoxGeometry(W + 0.2, 0.1, 0.26).translate(-0.1, H + 0.05, Z0 - 0.1), new THREE.BoxGeometry(0.26, 0.1, D + 0.2).translate(X0 - 0.1, H + 0.05, -0.1)].map((g) => tint(g, C('#ffffff')))), trim);
    // Окно: рама, подоконник, город.
    const f = (w: number, h: number, x: number, y: number) => new THREE.BoxGeometry(w, h, 0.12).translate(win.x + x, (win.y0 + win.y1) / 2 + y, Z0 + 0.02), wh = win.y1 - win.y0;
    this.mesh(merge([f(win.w + 0.2, 0.1, 0, wh / 2), f(win.w + 0.2, 0.1, 0, -wh / 2), f(0.1, wh, -win.w / 2, 0), f(0.1, wh, win.w / 2, 0), f(0.06, wh, 0, 0), f(win.w, 0.05, 0, 0.1), new THREE.BoxGeometry(win.w + 0.3, 0.06, 0.34).translate(win.x, win.y0 - 0.03, Z0 + 0.15)]), new THREE.MeshStandardMaterial({ color: 0xe6d8c4, roughness: 0.6 }));
    const [sky, k] = view(new Date().getHours()), pane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1).translate(win.x, 2.45, Z0 - 0.5), new THREE.MeshBasicMaterial({ map: sky, color: new THREE.Color(k, k, k) }));
    this.scene.add(pane);
    this.seats.push({ x: win.x - 0.85, y: win.y0, z: Z0 + 0.2, yaw: 0.3, floor: false, who: null }, { x: win.x + 0.95, y: win.y0, z: Z0 + 0.2, yaw: 0.6, floor: false, who: null });
    // Дверь: за ней тёплый свет подъезда.
    const [dx] = EXIT, leaf = new THREE.Group();
    this.mesh(merge([new THREE.BoxGeometry(0.1, 2.15, 0.16).translate(dx - 0.55, 1.07, Z0 + 0.04), new THREE.BoxGeometry(0.1, 2.15, 0.16).translate(dx + 0.55, 1.07, Z0 + 0.04), new THREE.BoxGeometry(1.2, 0.12, 0.16).translate(dx, 2.18, Z0 + 0.04)]), trim);
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1.02, 2.12).translate(dx, 1.06, Z0 + 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.82, 0.36) })));
    this.mesh(new RoundedBoxGeometry(1.0, 2.1, 0.07, 2, 0.02).translate(0.5, 1.06, 0), new THREE.MeshStandardMaterial({ color: 0x1f6f78, roughness: 0.5 }), leaf);
    this.mesh(merge([new RoundedBoxGeometry(0.72, 0.7, 0.03, 2, 0.01).translate(0.5, 1.56, 0.04), new RoundedBoxGeometry(0.72, 0.5, 0.03, 2, 0.01).translate(0.5, 0.82, 0.04)]), new THREE.MeshStandardMaterial({ color: 0x2b8a92, roughness: 0.5 }), leaf);
    // Кошачья дверца с неоновой рамкой.
    this.mesh(new THREE.TorusGeometry(0.16, 0.014, 8, 30).translate(0.5, 0.3, 0.045), new THREE.MeshBasicMaterial({ color: col(HEX.ember, 2.2) }), leaf, false);
    this.mesh(new THREE.CircleGeometry(0.155, 30).translate(0.5, 0.3, 0.04), new THREE.MeshStandardMaterial({ color: 0x0c1f24 }), leaf, false);
    this.mesh(new THREE.SphereGeometry(0.035, 12, 8).translate(0.9, 1.08, 0.07), new THREE.MeshStandardMaterial({ color: 0xd9a25a, metalness: 0.9, roughness: 0.3 }), leaf);
    this.door.add(leaf);
    this.door.position.set(dx - 0.5, 0, Z0 + 0.06);
    this.scene.add(this.door);
    this.knock.position.set(dx, 1.2, Z0 + 0.7);
    // Стена находок: шестнадцать рамок в два ряда.
    FINDS.forEach((id, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial()), b = this.mesh(new THREE.BoxGeometry(0.62, 0.62, 0.05), trim);
      m.position.set(X0 + 0.065, 3.2 - Math.floor(i / 8) * 0.7, 2.45 - (i % 8) * 0.7);
      m.rotation.y = Math.PI / 2;
      b.position.copy(m.position).setX(X0 + 0.03);
      b.rotation.y = Math.PI / 2;
      this.scene.add(m);
      this.frames.set(id, m);
    });
    // Миски у двери.
    const bowl = (x: number, c: string) => tint(new THREE.LatheGeometry([[0.001, 0.02], [0.15, 0.02], [0.17, 0.1], [0.19, 0.1], [0.21, 0], [0.001, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 30).translate(3.45, 0, x), C(c));
    this.mesh(merge([bowl(-2.1, '#00a5b8'), bowl(-1.62, '#ff6b1a')]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide }));
    const r = rng(8), bits = [-2.1, -1.62].flatMap((z) => Array.from({ length: 34 }, () => {
      const a = r() * 6.28, d = Math.sqrt(r()) * 0.13;
      return new THREE.SphereGeometry(0.024, 7, 5).scale(1, 0.7, 1).translate(3.45 + Math.cos(a) * d, 0.1 + (0.13 - d) * 0.35, z + Math.sin(a) * d);
    }));
    this.food = this.mesh(merge(bits), new THREE.MeshStandardMaterial({ color: 0x9a5a2a, roughness: 0.9 }));
  }
  bowls(full: boolean) {
    if (this.food) this.food.visible = full;
  }
  /** Картинка вещи для магазина: снимаем её той же сценой, что и комнату. */
  shot(id: ThingId, size = 176) {
    const t = THINGS.find((q) => q.id === id)!, keep = this.friend, obj = this.model(t), s = new THREE.Scene(), box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), q = box.getSize(new THREE.Vector3());
    if (id === 'garland') this.bulbs.length -= 5;
    const mine = this.friend;
    this.friend = keep;
    if (mine && mine !== keep) mine.cat.update(0.016, 0, { steer: 0, speed: 0, boost: 0, air: false, look: 0.5 }), mine.pcat.update(0.016, { speed: 0, steer: 0, brake: false, boost: 0 });
    const r = Math.max(q.x, q.y, q.z) * (id === 'garland' ? 0.34 : 0.62), cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, 60), rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }), sun = new THREE.DirectionalLight(0xfff0dd, 3);
    cam.position.set(c.x + 8, c.y + 5.5, c.z + 11);
    cam.lookAt(c);
    cam.layers.enable(1);
    sun.position.set(3, 8, 6);
    s.add(obj, sun, new THREE.HemisphereLight(0xffffff, 0x554455, 1.5));
    s.environment = this.scene.environment;
    const px = new Uint8Array(size * size * 4), { renderer } = this;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(s, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    renderer.setRenderTarget(null);
    rt.dispose();
    const [cv, g] = canvas(size, size), im = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = ((size - 1 - y) * size + x) * 4, b = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) im.data[b + k] = 255 * (px[a + k] / 255) ** 0.4545;
      im.data[b + 3] = px[a + 3];
    }
    g.putImageData(im, 0, 0);
    return cv;
  }
  /** Повесить находки: что найдено — горит. */
  wall(found: (id: FindId) => boolean) {
    for (const [id, m] of this.frames) {
      const on = found(id), mat = m.material as THREE.MeshBasicMaterial;
      if (m.userData.on === on) continue;
      m.userData.on = on;
      mat.map = plateTexture(id, on);
      mat.color.setScalar(on ? 1.5 : 1);
      mat.needsUpdate = true;
    }
  }

  // --- Вещи
  private model(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
    if (t.good) {
      const o = makeGood(t.good).obj;
      o.scale.setScalar(t.k);
      o.position.y = t.y ?? 0;
      g.add(o);
      // Торшер крупный: в полную силу он слепит.
      if (t.id === 'lamp') o.traverse((q) => q instanceof THREE.Mesh && q.material instanceof THREE.MeshBasicMaterial && (q.material = q.material.clone()).color.multiplyScalar(0.5));
      // Подставка под то, что на пол не ставят.
      if (t.y) {
        const s = t.id === 'cake' ? 0.42 : t.id === 'tv' ? 0.46 : 0.5;
        g.add(new THREE.Mesh(merge([tint(new RoundedBoxGeometry(s * 2, 0.06, s * 1.5, 2, 0.02).translate(0, t.y - 0.03, 0), C('#8a5a30')), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => tint(new THREE.CylinderGeometry(0.03, 0.022, t.y! - 0.05, 8).translate(a * (s - 0.08), (t.y! - 0.05) / 2, b * (s * 0.75 - 0.08)), C('#5c3a1e'))))]), wood));
      }
      if (t.id === 'case') {
        const b = makeGood('case').obj;
        b.scale.setScalar(t.k * 0.86);
        b.position.set(0.03, 0.42, 0);
        b.rotation.y = 0.3;
        g.add(b);
      }
      if (t.id === 'pot') for (const [x, z, c] of [[0.5, 0.2, '#ff6b1a'], [0.42, -0.3, '#19a88f'], [-0.45, 0.28, '#ffd23e']] as const) g.add(new THREE.Mesh(merge([tint(new THREE.CylinderGeometry(0.15, 0.11, 0.08, 24).translate(x, 0.04, z), C(c)), tint(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 24).translate(x, 0.085, z), C('#7a4a22'))]), wood));
    } else if (t.id === 'rug') {
      const rings = [[1.45, '#5a2352'], [1.28, '#e2572a'], [1.0, '#f2c14e'], [0.74, '#1f8f8a'], [0.44, '#5a2352']] as const;
      g.add(new THREE.Mesh(merge(rings.map(([r, c], i) => tint(new THREE.CylinderGeometry(r, r + 0.01, 0.02, 56).translate(0, 0.01 + i * 0.004, 0), C(c)))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    } else if (t.id === 'tree') {
      const rope = C('#c9a26a'), soft = C('#2f8f86'), top = C('#e2572a'), post = (x: number, z: number, h: number, y = 0) => tint(new THREE.CylinderGeometry(0.07, 0.07, h, 16).translate(x, y + h / 2, z), rope), pad = (x: number, y: number, z: number, r: number, c: THREE.Color) => tint(new THREE.CylinderGeometry(r, r, 0.07, 36).translate(x, y, z), c);
      g.add(new THREE.Mesh(merge([tint(new RoundedBoxGeometry(1.15, 0.08, 0.85, 2, 0.03).translate(0, 0.04, 0), soft), post(0.38, 0.16, 0.64), pad(0.38, 0.7, 0.16, 0.32, top), post(-0.3, 0.05, 1.22), pad(-0.3, 1.28, 0.05, 0.33, soft), post(0.1, 0, 1.84), pad(0.1, 1.9, 0, 0.34, top), tint(new THREE.SphereGeometry(0.06, 14, 10).translate(0.56, 0.42, 0.3), C('#ff3fe9'))]), wood));
    } else if (t.id === 'garland') {
      const n = 46, cols = ['#ffb347', '#ff5a8a', '#00e5ff', '#7dff5a', '#ffd23e'];
      const at = (i: number): [number, number, number] => {
        const s = (i / (n - 1)) * (W + D - 0.5), sag = Math.abs(Math.sin((i / (n - 1)) * Math.PI * 7)) * 0.2, y = H - 0.1 - sag;
        return s < D - 0.25 ? [X0 + 0.12, y, D / 2 - 0.2 - s] : [X0 + 0.12 + (s - D + 0.25), y, Z0 + 0.12];
      };
      cols.forEach((c, k) => {
        const m = new THREE.MeshBasicMaterial({ color: col(c, 2.4) });
        m.userData.c = m.color.clone();
        this.bulbs.push(m);
        g.add(new THREE.Mesh(merge(Array.from({ length: n }, (_, i) => i).filter((i) => i % 5 === k).map((i) => new THREE.SphereGeometry(0.038, 10, 8).scale(1, 1.3, 1).translate(...at(i)))), m));
      });
      const line = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3(...at(i)).add(new THREE.Vector3(0, 0.05, 0))));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(line, 220, 0.008, 5), new THREE.MeshStandardMaterial({ color: 0x14161d })));
    } else if (t.id === 'scooter') {
      const pcat = new Pcat('ember'), cat = new Cat();
      g.add(pcat.group, cat.group);
      cat.setMood('happy');
      this.friend = { cat, pcat };
    }
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) (o.castShadow = !(o.material instanceof THREE.MeshBasicMaterial) && t.id !== 'rug'), (o.receiveShadow = true);
    });
    return g;
  }
  put(id: ThingId, now = false) {
    if (this.things.has(id)) return;
    const t = THINGS.find((q) => q.id === id)!, obj = this.model(t);
    obj.position.set(t.x, 0, t.z);
    obj.rotation.y = t.yaw;
    this.scene.add(obj);
    this.things.set(id, { obj, t: now ? 1 : 0 });
    const s = Math.sin(t.yaw), c = Math.cos(t.yaw);
    for (const [x, y, z, yaw] of t.seats) this.seats.push({ x: t.x + x * c + z * s, y: y + (t.y ?? 0) * (t.good ? 1 : 0), z: t.z - x * s + z * c, yaw, floor: false, who: null });
    // Кто сидел там, куда встала вещь, пересаживается.
    for (const k of this.kitties) if (k.seat?.floor && Math.hypot(k.seat.x - t.x, k.seat.z - t.z) < 0.75 && id !== 'rug') k.wait = 0;
    if (!now) for (let i = 0; i < 26; i++) this.fx.emit(t.x + (this.r() - 0.5), 0.1 + this.r() * 0.8, t.z + (this.r() - 0.5), (this.r() - 0.5) * 2, 1 + this.r() * 2, (this.r() - 0.5) * 2, 1.6, 1, 0.35, 0.9, 0.07, 3);
    return t;
  }
  /** Место занято вещью: на голый пол там садиться нельзя. */
  private taken(s: Seat) {
    return s.floor && [...this.things.keys()].some((id) => {
      const t = THINGS.find((q) => q.id === id)!;
      return id !== 'rug' && id !== 'garland' && Math.hypot(s.x - t.x, s.z - t.z) < (id === 'scooter' ? 1.1 : 0.72);
    });
  }

  // --- Коты
  add(id: CatId, how: 'here' | 'enter' | 'gone') {
    if (this.kitties.some((k) => k.id === id)) return;
    const d = LIST.find((q) => q.id === id)!, m = strayModel(d), obj = m.obj;
    obj.scale.setScalar(CAT);
    obj.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = !(o.material instanceof THREE.MeshBasicMaterial);
      o.receiveShadow = true;
      // В комнате света больше, чем на ночной улице: прежний отлив шерсти выбеливал бы котов.
      if (o.material instanceof THREE.MeshPhysicalMaterial) o.material = this.fur ??= Object.assign(o.material.clone(), { sheen: 0.16, envMapIntensity: 0.6 });
    });
    m.head.scale.setScalar(1.14);
    this.scene.add(obj);
    const k: Kitty = { id, obj, head: m.head as THREE.Group, tail: m.tail as THREE.Group, lids: m.head.children.filter((c) => c instanceof THREE.Group), mode: 'gone', seat: null, path: [], yaw: 0, t: 0, wait: 2 + this.r() * 14, sleep: 0, love: 0, hop: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), then: null, phase: this.r() * 400 };
    this.kitties.push(k);
    if (how === 'here') this.settle(k, this.free(), true);
    else if (how === 'enter') this.enter(id);
    obj.visible = how !== 'gone';
  }
  private free() {
    const list = this.seats.filter((s) => !s.who && !this.taken(s)), high = list.filter((s) => !s.floor);
    // Коты любят вещи больше, чем пол.
    const pool = high.length && this.r() < 0.72 ? high : list;
    return pool[Math.floor(this.r() * pool.length)];
  }
  private settle(k: Kitty, s: Seat, now = false) {
    if (k.seat) k.seat.who = null;
    k.seat = s;
    s.who = k.id;
    if (now) {
      k.mode = 'sit';
      k.obj.position.set(s.x, s.y, s.z);
      k.yaw = s.yaw;
      k.hop = 1;
      k.wait = 4 + this.r() * 22;
    } else this.go(k, s, () => ((k.mode = 'sit'), (k.wait = 9 + this.r() * 28)));
  }
  /** Прыжками по полу, а в конце — наверх. */
  private go(k: Kitty, s: { x: number; y: number; z: number }, then: () => void) {
    const p = k.obj.position, a = new THREE.Vector3(p.x, 0, p.z), b = new THREE.Vector3(s.x, 0, s.z);
    k.path = [];
    // Сверху сначала спрыгиваем к середине комнаты.
    if (p.y > 0.2) a.lerp(new THREE.Vector3(0.2, 0, 0.9), 0.3), k.path.push(a.clone());
    const near = b.clone();
    if (s.y > 0.2) near.lerp(new THREE.Vector3(0.2, 0, 0.9), 0.28);
    const n = Math.max(1, Math.round(a.distanceTo(near) / 0.55));
    for (let i = 1; i <= n; i++) k.path.push(a.clone().lerp(near, i / n));
    k.path.push(new THREE.Vector3(s.x, s.y, s.z));
    k.mode = 'walk';
    k.hop = 1;
    k.sleep = 0;
    k.then = then;
  }
  leave(id: CatId) {
    const k = this.kitties.find((q) => q.id === id);
    if (!k) return;
    if (k.seat) (k.seat.who = null), (k.seat = null);
    this.go(k, { x: EXIT[0], y: 0, z: EXIT[1] + 0.1 }, () => ((k.mode = 'gone'), (k.obj.visible = false)));
    k.mode = 'leave';
  }
  enter(id: CatId) {
    const k = this.kitties.find((q) => q.id === id);
    if (!k) return;
    k.obj.visible = true;
    k.obj.position.set(EXIT[0], 0, EXIT[1]);
    this.ajar = Math.max(this.ajar, 0.01);
    this.settle(k, this.free());
    k.mode = 'enter';
  }
  pet(id: CatId) {
    const k = this.kitties.find((q) => q.id === id);
    if (!k || !k.obj.visible) return;
    k.love = 2.4;
    k.wait = Math.max(k.wait, 5);
    const p = k.obj.position;
    for (let i = 0; i < 9; i++) this.fx.emit(p.x + (this.r() - 0.5) * 0.4, p.y + 0.7 + this.r() * 0.2, p.z + 0.1, (this.r() - 0.5) * 0.7, 0.7 + this.r() * 0.6, 0.2, 2.2, 0.5, 1, 1.1, 0.075, -0.2);
  }
  /** Кот под пальцем. */
  pick(x: number, y: number): CatId | 'door' | null {
    const ray = new THREE.Raycaster();
    ray.layers.enable(1);
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    let best: CatId | null = null, bd = 1e9;
    const c = new THREE.Vector3(), q = new THREE.Vector3();
    for (const k of this.kitties) {
      if (!k.obj.visible) continue;
      c.copy(k.obj.position).y += 0.42;
      if (ray.ray.distanceToPoint(c) > 0.48) continue;
      const d = ray.ray.closestPointToPoint(c, q).distanceTo(ray.ray.origin);
      if (d < bd) (bd = d), (best = k.id);
    }
    if (best) return best;
    return this.knocking && ray.intersectObject(this.door, true).length ? 'door' : null;
  }
  /** Где кот на экране: для подписи над ним. */
  spot(id: CatId) {
    const k = this.kitties.find((q) => q.id === id);
    if (!k?.obj.visible) return null;
    const v = k.obj.position.clone().setY(k.obj.position.y + 0.95).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  resize() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), ratio = Math.min(devicePixelRatio, 2);
    this.camera.aspect = w / h;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
  }
  private aim(dt: number) {
    const cam = this.camera, fov = Math.tan((cam.fov * Math.PI) / 360), cover = (this.cover - this.lid) / innerHeight, free = 1 - (this.cover + this.lid) / innerHeight, wide = cam.aspect * (1 - Math.max(0, this.side) / innerWidth), tall = cam.aspect < 0.8;
    // Комната целиком: по ширине на телефоне, по высоте на широком экране.
    const dist = Math.max((tall ? 4.4 : 4.9) / (fov * wide), 3.3 / (fov * Math.max(0.3, free))) * 1.02, a = 0.66 + Math.sin(this.t * 0.07) * 0.05, e = tall ? 0.56 : 0.45;
    this.dist = this.dist ? damp(this.dist, dist, 6, dt) : dist;
    this.shiftY = damp(this.shiftY, cover, 6, dt);
    this.shiftX = damp(this.shiftX, this.side / innerWidth, 6, dt);
    const d = this.dist;
    cam.position.set(Math.sin(a) * Math.cos(e) * d, 1.1 + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
    cam.lookAt(-0.15, 1.1, -0.1);
    cam.far = d + 20;
    cam.setViewOffset(innerWidth, innerHeight, (this.shiftX * innerWidth) / 2, (this.shiftY * innerHeight) / 2, innerWidth, innerHeight);
  }
  update(dt: number) {
    this.t += dt;
    const t = this.t;
    shared.uTime.value = t;
    this.aim(dt);
    for (const [, o] of this.things) {
      if (o.t >= 1) continue;
      o.t = Math.min(1, o.t + dt * 1.9);
      const e = 1 + 2.4 * (o.t - 1) ** 3 + 1.4 * (o.t - 1) ** 2;
      o.obj.scale.setScalar(Math.max(0.01, e));
      o.obj.position.y = (1 - o.t) ** 2 * 1.2;
    }
    let pass = false;
    for (const k of this.kitties) {
      if (!k.obj.visible) continue;
      this.live(k, dt);
      if (Math.hypot(k.obj.position.x - EXIT[0], k.obj.position.z - EXIT[1]) < 0.9 && k.mode !== 'sit') pass = true;
    }
    this.ajar = damp(this.ajar, pass ? 1 : this.knocking ? 0.08 + Math.max(0, Math.sin(t * 9)) * 0.05 : 0, pass ? 9 : 5, dt);
    this.door.rotation.y = -this.ajar * 1.5;
    this.knock.intensity = damp(this.knock.intensity, pass ? 9 : this.knocking ? 5 + Math.sin(t * 5) * 3 : 0, 6, dt);
    const lamp = this.things.has('lamp'), tv = this.things.has('tv');
    this.lampLight.position.set(-3.1, 1.5, -0.1);
    this.lampLight.intensity = damp(this.lampLight.intensity, lamp ? 7 : 0, 3, dt);
    this.tvLight.position.set(-2.5, 1, -1.2);
    this.tvLight.intensity = tv ? 4 + Math.sin(t * 7) * 0.6 + Math.sin(t * 17) * 0.4 : 0;
    this.bulbs.forEach((m, i) => m.color.copy(m.userData.c).multiplyScalar(0.55 + 0.45 * Math.sin(t * 1.6 + i * 1.3)));
    if (this.friend) this.friend.cat.update(dt, t, { steer: 0, speed: 0, boost: 0, air: false, look: Math.sin(t * 0.4) * 0.6 }), this.friend.pcat.update(dt, { speed: 0, steer: 0, brake: false, boost: 0 });
    const c = this.chosen && this.kitties.find((k) => k.id === this.chosen && k.obj.visible);
    this.ring.visible = !!c;
    if (c) this.ring.position.set(c.obj.position.x, (c.seat && c.mode === 'sit' ? c.seat.y : 0) + 0.035, c.obj.position.z), this.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.05);
    this.fx.update(dt, this.renderer.domElement.height * 2.2);
    this.composer.render(dt);
  }
  private live(k: Kitty, dt: number) {
    const o = k.obj, t = this.t + k.phase;
    k.t += dt;
    k.love = Math.max(0, k.love - dt);
    if (k.path.length || k.hop < 1) {
      // Прыжок от точки к точке по дуге.
      if (k.hop >= 1) {
        k.from.copy(o.position);
        k.to.copy(k.path.shift()!);
        k.hop = 0;
      }
      const d = k.from.distanceTo(k.to), up = Math.abs(k.to.y - k.from.y);
      k.hop = Math.min(1, k.hop + dt / clamp(d / 2.6 + up * 0.16, 0.2, 0.75));
      const e = k.hop;
      o.position.lerpVectors(k.from, k.to, e);
      o.position.y += Math.sin(e * Math.PI) * (0.13 + up * 0.45);
      const yaw = Math.atan2(k.to.x - k.from.x, k.to.z - k.from.z);
      if (d > 0.1) k.yaw += Math.atan2(Math.sin(yaw - k.yaw), Math.cos(yaw - k.yaw)) * (1 - Math.exp(-14 * dt));
      o.rotation.set(-Math.cos(e * Math.PI) * 0.22, k.yaw, 0);
      if (k.hop >= 1 && !k.path.length) {
        const f = k.then;
        k.then = null;
        f?.();
      }
    } else if (k.mode === 'sit' && k.seat) {
      const a = k.seat.yaw;
      k.yaw += Math.atan2(Math.sin(a - k.yaw), Math.cos(a - k.yaw)) * (1 - Math.exp(-5 * dt));
      o.rotation.set(0, k.yaw, 0);
      o.position.set(k.seat.x, k.seat.y, k.seat.z);
      k.wait -= dt;
      // То дремлет, то переходит на другое место.
      k.sleep = damp(k.sleep, k.love > 0 ? 0.75 : k.id !== this.chosen && Math.sin(t * 0.11) > 0.6 ? 1 : 0, 2, dt);
      if (k.wait < 0 && k.love <= 0 && k.id !== this.chosen) this.settle(k, this.free());
    }
    const s = k.sleep, br = Math.sin(t * (2.2 - s)) * 0.012;
    o.scale.set(CAT * (1 + s * 0.05), CAT * (1 - s * 0.14 + br), CAT * (1 + s * 0.05));
    k.head.rotation.set(-0.3 + s * 0.62 + Math.sin(t * 0.7) * 0.06, (1 - s) * Math.sin(t * 0.45) * 0.5 + (k.love > 0 ? Math.sin(t * 6) * 0.14 : 0), Math.sin(t * 0.37) * 0.07 + (k.love > 0 ? 0.16 : 0));
    k.tail.rotation.y = Math.sin(t * (k.love > 0 ? 4 : 1.4)) * 0.28 * (1 - s * 0.7);
    const shut = s > 0.5 || Math.sin(t * 1.3) > 0.992 ? 0.1 : 1;
    for (const e of k.lids) e.scale.y = damp(e.scale.y, shut, 16, dt);
  }
}
