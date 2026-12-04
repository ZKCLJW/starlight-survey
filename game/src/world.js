// Starlight Survey — the world and its rules.
//
// One job: the whole simulation. It owns the game state (ship, worlds,
// asteroids, fuel, hull, cargo, log), steps it forward from the input,
// and answers the public queries the page exposes. It draws nothing and
// makes no sound; it reports what happened through g.events, which the
// bootstrap drains each frame and turns into audio.

import {
  BEAMS, BELT, CACHE_SPOTS, ECONOMY, MAP_HEIGHT, MAP_WIDTH,
  RESOURCES, SCORING, SHIP, STATION, WORLD_SEED, WORLDS,
} from './config.js';
import { createRng, makeNebulae, makeStarfield, range } from './random.js';

/** The opening line of every fresh run's discovery log. */
const OPENING_LOG = 'Lanternwing away — chart all seven worlds of the Reach.';

/** Build the asteroid belt from the seed: a band of rock crossing the chart. */
function makeAsteroids() {
  const rng = createRng(WORLD_SEED + 31);
  const rocks = [];
  const dx = BELT.toX - BELT.fromX;
  const dy = BELT.toY - BELT.fromY;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 0; i < BELT.count; i++) {
    const t = rng();
    const off = (rng() - 0.5) * 2 * BELT.spread;
    const speed = range(rng, BELT.minSpeed, BELT.maxSpeed);
    const drift = rng() * Math.PI * 2;
    const verts = [];
    const points = 9;
    for (let p = 0; p < points; p++) verts.push(range(rng, 0.72, 1.18));
    rocks.push({
      x: BELT.fromX + dx * t + nx * off,
      y: BELT.fromY + dy * t + ny * off,
      vx: Math.cos(drift) * speed,
      vy: Math.sin(drift) * speed,
      r: range(rng, BELT.minRadius, BELT.maxRadius),
      rot: rng() * Math.PI * 2,
      vr: range(rng, -0.5, 0.5),
      verts,
    });
  }
  return rocks;
}

/** Fresh fuel caches, each on its slow drift. */
function makeCaches() {
  const rng = createRng(WORLD_SEED + 7);
  return CACHE_SPOTS.map((spot) => ({
    x: spot.x,
    y: spot.y,
    vx: range(rng, -6, 6),
    vy: range(rng, -6, 6),
    phase: rng() * Math.PI * 2,
    taken: false,
  }));
}

/** Fresh per-run copies of the world table, with survey state attached. */
function makeWorlds() {
  return WORLDS.map((def) => ({
    ...def,
    charted: false,
    yieldLeft: BEAMS.worldYield,
    scanProgress: 0,
  }));
}

/** A brand-new game: title screen, ship parked by the station. */
export function createGame() {
  const g = {
    screen: 'title',
    time: 0,
    elapsed: 0,
    score: 0,
    chartedCount: 0,
    fuel: ECONOMY.fuelStart,
    hull: ECONOMY.hullStart,
    cargo: { ore: 0, ice: 0, crystal: 0 },
    ship: {
      x: SHIP.spawnX, y: SHIP.spawnY, vx: 0, vy: 0,
      angle: SHIP.spawnAngle, thrusting: false,
    },
    worlds: makeWorlds(),
    asteroids: makeAsteroids(),
    caches: makeCaches(),
    station: { ...STATION },
    log: [],
    particles: [],
    events: [],
    scan: null,
    harvest: null,
    beam: null,
    invuln: 0,
    shake: 0,
    nearStation: false,
    timeBonus: 0,
    finalScore: 0,
    endReason: null,
    frozen: false,
    viewW: 1280,
    viewH: 720,
    stars: makeStarfield(WORLD_SEED, MAP_WIDTH, MAP_HEIGHT),
    nebulae: makeNebulae(WORLD_SEED, MAP_WIDTH, MAP_HEIGHT),
    scanTickAt: 0,
  };
  addLog(g, OPENING_LOG);
  return g;
}

/** Add a line to the discovery log, stamped with the run clock. */
export function addLog(g, text) {
  g.log.push({ t: g.elapsed, text });
  if (g.log.length > 40) g.log.shift();
}

/** Reset the run's mutable state; the caller picks the screen after. */
function resetRun(g) {
  g.elapsed = 0;
  g.score = 0;
  g.chartedCount = 0;
  g.fuel = ECONOMY.fuelStart;
  g.hull = ECONOMY.hullStart;
  g.cargo = { ore: 0, ice: 0, crystal: 0 };
  g.ship = {
    x: SHIP.spawnX, y: SHIP.spawnY, vx: 0, vy: 0,
    angle: SHIP.spawnAngle, thrusting: false,
  };
  g.worlds = makeWorlds();
  g.asteroids = makeAsteroids();
  g.caches = makeCaches();
  g.log = [];
  g.particles = [];
  g.events = [];
  g.scan = null;
  g.harvest = null;
  g.beam = null;
  g.invuln = 0;
  g.shake = 0;
  g.nearStation = false;
  g.timeBonus = 0;
  g.finalScore = 0;
  g.endReason = null;
  addLog(g, OPENING_LOG);
}

/** Start a fresh run from the title or an end screen. */
export function startRun(g) {
  resetRun(g);
  g.screen = 'play';
  g.events.push('click');
}

/** The nearest world whose centre is within its radius plus extra. */
function nearestWorld(g, extra, onlyUncharted, onlyYield) {
  let best = null;
  let bestDist = Infinity;
  for (const w of g.worlds) {
    if (onlyUncharted && w.charted) continue;
    if (onlyYield && w.yieldLeft <= 0) continue;
    const d = Math.hypot(g.ship.x - w.x, g.ship.y - w.y);
    const reach = w.radius + extra;
    if (d <= reach && d < bestDist) {
      best = w;
      bestDist = d;
    }
  }
  return best;
}

/** Spawn a burst of sparks at a point. */
function burst(g, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.5, maxLife: 1,
      color, size: 1.5 + Math.random() * 2,
    });
  }
  if (g.particles.length > 320) g.particles.splice(0, g.particles.length - 320);
}

/** Mark a world charted: points, a log line, a burst and a chime. */
function chartWorld(g, world) {
  world.charted = true;
  world.scanProgress = 0;
  g.chartedCount += 1;
  g.score += SCORING.chartPoints;
  const resource = RESOURCES[world.resource];
  addLog(g, `Charted ${world.name} — ${world.blurb}; ${resource.name} surveyed.`);
  burst(g, world.x, world.y, resource.color, 26, 190);
  g.events.push('charted');
  if (g.chartedCount >= g.worlds.length) {
    g.timeBonus = Math.max(0, Math.round((SCORING.timeBonusWindow - g.elapsed) * SCORING.timeBonusRate));
    g.finalScore = Math.round(g.score) + g.timeBonus;
    g.screen = 'complete';
    g.events.push('complete');
    addLog(g, `Survey complete — all seven worlds charted. Time bonus +${g.timeBonus}.`);
  }
}

/** Turn the ship toward a heading, at most turnRate * dt. */
function turnToward(ship, target, dt) {
  let diff = target - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const step = SHIP.turnRate * dt;
  ship.angle += Math.max(-step, Math.min(step, diff));
  return diff;
}

/** Fly the ship: keyboard thrust and turning, mouse steering, braking. */
function flyShip(g, input, dt) {
  const ship = g.ship;
  let thrust = false;

  if (input.held('KeyA')) ship.angle -= SHIP.turnRate * dt;
  if (input.held('KeyD')) ship.angle += SHIP.turnRate * dt;
  if (input.held('KeyW')) thrust = true;

  if (input.mouse.down) {
    const desired = Math.atan2(input.mouse.worldY - ship.y, input.mouse.worldX - ship.x);
    const diff = turnToward(ship, desired, dt);
    if (Math.abs(diff) < 0.7) thrust = true;
  }

  if (input.held('KeyS')) {
    const damp = Math.max(0, 1 - SHIP.brakeRate * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    if (g.fuel > 0) g.fuel = Math.max(0, g.fuel - ECONOMY.brakeBurn * dt);
  }

  if (thrust && g.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    g.fuel = Math.max(0, g.fuel - ECONOMY.thrustBurn * dt);
    const backX = ship.x - Math.cos(ship.angle) * 18;
    const backY = ship.y - Math.sin(ship.angle) * 18;
    g.particles.push({
      x: backX, y: backY,
      vx: -Math.cos(ship.angle) * 120 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(ship.angle) * 120 + (Math.random() - 0.5) * 40,
      life: 0.35, maxLife: 0.35, color: '#ffb347', size: 2,
    });
  }
  ship.thrusting = thrust && g.fuel > 0;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.x > MAP_WIDTH - SHIP.radius) { ship.x = MAP_WIDTH - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.y > MAP_HEIGHT - SHIP.radius) { ship.y = MAP_HEIGHT - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
}

/** Run the scan beam while E is held near an uncharted world. */
function runScan(g, input, dt) {
  const target = nearestWorld(g, BEAMS.scanReach, true, false);
  if (target !== null && input.held('KeyE')) {
    target.scanProgress += dt / BEAMS.scanSeconds;
    g.scan = { worldId: target.id, progress: Math.min(1, target.scanProgress) };
    g.beam = { kind: 'scan', x: target.x, y: target.y, progress: target.scanProgress };
    if (g.time - g.scanTickAt > 0.25) {
      g.scanTickAt = g.time;
      g.events.push('scanTick');
    }
    if (target.scanProgress >= 1) {
      g.scan = null;
      g.beam = null;
      chartWorld(g, target);
    }
  } else {
    if (target !== null) target.scanProgress = Math.max(0, target.scanProgress - dt * 2);
    g.scan = null;
    if (g.beam !== null && g.beam.kind === 'scan') g.beam = null;
  }
}

/** Run the tractor beam while Space is held near a yielding world. */
function runHarvest(g, input, dt) {
  const target = nearestWorld(g, BEAMS.harvestReach, false, true);
  if (target !== null && input.held('Space')) {
    const amount = Math.min(BEAMS.harvestRate * dt, target.yieldLeft);
    target.yieldLeft -= amount;
    const resource = RESOURCES[target.resource];
    const before = Math.floor(g.cargo[target.resource]);
    g.cargo[target.resource] += amount;
    g.score += amount * SCORING.perUnitPoints;
    g.harvest = { worldId: target.id };
    g.beam = { kind: 'harvest', x: target.x, y: target.y, progress: 1 - target.yieldLeft / BEAMS.worldYield };
    if (Math.floor(g.cargo[target.resource]) > before) g.events.push('harvestTick');
    if (Math.random() < dt * 14) {
      g.particles.push({
        x: target.x + (Math.random() - 0.5) * target.radius,
        y: target.y + (Math.random() - 0.5) * target.radius,
        vx: (g.ship.x - target.x) * 0.9,
        vy: (g.ship.y - target.y) * 0.9,
        life: 0.5, maxLife: 0.5, color: resource.color, size: 2,
      });
    }
  } else {
    g.harvest = null;
    if (g.beam !== null && g.beam.kind === 'harvest') g.beam = null;
  }
}

/** Drift the belt, refill at the station, catch fuel caches, take hits. */
function runHazards(g, dt) {
  for (const rock of g.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.vr * dt;
    if (rock.x < -40) { rock.x = MAP_WIDTH + 40; }
    if (rock.x > MAP_WIDTH + 40) { rock.x = -40; }
    if (rock.y < -40) { rock.y = MAP_HEIGHT + 40; }
    if (rock.y > MAP_HEIGHT + 40) { rock.y = -40; }
  }

  const stationDist = Math.hypot(g.ship.x - g.station.x, g.ship.y - g.station.y);
  const inStation = stationDist <= ECONOMY.stationRadius;
  if (inStation && !g.nearStation) addLog(g, 'Docked at Lantern Station — tanks refilling.');
  g.nearStation = inStation;
  if (inStation && g.fuel < ECONOMY.fuelStart) {
    g.fuel = Math.min(ECONOMY.fuelStart, g.fuel + ECONOMY.stationRefill * dt);
  }

  for (const cache of g.caches) {
    if (cache.taken) continue;
    cache.x += cache.vx * dt;
    cache.y += cache.vy * dt;
    if (cache.x < 30 || cache.x > MAP_WIDTH - 30) cache.vx *= -1;
    if (cache.y < 30 || cache.y > MAP_HEIGHT - 30) cache.vy *= -1;
    const d = Math.hypot(g.ship.x - cache.x, g.ship.y - cache.y);
    if (d <= ECONOMY.cacheRadius) {
      cache.taken = true;
      g.fuel = Math.min(ECONOMY.fuelStart, g.fuel + ECONOMY.cacheRefill);
      addLog(g, 'Fuel cache recovered — tanks topped up.');
      burst(g, cache.x, cache.y, '#7fd4ff', 18, 150);
      g.events.push('pickup');
    }
  }

  if (g.invuln > 0) g.invuln -= dt;
  if (g.invuln <= 0) {
    for (const rock of g.asteroids) {
      const d = Math.hypot(g.ship.x - rock.x, g.ship.y - rock.y);
      if (d < rock.r + SHIP.radius) {
        g.hull = Math.max(0, g.hull - ECONOMY.asteroidDamage);
        g.invuln = ECONOMY.invulnSeconds;
        g.shake = 7;
        const nx = (g.ship.x - rock.x) / (d || 1);
        const ny = (g.ship.y - rock.y) / (d || 1);
        g.ship.vx += nx * 260;
        g.ship.vy += ny * 260;
        burst(g, g.ship.x, g.ship.y, '#ff6a4d', 22, 220);
        addLog(g, `Asteroid strike — hull down ${ECONOMY.asteroidDamage}.`);
        g.events.push('hit');
        if (g.hull <= 0) endRun(g, 'hull');
        break;
      }
    }
  }
}

/** Step the particles and the shake. */
function runParticles(g, dt) {
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 22);
}

/** One simulation step. The bootstrap calls this once per frame. */
export function updateGame(g, input, dt) {
  g.time += dt;
  if (g.screen === 'title') {
    if (input.wasPressed('Space')) startRun(g);
    runParticles(g, dt);
    return;
  }
  if (g.screen === 'over' || g.screen === 'complete') {
    if (input.wasPressed('Space')) startRun(g);
    runParticles(g, dt);
    return;
  }
  g.elapsed += dt;
  flyShip(g, input, dt);
  runScan(g, input, dt);
  runHarvest(g, input, dt);
  runHazards(g, dt);
  runParticles(g, dt);
}

/** The public snapshot: screen, score, charted count, fuel, hull, cargo. */
export function snapshot(g) {
  const cargo = {
    ore: Math.floor(g.cargo.ore),
    ice: Math.floor(g.cargo.ice),
    crystal: Math.floor(g.cargo.crystal),
  };
  const out = {
    screen: g.screen,
    score: Math.round(g.score),
    charted: g.chartedCount,
    fuel: Math.round(g.fuel * 10) / 10,
    hull: Math.round(g.hull * 10) / 10,
    cargo,
    time: Math.round(g.elapsed * 10) / 10,
  };
  if (g.screen === 'complete') {
    out.timeBonus = g.timeBonus;
    out.finalScore = g.finalScore;
  }
  return out;
}

/** Move the ship to a point, at rest, without spending fuel. */
export function warpShip(g, x, y) {
  g.ship.x = Math.max(SHIP.radius, Math.min(MAP_WIDTH - SHIP.radius, x));
  g.ship.y = Math.max(SHIP.radius, Math.min(MAP_HEIGHT - SHIP.radius, y));
  g.ship.vx = 0;
  g.ship.vy = 0;
}

/** End the run: hull loss, or any other reason the caller names. */
export function endRun(g, reason) {
  if (g.screen !== 'play') return;
  g.endReason = reason || 'hull';
  if (g.endReason === 'hull') g.hull = 0;
  g.screen = 'over';
  g.beam = null;
  g.scan = null;
  g.harvest = null;
  addLog(g, 'Lanternwing lost — the survey ends here.');
  g.events.push('gameOver');
}
