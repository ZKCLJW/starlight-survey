// Starlight Survey — fixed screenshot scenes.
//
// One job: build the four deterministic scenes the screenshot tool
// captures, selected by the page's shot query parameter. Each scene
// sets the game state outright — ship, charted worlds, score, cargo,
// log and beam — then freezes the simulation so the frame the tool
// captures is exactly the scene described. The scene is reported
// through window.__shotState once it has been drawn.

import { RESOURCES } from './config.js';
import { addLog, startRun } from './world.js';

/** Chart a world outright, with a log line stamped at the given time. */
function chartAt(g, id, at) {
  const world = g.worlds.find((x) => x.id === id);
  if (world === undefined) return;
  world.charted = true;
  world.scanProgress = 0;
  g.chartedCount += 1;
  g.elapsed = at;
  const resource = RESOURCES[world.resource];
  addLog(g, `Charted ${world.name} — ${world.blurb}; ${resource.name} surveyed.`);
}

/** Point a live scan beam at a world, part-way through its sweep. */
function scanning(g, id, progress, shipX, shipY) {
  const world = g.worlds.find((x) => x.id === id);
  if (world === undefined) return;
  world.scanProgress = progress;
  g.scan = { worldId: id, progress };
  g.beam = { kind: 'scan', x: world.x, y: world.y, progress };
  g.ship.x = shipX;
  g.ship.y = shipY;
  g.ship.vx = 0;
  g.ship.vy = 0;
  g.ship.angle = Math.atan2(world.y - shipY, world.x - shipX);
}

/** The title screen, ship parked by the station, station off-centre. */
function sceneTitle(g) {
  g.screen = 'title';
  g.elapsed = 0;
  g.ship.x = 1250;
  g.ship.y = 800;
  g.ship.vx = 0;
  g.ship.vy = 0;
}

/** Mid-play: two worlds charted, a scan running on Tideglass. */
function scenePlay(g) {
  startRun(g);
  chartAt(g, 'emberfall', 41);
  chartAt(g, 'kestrel', 88);
  g.elapsed = 95;
  g.score = 1868;
  g.cargo = { ore: 36, ice: 0, crystal: 50 };
  addLog(g, 'Fuel cache recovered — tanks topped up.');
  scanning(g, 'tideglass', 0.55, 1560, 540);
  g.screen = 'play';
}

/** A deeper survey: four worlds charted, the Aurora Gate mid-scan. */
function sceneScan(g) {
  startRun(g);
  chartAt(g, 'emberfall', 38);
  chartAt(g, 'tideglass', 96);
  chartAt(g, 'kestrel', 151);
  chartAt(g, 'vireo', 196);
  g.elapsed = 210;
  g.score = 3468;
  g.cargo = { ore: 36, ice: 60, crystal: 50 };
  addLog(g, 'Fuel cache recovered — tanks topped up.');
  scanning(g, 'aurora', 0.7, 3150, 905);
  g.screen = 'play';
}

/** The finished survey: all seven worlds charted, final tally up. */
function sceneEnd(g) {
  startRun(g);
  chartAt(g, 'emberfall', 33);
  chartAt(g, 'tideglass', 71);
  chartAt(g, 'kestrel', 104);
  chartAt(g, 'vireo', 122);
  chartAt(g, 'hollowmoon', 138);
  chartAt(g, 'cinder', 152);
  chartAt(g, 'aurora', 165);
  g.elapsed = 145;
  g.score = 6599;
  g.timeBonus = 2046;
  g.finalScore = 8645;
  g.hull = 30;
  g.fuel = 62;
  g.cargo = { ore: 114, ice: 104, crystal: 89 };
  g.ship.x = 2400;
  g.ship.y = 1350;
  g.ship.vx = 0;
  g.ship.vy = 0;
  g.ship.angle = -Math.PI / 2;
  g.screen = 'complete';
}

const SCENES = { title: sceneTitle, play: scenePlay, scan: sceneScan, end: sceneEnd };

/**
 * Build one of the named scenes into g, freeze the simulation, and
 * return the small summary the screenshot tool records.
 */
export function applyShotScene(g, name) {
  const build = SCENES[name] ?? SCENES.title;
  build(g);
  g.frozen = true;
  return {
    shot: name,
    screen: g.screen,
    score: Math.round(g.score),
    charted: g.chartedCount,
    cargo: {
      ore: Math.floor(g.cargo.ore),
      ice: Math.floor(g.cargo.ice),
      crystal: Math.floor(g.cargo.crystal),
    },
  };
}
