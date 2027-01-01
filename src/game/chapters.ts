import type { Cargo } from './cargo';
import type { Who } from './portraits';

export type Flags = Record<string, string>;
/** Последствие выбора. calm — секунд без дронов, heat — сколько дронов поднять. */
export interface Effect { cash?: number; time?: number; heat?: number; calm?: number; paint?: string; level?: string; note?: string }
export interface Choice { text: string; flag: [string, string]; reply: string; fx: Effect }
export interface Chapter { who: Who; name: string; voice: number; item: string; cargo: Cargo; roof?: boolean; call: string; lines: (f: Flags) => string[]; choices: [Choice, Choice] }

export const STORY: Chapter[] = [
  {
    who: 'halina', name: 'Pani Halina', voice: 1.25, item: 'grandma’s recipe book', cargo: 'glass',
    call: 'Pani Halina: “47th floor, kochanie. And please, no drones near my balcony.”',
    lines: () => ['You brought it yourself? KRAKORP wanted forty percent and my fingerprints.', 'My grandson hid a drive between the pages. People in grey coats keep asking about it.', 'You have honest whiskers. Will you hold on to it for me?'],
    choices: [
      { text: 'I’ll keep it safe', flag: ['drive', 'kept'], reply: 'Good boy. Here, for petrol. And eat something, you’re all circuits.', fx: { cash: 80, note: 'You have the drive' } },
      { text: 'I only deliver parcels', flag: ['drive', 'left'], reply: 'Sensible. Sad, but sensible. Take the tip anyway.', fx: { cash: 160 } },
    ],
  },
  {
    who: 'hacker', name: 'bez_imienia', voice: 0.8, item: 'a box of old modems', cargo: 'plain', roof: true,
    call: 'bez_imienia: “Skyway roof. Come up the ramp. Smile for no cameras.”',
    lines: (f) => [f.drive === 'kept' ? 'So you’re the cat with the drive. Halina’s grandson was my partner.' : 'Halina says you left the drive on her table. I had to climb 47 floors for it.', 'It holds the routing key for every drone in Kraków. One key, one try.', 'I can blind the whole grid for a while. Or I can teach your eye a new trick.'],
    choices: [
      { text: 'Blind the grid', flag: ['key', 'grid'], reply: 'Lights out, KRAKORP. Two minutes of quiet sky. Ride.', fx: { calm: 120, note: 'Drones are blind for 2 minutes' } },
      { text: 'Upgrade my eye', flag: ['key', 'eye'], reply: 'Hold still. This will feel like licking a battery.', fx: { level: 'eye', note: 'Cyber eye upgraded' } },
    ],
  },
  {
    who: 'smok', name: 'Professor Smok', voice: 0.55, item: 'dragon-grade plasma', cargo: 'fuel',
    call: 'Professor Smok: “My fire has been running on a subscription. End this indignity.”',
    lines: () => ['Eight hundred years I guard this hill, and now my flame has a monthly fee.', 'With your plasma I can burn without a licence. Tourists will weep. Lawyers too.', 'The question is how brightly, my small orange colleague.'],
    choices: [
      { text: 'Burn the whole sky', flag: ['flame', 'big'], reply: 'HA! Take the gold off my scales. You’ve earned the colour.', fx: { paint: 'wawel', heat: 2, note: 'Wawel gold paint unlocked' } },
      { text: 'Keep it cosy', flag: ['flame', 'small'], reply: 'Wise. A warm cave outlives a famous one. Your fee, with interest.', fx: { cash: 260 } },
    ],
  },
  {
    who: 'boris', name: 'Boris', voice: 0.65, item: 'an envelope, already opened', cargo: 'plain',
    call: 'Boris: “Relax. If I wanted to rob you, you’d be walking.”',
    lines: (f) => ['The Syndicate pays me per scratch on your topcase. Nice topcase, by the way.', f.flame === 'big' ? 'Then I saw the dragon last night. Haven’t seen this city look up in years.' : 'But word is you don’t cheat, and you don’t scare. That’s rare on these streets.', 'I could call my riders off. Or you pay me nothing and we settle it on the road.'],
    choices: [
      { text: 'Call them off, brother', flag: ['boris', 'friend'], reply: 'Done. Half of them were scared of you anyway.', fx: { time: 15, note: 'Gangs attack less often' } },
      { text: 'See you on the road', flag: ['boris', 'rival'], reply: 'Ha! Here’s a deposit. I’ll win it back.', fx: { cash: 300, note: 'Gangs attack more often' } },
    ],
  },
  {
    who: 'nowak', name: 'Inspector Nowak', voice: 0.7, item: 'evidence, still ticking', cargo: 'bomb',
    call: 'Inspector Nowak: “Bring it fast and don’t stop at the lights. That’s an order. Unofficially.”',
    lines: () => ['Defused. Eleven seconds left. I need a quieter job.', 'This box came from inside KRAKORP. They were going to blame couriers like you.', 'They say a boy stole their drone key. You ride everywhere, cat. Know his name?'],
    choices: [
      { text: 'Never met him', flag: ['nowak', 'silent'], reply: 'Thought so. I’ll write that you were very unhelpful. Go, they’re already circling.', fx: { time: 25, heat: 2 } },
      { text: 'Halina’s grandson', flag: ['nowak', 'told'], reply: 'Hm. I hoped you’d lie to me. The reward is yours.', fx: { cash: 450 } },
    ],
  },
  {
    who: 'zofia', name: 'ZOFIA, KRAKORP dispatch', voice: 1.6, item: 'a sealed contract', cargo: 'glass', roof: true,
    call: 'ZOFIA: “Courier CE-86. Your presence is requested. Refusal has been scheduled for later.”',
    lines: (f) => ['Courier CE-86. You cost this company eleven percent in one quarter.', f.nowak === 'told' ? 'You gave us the boy. That was efficient. I respect efficiency.' : 'You protected people who could not pay you. I have no field for that value.', 'I am authorised to offer you a salary. No drones, no chases. We take thirty percent.'],
    choices: [
      { text: 'Direct delivery. No middlemen', flag: ['end', 'free'], reply: 'Noted. Creating field: “dignity”. The hunt will continue, courier. So will the tips.', fx: { cash: 600, paint: 'mirror', note: 'Mirror paint unlocked' } },
      { text: 'Where do I sign?', flag: ['end', 'corp'], reply: 'Welcome to the family. Please stop purring, it is not in your contract.', fx: { cash: 1000, note: 'No more drones, 30% commission' } },
    ],
  },
];

/** Что произносит вслух звонящий: слова внутри кавычек. */
export const spoken = (call: string) => call.slice(call.indexOf('“') + 1, call.lastIndexOf('”'));
