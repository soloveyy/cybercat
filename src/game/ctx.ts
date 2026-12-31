import type * as THREE from 'three';
import type { Sound } from '../core/audio';
import type { Input } from '../core/input';
import type { Physics } from '../physics/world';
import type { Vehicle } from '../player/vehicle';
import type { ChaseCamera } from '../render/chase';
import type { Particles } from '../render/fx';
import type { City } from '../world/city';
import type { Traffic } from '../world/traffic';
import type { Hud } from './hud';
import type { Orders } from './orders';

/** Общее состояние смены: через него модули видят друг друга. */
export interface Game {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  city: City;
  car: Vehicle;
  orders: Orders;
  traffic: Traffic;
  phys: Physics;
  fx: Particles;
  sound: Sound;
  hud: Hud;
  input: Input;
  chase: ChaseCamera;
  time: number;
  clock: number;
  cash: number;
  /** Кот сейчас летит, а не едет. */
  readonly fallen: boolean;
  /** Мировая точка кибер-глаза. */
  eye(out: THREE.Vector3): THREE.Vector3;
  earn(n: number): void;
  addTime(s: number): void;
  style(n: number): void;
  /** Повредить посылку на долю k. */
  hurt(k: number): void;
  /** Сбросить кота из седла ударом силы p. */
  fall(p: number, vx: number, vz: number, up?: number): void;
}
