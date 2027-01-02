// Все голоса игры на трёх языках, ElevenLabs: ведущий, персонажи, клиенты, охрана, банды, улица и уроки польского.
// Тексты берутся из src/i18n/*-story.ts и *-says.ts, src/game/street.ts и src/lingo.
//   npm run voices              записывает новые и изменённые фразы в public/audio/voice/
//   npm run voices -- --dry     только показывает, что изменилось и сколько это стоит
//   npm run voices -- --check   распознаёт записи и показывает, где услышано не то, что написано
//   npm run voices -- --try     пробы голосов в voice-try/, игра не меняется
// После команды можно назвать языки и персонажей: npm run voices -- --try uk halina
// Для записи и распознавания нужен ключ: ELEVENLABS_ENV=/путь/к/.env. Ответы лежат в .voice/ и второй раз не оплачиваются.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { LIMIT, TRIM, ask, at, cached, each, master, run, spent } from './eleven.mjs';

/** Обработка: приёмник у ведущего, пещера у дракона, модем у хакера, динамик у диспетчера. */
const RADIO = '[0:a]highpass=f=340,lowpass=f=3300,acompressor=threshold=-22dB:ratio=6:attack=4:release=90:makeup=3,asoftclip=type=tanh:threshold=0.7[v];' +
  'anoisesrc=color=pink:amplitude=0.05:seed=7,highpass=f=700,lowpass=f=3000,volume=0.16[n];[v][n]amix=inputs=2:duration=first:normalize=0[out]';
const SOUND = {
  dj: RADIO,
  halina: 'highpass=f=80',
  hacker: 'highpass=f=150,acrusher=bits=9:mix=0.22:mode=log:aa=1,aecho=0.9:0.5:9:0.22',
  smok: 'asetrate=44100*0.84,aresample=44100,atempo=1.12,bass=g=4:f=130,aecho=0.85:0.6:70|150:0.24|0.14',
  boris: 'highpass=f=60,bass=g=2:f=120',
  nowak: 'highpass=f=90',
  zofia: 'highpass=f=190,aecho=0.9:0.6:14|23:0.2|0.12,treble=g=2:f=5000',
};
/** Звонок после того, как кот забрал заказ: голос из телефона. */
const PHONE = 'highpass=f=380,lowpass=f=3600,acompressor=threshold=-20dB:ratio=4:attack=5:release=80:makeup=2';
/** Улица: короткое эхо домов. */
const STREET = 'highpass=f=130,aecho=0.9:0.5:38|71:0.13|0.08';
Object.assign(SOUND, {
  midnight: 'highpass=f=80', grandma: 'highpass=f=90,aecho=0.9:0.5:11:0.16', piwnica: 'highpass=f=100,aecho=0.9:0.5:47|83:0.14|0.08', captain: 'highpass=f=60,bass=g=2:f=120',
  barista: 'highpass=f=170,acrusher=bits=8:mix=0.3:mode=log:aa=1,aecho=0.8:0.75:6|11:0.45|0.25', basement: 'highpass=f=90,lowpass=f=5200,aecho=0.9:0.5:33|58:0.2|0.12',
  // Близнецов двое: к голосу подмешан он же, чуть выше и на мгновение позже.
  twins: '[0:a]asplit[a][b];[b]asetrate=44100*1.09,aresample=44100,atempo=0.917,adelay=45,volume=0.62[c];[a][c]amix=inputs=2:duration=longest:normalize=0[out]',
  guard: 'highpass=f=420,lowpass=f=3400,acompressor=threshold=-22dB:ratio=5:attack=4:release=80:makeup=2,aecho=0.9:0.5:64:0.16',
  magpies: STREET, rats: STREET, dragons: `asetrate=44100*0.93,aresample=44100,atempo=1.05,${STREET}`, walk: STREET, driver: STREET, tram: STREET, fall: STREET, lesson: 'highpass=f=80',
});
/** walk1 и walk2, lesson-f и lesson-m обрабатываются одинаково. */
const sound = (who) => SOUND[who] ?? SOUND[who.replace(/\d$|-[fm]$/, '')];
const chain = (who, call) => {
  const fx = sound(who);
  if (!fx.startsWith('[0:a]')) return [TRIM, fx, ...(call ? [PHONE] : [])].join(',');
  return fx.replace('[0:a]', `[0:a]${TRIM},`) + (call ? `;[out]${PHONE}[tel]` : '');
};

const MODEL = 'eleven_v4', RATE = 0.46; // кредитов за символ, по заголовку character-cost
/** Выбранные на слух голоса. Языка здесь нет — значит, голоса ещё не выбраны, и записывать его рано. */
const CAST = {
  en: {
    dj: ['Tomek', '0ay66p7SVfAYrmas5ygt'], halina: ['Babcia Bożenka', '6qkrzTbAj75WW5U8X5mB'], hacker: ['Kuba', 'z4f8XRe3yDzSt2NEeiCV'], smok: ['Dziadek Wiktor', 'GYIFzZqrrlcE48raxPZg'],
    boris: ['Krzysztof', 'NlMGPUVoOXudfCuGbRiH'], nowak: ['Jarosław', 'ihTsqWCgsTDbANOCuZD2'], zofia: ['Kate', 'uvear2FyfRVNE3AJh2sG'],
  },
  pl: {
    dj: ['Tomek', '0ay66p7SVfAYrmas5ygt'], halina: ['Babcia Bożenka', '6qkrzTbAj75WW5U8X5mB'], hacker: ['Kuba', 'z4f8XRe3yDzSt2NEeiCV'], smok: ['Dziadek Wiktor', 'GYIFzZqrrlcE48raxPZg'],
    boris: ['Krzysztof', 'NlMGPUVoOXudfCuGbRiH'], nowak: ['Jarosław', 'ihTsqWCgsTDbANOCuZD2'], zofia: ['Marta', 'ZbFUdeJgbBcPvBm3bn1d'],
  },
  uk: {
    dj: ['Maks Tsukrenko', 'S80713fa2M70CssGEBj5'], halina: ['Kate', 'FqTvupDLWXjo91Dte1vR'], hacker: ['Nestor', 'GVAs5c0aXpTTBsFQ9emv'], smok: ['Did Vishchun', 'WtDqMP4cPOGB6kDiLZgi'],
    boris: ['Hector', 'yFdwk1Wl0Sy2695aoxng'], nowak: ['Taras Vovk', '11JUpgNlQsWfppULB2T8'], zofia: ['Tonya', 'bg0e02brzo3RVUEbuZeo'],
  },
};
/** Клиенты, охрана и банды. Сюжетные персонажи и ведущий остаются при своих голосах, по-английски говорят польские актёры. */
const SAYS = {
  pl: {
    midnight: CAST.pl.dj, grandma: ['Magdalena', 'fEfGdiGJK4l3imI70mtC'], piwnica: ['Magda', '1f71xqORJoT9ppyanzqc'], twins: ['Kamil', 'mr1ubFaLs5xVrh1EqWtc'], captain: ['Edmund', 'o3G3wOQ1hQ513RtGHo6Z'],
    barista: ['Tomas', 'KCJooY7WxDtVu1pJICfQ'], basement: ['Maciej', 'rS47TSt0HgcVuCDKVb0D'], guard: ['Oscar', '04BD7Fenyf9Ysq983wrd'], magpies: ['Justyna', '8y9hPKVdMTYQBh0Vpxj9'], rats: ['Tomasz', 'g8ZOdhoD9R6eYKPTjKbE'], dragons: ['Pan Krzyś', 'j2L9EGjSuH8MBOAufATm'],
  },
  uk: {
    midnight: CAST.uk.dj, grandma: ['Horpyna', 'upV1WVQQOkwfYxJITYqG'], piwnica: ['Yaryna', 'JOQst3wrnXwBfeTEW2ts'], twins: ['AniVox', '0PRdTmkZ0gNbGteTDDgF'], captain: ['Bogdan', 'jn6ifzU1eO5tfUZ2ZJVg'],
    barista: ['Ivanchenko', '819Sq8iOO7pXac8z6Azt'], basement: ['Vladyslav', 'ndkD4dcASBvzWYPN7iJd'], guard: ['Ostap', 'tsYZxMRqpm0LKWcugf1k'], magpies: ['Olha', '3HL0weH7cSeaNO5TEf03'], rats: ['Taras', 'BFmokXObxZMCBXC0A9ny'], dragons: ['Evgeniy', 'Ntd0iVwICtUtA6Fvx27M'],
  },
};
Object.assign(CAST.en, { ...SAYS.pl, midnight: CAST.en.dj });
Object.assign(CAST.pl, SAYS.pl);
Object.assign(CAST.uk, SAYS.uk);
/** Улица кричит по-польски или по-украински. Каждую фразу говорят два человека, детские — только ребёнок. */
const CROWD = {
  pl: {
    walk: [['Hanna', 'LKjktk79o744Wyu5bcuy'], ['Edmund', 'o3G3wOQ1hQ513RtGHo6Z'], ['Magdalena', 'fEfGdiGJK4l3imI70mtC'], ['Ryszard', '306vd9PrCSpUbvxdTJtU'], ['Lidia', 'krT8bQ9QkNHGgJmCDKmG'], ['Kamil', 'mr1ubFaLs5xVrh1EqWtc']],
    road: [['Oscar', '04BD7Fenyf9Ysq983wrd'], ['Tomasz', 'g8ZOdhoD9R6eYKPTjKbE'], ['Pan Krzyś', 'j2L9EGjSuH8MBOAufATm']], child: ['Jules', 'OtIWAuy1FmuND2I8ifh5'],
  },
  uk: {
    walk: [['Yaroslava', '0ZQZuw8Sn4cU0rN1Tm2K'], ['Bogdan', 'jn6ifzU1eO5tfUZ2ZJVg'], ['Horpyna', 'upV1WVQQOkwfYxJITYqG'], ['Maksym', 'qvhL3dhtQNNhpYU0Ey9w'], ['Katerina', 'Xx7Usst6zGAQKLjgeyV7'], ['AniVox', '0PRdTmkZ0gNbGteTDDgF']],
    road: [['Ostap', 'tsYZxMRqpm0LKWcugf1k'], ['Taras', 'BFmokXObxZMCBXC0A9ny'], ['Evgeniy', 'Ntd0iVwICtUtA6Fvx27M']], child: ['Torri', 'a30ekmfK56EKHR341YaO'],
  },
};
const CHILD = /^(Mamo|Babciu|Мамо|Бабусю),/;
const TEACH = { f: ['Justyna', '8y9hPKVdMTYQBh0Vpxj9'], m: ['Tomas', 'KCJooY7WxDtVu1pJICfQ'] };
/** Фраза для проб: одна и та же на всех языках. */
const PHRASE = {
  dj: (d) => d.dj.start[0], halina: (d) => d.story.halina.lines[2], hacker: (d) => d.story.hacker.lines[2], smok: (d) => d.story.smok.lines[2],
  boris: (d) => d.story.boris.choices[0].reply, nowak: (d) => d.story.nowak.choices[1].reply, zofia: (d) => d.story.zofia.lines[0],
};
/** Кандидаты для проб. Английские уже выбраны. */
const TRY = {
  pl: {
    dj: { Tomek: '0ay66p7SVfAYrmas5ygt', 'Paweł Siwek': '8qCMI2ZZW5ZGwmg0lM1l' }, halina: { 'Babcia Bożenka': '6qkrzTbAj75WW5U8X5mB', 'Seniora Ola': 'cnYygtdARUZ1LhB2crKx' },
    hacker: { Kuba: 'z4f8XRe3yDzSt2NEeiCV', Maks: 'relIjtcZUm59LCnmL7vw' }, smok: { 'Dziadek Wiktor': 'GYIFzZqrrlcE48raxPZg', 'Tomasz Z': 'xsSg7GkDPDhaGZpbKOLn' },
    boris: { Krzysztof: 'NlMGPUVoOXudfCuGbRiH', Marian: 'vd6tPJeZMdToO3mHSqb0' }, nowak: { Jarosław: 'ihTsqWCgsTDbANOCuZD2', Cezary: 'a0dqNixIRHh8WNiryxzp' },
    zofia: { Marta: 'ZbFUdeJgbBcPvBm3bn1d', Aneta: 'Pid5DJleNF2sxsuF6YKD', Aleksandra: 'NOWYzprzTwfZQqU76pBX' },
  },
  uk: {
    dj: { 'Maks Tsukrenko': 'S80713fa2M70CssGEBj5', Anton: 'dZde1M1SiLkAKiqjpqqT', 'Andriy Tkachenko': 'hWHihsTve3RbzG4PHDBQ' }, halina: { Kate: 'FqTvupDLWXjo91Dte1vR', Bohdana: 'avjSux8e0Q4TIUf7jaXG', Horpyna: 'upV1WVQQOkwfYxJITYqG' },
    hacker: { Nestor: 'GVAs5c0aXpTTBsFQ9emv', Stanislav: 'WAkiH8uTgFArLLKVWgeS', Ivo: 'zCW9T5OJ4bUQxldhLWUA' }, smok: { 'Did Vishchun': 'WtDqMP4cPOGB6kDiLZgi', Bogdan: 'jn6ifzU1eO5tfUZ2ZJVg', 'Pavlo Lysenko': '9oLzyMRRRWl0OdCCVwlU' },
    boris: { Hector: 'yFdwk1Wl0Sy2695aoxng', Ostap: 'tsYZxMRqpm0LKWcugf1k', Roman: 'YNU4vLsch5CerDqxgcFS' }, nowak: { 'Taras Vovk': '11JUpgNlQsWfppULB2T8', Ruslan: 'amGBtPY5Z6rVZjEVzj3Z', Dmytro: 'NJGiMgVHtXSA1XYSuNKl' },
    zofia: { Tonya: 'bg0e02brzo3RVUEbuZeo', Oksana: 'FCrbl8dYzKHKpjmNKywD', Veselyna: '4m9JlYe3SXVOj4qPhtRN' },
  },
};
/** Как прочитать вслух, если голос спотыкается о написанное. Ключ — фраза из игры. */
const ALOUD = {
  'Delivered before the kettle boiled. KRAKORP needs four hours for that.': 'Delivered before the kettle boiled. Krakorp needs four hours for that.',
  'Lights out, KRAKORP. Two minutes of quiet sky. Ride.': 'Lights out, /ˈkrakɔrp/. Two minutes of quiet sky. Ride.',
  'Caught. The fine goes to their Christmas party.': 'Caught! The fine goes to their Christmas party.',
  'Done. Half of them were scared of you anyway.': 'Done! Half of them were scared of you anyway.',
  // Huta по-английски читалась как «хутер».
  'Nobody outruns Huta.': 'Nobody outruns /ˈxuta/.',
  'Huta wins. As always.': '/ˈxuta/ wins. As always.',
  // Имя с большой буквы звучит так же: берём уже готовую запись.
  'Właśnie dzwonił do mnie klient w sprawie zupy. Pospiesz się, Rudy.': 'Właśnie dzwonił do mnie klient w sprawie zupy. Pospiesz się, rudy.',
  'Midnight do Rudego: to jest wielkie jak tramwaj. Patrz w górę.': 'Midnight do rudego: to jest wielkie jak tramwaj. Patrz w górę.',
  'Hejnał FM. Trębacz urywa w pół nuty. Siedemset lat i nikt tego nie naprawił.': 'Hejnał ef-em. Trębacz urywa w pół nuty. Siedemset lat i nikt tego nie naprawił.',
  'Tu Midnight. Muzyka głośniej, paczki z dala od kałuż.': 'Tu Midnight! Muzyka głośniej, paczki z dala od kałuż.',
  'Coś ogromnego nas zagłusza. Jedź, kocie, je…': 'Coś ogromnego nas zagłusza. Jedź, kocie, je—',
  'Чуєте ці шини? Це мистецтво. Мокре мистецтво.': 'Чу́єте ці шини? Це мистецтво. Мокре мистецтво.',
};
/** Латиница и числа внутри польских и украинских фраз: как их произнести. Порядковые числа словами, иначе голос ошибётся в падеже. */
const SPELL = {
  en: [],
  pl: [['KRAKORP', 'Krakorp'], ['CE-86', 'Ce-E osiemdziesiąt sześć'], ['Kombinat 1949', 'Kombinat tysiąc dziewięćset czterdzieści dziewięć'],
    ['47. piętro, kochanie', 'Czterdzieste siódme piętro, kochanie'], ['47. piętro', 'czterdzieste siódme piętro'], ['47. piętra', 'czterdziestego siódmego piętra']],
  uk: [['KRAKORP', 'Кракорп'], ['CE-86', 'Сі-І вісімдесят шість'], ['Midnight', 'Міднайт'], ['Hejnał FM', 'Гейнал еф-ем'], ['Piwnica Radio', 'Півниця Радіо'], ['Kopiec FM', 'Копець еф-ем'], ['Kombinat 1949', 'Комбінат тисяча дев’ятсот сорок дев’ять'], ['Prime', 'Прайм'],
    ['47-й поверх, сонечко', 'Сорок сьомий поверх, сонечко'], ['47-й поверх', 'сорок сьомий поверх'], ['47-го поверху', 'сорок сьомого поверху']],
};
const aloud = (l, t) => ALOUD[t] ?? SPELL[l].reduce((q, [a, b]) => q.replaceAll(a, b), t);
/** Неудачные дубли: номер новой попытки для фразы. «кто: фраза» — только для одного голоса. */
const TAKE = {
  'We smell a parcel, kitten!': 2,
  'lesson-m: Miń jedno skrzyżowanie i skręć w lewo.': 3,
  'Пари дають турбо. Гуркіт залиш барабанам.': 2,
  'Воно крихке! Стукнеш, заплатиш утричі.': 2,
  'Advert: KRAKORP Prime. Tomorrow, maybe. Triple the price, definitely.': 2,
  'They say a boy stole their drone key. You ride everywhere, cat. Know his name?': 2,
  'Noted. Creating field: “dignity”. The hunt will continue, courier. So will the tips.': 2,
  'You protected people who could not pay you. I have no field for that value.': 2,
  'Ale mówią, że nie oszukujesz i nie pękasz. Na tych ulicach to rzadkość.': 2,
  'To pudło wyszło z KRAKORP. Chcieli zrzucić winę na takich kurierów jak ty.': 2,
  'Подґуже. Глянь на річку, а тепер знову на дорогу.': 2,
};

const again = (j) => TAKE[`${j.who}: ${j.text}`] ?? TAKE[j.text];
const say = (l, text, voice, what, take = 1, calm = 0.45) => cached(`/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
  { text, model_id: MODEL, language_code: l, voice_settings: { stability: calm, similarity_boost: 0.8 } }, what, Math.ceil(text.length * RATE) + 1, take);
const flag = (f) => process.argv.includes(f), named = process.argv.slice(2).filter((a) => !a.startsWith('--')), ALL = ['en', 'pl', 'uk'];
const langs = named.filter((a) => ALL.includes(a)), args = named.filter((a) => !ALL.includes(a)), wanted = (l) => !langs.length || langs.includes(l);
globalThis.__PORTAL__ = ''; // в сборке его подставляет Vite, а реплики улицы о нём спрашивают
const load = async (p) => (await runnerImport(at(p))).module, dict = async (l) => (await load(`src/i18n/${l}.ts`))[l];

/** Все фразы языков, для которых выбраны голоса. */
async function lines() {
  const { voiceFile } = await load('src/core/voice-id.ts'), { FACE, voiceOf } = await load('src/game/clients.ts'), { TAKES, chorus } = await load('src/game/street.ts'), out = new Map();
  for (const l of Object.keys(CAST)) {
    const d = await dict(l), add = (who, text, call = false, more = {}) => {
      const f = voiceFile(who, text), old = out.get(f);
      // Имя записи считается из текста: одна и та же фраза на двух языках заняла бы один файл.
      if (old && old.l !== l) throw new Error(`Фраза «${text}» одинаковая на ${old.l} и ${l}`);
      out.set(f, { l, who, text, call, tag: '', cast: CAST[l][who], ...more });
    };
    for (const t of Object.values(d.dj).flat()) add('dj', t);
    for (const [who, s] of Object.entries(d.story)) {
      add(who, s.call, true);
      for (const t of [...s.lines, ...s.choices.map((c) => c.reply)]) add(who, t);
    }
    for (const [c, moments] of Object.entries(d.says.clients))
      for (const [m, t] of Object.entries(moments)) add(voiceOf(c), t, !FACE.includes(m), { light: true, /* Пометка для модели, вслух она не читается. */ tag: c === 'basement' ? '[whispering] ' : '' });
    for (const t of Object.values(d.says.guard).flat()) add('guard', t, false, { light: true, tag: '[shouting] ' });
    for (const [g, s] of Object.entries(d.says.gangs)) for (const t of [d.race.taunts[g], ...Object.values(s)]) add(g, t, false, { light: true });
    add('zofia', d.says.boss.zofia);
    for (const t of d.finale.zofia) add('zofia', t);
    add('hacker', d.says.boss.hacker, true);
    if (l === 'en') continue;
    for (const [kind, list] of Object.entries(chorus('mild', l).lines)) list.forEach((t, i) => TAKES.forEach((n, k) => {
      const kid = CHILD.test(t), pool = CROWD[l][kind === 'driver' || kind === 'tram' ? 'road' : 'walk'];
      add(kind + n, t, false, { light: true, tag: '[shouting] ', calm: 0.35, cast: kid ? CROWD[l].child : pool[(i + k * Math.floor(pool.length / 2)) % pool.length], again: kid ? n : 1 });
    }));
  }
  for (const [v, phrases] of Object.entries(await phrasebook())) for (const t of phrases) {
    out.set(voiceFile(`lesson-${v}`, t), { l: 'pl', who: `lesson-${v}`, text: t, call: false, tag: '', calm: 0.6, light: true, cast: TEACH[v] });
  }
  return out;
}
/** Всё, что клиенты говорят на уроках польского. Фразы собираются случайно, поэтому крутим уроки, пока новых не останется. */
async function phrasebook() {
  const { LESSONS, lesson, voiceOf: sex } = await load('src/lingo/phrases.ts'), { OOPS, YES } = await load('src/lingo/words.ts'), { rng } = await load('src/core/util.ts');
  const all = { f: new Set(), m: new Set() };
  for (const v of ['f', 'm']) for (const p of [...OOPS, ...YES]) all[v].add(p.pl);
  for (let seed = 1, still = 0; still < 6000; seed++, still++)
    for (let n = 1; n <= LESSONS; n++) for (const o of lesson(n, rng(seed))) for (const p of [...o.steps, ...(o.ask ? [o.ask] : [])]) {
      const set = all[sex(o.who)];
      if (!set.has(p.pl)) set.add(p.pl), (still = 0);
    }
  return all;
}

if (flag('--try')) {
  const dir = at('voice-try/voice/'), jobs = [], list = {};
  mkdirSync(dir, { recursive: true });
  for (const l of Object.keys(TRY)) {
    const d = await dict(l);
    list[l] = {};
    for (const [who, voices] of Object.entries(TRY[l])) {
      const text = PHRASE[who](d);
      list[l][who] = { text, names: Object.keys(voices) };
      if (wanted(l) && (!args.length || args.includes(who))) Object.entries(voices).forEach(([name, id], i) => jobs.push({ l, who, text, name, id, n: i + 1 }));
    }
  }
  writeFileSync(at('voice-try/langs.json'), JSON.stringify(list, null, 1));
  const size = jobs.reduce((n, j) => n + aloud(j.l, j.text).length, 0);
  console.log(`${jobs.length} проб, ${size} символов, не больше ${Math.ceil(size * RATE)} кредитов`);
  if (flag('--dry')) process.exit(0);
  await each(jobs, async (j) => master(await say(j.l, aloud(j.l, j.text), j.id, `проба ${j.l} ${j.who} ${j.name}`), `${dir}${j.l}-${j.who}-${j.n}.mp3`, { chain: chain(j.who) }));
  console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
  process.exit(0);
}

const all = await lines(), out = at('public/audio/'), NOTES = at('scripts/recorded.json');
mkdirSync(out + 'voice', { recursive: true });
const notes = existsSync(NOTES) ? JSON.parse(readFileSync(NOTES, 'utf8')) : {};
/** Отпечаток записи: голос, обработка, произношение и дубль. Изменилось что-то из этого — запись переделывается. */
const mark = (j) => createHash('md5').update(JSON.stringify([MODEL, j.cast, chain(j.who, j.call), aloud(j.l, j.text) === j.text ? undefined : aloud(j.l, j.text), again(j), ...(j.light ? [j.tag, j.calm, j.again, '64k'] : [])])).digest('hex').slice(0, 8);

if (flag('--check')) {
  const words = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim(), odd = [];
  const list = [...all].filter(([f, j]) => existsSync(out + f) && wanted(j.l) && (!args.length || args.some((a) => f.includes(a)))).map(([f, j]) => ({ f, j, memo: at(`.voice/heard-${createHash('md5').update(readFileSync(out + f)).digest('hex')}.json`) }));
  // Короткие записи склеиваем по двадцать через паузу: распознавание берёт плату за секунды и округляет каждую вверх.
  const packs = [];
  for (const l of ALL) for (const fresh = list.filter((q) => q.j.l === l && !existsSync(q.memo)); fresh.length; ) packs.push(fresh.splice(0, 20));
  await each(packs, async (pack) => {
    const wav = at(`.voice/tmp-pack-${createHash('md5').update(pack.map((q) => q.f).join()).digest('hex')}.mp3`), GAP = 0.8;
    await run('ffmpeg', ['-y', '-loglevel', 'error', ...pack.flatMap((q) => ['-i', out + q.f]), '-filter_complex', `${pack.map((_, i) => `[${i}:a]aresample=44100,apad=pad_dur=${GAP}[p${i}]`).join(';')};${pack.map((_, i) => `[p${i}]`).join('')}concat=n=${pack.length}:v=0:a=1[out]`, '-map', '[out]', '-b:a', '96k', wav]);
    const long = async (p) => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p])).stdout), ends = [];
    for (const q of pack) ends.push((ends.at(-1) ?? 0) + (await long(out + q.f)) + GAP);
    const form = new FormData();
    for (const [k, v] of Object.entries({ model_id: 'scribe_v3', language_code: pack[0].j.l, tag_audio_events: 'false', timestamps_granularity: 'word' })) form.set(k, v);
    form.set('file', new Blob([readFileSync(wav)]), 'lines.mp3');
    const heard = JSON.parse(await ask('/v1/speech-to-text', form, `распознавание пачки ${pack[0].f}`, Math.ceil(ends.at(-1) / 2)));
    rmSync(wav);
    const said = pack.map(() => []);
    for (const w of heard.words) if (w.type === 'word') said[Math.max(0, ends.findIndex((e) => (w.start + w.end) / 2 < e - GAP / 2))].push(w.text);
    pack.forEach((q, i) => writeFileSync(q.memo, JSON.stringify({ text: said[i].join(' ') })));
  }, 3);
  for (const { f, j, memo } of list) {
    const heard = JSON.parse(readFileSync(memo, 'utf8')).text;
    if (words(heard) !== words(j.text) && words(heard) !== words(aloud(j.l, j.text))) odd.push(`${f}  ${j.cast[0]}\n  написано: ${j.text}\n  услышано: ${heard}`);
  }
  console.log(odd.sort().join('\n') + `\n${odd.length} из ${all.size} расходятся. Потрачено ${spent()} из ${LIMIT} кредитов`);
  process.exit(0);
}

const todo = [...all].filter(([f, j]) => wanted(j.l) && (!args.length || args.some((a) => j.who.startsWith(a))) && (!existsSync(out + f) || notes[f]?.mark !== mark(j))), size = todo.reduce((n, [, j]) => n + (j.tag + aloud(j.l, j.text)).length, 0);
console.log(`Фраз ${all.size}, записать ${todo.length}: ${size} символов, не больше ${Math.ceil(size * RATE)} кредитов`);
if (flag('--dry')) {
  const sum = {};
  for (const [, j] of todo) (sum[`${j.l} ${j.who.replace(/\d$/, '')}`] ??= [0, 0])[0]++, (sum[`${j.l} ${j.who.replace(/\d$/, '')}`][1] += (j.tag + aloud(j.l, j.text)).length * RATE);
  for (const [k, [n, c]] of Object.entries(sum).sort()) console.log(`  ${k}: ${n} фраз, ${Math.ceil(c)} кредитов`);
}
if (!flag('--dry')) {
  for (const f of readdirSync(out + 'voice')) if (!all.has('voice/' + f)) rmSync(out + 'voice/' + f);
  for (const f of Object.keys(notes)) if (!all.has(f)) delete notes[f];
  await each(todo, async ([f, j]) => {
    const [name, id] = j.cast, take = (again(j) ?? 1) + 10 * ((j.again ?? 1) - 1);
    await master(await say(j.l, j.tag + aloud(j.l, j.text), id, `голос ${f}`, take, j.calm), out + f, { chain: chain(j.who, j.call), rate: '64k' });
    notes[f] = { text: j.text, voice: name, mark: mark(j) };
    writeFileSync(NOTES, JSON.stringify(Object.fromEntries(Object.entries(notes).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
  }, 5);
  console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
}
