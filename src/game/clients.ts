import { ON_ROAD } from '../core/voice';
import { type Dict, T } from '../i18n';
import type { Game } from './ctx';
import { type Hero, type Offer, clientOf } from './orders';

type Client = keyof Dict['says']['clients'];
export type Moment = keyof Dict['says']['clients'][Client];
/** Что клиент может сказать после того, как посылка уже едет. */
const AHEAD: Moment[] = ['late', 'fast', 'glad', 'mad', 'mess', 'calm', 'sulk'];
/** Это говорится вживую у двери, остальное — по телефону. */
export const FACE: readonly Moment[] = ['fast', 'glad', 'mad', 'mess', 'calm', 'sulk'];
/** DJ Midnight как клиент звонит с телефона, а не из приёмника: это другая запись. */
export const voiceOf = (c: Client | Hero) => (c === 'dj' ? 'midnight' : c);

/** Клиенты говорят сами, и совет про груз спрятан в их словах. Подпись внизу остаётся: звук есть не у всех. */
export class Clients {
  private kept: [string, string[]][] = [];
  constructor(private g: Game) {}

  /** У сюжетных клиентов свои звонки и разговоры. */
  private line(o: Offer, m: Moment) {
    return o.story === undefined ? T.says.clients[o.client as Client][m] : '';
  }
  say(o: Offer, m: Moment) {
    const text = this.line(o, m);
    if (!text) return;
    this.g.hud.hint(T.quote(clientOf(o), text));
    this.g.sound.voice.say(voiceOf(o.client), text, 1.5, FACE.includes(m) ? 1.5 : ON_ROAD);
  }
  /** Загрузить то, что скоро скажут, и отпустить прежнее: в памяти фраза занимает полмегабайта. */
  private keep(list: [string, string[]][]) {
    const { voice } = this.g.sound;
    for (const [who, texts] of this.kept) voice.forget(who, texts);
    this.kept = list;
    for (const [who, texts] of list) voice.prepare(who, texts);
  }
  /** Появились новые предложения: любой из трёх клиентов может заговорить. */
  expect(offers: Offer[]) {
    this.keep(offers.filter((o) => o.story === undefined).map((o) => [voiceOf(o.client), [this.line(o, o.cargo)]]));
  }
  pickup(o: Offer) {
    this.say(o, o.cargo);
    this.keep(o.story === undefined ? [[voiceOf(o.client), AHEAD.map((m) => this.line(o, m))]] : []);
  }
}
