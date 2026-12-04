# Starlight Survey

A complete, original 2D space exploration game, played in a desktop
browser from static files. Pilot the survey ship **Lanternwing**
across the Lantern Reach, a 3400 by 2200 star chart with seven worlds
worth reaching. Chart them all to complete the survey.

## The worlds

- **Emberfall** — lava world, Magma Ore
- **Tideglass** — ocean world, Brine Ice
- **Kestrel** — dune world, Sun Crystal
- **Vireo** — jungle world, Sun Crystal
- **Hollowmoon** — ice world, Brine Ice
- **Cinder Ring** — ringed world, Magma Ore
- **Aurora Gate** — an anomaly, Sun Crystal

## How to play

- **W A S D** — thrust, turn and brake
- **Mouse** — hold to steer and thrust toward the cursor
- **E (hold)** — run the scan beam; chart a nearby world
- **Space (hold)** — run the tractor beam; harvest a world's resource
- **M** — mute the sound

Fuel burns when you thrust or brake. The **Lantern Station** at the
heart of the chart refills your tanks when you park close, and three
fuel caches drift in the dark. The asteroid belt costs 12 hull a hit;
at zero hull the survey ends. Charting a world scores 500 and writes
a line to the discovery log; hauling cargo scores 10 a unit. Chart
all seven for the Survey Complete screen and a time bonus.

## Run it locally

```
node serve.ts --port 8080
```

Then open localhost:8080 in a desktop browser. All art is drawn in
code on canvas and all sound is synthesised with WebAudio; the game
loads no outside files and makes no network requests.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning and the world table
- `game/src/random.js` — seeded randomness (stars, belt, nebulae)
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised effects and ambient pad
- `game/src/world.js` — the simulation: flight, beams, hazards, score
- `game/src/render.js` — canvas drawing of the world
- `game/src/hud.js` — HUD, title screen and end screens
- `game/src/shots.js` — the four fixed screenshot scenes
- `game/src/main.js` — bootstrap and game loop
- `main.ts` — the hand-in program (copies game/ and screenshots/,
  writes dossier.json)
- `serve.ts` — the local static file server
- `shots.json` — the four screenshots and their scenes

## Hand in

```
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes the game, the screenshots and `dossier.json` into `out/`.
Running it twice into two directories produces byte-identical output.
