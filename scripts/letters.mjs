// Рисует буквы, которых не хватает в Tektur, и складывает их в маленький шрифт: node scripts/letters.mjs
// Знак котокоина — буква, а не картинка, потому что сумма бывает в подсказках, на кнопках и во всплывающих словах: везде это просто текст.
// Строчная «д» своя, потому что в Tektur она болгарская и неотличима от латинской g: «до рудого» читалось как «go pygoro».
import { writeFileSync } from 'node:fs';

const EM = 1000, X = 360, Y = 340, R = 320;
const ring = (r, turn) => Array.from({ length: 48 }, (_, i) => [X + Math.cos((turn * i * Math.PI) / 24) * r, Y + Math.sin((turn * i * Math.PI) / 24) * r]);
const box = (x, y, w, h) => [[x, y], [x, y + h], [x + w, y + h], [x + w, y]];
const ear = (s) => [[X + s * R * 0.96, Y + R * 0.3], [X + s * R * 0.92, Y + R * 1.25], [X + s * R * 0.16, Y + R * 0.92]];
// По часовой стрелке — закрашено, против — дырка.
const coin = [ring(R, -1), ring(R * 0.74, 1), ear(-1), ear(1).reverse(), box(X - 118, Y - 55, 76, 150), box(X + 42, Y - 55, 76, 150)];
/** Уменьшенная заглавная «Д» из Tektur: те же ножки и наклон. Размеры сняты с соседних букв, отдельно для тонкой и жирной. */
const de = (m) => [
  [[m.top, 560], [m.stem, 560], [m.stem, m.bar], [m.end, m.bar], [m.end, -140], [m.end - m.foot, -140], [m.end - m.foot, 0], [m.start + m.foot, 0], [m.start + m.foot, -140], [m.start, -140], [m.start, m.bar], [m.low, m.bar]],
  [[m.inLow, m.bar], [m.inEnd, m.bar], [m.inEnd, m.roof], [m.inTop, m.roof]],
];
const LETTERS = [
  { code: 0x434, width: 665, thin: de({ top: 183, stem: 584, bar: 80, end: 648, foot: 90, start: 15, low: 82, inLow: 173, inEnd: 494, inTop: 257, roof: 480 }), bold: de({ top: 148, stem: 605, bar: 150, end: 655, foot: 160, start: 10, low: 66, inLow: 262, inEnd: 400, inTop: 300, roof: 390 }) },
  { code: 0xe000, width: 720, thin: coin },
].map((l) => ({ ...l, thin: l.thin.map((c) => c.map((p) => p.map(Math.round))) }));

const u16 = (...v) => Buffer.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v) => Buffer.concat(v.map((n) => u16(Math.floor(n / 65536), n % 65536)));
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
const steps = (v) => u16(...v.map((n, i) => n - (v[i - 1] ?? 0)));
const edges = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
const glyphs = LETTERS.map(({ thin }) => {
  const pts = thin.flat();
  let end = -1;
  return pad(Buffer.concat([u16(thin.length, ...edges(pts), ...thin.map((c) => (end += c.length)), 0), Buffer.from(pts.map((_, i) => (i ? 1 : 0x41))), steps(pts.map((p) => p[0])), steps(pts.map((p) => p[1]))]));
});
/** На сколько сдвинуть каждую точку к самой жирной букве. Четыре нуля в конце — поля буквы, они не меняются. */
const grow = LETTERS.map(({ thin, bold }) => {
  if (!bold) return Buffer.alloc(0);
  const a = thin.flat(), b = bold.flat(), run = (k) => Buffer.concat([Buffer.from([0x40 | (a.length + 3)]), u16(...a.map((p, i) => b[i][k] - p[k]), 0, 0, 0, 0)]);
  const moves = Buffer.concat([Buffer.from([0]), run(0), run(1)]);
  return pad(Buffer.concat([u16(1, 10, moves.length, 0xa000, 0x4000), moves]));
});
const places = (list) => list.reduce((a, b) => [...a, a[a.length - 1] + b.length], [0, 0]);
const bounds = edges(LETTERS.flatMap((l) => [...l.thin.flat(), ...(l.bold?.flat() ?? [])])), widest = Math.max(...LETTERS.map((l) => l.width)), count = LETTERS.length + 1, n = LETTERS.length + 1, pow = 2 ** Math.floor(Math.log2(n));
const name = [[1, 'Cybercat Letters'], [2, 'Regular'], [3, 'Cybercat Letters 2'], [4, 'Cybercat Letters'], [5, 'Version 2.0'], [6, 'CybercatLetters'], [256, 'Weight']].map(([id, t]) => [id, Buffer.from(t, 'utf16le').swap16()]);
let at = 0;
const tables = {
  // Высота строки нулевая сверх самой буквы: знак не раздвигает строки рядом с основным шрифтом.
  'OS/2': Buffer.concat([u16(4, widest, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), u32(0x200, 0x10000000, 0, 0), Buffer.from('CYBR'), u16(0x40, LETTERS[0].code, LETTERS[LETTERS.length - 1].code, bounds[3], 0, 0, bounds[3], 140), u32(1, 0), u16(560, 700, 0, 32, 1)]),
  // Без этой таблицы Safari принимает шрифт за старый формат Apple, где толщина считается иначе, и «д» на iPhone всегда тонкая.
  STAT: Buffer.concat([u16(1, 1, 8, 1), u32(20), u16(0), u32(0), u16(2), Buffer.from('wght'), u16(256, 0)]),
  cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), u16(4, 16 + n * 8, 0, n * 2, pow * 2, Math.log2(pow), (n - pow) * 2, ...LETTERS.map((l) => l.code), 0xffff, 0, ...LETTERS.map((l) => l.code), 0xffff, ...LETTERS.map((l, i) => i + 1 - l.code), 1, ...Array(n).fill(0))]),
  fvar: Buffer.concat([u16(1, 0, 16, 2, 1, 20, 0, 8), Buffer.from('wght'), u32(400 * 65536, 400 * 65536, 900 * 65536), u16(0, 256)]),
  glyf: Buffer.concat(glyphs),
  gvar: Buffer.concat([u16(1, 0, 1, 0), u32(20 + (count + 1) * 4), u16(count, 1), u32(20 + (count + 1) * 4), u32(...places(grow)), ...grow]),
  head: Buffer.concat([u32(0x10000, 0x20000, 0, 0x5f0f3cf5), u16(3, EM), Buffer.alloc(16), u16(...bounds, 0, 8, 2, 1, 0)]),
  hhea: Buffer.concat([u32(0x10000), u16(bounds[3], 0, 0, widest, bounds[0], widest - bounds[2], bounds[2], 1, 0, 0, 0, 0, 0, 0, 0, count)]),
  hmtx: u16(widest, 0, ...LETTERS.flatMap((l) => [l.width, edges(l.thin.flat())[0]])),
  loca: u32(...places(glyphs)),
  maxp: Buffer.concat([u32(0x10000), u16(count, Math.max(...LETTERS.map((l) => l.thin.flat().length)), Math.max(...LETTERS.map((l) => l.thin.length)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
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
writeFileSync(new URL('../src/fonts/letters.ttf', import.meta.url), font);
console.log(`src/fonts/letters.ttf: ${font.length} байт`);
