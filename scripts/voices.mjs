// Голоса DJ Midnight и персонажей, ElevenLabs. Тексты берутся из src/game/radio-lines.ts и chapters.ts.
//   npm run voices              записывает новые и изменённые фразы в public/audio/voice/
//   npm run voices -- --dry     только показывает, что изменилось и сколько это стоит
//   npm run voices -- --check   распознаёт записи и показывает, где услышано не то, что написано
//   npm run voices -- --try     пробы голосов в voice-try/, игра не меняется
// Для записи и распознавания нужен ключ: ELEVENLABS_ENV=/путь/к/.env. Ответы лежат в .voice/ и второй раз не оплачиваются.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { LIMIT, TRIM, ask, at, cached, each, master, spent } from './eleven.mjs';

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
const chain = (who, call) => (SOUND[who].startsWith('[0:a]') ? SOUND[who].replace('[0:a]', `[0:a]${TRIM},`) : [TRIM, SOUND[who], ...(call ? [PHONE] : [])].join(','));

const MODEL = 'eleven_v4', RATE = 0.46; // кредитов за символ, по заголовку character-cost
/** Выбранные голоса. */
const CAST = {
  dj: ['Tomek', '0ay66p7SVfAYrmas5ygt'], halina: ['Babcia Bożenka', '6qkrzTbAj75WW5U8X5mB'], hacker: ['Kuba', 'z4f8XRe3yDzSt2NEeiCV'], smok: ['Dziadek Wiktor', 'GYIFzZqrrlcE48raxPZg'],
  boris: ['Krzysztof', 'NlMGPUVoOXudfCuGbRiH'], nowak: ['Jarosław', 'ihTsqWCgsTDbANOCuZD2'], zofia: ['Kate', 'uvear2FyfRVNE3AJh2sG'],
};
/** Кандидаты для проб: фраза из игры и голоса. */
const TRY = {
  dj: ['Midnight here. Neon on the roofs, a cat on the road. Let’s work.', { Tomek: '0ay66p7SVfAYrmas5ygt', Callum: 'N2lVS1w4EtoT3dr4eOWO', Paula: 'd6HbSxCEp91Je5dgMDY2' }],
  halina: ['You have honest whiskers. Will you hold on to it for me?', { 'Babcia Bożenka': '6qkrzTbAj75WW5U8X5mB', 'Seniora Ola': 'cnYygtdARUZ1LhB2crKx', Wanda: 'gHGjEjdr2LBds0XHTsvg' }],
  hacker: ['It holds the routing key for every drone in Kraków. One key, one try.', { Kuba: 'z4f8XRe3yDzSt2NEeiCV', Maks: 'relIjtcZUm59LCnmL7vw', Patryk: 'TfkrMC39TgmIwxRUP4Bd' }],
  smok: ['The question is how brightly, my small orange colleague.', { 'Dziadek Wiktor': 'GYIFzZqrrlcE48raxPZg', George: 'JBFqnCBsd6RMkjVDRZzb', Edmund: 'o3G3wOQ1hQ513RtGHo6Z' }],
  boris: ['Done. Half of them were scared of you anyway.', { Krzysztof: 'NlMGPUVoOXudfCuGbRiH', Marian: 'vd6tPJeZMdToO3mHSqb0', Harry: 'SOYHLrjzK2X1ezoPC6cr' }],
  nowak: ['Hm. I hoped you’d lie to me. The reward is yours.', { Jarosław: 'ihTsqWCgsTDbANOCuZD2', Cezary: 'a0dqNixIRHh8WNiryxzp', Marek: 'Tq9w09mAjuFKRAZRcBR5' }],
  zofia: ['Courier CE-86. You cost this company eleven percent in one quarter.', { Kate: 'uvear2FyfRVNE3AJh2sG', Marta: 'ZbFUdeJgbBcPvBm3bn1d', Alice: 'Xb7hH8MSUJpSbSDYk0k2' }],
};
/** Как прочитать вслух, если голос спотыкается о написанное. Ключ — фраза из игры. */
const ALOUD = {
  'Delivered before the kettle boiled. KRAKORP needs four hours for that.': 'Delivered before the kettle boiled. Krakorp needs four hours for that.',
  'Lights out, KRAKORP. Two minutes of quiet sky. Ride.': 'Lights out, /ˈkrakɔrp/. Two minutes of quiet sky. Ride.',
  'Caught. The fine goes to their Christmas party.': 'Caught! The fine goes to their Christmas party.',
  'Done. Half of them were scared of you anyway.': 'Done! Half of them were scared of you anyway.',
};
/** Неудачные дубли: номер новой попытки для фразы. */
const TAKE = {
  'Advert: KRAKORP Prime. Tomorrow, maybe. Triple the price, definitely.': 2,
  'They say a boy stole their drone key. You ride everywhere, cat. Know his name?': 2,
  'Noted. Creating field: “dignity”. The hunt will continue, courier. So will the tips.': 2,
  'You protected people who could not pay you. I have no field for that value.': 2,
};

const say = (text, voice, what, take = 1) => cached(`/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
  { text, model_id: MODEL, language_code: 'en', voice_settings: { stability: 0.45, similarity_boost: 0.8 } }, what, Math.ceil(text.length * RATE) + 1, take);
const flag = (f) => process.argv.includes(f), args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const load = async (p) => (await runnerImport(at(p))).module;

/** Все фразы игры. Реплики зависят от решений кота, поэтому перебираем все их сочетания. */
async function lines() {
  const { SAY } = await load('src/game/radio-lines.ts'), { STORY, spoken } = await load('src/game/chapters.ts'), { voiceFile } = await load('src/core/voice-id.ts');
  const out = new Map(), add = (who, text, call = false) => out.set(voiceFile(who, text), { who, text, call });
  for (const t of Object.values(SAY).flat()) add('dj', t);
  let flags = [{}];
  for (const c of STORY) {
    add(c.who, spoken(c.call), true);
    for (const f of flags) for (const t of c.lines(f)) add(c.who, t);
    for (const q of c.choices) add(c.who, q.reply);
    flags = flags.flatMap((f) => c.choices.map((q) => ({ ...f, [q.flag[0]]: q.flag[1] })));
  }
  return out;
}

if (flag('--try')) {
  const dir = at('voice-try/voice/');
  mkdirSync(dir, { recursive: true });
  const jobs = Object.entries(TRY).filter(([who]) => !args.length || args.includes(who)).flatMap(([who, [text, voices]]) => Object.entries(voices).map(([name, id], i) => ({ who, text, name, id, n: i + 1 })));
  await each(jobs, async (j) => master(await say(j.text, j.id, `проба ${j.who} ${j.name}`), `${dir}${j.who}-${j.n}.mp3`, { chain: chain(j.who) }));
  console.log(`${jobs.length} проб. Потрачено ${spent()} из ${LIMIT} кредитов`);
  process.exit(0);
}

const all = await lines(), out = at('public/audio/'), NOTES = at('scripts/recorded.json');
mkdirSync(out + 'voice', { recursive: true });
const notes = existsSync(NOTES) ? JSON.parse(readFileSync(NOTES, 'utf8')) : {};
/** Отпечаток записи: голос, обработка, произношение и дубль. Изменилось что-то из этого — запись переделывается. */
const mark = (j) => createHash('md5').update(JSON.stringify([MODEL, CAST[j.who], chain(j.who, j.call), ALOUD[j.text], TAKE[j.text]])).digest('hex').slice(0, 8);

if (flag('--check')) {
  const words = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim(), odd = [];
  await each([...all].filter(([f]) => existsSync(out + f) && (!args.length || args.some((a) => f.includes(a)))), async ([f, j]) => {
    const body = readFileSync(out + f), memo = at(`.voice/heard-${createHash('md5').update(body).digest('hex')}.json`);
    if (!existsSync(memo)) {
      const form = new FormData();
      for (const [k, v] of Object.entries({ model_id: 'scribe_v3', language_code: 'en', tag_audio_events: 'false' })) form.set(k, v);
      form.set('file', new Blob([body]), 'line.mp3');
      writeFileSync(memo, await ask('/v1/speech-to-text', form, `распознавание ${f}`, 2));
    }
    const heard = JSON.parse(readFileSync(memo, 'utf8')).text;
    if (words(heard) !== words(j.text)) odd.push(`${f}\n  написано: ${j.text}\n  услышано: ${heard}`);
  }, 4);
  console.log(odd.sort().join('\n') + `\n${odd.length} из ${all.size} расходятся. Потрачено ${spent()} из ${LIMIT} кредитов`);
  process.exit(0);
}

const todo = [...all].filter(([f, j]) => !existsSync(out + f) || notes[f]?.mark !== mark(j)), size = todo.reduce((n, [, j]) => n + (ALOUD[j.text] ?? j.text).length, 0);
console.log(`Фраз ${all.size}, записать ${todo.length}: ${size} символов, не больше ${Math.ceil(size * RATE)} кредитов`);
if (!flag('--dry')) {
  for (const f of readdirSync(out + 'voice')) if (!all.has('voice/' + f)) rmSync(out + 'voice/' + f);
  for (const f of Object.keys(notes)) if (!all.has(f)) delete notes[f];
  await each(todo, async ([f, j]) => {
    const [name, id] = CAST[j.who];
    await master(await say(ALOUD[j.text] ?? j.text, id, `голос ${f}`, TAKE[j.text]), out + f, { chain: chain(j.who, j.call), rate: '64k' });
    notes[f] = { text: j.text, voice: name, mark: mark(j) };
    writeFileSync(NOTES, JSON.stringify(Object.fromEntries(Object.entries(notes).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
  }, 4);
  console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
}
