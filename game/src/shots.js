// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by a simple autopilot (turn
// toward the next uncharted site, brake into scan range, hold the beam, harvest what
// is left, detour home when fuel runs low, sidestep asteroids), so the frame is what a
// real survey looks like and the same seed always gives the same frame.
import { HARVEST, SCAN, STEP, STATION } from './config.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_TARGET_SCANS = 2;
const SCAN_TARGET_SCANS = 4;
const SCAN_TARGET_CARGO = 20;
const END_LIMIT_SECONDS = 900;

/** The autopilot's input for one step: steer, thrust, brake, scan or harvest. */
function autopilot(state) {
  const ship = state.ship;
  const input = { thrust: false, turn: 0, brake: false, scan: false, harvest: false, mouse: { x: 0, y: 0, down: false } };

  // Sidestep the nearest rock when it gets close.
  let rock = null;
  let rockD = Infinity;
  for (const a of state.asteroids) {
    const d = Math.hypot(ship.x - a.x, ship.y - a.y) - a.r;
    if (d < rockD) {
      rockD = d;
      rock = a;
    }
  }
  if (rock && rockD < 170) {
    const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
    let diff = away - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    input.turn = Math.abs(diff) < 0.08 ? 0 : Math.sign(diff);
    input.thrust = true;
    return input;
  }

  // Low fuel: head home and wait for the tanks to fill.
  const stationD = Math.hypot(ship.x - STATION.x, ship.y - STATION.y);
  if (ship.fuel < 35 && stationD > STATION.refuelRange) return steerTo(state, input, STATION.x, STATION.y, 60);
  if (ship.fuel < 92 && stationD < STATION.refuelRange + 40) {
    input.brake = true;
    return input;
  }

  // Next job: the nearer of the nearest uncharted site and the nearest charted site
  // still holding resource — the pilot harvests what is under its nose instead of
  // flying past it, so a survey interleaves scanning and harvesting.
  let scanTarget = null;
  let scanD = Infinity;
  for (const site of state.sites) {
    if (site.scanned) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (d < scanD) {
      scanD = d;
      scanTarget = site;
    }
  }
  let harvestTarget = null;
  let harvestD = Infinity;
  for (const site of state.sites) {
    if (!site.scanned || site.remaining <= 0) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    if (d < harvestD) {
      harvestD = d;
      harvestTarget = site;
    }
  }
  let target = null;
  let targetD = Infinity;
  let job = 'scan';
  if (harvestTarget && (scanTarget === null || harvestD < scanD)) {
    target = harvestTarget;
    targetD = harvestD;
    job = 'harvest';
  } else if (scanTarget) {
    target = scanTarget;
    targetD = scanD;
  }
  if (!target) return input;

  if (job === 'scan' && targetD < SCAN.range) {
    input.scan = true;
    input.brake = Math.hypot(ship.vx, ship.vy) > 60;
    return input;
  }
  if (job === 'harvest' && targetD < HARVEST.range) {
    input.harvest = true;
    input.brake = Math.hypot(ship.vx, ship.vy) > 60;
    return input;
  }
  return steerTo(state, input, target.x, target.y, Math.max(120, target.radius + 40));
}

/** Steer toward (x, y): turn onto the bearing, thrust when lined up, brake when close and fast. */
function steerTo(state, input, x, y, arrive) {
  const ship = state.ship;
  const dx = x - ship.x;
  const dy = y - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  input.turn = Math.abs(diff) < 0.08 ? 0 : Math.sign(diff);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < arrive + 60 && speed > 120) {
    input.brake = true;
  } else if (Math.abs(diff) < 0.6) {
    input.thrust = true;
  }
  return input;
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < 400 / STEP; i += 1) {
      world.step(STEP, autopilot(world.state), false);
      const s = world.state;
      if (s.over) break;
      if (s.scannedCount >= PLAY_TARGET_SCANS && s.scanningSite && s.scanningSite.scanProgress > 0.3) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'scan') {
    for (let i = 0; i < 500 / STEP; i += 1) {
      world.step(STEP, autopilot(world.state), false);
      const s = world.state;
      const cargo = s.cargo.ore + s.cargo.ice + s.cargo.crystal;
      if (s.over || s.complete) break;
      if (s.scannedCount >= SCAN_TARGET_SCANS && cargo >= SCAN_TARGET_CARGO) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  // end: survey to completion, however long the route takes.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    world.step(STEP, autopilot(world.state), false);
    if (world.state.complete || world.state.over) break;
  }
  const s = world.state;
  return {
    screen: s.complete ? SCREEN_COMPLETE : s.over ? SCREEN_OVER : SCREEN_PLAY,
    best: Math.floor(s.score),
  };
}
