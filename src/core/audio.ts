import { Samples } from './samples';
import { STATIONS, type Station, type StationId, type Synth } from './stations';
import { clamp } from './util';
import { Voice } from './voice';

/** Мотор, шины, ветер, почти все эффекты и музыка радио синтезируются. Голоса и несколько эффектов записаны. */
export type SoundName = 'missile' | 'laser' | 'scan' | 'unscan' | 'grump' | 'purr' | 'meow' | 'hiss' | 'blip' | 'thunder' | 'gate' | 'beep' | 'siren' | 'wail' | 'bell' | 'horn' | 'lock' | 'emp' | 'hack' | 'hacked' | 'boom' | 'glass' | 'thud' | 'pickup' | 'deliver' | 'fail' | 'crash' | 'near' | 'turbo' | 'jump' | 'land' | 'tick' | 'honk' | 'ui';
/** Записанные эффекты и их громкость. Пока файла нет, играет синтез. */
const TAPES: Partial<Record<SoundName, number>> = { meow: 0.28, purr: 0.2, hiss: 0.25, glass: 1, crash: 1, thunder: 1 };
/** Мурчание повторяется по кругу: длина петли и запас перед ней, как в scripts/effects.mjs. */
const LOOP = 2.4, ROLL = 0.1;
/** Громкость музыки: сама по себе и под голосом. */
const MUSIC = 0.34, UNDER = 0.1;
/** Во сколько раз музыка громче на странице радио: там она главная. */
const HALL = 2.3;
/** И в меню: мотора там не слышно, зато и разбудить никого не надо. */
const LOUNGE = 1.5;
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private out!: DynamicsCompressorNode;
  private copy: MediaStreamAudioDestinationNode | null = null;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private eng!: { a: OscillatorNode; b: OscillatorNode; w: OscillatorNode; g: GainNode; wg: GainNode; f: BiquadFilterNode };
  private skid!: GainNode;
  private wind!: GainNode;
  private windF!: BiquadFilterNode;
  private duck!: BiquadFilterNode;
  private step = 0;
  private next = 0;
  private off = false;
  private held = false;
  /** Страница радио: музыка впереди и с эхом зала, мотор еле слышен. Включать до start(). */
  studio = false;
  /** Открыто меню: музыка звучит в полную силу, а не глухо, как из-за двери. */
  private lounge = false;
  private get room() {
    return this.studio ? HALL : this.lounge ? LOUNGE : 1;
  }
  private ear: AnalyserNode | null = null;
  private samples: Samples | null = null;
  private tapes = new Map<SoundName, AudioBuffer>();
  readonly voice = new Voice(
    () => (this.ctx && this.samples && !this.off ? { ctx: this.ctx, samples: this.samples, out: this.master } : null),
    (on) => this.ctx && this.music.gain.setTargetAtTime((on ? UNDER : MUSIC) * this.room, this.ctx.currentTime, on ? 0.08 : 0.35),
  );

  start() {
    if (this.ctx) return void (this.held || this.ctx.resume());
    const c = (this.ctx = new AudioContext());
    const comp = (this.out = c.createDynamicsCompressor());
    comp.threshold.value = -14;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(comp);
    this.duck = c.createBiquadFilter();
    this.duck.type = 'lowpass';
    this.duck.frequency.value = 900;
    this.music = c.createGain();
    this.music.gain.value = MUSIC * this.room;
    this.music.connect(this.duck).connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (this.studio) this.hall(c);

    const osc = (type: OscillatorType, to: AudioNode) => {
      const o = c.createOscillator();
      o.type = type;
      o.connect(to);
      o.start();
      return o;
    };
    const f = c.createBiquadFilter(), g = c.createGain(), wg = c.createGain();
    f.type = 'lowpass';
    f.Q.value = 3;
    g.gain.value = wg.gain.value = 0;
    f.connect(g).connect(this.master);
    wg.connect(this.master);
    this.eng = { a: osc('sawtooth', f), b: osc('square', f), w: osc('triangle', wg), g, wg, f };
    const loop = (type: BiquadFilterType, freq: number, q: number, vol: number) => {
      const s = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain();
      s.buffer = this.noise;
      s.loop = true;
      bf.type = type;
      bf.frequency.value = freq;
      bf.Q.value = q;
      bg.gain.value = vol;
      s.connect(bf).connect(bg).connect(this.master);
      s.start();
      return [bg, bf] as const;
    };
    loop('lowpass', 210, 0.6, 0.05); // гул города
    this.skid = loop('bandpass', 1500, 1.4, 0)[0];
    [this.wind, this.windF] = loop('bandpass', 700, 0.5, 0);
    this.next = c.currentTime + 0.1;
    this.samples = new Samples(c);
    for (const k of Object.keys(TAPES) as SoundName[]) void this.samples.load(`fx/${k}.mp3`).then((b) => b && this.tapes.set(k, b));
  }
  /** Зал: затухающий шум вместо записи настоящего помещения. Заодно отсюда берём уровни для индикатора. */
  private hall(c: AudioContext) {
    const n = Math.round(c.sampleRate * 2.6), b = c.createBuffer(2, n, c.sampleRate), room = c.createConvolver(), wet = c.createGain(), cut = c.createBiquadFilter();
    for (const k of [0, 1]) {
      const d = b.getChannelData(k);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
    }
    room.buffer = b;
    wet.gain.value = 0.34;
    // Бас в эхе превращается в гул.
    cut.type = 'highpass';
    cut.frequency.value = 320;
    this.music.connect(cut).connect(room).connect(wet).connect(this.duck);
    this.ear = c.createAnalyser();
    this.ear.fftSize = 512;
    this.ear.smoothingTimeConstant = 0.78;
    this.duck.connect(this.ear);
  }
  /** Громкость музыки по частотам, 0–255. Пока звука нет — нули. */
  levels(out: Uint8Array<ArrayBuffer>) {
    if (this.ear && !this.off) this.ear.getByteFrequencyData(out);
    else out.fill(0);
  }
  /** Копия всего звука для записи ролика. */
  get stream() {
    if (!this.ctx) return null;
    if (!this.copy) this.out.connect((this.copy = this.ctx.createMediaStreamDestination()));
    return this.copy.stream;
  }
  wake() {
    if (this.ctx && this.ctx.state !== 'running' && !document.hidden && !this.held) void this.ctx.resume();
  }
  /** Вкладку свернули: маленькие игры замолкают целиком. */
  sleep() {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }
  /** Идёт реклама портала: молчим, даже если вкладку свернули и развернули. */
  hold(on: boolean) {
    this.held = on;
    if (on) this.sleep();
    else this.wake();
  }
  get muted() {
    return this.off;
  }
  /** Выключить или включить весь звук. Выбор хранится в настройках. */
  set muted(v: boolean) {
    this.off = v;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  update(s: { speed: number; throttle: number; boost: boolean; slip: number; drift: boolean; active: boolean; lounge?: boolean }) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime, k = clamp(s.speed / 47), set = (p: AudioParam, v: number, q = 0.05) => p.setTargetAtTime(v, t, q);
    if (!!s.lounge !== this.lounge) {
      this.lounge = !!s.lounge;
      if (!this.voice.busy) set(this.music.gain, MUSIC * this.room, 0.3);
    }
    // Вариатор: обороты зависят и от газа, и от скорости.
    const rpm = 46 + k * 118 + s.throttle * 16 + (s.boost ? 34 : 0);
    set(this.eng.a.frequency, rpm);
    set(this.eng.b.frequency, rpm * 0.502);
    set(this.eng.w.frequency, 210 + s.speed * 27 + (s.boost ? 260 : 0), 0.08);
    set(this.eng.f.frequency, 240 + k * 1500 + s.throttle * 420);
    set(this.eng.g.gain, this.studio ? 0.006 : s.active ? 0.05 + s.throttle * 0.045 + (s.boost ? 0.05 : 0) : 0.012);
    set(this.eng.wg.gain, s.active ? 0.004 + k * 0.015 : 0);
    set(this.skid.gain, s.drift ? clamp(Math.abs(s.slip) * 0.5, 0, 0.13) : 0);
    set(this.wind.gain, k * k * 0.16);
    set(this.windF.frequency, 500 + k * 1300);
    set(this.duck.frequency, this.studio || s.lounge ? 15000 : s.active ? (s.boost ? 14000 : 7500) : 800, 0.25);
    this.sequence(t);
  }

  private env(to: AudioNode, t: number, a: number, peak: number, d: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(to);
    return g;
  }
  private tone(type: OscillatorType, f0: number, f1: number, t: number, a: number, peak: number, d: number, to: AudioNode = this.master, cut = 0) {
    const c = this.ctx!, o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    let dst: AudioNode = this.env(to, t, a, peak, d);
    if (cut) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 7;
      f.frequency.setValueAtTime(cut, t);
      f.frequency.exponentialRampToValueAtTime(cut * 0.22, t + d);
      f.connect(dst);
      dst = f;
    }
    o.connect(dst);
    o.start(t);
    o.stop(t + a + d + 0.05);
  }
  private hiss(t: number, peak: number, d: number, type: BiquadFilterType, freq: number, to: AudioNode = this.master) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    s.connect(f).connect(this.env(to, t, 0.002, peak, d));
    s.start(t, Math.random());
    s.stop(t + d + 0.05);
  }

  /** Станция, которая сейчас играет, и накал погони: с ним растут темп и ударные. */
  private station: Station | null = STATIONS.old;
  heat = 0;
  private bar = 0;
  /** Переключает станцию: шорох настройки, и новая музыка с первого такта. null — тишина. */
  tune(id: StationId | Station | null) {
    const s = typeof id === 'string' ? STATIONS[id] : id;
    if (s === this.station) return;
    this.station = s;
    const t = this.now();
    this.step = this.bar = 0;
    if (t < 0) return;
    this.next = t + 0.42;
    this.hiss(t, 0.16, 0.4, 'bandpass', 1900);
    for (let i = 0; i < 3; i++) this.tone('sine', 500 + Math.random() * 1800, 900 + Math.random() * 2400, t + i * 0.12, 0.02, 0.03, 0.12);
  }
  private synth: Synth = {
    tone: (type, f0, f1, t, a, peak, d, cut = 0) => this.tone(type, f0, f1, t, a, peak, d, this.music, cut),
    hiss: (t, peak, d, type, freq) => this.hiss(t, peak, d, type, freq, this.music),
  };
  /** Расписать музыку наперёд. Свёрнутую вкладку браузер будит раз в секунду, там запас нужен больше. */
  pump(far: number) {
    const t = this.now();
    if (t >= 0) this.sequence(t, far);
  }
  get clock() {
    return this.ctx?.currentTime ?? 0;
  }
  private sequence(now: number, far = 0.16) {
    const s = this.station;
    if (!s) return;
    if (this.next < now - 0.5) this.next = now + 0.05;
    while (this.next < now + far) {
      const S = 60 / (s.bpm * (1 + this.heat * 0.16)) / 4, i = this.step % 16;
      s.play(this.synth, i, this.bar, this.next + (i % 2 ? (s.swing ?? 0) * S : 0), S, this.heat);
      if (i === 15) this.bar++;
      this.step++;
      this.next += S;
    }
  }

  /** Браузер уже разрешил звук. */
  get awake() {
    return this.ctx?.state === 'running';
  }
  private now() {
    return this.ctx && this.ctx.state === 'running' ? this.ctx.currentTime : -1;
  }
  /** Крик с улицы: звучит с той стороны, где стоит человек, и микрофон ведущего не занимает. Опоздавший крик не играет. */
  shout(file: string, pan: number, loud: number) {
    const { ctx, samples } = this, late = performance.now() + 500;
    if (this.now() < 0 || !ctx || !samples || this.off) return;
    void samples.load(file).then((b) => {
      samples.drop(file);
      if (!b || this.off || performance.now() > late) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
      s.buffer = b;
      g.gain.value = loud;
      p.pan.value = pan;
      s.connect(g).connect(p).connect(this.master);
      s.start();
    });
  }
  /** Загрузить заранее: кричат сразу, ждать файл некогда. */
  ready(file: string) {
    void this.samples?.load(file);
  }
  /** Записанный эффект. Высота чуть гуляет, чтобы подряд не звучало одно и то же. */
  private tape(b: AudioBuffer, t: number, v: number) {
    const s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    s.buffer = b;
    s.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = v;
    s.connect(g).connect(this.master);
    s.start(t);
  }
  private purring: { s: AudioBufferSourceNode; g: GainNode; end: number } | null = null;
  /** Кот мурчит, пока эффект просят снова и снова: каждый вызов продлевает петлю ещё на мгновение. */
  private rumble(b: AudioBuffer, t: number, p: number) {
    let q = this.purring;
    if (!q || t > q.end) {
      const s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
      s.buffer = b;
      s.loop = true;
      s.loopStart = ROLL;
      s.loopEnd = ROLL + LOOP;
      g.gain.value = 0;
      s.connect(g).connect(this.master);
      s.start(t, ROLL);
      q = this.purring = { s, g, end: 0 };
    }
    q.s.playbackRate.value = 0.75 + p * 0.3;
    q.g.gain.cancelScheduledValues(t);
    q.g.gain.setTargetAtTime(TAPES.purr!, t, 0.05);
    q.g.gain.setTargetAtTime(0, t + 0.12, 0.07);
    q.s.stop(t + 0.7);
    q.end = t + 0.6;
  }
  onPlay: ((k: SoundName, p: number) => void) | null = null;
  play(k: SoundName, p = 1) {
    this.onPlay?.(k, p);
    const t = this.now(), tape = this.tapes.get(k);
    if (t < 0) return;
    if (tape) return k === 'purr' ? this.rumble(tape, t, p) : this.tape(tape, k === 'thunder' ? t + p : t, TAPES[k]! * (k === 'thunder' ? 1 : p));
    const seq = (n: number[], gap: number, v: number, d: number) => n.forEach((f, i) => (this.tone('square', f, f, t + i * gap, 0.004, v, d, this.master, 4200), this.tone('sine', f * 2, f * 2, t + i * gap, 0.004, v, d * 1.6)));
    if (k === 'pickup') seq([440, 659, 880], 0.07, 0.1, 0.16);
    if (k === 'deliver') seq([523, 659, 784, 1047, 1319], 0.075, 0.12, 0.24);
    if (k === 'fail') seq([330, 262, 196], 0.13, 0.12, 0.22);
    if (k === 'near') this.hiss(t, 0.3, 0.22, 'bandpass', 2400), this.tone('sine', 900, 1500, t, 0.005, 0.07, 0.12);
    if (k === 'turbo') this.tone('sawtooth', 160, 900, t, 0.02, 0.14, 0.32, this.master, 3000), this.hiss(t, 0.25, 0.35, 'highpass', 1800);
    if (k === 'jump') this.tone('sine', 260, 620, t, 0.01, 0.1, 0.22);
    if (k === 'land') this.tone('sine', 120, 45, t, 0.002, 0.45, 0.16), this.hiss(t, 0.2, 0.12, 'lowpass', 900);
    if (k === 'crash') this.tone('sine', 170, 38, t, 0.002, 0.75 * p, 0.28), this.hiss(t, 0.55 * p, 0.3, 'lowpass', 2600), this.tone('square', 1900, 700, t, 0.002, 0.05 * p, 0.14);
    if (k === 'scan') this.tone('sine', 280, 1650, t, 0.02, 0.12, 0.42), this.tone('triangle', 560, 3300, t + 0.05, 0.02, 0.035, 0.4), this.hiss(t, 0.1, 0.5, 'bandpass', 3400);
    if (k === 'unscan') this.tone('sine', 1100, 240, t, 0.01, 0.09, 0.26);
    if (k === 'grump') for (const [i, f] of [190, 150, 118].entries()) this.tone('sawtooth', f, f * 0.72, t + i * 0.13, 0.015, 0.15, 0.1, this.master, 900);
    if (k === 'purr') this.tone('sawtooth', 58 * p, 46 * p, t, 0.006, 0.13, 0.03, this.master, 520);
    if (k === 'meow') this.tone('sawtooth', 560, 880, t, 0.05, 0.06, 0.16, this.master, 2600), this.tone('sawtooth', 860, 430, t + 0.18, 0.02, 0.07, 0.34, this.master, 2200);
    if (k === 'hiss') this.tone('sawtooth', 1900, 2600, t, 0.02, 0.025, 0.3, this.master, 6500);
    if (k === 'blip') this.tone('triangle', 330 * p, 300 * p, t, 0.004, 0.11, 0.05);
    if (k === 'thunder') this.hiss(t + p, 0.9, 2.6, 'lowpass', 170), this.hiss(t + p, 0.5, 0.5, 'lowpass', 900), this.tone('sine', 60, 24, t + p, 0.02, 0.6, 1.8);
    if (k === 'gate') seq([784, 1175], 0.06, 0.09, 0.14);
    if (k === 'beep') this.tone('square', 900 * p + 300, 900 * p + 300, t, 0.002, 0.07, 0.06);
    if (k === 'siren') for (let i = 0; i < 3; i++) this.tone('sawtooth', 520, 780, t + i * 0.28, 0.03, 0.07, 0.2, this.master, 2600);
    if (k === 'bell') for (const d of [0, 0.19]) for (const [f, a] of [[1244, 0.11], [2490, 0.05], [3390, 0.03]]) this.tone('sine', f, f * 0.995, t + d, 0.002, a * p, 0.55);
    if (k === 'horn') for (const f of [98, 123.5, 147]) this.tone('sawtooth', f * 0.98, f, t, 0.18, 0.075 * p, 1.7, this.master, 520);
    if (k === 'wail') this.tone('triangle', 610, 990, t, 0.05, 0.075 * p, 0.62, this.master, 2400), this.tone('triangle', 990, 610, t + 0.6, 0.05, 0.075 * p, 0.62, this.master, 2400);
    if (k === 'lock') for (let i = 0; i < 4; i++) this.tone('square', 1480, 1480, t + i * 0.09, 0.002, 0.07, 0.04);
    if (k === 'emp') this.tone('sawtooth', 1400, 50, t, 0.004, 0.3, 0.6, this.master, 5000), this.hiss(t, 0.35, 0.5, 'bandpass', 3000);
    if (k === 'hack') this.tone('square', 600 + p * 900, 900 + p * 1100, t, 0.002, 0.045, 0.04);
    if (k === 'hacked') seq([988, 1319, 1976], 0.06, 0.09, 0.18);
    if (k === 'boom') this.tone('sine', 110, 28, t, 0.003, 0.9 * p, 0.7), this.hiss(t, 0.7 * p, 0.8, 'lowpass', 1400), this.hiss(t, 0.25 * p, 0.25, 'highpass', 3000);
    if (k === 'missile') this.hiss(t, 0.32, 0.9, 'bandpass', 1300), this.tone('sawtooth', 900, 180, t, 0.01, 0.07, 0.8, this.master, 3200);
    if (k === 'laser') this.tone('sawtooth', 2400, 320, t, 0.01, 0.12, 0.55, this.master, 7000), this.tone('square', 90, 60, t, 0.01, 0.16, 0.6, this.master, 900), this.hiss(t, 0.25, 0.6, 'highpass', 3000);
    if (k === 'thud') this.tone('sine', 210, 70, t, 0.002, 0.4 * p, 0.12), this.hiss(t, 0.22 * p, 0.09, 'bandpass', 1100);
    if (k === 'glass') {
      this.hiss(t, 0.5 * p, 0.5, 'highpass', 4200);
      for (let i = 0; i < 9; i++) this.tone('triangle', 2200 + Math.random() * 3600, 1800 + Math.random() * 2000, t + Math.random() * 0.35, 0.002, 0.05, 0.12);
    }
    if (k === 'tick') this.tone('square', 1250, 1250, t, 0.002, 0.06, 0.05);
    if (k === 'honk') for (const f of [392, 494]) this.tone('sawtooth', f, f, t, 0.02, 0.05 * p, 0.32, this.master, 2200);
    if (k === 'ui') this.tone('square', 520, 780, t, 0.003, 0.09, 0.12, this.master, 3000);
  }
}
