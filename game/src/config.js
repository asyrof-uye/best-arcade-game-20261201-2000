// Tuning for NOVA CHAIN: every number that shapes the game lives here,
// so balancing a wave is a one-line edit, never a hunt through logic.

export const ARENA = {
  width: 960,
  height: 540,
  // Orbs spawn inside this margin so none is ever half off-screen.
  margin: 46,
};

export const ORBS = {
  radiusMin: 11,
  radiusMax: 14,
  // Drift speed in px/s at wave 1, then +perWave each wave, capped.
  speedBase: 26,
  speedPerWave: 4,
  speedMax: 72,
  // How fast an orb's heading wanders (radians/s of random turn).
  turnRate: 0.9,
  // Blast radius of one exploding orb, by type. Wide enough that a blast
  // usually reaches at least one neighbour: a chain must be able to grow.
  blastRadius: { core: 72, gold: 72, frost: 72, void: 0 },
  // Points for destroying one orb, before the chain multiplier.
  points: { core: 10, gold: 30, frost: 15, void: 0 },
  // Colours: high contrast on the dark field, one hue per meaning.
  colors: {
    core: '#35e0ff',
    gold: '#ffc23d',
    frost: '#bfe9ff',
    void: '#ff3df0',
  },
  glow: {
    core: 'rgba(53,224,255,0.55)',
    gold: 'rgba(255,194,61,0.6)',
    frost: 'rgba(191,233,255,0.6)',
    void: 'rgba(255,61,240,0.55)',
  },
};

export const WAVES = {
  // Orbs on the field at the start of wave n (1-based). Dense enough that
  // a well-aimed detonation starts a real chain, not a lone pop.
  orbCount(wave) {
    return Math.min(26 + 4 * (wave - 1), 60);
  },
  // Orbs the player must destroy to clear wave n: under half the field,
  // so three good detonations can clear a wave and a bad one still hurts.
  quota(wave) {
    return Math.round(this.orbCount(wave) * 0.5);
  },
  // Detonations the player gets for wave n.
  charges(wave, bonusCharges) {
    return Math.min(3 + bonusCharges, 5);
  },
  // Void orbs appear from wave 3 and never count toward the quota.
  voidCount(wave) {
    return wave < 3 ? 0 : Math.min(wave - 2, 6);
  },
  // Chance an orb is gold / frost (voids are placed separately).
  goldChance: 0.1,
  frostChance: 0.08,
};

export const CHAIN = {
  // Player detonation radius at the cursor.
  playerRadius: 95,
  // Chain multiplier: 1 + step per extra orb, capped.
  multiplierStep: 0.2,
  multiplierMax: 5,
  // Priming delay grows with distance so a chain visibly ripples outward.
  primeDelayBase: 0.05,
  primeDelayPerPx: 1 / 1400,
  // Frost slow-mo: orb speed factor and duration in seconds.
  slowFactor: 0.35,
  slowDuration: 3,
};

export const SCORE = {
  waveClearBase: 100, // times the wave number
  chargeBonus: 50, // per unused charge on a wave clear
  oneShotBonus: 250, // clear the wave with a single detonation
};

export const LIVES = 3;

export const HUD = {
  font: "'Segoe UI', system-ui, -apple-system, sans-serif",
};
