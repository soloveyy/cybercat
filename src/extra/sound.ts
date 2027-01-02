import { Sound } from '../core/audio';
import type { Station, StationId } from '../core/stations';

const KEY = 'cybercat.mute';
const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
/** Звук маленькой игры: включается по первому нажатию, кнопка помнит выбор. */
/** keep — играть и в свёрнутой вкладке, как радио. */
export function pageSound(button: HTMLElement, station: StationId | Station, keep = false) {
  const s = new Sound(), show = () => button.setAttribute('aria-pressed', String(!s.muted));
  s.muted = read();
  s.tune(station);
  show();
  button.addEventListener('click', () => {
    s.start();
    s.muted = !s.muted;
    try {
      localStorage.setItem(KEY, s.muted ? '1' : '0');
    } catch {
      // Не запомнится.
    }
    show();
    button.blur();
  });
  document.addEventListener('visibilitychange', () => (document.hidden && !keep ? s.sleep() : s.wake()));
  return s;
}
/** Число, которое страница помнит между заходами. */
export function recall(key: string) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
export function remember(key: string, v: number) {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    // Хранилище закрыто: рекорд живёт до закрытия вкладки.
  }
}
