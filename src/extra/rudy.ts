import './rudy.css';
import { speech } from './lang';

/** Страница самого Руди: на неё ведут ссылки из профилей, поэтому она лёгкая, без трёхмерного города. */
const W = speech({
  en: {
    title: 'Rudy the Cybercat, courier of Neo-Kraków', language: 'Language', face: 'Rudy on his scooter in a neon street',
    lead: 'A cyber cat from Neo-Kraków. He delivers parcels by scooter, dodges corporate drones and purrs until an angry client smiles.',
    quote: '“I deliver more than just packages.”',
    height: 'Height', tall: '120 cm', weight: 'Weight', mass: '28 kg', born: 'Birthday', unknown: 'Unknown, so any day will do', good: 'Good at', skills: 'Seeing in the dark, hacking drones, purring',
    index: 'Deliver across the night city before the clock runs out.',
    polski: 'The client gives directions in Polish, you ride. Seven lessons.',
    tailsName: 'Twelve Tails', tails: 'An attic for stray cats. They run errands while you’re away.',
    radio: 'Endless synthwave and a ride through the night.',
    stickersName: 'Stickers', stickers: 'Twenty-four of them, for Telegram and WhatsApp.',
  },
  pl: {
    title: 'Rudy the Cybercat, kurier Neo-Krakowa', language: 'Język', face: 'Rudy na skuterze na neonowej ulicy',
    lead: 'Cyberkot z Neo-Krakowa. Rozwozi paczki skuterem, ucieka korporacyjnym dronom i mruczy, aż zły klient się uśmiechnie.',
    quote: '„Dostarczam coś więcej niż paczki”',
    height: 'Wzrost', tall: '120 cm', weight: 'Waga', mass: '28 kg', born: 'Urodziny', unknown: 'Nieznane, więc każdy dzień pasuje', good: 'Umie', skills: 'Widzieć w ciemności, hakować drony, mruczeć',
    index: 'Rozwoź zamówienia po nocnym mieście, zanim skończy się czas.',
    polski: 'Klient podaje drogę po polsku, a ty jedziesz. Siedem lekcji.',
    tailsName: 'Dwanaście ogonów', tails: 'Strych dla bezdomnych kotów. Pracują, kiedy ciebie nie ma.',
    radio: 'Synthwave bez końca i jazda przez noc.',
    stickersName: 'Naklejki', stickers: 'Dwadzieścia cztery sztuki, na Telegram i WhatsApp.',
  },
  uk: {
    title: 'Rudy the Cybercat, кур’єр Нео-Кракова', language: 'Мова', face: 'Rudy на скутері на неоновій вулиці',
    lead: 'Кіберкіт із Нео-Кракова. Розвозить посилки на скутері, тікає від корпоративних дронів і муркоче, доки сердитий клієнт не всміхнеться.',
    quote: '«Я привожу більше, ніж просто посилки»',
    height: 'Зріст', tall: '120 см', weight: 'Вага', mass: '28 кг', born: 'День народження', unknown: 'Невідомий, тож підійде будь-який', good: 'Уміє', skills: 'Бачити в темряві, зламувати дрони, муркотіти',
    index: 'Розвозь замовлення нічним містом, доки не скінчився час.',
    polski: 'Клієнт пояснює дорогу польською, а ти їдеш. Сім уроків.',
    tailsName: 'Дванадцять хвостів', tails: 'Горище для безпритульних котів. Вони працюють, поки тебе немає.',
    radio: 'Безкінечний синтвейв і нічна поїздка.',
    stickersName: 'Стікери', stickers: 'Двадцять чотири штуки, для Telegram і WhatsApp.',
  },
});
function draw() {
  const t = W.t, list = [['index', 'CYBERCAT', t.index], ['polski', 'Skręć w lewo!', t.polski], ['tails', t.tailsName, t.tails], ['radio', 'Radio Midnight', t.radio], ['stickers', t.stickersName, t.stickers]];
  document.getElementById('play')!.replaceChildren(...list.map(([page, name, text]) => {
    const a = document.createElement('a'), img = new Image(800, 420), b = document.createElement('b'), p = document.createElement('span');
    a.href = `./${page}.html`;
    img.src = `./rudy/${page}.webp`;
    img.alt = '';
    img.loading = 'lazy';
    b.textContent = name;
    p.textContent = text;
    a.append(img, b, p);
    return a;
  }));
}
W.onChange(draw);
draw();
