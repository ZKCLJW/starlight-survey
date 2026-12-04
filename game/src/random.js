// Starlight Survey — seeded randomness.
//
// One job: deterministic pseudo-random numbers, so the starfield, the
// asteroid belt and every surface marking land in the same place on
// every run and every screenshot is reproducible.

/** A small fast seeded generator (mulberry32). */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number between lo and hi, drawn from rng. */
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

/** An integer between lo and hi inclusive, drawn from rng. */
export function rangeInt(rng, lo, hi) {
  return Math.floor(range(rng, lo, hi + 1));
}

/** One element of arr, drawn from rng. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * A stable 0..1 value for a pair of coordinates, used for surface
 * markings that must not move between frames.
 */
export function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The background stars, in two layers: near stars drawn in world space
 * and far stars drawn with a parallax factor. Both are fixed by seed.
 */
export function makeStarfield(seed, width, height) {
  const rng = createRng(seed);
  const near = [];
  const far = [];
  for (let i = 0; i < 520; i++) {
    near.push({
      x: rng() * width,
      y: rng() * height,
      r: range(rng, 0.6, 1.9),
      tw: range(rng, 0, Math.PI * 2),
      warm: rng() < 0.22,
    });
  }
  for (let i = 0; i < 260; i++) {
    far.push({
      x: rng() * width,
      y: rng() * height,
      r: range(rng, 0.4, 1.1),
      tw: range(rng, 0, Math.PI * 2),
      warm: rng() < 0.18,
    });
  }
  return { near, far };
}

/** Soft nebula blobs for the backdrop, fixed by seed. */
export function makeNebulae(seed, width, height) {
  const rng = createRng(seed + 77);
  const blobs = [];
  const tones = ['#1c2a5e', '#3a1c5e', '#0e3a4a', '#4a1c2e', '#1c3a2e'];
  for (let i = 0; i < 9; i++) {
    blobs.push({
      x: rng() * width,
      y: rng() * height,
      r: range(rng, 260, 620),
      color: pick(rng, tones),
      alpha: range(rng, 0.10, 0.20),
    });
  }
  return blobs;
}
