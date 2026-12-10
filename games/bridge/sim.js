// Structural simulation of Bridge Engineer: one physics model for the bridge and the vehicles.
//
// Everything is a particle with mass in the side plane (x along the bridge, y up). Members are
// distance constraints solved with XPBD (extended position based dynamics): each member has a
// compliance L/EA, so it stretches and shortens like a spring of the right stiffness, but stays
// stable however stiff it is. The Lagrange multiplier of a constraint is its force: N = −λ/h².
// Nodes with rigid joints also have a rotation; every rigid member end is tied to it with a
// rotational spring of 2·EI/L and carries a bending moment. Cables only pull, hydraulics change
// their rest length, the deck carries the wheels and bends locally between its nodes.
//
// Each member compares its forces with its limits (tension, compression or Euler buckling,
// bending moment, with the plastic interaction of both) and breaks when the use exceeds 100 %: the member splits into two pieces that
// hang from its nodes, and the load flows into the neighbours, which can start a chain reaction.
//
// Vehicles are rigid particle bodies with sprung wheels that roll on the deck and on the
// ground. Contacts push on the deck nodes (wheel loads), traction and braking forces act on the
// deck as well. A fixed time step (1/60 s with 20 sub steps) makes the result the same at every
// frame rate and at every simulation speed.
import { MATERIALS, G, compLimit, XBEAM, BRACE } from './materials.js';
import { VEHICLES } from './vehicles.js';
import { Terrain, Builder, isAnchor, autoParts, segHitsRect, isSplit } from './model.js';

export const STEP = 1 / 60;
export const SUB = 20;
const H = STEP / SUB, H2 = H * H;
export const RAMP = 1.0; // gravity grows over the first second: the bridge settles without a jolt
export const TRAFFIC = 1.6; // first vehicle starts
const ZETA = 0.08, ZETA_ROT = 0.12; // damping ratios of members and joints
const HYD_DAMP = 5e6; // N·s/m: throttle valves of a cylinder damp any motion it was not told to make
const FILTER = H / 0.012; // force smoothing for the break test (12 ms)
const NODE_R = 0, BODY_R = 0.28;
const CURVE = 1.8; // m: a grade change of the road is rounded over this distance on each side
const A_VERT = 1.5; // m/s²: drivers slow down so that a sag or crest lifts them by at most this // structure nodes touch the ground with their centre
const HYD_SPEED = 0.9; // top speed of a cylinder (m/s)

const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Largest bending moment of a deck member between its nodes (a simply supported span of
// length L) under point loads F[j] at t[j]·L. The moment diagram peaks under one of the loads,
// so the maximum is found by evaluating it there. Several axles on one span share the span:
// their moments do not simply add up, because each peaks at a different place.
function spanMoment(F, t, n, L) {
  let best = 0;
  for (let k = 0; k < n; k++) {
    const tk = t[k];
    let M = 0;
    for (let j = 0; j < n; j++) { const tj = t[j]; M += F[j] * (tj < tk ? tj * (1 - tk) : tk * (1 - tj)); }
    if (M > best) best = M;
  }
  return best * L;
}

class SBeam {
  constructor(id, mat, a, b, L0, piece) {
    this.id = id; this.mat = mat; this.m = MATERIALS[mat]; this.a = a; this.b = b;
    this.L0 = L0; this.Lr = L0; this.piece = !!piece; this.broken = false;
    this.mass = this.m.mass * L0;
    this.compl = L0 / this.m.EA; this.gamma = 0; this.lambda = 0;
    this.Tlim = this.m.T; this.Clim = compLimit(this.m, L0);
    this.N = 0; this.Mloc = 0; this.MlocAcc = 0; this.util = 0; this.peak = 0; this.uN = 0; this.uM = 0;
    this.wF = []; this.wT = []; this.wn = 0; this.wL = L0; // wheel loads on this deck member in the current sub step
    this.rots = [null, null]; this.hyd = null; this.slack = 0;
  }
}

export class Sim {
  constructor(level, design, opts = {}) {
    this.level = level;
    this.terrain = opts.terrain || new Terrain(level);
    this.B = new Builder(level, design, { terrain: this.terrain, free: true });
    this.info = this.B.info;
    this.t = 0; this.steps = 0;
    this.events = [];
    this.status = 'running'; this.reason = null; this.endT = null;
    this.waterY = level.water ?? null;
    this.ice = level.ice ? 0.32 : 1;
    this.groups = { A: 0, B: 0, C: 0 };
    this.manual = !!opts.manual;
    this.cap = 0; this.n = 0;
    this.grow(256);
    this.beams = []; this.rots = []; this.vcons = []; this.susp = []; this.wheels = []; this.bodyPts = []; this.vehicles = [];
    this.firstFail = null; this.maxUtil = 0; this.maxAt = null; this.breaks = 0;
    this.goalX = level.goalX ?? this.info.goal.x + 12;
    this.spawnX = level.spawnX ?? this.info.start.x - 28;
    this.ships = (level.ships || (level.ship ? [level.ship] : [])).map((sh) => ({ ...sh, hit: false }));
    this.buildBridge(design);
    // a vehicle this far below the lowest road has fallen off
    let ry = Math.min(this.info.start.y, this.info.goal.y);
    for (const b of this.beams) if (b.m.road) ry = Math.min(ry, this.y[b.a], this.y[b.b]);
    this.fallY = level.fallY ?? ry - 3.2;
    this.buildVehicles(opts.vehicles || level.vehicles || []);
    this.binW = 2;
    this.bx0 = Math.floor((this.terrain.x0 - 40) / this.binW);
    this.roadBins = Array.from({ length: Math.ceil((this.terrain.x1 + 40) / this.binW) - this.bx0 + 1 }, () => []);
    this.timeLimit = level.timeLimit || this.estimateTime();
    // sags and crests of the road as built (drivers slow down for them)
    this.binRoads();
    this.kinks = this.findKinks();
  }

  // ---------- particles ----------
  grow(cap) {
    const F = (old) => { const a = new Float64Array(cap); if (old) a.set(old.subarray(0, this.n)); return a; };
    for (const k of ['x', 'y', 'px', 'py', 'vx', 'vy', 'w', 'm', 'phi', 'pphi', 'om', 'iI', 'fx', 'fy']) this[k] = F(this[k]);
    const k = new Uint8Array(cap); if (this.kind) k.set(this.kind.subarray(0, this.n)); this.kind = k;
    this.cap = cap;
  }
  add(x, y, m, kind) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const i = this.n++;
    this.x[i] = this.px[i] = x; this.y[i] = this.py[i] = y;
    this.vx[i] = this.vy[i] = 0; this.m[i] = m; this.w[i] = m > 0 ? 1 / m : 0;
    this.phi[i] = this.pphi[i] = this.om[i] = this.iI[i] = 0; this.fx[i] = this.fy[i] = 0;
    this.kind[i] = kind;
    return i;
  }
  addMass(i, dm) {
    if (this.kind[i] === 1) return; // anchors are fixed
    this.m[i] = Math.max(1, this.m[i] + dm);
    this.w[i] = 1 / this.m[i];
  }

  // ---------- bridge from the design ----------
  buildBridge(design) {
    const B = this.B;
    this.pid = new Map(); // design node id -> particle
    this.locks = []; // split joints: locked like a hinge while every cylinder rests
    this.splitP = new Map(); // design node id -> [left, right]
    for (const a of this.info.anchors) this.pid.set(a.id, this.add(a.x, a.y, 0, 1));
    for (const n of design.nodes.values()) {
      if (!B.beamsOf(n.id).length) continue;
      if (isSplit(n.joint)) {
        const l = this.add(n.x, n.y, 0, 0), r = this.add(n.x, n.y, 0, 0);
        this.splitP.set(n.id, [l, r]); this.pid.set(n.id, l);
        this.locks.push({ id: n.id, a: l, b: r, on: true, t: null });
      } else this.pid.set(n.id, this.add(n.x, n.y, 0, 0));
    }
    const end = (id, other) => {
      const s = this.splitP.get(id);
      if (!s) return this.pid.get(id);
      // members to the left join the left part; vertical ones join the side the joint names
      const n = design.nodes.get(id), o = B.pos(other);
      if (o.x < n.x - 1e-6) return s[0];
      if (o.x > n.x + 1e-6) return s[1];
      return n.joint === 'splitR' ? s[1] : s[0];
    };
    this.byId = new Map();
    for (const d of design.beams.values()) {
      const pa = B.pos(d.a), pb = B.pos(d.b);
      if (!pa || !pb || !this.pid.has(d.a) || !this.pid.has(d.b)) continue;
      const a = end(d.a, d.b), b = end(d.b, d.a);
      const L0 = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      if (L0 < 1e-3) continue;
      const sb = new SBeam(d.id, d.mat, a, b, L0, false);
      if (d.hyd) {
        sb.hyd = { group: d.hyd.group, ext: d.hyd.ext, s: 0, v: 0, goal: L0, from: L0, t0: 0, T: 1, moving: false, slip: 0, slipT: 0 };
        // the relief valve limits the force of a cylinder: overloaded, it gives way instead of
        // breaking. Only the piston rod can buckle.
        const P = this.level.hydMax ? Math.min(sb.m.T, this.level.hydMax) : sb.m.T;
        sb.slipF = P * 0.97;
        sb.Tlim = P * 1.03;
        sb.Clim = Math.min(P * 1.03, compLimit(sb.m, L0));
      }
      this.beams.push(sb); this.byId.set(d.id, sb);
      this.addMass(a, sb.mass / 2); this.addMass(b, sb.mass / 2);
    }
    // automatic cross girders and top bracing: weight on their node, no strength in the plane
    const auto = autoParts(B);
    const share = (id, m) => { const s = this.splitP.get(id); if (s) { this.addMass(s[0], m / 2); this.addMass(s[1], m / 2); } else if (this.pid.has(id)) this.addMass(this.pid.get(id), m); };
    for (const id of auto.xbeams) share(id, XBEAM.mass);
    for (const id of auto.braces) share(id, BRACE.mass);
    this.auto = auto;
    // rigid joints: node rotation with the inertia of the members around it
    for (const sb of this.beams) {
      if (!sb.m.rigid) continue;
      for (const [e, p] of [[0, sb.a], [1, sb.b]]) {
        const did = e === 0 ? this.designEnd(design, sb, 0) : this.designEnd(design, sb, 1);
        const node = design.nodes.get(did);
        if (!node || node.joint !== 'rigid') continue;
        this.iI[p] += (sb.mass * sb.L0 * sb.L0) / 24; // inertia, inverted below
      }
    }
    for (let i = 0; i < this.n; i++) if (this.iI[i] > 0) this.iI[i] = 1 / (this.iI[i] + 5);
    for (const sb of this.beams) {
      // axial damping from the member's own frequency
      const ma = this.m[sb.a], mb = this.m[sb.b];
      const meff = ma > 0 && mb > 0 ? (ma * mb) / (ma + mb) : Math.max(ma, mb, 50);
      const om = Math.sqrt(1 / (sb.compl * meff));
      sb.gamma = sb.m.hydraulic ? (HYD_DAMP * sb.compl) / H : (2 * ZETA) / (om * H);
      if (!sb.m.rigid) continue;
      for (const e of [0, 1]) {
        const p = e === 0 ? sb.a : sb.b, q = e === 0 ? sb.b : sb.a;
        if (this.iI[p] <= 0) continue;
        const node = design.nodes.get(this.designEnd(design, sb, e));
        if (!node || node.joint !== 'rigid') continue;
        const k = (2 * sb.m.EI) / sb.L0; // semi-rigid bolted connection
        const th = Math.atan2(this.y[q] - this.y[p], this.x[q] - this.x[p]);
        const I = 1 / this.iI[p];
        const omr = Math.sqrt(k / I);
        const r = { beam: sb, end: e, p, q, th0: th, compl: 1 / k, gamma: (2 * ZETA_ROT) / (omr * H), lambda: 0, M: 0, on: true };
        sb.rots[e] = r;
        this.rots.push(r);
      }
    }
  }
  designEnd(design, sb, e) { const d = design.beams.get(sb.id); return e === 0 ? d.a : d.b; }

  // particle of a design node (for split nodes: [left, right])
  nodeParticles(id) { return this.splitP.get(id) || (this.pid.has(id) ? [this.pid.get(id)] : []); }

  // ---------- vehicles ----------
  buildVehicles(list) {
    let i = 0;
    for (const spec of list) {
      const def = VEHICLES[spec.type];
      if (!def) continue;
      const v = { idx: i++, type: spec.type, def, delay: spec.delay || 0, state: 'queued', parts: [], bodies: [], cons: [], wheels: [], pts: [], F: 0, mass: 0, stopsDone: new Set(), slowT: 0, flipT: 0, waitT: 0, speed: 0, spin: 0 };
      const front = Math.max(...def.bodies.map((b) => b.x1));
      const ox = this.spawnX - front;
      const gy = this.terrain.surfaceY(this.spawnX - 3);
      const P = (x, y, m, kind) => { const p = this.add(ox + x, gy + y, m, kind); this.w[p] = 0; v.parts.push(p); return p; };
      let hitchP = null;
      const SUSP = 0.38;
      def.bodies.forEach((bd, k) => {
        const body = { def: bd, pts: [], rest: [], k };
        let sumLoad = 0, top = 0;
        const chassis = [];
        for (const ax of bd.axles) {
          const L = bd.mass * ax.load;
          sumLoad += ax.load;
          const c = P(ax.x, ax.r + SUSP, 0.9 * L * 0.82, 3);
          top += 0.9 * L * 0.18;
          const wpt = P(ax.x, ax.r, 0.1 * L, 4);
          chassis.push(c);
          body.pts.push(c); body.rest.push([ax.x, ax.r + SUSP]);
          v.wheels.push({ p: wpt, c, r: ax.r, drive: !!ax.drive, veh: v, N: 0, seg: null, terr: null, tc: 0, tx: 1, ty: 0, mu: 1, spin: 0, x: ax.x, body: k, susp: SUSP });
        }
        const T = P((bd.x0 + bd.x1) / 2, bd.h * 0.72, top, 3);
        body.pts.push(T); body.rest.push([(bd.x0 + bd.x1) / 2, bd.h * 0.72]);
        if (bd.hitch) {
          // the trailer's front rests on the hitch of the body in front
          const hm = Math.max(30, bd.mass * Math.max(0, 1 - sumLoad));
          const h = P(bd.hitch[0], bd.hitch[1], hm, 3);
          body.pts.push(h); body.rest.push(bd.hitch.slice());
          const prev = v.bodies[k - 1];
          prev.pts.push(h); prev.rest.push(bd.hitch.slice());
          hitchP = h;
        }
        v.bodies.push(body);
        body.chassis = chassis;
      });
      void hitchP;
      for (const p of v.parts) v.mass += this.m[p];
      // rigid bodies: every pair of points
      for (const body of v.bodies) {
        for (let a = 0; a < body.pts.length; a++) for (let b = a + 1; b < body.pts.length; b++) {
          const pa = body.pts[a], pb = body.pts[b];
          v.cons.push({ a: pa, b: pb, L0: Math.hypot(this.x[pa] - this.x[pb], this.y[pa] - this.y[pb]), compl: 2e-9, gamma: 0.5 });
        }
        // frame for the pose: rear and front point at the axle height
        const xs = body.rest.map((r, j) => [r[0], j]).filter(([, j]) => j < body.chassis.length || body.def.hitch);
        void xs;
      }
      // suspension: a slider in the body frame. Lengthwise the wheel is held firmly under its
      // chassis point, upwards it is sprung and damped, with a bump stop
      for (const body of v.bodies) {
        const j = body.chassis.length > 1 ? body.chassis.length - 1 : body.pts.length - 1;
        body.ia = body.pts[0]; body.ib = body.pts[j];
        body.restAng = Math.atan2(body.rest[j][1] - body.rest[0][1], body.rest[j][0] - body.rest[0][0]);
      }
      for (const w of v.wheels) {
        const L = this.m[w.c] / (0.9 * 0.82) || 1000;
        const k = L * (2 * Math.PI * 2.1) ** 2;
        const om = Math.sqrt(k / (L * 0.75));
        v.susp = v.susp || [];
        v.susp.push({ w: w.p, c: w.c, body: v.bodies[w.body], L0: w.susp, compl: 1 / k, gamma: (2 * 0.45) / (om * H), stiff: 1 / (k * 40), x: w.x, k });
      }
      // axles closer than 1.6 m form a bogie (tandem or tridem, at most three axles): a walking beam or a hydraulic
      // suspension shares the load between them, so one axle never carries the whole group
      for (const body of v.bodies) {
        const list = v.susp.filter((c) => c.body === body).sort((a, b) => a.x - b.x);
        let grp = [];
        const close = () => { if (grp.length > 1) for (const c of grp) c.grp = grp; grp = []; };
        for (const c of list) { if (grp.length && (c.x - grp[grp.length - 1].x > 1.6 || grp.length === 3)) close(); grp.push(c); }
        close();
      }
      for (const body of v.bodies) for (const p of body.pts) v.pts.push(p);
      v.front = front; v.len = front - Math.min(...def.bodies.map((b) => b.x0));
      this.vehicles.push(v);
    }
    for (const v of this.vehicles) { for (const c of v.cons) this.vcons.push(c); for (const sp of v.susp || []) this.susp.push(sp); for (const w of v.wheels) this.wheels.push(w); for (const p of v.pts) this.bodyPts.push({ p, veh: v }); }
  }

  estimateTime() {
    let t = 0;
    const dist = this.goalX - this.spawnX + 20;
    for (const v of this.vehicles) {
      const waits = (this.level.stops || []).reduce((s, st) => s + (st.wait || 0), 0);
      t = Math.max(t, TRAFFIC + v.delay + (dist / v.def.speed) * 1.7 + waits + 4 + v.idx * 2);
    }
    const ship = Math.max(0, ...this.ships.map((x) => x.t1));
    const ph = Math.max(0, ...(this.level.phases || []).map((p) => p.t));
    return Math.max(t, ship + 16, ph + 16) + 14;
  }

  vehicleSpan(v) {
    let a = Infinity, b = -Infinity;
    for (const p of v.parts) { if (this.x[p] < a) a = this.x[p]; if (this.x[p] > b) b = this.x[p]; }
    return [a, b];
  }
  active(v) { return v.state === 'driving' || v.state === 'arrived' || v.state === 'fail' || v.state === 'stopped'; }
  setActive(v, on) {
    for (const p of v.parts) { this.w[p] = on ? 1 / this.m[p] : 0; if (!on) { this.vx[p] = 0; this.vy[p] = 0; } }
  }

  // ---------- control from the outside ----------
  setGroup(g, on) { if (this.groups[g] !== undefined) this.groups[g] = on ? 1 : 0; }

  // ---------- one frame ----------
  step() {
    const ev = this.events;
    // hydraulics: schedule of the level (or the buttons in the sandbox)
    if (!this.manual) for (const ph of this.level.phases || []) if (Math.abs(this.t - ph.t) < STEP / 2 + 1e-9) { this.groups[ph.g] = ph.on ? 1 : 0; ev.push({ type: 'hyd', g: ph.g, on: ph.on }); }
    for (const b of this.beams) {
      if (!b.hyd || b.broken) continue;
      const h = b.hyd, want = this.groups[h.group] || 0;
      const goal = b.L0 * (1 + (h.ext - 1) * want);
      if (Math.abs(goal - h.goal) > 1e-6) {
        // a smooth path from here to the new length: speed and acceleration are zero at both
        // ends (quintic), the top speed is HYD_SPEED
        h.goal = goal; h.from = b.Lr; h.t0 = Math.max(this.t, RAMP + 0.2);
        h.T = Math.max(0.6, (Math.abs(goal - b.Lr) * 1.875) / (this.level.hydSpeed || HYD_SPEED));
        if (!h.moving) ev.push({ type: 'hydStart', id: b.id });
        h.moving = true;
      }
    }
    // centre locks of split joints: open while a cylinder is out or moving, close again when
    // both halves meet
    let out = false;
    for (const b of this.beams) if (b.hyd && !b.broken && (b.hyd.moving || this.groups[b.hyd.group])) { out = true; break; }
    this.closed = !out && this.locks.every((lk) => lk.on);
    if (this.locks.length) {
      for (const lk of this.locks) {
        const dy = Math.abs(this.y[lk.a] - this.y[lk.b]), d = Math.abs(this.x[lk.a] - this.x[lk.b]) < 0.3 ? dy : 1;
        if (lk.on && out) { lk.on = false; ev.push({ type: 'unlock', id: lk.id, x: this.x[lk.a], y: this.y[lk.a] }); }
        else if (!lk.on && !out && d < 0.06) { lk.on = true; lk.t = this.t; ev.push({ type: 'lock', id: lk.id, x: this.x[lk.a], y: this.y[lk.a] }); }
      }
    }
    this.vehicleControl();
    this.binRoads();
    for (let s = 0; s < SUB; s++) { this.sub = s; this.substep(); }
    this.t += STEP; this.steps++;
    this.frameChecks();
  }

  binRoads() {
    for (const l of this.roadBins) l.length = 0;
    const nb = this.roadBins.length;
    const ends = this.roadEnds || (this.roadEnds = new Map());
    ends.clear();
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      if (b.broken || !b.m.road) continue;
      if (!b.piece) for (const P of [b.a, b.b]) { const l = ends.get(P); if (l) l.push(b); else ends.set(P, [b]); }
      const xa = this.x[b.a], xb = this.x[b.b];
      const i0 = Math.max(0, Math.floor((Math.min(xa, xb) - 1.6) / this.binW) - this.bx0);
      const i1 = Math.min(nb - 1, Math.floor((Math.max(xa, xb) + 1.6) / this.binW) - this.bx0);
      for (let k = i0; k <= i1; k++) this.roadBins[k].push(b);
    }
  }
  // Real roads never meet at a sharp kink: every grade change is rounded (a sag or crest curve).
  // The members here are straight, so the wheels roll over such a curve near each road node:
  // a parabola tangent to both members CURVE m (at most 45 % of a member) before and after the
  // node. kink() gives its angle (> 0 sag, < 0 crest, seen from the wheel side n) and length s.
  kink(b, end, nx, ny) {
    const P = end ? b.b : b.a, Q0 = end ? b.a : b.b;
    const ax = this.x[P], ay = this.y[P];
    let dx = this.x[Q0] - ax, dy = this.y[Q0] - ay;
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) return null;
    dx /= L; dy /= L;
    let qx = 0, qy = 0, Lq = 0, bc = 0.5;
    for (const o of this.roadEnds?.get(P) || []) {
      if (o === b) continue;
      const Q = o.a === P ? o.b : o.a;
      const ox = this.x[Q] - ax, oy = this.y[Q] - ay, l = Math.hypot(ox, oy);
      if (l < 1e-6) continue;
      const c = -(ox * dx + oy * dy) / l; // 1 = straight on
      if (c > bc) { bc = c; qx = ox / l; qy = oy / l; Lq = l; }
    }
    if (!Lq && (P === this.pid.get(this.info.start.id) || P === this.pid.get(this.info.goal.id))) {
      // a road anchor: the bank road goes on from here
      const sx = dx > 0 ? -1 : 1, gx = ax + sx * 2, gy = this.terrain.surfaceY(gx);
      if (Math.abs(gy - ay) < 0.8) { const l = Math.hypot(gx - ax, gy - ay); qx = (gx - ax) / l; qy = (gy - ay) / l; Lq = 1e9; }
    }
    if (!Lq) return null;
    const delta = Math.atan2(qx * nx + qy * ny, -(qx * dx + qy * dy));
    return { delta, s: Math.min(CURVE, 0.45 * L, 0.45 * Lq), dx, dy };
  }
  curveOffset(b, t, L, nx, ny) {
    let off = 0;
    const ua = t * L, ub = (1 - t) * L;
    if (ua < CURVE) { const k = this.kink(b, 0, nx, ny); if (k && ua < k.s) off += (k.delta * (k.s - ua) ** 2) / (4 * k.s); }
    if (ub < CURVE) { const k = this.kink(b, 1, nx, ny); if (k && ub < k.s) off += (k.delta * (k.s - ub) ** 2) / (4 * k.s); }
    return off;
  }
  // the same rounding on the bank next to a road anchor
  bankOffset(i) {
    const x = this.x[i];
    for (const a of [this.info.start, this.info.goal]) {
      if (Math.abs(x - a.x) >= CURVE) continue;
      const P = this.pid.get(a.id);
      for (const b of this.roadEnds?.get(P) || []) {
        const end = b.a === P ? 0 : 1, Q = end ? b.a : b.b;
        const side = this.x[Q] > a.x ? -1 : 1, u = (x - a.x) * side;
        if (u <= 0) continue;
        const L = Math.hypot(this.x[Q] - a.x, this.y[Q] - a.y);
        let nx = -(this.y[Q] - a.y) / L, ny = (this.x[Q] - a.x) / L;
        if (ny < 0) { nx = -nx; ny = -ny; }
        const k = this.kink(b, end, nx, ny);
        if (k && u < k.s) return (k.delta * (k.s - u) ** 2) / (4 * k.s);
      }
    }
    return 0;
  }
  // sags and crests of the road for the drivers: position and radius of the rounding
  findKinks() {
    const out = [];
    for (const [P, list] of this.roadEnds || []) {
      const b = list[0], end = b.a === P ? 0 : 1, Q = end ? b.a : b.b;
      const L = Math.hypot(this.x[Q] - this.x[P], this.y[Q] - this.y[P]);
      if (L < 1e-6) continue;
      let nx = -(this.y[Q] - this.y[P]) / L, ny = (this.x[Q] - this.x[P]) / L;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const k = this.kink(b, end, nx, ny);
      if (k && Math.abs(k.delta) > 0.02) out.push({ x: this.x[P], R: (2 * k.s) / Math.abs(k.delta) });
    }
    return out;
  }
  roadsNear(x) { const k = Math.floor(x / this.binW) - this.bx0; return k < 0 || k >= this.roadBins.length ? [] : this.roadBins[k]; }

  vehicleControl() {
    const t = this.t;
    let prevActive = null;
    for (const v of this.vehicles) {
      if (v.state === 'queued') {
        const clear = !prevActive || this.vehicleSpan(prevActive)[0] > this.spawnX + 4;
        if (t >= TRAFFIC + v.delay && clear && this.status === 'running') {
          v.state = 'driving';
          this.setActive(v, true);
          for (const p of v.parts) this.vx[p] = v.def.speed;
          this.events.push({ type: 'spawn', v: v.idx });
        }
      }
      if (this.active(v)) prevActive = v;
      if (!this.active(v) || v.state === 'fail') { v.F = 0; continue; }
      const def = v.def;
      const b0 = v.bodies[0];
      const ra = b0.pts[0], fa = b0.chassis[b0.chassis.length - 1];
      let hx = this.x[fa] - this.x[ra], hy = this.y[fa] - this.y[ra];
      const hl = Math.hypot(hx, hy) || 1; hx /= hl; hy /= hl;
      if (hx < 0.2) { hx = 1; hy = 0; } // heading for the controller only
      let sp = 0, ms = 0;
      for (const p of b0.pts) { sp += (this.vx[p] * hx + this.vy[p] * hy) * this.m[p]; ms += this.m[p]; }
      sp /= ms;
      v.speed = sp;
      const [rear, front] = this.vehicleSpan(v);
      let vt = v.state === 'arrived' ? def.speed * 1.2 : def.speed;
      // stop lines
      v.waiting = false;
      for (let k = 0; k < (this.level.stops || []).length; k++) {
        const st = this.level.stops[k];
        if (v.stopsDone.has(k) || v.state === 'arrived' || (st.veh && !st.veh.includes(v.idx))) continue;
        const d = st.x - front;
        if (d < -8 && v.stopT == null) { v.stopsDone.add(k); continue; } // started beyond the line
        if (v.stopT != null && v.stopK === k) {
          v.waiting = true; vt = 0;
          if (t - v.stopT >= (st.wait || 0) && t >= (st.until || 0) && (!st.closed || this.closed)) { v.stopsDone.add(k); v.stopT = null; this.events.push({ type: 'go', v: v.idx }); }
        } else {
          // brake early enough to stand at the line; one that rolled over it stops anyway
          vt = Math.min(vt, d > 0.5 ? Math.sqrt(2 * def.dec * 0.4 * (d - 0.5)) : 0);
          if (d < 1.2 && Math.abs(sp) < 0.35) { v.stopT = t; v.stopK = k; v.waiting = true; this.events.push({ type: 'stop', v: v.idx }); }
        }
        break;
      }
      // slow down before a sharp sag or crest, as a driver would
      if (v.state === 'driving' && !this.level.gapOk) {
        // drivers see the road as it was built, not how it bends under load
        if (!this.kinks) this.kinks = this.findKinks();
        for (const k of this.kinks) {
          const d = k.x - front;
          if (d < -(front - rear) - 1 || d > 60) continue;
          const vk = Math.sqrt(A_VERT * k.R);
          vt = Math.min(vt, Math.sqrt(vk * vk + 2 * def.dec * 0.4 * Math.max(0, d - 1)));
        }
      }
      // keep a distance to the vehicle in front
      let lead = null, gap = Infinity;
      for (const o of this.vehicles) {
        if (o === v || !this.active(o) || o.state === 'fail') continue;
        const [orr] = this.vehicleSpan(o);
        if (orr > rear && orr - front < gap) { gap = orr - front; lead = o; }
      }
      if (lead) vt = Math.min(vt, Math.max(0, (gap - 3.5) / 1.1));
      v.queued = !!lead && gap < 14 && (lead.waiting || lead.queued || Math.abs(lead.speed) < 0.5);
      const pitch = Math.atan2(hy, hx) - b0.restAng;
      const a = clamp((vt - sp) * 2.4, -def.dec, def.acc);
      let F = v.mass * (a + G * Math.sin(pitch));
      if (F > 0) F = Math.min(F, def.power / Math.max(1.5, sp));
      if (vt === 0 && Math.abs(sp) < 0.4) F = v.mass * (G * Math.sin(pitch) - sp * 3); // hold
      v.F = F;
      for (const w of v.wheels) w.spin += (sp * STEP) / w.r;
    }
  }

  // ---------- one sub step ----------
  substep() {
    const { x, y, px, py, vx, vy, w } = this;
    const n = this.n;
    const g = G * Math.min(1, (this.t + 1e-9) / RAMP);
    // traction and braking from the last contacts
    for (const v of this.vehicles) {
      if (!this.active(v) || v.F === 0 || v.state === 'fail') continue;
      let sumN = 0;
      const braking = v.F < 0;
      for (const wh of v.wheels) if (wh.N > 0 && (braking || wh.drive)) sumN += wh.N;
      if (sumN <= 0) continue;
      for (const wh of v.wheels) {
        if (!(wh.N > 0) || !(braking || wh.drive)) continue;
        let F = (v.F * wh.N) / sumN;
        const lim = wh.mu * wh.N;
        F = clamp(F, -lim, lim);
        const mm = this.m[wh.p] + this.m[wh.c];
        const dv = (F * H) / mm;
        vx[wh.p] += dv * wh.tx; vy[wh.p] += dv * wh.ty; vx[wh.c] += dv * wh.tx; vy[wh.c] += dv * wh.ty;
        const s = wh.seg;
        if (s && !s.broken) {
          // the deck is pushed the other way
          const fa = (1 - wh.tc) * F * H, fb = wh.tc * F * H;
          vx[s.a] -= fa * w[s.a] * wh.tx; vy[s.a] -= fa * w[s.a] * wh.ty;
          vx[s.b] -= fb * w[s.b] * wh.tx; vy[s.b] -= fb * w[s.b] * wh.ty;
        }
      }
    }
    // gravity, water and prediction
    const wy = this.waterY;
    for (let i = 0; i < n; i++) {
      if (w[i] === 0) continue;
      vy[i] -= g * H;
      if (wy != null && y[i] < wy) { const k = 1 - 2.5 * H; vx[i] *= k; vy[i] = vy[i] * k + g * H * 0.55; }
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx[i] * H; y[i] += vy[i] * H;
    }
    const { phi, pphi, om, iI } = this;
    for (let i = 0; i < n; i++) if (iI[i] > 0) { pphi[i] = phi[i]; phi[i] += om[i] * H; }

    // hydraulic cylinders follow their planned path (after the bridge has settled)
    const beams = this.beams;
    const ts = this.t + this.sub * H;
    for (let k = 0; k < beams.length; k++) {
      const b = beams[k];
      if (!b.hyd || b.broken || b.piece || !b.hyd.moving) continue;
      const hd = b.hyd;
      const u = clamp((ts - hd.t0) / hd.T, 0, 1), dL = hd.goal - hd.from;
      b.Lr = hd.from + dL * u * u * u * (10 - 15 * u + 6 * u * u);
      hd.v = u > 0 && u < 1 ? (dL * 30 * u * u * (1 - u) * (1 - u)) / hd.T : 0;
      if (u >= 1) { b.Lr = hd.goal; hd.v = 0; hd.moving = false; this.events.push({ type: 'hydStop', id: b.id }); }
      hd.s = hd.ext !== 1 ? (b.Lr / b.L0 - 1) / (hd.ext - 1) : 0;
    }
    // members
    for (let k = 0; k < beams.length; k++) {
      const b = beams[k];
      b.lambda = 0;
      if (b.broken) continue;
      const a = b.a, c = b.b;
      const wa = w[a], wc = w[c], W = wa + wc;
      if (W === 0) continue;
      let dx = x[a] - x[c], dy = y[a] - y[c];
      const L = Math.sqrt(dx * dx + dy * dy);
      if (L < 1e-9) continue;
      const C = L - b.Lr;
      if (b.m.cable && C < 0) { b.slack = -C; continue; }
      b.slack = 0;
      dx /= L; dy /= L;
      const at = b.compl / H2, gm = b.gamma;
      let dv = dx * (x[a] - px[a] - x[c] + px[c]) + dy * (y[a] - py[a] - y[c] + py[c]);
      if (b.hyd) dv -= b.hyd.v * H; // a cylinder damps only what differs from its own motion
      let dl = (-C - gm * dv) / ((1 + gm) * W + at);
      if (b.hyd && Math.abs(dl) > b.slipF * H2) {
        // relief valve: the force stays at its limit and the piston slides; the rest of the
        // planned path continues from where the piston is
        dl = Math.sign(dl) * b.slipF * H2;
        const after = L + dl * W; // length after this correction
        const shift = (after - b.Lr) * 0.5;
        b.Lr += shift; b.hyd.from += shift; b.hyd.goal += shift;
        b.hyd.slipT = this.t; b.hyd.slip++;
      }
      b.lambda = dl;
      x[a] += wa * dx * dl; y[a] += wa * dy * dl;
      x[c] -= wc * dx * dl; y[c] -= wc * dy * dl;
    }
    // rigid joints
    const rots = this.rots;
    for (let k = 0; k < rots.length; k++) {
      const r = rots[k];
      r.lambda = 0;
      if (!r.on) continue;
      const p = r.p, q = r.q;
      const dx = x[q] - x[p], dy = y[q] - y[p], L2 = dx * dx + dy * dy;
      if (L2 < 1e-9) continue;
      const C = wrap(Math.atan2(dy, dx) - phi[p] - r.th0);
      const gx = -dy / L2, gy = dx / L2; // dθ/dq, dθ/dp = −that, dC/dφ = −1
      const W = (w[q] + w[p]) / L2 + iI[p];
      if (W === 0) continue;
      const at = r.compl / H2, gm = r.gamma;
      const dv = gx * (x[q] - px[q] - x[p] + px[p]) + gy * (y[q] - py[q] - y[p] + py[p]) - (phi[p] - pphi[p]);
      const dl = (-C - gm * dv) / ((1 + gm) * W + at);
      r.lambda = dl;
      x[q] += w[q] * gx * dl; y[q] += w[q] * gy * dl;
      x[p] -= w[p] * gx * dl; y[p] -= w[p] * gy * dl;
      phi[p] -= iI[p] * dl;
    }
    // locked split joints: a shear lock passes vertical forces between both halves, but no
    // pressure or pull along the bridge (like the centre lock of a real bascule bridge)
    for (const lk of this.locks) {
      if (!lk.on) continue;
      const a = lk.a, b = lk.b, W = w[a] + w[b];
      if (W === 0) continue;
      const e = lk.t == null ? 1 : Math.min(1, (this.t - lk.t) / 0.6); // the bolt slides in
      const k = ((y[a] - y[b]) / W) * e * e;
      y[a] -= w[a] * k; y[b] += w[b] * k;
    }
    // vehicles
    const vc = this.vcons;
    for (let k = 0; k < vc.length; k++) {
      const c = vc[k];
      const a = c.a, b = c.b, wa = w[a], wb = w[b], W = wa + wb;
      if (W === 0) continue;
      let dx = x[a] - x[b], dy = y[a] - y[b];
      const L = Math.sqrt(dx * dx + dy * dy);
      if (L < 1e-9) continue;
      dx /= L; dy /= L;
      const C = L - c.L0;
      const dv = dx * (x[a] - px[a] - x[b] + px[b]) + dy * (y[a] - py[a] - y[b] + py[b]);
      const dl = (-C - c.gamma * dv) / ((1 + c.gamma) * W + c.compl / H2);
      x[a] += wa * dx * dl; y[a] += wa * dy * dl;
      x[b] -= wb * dx * dl; y[b] -= wb * dy * dl;
    }
    // suspension sliders
    const su = this.susp;
    for (let k = 0; k < su.length; k++) {
      const c = su[k], wp = c.w, cp = c.c, W = w[wp] + w[cp];
      if (W === 0) continue;
      const bd = c.body;
      const ang = Math.atan2(y[bd.ib] - y[bd.ia], x[bd.ib] - x[bd.ia]) - bd.restAng;
      const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux; // body x axis and up axis
      // lengthwise: the wheel stays under its point
      let C = (x[wp] - x[cp]) * ux + (y[wp] - y[cp]) * uy;
      let dl = -C / (W + c.stiff / H2);
      x[wp] += w[wp] * ux * dl; y[wp] += w[wp] * uy * dl; x[cp] -= w[cp] * ux * dl; y[cp] -= w[cp] * uy * dl;
      // upwards: spring and damper around L0 below the point
      if (!c.grp) {
        C = (x[wp] - x[cp]) * nx + (y[wp] - y[cp]) * ny + c.L0;
        const dv = (x[wp] - px[wp] - x[cp] + px[cp]) * nx + (y[wp] - py[wp] - y[cp] + py[cp]) * ny;
        dl = (-C - c.gamma * dv) / ((1 + c.gamma) * W + c.compl / H2);
        x[wp] += w[wp] * nx * dl; y[wp] += w[wp] * ny * dl; x[cp] -= w[cp] * nx * dl; y[cp] -= w[cp] * ny * dl;
      } else if (c.grp[0] === c) {
        // a bogie: one spring on the mean deflection of its axles, the axles swing freely against each other
        const g = c.grp, m = g.length;
        let Cm = 0, dvm = 0, Wg = 0, kg = 0;
        for (const e of g) {
          Cm += (x[e.w] - x[e.c]) * nx + (y[e.w] - y[e.c]) * ny + e.L0;
          dvm += (x[e.w] - px[e.w] - x[e.c] + px[e.c]) * nx + (y[e.w] - py[e.w] - y[e.c] + py[e.c]) * ny;
          Wg += w[e.w] + w[e.c]; kg += e.k;
        }
        Cm /= m; dvm /= m; Wg /= m * m;
        if (Wg > 0) {
          const dg = (-Cm - c.gamma * dvm) / ((1 + c.gamma) * Wg + 1 / kg / H2) / m;
          for (const e of g) { x[e.w] += w[e.w] * nx * dg; y[e.w] += w[e.w] * ny * dg; x[e.c] -= w[e.c] * nx * dg; y[e.c] -= w[e.c] * ny * dg; }
        }
      }
      // bump stop and full extension
      C = (x[wp] - x[cp]) * nx + (y[wp] - y[cp]) * ny + c.L0;
      const over = C > c.L0 - 0.07 ? C - (c.L0 - 0.07) : C < -0.12 ? C + 0.12 : 0;
      if (over) { dl = -over / W; x[wp] += w[wp] * nx * dl; y[wp] += w[wp] * ny * dl; x[cp] -= w[cp] * nx * dl; y[cp] -= w[cp] * ny * dl; }
    }
    // contacts
    for (const wh of this.wheels) {
      wh.N = 0; wh.seg = null;
      if (w[wh.p] === 0) continue;
      this.contact(wh.p, wh.r, wh, 0);
    }
    for (const bp of this.bodyPts) if (w[bp.p] > 0) this.contact(bp.p, BODY_R, null, 0.6);
    for (let i = 0; i < n; i++) {
      const kd = this.kind[i];
      if ((kd === 0 || kd === 2) && w[i] > 0 && y[i] < this.terrain.topAt(x[i]) + 0.5) this.terrainContact(i, NODE_R, null, 0.7);
    }
    // velocities
    const iH = 1 / H;
    for (let i = 0; i < n; i++) {
      if (w[i] === 0) continue;
      vx[i] = (x[i] - px[i]) * iH; vy[i] = (y[i] - py[i]) * iH;
    }
    for (let i = 0; i < n; i++) if (iI[i] > 0) om[i] = (phi[i] - pphi[i]) * iH;
    this.stress();
  }

  // particle i (radius r) against the deck and the ground; wh: wheel record (frictionless
  // rolling, remembers the contact for traction), else sliding friction mu
  contact(i, r, wh, mu) {
    const { x, y } = this;
    if (y[i] - r < this.terrain.topAt(x[i]) + 0.6) this.terrainContact(i, r, wh, mu);
    const list = this.roadsNear(x[i]);
    for (let k = 0; k < list.length; k++) this.roadContact(i, r, list[k], wh, mu);
  }

  roadContact(i, r, b, wh, mu) {
    if (b.broken) return;
    const { x, y, px, py, w } = this;
    const A = b.a, Bq = b.b;
    if (A === i || Bq === i) return;
    const ax = x[A], ay = y[A], ex = x[Bq] - ax, ey = y[Bq] - ay;
    const L2 = ex * ex + ey * ey;
    if (L2 < 1e-9) return;
    const t = ((x[i] - ax) * ex + (y[i] - ay) * ey) / L2;
    if (t < -0.3 || t > 1.3) return;
    const L = Math.sqrt(L2);
    let nx, ny, d, tc;
    if (t > 0 && t < 1) {
      tc = t;
      nx = -ey / L; ny = ex / L;
      // which side was the particle on before this step? the deck pushes it back there
      const sp = (px[i] - px[A]) * nx + (py[i] - py[A]) * ny;
      if (sp < 0) { nx = -nx; ny = -ny; }
      d = (x[i] - ax) * nx + (y[i] - ay) * ny;
      if (wh) d -= this.curveOffset(b, t, L, nx, ny);
      if (d >= r || d < -r * 1.5) return;
    } else {
      tc = t <= 0 ? 0 : 1;
      const cx = ax + ex * tc, cy = ay + ey * tc;
      const dx = x[i] - cx, dy = y[i] - cy;
      d = Math.sqrt(dx * dx + dy * dy);
      if (d >= r || d < 1e-6) return;
      nx = dx / d; ny = dy / d;
    }
    const C = d - r;
    const wa = w[A] * (1 - tc) * (1 - tc), wb = w[Bq] * tc * tc;
    const W = w[i] + wa + wb;
    if (W === 0) return;
    const dl = -C / W;
    x[i] += w[i] * nx * dl; y[i] += w[i] * ny * dl;
    x[A] -= w[A] * (1 - tc) * nx * dl; y[A] -= w[A] * (1 - tc) * ny * dl;
    x[Bq] -= w[Bq] * tc * nx * dl; y[Bq] -= w[Bq] * tc * ny * dl;
    const F = dl / H2;
    // the deck bends between its nodes under its wheels; stress() adds them up
    b.wF[b.wn] = F; b.wT[b.wn] = tc; b.wn++; b.wL = L;
    if (wh) {
      if (F > wh.N) { wh.N = F; wh.seg = b; wh.tc = tc; wh.tx = ny; wh.ty = -nx; if (wh.tx < 0) { wh.tx = -wh.tx; wh.ty = -wh.ty; } wh.mu = (b.m.mu || 0.8) * this.ice; }
    } else if (mu > 0) this.friction(i, nx, ny, dl, mu, A, Bq, tc);
  }

  terrainContact(i, r, wh, mu) {
    const { x, y, px, py, w } = this;
    const segs = this.terrain.near(x[i]);
    for (let k = 0; k < segs.length; k++) {
      const s = segs[k];
      const t = ((x[i] - s.ax) * s.ex + (y[i] - s.ay) * s.ey) / s.L2;
      if (t < -0.3 || t > 1.3) continue;
      let nx, ny, d;
      if (t > 0 && t < 1) {
        nx = -s.ey / s.L; ny = s.ex / s.L;
        const sp = (px[i] - s.ax) * nx + (py[i] - s.ay) * ny;
        if (sp < -0.05) { nx = -nx; ny = -ny; }
        d = (x[i] - s.ax) * nx + (y[i] - s.ay) * ny;
        if (wh) d -= this.bankOffset(i);
        if (d >= r || d < -Math.max(2 * r, 0.35)) continue;
      } else {
        const tc = t <= 0 ? 0 : 1;
        const dx = x[i] - (s.ax + s.ex * tc), dy = y[i] - (s.ay + s.ey * tc);
        d = Math.sqrt(dx * dx + dy * dy);
        if (d >= r || d < 1e-6) continue;
        nx = dx / d; ny = dy / d;
      }
      const dl = r - d;
      x[i] += nx * dl; y[i] += ny * dl;
      if (wh) {
        const F = dl / (w[i] * H2);
        if (F > wh.N) { wh.N = F; wh.seg = null; wh.tc = 0; wh.tx = ny; wh.ty = -nx; if (wh.tx < 0) { wh.tx = -wh.tx; wh.ty = -wh.ty; } wh.mu = 0.85 * this.ice; }
      } else if (mu > 0) this.friction(i, nx, ny, dl / w[i], mu, -1, -1, 0);
    }
  }

  // Coulomb friction for sliding contacts: removes tangential motion up to mu × normal push
  friction(i, nx, ny, dl, mu, A, B, tc) {
    const { x, y, px, py, w } = this;
    let rx = x[i] - px[i], ry = y[i] - py[i];
    if (A >= 0) {
      rx -= (1 - tc) * (x[A] - px[A]) + tc * (x[B] - px[B]);
      ry -= (1 - tc) * (y[A] - py[A]) + tc * (y[B] - py[B]);
    }
    const tx = -ny, ty = nx;
    const dt = rx * tx + ry * ty;
    const lim = mu * Math.abs(dl) * w[i];
    const c = Math.abs(dt) <= lim ? dt : Math.sign(dt) * lim;
    x[i] -= c * tx; y[i] -= c * ty;
  }

  // forces, use and breaking of every member after a sub step
  stress() {
    const beams = this.beams;
    let breaks = null;
    for (let k = 0; k < beams.length; k++) {
      const b = beams[k];
      if (b.broken) { b.wn = 0; continue; }
      if (b.wn) { b.MlocAcc = spanMoment(b.wF, b.wT, b.wn, b.wL); b.wn = 0; }
      const Nraw = -b.lambda / H2;
      b.N += (Nraw - b.N) * FILTER;
      b.Mloc += (b.MlocAcc - b.Mloc) * FILTER;
      b.MlocAcc = 0;
      if (b.piece) { b.util = 0; continue; }
      let Ma = 0, Mb = 0;
      const ra = b.rots[0], rb = b.rots[1];
      if (ra && ra.on) { ra.M += (ra.lambda / H2 - ra.M) * FILTER; Ma = Math.abs(ra.M); }
      if (rb && rb.on) { rb.M += (rb.lambda / H2 - rb.M) * FILTER; Mb = Math.abs(rb.M); }
      const lim = b.N >= 0 ? b.Tlim : b.Clim;
      const uN = lim > 0 ? Math.abs(b.N) / lim : 0;
      const Mm = b.m.Mmax;
      // joints against the joint capacity, the span of a deck member against its own
      const uJ = Mm > 0 ? Math.max(Ma, Mb) / Mm : 0, uS = b.Mloc > 0 ? b.Mloc / (b.m.Mspan || Mm) : 0;
      const uM = Math.max(uJ, uS);
      b.uN = uN; b.uM = uM;
      // plastic interaction (N/Np)² + M/Mp = 1, as the load factor that reaches it: pure
      // axial force or pure bending give exactly their own share
      b.util = uM > 0 ? (uM + Math.sqrt(uM * uM + 4 * uN * uN)) / 2 : uN;
      if (b.util > b.peak) b.peak = b.util;
      if (b.util > this.maxUtil && this.t > 0.05) { this.maxUtil = b.util; this.maxAt = b.id; }
      if (b.util > 1) {
        let mode;
        if (uM > uN) mode = uS >= uJ ? 'bend' : Ma >= Mb ? 'enda' : 'endb';
        else mode = b.N >= 0 ? 'tension' : b.Clim < b.m.C - 1 ? 'buckle' : 'crush';
        (breaks || (breaks = [])).push([b, mode]);
      }
    }
    if (breaks) for (const [b, mode] of breaks) this.breakBeam(b, mode);
  }

  breakBeam(b, mode) {
    if (b.broken) return;
    const { x, y, vx, vy } = this;
    b.broken = true;
    for (const r of b.rots) if (r) r.on = false;
    const mx = (x[b.a] + x[b.b]) / 2, my = (y[b.a] + y[b.b]) / 2;
    const info = { type: 'break', id: b.id, mat: b.mat, x: mx, y: my, L: b.L0, mode, N: b.N, lim: b.N >= 0 ? b.Tlim : b.Clim, M: mode === 'bend' ? b.Mloc : Math.max(Math.abs(b.rots[0]?.M || 0), Math.abs(b.rots[1]?.M || 0)), Mmax: mode === 'bend' ? b.m.Mspan || b.m.Mmax : b.m.Mmax, u: b.util, t: this.t };
    this.events.push(info);
    this.breaks++;
    if (!this.firstFail) this.firstFail = info;
    const avx = (vx[b.a] + vx[b.b]) / 2, avy = (vy[b.a] + vy[b.b]) / 2;
    const q = b.mass / 4;
    if (mode === 'enda' || mode === 'endb') {
      // the member tears off at one end and hangs from the other
      const free = mode === 'enda' ? b.a : b.b, keep = mode === 'enda' ? b.b : b.a;
      const p = this.add(x[free], y[free], b.mass / 2, 2);
      this.vx[p] = vx[free]; this.vy[p] = vy[free];
      this.addMass(free, -b.mass / 2);
      const piece = new SBeam(b.id, b.mat, p, keep, b.Lr, true);
      piece.gamma = b.gamma; piece.parent = b; piece.end = mode === 'enda' ? 0 : 1;
      this.beams.push(piece);
    } else {
      const p1 = this.add(mx, my, q, 2), p2 = this.add(mx, my, q, 2);
      this.vx[p1] = this.vx[p2] = avx; this.vy[p1] = this.vy[p2] = avy;
      this.addMass(b.a, -q); this.addMass(b.b, -q);
      const h1 = new SBeam(b.id, b.mat, b.a, p1, b.Lr / 2, true), h2 = new SBeam(b.id, b.mat, p2, b.b, b.Lr / 2, true);
      h1.gamma = h2.gamma = b.gamma; h1.parent = h2.parent = b; h1.half = 0; h2.half = 1;
      this.beams.push(h1, h2);
    }
  }

  // ---------- after each frame ----------
  frameChecks() {
    const t = this.t;
    // vehicles that left the scene stop being simulated, also after the result
    for (const v of this.vehicles) {
      if (v.state !== 'arrived') continue;
      if (this.vehicleSpan(v)[0] > this.goalX + 45) { v.state = 'done'; this.setActive(v, false); }
    }
    if (this.status !== 'running') return;
    // ships passing under the bridge
    for (const sh of this.ships) {
      const w0 = sh.t0 + (sh.t1 - sh.t0) * 0.35, w1 = sh.t0 + (sh.t1 - sh.t0) * 0.65;
      if (t < w0 || t > w1 || sh.hit) continue;
      const rect = [sh.x0, (this.waterY ?? -50) - 1, sh.x1, sh.top];
      for (const b of this.beams) {
        if (b.broken) continue;
        if (segHitsRect(this.x[b.a], this.y[b.a], this.x[b.b], this.y[b.b], rect)) { sh.hit = true; this.events.push({ type: 'shipHit', x: (sh.x0 + sh.x1) / 2, y: sh.top }); this.fail('ship', 'Das Schiff hat die Brücke gerammt. Die Durchfahrt war nicht frei.'); return; }
      }
    }
    for (const z of this.level.noGo || []) {
      if (!z.sim) continue;
      for (const b of this.beams) {
        if (b.broken) continue;
        if (segHitsRect(this.x[b.a], this.y[b.a], this.x[b.b], this.y[b.b], z.r)) { this.fail('nogo', `${z.label || 'Hindernis'} berührt. Die Brücke darf diesen Bereich nicht erreichen.`); return; }
      }
    }
    let arrived = 0;
    for (const v of this.vehicles) {
      if (v.state === 'queued') continue;
      if (v.state === 'done') { arrived++; continue; }
      const [rear] = this.vehicleSpan(v);
      if (v.state === 'driving' && rear > this.goalX) { v.state = 'arrived'; this.events.push({ type: 'arrive', v: v.idx }); }
      if (v.state === 'arrived') { arrived++; continue; }
      // trouble
      let low = Infinity;
      for (const p of v.parts) if (this.y[p] < low) low = this.y[p];
      if (this.waterY != null && low < this.waterY - 0.4) { v.state = 'fail'; this.events.push({ type: 'splash', v: v.idx, x: this.x[v.parts[0]], y: this.waterY }); this.fail('water', `${v.def.name} ist ins Wasser gestürzt.`); continue; }
      if (low < this.fallY) { v.state = 'fail'; this.events.push({ type: 'crash', v: v.idx }); this.fail('fall', `${v.def.name} ist abgestürzt.`); continue; }
      const b0 = v.bodies[0];
      const ra = b0.pts[0], fa = b0.chassis[b0.chassis.length - 1];
      const ang = wrap(Math.atan2(this.y[fa] - this.y[ra], this.x[fa] - this.x[ra]) - b0.restAng);
      v.flipT = Math.abs(ang) > 1.25 ? v.flipT + STEP : 0;
      if (v.flipT > 0.8) { v.state = 'fail'; this.fail('flip', `${v.def.name} hat sich überschlagen.`); continue; }
      v.slowT = !v.waiting && !v.queued && Math.abs(v.speed) < 0.3 ? v.slowT + STEP : 0;
      if (v.slowT > 6) { v.state = 'fail'; this.fail('stuck', `${v.def.name} kommt nicht mehr weiter.`); continue; }
    }
    if (this.status !== 'running') return;
    if (this.vehicles.length && arrived === this.vehicles.length) { this.status = 'success'; this.endT = t; this.events.push({ type: 'success' }); return; }
    if (t > this.timeLimit && this.vehicles.length) this.fail('time', 'Die Zeit ist abgelaufen: Nicht alle Fahrzeuge haben das Ziel erreicht.');
  }

  fail(code, text) {
    if (this.status !== 'running') return;
    this.status = 'fail'; this.reason = { code, text }; this.endT = this.t;
    this.events.push({ type: 'fail', code, text });
  }

  // ---------- for the renderer and the result ----------
  // pose of a vehicle body: position of its reference point and angle
  bodyPose(v, k) {
    const body = v.bodies[k];
    const ia = body.ia, ib = body.ib, ra = body.rest[0];
    const ang = Math.atan2(this.y[ib] - this.y[ia], this.x[ib] - this.x[ia]) - body.restAng;
    const c = Math.cos(ang), s = Math.sin(ang);
    // where the body's origin (0, 0) of the rest frame is now
    const ox = this.x[ia] - (ra[0] * c - ra[1] * s), oy = this.y[ia] - (ra[0] * s + ra[1] * c);
    return { x: ox, y: oy, a: ang };
  }

  result() {
    const arrived = this.vehicles.filter((v) => v.state === 'arrived' || v.state === 'done').length;
    return {
      success: this.status === 'success', reason: this.reason, arrived, total: this.vehicles.length,
      maxUtil: this.maxUtil, maxAt: this.maxAt, firstFail: this.firstFail, breaks: this.breaks, t: this.t,
    };
  }

  // run without drawing until the outcome is clear (tests, checks)
  static run(level, design, opts = {}) {
    const s = new Sim(level, design, opts);
    const maxT = opts.maxT || s.timeLimit + 2;
    while (s.status === 'running' && s.t < maxT) s.step();
    return s;
  }
}

export { isAnchor };
