// Starlight Survey — world tuning and content tables.
//
// One job: every number and named thing the game is built from, so the
// other modules read their facts here instead of scattering literals.
// The Lantern Reach is a 3400 by 2200 chart; seven worlds are worth
// reaching, each holding one of three resources.

/** The charted region, in world units. */
export const MAP_WIDTH = 3400;
export const MAP_HEIGHT = 2200;

/** The ship the player flies. */
export const SHIP = {
  radius: 15,
  turnRate: 3.4,
  thrustAccel: 300,
  maxSpeed: 430,
  brakeRate: 2.4,
  spawnX: 1700,
  spawnY: 800,
  spawnAngle: -Math.PI / 2,
};

/** Fuel, hull and the economy around them. */
export const ECONOMY = {
  fuelStart: 100,
  hullStart: 100,
  thrustBurn: 3.2,
  brakeBurn: 1.2,
  mouseBurn: 3.2,
  stationRefill: 45,
  stationRadius: 235,
  cacheRefill: 50,
  cacheRadius: 48,
  asteroidDamage: 12,
  invulnSeconds: 1.2,
};

/** The scan beam and the tractor beam. */
export const BEAMS = {
  scanSeconds: 0.9,
  scanReach: 140,
  harvestReach: 80,
  harvestRate: 7,
  worldYield: 40,
};

/** What a chart and a haul are worth. */
export const SCORING = {
  chartPoints: 500,
  perUnitPoints: 10,
  timeBonusWindow: 480,
  timeBonusRate: 6,
};

/** The three resources a world can hold. */
export const RESOURCES = {
  ore: { key: 'ore', name: 'Magma Ore', short: 'ORE', color: '#ff9a3d' },
  ice: { key: 'ice', name: 'Brine Ice', short: 'ICE', color: '#7fd4ff' },
  crystal: { key: 'crystal', name: 'Sun Crystal', short: 'CRYSTAL', color: '#ffe066' },
};

/**
 * The seven worlds. Each row is one place worth flying to: where it sits,
 * how big it is, what it looks like, and what it yields. Emberfall's
 * position is the anchor the whole chart is built around.
 */
export const WORLDS = [
  {
    id: 'emberfall', name: 'Emberfall', kind: 'lava', x: 560, y: 420, radius: 96,
    resource: 'ore',
    blurb: 'a lava world, rivers of melt under a black crust',
    palette: { deep: '#3a0d02', base: '#a83208', light: '#ff7a1a', glow: '#ff5a00', land: '#571505' },
  },
  {
    id: 'tideglass', name: 'Tideglass', kind: 'ocean', x: 1560, y: 360, radius: 110,
    resource: 'ice',
    blurb: 'an ocean world, one unbroken sea under thin cloud',
    palette: { deep: '#04263e', base: '#0e6ea8', light: '#6fd3ff', glow: '#2fa8e0', land: '#0a4a72' },
  },
  {
    id: 'kestrel', name: 'Kestrel', kind: 'dune', x: 2620, y: 520, radius: 100,
    resource: 'crystal',
    blurb: 'a dune world, crystal sands singing in the wind',
    palette: { deep: '#4a2f06', base: '#c98f2e', light: '#ffd98a', glow: '#e0a83c', land: '#8a5f16' },
  },
  {
    id: 'vireo', name: 'Vireo', kind: 'jungle', x: 760, y: 1420, radius: 104,
    resource: 'crystal',
    blurb: 'a jungle world, green canopy over warm rain',
    palette: { deep: '#0a2e12', base: '#1f7a34', light: '#7fe08a', glow: '#3fae5a', land: '#145224' },
  },
  {
    id: 'hollowmoon', name: 'Hollowmoon', kind: 'ice', x: 1740, y: 1500, radius: 88,
    resource: 'ice',
    blurb: 'an ice world, still seas frozen mid-wave',
    palette: { deep: '#16283e', base: '#9db8cc', light: '#eef7ff', glow: '#a8c8e0', land: '#5f7d95' },
  },
  {
    id: 'cinder', name: 'Cinder Ring', kind: 'ringed', x: 2720, y: 1560, radius: 120,
    resource: 'ore',
    blurb: 'a ringed world, ash bands circling a rusted giant',
    palette: { deep: '#2e1a08', base: '#9a6a2e', light: '#e8b878', glow: '#c98f4a', land: '#6a4416' },
  },
  {
    id: 'aurora', name: 'Aurora Gate', kind: 'anomaly', x: 3150, y: 1080, radius: 70,
    resource: 'crystal',
    blurb: 'an anomaly, a gate of light that hums when scanned',
    palette: { deep: '#160a33', base: '#6a3fd4', light: '#c9a8ff', glow: '#9a6fff', land: '#3d1f7a' },
  },
];

/** The Lantern Station: park close and it refills the tanks. */
export const STATION = { x: 1700, y: 1100, radius: 46 };

/** Three fuel caches drifting in the dark, each good for one refill. */
export const CACHE_SPOTS = [
  { x: 1100, y: 900 },
  { x: 2300, y: 1050 },
  { x: 2950, y: 760 },
];

/** The asteroid belt: a band of drifting rock crossing the chart. */
export const BELT = {
  count: 26,
  fromX: 220,
  fromY: 320,
  toX: 3200,
  toY: 1920,
  spread: 260,
  minRadius: 13,
  maxRadius: 32,
  minSpeed: 5,
  maxSpeed: 16,
};

/** The seed every deterministic layout is drawn from. */
export const WORLD_SEED = 20261204;

/** The fixed render moment the still scenes are drawn at. */
export const SHOT_TIME = 12.5;
