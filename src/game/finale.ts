import * as THREE from 'three';
import { PITCH, RIVER_Z } from '../config';
import { clamp, damp, lerp, smooth, wrapAngle } from '../core/util';
import { glowMaterial } from '../render/glsl';
import type { Ramp } from '../world/map';
import type { Game } from './ctx';
import type { Drones } from './drones';
import { Beacon, type Stop } from './orders';
import { Overseer } from './overseer';
import { persist, save } from './save';

export type Phase = 'off' | 'hunt' | 'final' | 'jump' | 'won';
interface Rocket { obj: THREE.Group; ring: THREE.Mesh; k: { value: number }; a: THREE.Vector3; m: THREE.Vector3; b: THREE.Vector3; t: number; dur: number; on: boolean }
interface Fire { obj: THREE.Group; k: { value: number }; t: number; x: number; z: number; yaw: number; c: number; half: number; on: boolean }
interface Blast { obj: THREE.Mesh; k: { value: number }; p: { value: number }; t: number }

/** Погоня идёт через все районы по кругу: комбинат, Казимеж, холмы Подгужа, старый город. */
const WAY: [number, number][] = [[3, -2], [3, 2], [-2, 3], [-2, -1]];
const RAMP: Ramp = { x: 0, z: 318, yaw: 0, len: 31, w: 9, h: 9 };
/** Полёт через Вислу: время и точка посадки на террасе замка. */
const FLY = 5.2, LAND = { y: 14, z: RIVER_Z + 240 }, LIFE = 9, OPEN = 6.5;
const SAY = ['ZOFIA: “That was company property.”', 'ZOFIA: “Recalculating. Adding fire.”', 'ZOFIA: “Courier, please. Think of the paperwork.”'];

/** Финал: дрон-надзиратель гонит кота через город, пока тот не прыгнет через Вислу. */
export class Finale {
  readonly group = new THREE.Group();
  readonly boss = new Overseer();
  phase: Phase = 'off';
  /** Не свободная смена или урок: финала нет. */
  off = false;
  /** Замедление времени в прыжке. */
  rate = 1;
  time = 0;
  lives = 5;
  shields = 3;
  onStart: () => void = () => {};
  onWin: (time: number, first: boolean) => void = () => {};
  onLose: () => void = () => {};
  private max = 5;
  private way = 0;
  private mode: 'come' | 'fire' | 'open' | 'reel' = 'come';
  private modeT = 0;
  private left = 0;
  private walls = 0;
  private shotT = 0;
  private hack = 0;
  private hackT = 0;
  private open = 0;
  private safe = 0;
  private jt = 0;
  private dead = false;
  private missed = false;
  private clearT = 0;
  private v = new THREE.Vector3();
  private rockets: Rocket[] = [];
  private fires: Fire[] = [];
  private blasts: Blast[] = [];
  private laser: THREE.Mesh;
  private laserT = 0;
  private laserF: Fire | null = null;
  private ramp = new THREE.Group();
  private beacon = new Beacon();
  private spot: Stop;

  constructor(private g: Game, private drones: Drones) {
    this.group.add(this.boss.obj, this.boss.junk, this.ramp, this.beacon.group);
    for (let i = 0; i < 8; i++) this.rockets.push(this.rocket());
    for (let i = 0; i < 3; i++) this.fires.push(this.fire());
    for (let i = 0; i < 5; i++) this.blasts.push(this.blast());
    this.laser = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.05, 1, 10, 1, true).translate(0, 0.5, 0), glowMaterial('c = vec3(9.0,1.1,.3)*(.7+.3*sin(vUv.y*70.0-uTime*60.0));', {}, { side: THREE.DoubleSide }));
    this.laser.frustumCulled = false;
    this.laser.visible = false;
    this.group.add(this.laser);
    this.buildRamp();
    // Место вызова: площадка у Старого города.
    this.spot = { x: -PITCH * 1.5, z: -PITCH - 6, a: [-2, -1], b: [-1, -1], side: [0, 1], name: 'OVERSEER' };
    this.beacon.group.visible = false;
    this.boss.splash = (x, z, big) => this.splash(x, z, big);
  }

  // ---------- модели ----------
  private rocket(): Rocket {
    const obj = new THREE.Group(), k = { value: 0 };
    const shell = new THREE.MeshStandardMaterial({ color: 0x2a2d36, metalness: 0.8, roughness: 0.3 });
    obj.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.1, 10).rotateX(Math.PI / 2), shell), new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 10).rotateX(Math.PI / 2).translate(0, 0, 0.75), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.2) })));
    obj.add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.8, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.4), glowMaterial('c = vec3(6.0,2.4,.5)*pow(vUv.y < .99 ? 1.0-vUv.y : 0.0, 1.4)*2.0;', {}, { side: THREE.DoubleSide })));
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), glowMaterial(/* glsl */ `
      vec2 q = (vUv-.5)*2.0; float r = length(q), a = atan(q.y,q.x);
      float edge = smoothstep(.05,.0,abs(r-.86)), dash = step(.35, fract(a*2.546 + uTime*.8));
      float fill = smoothstep(.02,-.02, r-.86*uK), cross_ = (smoothstep(.03,.0,abs(q.x))+smoothstep(.03,.0,abs(q.y)))*step(.55,r)*step(r,1.0);
      c = vec3(3.4,.18,.08)*(edge*dash*1.5 + fill*(.22+.35*uK) + smoothstep(.04,.0,abs(r-.86*uK))*1.4 + cross_)*step(r,1.0)*(.75+.25*sin(uTime*26.0));`, { uK: k }));
    obj.visible = ring.visible = false;
    this.group.add(obj, ring);
    return { obj, ring, k, a: new THREE.Vector3(), m: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, dur: 1, on: false };
  }
  private fire(): Fire {
    const obj = new THREE.Group(), k = { value: 0 }, half = 6.3;
    const flame = glowMaterial(/* glsl */ `
      vec2 p = vec2(vUv.x*5.0, vUv.y*.55 - uTime*1.15); float n = texture2D(tNoise, p*.5).r*.65 + texture2D(tNoise, p*1.3+.3).b*.45;
      float side = smoothstep(.0,.04,vUv.x)*smoothstep(1.0,.96,vUv.x), q = clamp(n*1.55 - vUv.y*1.25/max(uK,.05), 0.0, 1.0);
      c = (vec3(2.6,.28,.05)*q + vec3(3.0,1.6,.4)*q*q*q*1.6)*side*step(.01,uK);`, { uK: k }, { side: THREE.DoubleSide });
    for (const z of [-0.35, 0.35]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 2.7).translate(0, 1.32, z), flame);
      obj.add(m);
    }
    obj.add(new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 1.5, 4.5).rotateX(-Math.PI / 2).translate(0, 0.05, 0), glowMaterial(/* glsl */ `
      vec2 q = abs(vUv-.5)*2.0; c = vec3(2.8,.5,.08)*pow(max(1.0-q.y,0.0),2.2)*smoothstep(1.0,.8,q.x)*uK*(.8+.2*sin(uTime*19.0+vUv.x*30.0));`, { uK: k })));
    obj.visible = false;
    this.group.add(obj);
    return { obj, k, t: 0, x: 0, z: 0, yaw: 0, c: 0, half, on: false };
  }
  private blast(): Blast {
    const k = { value: 1 }, p = { value: 1 };
    const obj = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), glowMaterial(/* glsl */ `
      vec3 V = normalize(cameraPosition - vW); float e = abs(dot(normalize(vN),V)), q = 1.0-uK;
      float n = texture2D(tNoise, vec2(vUv.x*2.0, vUv.y*.9 - uTime*.12)).r*.72 + texture2D(tNoise, vec2(vUv.x*5.0, vUv.y*2.3)).r*.28;
      n = smoothstep(.32, .66, n); float tear = smoothstep(uK*.9, uK*.9+.3, n+.12);
      // Рядом с камерой вспышка гаснет: взрыв не должен слепить.
      c = (vec3(2.6,.72,.12)*pow(1.0-e,1.6) + vec3(1.9,.95,.35)*pow(e,2.0)*q)*q*q*(.22 + .78*smoothstep(5.0, 24.0, distance(cameraPosition, vW)))*tear*(.35 + 2.3*n)*uP;`, { uK: k, uP: p }, { side: THREE.DoubleSide }));
    obj.visible = false;
    this.group.add(obj);
    return { obj, k, p, t: 1 };
  }
  /** Трамплин из твёрдого света: его даёт хакер, поэтому выглядит как голограмма. */
  private buildRamp() {
    const { len, w, h } = RAMP, L = Math.hypot(len, h), a = Math.atan2(h, len);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(w, L, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, L / 2), glowMaterial(/* glsl */ `
      vec2 q = vec2(vUv.x, 1.0-vUv.y); float e = smoothstep(.04,.0,min(vUv.x,1.0-vUv.x));
      float ar = smoothstep(.12,.0,abs(fract(q.y*9.0 - abs(vUv.x-.5)*1.3 - uTime*2.4)-.5)), g = smoothstep(.04,.0,abs(fract(vUv.x*6.0)-.5)*.4) + smoothstep(.03,.0,abs(fract(q.y*20.0)-.5)*.3);
      c = vec3(.03,.9,.62)*(.10 + e*1.5 + ar*.5 + g*.08);`, {}, { side: THREE.DoubleSide }));
    deck.rotation.x = -a;
    this.ramp.add(deck);
    const wall = glowMaterial('float q = smoothstep(.0,.06,1.0-vUv.y); c = vec3(.03,.6,.46)*(.10 + (1.0-q)*1.5 + .08*step(.5,fract((vUv.x+vUv.y)*14.0 - uTime*.6)));', {}, { side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([(s * w) / 2, 0, 0, (s * w) / 2, 0, len, (s * w) / 2, h, len], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([s, 0, 0, s, 0, 0, s, 0, 0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 0, 1, 1], 2));
      this.ramp.add(new THREE.Mesh(g, wall));
    }
    // Кольца над склоном: видно издалека, куда целиться.
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.09, 8, 60), glowMaterial('c = vec3(.03,1.0,.7)*(.55+.45*sin(vUv.x*37.7 - uTime*7.0))*smoothstep(4.0, 26.0, distance(cameraPosition, vW));', {}));
      o.position.set(0, h * (0.35 + i * 0.32) + 3, len * (0.35 + i * 0.32));
      o.rotation.x = -a;
      this.ramp.add(o);
    }
    this.ramp.position.set(RAMP.x, 0.03, RAMP.z);
    this.ramp.visible = false;
  }

  // ---------- ход погони ----------
  get on() {
    return this.phase !== 'off';
  }
  private get flags() {
    return save.story.flags;
  }
  /** Надзиратель уже сбит хотя бы раз. */
  get beaten() {
    return this.flags.boss === 'down';
  }
  private setRamp(on: boolean) {
    const { map } = this.g.city, i = map.ramps.indexOf(RAMP);
    if (on && i < 0) map.ramps.push(RAMP);
    if (!on && i >= 0) map.ramps.splice(i, 1);
    if (map.quay) map.quay.h = on ? 1.05 : 50;
    this.ramp.visible = on;
  }
  reset() {
    this.phase = 'off';
    this.rate = 1;
    this.boss.reset();
    this.setRamp(false);
    for (const r of this.rockets) r.on = r.obj.visible = r.ring.visible = false;
    for (const f of this.fires) f.on = f.obj.visible = false;
    for (const b of this.blasts) (b.t = 1), (b.obj.visible = false);
    this.laser.visible = this.beacon.group.visible = false;
    this.g.orders.guide = null;
    this.drones.link(null, 0, 0);
    this.g.hud.reticle(null, 0, 0);
    this.g.hud.boss(null);
    this.g.hud.prompt('boss', '');
  }

  start() {
    const { hud, sound, car, chase, traffic } = this.g, f = this.flags;
    this.reset();
    this.onStart();
    this.phase = 'hunt';
    this.time = this.way = this.hack = this.open = this.jt = 0;
    this.dead = this.missed = false;
    // Прошлые решения помогают: Борис и его ребята прикрывают, инспектор расчищает улицы.
    this.max = f.boris === 'friend' ? 7 : 5;
    this.lives = this.max;
    this.shields = 3;
    this.safe = 3;
    traffic.share = f.nowak === 'silent' ? 0.5 : 0.8;
    const s = Math.sin(car.heading), c = Math.cos(car.heading);
    this.boss.obj.position.set(car.pos.x + s * 46, 62, car.pos.z + c * 46);
    this.v.set(0, 0, 0);
    this.boss.obj.visible = true;
    this.set('come', 3.4);
    this.guide();
    sound.play('siren');
    sound.play('boom', 0.6);
    chase.kick(0.6);
    hud.clear();
    hud.pop('OVERSEER 01', 'big', 'red');
    hud.pop(this.beaten ? 'Rematch' : 'KRAKORP sent the big one', 'mid', 'orange');
    hud.hint('ZOFIA: “Your refusal has arrived, courier.” Keep moving and dodge the red circles');
    hud.face('worried', 2);
  }
  private set(m: 'come' | 'fire' | 'open' | 'reel', t: number) {
    this.mode = m;
    this.modeT = t;
  }
  /** Ведём навигатором к следующей точке, а в конце к трамплину. */
  private guide() {
    const [i, j] = this.phase === 'final' ? [0, 1] : WAY[this.way % WAY.length];
    this.g.orders.guide = this.phase === 'final' && this.way < 0
      ? { x: 0, z: RAMP.z + RAMP.len, a: [0, 3], b: [0, 4], side: [0, 0], name: 'Ramp' }
      : { x: i * PITCH, z: j * PITCH, a: [i, j], b: [i, j], side: [0, 0], name: 'This way' };
  }
  /** Точка на маршруте впереди кота и направление улицы в ней. */
  private along(d: number) {
    const p = this.g.car.pos, pts = this.g.orders.route;
    let x = p.x, z = p.z, dx = Math.sin(this.g.car.heading), dz = Math.cos(this.g.car.heading);
    for (const [tx, tz] of pts) {
      const L = Math.hypot(tx - x, tz - z);
      if (L > 0.5) (dx = (tx - x) / L), (dz = (tz - z) / L);
      if (d <= L) return { x: x + dx * d, z: z + dz * d, dx, dz };
      d -= L;
      x = tx;
      z = tz;
    }
    return { x: x + dx * d, z: z + dz * d, dx, dz };
  }

  update(dt: number, real: number) {
    const { car, hud, input, orders, traffic } = this.g, t = this.g.time;
    if (this.phase === 'off') return this.idle();
    if (this.phase === 'won') return void (this.boss.drift(dt), this.boss.smoke(this.g.fx, 0.9));
    this.time += dt;
    this.safe -= this.g.fallen ? 0 : dt;
    this.modeT -= dt;
    if (this.phase === 'jump') this.jump(dt, real);
    else {
      this.travel(dt);
      if (!this.g.fallen) this.think(dt);
      if (this.phase === 'final') {
        // На перекрёстке перед трамплином машин нет.
        this.clearT -= dt;
        if (this.clearT <= 0) (this.clearT = 0.4), traffic.clear(0, 332, 24);
        if (car.pos.z > 343 && Math.abs(car.pos.x) < RAMP.w / 2 + 0.6 && car.pos.y > 5 && car.vel.z > 4) this.launch();
      }
    }
    if (this.phase !== 'hunt' && this.phase !== 'final' && this.phase !== 'jump') return;

    // Взлом открытого глаза.
    const eye = this.boss.eye(_e), can = !this.dead && !this.missed && (this.phase === 'jump' ? this.jt > 0.9 : this.mode === 'open') && eye.distanceTo(car.pos) < 80;
    const want = can && input.hack && !this.g.fallen;
    if (want) {
      this.hack = Math.min(1, this.hack + real / (this.drones.hackTime * (this.phase === 'jump' ? 1.05 : 1.45)));
      if (this.hack >= 1) this.phase === 'jump' ? this.kill() : this.shed();
    } else this.hack = Math.max(0, this.hack - real * 0.35);
    this.drones.link(want ? eye : null, this.hack, real);
    hud.reticle(can ? eye : null, this.hack, want ? 1 : 0, this.g.camera);
    this.open = damp(this.open, this.phase === 'jump' || this.mode === 'open' ? 1 : 0, 5, dt);
    if (!this.dead) this.boss.update(dt, t, this.open, this.hack, _a.copy(car.pos).setY(car.pos.y + 0.8));
    else this.boss.drift(dt), this.boss.smoke(this.g.fx, 0.9);
    this.fly(dt);
    this.burn(dt);
    // Последняя жизнь могла кончиться прямо сейчас.
    if (!this.on) return;
    for (const b of this.blasts) {
      if (b.t >= 1) continue;
      b.t = Math.min(1, b.t + dt * 2.4);
      b.k.value = b.t;
      b.obj.scale.setScalar(0.6 + (1 - (1 - b.t) ** 3) * (b.obj.userData.r as number));
      b.obj.visible = b.t < 1;
    }
    const task = this.phase === 'jump' ? (this.dead ? 'Down it goes' : 'Hack the eye') : this.phase === 'final' ? (this.way < 0 ? 'Hit the ramp' : 'Ride to the river') : this.mode === 'open' ? 'Eye open: hack it' : 'Dodge and keep riding';
    hud.boss({ shields: this.shields, lives: this.lives, max: this.max, task, hot: this.mode === 'open' || (this.phase === 'jump' && !this.dead) });
    if (orders.guide === null) this.guide();
  }

  /** Вне погони: место, где надзирателя можно вызвать. */
  private idle() {
    const { car, hud, input, orders, time, city } = this.g, s = this.spot;
    const show = !this.off && !!this.flags.end && !orders.current;
    this.beacon.group.visible = show;
    if (!show) return void hud.prompt('boss', '');
    if (!this.beacon.group.userData.set) (this.beacon.group.userData.set = 1), this.beacon.place(s.x, s.z, city.map.heightAt(s.x, s.z), '#ff2d3f');
    this.beacon.update(time, car.pos);
    const here = Math.hypot(s.x - car.pos.x, s.z - car.pos.z) < 11 && !this.g.fallen;
    hud.prompt('boss', here ? (this.flags.end === 'corp' ? 'Tear up the KRAKORP contract' : this.beaten ? 'Rematch with the OVERSEER' : 'Call the OVERSEER out') : '');
    if (!here || !input.hit('KeyF')) return;
    this.flags.end = 'free';
    persist();
    this.start();
  }
  get mark() {
    return this.phase === 'off' && this.beacon.group.visible ? this.spot : null;
  }

  /** Полёт босса: держится впереди над улицей, лицом к коту. */
  private travel(dt: number) {
    const { car, orders, hud, sound } = this.g, o = this.boss.obj, t = this.g.time;
    const near = this.mode === 'open', gap = this.mode === 'reel' ? 58 : near ? 21 : 34;
    const q = this.along(gap + car.speed * 0.22), sway = Math.sin(t * 0.9) * (near ? 1.5 : 3.5);
    // Над монорельсом поднимается выше.
    const rail = Math.abs(q.x - 2 * PITCH) < 13 && Math.abs(q.dx) < 0.5 ? 9 : 0;
    const y = this.mode === 'come' && this.modeT > 1.6 ? 40 : (near ? 7.4 : 11.5) + rail + Math.sin(t * 1.4) * 0.6 + car.pos.y * 0.6;
    _d.set(q.x - q.dz * sway, y, q.z + q.dx * sway).sub(o.position);
    const far = _d.length(), sp = Math.min(64, far * 2.6);
    _d.normalize().multiplyScalar(sp);
    for (const k of ['x', 'y', 'z'] as const) this.v[k] = damp(this.v[k], _d[k], 3, dt);
    o.position.addScaledVector(this.v, dt);
    const yaw = Math.atan2(car.pos.x - o.position.x, car.pos.z - o.position.z), s = Math.sin(yaw), c = Math.cos(yaw);
    const shake = this.mode === 'reel' ? Math.max(0, this.modeT) * 0.1 : this.hack * 0.03;
    o.rotation.order = 'YXZ';
    o.rotation.y += wrapAngle(yaw - o.rotation.y) * (1 - Math.exp(-6 * dt));
    o.rotation.x = damp(o.rotation.x, clamp((this.v.x * s + this.v.z * c) * 0.007, -0.3, 0.3) + 0.12, 5, dt) + Math.sin(t * 43) * shake;
    o.rotation.z = damp(o.rotation.z, clamp((this.v.x * c - this.v.z * s) * 0.012, -0.35, 0.35), 5, dt) + Math.sin(t * 37) * shake;

    // Контрольные точки.
    const g = orders.guide;
    if (!g || this.g.fallen) return;
    if (this.phase === 'hunt' && Math.hypot(g.x - car.pos.x, g.z - car.pos.z) < 17) {
      this.way++;
      sound.play('gate');
      car.boost = Math.min(1, car.boost + 0.25);
      if (this.lives < this.max) this.lives++, hud.pop('+1 life', 'small', 'orange');
      if (!this.toRiver()) this.guide();
    } else if (this.phase === 'final' && this.way >= 0 && Math.hypot(g.x - car.pos.x, g.z - car.pos.z) < 15) {
      this.way = -1;
      this.guide();
      car.boost = 1;
      sound.play('turbo');
      hud.pop('Floor it', 'big', 'cyan');
      hud.hint('bez_imienia: “Hard-light ramp at the river. Do not brake.”');
    }
  }
  /** Щитов больше нет и районы пройдены: путь к реке открыт. */
  private toRiver() {
    if (this.phase !== 'hunt' || this.shields > 0 || this.way < 3) return false;
    this.phase = 'final';
    this.way = 0;
    this.setRamp(true);
    this.guide();
    this.g.hud.pop('Ride to the Vistula', 'big', 'cyan');
    this.g.hud.hint('No shields left. Take it over the river and finish it in the air');
    return true;
  }

  /** Залп, перегрев, снова залп. */
  private think(dt: number) {
    const { car, hud, sound } = this.g, stage = 3 - this.shields;
    const near = this.boss.obj.position.distanceTo(car.pos) < 95;
    if (this.mode === 'come' || this.mode === 'reel') {
      if (this.modeT > 0) return;
      this.set('fire', 0);
      this.left = this.phase === 'final' ? 3 : 3 + stage;
      this.walls = this.phase === 'final' ? 0 : stage;
      this.shotT = 0.3;
      sound.play('lock');
    } else if (this.mode === 'fire') {
      this.shotT -= dt;
      if (this.shotT > 0 || !near) return;
      if (this.walls > 0 && this.wall()) (this.walls--, (this.shotT = 1.1));
      else if (this.left > 0) (this.shoot(), this.left--, (this.shotT = 0.55 - stage * 0.06));
      else if (this.shields > 0) {
        this.set('open', OPEN + (this.flags.key === 'grid' ? 2.5 : 0));
        sound.play('scan');
        hud.pop('Its eye is open', 'mid', 'cyan');
        if (this.hackT++ < 2) hud.hint('Hold E to hack the open eye before it cools down');
      } else this.set('reel', 2.2);
    } else if (this.modeT <= 0 && this.hack < 0.5) this.set('come', 0.6);
  }

  private shoot() {
    const r = this.rockets.find((q) => !q.on);
    if (!r) return;
    const { car, city, sound } = this.g, last = this.left <= 1, dur = 1.35;
    // Последняя ракета летит точно в кота, остальные вокруг: стоять на месте нельзя.
    const q = this.along(Math.max(3, car.speed * dur + (last ? 0 : (Math.random() - 0.35) * 16))), o = last ? 0 : (Math.random() - 0.5) * 13;
    r.b.set(q.x - q.dz * o, 0, q.z + q.dx * o);
    r.b.y = city.map.heightAt(r.b.x, r.b.z);
    this.boss.gun(this.left % 2 ? 1 : -1, r.a);
    r.m.lerpVectors(r.a, r.b, 0.35).setY(r.a.y + 13);
    r.t = 0;
    r.dur = dur;
    r.on = r.obj.visible = r.ring.visible = true;
    r.k.value = 0;
    r.ring.position.copy(r.b).setY(r.b.y + 0.07);
    sound.play('missile');
  }
  private fly(dt: number) {
    const { car, fx } = this.g;
    for (const r of this.rockets) {
      if (!r.on) continue;
      r.t += dt / r.dur;
      const k = Math.min(1, r.t), u = 1 - k;
      _a.copy(r.obj.position);
      r.obj.position.set(0, 0, 0).addScaledVector(r.a, u * u).addScaledVector(r.m, 2 * u * k).addScaledVector(r.b, k * k);
      r.obj.lookAt(_d.copy(r.obj.position).multiplyScalar(2).sub(_a));
      r.k.value = k;
      fx.emit(r.obj.position.x, r.obj.position.y, r.obj.position.z, 0, 0.6, 0, 1.6, 0.7, 0.3, 0.5, 0.28, -0.6);
      if (k < 1) continue;
      r.on = r.obj.visible = r.ring.visible = false;
      this.explode(r.b.x, r.b.y, r.b.z, 4);
      const d = Math.hypot(car.pos.x - r.b.x, car.pos.z - r.b.z);
      if (d < 4 && car.pos.y < r.b.y + 3) this.harm(d < 2.2, car.pos.x - r.b.x, car.pos.z - r.b.z);
      this.g.traffic.blast(r.b.x, r.b.z, 7, 13);
    }
  }
  private explode(x: number, y: number, z: number, r: number) {
    const { fx, sound, car, chase } = this.g, b = this.blasts.reduce((a, q) => (q.t > a.t ? q : a)), d = Math.hypot(car.pos.x - x, car.pos.z - z, car.pos.y - y);
    b.t = 0;
    b.obj.position.set(x, y + 0.4, z);
    b.obj.userData.r = r;
    b.p.value = r > 9 ? 0.4 : 1;
    fx.burst(56, x, y + 0.3, z, 10, [7, 2.6, 0.4], 0.08);
    fx.burst(18, x, y + 0.3, z, 5, [2.5, 2.2, 2], 0.05);
    sound.play('boom', clamp(1.15 - d / 70, 0.15, 1));
    chase.kick(clamp(0.7 - d / 40, 0, 0.6));
  }

  /** Луч прожигает поперёк улицы огненную полосу: объезжать с другой стороны. */
  private wall() {
    const f = this.fires.find((q) => !q.on), { car, city } = this.g;
    if (!f) return true;
    const q = this.along(car.speed * 1.5 + 22), ax = Math.abs(wrapPitch(q.x)), az = Math.abs(wrapPitch(q.z));
    // На перекрёстке полоса ничего не перекроет: ждём прямую.
    if (ax < 17 && az < 17) return false;
    const alongZ = Math.abs(q.dz) > 0.5, x0 = alongZ ? Math.round(q.x / PITCH) * PITCH : q.x, z0 = alongZ ? q.z : Math.round(q.z / PITCH) * PITCH, side = Math.random() < 0.5 ? -1 : 1;
    const o = side * (10 - f.half);
    f.x = x0 + (alongZ ? o : 0);
    f.z = z0 + (alongZ ? 0 : o);
    f.yaw = alongZ ? 0 : Math.PI / 2;
    f.t = 0;
    f.c = side;
    f.on = f.obj.visible = true;
    f.obj.position.set(f.x, city.map.heightAt(f.x, f.z), f.z);
    f.obj.rotation.y = f.yaw;
    this.laserF = f;
    this.laserT = 0;
    this.g.sound.play('laser');
    return true;
  }
  private burn(dt: number) {
    const { car, fx } = this.g;
    this.laser.visible = false;
    if (this.laserF && !this.dead) {
      const f = this.laserF, k = (this.laserT += dt / 0.55);
      if (k >= 1) this.laserF = null;
      else {
        const o = (k * 2 - 1) * f.half, x = f.x + Math.cos(f.yaw) * o, z = f.z - Math.sin(f.yaw) * o;
        this.boss.gun(1, _a);
        _d.set(x, f.obj.position.y, z).sub(_a);
        this.laser.visible = true;
        this.laser.position.copy(_a);
        this.laser.scale.set(1, _d.length(), 1);
        this.laser.quaternion.setFromUnitVectors(_up, _d.normalize());
        fx.burst(4, x, 0.2, z, 6, [7, 2.6, 0.4], 0.05);
      }
    }
    for (const f of this.fires) {
      if (!f.on) continue;
      f.t += dt;
      f.k.value = smooth(0.1, 0.6, f.t) * smooth(LIFE * 0.62, LIFE * 0.42, f.t);
      if (f.t > LIFE * 0.62) f.on = f.obj.visible = false;
      const s = Math.sin(f.yaw), c = Math.cos(f.yaw), dx = car.pos.x - f.x, dz = car.pos.z - f.z;
      if (f.k.value > 0.5 && Math.abs(dx * s + dz * c) < 0.9 && Math.abs(dx * c - dz * s) < f.half && car.pos.y < 1.7) this.harm(false, 0, 0);
    }
  }

  /** Попадание: минус одна жизнь; прямое — ещё и из седла. */
  private harm(direct: boolean, nx: number, nz: number) {
    if (this.safe > 0 || this.g.fallen || this.phase === 'jump') return;
    const { car, hud, sound, chase, fx } = this.g;
    this.safe = 1.8;
    this.lives--;
    chase.kick(0.6);
    hud.face('worried', 1.6);
    fx.burst(30, car.pos.x, car.pos.y + 0.8, car.pos.z, 6, [6, 2.2, 0.4], 0.05);
    if (this.lives <= 0) return this.lose();
    hud.pop(this.lives === 1 ? 'One more hit and you’re out' : 'Hit', 'mid', 'red');
    sound.play('crash', 0.8);
    if (direct) return this.g.fall(11, car.vel.x + nx * 2, car.vel.z + nz * 2, 4.5);
    const l = Math.hypot(nx, nz) || 1;
    car.vel.x = car.vel.x * 0.7 + (nx / l) * 5;
    car.vel.z = car.vel.z * 0.7 + (nz / l) * 5;
    car.wobble = 1;
  }
  private lose() {
    const { car, hud, sound } = this.g;
    sound.play('fail');
    hud.pop('Shut down', 'big', 'red');
    hud.pop('The OVERSEER waits in the Old Town', 'mid', 'orange');
    hud.hint(this.shields < 3 ? 'Ride up to the red light when you’re ready to try again' : 'Dodge the red circles, then hold E on the open eye');
    this.g.traffic.share = 1;
    this.reset();
    this.onLose();
    this.g.fall(12, car.vel.x, car.vel.z, 5);
  }

  /** Щит сорван. */
  private shed() {
    const { hud, sound, chase, fx, car } = this.g, n = 3 - this.shields;
    this.shields--;
    this.hack = 0;
    this.boss.shed(this.shields);
    this.boss.eye(_e);
    fx.burst(80, _e.x, _e.y, _e.z, 11, [0.6, 4, 5], 0.09);
    fx.burst(40, _e.x, _e.y, _e.z, 8, [7, 2.6, 0.4], 0.07);
    sound.play('hacked');
    sound.play('boom', 0.7);
    chase.kick(0.3);
    car.boost = Math.min(1, car.boost + 0.4);
    this.g.earn(100);
    this.g.style(60);
    hud.pop(this.shields ? 'Shield torn off' : 'No shields left', 'big', 'cyan');
    hud.pop('+100 zł', 'mid', 'orange');
    hud.hint(SAY[n]);
    hud.face('wink', 2);
    this.set('reel', 4);
    this.toRiver();
  }

  // ---------- прыжок ----------
  private launch() {
    const { car, hud, sound, chase } = this.g;
    this.phase = 'jump';
    this.jt = 0;
    this.hack = 0;
    this.missed = false;
    car.vel.set(-car.pos.x / FLY, (LAND.y - car.pos.y + 9.5 * FLY * FLY) / FLY, (LAND.z - car.pos.z) / FLY);
    car.heading = 0;
    car.grounded = false;
    car.air = 0;
    for (const r of this.rockets) r.on = r.obj.visible = r.ring.visible = false;
    sound.play('turbo');
    sound.play('jump');
    sound.play('boom', 0.5);
    chase.kick(0.5);
    this.side = 0.3;
    this.g.orders.guide = { x: 0, z: LAND.z, y: LAND.y, a: [0, 4], b: [0, 7], side: [0, 0], name: 'Wawel' };
    hud.pop('Over the Vistula', 'big', 'cyan');
  }
  private jump(dt: number, real: number) {
    const { car, hud, sound, fx } = this.g, o = this.boss.obj;
    this.jt += dt;
    // В воздухе руль не нужен: нос смотрит на тот берег.
    car.heading *= Math.exp(-5 * real);
    // Время замирает, пока кот целится.
    const slow = !this.dead && !this.missed && this.jt > 1.15 ? 0.16 : 1;
    this.rate = damp(this.rate, slow, slow < 1 ? 6 : 2.2, real);
    if (!this.dead && !this.missed) {
      const k = smooth(0, 1.3, this.jt);
      _d.set(car.pos.x + (1 - k) * -26 + k * 1.5, car.pos.y + (1 - k) * -12 + k * 2.6, car.pos.z + (1 - k) * -30 + k * 21);
      o.position.lerp(_d, 1 - Math.exp(-(3 + k * 14) * real));
      o.rotation.set(0.1, damp(o.rotation.y, Math.PI, 5, real), Math.sin(this.g.time * 3) * 0.08);
      if (this.jt > 0.9 && this.hackT < 90) (this.hackT = 90), hud.hint('Hold E to hack it. Now');
      if (this.jt > 3.1) {
        // Не успел: удар корпусом, кот падает в реку.
        this.missed = true;
        car.vel.set(0, -16, 9);
        sound.play('emp');
        hud.pop('Swatted', 'big', 'red');
        hud.face('worried', 3);
        this.explode(car.pos.x, car.pos.y, car.pos.z + 2, 4);
      }
    } else if (this.dead) {
      if (this.jt > 1 && Math.random() < dt * 20) fx.emit(car.pos.x + (Math.random() - 0.5) * 9, car.pos.y + 4, car.pos.z + 10, 0, -4, -6, 6, 2.4, 0.4, 0.8, 0.1, 6);
      if (this.jt > 5 && (car.pos.y < LAND.y + 1.5 || car.pos.z > LAND.z)) return this.win();
    }
    if (this.missed && car.pos.y < 0.9) {
      this.splash(car.pos.x, car.pos.z, false);
      this.rate = 1;
      this.lives--;
      if (this.lives <= 0) return this.lose();
      // Ещё одна попытка с разгона.
      this.phase = 'final';
      this.way = -1;
      this.missed = false;
      this.setRamp(true);
      this.guide();
      this.g.traffic.clear(0, 150, 60);
      car.reset(-3.6, 118, 0, 1);
      this.g.chase.snap(car);
      this.safe = 3;
      this.set('reel', 6);
      hud.pop('Again', 'big', 'orange');
      hud.hint('In the air, hold E to hack the eye until it breaks');
    }
  }
  private side = 0.3;
  private cutT = 0;
  /** Камера прыжка: сзади снизу, после взрыва облетает кота и возвращается к замку. */
  view(real: number) {
    const { car, camera: cam } = this.g, p = car.pos, land = this.jt > 4.05 && this.dead;
    if (this.dead) this.cutT += real;
    else this.cutT = 0;
    const want = land ? -0.25 : this.dead ? 0.42 + smooth(0.25, 1.5, this.cutT) * 2.25 : this.jt > 1.1 ? 0.42 : 0.3;
    this.side = land && this.side > 1 ? want : damp(this.side, want, 6, real);
    const L = land ? 6.2 : this.dead ? 5.4 : 4.6 + smooth(0, 0.5, this.jt) * 0.8, up = land ? 2.1 : this.dead ? 1.5 : lerp(1.9, 0.85, smooth(0, 1.2, this.jt)), s = Math.sin(this.side), c = Math.cos(this.side);
    const q = Math.max(0, 1 - this.cutT * 1.3) * Number(this.dead) * 0.3, n = (f: number) => Math.sin(this.g.time * f) * q;
    cam.position.set(p.x - s * L + n(47), p.y + up + n(53), p.z - c * L + n(41));
    cam.up.set(0, 1, 0);
    const ahead = this.dead && !land ? 0 : 5;
    cam.lookAt(p.x + (this.dead ? 0 : 0.9), p.y + 1.15 - (land ? 1.6 : 0), p.z + ahead);
    const fov = (this.dead && !land ? 58 : 68) * (cam.aspect < 1 ? 1.25 : 1);
    if (Math.abs(cam.fov - fov) > 0.01) (cam.fov = damp(cam.fov, fov, 5, real)), cam.updateProjectionMatrix();
  }
  /** Обломки долетают уже во время титров. */
  drift(dt: number) {
    this.boss.drift(dt);
    this.boss.smoke(this.g.fx, 0.7);
  }
  private kill() {
    const { hud, sound, chase, fx, car } = this.g;
    this.dead = true;
    this.hack = 0;
    this.boss.eye(_e);
    this.drones.link(null, 0, 0);
    hud.reticle(null, 0, 0);
    this.boss.wreck(_d.copy(car.vel).multiplyScalar(0.55).setX(9));
    this.explode(_e.x, _e.y, _e.z, 14);
    this.explode(_e.x + 5, _e.y + 2, _e.z + 4, 11);
    fx.burst(160, _e.x, _e.y, _e.z, 24, [7, 2.6, 0.4], 0.16);
    fx.burst(90, _e.x, _e.y, _e.z, 17, [0.6, 4, 5], 0.12);
    sound.play('hacked');
    sound.play('boom', 1);
    sound.play('glass');
    chase.kick(0.9);
    hud.pop('OVERSEER down', 'big', 'orange');
    hud.hint('');
    hud.face('happy', 5);
  }
  private splash(x: number, z: number, big: boolean) {
    const { fx, sound } = this.g, n = big ? 130 : 40;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = (big ? 9 : 5) * Math.random();
      fx.emit(x + Math.cos(a) * s * 0.3, 0.3, z + Math.sin(a) * s * 0.3, Math.cos(a) * s, (big ? 24 : 12) * Math.random(), Math.sin(a) * s, 0.5, 1.1, 1.5, 1.6, big ? 0.5 : 0.25, 11);
    }
    sound.play('boom', big ? 0.7 : 0.35);
  }
  private win() {
    const first = !this.beaten;
    this.flags.boss = 'down';
    persist();
    this.phase = 'won';
    this.rate = 1;
    this.g.traffic.share = 1;
    this.g.hud.boss(null);
    this.g.orders.guide = null;
    for (const f of this.fires) f.on = f.obj.visible = false;
    this.laser.visible = false;
    this.onWin(this.time, first);
  }
}
const wrapPitch = (v: number) => v - Math.round(v / PITCH) * PITCH;
/** Где кот стоит после прыжка. */
export const TERRACE = { x: 0, y: LAND.y, z: LAND.z };
const _e = new THREE.Vector3(), _a = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
