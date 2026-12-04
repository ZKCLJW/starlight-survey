// The simulation: one survey ship, seven sites, an asteroid belt, fuel caches and a
// home station, on a 3400 x 2200 star map. The world is pure logic — it takes a plain
// input object each fixed step and returns an event bitmask, so the screenshot
// autopilot can drive the same rules the player plays.
//
// Shape of the module: a seeded WorldBuilder constructs the map declaratively
// (sites, then the belt, then the caches — that draw order is the map's identity),
// and one live step runs as named phases in order: steer and thrust, refuel at
// home base, the beam, caches, then asteroids. The beam is a small state machine
// of its own: idle, or locked onto one site scanning or harvesting. It locks onto
// the nearest site in range for the key being held, advances the lock each step,
// and lets a half-finished scan lock decay when the key is released — drifting out
// of range freezes the lock instead, so a lock is never lost to a wobble. The
// beam's mode, site and progress are on state.beam for the HUD's meter and the
// renderer's lock-on reticle; scanningSite / harvestingSite stay as the simpler
// flags the beam drawing reads.
import {
  ASTEROIDS, BEAM, CACHES, FUEL, HARVEST, HULL, SCAN, SCORE, SHIP, SITES, STATION, WORLD,
} from './config.js';
import { makeRandom, range, rangeInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_DISCOVER = 1;
export const EVENT_HARVEST = 2;
export const EVENT_DAMAGE = 4;
export const EVENT_CACHE = 8;
export const EVENT_COMPLETE = 16;
export const EVENT_OVER = 32;
export const EVENT_REFUEL = 64;
export const EVENT_SCAN_TICK = 128;

function twoDigits(n) {
  return String(n).padStart(2, '0');
}

/** Format mission clock seconds as T+MM:SS. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `T+${twoDigits(Math.floor(total / 60))}:${twoDigits(total % 60)}`;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Wrap an angle difference into (-PI, PI], taking the short way round. */
function wrapAngle(diff) {
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Turn `angle` toward `target` by at most `maxStep` radians, taking the short way round. */
export function turnToward(angle, target, maxStep) {
  const diff = wrapAngle(target - angle);
  if (Math.abs(diff) <= maxStep) return target;
  return angle + Math.sign(diff) * maxStep;
}

/** Seeded surface detail per site, drawn by the renderer: craters and bands. */
function buildSites(rand) {
  return SITES.map((def) => {
    const spots = [];
    const count = def.feature === 'craters' ? 14 : 8;
    for (let i = 0; i < count; i += 1) {
      spots.push({
        angle: rand() * Math.PI * 2,
        dist: range(rand, 0.15, 0.85),
        r: range(rand, 0.06, 0.2),
        shade: rand(),
      });
    }
    return { ...def, scanned: false, remaining: def.amount, scanProgress: 0, spots };
  });
}

/** A diagonal belt the survey route crosses, plus a few strays. */
function buildAsteroids(rand) {
  const rocks = [];
  for (let i = 0; i < ASTEROIDS.count; i += 1) {
    const t = rand();
    const along = t * 3000 + 200;
    const across = (rand() - 0.5) * 420;
    rocks.push({
      x: along + across * 0.4,
      y: 500 + along * 0.42 + across,
      vx: range(rand, -ASTEROIDS.maxDrift, ASTEROIDS.maxDrift),
      vy: range(rand, -ASTEROIDS.maxDrift, ASTEROIDS.maxDrift),
      r: range(rand, ASTEROIDS.minRadius, ASTEROIDS.maxRadius),
      rot: rand() * Math.PI * 2,
      spin: range(rand, -0.4, 0.4),
      seed: rangeInt(rand, 1, 99999),
    });
  }
  return rocks;
}

/** The three fuel caches, at fixed spots, each with a seeded bob phase. */
function buildCaches(rand) {
  const spots = [[900, 1050], [2450, 900], [2100, 1750]];
  return spots.map(([x, y]) => ({ x, y, taken: false, bob: rand() * Math.PI * 2 }));
}

function buildShip() {
  return {
    x: STATION.x, y: STATION.y - 130, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: FUEL.max, hull: HULL.max, invuln: 0, thrusting: false,
  };
}

export function createWorld(seed) {
  let rand = makeRandom(seed);
  let state = null;

  /** The whole map, built in one draw order: sites, belt, caches. */
  function buildState() {
    rand = makeRandom(seed);
    return {
      ship: buildShip(),
      sites: buildSites(rand),
      asteroids: buildAsteroids(rand),
      caches: buildCaches(rand),
      cargo: { ore: 0, ice: 0, crystal: 0 },
      score: 0,
      time: 0,
      scannedCount: 0,
      complete: false,
      timeBonus: 0,
      over: false,
      overReason: null,
      emptyTimer: 0,
      refuelling: false,
      scanningSite: null,
      harvestingSite: null,
      /** The beam's own state machine: idle, or locked onto a site scanning/harvesting. */
      beam: { mode: 'idle', site: null, progress: 0 },
      lastHitAt: -10,
      log: [{ text: 'Lantern Station: survey window open. Chart all 7 sites.', at: 0 }],
    };
  }

  function addLog(text) {
    state.log.push({ text, at: state.time });
    if (state.log.length > 8) state.log.shift();
  }

  /** End the run through the shared game-over path. */
  function endRun(reason) {
    state.over = true;
    state.overReason = reason;
  }

  /** The ship's distance to a site's edge (negative when overlapping it). */
  function edgeDistance(site) {
    return dist(state.ship.x, state.ship.y, site.x, site.y) - site.radius;
  }

  /** Nearest site passing `predicate`, with its edge distance from the ship. */
  function nearestSite(predicate) {
    let best = null;
    let bestD = Infinity;
    for (const site of state.sites) {
      if (!predicate(site)) continue;
      const d = edgeDistance(site);
      if (d < bestD) {
        bestD = d;
        best = site;
      }
    }
    return best === null ? null : { site: best, edge: bestD };
  }

  /** Move one rock one step, wrapping round the map edge. */
  function driftRock(rock, dt) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < -60) rock.x = WORLD.width + 60;
    if (rock.x > WORLD.width + 60) rock.x = -60;
    if (rock.y < -60) rock.y = WORLD.height + 60;
    if (rock.y > WORLD.height + 60) rock.y = -60;
  }

  /** Title-screen drift: the ship circles home base while the map breathes. */
  function stepAttract(dt) {
    const ship = state.ship;
    const dx = ship.x - STATION.x;
    const dy = ship.y - STATION.y;
    const orbit = Math.atan2(dy, dx) + Math.PI / 2;
    ship.angle = turnToward(ship.angle, orbit, SHIP.turn * dt);
    ship.vx = Math.cos(ship.angle) * 46;
    ship.vy = Math.sin(ship.angle) * 46;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    for (const rock of state.asteroids) driftRock(rock, dt);
    return EVENT_NONE;
  }

  /** Point the ship: mouse steering turns toward the cursor, keys turn by rate. */
  function steerShip(dt, input) {
    const ship = state.ship;
    let thrusting = false;
    if (input.mouse && input.mouse.down && input.mouseWorld) {
      const want = Math.atan2(input.mouseWorld.y - ship.y, input.mouseWorld.x - ship.x);
      ship.angle = turnToward(ship.angle, want, SHIP.turn * dt);
      thrusting = true;
    } else if (input.turn) {
      ship.angle += input.turn * SHIP.turn * dt;
    }
    return thrusting;
  }

  /** Burn fuel to accelerate along the nose. */
  function applyThrust(dt, input) {
    const ship = state.ship;
    if (!input.thrust || ship.fuel <= 0) return false;
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    return true;
  }

  /** Retro-brake: shed speed along the velocity, burning a little fuel. */
  function applyBrake(dt, input) {
    const ship = state.ship;
    if (!input.brake) return;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const drop = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * drop;
      ship.vy -= (ship.vy / speed) * drop;
      ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
    }
  }

  /** Drag, top speed, movement, and the world edge (a soft bounce). */
  function integrateShip(dt) {
    const ship = state.ship;
    const dragFactor = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= dragFactor;
    ship.vy *= dragFactor;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > WORLD.width - SHIP.radius) { ship.x = WORLD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > WORLD.height - SHIP.radius) { ship.y = WORLD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
  }

  /** Steering, thrust, brake, drag, top speed and the world edge. */
  function updateShip(dt, input) {
    const ship = state.ship;
    const mouseThrust = steerShip(dt, input);
    const keyThrust = applyThrust(dt, input);
    applyBrake(dt, input);
    integrateShip(dt);
    ship.thrusting = mouseThrust || keyThrust;
  }

  /** Refuel at home base; out of fuel, drifting on empty is a countdown to stranded. */
  function updateFuel(dt) {
    let events = EVENT_NONE;
    const ship = state.ship;
    const stationD = dist(ship.x, ship.y, STATION.x, STATION.y);
    state.refuelling = stationD < STATION.refuelRange && ship.fuel < FUEL.max;
    if (state.refuelling) {
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.stationRate * dt);
      events |= EVENT_REFUEL;
    }
    if (ship.fuel <= 0) {
      state.emptyTimer += dt;
      if (state.emptyTimer > 4 && !state.over) {
        endRun('fuel');
        events |= EVENT_OVER;
      }
    } else {
      state.emptyTimer = 0;
    }
    return events;
  }

  /** Point the beam at a site in a mode, with its lock progress. */
  function lockBeam(mode, site, progress) {
    state.beam = { mode, site, progress };
  }

  /** A scan lock completing: chart the site, score it, maybe finish the survey. */
  function finishScan(site) {
    let events = EVENT_DISCOVER;
    site.scanned = true;
    site.scanProgress = 0;
    state.scannedCount += 1;
    state.score += SCORE.scan;
    addLog(`SCAN: ${site.name} — ${site.blurb}.`);
    if (state.scannedCount === SITES.length && !state.complete) {
      state.complete = true;
      state.timeBonus = Math.max(0, Math.round((SCORE.timeParSeconds - state.time) * SCORE.timePerSecond));
      state.score += state.timeBonus;
      addLog(`SURVEY COMPLETE — all 7 sites charted. Time bonus +${state.timeBonus}.`);
      events |= EVENT_COMPLETE;
    }
    return events;
  }

  /** Beam released while the target is still in range: the lock decays. */
  function decayScanLock(site, dt) {
    site.scanProgress = Math.max(0, site.scanProgress - BEAM.lockDecay * dt);
  }

  /** One scan lock advancing: hold the beam on an uncharted site in range. */
  function updateScan(dt, input, unscanned) {
    let events = EVENT_NONE;
    state.scanningSite = null;
    if (!unscanned || unscanned.edge >= SCAN.range) return events;
    const site = unscanned.site;
    if (!input.scan) {
      decayScanLock(site, dt);
      return events;
    }
    site.scanProgress += dt / SCAN.seconds;
    state.scanningSite = site;
    lockBeam('scan', site, site.scanProgress);
    events |= EVENT_SCAN_TICK;
    if (site.scanProgress >= 1) events |= finishScan(site);
    return events;
  }

  /** One harvest lock advancing: hold the beam on a charted site that still holds resource. */
  function updateHarvest(dt, input, harvestable) {
    let events = EVENT_NONE;
    state.harvestingSite = null;
    if (!harvestable || harvestable.edge >= HARVEST.range || !input.harvest) return events;
    const site = harvestable.site;
    const pulled = Math.min(HARVEST.rate * dt, site.remaining);
    site.remaining -= pulled;
    state.cargo[site.kind] += pulled;
    state.score += SCORE.perUnit * pulled;
    state.harvestingSite = site;
    // A scan in the same step owns the beam display; harvest reports through its own flag.
    if (state.beam.mode !== 'scan') lockBeam('harvest', site, site.remaining / site.amount);
    events |= EVENT_HARVEST;
    if (site.remaining <= 0) addLog(`${site.name} depleted — ${site.resource} exhausted.`);
    return events;
  }

  /** The beam: lock onto the nearest site in range for the key held, advance the lock. */
  function updateBeam(dt, input) {
    lockBeam('idle', null, 0);
    const unscanned = nearestSite((site) => !site.scanned);
    const harvestable = nearestSite((site) => site.scanned && site.remaining > 0);
    let events = updateScan(dt, input, unscanned);
    events |= updateHarvest(dt, input, harvestable);
    return events;
  }

  /** One cache collected: fuel in, points in, log line out. */
  function collectCache(cache) {
    const ship = state.ship;
    cache.taken = true;
    ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.cacheBonus);
    state.score += SCORE.cache;
    addLog(`Recovered a fuel cache (+${FUEL.cacheBonus} FUEL).`);
    return EVENT_CACHE;
  }

  /** Fuel caches drifting in the dark. */
  function updateCaches(dt) {
    let events = EVENT_NONE;
    const ship = state.ship;
    for (const cache of state.caches) {
      if (cache.taken) continue;
      cache.bob += dt;
      if (dist(ship.x, ship.y, cache.x, cache.y) < CACHES.pickupRadius) {
        events |= collectCache(cache);
      }
    }
    return events;
  }

  /** One rock hitting the ship: hull damage, a shove, and maybe the end of the run. */
  function hitShip(rock, d) {
    const ship = state.ship;
    ship.hull -= HULL.asteroidHit;
    ship.invuln = SHIP.invulnerable;
    state.lastHitAt = state.time;
    const push = Math.max(1, d);
    ship.vx += ((ship.x - rock.x) / push) * 190;
    ship.vy += ((ship.y - rock.y) / push) * 190;
    addLog(`Hull strike — asteroid impact, -${HULL.asteroidHit} HULL.`);
    let events = EVENT_DAMAGE;
    if (ship.hull <= 0 && !state.over) {
      ship.hull = 0;
      endRun('hull');
      events |= EVENT_OVER;
    }
    return events;
  }

  /** Asteroids drift, wrap round the map edge, and hurt when they hit. */
  function updateAsteroids(dt) {
    let events = EVENT_NONE;
    const ship = state.ship;
    for (const rock of state.asteroids) {
      driftRock(rock, dt);
      if (ship.invuln <= 0) {
        const d = dist(ship.x, ship.y, rock.x, rock.y);
        if (d < rock.r + SHIP.radius) {
          events |= hitShip(rock, d);
          if (events & EVENT_OVER) return events;
        }
      }
    }
    return events;
  }

  /** The phases of one live step after the ship and fuel, each adding its events. */
  const LIVE_PHASES = [
    (dt, input) => updateBeam(dt, input),
    (dt) => updateCaches(dt),
    (dt) => updateAsteroids(dt),
  ];

  function step(dt, input, attract) {
    if (attract) return stepAttract(dt);
    state.time += dt;
    const ship = state.ship;
    if (ship.invuln > 0) ship.invuln -= dt;

    updateShip(dt, input);
    let events = updateFuel(dt);
    if (events & EVENT_OVER) return events;
    for (const phase of LIVE_PHASES) events |= phase(dt, input);
    return events;
  }

  function reset() {
    state = buildState();
  }

  reset();

  return {
    get state() {
      return state;
    },
    step,
    reset,
    /** Teleport the ship (tests and staging only): keeps velocity at zero. */
    warp(x, y) {
      state.ship.x = x;
      state.ship.y = y;
      state.ship.vx = 0;
      state.ship.vy = 0;
    },
    /** End the run through the real game-over path (tests only). */
    forceEnd(reason) {
      if (state.over) return;
      state.over = true;
      state.overReason = reason;
      if (reason === 'hull') state.ship.hull = 0;
      if (reason === 'fuel') state.ship.fuel = 0;
    },
  };
}
