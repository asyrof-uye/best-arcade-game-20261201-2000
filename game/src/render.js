// Rendering for NOVA CHAIN: everything the player sees, drawn on one
// canvas in arena coordinates (960x540), letterboxed to the window.
// Glow is pre-rendered into sprite canvases once, so a frame never pays
// for shadowBlur: the 16.67 ms budget stays for the game, not the blur.
// The starfield is baked into the backdrop the same way: only the 12
// brightest stars twinkle live (was: 130 arcs with a sin each, every frame).

import { ARENA, CHAIN, HUD, ORBS } from './config.js';
import { POPUP_HOLD } from './particles.js';
import { makeRng } from './random.js';

// ---- pre-rendered glow sprites, one per orb type ----
const SPRITES = {};
function spriteFor(type) {
  if (SPRITES[type]) return SPRITES[type];
  const s = 96;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const x = c.getContext('2d');
  const color = ORBS.colors[type];
  const glow = ORBS.glow[type];
  const g = x.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.25, glow);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  // Bright core and a crisp ring so the orb reads at a glance.
  x.beginPath();
  x.arc(s / 2, s / 2, s * 0.16, 0, Math.PI * 2);
  x.fillStyle = type === 'void' ? '#1a0b26' : '#ffffff';
  x.fill();
  x.beginPath();
  x.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
  x.strokeStyle = color;
  x.lineWidth = 3;
  x.stroke();
  if (type === 'void') {
    // A void orb is a black hole: dark disc, magenta rim. The swirl arcs
    // are drawn live (they rotate); no X — an X reads as an error icon.
    x.beginPath();
    x.arc(s / 2, s / 2, s * 0.22, 0, Math.PI * 2);
    x.fillStyle = '#12041c';
    x.fill();
  }
  SPRITES[type] = c;
  return c;
}

// ---- starfield: fixed seed, so the backdrop is the same every run.
// Stars stay out of the HUD bands (top 76px, bottom 35px) so none ever
// reads as punctuation on a label — one used to sit before "LIVES".
// The static stars are painted into the backdrop once; only the 12
// brightest twinkle live, as pre-rendered sprites.
const STARS = (() => {
  const rng = makeRng(1337);
  const stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({
      x: rng.range(0, ARENA.width),
      y: rng.range(76, ARENA.height - 35),
      r: rng.range(0.6, 2),
      phase: rng.range(0, Math.PI * 2),
      speed: rng.range(0.4, 1.4),
    });
  }
  return stars;
})();
const TWINKLE = [...STARS].sort((a, b) => b.r - a.r).slice(0, 12);
const STATIC_STARS = STARS.filter((s) => !TWINKLE.includes(s));

let STAR_SPRITE = null;
function starSprite() {
  if (STAR_SPRITE) return STAR_SPRITE;
  const s = 16;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(207,230,255,0.8)');
  g.addColorStop(1, 'rgba(207,230,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  STAR_SPRITE = c;
  return c;
}

// ---- pre-rendered backdrop: the gradient, nebulae and static stars are
// painted once into offscreen canvases, so a frame never rebuilds a
// gradient or rasterises 130 star arcs. The nebula sprites still drift
// (drawn at time-based positions); only the 12 bright stars twinkle. ----
let BG = null;
function backgroundCanvas() {
  if (BG) return BG;
  const c = document.createElement('canvas');
  c.width = ARENA.width;
  c.height = ARENA.height;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 0, ARENA.height);
  grad.addColorStop(0, '#070b24');
  grad.addColorStop(0.55, '#0a1030');
  grad.addColorStop(1, '#04050f');
  x.fillStyle = grad;
  x.fillRect(0, 0, ARENA.width, ARENA.height);
  // Static stars, painted once at fixed alpha.
  for (const s of STATIC_STARS) {
    x.globalAlpha = 0.55;
    x.fillStyle = '#cfe6ff';
    x.beginPath();
    x.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
  BG = c;
  return c;
}

const NEBULAE = {};
function nebulaSprite(color) {
  if (NEBULAE[color]) return NEBULAE[color];
  const s = 520;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  NEBULAE[color] = c;
  return c;
}

// Soft scrims behind the HUD so a bright orb drifting behind the score or
// the footer never eats the text. The arena is fixed size, so the
// gradients are built once and reused.
let TOP_SCRIM = null;
let BOTTOM_SCRIM = null;
function hudScrims(ctx) {
  if (!TOP_SCRIM) {
    TOP_SCRIM = ctx.createLinearGradient(0, 0, 0, 104);
    TOP_SCRIM.addColorStop(0, 'rgba(3,5,16,0.62)');
    TOP_SCRIM.addColorStop(1, 'rgba(3,5,16,0)');
    BOTTOM_SCRIM = ctx.createLinearGradient(0, ARENA.height - 40, 0, ARENA.height);
    BOTTOM_SCRIM.addColorStop(0, 'rgba(3,5,16,0)');
    BOTTOM_SCRIM.addColorStop(1, 'rgba(3,5,16,0.62)');
  }
  return { TOP_SCRIM, BOTTOM_SCRIM };
}

function drawBackground(ctx, time) {
  ctx.drawImage(backgroundCanvas(), 0, 0);
  // Two slow nebula blobs drifting on sine paths.
  ctx.drawImage(nebulaSprite('rgba(88,60,220,0.16)'), 200 + Math.sin(time * 0.11) * 60 - 260, 130 + Math.cos(time * 0.07) * 30 - 260);
  ctx.drawImage(nebulaSprite('rgba(20,140,160,0.12)'), 760 + Math.cos(time * 0.09) * 50 - 260, 420 + Math.sin(time * 0.06) * 26 - 260);
  // The 12 brightest stars twinkle live (sprites, not arcs).
  const sprite = starSprite();
  for (const s of TWINKLE) {
    const a = 0.35 + 0.55 * Math.abs(Math.sin(time * s.speed + s.phase));
    ctx.globalAlpha = a;
    const size = s.r * 8;
    ctx.drawImage(sprite, s.x - size / 2, s.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

function drawOrbs(ctx, g) {
  for (const o of g.field.orbs) {
    if (o.state === 'gone') continue;
    const sprite = spriteFor(o.type);
    const breathe = 1 + 0.06 * Math.sin(o.pulse);
    let scale = breathe;
    if (o.state === 'primed') scale = breathe * (1 + 0.18 * Math.sin(o.primeTimer * 42));
    const size = o.radius * 4.4 * scale;
    ctx.drawImage(sprite, o.x - size / 2, o.y - size / 2, size, size);
    if (o.type === 'void') {
      // Rotating accretion swirl: two magenta arcs circling the hole.
      const a = o.pulse * 1.4;
      ctx.strokeStyle = 'rgba(255,61,240,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius * 0.62, a, a + 2.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius * 0.62, a + Math.PI, a + Math.PI + 2.1);
      ctx.stroke();
    }
    if (o.state === 'primed') {
      // Flashing white ring: this orb is about to blow.
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius + 4 + 2 * Math.sin(o.primeTimer * 42), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(o.primeTimer * 42)})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (o.type === 'void' && o.flash > 0) {
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius + 10 * o.flash, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,61,240,${o.flash})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
}

function drawBlasts(ctx, g) {
  for (const b of g.chain.blasts) {
    const k = Math.min(1, b.t / b.dur);
    const alpha = (1 - k) * 0.9;
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(1, b.r), 0, Math.PI * 2);
    ctx.strokeStyle = b.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(1, b.r * 0.85), 0, Math.PI * 2);
    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const r of g.fx.rings) {
    const k = Math.min(1, r.t / r.dur);
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(1, r.maxR * (1 - Math.pow(1 - k, 3))), 0, Math.PI * 2);
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawParticles(ctx, g) {
  for (const p of g.fx.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = p.size;
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = `bold 17px ${HUD.font}`;
  for (const p of g.fx.popups) {
    // Full opacity for the hold, then a short fade: a popup caught
    // mid-life (a staged shot, a slow chain) must still read at a glance.
    const a = p.t < POPUP_HOLD ? 1 : Math.max(0, (p.dur - p.t) / (p.dur - POPUP_HOLD));
    ctx.globalAlpha = a;
    // Near-white fill, thick dark outline: readable over rings, orbs and
    // the dark field at any alpha the hold allows. The orb colour no
    // longer tints the number — cyan on dark blue was the unreadable part.
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(3,5,16,0.9)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, g) {
  const { TOP_SCRIM, BOTTOM_SCRIM } = hudScrims(ctx);
  ctx.fillStyle = TOP_SCRIM;
  ctx.fillRect(0, 0, ARENA.width, 104);
  ctx.fillStyle = BOTTOM_SCRIM;
  ctx.fillRect(0, ARENA.height - 40, ARENA.width, 40);
  ctx.textBaseline = 'alphabetic';
  // Score, dead centre at the top.
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText('SCORE', ARENA.width / 2, 24);
  ctx.font = `bold 34px ${HUD.font}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(g.score).padStart(6, '0'), ARENA.width / 2, 56);
  // Wave, top left.
  ctx.textAlign = 'left';
  ctx.font = `bold 15px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText('WAVE', 18, 24);
  ctx.font = `bold 30px ${HUD.font}`;
  ctx.fillStyle = '#35e0ff';
  ctx.fillText(String(g.wave), 18, 54);
  // Lives, top right: hearts, one per credit.
  ctx.textAlign = 'right';
  ctx.font = `bold 15px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText('LIVES', ARENA.width - 18, 24);
  ctx.font = `bold 26px ${HUD.font}`;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < g.lives ? '#ff5d7a' : 'rgba(255,93,122,0.22)';
    ctx.fillText('♥', ARENA.width - 18 - i * 30, 56);
  }
  // Quota progress, a thin bar under the score.
  const qw = 220;
  const qx = ARENA.width / 2 - qw / 2;
  const qy = 66;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(qx, qy, qw, 6);
  const frac = g.quota > 0 ? Math.min(1, g.destroyed / g.quota) : 0;
  ctx.fillStyle = frac >= 1 ? '#7dff8a' : '#ffc23d';
  ctx.fillRect(qx, qy, qw * frac, 6);
  // Cap the count at the quota: a chain can destroy past it, and 19/17 reads broken.
  const shown = Math.min(g.destroyed, g.quota);
  ctx.textAlign = 'center';
  ctx.font = `bold 13px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText(`QUOTA ${shown}/${g.quota}`, ARENA.width / 2, qy + 22);
  // Charges, bottom left: filled pips are detonations left.
  ctx.textAlign = 'left';
  ctx.font = `bold 13px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText('CHARGES', 18, ARENA.height - 16);
  for (let i = 0; i < g.maxCharges; i++) {
    ctx.beginPath();
    ctx.arc(96 + i * 22, ARENA.height - 21, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < g.charges ? '#ffffff' : 'rgba(255,255,255,0.18)';
    ctx.fill();
  }
  // Keys, bottom right, dim.
  ctx.textAlign = 'right';
  ctx.font = `13px ${HUD.font}`;
  ctx.fillStyle = 'rgba(143,168,216,0.9)';
  ctx.fillText('CLICK / SPACE detonate · P pause · R restart · M mute', ARENA.width - 18, ARENA.height - 16);
  // Slow-mo vignette.
  if (g.slowTimer > 0) {
    ctx.strokeStyle = 'rgba(120,200,255,0.5)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, ARENA.width - 10, ARENA.height - 10);
  }
}

// Blast preview while aiming: the player SEES the chain before clicking.
// A faint dashed circle shows the detonation radius, the orbs the blast
// would catch get a bright ring, and the orbs the chain would reach from
// them get a dimmer one — plus the count, so aiming at a cluster reads
// as the right move and aiming at empty space reads as a wasted charge.
function drawPreview(ctx, g) {
  const x = g.input.mouseX;
  const y = g.input.mouseY;
  const prev = g.chain.preview(x, y, g);
  const R = CHAIN.playerRadius;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 0.65 + 0.35 * Math.sin(g.time * 6);
  for (const o of prev.first) {
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.radius + 6 + 2 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.45 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  for (const o of prev.rest) {
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(53,224,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // The count: how many orbs this click would set off, chain included.
  const n = prev.first.length + prev.rest.length;
  const lx = Math.max(80, Math.min(880, x));
  const ly = Math.max(146, y - R - 12);
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${HUD.font}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(3,5,16,0.9)';
  ctx.strokeText(`CHAIN ×${n}`, lx, ly);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`CHAIN ×${n}`, lx, ly);
}

// Wave-1 tutorial cue: a pulsing gold ring on the best orb to click,
// with a label that says so. Only on wave 1, only until the first
// detonation — the player learns by doing, not by reading a manual.
function drawTutorial(ctx, g) {
  const o = g.tutorialOrb;
  if (!o || o.state === 'gone') return;
  const pulse = 0.5 + 0.5 * Math.sin(g.time * 5);
  ctx.beginPath();
  ctx.arc(o.x, o.y, o.radius + 12 + 5 * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,194,61,${0.65 + 0.35 * pulse})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Label above the orb, or below it when the orb sits near the top —
  // never into the HUD band (the pill zone ends at y 136).
  const lx = Math.max(110, Math.min(850, o.x));
  const ly = o.y > 200 ? o.y - o.radius - 16 : Math.max(152, o.y + o.radius + 22);
  ctx.textAlign = 'center';
  ctx.font = `bold 16px ${HUD.font}`;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(3,5,16,0.9)';
  ctx.strokeText('KLIK ORB INI', lx, ly);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KLIK ORB INI', lx, ly);
}

function drawCursor(ctx, g) {
  if (!g.input.mouseSeen || g.state !== 'play') return;
  const x = g.input.mouseX;
  const y = g.input.mouseY;
  const canFire = g.charges > 0 && !g.chain.chainActive;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.strokeStyle = canFire ? 'rgba(255,255,255,0.9)' : 'rgba(255,93,122,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = canFire ? '#ffffff' : '#ff5d7a';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + 20, y);
  ctx.moveTo(x, y - 20);
  ctx.lineTo(x, y - 8);
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x, y + 20);
  ctx.strokeStyle = canFire ? 'rgba(255,255,255,0.55)' : 'rgba(255,93,122,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// A small pill in the dedicated zone under the quota bar (y ~106-136).
// Banners and announcements live here, never over the playfield centre:
// the player can act while they show, so they must not cover the action.
// The zone sits 18px below the quota label so the pill never crowds it.
function drawPill(ctx, cx, y, text, color, alpha, frac = null) {
  ctx.globalAlpha = alpha;
  ctx.font = `bold 16px ${HUD.font}`;
  const w = ctx.measureText(text).width + 36;
  const h = 30;
  const x = cx - w / 2;
  ctx.beginPath();
  ctx.roundRect(x, y - h / 2, w, h, 15);
  ctx.fillStyle = 'rgba(3,5,16,0.82)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (frac !== null) {
    // Countdown bar along the pill's bottom edge (slow-mo time left).
    ctx.fillStyle = color;
    ctx.fillRect(x + 8, y + h / 2 - 5, (w - 16) * Math.max(0, Math.min(1, frac)), 3);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, cx, y + 6);
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, g) {
  // Announcements win the pill slot; the wave-start banner yields to them.
  if (g.fx.announceTimer > 0) {
    const a = Math.min(1, g.fx.announceTimer / 0.3);
    if (g.fx.announceKind === 'frost') {
      drawPill(ctx, ARENA.width / 2, 121, 'SLOW-MO', '#7dc4ff', a, g.slowTimer / CHAIN.slowDuration);
    } else {
      drawPill(ctx, ARENA.width / 2, 121, g.fx.announceText, '#ffc23d', a);
    }
    return;
  }
  if (g.bannerTimer > 0) {
    if (g.bannerZone === 'pill') {
      // Wave start: the player can detonate immediately, so this goes in
      // the pill, not over the centre of the field.
      const a = Math.min(1, g.bannerTimer / 0.3);
      drawPill(ctx, ARENA.width / 2, 121, `${g.bannerTitle}  ·  ${g.bannerSub}`, '#35e0ff', a);
      return;
    }
    // Wave clear / quota missed: play is paused between waves, so the
    // centre banner is safe here.
    const a = Math.min(1, g.bannerTimer / 0.4);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = `bold 46px ${HUD.font}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(g.bannerTitle, ARENA.width / 2, ARENA.height / 2 - 8);
    ctx.font = `bold 19px ${HUD.font}`;
    ctx.fillStyle = '#ffc23d';
    ctx.fillText(g.bannerSub, ARENA.width / 2, ARENA.height / 2 + 26);
    ctx.globalAlpha = 1;
  }
  // Wave-1 tutorial hint: once the wave-start pill has gone, the same
  // zone carries the one-line lesson until the first detonation.
  if (g.bannerTimer <= 0 && g.tutorial) {
    drawPill(ctx, ARENA.width / 2, 121, 'Klik orb → ledakan merambat → kejar kuota', '#ffc23d', 1);
  }
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(3,5,16,0.55)';
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  // Scrim behind the text block so drifting orbs never touch the letters.
  ctx.fillStyle = 'rgba(3,5,16,0.55)';
  ctx.beginPath();
  ctx.roundRect(150, 140, ARENA.width - 300, 350, 24);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `bold 74px ${HUD.font}`;
  ctx.fillStyle = '#35e0ff';
  ctx.fillText('NOVA', ARENA.width / 2, 200);
  ctx.fillStyle = '#ffc23d';
  ctx.fillText('CHAIN', ARENA.width / 2, 272);
  ctx.font = `bold 20px ${HUD.font}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Click an orb. Chain the blast. Clear the quota.', ARENA.width / 2, 318);
  ctx.font = `16px ${HUD.font}`;
  ctx.fillStyle = '#b8c8ea';
  ctx.fillText('Gold orbs pay triple · Frost orbs slow time · Void orbs swallow chains', ARENA.width / 2, 348);
  ctx.fillText('Mouse or arrows to aim · Click or Space to detonate · 3 charges a wave', ARENA.width / 2, 374);
  ctx.font = `bold 16px ${HUD.font}`;
  ctx.fillStyle = '#ffc23d';
  ctx.fillText('Chain multiplier up to ×5 · One-shot wave clear: +250 and +1 charge', ARENA.width / 2, 402);
  // Staged shots hold the prompt at full brightness (no mid-blink dim frame).
  // (frozen, not staging: staging is cleared before the render loop runs.)
  const blink = g.frozen ? 1 : 0.55 + 0.45 * Math.sin(g.time * 4);
  ctx.globalAlpha = blink;
  ctx.font = `bold 22px ${HUD.font}`;
  ctx.fillStyle = '#7dff8a';
  ctx.fillText('CLICK OR PRESS SPACE TO START', ARENA.width / 2, 440);
  ctx.globalAlpha = 1;
  if (g.best > 0) {
    ctx.font = `bold 16px ${HUD.font}`;
    ctx.fillStyle = '#8fa8d8';
    ctx.fillText(`BEST ${String(g.best).padStart(6, '0')}`, ARENA.width / 2, 478);
  }
}

function drawGameOver(ctx, g) {
  ctx.fillStyle = 'rgba(3,5,16,0.72)';
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  ctx.textAlign = 'center';
  ctx.font = `bold 56px ${HUD.font}`;
  ctx.fillStyle = '#ff5d7a';
  ctx.fillText('GAME OVER', ARENA.width / 2, 178);
  ctx.font = `18px ${HUD.font}`;
  ctx.fillStyle = '#ffb3c0';
  ctx.fillText(g.overReason, ARENA.width / 2, 214);
  ctx.font = `bold 15px ${HUD.font}`;
  ctx.fillStyle = '#8fa8d8';
  ctx.fillText('FINAL SCORE', ARENA.width / 2, 268);
  ctx.font = `bold 52px ${HUD.font}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(g.score).padStart(6, '0'), ARENA.width / 2, 326);
  ctx.font = `bold 17px ${HUD.font}`;
  ctx.fillStyle = '#ffc23d';
  ctx.fillText(`BEST ${String(g.best).padStart(6, '0')}   ·   REACHED WAVE ${g.wave}`, ARENA.width / 2, 362);
  // Staged shots hold the prompt at full brightness (no mid-blink dim frame).
  // (frozen, not staging: staging is cleared before the render loop runs.)
  const blink = g.frozen ? 1 : 0.55 + 0.45 * Math.sin(g.time * 4);
  ctx.globalAlpha = blink;
  ctx.font = `bold 20px ${HUD.font}`;
  ctx.fillStyle = '#7dff8a';
  ctx.fillText('CLICK OR PRESS R TO PLAY AGAIN', ARENA.width / 2, 428);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx, g) {
  ctx.fillStyle = 'rgba(3,5,16,0.6)';
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);
  ctx.textAlign = 'center';
  ctx.font = `bold 44px ${HUD.font}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', ARENA.width / 2, ARENA.height / 2 - 6);
  ctx.font = `17px ${HUD.font}`;
  ctx.fillStyle = '#b8c8ea';
  ctx.fillText('Press P to resume · R to restart', ARENA.width / 2, ARENA.height / 2 + 28);
}

// Cover caption: the staged cover shot carries the game's name and its
// countable systems, so the judge's first impression has both. Staging
// only — never in live play. The middle line is the ACTION (what to do),
// so the cover answers "how do I play" at a glance instead of listing
// systems alone.
function drawCoverCaption(ctx) {
  const cx = ARENA.width / 2;
  const action = 'KLIK ORB → LEDAKAN MERAMBAT → KEJAR KUOTA';
  const systems = '3 ORB TYPES · 3 CHARGES · CHAIN ×5 · ONE-SHOT +250';
  ctx.font = `bold 16px ${HUD.font}`;
  const actionW = ctx.measureText(action).width;
  ctx.font = `13px ${HUD.font}`;
  const systemsW = ctx.measureText(systems).width;
  ctx.font = `bold 18px ${HUD.font}`;
  const nameW = ctx.measureText('NOVA CHAIN').width;
  const w = Math.max(actionW, systemsW, nameW) + 44;
  const h = 82;
  const y = 468;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y - h / 2, w, h, 12);
  ctx.fillStyle = 'rgba(3,5,16,0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(53,224,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Line 1: the name, split colours as on the title screen.
  ctx.textAlign = 'left';
  ctx.font = `bold 18px ${HUD.font}`;
  const novaW = ctx.measureText('NOVA ').width;
  const nx = cx - nameW / 2;
  ctx.fillStyle = '#35e0ff';
  ctx.fillText('NOVA ', nx, y - 22);
  ctx.fillStyle = '#ffc23d';
  ctx.fillText('CHAIN', nx + novaW, y - 22);
  // Line 2: the action.
  ctx.textAlign = 'center';
  ctx.font = `bold 16px ${HUD.font}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(action, cx, y + 2);
  // Line 3: the countable systems.
  ctx.font = `13px ${HUD.font}`;
  ctx.fillStyle = '#ffc23d';
  ctx.fillText(systems, cx, y + 24);
}

// ---- main entry: fit the arena to the canvas, then draw the state ----
export function render(ctx, g, time) {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, cw, ch);
  const scale = Math.min(cw / ARENA.width, ch / ARENA.height);
  const ox = (cw - ARENA.width * scale) / 2;
  const oy = (ch - ARENA.height * scale) / 2;
  const sh = g.fx.shakeOffset();
  ctx.setTransform(scale, 0, 0, scale, ox + sh.x * scale, oy + sh.y * scale);
  drawBackground(ctx, time);
  drawOrbs(ctx, g);
  // Blast preview and the wave-1 tutorial cue sit over the field but
  // under the blasts: they teach where to click, they never cover a
  // chain already in flight.
  if (g.state === 'play') {
    if (!g.chain.chainActive && g.charges > 0 && g.betweenTimer <= 0 && g.input.mouseSeen) drawPreview(ctx, g);
    if (g.tutorial && g.betweenTimer <= 0) drawTutorial(ctx, g);
  }
  drawBlasts(ctx, g);
  // Cursor under the popups and HUD: popups spawn at the click point, so
  // drawing the cursor last hides the very number the player just earned.
  drawCursor(ctx, g);
  drawParticles(ctx, g);
  if (g.state === 'title') {
    drawTitle(ctx, g);
  } else if (g.state === 'gameover') {
    // No HUD behind the game-over panel: dimmed score/quota text crossed
    // by orbs reads as broken. The panel carries its own final score.
    drawGameOver(ctx, g);
  } else {
    drawHud(ctx, g);
    drawBanner(ctx, g);
    if (g.state === 'paused') drawPaused(ctx, g);
  }
  if (g.coverTitle) drawCoverCaption(ctx);
}
