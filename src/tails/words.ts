import type { Like } from '../extra/lang';
import { COIN, type Lang } from '../i18n';
import type { FindId, ThingId, Trait, TripId } from './data';

const en = {
  title: 'Twelve Tails. Rudy’s attic',
  head: 'Twelve Tails',
  language: 'Language', sound: 'Sound', close: 'Close',
  coins: 'Catcoins', shop: 'Furnish', wall: 'Finds', feed: 'Fill the bowls', full: 'Bowls are full',
  hello: 'Stray cats live here. Tap one and send it on a delivery.',
  cats: (n: number) => `Tails: ${n} of 12`,
  more: (n: number) => `Next cat after ${n} more ${n === 1 ? 'thing' : 'things'}`,
  family: 'The whole family is home',
  knock: 'Someone’s scratching at the door!', open: 'Open the door', joined: (name: string) => `${name} moves in!`, fromGame: (names: string) => `From the big game: ${names}`,
  fed: (coins: string) => `Everyone’s fed! The next trip pays double. +${coins}`,
  hungry: 'Fed: the next trip pays double',
  back: (name: string, coins: string) => `${name} is back: +${coins}`, found: (what: string) => `Found: ${what}`, spare: (what: string) => `Another one: ${what}. Sold!`,
  away: (left: string) => `Out on a delivery, back in ${left}`, send: 'Send on a delivery', pet: 'Pet', buy: 'Buy', here: 'It’s here', poor: (coins: string) => `${coins} short`,
  absent: 'While you were away', great: 'Good cats!', unknown: 'Not found yet',
  time: { h: 'h', m: 'min', s: 's' },
  trait: { quick: 'Fast paws: a quarter less time', lucky: 'Good nose: finds more', charming: 'Charming: earns more' } as Record<Trait, string>,
  trips: { corner: 'Round the corner', town: 'Across the Old Town', huta: 'To Nowa Huta and back', night: 'The night shift' } as Record<TripId, string>,
  names: { paczek: 'Pączek', kluska: 'Kluska', zurek: 'Żurek', pixel: 'Pixel', ogorek: 'Ogórek', kefir: 'Kefir', sezam: 'Sezam', szprotka: 'Szprotka', mruczek: 'Mruczek', bigos: 'Bigos', neon: 'Neon', krolowa: 'Królowa' },
  things: { rug: 'Round rug', box: 'A box. The best one', ficus: 'Ficus', donut: 'Donut pouf', lamp: 'Floor lamp', pot: 'Pot of pierogi', chair: 'Armchair', tree: 'Cat tree', tv: 'Grandma’s TV', garland: 'String of lights', aquarium: 'Aquarium (look, don’t touch)', fridge: 'Someone’s fridge', case: 'Suitcases', washer: 'Warm washing machine', piano: 'Piano', duck: 'A very big duck', cake: 'Cake for the whole family', scooter: 'Parking for a friend' } as Record<ThingId, string>,
  finds: {
    button: ['Brass button', 'Fits no coat in Neo-Kraków.'], key: ['Key', 'Nobody knows to which door.'], ticket: ['Tram ticket from 1998', 'Żurek says it’s still valid.'], glove: ['One glove', 'The other is on its way.'],
    bagel: ['Obwarzanek', 'Hardly chewed at all.'], tooth: ['Dragon’s tooth', 'The dragon says it isn’t his.'], umbrella: ['Umbrella', 'Only opens indoors.'], bulb: ['Light bulb', 'Glows when someone purrs.'],
    trumpet: ['Trumpet', 'Always stops mid-tune.'], spring: ['Spring', 'From a very serious machine.'], fish: ['Fish skeleton', 'A family heirloom.'], star: ['Fallen star', 'Or a piece of a neon sign.'],
    sock: ['Striped sock', 'For the fourth paw.'], tape: ['Cassette', 'DJ Midnight’s very first mix.'], map: ['Half a map', 'The treasure is on the other half.'], crown: ['Small crown', 'Królowa says it’s hers.'],
  } as Record<FindId, [string, string]>,
};
const pl: Like<typeof en> = {
  title: 'Dwanaście ogonów. Strych Rudego',
  head: 'Dwanaście ogonów',
  language: 'Język', sound: 'Dźwięk', close: 'Zamknij',
  coins: 'Kotomonety', shop: 'Urządzaj', wall: 'Znaleziska', feed: 'Napełnij miski', full: 'Miski są pełne',
  hello: 'Tu mieszkają bezdomne koty. Dotknij kota i wyślij go z paczką.',
  cats: (n) => `Ogony: ${n} z 12`,
  more: (n) => `Do następnego kota brakuje rzeczy: ${n}`,
  family: 'Cała rodzina w domu',
  knock: 'Ktoś drapie w drzwi!', open: 'Otwórz drzwi', joined: (name) => `Nowy lokator: ${name}!`, fromGame: (names) => `Z dużej gry: ${names}`,
  fed: (coins) => `Wszyscy najedzeni! Następny kurs płatny podwójnie. +${coins}`,
  hungry: 'Kot najedzony: następny kurs płatny podwójnie',
  back: (name, coins) => `${name} już w domu: +${coins}`, found: (what) => `Znalezisko: ${what}`, spare: (what) => `Jeszcze jedno: ${what}. Sprzedane!`,
  away: (left) => `W trasie, powrót za ${left}`, send: 'Wyślij z paczką', pet: 'Pogłaszcz', buy: 'Kup', here: 'Już stoi', poor: (coins) => `Brakuje ${coins}`,
  absent: 'Kiedy cię nie było', great: 'Dobre koty!', unknown: 'Jeszcze nieznalezione',
  time: { h: 'godz.', m: 'min', s: 's' },
  trait: { quick: 'Szybkie łapy: trasa krótsza o jedną czwartą', lucky: 'Dobry nos: częściej coś znajduje', charming: 'Urok: zarabia więcej' },
  trips: { corner: 'Za róg', town: 'Przez Stare Miasto', huta: 'Do Nowej Huty i z powrotem', night: 'Nocna zmiana' },
  names: { paczek: 'Pączek', kluska: 'Kluska', zurek: 'Żurek', pixel: 'Pixel', ogorek: 'Ogórek', kefir: 'Kefir', sezam: 'Sezam', szprotka: 'Szprotka', mruczek: 'Mruczek', bigos: 'Bigos', neon: 'Neon', krolowa: 'Królowa' },
  things: { rug: 'Okrągły dywan', box: 'Karton. Ten najlepszy', ficus: 'Fikus', donut: 'Pufa pączek', lamp: 'Lampa stojąca', pot: 'Garnek pierogów', chair: 'Fotel', tree: 'Drapak', tv: 'Telewizor babci', garland: 'Lampki', aquarium: 'Akwarium (tylko patrzymy)', fridge: 'Czyjaś lodówka', case: 'Walizki', washer: 'Ciepła pralka', piano: 'Pianino', duck: 'Bardzo duża kaczka', cake: 'Tort dla całej rodziny', scooter: 'Parking dla przyjaciela' },
  finds: {
    button: ['Mosiężny guzik', 'Nie pasuje do żadnego płaszcza w Neo-Krakowie.'], key: ['Klucz', 'Nikt nie wie, do których drzwi.'], ticket: ['Bilet tramwajowy z 1998', 'Żurek twierdzi, że nadal ważny.'], glove: ['Jedna rękawiczka', 'Druga jest w drodze.'],
    bagel: ['Obwarzanek', 'Prawie nienadgryziony.'], tooth: ['Smoczy ząb', 'Smok mówi, że to nie jego.'], umbrella: ['Parasol', 'Otwiera się tylko w domu.'], bulb: ['Żarówka', 'Świeci, gdy ktoś mruczy.'],
    trumpet: ['Trąbka', 'Zawsze urywa w pół melodii.'], spring: ['Sprężyna', 'Z bardzo poważnej maszyny.'], fish: ['Rybi szkielet', 'Pamiątka rodzinna.'], star: ['Spadająca gwiazda', 'Albo kawałek neonu.'],
    sock: ['Skarpetka w paski', 'Na czwartą łapę.'], tape: ['Kaseta', 'Pierwsza składanka DJ Midnight.'], map: ['Pół mapy', 'Skarb jest na drugiej połowie.'], crown: ['Mała korona', 'Królowa mówi, że to jej.'],
  },
};
const uk: Like<typeof en> = {
  title: 'Дванадцять хвостів. Горище Rudy',
  head: 'Дванадцять хвостів',
  language: 'Мова', sound: 'Звук', close: 'Закрити',
  coins: 'Котокоїни', shop: 'Облаштувати', wall: 'Знахідки', feed: 'Наповнити миски', full: 'Миски повні',
  hello: 'Тут живуть бездомні коти. Торкнись кота й відправ його з посилкою.',
  cats: (n) => `Хвостів: ${n} з 12`,
  more: (n) => `До наступного кота бракує речей: ${n}`,
  family: 'Уся родина вдома',
  knock: 'Хтось шкребеться у двері!', open: 'Відчинити двері', joined: (name) => `Новий мешканець: ${name}!`, fromGame: (names) => `З великої гри: ${names}`,
  fed: (coins) => `Усі ситі! Наступна поїздка оплачується вдвічі. +${coins}`,
  hungry: 'Кіт ситий: наступна поїздка оплачується вдвічі',
  back: (name, coins) => `${name} уже вдома: +${coins}`, found: (what) => `Знахідка: ${what}`, spare: (what) => `Ще одна: ${what}. Продано!`,
  away: (left) => `У дорозі, повернеться за ${left}`, send: 'Відправити з посилкою', pet: 'Погладити', buy: 'Купити', here: 'Уже стоїть', poor: (coins) => `Бракує ${coins}`,
  absent: 'Поки тебе не було', great: 'Молодці, коти!', unknown: 'Ще не знайдено',
  time: { h: 'год', m: 'хв', s: 'с' },
  trait: { quick: 'Швидкі лапи: дорога на чверть коротша', lucky: 'Добрий нюх: частіше щось знаходить', charming: 'Чарівність: заробляє більше' },
  trips: { corner: 'За ріг', town: 'Через Старе місто', huta: 'До Нової Гути й назад', night: 'Нічна зміна' },
  names: { paczek: 'Пончик', kluska: 'Галушка', zurek: 'Журек', pixel: 'Піксель', ogorek: 'Огірок', kefir: 'Кефір', sezam: 'Сезам', szprotka: 'Шпротка', mruczek: 'Мурчик', bigos: 'Бігос', neon: 'Неон', krolowa: 'Королева' },
  things: { rug: 'Круглий килим', box: 'Коробка. Найкраща', ficus: 'Фікус', donut: 'Пуф-пончик', lamp: 'Торшер', pot: 'Каструля вареників', chair: 'Крісло', tree: 'Котяче дерево', tv: 'Бабусин телевізор', garland: 'Гірлянда', aquarium: 'Акваріум (тільки дивимось)', fridge: 'Чийсь холодильник', case: 'Валізи', washer: 'Тепла пральна машина', piano: 'Піаніно', duck: 'Дуже велика качка', cake: 'Торт на всю родину', scooter: 'Паркомісце для друга' },
  finds: {
    button: ['Латунний ґудзик', 'Не пасує до жодного пальта в Нео-Кракові.'], key: ['Ключ', 'Ніхто не знає, від яких дверей.'], ticket: ['Трамвайний квиток 1998 року', 'Журек каже, що досі дійсний.'], glove: ['Одна рукавичка', 'Друга вже в дорозі.'],
    bagel: ['Обважанек', 'Майже не надкушений.'], tooth: ['Зуб дракона', 'Дракон каже, що не його.'], umbrella: ['Парасолька', 'Відкривається тільки вдома.'], bulb: ['Лампочка', 'Світиться, коли хтось муркоче.'],
    trumpet: ['Труба', 'Завжди замовкає на півмелодії.'], spring: ['Пружина', 'З дуже серйозної машини.'], fish: ['Риб’ячий скелет', 'Родинна реліквія.'], star: ['Зірка, що впала', 'Або шматок неону.'],
    sock: ['Смугаста шкарпетка', 'На четверту лапу.'], tape: ['Касета', 'Найперший мікс DJ Midnight.'], map: ['Пів мапи', 'Скарб на другій половині.'], crown: ['Маленька корона', 'Королева каже, що це її.'],
  },
};
export const WORDS = { en, pl, uk };
/** Сумма в котокоинах на языке страницы. */
const LOCALE: Record<Lang, string> = { en: 'en-US', pl: 'pl-PL', uk: 'uk-UA' };
export const money = (n: number, lang: Lang) => `${n.toLocaleString(LOCALE[lang])}\u00a0${COIN}`;
