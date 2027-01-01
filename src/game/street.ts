import * as THREE from 'three';
import type { Game } from './ctx';
import { type Save, save } from './save';

/** Что говорит улица. Прохожие и водители в Кракове говорят по-польски. Без мата, оскорблений и угроз. */
const MILD = {
  walk: [
    'Kurczę, moje pierogi!', 'Jasny gwint, znowu ten kot!', 'Chodnik jest dla ludzi!', 'Kurczę blade!', 'Olaboga, kot na skuterze!', 'O matko, moja zupa!', 'Niech mnie gęś kopnie!',
    'Na ulicę, wąsaczu!', 'Rany Julek, mój kapelusz!', 'Patrz, gdzie jedziesz, futrzaku!', 'Psiakość, mój obwarzanek!', 'Ejże, tu się spaceruje!', 'Kot na skuterze… idę spać.', 'Babciu, uważaj, kot!',
    'O kurka wodna!', 'Kto dał kotu kluczyki?!', 'Mamo, ja też chcę taki skuter!', 'Hola, hola, panie kocie!', 'Uff, było blisko!', 'Motyla noga, moje kapcie!',
  ],
  driver: ['Motyla noga, mój lakier!', 'Kurczę, nowe auto!', 'Dopiero z myjni wyjechało!', 'Kto cię uczył jeździć, wąsaczu?!', 'Halo, kocie, tu się stoi w korku!', 'A kierunkowskaz to gdzie?!', 'Kurka wodna, mój zderzak!', 'Ejże, stoję na światłach!'],
  tram: ['Z torów, kocie, z torów!', 'Tory to nie parking!', 'Dzyń, dzyń! Tramwaj jedzie!', 'Przez kota się spóźnimy!'],
  fall: ['O rany, żyje?', 'Ojej, nic ci nie jest?', 'Na cztery łapy! No, prawie…', 'Spokojnie, kot ma dziewięć żyć!'],
};
export type Rude = keyof typeof MILD;
/** Настоящий мат. Звучит, только если игрок сам включил его в настройках и подтвердил, что ему есть 18. */
const RAW: Record<Rude, string[]> = {
  walk: [
    'Kurwa mać!', 'Ja pierdolę!', 'O kurwa!', 'Noż kurwa!', 'Jak jeździsz, baranie?!', 'Pojebało cię?!', 'Spierdalaj z chodnika!', 'Patrz, kurwa, jak jedziesz!', 'Zajebię ci ten skuter!',
    'Jebany kurier!', 'Co jest, do chuja?!', 'Kurwa, moje pierogi!', 'Ja pierdolę, znowu ten kot!', 'Chodnik, kurwa, jest dla ludzi!', 'Na ulicę, kurwa!', 'Popierdoliło cię, sierściuchu?!',
    'Żeby cię pies gonił!', 'Kot na skuterze… ja pierdolę.', 'Kurwa, prawie zawał!', 'Gdzie masz oczy, do cholery?!',
  ],
  driver: ['Kurwa, mój lakier!', 'Ja pierdolę, nowe auto!', 'Gdzie się, kurwa, pchasz?!', 'Masz oczy, kurwa, czy nie?!', 'Kto ci dał prawko, kurwa?!', 'Zapłacisz za to, sierściuchu!', 'Pojebało cię z tym skuterem?!', 'Do chuja, stoję na światłach!'],
  tram: ['Z torów, kurwa!', 'Spierdalaj z torów!', 'Tory to nie parking, kurwa!', 'Rozkład mi, kurwa, rozjebiesz!'],
  fall: ['O kurwa… żyje?', 'Ja pierdolę, ale jebnął!', 'Dobrze ci tak, kurwa!', 'Kurwa, dziewięć żyć!'],
};
export const LINES: Record<Save['talk'], Record<Rude, string[]>> = { mild: MILD, raw: RAW };
interface Bubble { el: HTMLElement; p: THREE.Vector3; t: number; x: number; y: number; side: number; fresh: boolean }

/** Реплики улицы: облачко над человеком. Только текст, без озвучки. */
export class StreetTalk {
  count = 0;
  onSwear: () => void = () => {};
  private list: Bubble[] = [];
  private used: Record<string, number[]> = {};
  private cool = 0;
  private v = new THREE.Vector3();
  constructor(private g: Game) {
    const box = document.getElementById('says')!;
    for (let i = 0; i < 2; i++) {
      const el = document.createElement('p');
      el.lang = 'pl';
      el.hidden = true;
      box.append(el);
      this.list.push({ el, p: new THREE.Vector3(), t: 0, x: 0, y: 0, side: 1, fresh: true });
    }
  }
  reset() {
    this.hush();
    this.count = 0;
  }
  /** Убрать то, что уже висит на экране. */
  hush() {
    for (const b of this.list) (b.t = 0), (b.el.hidden = true);
  }
  /** Кто-то возмутился в точке (x, y, z). */
  say(kind: Rude, x: number, y: number, z: number) {
    const b = this.list.find((q) => q.t <= 0);
    if (!b || this.cool > 0) return;
    const all = LINES[save.talk][kind], old = (this.used[save.talk + kind] ??= []);
    let i = Math.floor(Math.random() * all.length);
    while (old.includes(i)) i = (i + 1) % all.length;
    old.push(i);
    if (old.length > all.length * 0.7) old.shift();
    const text = all[i];
    this.cool = 1.1;
    b.t = 2.1 + text.length * 0.03;
    b.p.set(x, y, z);
    b.fresh = true;
    b.side = (x - this.g.car.pos.x) * -Math.cos(this.g.car.heading) + (z - this.g.car.pos.z) * Math.sin(this.g.car.heading) > 0 ? 1 : -1;
    b.el.textContent = text;
    b.el.hidden = false;
    b.el.classList.remove('go');
    void b.el.offsetWidth;
    b.el.classList.add('go');
    this.count++;
    if (this.count % 5 === 3) this.onSwear();
  }
  update(dt: number) {
    this.cool -= dt;
    const cam = this.g.camera, W = innerWidth, H = innerHeight, small = H < 520 || W < 520;
    for (const b of this.list) {
      if (b.t <= 0) continue;
      b.t -= dt;
      b.el.hidden = b.t <= 0;
      if (b.el.hidden) continue;
      const v = this.v.copy(b.p).project(cam), out = v.z > 1 || Math.abs(v.x) > 0.8 || Math.abs(v.y) > 1.1;
      // Прохожий остался за спиной: реплика доживает у края экрана с его стороны, дорогу не закрывает.
      if (!out) b.side = Math.sign(v.x) || 1;
      const w = b.el.offsetWidth / 2, left = w + 10, right = W - w - (small && W > H ? (H < 340 ? 206 : 264) : 12);
      const gx = out ? (b.side < 0 ? left : right) : Math.min(right, Math.max(left, (v.x * 0.5 + 0.5) * W)), gy = out ? H * (small ? 0.53 : 0.44) : Math.max(small ? 66 : 128, (0.5 - v.y * 0.5) * H);
      if (b.fresh) (b.x = gx), (b.y = gy), (b.fresh = false);
      const k = 1 - Math.exp(-(out ? 9 : 30) * dt), x = (b.x += (gx - b.x) * k), y = (b.y += (gy - b.y) * k);
      b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
}
