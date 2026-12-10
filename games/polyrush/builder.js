import { SURF, SURF_NAMES, CT, smoothstep } from './common.js';
import { CollisionWorld } from './collision.js';

// Road slab thickness, barrier height and barrier thickness (meters).
export const TH = 0.8, WH = 1.25, WT = 0.6;
const D2R = Math.PI / 180;

const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const neg = (a) => [-a[0], -a[1], -a[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Heading frame from yaw (around world up), pitch (around right) and roll (around forward).
// Forward is -Z at yaw 0; R = F x U.
export function frameOf(yaw, pitch, roll) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const sr = Math.sin(roll), cr = Math.cos(roll);
  const fh = [-sy, 0, -cy], rh = [cy, 0, -sy];
  const F = [fh[0] * cp, sp, fh[2] * cp];
  const Ub = [-fh[0] * sp, cp, -fh[2] * sp];
  const U = [Ub[0] * cr + rh[0] * sr, Ub[1] * cr + rh[1] * sr, Ub[2] * cr + rh[2] * sr];
  const R = [rh[0] * cr - Ub[0] * sr, rh[1] * cr - Ub[1] * sr, rh[2] * cr - Ub[2] * sr];
  return { F, U, R };
}

// Turtle that lays track as sampled centerline frames. Positive turn degrees go right.
export class Turtle {
  constructor(width = 14) {
    this.p = [0, 0, 0];
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.w = width;
    this.surf = 'road';
    this.wallMode = 'both';
    this.s = 0;
    this.runs = [];
    this.samples = [];
    this.gates = [];
    this.obstacles = [];
    this.newRun();
  }

  newRun() {
    this.cur = [];
    this.runs.push(this.cur);
    this.emit(this.surf, this.wallMode);
  }

  emit(surf, walls, glue = false) {
    const fr = frameOf(this.yaw, this.pitch, this.roll);
    const smp = {
      p: [...this.p], F: fr.F, U: fr.U, R: fr.R, w: this.w, glue,
      surf: SURF[surf], wl: walls === 'both' || walls === 'left', wr: walls === 'both' || walls === 'right',
      s: this.s, yaw: this.yaw, pitch: this.pitch, roll: this.roll,
      run: this.runs.length - 1, idx: this.samples.length,
    };
    this.cur.push(smp);
    this.samples.push(smp);
    return smp;
  }

  piece(len, prof, o = {}, step = 1) {
    const n = Math.max(1, Math.ceil(len / step));
    const surf = o.surf ?? this.surf, walls = o.walls ?? this.wallMode;
    let prev = prof(0);
    for (let k = 1; k <= n; k++) {
      const cur = prof(k / n), ds = len / n;
      const fr = frameOf((prev.yaw + cur.yaw) / 2, (prev.pitch + cur.pitch) / 2, 0);
      const dl = (cur.lat ?? 0) - (prev.lat ?? 0);
      for (let i = 0; i < 3; i++) this.p[i] += fr.F[i] * ds + fr.R[i] * dl;
      this.yaw = cur.yaw; this.pitch = cur.pitch; this.roll = cur.roll; this.w = cur.w;
      this.s += ds;
      this.emit(surf, walls, !!o.glue);
      prev = cur;
    }
    return this;
  }

  _base(o) {
    const w0 = this.w, w1 = o.w ?? w0;
    return { y: this.yaw, p: this.pitch, r: this.roll, w: (t) => w0 + (w1 - w0) * smoothstep(0, 1, t) };
  }

  width(w) { this.w = w; return this; }
  surface(s) { this.surf = s; return this; }
  walls(m) { this.wallMode = m; return this; }

  turn(deg, radius, o = {}) {
    const b = this._base(o), a = deg * D2R, len = Math.abs(a) * radius;
    const bank = (o.bank ?? 0) * D2R * Math.sign(deg), e = o.ease ?? 0.3;
    return this.piece(
      len,
      (t) => ({ yaw: b.y - a * t, pitch: b.p, roll: b.r + bank * smoothstep(0, e, t) * (1 - smoothstep(1 - e, 1, t)), w: b.w(t) }),
      o,
      Math.max(0.5, Math.min(1.5, radius * 0.05)),
    );
  }

  slope(deg, len, o = {}) {
    const b = this._base(o), p1 = deg * D2R;
    return this.piece(len, (t) => ({ yaw: b.y, pitch: b.p + (p1 - b.p) * smoothstep(0, 1, t), roll: b.r, w: b.w(t) }), o);
  }

  // Twist the road around its centerline (wallride when held near 90°). Twisting road is
  // magnetic: crossing a helicoid diagonally would otherwise throw the car off.
  twist(deg, len, o = {}) {
    const b = this._base(o), r1 = deg * D2R;
    return this.piece(len, (t) => ({ yaw: b.y, pitch: b.p, roll: b.r + (r1 - b.r) * smoothstep(0, 1, t), w: b.w(t) }), { ...o, glue: true });
  }

  // Straight that keeps the current roll; magnetic while the road is tilted (the wallride itself).
  straight(len, o = {}) {
    const b = this._base(o);
    const glue = o.glue ?? Math.abs(this.roll) > 0.35;
    return this.piece(len, (t) => ({ yaw: b.y, pitch: b.p, roll: b.r, w: b.w(t) }), { ...o, glue });
  }

  loop(radius, o = {}) {
    const b = this._base(o), len = 2 * Math.PI * radius;
    const shift = (o.shift ?? this.w + 4) * (o.left ? -1 : 1);
    this.piece(
      len,
      (t) => ({ yaw: b.y, pitch: b.p + 2 * Math.PI * t, roll: 0, w: b.w(t), lat: shift * smoothstep(0.15, 0.85, t) }),
      { ...o, walls: o.walls ?? 'both' },
      0.6,
    );
    this.pitch -= 2 * Math.PI;
    this.cur[this.cur.length - 1].pitch = this.pitch;
    return this;
  }

  // Leave a hole: the next run starts len meters ahead (horizontally) and dy higher.
  gap(len, dy = 0, landPitch = 0) {
    this.p[0] += -Math.sin(this.yaw) * len;
    this.p[1] += dy;
    this.p[2] += -Math.cos(this.yaw) * len;
    this.pitch = landPitch * D2R;
    this.roll = 0;
    this.s += Math.hypot(len, dy);
    this.newRun();
    return this;
  }

  _gate(type) {
    const s = this.cur[this.cur.length - 1];
    return { type, p: [...s.p], F: s.F, U: s.U, R: s.R, w: s.w, idx: s.idx, wl: s.wl, wr: s.wr };
  }

  cp() { this.gates.push(this._gate('cp')); return this; }

  finish(runout = 70) {
    this.gates.push(this._gate('finish'));
    this.straight(runout);
    return this;
  }

  obstacle(kind, params = {}) {
    const s = this.cur[this.cur.length - 1];
    this.obstacles.push({ kind, p: [...s.p], F: s.F, U: s.U, R: s.R, w: s.w, ...params });
    return this;
  }

  boost(len = 10, o = {}) { return this.straight(len, { ...o, surf: 'boost' }); }
  pad(len = 7, o = {}) { return this.straight(len, { ...o, surf: 'jump' }); }
}

const newGroup = () => ({ pos: [], nrm: [], uv: [] });

function tri(g, a, b, c, na, nb, nc, ua, ub, uc) {
  g.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  g.nrm.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  if (ua) g.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
}

// Flat quad a-b-c-d (cyclic); winding is chosen so the face normal points along `want`.
function quad(g, a, b, c, d, want, world, type) {
  let n = cross(sub(b, a), sub(c, a));
  let l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-9) { n = cross(sub(c, a), sub(d, a)); l = Math.hypot(n[0], n[1], n[2]); }
  if (l < 1e-9) return;
  n = [n[0] / l, n[1] / l, n[2] / l];
  if (dot(n, want) < 0) { const t = b; b = d; d = t; n = neg(n); }
  tri(g, a, b, c, n, n, n);
  tri(g, a, c, d, n, n, n);
  if (world) { world.add(a, b, c, null, type, 0); world.add(a, c, d, null, type, 0); }
}

function edgePoints(s) {
  const hw = s.w / 2;
  const L = add(s.p, s.R, -hw), R = add(s.p, s.R, hw);
  const Lo = add(L, s.R, -WT), Ro = add(R, s.R, WT);
  return {
    s, L, R,
    Lb: add(L, s.U, -TH), Rb: add(R, s.U, -TH),
    Lt: add(L, s.U, WH), Rt: add(R, s.U, WH),
    Lot: add(Lo, s.U, WH), Rot: add(Ro, s.U, WH),
    Lob: add(Lo, s.U, -TH), Rob: add(Ro, s.U, -TH),
  };
}

function buildRun(run, G, world) {
  const pts = run.map(edgePoints);
  for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1], B = pts[i], sa = A.s, sb = B.s;
    const g = G[SURF_NAMES[sb.surf]];
    const va = sa.s / 10, vb = sb.s / 10;
    tri(g, A.L, A.R, B.R, sa.U, sa.U, sb.U, [0, va], [1, va], [1, vb]);
    tri(g, A.L, B.R, B.L, sa.U, sb.U, sb.U, [0, va], [1, vb], [0, vb]);
    const fl = sb.glue || sa.glue ? 1 : 0;
    world.add(A.L, A.R, B.R, [sa.U, sa.U, sb.U], CT.ROAD, sb.surf, fl);
    world.add(A.L, B.R, B.L, [sa.U, sb.U, sb.U], CT.ROAD, sb.surf, fl);
    const down = neg(sb.U), nR = neg(sb.R);
    quad(G.slab, A.Lb, A.Rb, B.Rb, B.Lb, down, world, CT.SOLID);
    if (sb.wl) {
      quad(G.wall, A.L, A.Lt, B.Lt, B.L, sb.R, world, CT.WALL);
      quad(G.walltop, A.Lt, A.Lot, B.Lot, B.Lt, sb.U, world, CT.WALL);
      quad(G.wall, A.Lot, A.Lob, B.Lob, B.Lot, nR, world, CT.WALL);
      quad(G.slab, A.Lb, A.Lob, B.Lob, B.Lb, down, world, CT.SOLID);
    } else {
      quad(G.slab, A.L, A.Lb, B.Lb, B.L, nR, world, CT.SOLID);
    }
    if (sb.wr) {
      quad(G.wall, A.R, A.Rt, B.Rt, B.R, nR, world, CT.WALL);
      quad(G.walltop, A.Rt, A.Rot, B.Rot, B.Rt, sb.U, world, CT.WALL);
      quad(G.wall, A.Rot, A.Rob, B.Rob, B.Rot, sb.R, world, CT.WALL);
      quad(G.slab, A.Rb, A.Rob, B.Rob, B.Rb, down, world, CT.SOLID);
    } else {
      quad(G.slab, A.R, A.Rb, B.Rb, B.R, sb.R, world, CT.SOLID);
    }
  }
  // End caps so a short jump slams into the face of the next platform.
  const cap = (P, sgn, wallFlags) => {
    const s = P.s, want = [s.F[0] * sgn, s.F[1] * sgn, s.F[2] * sgn];
    quad(G.slab, P.L, P.R, P.Rb, P.Lb, want, world, CT.SOLID);
    if (wallFlags.wl) quad(G.wall, P.Lb, P.Lt, P.Lot, P.Lob, want, world, CT.WALL);
    if (wallFlags.wr) quad(G.wall, P.Rb, P.Rt, P.Rot, P.Rob, want, world, CT.WALL);
  };
  cap(pts[0], -1, pts[1]?.s ?? pts[0].s);
  cap(pts[pts.length - 1], 1, pts[pts.length - 1].s);
  return pts;
}

// Tall barrier across the road at sample s facing `sgn` along its forward axis.
function barrier(G, world, s, sgn, h = 3.2) {
  const P = edgePoints(s);
  const want = [s.F[0] * sgn, s.F[1] * sgn, s.F[2] * sgn];
  const L = add(P.L, s.R, -WT), R = add(P.R, s.R, WT);
  const back = [-s.F[0] * sgn * 0.6, -s.F[1] * sgn * 0.6, -s.F[2] * sgn * 0.6];
  const Lt = add(L, s.U, h), Rt = add(R, s.U, h);
  const L2 = add(L, back, 1), R2 = add(R, back, 1), Lt2 = add(Lt, back, 1), Rt2 = add(Rt, back, 1);
  quad(G.wall, L, R, Rt, Lt, want, world, CT.WALL);
  quad(G.walltop, Lt, Rt, Rt2, Lt2, s.U, world, CT.WALL);
  quad(G.wall, L2, R2, Rt2, Lt2, neg(want), null, 0);
}

export function buildTrack(def, index = 0) {
  const T = new Turtle(def.width ?? 14);
  def.build(T);
  if (T.gates.filter((g) => g.type === 'finish').length !== 1) throw new Error('track needs exactly one finish');
  const world = new CollisionWorld(8);
  const G = {};
  for (const k of [...SURF_NAMES, 'wall', 'walltop', 'slab']) G[k] = newGroup();
  for (const run of T.runs) if (run.length > 1) buildRun(run, G, world);

  const samples = T.samples;
  barrier(G, world, samples[0], 1);
  barrier(G, world, samples[samples.length - 1], -1);
  world.finalize();

  const b = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
  for (const s of samples) {
    b.minX = Math.min(b.minX, s.p[0]); b.maxX = Math.max(b.maxX, s.p[0]);
    b.minY = Math.min(b.minY, s.p[1]); b.maxY = Math.max(b.maxY, s.p[1]);
    b.minZ = Math.min(b.minZ, s.p[2]); b.maxZ = Math.max(b.maxZ, s.p[2]);
  }
  const groundY = b.minY - 42;

  // Horizontal curvature per sample (used by the autopilot and the minimap).
  for (let i = 0; i < samples.length; i++) {
    const a = samples[Math.max(0, i - 3)], c = samples[Math.min(samples.length - 1, i + 3)];
    samples[i].kh = a.run === c.run ? Math.abs(c.yaw - a.yaw) / Math.max(0.5, c.s - a.s) : 0;
  }

  // Support pillars wherever the road is upright and nothing sits below it.
  const pillars = [];
  const hit = {};
  for (const run of T.runs) {
    let next = run[0].s + 8;
    for (const s of run) {
      if (s.s < next) continue;
      next = s.s + 24;
      if (s.U[1] < 0.95) continue;
      const top = add(s.p, s.U, -TH - 0.05);
      const len = top[1] - groundY;
      if (len < 4) continue;
      if (world.raycast(top[0], top[1], top[2], 0, -1, 0, len, CT.ROAD | CT.SOLID, hit)) continue;
      pillars.push({ x: top[0], z: top[2], top: top[1], bottom: groundY - 6, w: Math.min(2.4, s.w * 0.16) });
    }
  }

  const at = (dist) => samples.find((s) => s.s >= dist && s.run === 0) || samples[0];
  const st = at(14);
  const sg = at(24);
  const gates = T.gates;
  return {
    def, index, seed: def.seed ?? index, samples, runs: T.runs, gates,
    cpCount: gates.filter((g) => g.type === 'cp').length,
    startGate: { type: 'start', p: [...sg.p], F: sg.F, U: sg.U, R: sg.R, w: sg.w, wl: sg.wl, wr: sg.wr },
    obstacles: T.obstacles, world, geo: G, pillars, bounds: b, groundY,
    killY: b.minY - 24,
    startPose: { p: add(st.p, st.U, 0.6), F: st.F, U: st.U },
    length: T.s,
  };
}

// Dev helper: centerline points of different parts of the track that come too close.
export function findOverlaps(track) {
  const S = track.samples, out = [];
  for (let i = 0; i < S.length; i += 2) {
    for (let j = i + 2; j < S.length; j += 2) {
      const a = S[i], c = S[j];
      if (Math.abs(a.s - c.s) < 40) continue;
      const dx = a.p[0] - c.p[0], dy = a.p[1] - c.p[1], dz = a.p[2] - c.p[2];
      const lim = (a.w + c.w) / 2 + 2 * WT + 1;
      if (Math.abs(dy) < 7 && dx * dx + dz * dz < lim * lim) out.push({ i, j, s1: a.s | 0, s2: c.s | 0, p: a.p.map((v) => v | 0) });
    }
  }
  return out;
}
