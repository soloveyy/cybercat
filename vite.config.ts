import { copyFileSync, cpSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { type Plugin, defineConfig, runnerImport } from 'vite';

/**
 * Английский текст в index.html подставляется из словаря: data-t — текст, data-aria и data-alt — подписи.
 * Опечатка в ключе, лишняя или неиспользованная строка останавливает сборку. Остальные языки ставит speak() уже в браузере.
 */
const words = (): Plugin => ({
  name: 'words',
  transformIndexHtml: {
    order: 'pre',
    async handler(html, page) {
      // Словарь игры нужен только ей самой: у остальных страниц слова свои.
      if (page.path !== '/index.html') return html;
      const { en } = (await runnerImport<typeof import('./src/i18n/en')>('./src/i18n/en.ts')).module;
      const left = new Set(Object.keys(en.page)), esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      const word = (k: string) => {
        if (!(k in en.page)) throw new Error(`index.html: в словаре нет строки «${k}»`);
        left.delete(k);
        return esc(en.page[k as keyof typeof en.page]);
      };
      const out = html.replace(/(<\w[^>]*\sdata-t="([^"]*)"[^>]*>)([^<]*)<\//g, (_, tag, k, was) => {
        if (was.trim()) throw new Error(`index.html: текст «${was}» у data-t="${k}" должен стоять в словаре`);
        return `${tag}${word(k)}</`;
      }).replace(/\sdata-(aria|alt)="([^"]*)"/g, (all, a, k) => `${all} ${a === 'alt' ? 'alt' : 'aria-label'}="${word(k)}"`);
      if (left.size) throw new Error(`index.html: строки словаря нигде не стоят: ${[...left].join(', ')}`);
      return out;
    },
  },
});

/** Адрес сайта. Сменится домен — поменять только здесь: ссылки в превью обязаны быть полными. */
const SITE = 'https://main.d3w2sfmd0lochi.amplifyapp.com/';
/** Превью ссылки для мессенджеров и соцсетей: название и описание берутся из самой страницы, картинка — public/og. */
const cards = (): Plugin => ({
  name: 'cards',
  transformIndexHtml: {
    order: 'pre',
    handler(html, page) {
      const name = page.path.slice(1, -5), title = html.match(/<title>([^<]*)</)?.[1], text = html.match(/name="description" content="([^"]*)"/)?.[1];
      if (!title || !text || !existsSync(`public/og/${name}.jpg`)) return html;
      const tag = (k: string, v: string) => `\n    <meta ${k.startsWith('og') ? 'property' : 'name'}="${k}" content="${v}" />`;
      return html.replace('</title>', '</title>' + tag('og:type', 'website') + tag('og:site_name', 'Rudy the Cybercat') + tag('og:title', title) + tag('og:description', text) + tag('og:url', SITE + (name === 'index' ? '' : `${name}.html`)) + tag('og:image', `${SITE}og/${name}.jpg`) + tag('og:image:width', '1200') + tag('og:image:height', '630') + tag('twitter:card', 'summary_large_image'));
    },
  },
});

/**
 * Сборки для игровых порталов: одна игра, свой SDK, ни одной ссылки наружу. Запуск: npm run build:crazy.
 * files — что взять из public, остальное порталу не нужно. Голоса уроков польского не копируются: этой страницы там нет.
 */
const PORTALS = {
  crazy: { page: 'index', sdk: 'https://sdk.crazygames.com/crazygames-sdk-v3.js', files: ['img', 'audio', 'stickers/icon.png'] },
} as const;
type PortalName = keyof typeof PORTALS;

/** data-site и <!--site-->…<!--/site--> — только для своего сайта, data-portal — только для порталов. */
const sides = (portal: PortalName | ''): Plugin => ({
  name: 'sides',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      const gone = portal ? 'site' : 'portal', out = html.replace(new RegExp(`\\s*<([\\w-]+)[^>]*\\sdata-${gone}\\b[^>]*>(?:(?!<\\1\\b)[\\s\\S])*?</\\1>`, 'g'), '');
      return portal ? out.replace(/\s*<!--site-->[\s\S]*?<!--\/site-->/g, '').replace('<head>', `<head>\n    <script src="${PORTALS[portal].sdk}"></script>`) : out;
    },
  },
});
/** Положить рядом нужные файлы и назвать страницу index.html: порталы ищут её. */
const pack = (portal: PortalName): Plugin => ({
  name: 'pack',
  apply: 'build',
  closeBundle() {
    const { page, files } = PORTALS[portal], out = `dist-${portal}/`;
    if (page !== 'index') renameSync(`${out}${page}.html`, `${out}index.html`);
    for (const f of files) {
      mkdirSync(dirname(out + f), { recursive: true });
      f.includes('.') ? copyFileSync(`public/${f}`, out + f) : cpSync(`public/${f}`, out + f, { recursive: true, filter: (from) => !from.includes('/lesson-') });
    }
  },
});

/** Игра и остальные страницы кота: у каждой свой html в корне. */
const PAGES = ['index', 'rudy', 'stickers', 'polski', 'tails', 'radio'];

export default defineConfig(({ mode, command }) => {
  const portal = mode in PORTALS ? (mode as PortalName) : '', shop = portal && command === 'build';
  return {
    base: './',
    publicDir: shop ? false : 'public',
    define: { __PORTAL__: JSON.stringify(portal) },
    build: { target: 'es2022', chunkSizeWarningLimit: 1200, outDir: portal ? `dist-${portal}` : 'dist', rolldownOptions: { input: (portal ? [PORTALS[portal].page] : PAGES).map((p) => `${p}.html`) } },
    plugins: [words(), sides(portal), ...(portal ? [pack(portal)] : [cards()])],
  };
});
