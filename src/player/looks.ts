import { HEX } from '../config';
import { canvas } from '../core/util';
import { type Dict, T } from '../i18n';
import { PAINTS } from './paints';

/** Внешность скутера: на езду не влияет. win — вещь не купить, её дают за дело из T.wins. Названия — в T.items. */
export interface Item { price: number; win?: true }
type Shelf<K extends string, I = Item> = Record<Extract<keyof Dict['items'], `${K}:${string}`>, I>;
export type Slot = 'kit' | 'rims' | 'light';
export interface Look { kit: string; rims: string; light: string; stickers: string[] }
export const STOCK: Look = { kit: 'kit:stock', rims: 'rims:stock', light: 'light:paint', stickers: [] };
/** Столько наклеек помещается на кофр. */
export const STICKERS_MAX = 4;

export const KITS: Record<string, Item> = {
  'kit:stock': { price: 0 },
  'kit:cage': { price: 280 },
  'kit:aero': { price: 460 },
  'kit:tomcat': { price: 680 },
} satisfies Shelf<'kit'>;
export const RIMS: Record<string, Item> = {
  'rims:stock': { price: 0 },
  'rims:turbine': { price: 220 },
  'rims:disc': { price: 320 },
  'rims:paw': { price: 440 },
} satisfies Shelf<'rims'>;
/** Пустой цвет — как у краски, prism переливается. */
export const LIGHTS: Record<string, Item & { hex: string }> = {
  'light:paint': { price: 0, hex: '' },
  'light:ice': { price: 140, hex: HEX.cyan },
  'light:rose': { price: 140, hex: '#ff2fa8' },
  'light:acid': { price: 140, hex: '#8dff1f' },
  'light:gold': { price: 140, hex: '#ffb020' },
  'light:violet': { price: 140, hex: '#7a3cff' },
  'light:prism': { price: 520, hex: 'prism' },
} satisfies Shelf<'light', Item & { hex: string }>;
export const STICKERS: Record<string, Item> = {
  'sticker:paw': { price: 60 },
  'sticker:bolt': { price: 60 },
  'sticker:fish': { price: 60 },
  'sticker:pierog': { price: 90 },
  'sticker:lantern': { price: 0, win: true },
  'sticker:mound': { price: 0, win: true },
  'sticker:gear': { price: 0, win: true },
  'sticker:trumpet': { price: 0, win: true },
} satisfies Shelf<'sticker'>;
export const itemName = (id: string) => T.items[id as keyof Dict['items']];
/** Как назвать приз игроку: «наклейка …», «лак …». У красок в номере нет приставки. */
export const nameOf = (id: string) => T.kinds[(id.includes(':') ? id.slice(0, id.indexOf(':')) : 'paint') as keyof Dict['kinds']](itemName(id));

type Ctx = CanvasRenderingContext2D;
/** Рисунки в квадрате от -1 до 1. Каждый сначала целиком задаёт контур: по нему идёт белая кайма. */
const ART: Record<string, { edge: (g: Ctx) => void; draw: (g: Ctx) => void }> = {
  paw: {
    edge: (g) => { g.arc(0, 0, 0.88, 0, 7); },
    draw: (g) => {
      fill(g, '#ff6b1a', () => g.arc(0, 0, 0.88, 0, 7));
      fill(g, '#1a0d08', () => g.ellipse(0, 0.27, 0.4, 0.32, 0, 0, 7));
      for (const [x, y, a] of [[-0.5, -0.08, -0.4], [-0.19, -0.4, -0.12], [0.19, -0.4, 0.12], [0.5, -0.08, 0.4]]) fill(g, '#1a0d08', () => g.ellipse(x, y, 0.15, 0.22, a, 0, 7));
    },
  },
  bolt: {
    edge: (g) => poly(g, [[0.2, -0.95], [-0.62, 0.14], [-0.1, 0.14], [-0.3, 0.95], [0.62, -0.26], [0.08, -0.26]]),
    draw: (g) => {
      fill(g, '#ffd400', () => poly(g, [[0.2, -0.95], [-0.62, 0.14], [-0.1, 0.14], [-0.3, 0.95], [0.62, -0.26], [0.08, -0.26]]));
      fill(g, '#ff7a00', () => poly(g, [[0.08, -0.26], [0.62, -0.26], [-0.3, 0.95], [-0.02, 0.02]]));
    },
  },
  fish: {
    edge: (g) => { g.ellipse(0.04, 0, 0.98, 0.56, 0, 0, 7); },
    draw: (g) => {
      fill(g, '#0b6d86', () => g.ellipse(0.04, 0, 0.98, 0.56, 0, 0, 7));
      fill(g, '#eafcff', () => (g.arc(-0.5, 0, 0.27, 0.6, 5.7), g.closePath()));
      fill(g, '#0b6d86', () => g.arc(-0.56, -0.07, 0.07, 0, 7));
      fill(g, '#eafcff', () => poly(g, [[0.56, 0], [0.84, -0.27], [0.78, 0], [0.84, 0.27]]));
      g.strokeStyle = '#eafcff';
      g.lineWidth = 0.08;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-0.3, 0), g.lineTo(0.64, 0);
      for (const [x, h] of [[-0.08, 0.28], [0.14, 0.23], [0.36, 0.16]]) g.moveTo(x - 0.05, -h), g.lineTo(x, 0), g.lineTo(x - 0.05, h);
      g.stroke();
    },
  },
  pierog: {
    edge: (g) => (g.arc(0, 0.32, 0.94, Math.PI, 0), g.quadraticCurveTo(0, 0.92, -0.94, 0.32)),
    draw: (g) => {
      fill(g, '#ffe2a8', () => (g.arc(0, 0.32, 0.94, Math.PI, 0), g.quadraticCurveTo(0, 0.92, -0.94, 0.32)));
      for (let k = 0; k <= 8; k++) { const a = Math.PI + (k / 8) * Math.PI; fill(g, '#e0a24a', () => g.arc(Math.cos(a) * 0.82, 0.32 + Math.sin(a) * 0.82, 0.09, 0, 7)); }
      for (const s of [-1, 1]) fill(g, '#2a1408', () => g.arc(s * 0.3, 0.1, 0.09, 0, 7)), fill(g, '#ff8a7a', () => g.arc(s * 0.5, 0.29, 0.1, 0, 7));
      g.strokeStyle = '#2a1408';
      g.lineWidth = 0.07;
      g.beginPath();
      g.arc(-0.1, 0.24, 0.1, 0, Math.PI), g.moveTo(0.2, 0.24), g.arc(0.1, 0.24, 0.1, 0, Math.PI);
      g.stroke();
    },
  },
  lantern: {
    edge: (g) => (g.roundRect(-0.62, -0.92, 1.24, 1.84, 0.3)),
    draw: (g) => {
      fill(g, '#5c0b26', () => g.roundRect(-0.62, -0.92, 1.24, 1.84, 0.3));
      fill(g, '#ffb13a', () => g.ellipse(0, 0.02, 0.42, 0.5, 0, 0, 7));
      fill(g, '#fff1b8', () => g.ellipse(0, 0.06, 0.17, 0.3, 0, 0, 7));
      for (const y of [-0.6, 0.5]) fill(g, '#ff4a6e', () => g.roundRect(-0.27, y, 0.54, 0.13, 0.05));
      fill(g, '#ff4a6e', () => (g.rect(-0.02, -0.82, 0.04, 0.24), g.rect(-0.14, 0.62, 0.05, 0.16), g.rect(-0.025, 0.62, 0.05, 0.22), g.rect(0.09, 0.62, 0.05, 0.16)));
    },
  },
  mound: {
    edge: (g) => { g.arc(0, 0, 0.92, 0, 7); },
    draw: (g) => {
      fill(g, '#2a1466', () => g.arc(0, 0, 0.92, 0, 7));
      fill(g, '#ff5fb4', () => g.arc(0.24, -0.24, 0.32, 0, 7));
      g.save();
      g.beginPath();
      g.arc(0, 0, 0.92, 0, 7);
      g.clip();
      fill(g, '#19ffd0', () => (g.moveTo(-1, 0.7), g.quadraticCurveTo(-0.45, 0.5, -0.12, -0.12), g.lineTo(0.12, -0.12), g.quadraticCurveTo(0.45, 0.5, 1, 0.7), g.lineTo(1, 1), g.lineTo(-1, 1)));
      g.strokeStyle = '#0d6b66';
      g.lineWidth = 0.07;
      g.beginPath();
      g.moveTo(-0.62, 0.62), g.quadraticCurveTo(0.2, 0.52, 0.34, 0.36), g.quadraticCurveTo(-0.1, 0.3, -0.22, 0.14), g.quadraticCurveTo(0.06, 0.1, 0.1, -0.08);
      g.stroke();
      g.restore();
    },
  },
  gear: {
    edge: (g) => cog(g, 0.94),
    draw: (g) => {
      fill(g, '#ffb020', () => cog(g, 0.94));
      fill(g, '#2b1a08', () => g.arc(0, 0, 0.55, 0, 7));
      fill(g, '#ff5a12', () => (g.moveTo(0, -0.46), g.bezierCurveTo(0.42, -0.04, 0.38, 0.42, 0, 0.44), g.bezierCurveTo(-0.38, 0.42, -0.36, 0.06, -0.14, -0.1), g.quadraticCurveTo(-0.02, -0.18, 0, -0.46)));
      fill(g, '#ffe08a', () => g.ellipse(0, 0.22, 0.13, 0.19, 0, 0, 7));
    },
  },
  trumpet: {
    edge: (g) => (g.moveTo(-0.72, -0.86), g.lineTo(0.72, -0.86), g.lineTo(0.72, 0.2), g.quadraticCurveTo(0.6, 0.78, 0, 0.98), g.quadraticCurveTo(-0.6, 0.78, -0.72, 0.2)),
    draw: (g) => {
      const shield = () => (g.moveTo(-0.72, -0.86), g.lineTo(0.72, -0.86), g.lineTo(0.72, 0.2), g.quadraticCurveTo(0.6, 0.78, 0, 0.98), g.quadraticCurveTo(-0.6, 0.78, -0.72, 0.2));
      fill(g, '#c8102e', shield);
      fill(g, '#ffd34d', () => poly(g, [[0.3, -0.52], [0.56, -0.62], [0.42, 0.02], [0.24, -0.16], [-0.42, 0.46], [-0.52, 0.36], [0.12, -0.28]]));
      g.strokeStyle = '#ffd34d';
      g.lineWidth = 0.09;
      g.beginPath();
      g.ellipse(-0.06, 0.13, 0.3, 0.13, -0.78, 0, 7);
      g.stroke();
      fill(g, '#fff4d6', () => g.arc(-0.49, 0.43, 0.09, 0, 7));
    },
  },
};
function fill(g: Ctx, color: string, path: () => void) {
  g.fillStyle = color;
  g.beginPath();
  path();
  g.fill();
}
function poly(g: Ctx, pts: number[][]) {
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}
function cog(g: Ctx, R: number) {
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2, r = k % 4 < 2 ? R : R * 0.8;
    k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}
/** Наклейка с белой каймой: центр, радиус и поворот в пикселях холста. */
export function drawSticker(g: Ctx, id: string, x: number, y: number, r: number, rot = 0, squeeze = 1) {
  const a = ART[id.slice(id.indexOf(':') + 1)];
  if (!a) return;
  g.save();
  g.translate(x, y);
  g.scale(r * squeeze, r);
  g.rotate(rot);
  g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = '#f7f1e6';
  g.lineWidth = 0.2;
  g.beginPath();
  a.edge(g);
  g.closePath();
  g.fill();
  g.stroke();
  a.draw(g);
  g.restore();
}
const icons = new Map<string, string>();
export function stickerIcon(id: string) {
  if (!icons.has(id)) {
    const [c, g] = canvas(96, 96);
    drawSticker(g, id, 48, 48, 41);
    icons.set(id, c.toDataURL());
  }
  return icons.get(id)!;
}
