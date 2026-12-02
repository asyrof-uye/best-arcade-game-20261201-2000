// The orb field for NOVA CHAIN: spawning, drifting, and orb types.
// Orbs never teleport: each one wanders on a smooth curving path, turning
// gently and bouncing off the arena walls, so the field always reads as
// alive but never jerky.

import { ARENA, ORBS, WAVES } from './config.js';

export class OrbField {
  constructor(rng) {
    this.rng = rng;
    this.orbs = [];
    this.speed = ORBS.speedBase;
  }

  get alive() {
    return this.orbs.filter((o) => o.state !== 'gone');
  }

  // Fill the field for a wave. Orbs spawn in loose clusters, never spread
  // evenly: a chain needs neighbours to jump to, and aiming at a dense
  // cluster is the skill the game teaches. Voids are placed after the
  // rest, near cluster edges, so they threaten chains without replacing
  // a counted orb.
  spawnWave(wave) {
    const rng = this.rng;
    this.orbs = [];
    this.speed = Math.min(ORBS.speedBase + ORBS.speedPerWave * (wave - 1), ORBS.speedMax);
    const count = WAVES.orbCount(wave);
    const m = ARENA.margin;
    // Cluster centres: spread across the arena, away from the walls.
    const clusters = [];
    const nClusters = 4 + Math.min(wave, 4);
    for (let i = 0; i < nClusters; i++) {
      clusters.push({ x: rng.range(m + 60, ARENA.width - m - 60), y: rng.range(m + 60, ARENA.height - m - 60) });
    }
    for (let i = 0; i < count; i++) {
      let type = 'core';
      const roll = rng.next();
      if (roll < WAVES.goldChance) type = 'gold';
      else if (roll < WAVES.goldChance + WAVES.frostChance) type = 'frost';
      const c = clusters[i % clusters.length];
      // Gaussian-ish scatter around the centre: two uniform draws averaged.
      const ox = (rng.range(-1, 1) + rng.range(-1, 1)) * 70;
      const oy = (rng.range(-1, 1) + rng.range(-1, 1)) * 70;
      const orb = this._makeOrb(type, rng);
      orb.x = Math.max(m, Math.min(ARENA.width - m, c.x + ox));
      orb.y = Math.max(m, Math.min(ARENA.height - m, c.y + oy));
      this.orbs.push(orb);
    }
    const voids = WAVES.voidCount(wave);
    for (let i = 0; i < voids; i++) {
      const c = clusters[rng.int(0, clusters.length - 1)];
      const a = rng.range(0, Math.PI * 2);
      const orb = this._makeOrb('void', rng);
      orb.x = Math.max(m, Math.min(ARENA.width - m, c.x + Math.cos(a) * rng.range(90, 140)));
      orb.y = Math.max(m, Math.min(ARENA.height - m, c.y + Math.sin(a) * rng.range(90, 140)));
      this.orbs.push(orb);
    }
  }

  _makeOrb(type, rng) {
    const m = ARENA.margin;
    return {
      type,
      x: rng.range(m, ARENA.width - m),
      y: rng.range(m, ARENA.height - m),
      angle: rng.range(0, Math.PI * 2),
      speed: this.speed * rng.range(0.75, 1.25),
      radius: type === 'void' ? ORBS.radiusMax + 2 : rng.range(ORBS.radiusMin, ORBS.radiusMax),
      state: 'idle', // idle | primed | gone
      primeTimer: 0,
      flash: 0, // void absorb flash, 0..1
      pulse: rng.range(0, Math.PI * 2), // idle breathing phase
      seed: rng.next() * 1000,
    };
  }

  // Advance every orb one step. `slow` is the frost slow-mo factor (1 = off).
  update(dt, slow) {
    for (const o of this.orbs) {
      if (o.state === 'gone') continue;
      if (o.flash > 0) o.flash = Math.max(0, o.flash - dt * 2.5);
      o.pulse += dt * 3;
      if (o.state === 'primed') {
        o.primeTimer -= dt;
        continue; // primed orbs hang in place, flashing, until they blow
      }
      // Gentle wandering: the heading turns a little every frame, so the
      // path curves instead of snapping. Speed eases with frost slow-mo.
      o.angle += (this.rng.next() - 0.5) * ORBS.turnRate * dt * 2;
      const v = o.speed * slow;
      o.x += Math.cos(o.angle) * v * dt;
      o.y += Math.sin(o.angle) * v * dt;
      // Bounce off the walls by reflecting the heading, never clamping.
      if (o.x < o.radius) { o.x = o.radius; o.angle = Math.PI - o.angle; }
      if (o.x > ARENA.width - o.radius) { o.x = ARENA.width - o.radius; o.angle = Math.PI - o.angle; }
      if (o.y < o.radius) { o.y = o.radius; o.angle = -o.angle; }
      if (o.y > ARENA.height - o.radius) { o.y = ARENA.height - o.radius; o.angle = -o.angle; }
    }
  }

  // Orbs whose centre is inside a circle, excluding the gone ones.
  inRadius(x, y, radius) {
    const out = [];
    const r2 = radius * radius;
    for (const o of this.orbs) {
      if (o.state === 'gone') continue;
      const dx = o.x - x;
      const dy = o.y - y;
      if (dx * dx + dy * dy <= r2) out.push(o);
    }
    return out;
  }

  // The orb with the most neighbours inside `radius`: the best place to
  // detonate, and the orb the wave-1 tutorial points at.
  densestPoint(radius) {
    let best = null;
    let bestCount = -1;
    for (const o of this.alive) {
      let count = 0;
      for (const p of this.alive) {
        if (p === o) continue;
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        if (dx * dx + dy * dy < radius * radius) count++;
      }
      if (count > bestCount) {
        bestCount = count;
        best = o;
      }
    }
    return best;
  }
}
