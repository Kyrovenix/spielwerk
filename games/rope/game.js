// Rope Physics: one level at play. Builds the physics world from the level data, runs it in
// fixed ticks, handles cuts, taps and drags and decides about stars, goal and failure from the
// physical state. Runs without a browser (the tests and the level check use it in Node).
import { World, Body, Joint, TICK, GRAVITY, segDist, boxVerts } from './physics.js';

export { TICK, GRAVITY };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;

// physical materials: friction, restitution, density in kg/L
export const MATS = {
  wood: { mu: 0.6, e: 0.25, rho: 0.6 },
  rubber: { mu: 0.9, e: 0.5, rho: 0.5 },
  metal: { mu: 0.45, e: 0.2, rho: 7.8 },
  steel: { mu: 0.35, e: 0.35, rho: 7.8 },
  magnet: { mu: 0.35, e: 0.35, rho: 7.5 },
  ice: { mu: 0.025, e: 0.12, rho: 0.92 },
  snow: { mu: 1.0, e: 0.02, rho: 0.45 },
  stone: { mu: 0.75, e: 0.15, rho: 2.6 },
  glass: { mu: 0.3, e: 0.3, rho: 2.5 },
  lab: { mu: 0.45, e: 0.3, rho: 2.0 },
  belt: { mu: 1.0, e: 0.05, rho: 1 },
  spikes: { mu: 0.8, e: 0.1, rho: 7.8 },
  cloth: { mu: 0.6, e: 0.4, rho: 0.05 },
  // the lining of the goal containers
  pad: { mu: 0.9, e: 0.03, rho: 1 },
};
const mat = (m) => MATS[m] || MATS.wood;

// collision categories
const CAT = { solid: 1, body: 2, balloon: 4 };

// ---------- visual rope chain ----------
// The constraint decides the physics: a rope is at most its length long. The chain shows the
// rope: straight when it is taut, sagging when it is slack, swinging freely once it is cut.
export class Chain {
  constructor(x1, y1, x2, y2, len, n) {
    this.len = len;
    this.n = n || clamp(Math.round(len / 0.32) + 1, 6, 40);
    this.x = new Float64Array(this.n); this.y = new Float64Array(this.n);
    this.ox = new Float64Array(this.n); this.oy = new Float64Array(this.n);
    this.rx = new Float64Array(this.n); this.ry = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const t = i / (this.n - 1);
      this.x[i] = this.ox[i] = this.rx[i] = x1 + (x2 - x1) * t;
      this.y[i] = this.oy[i] = this.ry[i] = y1 + (y2 - y1) * t;
    }
    this.head = null; this.tail = null; // () => [x, y] pins
    this.age = 0;
    this.tension = 0;
  }

  get seg() { return this.len / (this.n - 1); }

  step(gx, gy, dt, iters = 10) {
    const n = this.n, x = this.x, y = this.y, ox = this.ox, oy = this.oy;
    this.rx.set(x); this.ry.set(y);
    this.age += dt;
    const gdx = gx * dt * dt, gdy = gy * dt * dt;
    for (let i = 0; i < n; i++) {
      const vx = (x[i] - ox[i]) * 0.985, vy = (y[i] - oy[i]) * 0.985;
      ox[i] = x[i]; oy[i] = y[i];
      x[i] += vx + gdx; y[i] += vy + gdy;
    }
    const h = this.head && this.head(), t = this.tail && this.tail();
    if (h) { x[0] = h[0]; y[0] = h[1]; }
    if (t) { x[n - 1] = t[0]; y[n - 1] = t[1]; }
    if (h && t) {
      const d = Math.hypot(t[0] - h[0], t[1] - h[1]);
      if (d >= this.len * 0.996) {
        // taut: a straight line
        for (let i = 1; i < n - 1; i++) {
          const k = i / (n - 1);
          x[i] = h[0] + (t[0] - h[0]) * k; y[i] = h[1] + (t[1] - h[1]) * k;
          ox[i] = x[i]; oy[i] = y[i];
        }
        return;
      }
    }
    const seg = this.seg;
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n - 1; i++) {
        const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], d = Math.hypot(dx, dy) || 1e-9;
        const diff = (d - seg) / d;
        const pa = i === 0 && h ? 0 : 1, pb = i + 1 === n - 1 && t ? 0 : 1;
        const s = pa + pb;
        if (!s) continue;
        x[i] += dx * diff * (pa / s); y[i] += dy * diff * (pa / s);
        x[i + 1] -= dx * diff * (pb / s); y[i + 1] -= dy * diff * (pb / s);
      }
    }
  }

  // index of the segment a swipe crosses, or -1
  hit(x1, y1, x2, y2, tol) {
    let best = -1, bd = tol;
    for (let i = 0; i < this.n - 1; i++) {
      const r = segDist(this.x[i], this.y[i], this.x[i + 1], this.y[i + 1], x1, y1, x2, y2);
      if (r.d <= bd) { bd = r.d; best = i; if (r.d === 0) break; }
    }
    return best;
  }

  // a new chain from node a to node b (inclusive)
  slice(a, b) {
    const c = Object.create(Chain.prototype);
    c.n = b - a + 1;
    c.len = this.seg * (c.n - 1);
    for (const k of ['x', 'y', 'ox', 'oy', 'rx', 'ry']) c[k] = this[k].slice(a, b + 1);
    c.head = null; c.tail = null; c.age = 0; c.tension = 0;
    return c;
  }
}

// ---------- level ----------
export class Level {
  constructor(def) {
    this.def = def;
    this.W = def.size?.[0] ?? 16; this.H = def.size?.[1] ?? 10;
    const w = (this.world = new World());
    w.gy = -GRAVITY * (def.g ?? 1);
    w.onForces = () => this.fields();
    this.ents = []; this.byId = new Map();
    this.ropes = []; this.chains = [];
    this.mains = []; this.stars = []; this.goals = []; this.rings = [];
    this.events = [];
    this.state = 'play'; this.reason = '';
    this.ticks = 0; this.time = 0;
    this.got = new Set();
    this.cuts = 0; this.taps = 0; this.pops = 0;
    this.idleT = 0; this.endT = 0;
    this.restT = 0; // how long nothing has moved
    this.ringNext = 0;
    this.build();
  }

  emit(ev) { this.events.push(ev); }
  drain() { const e = this.events; this.events = []; return e; }
  get(id) { return this.byId.get(id) || null; }

  add(e) {
    this.ents.push(e);
    if (e.id) this.byId.set(e.id, e);
    if (e.body) { e.body.data = e.body.data || {}; e.body.data.ent = e; this.world.add(e.body); }
    return e;
  }

  build() {
    const later = [];
    for (const d of this.def.objs) {
      if (d.t === 'rope' || d.t === 'rod' || d.t === 'pulley' || d.t === 'winch' || d.t === 'ignore') { later.push(d); continue; }
      const f = KINDS[d.t];
      if (!f) throw new Error(`unknown object type ${d.t}`);
      const e = f(this, d);
      if (e) this.add(e);
    }
    for (const d of later) { const e = KINDS[d.t](this, d); if (e) this.add(e); }
    this.mains = this.ents.filter((e) => e.d.main && e.body);
    if (!this.mains.length) throw new Error(`level ${this.def.id}: no main object`);
    this.stars = this.ents.filter((e) => e.t === 'star');
    this.goals = this.ents.filter((e) => e.t === 'goal' || (e.t === 'plate' && e.d.win));
    this.rings = this.ents.filter((e) => e.t === 'ring').sort((a, b) => (a.d.order ?? 0) - (b.d.order ?? 0));
    // let slack ropes settle before the first frame
    for (let i = 0; i < 40; i++) for (const c of this.chains) c.step(0, this.world.gy, TICK, 6);
    for (const c of this.chains) { c.ox.set(c.x); c.oy.set(c.y); c.rx.set(c.x); c.ry.set(c.y); }
  }

  // rope end: [body|null, local x, local y]
  ref(spec) {
    if (Array.isArray(spec)) return [null, spec[0], spec[1]];
    let id = spec, p = null;
    if (typeof spec === 'object') { id = spec.id; p = spec.p; }
    const e = this.get(id);
    if (!e) throw new Error(`level ${this.def.id}: unknown rope end ${id}`);
    if (e.body && e.body.type !== 'static') {
      const [lx, ly] = e.body.localOf(p ? p[0] : 0, p ? p[1] : 0);
      return [e.body, lx, ly, e];
    }
    const pt = e.point ? e.point() : [e.d.x, e.d.y];
    return [null, pt[0] + (p ? p[0] : 0), pt[1] + (p ? p[1] : 0), e];
  }

  // ---------- forces of the fields ----------
  fields() {
    const w = this.world;
    const fans = this.fans || (this.fans = this.ents.filter((e) => e.t === 'fan' || e.t === 'puff'));
    const mags = this.mags || (this.mags = this.ents.filter((e) => e.t === 'magnet'));
    const zones = this.zones || (this.zones = this.ents.filter((e) => e.t === 'gzone'));
    for (const b of w.bodies) {
      if (b.type !== 'dynamic') continue;
      const dd = b.data || {};
      // gravity zones replace the gravity inside them
      for (const z of zones) {
        if (!z.on || !z.inside(b.x, b.y)) continue;
        b.ax += (z.gx - w.gx) * b.gs; b.ay += (z.gy - w.gy) * b.gs;
        break;
      }
      // buoyancy of balloons
      if (dd.lift) b.ay += dd.lift * b.im;
      // air: still air everywhere, moving air in front of fans
      let ux = 0, uy = 0;
      for (const f of fans) { const u = f.air(b); if (u) { ux += u[0]; uy += u[1]; } }
      // drag F = k·|v|·v; in still air k = ½·ρ·cw·A (ρ = 0.0012 kg/dm³, cw ≈ 0.47)
      const rvx = ux - b.vx, rvy = uy - b.vy, rv = Math.hypot(rvx, rvy);
      const area = dd.area ?? 0.5;
      let k = (dd.cd ?? 0.00028) * area;
      if (ux || uy) k = Math.max(k, AIR * area);
      if (rv > 0.01) { b.ax += k * rv * rvx * b.im; b.ay += k * rv * rvy * b.im; }
      // magnets
      if (dd.mag) for (const m of mags) {
        if (m.mode === 'off') continue;
        const dx = m.cx - b.x, dy = m.cy - b.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d > m.range || d < 1e-6) continue;
        let s = m.strength / (d2 + 1.2);
        if (m.mode === 'rep') { if (dd.mag !== 'magnet') continue; s = -s; }
        s *= dd.mag === 'magnet' ? 1 : 0.7;
        const fade = d > m.range * 0.7 ? (m.range - d) / (m.range * 0.3) : 1;
        b.ax += (dx / d) * s * fade * b.im; b.ay += (dy / d) * s * fade * b.im;
        // steel resting against the switched-on magnet is held: the grip (and the eddy currents
        // of the moving steel) damp any rolling along its face
        if (m.body && w.touching.has(keyOf(b, m.body)) && s > 0) {
          const k = Math.max(0, 1 - 12 * TICK);
          b.vx *= k; b.vy *= k; b.w *= k;
        }
      }
    }
  }

  // ---------- one tick ----------
  tick() {
    const w = this.world;
    for (const e of this.ents) if (e.pre) e.pre(this);
    w.step();
    for (const ev of w.events) {
      this.emit({ type: 'hit', x: ev.x, y: ev.y, v: ev.v, ma: ev.a.mat, mb: ev.b.mat, j: ev.j });
    }
    w.events.length = 0;
    for (const e of this.ents) if (e.post) e.post(this);
    for (const r of this.ropes) if (r.sync) r.sync(this);
    for (const c of this.chains) c.step(0, w.gy, TICK);
    this.ticks++;
    this.time = this.ticks * TICK;
    this.checks();
  }

  checks() {
    if (this.state !== 'play') { this.endT += TICK; return; }
    // stars: the moving main object has to touch them
    for (let i = 0; i < this.stars.length; i++) {
      if (this.got.has(i)) continue;
      const s = this.stars[i];
      for (const m of this.mains) {
        if (!m.alive) continue;
        if (Math.hypot(m.body.x - s.d.x, m.body.y - s.d.y) < 0.4 + m.body.br * 0.85) {
          this.got.add(i);
          this.emit({ type: 'star', i, x: s.d.x, y: s.d.y, n: this.got.size });
          break;
        }
      }
    }
    // rings in order
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      for (const m of this.mains) {
        if (!m.alive) continue;
        const inside = Math.hypot(m.body.x - r.d.x, m.body.y - r.d.y) < (r.d.r ?? 0.9);
        if (inside && !r.inNow) {
          if (i === this.ringNext) { r.passed = true; this.ringNext++; this.emit({ type: 'ring', id: r.id, x: r.d.x, y: r.d.y, ok: true }); }
          else if (!r.passed) this.emit({ type: 'ring', id: r.id, x: r.d.x, y: r.d.y, ok: false });
        }
        r.inNow = inside;
      }
    }
    // failure: out of the level, on spikes, gone
    for (const m of this.mains) {
      const b = m.body;
      if (!m.alive) { this.lose(m.lostWhy || 'gone'); return; }
      if (b.x < -2.5 || b.x > this.W + 2.5 || b.y < -2.5 || b.y > this.H + 4) { this.lose('fall'); return; }
    }
    // goal: every goal is reached by the real bodies
    const ringsOk = this.ringNext >= this.rings.length;
    if (this.goals.length && ringsOk && this.goals.every((g) => g.done)) {
      this.state = 'won'; this.endT = 0;
      this.emit({ type: 'win', stars: this.got.size });
      return;
    }
    // idle: everything rests and nothing is left to do (the player may want to restart)
    const moving = this.mains.some((m) => m.body.speed > 0.4 || Math.abs(m.body.w) > 0.4);
    this.idleT = moving ? 0 : this.idleT + TICK;
    this.restT = this.anyMotion() ? 0 : this.restT + TICK;
  }

  // Does anything still move? Dynamic bodies, machines on their way, winches winding.
  // Motion is measured as displacement: a body counts as moving once it has left the pose where it
  // last stood still by more than 0.07 dm (turning counts with the reach of its corners, so a ball
  // spinning in place or a balloon pressed against a ceiling is at rest).
  anyMotion() {
    let moving = false;
    for (const b of this.world.bodies) {
      if (b.type !== 'dynamic' || b.y < -3) continue; // whatever fell out of the scene no longer counts
      if (b.restExt === undefined) {
        b.restExt = 0;
        for (const sh of b.shapes) if (sh.k === 'p') for (const [x, y] of sh.v) b.restExt = Math.max(b.restExt, Math.hypot(x, y));
        b.restX = b.x; b.restY = b.y; b.restA = b.a; moving = true; continue;
      }
      if (Math.hypot(b.x - b.restX, b.y - b.restY) > 0.07 || Math.abs(b.a - b.restA) * b.restExt > 0.07) {
        b.restX = b.x; b.restY = b.y; b.restA = b.a; moving = true;
      }
    }
    if (moving) return true;
    for (const e of this.ents) {
      if ((e.t === 'door' || (e.t === 'mover' && e.d.mode === 'goto')) && Math.abs((e.on ? 1 : 0) - e.s) > 1e-3) return true;
      if (e.t === 'winch' && e.alive && e.winding && e.joint.len > (e.d.min ?? 0.8) + 1e-3) return true;
      if (e.t === 'slider' && (Math.abs(e.target - e.pos) > 1e-3 || e.v)) return true;
    }
    return false;
  }

  // everything has been still for a moment: the next step can be planned in peace
  atRest() { return this.restT >= 0.3; }

  lose(reason) {
    if (this.state !== 'play') return;
    this.state = 'lost'; this.reason = reason; this.endT = 0;
    this.emit({ type: 'lose', reason });
  }

  // ---------- player actions ----------
  // A swipe from (x1,y1) to (x2,y2) cuts every rope it crosses. Returns the number of cuts.
  swipe(x1, y1, x2, y2, tol = 0.12) {
    if (this.state === 'lost') return 0;
    let n = 0;
    for (const r of [...this.ropes]) {
      if (!r.alive || !r.cuttable) continue;
      const hit = r.hitTest(x1, y1, x2, y2, tol);
      if (hit) { r.cut(this, hit); n++; }
    }
    if (n) this.cuts += n;
    return n;
  }

  cutRope(id, frac = 0.5) {
    const r = this.get(id);
    if (!r || !r.alive || !r.cuttable) return false;
    r.cut(this, r.hitAt(frac));
    this.cuts++;
    return true;
  }

  // Tap at a world point: the nearest object that reacts to taps within reach.
  tappableAt(x, y, pad = 0.35) {
    let best = null, bd = Infinity;
    for (const e of this.ents) {
      if (!e.tap || e.tapOff || e.alive === false) continue;
      const [tx, ty] = e.tapPoint ? e.tapPoint() : [e.d.x, e.d.y];
      const d = Math.hypot(x - tx, y - ty) - (e.tapR ?? 0.7);
      if (d <= pad && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  tap(x, y, pad = 0.35) {
    if (this.state === 'lost') return null;
    const best = this.tappableAt(x, y, pad);
    if (best) { best.tap(this); this.taps++; }
    return best;
  }

  tapId(id) {
    const e = this.get(id);
    if (!e || !e.tap || e.tapOff) return false;
    e.tap(this); this.taps++;
    return true;
  }

  grab(x, y, pad = 0.4) {
    let best = null, bd = Infinity;
    for (const e of this.ents) {
      if (!e.drag) continue;
      const [tx, ty] = e.tapPoint();
      const d = Math.hypot(x - tx, y - ty) - (e.tapR ?? 0.6);
      if (d <= pad && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  toggle(id, on) {
    const e = this.get(id);
    if (e && e.toggle) e.toggle(this, on);
  }

  // where an object is, for hints and markers
  posOf(id) {
    const e = this.get(id);
    if (!e) return null;
    if (e.chainMid) return e.chainMid();
    if (e.tapPoint) return e.tapPoint();
    if (e.body) return [e.body.x, e.body.y];
    return [e.d.x, e.d.y];
  }
}

// drag factor in the jet of a fan (the blowers are strong: their air is far faster than the
// speed shown on them)
const AIR = 0.08;

// ---------- object kinds ----------
function staticBox(d, m) {
  const mm = mat(m || d.mat);
  return Body.box(d.x, d.y, d.w, d.h, d.a || 0, { type: 'static', mu: d.mu ?? mm.mu, e: d.e ?? mm.e, mat: m || d.mat || 'wood', cat: CAT.solid });
}

const KINDS = {
  block(L, d) { return { t: 'block', id: d.id, d, body: staticBox(d) }; },

  ramp(L, d) {
    const dx = d.x2 - d.x1, dy = d.y2 - d.y1, len = Math.hypot(dx, dy), th = d.th ?? 0.4, a = Math.atan2(dy, dx);
    // the top surface runs from (x1,y1) to (x2,y2)
    const nx = -Math.sin(a), ny = Math.cos(a);
    const dd = { ...d, x: (d.x1 + d.x2) / 2 - nx * th / 2, y: (d.y1 + d.y2) / 2 - ny * th / 2, w: len, h: th, a };
    return { t: 'block', id: d.id, d: dd, body: staticBox(dd) };
  },

  poly(L, d) {
    let cx = 0, cy = 0;
    for (const p of d.pts) { cx += p[0]; cy += p[1]; }
    cx /= d.pts.length; cy /= d.pts.length;
    const mm = mat(d.mat);
    const body = Body.poly(cx, cy, d.pts.map((p) => [p[0] - cx, p[1] - cy]), 0, { type: 'static', mu: mm.mu, e: mm.e, mat: d.mat || 'stone', cat: CAT.solid });
    return { t: 'poly', id: d.id, d: { ...d, x: cx, y: cy }, body };
  },

  peg(L, d) {
    const mm = mat(d.mat);
    return { t: 'peg', id: d.id, d, body: Body.circle(d.x, d.y, d.r ?? 0.3, { type: 'static', mu: mm.mu, e: mm.e, mat: d.mat || 'wood', cat: CAT.solid }) };
  },

  anchor(L, d) { return { t: 'anchor', id: d.id, d, point: () => [d.x, d.y] }; },

  // ---------- dynamic objects ----------
  ball(L, d) {
    const m = d.mat || 'rubber', mm = mat(m), r = d.r ?? 0.42;
    const body = Body.circle(d.x, d.y, r, { density: d.rho ?? mm.rho, mu: mm.mu, e: d.e ?? mm.e, mat: m, cat: CAT.body, vx: d.vx, vy: d.vy });
    body.data = { area: Math.PI * r * r, mag: m === 'steel' ? 'iron' : m === 'magnet' ? 'magnet' : null };
    return { t: 'ball', id: d.id, d, body, alive: true };
  },

  crate(L, d) {
    const m = d.mat || 'wood', mm = mat(m);
    const body = Body.box(d.x, d.y, d.w ?? 1, d.h ?? 1, d.a || 0, { density: d.rho ?? mm.rho, depth: d.depth ?? Math.min(d.w ?? 1, 1.2), mu: mm.mu, e: mm.e, mat: m, cat: CAT.body });
    body.data = { area: (d.w ?? 1) * (d.depth ?? 1), mag: m === 'metal' || m === 'steel' ? 'iron' : null };
    return { t: 'crate', id: d.id, d, body, alive: true };
  },

  balloon(L, d) {
    const r = d.r ?? 0.8;
    const body = Body.circle(d.x, d.y, r, { mass: d.mass ?? 0.02, mu: 0.12, e: 0.4, mat: 'cloth', cat: CAT.balloon, ld: 0 });
    // lift: by default it carries about twice the weight of the ball Kugli
    body.data = { area: Math.PI * r * r, cd: 0.05, lift: (d.lift ?? 0.34) * GRAVITY };
    const e = { t: 'balloon', id: d.id, d, body, alive: true, tapR: r + 0.1 };
    e.tapPoint = () => [body.x, body.y];
    e.tap = (L) => pop(L, e, 'tap');
    e.post = (L) => {
      // spikes and sharp things burst it
      for (const s of L.ents) {
        if (s.t !== 'spikes' || !e.alive) continue;
        const k = keyOf(body, s.body);
        if (L.world.touching.has(k)) pop(L, e, 'spikes');
      }
    };
    return e;
  },

  // a plank, optionally turning about a pivot (seesaw, lever)
  plank(L, d) {
    const m = d.mat || 'wood', mm = mat(m), h = d.h ?? 0.3;
    // lips: low edges at both ends that hold what lies on the plank
    const shapes = [{ k: 'p', v: boxVerts(d.w, h) }];
    if (d.lips) for (const sx of [-1, 1]) shapes.push({ k: 'p', v: boxVerts(0.18, d.lips, sx * (d.w / 2 - 0.09), h / 2 + d.lips / 2) });
    const body = new Body(d.x, d.y, d.a || 0, shapes, { density: d.rho ?? mm.rho, depth: d.depth ?? 1.2, mu: mm.mu, e: mm.e, mat: m, cat: CAT.body });
    body.data = { area: d.w * 0.3, mag: m === 'metal' ? 'iron' : null };
    const e = { t: 'plank', id: d.id, d, body, alive: true };
    if (d.pivot) {
      const [lx, ly] = body.toLocal(d.pivot[0], d.pivot[1]);
      L.world.addJoint(new Joint('pin', { a: null, ax: d.pivot[0], ay: d.pivot[1], b: body, bx: lx, by: ly }));
      if (d.limit) L.world.addJoint(new Joint('angle', { a: null, b: body, lo: d.limit[0], hi: d.limit[1], ref: 0 }));
      e.pivot = d.pivot;
    }
    return e;
  },

  // a hinged door in the floor: held by a latch until it is released
  trapdoor(L, d) {
    const m = d.mat || 'wood', mm = mat(m), a0 = d.a || 0, w = d.w, h = d.h ?? 0.3;
    const cx = d.x + Math.cos(a0) * w / 2, cy = d.y + Math.sin(a0) * w / 2;
    const body = Body.box(cx, cy, w, h, a0, { density: d.rho ?? mm.rho, depth: 1.2, mu: mm.mu, e: mm.e, mat: m, cat: CAT.body });
    body.data = { area: w * 0.3 };
    const [lx, ly] = body.toLocal(d.x, d.y);
    L.world.addJoint(new Joint('pin', { a: null, ax: d.x, ay: d.y, b: body, bx: lx, by: ly }));
    const latch = L.world.addJoint(new Joint('angle', { a: null, b: body, lo: 0, hi: 0, ref: a0 }));
    const e = { t: 'trapdoor', id: d.id, d, body, alive: true, on: false, tapR: 0.6 };
    e.tapPoint = () => [d.x, d.y];
    e.release = (L) => {
      if (e.on) return;
      e.on = true;
      L.world.removeJoint(latch);
      const dir = d.dir ?? -1;
      L.world.addJoint(new Joint('angle', { a: null, b: body, lo: dir < 0 ? -1.75 : 0, hi: dir < 0 ? 0 : 1.75, ref: a0 }));
      L.emit({ type: 'toggle', id: d.id, on: true, x: d.x, y: d.y, kind: 'trapdoor' });
    };
    if (d.tap) e.tap = (L) => e.release(L);
    e.toggle = (L) => e.release(L);
    return e;
  },

  // a launch plate on a spring, held compressed by a latch
  spring(L, d) {
    const a = d.a ?? Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), w = d.w ?? 1.4, stroke = d.stroke ?? 1.0;
    // the plate has low edges, so a ball also rests on a tilted plate
    const shapes = [{ k: 'p', v: boxVerts(w, 0.3) }, { k: 'p', v: boxVerts(0.16, 0.3, -w / 2 + 0.08, 0.3) }, { k: 'p', v: boxVerts(0.16, 0.3, w / 2 - 0.08, 0.3) }];
    const body = new Body(d.x, d.y, a - Math.PI / 2, shapes, { density: 0.8, depth: 1.2, mu: 0.9, e: 0.05, mat: 'metal', cat: CAT.body, fixedRot: true });
    body.data = { area: w * 0.3 };
    const line = L.world.addJoint(new Joint('line', { b: body, ox: d.x, oy: d.y, ux, uy, lo: 0, hi: 0 }));
    const e = { t: 'spring', id: d.id, d, body, alive: true, on: false, tapR: 0.9, stroke };
    e.tapPoint = () => [d.x - ux * 0.5, d.y - uy * 0.5];
    e.release = (L) => {
      if (e.on) return;
      e.on = true;
      line.hi = stroke;
      L.world.springs.push({ b: body, ox: d.x, oy: d.y, ux, uy, rest: stroke + (d.pre ?? 0.5), k: d.k ?? 500, c: 2 });
      L.emit({ type: 'toggle', id: d.id, on: true, x: d.x, y: d.y, kind: 'spring' });
    };
    if (d.tap !== false) e.tap = (L) => e.release(L);
    e.toggle = (L) => e.release(L);
    return e;
  },

  // ---------- moving machinery ----------
  slider(L, d) {
    const body = Body.box(d.x1 + (d.x2 - d.x1) * (d.t0 ?? 0), d.y1 + (d.y2 - d.y1) * (d.t0 ?? 0), 0.6, 0.6, 0, { type: 'kinematic', mat: 'metal', cat: 0, mask: 0 });
    // vmax: top speed (dm/s); amax: acceleration (dm/s²), a crane trolley starts and stops gently
    // so a load hanging from it hardly swings; snap: rest positions (0..1) the trolley locks into
    const e = { t: 'slider', id: d.id, d, body, pos: d.t0 ?? 0, target: d.t0 ?? 0, v: 0, drag: true, tapR: 0.6, vmax: d.vmax ?? 28 };
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    e.tapPoint = () => [body.x, body.y];
    e.point = () => [body.x, body.y];
    e.snapped = (t) => (d.snap ? d.snap.reduce((b, s) => (Math.abs(s - t) < Math.abs(b - t) ? s : b), d.snap[0]) : t);
    e.dragTo = (x, y) => {
      const dx = d.x2 - d.x1, dy = d.y2 - d.y1;
      e.target = e.snapped(clamp(((x - d.x1) * dx + (y - d.y1) * dy) / (len * len), 0, 1));
    };
    e.pre = () => {
      let ds;
      if (d.amax) {
        const dist = (e.target - e.pos) * len, am = d.amax;
        const want = Math.sign(dist) * Math.min(e.vmax, Math.sqrt(2 * am * Math.abs(dist)));
        e.v += clamp(want - e.v, -am * TICK, am * TICK);
        ds = (e.v * TICK) / len;
        if (Math.abs(dist) < 1e-3 && Math.abs(e.v) < am * TICK * 2) { ds = e.target - e.pos; e.v = 0; }
      } else ds = clamp(e.target - e.pos, (-e.vmax * TICK) / len, (e.vmax * TICK) / len);
      e.pos = clamp(e.pos + ds, 0, 1);
      const tx = d.x1 + (d.x2 - d.x1) * e.pos, ty = d.y1 + (d.y2 - d.y1) * e.pos;
      body.vx = (tx - body.x) / TICK; body.vy = (ty - body.y) / TICK;
    };
    return e;
  },

  // a platform on a track: back and forth (pingpong), or to the other end when switched (goto)
  mover(L, d) {
    const m = d.mat || 'metal', mm = mat(m);
    const body = Body.box(d.path[0][0], d.path[0][1], d.w, d.h ?? 0.4, d.a || 0, { type: 'kinematic', mu: mm.mu, e: mm.e, mat: m, cat: CAT.solid });
    const [p0, p1] = d.path;
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const e = { t: d.t === 'door' ? 'door' : 'mover', id: d.id, d, body, on: d.on ?? (d.mode !== 'goto'), s: d.s0 ?? 0, ph: d.phase ?? 0, tapR: 0.8 };
    const mode = d.mode || 'pingpong';
    e.pre = () => {
      let s = e.s;
      if (mode === 'pingpong') {
        if (e.on) e.ph += TICK / (d.period ?? 4);
        s = 0.5 - 0.5 * Math.cos(e.ph * TAU);
      } else {
        const goal = e.on ? 1 : 0, step = ((d.speed ?? 8) * TICK) / len;
        s = e.s + clamp(goal - e.s, -step, step);
      }
      e.s = s;
      const tx = p0[0] + (p1[0] - p0[0]) * s, ty = p0[1] + (p1[1] - p0[1]) * s;
      body.vx = (tx - body.x) / TICK; body.vy = (ty - body.y) / TICK;
    };
    e.toggle = (L, on) => { e.on = on ?? !e.on; L.emit({ type: 'toggle', id: d.id, on: e.on, x: body.x, y: body.y, kind: e.t }); };
    if (d.tap) { e.tap = (L) => e.toggle(L); e.tapPoint = () => [body.x, body.y]; }
    return e;
  },

  door(L, d) { return KINDS.mover(L, { ...d, t: 'door', mode: 'goto', mat: d.mat || 'stone', path: [[d.x, d.y], [d.x + d.open[0], d.y + d.open[1]]] }); },

  // a turning wheel with paddles or teeth, driven by a motor
  gear(L, d) {
    const r = d.r ?? 1.5, n = d.n ?? 6, pl = d.pl ?? r, pw = d.pw ?? 0.3;
    const shapes = [{ k: 'c', r: d.hub ?? r * 0.35 }];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = Math.cos(a), s = Math.sin(a), mid = r - pl / 2;
      const v = [[-pl / 2, -pw / 2], [pl / 2, -pw / 2], [pl / 2, pw / 2], [-pl / 2, pw / 2]].map(([x, y]) => [mid * c + x * c - y * s, mid * s + x * s + y * c]);
      shapes.push({ k: 'p', v });
    }
    const m = d.mat || 'metal', mm = mat(m);
    const body = new Body(d.x, d.y, d.a || 0, shapes, { type: 'kinematic', mu: mm.mu, e: mm.e, mat: m, cat: CAT.solid });
    const e = { t: 'gear', id: d.id, d, body, on: d.on ?? true, dir: 1, tapR: r * 0.6 };
    e.pre = () => { body.w = e.on ? (d.w ?? 1.2) * e.dir : 0; body.vx = 0; body.vy = 0; };
    e.toggle = (L) => {
      if (d.toggle === 'reverse') e.dir = -e.dir; else e.on = !e.on;
      L.emit({ type: 'toggle', id: d.id, on: e.on, x: d.x, y: d.y, kind: 'gear' });
    };
    if (d.tap) { e.tap = (L) => e.toggle(L); e.tapPoint = () => [d.x, d.y]; }
    return e;
  },

  belt(L, d) {
    const body = staticBox({ ...d, h: d.h ?? 0.5 }, 'belt');
    const e = { t: 'belt', id: d.id, d: { ...d, h: d.h ?? 0.5 }, body, on: true, dir: 1, tapR: 0.6 };
    const set = () => { body.surf = e.on ? (d.speed ?? 12) * e.dir : 0; };
    set();
    e.toggle = (L) => {
      if (d.toggle === 'onoff') e.on = !e.on; else e.dir = -e.dir;
      set();
      L.emit({ type: 'toggle', id: d.id, on: e.on, x: d.x, y: d.y, kind: 'belt' });
    };
    if (d.tap !== false) { e.tap = (L) => e.toggle(L); e.tapPoint = () => [d.x, d.y]; e.tapR = Math.min(1.2, d.w / 2); }
    return e;
  },

  fragile(L, d) {
    const body = staticBox(d, d.mat || 'ice');
    const e = { t: 'fragile', id: d.id, d, body, alive: true };
    e.post = (L) => {
      if (!e.alive || body.hitJ < (d.breakJ ?? 4)) return;
      e.alive = false;
      L.world.remove(body);
      L.emit({ type: 'break', id: d.id, x: d.x, y: d.y, w: d.w, h: d.h, a: d.a || 0, mat: body.mat });
    };
    return e;
  },

  spikes(L, d) {
    const body = staticBox({ ...d, h: d.h ?? 0.45 }, 'spikes');
    const e = { t: 'spikes', id: d.id, d: { ...d, h: d.h ?? 0.45 }, body };
    e.post = (L) => {
      for (const m of L.mains) {
        if (m.alive && m.t !== 'balloon' && L.world.touching.has(keyOf(m.body, body))) { m.alive = false; m.lostWhy = 'spikes'; L.emit({ type: 'pop', x: m.body.x, y: m.body.y, kind: 'spikes' }); }
      }
    };
    return e;
  },

  // ---------- fields ----------
  fan(L, d) {
    const a = d.a ?? Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), len = d.len ?? 6, wid = d.wid ?? 1.6;
    const e = { t: 'fan', id: d.id, d, on: d.on ?? false, ux, uy, len, wid, tapR: 0.8, k: 0 };
    e.air = (b) => {
      if (e.k <= 0.001) return null;
      const dx = b.x - d.x, dy = b.y - d.y, s = dx * ux + dy * uy, q = -dx * uy + dy * ux;
      if (s < -0.2 || s > len) return null;
      const half = wid / 2 + b.br * 0.6;
      if (Math.abs(q) > half) return null;
      const lat = 1 - (Math.abs(q) / half) ** 4; // a jet with a flat core and soft edges
      const v = (d.speed ?? 30) * e.k * lat * (1 - 0.55 * Math.max(0, s) / len);
      return [ux * v, uy * v];
    };
    e.pre = () => { e.k += ((e.on ? 1 : 0) - e.k) * Math.min(1, TICK * 8); };
    e.toggle = (L, on) => { e.on = on ?? !e.on; L.emit({ type: 'toggle', id: d.id, on: e.on, x: d.x, y: d.y, kind: 'fan' }); };
    if (d.tap !== false) { e.tap = (L) => e.toggle(L); e.tapPoint = () => [d.x - ux * 0.2, d.y - uy * 0.2]; }
    return e;
  },

  // an air cannon: one strong puff per tap
  puff(L, d) {
    const e = KINDS.fan(L, { ...d, speed: d.speed ?? 55, len: d.len ?? 5, wid: d.wid ?? 1.4 });
    e.t = 'puff';
    e.on = false; e.burst = 0;
    e.pre = () => { e.burst = Math.max(0, e.burst - TICK); e.k = e.burst > 0 ? 1 : Math.max(0, e.k - TICK * 10); };
    e.tap = (L) => { e.burst = d.dur ?? 0.22; L.emit({ type: 'toggle', id: d.id, on: true, x: d.x, y: d.y, kind: 'puff' }); };
    e.toggle = (L) => e.tap(L);
    return e;
  },

  magnet(L, d) {
    const modes = d.modes || ['off', 'att'];
    const e = { t: 'magnet', id: d.id, d, mode: d.mode || modes[0], modes, cx: d.x, cy: d.y, range: d.range ?? 7, strength: d.strength ?? 900, tapR: 0.8 };
    const body = staticBox({ x: d.x, y: d.y, w: d.w ?? 1.1, h: d.h ?? 1.1, a: d.a || 0 }, 'metal');
    e.body = body;
    e.on = e.mode !== 'off';
    e.tap = (L) => {
      e.mode = modes[(modes.indexOf(e.mode) + 1) % modes.length];
      e.on = e.mode !== 'off';
      L.emit({ type: 'toggle', id: d.id, on: e.on, mode: e.mode, x: d.x, y: d.y, kind: 'magnet' });
    };
    e.toggle = (L) => e.tap(L);
    e.tapPoint = () => [d.x, d.y];
    return e;
  },

  gzone(L, d) {
    const g = d.dir ?? [0, 1];
    const e = { t: 'gzone', id: d.id, d, on: d.on ?? false, gx: g[0] * GRAVITY * (d.k ?? 1), gy: g[1] * GRAVITY * (d.k ?? 1), tapR: 0.7 };
    e.inside = (x, y) => Math.abs(x - d.x) <= d.w / 2 && Math.abs(y - d.y) <= d.h / 2;
    e.toggle = (L, on) => { e.on = on ?? !e.on; L.emit({ type: 'toggle', id: d.id, on: e.on, x: d.x, y: d.y, kind: 'gzone' }); };
    if (d.tap) { e.tap = (L) => e.toggle(L); e.tapPoint = () => [d.x, d.y + d.h / 2 - 0.4]; }
    return e;
  },

  portal(L, d) {
    const a = d.a ?? 0;
    const e = { t: 'portal', id: d.id, d, on: d.on ?? true, nx: Math.cos(a), ny: Math.sin(a), cool: new Map() };
    e.post = (L) => {
      if (!e.on) return;
      const o = L.get(d.to);
      if (!o) return;
      for (const b of L.world.bodies) {
        if (b.type !== 'dynamic') continue;
        const until = e.cool.get(b) || 0;
        if (L.time < until) continue;
        const dx = b.x - d.x, dy = b.y - d.y;
        if (Math.hypot(dx, dy) > (d.r ?? 0.75)) continue;
        if (b.vx * e.nx + b.vy * e.ny >= 0) continue; // must move into the portal's face
        // ropes do not go through: they snap
        for (const r of L.ropes) if (r.alive && (r.ba === b || r.bb === b)) r.cut(L, r.hitAt(0.5), true);
        const rot = Math.atan2(o.ny, o.nx) - Math.atan2(-e.ny, -e.nx);
        const c = Math.cos(rot), s = Math.sin(rot);
        const vx = b.vx * c - b.vy * s, vy = b.vx * s + b.vy * c;
        const off = b.br + 0.15;
        b.x = b.px = b.rx = o.d.x + o.nx * off; b.y = b.py = b.ry = o.d.y + o.ny * off;
        b.vx = vx; b.vy = vy; b.a += rot; b.pa = b.ra = b.a;
        b.updateShapes();
        o.cool.set(b, L.time + 0.35);
        L.emit({ type: 'portal', from: d.id, to: d.to, x: d.x, y: d.y, x2: o.d.x, y2: o.d.y });
      }
    };
    e.toggle = (L, on) => { e.on = on ?? !e.on; L.emit({ type: 'toggle', id: d.id, on: e.on, x: d.x, y: d.y, kind: 'portal' }); };
    return e;
  },

  // ---------- switches and sensors ----------
  switch(L, d) {
    const e = { t: 'switch', id: d.id, d, on: !!d.on, tapR: 0.75 };
    e.tap = (L) => {
      e.on = !e.on;
      for (const id of d.targets || []) L.toggle(id);
      L.emit({ type: 'switch', id: d.id, on: e.on, x: d.x, y: d.y });
    };
    e.tapPoint = () => [d.x, d.y];
    if (d.once) { const t0 = e.tap; e.tap = (L) => { t0(L); e.tapOff = true; }; }
    return e;
  },

  // a pressure plate: switches its targets while enough weight presses on it
  plate(L, d) {
    const body = staticBox({ x: d.x, y: d.y, w: d.w ?? 1.6, h: 0.25, a: d.a || 0 }, d.mat || 'stone');
    const e = { t: 'plate', id: d.id, d: { ...d, h: 0.25 }, body, on: false, held: 0, done: false };
    const need = (d.kg ?? 1) * GRAVITY;
    e.post = (L) => {
      const pressed = body.load >= need;
      e.held = pressed ? e.held + TICK : 0;
      const on = e.held >= 0.15 || (!!d.latch && e.on);
      if (on !== e.on) {
        e.on = on;
        for (const id of d.targets || []) L.toggle(id, on);
        L.emit({ type: 'switch', id: d.id, on, x: d.x, y: d.y, kind: 'plate' });
      }
      if (d.win) e.done = e.held >= 0.4;
    };
    return e;
  },

  goal(L, d) {
    const w = d.w ?? 2.8, h = d.h ?? 1.4, th = d.th ?? 0.25, a = d.a || 0, c = Math.cos(a), s = Math.sin(a);
    const fl = d.flare ?? 0.8, fa = 0.85; // a slanted rim that funnels a near miss into the container
    const m = d.mat || 'wood';
    const parts = [];
    const put = (lx, ly, bw, bh, la = 0) => parts.push(Body.box(d.x + c * lx - s * ly, d.y + s * lx + c * ly, bw, bh, a + la, { type: 'static', mu: MATS.pad.mu, e: MATS.pad.e, mat: m, cat: CAT.solid }));
    if (!d.open) {
      put(0, th / 2, w, th);
      put(-w / 2 + th / 2, h / 2, th, h);
      put(w / 2 - th / 2, h / 2, th, h);
      if (fl > 0) {
        const fx = (Math.cos(fa) * fl) / 2, fy = (Math.sin(fa) * fl) / 2;
        put(-w / 2 + th / 2 - fx, h + fy - th * 0.3, fl, th, -fa);
        put(w / 2 - th / 2 + fx, h + fy - th * 0.3, fl, th, fa);
      }
    }
    const e = { t: 'goal', id: d.id || 'goal', d: { ...d, w, h, th, flare: fl }, parts, done: false, held: new Map(), glow: 0 };
    for (const p of parts) { p.data = { ent: e }; L.world.add(p); }
    const iw = w / 2 - th, ih0 = th, ih1 = h - 0.15;
    e.inside = (x, y) => {
      const dx = x - d.x, dy = y - d.y, lx = c * dx + s * dy, ly = -s * dx + c * dy;
      return Math.abs(lx) <= iw && ly >= ih0 - 0.05 && ly <= ih1;
    };
    e.post = (L) => {
      const need = d.need ? d.need.map((id) => L.get(id)).filter(Boolean) : L.mains;
      let all = true, any = false;
      for (const m of need) {
        const inn = m.alive && m.body && e.inside(m.body.x, m.body.y);
        const t = inn ? (e.held.get(m) || 0) + TICK : 0;
        e.held.set(m, t);
        if (inn) any = true;
        if (t < (d.dwell ?? 0.25)) all = false;
      }
      e.glow = any ? Math.min(1, e.glow + TICK * 4) : Math.max(0, e.glow - TICK * 2);
      e.done = all;
    };
    return e;
  },

  ring(L, d) { return { t: 'ring', id: d.id, d, passed: false, inNow: false }; },
  star(L, d) { return { t: 'star', id: d.id, d }; },

  // grabs the main object when it comes close and holds it with a new rope
  hook(L, d) {
    const e = { t: 'hook', id: d.id, d, used: false, point: () => [d.x, d.y] };
    e.post = (L) => {
      if (e.used) return;
      for (const m of L.mains) {
        if (!m.alive) continue;
        const dist = Math.hypot(m.body.x - d.x, m.body.y - d.y);
        if (dist <= (d.r ?? 2)) {
          e.used = true;
          const r = KINDS.rope(L, { t: 'rope', id: `${d.id}-rope`, a: [d.x, d.y], b: m.id, len: Math.max(0.6, dist) });
          L.add(r);
          L.emit({ type: 'attach', id: d.id, x: d.x, y: d.y });
          break;
        }
      }
    };
    return e;
  },

  // ---------- ropes ----------
  rope(L, d) {
    const [ba, ax, ay, ea] = L.ref(d.a), [bb, bx, by, eb] = L.ref(d.b);
    const pa = () => (ba ? ba.toWorld(ax, ay) : [ax, ay]);
    const pb = () => (bb ? bb.toWorld(bx, by) : [bx, by]);
    const [x1, y1] = pa(), [x2, y2] = pb();
    const len = d.len ?? Math.hypot(x2 - x1, y2 - y1) * (1 + (d.slack ?? 0));
    const kind = d.t === 'rod' ? 'rod' : 'rope';
    let j;
    if (!bb) {
      // the moving end has to be b of the joint
      j = new Joint(kind, { a: null, ax: x2, ay: y2, b: ba, bx: ax, by: ay, len, comp: d.comp ?? 0 });
      if (!ba) throw new Error(`level ${L.def.id}: rope ${d.id} is fixed at both ends`);
    } else {
      j = new Joint(kind, { a: ba, ax, ay, b: bb, bx, by, len, comp: d.comp ?? 0 });
    }
    L.world.addJoint(j);
    if (ba && bb && d.noCollide !== false) { (ba.ignore ||= new Set()).add(bb); (bb.ignore ||= new Set()).add(ba); }
    const chain = new Chain(x1, y1, x2, y2, len);
    chain.head = pa; chain.tail = pb;
    L.chains.push(chain);
    const e = { t: d.t, id: d.id, d, joint: j, chain, alive: true, cuttable: d.t !== 'rod' && d.cut !== false, ba, bb, ea, eb, len };
    e.hitTest = (x1, y1, x2, y2, tol) => { const i = chain.hit(x1, y1, x2, y2, tol); return i >= 0 ? { i } : null; };
    e.hitAt = (f) => ({ i: clamp(Math.floor(f * (chain.n - 1)), 0, chain.n - 2) });
    e.chainMid = () => { const k = chain.n >> 1; return [chain.x[k], chain.y[k]]; };
    e.cut = (L, hit, quiet) => {
      if (!e.alive) return;
      e.alive = false;
      L.world.removeJoint(j);
      if (ba && bb) { ba.ignore?.delete(bb); bb.ignore?.delete(ba); }
      const i = hit.i;
      const k = L.chains.indexOf(chain);
      if (k >= 0) L.chains.splice(k, 1);
      const A = chain.slice(0, i), B = chain.slice(i + 1, chain.n - 1);
      A.head = chain.head; B.tail = chain.tail;
      if (A.n >= 2) L.chains.push(A);
      if (B.n >= 2) L.chains.push(B);
      e.pieces = [A, B];
      const cx = (chain.x[i] + chain.x[i + 1]) / 2, cy = (chain.y[i] + chain.y[i + 1]) / 2;
      L.emit({ type: 'cut', id: d.id, x: cx, y: cy, quiet: !!quiet, tension: j.force });
    };
    e.sync = () => { chain.tension = j.force; };
    e.detach = (body) => {
      // a body at one end is gone (a burst balloon): the rope hangs loose from the other end
      if (!e.alive) { for (const c of e.pieces || []) { if (c.head && ba === body) c.head = null; if (c.tail && bb === body) c.tail = null; } return; }
      e.alive = false;
      L.world.removeJoint(j);
      if (ba === body) chain.head = null;
      if (bb === body) chain.tail = null;
    };
    L.ropes.push(e);
    return e;
  },

  rod(L, d) { return KINDS.rope(L, d); },

  // one rope over two wheels: a at wheel w1, b at wheel w2
  pulley(L, d) {
    const [ba, ax, ay] = L.ref(d.a), [bb, bx, by] = L.ref(d.b);
    const g1 = d.w1, g2 = d.w2, ratio = d.ratio ?? 1;
    const pa = () => ba.toWorld(ax, ay), pb = () => bb.toWorld(bx, by);
    const [x1, y1] = pa(), [x2, y2] = pb();
    const la = Math.hypot(x1 - g1[0], y1 - g1[1]), lb = Math.hypot(x2 - g2[0], y2 - g2[1]);
    const len = d.len ?? la + ratio * lb + (d.slack ?? 0);
    const j = L.world.addJoint(new Joint('pulley', { a: ba, ax, ay, b: bb, bx, by, g1, g2, len, ratio }));
    const ca = new Chain(g1[0], g1[1], x1, y1, la), cb = new Chain(g2[0], g2[1], x2, y2, lb);
    ca.head = () => g1; ca.tail = pa; cb.head = () => g2; cb.tail = pb;
    L.chains.push(ca, cb);
    const e = { t: 'pulley', id: d.id, d, joint: j, ca, cb, alive: true, cuttable: d.cut !== false, ba, bb, len, mid: true };
    e.sync = () => {
      if (!e.alive) return;
      const [px, py] = pa(), [qx, qy] = pb();
      const da = Math.hypot(px - g1[0], py - g1[1]), db = Math.hypot(qx - g2[0], qy - g2[1]);
      const slack = Math.max(0, len - da - ratio * db);
      ca.len = da + slack / 2; cb.len = db + slack / (2 * ratio);
      ca.tension = cb.tension = j.force;
    };
    e.hitTest = (x1, y1, x2, y2, tol) => {
      let i = ca.hit(x1, y1, x2, y2, tol);
      if (i >= 0) return { side: 'a', i };
      i = cb.hit(x1, y1, x2, y2, tol);
      if (i >= 0) return { side: 'b', i };
      if (segDist(g1[0], g1[1], g2[0], g2[1], x1, y1, x2, y2).d <= tol) return { side: 'm', i: 0 };
      return null;
    };
    e.hitAt = () => ({ side: 'm', i: 0 });
    e.chainMid = () => [(g1[0] + g2[0]) / 2, (g1[1] + g2[1]) / 2];
    e.cut = (L, hit, quiet) => {
      if (!e.alive) return;
      e.alive = false;
      L.world.removeJoint(j);
      // both bodies keep a loose end, the wheels let go
      for (const c of [ca, cb]) c.head = null;
      e.mid = false;
      let cx = (g1[0] + g2[0]) / 2, cy = (g1[1] + g2[1]) / 2;
      if (hit.side !== 'm') { const c = hit.side === 'a' ? ca : cb; cx = c.x[hit.i]; cy = c.y[hit.i]; }
      L.emit({ type: 'cut', id: d.id, x: cx, y: cy, quiet: !!quiet, tension: j.force });
    };
    e.detach = (body) => { if (e.alive) { e.alive = false; L.world.removeJoint(j); e.mid = false; } for (const c of [ca, cb]) if ((c.tail === pa && body === ba) || (c.tail === pb && body === bb)) c.tail = null; };
    L.ropes.push(e);
    return e;
  },

  // a rope wound on a drum: tapping winds it in (or lets it out again)
  winch(L, d) {
    const e = KINDS.rope(L, { ...d, t: 'rope', a: [d.x, d.y] });
    e.t = 'winch';
    e.winding = false; e.tapR = 0.8;
    e.tapPoint = () => [d.x, d.y];
    const min = d.min ?? 0.8, max = e.joint.len;
    e.pre = (L) => {
      if (!e.alive) return;
      const rate = (d.rate ?? 3) * TICK;
      const target = e.winding ? min : max;
      const nl = e.joint.len + clamp(target - e.joint.len, -rate, rate);
      e.joint.len = nl; e.chain.len = nl;
    };
    e.tap = (L) => { if (!e.alive) return; e.winding = !e.winding; L.emit({ type: 'toggle', id: d.id, on: e.winding, x: d.x, y: d.y, kind: 'winch' }); };
    e.toggle = (L) => e.tap(L);
    return e;
  },

  // bodies that pass through each other
  ignore(L, d) {
    const a = L.get(d.a)?.body, b = L.get(d.b)?.body;
    if (a && b) { (a.ignore ||= new Set()).add(b); (b.ignore ||= new Set()).add(a); }
    return null;
  },
};

function keyOf(a, b) { return a.id < b.id ? a.id * 65536 + b.id : b.id * 65536 + a.id; }

function pop(L, e, why) {
  if (!e.alive) return;
  e.alive = false;
  L.world.remove(e.body);
  for (const r of L.ropes) if (r.ba === e.body || r.bb === e.body) r.detach(e.body);
  L.pops++;
  if (e.d.main) e.lostWhy = 'pop';
  L.emit({ type: 'pop', id: e.id, x: e.body.x, y: e.body.y, kind: why });
}

export const KIND_NAMES = Object.keys(KINDS);

// ---------- running a solution (tests, level check, hints) ----------
// Plays a plan the way a thoughtful player would: every action waits until everything rests
// (at most maxWait seconds), optionally a little longer (delay(i) seconds). Actions have no times.
export function play(def, plan = def.sol || [], o = {}) {
  const L = new Level(def);
  const maxWait = o.maxWait ?? 12, maxT = o.maxT ?? 60;
  let k = 0, waited = 0, extra = -1, notRest = 0;
  const path = o.trace ? [] : null;
  while (L.time < maxT) {
    if (k < plan.length && L.state === 'play') {
      if (extra < 0) {
        if (L.atRest() || waited >= maxWait) { if (!L.atRest()) notRest++; extra = o.delay ? o.delay(k) : 0; }
        else waited += TICK;
      }
      if (extra >= 0) {
        if (extra <= 1e-9) {
          const a = plan[k++];
          if (a.cut) L.cutRope(a.cut, a.at ?? 0.5);
          else if (a.tap) L.tapId(a.tap);
          else if (a.drag) { const e = L.get(a.drag); if (e) e.target = a.to; }
          waited = 0; extra = -1; L.restT = 0;
        } else extra = Math.max(0, extra - TICK);
      }
    }
    L.tick();
    L.drain();
    if (path && L.ticks % 6 === 0) path.push(L.mains.map((m) => [+m.body.x.toFixed(2), +m.body.y.toFixed(2)]));
    if (L.state !== 'play') break;
    if (k >= plan.length && L.atRest() && L.restT > 1.5) break; // finished and nothing happens any more
  }
  return { won: L.state === 'won', lost: L.state === 'lost', reason: L.reason, stars: L.got.size, time: L.time, L, path, notRest, done: k };
}

// actions: {t, cut: id, at?}, {t, tap: id}, {t, drag: id, to: 0..1}, {t, swipe: [x1,y1,x2,y2]}
export function simulate(def, sol = def.sol || [], o = {}) {
  const L = new Level(def);
  const acts = sol.map((a) => ({ ...a, t: a.t + (o.shift?.(a) ?? 0) })).sort((a, b) => a.t - b.t);
  let k = 0;
  const maxT = o.maxT ?? 25;
  let path = o.trace ? [] : null;
  while (L.time < maxT) {
    while (k < acts.length && L.time >= acts[k].t - 1e-9) {
      const a = acts[k++];
      if (a.cut) L.cutRope(a.cut, a.at ?? 0.5);
      else if (a.tap) L.tapId(a.tap);
      else if (a.drag) { const e = L.get(a.drag); if (e) e.target = a.to; }
      else if (a.swipe) L.swipe(...a.swipe);
    }
    L.tick();
    L.drain();
    if (path && L.ticks % 6 === 0) path.push(L.mains.map((m) => [+m.body.x.toFixed(2), +m.body.y.toFixed(2)]));
    if (L.state !== 'play') break;
  }
  return { won: L.state === 'won', lost: L.state === 'lost', reason: L.reason, stars: L.got.size, time: L.time, L, path };
}
