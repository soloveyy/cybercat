import type { Like } from '../extra/lang';

const en = {
  title: 'Radio Midnight with Rudy the Cybercat',
  lead: 'Night, neon and music without end. Rudy rides, DJ Midnight says a word now and then.',
  on: 'Turn it on', language: 'Language', sound: 'Sound', stations: 'Stations',
  skip: 'Next song', view: 'Camera', host: 'DJ', full: 'Full screen', clean: 'Hide buttons', back: 'Touch the screen to bring the buttons back',
  songs: [
    'Wet Asphalt', 'Last Tram to Huta', 'Neon over Planty', 'Seven Minutes to Midnight', 'Cat on the Roof', 'Window on the 47th Floor', 'Warm Engine', 'Nobody on Grodzka',
    'Bridge Lights', 'The Dragon Is Asleep', 'One Parcel Left', 'Steam over the Vistula', 'Purr in Minor', 'Orange Reflections', 'Pigeons Don’t Sleep', 'Fog in Kazimierz',
    'Green Light All the Way', 'Umbrella, Neon Pink', 'Quiet Sky', 'Paws on the Handlebars', 'The Bugler’s Night Off', 'Soup Is Getting Cold', 'Signal from the Mound', 'Home before Dawn',
  ],
};
const pl: Like<typeof en> = {
  title: 'Radio Midnight, na trasie z Rudym',
  lead: 'Noc, neony i muzyka bez końca. Rudy jedzie, a DJ Midnight czasem coś powie.',
  on: 'Włącz', language: 'Język', sound: 'Dźwięk', stations: 'Stacje',
  skip: 'Następny utwór', view: 'Kamera', host: 'DJ', full: 'Pełny ekran', clean: 'Ukryj przyciski', back: 'Dotknij ekranu, żeby przyciski wróciły',
  songs: [
    'Mokry asfalt', 'Ostatni tramwaj do Huty', 'Neon nad Plantami', 'Siedem minut do północy', 'Kot na dachu', 'Okno na 47. piętrze', 'Ciepły silnik', 'Pusta Grodzka',
    'Światła na moście', 'Smok już śpi', 'Została jedna paczka', 'Para nad Wisłą', 'Mruczenie w moll', 'Pomarańczowe odbicia', 'Gołębie nie śpią', 'Mgła na Kazimierzu',
    'Zielona fala', 'Parasol, neonowy róż', 'Ciche niebo', 'Łapy na kierownicy', 'Wolna noc trębacza', 'Zupa stygnie', 'Sygnał z kopca', 'Do domu przed świtem',
  ],
};
const uk: Like<typeof en> = {
  title: 'Radio Midnight, нічна поїздка з Rudy',
  lead: 'Ніч, неон і музика без кінця. Rudy їде, а DJ Midnight часом щось скаже.',
  on: 'Увімкнути', language: 'Мова', sound: 'Звук', stations: 'Станції',
  skip: 'Наступна пісня', view: 'Камера', host: 'Діджей', full: 'На весь екран', clean: 'Сховати кнопки', back: 'Торкнись екрана, щоб повернути кнопки',
  songs: [
    'Мокрий асфальт', 'Останній трамвай до Гути', 'Неон над Плантами', 'Сім хвилин до півночі', 'Кіт на даху', 'Вікно на 47-му поверсі', 'Теплий мотор', 'Порожня Ґродзька',
    'Вогні на мосту', 'Дракон уже спить', 'Лишилася одна посилка', 'Пара над Віслою', 'Муркотіння в мінорі', 'Помаранчеві відблиски', 'Голуби не сплять', 'Туман на Казімежі',
    'Зелена хвиля', 'Парасоля, неоново-рожева', 'Тихе небо', 'Лапи на кермі', 'Вільна ніч сурмача', 'Суп холоне', 'Сигнал із кургану', 'Додому до світанку',
  ],
};
export const WORDS = { en, pl, uk };
