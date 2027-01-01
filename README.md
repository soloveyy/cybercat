# CYBERCAT: Direct Delivery, No Middlemen

A 3D arcade delivery game in the browser. An orange cyber cat rides a neon maxi scooter through night-time Neo-Kraków,
picks up parcels and gets them to the client before the shift clock runs out. Drift, boost, jump off roofs, hack
corporate drones, race gangs and tame stray cats. Everything runs on the player's side: no server, no accounts, no keys.

**[Play it in your browser](https://main.d3w2sfmd0lochi.amplifyapp.com/)** (on a computer or a phone)

![The cat overtakes a truck and weaves through neon streets](screenshots/ride.webp)

To run it on your own computer you need [Node.js](https://nodejs.org) 22.12 or newer:

```bash
git clone https://github.com/soloveyy/cybercat.git
cd cybercat
npm install
npm run dev
```

Open the address it prints and choose **Start shift**. The first shift is a short riding lesson.

| Action | Keys |
|---|---|
| Ride, brake, and back up when standing still | W A S D or arrow keys |
| Boost | Shift |
| Drift, and tricks in the air | Space |
| Hack a drone | E |
| Night vision: finds shortcuts through alleys | R |
| Purr: calms clients, tames strays | Q |
| Start a race or a district trial | F |
| Photo mode | V |
| Look back | C |
| Next radio station | T |
| Sound on or off | M |
| Pause | Esc |

On a phone, hold it sideways: the arrows on the left steer, and Gas, Brake, Drift and Boost are on the right. Drift and
Boost keep the gas on, so one thumb is enough for all of them. When the scooter stands still, Brake turns into Back. If you prefer a joystick, switch to it in the settings.

The game speaks **English, Polish and Ukrainian**. It starts in the language of your browser, or in English if it does not
know that one, and you can switch in the settings at any moment, even in the middle of a shift.

## What is in the city

![A delivery at 105 km/h through Kazimierz](screenshots/delivery.jpg)

- **Four districts** with their own buildings, light and rules: Old Town pays double for near misses, Kazimierz for
  drifts, Podgórze for tricks, and orders in Nowa Huta pay 25% more.
- **KRAKORP**, the corporation that wants a cut. Its drones hunt with searchlights and hit with EMP; its guards chase on
  bikes.
- **A story with choices**, and a finale against OVERSEER 01, a drone the size of a bus, that ends in a jump across the Vistula.
- **Voices**: DJ Midnight comments on your ride over the radio, and the six characters of the story speak their lines.
  The voices are in English; the captions follow the language of the game.
- **Three rival gangs** to race, **four district trials** with medals, and a **daily run** with the same orders and weather
  for everyone.
- **Twelve stray cats** to find and tame. Two of them ride along and help, each in its own way.
- **A living street**: trams, barges, traffic jams, crashes, and passers-by who grumble at you in Polish, or in Ukrainian if
  you play in Ukrainian. The grumbling is text only and family-friendly. The uncensored option for adults is
  visible in the settings but switched off for now.
- **Falls that hurt**: hit something hard and the cat flies off the scooter, and the parcel suffers.
- **Replays** of the best moments of a shift, and a photo mode with six filters.

![OVERSEER 01 opens its eye above the street](screenshots/overseer.jpg)

Deliveries pay in catcoins, and catcoins go into the garage: six upgrades, paint, body kits and stickers.

![The garage](screenshots/garage.jpg)

## How it is made

[Three.js](https://threejs.org), TypeScript and Vite, with [Rapier](https://rapier.rs) for collisions and falls. The city,
the scooter, the cat, the engine, most sound effects and all the radio music are made by code when the game starts. The
only ready-made files are the cat's portraits and the recordings in `public/audio`: the voices and six sound effects, made
with [ElevenLabs](https://elevenlabs.io). For the details, read [How CYBERCAT works](docs/how-it-works.md).

| Path | What it does |
|---|---|
| `src/main.ts` | Runs the game: menu, settings, shift, pause, garage, photo mode, replay and results |
| `src/config.ts` | City grid and colours |
| `src/player/vehicle.ts` | Riding model: grip, drift, boost, jumps |
| `src/player/pcat.ts`, `cat.ts` | The CE-86 scooter and the cat |
| `src/physics/` | Collisions, falls and street clutter |
| `src/world/` | Buildings, signs, landmarks, traffic, trams, people and weather |
| `src/game/orders.ts` | Orders, routes and payment |
| `src/game/drones.ts`, `guards.ts`, `rivals.ts` | Everyone who gets in the way |
| `src/game/story.ts`, `finale.ts`, `ending.ts` | Story, boss fight and endings |
| `src/game/daily.ts`, `ghost.ts`, `replay.ts` | Daily run, ghost rider and replays |
| `src/core/audio.ts`, `stations.ts` | Engine, effects and five radio stations |
| `src/core/voice.ts`, `samples.ts` | Voices, and loading of recorded sounds |
| `src/i18n/` | Every word the player sees, in three languages. `en-story.ts` holds what DJ Midnight and the characters say |
| `src/game/street.ts` | What the street shouts, in Polish and Ukrainian |
| `scripts/` | Records voices and effects with ElevenLabs, draws the catcoin sign |
| `src/render/` | Reflections, glow, camera and automatic resolution |

Comments in the code are in Russian.

### Recording the voices

The game does not need a key: the recordings are already in the repository. After you change an English line in
`src/i18n/en-story.ts`, record it again with your own ElevenLabs key, kept in an `.env` file outside the project. You also need
`ffmpeg`.

```bash
ELEVENLABS_ENV=/path/to/.env npm run voices
```

Only new and changed lines are recorded. Add `-- --dry` to see the cost first, or `-- --check` to run speech recognition over
the recordings and list the lines that sound different from the text. Until a line is recorded, the game shows its text and
plays the old synthesised blips.

## Publishing

`npm run build` puts the finished game in `dist`, about 10 MB; 4 MB of that are
recordings, which load one by one as they are needed. Copy that folder to any web host; it works from any address,
including a folder within a site. `npm run preview` shows the finished game on this computer first. The live game runs on
AWS Amplify, which rebuilds it after every push to `main`.

Progress is kept in the browser. The shared daily leaderboard and progress across devices only work where the game is
opened as a Claude artifact; everywhere else the daily run keeps your own results on your device.

## Rights

This repository has no open-source licence. You are welcome to read the code and run the game on your own computer. Please
ask before you reuse the code, or publish the game, the cat or the artwork somewhere else.

Made by others, under their own licences: Three.js (MIT), Rapier (Apache 2.0) and the Tektur typeface (SIL OFL 1.1).
