import { HEX, NEON, PITCH } from '../config';

export type ZoneId = 'old' | 'huta' | 'kazimierz' | 'podgorze';
export interface District {
  id: ZoneId; name: string;
  /** Чем район отличается в игре. */
  perk: string;
  color: string;
  /** Цвета неона на домах. */
  neon: readonly string[];
  /** Фонари: null — цвет зависит от улицы. Те же числа стоят в шейдере асфальта. */
  lamp: readonly [number, number, number] | null;
  /** Дома на мини-карте. */
  map: string;
  /** Номера широких и высоких вывесок из атласа; пусто — любые. */
  wide: readonly number[]; tall: readonly number[];
  /** Строка в атласе въездных табло. */
  gate: number;
}
export const DISTRICTS: Record<ZoneId, District> = {
  old: { id: 'old', name: 'Old Town', perk: 'Heavy traffic: near misses ×2', color: HEX.magenta, neon: NEON, lamp: null, map: '#171c28', wide: [], tall: [], gate: 3 },
  huta: { id: 'huta', name: 'Nowa Huta', perk: 'Steelworks: orders here pay +25%', color: HEX.amber, neon: [HEX.amber, HEX.ember, '#86b81c', '#FF2D55'], lamp: [1, 0.66, 0.16], map: '#33230f', wide: [3, 5, 10, 11, 14], tall: [5, 6, 9, 13], gate: 0 },
  kazimierz: { id: 'kazimierz', name: 'Kazimierz', perk: 'Narrow lanes: drift points ×2', color: '#ff6a4a', neon: [HEX.amber, HEX.ember, '#ff8a5a', '#FF2D55', HEX.magenta], lamp: [1, 0.44, 0.12], map: '#3a1a22', wide: [0, 2, 4, 6, 9, 12], tall: [1, 5, 6, 7, 10, 11, 15], gate: 1 },
  podgorze: { id: 'podgorze', name: 'Podgórze', perk: 'Hills and roofs: trick points ×2', color: '#19ffd0', neon: [HEX.cyan, '#19FFB2', '#3a7bff', '#7A3CFF'], lamp: [0.3, 0.82, 1], map: '#10343a', wide: [1, 7, 8, 13, 15], tall: [0, 2, 3, 4, 8, 12, 14], gate: 2 },
};
/** Границы идут по осям улиц; в шейдерах то же самое делает zoneAt. */
export const EAST = 2 * PITCH, SOUTH = PITCH;
export const zoneOf = (x: number, z: number): ZoneId => (z > SOUTH ? (x > 0 ? 'kazimierz' : 'podgorze') : x > EAST ? 'huta' : 'old');
