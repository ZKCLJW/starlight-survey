// Every tuning number, colour and place name for Starlight Survey in one place.
// The world is a 3400 x 2200 star map; the renderer draws a 1280x720 camera window
// that follows the survey ship, so no rule below depends on the screen size.
//
// Shape of the file: constants are grouped into tables by system (simulation, ship,
// resources, scoring, hazards, sites, presentation) and the exported names are the
// same ones the world, HUD and renderer already import — only the layout changed,
// no value did.

// ---- simulation geometry ----

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The star map the ship flies in, in world pixels. */
export const WORLD = { width: 3400, height: 2200 };

/** The camera window, in screen pixels. */
export const VIEW = { width: 1280, height: 720 };

// ---- the ship and its tanks ----

export const SHIP = {
  radius: 14,
  /** Thrust acceleration, px/s^2. */
  accel: 300,
  /** Retro-brake deceleration, px/s^2. */
  brake: 340,
  /** Top speed, px/s. */
  maxSpeed: 340,
  /** Turn rate, radians/s. */
  turn: 3.4,
  /** Gentle drag so a coasting ship settles instead of drifting forever. */
  drag: 0.12,
  /** Fuel burned per second at full thrust. Balance: the opening leg to Tideglass
   * left too little margin at 1.35 — thrust is the main verb, it should feel
   * rationed by distance, not by the first hop. */
  fuelBurn: 1.15,
  /** Fuel burned per second while retro-braking. */
  brakeBurn: 0.6,
  /** Seconds of mercy after an asteroid hit before the next one can hurt. */
  invulnerable: 1.2,
};

export const FUEL = { max: 100, stationRate: 30, cacheBonus: 40, lowWarn: 30 };
/** Balance: one stray rock cost a seventh of the hull at 14 — 12 keeps the belt
 * dangerous without a single graze deciding the run. */
export const HULL = { max: 100, asteroidHit: 12 };

// ---- the beam: scan and harvest ----

/** Scan: how close the ship must be, and how long the beam must hold on target.
 * Balance: the lock itself was the slow part at 0.9 s — the skill is staying in
 * range, not waiting, so the beam lands in 0.75 s. */
export const SCAN = { range: 150, seconds: 0.75 };
/** Harvest: how close, and how many resource units a second the beam pulls in.
 * Balance: 6 units/s made the haul feel slow against the flight time between
 * worlds; 8 keeps a full site to about 6 seconds of beam time. */
export const HARVEST = { range: 90, rate: 8 };

/** The beam: how fast a dropped scan lock decays (progress per second). */
export const BEAM = { lockDecay: 1.0 };

// ---- scoring ----

export const SCORE = {
  scan: 500,
  cache: 50,
  /** Points per resource unit harvested. */
  perUnit: 10,
  /** Time bonus at mission complete: 5 points per second under 10 minutes. */
  timeParSeconds: 600,
  timePerSecond: 5,
};

// ---- hazards and pickups ----

/** Asteroid belt: a diagonal band of drifting rocks the survey route crosses. */
export const ASTEROIDS = { count: 26, minRadius: 12, maxRadius: 34, maxDrift: 26 };

/** Drifting fuel caches a surveyor can pick up out in the dark. */
export const CACHES = { count: 3, pickupRadius: 46 };

// ---- the seven places worth reaching ----

/**
 * One row per site: id, name, kind, resource, x, y, radius, amount, blurb,
 * then the four surface colours (deep, mid, light, glow) and the surface feature
 * the renderer draws. kind is the resource the site holds.
 */
const SITE_ROWS = [
  ['emberfall', 'Emberfall', 'ore', 'Magma Ore', 560, 420, 96, 60,
    'rivers of magma, rich in Magma Ore', '#3d0f02', '#8a2f06', '#ff7a1a', '#ff9a3c', 'caldera'],
  ['tideglass', 'Tideglass', 'ice', 'Brine Ice', 2680, 520, 104, 60,
    'a world ocean under glass ice, rich in Brine Ice', '#03182e', '#0b4a6b', '#4fc3e8', '#7fd4f2', 'ocean'],
  ['kestrel', 'Kestrel', 'crystal', 'Sun Crystal', 2950, 1560, 88, 50,
    'dune seas that grow Sun Crystal in the light', '#3a2404', '#8a5a10', '#f2c94c', '#ffd94d', 'dunes'],
  ['vireo', 'Vireo', 'crystal', 'Spore Crystal', 720, 1720, 92, 50,
    'a jungle world breathing Spore Crystal spores', '#06280f', '#14632a', '#5ed67a', '#7ce89b', 'jungle'],
  ['hollowmoon', 'Hollowmoon', 'ice', 'Frost Ice', 1700, 330, 70, 45,
    'a cracked ice moon, rich in Frost Ice', '#101827', '#3a4a63', '#c8d8ee', '#dbe7f7', 'craters'],
  ['cinder-ring', 'Cinder Ring', 'ore', 'Star Ore', 1650, 1150, 78, 55,
    'a shattered ring world, rich in Star Ore', '#1c0f2e', '#4a2a6b', '#b388eb', '#c9a6f2', 'ring'],
  ['aurora-gate', 'Aurora Gate', 'crystal', 'Gate Shard', 3050, 1050, 64, 40,
    'an ancient gate humming with Gate Shard light', '#0a1a24', '#0e5a6b', '#3ce8c8', '#6ef2d8', 'gate'],
];

/** Turn one SITE_ROWS row into the site object the world and renderer use. */
function siteFromRow(row) {
  const [id, name, kind, resource, x, y, radius, amount, blurb, deep, mid, light, glow, feature] = row;
  return {
    id, name, kind, resource, x, y, radius, amount, blurb,
    colours: { deep, mid, light, glow },
    feature,
  };
}

export const SITES = SITE_ROWS.map(siteFromRow);

/** Home base: refuel here. */
export const STATION = { name: 'Lantern Station', x: 1700, y: 1900, radius: 54, refuelRange: 150 };

// ---- presentation ----

/** The star-chart minimap in the HUD's bottom-right corner. */
export const MINIMAP = { width: 220, height: 142, margin: 16 };

export const PALETTE = {
  space: '#04060f',
  nebulaA: '#131a3a',
  nebulaB: '#1c1030',
  star: '#dfe8ff',
  text: '#eef1f5',
  bright: '#ffffff',
  muted: '#9aa5bd',
  dim: '#6b7690',
  panel: 'rgba(8, 14, 30, 0.78)',
  panelEdge: 'rgba(140, 170, 220, 0.35)',
  fuel: '#ffb02e',
  hull: '#4fc3f7',
  ore: '#ff9a3c',
  ice: '#7fd4f2',
  crystal: '#c9a6f2',
  scan: '#3ce8c8',
  danger: '#ff5d5d',
  ok: '#5ed67a',
};

export const FONT = '" ui-monospace", "SF Mono", Menlo, Consolas, monospace';

/** Where the best survey score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';
