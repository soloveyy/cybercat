import type { Dict } from '../i18n';
import type { Cargo } from './cargo';
import type { Hero } from './orders';

export type Flags = Record<string, string>;
/** Последствие выбора. calm — секунд без дронов, heat — сколько дронов поднять. */
export interface Effect { cash?: number; time?: number; heat?: number; calm?: number; paint?: string; level?: string }
export interface Choice { flag: [string, string]; fx: Effect }
/** Слова главы — в T.story[who]. lines выбирает оттуда номера реплик: они зависят от прошлых решений. */
export interface Chapter { who: Hero; voice: number; cargo: Cargo; roof?: boolean; lines: (f: Flags) => number[]; choices: [Choice, Choice] }

export const STORY: Chapter[] = [
  {
    who: 'halina', voice: 1.25, cargo: 'glass',
    lines: () => [0, 1, 2],
    choices: [{ flag: ['drive', 'kept'], fx: { cash: 80 } }, { flag: ['drive', 'left'], fx: { cash: 160 } }],
  },
  {
    who: 'hacker', voice: 0.8, cargo: 'plain', roof: true,
    lines: (f) => [f.drive === 'kept' ? 0 : 1, 2, 3],
    choices: [{ flag: ['key', 'grid'], fx: { calm: 120 } }, { flag: ['key', 'eye'], fx: { level: 'eye' } }],
  },
  {
    who: 'smok', voice: 0.55, cargo: 'fuel',
    lines: () => [0, 1, 2],
    choices: [{ flag: ['flame', 'big'], fx: { paint: 'wawel', heat: 2 } }, { flag: ['flame', 'small'], fx: { cash: 260 } }],
  },
  {
    who: 'boris', voice: 0.65, cargo: 'plain',
    lines: (f) => [0, f.flame === 'big' ? 1 : 2, 3],
    choices: [{ flag: ['boris', 'friend'], fx: { time: 15 } }, { flag: ['boris', 'rival'], fx: { cash: 300 } }],
  },
  {
    who: 'nowak', voice: 0.7, cargo: 'bomb',
    lines: () => [0, 1, 2],
    choices: [{ flag: ['nowak', 'silent'], fx: { time: 25, heat: 2 } }, { flag: ['nowak', 'told'], fx: { cash: 450 } }],
  },
  {
    who: 'zofia', voice: 1.6, cargo: 'glass', roof: true,
    lines: (f) => [0, f.nowak === 'told' ? 1 : 2, 3],
    choices: [{ flag: ['end', 'free'], fx: { cash: 600, paint: 'mirror' } }, { flag: ['end', 'corp'], fx: { cash: 1000 } }],
  },
];
/** Одна фраза персонажа: показываем её на языке игрока, а запись голоса ищем по английской. */
export type Phrase = (s: Dict['story'][Hero]) => string;
