// Training drills and the interactive tutorial. Both run a normal match in training mode (no
// score, same physics) and set up each attempt themselves through the respawn hook. The player is
// always on the left. Success is judged from the match events only.
import { T } from '../data/texts.js';
import { TRAINING_DRILLS } from '../data/drills.js';
import { normalizeRules } from '../core/rules.js';
import { BLOB_GROUND_Y, NET_X } from '../core/constants.js';
import { AIController } from '../core/ai.js';
import { aiSource } from './session.js';
import { P } from '../render/scene.js';

export const TRAINING_RULES = normalizeRules({ points: 99, touches: 3, scoring: 'rally', pace: 'quick', first: 'left' });

// put the ball in play at once (no serve)
export function launch(m, x, y, vx, vy) {
  const p = m.p, s = m.s;
  p.ball.x = x; p.ball.y = y; p.ball.vx = vx; p.ball.vy = vy;
  p.running = true; p.valid = true;
  s.touches[0] = s.touches[1] = 0; s.squish[0] = s.squish[1] = 0; s.sqWall = 0; s.sqGround = 0;
  m.setPhase('rally');
  s.rallyStart = s.tick;
  s.ballSide = x > NET_X ? 1 : 0;
}

// the ball out of the way (steps without a ball)
export function hideBall(m) {
  const p = m.p;
  p.ball.x = 400; p.ball.y = -2000; p.ball.vx = 0; p.ball.vy = 0;
  p.running = false; p.valid = false;
  m.setPhase('rally');
}

const smashHit = (e) => e.counted && e.air && e.ny > 0.15 && (e.side === 0 ? e.nx > 0.2 : e.nx < -0.2);

// ---------- drills ----------
export class Drill {
  constructor(id, { skill = 3, seed = 5 } = {}) {
    this.id = id;
    this.def = TRAINING_DRILLS.find((d) => d.id === id) || { id, goal: 0 };
    this.text = T.training.list[id] || { name: T.training.free, desc: '', goal: '' };
    this.goal = this.def.goal;
    this.count = 0;
    this.run = 0; // juggle: touches of this attempt
    this.best = 0;
    this.done = false;
    this.r = Math.random;
    this.ai = null;
    this.zone = null;
    this.zones = [[430, 530], [530, 650], [650, 770]];
    if (id === 'receive') this.ai = new AIController(1, { skill: 2.5, seed, style: 'allround' });
    if (id === 'block') this.ai = new AIController(1, { skill: 3.6, seed, style: 'angriff' });
    if (id === 'free') this.ai = new AIController(1, { skill, seed, style: 'allround' });
  }

  get rules() { return id2rules(this.id); }

  // the right side: AI only where the drill needs it, and in "receive" only for the serve
  rightSource() {
    if (!this.ai) return null;
    const src = aiSource(this.ai);
    if (this.id === 'receive') return { kind: 'ai', ai: this.ai, read: (m) => (m.s.phase === 'serve' ? this.ai.input(m) : (this.ai.input(m), 0)) };
    return src;
  }

  begin(m) { this.respawn(m); }

  respawn(m) {
    this.flag = { scored: false, smash: false, block: false, hits: 0 };
    this.run = 0;
    const r = this.r;
    this.ai?.reset();
    switch (this.id) {
      case 'serve': case 'target':
        if (this.id === 'target' && (!this.zone || this.hit)) { this.zone = this.zones[(r() * 3) | 0]; this.hit = false; }
        m.serveFor(0);
        break;
      case 'receive': m.serveFor(1); break;
      case 'juggle': launch(m, 160 + r() * 80, 170, (r() - 0.5) * 1.5, 0); break;
      case 'smash': launch(m, 300 + r() * 50, 175 + r() * 30, 0.2 + r() * 0.8, -2 - r() * 1.5); break;
      case 'block': launch(m, 470 + r() * 40, 170, -0.3 + r() * 0.6, -1.5 - r()); break;
      default: m.serveFor(m.s.server === 0 ? 1 : 0); break;
    }
  }

  event(e, ses) {
    const m = ses.m, f = this.flag;
    if (!f) return;
    switch (e.t) {
      case 'hit':
        if (!e.counted) break;
        if (e.side === 0) {
          f.hits++;
          if (smashHit(e)) f.smash = true;
          if (e.air && Math.abs(e.bx - NET_X) < 95 && e.y < 340) f.block = true;
          if (this.id === 'juggle') {
            m.s.touches[0] = 0; // unlimited touches while juggling
            if (m.p.ball.x < NET_X) { this.run++; this.best = Math.max(this.best, this.run); if (this.run >= this.goal) this.win(); }
          }
        } else if (this.id === 'block') f.block = false;
        break;
      case 'cross':
        if (e.to === 1 && f.hits > 0 && !f.scored) {
          if (this.id === 'serve' && f.hits === 1) this.score();
          else if (this.id === 'receive') this.score();
        }
        break;
      case 'ground':
        if (!e.counted || f.scored) break;
        if (e.side === 1 && f.hits > 0) {
          if (this.id === 'smash' && f.smash) this.score();
          else if (this.id === 'block' && f.block) this.score();
          else if (this.id === 'target' && this.zone && e.x >= this.zone[0] && e.x <= this.zone[1]) { this.hit = true; this.score(); }
        }
        break;
      default: break;
    }
  }

  score() {
    this.flag.scored = true;
    this.count++;
    this.best = Math.max(this.best, this.count);
    if (this.count >= this.goal) this.win();
  }
  win() { if (!this.done) { this.done = true; this.onDone?.(); } }

  status() {
    const n = this.id === 'juggle' ? this.run : this.count;
    return { title: this.text.name, text: this.text.desc, count: this.goal ? T.training.count(Math.min(n, this.goal), this.goal) : '', done: this.done, best: this.best };
  }

  // drawn on the sand (world coordinates)
  overlay(ctx, t) {
    if (this.id === 'target' && this.zone) drawZone(ctx, this.zone[0], this.zone[1], t, '#ffd23a');
  }
}

function id2rules(id) {
  if (id === 'juggle') return normalizeRules({ ...TRAINING_RULES, touches: 9 });
  if (id === 'free') return normalizeRules({ ...TRAINING_RULES, pace: 'normal' });
  return TRAINING_RULES;
}

function drawZone(ctx, x0, x1, t, col) {
  const a = P(x0, 0, 0.93), b = P(x1, 0, 0.93), c = P(x1, 0, 1.09), d = P(x0, 0, 1.09);
  ctx.save();
  ctx.globalAlpha = 0.28 + 0.14 * Math.sin(t * 4);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
}

function drawSpot(ctx, x, t, col, done) {
  const [cx, cy] = P(x, 0, 1);
  ctx.save();
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = done ? 0.35 : 0.65 + 0.3 * Math.sin(t * 5);
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, 30, 7, 0, 0, Math.PI * 2); ctx.stroke();
  if (!done) { ctx.beginPath(); ctx.moveTo(cx, cy - 70 - 6 * Math.sin(t * 5)); ctx.lineTo(cx - 9, cy - 84 - 6 * Math.sin(t * 5)); ctx.lineTo(cx + 9, cy - 84 - 6 * Math.sin(t * 5)); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); }
  ctx.restore();
}

// ---------- tutorial ----------
export class Tutorial {
  constructor(keys) {
    this.keys = keys; // { left, right, jump } names for the texts
    this.i = 0;
    this.n = T.tutorial.steps.length;
    this.ok = false;
    this.okT = 0;
    this.ai = new AIController(1, { skill: 0.3, seed: 11, style: 'abwehr' });
    this.done = false;
    this.enter();
  }
  get rules() { return TRAINING_RULES; }
  rightSource() { return { kind: 'ai', ai: this.ai, read: (m) => (this.i === 6 ? this.ai.input(m) : 0) }; }

  enter() {
    this.ok = false; this.okT = 0;
    this.spots = this.i === 0 ? [{ x: 90, done: false }, { x: 320, done: false }] : null;
    this.jumps = 0; this.high = false;
    this.flag = null;
  }

  begin(m) { this.respawn(m); }

  respawn(m) {
    this.flag = { hits: 0 };
    this.ai.reset();
    switch (this.i) {
      case 0: case 1: hideBall(m); break;
      case 2: case 3: case 4: launch(m, 150 + Math.random() * 100, 150, 0, 0); break;
      case 5: m.serveFor(0); break;
      default: m.serveFor(0); break;
    }
  }

  // per frame: the movement step looks at the position of the figure
  tick(ses) {
    if (this.ok) {
      if (performance.now() > this.okT) this.next(ses.m);
      return;
    }
    const me = ses.m.p.blobs[0];
    if (this.i === 0) {
      const s = this.spots.find((x) => !x.done);
      if (s && Math.abs(me.x - s.x) < 22) s.done = true;
      if (this.spots.every((x) => x.done)) this.pass();
    }
    if (this.i === 1 && me.y < 240) this.high = true;
  }

  event(e, ses) {
    if (this.ok) return;
    const m = ses.m, f = this.flag;
    if (e.t === 'jump' && e.side === 0 && this.i === 1) { this.jumps++; if (this.jumps >= 3 && this.high) this.pass(); }
    if (!f) return;
    if (e.t === 'hit' && e.counted && e.side === 0) {
      f.hits++;
      if (this.i === 2) this.pass();
    }
    if (e.t === 'cross' && e.to === 1 && f.hits > 0) {
      if (this.i === 3 || this.i === 5) this.pass();
      if (this.i === 4 && m.s.touches[0] === 3) this.pass();
    }
    if (e.t === 'point' && this.i === 6 && e.winner === 0) this.pass();
  }

  pass() { this.ok = true; this.okT = performance.now() + 1600; this.onStep?.(); }

  next(m) {
    this.i++;
    if (this.i >= this.n) { this.i = this.n - 1; this.done = true; this.onDone?.(); return; }
    this.enter();
    // set up the new step at once
    m.s.phase = 'dead';
    this.respawn(m);
    this.onStep?.();
  }

  status() {
    const st = T.tutorial.steps[this.i];
    return { title: `${T.tutorial.progress(this.i + 1, this.n)} · ${st.title}`, text: this.ok ? st.done : st.text(this.keys), count: '', done: this.done, ok: this.ok };
  }

  overlay(ctx, t) {
    if (this.spots) for (const s of this.spots) drawSpot(ctx, s.x, t, '#22c3b5', s.done);
  }
}

export const isGroundY = (y) => y >= BLOB_GROUND_Y;
