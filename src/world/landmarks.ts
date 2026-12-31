import * as THREE from 'three';
import { HEX, PITCH, RIVER_Z, col } from '../config';
import { canvas, canvasTexture } from '../core/util';
import { loft } from '../core/geo';
import { COMMON, glowMaterial, shared } from '../render/glsl';
import type { City } from './city';
import { GLOW } from './facade';
import { catLogo } from './signs';

/** Узнаваемый Краков: Сукенницы, Мариацкий костёл, вавельский дракон, замок за рекой. */
export class Landmarks {
  readonly group = new THREE.Group();
  private train = new THREE.Group();
  private ship = new THREE.Group();
  private dragonHead = new THREE.Group();
  private stone = new THREE.MeshStandardMaterial({ color: 0x2a2430, metalness: 0.25, roughness: 0.6 });

  constructor() {
    this.group.add(this.train, this.ship, this.dragonHead);
  }

  /** Коробки добавляются до сборки города, чтобы попасть в общий вызов отрисовки. */
  static addBoxes(c: City) {
    // Мариацкий костёл: две неравные башни.
    const mx = 46, mz = -46, amber = col(HEX.amber, 1);
    const tower = (x: number, z: number, s: number, h: number) => {
      c.box(x, 0, z, s, h, s, 2, amber, 0, 0, 0.31);
      for (let y = 14; y < h; y += 14) c.box(x, y, z, s + 0.7, 0.5, s + 0.7), c.box(x, y + 0.5, z, s + 0.4, 0.1, s + 0.4, GLOW, new THREE.Color(3, 1.1, 0.2));
      for (const a of [-1, 1]) for (const b of [-1, 1]) c.box(x + (a * s) / 2, 5, z + (b * s) / 2, 0.16, h - 5, 0.16, GLOW, new THREE.Color(2.4, 0.8, 0.12));
    };
    tower(mx - 8, mz, 9, 56);
    tower(mx + 8, mz, 9, 48);
    c.box(mx, 0, mz - 13, 18, 26, 24, 2, amber, 0, 0, 0.7);
    c.map.addBox({ x0: mx - 12.5, x1: mx + 12.5, z0: mz - 25, z1: mz + 4.5, h: 60 });
    // Замок на том берегу.
    const z0 = RIVER_Z + 235;
    c.box(0, 0, z0 + 40, 230, 14, 90, 4);
    const gold = new THREE.Color(3.4, 1.35, 0.3);
    for (const [x, w, h] of [[-70, 60, 30], [0, 70, 24], [68, 52, 34]]) {
      c.box(x, 14, z0 + 30, w, h, 26, 0, col(HEX.amber, 1), 0, 0, 0.2);
      c.box(x, 14 + h, z0 + 30, w + 1.5, 1, 27.5);
      c.box(x, 14 + h, z0 + 16.4, w, 0.5, 0.3, GLOW, gold);
    }
    for (const [x, s, h] of [[-104, 13, 62], [-36, 11, 74], [36, 14, 56], [98, 12, 68]]) {
      c.box(x, 10, z0 + 24, s, h, s, 2, col(HEX.amber, 1), 0, 0, 0.44);
      for (const a of [-1, 1]) c.box(x + (a * s) / 2, 14, z0 + 24 - s / 2, 0.4, h - 4, 0.4, GLOW, gold);
    }
    c.box(0, 13.5, z0 - 5.4, 230, 0.6, 0.4, GLOW, col(HEX.magenta, 2.4));
    // Монорельс над проспектом.
    const X = 2 * PITCH;
    c.box(X, 12.2, 0, 1.1, 1.3, 1500);
    for (const s of [-0.62, 0.62]) c.box(X + s, 12.3, 0, 0.08, 0.1, 1500, GLOW, col(HEX.cyan, 2.2));
    for (let k = -4; k < 4; k++)
      for (const o of [-14, 14]) {
        const z = (k + 0.5) * PITCH + o;
        c.box(X, 0, z, 1.0, 12.2, 1.4);
        c.box(X, 11.3, z, 3.4, 0.9, 1.6);
        for (const s of [-1, 1]) c.box(X + s * 0.52, 0.6, z, 0.05, 1.6, 0.9, GLOW, new THREE.Color(3, 0.9, 0.05));
        c.map.addBox({ x0: X - 0.6, x1: X + 0.6, z0: z - 0.8, z1: z + 0.8, h: 12 });
      }
    c.map.addBox({ x0: -8, x1: 8, z0: -34, z1: 34, h: 12 });
  }

  build() {
    this.clothHall();
    this.spires();
    this.dragon();
    this.monorail();
    this.airship();
  }

  private clothHall() {
    const draw = (w: number, n: number) => {
      const [c, g] = canvas(w, 512);
      g.fillStyle = '#1b141c';
      g.fillRect(0, 0, w, 512);
      const s = w / n;
      for (let i = 0; i < n; i++) {
        const x = i * s;
        const gr = g.createLinearGradient(0, 500, 0, 230);
        gr.addColorStop(0, '#ff9a3c');
        gr.addColorStop(1, '#ff4a12');
        g.fillStyle = gr;
        g.shadowColor = '#ff7a22';
        g.shadowBlur = 24;
        g.beginPath();
        g.moveTo(x + s * 0.16, 512);
        g.lineTo(x + s * 0.16, 360);
        g.arc(x + s / 2, 360, s * 0.34, Math.PI, 0);
        g.lineTo(x + s * 0.84, 512);
        g.fill();
        g.fillStyle = i % 3 ? '#35d6ff' : '#ff3fc0';
        g.shadowColor = g.fillStyle;
        g.fillRect(x + s * 0.36, 150, s * 0.28, 74);
        g.shadowBlur = 0;
        g.fillStyle = '#0c0a10';
        g.fillRect(x + s * 0.48, 380, s * 0.04, 132);
      }
      g.strokeStyle = '#ffb347';
      g.shadowColor = '#ff8a1f';
      g.shadowBlur = 16;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, 246);
      g.lineTo(w, 246);
      for (let i = 0; i <= n * 2; i++) g[i ? 'lineTo' : 'moveTo']((i * s) / 2, i % 2 ? 40 : 92);
      g.stroke();
      return canvasTexture(c);
    };
    const mk = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.6 });
    const long = mk(draw(4096, 17)), short = mk(draw(1024, 4));
    const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 12, 68), [long, long, this.stone, this.stone, short, short]);
    hall.position.y = 6;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 9.2, 5, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1), this.stone);
    roof.scale.set(1.15, 1, 5.1);
    roof.position.y = 14;
    this.group.add(hall, roof);
  }

  private spires() {
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.2, 0.22) });
    const spire = (x: number, y: number, z: number, r: number, h: number) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8).translate(0, h / 2, 0), this.stone));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, Math.hypot(r, h), 5), glow);
        m.position.set((Math.sin(a) * r) / 2, h / 2, (Math.cos(a) * r) / 2);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(a) * r, h, -Math.cos(a) * r).normalize());
        g.add(m);
      }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 10, 8), glow);
      ball.position.y = h;
      g.add(ball);
      g.position.set(x, y, z);
      this.group.add(g);
      return g;
    };
    spire(38, 56, -46, 4.6, 26);
    for (const a of [-1, 1]) for (const b of [-1, 1]) spire(38 + a * 4, 56, -46 + b * 4, 1.1, 9);
    spire(54, 48, -46, 5, 13);
    const z = RIVER_Z + 235 + 24;
    spire(-104, 72, z, 9, 26);
    spire(-36, 84, z, 8, 34);
    spire(36, 66, z, 10, 22);
    spire(98, 78, z, 8.5, 30);
  }

  /** Голографический Смок Вавельский: труба вдоль живой кривой, гребень — шипы по верхнему углу. */
  private dragon() {
    const seg = 220, rad = 16, g = new THREE.BufferGeometry();
    const p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= seg; i++) for (let k = 0; k <= rad; k++) p.push(i / seg, k / rad, 0);
    for (let i = 0; i < seg; i++)
      for (let k = 0; k < rad; k++) {
        const a = i * (rad + 1) + k;
        ix.push(a, a + 1, a + rad + 1, a + 1, a + rad + 2, a + rad + 1);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    const mat = new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec2 vP;
        vec3 path(float u){ float a = u*5.4 + uTime*.22; return vec3(cos(a)*(27.0+5.0*sin(a*2.0+uTime*.3)), 47.0 + 7.0*sin(a*1.7 + uTime*.5) + u*9.0, sin(a)*(27.0+4.0*cos(a*3.0))); }
        void main(){
          float u = position.x, an = position.y*6.28318;
          vec3 c = path(u), t = normalize(path(u+.004) - path(u-.004));
          vec3 s = normalize(cross(vec3(0.0,1.0,0.0), t)), b = cross(t, s);
          float r = 2.7*pow(max(1e-4,sin(3.14159*clamp(u*.86+.02,0.0,1.0))), .75)*(.35+.65*u) + .12;
          float top = pow(max(sin(an),1e-4), 14.0);
          r *= 1.0 + top*(.35 + .95*fract(u*46.0));
          vec3 n = s*cos(an) + b*sin(an);
          vec4 w = vec4(c + n*r, 1.0); vW = w.xyz; vN = n; vP = vec2(u, position.y);
          gl_Position = projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec2 vP; ${COMMON}
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float fr = safePow(1.0 - abs(dot(normalize(vN), V)), 1.6);
          vec2 q = vP*vec2(90.0, 12.0); q.x += .5*mod(floor(q.y),2.0); vec2 f = fract(q)-.5;
          float scale_ = smoothstep(.34,.48,length(f));
          float scan = .6 + .4*sin(vW.y*9.0 - uTime*6.0);
          vec3 col = mix(vec3(.02,.85,1.0), vec3(1.0,.05,.72), smoothstep(.2,.95,vP.x));
          vec3 c = col*(fr*1.5 + scale_*.55 + .10)*scan*(.92+.08*sin(uTime*31.0));
          gl_FragColor = vec4(c*(1.0-atmoFog(distance(vW,cameraPosition))), 1.0);
        }`,
    });
    const body = new THREE.Mesh(g, mat);
    body.frustumCulled = false;
    this.group.add(body);

    const holo = glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW);
      float fr = safePow(1.0-abs(dot(normalize(vN),V)),1.4);
      c = vec3(1.0,.06,.70)*(fr*1.7+.16)*(.65+.35*sin(vW.y*9.0-uTime*6.0));`, {}, { side: THREE.DoubleSide });
    const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 2.6, 0.4) });
    const H = this.dragonHead;
    H.add(new THREE.Mesh(loft([{ z: -2, y: 0, w: 1.3, h: 1.3 }, { z: 0.4, y: 0.4, w: 2.1, h: 1.7 }, { z: 2.6, y: 0.5, w: 1.5, h: 1.1 }, { z: 5.2, y: 0.35, w: 1.15, h: 0.65 }, { z: 6.6, y: 0.45, w: 0.8, h: 0.5 }]), holo));
    const jaw = new THREE.Mesh(loft([{ z: 0, y: -0.9, w: 1.4, h: 0.4 }, { z: 3, y: -1.5, w: 1.0, h: 0.35 }, { z: 5.6, y: -1.9, w: 0.6, h: 0.25 }]), holo);
    H.add(jaw);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.5, 5, 8).translate(0, 2.5, 0), holo);
      horn.position.set(s * 1.1, 1.4, -0.4);
      horn.rotation.set(-1.15, 0, -s * 0.35);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), hot);
      eye.position.set(s * 1.35, 1.25, 2.2);
      const whisker = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.7, 0.4, 6), new THREE.Vector3(s * 3, 1.6, 6), new THREE.Vector3(s * 4.6, 0.4, 2), new THREE.Vector3(s * 5.4, 1.6, -3)]), 24, 0.07, 5), holo);
      H.add(horn, eye, whisker);
    }
    H.scale.setScalar(1.25);
  }

  private path(u: number, t: number, out: THREE.Vector3) {
    const a = u * 5.4 + t * 0.22;
    return out.set(Math.cos(a) * (27 + 5 * Math.sin(a * 2 + t * 0.3)), 47 + 7 * Math.sin(a * 1.7 + t * 0.5) + u * 9, Math.sin(a) * (27 + 4 * Math.cos(a * 3)));
  }

  private monorail() {
    const [c, g] = canvas(1024, 128);
    g.fillStyle = '#0c0f16';
    g.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = i % 5 === 3 ? '#8fe6ff' : '#ffd9a0';
      g.fillRect(24 + i * 82, 26, 62, 46);
    }
    g.fillStyle = HEX.ember;
    g.fillRect(0, 92, 1024, 10);
    const t = canvasTexture(c);
    const side = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.7, metalness: 0.5, roughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x11141b, metalness: 0.8, roughness: 0.3 });
    for (let k = 0; k < 5; k++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3, 17), [side, side, dark, dark, dark, dark]);
      car.position.set(0, 15.1, (k - 2) * 17.6);
      this.train.add(car);
    }
    for (const s of [-1, 1]) {
      const nose = new THREE.Mesh(loft([{ z: 0, y: 15.1, w: 1.45, h: 1.5, n: 6 }, { z: 2.6, y: 14.8, w: 1.2, h: 1.1, n: 4 }, { z: 4.2, y: 14.3, w: 0.6, h: 0.5, n: 3 }]), dark);
      nose.position.z = s * 43.7;
      if (s < 0) nose.rotation.y = Math.PI;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 0.2), new THREE.MeshBasicMaterial({ color: s > 0 ? new THREE.Color(9, 8, 6) : new THREE.Color(8, 0.5, 0.2) }));
      lamp.position.set(0, 14.6, s * 47.4);
      this.train.add(nose, lamp);
    }
    this.train.position.x = 2 * PITCH;
  }

  /** Рекламный дирижабль BEZPOSREDNIK. */
  private airship() {
    const hull = new THREE.Mesh(loft([{ z: -24, y: 0, w: 0.4, h: 0.4, n: 2 }, { z: -17, y: 0, w: 4.4, h: 4.2, n: 2 }, { z: -2, y: 0, w: 7, h: 6.6, n: 2 }, { z: 13, y: 0, w: 5.6, h: 5.2, n: 2 }, { z: 22, y: 0, w: 0.5, h: 0.5, n: 2 }], 36, 8), new THREE.MeshStandardMaterial({ color: 0x20222c, metalness: 0.7, roughness: 0.35 }));
    this.ship.add(hull);
    const [c, g] = canvas(1024, 512);
    const gr = g.createLinearGradient(0, 0, 1024, 0);
    gr.addColorStop(0, '#2b0a3d');
    gr.addColorStop(1, '#06283c');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    catLogo(g, 230, 250, 150, HEX.orange);
    g.font = '800 88px "Tektur Variable", sans-serif';
    g.textBaseline = 'middle';
    g.fillStyle = HEX.orange;
    g.fillText('BEZ', 440, 160);
    g.fillText('POSREDNIK', 440, 260, 560);
    g.fillStyle = HEX.cyan;
    g.font = '700 50px "Tektur Variable", sans-serif';
    g.fillText('5 MINUT · 0 POŚREDNIKÓW', 440, 360, 560);
    const t = canvasTexture(c);
    const scr = new THREE.ShaderMaterial({
      uniforms: { ...shared, tMap: { value: t } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform sampler2D tMap; uniform float uTime; ${COMMON}
        void main(){ vec3 c = texture2D(tMap,vUv).rgb*1.9*(.8+.2*sin(vUv.y*220.0-uTime*6.0)); gl_FragColor=vec4(atmoApply(c,vW,cameraPosition),1.0); }`,
    });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 10), scr);
      m.position.set(s * 7.4, -0.4, -1);
      m.rotation.y = (s * Math.PI) / 2;
      this.ship.add(m);
    }
    for (const a of [0, 1, 2, 3]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 5), hullMat);
      f.position.set(Math.sin((a * Math.PI) / 2 + 0.78) * 4, Math.cos((a * Math.PI) / 2 + 0.78) * 4, -19);
      f.rotation.z = -((a * Math.PI) / 2 + 0.78);
      this.ship.add(f);
    }
    const strip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 48).scale(7.15, 6.75, 5), new THREE.MeshBasicMaterial({ color: col(HEX.magenta, 3) }));
    strip.position.z = 11.4;
    strip.scale.setScalar(0.86);
    this.ship.add(strip);
  }

  update(t: number) {
    this.train.position.z = ((t * 24 + 400) % 1500) - 750;
    const a = t * 0.02 + 0.5;
    this.ship.position.set(Math.cos(a) * 150, 78 + Math.sin(t * 0.2) * 2, Math.sin(a) * 150);
    this.ship.rotation.y = -a;
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    this.path(1, t, v);
    this.path(1.03, t, w);
    this.dragonHead.position.copy(v);
    this.dragonHead.lookAt(w);
  }
}
const hullMat = new THREE.MeshStandardMaterial({ color: 0x20222c, metalness: 0.7, roughness: 0.35 });
