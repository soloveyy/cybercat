/**
 * Браузерное увеличение страницы в игре только мешает: два пальца на кнопках похожи на щипок,
 * и кнопки уезжают за край. touch-action в стилях запрещает это не везде, поэтому гасим щипок сами.
 * Вернуть масштаб скриптом Safari не даёт. Если он всё-таки сбился, снова разрешаем жесты: пальцы сводят обратно.
 */
const ZOOMED = 'zoomed';
export const zoomed = () => document.documentElement.classList.contains(ZOOMED);

export function lockZoom() {
  const stop = (e: Event) => void (e.cancelable && !zoomed() && e.preventDefault()), firm = { passive: false, capture: true } as const;
  // Safari сообщает о щипке отдельными событиями, остальные видят просто два пальца.
  for (const n of ['gesturestart', 'gesturechange']) addEventListener(n, stop, firm);
  addEventListener('touchmove', (e) => e.touches.length > 1 && stop(e), firm);

  const view = window.visualViewport;
  if (!view) return;
  const check = () => {
    const was = zoomed(), now = view.scale > 1.02;
    document.documentElement.classList.toggle(ZOOMED, now);
    // При увеличении Safari уменьшает innerWidth: после возврата картинку пересчитываем.
    if (was && !now) scrollTo(0, 0), dispatchEvent(new Event('resize'));
  };
  view.addEventListener('resize', check);
  addEventListener('pageshow', check);
  check();
}
