// Pinball physics. Table units are millimetres (ball radius 13.5 mm, playfield about
// 540 x 1080), time in seconds. The world runs in fixed ticks of 1/120 s, each split into
// substeps so that no ball moves more than a few millimetres between two collision checks:
// fast balls cannot pass through thin walls or flippers. Free of DOM and canvas, so the
// same code runs in the game and in the Node tests.
//
// Static geometry is made of segments and circles. Flippers, the plunger and moving targets
// are kinematic bodies: their surface velocity enters every contact, so a flipper that is
// still swinging hits the ball harder than one that is already up. Ramps are separate
// layers: a ball on a ramp only touches the ramp's own walls and is slowed or sped up by the
// ramp's height profile.

export const BALL_R = 13.5;
export const TICK = 1 / 120;
export const G_TRUE = 9810; // mm/s², used for ramp slopes
const SLOP = 0.02;

// materials: restitution at speed, friction, how it sounds
export const MATS = {
  rubber: { e: 0.78, mu: 0.55, snd: 'rubber' },
  post: { e: 0.82, mu: 0.45, snd: 'rubber' },
  metal: { e: 0.32, mu: 0.08, snd: 'metal' },
  wood: { e: 0.45, mu: 0.25, snd: 'wood' },
  plastic: { e: 0.5, mu: 0.18, snd: 'plastic' },
  flipper: { e: 0.58, mu: 0.42, snd: 'flipper' },
  target: { e: 0.42, mu: 0.2, snd: 'target' },
  bumper: { e: 0.55, mu: 0.15, snd: 'bumper' },
  plunger: { e: 0.05, mu: 0.3, snd: 'metal' },
  gate: { e: 0.25, mu: 0.1, snd: 'metal' },
};

// restitution falls off for slow contacts so resting balls do not jitter
function restitution(m, vn) {
  if (vn < 30) return 0;
  if (vn < 180) return m.e * (vn - 30) / 150;
  return m.e;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// closest point on segment a-b to p: returns t in 0..1
function segT(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return 0;
  return clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
}

// does the path p0 -> p1 cross segment a-b?
function crosses(p0x, p0y, p1x, p1y, ax, ay, bx, by) {
  const d1 = (bx - ax) * (p0y - ay) - (by - ay) * (p0x - ax);
  const d2 = (bx - ax) * (p1y - ay) - (by - ay) * (p1x - ax);
  if ((d1 > 0 && d2 > 0) || (d1 < 0 && d2 < 0) || d1 === d2) return false;
  const e1 = (p1x - p0x) * (ay - p0y) - (p1y - p0y) * (ax - p0x);
  const e2 = (p1x - p0x) * (by - p0y) - (p1y - p0y) * (bx - p0x);
  if ((e1 > 0 && e2 > 0) || (e1 < 0 && e2 < 0)) return false;
  return true;
}
const along = (mx, my, d) => (!d ? 1 : mx * d[0] + my * d[1] >= 0 ? 1 : -1);

export class Ball {
  constructor(id, x, y) {
    this.id = id;
    this.x = x; this.y = y; this.px = x; this.py = y; // previous tick, for drawing
    this.vx = 0; this.vy = 0;
    this.w = 0; // spin about the vertical axis (rad/s)
    this.layer = 1; // bit mask: 1 playfield, 2.. ramps
    this.ramp = null; // ramp object while on a ramp
    this.h = 0; this.ph = 0; // height above the playfield (ramps), for drawing
    this.held = null; // { kind, obj, t } while a saucer, lock or kickback holds it
    this.q = [0, 0, 0, 1]; // orientation for the drawn texture (quaternion)
    this.still = 0; // seconds without real movement (stuck detection)
    this.anchorX = x; this.anchorY = y;
    this.inside = new Set(); // triggers the ball is inside
    this.cool = new Map(); // element id -> time of the last scored hit
    this.age = 0;
    this.lastTouch = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
}

// --------------------------------------------------------------------------------------
// Flipper: a tapered capsule (pivot circle r1, tip circle r2, tangent lines between) that
// rotates about its pivot. Driven like a solenoid: strong angular acceleration up to a top
// speed, a weaker spring back.
export class Flipper {
  constructor(o) {
    this.id = o.id;
    this.x = o.x; this.y = o.y; this.len = o.len || 76; this.r1 = o.r1 || 12; this.r2 = o.r2 || 6.2;
    this.rest = o.rest; this.up = o.up; // angles (rad), y down
    this.dir = Math.sign(this.up - this.rest); // +1 or -1
    this.a = this.rest; this.pa = this.rest; this.w = 0;
    this.on = false;
    this.wMax = o.wMax || 30; this.acc = o.acc || 2600; this.back = o.back || 1700; this.wBack = o.wBack || 22;
    this.mat = MATS.flipper;
    this.enabled = true;
    // side normal of the tapered body in local coordinates (pivot at origin, tip at (len, 0))
    this.ss = (this.r1 - this.r2) / this.len; this.cc = Math.sqrt(Math.max(0, 1 - this.ss * this.ss));
  }
  step(h) {
    this.pa = this.a;
    const want = this.on && this.enabled;
    if (want) {
      this.w += this.dir * this.acc * h;
      if (Math.abs(this.w) > this.wMax) this.w = this.dir * this.wMax;
      if (this.w * this.dir < 0) this.w += this.dir * this.acc * h; // brake a return swing fast
    } else {
      this.w -= this.dir * this.back * h;
      if (Math.abs(this.w) > this.wBack && this.w * this.dir < 0) this.w = -this.dir * this.wBack;
    }
    this.a += this.w * h;
    // end stops
    if ((this.a - this.up) * this.dir >= 0) { this.a = this.up; if (this.w * this.dir > 0) this.w = 0; }
    if ((this.a - this.rest) * this.dir <= 0) { this.a = this.rest; if (this.w * this.dir < 0) this.w = 0; }
  }
  // fraction of the stroke, 0 at rest, 1 up
  get lift() { return (this.a - this.rest) / (this.up - this.rest); }
  // contact of a circle (px, py, r) with the flipper: { nx, ny, depth } in world space or
  // null. Exact signed distance to the tapered capsule (convex hull of the two circles).
  contact(px, py, r) {
    const dx = px - this.x, dy = py - this.y;
    if (dx * dx + dy * dy > (this.len + this.r1 + r + 4) ** 2) return null;
    const ca = Math.cos(this.a), sa = Math.sin(this.a);
    const lx = dx * ca + dy * sa, ly0 = -dx * sa + dy * ca;
    const sg = ly0 < 0 ? -1 : 1, ly = ly0 * sg;
    const k = lx * this.cc - ly * this.ss;
    let nx, ny, sd;
    if (k < 0) { const d = Math.hypot(lx, ly) || 1e-6; nx = lx / d; ny = ly / d; sd = d - this.r1; }
    else if (k > this.len * this.cc) { const ex = lx - this.len, d = Math.hypot(ex, ly) || 1e-6; nx = ex / d; ny = ly / d; sd = d - this.r2; }
    else { nx = this.ss; ny = this.cc; sd = lx * nx + ly * ny - this.r1; }
    if (sd >= r) return null;
    ny *= sg;
    return { nx: nx * ca - ny * sa, ny: nx * sa + ny * ca, depth: r - sd };
  }
  // velocity of the flipper surface at world point (x, y)
  surfVel(x, y) { return [-this.w * (y - this.y), this.w * (x - this.x)]; }
}

// --------------------------------------------------------------------------------------
// Plunger: a flat tip in the shooter lane. Pulling moves it down; releasing lets the spring
// drive it up with a speed that grows with the pull.
export class Plunger {
  constructor(o) {
    this.x0 = o.x0; this.x1 = o.x1; this.y = o.y; this.rest = o.y; this.travel = o.travel || 64;
    this.vMax = o.vMax || 2900; this.v = 0; this.pull = 0; this.charging = false; this.firing = false;
    this.mat = MATS.plunger;
  }
  step(h, want) {
    if (want != null) {
      this.charging = true; this.firing = false;
      this.pull += (clamp(want, 0, 1) - this.pull) * Math.min(1, h * 14);
      this.v = 0;
    } else if (this.charging) {
      this.charging = false;
      if (this.pull > 0.04) { this.firing = true; this.fireV = -this.vMax * Math.pow(this.pull, 0.85); this.v = this.fireV; }
      else this.pull = 0;
    }
    const prevY = this.y;
    if (this.firing) {
      this.y += this.v * h;
      if (this.y <= this.rest) { this.y = this.rest; this.firing = false; this.pull = 0; }
    } else {
      this.y = this.rest + this.pull * this.travel;
    }
    this.vy = (this.y - prevY) / h;
  }
}

// --------------------------------------------------------------------------------------
// The world: compiled table geometry, balls and kinematic bodies.
export class World {
  constructor(table) {
    this.T = table;
    this.W = table.W; this.H = table.H;
    this.g = table.gravity || 1300;
    this.segs = []; this.circles = []; this.triggers = []; this.saucers = [];
    this.magnets = []; this.movers = []; this.ramps = [];
    this.flippers = [];
    this.balls = [];
    this.events = [];
    this.t = 0;
    this.nextBall = 1;
    this.byId = new Map();
    this.nudgeX = 0; this.nudgeY = 0; // table offset for drawing
    this.compile(table);
  }

  emit(e) { e.t = this.t; this.events.push(e); }

  // ---------- building ----------
  addSeg(ax, ay, bx, by, o = {}) {
    const s = {
      kind: o.kind || 'wall', id: o.id || null, ax, ay, bx, by, mat: MATS[o.mat || 'wood'] || MATS.wood,
      mask: o.mask ?? 1, enabled: o.enabled !== false, oneWay: o.oneWay || 0, el: o.el || null,
      kick: o.kick || 0, minV: o.minV || 0,
    };
    const l = Math.hypot(bx - ax, by - ay) || 1;
    s.nx = -(by - ay) / l; s.ny = (bx - ax) / l; // left normal of a->b (y down: points "right" of travel)
    this.segs.push(s);
    return s;
  }
  addPoly(pts, o = {}) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) out.push(this.addSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], o));
    if (o.closed && pts.length > 2) out.push(this.addSeg(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1], o));
    return out;
  }
  addCircle(x, y, r, o = {}) {
    const c = { kind: o.kind || 'post', id: o.id || null, x, y, r, mat: MATS[o.mat || 'post'] || MATS.post, mask: o.mask ?? 1, enabled: o.enabled !== false, el: o.el || null, kick: o.kick || 0 };
    this.circles.push(c);
    return c;
  }

  compile(T) {
    for (const w of T.walls || []) {
      if (w.circle) this.addCircle(w.x, w.y, w.r, { mat: w.mat || 'post', mask: w.mask ?? 1, id: w.id, el: w });
      else w.segs = this.addPoly(w.pts, { mat: w.mat, mask: w.mask ?? 1, closed: w.closed, id: w.id, el: w, enabled: w.enabled });
    }
    for (const p of T.posts || []) { p.body = this.addCircle(p.x, p.y, p.r || 6, { mat: p.mat || 'post', mask: p.mask ?? 1, id: p.id, el: p, enabled: p.enabled !== false }); if (p.id) this.byId.set(p.id, p); }
    for (const b of T.bumpers || []) {
      b.body = this.addCircle(b.x, b.y, b.r, { kind: 'bumper', mat: 'bumper', id: b.id, el: b, kick: b.kick || 1500, mask: b.mask ?? 1 });
      b.flash = 0; this.byId.set(b.id, b);
    }
    for (const s of T.slings || []) {
      // s.pts: closed triangle; s.face: index of the kicking side
      s.segs = [];
      for (let i = 0; i < s.pts.length; i++) {
        const a = s.pts[i], b = s.pts[(i + 1) % s.pts.length];
        const face = i === s.face;
        s.segs.push(this.addSeg(a[0], a[1], b[0], b[1], { kind: face ? 'sling' : 'wall', mat: face ? 'rubber' : 'rubber', id: s.id, el: s, kick: face ? s.kick || 950 : 0, minV: face ? 160 : 0, mask: 1 }));
      }
      for (const p of s.pts) this.addCircle(p[0], p[1], 3, { mat: 'rubber', el: s });
      s.flash = 0; this.byId.set(s.id, s);
    }
    for (const t of T.targets || []) {
      t.seg = this.addSeg(t.a[0], t.a[1], t.b[0], t.b[1], { kind: t.drop ? 'drop' : 'target', mat: 'target', id: t.id, el: t, mask: t.mask ?? 1 });
      // targets are hit from the front only: back side handled by a wall in the table if needed
      t.down = false; t.flash = 0; this.byId.set(t.id, t);
    }
    for (const g of T.gates || []) {
      g.seg = this.addSeg(g.a[0], g.a[1], g.b[0], g.b[1], { kind: 'gate', mat: 'gate', id: g.id, el: g, oneWay: g.oneWay ?? 1, mask: g.mask ?? 1, enabled: g.enabled !== false });
      g.swing = 0; this.byId.set(g.id, g);
    }
    for (const d of T.doors || []) {
      d.segs = this.addPoly(d.pts, { kind: 'door', mat: d.mat || 'wood', id: d.id, el: d, mask: d.mask ?? 1, enabled: d.closed !== false });
      d.open = d.closed === false ? 1 : 0; d.want = d.open; this.byId.set(d.id, d);
    }
    for (const r of T.rollovers || []) this.addTrigger({ kind: 'rollover', id: r.id, el: r, x: r.x, y: r.y, r: r.r || 12, mask: r.mask ?? 1 });
    for (const s of T.spinners || []) { s.ang = 0; s.w = 0; this.addTrigger({ kind: 'spinner', id: s.id, el: s, a: s.a, b: s.b, mask: s.mask ?? 1 }); this.byId.set(s.id, s); }
    for (const s of T.sensors || []) this.addTrigger({ kind: 'sensor', id: s.id, el: s, a: s.a, b: s.b, dir: s.dir || 0, mask: s.mask ?? 1 });
    for (const s of T.saucers || []) { s.t = 0; s.flash = 0; this.saucers.push(s); this.byId.set(s.id, s); }
    for (const m of T.magnets || []) { m.on = m.on ?? false; m.level = m.on ? 1 : 0; this.magnets.push(m); this.byId.set(m.id, m); }
    for (const k of T.kickbacks || []) { k.lit = false; this.addTrigger({ kind: 'kickback', id: k.id, el: k, a: k.a, b: k.b, mask: 1 }); this.byId.set(k.id, k); }
    for (const m of T.movers || []) {
      m.t = 0; m.pos = 0;
      if (m.circle) { m.body = this.addCircle(m.x, m.y, m.r, { kind: m.kind || 'mover', mat: m.mat || 'target', id: m.id, el: m }); m.body.dyn = true; }
      else { m.segs = this.addPoly(m.pts, { kind: m.kind || 'mover', mat: m.mat || 'target', id: m.id, el: m, closed: m.closed }); for (const x of m.segs) x.dyn = true; }
      m.base = m.circle ? [m.x, m.y] : m.pts.map((p) => p.slice());
      m.vx = 0; m.vy = 0; m.dx = 0; m.dy = 0; m.flash = 0;
      this.movers.push(m); this.byId.set(m.id, m);
    }
    for (const r of T.ramps || []) this.addRamp(r);
    for (const f of T.flippers || []) { const fl = new Flipper(f); fl.def = f; this.flippers.push(fl); this.byId.set(f.id, fl); }
    if (T.plunger) this.plunger = new Plunger(T.plunger);
    this.drainY = T.drainY || T.H - 40;
    this.buildGrid();
  }

  addTrigger(t) {
    if (t.a) { t.ax = t.a[0]; t.ay = t.a[1]; t.bx = t.b[0]; t.by = t.b[1]; }
    this.triggers.push(t);
    if (t.id) this.byId.set(t.id, t.el || t);
    return t;
  }

  // Ramps: walls on their own layer, a sensor across the mouth that lifts the ball onto the
  // ramp, a height profile along the centre line and an exit where the ball drops back.
  addRamp(r) {
    r.mask = r.layer; // layer bit
    r.cum = [0];
    for (let i = 1; i < r.path.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]));
    r.len = r.cum[r.cum.length - 1];
    for (const w of r.walls) this.addPoly(w, { mat: r.mat || 'metal', mask: r.layer });
    for (const w of r.mouthWalls || []) this.addPoly(w, { mat: r.mat || 'metal', mask: 1 | r.layer });
    // entry: crossing the mouth line in direction r.entryDir moves the ball onto the ramp
    this.addTrigger({ kind: 'rampEntry', id: r.id + ':in', el: r, a: r.entry[0], b: r.entry[1], mask: 1 | r.layer });
    this.addTrigger({ kind: 'rampExit', id: r.id + ':out', el: r, a: r.exit[0], b: r.exit[1], mask: r.layer });
    if (r.made) this.addTrigger({ kind: 'rampMade', id: r.id + ':made', el: r, a: r.made[0], b: r.made[1], mask: r.layer });
    r.flash = 0;
    this.ramps.push(r);
    this.byId.set(r.id, r);
  }

  // position along the ramp: { s, tx, ty, slope, h }
  rampAt(r, x, y) {
    let best = 1e18, bi = 0, bt = 0;
    for (let i = 0; i < r.path.length - 1; i++) {
      const a = r.path[i], b = r.path[i + 1];
      const t = segT(x, y, a[0], a[1], b[0], b[1]);
      const qx = a[0] + (b[0] - a[0]) * t, qy = a[1] + (b[1] - a[1]) * t;
      const d = (x - qx) ** 2 + (y - qy) ** 2;
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const a = r.path[bi], b = r.path[bi + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const s = r.cum[bi] + bt * l;
    return { s, tx: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l, h: this.rampH(r, s), slope: (this.rampH(r, s + 2) - this.rampH(r, s - 2)) / 4 };
  }
  // height profile: list of [s fraction, height]
  rampH(r, s) {
    const p = r.profile, f = clamp(s / r.len, 0, 1);
    for (let i = 1; i < p.length; i++) {
      if (f <= p[i][0]) {
        const k = (f - p[i - 1][0]) / ((p[i][0] - p[i - 1][0]) || 1);
        const sm = k * k * (3 - 2 * k);
        return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * sm;
      }
    }
    return p[p.length - 1][1];
  }

  // spatial grid for static segments and circles
  buildGrid() {
    const C = (this.cell = 48);
    this.gw = Math.ceil((this.W + 200) / C); this.gh = Math.ceil((this.H + 200) / C);
    this.grid = Array.from({ length: this.gw * this.gh }, () => []);
    const put = (x0, y0, x1, y1, item) => {
      const pad = BALL_R + 6;
      const cx0 = clamp(Math.floor((Math.min(x0, x1) - pad + 100) / C), 0, this.gw - 1), cx1 = clamp(Math.floor((Math.max(x0, x1) + pad + 100) / C), 0, this.gw - 1);
      const cy0 = clamp(Math.floor((Math.min(y0, y1) - pad + 100) / C), 0, this.gh - 1), cy1 = clamp(Math.floor((Math.max(y0, y1) + pad + 100) / C), 0, this.gh - 1);
      for (let y = cy0; y <= cy1; y++) for (let x = cx0; x <= cx1; x++) this.grid[y * this.gw + x].push(item);
    };
    for (const s of this.segs) if (!s.dyn) put(s.ax, s.ay, s.bx, s.by, s);
    for (const c of this.circles) if (!c.dyn) put(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r, c);
  }
  near(x, y) {
    const C = this.cell;
    const gx = clamp(Math.floor((x + 100) / C), 0, this.gw - 1), gy = clamp(Math.floor((y + 100) / C), 0, this.gh - 1);
    return this.grid[gy * this.gw + gx];
  }

  // ---------- balls ----------
  addBall(x, y, vx = 0, vy = 0) {
    const b = new Ball(this.nextBall++, x, y);
    b.vx = vx; b.vy = vy;
    this.balls.push(b);
    return b;
  }
  removeBall(b) { const i = this.balls.indexOf(b); if (i >= 0) this.balls.splice(i, 1); }

  // ---------- simulation ----------
  // inp: { L, R, (other flipper ids): bool, plunge: null | 0..1 }
  tick(inp) {
    for (const b of this.balls) { b.px = b.x; b.py = b.y; b.ph = b.h; }
    for (const f of this.flippers) f.pa0 = f.a;
    if (this.plunger) this.plunger.py0 = this.plunger.y;
    for (const m of this.movers) { m.p0x = m.dx; m.p0y = m.dy; }
    for (const f of this.flippers) f.on = !!inp[f.id];
    // number of substeps from the fastest thing on the table
    let vmax = 0;
    for (const b of this.balls) vmax = Math.max(vmax, b.speed);
    let kin = 0;
    for (const f of this.flippers) if (f.w || f.on !== (f.a === f.up)) kin = Math.max(kin, f.wMax * (f.len + f.r2));
    if (this.plunger && (this.plunger.firing || this.plunger.charging)) kin = Math.max(kin, this.plunger.vMax);
    const n = clamp(Math.ceil(((vmax + kin) * TICK) / 3.2), 4, 40);
    const h = TICK / n;
    for (let i = 0; i < n; i++) this.substep(h, inp, i === 0);
    this.t += TICK;
    // per tick bookkeeping
    for (const b of this.balls) this.watch(b);
    this.decay(TICK);
  }

  substep(h, inp, first) {
    for (const f of this.flippers) f.step(h);
    if (this.plunger) this.plunger.step(h, inp.plunge);
    for (const m of this.movers) this.moveMover(m, h);
    for (const b of this.balls) {
      if (b.held) continue;
      this.integrate(b, h);
    }
    for (const b of this.balls) if (!b.held) this.collide(b, h);
    this.ballBall();
    for (const b of this.balls) if (!b.held) this.triggersFor(b, first);
  }

  integrate(b, h) {
    b.qx = b.x; b.qy = b.y; // position at the start of the substep (trigger crossing)
    let ax = 0, ay = this.g;
    // ramps: the height profile adds the slope of the ramp along its centre line
    if (b.ramp) {
      const R = this.rampAt(b.ramp, b.x, b.y);
      b.h = R.h; b.rampS = R.s;
      const a = -G_TRUE * R.slope * (b.ramp.slopeK ?? 1);
      ax += R.tx * a; ay += R.ty * a;
      // wire and plastic ramps roll a little rougher than the playfield
      ax -= b.vx * (b.ramp.drag ?? 0.5); ay -= b.vy * (b.ramp.drag ?? 0.5);
    } else b.h = 0;
    // magnets
    for (const m of this.magnets) {
      if (!m.level || !(b.layer & 1)) continue;
      const dx = m.x - b.x, dy = m.y - b.y, d = Math.hypot(dx, dy);
      if (d < m.r && d > 0.5) {
        const k = m.strength * m.level * (1 - d / m.r) ** 0.5;
        ax += (dx / d) * k; ay += (dy / d) * k;
        // a held magnet also brakes the ball near its centre
        if (m.hold && d < 18) { b.vx *= 1 - Math.min(1, h * 8); b.vy *= 1 - Math.min(1, h * 8); }
      }
    }
    // saucers: a small dish pulls the ball towards the hole
    for (const s of this.saucers) {
      if (s.enabled === false || s.dish === 0) continue;
      if (s.mask && !(b.layer & s.mask)) continue;
      if (!(b.layer & 1) && !s.mask) continue;
      const dx = s.x - b.x, dy = s.y - b.y, d = Math.hypot(dx, dy), R = s.dish || 22;
      if (d < R && d > 0.3 && !(b.ignoreSaucer > this.t)) { const k = (s.pull || 2600) * (1 - d / R); ax += (dx / d) * k; ay += (dy / d) * k; }
    }
    b.vx += ax * h; b.vy += ay * h;
    // rolling resistance and a little air
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const dec = Math.min(sp, (36 + sp * 0.03) * h);
      b.vx -= (b.vx / sp) * dec; b.vy -= (b.vy / sp) * dec;
    }
    if (sp > 7000) { b.vx *= 7000 / sp; b.vy *= 7000 / sp; }
    b.w *= Math.exp(-h * 1.6);
    b.x += b.vx * h; b.y += b.vy * h;
    // texture rolls with the travel
    const dist = Math.hypot(b.vx, b.vy) * h;
    if (dist > 1e-4) rollQ(b.q, b.vy / (sp || 1), -b.vx / (sp || 1), dist / BALL_R);
  }

  // all contacts of one ball, resolved one after the other (two passes)
  collide(b, h) {
    for (let pass = 0; pass < 2; pass++) {
      let any = false;
      const cand = this.near(b.x, b.y);
      for (const s of cand) {
        if (!s.enabled || !(s.mask & b.layer)) continue;
        if (s.ax !== undefined) any = this.segContact(b, s, 0, 0) || any;
        else any = this.circleContact(b, s, 0, 0) || any;
      }
      for (const m of this.movers) {
        if (!((m.mask ?? 1) & b.layer)) continue;
        if (m.body) any = this.circleContact(b, m.body, m.vx, m.vy) || any;
        else for (const s of m.segs) any = this.segContact(b, s, m.vx, m.vy) || any;
      }
      for (const f of this.flippers) {
        if (!(b.layer & 1)) continue;
        const c = f.contact(b.x, b.y, BALL_R);
        if (c) {
          const px = b.x - c.nx * BALL_R, py = b.y - c.ny * BALL_R;
          const [svx, svy] = f.surfVel(px, py);
          this.resolve(b, c.nx, c.ny, c.depth, svx, svy, f.mat, { kind: 'flipper', id: f.id, el: f });
          any = true;
        }
      }
      const P = this.plunger;
      if (P && (b.layer & 1) && b.x > P.x0 && b.x < P.x1) {
        const d = P.y - b.y;
        if (d < BALL_R && d > -BALL_R * 0.6) {
          this.resolve(b, 0, -1, BALL_R - d, 0, P.vy || 0, P.mat, { kind: 'plunger', id: 'plunger' });
          any = true;
        }
      }
      if (!any) break;
    }
  }

  segContact(b, s, svx, svy) {
    const t = segT(b.x, b.y, s.ax, s.ay, s.bx, s.by);
    const qx = s.ax + (s.bx - s.ax) * t, qy = s.ay + (s.by - s.ay) * t;
    let dx = b.x - qx, dy = b.y - qy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= BALL_R * BALL_R) return false;
    let d = Math.sqrt(d2);
    if (s.oneWay) {
      // one-way gate: blocks only balls coming from the side opposite to its normal * oneWay
      // oneWay +1: balls may travel along the normal (left of a->b), -1: against it
      const side0 = ((b.qx ?? b.px) - s.ax) * s.nx + ((b.qy ?? b.py) - s.ay) * s.ny;
      if (side0 * s.oneWay < BALL_R - 1) { if (s.el) s.el.swing = 1; return false; }
    }
    let nx, ny;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { nx = s.nx; ny = s.ny; d = 0; }
    // never push a ball through a wall: use the side the ball came from
    const prevSide = ((b.qx ?? b.px) - s.ax) * s.nx + ((b.qy ?? b.py) - s.ay) * s.ny;
    if (t > 0 && t < 1 && prevSide * (nx * s.nx + ny * s.ny) < 0 && Math.abs(prevSide) > 0.5) { nx = -nx; ny = -ny; d = -d; }
    this.resolve(b, nx, ny, BALL_R - d, svx, svy, s.mat, s);
    return true;
  }

  circleContact(b, c, svx, svy) {
    const dx = b.x - c.x, dy = b.y - c.y, rr = BALL_R + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return false;
    const d = Math.sqrt(d2) || 1e-6;
    this.resolve(b, dx / d, dy / d, rr - d, svx, svy, c.mat, c);
    return true;
  }

  // push out and apply the contact impulse; fires a hit event for scoring and sound
  resolve(b, nx, ny, depth, svx, svy, mat, src) {
    if (depth > SLOP) { b.x += nx * (depth - SLOP * 0.5); b.y += ny * (depth - SLOP * 0.5); }
    const rvx = b.vx - svx, rvy = b.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    const e = restitution(mat, -vn);
    let jn = -(1 + e) * vn;
    // kickers: bumpers and slingshots add energy along the normal
    let kicked = false;
    if (src.kind === 'bumper' && src.enabled !== false && !this.tiltDead) {
      const out = Math.max(jn + vn, src.kick);
      jn = out - vn; kicked = true;
    } else if (src.kind === 'sling' && -vn > src.minV && !this.tiltDead) {
      jn += src.kick; kicked = true;
    }
    b.vx += nx * jn; b.vy += ny * jn;
    // friction and spin: slip at the contact point
    const tx = -ny, ty = nx;
    const slip = rvx * tx + rvy * ty - BALL_R * b.w;
    let jt = -slip * (2 / 7);
    const lim = mat.mu * jn;
    if (jt > lim) jt = lim; else if (jt < -lim) jt = -lim;
    b.vx += tx * jt; b.vy += ty * jt;
    b.w -= (2.5 * jt) / BALL_R;
    b.lastTouch = this.t;
    if (-vn > 40 || kicked) {
      this.emit({ type: 'hit', kind: src.kind, id: src.id, el: src.el || src, ball: b, v: -vn, kicked, snd: mat.snd, x: b.x - nx * BALL_R, y: b.y - ny * BALL_R, nx, ny });
    }
  }

  ballBall() {
    const B = this.balls;
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      if (a.held) continue;
      for (let j = i + 1; j < B.length; j++) {
        const c = B[j];
        if (c.held || !(a.layer & c.layer)) continue;
        const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy, rr = BALL_R * 2;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, pen = rr - d;
        a.x -= nx * pen / 2; a.y -= ny * pen / 2; c.x += nx * pen / 2; c.y += ny * pen / 2;
        const vn = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (vn < 0) {
          const j = -(1 + 0.92) * vn / 2;
          a.vx -= nx * j; a.vy -= ny * j; c.vx += nx * j; c.vy += ny * j;
          if (-vn > 60) this.emit({ type: 'hit', kind: 'ball', ball: a, other: c, v: -vn, snd: 'ball', x: a.x + nx * BALL_R, y: a.y + ny * BALL_R });
        }
      }
    }
  }

  triggersFor(b, first) {
    const x0 = b.qx ?? b.px, y0 = b.qy ?? b.py;
    for (const t of this.triggers) {
      if (!(t.mask & b.layer)) continue;
      if (t.r) {
        const inside = (b.x - t.x) ** 2 + (b.y - t.y) ** 2 < t.r * t.r;
        const was = b.inside.has(t);
        if (inside && !was) { b.inside.add(t); this.emit({ type: 'switch', kind: t.kind, id: t.id, el: t.el, ball: b, v: b.speed }); }
        else if (!inside && was) b.inside.delete(t);
        continue;
      }
      if (!crosses(x0, y0, b.x, b.y, t.ax, t.ay, t.bx, t.by)) continue;
      const mx = b.x - x0, my = b.y - y0;
      if (t.kind === 'rampEntry') {
        const r = t.el;
        const into = along(mx, my, r.entryDir) > 0;
        if (into && !b.ramp) {
          b.layer = r.layer; b.ramp = r; b.madeFlag = null;
          this.emit({ type: 'rampEnter', id: r.id, el: r, ball: b, v: b.speed });
        } else if (!into && b.ramp === r) {
          b.layer = 1; b.ramp = null; b.h = 0; b.madeFlag = null;
          this.emit({ type: 'rampFail', id: r.id, el: r, ball: b });
        }
      } else if (t.kind === 'rampExit') {
        const r = t.el;
        if (b.ramp === r && along(mx, my, r.exitDir) > 0) {
          b.layer = 1; b.ramp = null; b.h = 0; b.madeFlag = null;
          if (r.exitKick) { b.vx += r.exitKick[0]; b.vy += r.exitKick[1]; }
          this.emit({ type: 'rampExit', id: r.id, el: r, ball: b });
        }
      } else if (t.kind === 'rampMade') {
        const r = t.el;
        if (b.ramp === r && along(mx, my, r.madeDir) > 0 && b.madeFlag !== r) {
          b.madeFlag = r; this.emit({ type: 'ramp', id: r.id, el: r, ball: b, v: b.speed });
        }
      } else if (t.kind === 'spinner') {
        const s = t.el;
        s.w = along(mx, my, s.dir || [0, -1]) * Math.min(80, Math.abs(s.w) * 0.3 + b.speed / 30);
        this.emit({ type: 'switch', kind: 'spinner', id: t.id, el: s, ball: b, v: b.speed });
      } else if (t.kind === 'kickback') {
        const k = t.el;
        if (k.lit && !this.tiltDead && b.vy > 0) {
          b.held = { kind: 'kickback', obj: k, t: 0.2 };
          b.x = k.hold[0]; b.y = k.hold[1]; b.vx = 0; b.vy = 0;
          this.emit({ type: 'kickback', id: k.id, el: k, ball: b });
        }
      } else if (!t.dir || along(mx, my, t.dir) > 0) {
        this.emit({ type: 'switch', kind: t.kind, id: t.id, el: t.el, ball: b, v: b.speed, mx: b.vx, my: b.vy });
      }
    }
    // saucers: slow enough near the centre and the ball drops in
    for (const s of this.saucers) {
      if (!(b.layer & (s.mask || 1))) continue;
      if (b.ignoreSaucer > this.t || s.enabled === false) continue;
      const d = Math.hypot(b.x - s.x, b.y - s.y);
      if (d < (s.capR || 9) && b.speed < (s.capV || 900)) {
        b.held = { kind: 'saucer', obj: s, t: s.holdT ?? 0.9, sx: b.x, sy: b.y, k: 0 };
        b.vx = 0; b.vy = 0; b.ramp = null; b.h = 0; b.layer = 1;
        this.emit({ type: 'saucer', id: s.id, el: s, ball: b });
      }
    }
  }

  // eject a held ball from a saucer
  eject(b, s, angle, speed) {
    b.held = null;
    b.x = s.x + Math.cos(angle) * 4; b.y = s.y + Math.sin(angle) * 4;
    b.vx = Math.cos(angle) * speed; b.vy = Math.sin(angle) * speed;
    b.ignoreSaucer = this.t + 0.45;
    b.layer = 1; b.ramp = null;
    b.still = 0;
  }

  moveMover(m, h) {
    m.t += h;
    const ox = m.dx, oy = m.dy;
    if (m.path === 'line') {
      const k = Math.sin(m.t * (m.speed || 1.2) + (m.phase || 0));
      m.dx = m.ax * k; m.dy = m.ay * k;
    } else if (m.path === 'lift') {
      // rises/falls towards m.want (0 down .. 1 up), m.ax/m.ay the full travel
      m.pos += clamp((m.want || 0) - m.pos, -h * 4, h * 4);
      m.dx = m.ax * m.pos; m.dy = m.ay * m.pos;
    }
    m.vx = (m.dx - ox) / h; m.vy = (m.dy - oy) / h;
    if (m.body) { m.body.x = m.base[0] + m.dx; m.body.y = m.base[1] + m.dy; }
    else {
      let i = 0;
      for (const s of m.segs) {
        const a = m.base[i], c = m.base[(i + 1) % m.base.length];
        s.ax = a[0] + m.dx; s.ay = a[1] + m.dy; s.bx = c[0] + m.dx; s.by = c[1] + m.dy;
        i++;
      }
    }
  }

  // held balls, stuck detection and ball loss
  watch(b) {
    b.age += TICK;
    if (b.held) {
      const H = b.held;
      H.t -= TICK;
      if (H.kind === 'saucer') { H.k = Math.min(1, H.k + TICK * 8); b.x = H.sx + (H.obj.x - H.sx) * H.k; b.y = H.sy + (H.obj.y - H.sy) * H.k; }
      if (H.kind === 'kickback' && H.t <= 0) {
        const k = H.obj;
        b.held = null; b.vx = k.kick[0]; b.vy = k.kick[1]; b.still = 0;
        this.emit({ type: 'kickbackFire', id: k.id, el: k, ball: b });
      }
      if (H.kind === 'saucer' && H.t <= 0 && !H.done) H.done = true, this.emit({ type: 'saucerReady', id: H.obj.id, el: H.obj, ball: b });
      b.still = 0; b.anchorX = b.x; b.anchorY = b.y;
      return;
    }
    // out of the table or numerically broken: report, the game serves a replacement
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || b.x < -40 || b.x > this.W + 40 || b.y < -60 || b.y > this.H + 80) {
      this.emit({ type: 'lost', ball: b, reason: 'out' });
      return;
    }
    if (b.y > this.drainY && b.layer === 1 && b.x < (this.T.drainMaxX ?? this.W)) { this.emit({ type: 'drain', ball: b }); return; }
    // stuck: moved less than 3 mm in the last stretch while not resting on the plunger
    const moved = Math.hypot(b.x - b.anchorX, b.y - b.anchorY);
    if (moved > 3) { b.anchorX = b.x; b.anchorY = b.y; b.still = 0; }
    else b.still += TICK;
  }

  decay(dt) {
    for (const f of this.T.bumpers || []) f.flash = Math.max(0, f.flash - dt * 6);
    for (const s of this.T.slings || []) s.flash = Math.max(0, s.flash - dt * 7);
    for (const t of this.T.targets || []) t.flash = Math.max(0, t.flash - dt * 5);
    for (const g of this.T.gates || []) g.swing = Math.max(0, (g.swing || 0) - dt * 3);
    for (const s of this.T.spinners || []) {
      const k0 = Math.floor(s.ang / Math.PI);
      s.ang += s.w * dt; s.w *= Math.exp(-dt * 1.1); if (Math.abs(s.w) < 1.2) { s.w = 0; s.ang = Math.round(s.ang / Math.PI) * Math.PI; }
      const n = Math.min(3, Math.abs(Math.floor(s.ang / Math.PI) - k0));
      for (let i = 0; i < n; i++) this.emit({ type: 'spin', id: s.id, el: s });
    }
    for (const m of this.movers) m.flash = Math.max(0, m.flash - dt * 5);
    for (const d of this.T.doors || []) {
      d.open += clamp(d.want - d.open, -dt * 2.5, dt * 2.5);
      for (const s of d.segs) s.enabled = d.open < 0.5;
    }
    for (const m of this.magnets) m.level += clamp((m.on ? 1 : 0) - m.level, -dt * 4, dt * 4);
    for (const r of this.ramps) r.flash = Math.max(0, r.flash - dt * 2);
    for (const s of this.saucers) s.flash = Math.max(0, s.flash - dt * 3);
  }

  // nudge: every free ball on the playfield gets a small velocity change
  nudge(dx, dy) {
    for (const b of this.balls) {
      if (b.held) continue;
      b.vx += dx; b.vy += dy;
      b.still = 0;
    }
    this.nudgeX = -dx * 0.012; this.nudgeY = -dy * 0.012;
  }

  // a ball that has not moved for a while gets a push in a random direction (ball search)
  shake(b, strength = 380) {
    const a = Math.random() * Math.PI * 2;
    b.vx += Math.cos(a) * strength; b.vy += Math.sin(a) * strength - strength * 0.5;
    // b.still keeps counting: only real movement resets it
  }
}

// rotate the drawn orientation of a ball rolling about the horizontal axis (ax, ay, 0)
function rollQ(q, ax, ay, ang) {
  const s = Math.sin(ang / 2), c = Math.cos(ang / 2);
  const rx = ax * s, ry = ay * s, rw = c;
  const [x, y, z, w] = q;
  q[0] = rw * x + rx * w + ry * z;
  q[1] = rw * y - rx * z + ry * w;
  q[2] = rw * z + rx * y - ry * x;
  q[3] = rw * w - rx * x - ry * y;
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
}

// shapes helpers for table definitions
export function arc(cx, cy, r, a0, a1, n) {
  const pts = [];
  const N = n || Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 14));
  for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * (i / N); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}
export function bezier(p0, p1, p2, p3, n = 12) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return pts;
}
// offset a polyline sideways (positive: to the left of travel in y-down coordinates)
export function offset(path, d) {
  const out = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    out.push([path[i][0] - ty * d, path[i][1] + tx * d]);
  }
  return out;
}
export const DEG = Math.PI / 180;
