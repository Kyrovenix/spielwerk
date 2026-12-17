// One player of an online match in a Spielwerk room (room protocol 3). Host and guest both run
// this class; neither side only waits for the other.
//
// Why it changed (protocol 2): the guest ran ahead of the host by a whole round trip plus a reserve
// and predicted the host's keys for all of that time (often 10 to 15 steps, 150 ms and more), while
// the host never predicted anything. Every quick change of direction of the host (A, D, A, D …)
// showed up at the guest as an overshoot that was pulled back a moment later, and a ball the host
// touched flew off at the guest's screen from a place where the host's figure had not been.
//
// Now both sides share one clock and the delay is split fairly:
//   - Each side decides its own keys D steps ahead (input delay, 1 to 3 steps of 13.3 ms): step P
//     reads the keys for step P + D. It sends every change [seq, tick, keys] until the other side has
//     acknowledged it, and how far its keys are decided (F, the frontier).
//   - `conf` is the confirmed match: up to step C it used the real keys of both sides. Statistics,
//     the replay and the result come from it. Both sides compute it from the same keys, so it is the
//     same match on both; fingerprints check that and the host's copy wins.
//   - `m` is the shown match: conf plus the steps up to P with the own keys and the other side's
//     known keys, after its frontier its last known keys. When news contradicts that assumption, the
//     shown match is computed again from conf (rollback) and the Session shows the difference as an
//     offset that fades within a few frames.
//   - Nobody runs more than MAX_PRED steps (1 s) past the other side's frontier; then the match
//     waits for the other side (a real outage). Waiting keeps it fair: nobody's keys are ever moved.
//     Shorter hiccups are bridged by prediction and corrected afterwards.
//   - The host keeps the clock (75 steps per second). The guest follows it and places itself so that
//     both sides receive each other's keys equally late (same median delay, measured on both sides).
// With one-way delays of 40 to 80 ms each side predicts the other for about 0 to 3 steps instead of
// the guest predicting 10 to 15 steps.
import { Match } from '../core/match.js';
import { MatchStats } from '../core/stats.js';
import { Recorder } from '../core/replay.js';
import { decodeState, encodeState } from './protocol.js';
import { TICK_RATE } from '../core/constants.js';

const TICK_MS = 1000 / TICK_RATE;
export const MAX_PRED = 75; // steps past the other side's frontier before the match waits (1 s)
export const DELAY_MIN = 1, DELAY_MAX = 3; // input delay in steps (13 to 40 ms)
const RING = 4096, MASK = RING - 1; // remote keys used for the last shown steps
const KEEP = 2400; // steps of key history kept (32 s)
const OUT_MAX = 48; // key changes per message (the rest follows with the next one)
const CLOCK_WIN = 2500; // ms of arrivals used for the host's clock
const SPEED_MAX = 0.08;
const HASH_EVERY = 16;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const pos = (p, o) => { o[0] = p.blobs[0].x; o[1] = p.blobs[0].y; o[2] = p.blobs[1].x; o[3] = p.blobs[1].y; o[4] = p.ball.x; o[5] = p.ball.y; return o; };

// The keys of one side over time: changes [tick, keys] with rising ticks; keys hold from their
// tick on. Tick 0 has no keys.
export class KeyTrack {
  constructor() { this.t = [0]; this.k = [0]; }
  last() { return this.k[this.k.length - 1]; }
  lastTick() { return this.t[this.t.length - 1]; }
  at(tick) {
    const t = this.t;
    if (tick >= t[t.length - 1]) return this.k[t.length - 1];
    let lo = 0, hi = t.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid] <= tick) lo = mid; else hi = mid - 1; }
    return this.k[lo];
  }
  // a change from `tick` on (ticks never go back; the same tick again replaces it)
  set(tick, keys) {
    const n = this.t.length - 1;
    if (tick < this.t[n]) tick = this.t[n];
    if (tick === this.t[n]) { this.k[n] = keys; if (n > 0 && this.k[n - 1] === keys) { this.t.pop(); this.k.pop(); } return; }
    if (keys === this.k[n]) return;
    this.t.push(tick); this.k.push(keys);
  }
  // forget changes before `tick`, keeping the one valid at `tick`
  trim(tick) {
    let i = 0;
    while (i + 1 < this.t.length && this.t[i + 1] <= tick) i++;
    if (i > 0) { this.t.splice(0, i); this.k.splice(0, i); }
  }
}

export class RollbackPeer {
  // side: where this player stands (0 left, 1 right); host: keeps the clock and has the reference
  // copy of the match; delay: input delay in steps to start with; meta: replay data (null: no replay)
  constructor({ rules, seed, side, host = side === 0, delay = 2, meta = null }) {
    this.side = side;
    this.host = host;
    this.D = clamp(delay | 0, DELAY_MIN, DELAY_MAX);
    this.m = new Match(rules, { seed }); // shown
    this.conf = new Match(rules, { seed }); // confirmed
    this.C = 0;
    this.own = new KeyTrack();
    this.rem = new KeyTrack();
    this.F = 0; // own keys are decided up to here
    this.RF = 0; // the other side's keys are known up to here
    this.seq = 0;
    this.out = []; // own changes [seq, tick, keys] the other side has not acknowledged
    this.rseq = 0; // the other side's changes are complete up to this seq
    this.used = new Uint8Array(RING);
    this.stats = new MatchStats();
    this.rec = meta ? new Recorder(meta) : null;
    this.hashes = new Map(); // tick -> fingerprint of conf (every HASH_EVERY steps)
    this.refHash = null; // host's [tick, hash] not checked yet (guest)
    this.read = () => 0;
    this.dirty = false; // own keys changed: send soon
    this.moved = false; // news from the other side: check the prediction
    this.corr = null; this.jumped = false;
    this.o1 = new Float64Array(6); this.o2 = new Float64Array(6);
    this.tmp = null;
    this.confirmedStats = false; // the Session must not count the shown (predicted) steps
    this.need = 0; // guest: asks the host for its confirmed state (fingerprints differed)
    this.mismatches = 0;
    // clock: the guest follows the host
    this.rtt = 0;
    this.heardAt = 0; // last message of the other side (ms)
    this.hostT = 0; // newest step of the other side we heard of
    this.samples = []; // [arrival, arrival - T * TICK_MS] of the host's messages (guest)
    this.clockOff = null;
    this.ep = 0; // host: changes when the host's clock jumped (waited, or the tab was slow)
    this.base0 = null; // host: wall time of step 0 in the current epoch
    this.lead = null; // guest: steps ahead of the host's clock estimate (starts at half a round trip)
    this.staleMe = []; // how late the other side's messages reach us (steps)
    this.staleThem = []; // how late our messages reach the other side (from K)
    this.lastKThem = -1;
    this.K = null; // [the other's T of its last message, our step when it arrived]
    this.lastAdj = 0;
    this.delayAt = 0;
    // diagnostics (net/ui.js, tests)
    this.diag = { rollbacks: 0, rollSteps: 0, maxRoll: 0, waits: 0, waitSteps: 0, corrections: 0, corrSum: 0, corrMax: 0, recvd: 0, sent: 0 };
  }

  // ---------- keys ----------
  remAt(t) { return t <= this.RF ? this.rem.at(t) : this.rem.at(this.RF); }

  // decide the own keys up to step t + D (read once per step)
  decide(t) {
    const want = t + this.D;
    if (want <= this.F) return; // decided before (the delay was lowered)
    const keys = this.read() & 7;
    if (keys !== this.own.last()) {
      this.own.set(want, keys);
      this.out.push([++this.seq, want, keys]);
      this.dirty = true;
    }
    this.F = want;
  }

  // ---------- messages ----------
  // what this side sends (the room adds its own fields)
  wire() {
    const o = { T: this.m.s.tick, F: this.F, in: this.out.slice(0, OUT_MAX), a: this.rseq };
    if (this.K) o.K = this.K;
    if (this.host) o.ep = this.ep;
    return o;
  }

  // a message of the other side: { T, F, in, a, K, ep } (checked here), host only: H, S
  receive(msg, now = performance.now()) {
    if (!msg || typeof msg !== 'object') return false;
    const T = msg.T;
    if (!Number.isInteger(T) || T < 0) return false;
    this.diag.recvd++;
    // the host's clock jumped (it waited or its tab was slow): the old samples say nothing now
    if (!this.host && Number.isInteger(msg.ep) && msg.ep !== this.epSeen) {
      if (this.epSeen !== undefined) { this.samples.length = 0; this.clockOff = null; this.staleMe.length = 0; this.staleThem.length = 0; }
      this.epSeen = msg.ep;
    }
    const fresh = T >= this.hostT;
    if (fresh) {
      this.K = [T, this.m.s.tick];
      if (this.heardAt) this.staleMe.push(this.m.s.tick - T);
      if (this.staleMe.length > 31) this.staleMe.shift();
    }
    // key changes: only in order and without gaps
    let changed = false;
    if (Array.isArray(msg.in)) {
      for (const e of msg.in) {
        if (!Array.isArray(e) || e.length !== 3) continue;
        const [seq, tick, keys] = e;
        if (!Number.isInteger(seq) || seq <= this.rseq) continue;
        if (seq !== this.rseq + 1) break; // a gap: wait for the missing ones (they come again)
        if (!Number.isInteger(tick) || tick < 1 || tick > 1e7 || !Number.isInteger(keys) || keys < 0 || keys > 7) break;
        // ticks never go back, and nothing changes in a part the other side called decided
        const at = Math.max(tick, this.RF + 1, this.rem.lastTick());
        this.rem.set(at, keys);
        this.rseq = seq;
        if (at > this.RF) this.RF = at;
        changed = true;
      }
    }
    const gap = Array.isArray(msg.in) && msg.in.some((e) => Array.isArray(e) && e[0] > this.rseq);
    if (!gap && Number.isInteger(msg.F) && msg.F > this.RF && msg.F <= T + DELAY_MAX + 2) { this.RF = msg.F; changed = true; }
    if (changed) this.moved = true;
    // acknowledged own changes
    if (Number.isInteger(msg.a) && this.out.length && this.out[0][0] <= msg.a) this.out = this.out.filter((x) => x[0] > msg.a);
    if (Number.isInteger(msg.d) && msg.d >= DELAY_MIN && msg.d <= DELAY_MAX + 2) this.Dthem = msg.d;
    // how late our last message reached the other side
    if (Array.isArray(msg.K) && msg.K.length === 2 && Number.isInteger(msg.K[0]) && Number.isInteger(msg.K[1]) && msg.K[0] > this.lastKThem) {
      this.lastKThem = msg.K[0];
      this.staleThem.push(msg.K[1] - msg.K[0]);
      if (this.staleThem.length > 31) this.staleThem.shift();
    }
    // the host's reference: fingerprint, or its whole confirmed state on request
    if (!this.host) {
      if (msg.S && Number.isInteger(msg.S.T)) this.rebase(msg.S);
      if (Array.isArray(msg.H) && msg.H.length === 2 && Number.isInteger(msg.H[0]) && Number.isInteger(msg.H[1])) { this.refHash = msg.H; this.checkRef(); }
    }
    if (fresh) {
      this.hostT = T;
      if (!this.host) this.clock(T, now);
    }
    this.heardAt = now;
    return true;
  }

  // guest: the host's clock from the fastest messages of the last seconds
  clock(T, now) {
    const s = this.samples;
    s.push([now, now - T * TICK_MS]);
    while (s.length > 2 && s[0][0] < now - CLOCK_WIN) s.shift();
    let best = Infinity;
    for (const x of s) if (x[1] < best) best = x[1];
    this.clockOff = this.clockOff === null ? best : this.clockOff + (best - this.clockOff) * 0.25;
    if (this.lead === null) this.lead = (this.rtt || 100) / 2 / TICK_MS;
  }

  // the host's confirmed state (asked for when the fingerprints differed)
  rebase(S) {
    if (S.T < 0 || (S.T <= this.C && !this.need)) return;
    const d = decodeState(S.st);
    if (!d || d.s.tick !== S.T) return;
    this.conf.setState(d);
    this.C = S.T;
    this.hashes.clear();
    this.need = 0;
    this.rec = null; // the replay would not fit any more
    this.advance();
    this.repredict(true);
  }

  checkRef() {
    const r = this.refHash;
    if (!r || r[0] > this.C) return;
    const h = this.hashes.get(r[0]);
    this.refHash = null;
    if (h === undefined) return;
    if (h !== r[1]) { this.mismatches++; this.need = 1; }
  }

  // host: the confirmed state for a guest that asked
  snapshot() { return { T: this.C, st: encodeState(this.conf) }; }
  // the newest fingerprint of the confirmed match
  refFingerprint() {
    const t = this.C - (this.C % HASH_EVERY);
    const h = this.hashes.get(t);
    return h === undefined ? null : [t, h];
  }

  // ---------- confirmed match ----------
  advance() {
    const lim = Math.min(this.F, this.RF, this.m.s.tick);
    while (this.C < lim) {
      const t = this.C + 1;
      const a = this.own.at(t), b = this.rem.at(t);
      const k0 = this.side === 0 ? a : b, k1 = this.side === 0 ? b : a;
      if (this.rec) this.rec.input(t, k0, k1);
      const ev = this.conf.step(k0, k1);
      this.stats.feed(ev, this.conf);
      if (this.rec) this.rec.events(ev, this.conf);
      this.C = t;
      if (t % HASH_EVERY === 0) {
        this.hashes.set(t, this.conf.hash());
        if (this.hashes.size > 160) this.hashes.delete(this.hashes.keys().next().value);
      }
    }
    if (this.refHash) this.checkRef();
    // old history is not needed any more
    if (this.C > KEEP && (this.C & 255) === 0) { this.own.trim(this.C - KEEP); this.rem.trim(this.C - KEEP); }
  }

  // ---------- the shown match ----------
  // news from the other side: confirm what is known, compute the shown match again if the news
  // contradicts what it assumed
  sync() {
    this.moved = false;
    const P = this.m.s.tick;
    let bad = 0;
    for (let t = this.C + 1; t <= P; t++) if (this.used[t & MASK] !== this.remAt(t)) { bad = t; break; }
    this.advance();
    if (bad) this.repredict(false);
  }

  repredict(force) {
    const m = this.m, P = m.s.tick;
    this.tmp = this.conf.getState(this.tmp);
    if (P < this.C) {
      // behind the confirmed match (after a rebase): show the confirmed one
      m.setState(this.tmp);
      this.jumped = true;
      return;
    }
    const before = pos(m.p, this.o1);
    m.setState(this.tmp);
    for (let t = this.C + 1; t <= P; t++) {
      const ok = this.own.at(t), rk = this.remAt(t);
      this.used[t & MASK] = rk;
      if (this.side === 0) m.step(ok, rk); else m.step(rk, ok);
    }
    const after = pos(m.p, this.o2);
    const c = this.corr || (this.corr = [0, 0, 0, 0, 0, 0]);
    let moved = 0;
    for (let i = 0; i < 6; i++) { const d = before[i] - after[i]; if (d) { c[i] += d; moved = Math.max(moved, Math.abs(d)); } }
    const D = this.diag;
    D.rollbacks++; D.rollSteps += P - this.C; D.maxRoll = Math.max(D.maxRoll, P - this.C);
    if (moved || force) { D.corrections++; D.corrSum += moved; D.corrMax = Math.max(D.corrMax, moved); }
  }

  // one step of the shown match (null: waiting for the other side)
  simStep() {
    const t = this.m.s.tick + 1;
    if (t > this.RF + MAX_PRED) { this.diag.waitSteps++; this.waiting = true; return null; }
    if (this.waiting) { this.waiting = false; this.diag.waits++; }
    this.decide(t);
    const ok = this.own.at(t), rk = this.remAt(t);
    this.used[t & MASK] = rk;
    const ev = this.side === 0 ? this.m.step(ok, rk) : this.m.step(rk, ok);
    this.advance();
    return ev;
  }

  // ---------- driver for the Session (called 75 times per second, the guest a little faster or slower) ----------
  step(now = performance.now()) {
    if (this.moved) this.sync();
    if (this.host) {
      // the host's clock: a step whenever the Session asks, unless the guest is too far behind
      const ev = this.simStep();
      this.hostClock(now, !ev);
      this.adaptDelay(now);
      return ev ? ev.slice() : [];
    }
    if (!this.heardAt || this.clockOff === null) return []; // nothing from the host yet
    const drift = this.target(now) - this.m.s.tick;
    let n = drift > 8 ? 2 : drift < -8 ? 0 : 1;
    if (drift > 45) {
      // far behind (the tab was hidden or slow): catch up quietly
      for (let i = 0; i < drift - 2; i++) if (!this.simStep()) break;
      this.jumped = true;
      n = 1;
    }
    let out = [];
    for (let i = 0; i < n; i++) { const ev = this.simStep(); if (!ev) break; out = out.concat(ev); }
    this.balance(drift);
    this.adaptDelay(now);
    return out;
  }

  // host: notices when its clock left real time (it waited for the guest, or frames were dropped);
  // the new epoch tells the guest to measure the clock again
  hostClock(now, waited) {
    const P = this.m.s.tick;
    if (this.base0 === null) { this.base0 = now - P * TICK_MS; return; }
    if (waited) return;
    const err = (now - this.base0) / TICK_MS - P;
    if (Math.abs(err) > 3) { this.ep++; this.base0 = now - P * TICK_MS; }
  }

  // guest: the step it should be at now
  target(now = performance.now()) {
    if (this.host) return this.m.s.tick;
    if (this.clockOff === null) return this.m.s.tick;
    return (now - this.clockOff) / TICK_MS + (this.lead ?? 0);
  }

  // speed for the Session's clock: the guest runs a little faster or slower until it is on time
  speed(now = performance.now()) {
    if (this.host || this.clockOff === null) return 1;
    const drift = this.target(now) - this.m.s.tick - 0.5;
    return 1 + clamp(drift * 0.03, -SPEED_MAX, SPEED_MAX);
  }

  // guest: both sides should get the other's keys equally late (median of the last messages)
  balance(drift) {
    if (this.host || Math.abs(drift) > 1.5) return;
    const a = this.staleMe, b = this.staleThem;
    if (a.length < 8 || b.length < 8) return;
    const now = this.m.s.tick;
    if (now - this.lastAdj < TICK_RATE / 2) return;
    const d = (median(b) - median(a)) / 2;
    if (Math.abs(d) < 0.75) return;
    this.lead += clamp(d, -2, 2) * 0.6;
    this.lastAdj = now;
    // samples taken with the old lead say nothing about the new one
    a.length = 0; b.length = 0;
  }

  // input delay: about half of how late our keys reach the other side, between 1 and 3 steps.
  // Changed only while the ball is not in play, by one step at a time.
  adaptDelay(now) {
    const ph = this.m.s.phase;
    if (ph !== 'count' && ph !== 'dead' && ph !== 'setEnd') return;
    if (now - this.delayAt < 2000 || this.staleThem.length < 8) return;
    const want = clamp(Math.round(median(this.staleThem) / 2), DELAY_MIN, DELAY_MAX);
    if (want !== this.D) { this.D += want > this.D ? 1 : -1; this.delayAt = now; }
  }

  // ---------- for the Session ----------
  // the correction since the last call (old minus new position of left figure, right figure and
  // ball), or { jump: true } when the shown match jumped and should not be smoothed
  takeCorrection() {
    if (this.jumped) { this.jumped = false; this.corr = null; return { jump: true }; }
    const c = this.corr;
    this.corr = null;
    return c ? { d: c } : null;
  }

  silence(now = performance.now()) { return this.heardAt ? now - this.heardAt : 0; }
  get over() { return this.conf.over; }
  summary() { return this.stats.summary(this.conf); }
  replay(extra) { return this.rec ? this.rec.finish(this.conf, extra) : null; }

  // connection numbers for the display: how many steps we predict the other side (median), how
  // much that varies, how often the match waited
  quality() {
    const st = this.staleMe;
    const s = [...st].sort((x, y) => x - y);
    const p = (q) => (s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0);
    return {
      delay: this.D, stale: p(0.5), jitter: p(0.9) - p(0.1), predict: Math.max(0, p(0.5) - (this.Dthem ?? this.D)),
      predict90: Math.max(0, p(0.9) - (this.Dthem ?? this.D)), waits: this.diag.waits, behind: this.m.s.tick - this.C,
    };
  }
}
