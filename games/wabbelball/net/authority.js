// The authority of an online match: it alone decides what happens. It runs the match step by step,
// takes the keys of both sides (each tagged with the step it is meant for; keys that arrive late
// are used at once), records the replay and sends snapshots. Runs in the browser of the host
// (Spielwerk room) or on the Node server.
import { Match } from '../core/match.js';
import { Recorder } from '../core/replay.js';
import { MatchStats } from '../core/stats.js';
import { encodeState } from './protocol.js';
import { TICK_RATE } from '../core/constants.js';

const AHEAD = TICK_RATE * 2; // keys for more than 2 s in the future are pulled closer

export class Authority {
  constructor({ rules, seed, meta = null }) {
    this.m = new Match(rules, { seed });
    this.cur = [0, 0];
    this.queue = [[], []]; // per side: [tick, keys] in order of arrival
    this.seq = [-1, -1];
    this.stats = new MatchStats();
    this.rec = new Recorder(meta || {});
    this.late = [0, 0]; // how many key changes came too late (for the connection display)
  }

  // key changes of one side: [[seq, tick, keys], ...] (already checked with cleanInputs)
  input(side, list) {
    const now = this.m.s.tick;
    for (const [seq, tick, keys] of list) {
      if (seq <= this.seq[side]) continue;
      this.seq[side] = seq;
      if (tick <= now) this.late[side]++;
      this.queue[side].push([Math.min(tick, now + AHEAD), keys]);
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
    this.rec.input(t, this.cur[0], this.cur[1]);
    const ev = m.step(this.cur[0], this.cur[1]);
    this.stats.feed(ev, m);
    this.rec.events(ev, m);
    return ev;
  }

  snapshot() {
    return { T: this.m.s.tick, st: encodeState(this.m), in: [this.cur[0], this.cur[1]], ack: [this.seq[0], this.seq[1]] };
  }

  get over() { return this.m.over; }
  summary() { return this.stats.summary(this.m); }
  replay(extra) { return this.rec.finish(this.m, extra); }
}
