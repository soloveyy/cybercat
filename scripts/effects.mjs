// Звуковые эффекты, ElevenLabs.
//   ELEVENLABS_ENV=/путь/к/.env node scripts/effects.mjs --try [что …]   по два варианта в voice-try/fx/, игра не меняется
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
const PRICE = 40; // кредитов за секунду

if (process.argv.includes('--try')) {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--')), dir = at('voice-try/fx/');
  mkdirSync(dir, { recursive: true });
  const jobs = Object.entries(FX).flatMap(([id, f]) => [1, 2].map((n) => ({ id, n, ...f }))).filter((j) => !only.length || only.includes(j.id) || only.includes(`${j.id}:${j.n}`));
  await each(jobs, async (j) => {
    const raw = await cached('/v1/sound-generation?output_format=mp3_44100_128', { text: j.text, model_id: 'eleven_text_to_sound_v3', duration_seconds: j.s, prompt_influence: 0.5, loop: !!j.loop }, `эффект ${j.id} ${j.n}`, Math.ceil(j.s * PRICE), j.n);
    await master(raw, `${dir}${j.id}-${j.n}.mp3`, { chain: j.loop ? 'anull' : `${HEAD},areverse,afade=t=in:d=0.05,areverse`, mean: -16 });
    console.log('ok', j.id, j.n);
  });
}
console.log(`Потрачено ${spent()} из ${LIMIT} кредитов`);
