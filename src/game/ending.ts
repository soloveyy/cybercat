import type * as THREE from 'three';
import { PITCH } from '../config';
import { lerp, smooth } from '../core/util';
import type { Game } from './ctx';
import { TERRACE } from './finale';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type P3 = [number, number, number];
/** a → b: пролёт камеры, la → lb: куда смотрит. */
interface Shot { text: string; dur: number; a: P3; b: P3; la: P3; lb: P3; fov?: number }
export type EndKind = 'free' | 'corp';

/** Концовка: короткий фильм о том, чем обернулись решения кота. */
export class Ending {
  on = false;
  kind: EndKind = 'free';
  /** Вокруг этой точки живут машины и прохожие. */
  readonly focus: THREE.Vector3;
  onDone: () => void = () => {};
  private shots: Shot[] = [];
  private i = 0;
  private t = 0;
  private card = false;

  constructor(private g: Game) {
    this.focus = g.car.pos.clone();
    $('ending').addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'end-go') this.close();
      else if (!this.card) this.next();
    });
  }

  start(kind: EndKind, f: Record<string, string>) {
    const T = TERRACE, p = this.g.car.pos;
    const square: Omit<Shot, 'text'> = { dur: 6.4, a: [-58, 34, 62], b: [-20, 40, 70], la: [6, 40, 0], lb: [4, 46, -6], fov: 58 };
    const kazimierz: Omit<Shot, 'text'> = { dur: 6.2, a: [PITCH * 2 - 3, 6, PITCH * 3.9], b: [PITCH * 2 - 3, 9, PITCH * 3.1], la: [PITCH * 2, 8, PITCH * 2], lb: [PITCH * 2, 6, PITCH * 1.4], fov: 56 };
    const huta: Omit<Shot, 'text'> = { dur: 6.2, a: [PITCH * 3 - 40, 46, -20], b: [PITCH * 3 - 10, 38, -60], la: [PITCH * 4 + 60, 26, -90], lb: [PITCH * 4 + 60, 30, -130], fov: 54 };
    const podgorze: Omit<Shot, 'text'> = { dur: 6.2, a: [-PITCH * 2 - 30, 7, PITCH * 3 - 3], b: [-PITCH * 1.2, 10, PITCH * 3 - 3], la: [-PITCH, 9, PITCH * 3], lb: [0, 9, PITCH * 3], fov: 56 };
    const drive = f.drive === 'kept' ? 'Pani Halina’s grandson is back. He eats soup and says nothing about drives.' : 'Pani Halina still cooks for two. The drive is gone, the second plate is not.';
    this.kind = kind;
    this.shots = kind === 'free'
      ? [
          { text: 'Neo-Kraków, a few minutes before dawn. For the first time in nine years the sky is quiet.', dur: 7, a: [T.x + 5.5, T.y + 1.1, T.z + 5], b: [T.x + 3.4, T.y + 1.5, T.z + 6.4], la: [T.x - 0.6, T.y + 1.5, T.z - 4], lb: [T.x - 0.4, T.y + 1.3, T.z - 2], fov: 46 },
          { ...square, text: f.flame === 'big' ? 'Professor Smok burns without a licence. The lawyers stopped climbing the hill.' : 'Professor Smok keeps a small warm fire. The queue for tea goes around the hill.' },
          { ...kazimierz, text: drive },
          { ...huta, text: f.nowak === 'told' ? 'The boy from the case file is out on bail. He doesn’t order delivery anymore.' : 'Inspector Nowak closed the case. “The courier was very unhelpful.” It hangs in a frame.' },
          { ...podgorze, text: f.boris === 'friend' ? 'Boris rides next to you now. He still says he’d win.' : 'Boris lost the rematch. And the one after it. He calls it a series.' },
          { text: 'KRAKORP lost the sky. You kept the street.', dur: 6.5, a: [T.x - 2.2, T.y + 1.3, T.z - 4], b: [T.x - 3.4, T.y + 3.2, T.z - 7], la: [T.x, T.y + 1.1, T.z], lb: [T.x, T.y + 2.2, T.z], fov: 50 },
        ]
      : [
          { text: 'Employee CE-86. Eleven deliveries a day, zero complaints. The cat has a desk now.', dur: 6.5, a: [p.x + 2.6, p.y + 1.5, p.z - 2.6], b: [p.x + 1.7, p.y + 1.3, p.z - 3.2], la: [p.x, p.y + 1.1, p.z], lb: [p.x, p.y + 1.15, p.z], fov: 46 },
          { ...square, text: 'On Monday delivery prices went up by a third. Nobody asked the cat.' },
          { ...kazimierz, text: 'Pani Halina cancelled her order. She said she would wait for the old courier.' },
          { ...podgorze, text: f.boris === 'friend' ? 'Boris saw the new badge and said nothing. That was worse than losing.' : 'Boris saw the new badge and laughed for a whole minute. Then he stopped.' },
          { ...huta, text: 'The sky is full of drones, and not one of them follows you. The contract can still be torn up.' },
        ];
    this.i = this.t = 0;
    this.on = true;
    this.card = false;
    $('end-card').hidden = true;
    $('end-text').hidden = false;
    $('ending').classList.remove('card');
    this.show();
  }
  private show() {
    const e = $('end-text');
    e.textContent = this.shots[this.i].text;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
    const f = $('end-flash');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
  }
  next() {
    if (this.card) return this.close();
    this.t = 0;
    if (this.i < this.shots.length - 1) return this.i++, this.show();
    this.card = true;
    $('end-text').hidden = true;
    $('end-title').textContent = this.kind === 'free' ? 'Direct delivery. No middlemen' : 'Employee of the month';
    $('end-note').textContent = this.kind === 'free' ? 'Thanks for riding, courier. The city still needs you.' : 'Find the red light in the Old Town to tear up the contract.';
    $('end-card').hidden = false;
    $('ending').classList.add('card');
  }
  private close() {
    if (!this.on) return;
    this.on = false;
    this.onDone();
  }
  /** Кадр фильма: ставит камеру. */
  update(dt: number) {
    const s = this.shots[this.i], { camera: cam, input } = this.g;
    this.t += dt;
    if (input.hit('Enter') || input.hit('Space') || input.hit('KeyF')) return this.next();
    if (!this.card && this.t > s.dur) this.next();
    const c = this.shots[this.i], k = this.card ? 1 : smooth(-0.35, 1.35, this.t / c.dur), m = (a: P3, b: P3, i: number) => lerp(a[i], b[i], k);
    // На последнем кадре камера всё ещё чуть плывёт.
    const w = this.card ? Math.sin(this.t * 0.25) * 0.8 : 0;
    cam.position.set(m(c.a, c.b, 0) + w, m(c.a, c.b, 1), m(c.a, c.b, 2));
    cam.up.set(0, 1, 0);
    cam.lookAt(m(c.la, c.lb, 0), m(c.la, c.lb, 1), m(c.la, c.lb, 2));
    const fov = (c.fov ?? 52) * (cam.aspect < 1 ? 1.35 : 1);
    if (Math.abs(cam.fov - fov) > 0.01) (cam.fov = fov), cam.updateProjectionMatrix();
    this.focus.set(Math.min(330, Math.max(-330, cam.position.x)), 0, Math.min(300, cam.position.z));
  }
}
