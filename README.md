# Starlight Survey

An original space exploration game for make.fun's "Make the best space exploration game" bounty.

You pilot the survey ship *Lanternwing* across the Lantern Reach, a 3400 × 2200 star
map with seven worlds worth reaching: the lava world Emberfall, the ocean world
Tideglass, the dune seas of Kestrel, the jungle world Vireo, the ice moon
Hollowmoon, the shattered Cinder Ring, and the humming Aurora Gate. Fly out from
Lantern Station, hold the scan beam on a world to chart it and log what you found,
then harvest its Magma Ore, Brine Ice or Sun Crystal with the tractor beam. Fuel is
the route decision: thrust burns it, the station refills it, and three fuel caches
drift in the dark — marked as gold diamonds on the star-chart minimap, which also
draws a dashed guide line to the nearest uncharted world. A beam meter above the
hint bar shows the scan lock filling or the resource left while harvesting.
Asteroids in the belt will dent your hull. Chart all seven worlds
for the survey-complete screen, with a time bonus for a fast survey.

Controls: W / ↑ thrust, A D / ← → turn, S / ↓ retro-brake, E scan, hold Space
harvest, mouse to steer and thrust toward the cursor, P pause, M mute. All art is
drawn in code on a canvas and all sound is synthesised with WebAudio — no external
assets, no network.

## Layout

- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/config.js` — every tuning number, colour and place name.
- `game/src/world.js` — the simulation (ship physics, sites, asteroids, beam state
  machine for scan/harvest, fuel, log), stepping through named phases.
- `game/src/render.js` — canvas drawing: star map, planets, ship, screens.
- `game/src/hud.js` — the HUD: top bar, discovery log, star-chart minimap, context
  hint, beam meter.
- `game/src/input.js` — keyboard and mouse intent.
- `game/src/audio.js` — WebAudio synth effects and the ambient pad.
- `game/src/random.js` — seeded random for repeatable staged scenes.
- `game/src/shots.js` — the `?shot=start|play|scan|end` screenshot scenes.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with `vendor/makefun-game.ts`.
- `serve.ts` — local static server for `game/` on http://localhost:8080.

## Run it

```
node serve.ts          # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in
```

Screenshots in `screenshots/` are fixed scenes of the real game staged by
`game/src/shots.js` through an autopilot (`?shot=` URLs listed in `shots.json`).

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/ZKCLJW/starlight-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/ZKCLJW/starlight-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
