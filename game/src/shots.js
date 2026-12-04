// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by a simple autopilot (turn
// toward the next uncharted site, brake into scan range, hold the beam, harvest what
// is left, detour home when fuel runs low, sidestep asteroids), so the frame is what a
// real survey looks like and the same seed always gives the same frame.
//
// Shape of the module: the autopilot is a planner plus an executor — `planJob` picks
// the one job for this step (dodge, refuel, scan, harvest, or idle) and `autopilot`
// turns the plan into an input object — and the scenes are a dispatch table of
// runners, one per shot name, each returning the screen to draw and the best score.
import { HARVEST, SCAN, STEP, STATION } from './config.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The scenes, with their run length and their stop conditions. */
const SCENES = {
  start: { seconds: 6 },
  play: { seconds: 400, targetScans: 2, minLock: 0.3 },
  scan: { seconds: 500, targetScans: 4, targetCargo: 20 },
  end: { seconds: 900 },
};

/** A blank input object: the autopilot fills in what this step needs. */
function blankInput() {
  return { thrust: false, turn: 0, brake: false, scan: false, harvest: false, mouse: { x: 0, y: 0, down: false } };
}

/** Wrap an angle difference into (-PI, PI], taking the short way round. */
function angleDiff(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** The nearest rock and its edge distance from the ship. */
function nearestRock(state) {
  const ship = state.ship;
  let rock = null;
  let rockD = Infinity;
  for (const a of state.asteroids) {
    const d = Math.hypot(ship.x - a.x, ship.y - a.y) - a.r;
    if (d < rockD) {
      rockD = d;
      rock = a;
    }
  }
  return { rock, distance: rockD };
}

/** The nearest site passing `predicate`, with its edge distance from the ship. */
function nearestJobSite(state, predicate) {
  const ship = state.ship;
  let target = null;
  let targetD = Infinity;
  for (const site of state.sites) {
    if (!predicate(site)) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (d < targetD) {
      targetD = d;
      target = site;
    }
  }
  return { site: target, distance: targetD };
}

/**
 * The autopilot's plan for one step: a job kind, a target point and an arrival
 * radius, or a beam job to run when already in range. The planner only decides;
 * `autopilot` below turns the plan into keys.
 */
function planJob(state) {
  const ship = state.ship;

  // Sidestep the nearest rock when it gets close.
  const { rock, distance: rockD } = nearestRock(state);
  if (rock && rockD < 170) {
    return { kind: 'dodge', x: rock.x, y: rock.y, awayFrom: true };
  }

  // Low fuel: head home and wait for the tanks to fill.
  const stationD = Math.hypot(ship.x - STATION.x, ship.y - STATION.y);
  if (ship.fuel < 35 && stationD > STATION.refuelRange) {
    return { kind: 'fly', x: STATION.x, y: STATION.y, arrive: 60 };
  }
  if (ship.fuel < 92 && stationD < STATION.refuelRange + 40) {
    return { kind: 'wait' };
  }

  // Next job: the nearer of the nearest uncharted site and the nearest charted site
  // still holding resource — the pilot harvests what is under its nose instead of
  // flying past it, so a survey interleaves scanning and harvesting.
  const scan = nearestJobSite(state, (site) => !site.scanned);
  const harvest = nearestJobSite(state, (site) => site.scanned && site.remaining > 0);
  let job = null;
  if (harvest.site && (scan.site === null || harvest.distance < scan.distance)) {
    job = { kind: 'harvest', site: harvest.site, distance: harvest.distance };
  } else if (scan.site) {
    job = { kind: 'scan', site: scan.site, distance: scan.distance };
  }
  if (!job) return { kind: 'idle' };

  const range = job.kind === 'scan' ? SCAN.range : HARVEST.range;
  if (job.distance < range) return { ...job, inRange: true };
  return {
    kind: 'fly', x: job.site.x, y: job.site.y,
    arrive: Math.max(120, job.site.radius + 40),
  };
}

/** Steer toward (x, y): turn onto the bearing, thrust when lined up, brake when close and fast. */
function steerToward(state, input, x, y, arrive) {
  const ship = state.ship;
  const dist = Math.hypot(x - ship.x, y - ship.y);
  const diff = angleDiff(ship.angle, Math.atan2(y - ship.y, x - ship.x));
  input.turn = Math.abs(diff) < 0.08 ? 0 : Math.sign(diff);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < arrive + 60 && speed > 120) {
    input.brake = true;
  } else if (Math.abs(diff) < 0.6) {
    input.thrust = true;
  }
  return input;
}

/** Total resource units in the hold, across all three kinds. */
function totalCargo(state) {
  return state.cargo.ore + state.cargo.ice + state.cargo.crystal;
}

/** Hold the beam on a site in range: brake if the ship is still moving fast. */
function brakeToHold(state, input) {
  input.brake = Math.hypot(state.ship.vx, state.ship.vy) > 60;
  return input;
}
function autopilot(state) {
  const ship = state.ship;
  const input = blankInput();
  const plan = planJob(state);

  if (plan.kind === 'dodge') {
    // Turn away from the rock and burn clear of it.
    const away = Math.atan2(ship.y - plan.y, ship.x - plan.x);
    const diff = angleDiff(ship.angle, away);
    input.turn = Math.abs(diff) < 0.08 ? 0 : Math.sign(diff);
    input.thrust = true;
    return input;
  }
  if (plan.kind === 'wait') {
    input.brake = true;
    return input;
  }
  if (plan.kind === 'fly') {
    return steerToward(state, input, plan.x, plan.y, plan.arrive);
  }
  if (plan.kind === 'scan' || plan.kind === 'harvest') {
    if (plan.kind === 'scan') input.scan = true;
    else input.harvest = true;
    return brakeToHold(state, input);
  }
  return input;
}

/** The scene runners: each plays the world forward and names the screen to draw. */
const SCENE_RUNNERS = {
  start(world) {
    for (let i = 0; i < SCENES.start.seconds / STEP; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  },
  play(world) {
    for (let i = 0; i < SCENES.play.seconds / STEP; i += 1) {
      world.step(STEP, autopilot(world.state), false);
      const s = world.state;
      if (s.over) break;
      if (s.scannedCount >= SCENES.play.targetScans && s.scanningSite && s.scanningSite.scanProgress > SCENES.play.minLock) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  },
  scan(world) {
    for (let i = 0; i < SCENES.scan.seconds / STEP; i += 1) {
      world.step(STEP, autopilot(world.state), false);
      const s = world.state;
      if (s.over || s.complete) break;
      if (s.scannedCount >= SCENES.scan.targetScans && totalCargo(s) >= SCENES.scan.targetCargo) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  },
  // end: survey to completion, however long the route takes.
  end(world) {
    for (let i = 0; i < SCENES.end.seconds / STEP; i += 1) {
      world.step(STEP, autopilot(world.state), false);
      if (world.state.complete || world.state.over) break;
    }
    const s = world.state;
    return {
      screen: s.complete ? SCREEN_COMPLETE : s.over ? SCREEN_OVER : SCREEN_PLAY,
      best: Math.floor(s.score),
    };
  },
};

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const run = SCENE_RUNNERS[name] ?? SCENE_RUNNERS.start;
  return run(world);
}
