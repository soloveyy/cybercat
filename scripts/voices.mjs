// Голоса DJ Midnight и персонажей, ElevenLabs.
//   ELEVENLABS_ENV=/путь/к/.env node scripts/voices.mjs --try [кто …]   пробы в voice-try/, игра не меняется
import { mkdirSync, writeFileSync } from 'node:fs';
import { LIMIT, TRIM, at, cached, each, master, spent } from './eleven.mjs';

/** Обработка: приёмник у ведущего, пещера у дракона, модем у хакера, динамик у диспетчера. */
const RADIO = '[0:a]highpass=f=340,lowpass=f=3300,acompressor=threshold=-22dB:ratio=6:attack=4:release=90:makeup=3,asoftclip=type=tanh:threshold=0.7[v];' +
  'anoisesrc=color=pink:amplitude=0.05:seed=7,highpass=f=700,lowpass=f=3000,volume=0.16[n];[v][n]amix=inputs=2:duration=first:normalize=0[out]';
export const SOUND = {
  dj: RADIO,
  halina: 'highpass=f=80',
  hacker: 'highpass=f=150,acrusher=bits=9:mix=0.22:mode=log:aa=1,aecho=0.9:0.5:9:0.22',
  smok: 'asetrate=44100*0.84,aresample=44100,atempo=1.12,bass=g=4:f=130,aecho=0.85:0.6:70|150:0.24|0.14',
  boris: 'highpass=f=60,bass=g=2:f=120',
  nowak: 'highpass=f=90',
  zofia: 'highpass=f=190,aecho=0.9:0.6:14|23:0.2|0.12,treble=g=2:f=5000',
};
const MODEL = process.env.VOICE_MODEL || 'eleven_v4', RATE = { eleven_v4: 0.5, eleven_v4_turbo: 0.25 }; // кредитов за символ с запасом: по заголовку character-cost выходит 0,45 и 0,22
/** Настоящая фраза из игры: выбранная проба пойдёт в запись и второй раз не оплатится. */
const TRY = {
  dj: ['Midnight here. Neon on the roofs, a cat on the road. Let’s work.', { Tomek: '0ay66p7SVfAYrmas5ygt', Callum: 'N2lVS1w4EtoT3dr4eOWO', Paula: 'd6HbSxCEp91Je5dgMDY2' }],
  halina: ['You have honest whiskers. Will you hold on to it for me?', { 'Babcia Bożenka': '6qkrzTbAj75WW5U8X5mB', 'Seniora Ola': 'cnYygtdARUZ1LhB2crKx', Wanda: 'gHGjEjdr2LBds0XHTsvg' }],
  hacker: ['It holds the routing key for every drone in Kraków. One key, one try.', { Kuba: 'z4f8XRe3yDzSt2NEeiCV', Maks: 'relIjtcZUm59LCnmL7vw', Patryk: 'TfkrMC39TgmIwxRUP4Bd' }],
  smok: ['The question is how brightly, my small orange colleague.', { 'Dziadek Wiktor': 'GYIFzZqrrlcE48raxPZg', George: 'JBFqnCBsd6RMkjVDRZzb', Edmund: 'o3G3wOQ1hQ513RtGHo6Z' }],
  boris: ['Done. Half of them were scared of you anyway.', { Krzysztof: 'NlMGPUVoOXudfCuGbRiH', Marian: 'vd6tPJeZMdToO3mHSqb0', Harry: 'SOYHLrjzK2X1ezoPC6cr' }],
  nowak: ['Hm. I hoped you’d lie to me. The reward is yours.', { Jarosław: 'ihTsqWCgsTDbANOCuZD2', Cezary: 'a0dqNixIRHh8WNiryxzp', Marek: 'Tq9w09mAjuFKRAZRcBR5' }],
  zofia: ['Courier CE-86. You cost this company eleven percent in one quarter.', { Kate: 'uvear2FyfRVNE3AJh2sG', Marta: 'ZbFUdeJgbBcPvBm3bn1d', Alice: 'Xb7hH8MSUJpSbSDYk0k2' }],
};
/** Неудачные записи: номер попытки. В первой пробе Krzysztof вместо Done слышалось Donna. */
const TAKE = { 'boris:1': 2 };
const say = (text, voice, what, take = 1, model = MODEL) => cached(`/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
  { text, model_id: model, language_code: 'en', voice_settings: { stability: 0.45, similarity_boost: 0.8 } }, what, Math.ceil(text.length * (RATE[model] ?? 1)), take);

if (process.argv.includes('--try')) {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--')), dir = at('voice-try/voice/');
  mkdirSync(dir, { recursive: true });
  const jobs = Object.entries(TRY).filter(([who]) => !only.length || only.some((o) => o.split(':')[0] === who))
    .flatMap(([who, [text, voices]]) => Object.entries(voices).map(([name, id], i) => ({ who, text, name, id, n: i + 1 })))
    .filter((j) => !only.some((o) => o.includes(':')) || only.includes(`${j.who}:${j.n}`));
  await each(jobs, async (j) => {
    await master(await say(j.text, j.id, `проба ${j.who} ${j.name}`, TAKE[`${j.who}:${j.n}`]), `${dir}${j.who}-${j.n}.mp3`, { chain: SOUND[j.who].startsWith('[0:a]') ? SOUND[j.who].replace('[0:a]', `[0:a]${TRIM},`) : `${TRIM},${SOUND[j.who]}` });
    console.log('ok', j.who, j.n, j.name);
  });
  writeFileSync(at('voice-try/voices.json'), JSON.stringify(Object.fromEntries(Object.entries(TRY).map(([who, [text, v]]) => [who, { text, names: Object.keys(v) }])), null, 1));
}
console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
