/**
 * Что говорят вслух клиенты, охрана и банды. Совет про груз спрятан в самой реплике, поэтому подсказки рядом нет:
 * soup — не разлить, glass — беречь от ударов, bomb — ехать быстрее 40, fuel — не врезаться, mad и mess — помурлыкать.
 * Сразу после текста меняется и запись: npm run voices.
 */
export const says = {
  clients: {
    halina: {
      plain: 'Follow the pink arrows, dear. I’ll be at the window.', soup: 'It’s filled to the brim, dear. Gentle turns, please.', glass: 'It’s fragile, dear. Every bump costs triple.',
      bomb: 'It’s ticking, dear. Stay above forty.', fuel: 'The fumes make you fast, dear. Just don’t crash.', late: 'You’re late, dear. Come and purr, and I’ll forgive you.', cold: 'Too late, dear. I’ve gone to bed.',
      fast: 'Already? The kettle isn’t even on!', glad: 'Thank you, dear. You’re a treasure.', mad: 'I’ve been waiting and waiting! Stop and purr, now.', mess: 'Oh, look at this box! You’d better purr.',
      calm: 'Oh, what a purr. All is forgiven.', sulk: 'No purr, no tip. Half the money, dear.',
    },
    hacker: {
      plain: 'Pink arrows. My signal. Follow them.', soup: 'Liquid cargo. No drifting, no jumps.', glass: 'Fragile hardware. One bump, triple damage.',
      bomb: 'It ticks. Drop below forty and it reboots. Loudly.', fuel: 'The fumes give free boost. Don’t hit anything.', late: 'Time’s out. There’s a back door: come and purr.', cold: 'Connection closed. Order deleted.',
      fast: 'Faster than my internet. Respect.', glad: 'Package received. You were never here.', mad: 'You’re lagging, cat. Stop and purr.', mess: 'This package is corrupted. Purr to repair.',
      calm: 'Purr accepted. Errors cleared.', sulk: 'No purr, no access. Half pay.',
    },
    smok: {
      plain: 'Pink arrows, little one. Even a dragon can follow them.', soup: 'It sloshes, little one. Ride softly.', glass: 'Fragile! I once broke a whole castle. Mind the bumps.',
      bomb: 'It ticks. Ride faster than forty and it stays calm.', fuel: 'The fumes will push you like a dragon’s breath. Do not crash.', late: 'I have waited centuries. Come and purr, little one.', cold: 'Too late. I have fallen asleep again.',
      fast: 'Quicker than a knight running away!', glad: 'Thank you, little one. My cave is cosy again.', mad: 'I am heating up, little one. Stop and purr.', mess: 'Did a knight sit on this box? Purr, quickly.',
      calm: 'Ah, a purr. My fire goes out.', sulk: 'No purr? Then half the treasure.',
    },
    dj: {
      plain: 'Pink arrows, night rider. They lead to my studio.', soup: 'Smooth ride, please. This one spills.', glass: 'Fragile, night rider. Each bump hits three times.',
      bomb: 'Hear that beat? It ticks. Stay above forty.', fuel: 'Free boost from the fumes. Just no drum solo on a wall.', late: 'You missed the beat. Come and purr, we’ll remix it.', cold: 'Show’s over. The order went cold.',
      fast: 'What a tempo! Faster than my drummer!', glad: 'Thanks, night rider. This song is for you.', mad: 'So much silence on air! Stop and purr into the mic.', mess: 'This box is out of tune. Purr, and we’re good.',
      calm: 'Now that’s a bass line. Forgiven.', sulk: 'No purr, no applause. Half pay.',
    },
    barista: {
      plain: 'Route ready. Please follow the pink arrows.', soup: 'Warning: liquid. Do not drift. Do not jump.', glass: 'Warning: fragile. Each bump counts three times.',
      bomb: 'Warning: ticking. Keep your speed above forty.', fuel: 'Fumes detected. Boost is free. Crashing is not.', late: 'You are late. Purring may fix this error.', cold: 'Order cancelled. The coffee is now iced.',
      fast: 'Delivery time: incredible. Extra foam for you.', glad: 'Delivery complete. Enjoy your coffee.', mad: 'My steam is rising. Please stop and purr.', mess: 'Damage found. Insert purr to continue.',
      calm: 'Purr accepted. Steam pressure: normal.', sulk: 'No purr found. Paying fifty percent.',
    },
    boris: {
      plain: 'Pink arrows, rookie. I’d be there already.', soup: 'Don’t spill it, rookie. I never do.', glass: 'It’s fragile. Every bump costs you triple.',
      bomb: 'It’s ticking. Scared? Then stay above forty.', fuel: 'The fumes push you. Crash, and it all goes boom.', late: 'Late! Come and purr, and I won’t tell anyone.', cold: 'Too slow, rookie. I delivered it myself.',
      fast: 'Hm. Not bad. For a rookie.', glad: 'Fine, you made it. Don’t get proud.', mad: 'My whiskers went grey! Stop and purr.', mess: 'Did you play football with it? Purr, now.',
      calm: 'Good purr. Who taught you? Me, probably.', sulk: 'No purr, rookie? Half pay.',
    },
    nowak: {
      plain: 'Follow the pink arrows. It’s the official route.', soup: 'Liquid evidence. Gentle turns, courier.', glass: 'Fragile. Every bump goes on record, three times.',
      bomb: 'It ticks. Just this once, ride faster than forty.', fuel: 'Volatile cargo. Boost, yes. Crash, no.', late: 'You’re late. Purr on arrival and I’ll close the case.', cold: 'Case closed. The order went cold.',
      fast: 'So fast I should write you a ticket. Well done.', glad: 'Everything in order. Thank you, courier.', mad: 'I have some questions, courier. Stop and purr.', mess: 'Who did this to the box? Purr. That’s an order.',
      calm: 'A convincing purr. Case closed.', sulk: 'No purr. Half pay, for the record.',
    },
    grandma: {
      plain: 'Follow the pink arrows, kitten! Grandma’s waiting.', soup: 'Don’t spill it, kitten! And no jumping!', glass: 'It’s fragile! Bump it and you pay three times.',
      bomb: 'It’s ticking! Faster than forty, kitten, go, go!', fuel: 'Those fumes make the scooter fly! Just don’t crash.', late: 'Late! Come over here and purr, kitten.', cold: 'Too late, kitten. I cooked dinner myself.',
      fast: 'So quick! My exosuit is jealous.', glad: 'Good kitten! Take a biscuit too.', mad: 'My exosuit is rusting here! Stop and purr.', mess: 'What did you do to my box? Purr, this minute!',
      calm: 'Oh, that’s lovely. Come by for dinner.', sulk: 'No purr, no biscuits. Half pay.',
    },
    piwnica: {
      plain: 'Pink arrows lead to the club. Back door, cat.', soup: 'Dance floor rule: no spilling. Easy on the turns.', glass: 'Fragile! One bump costs like three.',
      bomb: 'That ticking isn’t our beat. Stay above forty.', fuel: 'The fumes give you boost. Leave the crash to the drums.', late: 'The band is waiting. Come and purr, we’ll fix it.', cold: 'We’re closed. The order went cold.',
      fast: 'Wow, before the first song ended!', glad: 'Thanks, cat. You’re on the guest list.', mad: 'The whole band is angry. Stop and purr.', mess: 'Who danced on this box? Purr, cat.',
      calm: 'What a voice! You should sing here.', sulk: 'No purr, no ticket. Half pay.',
    },
    twins: {
      plain: 'Pink arrows! Yes, pink! Follow them!', soup: 'Don’t spill it! We’re sharing!', glass: 'It’s fragile! Three times fragile!',
      bomb: 'It’s ticking! It wasn’t us! Stay above forty!', fuel: 'It makes you faster! Just don’t crash!', late: 'You’re late! Purr for us. Twice.', cold: 'Too late! We ate at grandma’s.',
      fast: 'That was so fast! Do it again!', glad: 'Thank you! Thank you! One from each of us.', mad: 'We’re angry! Both of us! Stop and purr!', mess: 'It’s all squashed! Purr for two!',
      calm: 'He’s so fluffy! We forgive you!', sulk: 'No purr? Then half. We can count!',
    },
    captain: {
      plain: 'Set course by the pink arrows, sailor.', soup: 'Calm waters, sailor. Don’t spill a drop.', glass: 'Fragile load. Every bump counts as three.',
      bomb: 'It’s ticking, sailor! Full ahead, above forty!', fuel: 'Fumes in the engine room. Fast, but no shipwreck.', late: 'The river won’t wait, but I will. Come and purr.', cold: 'The ship has sailed. Order cancelled.',
      fast: 'Full speed ahead! Well done, sailor!', glad: 'Safe in harbour. Thank you, sailor.', mad: 'There’s a storm coming, sailor. Stop and purr.', mess: 'This box went through a storm. Purr, sailor.',
      calm: 'Calm water again. Good cat.', sulk: 'No purr? Half rations, sailor.',
    },
    basement: {
      plain: 'Shh. Pink arrows. Don’t tell anyone.', soup: 'Shh. It splashes. No sharp turns.', glass: 'Careful. It’s fragile. A bump costs triple.',
      bomb: 'It ticks. That’s normal. Just stay above forty.', fuel: 'It pushes you forward. Just don’t hit anything.', late: 'I’m still here. In the dark. Come and purr.', cold: 'Too late. I was never here.',
      fast: 'So fast? Did anyone follow you?', glad: 'Good. You saw nothing.', mad: 'I sat in the dark for an hour. Stop and purr.', mess: 'It’s crushed. Did they find you? Purr.',
      calm: 'Nice. Now purr quieter.', sulk: 'No purr? Half. And forget this door.',
    },
  },
  guard: {
    start: ['Stop! KRAKORP security!', 'Hey, cat! Pull over!'], backup: 'Send backup! He’s fast!', hit: 'Gotcha, furball!', down: 'Ow! My motorbike!', lost: 'Where did he go? He was right here!', busted: 'End of the road. That’s a fine, courier.',
  },
  /** want — налетели за посылкой, won — они выиграли гонку, lost — проиграли. Насмешка перед стартом — в race.taunts. */
  gangs: {
    magpies: { want: 'Shiny parcel! It’s ours!', won: 'Told you. Shiny things are ours.', lost: 'Fine, keep the shiny one.' },
    rats: { want: 'Hand over the box, cat!', won: 'Huta wins. As always.', lost: 'Impossible. Check his engine!' },
    dragons: { want: 'We smell a parcel, kitten!', won: 'Too hot for you, kitten?', lost: 'Our fire went out. Well ridden.' },
  },
  /** ZOFIA в начале погони с боссом и bez_imienia у рампы. Остальные реплики ZOFIA — в finale.zofia. */
  boss: { zofia: 'Your refusal has arrived, courier.', hacker: 'Hard-light ramp at the river. Do not brake.' },
};
