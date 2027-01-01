import { type Plugin, defineConfig, runnerImport } from 'vite';

/**
 * Английский текст в index.html подставляется из словаря: data-t — текст, data-aria и data-alt — подписи.
 * Опечатка в ключе, лишняя или неиспользованная строка останавливает сборку. Остальные языки ставит speak() уже в браузере.
 */
const words = (): Plugin => ({
  name: 'words',
  transformIndexHtml: {
    order: 'pre',
    async handler(html) {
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

export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1200 }, plugins: [words()] });
