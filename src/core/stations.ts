/** Чем играет станция: тон и шум уже подключены к громкости музыки. */
export interface Synth {
  tone(type: OscillatorType, f0: number, f1: number, t: number, a: number, peak: number, d: number, cut?: number): void;
  hiss(t: number, peak: number, d: number, type: BiquadFilterType, freq: number): void;
}
export type StationId = 'old' | 'huta' | 'kazimierz' | 'podgorze' | 'boss';
export interface Station {
  id: StationId | 'midnight';
  name: string;
  freq: string;
  bpm: number;
  /** Доля шага, на которую запаздывают слабые доли. */
  swing?: number;
  /** Один шестнадцатый шаг: i — шаг в такте, bar — номер такта, S — длина шага, heat — накал погони 0–1. */
  play(s: Synth, i: number, bar: number, t: number, S: number, heat: number): void;
}
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** Мелодия строкой: ноты MIDI через пробел, точка — пауза. */
const line = (...bars: string[]) => bars.map((b) => b.split(' ').map((n) => (n === '.' ? 0 : Number(n))));

const drive = (s: Synth, i: number, t: number, heat: number) => {
  // Погоня: частые тарелки и дробь малого в конце такта.
  if (heat < 0.3) return;
  s.hiss(t, 0.05 + heat * 0.07, 0.025, 'highpass', 9800);
  if (i > 11 && heat > 0.55) s.hiss(t, 0.12 + (i - 11) * 0.05, 0.07, 'bandpass', 2300);
};

/** Фанфара с башни. Обрывается на полуслове, как и положено хейналу. */
const BUGLE = line('72 . . 76 79 . . 84 . . 79 . 84 . . .', '88 . . 84 79 . . 76 . . 79 . 72 . . .', '72 . . 76 79 . . 84 . . 88 . 91 . . .', '88 . 84 . 79 . 84 . . . . . . . . .');
const old: Station = {
  id: 'old', name: 'Hejnał FM', freq: '88.9', bpm: 112,
  play(s, i, n, t, S, heat) {
    const bar = n % 8, root = [33, 33, 29, 29, 26, 26, 28, 31][bar], minor = [1, 1, 0, 0, 1, 1, 1, 0][bar];
    if (i % 4 === 0) s.tone('sine', 150, 42, t, 0.002, 0.95, 0.2);
    if (i % 8 === 4) s.hiss(t, 0.42, 0.16, 'bandpass', 1700);
    if (i % 2 === 1 || i % 4 === 2) s.hiss(t, i % 4 === 2 ? 0.16 : 0.07, i % 4 === 2 ? 0.09 : 0.03, 'highpass', 8200);
    const arp = [0, 0, 12, 0, 0, 7, 12, 0, 0, 0, 12, 10, 0, 7, 12, 15][i];
    if (i % 4) s.tone('sawtooth', hz(root + arp), hz(root + arp), t, 0.004, 0.3, 0.13, 900 + 700 * Math.sin((n * 16 + i) * 0.05) + (i % 4 === 2 ? 700 : 0));
    if (i === 0) for (const k of [24, 24 + (minor ? 3 : 4), 31, 36]) for (const d of [-0.07, 0.07]) s.tone('sawtooth', hz(root + k + d), hz(root + k + d), t, 0.35, 0.035, S * 15, 1600);
    const mel = [[0, 0], [3, 3], [6, 7], [10, 10], [12, 7]].find((m) => m[0] === i);
    if (bar % 4 > 1 && mel) s.tone('square', hz(root + 36 + mel[1]), hz(root + 36 + mel[1]), t, 0.004, 0.06, 0.32, 3200);
    const b = n % 16 < 4 ? BUGLE[n % 16][i] : 0;
    if (b) for (const d of [-0.05, 0.05]) s.tone('sawtooth', hz(b - 0.4 + d), hz(b + d), t, 0.03, 0.06, S * 2.6, 3600);
    drive(s, i, t, heat);
  },
};

/** Клезмер в подвале: контрабас через шаг, аккордеон на слабую долю, кларнет сверху. */
const CLARINET = line(
  '74 . 75 74 72 . 70 . 69 . 70 72 69 . 66 .', '67 . 69 70 69 . 67 . 66 . 63 . 62 . . .',
  '74 . 75 74 78 . 75 . 74 . 72 70 72 . 74 .', '70 . 69 67 66 . 69 . 67 . . . . . 62 63',
  '66 . 67 69 70 . 69 67 69 . 66 . 63 . 66 .', '67 . 70 . 74 . 72 70 69 70 69 67 66 . 63 .',
  '62 63 66 67 69 . 70 . 72 . 70 69 70 . 69 .', '66 . 63 . 62 . 74 . 62 . . . . . . .',
);
const kazimierz: Station = {
  id: 'kazimierz', name: 'Piwnica Radio', freq: '101.3', bpm: 124, swing: 0.16,
  play(s, i, n, t, S, heat) {
    const bar = n % 8, root = [38, 38, 38, 43, 38, 43, 36, 38][bar], minor = root === 43;
    if (i % 8 === 0) s.tone('triangle', hz(root), hz(root), t, 0.006, 0.8, 0.24, 700), s.tone('sine', 130, 46, t, 0.002, 0.5, 0.14);
    if (i % 8 === 4) s.tone('triangle', hz(root - 5), hz(root - 5), t, 0.006, 0.7, 0.22, 700), s.hiss(t, 0.2, 0.1, 'bandpass', 2100);
    if (i % 4 === 2) {
      for (const k of [24, 24 + (minor ? 3 : 4), 31]) for (const d of [-0.09, 0.09]) s.tone('square', hz(root + k + d), hz(root + k + d), t, 0.012, 0.035, 0.09, 2400);
      s.hiss(t, 0.12, 0.05, 'highpass', 7000);
    }
    const c = CLARINET[bar][i];
    if (c && n % 16 > 1) {
      // Форшлаг снизу, чтобы кларнет звучал живым.
      s.tone('square', hz(c - 1), hz(c), t, 0.008, 0.05, 0.05, 2600);
      s.tone('square', hz(c), hz(c), t + 0.045, 0.012, 0.085, S * 1.9, 2300);
      s.tone('sine', hz(c + 12), hz(c + 12), t + 0.045, 0.02, 0.025, S * 1.5);
    }
    if (n % 16 > 7 && i % 8 === 6) s.hiss(t, 0.24, 0.03, 'highpass', 5200), s.hiss(t + S, 0.2, 0.03, 'highpass', 5200);
    drive(s, i, t, heat);
  },
};

/** Глубокий хаус над рекой: мягкие аккорды и длинный низ. */
const CHORDS = [[53, 56, 60, 63, 67], [53, 56, 60, 65, 68], [55, 60, 63, 67, 72], [55, 58, 63, 65, 70]];
const podgorze: Station = {
  id: 'podgorze', name: 'Kopiec FM', freq: '94.7', bpm: 118, swing: 0.1,
  play(s, i, n, t, S, heat) {
    const b = Math.floor(n / 2) % 4, root = [29, 25, 32, 27][b], ch = CHORDS[b];
    if (i % 4 === 0) s.tone('sine', 120, 44, t, 0.003, 0.9, 0.22);
    if (i % 4 === 2) s.hiss(t, 0.2, 0.08, 'highpass', 9000);
    if (i % 8 === 4) s.hiss(t, 0.3, 0.12, 'bandpass', 1400);
    if (i % 2) s.hiss(t, 0.05, 0.02, 'highpass', 11000);
    if ([0, 3, 6, 11, 14].includes(i)) s.tone('sine', hz(root + (i === 11 ? 12 : 0)), hz(root + (i === 11 ? 12 : 0)), t, 0.01, 0.75, 0.2), s.tone('triangle', hz(root + 12), hz(root + 12), t, 0.01, 0.16, 0.16, 500);
    if ([2, 7, 10].includes(i)) for (const k of ch) s.tone('triangle', hz(k), hz(k), t, 0.008, 0.075, 0.42, 1500), s.tone('sine', hz(k + 12), hz(k + 12), t, 0.004, 0.022, 0.6);
    if (n % 2 === 0 && i === 0) for (const k of ch) s.tone('sawtooth', hz(k + 0.06), hz(k), t, 0.9, 0.012, S * 30, 900);
    const p = n % 8 > 3 ? [72, 0, 0, 75, 0, 0, 79, 0, 0, 0, 77, 0, 75, 0, 0, 0][(i + (n % 2) * 4) % 16] : 0;
    if (p) for (let e = 0; e < 3; e++) s.tone('sine', hz(p), hz(p), t + e * S * 3, 0.004, 0.07 / (1 + e * 1.3), 0.3);
    drive(s, i, t, heat);
  },
};

/** Индустриальное техно комбината: грязная бочка, кислотный бас и удары по рельсу. */
const ACID = [28, 28, 40, 28, 29, 28, 31, 28, 28, 40, 28, 34, 28, 29, 40, 31];
const huta: Station = {
  id: 'huta', name: 'Kombinat 1949', freq: '104.9', bpm: 134,
  play(s, i, n, t, _S, heat) {
    const w = 0.5 + 0.5 * Math.sin(n * 0.4);
    if (i % 4 === 0) s.tone('sine', 190, 40, t, 0.001, 1, 0.24), s.tone('square', 62, 44, t, 0.001, 0.22, 0.16, 420), s.hiss(t, 0.3, 0.018, 'highpass', 3500);
    if (i % 4 === 2) s.hiss(t, 0.2, 0.06, 'highpass', 8600);
    if (i % 8 === 4) s.hiss(t, 0.36, 0.2, 'bandpass', 1100);
    if (n % 8 !== 7) s.tone('sawtooth', hz(ACID[i]), hz(ACID[(i + 1) % 16]), t, 0.004, [2, 7, 9, 14].includes(i) ? 0.36 : 0.24, 0.12, 500 + 2600 * w * (i % 3 === 0 ? 1 : 0.55));
    // Молот по металлу: негармоничные частоты и длинный хвост.
    if ((n % 2 === 1 && i === 6) || (n % 4 === 3 && i === 13)) for (const k of [1, 1.41, 2.09, 2.76]) s.tone('triangle', 520 * k, 512 * k, t, 0.001, 0.07 / k, 0.7);
    if (n % 8 > 3 && i === 0) for (const k of [40, 41, 47]) s.tone('sawtooth', hz(k), hz(k), t, 0.02, 0.05, 0.5, 1300);
    drive(s, i, t, heat);
  },
};

/** Корпорация глушит эфир: минор, сирена и тяжёлый бас. */
const boss: Station = {
  id: 'boss', name: 'KRAKORP override', freq: '66.6', bpm: 150,
  play(s, i, n, t, S, heat) {
    const bar = n % 8, root = [26, 26, 29, 26, 25, 25, 33, 32][bar];
    if (i % 4 === 0 || (n % 2 === 1 && i === 14)) s.tone('sine', 180, 40, t, 0.001, 1, 0.2);
    if (i % 8 === 4) s.hiss(t, 0.5, 0.2, 'bandpass', 1500), s.tone('triangle', 230, 120, t, 0.002, 0.3, 0.1);
    s.hiss(t, i % 4 === 2 ? 0.15 : 0.06, 0.035, 'highpass', 8800);
    if (i % 4) s.tone('sawtooth', hz(root + [0, 0, 0, 12][i % 4]), hz(root + [0, 0, 0, 12][i % 4]), t, 0.003, 0.34, 0.09, 1400 + bar * 180);
    if (i % 8 === 0) for (const k of [24, 27, 31]) for (const d of [-0.1, 0.1]) s.tone('sawtooth', hz(root + k + d), hz(root + k + d), t, 0.01, 0.05, S * 5, 2600);
    if (n % 4 === 3 && i % 2 === 0) s.tone('square', hz(root + 48 + (i % 4 ? 1 : 0)), hz(root + 48 + (i % 4 ? 1 : 0)), t, 0.004, 0.05, 0.1, 3800);
    if (n % 8 === 0 && i === 0) s.tone('sawtooth', 55, 52, t, 0.4, 0.2, S * 14, 380);
    drive(s, i, t, Math.max(0.5, heat));
  },
};
export const STATIONS: Record<StationId, Station> = { old, kazimierz, podgorze, huta, boss };
