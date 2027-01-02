// Собирает стикеры с котом на трёх языках: node scripts/stickers.mjs
// Только один язык: node scripts/stickers.mjs pl
// Только часть набора, остальные файлы не тронуты: node scripts/stickers.mjs en,pl,uk okay,done
// Рисует их страница tools/stickers.html в Chrome без окна, сюда она присылает готовые картинки.
// На выходе public/stickers/<язык>/NN-имя.webp: 512 на 512 и легче 100 КБ, так просят Telegram и WhatsApp.
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', OUT = 'public/stickers', LIMIT = 100 * 1024;
if (!existsSync(CHROME)) throw new Error('Не найден Chrome. Укажите путь в переменной CHROME');
const tmp = mkdtempSync(join(tmpdir(), 'stickers-'));
let finish, count = 0;
const done = new Promise((ok, no) => (finish = { ok, no }));

const run = promisify(execFile), jobs = [];
/** Сжимаем, пока файл не влезет в предел WhatsApp. */
async function save(name, png) {
  const src = join(tmp, `${name.replace('/', '-')}.png`), file = join(OUT, `${name}.webp`);
  writeFileSync(src, png);
  mkdirSync(dirname(file), { recursive: true });
  for (let q = 88; q >= 40; q -= 8) {
    await run('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', '-m', '6', src, '-o', file]);
    if (statSync(file).size < LIMIT) return void count++;
  }
  throw new Error(`${name}: не уместился в 100 КБ`);
}
const server = await createServer({
  // Свой кэш: рядом может работать обычный сервер игры.
  cacheDir: join(tmpdir(), 'cybercat-stickers-cache'), server: { port: 5199, watch: null, hmr: false }, logLevel: 'warn',
  plugins: [{
    name: 'sticker-box',
    configureServer: (s) => void s.middlewares.use('/__sticker', (req, res) => {
      const q = new URL(req.url, 'http://x').searchParams, parts = [];
      req.on('data', (d) => parts.push(d)).on('end', () => {
        try {
          const name = q.get('file');
          if (name && /^[a-z]{2}\/\d\d-[a-z]+$/.test(name)) jobs.push(save(name, Buffer.concat(parts)));
          if (q.has('done')) Promise.all(jobs).then(finish.ok, finish.no);
          if (q.has('error')) finish.no(new Error(q.get('error')));
        } catch (e) { finish.no(e); }
        res.end('ok');
      });
    }),
  }],
});
await server.listen();
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${join(tmp, 'profile')}`, '--no-first-run', '--use-angle=metal', `http://localhost:${server.config.server.port}/tools/stickers.html?send${process.argv[2] ? `&lang=${process.argv[2]}` : ''}${process.argv[3] ? `&only=${process.argv[3]}` : ''}`], { stdio: 'ignore' });
const late = setTimeout(() => finish.no(new Error('Страница не ответила за три минуты')), 180_000);
try {
  await done;
  // Значок набора: 96 на 96, его просит WhatsApp. Он же — значок страницы.
  const wink = join(tmp, `${(process.argv[2] ?? 'en').split(',')[0]}-02-wink.png`);
  if (existsSync(wink)) await run('sips', ['-z', '96', '96', '-s', 'format', 'png', wink, '--out', join(OUT, 'icon.png')]);
  console.log(`Готово: ${count} стикеров в ${OUT}`);
} finally {
  clearTimeout(late);
  chrome.kill();
  await server.close();
  await new Promise((r) => setTimeout(r, 300));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
