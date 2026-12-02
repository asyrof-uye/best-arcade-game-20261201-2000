// Juice for NOVA CHAIN: particles, shockwave rings, floating score
// popups, screen shake and centre announcements. Pure presentation —
// nothing here changes the score or the rules, only how they feel.

export class Fx {
  constructor(rng) {
    this.rng = rng;
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.shakeMag = 0;
    this.announceText = '';
    this.announceTimer = 0;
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

  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, t: 0, dur: 0.9 });
  }

  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  announce(text) {
    this.announceText = text;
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
      p.y -= 34 * dt;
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
  }
}
