// Rope Physics: 2D rigid-body physics on the play plane, without any browser API (the tests
// run it in Node). Units: 1 unit = 1 dm (10 cm), mass in kg, time in s, gravity 98.1 dm/s².
// Masses come from density (kg/L = kg/dm³) and the volume of the 3D object that is drawn:
// spheres as spheres, blocks as prisms with their depth.
//
// Solver: extended position based dynamics with substeps (Müller et al., "Detailed Rigid Body
// Simulation with Extended Position Based Dynamics", 2020). Every tick of 1/120 s runs SUB
// substeps; each substep integrates, solves contacts and joints on positions, derives the
// velocities and then applies restitution and dynamic friction. Ropes are inequality distance
// constraints: they keep their length under load, pull but never push.
export const TICK = 1 / 120;
export const SUB = 10;
export const GRAVITY = 98.1;
const MAXV = 95; // dm/s speed cap (9.5 m/s): keeps every substep move far below the thinnest wall
const MARGIN = 0.03; // contacts are kept from this distance on, so pushes inside a substep are seen

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- bodies ----------
let nextId = 1;

function polyProps(v) {
  let A = 0, cx = 0, cy = 0, I = 0;
  for (let i = 0; i < v.length; i++) {
    const [x1, y1] = v[i], [x2, y2] = v[(i + 1) % v.length];
    const cr = x1 * y2 - x2 * y1;
    A += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr;
    I += cr * (x1 * x1 + x1 * x2 + x2 * x2 + y1 * y1 + y1 * y2 + y2 * y2);
  }
  A *= 0.5; cx /= 6 * A; cy /= 6 * A; I /= 12;
  return { A, cx, cy, Ic: I - A * (cx * cx + cy * cy) };
}

function makeShape(s) {
  if (s.k === 'c') return { k: 'c', x: s.x || 0, y: s.y || 0, r: s.r, wx: 0, wy: 0 };
  let v = s.v.map((p) => [p[0], p[1]]);
  let area = 0;
  for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) v.reverse();
  const n = v.length;
  return { k: 'p', v, n, wv: new Float64Array(n * 2), wn: new Float64Array(n * 2), ln: new Float64Array(n * 2) };
}

export const boxVerts = (w, h, x = 0, y = 0, a = 0) => {
  const c = Math.cos(a), s = Math.sin(a), hw = w / 2, hh = h / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
};

export class Body {
  // shapes: [{k:'c', r, x, y}] or [{k:'p', v:[[x,y]...]}] in the body's own frame
  constructor(x, y, a, shapes, o = {}) {
    this.id = nextId++;
    this.type = o.type || 'dynamic';
    this.shapes = shapes.map(makeShape);
    this.x = x; this.y = y; this.a = a || 0;
    this.vx = o.vx || 0; this.vy = o.vy || 0; this.w = o.w || 0;
    this.px = x; this.py = y; this.pa = this.a;
    this.rx = x; this.ry = y; this.ra = this.a; // pose at the start of the tick, for drawing
    this.mu = o.mu ?? 0.5;
    this.e = o.e ?? 0.2;
    this.gs = o.gs ?? 1;
    this.ld = o.ld ?? 0.04; // linear air damping 1/s
    this.ad = o.ad ?? 0.08;
    this.roll = o.roll ?? 0.012; // rolling resistance coefficient of spheres
    this.cat = o.cat ?? 1;
    this.mask = o.mask ?? 0xffff;
    this.mat = o.mat || 'wood';
    this.surf = 0; // surface speed along the body's x axis (conveyor belts)
    this.ignore = null; // Set of bodies it never collides with
    this.ax = 0; this.ay = 0; this.aw = 0; // accelerations of this tick (gravity and fields)
    this.load = 0; this.loadAcc = 0; // average normal force from contacts in the last tick
    this.hitJ = 0; // largest collision impulse in the last tick
    this.touch = 0; // number of contacts in the last substep
    this.data = o.data || null;
    this.c = Math.cos(this.a); this.s = Math.sin(this.a);
    this.com = [0, 0];
    this.sphere = o.sphere !== false;
    this.depth = o.depth ?? 1;
    this.fixedRot = !!o.fixedRot;
    this.massProps(o);
    this.updateShapes();
  }

  massProps(o) {
    if (this.type !== 'dynamic') { this.m = Infinity; this.im = 0; this.I = Infinity; this.iI = 0; this.br = this.bound(); return; }
    const rho = o.density ?? 1;
    let M = 0, cx = 0, cy = 0;
    const parts = [];
    for (const s of this.shapes) {
      if (s.k === 'c') {
        const V = this.sphere ? (4 / 3) * Math.PI * s.r ** 3 : Math.PI * s.r * s.r * this.depth;
        const m = rho * V;
        parts.push({ m, x: s.x, y: s.y, I: this.sphere ? 0.4 * m * s.r * s.r : 0.5 * m * s.r * s.r });
      } else {
        const p = polyProps(s.v);
        const m = rho * p.A * this.depth;
        parts.push({ m, x: p.cx, y: p.cy, I: rho * this.depth * p.Ic });
      }
    }
    for (const p of parts) { M += p.m; cx += p.m * p.x; cy += p.m * p.y; }
    cx /= M; cy /= M;
    let I = 0;
    for (const p of parts) I += p.I + p.m * ((p.x - cx) ** 2 + (p.y - cy) ** 2);
    if (o.mass) { I *= o.mass / M; M = o.mass; }
    // the body's origin becomes its centre of mass
    for (const s of this.shapes) {
      if (s.k === 'c') { s.x -= cx; s.y -= cy; } else for (const v of s.v) { v[0] -= cx; v[1] -= cy; }
    }
    this.com = [cx, cy];
    this.x += this.c * cx - this.s * cy; this.y += this.s * cx + this.c * cy;
    this.px = this.rx = this.x; this.py = this.ry = this.y;
    this.m = M; this.im = 1 / M; this.I = I; this.iI = this.fixedRot ? 0 : 1 / I;
    this.br = this.bound();
  }

  bound() {
    let r = 0;
    for (const s of this.shapes) {
      if (s.k === 'c') r = Math.max(r, Math.hypot(s.x, s.y) + s.r);
      else for (const v of s.v) r = Math.max(r, Math.hypot(v[0], v[1]));
    }
    return r;
  }

  // point given in the level's frame of this body (before the shift to the centre of mass)
  localOf(px, py) { return [px - this.com[0], py - this.com[1]]; }
  toWorld(lx, ly) { return [this.x + this.c * lx - this.s * ly, this.y + this.s * lx + this.c * ly]; }
  toLocal(wx, wy) { const dx = wx - this.x, dy = wy - this.y; return [this.c * dx + this.s * dy, -this.s * dx + this.c * dy]; }
  pointVel(wx, wy) { return [this.vx - this.w * (wy - this.y), this.vy + this.w * (wx - this.x)]; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get dynamic() { return this.type === 'dynamic'; }

  updateShapes() {
    const c = (this.c = Math.cos(this.a)), s = (this.s = Math.sin(this.a));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const sh of this.shapes) {
      if (sh.k === 'c') {
        sh.wx = this.x + c * sh.x - s * sh.y; sh.wy = this.y + s * sh.x + c * sh.y;
        x0 = Math.min(x0, sh.wx - sh.r); x1 = Math.max(x1, sh.wx + sh.r); y0 = Math.min(y0, sh.wy - sh.r); y1 = Math.max(y1, sh.wy + sh.r);
      } else {
        const n = sh.n, wv = sh.wv, wn = sh.wn;
        for (let i = 0; i < n; i++) {
          const vx = sh.v[i][0], vy = sh.v[i][1];
          const X = this.x + c * vx - s * vy, Y = this.y + s * vx + c * vy;
          wv[i * 2] = X; wv[i * 2 + 1] = Y;
          if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
        }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const ex = wv[j * 2] - wv[i * 2], ey = wv[j * 2 + 1] - wv[i * 2 + 1], l = Math.hypot(ex, ey) || 1;
          wn[i * 2] = ey / l; wn[i * 2 + 1] = -ex / l;
          sh.ln[i * 2] = l;
        }
      }
    }
    this.x0 = x0 - MARGIN; this.y0 = y0 - MARGIN; this.x1 = x1 + MARGIN; this.y1 = y1 + MARGIN;
  }

  // is the world point inside one of the shapes (with an extra radius)?
  contains(px, py, pad = 0) {
    for (const sh of this.shapes) {
      if (sh.k === 'c') { if (Math.hypot(px - sh.wx, py - sh.wy) <= sh.r + pad) return true; continue; }
      let inside = true;
      for (let i = 0; i < sh.n; i++) {
        if ((px - sh.wv[i * 2]) * sh.wn[i * 2] + (py - sh.wv[i * 2 + 1]) * sh.wn[i * 2 + 1] > pad) { inside = false; break; }
      }
      if (inside) return true;
    }
    return false;
  }
}

Body.circle = (x, y, r, o) => new Body(x, y, 0, [{ k: 'c', r }], o);
Body.box = (x, y, w, h, a, o) => new Body(x, y, a, [{ k: 'p', v: boxVerts(w, h) }], o);
Body.poly = (x, y, v, a, o) => new Body(x, y, a, [{ k: 'p', v }], o);

// ---------- collision ----------
// A manifold holds the contact points of one shape pair; the points share the normal n, which
// points from A to B. Positions of the points are kept in the bodies' frames.
function manifold(list, A, B, nx, ny) {
  const m = { A, B, nx, ny, n: 0, p: [], lt: 0 };
  list.push(m);
  return m;
}
function addPoint(m, pAx, pAy, pBx, pBy) {
  const A = m.A, B = m.B;
  let dx = pAx - A.x, dy = pAy - A.y;
  const q = { lax: A.c * dx + A.s * dy, lay: -A.s * dx + A.c * dy, lbx: 0, lby: 0, ln: 0, pre: 0 };
  dx = pBx - B.x; dy = pBy - B.y;
  q.lbx = B.c * dx + B.s * dy; q.lby = -B.s * dx + B.c * dy;
  m.p.push(q); m.n++;
}

function circleCircle(list, A, sa, B, sb) {
  const dx = sb.wx - sa.wx, dy = sb.wy - sa.wy, rs = sa.r + sb.r + MARGIN;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rs * rs) return;
  const d = Math.sqrt(d2);
  const nx = d > 1e-9 ? dx / d : 0, ny = d > 1e-9 ? dy / d : 1;
  addPoint(manifold(list, A, B, nx, ny), sa.wx + nx * sa.r, sa.wy + ny * sa.r, sb.wx - nx * sb.r, sb.wy - ny * sb.r);
}

// polygon P against circle C; normal from P to C
function polyCircle(list, P, sp, C, sc, flip) {
  const cx = sc.wx, cy = sc.wy, r = sc.r, n = sp.n, v = sp.wv, wn = sp.wn;
  let best = -Infinity, bi = 0;
  for (let i = 0; i < n; i++) {
    const s = (cx - v[i * 2]) * wn[i * 2] + (cy - v[i * 2 + 1]) * wn[i * 2 + 1];
    if (s > r + MARGIN) return;
    if (s > best) { best = s; bi = i; }
  }
  const j = (bi + 1) % n;
  const v1x = v[bi * 2], v1y = v[bi * 2 + 1], v2x = v[j * 2], v2y = v[j * 2 + 1];
  let nx, ny, qx, qy;
  if (best < 1e-9) {
    nx = wn[bi * 2]; ny = wn[bi * 2 + 1];
    qx = cx - best * nx; qy = cy - best * ny;
  } else {
    const u1 = (cx - v1x) * (v2x - v1x) + (cy - v1y) * (v2y - v1y);
    const u2 = (cx - v2x) * (v1x - v2x) + (cy - v2y) * (v1y - v2y);
    if (u1 <= 0 || u2 <= 0) {
      qx = u1 <= 0 ? v1x : v2x; qy = u1 <= 0 ? v1y : v2y;
      const dx = cx - qx, dy = cy - qy, d = Math.hypot(dx, dy);
      if (d > r + MARGIN) return;
      if (d < 1e-9) { nx = wn[bi * 2]; ny = wn[bi * 2 + 1]; } else { nx = dx / d; ny = dy / d; }
    } else {
      nx = wn[bi * 2]; ny = wn[bi * 2 + 1];
      qx = cx - best * nx; qy = cy - best * ny;
    }
  }
  const pcx = cx - nx * r, pcy = cy - ny * r;
  if (!flip) addPoint(manifold(list, P, C, nx, ny), qx, qy, pcx, pcy);
  else addPoint(manifold(list, C, P, -nx, -ny), pcx, pcy, qx, qy);
}

function maxSep(P, Q) {
  let best = -Infinity, bi = 0;
  const pv = P.wv, pn = P.wn, qv = Q.wv;
  for (let i = 0; i < P.n; i++) {
    const nx = pn[i * 2], ny = pn[i * 2 + 1], ox = pv[i * 2], oy = pv[i * 2 + 1];
    let m = Infinity;
    for (let k = 0; k < Q.n; k++) { const d = (qv[k * 2] - ox) * nx + (qv[k * 2 + 1] - oy) * ny; if (d < m) m = d; }
    if (m > best) { best = m; bi = i; }
  }
  return [best, bi];
}

function polyPoly(list, A, sa, B, sb) {
  const [sepA, iA] = maxSep(sa, sb);
  if (sepA > MARGIN) return;
  const [sepB, iB] = maxSep(sb, sa);
  if (sepB > MARGIN) return;
  let ref, inc, e, flip;
  if (sepB > sepA * 0.98 + 0.002) { ref = sb; inc = sa; e = iB; flip = true; } else { ref = sa; inc = sb; e = iA; flip = false; }
  const rv = ref.wv, nx = ref.wn[e * 2], ny = ref.wn[e * 2 + 1];
  const e2 = (e + 1) % ref.n;
  const v1x = rv[e * 2], v1y = rv[e * 2 + 1], v2x = rv[e2 * 2], v2y = rv[e2 * 2 + 1];
  // incident edge: the most anti-parallel one
  let k = 0, kd = Infinity;
  for (let i = 0; i < inc.n; i++) { const d = inc.wn[i * 2] * nx + inc.wn[i * 2 + 1] * ny; if (d < kd) { kd = d; k = i; } }
  const k2 = (k + 1) % inc.n;
  let p = [[inc.wv[k * 2], inc.wv[k * 2 + 1]], [inc.wv[k2 * 2], inc.wv[k2 * 2 + 1]]];
  const tl = Math.hypot(v2x - v1x, v2y - v1y) || 1, tx = (v2x - v1x) / tl, ty = (v2y - v1y) / tl;
  const clip = (pts, ox, oy, dx, dy) => {
    // keep the part where (p - o)·d >= 0
    const out = [];
    const d0 = (pts[0][0] - ox) * dx + (pts[0][1] - oy) * dy, d1 = (pts[1][0] - ox) * dx + (pts[1][1] - oy) * dy;
    if (d0 >= 0) out.push(pts[0]);
    if (d1 >= 0) out.push(pts[1]);
    if (d0 * d1 < 0) { const t = d0 / (d0 - d1); out.push([pts[0][0] + t * (pts[1][0] - pts[0][0]), pts[0][1] + t * (pts[1][1] - pts[0][1])]); }
    return out;
  };
  p = clip(p, v1x, v1y, tx, ty);
  if (p.length < 2) return;
  p = clip(p, v2x, v2y, -tx, -ty);
  if (p.length < 2) return;
  // two clipped points that nearly coincide count as one
  if (Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) < 0.03) {
    const s0 = (p[0][0] - v1x) * nx + (p[0][1] - v1y) * ny, s1 = (p[1][0] - v1x) * nx + (p[1][1] - v1y) * ny;
    p = [s0 < s1 ? p[0] : p[1]];
  }
  let m = null;
  for (const q of p) {
    const sep = (q[0] - v1x) * nx + (q[1] - v1y) * ny;
    if (sep > MARGIN) continue;
    const rx = q[0] - sep * nx, ry = q[1] - sep * ny;
    if (!m) m = flip ? manifold(list, A, B, -nx, -ny) : manifold(list, A, B, nx, ny);
    if (!flip) addPoint(m, rx, ry, q[0], q[1]);
    else addPoint(m, q[0], q[1], rx, ry);
  }
}

function collideShapes(list, A, sa, B, sb) {
  if (sa.k === 'c' && sb.k === 'c') circleCircle(list, A, sa, B, sb);
  else if (sa.k === 'p' && sb.k === 'c') polyCircle(list, A, sa, B, sb, false);
  else if (sa.k === 'c' && sb.k === 'p') polyCircle(list, B, sb, A, sa, true);
  else polyPoly(list, A, sa, B, sb);
}

// ---------- joints ----------
// Distance joints connect a point of body a (or a world point when a is null) with a point of
// body b. kind 'rope': at most len apart. 'rod': exactly len. 'pin': same point.
export class Joint {
  constructor(kind, o) {
    this.kind = kind;
    this.a = o.a || null; this.b = o.b;
    this.ax = o.ax || 0; this.ay = o.ay || 0; this.bx = o.bx || 0; this.by = o.by || 0;
    this.len = o.len ?? 0;
    this.comp = o.comp ?? 0; // compliance (dm/N·10): 0 = rigid
    this.lam = 0; this.force = 0; this.forceAcc = 0;
    this.on = true;
    // pulley: wheel points and ratio
    this.g1 = o.g1 || null; this.g2 = o.g2 || null; this.ratio = o.ratio ?? 1;
    // angle limits
    this.lo = o.lo ?? 0; this.hi = o.hi ?? 0; this.ref = o.ref ?? 0;
    // line (prismatic): origin, direction, range
    this.ox = o.ox || 0; this.oy = o.oy || 0; this.ux = o.ux ?? 1; this.uy = o.uy ?? 0;
  }
  // world position of the two ends
  pa() { return this.a ? this.a.toWorld(this.ax, this.ay) : [this.ax, this.ay]; }
  pb() { return this.b.toWorld(this.bx, this.by); }
  taut() {
    if (this.kind === 'pulley') {
      const [ax, ay] = this.pa(), [bx, by] = this.pb();
      return Math.hypot(ax - this.g1[0], ay - this.g1[1]) + this.ratio * Math.hypot(bx - this.g2[0], by - this.g2[1]) >= this.len - 0.01;
    }
    const [ax, ay] = this.pa(), [bx, by] = this.pb();
    return Math.hypot(bx - ax, by - ay) >= this.len - 0.01;
  }
}

function applyPos(b, rx, ry, px, py) {
  if (b.type !== 'dynamic') return;
  b.x += px * b.im; b.y += py * b.im;
  b.a += (rx * py - ry * px) * b.iI;
  b.c = Math.cos(b.a); b.s = Math.sin(b.a);
}
function applyVel(b, rx, ry, px, py) {
  if (b.type !== 'dynamic') return;
  b.vx += px * b.im; b.vy += py * b.im;
  b.w += (rx * py - ry * px) * b.iI;
}
const wgen = (b, rx, ry, nx, ny) => { if (!b || b.type !== 'dynamic') return 0; const cr = rx * ny - ry * nx; return b.im + b.iI * cr * cr; };

function solveDist(j, h) {
  const A = j.a, B = j.b;
  let pax, pay, rax = 0, ray = 0;
  if (A) { rax = A.c * j.ax - A.s * j.ay; ray = A.s * j.ax + A.c * j.ay; pax = A.x + rax; pay = A.y + ray; } else { pax = j.ax; pay = j.ay; }
  const rbx = B.c * j.bx - B.s * j.by, rby = B.s * j.bx + B.c * j.by;
  const dx = B.x + rbx - pax, dy = B.y + rby - pay;
  const L = Math.hypot(dx, dy);
  const C = L - j.len;
  if (j.kind === 'rope' && C <= 0) return;
  if (L < 1e-9) return;
  const nx = dx / L, ny = dy / L;
  const w = wgen(A, rax, ray, nx, ny) + wgen(B, rbx, rby, nx, ny);
  const at = j.comp / (h * h);
  if (w + at <= 0) return;
  const dl = (-C - at * j.lam) / (w + at);
  j.lam += dl;
  if (A) applyPos(A, rax, ray, -dl * nx, -dl * ny);
  applyPos(B, rbx, rby, dl * nx, dl * ny);
}

function solvePulley(j, h) {
  const A = j.a, B = j.b;
  const rax = A.c * j.ax - A.s * j.ay, ray = A.s * j.ax + A.c * j.ay;
  const rbx = B.c * j.bx - B.s * j.by, rby = B.s * j.bx + B.c * j.by;
  const dax = A.x + rax - j.g1[0], day = A.y + ray - j.g1[1], dbx = B.x + rbx - j.g2[0], dby = B.y + rby - j.g2[1];
  const la = Math.hypot(dax, day), lb = Math.hypot(dbx, dby);
  const C = la + j.ratio * lb - j.len;
  if (C <= 0 || la < 1e-9 || lb < 1e-9) return;
  const nax = dax / la, nay = day / la, nbx = dbx / lb, nby = dby / lb;
  const k = j.ratio;
  const w = wgen(A, rax, ray, nax, nay) + k * k * wgen(B, rbx, rby, nbx, nby);
  const at = j.comp / (h * h);
  if (w + at <= 0) return;
  const dl = (-C - at * j.lam) / (w + at);
  j.lam += dl;
  applyPos(A, rax, ray, dl * nax, dl * nay);
  applyPos(B, rbx, rby, dl * k * nbx, dl * k * nby);
}

function solveAngle(j) {
  const A = j.a, B = j.b;
  const rel = B.a - (A ? A.a : 0) - j.ref;
  let C;
  if (rel < j.lo) C = rel - j.lo; else if (rel > j.hi) C = rel - j.hi; else return;
  const w = (A && A.dynamic ? A.iI : 0) + (B.dynamic ? B.iI : 0);
  if (w <= 0) return;
  const dl = -C / w;
  j.lam += dl;
  if (B.dynamic) { B.a += dl * B.iI; B.c = Math.cos(B.a); B.s = Math.sin(B.a); }
  if (A && A.dynamic) { A.a -= dl * A.iI; A.c = Math.cos(A.a); A.s = Math.sin(A.a); }
}

function solveLine(j) {
  const B = j.b;
  const nx = -j.uy, ny = j.ux;
  const dx = B.x - j.ox, dy = B.y - j.oy;
  const off = dx * nx + dy * ny;
  B.x -= off * nx; B.y -= off * ny;
  const s = dx * j.ux + dy * j.uy;
  if (s < j.lo) { B.x += (j.lo - s) * j.ux; B.y += (j.lo - s) * j.uy; }
  else if (s > j.hi) { B.x -= (s - j.hi) * j.ux; B.y -= (s - j.hi) * j.uy; }
}

// ---------- world ----------
export class World {
  constructor() {
    this.bodies = [];
    this.joints = [];
    this.springs = []; // {b, ux, uy, ox, oy, rest, k, c} Hooke springs along a line
    this.gx = 0; this.gy = -GRAVITY;
    this.t = 0;
    this.contacts = [];
    this.events = [];
    this.touching = new Set();
    this.touchNow = new Set();
    this.onForces = null; // (world) => adds field accelerations to body.ax/ay
  }

  add(b) { this.bodies.push(b); return b; }
  remove(b) {
    const i = this.bodies.indexOf(b);
    if (i >= 0) this.bodies.splice(i, 1);
    this.joints = this.joints.filter((j) => j.a !== b && j.b !== b);
    this.springs = this.springs.filter((s) => s.b !== b);
  }
  addJoint(j) { this.joints.push(j); return j; }
  removeJoint(j) { const i = this.joints.indexOf(j); if (i >= 0) this.joints.splice(i, 1); j.on = false; }

  step() {
    const bodies = this.bodies;
    for (const b of bodies) {
      b.rx = b.x; b.ry = b.y; b.ra = b.a;
      b.loadAcc = 0; b.hitJ = 0;
      if (b.type === 'dynamic') { b.ax = this.gx * b.gs; b.ay = this.gy * b.gs; b.aw = 0; }
    }
    for (const j of this.joints) j.forceAcc = 0;
    if (this.onForces) this.onForces(this);
    const h = TICK / SUB;
    this.touchNow.clear();
    for (let s = 0; s < SUB; s++) this.substep(h);
    for (const b of bodies) b.load = b.loadAcc / SUB;
    for (const j of this.joints) j.force = j.forceAcc / SUB;
    const t = this.touching; this.touching = this.touchNow; this.touchNow = t;
    this.t += TICK;
  }

  substep(h) {
    const bodies = this.bodies;
    for (const b of bodies) {
      b.px = b.x; b.py = b.y; b.pa = b.a;
      if (b.type === 'dynamic') {
        b.vx += b.ax * h; b.vy += b.ay * h; b.w += b.aw * h;
        for (const sp of this.springs) {
          if (sp.b !== b) continue;
          const s = (b.x - sp.ox) * sp.ux + (b.y - sp.oy) * sp.uy;
          const vs = b.vx * sp.ux + b.vy * sp.uy;
          const f = -sp.k * (s - sp.rest) - sp.c * vs;
          b.vx += sp.ux * f * b.im * h; b.vy += sp.uy * f * b.im * h;
        }
        const ld = 1 / (1 + h * b.ld), ad = 1 / (1 + h * b.ad);
        b.vx *= ld; b.vy *= ld; b.w *= ad;
        const sp = b.vx * b.vx + b.vy * b.vy;
        if (sp > MAXV * MAXV) { const k = MAXV / Math.sqrt(sp); b.vx *= k; b.vy *= k; }
        if (b.fixedRot) b.w = 0;
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
        b.updateShapes();
      } else if (b.type === 'kinematic') {
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
        b.updateShapes();
      }
    }
    // contacts from the predicted positions
    const list = this.contacts;
    list.length = 0;
    for (let i = 0; i < bodies.length; i++) {
      const A = bodies[i];
      for (let k = i + 1; k < bodies.length; k++) {
        const B = bodies[k];
        if (A.type !== 'dynamic' && B.type !== 'dynamic') continue;
        if (!(A.mask & B.cat) || !(B.mask & A.cat)) continue;
        if (A.x1 < B.x0 || B.x1 < A.x0 || A.y1 < B.y0 || B.y1 < A.y0) continue;
        if ((A.ignore && A.ignore.has(B)) || (B.ignore && B.ignore.has(A))) continue;
        for (const sa of A.shapes) for (const sb of B.shapes) collideShapes(list, A, sa, B, sb);
      }
    }
    for (const j of this.joints) j.lam = 0;
    for (const b of bodies) b.touch = 0;
    // positions: joints, then contacts
    for (const j of this.joints) {
      if (j.kind === 'rope' || j.kind === 'rod' || j.kind === 'pin') solveDist(j, h);
      else if (j.kind === 'pulley') solvePulley(j, h);
      else if (j.kind === 'angle') solveAngle(j);
      else if (j.kind === 'line') solveLine(j);
    }
    // normal corrections first, friction afterwards
    for (const m of list) this.solveContact(m, h);
    for (const m of list) this.solveFriction(m, h);
    // velocities
    for (const b of bodies) {
      if (b.type !== 'dynamic') {
        if (b.type === 'kinematic') continue;
        continue;
      }
      b.vx = (b.x - b.px) / h; b.vy = (b.y - b.py) / h; b.w = (b.a - b.pa) / h;
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.a)) {
        b.x = b.rx; b.y = b.ry; b.a = b.ra; b.vx = b.vy = b.w = 0; b.updateShapes();
      }
    }
    for (const m of list) this.contactVel(m, h);
    for (const j of this.joints) j.forceAcc += Math.abs(j.lam) / (h * h);
  }

  // normal correction of one manifold: both points of a resting box are solved together (2×2),
  // so the order of the points does not rock the body
  solveContact(m, h) {
    const A = m.A, B = m.B, nx = m.nx, ny = m.ny, n = m.n, P = m.p;
    const r = this._r || (this._r = new Float64Array(16));
    const d = this._d || (this._d = new Float64Array(2));
    let any = false;
    for (let i = 0; i < n; i++) {
      const q = P[i];
      const rax = A.c * q.lax - A.s * q.lay, ray = A.s * q.lax + A.c * q.lay;
      const rbx = B.c * q.lbx - B.s * q.lby, rby = B.s * q.lbx + B.c * q.lby;
      r[i * 4] = rax; r[i * 4 + 1] = ray; r[i * 4 + 2] = rbx; r[i * 4 + 3] = rby;
      d[i] = (A.x + rax - B.x - rbx) * nx + (A.y + ray - B.y - rby) * ny;
      if (d[i] > 0) {
        any = true;
        const vax = A.vx - A.w * ray, vay = A.vy + A.w * rax, vbx = B.vx - B.w * rby, vby = B.vy + B.w * rbx;
        q.pre = (vax - vbx) * nx + (vay - vby) * ny;
      }
    }
    if (!any) return;
    const l = this.blockSolve(A, B, nx, ny, n, r, d, true);
    if (!l) return;
    for (let i = 0; i < n; i++) {
      const dl = l[i];
      if (dl <= 0) continue;
      P[i].ln += dl;
      applyPos(A, r[i * 4], r[i * 4 + 1], -dl * nx, -dl * ny);
      applyPos(B, r[i * 4 + 2], r[i * 4 + 3], dl * nx, dl * ny);
      A.loadAcc += dl / (h * h); B.loadAcc += dl / (h * h);
    }
    A.touch++; B.touch++;
    const key = A.id < B.id ? A.id * 65536 + B.id : B.id * 65536 + A.id;
    this.touchNow.add(key);
  }

  // Solves K·λ = rhs for one or two contact points along n. K couples the points through the
  // bodies' rotation. With clamp, λ stays >= 0 (contacts only push).
  blockSolve(A, B, nx, ny, n, r, rhs, clamp) {
    const out = this._l || (this._l = new Float64Array(2));
    const c = (b, rx, ry) => rx * ny - ry * nx;
    const ia = A.dynamic ? A.im : 0, iia = A.dynamic ? A.iI : 0, ib = B.dynamic ? B.im : 0, iib = B.dynamic ? B.iI : 0;
    const ca1 = c(A, r[0], r[1]), cb1 = c(B, r[2], r[3]);
    const k11 = ia + iia * ca1 * ca1 + ib + iib * cb1 * cb1;
    if (n === 1) {
      if (k11 <= 0) return null;
      out[0] = rhs[0] / k11;
      if (clamp && out[0] < 0) out[0] = 0;
      return out;
    }
    const ca2 = c(A, r[4], r[5]), cb2 = c(B, r[6], r[7]);
    const k22 = ia + iia * ca2 * ca2 + ib + iib * cb2 * cb2;
    const k12 = ia + iia * ca1 * ca2 + ib + iib * cb1 * cb2;
    if (k11 <= 0 || k22 <= 0) return null;
    const det = k11 * k22 - k12 * k12;
    // a well conditioned pair is solved together; points that almost coincide would give huge
    // opposite impulses, so they and mixed signs fall back to one point after the other
    if (det > 1e-3 * k11 * k22) {
      const l1 = (rhs[0] * k22 - rhs[1] * k12) / det, l2 = (rhs[1] * k11 - rhs[0] * k12) / det;
      if (clamp ? l1 >= 0 && l2 >= 0 : (l1 >= 0) === (l2 >= 0)) { out[0] = l1; out[1] = l2; return out; }
    }
    if (!clamp) { out[0] = rhs[0] / k11; out[1] = (rhs[1] - k12 * out[0]) / k22; return out; }
    // one point alone carries it
    const s1 = Math.max(0, rhs[0] / k11), s2 = Math.max(0, rhs[1] / k22);
    if (s1 > 0 && rhs[1] - k12 * s1 <= 0) { out[0] = s1; out[1] = 0; return out; }
    if (s2 > 0 && rhs[0] - k12 * s2 <= 0) { out[0] = 0; out[1] = s2; return out; }
    out[0] = s1; out[1] = Math.max(0, (rhs[1] - k12 * s1) / k22);
    return out;
  }

  // static friction at the centre of the manifold: undo the sideways slip of this substep as
  // long as it needs less than mu times the normal correction
  solveFriction(m, h) {
    let ln = 0;
    for (const q of m.p) ln += q.ln;
    if (ln <= 0) return;
    const A = m.A, B = m.B, nx = m.nx, ny = m.ny;
    const mu = Math.sqrt(A.mu * B.mu);
    if (mu <= 0) return;
    let lax = 0, lay = 0, lbx = 0, lby = 0;
    for (const q of m.p) { lax += q.lax; lay += q.lay; lbx += q.lbx; lby += q.lby; }
    lax /= m.n; lay /= m.n; lbx /= m.n; lby /= m.n;
    const rax = A.c * lax - A.s * lay, ray = A.s * lax + A.c * lay;
    const rbx = B.c * lbx - B.s * lby, rby = B.s * lbx + B.c * lby;
    const pac = Math.cos(A.pa), pas = Math.sin(A.pa), pbc = Math.cos(B.pa), pbs = Math.sin(B.pa);
    const pax0 = A.px + pac * lax - pas * lay, pay0 = A.py + pas * lax + pac * lay;
    const pbx0 = B.px + pbc * lbx - pbs * lby, pby0 = B.py + pbs * lbx + pbc * lby;
    let dpx = A.x + rax - pax0 - (B.x + rbx - pbx0), dpy = A.y + ray - pay0 - (B.y + rby - pby0);
    // a belt moves its surface along: its contact point travels with the surface
    if (B.surf) { dpx -= B.surf * B.c * h; dpy -= B.surf * B.s * h; }
    if (A.surf) { dpx += A.surf * A.c * h; dpy += A.surf * A.s * h; }
    const dn = dpx * nx + dpy * ny;
    const tx = dpx - dn * nx, ty = dpy - dn * ny, tl = Math.hypot(tx, ty);
    if (tl < 1e-12) return;
    const ux = tx / tl, uy = ty / tl;
    const wt = wgen(A, rax, ray, ux, uy) + wgen(B, rbx, rby, ux, uy);
    if (wt <= 0) return;
    const dlt = tl / wt;
    if (Math.abs(m.lt + dlt) < mu * ln) {
      m.lt += dlt;
      applyPos(A, rax, ray, -dlt * ux, -dlt * uy);
      applyPos(B, rbx, rby, dlt * ux, dlt * uy);
    }
  }

  // velocities after the position step: dynamic friction, then restitution (bounce off with e
  // times the approach speed, come to rest without jitter)
  contactVel(m, h) {
    const A = m.A, B = m.B, nx = m.nx, ny = m.ny, n = m.n, P = m.p;
    let ln = 0;
    for (const q of P) ln += q.ln;
    if (ln <= 0) return;
    const mu = Math.sqrt(A.mu * B.mu);
    const r = this._r, rhs = this._d;
    // friction at the centre of the manifold
    let lax = 0, lay = 0, lbx = 0, lby = 0;
    for (const q of P) { lax += q.lax; lay += q.lay; lbx += q.lbx; lby += q.lby; }
    lax /= n; lay /= n; lbx /= n; lby /= n;
    {
      const rax = A.c * lax - A.s * lay, ray = A.s * lax + A.c * lay;
      const rbx = B.c * lbx - B.s * lby, rby = B.s * lbx + B.c * lby;
      let vbx = B.vx - B.w * rby, vby = B.vy + B.w * rbx;
      if (B.surf) { vbx += B.surf * B.c; vby += B.surf * B.s; }
      let vax = A.vx - A.w * ray, vay = A.vy + A.w * rax;
      if (A.surf) { vax += A.surf * A.c; vay += A.surf * A.s; }
      const rvx = vax - vbx, rvy = vay - vby, vn = rvx * nx + rvy * ny;
      const tx = rvx - vn * nx, ty = rvy - vn * ny, vt = Math.hypot(tx, ty);
      if (vt > 1e-9 && mu > 0) {
        const ux = tx / vt, uy = ty / vt;
        const wt = wgen(A, rax, ray, ux, uy) + wgen(B, rbx, rby, ux, uy);
        if (wt > 0) {
          // Coulomb: the impulse is at most mu times the normal impulse of this substep
          const j = Math.min((mu * ln) / h, vt / wt);
          applyVel(A, rax, ray, -j * ux, -j * uy);
          applyVel(B, rbx, rby, j * ux, j * uy);
        }
      }
    }
    const e = Math.sqrt(A.e * B.e), thresh = 2 * GRAVITY * h; // padded surfaces swallow the bounce
    let pre = 0;
    for (let i = 0; i < n; i++) {
      const q = P[i];
      const rax = A.c * q.lax - A.s * q.lay, ray = A.s * q.lax + A.c * q.lay;
      const rbx = B.c * q.lbx - B.s * q.lby, rby = B.s * q.lbx + B.c * q.lby;
      r[i * 4] = rax; r[i * 4 + 1] = ray; r[i * 4 + 2] = rbx; r[i * 4 + 3] = rby;
      const vbx = B.vx - B.w * rby, vby = B.vy + B.w * rbx, vax = A.vx - A.w * ray, vay = A.vy + A.w * rax;
      const vn = (vax - vbx) * nx + (vay - vby) * ny;
      const target = q.ln > 0 && q.pre > thresh ? -e * q.pre : 0;
      rhs[i] = q.ln > 0 ? vn - target : Math.max(0, vn);
      if (q.ln > 0 && q.pre > pre) pre = q.pre;
    }
    const l = this.blockSolve(A, B, nx, ny, n, r, rhs, false);
    if (!l) return;
    let jsum = 0;
    for (let i = 0; i < n; i++) {
      const j = l[i];
      applyVel(A, r[i * 4], r[i * 4 + 1], -j * nx, -j * ny);
      applyVel(B, r[i * 4 + 2], r[i * 4 + 3], j * nx, j * ny);
      jsum += j;
    }
    if (jsum > A.hitJ) A.hitJ = jsum;
    if (jsum > B.hitJ) B.hitJ = jsum;
    if (pre > 6) {
      const key = A.id < B.id ? A.id * 65536 + B.id : B.id * 65536 + A.id;
      if ((!this.touching.has(key) || pre > 30) && !this.events.some((ev) => ev.key === key)) {
        const [x, y] = A.toWorld(P[0].lax, P[0].lay);
        this.events.push({ type: 'hit', key, a: A, b: B, x, y, v: pre, j: jsum });
      }
    }
    // rolling resistance of spheres: proportional to the normal force of this contact (ln / h²),
    // so a ball pressed against a magnet stops rolling sooner than one lying on the floor;
    // capped at 4 g so that the short peak of an impact does not stop a spin
    for (const b of [A, B]) {
      if (b.type !== 'dynamic' || b.shapes[0].k !== 'c' || !b.sphere) continue;
      const load = Math.min((ln / (h * h)) * b.im, 4 * GRAVITY);
      const rr = b.shapes[0].r, dw = (b.roll * load * h) / rr;
      b.w = Math.abs(b.w) <= dw ? 0 : b.w - Math.sign(b.w) * dw;
    }
  }
}

// ---------- helpers ----------
// distance between segments p1-p2 and q1-q2
export function segDist(p1x, p1y, p2x, p2y, q1x, q1y, q2x, q2y) {
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  const rx = p2x - p1x, ry = p2y - p1y, sx = q2x - q1x, sy = q2y - q1y;
  const den = cross(rx, ry, sx, sy);
  if (Math.abs(den) > 1e-12) {
    const t = cross(q1x - p1x, q1y - p1y, sx, sy) / den, u = cross(q1x - p1x, q1y - p1y, rx, ry) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { d: 0, t, u };
  }
  const ptSeg = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
    return [Math.hypot(px - ax - t * dx, py - ay - t * dy), t];
  };
  const a = ptSeg(q1x, q1y, p1x, p1y, p2x, p2y), b = ptSeg(q2x, q2y, p1x, p1y, p2x, p2y);
  const c = ptSeg(p1x, p1y, q1x, q1y, q2x, q2y), d = ptSeg(p2x, p2y, q1x, q1y, q2x, q2y);
  let best = { d: a[0], t: a[1], u: 0 };
  if (b[0] < best.d) best = { d: b[0], t: b[1], u: 1 };
  if (c[0] < best.d) best = { d: c[0], t: 0, u: c[1] };
  if (d[0] < best.d) best = { d: d[0], t: 1, u: d[1] };
  return best;
}
