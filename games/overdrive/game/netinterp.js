// Remote cars in online races: where to show them, smoothly.
//
// Before: every new state replaced the target, the car drove on along its heading until the next
// one came and was pulled towards it (time constant 83 ms). Updates arrive about 20 times per second
// but not evenly (the network bunches them): two arrive together, then a gap of 120 ms. The car then
// stopped, jumped or swung at every gap, much more in curves.
//
// Now: every state carries the time the sender took it (`ts`, its own clock in ms). The receiver keeps
// the last states and shows the car a little in the past (`delay`, about one send interval plus the
// usual lateness of the network, 60 to 220 ms), where two states around the shown moment are known.
// Between them the car moves on a curve that matches both positions and both speeds (cubic Hermite),
// so it never stops or jumps between updates. If the next state is late, the car drives on along
// its heading for at most a quarter of a second, and the next state is blended in.
// The sender's clock is matched to ours from the fastest messages of the last seconds; states from
// pages without `ts` (older version) use their arrival time.
const TAU = Math.PI * 2;
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const EXTRA_MS = 250; // drive on along the heading at most this long when no state comes
const KEEP_MS = 1500;

export class RemoteTrack {
  constructor() {
    this.buf = []; // { t (the sender's clock, ms), x, y, z, yaw, v, n, wreck }
    this.offs = []; // [arrival, arrival - ts]
    this.off = null;
    this.gaps = []; // time between states at the sender (ms)
    this.late = []; // how much later than the fastest a state arrived (ms)
    this.delay = 100;
    this.lastTs = -1;
    this.out = { x: 0, y: 0, z: 0, yaw: 0, v: 0, n: 0, wreck: false, fresh: false };
  }

  // a new state (decoded, see net.js decodeState); ts: the sender's time in ms or undefined
  push(s, ts, at) {
    if (!s) return;
    if (!Number.isFinite(ts)) ts = at;
    if (ts <= this.lastTs) return; // old or repeated
    if (this.lastTs >= 0) { this.gaps.push(ts - this.lastTs); if (this.gaps.length > 24) this.gaps.shift(); }
    this.lastTs = ts;
    // the sender's clock in ours: from the fastest arrivals of the last 3 s
    const o = this.offs;
    o.push([at, at - ts]);
    while (o.length > 2 && o[0][0] < at - 3000) o.shift();
    let best = Infinity;
    for (const x of o) if (x[1] < best) best = x[1];
    this.off = this.off === null || Math.abs(best - this.off) > 400 ? best : this.off + (best - this.off) * 0.05;
    this.late.push(Math.max(0, at - (ts + this.off))); if (this.late.length > 24) this.late.shift();
    // stored with the sender's time: all states stay on one time line, whatever the offset does
    this.buf.push({ t: ts, x: s.x, y: s.y, z: s.z, yaw: s.yaw, v: s.v, n: s.n, wreck: !!s.wreck });
    // keep the buffer short
    while (this.buf.length > 2 && this.buf[0].t < ts - KEEP_MS) this.buf.shift();
    // delay: a typical gap between states plus the usual lateness (90 % of the states arrive in time)
    const q = (a, p) => { const s2 = [...a].sort((x, y) => x - y); return s2.length ? s2[Math.min(s2.length - 1, Math.floor(p * s2.length))] : 0; };
    const want = clamp(q(this.gaps, 0.5) + q(this.late, 0.9) + 15, 60, 220);
    this.delay += (want - this.delay) * 0.1;
  }

  get ready() { return this.buf.length > 0; }

  // where to show the car at our time `now` (ms)
  sample(now) {
    const b = this.buf, out = this.out;
    out.fresh = false;
    if (!b.length) return null;
    // the shown moment on the sender's clock
    const rt = now - this.off - this.delay;
    let i = b.length - 1;
    while (i > 0 && b[i - 1].t > rt) i--;
    const B = b[i], A = i > 0 ? b[i - 1] : null;
    if (A && rt >= A.t && rt <= B.t) {
      const h = Math.max(1, B.t - A.t) / 1000, u = (rt - A.t) / 1000 / h;
      const u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      const vax = Math.sin(A.yaw) * A.v, vaz = Math.cos(A.yaw) * A.v, vbx = Math.sin(B.yaw) * B.v, vbz = Math.cos(B.yaw) * B.v;
      const dist = Math.hypot(B.x - A.x, B.z - A.z);
      // a reset or a crash moved the car further than it can drive: no curve, straight on
      if (dist > (Math.max(A.v, B.v) + 25) * h * 1.6 + 2 || A.wreck !== B.wreck) {
        out.x = A.x + (B.x - A.x) * u; out.z = A.z + (B.z - A.z) * u;
      } else {
        out.x = h00 * A.x + h10 * h * vax + h01 * B.x + h11 * h * vbx;
        out.z = h00 * A.z + h10 * h * vaz + h01 * B.z + h11 * h * vbz;
      }
      out.y = A.y + (B.y - A.y) * u;
      out.yaw = A.yaw + wrap(B.yaw - A.yaw) * u;
      out.v = A.v + (B.v - A.v) * u;
      out.n = B.n; out.wreck = B.wreck;
      out.fresh = true;
      return out;
    }
    // past the newest state: drive on along the heading for a moment, then stay
    const L = b[b.length - 1];
    if (rt >= L.t) {
      const dt = Math.min(rt - L.t, EXTRA_MS) / 1000;
      out.x = L.x + Math.sin(L.yaw) * L.v * dt; out.z = L.z + Math.cos(L.yaw) * L.v * dt;
      out.y = L.y; out.yaw = L.yaw; out.v = L.v; out.n = L.n; out.wreck = L.wreck;
      return out;
    }
    // before the oldest state (just started): the oldest one
    Object.assign(out, { x: B.x, y: B.y, z: B.z, yaw: B.yaw, v: B.v, n: B.n, wreck: B.wreck });
    return out;
  }

  // time since the newest state arrived at the sender's clock in ours (ms), for "connection lost"
  age(now) { return this.buf.length ? now - this.off - this.buf[this.buf.length - 1].t : Infinity; }
}
