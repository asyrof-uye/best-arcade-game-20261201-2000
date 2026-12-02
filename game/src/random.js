// Seeded random numbers for NOVA CHAIN.
// One tiny job: deterministic randomness. The game uses mulberry32 so a
// screenshot stage can replay the exact same orb field every time, while
// normal play seeds from the clock.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // Float in [min, max).
    range(min, max) {
      return min + (max - min) * next();
    },
    // Integer in [min, max].
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    // Pick one element of an array.
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    // True with probability p.
    chance(p) {
      return next() < p;
    },
  };
}
