import { HEX } from '../config';
import type { Dict } from '../i18n';

/** win — краску не купить: её дают за дело из T.wins. Названия — в T.items. */
export interface Paint { price: number; body: number; metal: number; trim: string; seam: string; win?: true }
export const PAINTS: Record<string, Paint> = {
  ember: { price: 0, body: 0x0c0d11, metal: 0.55, trim: HEX.ember, seam: HEX.ember },
  vistula: { price: 300, body: 0x0b1f4d, metal: 0.6, trim: '#00b4ff', seam: HEX.cyan },
  sakura: { price: 450, body: 0xe6dfe8, metal: 0.2, trim: '#ff3fa4', seam: '#ff4fd8' },
  toxic: { price: 450, body: 0x11180d, metal: 0.5, trim: '#8dff1f', seam: '#8dff1f' },
  wawel: { price: 700, body: 0x5a3206, metal: 1, trim: '#ffc247', seam: HEX.amber },
  mirror: { price: 900, body: 0xcfd6e0, metal: 1, trim: '#e0142c', seam: '#ff2d3f' },
  dawn: { price: 0, body: 0xf2e6d8, metal: 0.55, trim: '#ff7a2a', seam: '#ff5fb4', win: true },
  cabaret: { price: 0, body: 0x3f0716, metal: 0.75, trim: '#ffb13a', seam: '#ff4a6e', win: true },
  aurora: { price: 0, body: 0x0a3338, metal: 0.95, trim: '#8a5cff', seam: '#2dffd0', win: true },
  foundry: { price: 0, body: 0x33291f, metal: 1, trim: '#ff5a12', seam: '#ffb020', win: true },
  bugler: { price: 0, body: 0xf2ead4, metal: 0.3, trim: '#c8102e', seam: '#ffd34d', win: true },
} satisfies Record<Exclude<keyof Dict['items'], `${string}:${string}`>, Paint>;

/** Чужие раскраски: в гараже их нет. */
export const LIVERY: Record<string, Paint> = {
  krakorp: { price: 0, body: 0x08080a, metal: 0.85, trim: '#7d0d1a', seam: '#ff1f38' },
};
