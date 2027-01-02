import './stickers.css';
import { deliver, share, shareable } from '../core/deliver';
import { STICKERS, type StickerId } from '../i18n/stickers';
import { speech } from './lang';

const W = speech({
  en: { title: 'Rudy stickers', language: 'Language', head: 'Stickers with Rudy', share: 'Tap a sticker to send it to any chat.', save: 'Click a sticker to save it.', saved: 'Saved', alt: (s: string) => `Sticker: ${s}` },
  pl: { title: 'Naklejki z Rudym', language: 'Język', head: 'Naklejki z Rudym', share: 'Dotknij naklejki, żeby wysłać ją na dowolny czat.', save: 'Kliknij naklejkę, żeby ją zapisać.', saved: 'Zapisano', alt: (s) => `Naklejka: ${s}` },
  uk: { title: 'Стікери з Rudy', language: 'Мова', head: 'Стікери з Rudy', share: 'Торкнися стікера, щоб надіслати його в будь-який чат.', save: 'Натисни на стікер, щоб зберегти його.', saved: 'Збережено', alt: (s) => `Стікер: ${s}` },
});
const $ = (id: string) => document.getElementById(id)!;
/** На телефоне стикер уходит прямо в чат, на компьютере скачивается. */
const phone = matchMedia('(pointer: coarse)').matches && shareable(new File(['x'], 'x.webp', { type: 'image/webp' }));
let hush = 0;
function note(s: string) {
  $('note').textContent = s;
  clearTimeout(hush);
  hush = window.setTimeout(() => ($('note').textContent = ''), 1800);
}
/** Картинки держим готовыми: окно «Поделиться» открывается только сразу после нажатия. */
const files = new Map<string, Promise<File>>();
function fetchFile(src: string, id: string) {
  if (!files.has(src)) files.set(src, fetch(src).then((r) => r.blob()).then((b) => new File([b], `rudy-${id}.webp`, { type: 'image/webp' })));
  return files.get(src)!;
}
function draw() {
  $('how').textContent = phone ? W.t.share : W.t.save;
  $('grid').replaceChildren(...(Object.keys(STICKERS) as StickerId[]).map((id, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), img = new Image(512, 512), src = `./stickers/${W.lang}/${String(i + 1).padStart(2, '0')}-${id}.webp`;
    img.src = src;
    img.alt = W.t.alt(STICKERS[id][W.lang]);
    img.loading = 'lazy';
    b.onpointerdown = () => void fetchFile(src, id);
    b.onclick = async () => {
      const f = await fetchFile(src, id);
      if (phone) return void share(f);
      if (await deliver(f.name, f)) note(W.t.saved);
    };
    b.append(img);
    li.append(b);
    return li;
  }));
}
W.onChange(draw);
draw();
