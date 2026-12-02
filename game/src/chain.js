// The chain reaction for NOVA CHAIN: detonations, propagation, scoring.
// One rule drives everything: a blast primes every orb it touches, and
// each primed orb blows a moment later and primes the next ring. A chain
// is one player detonation plus everything it sets off; the longer the
// chain, the more each orb in it is worth.

import { CHAIN, ORBS } from './config.js';

export class ChainReactor {
  constructor() {
    this.blasts = []; // {x, y, r, maxR, t, dur, fromPlayer, color}
    this.chainActive = false;
  }

  get settled() {
    if (this.blasts.length > 0) return false;
    return true;
  }

  // What a detonation at (x, y) would catch, before the player commits:
  // the orbs inside the player's blast radius, then everything the chain
  // would reach from them. Pure prediction — no state changes. A void
  // hit by the player's own blast is destroyed outright; a chain blast
  // dies on a void, so voids never appear in the second ring.
  preview(x, y, g) {
    const first = g.field.inRadius(x, y, CHAIN.playerRadius).filter((o) => o.state === 'idle');
    const caught = new Set(first);
    const rest = [];
    let frontier = first.filter((o) => o.type !== 'void');
    while (frontier.length > 0) {
      const next = [];
      for (const o of frontier) {
        for (const p of g.field.inRadius(o.x, o.y, ORBS.blastRadius[o.type])) {
          if (p.state !== 'idle' || p.type === 'void' || caught.has(p)) continue;
          caught.add(p);
          rest.push(p);
          next.push(p);
        }
      }
      frontier = next;
    }
    return { first, rest };
  }

  // A blast is finished when its ring has fully expanded and faded.
  update(dt, g) {
    const slow = g.slowTimer > 0 ? 1.6 : 1; // slow-mo stretches the ripple
    // Advance primed orbs toward their explosion.
    for (const o of g.field.orbs) {
      if (o.state === 'primed' && o.primeTimer <= 0) {
        this._explodeOrb(o, g);
      }
    }
    // Expand blasts; each one primes what its ring reaches.
    for (const b of this.blasts) {
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.r = b.maxR * (1 - Math.pow(1 - k, 3)); // easeOutCubic
      const caught = g.field.inRadius(b.x, b.y, b.r);
      for (const o of caught) {
        if (o.state !== 'idle') continue;
        if (o.type === 'void') {
          if (!b.fromPlayer) {
            // A chain blast dies on a void orb: it flashes, absorbs the
            // ring, and never passes the chain on.
            if (o.flash <= 0) {
              o.flash = 1;
              g.sounds.voidAbsorb();
              g.fx.sparks(o.x, o.y, '#ff3df0', 6);
            }
            continue;
          }
          // A direct player detonation clears a void outright.
          o.state = 'gone';
          g.fx.burst(o.x, o.y, '#ff3df0', 14);
          continue;
        }
        const dist = Math.hypot(o.x - b.x, o.y - b.y);
        o.state = 'primed';
        o.primeTimer = (CHAIN.primeDelayBase + dist * CHAIN.primeDelayPerPx) * slow;
      }
    }
    this.blasts = this.blasts.filter((b) => b.t < b.dur);
    // The chain is over once nothing is primed and no ring is expanding.
    const anyPrimed = g.field.orbs.some((o) => o.state === 'primed');
    if (this.chainActive && this.blasts.length === 0 && !anyPrimed) {
      this.chainActive = false;
      if (g.chainLength >= 8) g.fx.announce(`CHAIN ×${g.chainLength}`, 'chain');
      g.chainLength = 0;
    }
  }

  // The player's detonation at the cursor. Returns false when it cannot
  // fire (no charges left, or a chain is still resolving).
  detonate(x, y, g) {
    if (g.charges <= 0 || this.chainActive) return false;
    g.charges -= 1;
    g.detonationsUsed += 1;
    g.chainLength = 0;
    g.chainPeak = 0;
    this.chainActive = true;
    this.blasts.push({
      x, y, r: 0, maxR: CHAIN.playerRadius, t: 0, dur: 0.45,
      fromPlayer: true, color: '#ffffff',
    });
    g.sounds.detonate();
    g.fx.ring(x, y, CHAIN.playerRadius, '#ffffff');
    g.fx.shake(3);
    return true;
  }

  _explodeOrb(o, g) {
    o.state = 'gone';
    g.chainLength += 1;
    g.chainPeak = Math.max(g.chainPeak, g.chainLength);
    const mult = Math.min(1 + CHAIN.multiplierStep * (g.chainLength - 1), CHAIN.multiplierMax);
    const base = ORBS.points[o.type];
    const points = Math.round(base * mult);
    g.score += points;
    g.destroyed += 1;
    const color = ORBS.colors[o.type];
    g.fx.burst(o.x, o.y, color, o.type === 'gold' ? 18 : 12);
    g.fx.popup(o.x, o.y, `+${points}`, color, points);
    g.fx.ring(o.x, o.y, ORBS.blastRadius[o.type], color);
    g.sounds.chainPop(g.chainLength);
    if (o.type === 'gold') g.sounds.gold();
    if (o.type === 'frost') {
      g.slowTimer = CHAIN.slowDuration;
      g.sounds.frost();
      g.fx.announce('SLOW-MO', 'frost');
    }
    this.blasts.push({
      x: o.x, y: o.y, r: 0, maxR: ORBS.blastRadius[o.type], t: 0, dur: 0.4,
      fromPlayer: false, color,
    });
    if (g.chainLength >= 12) g.fx.shake(2);
  }
}
