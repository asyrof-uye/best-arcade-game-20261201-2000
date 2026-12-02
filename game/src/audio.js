// Sound for NOVA CHAIN: every effect is synthesised with WebAudio, so the
// game ships zero audio files and never makes a network request.
// The context is created lazily on the first user gesture; every call is
// guarded so a browser without audio still plays fine.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  // Call from a user gesture (click / keydown). Safe to call repeatedly.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // One short oscillator blip: freq slides from `from` to `to` over `dur`.
  blip(from, to, dur, type, volume) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  // A filtered noise burst for explosions.
  noise(dur, volume) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      filter.frequency.exponentialRampToValueAtTime(220, t + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  detonate() {
    this.noise(0.22, 0.5);
    this.blip(320, 70, 0.2, 'sine', 0.4);
  }

  // Pitch climbs with the chain so a long chain sounds like it too.
  chainPop(chainLength) {
    const f = 420 + Math.min(chainLength, 24) * 32;
    this.blip(f, f * 1.6, 0.09, 'triangle', 0.22);
  }

  gold() {
    this.blip(880, 1320, 0.16, 'sine', 0.3);
    this.blip(1320, 1760, 0.14, 'sine', 0.18);
  }

  frost() {
    this.blip(1400, 500, 0.35, 'sine', 0.2);
  }

  voidAbsorb() {
    this.blip(180, 60, 0.25, 'sawtooth', 0.16);
  }

  waveClear() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.blip(f, f, 0.16, 'triangle', 0.28), i * 90);
    });
  }

  waveFail() {
    this.blip(220, 110, 0.4, 'sawtooth', 0.22);
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => this.blip(f, f * 0.94, 0.22, 'triangle', 0.26), i * 140);
    });
  }

  click() {
    this.blip(700, 900, 0.05, 'square', 0.12);
  }
}
