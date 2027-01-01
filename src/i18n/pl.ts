import type { Dict } from './en';
import { dj, ending, story } from './pl-story';

/** 1 trik, 2 triki, 5 trików, 22 triki, 12 trików. */
const form = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const some = (n: number, one: string, few: string, many: string) => `${n} ${form(n, one, few, many)}`;
const MEDAL = ['bez medalu', 'brąz', 'srebro', 'złoto'];
const TRIAL_CLOCK = 'Zegar zmiany stoi';

export const pl: Dict = {
  title: 'CYBERCAT: prosto do drzwi, bez pośredników',
  failed: (why) => `Gra nie ruszyła: ${why}. Potrzebna jest przeglądarka z WebGL 2.`,

  page: {
    clock: 'Zmiana', earned: 'Zarobek', kmh: 'km/h', boost: 'Turbo', vision: 'Noktowizor', pause: 'Pauza',
    padGas: 'Gaz', padLeft: 'Skręć w lewo', padRight: 'Skręć w prawo', padBoost: 'Turbo', padDrift: 'Drift', padBrake: 'Hamuj', padBack: 'Cofaj', padNight: 'Noc', padHack: 'Hakuj',
    turn: 'Obróć telefon bokiem', turnWhy: 'Kot potrzebuje całej drogi.', turnTall: 'Graj w pionie',
    lead: 'Neo-Kraków po zmroku. Korporacje biorą za dostawę potrójnie. Kot przywozi prosto pod drzwi.',
    start: 'Zacznij zmianę', daily: 'Trasa dnia', garage: 'Garaż', ghost: 'Wyścig z duchem', learn: 'Lekcja jazdy', settings: 'Ustawienia', share: 'Udostępnij',
    space: 'Spacja', keyRide: 'jazda', keyBoost: 'turbo', keyDrift: 'drift, triki w locie', keyHack: 'hakowanie dronów', keyNight: 'noktowizor', keyPurr: 'mruczenie', keyRace: 'wyścigi, próby',
    keyPhoto: 'tryb foto', keyBack: 'widok w tył', keyRadio: 'stacja radiowa', keySound: 'dźwięk', keyPause: 'pauza',
    dailyLead: 'Te same zlecenia, ta sama pogoda i taki sam seryjny PCAT dla wszystkich. Jedź, ile razy chcesz, liczy się najlepszy przejazd.', dailyGo: 'Jedź', dailyName: 'Twoje imię w tabeli', back: 'Wróć',
    bank: 'Kotocoiny:', coins: 'kotocoiny', tabUp: 'Ulepszenia', tabLook: 'Wygląd', tabCats: 'Koty', paint: 'Lakier', kit: 'Owiewki', rims: 'Felgi', light: 'Światło felg i podwozia', stickers: 'Naklejki na kufer',
    paused: 'Pauza', resume: 'Jedź dalej', photo: 'Tryb foto',
    lang: 'Język', pad: 'Sterowanie', gfx: 'Grafika', sound: 'Dźwięk', radio: 'Radio', talk: 'Głosy ulicy', talkWhat: 'co krzyczą ludzie',
    adult: 'Masz skończone 18 lat?', adultText: '„Bez cenzury” to prawdziwe, mocne polskie przekleństwa. Nie dla dzieci. Możesz to wyłączyć w każdej chwili.', adultNo: 'Zostaw łagodne', adultYes: 'Mam 18 lat',
    highlights: 'Najlepsze momenty', keepRiding: 'Jedź dalej', filmNext: 'Dalej', filmPhoto: 'Foto',
    filter: 'Filtr', mood: 'Mina', zoom: 'Zoom', tilt: 'Przechył', speed: 'Prędkość', photoSave: 'Zapisz zdjęcie',
    photoMouse: 'Przeciągnij, by obrócić. Prawy przycisk przesuwa, kółko przybliża.', photoHide: 'ukryj panel', photoFinger: 'Przeciągnij, by obrócić. Dwa palce przybliżają',
    shot: 'Twoje zdjęcie kota', shotHold: 'Przytrzymaj zdjęcie, żeby je zapisać', close: 'Zamknij',
  },

  unit: { m: (v) => `${v}\u00a0m`, s: (v) => `${v}\u00a0s`, kmh: (v) => `${v}\u00a0km/h`, coins: (n, v) => `${v}\u00a0${form(n, 'kotocoin', 'kotocoiny', 'kotocoinów')}` },
  of: (a, b) => `${a} z ${b}`,
  quote: (who, text) => `${who}: „${text}”`,
  newBest: 'nowy rekord',

  set: {
    gfx: { auto: 'Auto', high: 'Wysoka', light: 'Lekka' }, now: { high: 'teraz wysoka', light: 'teraz lekka' }, sound: { on: 'Włączony', off: 'Wyłączony' }, pad: { buttons: 'Przyciski', stick: 'Joystick' },
    radio: { auto: 'Auto', off: 'Wyłączone' }, station: (name) => `Radio: ${name}`, talk: { mild: 'Łagodne', raw: 'Bez cenzury 18+' },
  },

  hud: {
    to: 'Odbiorca', late: 'Spóźnienie! Klient się wścieka', nearest: 'Najbliższe zlecenie', inside: (item) => `W środku: ${item}`, take: (item) => `Paczka: ${item}`, intact: (n) => `stan ${n}%`,
    noRush: 'Bez pośpiechu', trip: (m) => `trasa ${m}`, noTips: (coins) => `${coins}, bez napiwku`, tips: (coins) => `${coins} + napiwek`, client: 'Klient', clientRoof: 'Klient na dachu',
    streak: (n, k) => `Seria ${n} · ×${k}`, ghost: (coins) => `Duch ${coins}`, gate: (i, n) => `Bramka ${i} z ${n}`, lives: (n, max) => `Życia: ${n} z ${max}`,
  },

  cargo: {
    plain: { label: '', tip: '', items: ['plazmowe pierogi', 'obwarzanek z makiem', 'łapa dla cyberpsa', 'pendrive bez podpisu', 'skarpetka. Jedna', 'zapiekanka XXL', 'dron do samodzielnego złożenia', 'leki na nocną zmianę'] },
    soup: { label: 'Nie rozlej', tip: 'Wieziesz zupę: ostre zakręty, drifty i skoki ją rozlewają', items: ['ramen nalany po brzegi', 'żurek w otwartym garnku', 'cztery kawy bez pokrywek', 'barszcz, niebezpiecznie czerwony'] },
    glass: { label: 'Kruche', tip: 'Kruchy ładunek: każde uderzenie kosztuje trzy razy więcej', items: ['tort w kształcie Wawelu', 'kryształowy wazon po babci', 'skrzynka starych kineskopów', 'akwarium. Z lokatorem'] },
    bomb: { label: 'Tyka', tip: 'To tyka! Jedź szybciej niż 40 km/h, bo wybuchnie', items: ['podejrzanie ciepłe pudełko', 'pudełko, które buczy w odpowiedzi', 'budzik. Chyba'] },
    fuel: { label: 'Łatwopalne', tip: 'Lotne paliwo: opary dają darmowe turbo, ale po mocnym wypadku wszystko wybucha', items: ['skrzynka CAT FUEL', 'ogniwa plazmowe bez papierów', 'domowe paliwo rakietowe'] },
  },
  boom: 'Bum',
  lessonItem: 'ciepłe pierogi',
  shops: ['Pierogi 24/7', 'Ramen Kazimierz', 'Bar mleczny', 'Obwarzanek 3000', 'Kawa Sowa.exe', 'CAT FUEL Lab', 'Zapiekanki u Jana', 'Lombard pod Czipem', 'Apteka nocna', 'Sushi Wisła', 'Warsztat pod Łapą', 'Targ Nowa Huta'],
  depot: (n) => `Podniebny magazyn ${n}`,
  clients: {
    halina: 'Pani Halina, 47. piętro', hacker: 'Haker bez_imienia', smok: 'Profesor Smok', dj: 'DJ Midnight', barista: 'Barista-bot K-12', boris: 'Borys, kot z konkurencji', nowak: 'Inspektor Nowak',
    grandma: 'Babcia w egzoszkielecie', piwnica: 'Klub Piwnica', twins: 'Bliźniacy Kowalscy', captain: 'Kapitan tramwaju wodnego', basement: 'Ktoś z piwnicy',
  },

  zones: {
    old: { name: 'Stare Miasto', perk: 'Duży ruch: mijanki o włos ×2' }, huta: { name: 'Nowa Huta', perk: 'Kombinat: kursy tutaj płatne +25%' },
    kazimierz: { name: 'Kazimierz', perk: 'Wąskie uliczki: punkty za drift ×2' }, podgorze: { name: 'Podgórze', perk: 'Wzgórza i dachy: punkty za triki ×2' },
  },
  weather: {
    wet: { news: 'Mokre ulice', short: 'mokre ulice' }, storm: { news: 'Burza: jest ślisko', short: 'burza' }, clear: { news: 'Czyste niebo: ulice schną', short: 'czyste niebo' }, fog: { news: 'Mgła: drony gorzej widzą', short: 'mgła' },
  },
  hours: ['Noc', 'Zmierzch', 'Przed świtem'],
  tricks: { back: 'Salto w tył', front: 'Salto w przód', spin: 'Obrót' },

  ride: {
    ouch: 'Auć', thrown: 'Gleba!', parcel: (n) => `Stan paczki: ${n}%`, inOneJump: (n) => `${some(n, 'trik', 'triki', 'trików')} w jednym skoku`,
    landed: (n, name, coins) => `${n > 1 ? some(n, 'trik', 'triki', 'trików') : name}! +${coins}`, air: (s) => `W powietrzu ${s}`,
    drift: 'Drift', driftGood: 'Czysty ślizg', driftBest: 'Legenda driftu', near: 'O włos', nearRow: (n) => `${some(n, 'mijanka', 'mijanki', 'mijanek')} o włos z rzędu`,
    special: 'Przesyłka specjalna', wall: 'Poznaj ścianę', lives: 'Dziewięć żyć', jam: 'Wypadek w pobliżu, ulica zamknięta', jamCat: 'Zamknięte dla aut, nie dla kotów', go: 'Start',
  },
  order: {
    board: 'Paczka na pokładzie', follow: 'Teraz za różowymi strzałkami do klienta', half: 'Pół stawki, zero dzięki', purred: 'Mruczenie przyjęte', fast: 'Błyskawicznie', done: 'Dostarczone', justInTime: 'W ostatniej chwili', lateDone: 'Późno, ale jest',
    saved: (sum) => `${sum}, seria uratowana`, tip: (sum, tip) => `${sum}, napiwek ${tip}`, clipPurr: 'Dyplomacja mruczenia', clipRoof: 'Dostawa na dach', clipFast: 'Błyskawiczna dostawa',
    canSave: 'Da się to jeszcze uratować: dojedź i zamrucz do klienta', hurry: 'Wciąż warto, tylko szybko', cold: 'Zlecenie wystygło',
  },
  start: {
    daily: 'Trasa dnia', ghost: 'Pokonaj swojego ducha', free: 'Ruszamy', chase: (name, coins) => `Goń ducha: ${name}, ${coins}`, same: 'Dziś wszyscy mają to samo miasto, pogodę i zlecenia',
    record: (coins) => `Te same zlecenia, ta sama pogoda. Twój rekord: ${coins}`, follow: { key: 'Jedź za błękitnymi strzałkami do słupa światła', touch: 'Strzałki skręcają, Gaz rusza, Hamuj zatrzymuje', stick: 'Lewy kciuk jedzie i skręca. Pociągnij w dół, żeby hamować' }, hired: 'Masz tę robotę!', clock: 'Zegar ruszył. Każda dostawa dodaje sekundy',
    skip: 'Pomiń lekcję', quit: 'Zakończ zmianę',
  },
  over: {
    place: (n, all) => `Twój rekord dnia · ${n}. miejsce z ${all}`, daily: (coins) => `Trasa dnia · twój rekord: ${coins}`, record: 'Nowy rekord', done: 'Koniec zmiany', again: 'Jeszcze raz', another: 'Kolejna zmiana', board: 'Tabela', dailyRun: 'Trasa dnia',
    ranks: ['Na okresie próbnym', 'Kurier uliczny', 'Kurier bez pośredników', 'Legenda Neo-Krakowa'],
    earned: 'Zarobek', ghost: 'Bilans z duchem', delivered: 'Dostawy', drift: 'Punkty za drift', near: 'Mijanki o włos', tricks: 'Triki', top: 'Prędkość maks.', strays: 'Znalezione koty',
    best: (coins) => `Najlepsza zmiana: ${coins}`, bank: (coins) => `Kotocoiny: ${coins}`, clip: 'Najlepszy moment', clipOf: (i, n) => `Najlepszy moment ${i} z ${n}`,
  },

  race: {
    gate: 'Bramka', taunts: { magpies: 'Ładny skuter. Bierzemy.', rats: 'Huty nikt nie prześcignie.', dragons: 'Ziejemy ogniem, kotku.' },
    brief: (taunt, coins) => `„${taunt}” Pierwsze miejsce bierze ${coins}. Zegar zmiany stoi`, offer: (gang, coins) => `Wyścig z ${gang} o ${coins}`,
    places: ['Pierwsze miejsce', 'Drugie miejsce', 'Trzecie miejsce', 'Ostatnie miejsce'], beat: (gang) => `Wygrana z ${gang}`, finish: 'Meta wyścigu',
    down: (coins) => `Rywal z głowy +${coins}`, want: (gang) => `${gang} chcą twojej paczki`, ram: 'Uderz ich z boku albo wjedź w nich na turbo, żeby się przewrócili', box: 'Oberwała paczka',
  },
  guards: {
    start: 'Ściga cię ochrona KRAKORP', backup: 'Ochrona wezwała wsparcie', trouble: 'Kłopoty', move: 'Nie stój', hide: 'Nie wychylaj się', wanted: 'Poszukiwany', hit: 'Ochrona cię potrąciła', down: (coins) => `Ochroniarz z głowy +${coins}`,
    busted: 'Wpadka', fine: (coins) => `Mandat −${coins}, −4 s`, wiped: 'Ochrona rozbita', lost: 'Ochrona zgubiona', alleys: 'Ucieczka zaułkami',
  },
  drones: { start: 'Drony KRAKORP na ogonie', more: 'Jeszcze więcej dronów', lost: 'Zgubione', hacked: (coins) => `Dron zhakowany +${coins}`, bolt: (coins) => `Piorun trafił drona +${coins}`, emp: 'Impuls EMP: −3 s, turbo puste' },
  door: { angry: 'Klient się wścieka', mess: 'Paczka w opłakanym stanie', purr: 'Trzymaj i mrucz do klienta', stop: 'Stań, żeby uspokoić klienta' },
  eye: { empty: 'Cyberoko się ładuje', found: (m) => `Jest skrót: −${m}`, already: 'To już najkrótsza trasa', arrows: 'Pomarańczowe strzałki prowadzą przez zaułki i place' },

  tips: {
    back: { key: 'Nie da się jechać? Trzymaj S, żeby cofnąć, a potem skręć', touch: 'Nie da się jechać? Trzymaj Cofaj, a potem skręć', stick: 'Nie da się jechać? Pociągnij kciuk w dół, żeby cofnąć' },
    hack: { key: 'Trzymaj E, żeby zhakować drona cyberokiem, albo zgub je w zaułkach', touch: 'Trzymaj Hakuj, żeby strącić drona, albo zgub je w zaułkach' },
    calm: { key: 'Stań i trzymaj Q: dobre mruczenie uspokoi każdego. Odjedziesz, dostaniesz pół stawki', touch: 'Stań i trzymaj przycisk mruczenia, żeby uspokoić klienta' },
    drift: { key: 'Trzymaj spację na zakręcie, żeby driftować. Drift ładuje turbo (Shift)', touch: 'Trzymaj Drift na zakręcie: drift ładuje turbo' },
    bikes: { key: 'Ich motocykle nie wjadą w zaułki ani na dachy. Zniknij im z oczu albo ich staranuj', touch: 'Schowaj się w zaułku lub na dachu albo ich staranuj' },
    openEye: { key: 'Trzymaj E i zhakuj otwarte oko, zanim ostygnie', touch: 'Trzymaj Hakuj, zanim otwarte oko ostygnie' },
    dodge: { key: 'Omijaj czerwone kręgi, a potem trzymaj E na otwartym oku', touch: 'Omijaj czerwone kręgi, a potem trzymaj Hakuj na otwartym oku' },
    now: { key: 'Trzymaj E i hakuj. Teraz', touch: 'Trzymaj Hakuj. Teraz' },
    air: { key: 'W locie trzymaj E i hakuj oko, aż pęknie', touch: 'W locie trzymaj Hakuj, aż oko pęknie' },
  },
  lesson: {
    steps: [
      { key: 'Trzymaj, żeby jechać', touch: 'Trzymaj Gaz, żeby jechać', stick: 'Połóż lewy kciuk na ekranie, żeby jechać' }, { key: 'Skręcaj za błękitnymi strzałkami prosto w światło', touch: 'Skręcaj przyciskami po lewej. Jedź za błękitnymi strzałkami', stick: 'Przesuwaj kciuk, żeby skręcać. Jedź za błękitnymi strzałkami' },
      { key: 'Trzymaj, gdy skręcasz za róg', touch: 'Trzymaj Drift, gdy skręcasz za róg' }, { key: 'Ten drift naładował turbo. Przytrzymaj, żeby go użyć', touch: 'Ten drift naładował turbo. Przytrzymaj Turbo' },
      { key: 'Zahamuj i stań w różowym świetle', touch: 'Trzymaj Hamuj i stań w różowym świetle', stick: 'Pociągnij kciuk w dół i stań w różowym świetle' }, { key: 'Czekała całą noc. Stań obok niej, trzymaj i mrucz', touch: 'Czekała całą noc. Stań i trzymaj przycisk mruczenia' },
    ],
    follow: { key: 'Teraz za różowymi strzałkami do klientki', touch: 'Jedź za różowymi strzałkami do klientki' },
  },

  medals: ['Bez medalu', 'Brąz', 'Srebro', 'Złoto'],
  trials: {
    kazimierz: { name: 'Noc driftu', brief: `Driftuj przez Kazimierz. Ślizgi jeden po drugim mnożą punkty. ${TRIAL_CLOCK}`, short: 'Ślizgi jeden po drugim mnożą punkty' },
    podgorze: { name: 'Skok z kopca', brief: `Wjedź na Kopiec Krakusa i leć. Trzy próby, liczy się najdłuższa. ${TRIAL_CLOCK}`, short: 'Trzy próby, liczy się najdłuższa' },
    huta: { name: 'Sprint przez kombinat', brief: `Dziesięć bramek przez kombinat. Uwaga na kominy. ${TRIAL_CLOCK}`, short: 'Uwaga na kominy' },
    old: { name: 'Slalom w korku', brief: `Mijaj auta tak blisko, jak się odważysz. Serie mnożą punkty. ${TRIAL_CLOCK}`, short: 'Serie mnożą punkty' },
  },
  trial: {
    offer: (name, mark, medal, best) => `${name}: ${mark} na ${MEDAL[medal]}${best && `, twój rekord: ${best}`}`, clip: (name, medal) => `${name}: ${MEDAL[medal]}`,
    top: 'Szczyt kopca', chain: (n) => `seria ${n}`, best: 'Jak dotąd najlepiej', bestIs: (v) => `Najlepszy: ${v}`, fell: 'Upadek, nie liczy się', left: (n) => `jeszcze ${some(n, 'próba', 'próby', 'prób')}`,
    none: 'Tym razem bez medalu', gold: 'Złoto jest twoje', until: (medal, v) => `${medal} do ${v}`, at: (medal, v) => `${medal} od ${v}`,
    time: 'Koniec czasu', noMedal: 'Tym razem bez medalu', prize: (what) => `Nagroda: ${what}`, where: 'Nagrody czekają w garażu, w zakładce Wygląd',
  },

  finale: {
    first: 'KRAKORP przysłał tego dużego', rematch: 'Rewanż', brief: 'ZOFIA: „Twoja odmowa dotarła, kurierze”. Nie zatrzymuj się i omijaj czerwone kręgi', ramp: 'Rampa', way: 'Tędy', wawel: 'Wawel',
    falls: 'Leci w dół', hackEye: 'Zhakuj oko', toRamp: 'Na rampę', toRiver: 'Jedź nad rzekę', eyeOpen: 'Oko otwarte: hakuj', dodge: 'Unikaj i jedź dalej',
    tear: 'Podrzyj umowę z KRAKORP', again: 'Rewanż: OVERSEER', call: 'Rzuć wyzwanie: OVERSEER', life: '+1 życie', floorIt: 'Gaz do dechy', rampTip: 'bez_imienia: „Rampa z twardego światła nad rzeką. Nie hamuj”',
    vistula: 'Jedź nad Wisłę', vistulaTip: 'Koniec osłon. Zwab go nad rzekę i dokończ w powietrzu', opened: 'Oko się otworzyło', lastHit: 'Jeszcze jedno trafienie i koniec', hit: 'Trafienie',
    lost: 'Nie tym razem', waits: 'OVERSEER czeka na Starym Mieście', retry: 'Podjedź do czerwonego światła, gdy zechcesz spróbować znowu', shield: 'Osłona zerwana', noShields: 'Koniec osłon',
    zofia: ['To była własność firmy.', 'Przeliczam. Dodaję ognia.', 'Kurierze, proszę. Pomyśl o papierkowej robocie.'],
    over: 'Nad Wisłą', swatted: 'Pac!', onceMore: 'Jeszcze raz', down: 'OVERSEER strącony', downAgain: 'OVERSEER znów strącony', dawn: 'Nowy lakier: Świt',
  },

  cats: {
    paczek: { name: 'Pączek', title: 'Miękkie lądowanie', text: 'Siedzi na paczce: ładunek obrywa o 45% mniej' }, kluska: { name: 'Kluska', title: 'Amulet', text: 'Raz na minutę utrzymuje cię w siodle po mocnym uderzeniu' },
    zurek: { name: 'Żurek', title: 'Suche łapy', text: 'Mokre ulice i burze nie odbierają już przyczepności' }, pixel: { name: 'Pixel', title: 'Wabik na drony', text: 'Co 20 sekund odciąga jednego drona' },
    ogorek: { name: 'Ogórek', title: 'Znawca zaułków', text: 'Skróty widać na mapie bez noktowizora' }, kefir: { name: 'Kefir', title: 'Rozjemca', text: 'Klienci uspokajają się dwa razy szybciej, spóźnione zlecenia czekają dłużej' },
    sezam: { name: 'Sezam', title: 'Dachowiec', text: 'Wybacza nieudane triki, zlecenia na dach płatne +40%' }, szprotka: { name: 'Szprotka', title: 'Dobry nos', text: 'Szybciej znajduje adres: +20% czasu na każde zlecenie' },
    mruczek: { name: 'Mruczek', title: 'Nocne oczy', text: 'Noktowizor działa dłużej i ładuje się dwa razy szybciej' }, bigos: { name: 'Bigos', title: 'Zawadiaka', text: 'Motocykliści spadają od lżejszych uderzeń, a nagroda jest podwójna' },
    neon: { name: 'Neon', title: 'Pod napięciem', text: 'Turbo powoli ładuje się samo' }, krolowa: { name: 'Królowa', title: 'Królewski uśmiech', text: 'Napiwki większe o połowę' },
  },
  strays: {
    scared: (name) => `${name} ucieka!`, slowly: 'Do kotów podjeżdżaj powoli', purr: (name) => `Trzymaj i mrucz: ${name}`, slow: 'Zwolnij, nie spłosz kota', joined: (name) => `${name} jedzie z tobą`,
    about: (name, text, n, all) => `${name}: ${text}. Znalezione koty: ${n} z ${all}`, family: (coins) => `Cała rodzina w komplecie · +${coins} na konto`, roof: (zone) => `${zone}, na dachu`,
    kluska: 'Kluska wciągnęła cię z powrotem', pixel: 'Pixel odciągnął drona',
  },

  garage: {
    parts: {
      motor: { name: 'Silnik', text: 'Mocniejszy ciąg, wyższa prędkość' }, tires: { name: 'Opony', text: 'Lepsza przyczepność, zwłaszcza na mokrym' }, cell: { name: 'Ogniwo', text: 'Turbo działa dłużej' },
      coil: { name: 'Cewka driftu', text: 'Drift szybciej ładuje turbo' }, eye: { name: 'Cyberoko', text: 'Hakuje drony szybciej i z większej odległości' }, case: { name: 'Kufer', text: 'Ładunek mniej obrywa' },
    },
    max: 'Maks.', maxAria: (name) => `${name}: poziom maksymalny`, buyAria: (name, coins) => `Ulepsz: ${name}, ${coins}`, prize: 'Nagroda', prizeAria: (name, win) => `${name}, nagroda: ${win}`, stickers: (n, max) => `${n} z ${max}`,
    crew: (seats, n, all, bonus) => `Wybierz ${some(seats, 'kota', 'koty', 'kotów')} na zmianę. Znalezione: ${n} z ${all}, +${bonus}% do każdego zlecenia`, noCats: (all) => `Znalezione koty: 0 z ${all}. Podjedź powoli i zamrucz`, notFound: (where) => `Jeszcze do znalezienia: ${where}`,
  },
  items: {
    ember: 'Żar', vistula: 'Wisła', sakura: 'Sakura', toxic: 'Toksyna', wawel: 'Wawel', mirror: 'Lustro', dawn: 'Świt', cabaret: 'Kabaret', aurora: 'Zorza', foundry: 'Odlewnia', bugler: 'Hejnalista',
    'kit:stock': 'Seryjne', 'kit:cage': 'Gmole', 'kit:aero': 'Aero', 'kit:tomcat': 'Kocur', 'rims:stock': 'Pięć ramion', 'rims:turbine': 'Turbina', 'rims:disc': 'Pełna tarcza', 'rims:paw': 'Łapki',
    'light:paint': 'Jak lakier', 'light:ice': 'Lód', 'light:rose': 'Róż', 'light:acid': 'Kwas', 'light:gold': 'Złoto', 'light:violet': 'Fiolet', 'light:prism': 'Pryzmat',
    'sticker:paw': 'Łapa', 'sticker:bolt': 'Błyskawica', 'sticker:fish': 'Ość', 'sticker:pierog': 'Pieróg', 'sticker:lantern': 'Lampion', 'sticker:mound': 'Kopiec', 'sticker:gear': 'Trybik', 'sticker:trumpet': 'Trąbka',
  },
  wins: {
    dawn: 'pokonaj drona OVERSEER', cabaret: 'złoto w próbie „Noc driftu”, Kazimierz', aurora: 'złoto w próbie „Skok z kopca”, Podgórze', foundry: 'złoto w próbie „Sprint przez kombinat”, Nowa Huta', bugler: 'złoto w próbie „Slalom w korku”, Stare Miasto',
    'sticker:lantern': 'srebro w próbie „Noc driftu”, Kazimierz', 'sticker:mound': 'srebro w próbie „Skok z kopca”, Podgórze', 'sticker:gear': 'srebro w próbie „Sprint przez kombinat”, Nowa Huta', 'sticker:trumpet': 'srebro w próbie „Slalom w korku”, Stare Miasto',
  },
  kinds: { paint: (n) => `lakier „${n}”`, sticker: (n) => `naklejka „${n}”`, light: (n) => `światło „${n}”`, rims: (n) => `felgi „${n}”`, kit: (n) => `owiewki „${n}”` },

  daily: {
    foe: (name, coins) => `Duch do pokonania: ${name}, ${coins}`, own: 'twój najlepszy przejazd', none: 'Nie ma jeszcze ducha. Ustanów pierwszy wynik', left: (h, min) => `Nowa trasa za ${h ? `${h} godz. ` : ''}${min} min`, sky: (hour, sky) => `${hour}, ${sky}`,
    loading: 'Wczytujemy tabelę…', off: 'Wspólna tabela jest tu niedostępna. Twoje przejazdy zapisują się na tym urządzeniu', closed: (kept) => `Możesz ścigać się z duchami innych. Twój wynik ${kept ? 'zostaje' : 'zostanie'} tylko na tym urządzeniu`,
    empty: 'Dziś nikt jeszcze nie jechał. Pierwsze miejsce czeka na ciebie', someone: 'Ktoś',
    nick: [['Neonowy', 'Mokry', 'Nocny', 'Turbo', 'Rdzawy', 'Puszysty', 'Fartowny', 'Cichy'], ['Wąs', 'Ogon', 'Łapacz', 'Pieróg', 'Miauk', 'Pazur', 'Kociak', 'Mruczek']],
  },
  photo: { filters: ['Czysty', 'Neon', 'Noir', 'Vapor', 'Film', 'Cyberoko'], moods: { smirk: 'Uśmieszek', angry: 'Groźny', happy: 'Radosny', shock: 'W szoku' }, sign: 'Neo-Kraków, CE-86' },
  sync: { live: 'Postępy są wspólne dla twoich urządzeń', closed: 'Postępy zostają na tym urządzeniu' },

  dj, story, ending,
};
