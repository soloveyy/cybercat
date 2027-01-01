# How CYBERCAT works

The whole game is a static page. When it opens, it builds the city, the scooter and the sounds from code, and then runs one
loop: read the input, move the world, draw the picture.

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

There are no audio files. The engine, tyres, wind, bells and impacts are synthesised with Web Audio (`src/core/audio.ts`).
Each district has a radio station written as notes in code, and the music gets busier during a chase
(`src/core/stations.ts`). The boss has a station of its own.

## Ghosts, replays and the daily run

The game records the ride as it happens. Your best shift becomes the ghost you can race next time (`src/game/ghost.ts`); the
brightest moments become replays with their own camera work (`src/game/replay.ts`).

The daily run takes its orders, weather and starting point from the date, so everyone gets the same shift
(`src/game/daily.ts`).
