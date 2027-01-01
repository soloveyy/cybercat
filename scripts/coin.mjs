// Рисует знак котокоина и складывает его в шрифт из одной буквы: node scripts/coin.mjs
// Буква, а не картинка, потому что сумма бывает в подсказках, на кнопках и во всплывающих словах: везде это просто текст.
import { writeFileSync } from 'node:fs';

const CODE = 0xe000, EM = 1000, WIDTH = 720, X = 360, Y = 340, R = 320;
const ring = (r, turn) => Array.from({ length: 48 }, (_, i) => [X + Math.cos((turn * i * Math.PI) / 24) * r, Y + Math.sin((turn * i * Math.PI) / 24) * r]);
const box = (x, y, w, h) => [[x, y], [x, y + h], [x + w, y + h], [x + w, y]];
const ear = (s) => [[X + s * R * 0.96, Y + R * 0.3], [X + s * R * 0.92, Y + R * 1.25], [X + s * R * 0.16, Y + R * 0.92]];
// По часовой стрелке — закрашено, против — дырка.
const shape = [ring(R, -1), ring(R * 0.74, 1), ear(-1), ear(1).reverse(), box(X - 118, Y - 55, 76, 150), box(X + 42, Y - 55, 76, 150)].map((c) => c.map((p) => p.map(Math.round)));

const u16 = (...v) => Buffer.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v) => Buffer.concat(v.map((n) => u16(Math.floor(n / 65536), n % 65536)));
const pts = shape.flat(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
const bounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
const steps = (v) => u16(...v.map((n, i) => n - (v[i - 1] ?? 0)));
let end = -1;
const glyph = Buffer.concat([u16(shape.length, ...bounds, ...shape.map((c) => (end += c.length)), 0), Buffer.from(pts.map((_, i) => (i ? 1 : 0x41))), steps(xs), steps(ys)]);
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]), glyf = pad(glyph);
const name = [[1, 'Cybercat Coin'], [2, 'Regular'], [3, 'Cybercat Coin 1'], [4, 'Cybercat Coin'], [5, 'Version 1.0'], [6, 'CybercatCoin']].map(([id, t]) => [id, Buffer.from(t, 'utf16le').swap16()]);
let at = 0;
const tables = {
  // Высота строки нулевая сверх самой буквы: знак не раздвигает строки рядом с основным шрифтом.
  'OS/2': Buffer.concat([u16(4, WIDTH, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), u32(0, 0x10000000, 0, 0), Buffer.from('CYBR'), u16(0x40, CODE, CODE, bounds[3], 0, 0, bounds[3], 0), u32(1, 0), u16(500, 700, 0, 32, 1)]),
  cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), u16(4, 32, 0, 4, 4, 1, 0, CODE, 0xffff, 0, CODE, 0xffff, 1 - CODE, 1, 0, 0)]),
  glyf,
  head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, EM), Buffer.alloc(16), u16(...bounds, 0, 8, 2, 1, 0)]),
  hhea: Buffer.concat([u32(0x10000), u16(bounds[3], 0, 0, WIDTH, bounds[0], WIDTH - bounds[2], bounds[2], 1, 0, 0, 0, 0, 0, 0, 0, 2)]),
  hmtx: u16(WIDTH, 0, WIDTH, bounds[0]),
  loca: u32(0, 0, glyf.length),
  maxp: Buffer.concat([u32(0x10000), u16(2, pts.length, shape.length, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
  name: Buffer.concat([u16(0, name.length, 6 + name.length * 12), ...name.map(([id, t]) => [u16(3, 1, 0x409, id, t.length, at), (at += t.length)][0]), ...name.map(([, t]) => t)]),
  post: u32(0x30000, 0, 0, 0, 0, 0, 0, 0),
};
const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
const list = Object.entries(tables), head = [u32(0x10000), u16(list.length, 128, 3, list.length * 16 - 128)], body = [];
let offset = 12 + list.length * 16;
for (const [tag, data] of list) {
  const b = pad(data);
  head.push(Buffer.from(tag), u32(sum(b), offset, data.length));
  body.push(b);
  offset += b.length;
}
const font = Buffer.concat([...head, ...body]);
font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, font.indexOf(tables.head) + 8);
writeFileSync(new URL('../src/fonts/coin.ttf', import.meta.url), font);
console.log(`src/fonts/coin.ttf: ${font.length} байт`);
