import * as THREE from 'three';

/** Можно ли включить реплики 18+. Пока нет: кнопка в настройках видна, но не нажимается. */
export const ADULT: boolean = false;

/** Сетка города: дороги проходят по x и z, кратным PITCH. 1 единица = 1 метр. */
export const PITCH = 84;
export const HALF_ROAD = 10;
export const SIDEWALK = 5;
export const GRID = 4; // дороги от -4 до 4
export const LIMIT = GRID * PITCH;
export const PLAZA = PITCH - HALF_ROAD; // полуразмер площади в центре
export const RIVER_Z = LIMIT + 18;
export const CURB = 0.15;

export const HEX = {
  orange: '#FF9347',
  ember: '#FF6B1A',
  ink: '#0B0E13',
  cyan: '#00E5FF',
  magenta: '#FF00E6',
  amber: '#FFAA00',
  grey: '#A0A0A0',
};

export const col = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export const NEON = [HEX.magenta, HEX.cyan, HEX.ember, '#7A3CFF', '#FF2D55', '#19FFB2', HEX.amber];

/** Слой объектов, которых нет в отражении на асфальте. */
export const NO_REFLECT = 1;

const glowCache = new Map<string, THREE.MeshBasicMaterial>();
/** Общий светящийся материал: одинаковые цвета склеиваются в один вызов отрисовки. */
export function neonMat(hex: string, k: number) {
  const id = hex + k;
  if (!glowCache.has(id)) glowCache.set(id, new THREE.MeshBasicMaterial({ color: col(hex, k) }));
  return glowCache.get(id)!;
}
