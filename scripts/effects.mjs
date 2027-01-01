// Звуковые эффекты, ElevenLabs.
//   npm run effects            кладёт выбранные дубли (PICK) в public/audio/fx/
//   npm run effects -- --try   по два варианта в voice-try/fx/, игра не меняется
// Ключ нужен, только если дубля ещё нет в .voice/: ELEVENLABS_ENV=/путь/к/.env
import { mkdirSync } from 'node:fs';
import { HEAD, LIMIT, at, cached, each, master, spent } from './eleven.mjs';

const DRY = 'Close-up, dry, no reverb, no music, no speech, no background noise.';
/** Что звучит, сколько секунд и пиковая громкость. loop — звук повторяется без шва. */
export const FX = {
  meow: { text: `One short friendly meow of a real adult cat. ${DRY}`, s: 0.9 },
  purr: { text: `A real cat purrs steadily right next to the microphone: a deep warm continuous rumble, breathing in and out. No meow. ${DRY}`, s: 2.4, loop: true },
  hiss: { text: `One short angry hiss of a real frightened cat. ${DRY}`, s: 0.8 },
  glass: { text: `A large glass jar drops on the pavement and shatters, then a few bright shards scatter. ${DRY}`, s: 1.4 },
  crash: { text: `A scooter slams into a parked car: one short heavy crunch of metal and plastic. ${DRY}`, s: 1.1 },
  thunder: { text: 'One close thunder clap cracks over a city at night and rolls away into the distance. No rain, no wind, no music, no speech.', s: 3.6 },
};
/** Дубли, выбранные на слух. */
const PICK = { meow: 1, purr: 1, hiss: 1, glass: 1, crash: 1, thunder: 1 };
const PRICE = 12, ROLL = 0.1; // кредитов за секунду по заголовку character-cost; запас по краям петли, секунд
const take = (id, n) => cached('/v1/sound-generation?output_format=mp3_44100_128', { text: FX[id].text, model_id: 'eleven_text_to_sound_v3', duration_seconds: FX[id].s, prompt_influence: 0.5, loop: !!FX[id].loop }, `эффект ${id} ${n}`, Math.ceil(FX[id].s * PRICE), n);
const SOFT = `${HEAD},areverse,afade=t=in:d=0.05,areverse`;
// У петли с обеих сторон запас из неё же самой: кодек mp3 добавляет в начало тишину, и без запаса был бы слышен шов.
const ring = (s) => `[0:a]asplit=3[a][b][c];[a]atrim=start=${s - ROLL},asetpts=PTS-STARTPTS[x];[b]atrim=end=${s}[y];[c]atrim=end=${ROLL}[z];[x][y][z]concat=n=3:v=0:a=1[out]`;
const only = process.argv.slice(2).filter((a) => !a.startsWith('--')), trying = process.argv.includes('--try');
const dir = at(trying ? 'voice-try/fx/' : 'public/audio/fx/');
mkdirSync(dir, { recursive: true });
await each(Object.keys(FX).filter((id) => !only.length || only.includes(id)).flatMap((id) => (trying ? [1, 2] : [PICK[id]]).map((n) => ({ id, n }))), async ({ id, n }) => {
  const loop = FX[id].loop && !trying;
  await master(await take(id, n), `${dir}${id}${trying ? '-' + n : ''}.mp3`, { chain: loop ? ring(FX[id].s) : FX[id].loop ? 'anull' : SOFT, mean: -16 });
});
console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
