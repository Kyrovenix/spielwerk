// An aircraft design: parts with position, rotation, mirror flag, parent and colour.
// Every part except the first one (the root) hangs on a parent it touches, so nothing can float.
// This module places parts (anchors, snapping, trailing edges, symmetry), checks overlaps with
// oriented boxes, removes whole branches, keeps an undo history and (de)serialises designs.
import { PART, SECTIONS } from './parts.js';
import { v3, vsub, vadd, vdot, vcross, vnorm, vscale, vlen, qmat, qfromMat, q4, qmul, qaxis, m3mulv, m3T, clamp } from './math.js';

export const DESIGN_VERSION = 1;
const EPS = 1e-6;

// ---------- transforms (r: 3x3 row-major incl. mirror, t: translation) ----------
export function partMatrix(pt) {
  const r = qmat(Q(pt.q));
  if (pt.m) { r[0] = -r[0]; r[3] = -r[3]; r[6] = -r[6]; }
  return { r, t: { x: pt.p[0], y: pt.p[1], z: pt.p[2] } };
}
const mmul = (a, b) => {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return o;
};
export const compose = (A, B) => ({ r: mmul(A.r, B.r), t: vadd(v3(), m3mulv(v3(), A.r, B.t), A.t) });
export const invert = (A) => { const rt = m3T(A.r); return { r: rt, t: vscale(v3(), m3mulv(v3(), rt, A.t), -1) }; };
export const tpoint = (X, a) => { const o = m3mulv(v3(), X.r, Array.isArray(a) ? { x: a[0], y: a[1], z: a[2] } : a); o.x += X.t.x; o.y += X.t.y; o.z += X.t.z; return o; };
export const tdir = (X, a) => m3mulv(v3(), X.r, Array.isArray(a) ? { x: a[0], y: a[1], z: a[2] } : a);
const det3 = (r) => r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]);
// matrix -> {p, q, m}
export function decompose(X) {
  const r = X.r.slice();
  let m = 0;
  if (det3(r) < 0) { m = 1; r[0] = -r[0]; r[3] = -r[3]; r[6] = -r[6]; }
  const q = qfromMat(r);
  return { p: [X.t.x, X.t.y, X.t.z], q: [q.x, q.y, q.z, q.w], m };
}
const Q = (a) => ({ x: a[0], y: a[1], z: a[2], w: a[3] });
// mirror a placement across the plane x = 0
export function mirrorPlacement(pl) {
  return { p: [-pl.p[0], pl.p[1], pl.p[2]], q: [pl.q[0], -pl.q[1], -pl.q[2], pl.q[3]], m: pl.m ? 0 : 1 };
}
const round = (v, s) => Math.round(v / s) * s;
const r4 = (v) => Math.round(v * 10000) / 10000;

// ---------- oriented boxes ----------
export function partOBB(pt, shrink = 0) {
  const T = PART[pt.type], X = partMatrix(pt), [mn, mx] = T.box;
  const c = tpoint(X, [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2]);
  const ax = [tdir(X, [1, 0, 0]), tdir(X, [0, 1, 0]), tdir(X, [0, 0, 1])];
  const h = [Math.max(0.006, (mx[0] - mn[0]) / 2 - shrink), Math.max(0.006, (mx[1] - mn[1]) / 2 - shrink), Math.max(0.006, (mx[2] - mn[2]) / 2 - shrink)];
  return { c, ax, h };
}
// box shrunk to a core: overlaps only count when parts really sit inside each other, so parts
// may touch, cut slightly into each other and sit close together like in a real airframe
export function partCore(pt) {
  const o = partOBB(pt, 0);
  o.h = o.h.map((v) => Math.max(0.006, v * 0.55 - 0.02));
  return o;
}
// separating axis test of two oriented boxes
export function obbOverlap(A, B) {
  const R = [], AR = [];
  for (let i = 0; i < 3; i++) { R[i] = []; AR[i] = []; for (let j = 0; j < 3; j++) { R[i][j] = vdot(A.ax[i], B.ax[j]); AR[i][j] = Math.abs(R[i][j]) + 1e-6; } }
  const d = vsub(v3(), B.c, A.c);
  const t = [vdot(d, A.ax[0]), vdot(d, A.ax[1]), vdot(d, A.ax[2])];
  for (let i = 0; i < 3; i++) { const ra = A.h[i], rb = B.h[0] * AR[i][0] + B.h[1] * AR[i][1] + B.h[2] * AR[i][2]; if (Math.abs(t[i]) > ra + rb) return false; }
  for (let j = 0; j < 3; j++) { const ra = A.h[0] * AR[0][j] + A.h[1] * AR[1][j] + A.h[2] * AR[2][j], rb = B.h[j]; if (Math.abs(t[0] * R[0][j] + t[1] * R[1][j] + t[2] * R[2][j]) > ra + rb) return false; }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3;
    const ra = A.h[i1] * AR[i2][j] + A.h[i2] * AR[i1][j], rb = B.h[j1] * AR[i][j2] + B.h[j2] * AR[i][j1];
    if (Math.abs(t[i2] * R[i1][j] - t[i1] * R[i2][j]) > ra + rb) return false;
  }
  return true;
}
// do two boxes touch (or overlap) within a gap?
function obbTouch(A, B, gap) {
  const a = { c: A.c, ax: A.ax, h: A.h.map((v) => v + gap) };
  return obbOverlap(a, B);
}

// ---------- wing helpers ----------
// lifting surface axes of a part in its own frame
export function liftAxes(T) {
  if (T.kind === 'wing' && T.vertical) return { span: [0, 1, 0], normal: [-1, 0, 0] };
  return { span: [1, 0, 0], normal: [0, 1, 0] };
}
// point of a wing in its own frame from span position s and chord position z
export function wingPoint(T, s, z) {
  return T.vertical ? [0, s, z] : [s, 0, z];
}
// trailing edge of a wing part in design space: { a: root point, b: tip point }
export function trailingEdge(pt) {
  const T = PART[pt.type], w = T.wing, X = partMatrix(pt);
  const rTE = w.cr / 2, tTE = -w.cr / 2 + w.sweep + w.ct;
  return { a: tpoint(X, wingPoint(T, 0, rTE)), b: tpoint(X, wingPoint(T, w.span, tTE)), X, T };
}

const AXES = [['+x', 1, 0, 0], ['-x', -1, 0, 0], ['+y', 0, 1, 0], ['-y', 0, -1, 0], ['+z', 0, 0, 1], ['-z', 0, 0, -1]];
function snapAxis(n) {
  let best = AXES[0], bd = -2;
  for (const a of AXES) { const d = n.x * a[1] + n.y * a[2] + n.z * a[3]; if (d > bd) { bd = d; best = a; } }
  return { key: best[0], v: { x: best[1], y: best[2], z: best[3] } };
}

let uid = 1;
export const newId = () => 'p' + (Date.now() % 1e8).toString(36) + (uid++).toString(36);

// ---------- the design ----------
export class Design {
  constructor(data) {
    this.name = 'Neues Flugzeug';
    this.id = 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    this.parts = [];
    this.fuel = 1; // fill level for the next flight 0..1
    this.paid = 0; // value of the parts already paid for (career)
    this.created = new Date().toISOString();
    this.updated = this.created;
    this.damage = {}; // part id -> health 0..1 kept between flights (career)
    this.flights = 0;
    if (data) this.load(data);
    this.undo = []; this.redo = [];
  }

  load(d) {
    this.name = String(d.name || 'Flugzeug').slice(0, 40);
    if (d.id) this.id = String(d.id);
    this.fuel = Number.isFinite(+d.fuel) ? clamp(+d.fuel, 0, 1) : 1;
    this.paid = +d.paid || 0;
    this.created = d.created || this.created;
    this.updated = d.updated || this.updated;
    this.damage = d.damage && typeof d.damage === 'object' ? { ...d.damage } : {};
    this.flights = d.flights | 0;
    this.fuelLeft = Number.isFinite(+d.fuelLeft) ? +d.fuelLeft : 0;
    this.kwhLeft = Number.isFinite(+d.kwhLeft) ? +d.kwhLeft : 0;
    this.parts = [];
    for (const p of d.parts || []) {
      if (!PART[p.type]) continue;
      this.parts.push({ id: String(p.id), type: p.type, p: p.p.map(Number), q: p.q.map(Number), m: p.m ? 1 : 0, parent: p.parent || null, sym: p.sym || null, color: p.color || null, face: p.face || null });
    }
    // drop parts whose parent is missing (damaged data): keeps the "nothing floats" rule
    const ids = new Set(this.parts.map((p) => p.id));
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        if (i > 0 && (!p.parent || !ids.has(p.parent))) { ids.delete(p.id); this.parts.splice(i, 1); changed = true; }
      }
    }
    for (const p of this.parts) if (p.sym && !ids.has(p.sym)) p.sym = null;
    if (this.parts[0]) this.parts[0].parent = null;
  }

  toJSON() {
    return {
      v: DESIGN_VERSION, id: this.id, name: this.name, fuel: this.fuel, paid: this.paid, created: this.created, updated: this.updated, damage: this.damage, flights: this.flights, fuelLeft: Math.round((this.fuelLeft || 0) * 10) / 10, kwhLeft: Math.round((this.kwhLeft || 0) * 10) / 10,
      parts: this.parts.map((p) => ({ id: p.id, type: p.type, p: p.p.map(r4), q: p.q.map(r4), m: p.m, parent: p.parent, sym: p.sym, color: p.color, face: p.face })),
    };
  }
  clone() { const d = new Design(JSON.parse(JSON.stringify(this.toJSON()))); return d; }

  get(id) { return this.parts.find((p) => p.id === id) || null; }
  get root() { return this.parts[0] || null; }
  children(id) { return this.parts.filter((p) => p.parent === id); }
  // ids of a part and everything that hangs on it
  subtree(id) {
    const out = [id];
    for (let i = 0; i < out.length; i++) for (const p of this.parts) if (p.parent === out[i]) out.push(p.id);
    return out;
  }
  value() { let v = 0; for (const p of this.parts) v += PART[p.type].price; return v; }
  count(type) { return this.parts.filter((p) => p.type === type).length; }

  // ---------- history ----------
  snapshot() { return JSON.stringify(this.parts); }
  remember() {
    this.undo.push(this.snapshot());
    if (this.undo.length > 120) this.undo.shift();
    this.redo.length = 0;
  }
  doUndo() { if (!this.undo.length) return false; this.redo.push(this.snapshot()); this.parts = JSON.parse(this.undo.pop()); return true; }
  doRedo() { if (!this.redo.length) return false; this.undo.push(this.snapshot()); this.parts = JSON.parse(this.redo.pop()); return true; }

  // ---------- placing ----------
  // Where a part of `type` would go when the pointer is on `hit` (design space point + normal on part
  // hit.id). rot: user rotation quaternion [x,y,z,w]. Returns a placement with validity and the
  // placement of the symmetric twin when `sym` is on.
  place(type, hit, rot, opts = {}) {
    const T = PART[type];
    if (!T) return null;
    const grid = opts.grid ?? 0.05;
    let res;
    if (!this.parts.length) {
      // the first part sits at the origin
      res = { p: [0, 0, 0], q: rot ? rot.slice() : [0, 0, 0, 1], m: 0, parent: null, face: null };
    } else {
      if (!hit) return null;
      const target = this.get(hit.id);
      if (!target) return null;
      if (T.kind === 'control') res = this.placeOnEdge(T, target, hit);
      else res = this.placeOnSurface(T, target, hit, rot, grid, opts);
      if (!res) return { valid: false, reason: T.kind === 'control' ? 'Steuerflächen kommen an die Hinterkante eines Flügels oder Leitwerks.' : 'Hier kann das Teil nicht befestigt werden.' };
      res.parent = target.id;
    }
    res.type = type;
    this.validate(res, opts.ignore);
    if (opts.sym && res.valid && res.parent) {
      const tw = this.twinOf(res, opts.ignore);
      if (tw) {
        res.twin = tw;
        if (!tw.valid) { res.valid = false; res.reason = 'Das gespiegelte Gegenstück hat keinen Platz: ' + (tw.reason || ''); }
      }
    }
    return res;
  }

  // the mirrored twin of a placement, or null when the part sits on the centre line
  twinOf(res, ignore) {
    const T = PART[res.type];
    const centered = Math.abs(res.p[0]) < 0.03 && !T.chiral && Math.abs(res.q[1]) < 1e-3 && Math.abs(res.q[2]) < 1e-3;
    if (centered) return null;
    // a part whose body sits on the centre line (rudder on a fin, fin on the fuselage) has no twin
    if (Math.abs(partOBB({ type: res.type, p: res.p, q: res.q, m: res.m }).c.x) < 0.05) return null;
    const mp = mirrorPlacement(res);
    const parent = this.get(res.parent);
    const tparent = parent && parent.sym ? parent.sym : res.parent;
    const tw = { ...mp, type: res.type, parent: tparent, face: res.face ? [-res.face[0], res.face[1], res.face[2]] : null };
    // the twin must not overlap the original either
    this.validate(tw, ignore, [res]);
    return tw;
  }

  placeOnSurface(T, target, hit, rot, grid, opts) {
    const TT = PART[target.type];
    let P = { x: hit.point[0], y: hit.point[1], z: hit.point[2] };
    const N = vnorm(v3(), { x: hit.normal[0], y: hit.normal[1], z: hit.normal[2] });
    const n = snapAxis(N);
    const X = partMatrix(target);
    // fuselage stacking: snap onto the centre of the front or back face
    if (T.isFuselage && TT.isFuselage && Math.abs(n.v.z) > 0.5) {
      const inv = invert(X);
      const lp = tpoint(inv, P), ln = tdir(inv, n.v);
      if (Math.abs(ln.z) > 0.5) {
        const key = ln.z > 0 ? '+z' : '-z';
        P = tpoint(X, TT.anchors[key]);
      }
    } else if (grid > 0) {
      // snap along the surface, keep the depth
      if (Math.abs(n.v.x) < 0.5) P.x = round(P.x, grid);
      if (Math.abs(n.v.y) < 0.5) P.y = round(P.y, grid);
      if (Math.abs(n.v.z) < 0.5) P.z = round(P.z, grid);
      if (Math.abs(n.v.x) < 0.5 && Math.abs(P.x) < 0.09) P.x = 0;
      // centre line of a fuselage side: snap the height to the middle
      if (TT.isFuselage && Math.abs(n.v.x) > 0.5) {
        const c = tpoint(X, [0, 0, 0]);
        if (Math.abs(P.y - c.y) < 0.12) P.y = c.y;
      }
    }
    // chiral parts on the left side are built mirrored, so a left wing is a real left wing
    let mirror = false;
    if (T.chiral && (n.v.x < -0.5 || (Math.abs(n.v.x) < 0.5 && P.x < -0.04))) mirror = true;
    let Pm = P, nm = n.v;
    if (mirror) { Pm = { x: -P.x, y: P.y, z: P.z }; nm = { x: -n.v.x, y: n.v.y, z: n.v.z }; }
    const q = rot ? rot : [0, 0, 0, 1];
    const R = qmat(Q(q));
    // which side of the part faces the surface
    const dl = m3mulv(v3(), m3T(R), { x: -nm.x, y: -nm.y, z: -nm.z });
    const side = snapAxis(dl).key;
    const a = T.anchors[side];
    const ra = m3mulv(v3(), R, { x: a[0], y: a[1], z: a[2] });
    let pl = { p: [Pm.x - ra.x, Pm.y - ra.y, Pm.z - ra.z], q: q.slice(), m: 0, face: [nm.x, nm.y, nm.z], side };
    if (mirror) { const mp = mirrorPlacement(pl); pl = { ...mp, face: [n.v.x, n.v.y, n.v.z], side }; }
    return pl;
  }

  // control surfaces: hinge on the trailing edge of the wing under the pointer
  placeOnEdge(T, target, hit) {
    const TT = PART[target.type];
    if (TT.kind !== 'wing') return null;
    const te = trailingEdge(target);
    const e = vsub(v3(), te.b, te.a), L = vlen(e);
    if (L < 0.1) return null;
    const es = vscale(v3(), e, 1 / L);
    const P = { x: hit.point[0], y: hit.point[1], z: hit.point[2] };
    let s = vdot(vsub(v3(), P, te.a), es);
    const half = T.control.span / 2;
    s = L <= T.control.span ? L / 2 : clamp(Math.round(s / 0.05) * 0.05, half, L - half);
    const pos = vadd(v3(), te.a, vscale(v3(), es, s));
    const ax = liftAxes(TT);
    const nw = vnorm(v3(), tdir(te.X, ax.normal));
    let zb = tdir(te.X, [0, 0, 1]);
    zb = vnorm(v3(), vsub(v3(), zb, vscale(v3(), es, vdot(zb, es))));
    // frame columns: span, normal, back
    const F = [es.x, nw.x, zb.x, es.y, nw.y, zb.y, es.z, nw.z, zb.z];
    let m = 0;
    if (det3(F) < 0) { m = 1; F[0] = -F[0]; F[3] = -F[3]; F[6] = -F[6]; }
    const qq = qfromMat(F);
    return { p: [pos.x, pos.y, pos.z], q: [qq.x, qq.y, qq.z, qq.w], m, face: [zb.x, zb.y, zb.z], edge: s / L };
  }

  // parts a new part may touch or slightly cut into: its parent, the fuselage segments joined to
  // a fuselage parent (gear legs at a joint), and for control surfaces the body their wing sits on
  allowedNear(parentId, type) {
    const out = new Set();
    const par = this.get(parentId);
    if (!par) return out;
    out.add(par.id);
    const PT = PART[par.type];
    if (PT.isFuselage) {
      const gp = this.get(par.parent);
      if (gp && PART[gp.type].isFuselage) out.add(gp.id);
      for (const ch of this.parts) if (ch.parent === par.id && PART[ch.type].isFuselage) out.add(ch.id);
    }
    if (PART[type]?.kind === 'control' && par.parent) out.add(par.parent);
    return out;
  }

  // validity: no overlap with other parts (except the parent), must touch the parent
  validate(res, ignore, extra = []) {
    res.valid = true; res.reason = '';
    const pt = { type: res.type, p: res.p, q: res.q, m: res.m };
    const A = partCore(pt);
    const skip = new Set(ignore || []);
    for (const id of this.allowedNear(res.parent, res.type)) skip.add(id);
    for (const o of this.parts) {
      if (o.id === res.parent || skip.has(o.id)) continue;
      if (obbOverlap(A, partCore(o))) { res.valid = false; res.reason = `Steckt in «${PART[o.type].name}».`; res.hitId = o.id; return res; }
    }
    for (const o of extra) {
      if (obbOverlap(A, partCore({ type: o.type, p: o.p, q: o.q, m: o.m }))) { res.valid = false; res.reason = 'Steckt im gespiegelten Gegenstück.'; return res; }
    }
    if (res.parent) {
      const par = this.get(res.parent);
      if (!par) { res.valid = false; res.reason = 'Kein Befestigungspunkt.'; return res; }
      if (!obbTouch(partOBB(pt, 0), partOBB(par, 0), 0.03)) { res.valid = false; res.reason = 'Das Teil berührt nichts, an dem es halten kann.'; }
    }
    return res;
  }

  // adds a validated placement (and its twin); returns the new part ids
  add(res, color) {
    const id = newId();
    const part = { id, type: res.type, p: res.p.map(r4), q: res.q.map(r4), m: res.m, parent: res.parent || null, sym: null, color: color || null, face: res.face ? res.face.map(r4) : null };
    this.parts.push(part);
    const ids = [id];
    if (res.twin && res.twin.valid) {
      const tid = newId();
      this.parts.push({ id: tid, type: res.type, p: res.twin.p.map(r4), q: res.twin.q.map(r4), m: res.twin.m, parent: res.twin.parent, sym: id, color: color || null, face: res.twin.face ? res.twin.face.map(r4) : null });
      part.sym = tid;
      ids.push(tid);
    }
    return ids;
  }

  // removes a part with everything attached to it (and the mirrored twin branch)
  remove(id) {
    const p = this.get(id);
    if (!p) return [];
    if (p === this.root) { const all = this.parts.map((x) => x.id); this.parts = []; return all; }
    const ids = new Set(this.subtree(id));
    if (p.sym && this.get(p.sym)) for (const x of this.subtree(p.sym)) ids.add(x);
    this.parts = this.parts.filter((x) => !ids.has(x.id));
    for (const x of this.parts) if (x.sym && ids.has(x.sym)) x.sym = null;
    return [...ids];
  }

  // a branch as a group of relative transforms, for moving and duplicating
  group(id) {
    const root = this.get(id);
    if (!root) return null;
    const RX = invert(partMatrix(root));
    const ids = this.subtree(id);
    return {
      rootType: root.type,
      items: ids.map((pid) => {
        const p = this.get(pid);
        return { old: pid, type: p.type, color: p.color, rel: compose(RX, partMatrix(p)), parentOld: p.parent, symOld: p.sym };
      }),
    };
  }

  // placements of a whole group when its root goes to `res`
  groupPlacement(group, res) {
    const RX = partMatrix({ p: res.p, q: res.q, m: res.m });
    return group.items.map((it, i) => {
      const d = decompose(compose(RX, it.rel));
      return { ...d, type: it.type, color: it.color, old: it.old, parentOld: it.parentOld, root: i === 0 };
    });
  }

  // checks and adds a group whose root placement is res (parent set in res)
  placeGroup(group, res, sym, ignore) {
    const items = this.groupPlacement(group, res);
    const par = this.get(res.parent);
    const check = (list, extra, parentId) => {
      const near = this.allowedNear(parentId, group.rootType);
      for (const it of list) {
        const A = partCore(it);
        for (const o of this.parts) {
          if ((it.root && near.has(o.id)) || (ignore && ignore.includes(o.id))) continue;
          if (obbOverlap(A, partCore(o))) return `Steckt in «${PART[o.type].name}».`;
        }
        for (const e of extra) if (obbOverlap(A, partCore(e))) return 'Steckt im gespiegelten Gegenstück.';
      }
      return '';
    };
    let reason = check(items, [], res.parent);
    let twins = null;
    if (!reason && sym && Math.abs(res.p[0]) > 0.03 && Math.abs(partOBB(items[0]).c.x) >= 0.05) {
      twins = items.map((it) => ({ ...it, ...mirrorPlacement(it) }));
      // the twin hangs on the mirrored parent
      reason = check(twins, items, par && par.sym ? par.sym : res.parent);
    }
    return { valid: !reason && res.valid !== false, reason: reason || res.reason, items, twins };
  }

  addGroup(gp, parentId) {
    const map = new Map(), out = [];
    const mk = (list, par, suffix) => {
      for (const it of list) {
        const id = newId();
        map.set(it.old + suffix, id);
        const parent = it.root ? par : map.get(it.parentOld + suffix);
        this.parts.push({ id, type: it.type, p: it.p.map(r4), q: it.q.map(r4), m: it.m, parent, sym: null, color: it.color, face: null });
        out.push(id);
      }
    };
    mk(gp.items, parentId, '');
    if (gp.twins) {
      const par = this.get(parentId);
      mk(gp.twins, par && par.sym ? par.sym : parentId, '#');
      for (const it of gp.items) { const a = this.get(map.get(it.old)), b = this.get(map.get(it.old + '#')); if (a && b) { a.sym = b.id; b.sym = a.id; } }
    }
    return out;
  }

  // moves or turns a part (and its branch) by a delta; keeps it valid or refuses
  nudge(id, dp, dq) {
    const p = this.get(id);
    if (!p || p === this.root) return { ok: false, reason: 'Das erste Bauteil bleibt im Ursprung.' };
    const before = this.snapshot();
    const apply = (pp, mirrored) => {
      const g = this.group(pp.id);
      const cur = partMatrix(pp);
      let d = dp ? (mirrored ? [-dp[0], dp[1], dp[2]] : dp) : [0, 0, 0];
      let nq = pp.q;
      if (dq) {
        const qq = mirrored ? [dq[0], -dq[1], -dq[2], dq[3]] : dq;
        // rotate around the attachment point (the anchor on the parent)
        const T = PART[pp.type];
        const piv = tpoint(cur, pp.face && T.kind !== 'control' ? anchorFor(T, pp) : [0, 0, 0]);
        const R = qmat(Q(qq));
        const off = vsub(v3(), { x: pp.p[0], y: pp.p[1], z: pp.p[2] }, piv);
        const no = m3mulv(v3(), R, off);
        const q2 = qmul(q4(), Q(qq), Q(pp.q));
        const newP = vadd(v3(), piv, no);
        d = [d[0] + newP.x - pp.p[0], d[1] + newP.y - pp.p[1], d[2] + newP.z - pp.p[2]];
        nq = [q2.x, q2.y, q2.z, q2.w];
      }
      const res = { p: [pp.p[0] + d[0], pp.p[1] + d[1], pp.p[2] + d[2]], q: nq, m: pp.m, parent: pp.parent, valid: true };
      const items = this.groupPlacement(g, res);
      for (const it of items) { const t = this.get(it.old); t.p = it.p.map(r4); t.q = it.q.map(r4); t.m = it.m; }
      return g.items.map((x) => x.old);
    };
    const moved = apply(p, false);
    const tw = p.sym ? this.get(p.sym) : null;
    if (tw) moved.push(...apply(tw, true));
    // no overlap limits while moving: only the connection counts. A part that leaves its parent
    // is hooked onto whatever it touches now; only a part touching nothing at all is refused.
    const set = new Set(moved);
    for (const rid of [p.id, p.sym].filter(Boolean)) {
      const m = this.get(rid);
      if (!m) continue;
      const A = partOBB(m, 0);
      const par = this.get(m.parent);
      if (par && obbTouch(A, partOBB(par, 0), 0.06)) continue;
      let best = null, bd = Infinity;
      for (const o of this.parts) {
        if (set.has(o.id) || !obbTouch(A, partOBB(o, 0), 0.06)) continue;
        const oo = partOBB(o, 0), d = Math.hypot(oo.c.x - A.c.x, oo.c.y - A.c.y, oo.c.z - A.c.z);
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) { this.parts = JSON.parse(before); return { ok: false, reason: 'Dort berührt das Teil nichts mehr, an dem es halten kann.' }; }
      m.parent = best.id;
    }
    this.undo.push(before);
    this.redo.length = 0;
    return { ok: true };
  }

  setColor(id, color, all) {
    const p = this.get(id);
    if (!p) return;
    if (all) { for (const x of this.parts) x.color = color; return; }
    p.color = color;
    if (p.sym) { const t = this.get(p.sym); if (t) t.color = color; }
  }

  // symmetric partners missing? (used when a design was built without symmetry)
  bounds() {
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const p of this.parts) {
      const o = partOBB(p);
      for (let k = 0; k < 3; k++) {
        const c = [o.c.x, o.c.y, o.c.z][k];
        const e = Math.abs(o.ax[0][['x', 'y', 'z'][k]]) * o.h[0] + Math.abs(o.ax[1][['x', 'y', 'z'][k]]) * o.h[1] + Math.abs(o.ax[2][['x', 'y', 'z'][k]]) * o.h[2];
        mn[k] = Math.min(mn[k], c - e); mx[k] = Math.max(mx[k], c + e);
      }
    }
    if (!this.parts.length) { mn = [-1, -1, -1]; mx = [1, 1, 1]; }
    return { min: mn, max: mx };
  }
}

// pivot for rotating a placed part: the anchor on the side facing its parent
function anchorFor(T, pt) {
  const R = qmat(Q(pt.q));
  const dl = m3mulv(v3(), m3T(R), { x: -pt.face[0], y: -pt.face[1], z: -pt.face[2] });
  if (pt.m) dl.x = -dl.x;
  return T.anchors[snapAxis(dl).key] || [0, 0, 0];
}

// ---------- templates ----------
// Builds a design from a compact recipe: [type, parentIndex, hitPointOnParent(local), normal(design), sym, rot]
export function buildFromSteps(name, steps) {
  const d = new Design();
  d.name = name;
  const ids = [];
  for (const s of steps) {
    const [type, parentIdx, local, normal, sym, rot, off] = s;
    let res;
    if (parentIdx == null) res = d.place(type, null, rot || null, {});
    else {
      const par = d.get(ids[parentIdx]);
      const X = partMatrix(par);
      const pt = tpoint(X, local);
      res = d.place(type, { id: par.id, point: [pt.x, pt.y, pt.z], normal }, rot || null, { sym: !!sym, grid: off ? 0 : 0.05 });
      if (res && off) {
        // pushed into the parent, like nudging in the editor (gear legs that sit higher)
        res.p = [res.p[0] + off[0], res.p[1] + off[1], res.p[2] + off[2]];
        if (res.twin) res.twin.p = [res.twin.p[0] - off[0], res.twin.p[1] + off[1], res.twin.p[2] + off[2]];
        d.validate(res);
        if (res.twin) { d.validate(res.twin, null, [res]); if (!res.twin.valid) res.valid = false; }
      }
    }
    if (!res || !res.valid) throw new Error(`Vorlage ${name}: ${type} ungültig (${res?.reason})`);
    const added = d.add(res);
    ids.push(added[0]);
  }
  d.undo = []; d.redo = [];
  return d;
}

// fuselage helpers for templates: local face centres
export const faceBack = (type) => PART[type].anchors['+z'];
export const faceFront = (type) => PART[type].anchors['-z'];
export const sideAt = (type, z, y = 0) => [SECTIONS[PART[type].section].w / 2, y, z];
export const topAt = (type, z) => [0, PART[type].box[1][1], z];
export const bottomAt = (type, z) => [0, PART[type].box[0][1], z];
