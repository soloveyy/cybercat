import type { Turn } from '../extra/rail';
import type { Who } from '../game/portraits';

/** Клиенты разные, а голосов два, женский и мужской: на уроке важнее чёткая речь. Каждую фразу записали оба. */
export type Voice = 'f' | 'm';
export const voiceOf = (w: Who): Voice => (w === 'halina' || w === 'zofia' ? 'f' : 'm');

/** Фраза по-польски и что она значит. plain — то же самое по-польски, но проще: для тех, кто включил польский интерфейс. */
export interface Phrase { pl: string; en: string; uk: string; plain?: string }
export type PlaceId = keyof typeof PLACES;
/** Одно указание: на каком по счёту перекрёстке и куда. Вывески — на каких улицах что стоит. */
export interface Step extends Phrase { at: number; turn: Turn; signs?: { street: number; place: PlaceId }[] }
export type Option = { kind: 'text'; text: Phrase } | { kind: 'number'; n: number } | { kind: 'time'; h: number; m: number } | { kind: 'house'; side: -1 | 1; nth: number };
export interface Ask extends Phrase { options: Option[]; right: number }
export interface Order { who: Who; steps: Step[]; ask?: Ask; /** Повтор после ошибки. */ extra?: boolean }

export type Rnd = () => number;
const pick = <T>(r: Rnd, a: readonly T[]) => a[Math.floor(r() * a.length)];
export const shuffle = <T>(r: Rnd, a: readonly T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [b[i], b[k]] = [b[k], b[i]];
  }
  return b;
};

/** Места на улице: вывеска, «за аптекой» по-польски и по-украински, по-английски. */
export const PLACES = {
  apteka: { sign: 'APTEKA', ins: 'apteką', en: 'the pharmacy', uk: 'аптекою', color: '#3dff8a' },
  piekarnia: { sign: 'PIEKARNIA', ins: 'piekarnią', en: 'the bakery', uk: 'пекарнею', color: '#ffb347' },
  szkola: { sign: 'SZKOŁA', ins: 'szkołą', en: 'the school', uk: 'школою', color: '#ffd23e' },
  kosciol: { sign: 'KOŚCIÓŁ', ins: 'kościołem', en: 'the church', uk: 'костелом', color: '#c9a2ff' },
  bank: { sign: 'BANK', ins: 'bankiem', en: 'the bank', uk: 'банком', color: '#4aa8ff' },
  poczta: { sign: 'POCZTA', ins: 'pocztą', en: 'the post office', uk: 'поштою', color: '#ff5a4a' },
  kino: { sign: 'KINO', ins: 'kinem', en: 'the cinema', uk: 'кінотеатром', color: '#ff3fe9' },
  kwiaciarnia: { sign: 'KWIACIARNIA', ins: 'kwiaciarnią', en: 'the flower shop', uk: 'квітковим магазином', color: '#ff7ab8' },
  sklep: { sign: 'SKLEP', ins: 'sklepem', en: 'the shop', uk: 'магазином', color: '#19ffb2' },
  kawiarnia: { sign: 'KAWIARNIA', ins: 'kawiarnią', en: 'the café', uk: 'кав’ярнею', color: '#ffa04a' },
  fryzjer: { sign: 'FRYZJER', ins: 'fryzjerem', en: 'the hairdresser’s', uk: 'перукарнею', color: '#00e5ff' },
  park: { sign: 'PARK', ins: 'parkiem', en: 'the park', uk: 'парком', color: '#7dff5a' },
} as const;
const IDS = Object.keys(PLACES) as PlaceId[];

const SIDE = { [-1]: { pl: 'w lewo', en: 'left', uk: 'ліворуч' }, 1: { pl: 'w prawo', en: 'right', uk: 'праворуч' } } as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const side = (r: Rnd): -1 | 1 => (r() < 0.5 ? -1 : 1);

/** Урок 1: прямо, налево, направо. */
function simple(r: Rnd, turn: Turn): Step {
  if (!turn) return { at: 1, turn, ...pick(r, [
    { pl: 'Prosto.', en: 'Straight on.', uk: 'Прямо.' },
    { pl: 'Jedź prosto.', en: 'Go straight on.', uk: 'Їдь прямо.' },
    { pl: 'Cały czas prosto.', en: 'Keep going straight.', uk: 'Весь час прямо.' },
    { pl: 'Proszę jechać prosto.', en: 'Please go straight on.', uk: 'Їдьте, будь ласка, прямо.' },
  ]) };
  const s = SIDE[turn];
  return { at: 1, turn, ...pick(r, [
    { pl: `${cap(s.pl)}.`, en: `${cap(s.en)}.`, uk: `${cap(s.uk)}.` },
    { pl: `Skręć ${s.pl}.`, en: `Turn ${s.en}.`, uk: `Поверни ${s.uk}.` },
    { pl: `Teraz ${s.pl}.`, en: `Now ${s.en}.`, uk: `Тепер ${s.uk}.` },
    { pl: `Proszę skręcić ${s.pl}.`, en: `Please turn ${s.en}.`, uk: `Поверніть, будь ласка, ${s.uk}.` },
  ]) };
}
/** Урок 2: который перекрёсток и чего делать не надо. */
const NTH = [
  { at: 'pierwszym', st: 'pierwsza', en: 'first', uk: 'першому', us: 'перша' },
  { at: 'drugim', st: 'druga', en: 'second', uk: 'другому', us: 'друга' },
  { at: 'trzecim', st: 'trzecia', en: 'third', uk: 'третьому', us: 'третя' },
];
function counted(r: Rnd, kind: number): Step {
  const turn = side(r), s = SIDE[turn], o = SIDE[-turn as -1 | 1];
  if (kind === 3) return { at: 1, turn, ...pick(r, [
    { pl: `Nie ${o.pl}, tylko ${s.pl}!`, en: `Not ${o.en}, ${s.en}!`, uk: `Не ${o.uk}, а ${s.uk}!` },
    { pl: `Na światłach ${s.pl}.`, en: `At the lights, ${s.en}.`, uk: `На світлофорі ${s.uk}.` },
  ]) };
  if (kind === 4) return { at: 2, turn, pl: `Miń jedno skrzyżowanie i skręć ${s.pl}.`, en: `Pass one junction, then turn ${s.en}.`, uk: `Проїдь одне перехрестя й поверни ${s.uk}.` };
  if (kind === 5) return { at: 1, turn: 0, pl: 'Nie skręcaj, jedź prosto.', en: 'Don’t turn, go straight on.', uk: 'Не повертай, їдь прямо.' };
  const n = NTH[kind];
  return { at: kind + 1, turn, ...pick(r, [
    { pl: `Na ${n.at} skrzyżowaniu ${s.pl}.`, en: `At the ${n.en} junction, ${s.en}.`, uk: `На ${n.uk} перехресті ${s.uk}.` },
    { pl: `${cap(n.st)} ulica ${s.pl}.`, en: `The ${n.en} street on the ${s.en}.`, uk: `${cap(n.us)} вулиця ${s.uk}.` },
  ]) };
}
/** Урок 3: «за» и «перед». Вывеска стоит посреди квартала, поэтому от предлога зависит перекрёсток. */
function placed(r: Rnd, at: number, after: boolean): Step {
  const turn = side(r), s = SIDE[turn], names = shuffle(r, IDS), x = PLACES[names[0]], home = after ? at - 1 : at, signs: Step['signs'] = [];
  for (let k = 0, q = 1; k <= Math.max(at, home); k++) signs.push({ street: k, place: k === home ? names[0] : names[q++] });
  return { at, turn, signs, ...(after
    ? pick(r, [
      { pl: `Za ${x.ins} ${s.pl}.`, en: `After ${x.en}, ${s.en}.`, uk: `За ${x.uk} ${s.uk}.` },
      { pl: `Skręć ${s.pl} za ${x.ins}.`, en: `Turn ${s.en} after ${x.en}.`, uk: `Поверни ${s.uk} за ${x.uk}.` },
    ])
    : pick(r, [
      { pl: `Przed ${x.ins} ${s.pl}.`, en: `Before ${x.en}, ${s.en}.`, uk: `Перед ${x.uk} ${s.uk}.` },
      { pl: `Skręć ${s.pl} przed ${x.ins}.`, en: `Turn ${s.en} before ${x.en}.`, uk: `Поверни ${s.uk} перед ${x.uk}.` },
    ])) };
}

/** Урок 4: который дом и числа до ста. */
const ONES = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
const TENS = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt', 'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt'];
export const inWords = (n: number) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
/** Числа, которые легко перепутать на слух и на письме: 12, 20, 2, 22. */
function alike(n: number) {
  const a = Math.floor(n / 10), b = n % 10, all = [b * 10 + a, a * 10, 10 + b, b * 10, b, (a % 9 + 1) * 10 + b, a * 10 + ((b + 1) % 10), a];
  return [...new Set(all)].filter((x) => x > 0 && x < 100 && x !== n);
}
function numbered(r: Rnd): Ask {
  const n = r() < 0.55 ? 11 + Math.floor(r() * 9) : 20 + Math.floor(r() * 79), rest = shuffle(r, alike(n).slice(0, 5)).slice(0, 3), list = shuffle(r, [n, ...rest]), w = inWords(n);
  return { ...pick(r, [{ pl: `Dom numer ${w}.`, en: `House number ${n}.`, uk: `Будинок номер ${n}.` }, { pl: `Mieszkanie numer ${w}.`, en: `Flat number ${n}.`, uk: `Квартира номер ${n}.` }]), options: list.map((x) => ({ kind: 'number', n: x })), right: list.indexOf(n) };
}
const HOUSE = [['Pierwszy', 'The first', 'Перший'], ['Drugi', 'The second', 'Другий'], ['Trzeci', 'The third', 'Третій'], ['Ostatni', 'The last', 'Останній']];
function housed(r: Rnd): Ask {
  const k = Math.floor(r() * 4), nth = Math.min(k, 2), s = side(r), [pl, en, uk] = HOUSE[k], all: Option[] = [{ kind: 'house', side: s, nth }, { kind: 'house', side: -s as -1 | 1, nth }, { kind: 'house', side: s, nth: (nth + 1) % 3 }, { kind: 'house', side: -s as -1 | 1, nth: (nth + 2) % 3 }], list = shuffle(r, all);
  return { pl: `${pl} dom po ${s < 0 ? 'lewej' : 'prawej'}.`, en: `${en} house on the ${SIDE[s].en}.`, uk: `${uk} будинок ${SIDE[s].uk}.`, options: list, right: list.indexOf(all[0]) };
}

/** Урок 5: который час. */
const LOC = ['', 'pierwszej', 'drugiej', 'trzeciej', 'czwartej', 'piątej', 'szóstej', 'siódmej', 'ósmej', 'dziewiątej', 'dziesiątej', 'jedenastej', 'dwunastej'];
const NOM = ['', 'pierwsza', 'druga', 'trzecia', 'czwarta', 'piąta', 'szósta', 'siódma', 'ósma', 'dziewiąta', 'dziesiąta', 'jedenasta', 'dwunasta'];
export const clock = (h: number, m: number) => `${h}:${String(m).padStart(2, '0')}`;
function timed(r: Rnd, kind: number): Ask {
  const h = 2 + Math.floor(r() * 9), q = h + 1, T: [number, number, string, string, string, [number, number][]][] = [
    [h, 0, `Proszę być o ${LOC[h]}.`, 'Please be here at', 'Будьте, будь ласка, о', [[q, 0], [h, 30], [h - 1, 30]]],
    [h, 30, `Będę w domu o wpół do ${LOC[q]}.`, 'I’ll be home at', 'Буду вдома о', [[q, 30], [q, 0], [h, 45]]],
    [h, 15, `Proszę przyjechać kwadrans po ${LOC[h]}.`, 'Please come at', 'Приїдьте, будь ласка, о', [[h - 1, 45], [h, 45], [h, 30]]],
    [h, 45, `Jest za kwadrans ${NOM[q]}.`, 'It’s', 'Зараз', [[q, 15], [q, 45], [h, 15]]],
    [h, 55, `Jest za pięć ${NOM[q]}.`, 'It’s', 'Зараз', [[q, 5], [q, 55], [h, 5]]],
    [h, 5, `Jest pięć po ${LOC[h]}.`, 'It’s', 'Зараз', [[h - 1, 55], [h, 50], [q, 5]]],
  ], [a, b, pl, en, uk, wrong] = T[kind % T.length], list = shuffle(r, [[a, b], ...wrong] as [number, number][]);
  return { pl, en: `${en} ${clock(a, b)}.`, uk: `${uk} ${clock(a, b)}.`, options: list.map(([x, y]) => ({ kind: 'time', h: x, m: y })), right: list.findIndex(([x, y]) => x === a && y === b) };
}

/** Урок 6: что говорят у двери. Слева фраза, справа — что делать коту. */
const DOOR: [string, Phrase, Phrase][] = [
  ['Proszę zostawić paczkę pod drzwiami.', { en: 'Please leave the parcel by the door.', uk: 'Залиште, будь ласка, посилку під дверима.', pl: 'Paczka ma leżeć przed drzwiami.' }, { en: 'Put it down by the door and go', uk: 'Покласти під двері й піти', pl: 'Położyć przed wejściem i iść' }],
  ['Domofon nie działa, proszę zadzwonić.', { en: 'The intercom is broken, please call.', uk: 'Домофон не працює, зателефонуйте, будь ласка.', pl: 'Domofon jest zepsuty, potrzebny telefon.' }, { en: 'Call on the phone', uk: 'Зателефонувати', pl: 'Użyć telefonu' }],
  ['Trzecie piętro, winda nie działa.', { en: 'Third floor, and the lift is broken.', uk: 'Третій поверх, ліфт не працює.', pl: 'Wysoko, a winda jest zepsuta.' }, { en: 'Take the stairs', uk: 'Іти сходами', pl: 'Iść po schodach' }],
  ['Proszę chwilę poczekać.', { en: 'Please wait a moment.', uk: 'Зачекайте хвилинку, будь ласка.', pl: 'Trzeba trochę postać.' }, { en: 'Wait', uk: 'Зачекати', pl: 'Postać spokojnie' }],
  ['To nie tu, to klatka B.', { en: 'Not here, it’s staircase B.', uk: 'Це не тут, це під’їзд B.', pl: 'Mieszkanie jest przy innej klatce.' }, { en: 'Go to another entrance', uk: 'Іти до іншого під’їзду', pl: 'Iść do innego wejścia' }],
  ['Nie mam drobnych. Można kartą?', { en: 'I’ve no change. Can I pay by card?', uk: 'У мене немає дрібних. Можна карткою?', pl: 'Klient chce płacić kartą.' }, { en: 'Get the card terminal', uk: 'Дістати термінал', pl: 'Wyjąć terminal' }],
  ['Reszty nie trzeba.', { en: 'Keep the change.', uk: 'Решти не треба.', pl: 'Reszta jest dla ciebie.' }, { en: 'Say thanks for the tip', uk: 'Подякувати за чайові', pl: 'Podziękować za napiwek' }],
  ['Proszę uważać na psa.', { en: 'Mind the dog, please.', uk: 'Обережно, собака.', pl: 'W domu jest pies.' }, { en: 'Watch out for the dog', uk: 'Стерегтися собаки', pl: 'Nie drażnić zwierzaka' }],
  ['Mnie nie ma, sąsiadka odbierze.', { en: 'I’m out, my neighbour will take it.', uk: 'Мене немає, забере сусідка.', pl: 'Paczkę weźmie pani obok.' }, { en: 'Give it to the neighbour', uk: 'Віддати сусідці', pl: 'Oddać pani zza ściany' }],
  ['Ciszej, dziecko śpi!', { en: 'Quiet, the baby’s asleep!', uk: 'Тихіше, дитина спить!', pl: 'Nie wolno hałasować.' }, { en: 'Talk in a whisper', uk: 'Говорити пошепки', pl: 'Mówić szeptem' }],
  ['Zapraszam, drzwi są otwarte.', { en: 'Come in, the door’s open.', uk: 'Заходьте, двері відчинено.', pl: 'Można wejść.' }, { en: 'Go in', uk: 'Увійти', pl: 'Wejść do środka' }],
  ['Proszę wytrzeć buty.', { en: 'Please wipe your shoes.', uk: 'Витріть, будь ласка, взуття.', pl: 'Buty mają być czyste.' }, { en: 'Wipe your feet', uk: 'Витерти ноги', pl: 'Skorzystać z wycieraczki' }],
  ['Poproszę paragon.', { en: 'The receipt, please.', uk: 'Чек, будь ласка.', pl: 'Klient chce dowód zakupu.' }, { en: 'Give the receipt', uk: 'Дати чек', pl: 'Dać wydruk z kasy' }],
  ['To nie moje zamówienie.', { en: 'This isn’t my order.', uk: 'Це не моє замовлення.', pl: 'Ta paczka jest dla kogoś innego.' }, { en: 'Check the address', uk: 'Перевірити адресу', pl: 'Sprawdzić adres' }],
];
function atDoor(r: Rnd, k: number): Ask {
  const [pl, tr, act] = DOOR[k % DOOR.length], list = shuffle(r, [act, ...shuffle(r, DOOR.filter((d) => d[2] !== act)).slice(0, 2).map((d) => d[2])]);
  return { pl, en: tr.en, uk: tr.uk, plain: tr.pl, options: list.map((text) => ({ kind: 'text', text })), right: list.indexOf(act) };
}

const FOLK: Who[] = ['halina', 'zofia', 'nowak', 'boris', 'hacker', 'smok'];
/** Сколько уроков. Названия — в words.ts. */
export const LESSONS = 7;
export function lesson(n: number, r: Rnd): Order[] {
  const who = shuffle(r, FOLK), out: Order[] = [], add = (steps: Step[], ask?: Ask) => out.push({ who: who[out.length % who.length], steps, ask }), doors = shuffle(r, DOOR.map((_, i) => i));
  const turn = (k = 0.8): Turn => (r() < k ? side(r) : 0), any = () => pick(r, [() => simple(r, turn()), () => counted(r, Math.floor(r() * 2)), () => placed(r, 1, r() < 0.6)])();
  if (n === 1) {
    add([simple(r, -1), simple(r, 1), simple(r, 0)]);
    for (const a of [shuffle(r, [-1, 0, 1]), shuffle(r, [1, -1, -1]), shuffle(r, [1, 0, -1])]) add(a.map((t) => simple(r, t as Turn)));
  }
  if (n === 2) for (const [a, b] of shuffle(r, [[1, 3], [0, 4], [2, 0], [5, 1], [3, 2]])) add([counted(r, a), counted(r, b)]);
  if (n === 3) for (const [a, after] of shuffle(r, [[1, true], [2, true], [1, false], [2, false], [2, true]] as [number, boolean][])) add([placed(r, a, after), ...(out.length % 2 ? [placed(r, 1, !after)] : [])]);
  if (n === 4) for (const k of [1, 0, 1, 0, 0]) add([any()], k ? housed(r) : numbered(r));
  if (n === 5) for (const k of shuffle(r, [0, 1, 1, 2, 3, 4, 5]).slice(0, 6)) add([any()], timed(r, k));
  if (n === 6) for (const k of doors.slice(0, 7)) add([any()], atDoor(r, k));
  if (n === 7) for (const k of shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7])) add(k > 5 ? [placed(r, 2, k > 6), simple(r, turn())] : [any()], k > 5 ? undefined : k < 2 ? atDoor(r, doors[k]) : k < 4 ? timed(r, 1 + k) : k < 5 ? housed(r) : numbered(r));
  return out;
}
