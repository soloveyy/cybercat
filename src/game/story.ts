import { clamp } from '../core/util';
import type { Cargo } from './cargo';
import type { Game } from './ctx';
import type { Offer } from './orders';
import { type Who, drawPortrait } from './portraits';
import { persist, save } from './save';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Flags = Record<string, string>;
/** Последствие выбора. calm — секунд без дронов, heat — сколько дронов поднять. */
interface Effect { cash?: number; time?: number; heat?: number; calm?: number; paint?: string; level?: string; note?: string }
interface Choice { text: string; flag: [string, string]; reply: string; fx: Effect }
interface Chapter { who: Who; name: string; voice: number; item: string; cargo: Cargo; roof?: boolean; call: string; lines: (f: Flags) => string[]; choices: [Choice, Choice] }

const STORY: Chapter[] = [
  {
    who: 'halina', name: 'Pani Halina', voice: 1.25, item: 'grandma’s recipe book', cargo: 'glass',
    call: 'Pani Halina: “47th floor, kochanie. And please, no drones near my balcony.”',
    lines: () => ['You brought it yourself? KRAKORP wanted forty percent and my fingerprints.', 'My grandson hid a drive between the pages. People in grey coats keep asking about it.', 'You have honest whiskers. Will you hold on to it for me?'],
    choices: [
      { text: 'I’ll keep it safe', flag: ['drive', 'kept'], reply: 'Good boy. Here, for petrol. And eat something, you’re all circuits.', fx: { cash: 80, note: 'You have the drive' } },
      { text: 'I only deliver parcels', flag: ['drive', 'left'], reply: 'Sensible. Sad, but sensible. Take the tip anyway.', fx: { cash: 160 } },
    ],
  },
  {
    who: 'hacker', name: 'bez_imienia', voice: 0.8, item: 'a box of old modems', cargo: 'plain', roof: true,
    call: 'bez_imienia: “Skyway roof. Come up the ramp. Smile for no cameras.”',
    lines: (f) => [f.drive === 'kept' ? 'So you’re the cat with the drive. Halina’s grandson was my partner.' : 'Halina says you left the drive on her table. I had to climb 47 floors for it.', 'It holds the routing key for every drone in Kraków. One key, one try.', 'I can blind the whole grid for a while. Or I can teach your eye a new trick.'],
    choices: [
      { text: 'Blind the grid', flag: ['key', 'grid'], reply: 'Lights out, KRAKORP. Two minutes of quiet sky. Ride.', fx: { calm: 120, note: 'Drones are blind for 2 minutes' } },
      { text: 'Upgrade my eye', flag: ['key', 'eye'], reply: 'Hold still. This will feel like licking a battery.', fx: { level: 'eye', note: 'Cyber eye upgraded' } },
    ],
  },
  {
    who: 'smok', name: 'Professor Smok', voice: 0.55, item: 'dragon-grade plasma', cargo: 'fuel',
    call: 'Professor Smok: “My fire has been running on a subscription. End this indignity.”',
    lines: () => ['Eight hundred years I guard this hill, and now my flame has a monthly fee.', 'With your plasma I can burn without a licence. Tourists will weep. Lawyers too.', 'The question is how brightly, my small orange colleague.'],
    choices: [
      { text: 'Burn the whole sky', flag: ['flame', 'big'], reply: 'HA! Take the gold off my scales. You’ve earned the colour.', fx: { paint: 'wawel', heat: 2, note: 'Wawel gold paint unlocked' } },
      { text: 'Keep it cosy', flag: ['flame', 'small'], reply: 'Wise. A warm cave outlives a famous one. Your fee, with interest.', fx: { cash: 260 } },
    ],
  },
  {
    who: 'boris', name: 'Boris', voice: 0.65, item: 'an envelope, already opened', cargo: 'plain',
    call: 'Boris: “Relax. If I wanted to rob you, you’d be walking.”',
    lines: (f) => ['The Syndicate pays me per scratch on your topcase. Nice topcase, by the way.', f.flame === 'big' ? 'Then I saw the dragon last night. Haven’t seen this city look up in years.' : 'But word is you don’t cheat, and you don’t scare. That’s rare on these streets.', 'I could call my riders off. Or you pay me nothing and we settle it on the road.'],
    choices: [
      { text: 'Call them off, brother', flag: ['boris', 'friend'], reply: 'Done. Half of them were scared of you anyway.', fx: { time: 15, note: 'Gangs attack less often' } },
      { text: 'See you on the road', flag: ['boris', 'rival'], reply: 'Ha! Here’s a deposit. I’ll win it back.', fx: { cash: 300, note: 'Gangs attack more often' } },
    ],
  },
  {
    who: 'nowak', name: 'Inspector Nowak', voice: 0.7, item: 'evidence, still ticking', cargo: 'bomb',
    call: 'Inspector Nowak: “Bring it fast and don’t stop at the lights. That’s an order. Unofficially.”',
    lines: () => ['Defused. Eleven seconds left. I need a quieter job.', 'This box came from inside KRAKORP. They were going to blame couriers like you.', 'They say a boy stole their drone key. You ride everywhere, cat. Know his name?'],
    choices: [
      { text: 'Never met him', flag: ['nowak', 'silent'], reply: 'Thought so. I’ll write that you were very unhelpful. Go, they’re already circling.', fx: { time: 25, heat: 2 } },
      { text: 'Halina’s grandson', flag: ['nowak', 'told'], reply: 'Hm. I hoped you’d lie to me. The reward is yours.', fx: { cash: 450 } },
    ],
  },
  {
    who: 'zofia', name: 'ZOFIA, KRAKORP dispatch', voice: 1.6, item: 'a sealed contract', cargo: 'glass', roof: true,
    call: 'ZOFIA: “Courier CE-86. Your presence is requested. Refusal has been scheduled for later.”',
    lines: (f) => ['Courier CE-86. You cost this company eleven percent in one quarter.', f.nowak === 'told' ? 'You gave us the boy. That was efficient. I respect efficiency.' : 'You protected people who could not pay you. I have no field for that value.', 'I am authorised to offer you a salary. No drones, no chases. We take thirty percent.'],
    choices: [
      { text: 'Direct delivery. No middlemen', flag: ['end', 'free'], reply: 'Noted. Creating field: “dignity”. The hunt will continue, courier. So will the tips.', fx: { cash: 600, paint: 'mirror', note: 'Mirror paint unlocked' } },
      { text: 'Where do I sign?', flag: ['end', 'corp'], reply: 'Welcome to the family. Please stop purring, it is not in your contract.', fx: { cash: 1000, note: 'No more drones, 30% commission' } },
    ],
  },
];

/** Сюжетные клиенты: заказ с золотым столбом света, разговор и выбор с последствиями. */
export class Story {
  /** Идёт разговор: мир стоит. */
  open = false;
  calm = 0;
  /** Заезд дня: сюжетных заказов нет, условия не зависят от прошлых решений. */
  off = false;
  onOpen: (open: boolean) => void = () => {};
  onLevel: () => void = () => {};
  private ch: Chapter | null = null;
  private lines: string[] = [];
  private i = 0;
  private shown = 0;
  private phase: 'lines' | 'choice' | 'reply' = 'lines';
  private fx: Effect | null = null;
  private pick = 0;
  private wait = 0;
  private blip = 0;

  constructor(private g: Game) {
    g.orders.decorate = (o) => this.offer(o);
    $('talk').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.choose(Number(b.dataset.i));
      else this.next();
    });
  }
  get flags() {
    return save.story.flags;
  }
  /** Доля выручки, которая остаётся коту: после сделки с KRAKORP меньше. */
  get share() {
    return this.flags.end === 'corp' && !this.off ? 0.7 : 1;
  }
  get peace() {
    return this.calm > 0 || (this.flags.end === 'corp' && !this.off);
  }
  reset() {
    this.end = null;
    this.calm = 0;
    this.wait = 0;
    this.close();
  }
  /** Раз в пару доставок одно из предложений — сюжетное. */
  private offer(list: Offer[]) {
    const c = STORY[save.story.step];
    if (!c || this.off || this.g.orders.done < 1 || this.wait-- > 0) return;
    const o = list[1], roof = c.roof ? this.g.orders.roofNear(o.stop) : null;
    Object.assign(o, { story: save.story.step, client: c.name, item: c.item, cargo: c.cargo, pay: Math.round(o.pay * 1.4), time: Math.round(o.time * 1.25 + (roof ? 16 : 0)) });
    if (roof) o.dest = roof;
  }
  pickup(o: Offer) {
    if (o.story === undefined) return;
    this.g.hud.hint(STORY[o.story].call);
  }
  deliver(o: Offer) {
    if (o.story === undefined || o.story !== save.story.step) return;
    const c = (this.ch = STORY[o.story]);
    this.lines = c.lines(this.flags);
    this.i = this.shown = 0;
    this.phase = 'lines';
    this.wait = 1;
    this.open = true;
    $('talk').hidden = false;
    $('talk-name').textContent = c.name;
    $('talk-options').replaceChildren();
    this.onOpen(true);
  }

  private next() {
    if (!this.open || !this.ch) return;
    const text = this.text();
    if (this.shown < text.length) return void (this.shown = text.length);
    if (this.phase === 'lines') {
      if (this.i < this.lines.length - 1) (this.i++, (this.shown = 0));
      else this.ask();
    } else if (this.phase === 'reply') this.finish();
  }
  private ask() {
    this.phase = 'choice';
    this.pick = 0;
    $('talk-options').replaceChildren(
      ...this.ch!.choices.map((c, i) => {
        const b = document.createElement('button'), k = document.createElement('kbd');
        k.textContent = String(i + 1);
        b.dataset.i = String(i);
        b.append(k, c.text);
        return b;
      }),
    );
    this.mark();
  }
  private mark() {
    [...$('talk-options').children].forEach((b, i) => b.classList.toggle('on', i === this.pick));
  }
  private choose(i: number) {
    if (this.phase !== 'choice') return;
    const c = this.ch!.choices[i];
    this.flags[c.flag[0]] = c.flag[1];
    save.story.step++;
    persist();
    this.fx = c.fx;
    this.phase = 'reply';
    this.lines = [c.reply];
    this.i = this.shown = 0;
    $('talk-options').replaceChildren();
    this.g.sound.play('ui');
  }
  private finish() {
    const f = this.fx!, { hud } = this.g;
    this.close();
    if (f.cash) this.g.earn(f.cash);
    if (f.time) this.g.addTime(f.time);
    if (f.calm) this.calm = f.calm;
    if (f.level) (save.levels[f.level] = Math.min(4, (save.levels[f.level] ?? 0) + 1)), this.onLevel();
    if (f.paint && !save.owned.includes(f.paint)) save.owned.push(f.paint);
    persist();
    this.heat = f.heat ?? 0;
    if (f.cash) hud.pop(`+${f.cash} zł`, 'big', 'orange');
    if (f.note) hud.pop(f.note, 'mid', 'cyan');
    if (save.story.step >= STORY.length) this.end = this.flags.end === 'free' ? 'free' : 'corp';
  }
  /** История решена: дальше погоня с боссом или концовка. Забирает главный цикл. */
  end: 'free' | 'corp' | null = null;
  /** Сколько дронов поднять после разговора: забирает главный цикл. */
  heat = 0;
  private close() {
    this.open = false;
    this.ch = null;
    $('talk').hidden = true;
    this.onOpen(false);
  }
  private text() {
    return this.phase === 'choice' ? this.lines[this.lines.length - 1] : this.lines[this.i];
  }

  update(dt: number, t: number) {
    if (!this.open || !this.ch) return;
    const { input, sound } = this.g, text = this.text();
    if (this.shown < text.length) {
      this.shown = Math.min(text.length, this.shown + dt * 46);
      this.blip -= dt;
      if (this.blip <= 0 && /\w/.test(text[Math.floor(this.shown) - 1] ?? '')) (this.blip = 0.062), sound.play('blip', this.ch.voice * (0.92 + Math.random() * 0.16));
    }
    if (this.phase === 'choice') {
      if (input.hit('Digit1')) return this.choose(0);
      if (input.hit('Digit2')) return this.choose(1);
      const d = Number(input.hit('KeyS') || input.hit('ArrowDown')) - Number(input.hit('KeyW') || input.hit('ArrowUp'));
      if (d) (this.pick = clamp(this.pick + d, 0, 1)), this.mark(), sound.play('tick');
      if (input.hit('Enter') || input.hit('KeyF')) return this.choose(this.pick);
    } else if (input.hit('Enter') || input.hit('Space') || input.hit('KeyF')) this.next();
    if (!this.open) return;
    const s = this.text().slice(0, Math.floor(this.shown));
    if ($('talk-text').textContent !== s) $('talk-text').textContent = s;
    $('talk-next').hidden = this.phase === 'choice' || this.shown < this.text().length;
    drawPortrait($<HTMLCanvasElement>('talk-face'), this.ch.who, t, this.shown < this.text().length ? 0.5 + 0.5 * Math.sin(t * 23) : 0);
  }
}
