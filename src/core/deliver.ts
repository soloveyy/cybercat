import { inClaude, use } from './host';

/** Сохранение файлов, когда игра открыта как артефакт Claude: обычное скачивание там запрещено. */
interface Saver { save(f: { filename: string; data: Blob }): Promise<unknown> }
let saver: Promise<Saver | null> | null = null;

/** Имя файла с датой: cybercat-2027-01-02-10-30-00.png. */
export const stamped = (ext: string) => `cybercat-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;

/** Отдать файл игроку. false — здесь так нельзя, покажите его на экране. */
export async function deliver(filename: string, data: Blob) {
  const s = await (saver ??= use<Saver>('downloads'));
  // Отказ игрока уважаем, при любой другой ошибке показываем файл на экране.
  if (s) return s.save({ filename, data }).then(() => true, (e: { code?: string }) => e?.code === 'declined');
  if (inClaude()) return false;
  const a = document.createElement('a'), url = URL.createObjectURL(data);
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
/** Отправить файл в другое приложение телефона. Вызывать только по нажатию кнопки. */
export const shareable = (f: File) => !!navigator.canShare?.({ files: [f] });
export const share = (f: File) => navigator.share({ files: [f] }).catch(() => {});
/** Положить картинку в буфер обмена. Обещание отдаём сразу: Safari не ждёт готовую картинку после нажатия. */
export const copy = (png: Promise<Blob>) => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(() => true, () => false);
