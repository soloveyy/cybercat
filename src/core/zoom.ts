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

  // Дальше всё про Safari: остальные браузеры слушаются touch-action и увеличивать по двум нажатиям не станут.
  if (!('ongesturestart' in window)) return;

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

  /** Есть ли под пальцем что листать. Там первое касание отменять нельзя: вместе с нажатием пропадёт и прокрутка. */
  const slides = (at: Element | null): boolean => {
    for (; at; at = at.parentElement) {
      const c = getComputedStyle(at), can = /auto|scroll/;
      if ((can.test(c.overflowY) && at.scrollHeight > at.clientHeight + 1) || (can.test(c.overflowX) && at.scrollWidth > at.clientWidth + 1)) return true;
    }
    return false;
  };

  let x = 0, y = 0, last = -TWICE, own = false, list = false;
  addEventListener('touchstart', (e) => {
    // Отметка об увеличении могла устареть, а с ней жесты разрешены: сверяем при каждом касании.
    check();
    if (!e.cancelable) remap();
    const t = e.changedTouches[0], at = e.target as Element, near = Math.hypot(t.clientX - x, t.clientY - y) < 40;
    ({ clientX: x, clientY: y } = t);
    // Ручка и педали гасят касание сами и нажатий не ждут: лишнее click им ни к чему.
    own = e.cancelable && !e.defaultPrevented && e.touches.length === 1 && !zoomed() && !at.closest('input, select, textarea, label');
    // Отменять одно второе касание мало: первое нажатие может занять страницу (запуск звука — 150 мс), ответ опоздает,
    // и Safari увеличит. Поэтому гасим уже первое: тогда второе для него — снова первое. В списках гасим только второе.
    if (own && (list = slides(at))) own = near && e.timeStamp - last < TWICE;
    if (own) e.preventDefault();
  }, { passive: false });
  addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], at = e.target as HTMLElement, button = at.closest<HTMLElement>('button, a');
    const still = !e.touches.length && Math.hypot(t.clientX - x, t.clientY - y) < 12;
    last = still ? e.timeStamp : -TWICE;
    // Вместе с увеличением отменилось и нажатие, отправляем его сами. Палец мог съехать, но остаться на кнопке: это тоже нажатие.
    if (own && at.isConnected && (still || (!list && !e.touches.length && button?.contains(document.elementFromPoint(t.clientX, t.clientY))))) (button ?? at).click?.();
    own = false;
  }, true);
  addEventListener('resize', remap);
  remap();
}
