import type { Samples } from './samples';
import { voiceFile } from './voice-id';

/** Куда играть. Контекст появляется после первого касания, поэтому отдаётся функцией. */
interface Rig { ctx: AudioContext; samples: Samples; out: AudioNode }

/** Реплика вслух: wait — запись в пути, on — звучит, end — сказана, cut — прервана, none — записи нет. */
export class Take {
  state: 'wait' | 'on' | 'end' | 'cut' | 'none' = 'none';
  dur = 0;
  buf: AudioBuffer | null = null;
  src: AudioBufferSourceNode | null = null;
  gain: GainNode | null = null;
  /** Сколько сказано к последней остановке и когда речь пошла дальше. */
  done = 0;
  from = 0;
  constructor(readonly dj: boolean, readonly file: string, readonly loud: number) {}
  /** Сколько секунд уже прозвучало. */
  get at() {
    return this.src ? Math.min(this.dur, this.done + Math.max(0, this.src.context.currentTime - this.from)) : this.done;
  }
  get live() {
    return this.state === 'wait' || this.state === 'on';
  }
}

/** Микрофон один: два голоса сразу не звучат. Персонаж прерывает ведущего, ведущий не прерывает никого. */
export class Voice {
  private now: Take | null = null;
  private held = false;

  /** rig отдаёт null, когда звук выключен. duck приглушает музыку станции. */
  constructor(private rig: () => Rig | null, private duck: (on: boolean) => void) {}

  get busy() {
    return !!this.now?.live;
  }
  /** Говорит персонаж: охрана и банды его не перебивают. */
  get cast() {
    return this.busy && !this.now!.dj;
  }
  /**
   * patience — сколько секунд ждать загрузки: опоздавшая запись не играет, чтобы не говорить невпопад.
   * loud — громкость: на ходу голос перекрывает мотор и ветер, в разговоре вокруг тихо.
   */
  say(who: string, text: string, patience = 0.8, loud = 1.1): Take {
    const rig = this.rig(), t = new Take(who === 'dj', voiceFile(who, text), loud);
    if (t.dj && this.busy) return t;
    this.stop();
    if (!rig) return t;
    this.now = t;
    t.state = 'wait';
    setTimeout(() => t.state === 'wait' && (t.state = 'none'), patience * 1000);
    void rig.samples.load(t.file).then((b) => {
      if (t.state !== 'wait') return;
      if (!b) return void (t.state = 'none');
      t.buf = b;
      t.dur = b.duration;
      t.state = 'on';
      if (!this.held) this.run(t);
    });
    return t;
  }
  /** Загрузить заранее то, что скоро понадобится. */
  prepare(who: string, texts: string[]) {
    for (const t of texts) void this.rig()?.samples.load(voiceFile(who, t));
  }
  /** Не понадобилось: освободить память. */
  forget(who: string, texts: string[]) {
    for (const t of texts) this.rig()?.samples.drop(voiceFile(who, t));
  }
  /** Крикнуть в эфир, если его не занял персонаж. */
  bark(who: string, text: string) {
    if (!this.cast) this.say(who, text, 1.2, ON_ROAD);
  }
  /** Замолчать. С аргументом 'dj' или 'cast' — только если говорит он. */
  stop(who?: 'dj' | 'cast') {
    const t = this.now;
    if (!t || (who && t.dj !== (who === 'dj'))) return;
    this.now = null;
    if (!t.live) return;
    t.state = 'cut';
    this.mute(t);
    this.rig()?.samples.drop(t.file);
  }
  /** Пауза: голос замирает на полуслове и потом продолжает с того же места. */
  hold(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    const t = this.now;
    if (t?.state !== 'on') return;
    if (on) this.mute(t);
    else this.run(t);
  }

  private run(t: Take) {
    const rig = this.rig();
    if (!rig) return this.end(t);
    const { ctx, out } = rig, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = t.buf;
    g.gain.value = t.loud;
    s.connect(g).connect(out);
    s.onended = () => t.src === s && this.end(t);
    s.start(0, t.done);
    t.src = s;
    t.gain = g;
    t.from = ctx.currentTime;
    this.duck(true);
  }
  private end(t: Take) {
    t.done = t.dur;
    t.src = null;
    t.state = 'end';
    this.duck(false);
    this.rig()?.samples.drop(t.file);
  }
  /** Снять звук без щелчка и запомнить место. */
  private mute(t: Take) {
    const { src, gain } = t;
    t.done = t.at;
    t.src = null;
    if (!src || !gain) return;
    const now = src.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.02);
    src.stop(now + 0.12);
    this.duck(false);
  }
}
/** Громкость голоса на ходу. */
export const ON_ROAD = 1.8;
