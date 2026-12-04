// Every tuning number, colour and place name for Starlight Survey in one place.
// The world is a 3400 x 2200 star map; the renderer draws a 1280x720 camera window
// that follows the survey ship, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The star map the ship flies in, in world pixels. */
export const WORLD = { width: 3400, height: 2200 };

/** The camera window, in screen pixels. */
export const VIEW = { width: 1280, height: 720 };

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

/** Scan: how close the ship must be, and how long the beam must hold on target.
 * Balance: the lock itself was the slow part at 0.9 s — the skill is staying in
 * range, not waiting, so the beam lands in 0.75 s. */
export const SCAN = { range: 150, seconds: 0.75 };
/** Harvest: how close, and how many resource units a second the beam pulls in.
 * Balance: 6 units/s made the haul feel slow against the flight time between
 * worlds; 8 keeps a full site to about 6 seconds of beam time. */
export const HARVEST = { range: 90, rate: 8 };

export const SCORE = {
  scan: 500,
  cache: 50,
  /** Points per resource unit harvested. */
  perUnit: 10,
  /** Time bonus at mission complete: 5 points per second under 10 minutes. */
  timeParSeconds: 600,
  timePerSecond: 5,
};

/** Asteroid belt: a diagonal band of drifting rocks the survey route crosses. */
export const ASTEROIDS = { count: 26, minRadius: 12, maxRadius: 34, maxDrift: 26 };

/** Drifting fuel caches a surveyor can pick up out in the dark. */
export const CACHES = { count: 3, pickupRadius: 46 };

/** The beam: how fast a dropped scan lock decays (progress per second). */
export const BEAM = { lockDecay: 1.0 };

/** The star-chart minimap in the HUD's bottom-right corner. */
export const MINIMAP = { width: 220, height: 142, margin: 16 };

/** The seven places worth reaching. kind is the resource the site holds. */
export const SITES = [
  {
    id: 'emberfall', name: 'Emberfall', kind: 'ore', resource: 'Magma Ore',
    x: 560, y: 420, radius: 96, amount: 60,
    blurb: 'rivers of magma, rich in Magma Ore',
    colours: { deep: '#3d0f02', mid: '#8a2f06', light: '#ff7a1a', glow: '#ff9a3c' },
    feature: 'caldera',
  },
  {
    id: 'tideglass', name: 'Tideglass', kind: 'ice', resource: 'Brine Ice',
    x: 2680, y: 520, radius: 104, amount: 60,
    blurb: 'a world ocean under glass ice, rich in Brine Ice',
    colours: { deep: '#03182e', mid: '#0b4a6b', light: '#4fc3e8', glow: '#7fd4f2' },
    feature: 'ocean',
  },
  {
    id: 'kestrel', name: 'Kestrel', kind: 'crystal', resource: 'Sun Crystal',
    x: 2950, y: 1560, radius: 88, amount: 50,
    blurb: 'dune seas that grow Sun Crystal in the light',
    colours: { deep: '#3a2404', mid: '#8a5a10', light: '#f2c94c', glow: '#ffd94d' },
    feature: 'dunes',
  },
  {
    id: 'vireo', name: 'Vireo', kind: 'crystal', resource: 'Spore Crystal',
    x: 720, y: 1720, radius: 92, amount: 50,
    blurb: 'a jungle world breathing Spore Crystal spores',
    colours: { deep: '#06280f', mid: '#14632a', light: '#5ed67a', glow: '#7ce89b' },
    feature: 'jungle',
  },
  {
    id: 'hollowmoon', name: 'Hollowmoon', kind: 'ice', resource: 'Frost Ice',
    x: 1700, y: 330, radius: 70, amount: 45,
    blurb: 'a cracked ice moon, rich in Frost Ice',
    colours: { deep: '#101827', mid: '#3a4a63', light: '#c8d8ee', glow: '#dbe7f7' },
    feature: 'craters',
  },
  {
    id: 'cinder-ring', name: 'Cinder Ring', kind: 'ore', resource: 'Star Ore',
    x: 1650, y: 1150, radius: 78, amount: 55,
    blurb: 'a shattered ring world, rich in Star Ore',
    colours: { deep: '#1c0f2e', mid: '#4a2a6b', light: '#b388eb', glow: '#c9a6f2' },
    feature: 'ring',
  },
  {
    id: 'aurora-gate', name: 'Aurora Gate', kind: 'crystal', resource: 'Gate Shard',
    x: 3050, y: 1050, radius: 64, amount: 40,
    blurb: 'an ancient gate humming with Gate Shard light',
    colours: { deep: '#0a1a24', mid: '#0e5a6b', light: '#3ce8c8', glow: '#6ef2d8' },
    feature: 'gate',
  },
];

/** Home base: refuel here. */
export const STATION = { name: 'Lantern Station', x: 1700, y: 1900, radius: 54, refuelRange: 150 };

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
