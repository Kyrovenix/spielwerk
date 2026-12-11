// The authority of an online match: it alone decides what happens. It runs the match step by step,
// takes the keys of both sides (each tagged with the step it is meant for), records the replay and
// tells the others what it did. Runs in the browser of the host (Spielwerk room) or on the Node
// server.
//
// Keys that arrive late are not thrown together: they are played from the next step on with the
// gaps they had when they were pressed (a short jump stays a jump, a run keeps its length). The
// extra delay this needs shrinks again in the pauses between key presses and is never more than
// LATE_MAX steps; whatever is later than that is played as soon as possible, one step each.
//
// Besides full snapshots (server) the authority keeps a log of the keys it used (`changes`). The
// match is deterministic, so a player who knows the start and these keys computes exactly the same
// match; in a Spielwerk room the host therefore sends only the log (a few bytes) and, now and then
// or on request, a snapshot.
import { Match } from '../core/match.js';
import { Recorder } from '../core/replay.js';
import { MatchStats } from '../core/stats.js';
import { encodeState } from './protocol.js';
import { TICK_RATE } from '../core/constants.js';

const AHEAD = TICK_RATE * 2; // keys for more than 2 s in the future are pulled closer
const LATE_MAX = 8; // at most this many steps of extra delay to keep the gaps between late keys
const LOG_MAX = 4000; // entries of the key log kept for players who have not confirmed them yet

export class Authority {
  constructor({ rules, seed, meta = null }) {
    this.m = new Match(rules, { seed });
    this.cur = [0, 0];
    this.queue = [[], []]; // per side: [tick, keys] in order of arrival
    this.seq = [-1, -1];
    this.stats = new MatchStats();
    this.rec = new Recorder(meta || {});
    this.late = [0, 0]; // how many key changes came too late (for the connection display)
    this.shift = [0, 0]; // extra delay (steps) given to the keys of a side that came late
    this.prev = [null, null]; // [tick, keys, step it was used at] of the last key change per side
    this.log = []; // flat [tick, keys of both sides (left | right << 3), ...], every change of the used keys
    this.logFrom = 0; // the log is complete for all steps after this one
    this.used = -1; // keys (both sides) used at the last step
    this.changed = [0, 0]; // how often the used keys of each side changed
  }

  // key changes of one side: [[seq, tick, keys], ...] (already checked with cleanInputs)
  input(side, list) {
    const now = this.m.s.tick;
    for (const [seq, tick, keys] of list) {
      if (seq <= this.seq[side]) continue;
      this.seq[side] = seq;
      const prev = this.prev[side];
      let shift = this.shift[side];
      if (prev && shift > 0) {
        // the extra delay shrinks in pauses (no key held), slowly while running, never during a
        // jump (how long the jump key is held decides how high the figure jumps)
        const gap = Math.max(0, tick - prev[0]);
        shift = Math.max(0, shift - (prev[1] === 0 ? gap - 1 : prev[1] & 4 ? 0 : Math.floor(gap / 8)));
      }
      let at = tick + shift;
      if (at <= now) at = now + 1; // late: from the next step on
      if (prev && at <= prev[2]) at = prev[2] + 1; // keep the order, every change gets its step
      if (at > tick) this.late[side]++;
      this.shift[side] = Math.min(LATE_MAX, at - tick);
      this.prev[side] = [tick, keys, at];
      this.queue[side].push([Math.min(at, now + AHEAD), keys]);
    }
  }

  // keys of a player at the authority itself (the host), valid at once
  local(side, keys) { this.queue[side].length = 0; this.cur[side] = keys & 7; }

  step() {
    const m = this.m, t = m.s.tick + 1;
    for (let side = 0; side < 2; side++) {
      const q = this.queue[side];
      while (q.length && q[0][0] <= t) this.cur[side] = q.shift()[1];
    }
    const used = (this.cur[0] & 7) | ((this.cur[1] & 7) << 3);
    if (used !== this.used) {
      if ((used & 7) !== (this.used & 7)) this.changed[0]++;
      if ((used >> 3) !== (this.used >> 3)) this.changed[1]++;
      this.used = used;
      this.log.push(t, used);
      if (this.log.length > LOG_MAX * 2) { this.logFrom = this.log[LOG_MAX] - 1; this.log.splice(0, LOG_MAX); }
    }
    this.rec.input(t, this.cur[0], this.cur[1]);
    const ev = m.step(this.cur[0], this.cur[1]);
    this.stats.feed(ev, m);
    this.rec.events(ev, m);
    return ev;
  }

  // The key changes after step `after` as a flat list [tick, keys, ...], or null when the log does
  // not reach back that far any more (then only a snapshot helps).
  changesSince(after) {
    if (after < this.logFrom) return null;
    const L = this.log;
    let i = L.length;
    while (i >= 2 && L[i - 2] > after) i -= 2;
    return L.slice(i);
  }

  // forget the log up to step `upTo` (confirmed by everybody who needs it)
  trimLog(upTo) {
    const L = this.log;
    let i = 0;
    // keep the last change at or before upTo: it holds the keys valid from there on
    while (i + 2 < L.length && L[i + 2] <= upTo) i += 2;
    if (i > 0) { this.logFrom = Math.max(this.logFrom, L[i] - 1); L.splice(0, i); }
  }

  snapshot() {
    return { T: this.m.s.tick, st: encodeState(this.m), in: [this.cur[0], this.cur[1]], ack: [this.seq[0], this.seq[1]] };
  }

  get over() { return this.m.over; }
  summary() { return this.stats.summary(this.m); }
  replay(extra) { return this.rec.finish(this.m, extra); }
}
