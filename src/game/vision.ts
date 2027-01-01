import * as THREE from 'three';
import { NO_REFLECT, col } from '../config';
import { damp } from '../core/util';
import { glowMaterial } from '../render/glsl';
import { Paths, pathLength } from '../world/paths';
import type { Game } from './ctx';
import { NIGHT, type Stop } from './orders';

/** Сколько секунд держится полный заряд глаза и за сколько он возвращается. */
const LAST = 9, REFILL = 20;
/** Меньшая экономия не стоит поворота в переулок. */
const WORTH = 14;

/** Ночное зрение кибер-глаза: видит сквозь туман и ведёт коротким путём. */
export class Vision {
  charge = 1;
  on = false;
  /** Помощники: проводник по переулкам и кот с ночными глазами. */
  guide = false;
  keen = false;
  /** Сила картинки: 0–1. */
  k = 0;
  /** Радиус волны на экране. */
  scan = 9;
  /** Сколько метров срезает найденный путь. */
  saved = 0;
  readonly ring: THREE.Mesh;
  private paths: Paths;
  private told = false;
  private report = false;
  private asked = false;
  private wave = 9;

  constructor(private g: Game) {
    this.paths = new Paths(g.city.map);
    this.ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0),
      glowMaterial('c = uCol*uK*(safePow(1.0-vUv.y,3.0)*.55 + smoothstep(.06,.0,vUv.y)*1.4);', { uCol: { value: col(NIGHT, 1.3) }, uK: { value: 0 } }, { side: THREE.DoubleSide }),
    );
    this.ring.layers.set(NO_REFLECT);
    this.ring.frustumCulled = false;
    this.ring.visible = false;
    g.orders.scout = (p, t, usual) => (this.on || this.guide ? this.route(p, t, usual) : null);
  }
  reset() {
    this.on = false;
    this.charge = 1;
    this.k = this.saved = 0;
    this.scan = this.wave = 9;
    this.ring.visible = false;
  }

  private route(p: THREE.Vector3, t: Stop, usual: [number, number][]) {
    this.asked = true;
    this.saved = 0;
    // На крышах и пандусах дорога одна.
    if (p.y > 0.4) return null;
    const v = t.via, way = v ? this.paths.find(p.x, p.z, v[0][0], v[0][1]) : this.paths.find(p.x, p.z, t.x, t.z);
    if (!way) return null;
    if (v) way.push(v[1], v[2], [t.x, t.z]);
    const cut = pathLength(p, usual) - pathLength(p, way);
    if (cut < WORTH) return null;
    this.saved = cut;
    return way;
  }

  private toggle() {
    const { hud, sound, orders } = this.g;
    if (this.on) {
      this.on = false;
      sound.play('unscan');
    } else if (this.charge < 0.2) {
      hud.pop('Cyber eye is charging', 'small', 'red');
      return;
    } else {
      this.on = this.report = true;
      this.asked = false;
      this.scan = this.wave = 0;
      sound.play('scan');
    }
    orders.refresh();
  }

  update(dt: number) {
    const { input, hud, car, fallen } = this.g;
    if (input.hit('KeyR') && !fallen) this.toggle();
    if (this.on) {
      this.charge = Math.max(0, this.charge - dt / (this.keen ? LAST * 1.6 : LAST));
      if (this.report && this.asked) {
        this.report = false;
        hud.pop(this.saved ? `Shortcut found: −${Math.round(this.saved)} m` : 'Already on the shortest route', 'mid', 'cyan');
        if (this.saved && !this.told) hud.hint('Orange arrows cut through alleys and squares'), (this.told = true);
      }
      if (!this.charge) this.toggle();
    } else this.charge = Math.min(1, this.charge + (dt / REFILL) * (this.keen ? 2 : 1));
    this.k = damp(this.k, this.on ? 1 : 0, this.on ? 14 : 5, dt);
    this.scan = Math.min(9, this.scan + dt * 1.9);
    // Та же волна в мире: бежит по улицам от кота.
    this.wave = Math.min(9, this.wave + dt / 1.5);
    this.ring.visible = this.wave < 1;
    if (this.ring.visible) {
      const r = 2 + this.wave * 150;
      this.ring.position.set(car.pos.x, car.pos.y + 0.05, car.pos.z);
      this.ring.scale.set(r, 3.5, r);
      (this.ring.material as THREE.ShaderMaterial).uniforms.uK.value = 1 - this.wave;
    }
    hud.vision(this.charge, this.on);
  }
}
