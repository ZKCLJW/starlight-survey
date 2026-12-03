// A tiny seeded random source (mulberry32). Screenshot scenes and the smoke tests pass
// a seed so a staged run always unfolds the same way; live play seeds from the clock.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random float in [lo, hi) drawn from `rand`. */
export function range(rand, lo, hi) {
  return lo + rand() * (hi - lo);
}

/** Random integer in [lo, hi] inclusive drawn from `rand`. */
export function rangeInt(rand, lo, hi) {
  return lo + Math.floor(rand() * (hi - lo + 1));
}

/** Pick one element of `items` drawn from `rand`. */
export function pick(rand, items) {
  return items[Math.floor(rand() * items.length)];
}
