// Input for NOVA CHAIN: mouse and keyboard, one job.
// The game reads this each frame; nothing here knows about game rules.
// The cursor lives in arena coordinates (960x540) so the game never cares
// how big the browser window is.

import { ARENA } from './config.js';

export class Input {
  constructor(canvas, onDetonate, onAction) {
    this.canvas = canvas;
    this.onDetonate = onDetonate; // (x, y) in arena coords
    this.onAction = onAction; // (kind) for pause/restart/mute/start
    this.mouseX = ARENA.width / 2;
    this.mouseY = ARENA.height / 2;
    this.mouseSeen = false;
    this.keys = new Set();
    this._bind();
  }

  _toArena(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / ARENA.width, rect.height / ARENA.height);
    const ox = (rect.width - ARENA.width * scale) / 2;
    const oy = (rect.height - ARENA.height * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }

  _bind() {
    this.canvas.addEventListener('mousemove', (e) => {
      const p = this._toArena(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseSeen = true;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      const p = this._toArena(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseSeen = true;
      if (e.button === 0) this.onDetonate(p.x, p.y);
    });
    // Touch: same as a click, and the page never scrolls under a finger.
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      const p = this._toArena(t.clientX, t.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseSeen = true;
      this.onDetonate(p.x, p.y);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        this.onDetonate(this.mouseX, this.mouseY);
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        this.onAction('pause');
      } else if (e.code === 'KeyR') {
        this.onAction('restart');
      } else if (e.code === 'KeyM') {
        this.onAction('mute');
      } else if (e.code === 'Enter') {
        this.onAction('confirm');
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  // Arrow keys steer the cursor for keyboard-only play; called each frame.
  steerCursor(dt) {
    const speed = 620; // px/s in arena coords
    let dx = 0;
    let dy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) dy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) dy += 1;
    if (dx === 0 && dy === 0) return;
    const len = Math.hypot(dx, dy);
    this.mouseX = Math.max(0, Math.min(ARENA.width, this.mouseX + (dx / len) * speed * dt));
    this.mouseY = Math.max(0, Math.min(ARENA.height, this.mouseY + (dy / len) * speed * dt));
    this.mouseSeen = true;
  }
}
