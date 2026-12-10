// Track geometry: a centerline built from a small turtle language, sampled every STEP metres,
// with a banked frame per sample, ramps, dividers (alternative routes), obstacles and
// queries for physics (projection, surface height, walls). Pure math, no three.js.
//
// Language (tokens separated by spaces):
//   S200        straight 200 m          S200^12   straight, climbing 12 m
//   R90:150     right turn of 90° with radius 150 m (L for left), ^dy works here too
//   W14         half-width from here on (blends over a few dozen metres)
//   flags after a segment with '+': ramp, rampL, rampR, big, rollL, rollR, bump, split,
//   tunnel, bridge, crates, cones, pillars, blocks, fenceL, fenceR, jumpL, jumpR, gallery
import { clamp, lerp, smooth, wrapAngle, approach, mulberry, hashStr } from '../util.js';

export const STEP = 2;
const BANK_K = 90; // bank (rad) per curvature (1/m)
const BANK_MAX = 0.15;

export function parseDsl(str) {
  const segs = [];
  for (const tok of str.trim().split(/\s+/)) {
    if (!tok) continue;
    const [head, ...flags] = tok.split('+');
    let m;
    if ((m = /^W([\d.]+)$/.exec(head))) { segs.push({ k: 'W', w: +m[1], flags }); continue; }
    if ((m = /^S([\d.]+)(?:\^(-?[\d.]+))?$/.exec(head))) { segs.push({ k: 'S', len: +m[1], dy: m[2] ? +m[2] : 0, flags }); continue; }
    if ((m = /^([LR])([\d.]+):([\d.]+)(?:\^(-?[\d.]+))?$/.exec(head))) { segs.push({ k: m[1], deg: +m[2], r: +m[3], dy: m[4] ? +m[4] : 0, flags }); continue; }
    throw new Error('Strecke: unbekanntes Stück ' + tok);
  }
  return segs;
}

// moving average over a ring or a clamped line
function smoothArr(a, n, rad, closed, passes = 1) {
  let src = a;
  for (let p = 0; p < passes; p++) {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let k = -rad; k <= rad; k++) {
        let j = i + k;
        if (closed) j = ((j % n) + n) % n;
        else if (j < 0 || j >= n) continue;
        const w = rad + 1 - Math.abs(k);
        s += src[j] * w; c += w;
      }
      out[i] = s / c;
    }
    src = out;
  }
  return src;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.closed = def.type === 'circuit';
    this.build();
  }

  build() {
    const def = this.def;
    const segs = parseDsl(def.dsl);
    const fine = 0.5;
    let x = 0, z = 0, y = 0, th = 0, hw = def.w || 12, wT = hw;
    const raw = [[0, 0, 0, 0, hw, 0]];
    const marks = [];
    let s = 0;
    for (const seg of segs) {
      if (seg.k === 'W') { wT = seg.w; continue; }
      const len = seg.k === 'S' ? seg.len : seg.r * seg.deg * Math.PI / 180;
      const dth = seg.k === 'S' ? 0 : ((seg.k === 'L' ? 1 : -1) * seg.deg * Math.PI / 180) / len;
      const n = Math.max(1, Math.round(len / fine));
      const ds = len / n, y0 = y, s0 = s;
      for (let k = 1; k <= n; k++) {
        const thm = th + dth * ds * 0.5;
        x += Math.sin(thm) * ds; z += Math.cos(thm) * ds; th += dth * ds; s += ds;
        y = y0 + seg.dy * smooth(k / n);
        hw = approach(hw, wT, ds * 0.12);
        raw.push([x, y, z, th, hw, s]);
      }
      marks.push({ s0, s1: s, seg });
    }
    const Lraw = s;
    // circuits: spread the closing error over the whole loop (heading first, then position)
    if (this.closed) {
      const turns = Math.round(th / (Math.PI * 2));
      const dTh = th - turns * Math.PI * 2;
      let cx = 0, cz = 0;
      for (let i = 1; i < raw.length; i++) {
        const p = raw[i], q = raw[i - 1];
        const ds = p[5] - q[5];
        const thc = (p[3] + q[3]) * 0.5 - dTh * ((p[5] + q[5]) * 0.5) / Lraw;
        cx += Math.sin(thc) * ds; cz += Math.cos(thc) * ds;
        p[0] = cx; p[2] = cz; p[3] -= dTh * p[5] / Lraw;
      }
      const ex = raw[raw.length - 1][0], ez = raw[raw.length - 1][2], ey = raw[raw.length - 1][1];
      for (const p of raw) { const f = p[5] / Lraw; p[0] -= ex * f; p[2] -= ez * f; p[1] -= ey * f; }
      this.closeError = Math.hypot(ex, ez);
      raw.pop(); // last equals first
    }
    // resample by arc length
    const tot = [0];
    for (let i = 1; i < raw.length; i++) tot.push(tot[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][2] - raw[i - 1][2]));
    let Lgeo = tot[tot.length - 1];
    if (this.closed) Lgeo += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][2] - raw[raw.length - 1][2]);
    const n = Math.max(8, Math.round(Lgeo / STEP));
    const step = Lgeo / n;
    const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), W = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const target = i * step;
      while (j < tot.length - 2 && tot[j + 1] < target) j++;
      const a = raw[j], b = raw[Math.min(j + 1, raw.length - 1)];
      const seg = (tot[j + 1] ?? Lgeo) - tot[j];
      const f = seg > 1e-6 ? clamp((target - tot[j]) / seg, 0, 1) : 0;
      X[i] = lerp(a[0], b[0], f); Y[i] = lerp(a[1], b[1], f); Z[i] = lerp(a[2], b[2], f); W[i] = lerp(a[4], b[4], f);
    }
    const closed = this.closed;
    const Xs = smoothArr(X, n, 5, closed, 2), Zs = smoothArr(Z, n, 5, closed, 2);
    const Ys = smoothArr(Y, n, 8, closed, 2), Ws = smoothArr(W, n, 6, closed, 1);
    this.n = n;
    this.len = n * STEP; // index based length (step is close to STEP)
    this.scale = this.len / Lraw;
    const F = (k) => new Float32Array(n);
    this.px = F(); this.py = F(); this.pz = F();
    this.tx = F(); this.ty = F(); this.tz = F();
    this.rx = F(); this.ry = F(); this.rz = F();
    this.ux = F(); this.uy = F(); this.uz = F();
    this.hw = F(); this.curv = F(); this.bank = F(); this.head = F();
    for (let i = 0; i < n; i++) { this.px[i] = Xs[i]; this.py[i] = Ys[i]; this.pz[i] = Zs[i]; this.hw[i] = Ws[i]; }
    const idx = (i) => (closed ? ((i % n) + n) % n : clamp(i, 0, n - 1));
    for (let i = 0; i < n; i++) {
      const a = idx(i - 1), b = idx(i + 1);
      let dx = this.px[b] - this.px[a], dy = this.py[b] - this.py[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dy, dz) || 1;
      this.tx[i] = dx / l; this.ty[i] = dy / l; this.tz[i] = dz / l;
      this.head[i] = Math.atan2(dx, dz);
    }
    const curv = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = idx(i - 2), b = idx(i + 2);
      const span = (closed ? 4 : (b - a)) * STEP || 1;
      curv[i] = wrapAngle(this.head[b] - this.head[a]) / span;
    }
    const cs = smoothArr(curv, n, 6, closed, 2);
    const bank = new Float64Array(n);
    const bs = def.bank ?? 1;
    for (let i = 0; i < n; i++) { this.curv[i] = cs[i]; bank[i] = clamp(cs[i] * BANK_K, -BANK_MAX, BANK_MAX) * bs; }
    const bks = smoothArr(bank, n, 10, closed, 2);
    for (let i = 0; i < n; i++) {
      const b = bks[i]; this.bank[i] = b;
      const tx = this.tx[i], ty = this.ty[i], tz = this.tz[i];
      let r0x = -tz, r0z = tx; const rl = Math.hypot(r0x, r0z) || 1; r0x /= rl; r0z /= rl;
      // U0 = R0 x T
      const u0x = 0 * tz - r0z * ty, u0y = r0z * tx - r0x * tz, u0z = r0x * ty - 0 * tx;
      const cb = Math.cos(b), sb = Math.sin(b);
      this.rx[i] = r0x * cb + u0x * sb; this.ry[i] = u0y * sb; this.rz[i] = r0z * cb + u0z * sb;
      this.ux[i] = u0x * cb - r0x * sb; this.uy[i] = u0y * cb; this.uz[i] = u0z * cb - r0z * sb;
    }
    // bounds
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minZ = Math.min(minZ, this.pz[i]); maxZ = Math.max(maxZ, this.pz[i]);
      minY = Math.min(minY, this.py[i]); maxY = Math.max(maxY, this.py[i]);
    }
    this.bounds = { minX, maxX, minZ, maxZ, minY, maxY };
    this.buildHash();
    this.buildFeatures(marks);
    this.startS = this.closed ? 0 : 60;
    this.finishS = this.closed ? 0 : this.len - 60;
  }

  // ---------- global spatial hash (world building, respawn) ----------
  buildHash() {
    this.cell = 40;
    this.hash = new Map();
    for (let i = 0; i < this.n; i++) {
      const k = this.key(Math.floor(this.px[i] / this.cell), Math.floor(this.pz[i] / this.cell));
      let a = this.hash.get(k); if (!a) this.hash.set(k, (a = [])); a.push(i);
    }
  }
  key(cx, cz) { return cx * 73856093 ^ cz * 19349663; }
  // nearest centerline sample anywhere (slow-ish; for building and teleports)
  nearestAny(x, z, maxR = 400) {
    const c = this.cell; const cx = Math.floor(x / c), cz = Math.floor(z / c);
    let best = -1, bd = Infinity;
    for (let r = 0; r * c <= maxR + c; r++) {
      for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
        if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
        const a = this.hash.get(this.key(ix, iz)); if (!a) continue;
        for (const i of a) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && (r - 1) * c > Math.sqrt(bd)) break;
    }
    return { i: best, dist: Math.sqrt(bd) };
  }
  // every sample within r metres (for terrain carving)
  samplesNear(x, z, r, out = []) {
    out.length = 0;
    const c = this.cell, r2 = r * r;
    for (let ix = Math.floor((x - r) / c); ix <= Math.floor((x + r) / c); ix++) for (let iz = Math.floor((z - r) / c); iz <= Math.floor((z + r) / c); iz++) {
      const a = this.hash.get(this.key(ix, iz)); if (!a) continue;
      for (const i of a) if ((this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2 < r2) out.push(i);
    }
    return out;
  }

  // ---------- features ----------
  buildFeatures(marks) {
    const rnd = mulberry(hashStr(this.id));
    this.ramps = []; this.dividers = []; this.obstacles = []; this.tunnels = []; this.bridges = []; this.galleries = [];
    const k = this.scale;
    let side = rnd() < 0.5 ? -1 : 1;
    for (const m of marks) {
      const s0 = m.s0 * k, s1 = m.s1 * k, len = s1 - s0, fl = m.seg.flags || [];
      const hwAt = (s) => this.hw[this.idx(s)];
      const has = (f) => fl.includes(f);
      if (has('split') || has('splitW')) {
        const a = s0 + 30, b = s1 - 30;
        if (b - a > 40) this.dividers.push({ s0: a, s1: b, dc: 0, hw: has('splitW') ? 4.5 : 1.7, kind: has('splitW') ? 'block' : 'wall' });
      }
      for (const f of fl) {
        if (f === 'ramp' || f === 'rampL' || f === 'rampR' || f === 'rampC') {
          const hwv = hwAt(s1 - 20);
          const sd = f === 'rampL' ? -1 : f === 'rampR' ? 1 : f === 'rampC' ? 0 : (side = -side);
          const end = s1 - (has('split') ? 45 : 14);
          const w = sd === 0 ? 7 : Math.min(7.5, hwv * 0.55);
          const dc = sd * (hwv - w / 2 - 0.6) * (has('split') ? 0.82 : 1);
          this.ramps.push({ kind: 'kicker', s0: end - 28, s1: end, d0: dc - w / 2, d1: dc + w / 2, H: 3.2, twist: 0 });
        } else if (f === 'big') {
          const hwv = hwAt(s1 - 20), end = s1 - 14;
          this.ramps.push({ kind: 'big', s0: end - 44, s1: end, d0: -hwv + 0.8, d1: hwv - 0.8, H: 5.2, twist: 0 });
        } else if (f === 'rollL' || f === 'rollR') {
          const hwv = hwAt(s1 - 20), sd = f === 'rollL' ? -1 : 1, end = s1 - (has('split') ? 45 : 16);
          const w = Math.min(7, hwv * 0.55), dc = sd * (hwv - w / 2 - 0.6) * (has('split') ? 0.82 : 1);
          // rollR: the left edge rises higher -> the car rolls to the right
          this.ramps.push({ kind: 'roll', s0: end - 32, s1: end, d0: dc - w / 2, d1: dc + w / 2, H: 3.8, twist: f === 'rollR' ? 1 : -1 });
        } else if (f === 'jumpL' || f === 'jumpR') {
          const hwv = hwAt(s1 - 20), sd = f === 'jumpL' ? -1 : 1, end = s1 - 16;
          const w = Math.min(8, hwv * 0.6), dc = sd * (hwv - w / 2 - 0.6);
          this.ramps.push({ kind: 'big', s0: end - 40, s1: end, d0: dc - w / 2, d1: dc + w / 2, H: 4.8, twist: 0 });
        } else if (f === 'bump') {
          const mid = (s0 + s1) / 2, hwv = hwAt(mid);
          this.ramps.push({ kind: 'bump', s0: mid - 40, s1: mid + 40, d0: -hwv - 2, d1: hwv + 2, H: 2.8, twist: 0 });
        } else if (f === 'tunnel') this.tunnels.push({ s0: s0 + 6, s1: s1 - 6 });
        else if (f === 'gallery') this.galleries.push({ s0: s0 + 6, s1: s1 - 6 });
        else if (f === 'bridge') this.bridges.push({ s0: s0 - 10, s1: s1 + 10 });
        else if (f === 'crates' || f === 'cones' || f === 'fenceL' || f === 'fenceR') {
          if (f === 'fenceL' || f === 'fenceR') {
            const sd = f === 'fenceL' ? -1 : 1, at = s0 + 40, hwv = hwAt(at);
            for (let d = 2.4; d < hwv - 0.4; d += 2.2) this.obstacles.push({ s: at, d: sd * d, r: 1.1, kind: 'fence', solid: false });
          } else {
            const count = Math.floor(len / 45);
            for (let c = 0; c < count; c++) {
              const at = s0 + 25 + (len - 50) * rnd(), hwv = hwAt(at);
              const d = (rnd() * 2 - 1) * (hwv - 2);
              const cluster = f === 'crates' ? 3 : 4;
              for (let q = 0; q < cluster; q++) this.obstacles.push({ s: at + (rnd() - 0.5) * 6, d: clamp(d + (rnd() - 0.5) * 4, -hwv + 1, hwv - 1), r: f === 'crates' ? 0.9 : 0.45, kind: f === 'crates' ? 'crate' : 'cone', solid: false });
            }
          }
        } else if (f === 'pillars' || f === 'blocks') {
          const count = Math.max(2, Math.floor(len / 70));
          for (let c = 0; c < count; c++) {
            const at = s0 + 30 + (len - 60) * (c + 0.5) / count, hwv = hwAt(at);
            const d = (c % 2 ? 1 : -1) * hwv * (0.25 + rnd() * 0.3);
            this.obstacles.push({ s: at, d, r: f === 'pillars' ? 1.3 : 1.6, kind: f === 'pillars' ? 'pillar' : 'block', solid: true });
          }
        }
      }
    }
    // the start of every divider gets a crash cushion that counts as a solid obstacle
    for (const dv of this.dividers) this.obstacles.push({ s: dv.s0, d: dv.dc, r: dv.hw + 0.3, kind: 'cushion', solid: true, divider: dv });
    this.obstacles.forEach((o, i) => { o.id = i; o.alive = true; o.respawnT = 0; });
    // buckets for fast lookup
    this.bucket = 20;
    this.nb = Math.ceil(this.len / this.bucket) + 1;
    const mk = () => Array.from({ length: this.nb }, () => []);
    this.rampB = mk(); this.divB = mk(); this.obsB = mk();
    const put = (arr, a, b, v) => { for (let q = Math.floor(a / this.bucket); q <= Math.floor(b / this.bucket); q++) arr[((q % this.nb) + this.nb) % this.nb].push(v); };
    for (const r of this.ramps) put(this.rampB, r.s0, r.s1 + 2, r);
    for (const d of this.dividers) put(this.divB, d.s0, d.s1, d);
    for (const o of this.obstacles) put(this.obsB, o.s - o.r - 3, o.s + o.r + 3, o);
  }

  // ---------- indices and frames ----------
  wrapS(s) { if (!this.closed) return clamp(s, 0, this.len - 0.001); s %= this.len; return s < 0 ? s + this.len : s; }
  idx(s) { return Math.min(this.n - 1, Math.max(0, Math.floor(this.wrapS(s) / STEP))); }
  // signed distance from a to b along the track (wraps on circuits)
  delta(a, b) { let d = b - a; if (this.closed) { if (d > this.len / 2) d -= this.len; else if (d < -this.len / 2) d += this.len; } return d; }

  // interpolated frame at s; out gets px..uz, hw, bank, curv
  frame(s, o = {}) {
    s = this.wrapS(s);
    const f = s / STEP; let i = Math.floor(f); const t = f - i;
    let j = i + 1;
    if (this.closed) { i %= this.n; j %= this.n; } else { i = Math.min(i, this.n - 1); j = Math.min(j, this.n - 1); }
    const L = (a) => a[i] + (a[j] - a[i]) * t;
    o.px = L(this.px); o.py = L(this.py); o.pz = L(this.pz);
    o.tx = L(this.tx); o.ty = L(this.ty); o.tz = L(this.tz);
    o.rx = L(this.rx); o.ry = L(this.ry); o.rz = L(this.rz);
    o.ux = L(this.ux); o.uy = L(this.uy); o.uz = L(this.uz);
    o.hw = L(this.hw); o.bank = L(this.bank); o.curv = L(this.curv);
    return o;
  }

  // world position of (s, d, h above the road plane)
  toWorld(s, d, h = 0, o = {}) {
    const f = this.frame(s, _f);
    o.x = f.px + f.rx * d + f.ux * h; o.y = f.py + f.ry * d + f.uy * h; o.z = f.pz + f.rz * d + f.uz * h;
    return o;
  }

  // nearest point on the centerline around a hint index; returns s, d (lateral, + right), i
  project(x, z, hint = -1, o = {}) {
    let best = -1, bd = Infinity;
    if (hint < 0) {
      best = this.nearestAny(x, z, 2000).i; if (best < 0) best = 0;
    } else {
      for (let k = -24; k <= 24; k++) {
        let i = hint + k;
        if (this.closed) i = ((i % this.n) + this.n) % this.n; else if (i < 0 || i >= this.n) continue;
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    // refine on the segment to the neighbour
    const i = best;
    const tx = this.tx[i], tz = this.tz[i], th = Math.hypot(tx, tz) || 1;
    const hx = tx / th, hz = tz / th;
    const dx = x - this.px[i], dz = z - this.pz[i];
    const along = dx * hx + dz * hz;
    o.i = i;
    o.s = this.closed ? this.wrapS(i * STEP + along) : clamp(i * STEP + along, 0, this.len);
    // lateral distance along the horizontal right vector (-hz, hx)
    o.d = -dx * hz + dz * hx;
    return o;
  }

  // ramp height above the road plane at (s, d) and its gradients
  surface(s, d, o = {}) {
    o.h = 0; o.gs = 0; o.gd = 0; o.ramp = null;
    const b = this.rampB[Math.floor(this.wrapS(s) / this.bucket) % this.nb];
    for (let k = 0; k < b.length; k++) {
      const r = b[k];
      let ds = this.delta(r.s0, s);
      const len = r.s1 - r.s0;
      if (ds < 0 || ds > len || d < r.d0 - 0.01 || d > r.d1 + 0.01) continue;
      const u = ds / len;
      let h, gs;
      if (r.kind === 'bump') { const sv = Math.sin(Math.PI * u); h = r.H * sv * sv; gs = r.H * 2 * sv * Math.cos(Math.PI * u) * Math.PI / len; }
      else { h = r.H * (0.3 * u + 0.7 * u * u); gs = r.H * (0.3 + 1.4 * u) / len; }
      let gd = 0;
      // side bevel so cars beside a ramp are not lifted by a vertical wall
      const bev = 0.7, e0 = d - r.d0, e1 = r.d1 - d;
      let side = 1;
      if (r.kind !== 'bump') side = Math.min(1, e0 / bev, e1 / bev);
      if (r.twist) {
        // twisted ramp: one edge climbs to full height, the other stays low
        const w = (d - r.d0) / (r.d1 - r.d0); // 0 left .. 1 right
        const tw = r.twist > 0 ? 1 - w : w; // edge that rises
        const k2 = 0.25 + 0.75 * tw * u + (1 - u) * 0.75 * 0.25;
        gd = h * (r.twist > 0 ? -0.75 : 0.75) * u / (r.d1 - r.d0);
        h *= k2; gs *= k2;
      }
      if (side < 1) { gd += h / bev * (e0 < e1 ? 1 : -1); h *= Math.max(0, side); gs *= Math.max(0, side); }
      if (h > o.h) { o.h = h; o.gs = gs; o.gd = gd; o.ramp = r; }
    }
    return o;
  }

  dividersAt(s) { return this.divB[Math.floor(this.wrapS(s) / this.bucket) % this.nb]; }
  obstaclesAt(s) { return this.obsB[Math.floor(this.wrapS(s) / this.bucket) % this.nb]; }

  // lateral room: [left, right] limits at s, given the lateral position d (dividers split the road)
  limits(s, d, o = {}) {
    const hw = this.hw[this.idx(s)];
    o.l = -hw; o.r = hw; o.div = null;
    const b = this.dividersAt(s);
    for (let k = 0; k < b.length; k++) {
      const dv = b[k];
      const ds = this.delta(dv.s0, s);
      if (ds < 0 || ds > dv.s1 - dv.s0) continue;
      if (d < dv.dc) o.r = Math.min(o.r, dv.dc - dv.hw); else o.l = Math.max(o.l, dv.dc + dv.hw);
      o.div = dv;
    }
    return o;
  }

  isIn(list, s) { for (const t of list) { const d = this.delta(t.s0, s); if (d >= 0 && d <= t.s1 - t.s0) return t; } return null; }
}

const _f = {};

// A quick sanity report for a track definition (used by the dev checks)
export function trackReport(def) {
  const t = new Track(def);
  let minR = Infinity;
  for (let i = 0; i < t.n; i++) { const c = Math.abs(t.curv[i]); if (c > 1e-5) minR = Math.min(minR, 1 / c); }
  // self proximity: samples far apart along the track but close in space
  let close = Infinity;
  for (let i = 0; i < t.n; i += 3) {
    const near = t.samplesNear(t.px[i], t.pz[i], 60);
    for (const j of near) {
      const along = Math.abs(t.delta(i * STEP, j * STEP));
      if (along < 160) continue;
      const dy = Math.abs(t.py[i] - t.py[j]);
      if (dy > 9) continue; // a bridge over the other part
      close = Math.min(close, Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]));
    }
  }
  return { id: def.id, len: Math.round(t.len), minR: Math.round(minR), closeErr: Math.round(t.closeError || 0), selfClose: Math.round(close), ramps: t.ramps.length, dividers: t.dividers.length, obstacles: t.obstacles.length, span: [Math.round(t.bounds.maxX - t.bounds.minX), Math.round(t.bounds.maxZ - t.bounds.minZ), Math.round(t.bounds.maxY - t.bounds.minY)] };
}
