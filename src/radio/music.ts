import { type Station, type Synth, hz } from '../core/stations';
import { rng } from '../core/util';

/**
 * Музыка Radio Midnight сочиняется на ходу. Номер композиции задаёт всё: темп, тональность, аккорды, бас, арпеджио и мелодию,
 * поэтому «Мокрый асфальт» всегда звучит одинаково, а всего композиций сколько угодно.
 */
export interface Track { bpm: number; bars: number; play(s: Synth, i: number, bar: number, t: number, S: number): void }

const MINOR = [0, 2, 3, 5, 7, 8, 10], CHORDS = [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 6, 5, 6], [0, 2, 6, 5], [3, 0, 5, 6], [0, 4, 5, 3], [5, 2, 6, 0]];
/** Ритм мелодии в одном такте: [шаг, длина]. */
const RHYTHM: [number, number][][] = [[[0, 6], [6, 2], [8, 8]], [[0, 3], [3, 3], [6, 10]], [[0, 10], [12, 2], [14, 2]], [[2, 2], [4, 4], [8, 6]], [[0, 4], [4, 2], [6, 2], [8, 8]], [[0, 14]], [[4, 2], [6, 2], [8, 4], [12, 4]]];
const BASS = ['x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.', 'x.xxx.xxx.xxx.xx', 'x.......x.....x.', '..x...x...x...x.'];
const ARP = [[0, 1, 2, 3, 2, 1, 0, 1], [0, 2, 1, 3, 0, 2, 1, 2], [3, 2, 1, 0, 3, 2, 1, 2], [0, 1, 2, 0, 1, 2, 3, 2]];
/** Из чего состоит песня, по восемь тактов: p — аккорды, a — арпеджио, b — бас, d — ударные, h — только тарелки, m — мелодия. */
const FORMS = [['pa', 'pab', 'pbd', 'pabd', 'pabdm', 'pam', 'pabdm', 'pa'], ['p', 'pbh', 'pbd', 'pbdm', 'pabd', 'ph', 'pabdm', 'pa'], ['ah', 'abh', 'pabd', 'pbdm', 'pabdm', 'pa', 'pabdm', 'pah']];

export function makeTrack(seed: number): Track {
  const r = rng(seed * 7919 + 17), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  for (let k = 0; k < 5; k++) r();
  const bpm = 76 + Math.floor(r() * 21), key = 33 + Math.floor(r() * 9), prog = pick(CHORDS), slow = r() < 0.45 ? 2 : 1, form = pick(FORMS), bass = pick(BASS), arp = pick(ARP), fast = r() < 0.5, kit = Math.floor(r() * 3), lead: OscillatorType = r() < 0.5 ? 'square' : 'sawtooth', ninth = r() < 0.5;
  const note = (d: number) => key + 12 * Math.floor(d / 7) + MINOR[((d % 7) + 7) % 7];
  // Аккорд берём в том обращении, где пальцы сдвигаются меньше всего.
  let near = key + 29;
  const pads = prog.map((c) => {
    const tones = [c, c + 2, c + 4, c + (ninth ? 8 : 6)].map((d) => {
      let n = note(d);
      while (n < near - 6) n += 12;
      while (n > near + 6) n -= 12;
      return n;
    }).sort((a, b) => a - b);
    near = Math.round((near * 2 + tones.reduce((a, b) => a + b, 0) / 4) / 3);
    return tones;
  });
  // Мелодия: мотив из двух тактов, его повтор и другой конец. На сильных долях — звуки аккорда.
  const walk = (from: number) => pick(RHYTHM).map(([i, len]) => ({ i, len, d: (from += Math.floor(r() * 5) - 2) })), one = walk(16), two = walk(17), end = walk(15), last = walk(14), song = [one, two, one, end, one, two, last, [{ i: 0, len: 16, d: 14 }]];
  const snap = (d: number, c: number) => [0, 1, -1, 2].map((k) => d + k).find((q) => [0, 2, 4].includes((((q - c) % 7) + 7) % 7)) ?? d;
  const at = (bar: number) => Math.floor(bar / slow) % prog.length;
  return {
    bpm,
    bars: form.length * 8,
    play(s, i, bar, t, S) {
      const part = form[Math.floor(bar / 8)], c = at(bar), root = note(prog[c]), long = S * 16 * slow, on = (k: string) => part.includes(k), eight = bar % 8;
      if (on('p') && i === 0 && bar % slow === 0) for (const n of pads[c]) for (const d of [-0.06, 0.07]) s.tone('sawtooth', hz(n + d), hz(n + d), t, Math.min(0.7, S * 4), 0.085, long * 2.2, 1900);
      if (on('b') && bass[i] === 'x') {
        const up = bass === BASS[0] && i % 4 === 2 ? 12 : 0, d = bass === BASS[3] ? S * 7 : S * 1.7;
        s.tone('sawtooth', hz(root + up), hz(root + up), t, 0.005, 0.3, d * 1.2, 700 + 260 * Math.sin((bar * 16 + i) * 0.04));
        s.tone('sine', hz(root), hz(root), t, 0.006, 0.34, d * 1.3);
      }
      if (on('a') && (fast || i % 2 === 0)) {
        const k = arp[(fast ? i : i / 2) % 8], n = pads[c][k] + (fast && i > 7 ? 12 : 0) + 12, v = (i % 4 ? 0.05 : 0.08) * (on('m') ? 0.7 : 1);
        s.tone('triangle', hz(n), hz(n), t, 0.004, v * 1.5, 0.2);
        s.tone('sawtooth', hz(n), hz(n), t, 0.004, v, 0.16, 1500 + 1100 * Math.sin((bar * 16 + i) * 0.021));
        // Эхо через три шага, тише.
        s.tone('triangle', hz(n), hz(n), t + S * 3, 0.004, v * 0.5, 0.18);
      }
      if (on('m')) for (const q of song[eight]) if (q.i === i) {
        const n = note((i % 8 === 0 || q.len > 5 ? snap(q.d, prog[c]) : q.d) + 7), d = q.len * S;
        for (const [late, v] of [[0, 1], [3, 0.36], [6, 0.15]]) s.tone(lead, hz(n), hz(n), t + late * S, 0.02, 0.085 * v, d * 1.5, 2900);
        s.tone('sine', hz(n), hz(n), t, 0.03, 0.13, d * 1.5);
      }
      if (on('d')) {
        const fill = eight === 7 && i > 11;
        if (kit === 1 ? i % 4 === 0 : kit === 2 ? i === 0 || i === 10 : i === 0 || i === 8 || (i === 14 && bar % 2)) s.tone('sine', 138, 43, t, 0.002, 0.72, 0.22);
        if (kit === 2 ? i === 8 : i % 8 === 4) s.hiss(t, 0.26, 0.24, 'bandpass', 1600), s.hiss(t, 0.08, 0.3, 'highpass', 4200), s.tone('triangle', 196, 118, t, 0.002, 0.2, 0.14);
        if (fill) s.tone('sine', 210 - (i - 12) * 34, 96 - (i - 12) * 12, t, 0.003, 0.34, 0.24);
      }
      if ((on('d') || on('h')) && i % 2 === 0) s.hiss(t, i % 4 === 2 ? 0.075 : 0.035, i % 8 === 6 ? 0.14 : 0.035, 'highpass', 8600);
      if (i === 0 && bar % 8 === 0 && bar) s.hiss(t, 0.09, 1.4, 'highpass', 5200);
    },
  };
}

/** Станция, на которой композиции идут одна за другой без конца. */
export class Midnight implements Station {
  readonly id = 'midnight';
  readonly name = 'Radio Midnight';
  readonly freq = '00.0';
  private order: number[] = [];
  private from = 0;
  private cut = false;
  round = 0;
  no = 0;
  track: Track;
  /** Началась композиция: какая, который раз и через какое время её услышат. */
  onTrack: (no: number, round: number, at: number) => void = () => {};
  /** Середина песни: барабаны стихли, ведущему самое время сказать слово. */
  onBreak: () => void = () => {};

  constructor(private total: number) {
    this.track = this.pull();
  }
  get bpm() {
    return this.track.bpm;
  }
  private pull() {
    if (!this.order.length) {
      const all = Array.from({ length: this.total }, (_, i) => i).sort(() => Math.random() - 0.5);
      // Последняя не должна сразу прозвучать снова.
      if (all[all.length - 1] === this.no) all.reverse();
      this.order = all;
      this.round++;
    }
    this.no = this.order.pop()!;
    return makeTrack(this.no + 1 + (this.round - 1) * 100);
  }
  /** Следующая с ближайшего такта. */
  skip() {
    this.cut = true;
  }
  /** Сообщить о том, что играет сейчас: после переключения станции. */
  play(s: Synth, i: number, bar: number, t: number, S: number) {
    if (bar < this.from) this.from = bar;
    if (i === 0 && (this.cut || bar - this.from >= this.track.bars)) (this.track = this.pull()), (this.from = bar), (this.cut = false);
    if (i === 0 && bar === this.from) this.onTrack(this.no, this.round, t);
    if (i === 0 && bar - this.from === 40) this.onBreak();
    this.track.play(s, i, bar - this.from, t, S);
  }
}

/** Заглавная тема: «Оранжевые отблески» по кругу. Начинается не со вступления, а с ударных: в меню ждать некогда. */
const TITLE = makeTrack(14), ENTER = 24;
export const THEME: Station = { id: 'midnight', name: 'Radio Midnight', freq: '00.0', bpm: TITLE.bpm, play: (s, i, bar, t, S) => TITLE.play(s, i, (bar + ENTER) % TITLE.bars, t, S) };
