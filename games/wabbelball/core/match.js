// Wabbelball match: physics plus rules plus the flow of a match, one deterministic step at a time.
// Phases (exactly one is active):
//   count   countdown 3 · 2 · 1 before a set, inputs are ignored
//   serve   the ball hangs over the server until a figure touches it
//   rally   ball in play
//   dead    after a fault: the ball rolls out without touching the figures, then the next serve
//   setEnd  short break between sets
//   end     match over
// The same inputs always give the same match. Everything an observer needs (sound, effects,
// statistics, replays, the network) comes out of `step()` as events.
import { createPhysics, copyPhysics, stepPhysics, resetBall, resetBlobs, onGround, physicsHash } from './physics.js';
import { SQUISH_TICKS, NET_X, BALL_DEAD_DAMP, SERVE_READY_VY, SERVE_READY_Y, IN_MASK } from './constants.js';
import { normalizeRules, PACES, setTarget } from './rules.js';
import { rng } from './rng.js';

const freshState = (first) => ({
  tick: 0, phase: 'count', pt: 0,
  score: [0, 0], sets: [0, 0], setNo: 0, setScores: [],
  server: first, setServer: first,
  touches: [0, 0], squish: [0, 0], sqWall: 0, sqGround: 0,
  fault: -1, reason: '', pending: '', winner: -1, lastSetWinner: -1,
  rally: 0, rallyStart: 0, ballSide: first,
});

export class Match {
  constructor(rules, opts = {}) {
    this.rules = normalizeRules(rules);
    this.pace = PACES[this.rules.pace];
    this.training = !!opts.training;
    this.hooks = opts.hooks || {};
    this.seed = opts.seed >>> 0 || 1;
    const first = this.rules.first === 'left' ? 0 : this.rules.first === 'right' ? 1 : rng(this.seed)() < 0.5 ? 0 : 1;
    this.p = createPhysics();
    this.s = freshState(first);
    this.ev = [];
    this.faulted = false;
    resetBall(this.p, first);
    this.ev.push({ t: 'phase', phase: 'count' }, { t: 'count', n: this.pace.countSteps });
  }

  get over() { return this.s.phase === 'end'; }
  get phase() { return this.s.phase; }

  // One step with the inputs of both sides (bit masks, see constants IN_*). Returns the events.
  step(inL = 0, inR = 0) {
    const s = this.s, p = this.p, P = this.pace, ev = this.ev;
    ev.length = 0;
    s.tick++;
    s.pt++;
    if (s.phase === 'count') {
      stepPhysics(p, 0, 0, ev);
      if (s.pt % P.count === 0) {
        const n = P.countSteps - s.pt / P.count;
        if (n > 0) ev.push({ t: 'count', n });
        else { this.setPhase('serve'); ev.push({ t: 'serveReady', side: s.server, first: true }); }
      }
      return ev;
    }
    const still = s.phase === 'setEnd';
    stepPhysics(p, still ? 0 : inL & IN_MASK, still ? 0 : inR & IN_MASK, ev);
    // the contact counters run down before this step's contacts are judged (as in the original)
    if (s.squish[0] > 0) s.squish[0]--;
    if (s.squish[1] > 0) s.squish[1]--;
    if (s.sqWall > 0) s.sqWall--;
    if (s.sqGround > 0) s.sqGround--;
    const n = ev.length;
    for (let i = 0; i < n; i++) {
      const e = ev[i];
      if (e.t === 'hit') this.onHit(e);
      else if (e.t === 'ground') this.onGround(e);
      else if (e.t === 'wall' || e.t === 'net' || e.t === 'netTop') this.onWallNet(e);
    }
    if (this.faulted) {
      this.faulted = false;
      p.ball.vx *= BALL_DEAD_DAMP; p.ball.vy *= BALL_DEAD_DAMP;
    }
    if (p.running && p.valid) {
      const side = p.ball.x > NET_X ? 1 : 0;
      if (side !== s.ballSide) { s.ballSide = side; ev.push({ t: 'cross', to: side }); }
    }
    if (s.phase === 'dead') this.deadFlow();
    else if (s.phase === 'setEnd' && s.pt >= P.setEnd) this.nextSet();
    return ev;
  }

  setPhase(ph) {
    this.s.phase = ph;
    this.s.pt = 0;
    this.ev.push({ t: 'phase', phase: ph });
    if (ph === 'count') this.ev.push({ t: 'count', n: this.pace.countSteps });
  }

  onHit(e) {
    const s = this.s, side = e.side;
    if (s.squish[side] > 0) { e.counted = false; return; }
    s.squish[side] = SQUISH_TICKS;
    s.squish[1 - side] = 0;
    this.p.running = true;
    if (s.phase === 'serve') {
      this.setPhase('rally');
      s.rallyStart = s.tick;
      s.ballSide = side;
      this.ev.push({ t: 'serve', side });
    }
    s.touches[side]++;
    e.counted = true;
    e.n = s.touches[side];
    if (s.phase === 'rally' && s.touches[side] > this.rules.touches) this.fault(side, 'touches');
    s.touches[1 - side] = 0;
  }

  onGround(e) {
    const s = this.s, p = this.p;
    if (s.sqGround <= 0 && p.valid) {
      s.sqGround = SQUISH_TICKS;
      s.touches[1 - e.side] = 0;
      e.counted = true;
      if (s.phase === 'rally') this.fault(e.side, 'ground');
    }
    if (!p.valid) { p.ball.vx *= BALL_DEAD_DAMP; p.ball.vy *= BALL_DEAD_DAMP; }
  }

  onWallNet(e) {
    const s = this.s;
    if (s.sqWall <= 0 && this.p.valid) { s.sqWall = SQUISH_TICKS; e.counted = true; } else e.counted = false;
  }

  // `side` made a fault (ball on the sand of its half, or too many touches): the rally is over.
  fault(side, reason) {
    const s = this.s, R = this.rules, w = 1 - side;
    this.p.valid = false;
    this.faulted = true;
    s.fault = side; s.reason = reason;
    s.touches[0] = s.touches[1] = 0;
    s.squish[0] = s.squish[1] = 0;
    s.sqWall = 0; s.sqGround = 0;
    const server = s.server;
    let scored = false, sideout = false, setWon = false, matchWon = false;
    if (!this.training) {
      if (R.scoring === 'rally') {
        s.score[w]++;
        scored = true;
        s.server = R.serve === 'alternate' ? 1 - server : R.serve === 'loser' ? side : w;
      } else {
        if (server === w) { s.score[w]++; scored = true; } else sideout = true;
        s.server = w;
      }
      if (scored) {
        const t = setTarget(R, s.sets);
        if (s.score[w] >= t && s.score[w] - s.score[side] >= R.winBy) {
          setWon = true;
          s.sets[w]++;
          s.lastSetWinner = w;
          s.setScores.push([s.score[0], s.score[1]]);
          if (s.sets[w] >= R.sets) { matchWon = true; s.winner = w; s.pending = 'end'; } else s.pending = 'set';
        }
      }
    }
    s.rally++;
    this.setPhase('dead');
    this.ev.push({
      t: 'point', side, winner: w, reason, scored, sideout, server, nextServer: s.server,
      score: [s.score[0], s.score[1]], sets: [s.sets[0], s.sets[1]], setWon, matchWon, start: s.rallyStart, n: s.rally,
    });
  }

  // After a fault: wait until the dead ball lies still (like the original) but at least a short
  // moment and at most a few seconds, then the next serve, the end of the set or of the match.
  deadFlow() {
    const s = this.s, p = this.p, P = this.pace;
    if (s.pt < P.deadMin) return;
    const b = p.ball;
    const ready = onGround(p.blobs[s.server]) && Math.abs(b.vy) < SERVE_READY_VY && b.y > SERVE_READY_Y;
    if (!ready && s.pt < P.deadMax) return;
    if (s.pending === 'end') { this.setPhase('end'); this.ev.push({ t: 'matchEnd', winner: s.winner }); return; }
    if (s.pending === 'set') {
      this.setPhase('setEnd');
      this.ev.push({ t: 'setEnd', winner: s.lastSetWinner, setNo: s.setNo, score: s.setScores[s.setScores.length - 1] });
      return;
    }
    if (this.training && this.hooks.respawn) { this.hooks.respawn(this); return; }
    this.serveFor(s.server);
  }

  serveFor(side) {
    const s = this.s;
    s.server = side;
    resetBall(this.p, side);
    s.ballSide = side;
    s.touches[0] = s.touches[1] = 0;
    this.setPhase('serve');
    this.ev.push({ t: 'serveReady', side });
  }

  nextSet() {
    const s = this.s;
    s.setNo++;
    s.score = [0, 0];
    s.pending = '';
    s.server = 1 - s.setServer;
    s.setServer = s.server;
    s.touches = [0, 0]; s.squish = [0, 0]; s.sqWall = 0; s.sqGround = 0;
    resetBlobs(this.p);
    resetBall(this.p, s.server);
    s.ballSide = s.server;
    this.setPhase('count');
    this.ev.push({ t: 'setStart', setNo: s.setNo, server: s.server });
  }

  // ---------- state for keyframes, snapshots and prediction ----------
  getState(out) {
    const s = this.s, o = out || { s: {}, p: createPhysics() };
    const d = o.s;
    for (const k in s) {
      const v = s[k];
      d[k] = Array.isArray(v) ? (k === 'setScores' ? v.map((x) => [x[0], x[1]]) : [v[0], v[1]]) : v;
    }
    copyPhysics(o.p, this.p);
    return o;
  }

  setState(st) {
    const s = this.s, d = st.s;
    for (const k in d) {
      const v = d[k];
      s[k] = Array.isArray(v) ? (k === 'setScores' ? v.map((x) => [x[0], x[1]]) : [v[0], v[1]]) : v;
    }
    copyPhysics(this.p, st.p);
    this.faulted = false;
    this.ev.length = 0;
  }

  hash() {
    const s = this.s;
    let h = physicsHash(this.p);
    for (const n of [s.tick, s.score[0], s.score[1], s.sets[0], s.sets[1], s.server, s.touches[0], s.touches[1], s.squish[0], s.squish[1]]) {
      h ^= n & 0xffff; h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }
}
