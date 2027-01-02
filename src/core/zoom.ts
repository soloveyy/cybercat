/**
 * Браузерное увеличение страницы в игре только мешает: два пальца на кнопках похожи на щипок, два быстрых нажатия —
 * на просьбу приблизить, и кнопки уезжают за край. touch-action в стилях запрещает это не везде, поэтому гасим сами.
 * Вернуть масштаб скриптом Safari не даёт. Если он всё-таки сбился, снова разрешаем жесты: пальцы сводят обратно.
 */
const ZOOMED = 'zoomed';
/** Второе касание не позже этого, мс, считаем двойным. У Safari это около 350, но на загруженном телефоне он ждёт дольше. */
const TWICE = 700;
export const zoomed = () => document.documentElement.classList.contains(ZOOMED);

export function lockZoom() {
  const stop = (e: Event) => void (e.cancelable && !zoomed() && e.preventDefault()), firm = { passive: false, capture: true } as const;
  // Safari сообщает о щипке отдельными событиями, остальные видят просто два пальца.
  for (const n of ['gesturestart', 'gesturechange']) addEventListener(n, stop, firm);
  addEventListener('touchmove', (e) => e.touches.length > 1 && stop(e), firm);

  const view = window.visualViewport, size = () => `${innerWidth}x${innerHeight}`;
  let known = size();
  addEventListener('resize', () => (known = size()), true);
  const check = () => {
    const was = zoomed(), now = !!view && view.scale > 1.02;
    if (was !== now) document.documentElement.classList.toggle(ZOOMED, now);
    if (now) return;
    if (was) scrollTo(0, 0);
    // При увеличении Safari уменьшает innerWidth, а боком расширяет страницу под вырез уже после загрузки, и события resize
    // в обоих случаях нет: справа оставалась чёрная полоса. Сообщаем о новом размере сами.
    if (was || size() !== known) dispatchEvent(new Event('resize'));
  };
  view?.addEventListener('resize', check);
  addEventListener('pageshow', check);
  check();

  /**
   * Safari заранее составляет карту, где страница слушает касания, и обновляет её, только когда страница перерисовалась.
   * Слушатели, добавленные к уже нарисованной странице, для него не существуют: касание приходит неотменяемым, и он увеличивает сам.
   * Поэтому чуть-чуть меняем страницу: точка появляется и через два кадра исчезает.
   */
  const remap = () => {
    const dot = document.createElement('i');
    dot.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none';
    document.body.append(dot);
    requestAnimationFrame(() => requestAnimationFrame(() => dot.remove()));
  };

  let x = 0, y = 0, last = -TWICE, again = false;
  addEventListener('touchstart', (e) => {
    // Отметка об увеличении могла устареть, а с ней жесты разрешены: сверяем при каждом касании.
    check();
    if (!e.cancelable) remap();
    const t = e.changedTouches[0], near = Math.hypot(t.clientX - x, t.clientY - y) < 40;
    ({ clientX: x, clientY: y } = t);
    // Отменять надо начало второго касания: к его концу Safari уже решил увеличивать.
    // Ручка и педали гасят касание сами и нажатий не ждут: лишнее click им ни к чему.
    again = !e.defaultPrevented && near && e.touches.length === 1 && e.timeStamp - last < TWICE && e.cancelable && !zoomed() && !(e.target as Element).closest('input, select, textarea, label');
    if (again) e.preventDefault();
  }, { passive: false });
  addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], tap = !e.touches.length && Math.hypot(t.clientX - x, t.clientY - y) < 12, at = e.target as HTMLElement;
    last = tap ? e.timeStamp : -TWICE;
    // Вместе с увеличением отменилось и нажатие. Отправляем его сами: кнопка должна сработать оба раза.
    if (again && tap && at.isConnected) (at.closest<HTMLElement>('button, a') ?? at).click?.();
    again = false;
  }, true);
  addEventListener('resize', remap);
  remap();
}
