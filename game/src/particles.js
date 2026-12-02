// Juice for NOVA CHAIN: particles, shockwave rings, floating score
// popups, screen shake and centre announcements. Pure presentation —
// nothing here changes the score or the rules, only how they feel.
//
// Popup layout: a chain can pop a dozen orbs within a few pixels of each
// other, so popups fan out radially from their spawn point (a spiral
// search: rings at increasing radius, 8 directions each) and are capped
// at 8 — extras fold their points into the newest popup instead of
// piling unreadable numbers on top of each other. A popup is NEVER
// placed under the cursor reticle: the reticle is parked at the
// detonation point, exactly where popups spawn, so every candidate is
// tested against the reticle at both its spawn spot and where it will
// have risen to by the end of its life. Popups hold full opacity for
// most of their life and fade only at the end, so a number caught
// mid-life still reads at a glance.

export const POPUP_DUR = 1.0; // seconds a popup lives
export const POPUP_HOLD = 0.75; // seconds at full opacity before fading
export const POPUP_RISE = 28; // px/s upward drift (small: placement must hold)

const MAX_POPUPS = 8;
const POPUP_MIN_DX = 58; // two popup centres closer than this sideways collide
const POPUP_MIN_DY = 24; // ...and closer than this vertically
const POPUP_HALF_W = 28; // half the width of the widest popup text ("+712")
const POPUP_HALF_H = 10; // half the height of a popup line
const RETICLE_CLEAR = 22; // px clear of the reticle's circle + crosshair arms
const POPUP_MIN_Y = 140; // never into the HUD band (quota text ends ~88, pill ~106-136)
const POPUP_MAX_Y = 500; // never into the footer
const POPUP_MIN_X = 32;
const POPUP_MAX_X = 928;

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
    this.cursorX = 0;
    this.cursorY = 0;
    this.cursorActive = false; // the reticle's spot, synced each frame
  }

  // The reticle's current position, synced every frame from main.js so
  // the fan-out can keep popups clear of it. Inactive while the mouse
  // has never been seen (keyboard-only play): no reticle is drawn, so
  // there is nothing to avoid.
  setCursor(x, y, active) {
    this.cursorX = x;
    this.cursorY = y;
    this.cursorActive = active;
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

  // Distance from (cx, cy) to the popup text box centred at (px, py):
  // zero when the point is inside the box, else the gap to its edge.
  _rectClear(cx, cy, px, py) {
    const dx = Math.max(Math.abs(cx - px) - POPUP_HALF_W, 0);
    const dy = Math.max(Math.abs(cy - py) - POPUP_HALF_H, 0);
    return Math.hypot(dx, dy);
  }

  // Is (px, py) a legal popup centre — clear of other popups, clear of
  // the reticle at both the spawn spot and where the popup will have
  // risen to, and inside the safe area?
  _placeOk(px, py) {
    if (px < POPUP_MIN_X || px > POPUP_MAX_X || py < POPUP_MIN_Y || py > POPUP_MAX_Y) return false;
    for (const p of this.popups) {
      if (Math.abs(p.x - px) < POPUP_MIN_DX && Math.abs(p.y - py) < POPUP_MIN_DY) return false;
    }
    if (this.cursorActive) {
      if (this._rectClear(this.cursorX, this.cursorY, px, py) < RETICLE_CLEAR) return false;
      if (this._rectClear(this.cursorX, this.cursorY, px, py - POPUP_RISE * POPUP_DUR) < RETICLE_CLEAR) return false;
    }
    return true;
  }

  // How good is (px, py): the smallest clearance ratio it has (1.0 =
  // just legal). Used to pick the least-bad spot when the field is too
  // crowded for any legal one.
  _placeScore(px, py) {
    let worst = Infinity;
    for (const p of this.popups) {
      const clear = Math.max(Math.abs(p.x - px) / POPUP_MIN_DX, Math.abs(p.y - py) / POPUP_MIN_DY);
      worst = Math.min(worst, clear);
    }
    if (this.cursorActive) {
      worst = Math.min(worst, this._rectClear(this.cursorX, this.cursorY, px, py) / RETICLE_CLEAR);
      worst = Math.min(worst, this._rectClear(this.cursorX, this.cursorY, px, py - POPUP_RISE * POPUP_DUR) / RETICLE_CLEAR);
    }
    return worst;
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
    // Radial fan-out: rings at increasing radius, 8 directions each,
    // odd rings offset by half a step. The first legal spot wins; when
    // the field is too crowded for any legal spot, the least-bad one
    // wins, so a popup always lands somewhere readable.
    const RINGS = [0, 28, 52, 76, 100];
    let best = null;
    let bestScore = -Infinity;
    for (let ring = 0; ring < RINGS.length; ring++) {
      const r = RINGS[ring];
      const steps = r === 0 ? 1 : 8;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2 + (ring % 2 ? Math.PI / 8 : 0);
        const px = Math.max(POPUP_MIN_X, Math.min(POPUP_MAX_X, x + Math.cos(a) * r));
        const py = Math.max(POPUP_MIN_Y, Math.min(POPUP_MAX_Y, y + Math.sin(a) * r));
        if (this._placeOk(px, py)) {
          this.popups.push({ x: px, y: py, text, color, points, t: 0, dur: POPUP_DUR });
          return;
        }
        const score = this._placeScore(px, py);
        if (score > bestScore) {
          bestScore = score;
          best = { x: px, y: py };
        }
      }
    }
    const spot = best ?? {
      x: Math.max(POPUP_MIN_X, Math.min(POPUP_MAX_X, x)),
      y: Math.max(POPUP_MIN_Y, Math.min(POPUP_MAX_Y, y)),
    };
    this.popups.push({ x: spot.x, y: spot.y, text, color, points, t: 0, dur: POPUP_DUR });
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
      p.y -= POPUP_RISE * dt;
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
    this.cursorX = 0;
    this.cursorY = 0;
    this.cursorActive = false;
  }
}
