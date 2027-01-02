import { LIST } from '../player/stray';
import type { GoodId } from '../extra/goods';

export type CatId = (typeof LIST)[number]['id'];
/** Чем кот хорош в доставке: быстрее, чаще находит диковинки или получает больше чаевых. */
export type Trait = 'quick' | 'lucky' | 'charming';
export const TRAIT: Record<string, Trait> = { paczek: 'charming', kluska: 'lucky', zurek: 'quick', pixel: 'quick', ogorek: 'lucky', kefir: 'charming', sezam: 'quick', szprotka: 'lucky', mruczek: 'lucky', bigos: 'charming', neon: 'quick', krolowa: 'charming' };
/** С кем начинаем. Остальные приходят сами, когда на базе уютно. */
export const FIRST: CatId[] = ['paczek', 'kluska', 'zurek'];
/** Сколько вещей должно стоять на базе, чтобы пришёл четвёртый, пятый… двенадцатый кот. */
export const COSY = [0, 0, 0, 1, 2, 4, 5, 7, 9, 11, 13, 15];

export type TripId = 'corner' | 'town' | 'huta' | 'night';
export const TRIPS: { id: TripId; min: number; pay: number; find: number }[] = [
  { id: 'corner', min: 1, pay: 5, find: 0.02 },
  { id: 'town', min: 10, pay: 14, find: 0.06 },
  { id: 'huta', min: 60, pay: 30, find: 0.1 },
  { id: 'night', min: 480, pay: 65, find: 0.16 },
];
/** Самая первая доставка короткая, чтобы сразу увидеть, чем всё кончается. */
export const DEBUT = 12;

export const FINDS = ['button', 'key', 'ticket', 'glove', 'bagel', 'tooth', 'umbrella', 'bulb', 'trumpet', 'spring', 'fish', 'star', 'sock', 'tape', 'map', 'crown'] as const;
export type FindId = (typeof FINDS)[number];
/** Второй такой же находке коты находят покупателя. */
export const SPARE = 25;

export type ThingId = 'rug' | 'box' | 'ficus' | 'donut' | 'lamp' | 'pot' | 'chair' | 'tree' | 'tv' | 'garland' | 'aquarium' | 'fridge' | 'case' | 'washer' | 'piano' | 'duck' | 'cake' | 'scooter';
/** Место вещи в комнате. seats — где на ней сидят коты: смещение от её центра и куда смотрят. */
export interface Thing { id: ThingId; price: number; good?: GoodId; x: number; z: number; y?: number; yaw: number; k: number; seats: [number, number, number, number][] }
export const THINGS: Thing[] = [
  { id: 'rug', price: 40, x: 0.2, z: 0.6, yaw: 0, k: 1, seats: [[-0.75, 0.03, 0.2, 0.5], [0.7, 0.03, -0.35, 0.9], [0.15, 0.03, 0.75, 0.3]] },
  { id: 'box', price: 60, good: 'box', x: -1.5, z: 2.35, yaw: 0.35, k: 1.7, seats: [[0, 0.64, 0, 0.5]] },
  { id: 'ficus', price: 110, good: 'ficus', x: 1.85, z: -2.55, yaw: 0, k: 1.3, seats: [] },
  { id: 'donut', price: 160, good: 'donut', x: 0.95, z: 2.4, yaw: 0, k: 1.9, seats: [[0, 0.3, 0, 0.6]] },
  { id: 'lamp', price: 220, good: 'lamp', x: -3.3, z: -0.25, yaw: 0, k: 2.1, seats: [] },
  { id: 'pot', price: 290, good: 'pot', x: 2.2, z: 2.55, yaw: 0.6, k: 1.25, seats: [] },
  { id: 'chair', price: 380, good: 'chair', x: -1.55, z: -0.35, yaw: 0.7, k: 1.75, seats: [[0.06, 0.74, 0.08, 0.75]] },
  { id: 'tree', price: 500, x: -3.1, z: 1.05, yaw: 0.5, k: 1, seats: [[0.38, 0.74, 0.16, 0.9], [-0.3, 1.32, 0.05, 0.9], [0.1, 1.94, 0, 0.8]] },
  { id: 'tv', price: 650, good: 'tv', x: -3.25, z: -1.35, y: 0.5, yaw: 1.35, k: 1.45, seats: [[0, 0.75, 0, 0.9]] },
  { id: 'garland', price: 820, x: 0, z: 0, yaw: 0, k: 1, seats: [] },
  { id: 'aquarium', price: 1000, good: 'aquarium', x: 0.8, z: -2.55, y: 0.62, yaw: 0, k: 1.45, seats: [[0, 0.64, 0, 0.4]] },
  { id: 'fridge', price: 1250, good: 'fridge', x: -3.25, z: -2.5, yaw: 0.35, k: 1.55, seats: [[0, 1.82, 0, 0.7]] },
  { id: 'case', price: 1500, good: 'case', x: -3.15, z: 2.45, yaw: 1.2, k: 1.4, seats: [[0, 0.84, 0, 0.9]] },
  { id: 'washer', price: 1800, good: 'washer', x: -2.2, z: -2.55, yaw: 0, k: 1.5, seats: [[0, 0.99, 0, 0.5]] },
  { id: 'piano', price: 2200, good: 'piano', x: -0.65, z: -2.6, yaw: 0, k: 1.55, seats: [[-0.45, 1.28, -0.15, 0.4], [0.45, 1.28, -0.15, 0.3]] },
  { id: 'duck', price: 2600, good: 'duck', x: 3.15, z: 2.1, yaw: 0.5, k: 1.5, seats: [[0, 0.84, 0.19, 0.5]] },
  { id: 'cake', price: 3200, good: 'cake', x: 1.15, z: -1.0, y: 0.5, yaw: 0, k: 1.3, seats: [] },
  { id: 'scooter', price: 4500, x: 2.75, z: -0.15, yaw: -0.35, k: 1, seats: [] },
];
/** Места на голом полу: x, z, куда смотрит. */
export const FLOOR: [number, number, number][] = [[-0.5, -1.4, 0.4], [0.6, -0.9, 0.7], [-0.6, 1.7, 0.5], [1.5, 0.9, 0.3], [-2.3, 1.1, 0.9], [0.2, 2.7, 0.5], [2.0, 1.6, 0.2], [-2.3, 1.9, 0.7], [1.6, -0.2, 0.5], [-0.9, 0.9, 0.5], [2.9, 1.35, 0.1], [0.3, 0.2, 0.5]];
/** Дверь: отсюда уходят и сюда возвращаются. */
export const EXIT: [number, number] = [2.75, -2.75];
