import { HEX } from '../config';

/** win — краску не купить: её дают за это дело. */
export interface Paint { name: string; price: number; body: number; metal: number; trim: string; seam: string; win?: string }
export const PAINTS: Record<string, Paint> = {
  ember: { name: 'Ember', price: 0, body: 0x0c0d11, metal: 0.55, trim: HEX.ember, seam: HEX.ember },
  vistula: { name: 'Vistula', price: 300, body: 0x0b1f4d, metal: 0.6, trim: '#00b4ff', seam: HEX.cyan },
  sakura: { name: 'Sakura', price: 450, body: 0xe6dfe8, metal: 0.2, trim: '#ff3fa4', seam: '#ff4fd8' },
  toxic: { name: 'Toxic', price: 450, body: 0x11180d, metal: 0.5, trim: '#8dff1f', seam: '#8dff1f' },
  wawel: { name: 'Wawel', price: 700, body: 0x5a3206, metal: 1, trim: '#ffc247', seam: HEX.amber },
  mirror: { name: 'Mirror', price: 900, body: 0xcfd6e0, metal: 1, trim: '#e0142c', seam: '#ff2d3f' },
  dawn: { name: 'Dawn', price: 0, body: 0xf2e6d8, metal: 0.55, trim: '#ff7a2a', seam: '#ff5fb4', win: 'Beat the OVERSEER' },
  cabaret: { name: 'Cabaret', price: 0, body: 0x3f0716, metal: 0.75, trim: '#ffb13a', seam: '#ff4a6e', win: 'Gold in the Kazimierz drift night' },
  aurora: { name: 'Aurora', price: 0, body: 0x0a3338, metal: 0.95, trim: '#8a5cff', seam: '#2dffd0', win: 'Gold in the Podgórze mound jump' },
  foundry: { name: 'Foundry', price: 0, body: 0x33291f, metal: 1, trim: '#ff5a12', seam: '#ffb020', win: 'Gold in the Nowa Huta works sprint' },
  bugler: { name: 'Bugler', price: 0, body: 0xf2ead4, metal: 0.3, trim: '#c8102e', seam: '#ffd34d', win: 'Gold in the Old Town traffic run' },
};

/** Чужие раскраски: в гараже их нет. */
export const LIVERY: Record<string, Paint> = {
  krakorp: { name: 'KRAKORP', price: 0, body: 0x08080a, metal: 0.85, trim: '#7d0d1a', seam: '#ff1f38' },
};
