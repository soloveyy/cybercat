/**
 * Радио и сюжет по-английски. Эти фразы ещё и записаны голосами: запись ищется по самому тексту
 * (core/voice-id.ts), поэтому после правки её надо сделать заново: npm run voices. То же в pl-story.ts и uk-story.ts.
 */

/** DJ Midnight ведёт все четыре станции. Реплики короткие: их читают на ходу. */
export const dj = {
  start: ['Midnight here. Neon on the roofs, a cat on the road. Let’s work.', 'Good evening, night shift. The orange scooter is out again.', 'This is Midnight. Keep the volume up and the parcels dry.'],
  old: ['Hejnał FM. The bugler stops mid-note. Seven hundred years and nobody fixed it.', 'Old Town on the dial. Watch the taxis, they don’t watch you.'],
  kazimierz: ['Piwnica Radio, from a cellar with one lamp and three clarinets.', 'Kazimierz. Narrow streets, wide sleeves, late breakfast.'],
  podgorze: ['Kopiec FM. We put the antenna on the mound. The mound did not agree.', 'Podgórze. Look at the river, then look at the road again.'],
  huta: ['Kombinat 1949. Yes, that sound is the music.', 'Nowa Huta. The furnace keeps time tonight.'],
  trick: ['Someone just flipped a scooter over my antenna. Respect.', 'The cat is upside down. The cat is not upside down. Ten points.', 'Callers say a scooter was flying. Callers were sober.'],
  drift: ['Hear those tyres? That’s art. Wet art.', 'That corner had paint on it. Had.', 'Sideways is also a direction, people.'],
  near: ['Three taxis just filed the same complaint. Nice riding.', 'Between two cars there is always room for one cat.'],
  fall: ['Ouch. We heard that in the studio.', 'Eight lives left. I’m counting.', 'The scooter is fine. The dignity is under inspection.'],
  late: ['A client just called me about their soup. Hurry up, Rudy.', 'Somebody’s dinner is late. This next one is for them.'],
  cold: ['A moment of silence for that order.', 'Cold pierogi. The saddest thing I’ve reported all week.'],
  fast: ['Delivered before the kettle boiled. KRAKORP needs four hours for that.', 'That was fast. I haven’t even finished the jingle.'],
  purr: ['Reports of loud purring. The client is crying, in a good way.', 'Half engine, half cat. Works every time.'],
  chase: ['Drones over the roofs. If you’re orange, turn somewhere.', 'KRAKORP is in the air. Speeding this one up for you.'],
  clear: ['Sky is clear. Breathe out.', 'And the drones have lost a cat. Again.'],
  bikes: ['Black motorbikes on the street. Corporate plates. Take the alleys.', 'Security is out on two wheels. They hate stairs and cats.'],
  busted: ['They got the cat. Fined and released, like all of us.', 'Caught. The fine goes to their Christmas party.'],
  boss: ['Something huge is jamming us. Ride, cat, r—', 'Midnight to Rudy: it is the size of a tram. Look up.'],
  win: ['It’s down. IT’S DOWN. I need a new microphone.'],
  race: ['And the courier takes it! No cup, sorry. We sold the cup.', 'First place goes to the one with whiskers.'],
  last: ['Last place. Still faster than corporate delivery.'],
  cat: ['A stray has found a job tonight. Welcome to the night shift.', 'One more cat off the street. Well, on the street, but employed.'],
  storm: ['Thunder. The drones hate it. I love it.', 'Storm over the city. Tall buildings, please take turns.'],
  fog: ['Fog so thick I can’t see my own ratings.', 'Fog tonight. If you have a cyber eye, use it.'],
  night: ['Going out to everyone who sees in the dark.'],
  swear: ['Pedestrians report an orange blur. I can’t repeat the rest.', 'Our switchboard learned four new words. All of them about you.'],
  jam: ['Crash downtown, the street is closed. For cars. I said for cars.', 'Two drivers, one lane, zero insurance. Take the detour.'],
  tram: ['Trams have right of way. Trams also have forty tonnes.', 'Tram on the line. It does not steer, it does not brake, it does not care.'],
  trial: ['New record on the wall! I’ll write it down if I find a pen.', 'Local legend status: pending. Paint status: yours.'],
  idle: [
    'Advert: KRAKORP Prime. Tomorrow, maybe. Triple the price, definitely.', 'Lost: one umbrella, neon pink. Found: eleven umbrellas, neon pink.', 'The river tram captain says hello. He says it to everyone, slowly.',
    'Weather: wet. Tomorrow: wet, with a chance of wet.', 'If you see a white cat on the Rynek, bow. She keeps records.', 'Pani Halina on the 47th floor asks for salt. Just salt. Anyone?',
    'You’re listening to Midnight on every frequency they forgot to buy.', 'Studio cat ate the playlist. We go on instinct now.', 'A tip from a caller: the alleys behind the market are dry. Drier.', 'Reminder: the bugler, the dragon and the trams all start at midnight.',
  ],
} as const;

/**
 * Сюжетные клиенты. sign — короткое имя для звонка, call — что говорят по телефону, lines — все реплики:
 * какие из них прозвучат после каких решений, выбирает game/chapters.ts по номерам. note — что изменилось, может быть пустым.
 */
export const story = {
  halina: {
    name: 'Pani Halina', sign: 'Pani Halina', item: 'grandma’s recipe book', call: '47th floor, kochanie. And please, no drones near my balcony.',
    lines: ['You brought it yourself? KRAKORP wanted forty percent and my fingerprints.', 'My grandson hid a drive between the pages. People in grey coats keep asking about it.', 'You have honest whiskers. Will you hold on to it for me?'],
    choices: [
      { text: 'I’ll keep it safe', reply: 'Good boy. Here, for petrol. And eat something, you’re all circuits.', note: 'You have the drive' },
      { text: 'I only deliver parcels', reply: 'Sensible. Sad, but sensible. Take the tip anyway.', note: '' },
    ],
  },
  hacker: {
    name: 'bez_imienia', sign: 'bez_imienia', item: 'a box of old modems', call: 'Skyway roof. Come up the ramp. Smile for no cameras.',
    lines: ['So you’re the cat with the drive. Halina’s grandson was my partner.', 'Halina says you left the drive on her table. I had to climb 47 floors for it.', 'It holds the routing key for every drone in Kraków. One key, one try.', 'I can blind the whole grid for a while. Or I can teach your eye a new trick.'],
    choices: [
      { text: 'Blind the grid', reply: 'Lights out, KRAKORP. Two minutes of quiet sky. Ride.', note: 'Drones are blind for 2 minutes' },
      { text: 'Upgrade my eye', reply: 'Hold still. This will feel like licking a battery.', note: 'Cyber eye upgraded' },
    ],
  },
  smok: {
    name: 'Professor Smok', sign: 'Professor Smok', item: 'dragon-grade plasma', call: 'My fire has been running on a subscription. End this indignity.',
    lines: ['Eight hundred years I guard this hill, and now my flame has a monthly fee.', 'With your plasma I can burn without a licence. Tourists will weep. Lawyers too.', 'The question is how brightly, my small orange colleague.'],
    choices: [
      { text: 'Burn the whole sky', reply: 'HA! Take the gold off my scales. You’ve earned the colour.', note: 'Wawel gold paint unlocked' },
      { text: 'Keep it cosy', reply: 'Wise. A warm cave outlives a famous one. Your fee, with interest.', note: '' },
    ],
  },
  boris: {
    name: 'Boris', sign: 'Boris', item: 'an envelope, already opened', call: 'Relax. If I wanted to rob you, you’d be walking.',
    lines: ['The Syndicate pays me per scratch on your topcase. Nice topcase, by the way.', 'Then I saw the dragon last night. Haven’t seen this city look up in years.', 'But word is you don’t cheat, and you don’t scare. That’s rare on these streets.', 'I could call my riders off. Or you pay me nothing and we settle it on the road.'],
    choices: [
      { text: 'Call them off, brother', reply: 'Done. Half of them were scared of you anyway.', note: 'Gangs attack less often' },
      { text: 'See you on the road', reply: 'Ha! Here’s a deposit. I’ll win it back.', note: 'Gangs attack more often' },
    ],
  },
  nowak: {
    name: 'Inspector Nowak', sign: 'Inspector Nowak', item: 'evidence, still ticking', call: 'Bring it fast and don’t stop at the lights. That’s an order. Unofficially.',
    lines: ['Defused. Eleven seconds left. I need a quieter job.', 'This box came from inside KRAKORP. They were going to blame couriers like you.', 'They say a boy stole their drone key. You ride everywhere, cat. Know his name?'],
    choices: [
      { text: 'Never met him', reply: 'Thought so. I’ll write that you were very unhelpful. Go, they’re already circling.', note: '' },
      { text: 'Halina’s grandson', reply: 'Hm. I hoped you’d lie to me. The reward is yours.', note: '' },
    ],
  },
  zofia: {
    name: 'ZOFIA, KRAKORP dispatch', sign: 'ZOFIA', item: 'a sealed contract', call: 'Courier CE-86. Your presence is requested. Refusal has been scheduled for later.',
    lines: ['Courier CE-86. You cost this company eleven percent in one quarter.', 'You gave us the boy. That was efficient. I respect efficiency.', 'You protected people who could not pay you. I have no field for that value.', 'I am authorised to offer you a salary. No drones, no chases. We take thirty percent.'],
    choices: [
      { text: 'Direct delivery. No middlemen', reply: 'Noted. Creating field: “dignity”. The hunt will continue, courier. So will the tips.', note: 'Mirror paint unlocked' },
      { text: 'Where do I sign?', reply: 'Welcome to the family. Please stop purring, it is not in your contract.', note: 'No more drones, 30% commission' },
    ],
  },
} as const;

/** Фильм в конце: чем обернулись решения кота. */
export const ending = {
  free: {
    quiet: 'Neo-Kraków, a few minutes before dawn. For the first time in nine years the sky is quiet.',
    flameBig: 'Professor Smok burns without a licence. The lawyers stopped climbing the hill.', flameSmall: 'Professor Smok keeps a small warm fire. The queue for tea goes around the hill.',
    driveKept: 'Pani Halina’s grandson is back. He eats soup and says nothing about drives.', driveLeft: 'Pani Halina still cooks for two. The drive is gone, the second plate is not.',
    boyTold: 'The boy from the case file is out on bail. He doesn’t order delivery anymore.', boySafe: 'Inspector Nowak closed the case. “The courier was very unhelpful.” It hangs in a frame.',
    borisFriend: 'Boris rides next to you now. He still says he’d win.', borisRival: 'Boris lost the rematch. And the one after it. He calls it a series.',
    street: 'KRAKORP lost the sky. You kept the street.',
    title: 'Direct delivery. No middlemen', note: 'Thanks for riding, courier. The city still needs you.',
  },
  corp: {
    desk: 'Employee CE-86. Eleven deliveries a day, zero complaints. The cat has a desk now.', prices: 'On Monday delivery prices went up by a third. Nobody asked the cat.',
    halina: 'Pani Halina cancelled her order. She said she would wait for the old courier.',
    borisFriend: 'Boris saw the new badge and said nothing. That was worse than losing.', borisRival: 'Boris saw the new badge and laughed for a whole minute. Then he stopped.',
    sky: 'The sky is full of drones, and not one of them follows you. The contract can still be torn up.',
    title: 'Employee of the month', note: 'Find the red light in the Old Town to tear up the contract.',
  },
} as const;
