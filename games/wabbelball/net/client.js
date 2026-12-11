// A player whose match runs somewhere else (at the host or on the server). It does not wait for
// the authority: it simulates on with its own keys at once (prediction) and assumes the other side
// keeps its last known keys.
//
// Two matches run here. `base` is the confirmed match: exactly the authority's state at step
// `baseT`. It is either replaced by a full snapshot (server) or computed from the authority's key
// log (Spielwerk room); the match is deterministic, so the same keys give the same state, and a
// fingerprint from the authority checks that. `m` is the shown match: the base plus the steps
// since then, simulated again with the own recorded keys whenever the base moves on.
//
// Timing: the client runs ahead of the authority by about one round trip plus a small margin, so
// that its keys arrive in time. Its idea of the authority's clock comes from the arrival times of
// the messages, taking the fastest ones of the last seconds (late messages say nothing new about
// the clock). The client never stops or jumps for a jittery message: it runs up to 8 % faster or
// slower (`speed`) until it is on time again. The host reports at which of its steps our last
// message arrived (`K`); from that the client knows how early its keys come. It wants 9 of 10
// messages at least `buffer` steps early: the lead grows at once when they are later and shrinks
// step by step while they are earlier. Single stalls of the connection do not count.
//
// Every change of the shown match that is not plain movement (a correction) is handed to the
// Session as an offset that fades out within a few frames, so nothing jumps on the screen.
import { Match } from '../core/match.js';
import { decodeState, cleanLog } from './protocol.js';
import { TICK_RATE } from '../core/constants.js';

const TICK_MS = 1000 / TICK_RATE;
const LOG = 900; // own keys remembered (steps)
const CLOCK_WIN = 2500; // ms of arrivals used for the clock
const AHEAD_MAX = 90; // without news the client predicts at most this many steps past the newest step it knows
const WANT_MARGIN = 3; // steps our messages should arrive before the authority's step (9 of 10 of them)
const SPEED_MAX = 0.08;
const STALL = -8; // a message this late was held up by the connection: no reason to change the lead

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pos = (p, o) => { o[0] = p.blobs[0].x; o[1] = p.blobs[0].y; o[2] = p.blobs[1].x; o[3] = p.blobs[1].y; o[4] = p.ball.x; o[5] = p.ball.y; return o; };

export class PredictClient {
  constructor({ rules, seed, side, buffer = WANT_MARGIN }) {
    this.side = side;
    this.m = new Match(rules, { seed }); // shown (predicted) match
    this.base = new Match(rules, { seed }); // confirmed match at step baseT
    this.baseT = 0;
    this.baseKeys = [0, 0]; // keys of both sides valid at baseT
    this.tmp = null;
    this.log = new Map(); // step -> own keys
    this.other = 0;
    this.seq = 0;
    this.unacked = []; // [seq, tick, keys] not yet confirmed by the authority
    this.lastKeys = 0;
    this.moved = false; // the base changed: simulate the shown match again
    this.hostT = 0; // newest step of the authority we heard of
    this.hostAt = 0;
    this.lastSnapAt = 0;
    this.rtt = 150;
    this.buffer = buffer;
    this.lead0 = null; // lead from the round trip, fixed when the first margins arrive
    this.leadAdj = 0;
    this.lastK = -1;
    this.adjK = 0; // margins of messages sent before this step do not count (the lead changed since)
    this.margins = [];
    this.samples = []; // [arrival, arrival - step * TICK_MS]
    this.clockOff = null;
    this.read = () => 0;
    this.dirty = false;
    this.corrections = 0;
    this.mismatches = 0;
    this.need = 0; // 1: asks the authority for a full snapshot (until one arrives)
    this.corr = null; // correction of the shown match during the last step, for the Session
    this.jumped = false;
    this.o1 = new Float64Array(6); this.o2 = new Float64Array(6);
  }

  // ---------- messages from the authority ----------

  // a full snapshot { T, st, in, ack } (server, or the host's answer to a request)
  receive(snap, now = performance.now()) {
    if (!snap || !Number.isInteger(snap.T) || snap.T <= this.baseT) return false;
    const d = decodeState(snap.st);
    if (!d || d.s.tick !== snap.T) return false;
    const inn = Array.isArray(snap.in) ? snap.in : [0, 0];
    this.rebase(d, snap.T, [(inn[0] | 0) & 7, (inn[1] | 0) & 7]);
    const ack = Array.isArray(snap.ack) ? snap.ack[this.side] : -1;
    if (Number.isInteger(ack)) this.ack(ack);
    this.heard(snap.T, now);
    return true;
  }

  // a message of the host in a Spielwerk room: { T, L, F, H, a, K, S }
  //   T  the host's step when it sent   L  key log after step F (see Authority.changesSince)
  //   H  fingerprint of the match at T  a  our newest key change it took
  //   K  [our step when we sent our last message, the host's step when it got it]
  //   S  a full snapshot at T (on request)
  receiveLog(msg, now = performance.now()) {
    const T = msg?.T;
    if (!Number.isInteger(T) || T < 0 || T <= this.hostT) return false;
    if (msg.S && Number.isInteger(msg.S.T) && msg.S.T === T) {
      const d = decodeState(msg.S.st);
      const inn = Array.isArray(msg.S.in) ? msg.S.in : [0, 0];
      if (d && d.s.tick === T) { this.rebase(d, T, [(inn[0] | 0) & 7, (inn[1] | 0) & 7]); this.need = 0; }
    }
    if (T > this.baseT) {
      const L = cleanLog(msg.L);
      if (!L || !Number.isInteger(msg.F) || msg.F > this.baseT) this.ask();
      else {
        this.advance(T, L);
        if (Number.isInteger(msg.H) && this.base.hash() !== msg.H) { this.mismatches++; this.ask(); }
      }
    }
    if (Number.isInteger(msg.a)) this.ack(msg.a);
    if (Array.isArray(msg.K) && msg.K.length === 2) this.margin(msg.K[0], msg.K[1]);
    this.heard(T, now);
    return true;
  }

  ask() { this.need = 1; }

  rebase(d, T, keys) {
    this.base.setState(d);
    this.baseT = T;
    this.baseKeys = keys;
    this.moved = true;
  }

  // the confirmed match from baseT to T with the authority's keys
  advance(T, L) {
    const b = this.base;
    let k0 = this.baseKeys[0], k1 = this.baseKeys[1], i = 0;
    while (i < L.length && L[i] <= this.baseT) i += 2;
    for (let t = this.baseT + 1; t <= T; t++) {
      while (i < L.length && L[i] === t) { k0 = L[i + 1] & 7; k1 = (L[i + 1] >> 3) & 7; i += 2; }
      b.step(k0, k1);
    }
    this.baseT = T;
    this.baseKeys = [k0, k1];
    this.moved = true;
  }

  ack(seq) { if (this.unacked.length && this.unacked[0][0] <= seq) this.unacked = this.unacked.filter((e) => e[0] > seq); }

  // Our message sent at our step k reached the authority after its step H: k - H steps early.
  margin(k, H) {
    if (!Number.isInteger(k) || !Number.isInteger(H) || k <= this.lastK) return;
    this.lastK = k;
    if (this.lead0 === null) this.lead0 = this.rtt / TICK_MS + this.buffer;
    if (k < this.adjK) return; // sent before the lead changed
    const m = k - H;
    if (m < STALL) return;
    const s = this.margins;
    s.push(m);
    if (s.length < 8) return;
    const low = [...s].sort((a, b) => a - b)[1]; // about the 10th percentile
    let d = 0;
    if (low < this.buffer) d = Math.min(4, this.buffer - low); // too late: more lead at once
    else if (low > this.buffer + 1 && s.length >= 10) d = -Math.min(1, (low - this.buffer - 1) * 0.5); // early: a little less
    else if (s.length >= 20) s.splice(0, 10);
    if (d) {
      this.leadAdj = clamp(this.leadAdj + d, -30, 40);
      // count only messages sent once the clock has taken over the change
      this.adjK = this.m.s.tick + Math.ceil(Math.abs(d) / SPEED_MAX) + 2;
      s.length = 0;
    }
  }

  heard(T, now) {
    if (T > this.hostT) { this.hostT = T; this.hostAt = now; }
    this.lastSnapAt = now;
    const s = this.samples;
    s.push([now, now - T * TICK_MS]);
    while (s.length > 2 && s[0][0] < now - CLOCK_WIN) s.shift();
    let best = Infinity;
    for (const x of s) if (x[1] < best) best = x[1];
    this.clockOff = this.clockOff === null ? best : this.clockOff + (best - this.clockOff) * 0.25;
  }

  // ---------- timing ----------

  // steps ahead of the authority's clock: from the round trip, then corrected by the margins
  lead() { return (this.lead0 ?? this.rtt / TICK_MS + this.buffer) + this.leadAdj; }

  // the step this client should be at now (without news it stops AHEAD_MAX steps past the last one)
  target(now = performance.now()) {
    if (this.clockOff === null) return this.m.s.tick;
    const lead = Math.max(1, this.lead());
    return Math.min((now - this.clockOff) / TICK_MS + lead, this.hostT + lead + AHEAD_MAX);
  }

  // speed of the clock for the Session: a little faster or slower until the client is on time
  speed(now = performance.now()) {
    if (!this.hostAt) return 1;
    const drift = this.target(now) - this.m.s.tick - 0.5;
    return 1 + clamp(drift * 0.03, -SPEED_MAX, SPEED_MAX);
  }

  // keys still waiting for confirmation, to send with every update
  outbox() { return this.unacked.slice(-24); }

  // ---------- steps ----------

  // driver for Session: called once per 1/75 s (Session adjusts that with `speed`). Usually one
  // step; two or none only when the client is far off, and a quiet catch-up after a long pause.
  step(now = performance.now()) {
    if (this.moved) this.repredict();
    if (!this.hostAt) return []; // nothing from the authority yet
    const drift = this.target(now) - this.m.s.tick;
    // while the client is not on time, its messages say nothing about the lead it wants
    if (Math.abs(drift) > 2) this.adjK = Math.max(this.adjK, this.m.s.tick + Math.ceil(Math.abs(drift) / SPEED_MAX));
    let n = drift > 8 ? 2 : drift < -8 ? 0 : 1;
    if (drift > 45) {
      // far behind (tab was hidden): catch up quietly
      for (let i = 0; i < drift - 2; i++) this.simStep();
      this.jumped = true;
      n = 1;
    }
    let out = [];
    for (let i = 0; i < n; i++) out = out.concat(this.simStep());
    return out;
  }

  simStep() {
    const t = this.m.s.tick + 1;
    const keys = this.read() & 7;
    if (keys !== this.lastKeys) {
      this.lastKeys = keys;
      this.unacked.push([++this.seq, t, keys]);
      if (this.unacked.length > 32) this.unacked.shift();
      this.dirty = true;
    }
    this.log.set(t, keys);
    if (this.log.size > LOG) this.log.delete(t - LOG);
    return this.side === 0 ? this.m.step(keys, this.other) : this.m.step(this.other, keys);
  }

  // the shown match again from the confirmed one, up to the step it had reached
  repredict() {
    this.moved = false;
    const m = this.m, P = m.s.tick, B = this.baseT;
    this.other = this.baseKeys[1 - this.side];
    this.tmp = this.base.getState(this.tmp);
    if (P < B) {
      // the client was behind: the confirmed state is the newest one
      m.setState(this.tmp);
      this.jumped = true;
      return;
    }
    const before = pos(m.p, this.o1);
    m.setState(this.tmp);
    let keys = this.log.get(B) ?? this.baseKeys[this.side];
    for (let t = B + 1; t <= P; t++) {
      keys = this.log.get(t) ?? keys;
      if (this.side === 0) m.step(keys, this.other); else m.step(this.other, keys);
    }
    const after = pos(m.p, this.o2);
    let moved = false;
    const c = this.corr || (this.corr = [0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 6; i++) { const d = before[i] - after[i]; if (d) { c[i] += d; moved = true; } }
    if (moved) this.corrections++;
  }

  // the correction since the last call (old minus new position of left figure, right figure and
  // ball), or { jump: true } when the shown match jumped and should not be smoothed
  takeCorrection() {
    if (this.jumped) { this.jumped = false; this.corr = null; return { jump: true }; }
    const c = this.corr;
    this.corr = null;
    return c ? { d: c } : null;
  }

  // how long since the last message (for "connection interrupted")
  silence(now = performance.now()) { return this.lastSnapAt ? now - this.lastSnapAt : 0; }
}
