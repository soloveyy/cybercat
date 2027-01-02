/**
 * Подписи стикеров. Порядок здесь — порядок в наборе. Картинки собирает scripts/stickers.mjs:
 * поменяли слово — запустите его ещё раз.
 */
export const STICKERS = {
  ride: { emoji: '🛵', en: 'On my way!', pl: 'Już jadę!', uk: 'Вже їду!' },
  wink: { emoji: '😉', en: 'Deal!', pl: 'Umowa stoi!', uk: 'Домовились!' },
  happy: { emoji: '🎉', en: 'Hooray!', pl: 'Hurra!', uk: 'Ура!' },
  thanks: { emoji: '🧡', en: 'Thank you!', pl: 'Dzięki!', uk: 'Дякую!' },
  smirk: { emoji: '🤔', en: 'Let me think', pl: 'Pomyślę', uk: 'Подумаю' },
  worried: { emoji: '🧐', en: 'Something’s off', pl: 'Coś tu nie gra', uk: 'Щось тут не так' },
  angry: { emoji: '😠', en: 'Not funny', pl: 'Nieśmieszne', uk: 'Не смішно' },
  no: { emoji: '🙅', en: 'No.', pl: 'Nie.', uk: 'Ні.' },
  what: { emoji: '😱', en: 'What?!', pl: 'Co?!', uk: 'Що?!' },
  pack: { emoji: '📦', en: 'Parcel’s here', pl: 'Jest paczka!', uk: 'Є посилка!' },
  fast: { emoji: '⏱️', en: 'In 5 minutes', pl: 'Za 5 minut', uk: 'За 5 хвилин' },
  jump: { emoji: '🤘', en: 'Woohoo!', pl: 'Juhu!', uk: 'Юху!' },
  oops: { emoji: '🙈', en: 'Oops', pl: 'Ups', uk: 'Ой' },
  bye: { emoji: '👋', en: 'Bye!', pl: 'Na razie!', uk: 'Бувай!' },
  coins: { emoji: '🪙', en: 'Pay day', pl: 'Wypłata!', uk: 'Зарплата!' },
  strays: { emoji: '🐈', en: 'Meow?', pl: 'Miau?', uk: 'Няв?' },
  spy: { emoji: '👀', en: 'I see you', pl: 'Widzę cię', uk: 'Я все бачу' },
  night: { emoji: '😴', en: 'Good night', pl: 'Dobranoc', uk: 'На добраніч' },
  okay: { emoji: '👌', en: 'Okay!', pl: 'Okej!', uk: 'Окей!' },
  shake: { emoji: '🤝', en: 'Agreed!', pl: 'Zgoda!', uk: 'Згода!' },
  laugh: { emoji: '😂', en: 'Hahaha!', pl: 'Hahaha!', uk: 'Ха-ха-ха!' },
  clown: { emoji: '🤡', en: 'What a circus!', pl: 'Ale cyrk!', uk: 'Ну й цирк!' },
  fire: { emoji: '🔥', en: 'That’s fire!', pl: 'Ogień!', uk: 'Вогонь!' },
  done: { emoji: '✅', en: 'Done!', pl: 'Gotowe!', uk: 'Готово!' },
} as const;
export type StickerId = keyof typeof STICKERS;
