import { STATIONS, type StationId } from '../core/stations';
import { damp } from '../core/util';
import type { ZoneId } from '../world/district';
import type { Game } from './ctx';
import { SETTINGS, type Save, persist, save } from './save';

export type DjEvent =
  | 'start' | 'trick' | 'drift' | 'near' | 'fall' | 'late' | 'cold' | 'fast' | 'purr' | 'chase' | 'clear' | 'bikes' | 'busted' | 'boss' | 'win' | 'race' | 'last' | 'cat'
  | 'jam' | 'storm' | 'fog' | 'night' | 'swear' | 'tram' | 'trial' | 'idle' | ZoneId;

/** DJ Midnight ведёт все четыре станции. Реплики короткие: их читают на ходу. */
const SAY: Record<DjEvent, string[]> = {
  start: ['Midnight here. Neon on the roofs, a cat on the road. Let’s work.', 'Good evening, night shift. The orange scooter is out again.', 'This is Midnight. Keep the volume up and the parcels dry.'],
  old: ['Hejnał FM. The bugler stops mid-note. Seven hundred years and nobody fixed it.', 'Old Town on the dial. Watch the taxis, they don’t watch you.'],
  kazimierz: ['Piwnica Radio, from a cellar with one lamp and three clarinets.', 'Kazimierz. Narrow streets, wide sleeves, late breakfast.'],
  podgorze: ['Kopiec FM. We put the antenna on the mound. The mound did not agree.', 'Podgórze. Look at the river, then look at the road again.'],
  huta: ['Kombinat 1949. Yes, that sound is the music.', 'Nowa Huta. The furnace keeps time tonight.'],
  trick: ['Someone just flipped a scooter over my antenna. Respect.', 'The cat is upside down. The cat is not upside down. Ten points.', 'Callers say a scooter was flying. Callers were sober.'],
  drift: ['Hear those tyres? That’s art. Wet art.', 'That corner had paint on it. Had.', 'Sideways is also a direction, people.'],
  near: ['Three taxis just filed the same complaint. Nice riding.', 'Between two cars there is always room for one cat.'],
  fall: ['Ouch. We heard that in the studio.', 'Eight lives left. I’m counting.', 'The scooter is fine. The dignity is under inspection.'],
  late: ['A client just called me about their soup. Hurry up, orange.', 'Somebody’s dinner is late. This next one is for them.'],
  cold: ['A moment of silence for that order.', 'Cold pierogi. The saddest thing I’ve reported all week.'],
  fast: ['Delivered before the kettle boiled. KRAKORP needs four hours for that.', 'That was fast. I haven’t even finished the jingle.'],
  purr: ['Reports of loud purring. The client is crying, in a good way.', 'Half engine, half cat. Works every time.'],
  chase: ['Drones over the roofs. If you’re orange, turn somewhere.', 'KRAKORP is in the air. Speeding this one up for you.'],
  clear: ['Sky is clear. Breathe out.', 'And the drones have lost a cat. Again.'],
  bikes: ['Black motorbikes on the street. Corporate plates. Take the alleys.', 'Security is out on two wheels. They hate stairs and cats.'],
  busted: ['They got the cat. Fined and released, like all of us.', 'Caught. The fine goes to their Christmas party.'],
  boss: ['Something huge is jamming us. Ride, cat, r—', 'Midnight to orange: it is the size of a tram. Look up.'],
  win: ['It’s down. IT’S DOWN. I need a new microphone.'],
  race: ['And the courier takes it! No cup, sorry. We sold the cup.', 'First place goes to the one with whiskers.'],
  last: ['Last place. Still faster than corporate delivery.'],
  cat: ['A stray has found a job tonight. Welcome to the night shift.', 'One more cat off the street. Well, on the street, but employed.'],
  storm: ['Thunder. The drones hate it. I love it.', 'Storm over the city. Tall buildings, please take turns.'],
  fog: ['Fog so thick I can’t see my own ratings.', 'Fog tonight. If you have a cyber eye, use it.'],
  night: ['Going out to everyone who sees in the dark.'],
  swear: ['Pedestrians report an orange blur. I can’t repeat the rest.', 'Our switchboard learned four new words. All of them about you.'],
  jam: ['Crash downtown, the street is closed. For cars. I said for cars.', 'Two drivers, one lane, zero insurance. Take the detour.'],
  tram: ['Trams have right of way. Trams also have forty tonnes.', 'Tram on the line. It does not steer, it does not brake, it does not care.'],
  trial: ['New record on the wall! I’ll write it down if I find a pen.', 'Local legend status: pending. Paint status: yours.'],
  idle: [
    'Advert: KRAKORP Prime. Tomorrow, maybe. Triple the price, definitely.', 'Lost: one umbrella, neon pink. Found: eleven umbrellas, neon pink.', 'The river tram captain says hello. He says it to everyone, slowly.',
    'Weather: wet. Tomorrow: wet, with a chance of wet.', 'If you see a white cat on the Rynek, bow. She keeps records.', 'Pani Halina on the 47th floor asks for salt. Just salt. Anyone?',
    'You’re listening to Midnight on every frequency they forgot to buy.', 'Studio cat ate the playlist. We go on instinct now.', 'A tip from a caller: the alleys behind the market are dry. Drier.', 'Reminder: the bugler, the dragon and the trams all start at midnight.',
  ],
};
/** Насколько важна реплика: важная перебивает паузу между репликами. */
const LOUD: Partial<Record<DjEvent, number>> = { start: 2, chase: 1, bikes: 2, busted: 2, boss: 3, win: 3, race: 1, cat: 1, trial: 2, fall: 1 };
const CHANCE: Partial<Record<DjEvent, number>> = { fall: 0.55, fast: 0.45, drift: 0.4, near: 0.6, clear: 0.5, late: 0.7, swear: 0.5, night: 0.25, trick: 0.6 };

/** Как режим радио называется в настройках. */
export const radioName = (m: Save['radio']) => (m === 'auto' ? 'Auto' : m === 'off' ? 'Off' : STATIONS[m].name);
const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** Радио: у каждого района своя станция, в погоне музыка ускоряется, ведущий комментирует поездку. */
export class Radio {
  /** Ведущий молчит: урок. */
  quiet = false;
  private now: StationId | null = null;
  private gap = 6;
  private idle = 40;
  private lineT = 0;
  private used = new Map<DjEvent, number[]>();
  private was = '';

  constructor(private g: Game) {}

  reset() {
    this.gap = 0;
    this.idle = 34 + Math.random() * 20;
    this.shut();
  }
  get label() {
    return `Radio: ${radioName(save.radio)}`;
  }
  /** Следующая станция по кругу. */
  next() {
    const all = SETTINGS.radio;
    save.radio = all[(all.indexOf(save.radio) + 1) % all.length];
    persist();
  }
  private shut() {
    this.lineT = 0;
    $('dj').classList.remove('on');
  }

  /** Повод сказать пару слов. Ведущий не болтает без остановки и не повторяется подряд. */
  on(e: DjEvent) {
    if (this.quiet || save.radio === 'off' || this.g.sound.muted) return;
    const loud = LOUD[e] ?? 0;
    if (loud < 3 && (this.lineT > 0 || this.gap > (loud === 2 ? 0 : loud ? 6 : 14))) return;
    if (Math.random() > (CHANCE[e] ?? 1)) return;
    let bag = this.used.get(e) ?? [];
    if (!bag.length) bag = SAY[e].map((_, i) => i).sort(() => Math.random() - 0.5);
    const text = SAY[e][bag.pop()!];
    this.used.set(e, bag);
    this.gap = 24;
    this.idle = 45 + Math.random() * 30;
    this.lineT = 2.2 + text.length * 0.062;
    $('dj-text').textContent = text;
    $('dj').classList.add('on');
  }

  /** zone — где кот, heat — накал, boss — корпорация глушит эфир. */
  update(dt: number, zone: ZoneId, heat: number, boss: boolean, live: boolean) {
    const { sound } = this.g, id: StationId | null = save.radio === 'off' ? null : boss ? 'boss' : save.radio === 'auto' ? zone : save.radio;
    sound.heat = damp(sound.heat, live ? heat : 0, 1.4, dt);
    if (id !== this.now) {
      const first = this.now === null && this.was === '';
      this.now = id;
      this.was = id ?? 'off';
      sound.tune(id);
      $('radio').hidden = !id;
      if (id) {
        $('radio-name').textContent = STATIONS[id].name;
        $('radio-freq').textContent = STATIONS[id].freq;
        if (!first && live && id !== 'boss' && save.radio === 'auto') this.on(id);
      }
    }
    if (!live) return;
    this.gap -= dt;
    if (this.lineT > 0 && (this.lineT -= dt) <= 0) this.shut();
    if ((this.idle -= dt) <= 0) (this.idle = 50), !boss && this.on('idle');
  }
}
