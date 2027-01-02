import './stickers.css';
import { copy, deliver, share, shareable } from '../core/deliver';
import { STICKERS, type StickerId } from '../i18n/stickers';
import { speech } from './lang';

const W = speech({
  en: { title: 'Rudy stickers', language: 'Language', head: 'Stickers with Rudy', share: 'Tap a sticker to send it to any chat.', copy: 'Tap a sticker to copy it, then paste it into your chat.', copied: 'Copied! Now paste it into a chat.', save: 'Click a sticker to save it.', saved: 'Saved', alt: (s: string) => `Sticker: ${s}` },
  pl: { title: 'Naklejki z Rudym', language: 'Język', head: 'Naklejki z Rudym', share: 'Dotknij naklejki, żeby wysłać ją na dowolny czat.', copy: 'Dotknij naklejki, żeby ją skopiować, a potem wklej ją na czacie.', copied: 'Skopiowano! Teraz wklej na czacie.', save: 'Kliknij naklejkę, żeby ją zapisać.', saved: 'Zapisano', alt: (s) => `Naklejka: ${s}` },
  uk: { title: 'Стікери з Rudy', language: 'Мова', head: 'Стікери з Rudy', share: 'Торкнися стікера, щоб надіслати його в будь-який чат.', copy: 'Торкнися стікера, щоб скопіювати його, а потім встав у чат.', copied: 'Скопійовано! Тепер встав у чат.', save: 'Натисни на стікер, щоб зберегти його.', saved: 'Збережено', alt: (s) => `Стікер: ${s}` },
});
const $ = (id: string) => document.getElementById(id)!;
/** На телефоне стикер уходит прямо в чат, на компьютере скачивается. */
const phone = matchMedia('(pointer: coarse)').matches && shareable(new File(['x'], 'x.webp', { type: 'image/webp' }));
/**
 * На iPhone и iPad стикер копируется. Через «Поделиться» Telegram там пережимает любую картинку в JPEG,
 * и фон становится белым, а вставленный прозрачный PNG он отправляет настоящим стикером.
 */
const paste = (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && typeof ClipboardItem === 'function' && !!navigator.clipboard?.write;
let hush = 0;
function note(s: string, ms = 1800) {
  $('note').textContent = s;
  clearTimeout(hush);
  hush = window.setTimeout(() => ($('note').textContent = ''), ms);
}
/** Картинки держим готовыми: окно «Поделиться» открывается только сразу после нажатия. */
const files = new Map<string, Promise<File>>();
function fetchFile(src: string, id: string) {
  if (!files.has(src)) files.set(src, fetch(src).then((r) => r.blob()).then((b) => new File([b], `rudy-${id}.webp`, { type: 'image/webp' })));
  return files.get(src)!;
}
/** В буфер браузер берёт только PNG, поэтому перерисовываем показанную картинку. Прозрачность остаётся. */
async function png(img: HTMLImageElement) {
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'));
}
function draw() {
  $('how').textContent = paste ? W.t.copy : phone ? W.t.share : W.t.save;
  $('grid').replaceChildren(...(Object.keys(STICKERS) as StickerId[]).map((id, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), img = new Image(512, 512), src = `./stickers/${W.lang}/${String(i + 1).padStart(2, '0')}-${id}.webp`;
    img.src = src;
    img.alt = W.t.alt(STICKERS[id][W.lang]);
    img.loading = 'lazy';
    b.onpointerdown = () => void fetchFile(src, id);
    b.onclick = async () => {
      if (paste && (await copy(png(img)))) return note(W.t.copied, 3200);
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
