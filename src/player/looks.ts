import { HEX } from '../config';
import { canvas } from '../core/util';
import { PAINTS } from './paints';

/** Внешность скутера: на езду не влияет. win — вещь не купить, её дают за это дело. */
export interface Item { name: string; price: number; win?: string }
export type Slot = 'kit' | 'rims' | 'light';
export interface Look { kit: string; rims: string; light: string; stickers: string[] }
export const STOCK: Look = { kit: 'kit:stock', rims: 'rims:stock', light: 'light:paint', stickers: [] };
/** Столько наклеек помещается на кофр. */
export const STICKERS_MAX = 4;

export const KITS: Record<string, Item> = {
  'kit:stock': { name: 'Stock', price: 0 },
  'kit:cage': { name: 'Crash bars', price: 280 },
  'kit:aero': { name: 'Aero', price: 460 },
  'kit:tomcat': { name: 'Tomcat', price: 680 },
};
export const RIMS: Record<string, Item> = {
  'rims:stock': { name: 'Five spoke', price: 0 },
  'rims:turbine': { name: 'Turbine', price: 220 },
  'rims:disc': { name: 'Full disc', price: 320 },
  'rims:paw': { name: 'Paws', price: 440 },
};
/** Пустой цвет — как у краски, prism переливается. */
export const LIGHTS: Record<string, Item & { hex: string }> = {
  'light:paint': { name: 'Match paint', price: 0, hex: '' },
  'light:ice': { name: 'Ice', price: 140, hex: HEX.cyan },
  'light:rose': { name: 'Rose', price: 140, hex: '#ff2fa8' },
  'light:acid': { name: 'Acid', price: 140, hex: '#8dff1f' },
  'light:gold': { name: 'Gold', price: 140, hex: '#ffb020' },
  'light:violet': { name: 'Violet', price: 140, hex: '#7a3cff' },
  'light:prism': { name: 'Prism', price: 520, hex: 'prism' },
};
export const STICKERS: Record<string, Item> = {
  'sticker:paw': { name: 'Paw', price: 60 },
  'sticker:bolt': { name: 'Bolt', price: 60 },
  'sticker:fish': { name: 'Fishbone', price: 60 },
  'sticker:pierog': { name: 'Pieróg', price: 90 },
  'sticker:lantern': { name: 'Lantern', price: 0, win: 'Silver in the Kazimierz drift night' },
  'sticker:mound': { name: 'Mound', price: 0, win: 'Silver in the Podgórze mound jump' },
  'sticker:gear': { name: 'Gear', price: 0, win: 'Silver in the Nowa Huta works sprint' },
  'sticker:trumpet': { name: 'Trumpet', price: 0, win: 'Silver in the Old Town traffic run' },
};
export const itemOf = (id: string): Item | undefined => PAINTS[id] ?? KITS[id] ?? RIMS[id] ?? LIGHTS[id] ?? STICKERS[id];
/** Как назвать приз игроку. */
export const nameOf = (id: string) => `${itemOf(id)?.name ?? id} ${id.startsWith('sticker:') ? 'sticker' : id.startsWith('light:') ? 'light' : id.startsWith('rims:') ? 'rims' : id.startsWith('kit:') ? 'body kit' : 'paint'}`;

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
