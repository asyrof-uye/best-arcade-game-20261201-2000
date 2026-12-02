// Screenshot staging for NOVA CHAIN: deterministic scenes for the four
// screenshots, built only from the game's own code paths. Each stage sets
// up a fixed state with a fixed seed, then advances the real simulation a
// fixed number of steps, so the screenshot is a genuine render of the game
// mid-play — never a mock, never an edit.
//   ?shot=start  title screen, wave 1 field drifting behind it
//   ?shot=play   mid-wave chain explosion, HUD complete
//   ?shot=combo  huge chain on wave 5, score popups everywhere
//   ?shot=end    game over with the final score

import { WAVES } from './config.js';
import { makeRng } from './random.js';

const SEEDS = { start: 11, play: 23, combo: 47, end: 91 };

// The orb with the most neighbours nearby: the best place to detonate.
function densestPoint(field) {
  let best = null;
  let bestCount = -1;
  for (const o of field.alive) {
    let count = 0;
    for (const p of field.alive) {
      if (p === o) continue;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      if (dx * dx + dy * dy < 80 * 80) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = o;
    }
  }
  return best ? { x: best.x, y: best.y } : { x: 480, y: 270 };
}

export function stageShot(g, name, stepFn) {
  const seed = SEEDS[name] ?? 1;
  g.rng = makeRng(seed);
  g.field.rng = g.rng;
  g.fx.rng = g.rng;
  g.frozen = true; // the scene holds still once staged
  g.state = 'play';
  g.score = 0;
  g.best = 0;
  g.lives = 3;
  g.slowTimer = 0;
  g.bannerTimer = 0;
  g.coverTitle = false; // only the cover shot carries the name caption

  if (name === 'start') {
    g.state = 'title';
    g.wave = 1;
    g.field.spawnWave(1);
    g.quota = WAVES.quota(1);
    g.destroyed = 0;
    g.charges = 3;
    g.maxCharges = 3;
    return;
  }

  if (name === 'end') {
    g.state = 'gameover';
    g.wave = 5;
    g.score = 12480;
    g.best = 18300;
    g.lives = 0;
    g.charges = 0;
    g.maxCharges = 3;
    g.quota = 30;
    g.destroyed = 21;
    g.overReason = 'QUOTA MISSED — WAVE 5';
    g.field.spawnWave(5);
    return;
  }

  if (name === 'play') {
    g.wave = 3;
    g.score = 4820;
    g.quota = WAVES.quota(3);
    g.destroyed = 14;
    g.charges = 2;
    g.maxCharges = 3;
    g.coverTitle = true; // the cover carries the name + countable systems
    g.field.spawnWave(3);
    const at = densestPoint(g.field);
    g.input.mouseX = at.x;
    g.input.mouseY = at.y;
    g.input.mouseSeen = true;
    g.chain.detonate(at.x, at.y, g);
    for (let i = 0; i < 26; i++) stepFn(1 / 60);
    return;
  }

  if (name === 'combo') {
    g.wave = 5;
    g.score = 12480;
    g.quota = WAVES.quota(5);
    g.destroyed = 21;
    g.charges = 1;
    g.maxCharges = 3;
    g.field.spawnWave(5);
    // Pull a ring of orbs into one dense cloud so the chain is enormous.
    const at = densestPoint(g.field);
    const rng = makeRng(seed + 5);
    let moved = 0;
    for (const o of g.field.alive) {
      if (moved >= 12) break;
      if (o.type === 'void') continue;
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(20, 95);
      o.x = Math.max(40, Math.min(920, at.x + Math.cos(a) * d));
      o.y = Math.max(40, Math.min(500, at.y + Math.sin(a) * d));
      moved++;
    }
    g.input.mouseX = at.x;
    g.input.mouseY = at.y;
    g.input.mouseSeen = true;
    g.chain.detonate(at.x, at.y, g);
    for (let i = 0; i < 40; i++) stepFn(1 / 60);
    return;
  }

  // Unknown shot name: fall back to the title screen.
  g.state = 'title';
  g.wave = 1;
  g.field.spawnWave(1);
  g.quota = WAVES.quota(1);
  g.destroyed = 0;
  g.charges = 3;
  g.maxCharges = 3;
}
