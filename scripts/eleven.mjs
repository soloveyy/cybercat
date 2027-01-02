// Общая часть для voices.mjs и effects.mjs: ключ, запросы к ElevenLabs, журнал расхода и кэш.
// Ключ читается из файла, на который указывает переменная ELEVENLABS_ENV. В проект он не копируется.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

export const run = promisify(execFile);
export const at = (p) => new URL('../' + p, import.meta.url).pathname;
export const quit = (text) => {
  console.error(text);
  process.exit(1);
};
const md5 = (s) => createHash('md5').update(s).digest('hex');
const CACHE = at('.voice/'), BOOK = CACHE + 'spent.jsonl';
mkdirSync(CACHE, { recursive: true });

/** Потолок на всё: пробы, записи, эффекты и проверку. Дальше него скрипт не пойдёт. 6000 на английский с эффектами, ещё 6000 на польский и украинский. Потом 18000 на улицу, клиентов и уроки, а следом хозяин игры снял ограничение: месяца тарифа хватает с запасом. */
export const LIMIT = 40000;
/** Журнал читается с диска каждый раз: голоса и эффекты могут записываться одновременно. */
const book = () => (existsSync(BOOK) ? readFileSync(BOOK, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const spent = () => book().reduce((n, r) => n + r.cost, 0);
let held = 0;

let key = '';
function secret() {
  if (key) return key;
  const file = process.env.ELEVENLABS_ENV;
  if (!file || !existsSync(file)) quit('Укажи файл с ключом: ELEVENLABS_ENV=/путь/к/.env');
  process.loadEnvFile(file);
  return (key = process.env.ELEVENLABS_API_KEY?.trim() || quit('В файле нет ELEVENLABS_API_KEY'));
}

/** Один платный запрос. guess — ожидаемая цена: если она не влезает в потолок, запрос не уходит. */
export async function ask(path, body, what, guess) {
  if (spent() + held + guess > LIMIT) quit(`Стоп: потрачено ${spent()}, на «${what}» нужно ещё около ${guess}, потолок ${LIMIT}.`);
  held += guess;
  try {
    for (let n = 1; ; n++) {
      const form = body instanceof FormData;
      const r = await fetch('https://api.elevenlabs.io' + path, {
        method: 'POST',
        headers: { 'xi-api-key': secret(), ...(form ? {} : { 'content-type': 'application/json' }) },
        body: form ? body : JSON.stringify(body),
      });
      if (r.ok) {
        const data = Buffer.from(await r.arrayBuffer()), told = r.headers.get('character-cost');
        appendFileSync(BOOK, JSON.stringify({ at: new Date().toISOString(), what, guess, cost: told === null ? guess : Number(told), told: told !== null }) + '\n');
        return data;
      }
      const text = await r.text();
      if (n < 4 && (r.status === 429 || r.status >= 500)) {
        await new Promise((ok) => setTimeout(ok, n * 2000));
        continue;
      }
      throw new Error(`${what}: ElevenLabs ответил ${r.status} ${text.slice(0, 300)}`);
    }
  } finally {
    held -= guess;
  }
}

/** Ответ лежит в .voice/: тот же запрос второй раз не оплачивается. take отличает варианты одного запроса. */
export async function cached(path, body, what, guess, take = 1) {
  const f = CACHE + md5(JSON.stringify([path, body, take])) + '.mp3';
  if (!existsSync(f)) writeFileSync(f, await ask(path, body, what, guess));
  return f;
}

/** Работает по нескольку штук сразу: на тарифе ограничено число одновременных запросов. */
export async function each(list, fn, ahead = 3) {
  const rest = [...list], bad = [];
  await Promise.all(Array.from({ length: ahead }, async () => {
    for (let x; (x = rest.shift()); ) await fn(x).catch((e) => bad.push(e.message));
  }));
  if (bad.length) quit(bad.join('\n') + '\nЗаписанное сохранено: запусти ещё раз, чтобы продолжить.');
}

const EDGE = 'silenceremove=start_periods=1:start_threshold=-50dB';
/** Тишина по краям. Эффекты только спереди: хвост у них затухает сам. */
export const TRIM = `${EDGE},areverse,${EDGE},areverse`, HEAD = EDGE;
/** Обрабатывает запись и выравнивает громкость. loudnorm на коротких звуках врёт, поэтому обычное усиление. */
export async function master(from, to, { chain, mean = -18, peak = -1, rate = '96k', channels = '1' }) {
  const wav = `${CACHE}tmp-${md5(to)}`, graph = chain.includes('[') ? ['-filter_complex', chain, '-map', chain.endsWith('[tel]') ? '[tel]' : '[out]'] : ['-af', chain];
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, ...graph, '-ar', '44100', wav + '-a.wav']);
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-i', wav + '-a.wav', '-af', 'volumedetect', '-f', 'null', '-']);
  const db = (k) => Number(stderr.match(new RegExp(k + '_volume: (-?[\\d.]+) dB'))?.[1] ?? quit('Нет звука в ' + from));
  const gain = mean - db('mean'); // пики выше потолка прижимает лимитер, поэтому средняя громкость у всех одна
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav + '-a.wav', '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=${(10 ** (peak / 20)).toFixed(3)}:attack=2:release=60:level=0`, '-ac', channels, '-ar', '44100', wav + '-b.wav']);
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav + '-b.wav', '-b:a', rate, to]);
  await run('rm', ['-f', wav + '-a.wav', wav + '-b.wav']);
}
