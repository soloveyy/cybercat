import * as THREE from 'three';
import { clamp, damp, rng, wrapAngle } from '../core/util';
import { shared } from '../render/glsl';

export type Sky = 'rain' | 'storm' | 'clear' | 'fog';
interface Kind { label: string; rain: number; wet: number; fog: number; wind: number; grip: number; next: Sky[] }
const KINDS: Record<Sky, Kind> = {
  rain: { label: 'Steady rain', rain: 1, wet: 1, fog: 1, wind: 1.6, grip: 1, next: ['storm', 'clear', 'fog'] },
  storm: { label: 'Storm: slippery roads', rain: 2.4, wet: 1.35, fog: 1.45, wind: 9, grip: 0.84, next: ['rain', 'rain', 'fog'] },
  clear: { label: 'Clear sky: roads are drying', rain: 0, wet: 0.66, fog: 0.62, wind: 1, grip: 1.1, next: ['rain', 'fog', 'rain'] },
  fog: { label: 'Fog: drones see worse', rain: 0.12, wet: 0.8, fog: 3.1, wind: 0.6, grip: 1, next: ['clear', 'rain'] },
};
/** Полный круг закат — ночь — рассвет, секунд. */
const DAY = 340;

/** Погода и время суток: плавно ведут небо, туман, дождь, лужи, сцепление и грозу. */
export class Weather {
  kind: Sky = 'rain';
  rain = 1;
  wind = 1.6;
  grip = 1;
  /** Ночное зрение: насколько глаз пробивает туман. */
  see = 0;
  flash = 0;
  tod = 0.3;
  onChange: (label: string) => void = () => {};
  /** Гром: задержка в секундах после вспышки. */
  onBolt: (delay: number) => void = () => {};
  private wet = 1;
  private fog = 1;
  private left = 50;
  private bolt = 6;
  private second = 0;

  constructor(private f: THREE.FogExp2, private hemi: THREE.HemisphereLight) {}

  /** Случай, по которому погода меняется. У заезда дня он общий для всех. */
  private r: () => number = Math.random;

  private static first(n: number) {
    return { tod: [0.3, 0.02, 0.62][n % 3], sky: (['rain', 'clear', 'fog', 'storm', 'rain'] as const)[n % 5] };
  }
  /** С какой погоды начнётся смена номер n. */
  static preview(n: number) {
    return `${['Night', 'Dusk', 'Before dawn'][n % 3]}, ${{ rain: 'steady rain', storm: 'storm', clear: 'clear sky', fog: 'fog' }[Weather.first(n).sky]}`;
  }
  /** Начало смены: время суток и погода зависят от её номера, а с зерном повторяются и все перемены. */
  begin(n: number, seed = 0) {
    const f = Weather.first(n);
    this.r = seed ? rng(seed) : Math.random;
    this.tod = f.tod;
    this.set(f.sky);
    const k = KINDS[this.kind];
    Object.assign(this, { rain: k.rain, wet: k.wet, fog: k.fog, wind: k.wind, grip: k.grip, left: 55, flash: 0 });
  }
  set(k: Sky) {
    this.kind = k;
    this.left = 45 + this.r() * 25;
  }
  update(dt: number, play: boolean) {
    const k = KINDS[this.kind];
    if (play) {
      this.tod = (this.tod + dt / DAY) % 1;
      this.left -= dt;
      if (this.left < 0) {
        this.set(k.next[Math.floor(this.r() * k.next.length)]);
        this.onChange(KINDS[this.kind].label);
      }
    }
    this.rain = damp(this.rain, k.rain, 0.5, dt);
    this.wind = damp(this.wind, k.wind, 0.5, dt);
    this.fog = damp(this.fog, k.fog, 0.35, dt);
    this.wet = damp(this.wet, k.wet, k.wet > this.wet ? 0.5 : 0.12, dt);
    this.grip = damp(this.grip, k.grip, 0.6, dt);

    // Гроза: двойная вспышка, гром запаздывает.
    this.flash = Math.max(0, this.flash - dt * 4.2);
    if (this.kind === 'storm') {
      this.bolt -= dt;
      if (this.bolt < 0) {
        this.bolt = 3.5 + Math.random() * 7;
        this.flash = 1;
        this.second = 0.13;
        this.onBolt(0.25 + Math.random() * 1.3);
      }
    }
    if (this.second > 0 && (this.second -= dt) <= 0) this.flash = 0.85;

    const near = (c: number, w: number) => clamp(1 - Math.abs(wrapAngle((this.tod - c) * Math.PI * 2)) / (w * Math.PI * 2));
    const smooth = (x: number) => x * x * (3 - 2 * x), dull = clamp(1.25 - this.rain * 0.22, 0.5, 1);
    const dusk = smooth(near(0, 0.21)) * dull, dawn = smooth(near(0.74, 0.18)) * dull;
    shared.uAtm.value.set(dusk, this.flash * this.flash, dawn);
    const fog = this.fog * (1 - this.see * 0.72);
    shared.uFogK.value = fog;
    shared.uWet.value = this.wet;
    shared.uRain.value = this.rain;
    // Встроенные материалы получают то же самое через цвет и плотность тумана сцены.
    this.f.color.setRGB(dusk, this.flash * this.flash, dawn);
    this.f.density = fog;
    this.hemi.intensity = 0.75 + dusk * 0.7 + dawn * 0.9 + this.flash * 5;
    this.hemi.color.setRGB(0.1 + dusk * 0.5 + dawn * 0.16, 0.16 + dusk * 0.12 + dawn * 0.2, 0.42 + dawn * 0.3);
  }
}
