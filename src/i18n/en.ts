import { dj, ending, story } from './en-story';

/** Совет, который на телефоне звучит иначе: там не клавиши, а кнопки со своими именами. */
/** Совет про управление: клавиши, экранные кнопки и, если с джойстиком всё иначе, свои слова для него. */
export interface Tip { readonly key: string; readonly touch: string; readonly stick?: string }

const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const th = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const MEDAL = ['no medal', 'bronze', 'silver', 'gold'];
const TRIAL_CLOCK = 'The shift clock is stopped';

/**
 * Английский словарь. Он же образец: тип Dict выводится из него, и остальным языкам TypeScript не простит
 * ни пропущенной, ни лишней строки, ни другого числа фраз в списке.
 * Деньги, дроби и большие числа приходят в функции уже готовыми строками (см. index.ts), простые числа — числами.
 */
export const en = {
  title: 'CYBERCAT: Direct Delivery, No Middlemen',
  failed: (why: string) => `The game could not start: ${why}. It needs a browser with WebGL 2.`,

  /** Всё, что стоит прямо в index.html: data-t="ключ" — текст, data-aria и data-alt — подписи для читалок экрана. */
  page: {
    clock: 'Shift', earned: 'Earned', kmh: 'km/h', boost: 'Boost', vision: 'Night vision', pause: 'Pause',
    padGas: 'Gas', padLeft: 'Steer left', padRight: 'Steer right', padBoost: 'Boost', padDrift: 'Drift', padBrake: 'Brake', padBack: 'Back', padNight: 'Night', padHack: 'Hack',
    turn: 'Turn your phone sideways', turnWhy: 'The cat needs the whole road.', turnTall: 'Play upright',
    lead: 'Neo-Kraków after dark. The corporations charge triple for delivery. The cat brings it straight to your door.',
    start: 'Start shift', daily: 'Daily run', garage: 'Garage', ghost: 'Race your ghost', learn: 'Riding lesson', settings: 'Settings', share: 'Share',
    space: 'Space', keyRide: 'ride', keyBoost: 'boost', keyDrift: 'drift, air tricks', keyHack: 'hack drones', keyNight: 'night vision', keyPurr: 'purr', keyRace: 'races, trials',
    keyPhoto: 'photo mode', keyBack: 'look back', keyRadio: 'radio station', keySound: 'sound', keyPause: 'pause',
    dailyLead: 'Same orders, same weather, same stock PCAT for everyone. Ride as often as you like, your best run counts.', dailyGo: 'Ride', dailyName: 'Your name on the board', back: 'Back',
    bank: 'Catcoins:', coins: 'catcoins', tabUp: 'Upgrades', tabLook: 'Looks', tabCats: 'Cats', paint: 'Paint', kit: 'Body kit', rims: 'Rims', light: 'Rim light and underglow', stickers: 'Topcase stickers',
    paused: 'Paused', resume: 'Resume', photo: 'Photo mode',
    lang: 'Language', pad: 'Controls', gfx: 'Graphics', sound: 'Sound', radio: 'Radio', talk: 'Street talk', talkWhat: 'what people shout',
    adult: 'Are you 18 or older?', adultText: 'Uncensored means real, strong Polish swearing. It is not for children. You can switch it back at any time.', adultNo: 'Keep it mild', adultYes: 'I’m 18 or older',
    highlights: 'Highlights', keepRiding: 'Keep riding', filmNext: 'Next', filmPhoto: 'Photo',
    filter: 'Filter', mood: 'Expression', zoom: 'Zoom', tilt: 'Tilt', speed: 'Speed', photoSave: 'Save photo',
    photoMouse: 'Drag to orbit, right-drag to move, scroll to get closer.', photoHide: 'hide panel', photoFinger: 'Drag to orbit, pinch to get closer',
    shot: 'Your photo of the cat', shotHold: 'Press and hold the photo to save it', close: 'Close',
  },

  unit: { m: (v: string) => `${v}\u00a0m`, s: (v: string) => `${v}\u00a0s`, kmh: (v: string) => `${v}\u00a0km/h`, coins: (n: number, v: string) => `${v}\u00a0${n === 1 ? 'catcoin' : 'catcoins'}` },
  of: (a: number, b: number) => `${a} of ${b}`,
  quote: (who: string, text: string) => `${who}: “${text}”`,
  newBest: 'new best',

  set: {
    gfx: { auto: 'Auto', high: 'High', light: 'Light' }, now: { high: 'now high', light: 'now light' }, sound: { on: 'On', off: 'Off' }, pad: { buttons: 'Buttons', stick: 'Joystick' },
    radio: { auto: 'Auto', off: 'Off' }, station: (name: string) => `Radio: ${name}`, talk: { mild: 'Mild', raw: 'Uncensored 18+' },
  },

  hud: {
    to: 'Deliver to', late: 'Late! The client is furious', nearest: 'Nearest pickup', inside: (item: string) => `Inside: ${item}`, take: (item: string) => `Pick up: ${item}`, intact: (n: number) => `${n}% intact`,
    noRush: 'No rush', trip: (m: string) => `${m} trip`, noTips: (coins: string) => `${coins}, no tips`, tips: (coins: string) => `${coins} + tips`, client: 'Client', clientRoof: 'Client on the roof',
    streak: (n: number, k: string) => `Streak ${n} · ×${k}`, ghost: (coins: string) => `Ghost ${coins}`, gate: (i: number, n: number) => `Gate ${i} of ${n}`, lives: (n: number, max: number) => `${n} of ${max} lives`,
  },

  cargo: {
    plain: { label: '', tip: '', items: ['plasma pierogi', 'poppy seed obwarzanek', 'a paw for a cyberdog', 'an unlabeled flash drive', 'a sock. Just one', 'zapiekanka XXL', 'a build-your-own drone kit', 'night-shift medicine'] },
    soup: { label: 'Do not spill', tip: 'Soup on board: hard turns, drifts and jumps spill it', items: ['ramen, filled to the brim', 'żurek in an open pot', 'four coffees, no lids', 'barszcz, dangerously red'] },
    glass: { label: 'Fragile', tip: 'Fragile cargo: every bump costs three times more', items: ['a Wawel layer cake', 'grandma’s crystal vase', 'a rack of vintage CRT tubes', 'an aquarium. Occupied'] },
    bomb: { label: 'Ticking', tip: 'It’s ticking! Stay above 40 km/h or it goes off', items: ['a suspiciously warm box', 'a box that hums back', 'an alarm clock. Probably'] },
    fuel: { label: 'Volatile', tip: 'Volatile fuel: free boost from the fumes, but one hard crash and it blows', items: ['a crate of CAT FUEL', 'plasma cells, no paperwork', 'homemade rocket fuel'] },
  },
  boom: 'Boom',
  lessonItem: 'warm pierogi',
  shops: ['Pierogi 24/7', 'Ramen Kazimierz', 'Bar Mleczny', 'Obwarzanek 3000', 'Owl.exe Coffee', 'CAT FUEL Lab', 'Zapiekanki by Jan', 'Chip & Pawn', 'Night Pharmacy', 'Vistula Sushi', 'The Paw Workshop', 'Nowa Huta Market'],
  depot: (n: number) => `Skyway depot ${n}`,
  clients: {
    halina: 'Pani Halina, 47th floor', hacker: 'Hacker bez_imienia', smok: 'Professor Smok', dj: 'DJ Midnight', barista: 'Barista bot K-12', boris: 'Boris, a rival cat', nowak: 'Inspector Nowak',
    grandma: 'Grandma in an exosuit', piwnica: 'Club Piwnica', twins: 'The Kowalski twins', captain: 'The river tram captain', basement: 'Someone in a basement',
  },

  zones: {
    old: { name: 'Old Town', perk: 'Heavy traffic: near misses ×2' }, huta: { name: 'Nowa Huta', perk: 'Steelworks: orders here pay +25%' },
    kazimierz: { name: 'Kazimierz', perk: 'Narrow lanes: drift points ×2' }, podgorze: { name: 'Podgórze', perk: 'Hills and roofs: trick points ×2' },
  },
  weather: {
    wet: { news: 'Wet roads', short: 'wet roads' }, storm: { news: 'Thunder: slippery roads', short: 'thunder' }, clear: { news: 'Clear sky: roads are drying', short: 'clear sky' }, fog: { news: 'Fog: drones see worse', short: 'fog' },
  },
  hours: ['Night', 'Dusk', 'Before dawn'],
  tricks: { back: 'Backflip', front: 'Front flip', spin: 'Spin' },

  /** Слова, которые всплывают на ходу, и названия лучших моментов. */
  ride: {
    ouch: 'Ouch', thrown: 'Thrown off', parcel: (n: number) => `Package ${n}% intact`, inOneJump: (n: number) => `${some(n, 'trick', 'tricks')} in one jump`,
    landed: (n: number, name: string, coins: string) => `${n > 1 ? `${n} tricks` : name} landed +${coins}`, air: (s: string) => `Air time ${s}`,
    drift: 'Drift', driftGood: 'Clean slide', driftBest: 'Drift legend', near: 'Near miss', nearRow: (n: number) => `${some(n, 'near miss', 'near misses')} in a row`,
    special: 'Special delivery', wall: 'Meet the wall', lives: 'Nine lives', jam: 'Crash nearby, street closed', jamCat: 'Closed for cars, not for cats', go: 'Go',
  },
  order: {
    board: 'Package on board', follow: 'Now follow the pink arrows to your client', half: 'Half pay, no thanks', purred: 'Purr accepted', fast: 'Lightning fast', done: 'Delivered', justInTime: 'Just in time', lateDone: 'Late, but delivered',
    saved: (sum: string) => `${sum}, streak saved`, tip: (sum: string, tip: string) => `${sum}, ${tip} in tips`, clipPurr: 'Purr diplomacy', clipRoof: 'Rooftop delivery', clipFast: 'Lightning delivery',
    canSave: 'You can still save it: get there and purr to the client', hurry: 'Still worth it, just hurry', cold: 'Order went cold',
  },
  start: {
    daily: 'Daily run', ghost: 'Beat your ghost', free: 'Let’s roll', chase: (name: string, coins: string) => `Chase the ghost of ${name}: ${coins}`, same: 'Same city, weather and orders for everyone today',
    record: (coins: string) => `Same orders, same weather. Your record is ${coins}`, follow: { key: 'Follow the cyan arrows to the beam of light', touch: 'Arrows steer, Gas rides, Brake stops', stick: 'Left thumb rides and steers. Pull down to brake' }, hired: 'You’re hired', clock: 'The clock is running now. Every delivery adds seconds',
    skip: 'Skip lesson', quit: 'End shift',
  },
  over: {
    place: (n: number, all: number) => `Your best today · ${th(n)} of ${all}`, daily: (coins: string) => `Daily run · your best is ${coins}`, record: 'New record', done: 'Shift over', again: 'Try again', another: 'Another shift', board: 'Leaderboard', dailyRun: 'Daily run',
    ranks: ['Trainee', 'Street Courier', 'No-Middleman Runner', 'Legend of Neo-Kraków'],
    earned: 'Earned', ghost: 'Against the ghost', delivered: 'Delivered', drift: 'Drift points', near: 'Near misses', tricks: 'Tricks', top: 'Top speed', strays: 'Strays',
    best: (coins: string) => `Best shift: ${coins}`, bank: (coins: string) => `Catcoins: ${coins}`, clip: 'Highlight', clipOf: (i: number, n: number) => `Highlight ${i} of ${n}`,
  },

  race: {
    gate: 'Gate', taunts: { magpies: 'Shiny scooter. We’ll take it.', rats: 'Nobody outruns Huta.', dragons: 'We breathe fire, kitten.' },
    brief: (taunt: string, coins: string) => `“${taunt}” First place takes ${coins}. The shift clock is stopped`, offer: (gang: string, coins: string) => `Race the ${gang} for ${coins}`,
    places: ['First place', 'Second place', 'Third place', 'Last place'], beat: (gang: string) => `Beat ${gang}`, finish: 'Race finish',
    down: (coins: string) => `Rival down +${coins}`, want: (gang: string) => `${gang} want your package`, ram: 'Ram them sideways or boost into them to knock them down', box: 'They hit the box',
  },
  guards: {
    start: 'KRAKORP security is after you', backup: 'Security called backup', trouble: 'Trouble', move: 'Keep moving', hide: 'Stay hidden', wanted: 'Wanted', hit: 'Security hit you', down: (coins: string) => `Guard down +${coins}`,
    busted: 'Busted', fine: (coins: string) => `Fine −${coins}, −4 s`, wiped: 'Security wiped out', lost: 'You lost security', alleys: 'Gone in the alleys',
  },
  drones: { start: 'KRAKORP drones on your tail', more: 'More interceptors', lost: 'Lost them', hacked: (coins: string) => `Drone hacked +${coins}`, bolt: (coins: string) => `Lightning got a drone +${coins}`, emp: 'EMP hit: −3 s, boost drained' },
  door: { angry: 'The client is furious', mess: 'The package is a mess', purr: 'Hold to purr to the client', stop: 'Stop to calm the client' },
  eye: { empty: 'Cyber eye is charging', found: (m: string) => `Shortcut found: −${m}`, already: 'Already on the shortest route', arrows: 'Orange arrows cut through alleys and squares' },

  tips: {
    back: { key: 'Stuck? Hold S to back up, then steer away', touch: 'Stuck? Hold Back, then steer away', stick: 'Stuck? Pull your thumb down to back up' },
    hack: { key: 'Hold E to hack a drone with the cyber eye, or lose them in the alleys', touch: 'Hold Hack to drop a drone, or lose them in alleys' },
    calm: { key: 'Stop and hold Q: a good purr calms anyone. Leave and you get half pay', touch: 'Stop and hold the purr button to calm the client' },
    drift: { key: 'Hold Space in a turn to drift. Drifting charges your Shift boost', touch: 'Hold Drift in a turn: drifting charges boost' },
    bikes: { key: 'Their bikes don’t fit in alleys and can’t climb roofs. Get out of sight, or ram them', touch: 'Hide in an alley or on a roof, or ram them' },
    openEye: { key: 'Hold E to hack the open eye before it cools down', touch: 'Hold Hack on the open eye before it cools down' },
    dodge: { key: 'Dodge the red circles, then hold E on the open eye', touch: 'Dodge the red circles, then hold Hack on the open eye' },
    now: { key: 'Hold E to hack it. Now', touch: 'Hold Hack. Now' },
    air: { key: 'In the air, hold E to hack the eye until it breaks', touch: 'In the air, hold Hack until the eye breaks' },
  },
  lesson: {
    steps: [
      { key: 'Hold to ride', touch: 'Hold Gas to ride', stick: 'Put your left thumb down to ride' }, { key: 'Steer along the cyan arrows into the light', touch: 'Steer with the left buttons. Follow the cyan arrows', stick: 'Slide your thumb to steer. Follow the cyan arrows' },
      { key: 'Hold it as you turn the corner', touch: 'Hold Drift as you turn the corner' }, { key: 'That drift charged your boost. Hold to use it', touch: 'That drift charged your boost. Hold Boost' },
      { key: 'Brake and stop in the pink light', touch: 'Hold Brake and stop in the pink light', stick: 'Pull your thumb down and stop in the pink light' }, { key: 'She waited all night. Stop next to her and hold to purr', touch: 'She waited all night. Stop and hold the purr button' },
    ],
    follow: { key: 'Now follow the pink arrows to your client', touch: 'Follow the pink arrows to your client' },
  },

  medals: ['No medal', 'Bronze', 'Silver', 'Gold'],
  /** short — последняя фраза условий: на телефоне подсказка стоит над кнопками, и там хватает её. */
  trials: {
    kazimierz: { name: 'Drift night', brief: `Drift through Kazimierz. Slides close together multiply. ${TRIAL_CLOCK}`, short: 'Slides close together multiply' },
    podgorze: { name: 'Mound jump', brief: `Ride over Krakus Mound and fly. Three tries, the longest counts. ${TRIAL_CLOCK}`, short: 'Three tries, the longest counts' },
    huta: { name: 'Works sprint', brief: `Ten gates through the steelworks. Mind the chimneys. ${TRIAL_CLOCK}`, short: 'Mind the chimneys' },
    old: { name: 'Traffic run', brief: `Pass cars as close as you dare. Chains multiply. ${TRIAL_CLOCK}`, short: 'Chains multiply' },
  },
  trial: {
    offer: (name: string, mark: string, medal: number, best: string) => `${name}: ${mark} for ${MEDAL[medal]}${best && `, your best is ${best}`}`, clip: (name: string, medal: number) => `${name}: ${MEDAL[medal]}`,
    top: 'Top of the mound', chain: (n: number) => `chain ${n}`, best: 'Your best so far', bestIs: (v: string) => `Best is ${v}`, fell: 'Fell, no distance', left: (n: number) => `${some(n, 'try', 'tries')} left`,
    none: 'No medal in this run', gold: 'Gold is yours', until: (medal: string, v: string) => `${medal} until ${v}`, at: (medal: string, v: string) => `${medal} at ${v}`,
    time: 'Out of time', noMedal: 'No medal this time', prize: (what: string) => `Prize: ${what}`, where: 'Your prizes are in the garage, under Looks',
  },

  finale: {
    first: 'KRAKORP sent the big one', rematch: 'Rematch', brief: 'ZOFIA: “Your refusal has arrived, courier.” Keep moving and dodge the red circles', ramp: 'Ramp', way: 'This way', wawel: 'Wawel',
    falls: 'Down it goes', hackEye: 'Hack the eye', toRamp: 'Hit the ramp', toRiver: 'Ride to the river', eyeOpen: 'Eye open: hack it', dodge: 'Dodge and keep riding',
    tear: 'Tear up the KRAKORP contract', again: 'Rematch with the OVERSEER', call: 'Call the OVERSEER out', life: '+1 life', floorIt: 'Floor it', rampTip: 'bez_imienia: “Hard-light ramp at the river. Do not brake.”',
    vistula: 'Ride to the Vistula', vistulaTip: 'No shields left. Take it over the river and finish it in the air', opened: 'Its eye is open', lastHit: 'One more hit and you’re out', hit: 'Hit',
    lost: 'Shut down', waits: 'The OVERSEER waits in the Old Town', retry: 'Ride up to the red light when you’re ready to try again', shield: 'Shield torn off', noShields: 'No shields left',
    zofia: ['That was company property.', 'Recalculating. Adding fire.', 'Courier, please. Think of the paperwork.'],
    over: 'Over the Vistula', swatted: 'Swatted', onceMore: 'Again', down: 'OVERSEER down', downAgain: 'OVERSEER down again', dawn: 'Dawn paint unlocked',
  },

  cats: {
    paczek: { name: 'Pączek', title: 'Soft landing', text: 'Sits on the parcel: cargo takes 45% less damage' }, kluska: { name: 'Kluska', title: 'Lucky charm', text: 'Once a minute keeps you in the saddle after a hard hit' },
    zurek: { name: 'Żurek', title: 'Dry paws', text: 'Wet roads and storms no longer steal your grip' }, pixel: { name: 'Pixel', title: 'Drone tease', text: 'Lures a drone away every 20 seconds' },
    ogorek: { name: 'Ogórek', title: 'Alley guide', text: 'Shortcuts stay on the map without night vision' }, kefir: { name: 'Kefir', title: 'Peacemaker', text: 'Clients calm down twice as fast, late orders wait longer' },
    sezam: { name: 'Sezam', title: 'Roof cat', text: 'Forgives botched tricks, rooftop orders pay +40%' }, szprotka: { name: 'Szprotka', title: 'Good nose', text: 'Finds the address early: +20% time on every order' },
    mruczek: { name: 'Mruczek', title: 'Night eyes', text: 'Night vision lasts longer and charges twice as fast' }, bigos: { name: 'Bigos', title: 'Brawler', text: 'Bikers fall from lighter hits and pay double' },
    neon: { name: 'Neon', title: 'Live wire', text: 'Boost slowly charges on its own' }, krolowa: { name: 'Królowa', title: 'Royal smile', text: 'Tips are half as big again' },
  },
  strays: {
    scared: (name: string) => `${name} got scared`, slowly: 'Ride up to stray cats slowly', purr: (name: string) => `Hold to purr to ${name}`, slow: 'Slow down, don’t scare the cat', joined: (name: string) => `${name} is coming with you`,
    about: (name: string, text: string, n: number, all: number) => `${name}: ${text}. Strays ${n} of ${all}`, family: (coins: string) => `The whole family is here · +${coins} to your bank`, roof: (zone: string) => `${zone}, on a roof`,
    kluska: 'Kluska pulled you back up', pixel: 'Pixel lured a drone away',
  },

  garage: {
    parts: {
      motor: { name: 'Motor', text: 'Stronger pull, higher top speed' }, tires: { name: 'Tires', text: 'More grip, especially on wet roads' }, cell: { name: 'Power cell', text: 'Boost lasts longer' },
      coil: { name: 'Drift coil', text: 'Drifts charge boost faster' }, eye: { name: 'Cyber eye', text: 'Hacks drones faster, from farther away' }, case: { name: 'Topcase', text: 'Cargo takes less damage' },
    },
    max: 'Maxed', maxAria: (name: string) => `${name}: maxed`, buyAria: (name: string, coins: string) => `Upgrade ${name} for ${coins}`, prize: 'Prize', prizeAria: (name: string, win: string) => `${name}, prize: ${win}`, stickers: (n: number, max: number) => `${n} of ${max} on`,
    crew: (seats: number, n: number, all: number, bonus: number) => `Pick ${seats} for the shift. Strays found: ${n} of ${all}, +${bonus}% to every order`, noCats: (all: number) => `Strays found: 0 of ${all}. Ride up slowly and purr`, notFound: (where: string) => `Not found yet: ${where}`,
  },
  items: {
    ember: 'Ember', vistula: 'Vistula', sakura: 'Sakura', toxic: 'Toxic', wawel: 'Wawel', mirror: 'Mirror', dawn: 'Dawn', cabaret: 'Cabaret', aurora: 'Aurora', foundry: 'Foundry', bugler: 'Bugler',
    'kit:stock': 'Stock', 'kit:cage': 'Crash bars', 'kit:aero': 'Aero', 'kit:tomcat': 'Tomcat', 'rims:stock': 'Five spoke', 'rims:turbine': 'Turbine', 'rims:disc': 'Full disc', 'rims:paw': 'Paws',
    'light:paint': 'Match paint', 'light:ice': 'Ice', 'light:rose': 'Rose', 'light:acid': 'Acid', 'light:gold': 'Gold', 'light:violet': 'Violet', 'light:prism': 'Prism',
    'sticker:paw': 'Paw', 'sticker:bolt': 'Bolt', 'sticker:fish': 'Fishbone', 'sticker:pierog': 'Pieróg', 'sticker:lantern': 'Lantern', 'sticker:mound': 'Mound', 'sticker:gear': 'Gear', 'sticker:trumpet': 'Trumpet',
  },
  /** За что дают вещи, которых нет в продаже. Стоит после двоеточия, поэтому со строчной. */
  wins: {
    dawn: 'beat the OVERSEER', cabaret: 'gold in the Kazimierz drift night', aurora: 'gold in the Podgórze mound jump', foundry: 'gold in the Nowa Huta works sprint', bugler: 'gold in the Old Town traffic run',
    'sticker:lantern': 'silver in the Kazimierz drift night', 'sticker:mound': 'silver in the Podgórze mound jump', 'sticker:gear': 'silver in the Nowa Huta works sprint', 'sticker:trumpet': 'silver in the Old Town traffic run',
  },
  kinds: { paint: (n: string) => `${n} paint`, sticker: (n: string) => `${n} sticker`, light: (n: string) => `${n} light`, rims: (n: string) => `${n} rims`, kit: (n: string) => `${n} body kit` },

  daily: {
    foe: (name: string, coins: string) => `Ghost to beat: ${name}, ${coins}`, own: 'your best run', none: 'No ghost yet. Set the first time', left: (h: number, min: number) => `New run in ${h ? `${h} h ` : ''}${min} min`, sky: (hour: string, sky: string) => `${hour}, ${sky}`,
    loading: 'Loading the board…', off: 'The shared board is not reachable here. Your runs are saved on this device', closed: (kept: boolean) => `You can race everyone’s ghosts. Your own score ${kept ? 'is' : 'will be'} kept on this device only`,
    empty: 'Nobody has ridden today. Be the first on the board', someone: 'Someone',
    /** Позывной новичка: слово и слово, вместе не длиннее 16 знаков. Дальше это просто имя, оно не переводится. */
    nick: [['Neon', 'Rainy', 'Midnight', 'Turbo', 'Rusty', 'Velvet', 'Lucky', 'Silent'], ['Paws', 'Whisker', 'Tail', 'Pierogi', 'Meow', 'Claw', 'Kitten', 'Mruczek']],
  },
  photo: { filters: ['Clean', 'Neon', 'Noir', 'Vapor', 'Film', 'Cyber eye'], moods: { smirk: 'Smirk', angry: 'Fierce', happy: 'Happy', shock: 'Shocked' }, sign: 'Neo-Kraków, CE-86' },
  sync: { live: 'Progress is shared between your devices', closed: 'Progress stays on this device' },

  dj, story, ending,
} as const;

type Same<T> = T extends string ? string : T extends (...a: infer A) => string ? (...a: A) => string : { readonly [K in keyof T]: Same<T[K]> };
export type Dict = Same<typeof en>;
