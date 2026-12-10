// Computer opponent. It plays by the same rules as a person: every step it only chooses the three
// keys (left, right, jump). It does not move faster, jump higher or touch the ball itself.
//
// How it thinks:
//  1. It sees the ball with a reaction delay (a ring buffer of past observations) and predicts the
//     flight with the real physics. A change of direction (a hit of the opponent) is noticed late.
//  2. It builds candidate plans (stand here / jump then, hold or release the key), simulates each
//     plan with the real physics until its figure touches the ball, then follows the ball to where
//     it lands. Each outcome gets a value: over the net, out of the opponent's reach, fast, safe, or
//     a set-up for a later attack.
//  3. It picks a plan (the best, or one of the good ones on lower levels), adds human errors in
//     position and timing, and plays it. When the ball does something unexpected it plans again.
// Levels differ only in seeing (reaction), thinking (how many plans, how well judged) and doing
// (precision). The adaptive mode moves smoothly between the levels.
import { createPhysics, copyPhysics, stepPhysics, stepBallFree, HIT_L, HIT_R } from './physics.js';
import {
  NET_X, GROUND_Y, BALL_R, BLOB_GROUND_Y, BLOB_UPPER_OFF, BLOB_SPEED, BLOB_MIN_X, BLOB_MAX_X,
  IN_LEFT, IN_RIGHT, IN_UP, BALL_SERVE_X,
} from './constants.js';
import { rng } from './rng.js';

// reaction in steps (1 step = 13.3 ms), plans evaluated per step and per decision, position error
// in px, timing error in steps, how many of the best plans it may choose from, chance of a clear
// misjudgement per decision, wish to attack, to place the ball, to set up its own attack, to serve
// hard, and whether it learns where the opponent is weak.
// miss: chance to misread a ball completely, as new players do: it runs to a wrong spot and the
// ball drops next to it. gift: how much it prefers balls the opponent can reach (the low levels
// play friendly balls instead of placing them away from the opponent).
// Checked in tests/wabbelball-systems.test.mjs: of the gentle lobs a new player sends, Anfänger
// returns about 60 %, Leicht about 80 %, Normal and above about 95 %.
export const AI_LEVELS = [
  { id: 'beginner', reaction: 30, perStep: 25, plans: 110, xErr: 26, tErr: 1.6, top: 8, mistake: 0.15, miss: 0.32, gift: 0.6, attack: 0.0, place: 0.1, setUp: 0.0, serve: 0.0, learn: false, wait: [60, 140] },
  { id: 'easy', reaction: 20, perStep: 40, plans: 190, xErr: 14, tErr: 1.0, top: 5, mistake: 0.08, miss: 0.13, gift: 0.25, attack: 0.2, place: 0.35, setUp: 0.12, serve: 0.2, learn: false, wait: [45, 110] },
  { id: 'normal', reaction: 12, perStep: 70, plans: 300, xErr: 6.5, tErr: 0.55, top: 3, mistake: 0.035, miss: 0, gift: 0, attack: 0.5, place: 0.65, setUp: 0.3, serve: 0.5, learn: false, wait: [35, 90] },
  { id: 'hard', reaction: 8, perStep: 120, plans: 450, xErr: 3.2, tErr: 0.35, top: 2, mistake: 0.016, miss: 0, gift: 0, attack: 0.72, place: 0.85, setUp: 0.45, serve: 0.75, learn: true, wait: [30, 75] },
  { id: 'expert', reaction: 6, perStep: 200, plans: 620, xErr: 1.6, tErr: 0.2, top: 2, mistake: 0.008, miss: 0, gift: 0, attack: 0.88, place: 1.0, setUp: 0.55, serve: 0.95, learn: true, wait: [25, 70] },
];
export const levelIndex = (id) => Math.max(0, AI_LEVELS.findIndex((l) => l.id === id));

// Playing styles: the same level plays differently.
export const AI_STYLES = {
  allround: { attack: 1, place: 1, safe: 1, net: 1, setUp: 1, home: 0 },
  angriff: { attack: 1.35, place: 0.85, safe: 0.75, net: 1.1, setUp: 1.2, home: 25 },
  abwehr: { attack: 0.6, place: 0.9, safe: 1.5, net: 0.7, setUp: 0.6, home: -30 },
  taktik: { attack: 0.9, place: 1.4, safe: 1.1, net: 1, setUp: 1.4, home: 0 },
  netz: { attack: 1.1, place: 1, safe: 0.9, net: 1.8, setUp: 1, home: 45 },
};

// Parameters for a skill between 0 (beginner) and 4 (expert), mixed between the two nearest levels.
export function aiParams(skill) {
  const s = Math.max(0, Math.min(4, +skill || 0)), i = Math.min(3, Math.floor(s)), f = s - i;
  const a = AI_LEVELS[i], b = AI_LEVELS[i + 1];
  const mix = (k) => a[k] + (b[k] - a[k]) * f;
  return {
    reaction: Math.round(mix('reaction')), perStep: Math.round(mix('perStep')), plans: Math.round(mix('plans')),
    xErr: mix('xErr'), tErr: mix('tErr'), top: Math.max(1, Math.round(mix('top'))), mistake: mix('mistake'), miss: mix('miss'), gift: mix('gift'),
    attack: mix('attack'), place: mix('place'), setUp: mix('setUp'), serve: mix('serve'),
    learn: f < 0.5 ? a.learn : b.learn, wait: [Math.round(a.wait[0] + (b.wait[0] - a.wait[0]) * f), Math.round(a.wait[1] + (b.wait[1] - a.wait[1]) * f)],
  };
}

const HORIZON = 150; // steps the AI looks ahead
const FLIGHT = 240; // steps a hit ball is followed

export class AIController {
  constructor(side, opts = {}) {
    this.side = side;
    this.r = rng(opts.seed || 7);
    this.style = AI_STYLES[opts.style] ? opts.style : 'allround';
    this.budgetMs = opts.budgetMs ?? 1.5; // thinking time per step at most (Infinity in tests: reproducible)
    this.scratch = new Float32Array((HORIZON + 1) * 2);
    this.W = AI_STYLES[this.style];
    this.setSkill(opts.skill ?? 2);
    this.obs = Array.from({ length: 64 }, () => ({ tick: -1, phase: '', running: false, valid: false, bx: 0, by: 0, bvx: 0, bvy: 0, ox: 0, oy: 0, mine: 0, server: 0 }));
    this.sim = createPhysics();
    this.ball = { x: 0, y: 0, vx: 0, vy: 0 };
    this.path = new Float64Array((HORIZON + 1) * 4);
    this.reset();
  }

  setSkill(skill) {
    this.skill = Math.max(0, Math.min(4, +skill || 0));
    this.P = aiParams(this.skill);
  }

  reset() {
    this.plan = null;
    this.queue = [];
    this.best = null;
    this.state = 'warten';
    this.selfHit = -1;
    this.serveAt = -1;
    this.lastTick = -1;
    this.model = this.model || { sum: 0, n: 0 }; // where the opponent's balls land (mirrored x), kept across rallies
    this.ranked = [];
    if (this.obs) for (const o of this.obs) o.tick = -1;
  }

  // mirrored x: the AI always thinks it plays on the left
  mx(x) { return this.side ? 800 - x : x; }

  record(m) {
    const s = m.s, p = m.p, o = this.obs[s.tick & 63], opp = p.blobs[1 - this.side];
    o.tick = s.tick; o.phase = s.phase; o.running = p.running; o.valid = p.valid; o.server = s.server;
    o.bx = p.ball.x; o.by = p.ball.y; o.bvx = p.ball.vx; o.bvy = p.ball.vy;
    o.ox = opp.x; o.oy = opp.y; o.mine = s.touches[this.side];
    // learn where the opponent's balls end up
    for (const e of m.ev) {
      if (e.t === 'hit' && e.side === this.side && e.counted) this.selfHit = s.tick;
      if (e.t === 'ground' && e.counted && e.side === this.side && this.P.learn) { this.model.sum += this.mx(e.x); this.model.n++; }
    }
  }

  seen(tick) {
    const want = Math.max(0, tick - this.P.reaction);
    for (let k = 0; k < 64; k++) {
      const o = this.obs[(want - k) & 63];
      if (o.tick >= 0 && o.tick <= want && o.tick > want - 64) return o;
    }
    return this.obs[tick & 63];
  }

  // The keys for the next step.
  input(m) {
    const s = m.s;
    if (s.tick !== this.lastTick) { this.record(m); this.lastTick = s.tick; }
    const me = m.p.blobs[this.side];
    const o = this.seen(s.tick);
    // the AI feels its own hits at once, everything else it sees with its reaction time
    const fresh = this.selfHit > o.tick;
    const b = this.ball;
    if (fresh) { b.x = m.p.ball.x; b.y = m.p.ball.y; b.vx = m.p.ball.vx; b.vy = m.p.ball.vy; }
    else {
      b.x = o.bx; b.y = o.by; b.vx = o.bvx; b.vy = o.bvy;
      if (o.running) for (let t = o.tick; t < s.tick; t++) stepBallFree(b);
    }
    const phase = fresh ? s.phase : o.phase;
    if (phase === 'serve') return this.servePlay(m, me, o);
    this.serveAt = -1;
    if (phase !== 'rally' || !(fresh || o.valid)) { this.plan = null; this.queue.length = 0; this.state = 'zurueck'; return this.walk(me, this.home(m)); }
    return this.rallyPlay(m, me, b, fresh ? m.p.running : o.running);
  }

  home(m) {
    let h = 200 + this.W.home;
    if (this.P.learn && this.model.n > 2) h = h * 0.6 + Math.max(110, Math.min(300, this.model.sum / this.model.n)) * 0.4;
    return this.side ? 800 - h : h;
  }

  walk(me, x) {
    const d = x - me.x;
    return d > 2.25 ? IN_RIGHT : d < -2.25 ? IN_LEFT : 0;
  }

  // ---------- serve ----------
  servePlay(m, me, o) {
    const s = m.s;
    if (s.server !== this.side) { this.state = 'warten'; this.plan = null; return this.walk(me, this.home(m)); }
    this.state = 'aufschlag';
    if (this.serveAt < 0) { this.serveAt = s.tick + Math.round(this.r.range(this.P.wait[0], this.P.wait[1])); this.plan = null; this.queue.length = 0; this.best = null; }
    if (!this.plan && !this.queue.length && !this.best) this.buildServe(m, me);
    if (!this.plan) {
      this.evaluate(m, true);
      if (!this.queue.length) this.commit(m);
    }
    if (!this.plan) return this.walk(me, BALL_SERVE_X[this.side] - (this.side ? -20 : 20));
    return this.execute(m, me);
  }

  buildServe(m, me) {
    const q = this.queue;
    q.length = 0;
    const bx = BALL_SERVE_X[this.side], dir = this.side ? -1 : 1;
    const start = Math.max(this.serveAt, m.s.tick + 1);
    for (let off = -52; off <= 34; off += 3) {
      const x = bx - dir * off;
      const reach = Math.ceil(Math.abs(x - me.x) / BLOB_SPEED);
      for (const rel of [999, 14, 9, 5]) q.push({ x, jump: Math.max(start, m.s.tick + reach + 2), release: rel, kind: 'serve' });
    }
    this.best = null;
    this.ranked = [];
  }

  // ---------- rally ----------
  rallyPlay(m, me, ball, running) {
    const s = m.s, side = this.side;
    const mine = (x) => (side ? x > NET_X : x < NET_X);
    // predict the flight
    const path = this.path;
    const fb = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
    let reachable = false;
    for (let k = 0; k <= HORIZON; k++) {
      path[k * 4] = fb.x; path[k * 4 + 1] = fb.y; path[k * 4 + 2] = fb.vx; path[k * 4 + 3] = fb.vy;
      if (mine(fb.x) && fb.y > 120) reachable = true;
      if (running) stepBallFree(fb);
    }
    // plan still valid? (the ball follows the predicted line)
    if (this.plan) {
      const k = s.tick - this.plan.t0;
      const px = this.plan.path, ok = this.plan.whiff || (k >= 0 && k <= HORIZON && Math.abs(px[k * 2] - ball.x) < 2.5 && Math.abs(px[k * 2 + 1] - ball.y) < 2.5);
      const done = s.tick > (this.plan.whiff ? this.plan.hold : this.plan.contact + 4) || this.selfHit > this.plan.t0;
      if (!ok || done) this.plan = null;
    }
    if (!reachable) { this.plan = null; this.queue.length = 0; this.best = null; this.state = 'beobachten'; return this.walk(me, this.home(m)); }
    if (!this.plan && !this.queue.length && !this.best) this.buildRally(m, me);
    if (!this.plan) {
      this.state = 'landepunkt';
      this.evaluate(m, false);
      if (!this.queue.length) this.commit(m);
      if (!this.plan) {
        // while thinking: go where the best plan so far wants to be, or under the ball
        const target = this.best ? this.best.x : this.landing(path);
        return this.walk(me, target);
      }
    }
    return this.execute(m, me);
  }

  landing(path) {
    for (let k = 0; k <= HORIZON; k++) if (path[k * 4 + 1] > 400) return path[k * 4];
    return path[HORIZON * 4];
  }

  buildRally(m, me) {
    const q = this.queue, path = this.path, side = this.side, t0 = m.s.tick;
    q.length = 0;
    const mine = (x) => (side ? x > NET_X + 8 : x < NET_X - 8);
    const seen = new Set();
    const add = (x, jump, release, kind) => {
      x = Math.max(BLOB_MIN_X[side], Math.min(BLOB_MAX_X[side], x));
      const key = Math.round(x / 3) * 1000 + jump * 4 + (release > 100 ? 3 : release > 9 ? 2 : 1);
      if (seen.has(key)) return;
      seen.add(key);
      q.push({ x, jump, release, kind });
    };
    const dir = side ? -1 : 1; // towards the net
    for (let k = 1; k <= HORIZON; k += 2) {
      const bx = path[k * 4], by = path[k * 4 + 1];
      if (!mine(bx) || by < 150 || by > 470) continue;
      const reach = BLOB_SPEED * k + 3;
      // normals from the touched circle to the ball, in degrees: -90 straight up, 0 towards the net
      for (const deg of [-155, -135, -118, -104, -94, -86, -78, -70, -62, -54, -46, -38, -30, -22, -14, -6, 4, 14, 26]) {
        const a = (deg * Math.PI) / 180, nx = Math.cos(a) * dir, ny = Math.sin(a);
        const cx = bx - nx * 55, cy = by - ny * 55; // centre of the upper circle at the contact
        const xb = cx, yb = cy + BLOB_UPPER_OFF;
        if (Math.abs(xb - me.x) > reach) continue;
        const rise = BLOB_GROUND_Y - yb;
        if (rise < -12) continue;
        if (rise < 6) { add(xb, -1, 0, 'stand'); continue; }
        if (rise > 248) continue;
        const disc = 228.01 - 0.91524 * rise;
        if (disc < 0) continue;
        const up = (15.1 - Math.sqrt(disc)) / 0.45762, down = (15.1 + Math.sqrt(disc)) / 0.45762;
        for (const j of [up, down]) {
          const at = t0 + k - Math.round(j);
          if (at < t0 || j > 66) continue;
          add(xb, at, 999, deg > 0 ? 'smash' : 'jump');
        }
        // a released (lower) jump reaching the same point a little later
        if (rise < 120) { const at = t0 + k - Math.round(rise / 12) - 1; if (at >= t0) add(xb, at, 5 + Math.round(rise / 25), 'hop'); }
      }
    }
    // a few plain defensive positions under the falling ball
    const land = this.landing(path);
    for (const off of [-30, -18, -8, 0, 8, 18, 30]) add(land - dir * off, -1, 0, 'stand');
    // thinking budget of the level: a random subset when there are too many
    const P = this.P;
    if (q.length > P.plans) {
      for (let i = q.length - 1; i > 0; i--) { const j = this.r.int(i + 1); [q[i], q[j]] = [q[j], q[i]]; }
      q.length = P.plans;
    }
    this.best = null;
    this.ranked = [];
    this.planT0 = t0;
  }

  // Simulates queued plans with the real physics and keeps a ranking.
  evaluate(m, serve) {
    const n = Math.min(this.queue.length, this.P.perStep), t0 = performance.now();
    for (let i = 0; i < n; i++) {
      if ((i & 7) === 7 && performance.now() - t0 > this.budgetMs) break;
      const c = this.queue.pop();
      const res = this.simulate(m, c, serve);
      if (!res) continue;
      c.score = res.score; c.contact = res.contact; c.t0 = m.s.tick; c.out = res;
      this.ranked.push(c);
      if (!this.best || c.score > this.best.score) { this.best = c; c.path = this.scratch.slice(); }
    }
  }

  simulate(m, c, serve) {
    const side = this.side, p = this.sim, s = m.s;
    copyPhysics(p, m.p);
    const b = p.ball;
    // the ball as the AI sees it now
    b.x = this.ball.x; b.y = this.ball.y; b.vx = this.ball.vx; b.vy = this.ball.vy;
    p.valid = true;
    if (serve) p.running = false;
    else p.running = true;
    const opp = p.blobs[1 - side];
    const oppX = this.mx(opp.x);
    opp.y = -1e7; opp.vy = 0; // the opponent takes no part in the simulation
    const me = p.blobs[side];
    const flag = side ? HIT_R : HIT_L;
    const path = this.scratch;
    path.fill(0);
    let contact = -1;
    for (let k = 0; k <= HORIZON; k++) {
      const t = s.tick + k;
      path[k * 2] = b.x; path[k * 2 + 1] = b.y;
      let inp = 0;
      const d = c.x - me.x;
      if (d > 2.25) inp |= IN_RIGHT; else if (d < -2.25) inp |= IN_LEFT;
      if (c.jump >= 0 && t >= c.jump && (c.release > 100 || t < c.jump + c.release)) inp |= IN_UP;
      const hit = stepPhysics(p, side ? 0 : inp, side ? inp : 0);
      if (hit & flag) { contact = t; break; }
      if (b.y + BALL_R >= GROUND_Y - 0.5 && p.running) return null; // the plan misses: the ball lands
      if (serve && k > 160) return null;
    }
    if (contact < 0) return null;
    return this.judge(m, b, contact, path, oppX, serve, c);
  }

  // Follows the hit ball and gives the outcome a value.
  judge(m, b, contact, path, oppX, serve, c) {
    const side = this.side, W = this.W, P = this.P, mx = (x) => (side ? 800 - x : x);
    const fb = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
    const touchesBefore = serve ? 0 : m.s.touches[side];
    const touches = touchesBefore + 1;
    if (touches > m.rules.touches) return { score: -900, contact, path };
    let crossed = -1, netTop = false, land = -1, landX = 0, apex = fb.y;
    for (let k = 1; k <= FLIGHT; k++) {
      const f = stepBallFree(fb);
      if (f & 32) netTop = true;
      if (fb.y < apex) apex = fb.y;
      if (crossed < 0 && mx(fb.x) > NET_X) crossed = k;
      if (f & 4) { land = k; landX = mx(fb.x); break; }
    }
    if (land < 0) { land = FLIGHT; landX = mx(fb.x); }
    const dir = Math.atan2(b.vy, side ? -b.vx : b.vx); // outgoing direction (mirrored), negative = up
    let score;
    if (landX > NET_X) {
      // over the net: how hard is it for the opponent?
      const reach = Math.max(0, Math.abs(landX - oppX) - 38) / BLOB_SPEED + 10;
      const margin = land - reach;
      score = 420 + Math.max(-160, Math.min(260, -margin * 4.2)) * (0.35 + 0.65 * P.place * W.place);
      if (P.gift) score += P.gift * Math.max(-160, Math.min(260, margin * 4.2)); // low levels: balls the opponent can reach
      score += (P.attack * W.attack) * Math.max(0, 140 - land) * 1.6; // fast balls
      if (netTop) score += W.net > 1.3 ? 40 : -70 * W.safe;
      if (apex < -250) score -= 30; // very high lobs are easy to read
      score -= (1 - P.attack) * 30 * Math.max(0, -dir - 1.3); // weaker players like safe high balls
      if (serve) score += (P.serve - 0.5) * Math.max(0, 160 - land) * 1.5 - (1 - P.serve) * Math.abs(dir + 0.95) * 90;
      if (crossed > 0 && crossed < 6 && !serve) score -= 25 * W.safe; // touches the top of the net easily
    } else {
      // the ball stays on our side
      if (touches >= m.rules.touches || serve) score = -700 + land;
      else {
        const good = Math.max(0, 1 - Math.abs(landX - 300) / 160) * Math.max(0, Math.min(1, (land - 40) / 60));
        score = 120 + 220 * good * P.setUp * W.setUp - 40;
      }
    }
    // timing tolerance: plans that touch the ball at the very edge of the circle are fragile
    score -= Math.abs(dir) > 3 ? 40 : 0;
    score += this.r() * 6; // tie-breaking, so equal plans do not always play the same
    return { score, contact, path, land, landX, crossed, netTop };
  }

  // Choose and commit to a plan, with the errors of the level.
  commit(m) {
    const list = this.ranked || [];
    this.best = null;
    if (!list.length) {
      // nothing worked out in the simulation: a plain serve from behind the ball, or wait under it
      if (m.s.phase === 'serve' && m.s.server === this.side) {
        const me = m.p.blobs[this.side], x = BALL_SERVE_X[this.side] - (this.side ? -18 : 18);
        this.plan = { x, jump: m.s.tick + Math.ceil(Math.abs(x - me.x) / BLOB_SPEED) + 2, release: 999, contact: m.s.tick + 90, t0: m.s.tick, path: new Float32Array(2), kind: 'serve' };
      }
      return;
    }
    list.sort((a, b) => b.score - a.score);
    const P = this.P;
    let pick = list[0];
    if (this.r() < P.mistake) pick = list[this.r.int(list.length)];
    else {
      const top = list.filter((c, i) => i < P.top && c.score > list[0].score - 160);
      pick = top[this.r.int(top.length)] || list[0];
    }
    // the path of the chosen plan (only the best one kept its own copy): simulate it once more
    if (!pick.path) { this.simulate(m, pick, m.s.phase === 'serve'); pick.path = this.scratch.slice(); }
    const errX = this.r.gauss() * P.xErr;
    const errT = Math.round(this.r.gauss() * P.tErr);
    this.plan = { ...pick, x: pick.x + errX, jump: pick.jump >= 0 ? pick.jump + errT : -1, t0: pick.t0 };
    // a misread ball (not on its own serve): it runs to a spot 60–100 px off and lets the ball drop
    if (pick.kind !== 'serve' && P.miss > 0 && this.r() < P.miss) {
      const lo = BLOB_MIN_X[this.side], hi = BLOB_MAX_X[this.side], d = this.r.range(60, 100);
      let x = this.plan.x + (this.r() < 0.5 ? -d : d);
      x = Math.max(lo, Math.min(hi, x));
      if (Math.abs(x - this.plan.x) < 55) x = Math.max(lo, Math.min(hi, this.plan.x - Math.sign(x - this.plan.x || 1) * d));
      this.plan.x = x;
      this.plan.whiff = true;
      this.plan.hold = pick.contact + 45;
    }
    this.state = pick.kind === 'serve' ? 'aufschlag' : pick.out?.landX > NET_X ? (pick.kind === 'smash' ? 'angriff' : 'springen') : 'vorbereiten';
    this.ranked = [];
  }

  execute(m, me) {
    const c = this.plan, t = m.s.tick;
    let inp = this.walk(me, c.x);
    if (c.jump >= 0 && t >= c.jump) {
      const held = c.release > 100 ? true : t < c.jump + c.release;
      if (held) inp |= IN_UP;
    }
    if (t > (c.whiff ? c.hold : c.contact + 4)) this.plan = null;
    return inp;
  }
}

// Ready-made opponents for the menu: name, level and style.
export const AI_OPPONENTS = [
  { id: 'kiki', name: 'Kiki', style: 'allround', color: 'coral', skin: 'classic' },
  { id: 'bruno', name: 'Bruno', style: 'abwehr', color: 'green', skin: 'classic' },
  { id: 'mara', name: 'Mara', style: 'angriff', color: 'violet', skin: 'classic' },
  { id: 'toni', name: 'Toni', style: 'taktik', color: 'orange', skin: 'classic' },
  { id: 'nala', name: 'Nala', style: 'netz', color: 'teal', skin: 'classic' },
];
