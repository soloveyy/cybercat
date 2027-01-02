/**
 * Игровые порталы: Poki и CrazyGames. Какой из них собираем, решает vite --mode, на своём сайте порталов нет.
 * Игра сообщает, когда идёт заезд, а портал сам решает, показывать ли рекламу.
 */
export type PortalName = '' | 'poki' | 'crazy';
declare const __PORTAL__: PortalName;
export const PORTAL: PortalName = __PORTAL__;

/** Что делает игра на время рекламы: замолчать и снова зазвучать. */
export interface Hush { off(): void; on(): void }
interface Driver {
  init(): Promise<unknown>;
  loaded(): void;
  play(): void;
  stop(): void;
  /** Ролик между заездами. Возвращается, когда можно играть, даже если рекламы не было. */
  pause(h: Hush): Promise<void>;
  /** Ролик за награду. true — досмотрен до конца. */
  reward(h: Hush): Promise<boolean>;
  /** Радостный момент: рекорд, победа. */
  cheer?(): void;
  /** Портал просит тишины: сказать сейчас и сообщать о переменах. */
  quiet?(f: (on: boolean) => void): void;
}

// --- Poki: https://sdk.poki.com
interface PokiSDK { init(): Promise<void>; gameLoadingFinished(): void; gameplayStart(): void; gameplayStop(): void; commercialBreak(before?: () => void): Promise<void>; rewardedBreak(before?: () => void): Promise<boolean> }
const poki = (): Driver => {
  const k = (window as unknown as { PokiSDK?: PokiSDK }).PokiSDK;
  return {
    init: async () => k?.init(),
    loaded: () => k?.gameLoadingFinished(),
    play: () => k?.gameplayStart(),
    stop: () => k?.gameplayStop(),
    pause: async (h) => void (await k?.commercialBreak(h.off)),
    reward: async (h) => !!(await k?.rewardedBreak(h.off)),
  };
};

// --- CrazyGames: https://docs.crazygames.com
interface CrazySDK {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled' | 'uninitialized';
  game: { gameplayStart(): void; gameplayStop(): void; loadingStart(): void; loadingStop(): void; happytime(): void; settings?: { muteAudio?: boolean }; addSettingsChangeListener?(f: (s: { muteAudio?: boolean }) => void): void };
  ad: { requestAd(kind: 'midgame' | 'rewarded', f: { adStarted(): void; adFinished(): void; adError(e: unknown): void }): void };
}
const crazy = (): Driver => {
  const k = (window as unknown as { CrazyGames?: { SDK: CrazySDK } }).CrazyGames?.SDK, live = () => !!k && (k.environment === 'crazygames' || k.environment === 'local');
  const ad = (kind: 'midgame' | 'rewarded', h: Hush) => new Promise<boolean>((done) => {
    if (!live()) return done(false);
    k!.ad.requestAd(kind, { adStarted: h.off, adFinished: () => done(true), adError: () => done(false) });
  });
  return {
    init: async () => (await k?.init(), live() && k!.game.loadingStart()),
    loaded: () => live() && k!.game.loadingStop(),
    play: () => live() && k!.game.gameplayStart(),
    stop: () => live() && k!.game.gameplayStop(),
    pause: async (h) => void (await ad('midgame', h)),
    reward: (h) => ad('rewarded', h),
    cheer: () => live() && k!.game.happytime(),
    quiet: (f) => {
      if (!live()) return;
      f(!!k!.game.settings?.muteAudio);
      k!.game.addSettingsChangeListener?.((s) => f(!!s.muteAudio));
    },
  };
};

const safe = <T>(f: () => T) => {
  try {
    return f();
  } catch {
    // Сбой портала игру не останавливает.
  }
};

/** Ждём портал недолго: с блокировщиком рекламы он может не ответить совсем. */
const PATIENCE = 4000;
export async function openPortal() {
  const d = PORTAL === 'poki' ? poki() : PORTAL === 'crazy' ? crazy() : null;
  let on = false, busy = false;
  if (d) {
    await Promise.race([Promise.resolve(safe(() => d.init())).catch(() => {}), new Promise((r) => setTimeout(r, PATIENCE))]);
    // Страница портала не должна прокручиваться от стрелок, пробела и колеса.
    addEventListener('keydown', (e) => ['ArrowUp', 'ArrowDown', 'Space'].includes(e.code) && !(e.target as HTMLElement).closest?.('button, input, select, a') && e.preventDefault());
    addEventListener('wheel', (e) => !(e.target as HTMLElement).closest?.('[data-scroll]') && e.preventDefault(), { passive: false });
  }
  const ad = async <T>(none: T, h: Hush, f: (d: Driver, h: Hush) => Promise<T>): Promise<T> => {
    if (!d || busy) return none;
    busy = true;
    let hushed = false;
    try {
      return await f(d, { off: () => ((hushed = true), h.off()), on: h.on });
    } catch {
      return none;
    } finally {
      busy = false;
      if (hushed) h.on();
    }
  };
  return {
    /** Есть ли реклама за награду: на своём сайте кнопку не показываем. */
    rewards: !!d,
    /** Сейчас идёт реклама: кнопки и клавиши игры не работают. */
    get busy() {
      return busy;
    },
    loaded: () => void safe(() => d?.loaded()),
    /** Заезд начался или кончился. Два одинаковых события подряд порталы не принимают. */
    playing(v: boolean) {
      if (v === on) return;
      on = v;
      safe(() => (v ? d?.play() : d?.stop()));
    },
    pause: (h: Hush) => ad(undefined, h, (q, g) => q.pause(g)),
    reward: (h: Hush) => ad(false, h, (q, g) => q.reward(g)),
    cheer: () => void safe(() => d?.cheer?.()),
    quiet: (f: (on: boolean) => void) => void safe(() => d?.quiet?.(f)),
  };
}
export type Portal = Awaited<ReturnType<typeof openPortal>>;
