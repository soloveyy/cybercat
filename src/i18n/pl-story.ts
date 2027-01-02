import type { Dict } from './en';

/** Радио и сюжет по-польски. Фразы озвучены: после правки npm run voices -- pl. */
export const dj: Dict['dj'] = {
  start: ['Tu Midnight. Neon na dachach, kot na drodze. Do roboty.', 'Dobry wieczór, nocna zmiano. Pomarańczowy skuter znów wyjechał.', 'Tu Midnight. Muzyka głośniej, paczki z dala od kałuż.'],
  old: ['Hejnał FM. Trębacz urywa w pół nuty. Siedemset lat i nikt tego nie naprawił.', 'Stare Miasto na fali. Uważaj na taksówki, bo one na ciebie nie.'],
  kazimierz: ['Piwnica Radio, prosto z piwnicy z jedną lampą i trzema klarnetami.', 'Kazimierz. Wąskie ulice, szerokie rękawy, późne śniadania.'],
  podgorze: ['Kopiec FM. Postawiliśmy antenę na kopcu. Kopiec był przeciw.', 'Podgórze. Spójrz na rzekę, a potem jednak na drogę.'],
  huta: ['Kombinat 1949. Tak, ten hałas to muzyka.', 'Nowa Huta. Dziś rytm wybija wielki piec.'],
  trick: ['Ktoś właśnie zrobił salto skuterem nad moją anteną. Szacun.', 'Kot jest do góry nogami. Kot już nie jest do góry nogami. Dziesięć punktów.', 'Słuchacze mówią, że skuter latał. Przetarłem okulary. Latał.'],
  drift: ['Słyszycie te opony? To jest sztuka. Mokra sztuka.', 'Na tym zakręcie był lakier. Był.', 'Bokiem to też kierunek, moi drodzy.'],
  near: ['Trzy taksówki złożyły właśnie tę samą skargę. Ładna jazda.', 'Między dwoma autami zawsze zmieści się jeden kot.'],
  fall: ['Auć. Słychać było aż w studiu.', 'Zostało osiem żyć. Liczę.', 'Skuter cały. Godność w przeglądzie.'],
  late: ['Właśnie dzwonił do mnie klient w sprawie zupy. Pospiesz się, Rudy.', 'Czyjaś kolacja się spóźnia. Następny kawałek jest dla nich.'],
  cold: ['Minuta ciszy dla tego zamówienia.', 'Zimne pierogi. Najsmutniejsza wiadomość tygodnia.'],
  fast: ['Dostarczone, zanim zagotował się czajnik. KRAKORP potrzebuje na to czterech godzin.', 'Szybko poszło. Nie skończyłem jeszcze dżingla.'],
  purr: ['Dochodzą nas słuchy o głośnym mruczeniu. Klient płacze, ale ze szczęścia.', 'Pół silnik, pół kot. Działa za każdym razem.'],
  chase: ['Drony nad dachami. Jeśli jesteś rudy, skręć gdziekolwiek.', 'KRAKORP w powietrzu. Ten kawałek puszczam szybciej, dla ciebie.'],
  clear: ['Niebo czyste. Można odetchnąć.', 'I drony zgubiły kota. Znowu.'],
  bikes: ['Czarne motocykle na ulicach. Firmowe tablice. Uciekaj w zaułki.', 'Ochrona wyjechała na dwóch kołach. Nie znosi schodów i kotów.'],
  busted: ['Mają kota. Mandat i do domu, jak każdy z nas.', 'Złapany. Mandat pójdzie na ich firmową Wigilię.'],
  boss: ['Coś ogromnego nas zagłusza. Jedź, kocie, je…', 'Midnight do Rudego: to jest wielkie jak tramwaj. Patrz w górę.'],
  win: ['Spadło. SPADŁO! Potrzebuję nowego mikrofonu.'],
  race: ['I kurier wygrywa! Pucharu nie będzie, przepraszam. Sprzedaliśmy puchar.', 'Pierwsze miejsce dla zawodnika z wąsami.'],
  last: ['Ostatnie miejsce. I tak szybciej niż dostawa z korporacji.'],
  cat: ['Pewien dachowiec znalazł dziś pracę. Witamy na nocnej zmianie.', 'Jeden kot mniej na ulicy. To znaczy dalej na ulicy, ale już na etacie.'],
  storm: ['Grzmi. Drony tego nienawidzą. Ja uwielbiam.', 'Burza nad miastem. Wysokie budynki prosimy po kolei.'],
  fog: ['Mgła tak gęsta, że nie widzę własnej słuchalności.', 'Dziś mgła. Kto ma cyberoko, niech z niego korzysta.'],
  night: ['Dla wszystkich, którzy widzą w ciemności.'],
  swear: ['Przechodnie zgłaszają pomarańczową smugę. Reszty nie powtórzę.', 'Nasza centrala poznała cztery nowe słowa. Wszystkie o tobie.'],
  jam: ['Stłuczka w centrum, ulica zamknięta. Dla aut. Powiedziałem: dla aut.', 'Dwóch kierowców, jeden pas, zero ubezpieczenia. Jedź objazdem.'],
  tram: ['Tramwaj ma pierwszeństwo. Tramwaj ma też czterdzieści ton.', 'Tramwaj na linii. Nie skręca, nie hamuje, nie przejmuje się.'],
  trial: ['Nowy rekord na ścianie! Zapiszę, jak znajdę długopis.', 'Status lokalnej legendy: w toku. Status lakieru: twój.'],
  idle: [
    'Reklama: KRAKORP Prime. Może jutro. Na pewno trzy razy drożej.', 'Zgubiono jeden parasol, neonowy róż. Znaleziono jedenaście parasoli, neonowy róż.', 'Pozdrawia was kapitan tramwaju wodnego. Pozdrawia wszystkich, powoli.',
    'Pogoda: mokro. Jutro: mokro, miejscami mokro.', 'Jeśli spotkasz na Rynku białą kotkę, ukłoń się. Ona wszystko zapisuje.', 'Pani Halina z 47. piętra prosi o sól. Tylko sól. Ktoś ma?',
    'Słuchacie Midnighta na wszystkich częstotliwościach, których zapomnieli wykupić.', 'Studyjny kot zjadł playlistę. Dalej gramy na wyczucie.', 'Słuchacz podpowiada: zaułki za targiem są suche. No, suchsze.', 'Przypominam: trębacz, smok i tramwaje zaczynają o północy.',
  ],
};

export const story: Dict['story'] = {
  halina: {
    name: 'Pani Halina', sign: 'Pani Halina', item: 'babciny zeszyt z przepisami', call: '47. piętro, kochanie. I proszę, żadnych dronów przy moim balkonie.',
    lines: ['Sam to przywiozłeś? KRAKORP chciał czterdzieści procent i moje odciski palców.', 'Mój wnuk ukrył między kartkami pendrive. Ludzie w szarych płaszczach ciągle o niego pytają.', 'Masz uczciwe wąsy. Przechowasz go dla mnie?'],
    choices: [
      { text: 'U mnie będzie bezpieczny', reply: 'Grzeczny kotek. Masz, na benzynę. I zjedz coś, sama elektronika z ciebie.', note: 'Masz pendrive’a' },
      { text: 'Ja tylko wożę paczki', reply: 'Rozsądnie. Smutno, ale rozsądnie. Napiwek i tak weź.', note: '' },
    ],
  },
  hacker: {
    name: 'bez_imienia', sign: 'bez_imienia', item: 'pudło starych modemów', call: 'Podniebny magazyn, dach. Wjedź po rampie. Nie musisz się uśmiechać, kamer tu nie ma.',
    lines: ['Czyli to ty jesteś kotem z pendrive’em. Wnuk Haliny był moim wspólnikiem.', 'Halina mówi, że pendrive został u niej na stole. Musiałem wejść po niego na 47. piętro.', 'Jest na nim klucz do tras wszystkich dronów w Krakowie. Jeden klucz, jedna próba.', 'Mogę na chwilę oślepić całą sieć. Albo nauczyć twoje oko nowej sztuczki.'],
    choices: [
      { text: 'Oślep sieć', reply: 'Gasimy światło, KRAKORP. Dwie minuty spokojnego nieba. Jedź.', note: 'Drony nie widzą przez 2 minuty' },
      { text: 'Ulepsz mi oko', reply: 'Nie ruszaj się. Zaszczypie jak mróz w nos.', note: 'Cyberoko ulepszone' },
    ],
  },
  smok: {
    name: 'Profesor Smok', sign: 'Profesor Smok', item: 'plazma smoczej jakości', call: 'Mój ogień działa na abonament. Zakończ tę zniewagę.',
    lines: ['Osiemset lat strzegę tego wzgórza, a teraz mój płomień ma opłatę miesięczną.', 'Z twoją plazmą mogę ziać bez licencji. Turyści będą płakać. Prawnicy też.', 'Pytanie tylko, jak jasno, mój mały rudy kolego.'],
    choices: [
      { text: 'Rozświetl całe niebo', reply: 'HA! Weź złoto z moich łusek. Ten kolor ci się należy.', note: 'Nowy lakier: złoty Wawel' },
      { text: 'Niech będzie przytulnie', reply: 'Mądrze. Ciepła jaskinia przetrwa dłużej niż sławna. Twoja zapłata, z odsetkami.', note: '' },
    ],
  },
  boris: {
    name: 'Borys', sign: 'Borys', item: 'koperta, już otwarta', call: 'Spokojnie. Gdybym chciał cię okraść, szedłbyś już pieszo.',
    lines: ['Syndykat płaci mi od każdej rysy na twoim kufrze. Ładny kufer, swoją drogą.', 'A potem zobaczyłem w nocy smoka. Od lat nie widziałem, żeby to miasto patrzyło w górę.', 'Ale mówią, że nie oszukujesz i nie pękasz. Na tych ulicach to rzadkość.', 'Mogę odwołać swoich. Albo nic mi nie płacisz i rozstrzygniemy to na drodze.'],
    choices: [
      { text: 'Odwołaj ich, bracie', reply: 'Załatwione. Połowa i tak się ciebie bała.', note: 'Gangi atakują rzadziej' },
      { text: 'Widzimy się na drodze', reply: 'Ha! Masz zaliczkę. Jeszcze ją odbiorę.', note: 'Gangi atakują częściej' },
    ],
  },
  nowak: {
    name: 'Inspektor Nowak', sign: 'Inspektor Nowak', item: 'dowód rzeczowy, jeszcze tyka', call: 'Przywieź to szybko i nikomu ani słowa. To rozkaz. Nieoficjalny.',
    lines: ['Rozbrojone. Zostało jedenaście sekund. Potrzebuję spokojniejszej pracy.', 'To pudło wyszło z KRAKORP. Chcieli zrzucić winę na takich kurierów jak ty.', 'Podobno jakiś chłopak ukradł im klucz do dronów. Ty jeździsz wszędzie, kocie. Wiesz, jak się nazywa?'],
    choices: [
      { text: 'Pierwsze słyszę', reply: 'Tak myślałem. Napiszę, że w niczym mi nie pomogłeś. Jedź, już krążą.', note: '' },
      { text: 'To wnuk Haliny', reply: 'Hm. Miałem nadzieję, że skłamiesz. Nagroda jest twoja.', note: '' },
    ],
  },
  zofia: {
    name: 'ZOFIA, dyspozytornia KRAKORP', sign: 'ZOFIA', item: 'zapieczętowana umowa', call: 'Kurierze CE-86. Twoja obecność jest wymagana. Odmowę zaplanowano na później.',
    lines: ['Kurierze CE-86. W jednym kwartale kosztowałeś firmę jedenaście procent.', 'Oddałeś nam chłopaka. To było wydajne. Szanuję wydajność.', 'Chroniłeś ludzi, którzy nie mogli ci zapłacić. Nie mam pola na taką wartość.', 'Jestem upoważniona zaproponować ci pensję. Żadnych dronów, żadnych pościgów. Bierzemy trzydzieści procent.'],
    choices: [
      { text: 'Prosto do drzwi. Bez pośredników', reply: 'Odnotowano. Tworzę pole: „godność”. Pościg będzie trwał, kurierze. Napiwki też.', note: 'Nowy lakier: Lustro' },
      { text: 'Gdzie podpisać?', reply: 'Witamy w rodzinie. Proszę przestać mruczeć, nie ma tego w umowie.', note: 'Koniec z dronami, 30% prowizji' },
    ],
  },
};

export const ending: Dict['ending'] = {
  free: {
    quiet: 'Neo-Kraków, kilka minut przed świtem. Pierwszy raz od dziewięciu lat na niebie jest cicho.',
    flameBig: 'Profesor Smok zieje bez licencji. Prawnicy przestali wspinać się na wzgórze.', flameSmall: 'Profesor Smok pilnuje małego, ciepłego ognia. Kolejka po herbatę owija się wokół wzgórza.',
    driveKept: 'Wnuk pani Haliny wrócił. Je zupę i nie mówi ani słowa o pendrive’ach.', driveLeft: 'Pani Halina wciąż gotuje dla dwojga. Pendrive zniknął, drugi talerz został.',
    boyTold: 'Chłopak z akt wyszedł za kaucją. Nie zamawia już dostaw.', boySafe: 'Inspektor Nowak zamknął sprawę. „Kurier w niczym nie pomógł”. Wisi to u niego w ramce.',
    borisFriend: 'Borys jeździ teraz obok ciebie. Dalej twierdzi, że by wygrał.', borisRival: 'Borys przegrał rewanż. I następny też. Mówi, że to seria.',
    street: 'KRAKORP stracił niebo. Ulica została twoja.',
    title: 'Prosto do drzwi. Bez pośredników', note: 'Dzięki za jazdę, kurierze. Miasto wciąż cię potrzebuje.',
  },
  corp: {
    desk: 'Pracownik CE-86. Jedenaście dostaw dziennie, zero skarg. Kot ma teraz biurko.', prices: 'W poniedziałek dostawy podrożały o jedną trzecią. Kota nikt nie pytał.',
    halina: 'Pani Halina odwołała zamówienie. Powiedziała, że poczeka na dawnego kuriera.',
    borisFriend: 'Borys zobaczył nowy identyfikator i nic nie powiedział. To bolało bardziej niż przegrana.', borisRival: 'Borys zobaczył nowy identyfikator i śmiał się całą minutę. A potem przestał.',
    sky: 'Niebo pełne dronów i żaden cię nie ściga. Umowę wciąż można podrzeć.',
    title: 'Pracownik miesiąca', note: 'Znajdź czerwone światło na Starym Mieście, żeby podrzeć umowę.',
  },
};
