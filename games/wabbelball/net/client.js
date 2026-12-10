// A player whose match runs somewhere else (at the host or on the server). It does not wait for
// the authority: it simulates on with its own keys at once (prediction) and assumes the other side
// keeps its last known keys. When a snapshot arrives, it takes the authority's state at that step
// and simulates the steps since then again with its own recorded keys (reconciliation). The client
// runs half a round trip plus a small buffer ahead of the authority, so its keys arrive in time.
import { Match } from '../core/match.js';
import { decodeState } from './protocol.js';
import { TICK_RATE } from '../core/constants.js';

const STALE_MS = 400; // without news the estimate of the authority's step stops growing
const LOG = 900;

export class PredictClient {
  constructor({ rules, seed, side, buffer = 3 }) {
    this.side = side;
    this.m = new Match(rules, { seed });
    this.log = new Map(); // step -> own keys
    this.other = 0;
    this.seq = 0;
    this.unacked = []; // [seq, tick, keys] not yet confirmed by the authority
    this.lastKeys = 0;
    this.pending = null; // newest snapshot, applied at the next step
    this.appliedT = -1;
    this.hostT = 0;
    this.hostAt = 0;
    this.rtt = 150;
    this.buffer = buffer;
    this.read = () => 0;
    this.dirty = false;
    this.corrections = 0;
    this.lastSnapAt = 0;
  }

  // a snapshot { T, st, in, ack } from the authority (already parsed JSON)
  receive(snap, now = performance.now()) {
    if (!snap || !Number.isInteger(snap.T) || snap.T <= this.appliedT || (this.pending && snap.T <= this.pending.T)) return false;
    const d = decodeState(snap.st);
    if (!d || d.s.tick !== snap.T) return false;
    const inn = Array.isArray(snap.in) ? snap.in : [0, 0];
    this.pending = { T: snap.T, d, other: (inn[1 - this.side] | 0) & 7 };
    const ack = Array.isArray(snap.ack) ? snap.ack[this.side] : -1;
    if (Number.isInteger(ack)) this.unacked = this.unacked.filter((e) => e[0] > ack);
    if (snap.T > this.hostT) { this.hostT = snap.T; this.hostAt = now; }
    this.lastSnapAt = now;
    return true;
  }

  // The step this client should be at now: the authority's step (newest snapshot, plus the time
  // since it arrived, plus half a round trip that it travelled) and another half round trip ahead,
  // so that keys sent now arrive just before the authority needs them; plus a small buffer.
  target(now = performance.now()) {
    const since = Math.min(now - this.hostAt, STALE_MS);
    return Math.round(this.hostT + (since / 1000) * TICK_RATE + (this.rtt / 1000) * TICK_RATE + this.buffer);
  }

  // keys still waiting for confirmation, to send with every update
  outbox() { return this.unacked.slice(-24); }

  // driver for Session: called once per 1/75 s; may take 0, 1 or 2 steps to stay on time
  step(now = performance.now()) {
    this.reconcile();
    if (!this.hostAt) return []; // nothing from the authority yet
    const drift = this.target(now) - this.m.s.tick;
    let n = drift > 2 ? 2 : drift < -2 ? 0 : 1;
    if (drift > 45) {
      // far behind (tab was hidden): catch up quietly
      for (let i = 0; i < drift - 2; i++) this.simStep();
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

  // take the authority's state and simulate again up to where this client was
  reconcile() {
    const sn = this.pending;
    if (!sn) return;
    this.pending = null;
    this.appliedT = sn.T;
    this.other = sn.other;
    const P = this.m.s.tick;
    const before = P >= sn.T ? null : 0;
    this.m.setState(sn.d);
    if (before === 0) return; // the client was behind: the snapshot is the newest state
    let keys = this.log.get(sn.T) ?? this.lastKeys;
    for (let t = sn.T + 1; t <= P; t++) {
      keys = this.log.get(t) ?? keys;
      if (this.side === 0) this.m.step(keys, this.other); else this.m.step(this.other, keys);
    }
    this.corrections++;
  }

  // how long since the last snapshot (for "connection interrupted")
  silence(now = performance.now()) { return this.lastSnapAt ? now - this.lastSnapAt : 0; }
}
