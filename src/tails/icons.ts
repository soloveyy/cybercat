import { canvas, canvasTexture } from '../core/util';
import type { FindId } from './data';

type G = CanvasRenderingContext2D;
const path = (g: G, pts: number[][], close = false) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
  g.stroke();
};
const arc = (g: G, x: number, y: number, r: number, a = 0, b = 6.2832, ry = r) => {
  g.beginPath();
  g.ellipse(x, y, r, ry, 0, a, b);
  g.stroke();
};
/** Неоновые значки находок: центр в нуле, размер примерно от −100 до 100. */
const DRAW: Record<FindId, [string, (g: G) => void]> = {
  button: ['#ffb347', (g) => (arc(g, 0, 0, 92), arc(g, 0, 0, 66), [[-22, -22], [22, -22], [-22, 22], [22, 22]].forEach(([x, y]) => arc(g, x, y, 9)))],
  key: ['#ffd23e', (g) => (arc(g, -50, -50, 40), arc(g, -50, -50, 12), path(g, [[-22, -22], [86, 86]]), path(g, [[50, 50], [76, 24]]), path(g, [[74, 74], [100, 48]]))],
  ticket: ['#00e5ff', (g) => (path(g, [[-104, -52], [104, -52], [104, -16], [88, 0], [104, 16], [104, 52], [-104, 52], [-104, 16], [-88, 0], [-104, -16]], true), path(g, [[-52, -18], [34, -18]]), path(g, [[-52, 18], [10, 18]]), path(g, [[62, -38], [62, 38]]))],
  glove: ['#ff7ab8', (g) => (path(g, [[-44, 98], [-44, 30], [-92, -14], [-72, -38], [-40, -14], [-40, -80], [-18, -92], [-2, -78], [14, -94], [34, -82], [44, -64], [64, -52], [62, 30], [50, 98]], true), path(g, [[-44, 66], [56, 66]]))],
  bagel: ['#ffa04a', (g) => {
    arc(g, 0, 0, 94);
    arc(g, 0, 0, 40);
    for (let i = 0; i < 9; i++) path(g, [[Math.cos(i * 0.698) * 48, Math.sin(i * 0.698) * 48], [Math.cos(i * 0.698 + 0.42) * 86, Math.sin(i * 0.698 + 0.42) * 86]]);
  }],
  tooth: ['#8dff6a', (g) => {
    g.beginPath();
    g.moveTo(-58, -84);
    g.quadraticCurveTo(0, -104, 58, -84);
    g.quadraticCurveTo(60, 20, -36, 100);
    g.quadraticCurveTo(-10, 10, -58, -84);
    g.stroke();
    path(g, [[-44, -46], [52, -46]]);
  }],
  umbrella: ['#c9a2ff', (g) => (arc(g, 0, 0, 98, Math.PI, 6.2832, 86), path(g, [[-98, 0], [98, 0]]), path(g, [[0, -86], [0, 74]]), arc(g, 20, 74, 20, 0, Math.PI), arc(g, 0, 0, 44, Math.PI, 6.2832, 86))],
  bulb: ['#ffe27a', (g) => (arc(g, 0, -26, 64, 2.2, 7.22), path(g, [[-38, 26], [-28, 60], [28, 60], [38, 26]]), path(g, [[-24, 78], [24, 78]]), path(g, [[-22, -14], [-8, -34], [8, -14], [22, -34]]))],
  trumpet: ['#ffc83e', (g) => (path(g, [[-104, -10], [44, -10]]), path(g, [[44, -10], [100, -52], [100, 42], [44, 4]]), path(g, [[-104, 4], [44, 4]]), path(g, [[-50, 4], [-50, 52], [20, 52], [20, 4]]), [-40, -15, 10].forEach((x) => path(g, [[x, -14], [x, -48]])))],
  spring: ['#9fd8ff', (g) => (path(g, [[-52, -96], [52, -96], [-52, -60], [52, -36], [-52, -12], [52, 14], [-52, 38], [52, 62], [-52, 92], [52, 92]]))],
  fish: ['#19ffb2', (g) => {
    path(g, [[-104, -40], [-70, 0], [-104, 40]], true);
    path(g, [[-70, 0], [44, 0]]);
    for (const [x, h] of [[-40, 26], [-12, 36], [18, 42]]) path(g, [[x - 8, -h], [x + 6, 0], [x - 8, h]]);
    path(g, [[44, -46], [104, 0], [44, 46]], true);
    arc(g, 66, -8, 6);
  }],
  star: ['#ff3fe9', (g) => path(g, Array.from({ length: 10 }, (_, i) => [Math.sin(i * 0.6283) * (i % 2 ? 42 : 100), -Math.cos(i * 0.6283) * (i % 2 ? 42 : 100) + 6]), true)],
  sock: ['#ff6b5a', (g) => (path(g, [[-36, -98], [30, -98], [30, 18], [92, 54], [82, 92], [26, 96], [-36, 50]], true), path(g, [[-36, -66], [30, -66]]), path(g, [[-36, -34], [30, -34]]), path(g, [[-36, -2], [30, -2]]))],
  tape: ['#00e5ff', (g) => (path(g, [[-104, -64], [104, -64], [104, 66], [-104, 66]], true), arc(g, -42, -8, 20), arc(g, 42, -8, 20), path(g, [[-22, -8], [22, -8]]), path(g, [[-54, 66], [-40, 34], [40, 34], [54, 66]]))],
  map: ['#7dff5a', (g) => (path(g, [[-94, -70], [-34, -92], [22, -70], [10, -40], [30, -14], [8, 14], [26, 44], [12, 72], [-34, 50], [-94, 76]], true), path(g, [[-34, -92], [-34, 50]]), path(g, [[-72, 20], [-58, 4], [-46, 14]]), path(g, [[-16, -24], [2, -42]]), path(g, [[2, -24], [-16, -42]]))],
  crown: ['#ffd23e', (g) => (path(g, [[-92, 62], [-100, -46], [-46, 4], [0, -82], [46, 4], [100, -46], [92, 62]], true), path(g, [[-88, 86], [88, 86]]), arc(g, 0, 34, 12))],
};
/** Табличка 256×256. Пока находки нет — тёмная рамка со знаком вопроса. */
export function findPlate(id: FindId, found: boolean) {
  const [c, g] = canvas(256, 256), [color, draw] = DRAW[id];
  g.fillStyle = '#0a0b11';
  g.fillRect(0, 0, 256, 256);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = found ? color : '#2b2f3c';
  g.lineWidth = 6;
  g.strokeRect(9, 9, 238, 238);
  if (found) {
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.lineWidth = 9;
    g.translate(128, 128);
    g.scale(0.86, 0.86);
    draw(g);
  } else {
    g.fillStyle = '#2b2f3c';
    g.font = '800 120px "Tektur Variable", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 128, 138);
  }
  return c;
}
export const plateTexture = (id: FindId, found: boolean) => canvasTexture(findPlate(id, found));
