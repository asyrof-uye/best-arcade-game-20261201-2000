// Juice for NOVA CHAIN: particles, shockwave rings, floating score
// popups, screen shake and centre announcements. Pure presentation —
// nothing here changes the score or the rules, only how they feel.
//
// Popup layout: a chain can pop a dozen orbs within a few pixels of each
// other, so popups are laid out collision-aware (stacked upward, then
// sidestepped) and capped at 8 — extras fold their points into the newest
// popup instead of piling unreadable numbers on top of each other.

const MAX_POPUPS = 8;
const POPUP_MIN_DX = 46; // two popups closer than this sideways collide
const POPUP_MIN_DY = 18; // ...and closer than this vertically

export class Fx {
  constructor(rng) {
    this.rng = rng;
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.shakeMag = 0;
    this.announceText = '';
    this.announceTimer = 0;
    this.announceKind = 'frost'; // 'frost' | 'chain'
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const sp = this.rng.range(40, 260);
      this.particles.push({
        x, y,
        px: x, py: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: this.rng.range(0.35, 0.8),
        maxLife: 0.8,
        size: this.rng.range(1.5, 3.5),
        color,
      });
    }
  }

  // A few bright sparks, for a void absorbing a blast.
  sparks(x, y, color, count) {
    this.burst(x, y, color, count);
  }

  ring(x, y, maxR, color) {
    this.rings.push({ x, y, maxR, t: 0, dur: 0.45, color });
  }

  popup(x, y, text, color, points = 0) {
    // Over the cap: fold the points into the newest popup so the chain's
    // total still reads instead of spawning a ninth overlapping number.
    if (this.popups.length >= MAX_POPUPS) {
      const last = this.popups[this.popups.length - 1];
      last.points += points;
      last.text = `+${last.points}`;
      last.t = Math.min(last.t, 0.15);
      return;
    }
    let px = x;
    let py = y;
    // Nudge off any popup already sitting on this spot: stack upward
    // first, then sidestep, so no two numbers ever share a pixel.
    for (let tries = 0; tries < 4; tries++) {
      const hit = this.popups.find((p) => Math.abs(p.x - px) < POPUP_MIN_DX && Math.abs(p.y - py) < POPUP_MIN_DY);
      if (!hit) break;
      if (tries < 2) py -= 20;
      else if (tries === 2) px += 28;
      else px -= 56;
    }
    // Never into the HUD band at the top of the arena.
    py = Math.max(100, py);
    px = Math.max(24, Math.min(936, px));
    this.popups.push({ x: px, y: py, text, color, points, t: 0, dur: 0.8 });
  }

  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  // A short announcement (slow-mo, chain length). Drawn by render.js as a
  // small pill under the HUD — never over the playfield centre.
  announce(text, kind = 'frost') {
    this.announceText = text;
    this.announceKind = kind;
    this.announceTimer = 1.1;
  }

  update(dt) {
    for (const p of this.particles) {
      p.px = p.x;
      p.py = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.dur);
    for (const p of this.popups) {
      p.t += dt;
      p.y -= 40 * dt;
    }
    this.popups = this.popups.filter((p) => p.t < p.dur);
    if (this.announceTimer > 0) this.announceTimer -= dt;
    this.shakeMag = Math.max(0, this.shakeMag - dt * 14);
  }

  // Offset the whole scene by the current shake (decays to zero).
  shakeOffset() {
    if (this.shakeMag <= 0.01) return { x: 0, y: 0 };
    const m = this.shakeMag;
    return {
      x: (this.rng.next() - 0.5) * 2 * m,
      y: (this.rng.next() - 0.5) * 2 * m,
    };
  }

  clear() {
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.shakeMag = 0;
    this.announceText = '';
    this.announceTimer = 0;
    this.announceKind = 'frost';
  }
}
