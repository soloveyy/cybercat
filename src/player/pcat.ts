import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HEX, neonMat } from '../config';
import { canvas, canvasTexture } from '../core/util';
import { bake, loft } from '../core/geo';
import { glowMaterial } from '../render/glsl';
import { catLogo } from '../world/signs';
import { armorMaterial } from './materials';
import { buildKit, buildRim, buildUpgrades } from './kits';
import { drawSticker, LIGHTS, type Look, STICKERS_MAX, STOCK } from './looks';
import { LIVERY, PAINTS } from './paints';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const glow = neonMat;
const CYAN = new THREE.Color(HEX.cyan);

/** Макси-скутер CE-86 «PCAT»: собственный дизайн, фары — кошачьи глаза, сзади кофр службы. */
export class Pcat {
  readonly group = new THREE.Group();
  readonly bars = new THREE.Group();
  readonly tailLight = new THREE.Vector3(0, 0.72, -1.0);
  private wheels: THREE.Group[] = [];
  private brake = new THREE.MeshBasicMaterial();
  private flames: THREE.Mesh[] = [];
  private flameMat: THREE.ShaderMaterial;
  private rimMat = new THREE.MeshBasicMaterial();

  private body: THREE.MeshPhysicalMaterial;
  private trimMat: THREE.MeshPhysicalMaterial;
  private seamMat = new THREE.MeshBasicMaterial();
  private logoMat!: THREE.MeshBasicMaterial;
  readonly seamCol = new THREE.Color();
  /** Свет под скутером и на ободах. */
  readonly glowCol = new THREE.Color();
  private lightId = STOCK.light;
  private mats!: Record<'paint' | 'panel' | 'trim' | 'dark' | 'chrome' | 'seam' | 'light', THREE.Material>;
  /** Сменные части: диски, обвес на раме и на руле, наклейки. */
  private rims: THREE.Group[] = [];
  private kit = new THREE.Group();
  private kitBars = new THREE.Group();
  private decals = new THREE.Group();
  private worn = '';
  private hue = 0;

  constructor(look = 'ember', private brand: [string, string, string] = ['BEZPOSREDNIK', 'DIRECT DELIVERY · NO MIDDLEMEN', HEX.ember], private custom = false) {
    const paint = (this.body = new THREE.MeshPhysicalMaterial({ color: 0x0c0d11, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }));
    const panel = armorMaterial(1.2, 1.4, 5, 5);
    const orange = (this.trimMat = new THREE.MeshPhysicalMaterial({ color: HEX.ember, metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.1 }));
    const dark = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, metalness: 0.6, roughness: 0.5 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x8b8f98, metalness: 1, roughness: 0.22 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x121215, metalness: 0.05, roughness: 0.62 });
    const seam = this.seamMat, cyan = glow(HEX.cyan, 3.2);
    this.mats = { paint, panel, trim: orange, dark, chrome, seam, light: this.rimMat };
    const G = this.group;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = G, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      p.add(o);
      return o;
    };
    const tube = (pts: THREE.Vector3[], r: number, m: THREE.Material, p: THREE.Object3D = G) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, r, 8), m, p);
    const both = (f: (s: number) => void) => (f(-1), f(1));

    // --- Обтекатель и щиток ---
    add(loft([{ z: 0.93, y: 0.63, w: 0.05, h: 0.035, n: 2.2, a: -12 }, { z: 0.86, y: 0.66, w: 0.15, h: 0.1, a: -10 }, { z: 0.72, y: 0.71, w: 0.225, h: 0.175, a: -8 }, { z: 0.55, y: 0.735, w: 0.262, h: 0.23, a: -6 }, { z: 0.42, y: 0.72, w: 0.27, h: 0.25, n: 3 }, { z: 0.34, y: 0.69, w: 0.24, h: 0.24, n: 3 }], 36, 6), paint);
    add(loft([{ z: 0.4, y: 0.82, w: 0.23, h: 0.09, a: 90, n: 3.4 }, { z: 0.44, y: 0.62, w: 0.27, h: 0.085, a: 90, n: 3.6 }, { z: 0.44, y: 0.42, w: 0.255, h: 0.08, a: 90, n: 3.6 }, { z: 0.36, y: 0.26, w: 0.2, h: 0.09, a: 80, n: 3.4 }], 32, 5), panel);
    // Клюв с оранжевым акцентом.
    add(loft([{ z: 0.95, y: 0.6, w: 0.03, h: 0.018 }, { z: 0.84, y: 0.565, w: 0.13, h: 0.032 }, { z: 0.66, y: 0.545, w: 0.2, h: 0.04 }, { z: 0.5, y: 0.54, w: 0.225, h: 0.05 }], 28, 5), orange);

    // --- Пол, центральный тоннель, хвост ---
    add(loft([{ z: 0.42, y: 0.29, w: 0.2, h: 0.07, n: 4 }, { z: 0.1, y: 0.27, w: 0.27, h: 0.06, n: 5 }, { z: -0.2, y: 0.29, w: 0.24, h: 0.08, n: 4 }, { z: -0.42, y: 0.34, w: 0.18, h: 0.08, n: 3 }], 32, 4), panel);
    add(loft([{ z: 0.42, y: 0.5, w: 0.1, h: 0.16 }, { z: 0.22, y: 0.43, w: 0.095, h: 0.13 }, { z: 0.02, y: 0.45, w: 0.11, h: 0.15 }, { z: -0.14, y: 0.52, w: 0.15, h: 0.17 }], 28, 5), paint);
    add(loft([{ z: 0.0, y: 0.45, w: 0.13, h: 0.16, a: 10 }, { z: -0.18, y: 0.5, w: 0.2, h: 0.18, a: 6 }, { z: -0.45, y: 0.56, w: 0.215, h: 0.155 }, { z: -0.75, y: 0.655, w: 0.17, h: 0.105, a: -6 }, { z: -0.98, y: 0.735, w: 0.085, h: 0.05, a: -10 }, { z: -1.06, y: 0.765, w: 0.03, h: 0.02 }], 36, 6), paint);
    both((s) => {
      add(loft([{ z: 0.02, y: 0.4, w: 0.03, h: 0.05 }, { z: -0.25, y: 0.46, w: 0.05, h: 0.09 }, { z: -0.6, y: 0.57, w: 0.045, h: 0.06 }, { z: -0.95, y: 0.7, w: 0.015, h: 0.02 }], 20, 5), orange, G, s * 0.185);
      tube([V(s * 0.225, 0.36, 0.05), V(s * 0.262, 0.44, -0.28), V(s * 0.238, 0.6, -0.62), V(s * 0.09, 0.765, -1.02)], 0.0065, seam);
      tube([V(s * 0.07, 0.685, 0.93), V(s * 0.215, 0.74, 0.76), V(s * 0.272, 0.82, 0.52), V(s * 0.24, 0.93, 0.38)], 0.006, seam);
      tube([V(s * 0.262, 0.62, 0.47), V(s * 0.268, 0.44, 0.47), V(s * 0.215, 0.27, 0.39), V(s * 0.275, 0.262, 0.12), V(s * 0.235, 0.3, -0.24)], 0.006, seam);
    });
    // Сиденье.
    add(loft([{ z: 0.05, y: 0.655, w: 0.06, h: 0.03 }, { z: -0.08, y: 0.685, w: 0.13, h: 0.05 }, { z: -0.3, y: 0.7, w: 0.175, h: 0.055 }, { z: -0.44, y: 0.745, w: 0.165, h: 0.065 }, { z: -0.7, y: 0.765, w: 0.13, h: 0.045 }, { z: -0.84, y: 0.785, w: 0.06, h: 0.02 }], 28, 5), leather);

    // --- Колёса ---
    for (const z of [0.74, -0.7]) {
      const w = new THREE.Group(), R = 0.265;
      w.add(new THREE.Mesh(new THREE.TorusGeometry(R - 0.06, 0.068, 16, 48).rotateY(Math.PI / 2).scale(1.05, 1, 1), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.7 })));
      both((s) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.0075, 8, 48).rotateY(Math.PI / 2), this.rimMat);
        ring.position.x = s * 0.056;
        w.add(ring);
      });
      w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.13, 20).rotateZ(Math.PI / 2), chrome));
      const rim = new THREE.Group();
      this.rims.push(rim);
      w.add(rim);
      buildRim(rim, STOCK.rims, this.mats);
      w.position.set(0, R, z);
      this.wheels.push(w);
      if (z < 0) G.add(w);
    }
    // Маятник, мотор, выхлоп с турбинами.
    add(new RoundedBoxGeometry(0.09, 0.15, 0.5, 3, 0.03), dark, G, 0.115, 0.31, -0.5).rotation.x = 0.06;
    add(loft([{ z: -0.18, y: 0.27, w: 0.05, h: 0.05 }, { z: -0.45, y: 0.3, w: 0.062, h: 0.068 }, { z: -0.88, y: 0.4, w: 0.068, h: 0.075 }, { z: -0.95, y: 0.415, w: 0.05, h: 0.055 }], 24, 4), chrome, G, -0.17);
    add(loft([{ z: -0.42, y: 0.335, w: 0.04, h: 0.03 }, { z: -0.65, y: 0.385, w: 0.05, h: 0.035 }, { z: -0.8, y: 0.42, w: 0.035, h: 0.02 }], 20, 4), dark, G, -0.2);
    both((s) => {
      tube([V(s * 0.15, 0.62, -0.62), V(s * 0.12, 0.34, -0.72)], 0.018, chrome);
    });
    add(loft([{ z: -0.42, y: 0.52, w: 0.07, h: 0.03 }, { z: -0.7, y: 0.565, w: 0.085, h: 0.02 }, { z: -0.96, y: 0.44, w: 0.07, h: 0.018, a: 50 }], 20, 5), dark);

    // --- Рулевая часть ---
    const B = this.bars, pivot = V(0, 0.72, 0.5);
    B.position.copy(pivot);
    G.add(B);
    const rel = (x: number, y: number, z: number) => V(x, y - pivot.y, z - pivot.z);
    const front = this.wheels[0];
    front.position.sub(pivot);
    B.add(front);
    both((s) => {
      tube([rel(s * 0.095, 0.265, 0.74), rel(s * 0.095, 0.66, 0.56)], 0.022, chrome, B);
      tube([rel(s * 0.05, 0.95, 0.34), rel(s * 0.16, 1.0, 0.31), rel(s * 0.24, 0.99, 0.29)], 0.016, dark, B);
      const grip = add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 14).rotateZ(Math.PI / 2), leather, B);
      grip.position.copy(rel(s * 0.31, 0.988, 0.285));
      const tip = add(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 14).rotateZ(Math.PI / 2), seam, B);
      tip.position.copy(rel(s * 0.398, 0.988, 0.285));
      // Зеркала-уши.
      tube([rel(s * 0.2, 1.0, 0.31), rel(s * 0.27, 1.1, 0.36), rel(s * 0.36, 1.15, 0.36)], 0.009, dark, B);
      const ear = new THREE.Shape([new THREE.Vector2(-0.06, 0), new THREE.Vector2(0, 0.115), new THREE.Vector2(0.06, 0), new THREE.Vector2(0, -0.018)]);
      const m = add(new THREE.ExtrudeGeometry(ear, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 2 }), paint, B);
      m.position.copy(rel(s * 0.385, 1.13, 0.355));
      m.rotation.z = -s * 0.35;
      const gl = add(new THREE.ShapeGeometry(ear).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x334455, metalness: 1, roughness: 0.05 }), B);
      gl.position.copy(rel(s * 0.385, 1.13, 0.345));
      gl.rotation.z = -s * 0.35;
    });
    const fender = loft([{ z: 1.0, y: 0.47, w: 0.05, h: 0.012, a: 40 }, { z: 0.86, y: 0.555, w: 0.085, h: 0.02, a: 18 }, { z: 0.7, y: 0.57, w: 0.09, h: 0.022, a: -6 }, { z: 0.52, y: 0.49, w: 0.075, h: 0.02, a: -40 }], 20, 5).translate(0, -pivot.y, -pivot.z);
    add(fender, orange, B);

    // Приборка-голограмма.
    const dash = add(new RoundedBoxGeometry(0.24, 0.12, 0.03, 3, 0.014), dark, B);
    dash.position.copy(rel(0, 1.0, 0.37));
    dash.rotation.x = -0.75;
    const [dc, dg] = canvas(256, 128);
    dg.fillStyle = '#021018';
    dg.fillRect(0, 0, 256, 128);
    dg.strokeStyle = HEX.cyan;
    dg.lineWidth = 6;
    dg.beginPath();
    dg.arc(70, 78, 48, Math.PI * 0.85, Math.PI * 1.9);
    dg.stroke();
    dg.strokeStyle = HEX.ember;
    dg.beginPath();
    dg.moveTo(140, 100);
    dg.lineTo(170, 60);
    dg.lineTo(200, 74);
    dg.lineTo(236, 30);
    dg.stroke();
    const scr = add(new THREE.PlaneGeometry(0.21, 0.095), new THREE.MeshBasicMaterial({ map: canvasTexture(dc), color: new THREE.Color(2.6, 2.6, 2.6) }), dash, 0, 0, -0.0165);
    scr.rotation.y = Math.PI;

    // Ветровой щиток.
    const ws = new THREE.CylinderGeometry(0.17, 0.25, 0.2, 24, 1, true, -0.85, 1.7);
    const shield = add(ws, new THREE.MeshPhysicalMaterial({ color: 0x0a2a38, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }), G, 0, 0.985, 0.36);
    shield.rotation.x = -0.62;
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.0035, 6, 24, 1.7).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 + 0.85), cyan);
    edge.position.y = 0.1;
    shield.add(edge);

    // --- Фары: кошачьи глаза ---
    both((s) => {
      const e = new THREE.Shape();
      e.moveTo(-0.062, -0.006);
      e.quadraticCurveTo(-0.01, 0.05, 0.075, 0.042);
      e.quadraticCurveTo(0.045, -0.03, -0.062, -0.006);
      const lens = add(new THREE.ExtrudeGeometry(e, { depth: 0.02, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 3.4, 2.0) }), G, s * 0.108, 0.692, 0.882);
      lens.scale.set(s * 1.45, 1.45, 1);
      (lens.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
      lens.rotation.set(-0.42, s * 0.72, 0);
      tube([V(s * 0.03, 0.745, 0.835), V(s * 0.12, 0.775, 0.775), V(s * 0.205, 0.81, 0.675)], 0.006, cyan);
    });
    both((s) => {
      const badge = this.logoMesh('#ffffff', 0.05);
      badge.position.set(s * 0.274, 0.655, 0.5);
      badge.rotation.y = (s * Math.PI) / 2;
      G.add(badge);
    });

    // --- Задний фонарь ---
    const tl = add(loft([{ z: 0, y: 0, w: 0.115, h: 0.013, n: 4 }, { z: 0.03, y: 0, w: 0.115, h: 0.013, n: 4 }], 20, 1), this.brake, G, 0, 0.745, -1.05);
    tl.rotation.x = 0.1;
    both((s) => {
      const ear = add(new THREE.ConeGeometry(0.02, 0.05, 3), this.brake, G, s * 0.092, 0.778, -1.045);
      ear.scale.z = 0.4;
    });

    this.buildCase(add);

    // Пламя выхлопа.
    this.flameMat = glowMaterial(/* glsl */ `
      float l = 1.0 - vUv.y; float n = texture2D(tNoise, vec2(vUv.x*.6, vUv.y*.5 - uTime*2.6)).r;
      vec3 V = normalize(cameraPosition - vW); float core = safePow(abs(dot(normalize(vN),V)), 1.5);
      c = mix(vec3(.1,.7,2.4), vec3(3.4,1.0,.15), smoothstep(.0,.55,l)) * core * smoothstep(1.0,.1,l + n*.5) * 3.2 * uPow;`, { uPow: { value: 0 } }, { side: THREE.DoubleSide });
    for (const [x, y, z, r] of [[-0.17, 0.418, -0.96, 0.05]] as const) {
      const f = add(new THREE.ConeGeometry(r, 1, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), this.flameMat, G, x, y, z);
      f.rotation.x = 0.12;
      this.flames.push(f);
    }
    // Чужие скутеры не переодеваются: их диски вклеиваем в колесо.
    this.wheels.forEach((w, i) => bake(w, custom ? [this.rims[i]] : []));
    if (custom) {
      G.add(this.kit, this.decals);
      B.add(this.kitBars);
    }
    bake(B, [...this.wheels, this.kitBars]);
    bake(G, [B, ...this.wheels, ...this.flames, this.kit, this.decals]);
    G.traverse((o) => (o.frustumCulled = false));
    this.setPaint(look);
  }

  setPaint(id: string) {
    const p = PAINTS[id] ?? LIVERY[id] ?? PAINTS.ember;
    this.body.color.set(p.body);
    this.body.metalness = p.metal;
    this.trimMat.color.set(p.trim);
    this.seamCol.set(p.seam);
    this.seamMat.color.copy(this.seamCol).multiplyScalar(3.4);
    this.logoMat.color.set(p.trim).multiplyScalar(1.7);
  }

  /** Переодеть скутер: обвес, диски, подсветка, наклейки и то, что видно от улучшений. */
  setLook(l: Look, lv: Record<string, number>) {
    this.lightId = l.light;
    const key = JSON.stringify([l.kit, l.rims, l.stickers, lv]);
    if (!this.custom || key === this.worn) return;
    this.worn = key;
    const wipe = (o: THREE.Object3D) => {
      for (const c of [...o.children]) if (c instanceof THREE.Mesh) c.geometry.dispose(), c.removeFromParent();
    };
    for (const r of this.rims) wipe(r), buildRim(r, l.rims, this.mats), bake(r);
    wipe(this.kit), wipe(this.kitBars);
    buildKit(l.kit, this.kit, this.kitBars, this.mats);
    buildUpgrades(lv, this.kit, this.kitBars, this.mats);
    bake(this.kit), bake(this.kitBars);
    this.stick(l.stickers);
  }
  private stickerTex: THREE.CanvasTexture[] = [];
  /** Наклейки по углам кофра, сзади и с боков. */
  private stick(ids: string[]) {
    for (const c of [...this.decals.children] as THREE.Mesh[]) c.geometry.dispose(), (c.material as THREE.Material).dispose(), c.removeFromParent();
    for (const t of this.stickerTex.splice(0)) t.dispose();
    if (!ids.length) return;
    const W = 0.425, H = 0.295, D = 0.325, spot = [[0.165, 0.2, -0.22], [0.845, 0.8, 0.16], [0.845, 0.2, 0.2], [0.165, 0.8, -0.12]];
    const sheet = (w: number) => {
      const [c, g] = canvas(1024, 712), px = 712 / H;
      ids.slice(0, STICKERS_MAX).forEach((id, k) => drawSticker(g, id, spot[k][0] * 1024, spot[k][1] * 712, 0.052 * px, spot[k][2], (1024 / w) / px));
      const t = canvasTexture(c);
      this.stickerTex.push(t);
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.4, transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
    };
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), sheet(W));
    back.position.set(0, 1.004, -1.0045);
    back.rotation.y = Math.PI;
    this.decals.add(back);
    const m = sheet(D);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(D, H), m);
      p.position.set(s * 0.2545, 1.004, -0.8);
      p.rotation.y = (s * Math.PI) / 2;
      this.decals.add(p);
    }
  }

  private logoMesh(hex: string, r: number) {
    const [c, g] = canvas(256, 256);
    catLogo(g, 128, 140, 100, hex);
    const t = canvasTexture(c);
    this.logoMat ??= new THREE.MeshBasicMaterial({ map: t, transparent: true });
    return new THREE.Mesh(new THREE.PlaneGeometry(r * 2.56, r * 2.56), this.logoMat);
  }

  /** Кофр по эскизу рюкзака: логотип, шевроны, светоотражающая полоса. */
  private buildCase(add: (g: THREE.BufferGeometry, m: THREE.Material, p?: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Mesh) {
    const C = new THREE.Group();
    C.position.set(0, 1.03, -0.8);
    this.group.add(C);
    const shell = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.45, roughness: 0.42 });
    const edge = new THREE.MeshStandardMaterial({ color: 0x1c1d22, metalness: 0.8, roughness: 0.34 });
    const W = 0.5, H = 0.43, D = 0.4;
    add(new RoundedBoxGeometry(W, H, D, 5, 0.035), shell, C);
    for (const y of [-H / 2 + 0.03, H / 2 - 0.085]) add(new RoundedBoxGeometry(W + 0.022, 0.035, D + 0.022, 3, 0.012), edge, C, 0, y, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) add(new RoundedBoxGeometry(0.045, H + 0.012, 0.045, 3, 0.014), edge, C, x * (W / 2 - 0.012), 0, z * (D / 2 - 0.012));
    add(new THREE.TorusGeometry(0.075, 0.013, 8, 24, Math.PI), edge, C, 0, H / 2, 0);
    add(new THREE.BoxGeometry(0.3, 0.012, 0.012), glow(HEX.ember, 4.5), C, 0, H / 2 - 0.034, -D / 2 - 0.004);
    for (const x of [-1, 1]) add(new THREE.BoxGeometry(0.01, 0.07, 0.012), glow(HEX.ember, 4), C, x * (W / 2 + 0.004), 0.05, -D / 2 + 0.03);

    const art = (side: boolean) => {
      const [c, g] = canvas(1024, 880);
      g.fillStyle = '#131418';
      g.fillRect(0, 0, 1024, 880);
      g.globalAlpha = 0.35;
      for (let i = 0; i < 260; i++) {
        g.fillStyle = i % 2 ? '#26272d' : '#07070a';
        g.fillRect((i * 397) % 1024, (i * 631) % 880, 4 + ((i * 7) % 40), 2);
      }
      g.globalAlpha = 1;
      g.fillStyle = this.brand[2];
      for (const s of [0, 1])
        for (let k = 0; k < 3; k++) {
          const x = s ? 1024 - 70 : 70, y = 90 + k * 78, d = s ? -1 : 1;
          g.beginPath();
          g.moveTo(x - d * 22, y);
          g.lineTo(x + d * 58, y + 44);
          g.lineTo(x + d * 58, y + 88);
          g.lineTo(x - d * 22, y + 44);
          g.fill();
        }
      catLogo(g, 512, 235, 150, this.brand[2], '#131418');
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 132px "Tektur Variable", sans-serif';
      g.fillText(side ? 'CE-86' : this.brand[0], 512, 505, 920);
      g.fillRect(90, 588, 844, 7);
      g.font = '700 62px "Tektur Variable", sans-serif';
      g.fillText(side ? 'BORN TO DELIVER' : this.brand[1], 512, 652, 880);
      g.fillStyle = '#8f9299';
      g.fillRect(0, 730, 1024, 44);
      return canvasTexture(c);
    };
    const decal = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.45 });
    const back = add(new THREE.PlaneGeometry(W - 0.075, H - 0.135), decal(art(false)), C, 0, -0.026, -D / 2 - 0.0025);
    back.rotation.y = Math.PI;
    const sideTex = decal(art(true));
    for (const s of [-1, 1]) {
      const p = add(new THREE.PlaneGeometry(D - 0.075, H - 0.135), sideTex, C, s * (W / 2 + 0.0025), -0.026, 0);
      p.rotation.y = (s * Math.PI) / 2;
    }
    // Багажник под кофром.
    add(new RoundedBoxGeometry(0.3, 0.03, 0.4, 2, 0.01), edge, this.group, 0, 0.8, -0.78);
  }

  update(dt: number, s: { speed: number; steer: number; brake: boolean; boost: number }) {
    for (const w of this.wheels) w.rotation.x += (s.speed / 0.265) * dt;
    this.bars.rotation.y = -s.steer * 0.16;
    this.brake.color.setRGB(s.brake ? 11 : 4, s.brake ? 0.7 : 0.25, 0.12);
    const hex = LIGHTS[this.lightId]?.hex;
    this.hue = (this.hue + dt * 0.12) % 1;
    if (hex === 'prism') this.glowCol.setHSL(this.hue, 1, 0.55);
    else if (hex) this.glowCol.set(hex);
    else this.glowCol.copy(this.seamCol);
    this.rimMat.color.copy(this.glowCol).lerp(CYAN, s.boost).multiplyScalar(3.2);
    this.flameMat.uniforms.uPow.value = s.boost;
    for (const f of this.flames) f.scale.set(1 + s.boost * 0.5, 1 + s.boost * 0.5, 0.05 + s.boost * (1.0 + Math.random() * 0.25));
  }
}
