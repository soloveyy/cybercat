# How CYBERCAT works

The whole game is a static page. When it opens, it builds the city, the scooter and most of the sounds from code, and then runs
one loop: read the input, move the world, draw the picture.

## The city

Neo-Kraków stands on a square grid: roads every 84 metres, nine in each direction, with the market square in the middle and
the Vistula to the south (`src/config.ts`, `src/world/city.ts`). The district decides what gets built on a block, which neon
it carries and what colour its street lamps are (`src/world/district.ts`).

Facades are not textures. A shader draws the windows, shop interiors and neon edges for every building, so a whole street
stays cheap to draw (`src/world/facade.ts`). Small parts that share a material are merged into one mesh
(`bake` in `src/core/geo.ts`).

The usual route follows the streets (`src/world/map.ts`). Night vision searches a fine grid of the city instead, so it finds
ways through alleys and squares (`src/world/paths.ts`, `src/game/vision.ts`).

## Riding

The scooter does not use the physics engine. It has its own model with a fixed step of 1/120 of a second, so it rides the
same on any screen (`src/player/vehicle.ts`). Grip works as friction against sideways motion. A drift lowers that grip, and
the slide charges the boost. Wet asphalt, slopes, upgrades and drone hits all change the same few numbers.

## Collisions and falls

[Rapier](https://rapier.rs) handles everything solid: buildings, cars, posts, cones and crates (`src/physics/world.ts`).
While the cat rides, an invisible double of the scooter pushes street clutter aside. After a hit at about 50 km/h or more,
the scooter and the cat become loose bodies: the cat tumbles as a set of jointed parts, the first moments play in slow
motion, and then it is put back on the saddle.

## The picture

- **Wet asphalt.** The city is drawn a second time, mirrored in the road, and the ground shader mixes that picture in where
  the asphalt is wet (`src/render/reflection.ts`, `src/world/ground.ts`).
- **The lens.** One final pass adds speed blur, colour fringes, night vision and the photo filters
  (`src/render/pipeline.ts`).
- **Smoothness.** When frames take too long, the game lowers the resolution, and raises it again when there is room. Phones
  start with lighter graphics.

## Sound

The engine, tyres, wind, bells and most effects are synthesised with Web Audio (`src/core/audio.ts`). Each district has a
radio station written as notes in code, and the music gets busier during a chase (`src/core/stations.ts`). The boss has a
station of its own.

Two things are recorded, with ElevenLabs: the voices of DJ Midnight and the story characters, and six effects (meow, purr,
hiss, glass, crash and thunder). The files are in `public/audio` and load during the ride, just before they are needed
(`src/core/samples.ts`). If a file is missing, the game falls back to the synthesised sound, and dialogue to its typed text
with blips.

Only one voice speaks at a time (`src/core/voice.ts`). A character can cut DJ Midnight off, but he never interrupts anyone,
himself included; the biggest news waits until he is free. The music gets quieter while someone speaks, a pause stops the
voice in mid-word, and skipping a line silences it.

The name of a recording is calculated from the words themselves (`src/core/voice-id.ts`). Change the text, and the old
recording no longer matches it, so a voice can never say something the text does not. The voices are always English: in
Polish and Ukrainian the caption is a translation, and the recording is still found by the English line.

## Three languages

Every word the player sees lives in a dictionary in `src/i18n`: `en.ts`, `pl.ts` and `uk.ts`, with the story and the radio in
separate files. The English dictionary sets the shape and the other two must match it, so a missing line breaks the build
instead of showing up empty. Sentences with numbers are functions, which lets each language pick its own word forms and word
order. Fixed texts in `index.html` carry a key, and the build stops at a key the dictionary does not know.

Language never touches the game itself. Orders, saves, ghosts and the daily run keep keys and numbers and turn them into words
only when they are shown. That is why a switch in the middle of a shift changes the words and nothing else.

The catcoin sign next to every price is a letter of its own in a tiny font, drawn by `scripts/coin.mjs`. It can stand in any
text, in any language, and takes the colour and size of the words around it.

## Ghosts, replays and the daily run

The game records the ride as it happens. Your best shift becomes the ghost you can race next time (`src/game/ghost.ts`); the
brightest moments become replays with their own camera work (`src/game/replay.ts`).

The daily run takes its orders, weather and starting point from the date, so everyone gets the same shift
(`src/game/daily.ts`).
