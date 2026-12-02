// NOVA CHAIN: boot, state machine and the main loop.
// One rule in ten seconds: click an orb, chain the blast, clear the quota.
// States: title -> play -> (paused) -> gameover, with a short breather
// between waves. Nothing here draws; render.js owns every pixel.
//
// Countable systems (all visible in play, all in the cover caption):
//   3 orb types — core (10 pts), gold (30 pts, x3), frost (slow-mo 3s),
//     void (swallows chains; only a direct hit clears it)
//   3 charges per wave (+1 for a one-shot clear, max 5)
//   quota per wave (half the field) · chain multiplier up to x5
//   one-shot wave clear +250 · escalating waves (more orbs, voids from wave 3)

import { ARENA, CHAIN, LIVES, SCORE, WAVES } from './config.js';
import { SoundBank } from './audio.js';
import { ChainReactor } from './chain.js';
import { Input } from './input.js';
import { OrbField } from './orbs.js';
import { Fx } from './particles.js';
import { makeRng } from './random.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rng = makeRng((Date.now() % 2147483647) || 1);
    this.sounds = new SoundBank();
    this.fx = new Fx(this.rng);
    this.field = new OrbField(this.rng);
    this.chain = new ChainReactor();
    this.input = new Input(canvas, (x, y) => this.detonateAt(x, y), (kind) => this.action(kind));
    this.state = 'title';
    this.time = 0;
    this.frozen = false; // staged screenshots hold still
    this.staging = false; // true while a shot is being built
    this.coverTitle = false; // staged cover shot only: name + systems caption
    this.bannerZone = 'center'; // 'pill' for wave-start, 'center' between waves
    this.best = 0;
    this.resetRun();
    this.field.spawnWave(1);
    this.quota = WAVES.quota(1);
    this._resize();
    window.addEventListener('resize', () => this._resize());
    // A staged screenshot (?shot=play etc.) replaces live play entirely.
    const shot = new URLSearchParams(window.location.search).get('shot');
    if (shot) {
      this.staging = true;
      stageShot(this, shot, (dt) => this._updatePlaying(dt));
      this.staging = false;
    }
    this._last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.033, Math.max(0, (now - this._last) / 1000));
      this._last = now;
      this.time += dt;
      if (!this.frozen) this.update(dt);
      render(this.ctx, this, this.time);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  resetRun() {
    this.score = 0;
    this.wave = 1;
    this.lives = LIVES;
    this.destroyed = 0;
    this.detonationsUsed = 0;
    this.bonusCharges = 0;
    this.chainLength = 0;
    this.chainPeak = 0;
    this.slowTimer = 0;
    this.bannerTimer = 0;
    this.bannerTitle = '';
    this.bannerSub = '';
    this.betweenTimer = 0;
    this.betweenAction = null;
    this.overReason = '';
    this.bannerZone = 'center';
    this.tutorial = false; // wave-1 cue: ring + label on the best orb
    this.tutorialDone = false; // the first detonation of the run ends it
    this.tutorialOrb = null; // the orb the cue points at (it drifts)
    this.fx.clear();
    this.chain.blasts = [];
    this.chain.chainActive = false;
  }

  startGame() {
    this.resetRun();
    this.state = 'play';
    this._startWave(1);
    this.sounds.unlock();
    this.sounds.click();
  }

  _startWave(n) {
    this.wave = n;
    this.field.spawnWave(n);
    this.quota = WAVES.quota(n);
    this.destroyed = 0;
    this.detonationsUsed = 0;
    this.charges = WAVES.charges(n, this.bonusCharges);
    this.maxCharges = this.charges;
    this.bannerTitle = `WAVE ${n}`;
    this.bannerSub = `QUOTA ${this.quota} ORBS · ${this.charges} CHARGES`;
    this.bannerZone = 'pill'; // play is live at once: the pill, not the centre
    this.bannerTimer = 1.6;
    // Wave 1 only, until the first detonation of the run: point at the
    // best orb to click and say so. The cue dies the moment the player
    // fires — a retry of wave 1 never shows it again.
    if (n === 1 && !this.tutorialDone) {
      this.tutorialOrb = this.field.densestPoint(CHAIN.playerRadius);
      this.tutorial = this.tutorialOrb !== null;
    } else {
      this.tutorialOrb = null;
      this.tutorial = false;
    }
    this._status(`Wave ${n}: clear ${this.quota} orbs with ${this.charges} charges. Score ${this.score}.`);
  }

  // The screen-reader status line (index.html #status): state changes only.
  _status(text) {
    const el = document.getElementById('status');
    if (el) el.textContent = text;
  }

  detonateAt(x, y) {
    this.sounds.unlock();
    if (this.state === 'title' || this.state === 'gameover') {
      this.startGame();
      return;
    }
    if (this.state !== 'play' || this.betweenTimer > 0) return;
    if (this.chain.detonate(x, y, this)) {
      // The first detonation of the run ends the wave-1 tutorial: the
      // player has learned the one action the game needs.
      this.tutorialDone = true;
      this.tutorial = false;
      this.tutorialOrb = null;
    }
  }

  action(kind) {
    this.sounds.unlock();
    if (kind === 'pause') {
      if (this.state === 'play') this.state = 'paused';
      else if (this.state === 'paused') this.state = 'play';
    } else if (kind === 'restart') {
      this.startGame();
    } else if (kind === 'mute') {
      this.sounds.toggleMute();
    } else if (kind === 'confirm') {
      if (this.state === 'title' || this.state === 'gameover') this.startGame();
    }
  }

  update(dt) {
    if (this.state === 'paused') return;
    if (this.state !== 'play') {
      // Title and game-over screens keep their orbs drifting behind them.
      this.field.update(dt, 1);
      this.fx.update(dt);
      return;
    }
    this.input.steerCursor(dt);
    this._updatePlaying(dt);
  }

  _updatePlaying(dt) {
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    // Sync the reticle spot into the FX layer before anything spawns a
    // popup: the fan-out keeps every popup clear of the reticle.
    this.fx.setCursor(this.input.mouseX, this.input.mouseY, this.input.mouseSeen);
    const slow = this.slowTimer > 0 ? CHAIN.slowFactor : 1;
    this.field.update(dt, slow);
    this.chain.update(dt, this);
    this.fx.update(dt);
    if (this.staging) return; // staged shots never judge a wave
    if (this.betweenTimer > 0) {
      this.betweenTimer -= dt;
      if (this.betweenTimer <= 0) {
        if (this.betweenAction === 'next') this._startWave(this.wave + 1);
        else if (this.betweenAction === 'retry') this._startWave(this.wave);
        this.betweenAction = null;
      }
      return;
    }
    // Judge the wave only once the last ring has faded and nothing is primed.
    const settled = this.chain.blasts.length === 0
      && !this.field.orbs.some((o) => o.state === 'primed');
    if (!settled) return;
    if (this.destroyed >= this.quota) {
      const bonus = SCORE.waveClearBase * this.wave + SCORE.chargeBonus * this.charges;
      let extra = '';
      if (this.detonationsUsed === 1) {
        this.score += SCORE.oneShotBonus;
        this.bonusCharges = Math.min(this.bonusCharges + 1, 2);
        extra = ' · ONE SHOT +250';
      }
      this.score += bonus;
      this.sounds.waveClear();
      this.bannerTitle = 'WAVE CLEAR!';
      this.bannerSub = `+${bonus} BONUS${extra}`;
      this.bannerZone = 'center'; // play is paused between waves: centre is safe
      this.bannerTimer = 1.4;
      this._status(`Wave ${this.wave} cleared. Score ${this.score}.`);
      this.betweenTimer = 1.5;
      this.betweenAction = 'next';
      return;
    }
    if (this.charges === 0) {
      this.lives -= 1;
      this.sounds.waveFail();
      if (this.lives <= 0) {
        this._gameOver(`QUOTA MISSED — WAVE ${this.wave}`);
      } else {
        this.bannerTitle = 'QUOTA MISSED';
        this.bannerSub = `${Math.min(this.destroyed, this.quota)}/${this.quota} ORBS · 1 LIFE LOST`;
        this.bannerZone = 'center';
        this.bannerTimer = 1.4;
        this._status(`Quota missed on wave ${this.wave}. ${this.lives} lives left.`);
        this.betweenTimer = 1.5;
        this.betweenAction = 'retry';
      }
    }
  }

  _gameOver(reason) {
    this.state = 'gameover';
    this.overReason = reason;
    this.best = Math.max(this.best, this.score);
    this.sounds.gameOver();
    this._status(`Game over: ${reason}. Final score ${this.score}. Best ${this.best}.`);
  }

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
  }
}

// Boot: the canvas fills the window; the game does the rest.
const canvas = document.getElementById('game');
new Game(canvas);
