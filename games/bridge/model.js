// The construction data shared by the 2D editor, the simulation and the 3D view: nodes in the
// side plane (x along the bridge, y up, metres), members between two nodes, the anchors of the
// level, the terrain as a profile and extra rock polygons. Edits go through Builder, which
// checks every change against the level and keeps an undo history. No browser APIs, so the
// tests run in Node.
import { MATERIALS, XBEAM, BRACE, JOINT_PRICE, beamPrice } from './materials.js';

export const MIN_LEN = 0.4;
export const EPS = 0.04; // nodes closer than this are the same node
export const JOINTS = ['rigid', 'hinge', 'split', 'splitR'];
export const JOINT_NAMES = { rigid: 'Biegesteif', hinge: 'Gelenk', split: 'Trenngelenk', splitR: 'Trenngelenk, Stütze rechts' };
export const JOINT_INFO = {
  rigid: 'Die Stäbe sind fest verschraubt und übertragen Biegemomente.',
  hinge: 'Die Stäbe drehen sich frei um den Punkt. Für Klappen, die sich um einen Pfeiler drehen.',
  split: 'Trennt links und rechts, sobald die Hydraulik fährt. Geschlossen rastet ein Schubriegel ein: Er überträgt senkrechte Kräfte, aber keinen Druck oder Zug. Senkrechte Stäbe gehören zur linken Seite.',
  splitR: 'Wie das Trenngelenk, aber senkrechte Stäbe gehören zur rechten Seite.',
};
export const isSplit = (j) => j === 'split' || j === 'splitR';
export const GROUPS = ['A', 'B', 'C'];

const r2 = (v) => Math.round(v * 1000) / 1000;
export const anchorId = (i) => 'A' + i;
export const isAnchor = (id) => id[0] === 'A';

// ---------- terrain ----------
export class Terrain {
  constructor(level) {
    const g = level.ground;
    const lo = Math.min(...g.map((p) => p[1]), ...(level.rocks || []).flat().map((p) => p[1])) - 60;
    this.minY = lo + 60;
    this.polys = [[...g, [g[g.length - 1][0], lo], [g[0][0], lo]]];
    for (const r of level.rocks || []) this.polys.push(r);
    this.x0 = g[0][0]; this.x1 = g[g.length - 1][0];
    // surface edges: the profile (not its closing bottom) and all rock edges
    this.segs = [];
    for (let i = 0; i < g.length - 1; i++) this.addSeg(g[i], g[i + 1]);
    for (const r of level.rocks || []) for (let i = 0; i < r.length; i++) this.addSeg(r[i], r[(i + 1) % r.length]);
    // bins along x for quick lookups: edges overlapping each 2 m bin and the highest point there
    this.bw = 2;
    this.b0 = Math.floor(Math.min(this.x0, ...this.segs.map((s) => Math.min(s.ax, s.bx))) / this.bw) - 1;
    const b1 = Math.ceil(Math.max(this.x1, ...this.segs.map((s) => Math.max(s.ax, s.bx))) / this.bw) + 1;
    this.bins = []; this.top = [];
    for (let b = this.b0; b <= b1; b++) {
      const xa = b * this.bw - 0.6, xb = (b + 1) * this.bw + 0.6;
      const list = this.segs.filter((s) => Math.max(s.ax, s.bx) >= xa && Math.min(s.ax, s.bx) <= xb);
      this.bins.push(list);
      this.top.push(list.length ? Math.max(...list.map((s) => Math.max(s.ay, s.by))) : -Infinity);
    }
  }
  addSeg(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) return;
    this.segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], ex: dx, ey: dy, L, L2: L * L });
  }
  bin(x) { const i = Math.floor(x / this.bw) - this.b0; return i < 0 || i >= this.bins.length ? -1 : i; }
  near(x) { const i = this.bin(x); return i < 0 ? [] : this.bins[i]; }
  topAt(x) { const i = this.bin(x); return i < 0 ? -Infinity : this.top[i]; }

  inside(x, y) {
    for (const p of this.polys) if (pointInPoly(x, y, p)) return true;
    return false;
  }
  // height of the ground profile at x (highest surface point there)
  surfaceY(x) {
    let best = -Infinity;
    for (const p of [this.polys[0]]) {
      for (let i = 0; i < p.length - 2; i++) {
        const a = p[i], b = p[i + 1];
        if ((x >= a[0] && x <= b[0]) || (x >= b[0] && x <= a[0])) {
          const y = Math.abs(b[0] - a[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
          if (y > best) best = y;
        }
      }
    }
    return best;
  }
  // a member through solid ground (its ends may touch the surface)
  crosses(ax, ay, bx, by) {
    const L = Math.hypot(bx - ax, by - ay);
    const n = Math.max(2, Math.ceil(L / 0.2));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      if (t * L < 0.12 || (1 - t) * L < 0.12) continue;
      if (this.insideDeep(ax + (bx - ax) * t, ay + (by - ay) * t, 0.06)) return true;
    }
    return false;
  }
  // inside with a margin: points closer than m to the surface count as outside
  insideDeep(x, y, m) {
    if (!this.inside(x, y)) return false;
    for (const s of this.near(x)) if (distSeg(x, y, s.ax, s.ay, s.bx, s.by) < m) return false;
    for (const s of this.segs) if (Math.abs(s.ax - x) < 3 || Math.abs(s.bx - x) < 3) if (distSeg(x, y, s.ax, s.ay, s.bx, s.by) < m) return false;
    return true;
  }
}

export function pointInPoly(x, y, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function distSeg(px, py, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
  let t = L2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - ex * t, py - ay - ey * t);
}
// do segments ab and cd cross (touching counts)
export function segsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by), d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return false;
}
export function segHitsRect(ax, ay, bx, by, r) {
  const [x0, y0, x1, y1] = r;
  const inR = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (inR(ax, ay) || inR(bx, by)) return true;
  return segsCross(ax, ay, bx, by, x0, y0, x1, y0) || segsCross(ax, ay, bx, by, x1, y0, x1, y1) ||
    segsCross(ax, ay, bx, by, x1, y1, x0, y1) || segsCross(ax, ay, bx, by, x0, y1, x0, y0);
}

// ---------- design ----------
export class Design {
  constructor() { this.nodes = new Map(); this.beams = new Map(); this.seq = 1; }
  static from(data) {
    const d = new Design();
    if (!data || typeof data !== 'object') return d;
    for (const n of data.n || []) if (Array.isArray(n) && Number.isFinite(+n[1]) && Number.isFinite(+n[2])) d.nodes.set(String(n[0]), { id: String(n[0]), x: +n[1], y: +n[2], joint: JOINTS[n[3] | 0] || 'rigid' });
    for (const b of data.b || []) {
      if (!Array.isArray(b) || !MATERIALS[b[3]]) continue;
      const beam = { id: String(b[0]), a: String(b[1]), b: String(b[2]), mat: b[3] };
      if (b[3] === 'hydraulic') beam.hyd = { group: GROUPS.includes(b[4]) ? b[4] : 'A', ext: clampExt(+b[5] || 1.4) };
      d.beams.set(beam.id, beam);
    }
    d.seq = Math.max(1, +data.s || 1);
    for (const id of [...d.nodes.keys(), ...d.beams.keys()]) { const k = parseInt(id.slice(1), 10); if (k >= d.seq) d.seq = k + 1; }
    return d;
  }
  toJSON() {
    return {
      v: 1, s: this.seq,
      n: [...this.nodes.values()].map((n) => [n.id, r2(n.x), r2(n.y), JOINTS.indexOf(n.joint)]),
      b: [...this.beams.values()].map((b) => (b.hyd ? [b.id, b.a, b.b, b.mat, b.hyd.group, b.hyd.ext] : [b.id, b.a, b.b, b.mat])),
    };
  }
  clone() { return Design.from(this.toJSON()); }
  newId(p) { return p + this.seq++; }
  get empty() { return this.beams.size === 0; }
}
export const clampExt = (v) => Math.max(0.4, Math.min(1.8, Math.round(v * 100) / 100));

// ---------- level helpers ----------
export function levelInfo(level) {
  const anchors = level.anchors.map((p, i) => ({ id: anchorId(i), x: p[0], y: p[1] }));
  const start = anchors[level.start], goal = anchors[level.goal];
  return { anchors, start, goal, mirrorX: (start.x + goal.x) / 2 };
}

// ---------- editing ----------
export class Builder {
  constructor(level, design, opts = {}) {
    this.level = level;
    this.terrain = opts.terrain || new Terrain(level);
    this.info = levelInfo(level);
    this.d = design || new Design();
    this.free = !!opts.free; // sandbox: all materials
    this.undoStack = [];
    this.redoStack = [];
    this.onChange = null;
  }

  // ---- queries ----
  pos(id) {
    if (isAnchor(id)) { const a = this.info.anchors[+id.slice(1)]; return a ? { x: a.x, y: a.y } : null; }
    return this.d.nodes.get(id) || null;
  }
  allowed(mat) { return this.free || (this.level.materials || []).includes(mat); }
  joints() { return this.free || !!this.level.joints; }
  len(b) { const p = this.pos(b.a), q = this.pos(b.b); return Math.hypot(q.x - p.x, q.y - p.y); }
  beamsOf(id) { const out = []; for (const b of this.d.beams.values()) if (b.a === id || b.b === id) out.push(b); return out; }
  findBeam(a, b) { for (const x of this.d.beams.values()) if ((x.a === a && x.b === b) || (x.a === b && x.b === a)) return x; return null; }

  // nearest node (or anchor) within r of (x, y)
  nodeAt(x, y, r) {
    let best = null, bd = r;
    for (const a of this.info.anchors) { const d = Math.hypot(a.x - x, a.y - y); if (d <= bd) { bd = d; best = a.id; } }
    for (const n of this.d.nodes.values()) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd || (d <= bd && best && isAnchor(best))) { bd = d; best = n.id; } }
    return best;
  }
  beamAt(x, y, r) {
    let best = null, bd = r;
    for (const b of this.d.beams.values()) {
      const p = this.pos(b.a), q = this.pos(b.b);
      const d = distSeg(x, y, p.x, p.y, q.x, q.y);
      if (d < bd) { bd = d; best = b.id; }
    }
    return best;
  }

  // why a node cannot be at (x, y), or null
  nodeProblem(x, y) {
    const [x0, y0, x1, y1] = this.level.build;
    if (x < x0 - 1e-6 || x > x1 + 1e-6 || y < y0 - 1e-6 || y > y1 + 1e-6) return 'Ausserhalb des Baubereichs';
    if (this.terrain.insideDeep(x, y, 0.05)) return 'Im Gelände';
    for (const z of this.level.noGo || []) if (x >= z.r[0] && x <= z.r[2] && y >= z.r[1] && y <= z.r[3]) return z.label || 'Gesperrter Bereich';
    return null;
  }
  // why a member between two points cannot be built, or null
  beamProblem(ax, ay, bx, by, mat) {
    const m = MATERIALS[mat];
    const L = Math.hypot(bx - ax, by - ay);
    if (L < MIN_LEN) return 'Zu kurz';
    if (L > m.maxLen + 1e-6) return `Zu lang: höchstens ${m.maxLen} m ${m.name}`;
    if (this.terrain.crosses(ax, ay, bx, by)) return 'Führt durch das Gelände';
    for (const z of this.level.noGo || []) if (segHitsRect(ax, ay, bx, by, z.r)) return z.label || 'Gesperrter Bereich';
    return null;
  }

  cost() {
    const items = {};
    let total = 0;
    for (const b of this.d.beams.values()) {
      const L = this.len(b), c = beamPrice(MATERIALS[b.mat], L);
      const it = items[b.mat] || (items[b.mat] = { mat: b.mat, n: 0, len: 0, cost: 0 });
      it.n++; it.len += L; it.cost += c; total += c;
    }
    const auto = autoParts(this);
    const xb = auto.xbeams.length * XBEAM.price, br = auto.braces.length * BRACE.price;
    let jc = 0;
    for (const n of this.d.nodes.values()) if (n.joint !== 'rigid' && this.beamsOf(n.id).length) jc += JOINT_PRICE[n.joint] || 0;
    total += xb + br + jc;
    return { total: Math.round(total), items: Object.values(items), xbeams: auto.xbeams.length, braces: auto.braces.length, autoCost: xb + br, joints: jc };
  }

  // is there a road from the start anchor to the goal anchor? (shared nodes only)
  roadPath() {
    const s = this.info.start.id, g = this.info.goal.id;
    const adj = new Map();
    for (const b of this.d.beams.values()) {
      if (!MATERIALS[b.mat].road) continue;
      if (!adj.has(b.a)) adj.set(b.a, []);
      if (!adj.has(b.b)) adj.set(b.b, []);
      adj.get(b.a).push(b.b); adj.get(b.b).push(b.a);
    }
    const seen = new Set([s]), q = [s];
    while (q.length) { const c = q.shift(); for (const n of adj.get(c) || []) if (!seen.has(n)) { seen.add(n); q.push(n); } }
    return { ok: seen.has(g), reached: seen };
  }

  // problems before a test run: messages for the player
  check() {
    const out = [];
    if (!this.d.beams.size) out.push({ kind: 'empty', text: 'Noch nichts gebaut.' });
    const rp = this.roadPath();
    if (!rp.ok && this.level.gapOk) out.push({ kind: 'gap', warn: true, text: 'Die Fahrbahn hat eine Lücke. Hier ist das erlaubt: Das Fahrzeug muss springen.' });
    else if (!rp.ok) out.push({ kind: 'road', text: 'Die Fahrbahn reicht nicht durchgehend vom Start bis zum Ziel. Fahrbahnteile müssen sich in gemeinsamen Punkten treffen.' });
    for (const b of this.d.beams.values()) if (!this.allowed(b.mat)) { out.push({ kind: 'mat', text: `${MATERIALS[b.mat].name} ist in diesem Level nicht erlaubt.` }); break; }
    // steep road
    let steep = 0;
    for (const b of this.d.beams.values()) {
      if (!MATERIALS[b.mat].road) continue;
      const p = this.pos(b.a), q = this.pos(b.b);
      const dx = Math.abs(q.x - p.x);
      if (dx < 1e-6 || Math.abs(q.y - p.y) / dx > 0.36) steep++;
    }
    if (steep) out.push({ kind: 'steep', warn: true, text: `${steep} Fahrbahnteil${steep > 1 ? 'e sind' : ' ist'} steiler als 36 %. Fahrzeuge schaffen das kaum.` });
    return out;
  }

  // ---- history ----
  snapshot() { return JSON.stringify(this.d.toJSON()); }
  begin() { this._before = this.snapshot(); }
  commit() {
    if (this._before == null) return;
    const now = this.snapshot();
    if (now !== this._before) {
      this.undoStack.push(this._before);
      if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack.length = 0;
      this.onChange?.();
    }
    this._before = null;
  }
  cancel() { if (this._before != null) { this.d = Design.from(JSON.parse(this._before)); this._before = null; } }
  undo() { if (!this.undoStack.length) return false; this.redoStack.push(this.snapshot()); this.d = Design.from(JSON.parse(this.undoStack.pop())); this.onChange?.(); return true; }
  redo() { if (!this.redoStack.length) return false; this.undoStack.push(this.snapshot()); this.d = Design.from(JSON.parse(this.redoStack.pop())); this.onChange?.(); return true; }
  replace(design) { this.begin(); this.d = design; this.commit(); }

  // ---- edits (call begin() before and commit() after a gesture) ----
  // a node at (x, y): an existing one there, or a new one. Returns id or { error }
  ensureNode(x, y) {
    const hit = this.nodeAt(x, y, EPS);
    if (hit) return hit;
    const p = this.nodeProblem(x, y);
    if (p) return { error: p };
    const id = this.d.newId('n');
    this.d.nodes.set(id, { id, x: r2(x), y: r2(y), joint: 'rigid' });
    return id;
  }
  // member from a to b (each a node id or {x, y}); replaces the material of an existing one
  addBeam(a, b, mat) {
    if (!this.allowed(mat)) return { error: `${MATERIALS[mat].name} ist hier nicht freigeschaltet` };
    const pa = typeof a === 'string' ? this.pos(a) : a, pb = typeof b === 'string' ? this.pos(b) : b;
    const pr = this.beamProblem(pa.x, pa.y, pb.x, pb.y, mat);
    if (pr) return { error: pr };
    const before = new Set(this.d.nodes.keys());
    const ia = typeof a === 'string' ? a : this.ensureNode(a.x, a.y);
    if (ia.error) return ia;
    const ib = typeof b === 'string' ? b : this.ensureNode(b.x, b.y);
    if (ib.error) { this.dropNew(before); return ib; }
    if (ia === ib) { this.dropNew(before); return { error: 'Zu kurz' }; }
    const ex = this.findBeam(ia, ib);
    if (ex) {
      if (ex.mat === mat) return { id: ex.id, same: true, a: ia, b: ib };
      ex.mat = mat;
      if (mat === 'hydraulic') ex.hyd = ex.hyd || { group: 'A', ext: 1.4 }; else delete ex.hyd;
      return { id: ex.id, replaced: true, a: ia, b: ib };
    }
    const id = this.d.newId('b');
    const beam = { id, a: ia, b: ib, mat };
    if (mat === 'hydraulic') beam.hyd = { group: 'A', ext: 1.4 };
    this.d.beams.set(id, beam);
    return { id, a: ia, b: ib };
  }
  dropNew(before) { for (const id of [...this.d.nodes.keys()]) if (!before.has(id) && !this.beamsOf(id).length) this.d.nodes.delete(id); }
  removeBeam(id) {
    const b = this.d.beams.get(id);
    if (!b) return false;
    this.d.beams.delete(id);
    this.prune([b.a, b.b]);
    return true;
  }
  removeNode(id) {
    if (isAnchor(id) || !this.d.nodes.has(id)) return false;
    for (const b of this.beamsOf(id)) this.d.beams.delete(b.id);
    this.d.nodes.delete(id);
    this.prune();
    return true;
  }
  removeMany(nodes, beams) {
    for (const id of beams || []) this.d.beams.delete(id);
    for (const id of nodes || []) if (!isAnchor(id)) { for (const b of this.beamsOf(id)) this.d.beams.delete(b.id); this.d.nodes.delete(id); }
    this.prune();
  }
  // nodes without members disappear
  prune(ids) {
    for (const id of ids || [...this.d.nodes.keys()]) if (!isAnchor(id) && this.d.nodes.has(id) && !this.beamsOf(id).length) this.d.nodes.delete(id);
  }
  // can these nodes sit at these positions? positions: Map id -> {x, y}
  moveProblem(positions) {
    const P = (id) => positions.get(id) || this.pos(id);
    for (const [id, p] of positions) {
      if (isAnchor(id)) return 'Ankerpunkte sind fest';
      const pr = this.nodeProblem(p.x, p.y);
      if (pr) return pr;
      for (const n of this.d.nodes.values()) if (!positions.has(n.id) && Math.hypot(n.x - p.x, n.y - p.y) < EPS) return 'Dort ist schon ein Punkt';
      for (const a of this.info.anchors) if (Math.hypot(a.x - p.x, a.y - p.y) < EPS) return 'Dort ist ein Ankerpunkt';
    }
    for (const b of this.d.beams.values()) {
      if (!positions.has(b.a) && !positions.has(b.b)) continue;
      const p = P(b.a), q = P(b.b);
      const pr = this.beamProblem(p.x, p.y, q.x, q.y, b.mat);
      if (pr) return pr;
    }
    return null;
  }
  moveNodes(positions) {
    const pr = this.moveProblem(positions);
    if (pr) return { error: pr };
    for (const [id, p] of positions) { const n = this.d.nodes.get(id); n.x = r2(p.x); n.y = r2(p.y); }
    return { ok: true };
  }
  setJoint(id, joint) {
    const n = this.d.nodes.get(id);
    if (!n || !JOINTS.includes(joint)) return false;
    n.joint = joint;
    return true;
  }
  cycleJoint(id) {
    const n = this.d.nodes.get(id);
    if (!n) return null;
    n.joint = JOINTS[(JOINTS.indexOf(n.joint) + 1) % JOINTS.length];
    return n.joint;
  }
  setMat(ids, mat) {
    if (!this.allowed(mat)) return { error: `${MATERIALS[mat].name} ist hier nicht freigeschaltet` };
    let n = 0, bad = null;
    for (const id of ids) {
      const b = this.d.beams.get(id);
      if (!b || b.mat === mat) continue;
      const p = this.pos(b.a), q = this.pos(b.b);
      const pr = this.beamProblem(p.x, p.y, q.x, q.y, mat);
      if (pr) { bad = pr; continue; }
      b.mat = mat;
      if (mat === 'hydraulic') b.hyd = b.hyd || { group: 'A', ext: 1.4 }; else delete b.hyd;
      n++;
    }
    return { n, error: n ? null : bad };
  }
  setHyd(id, h) {
    const b = this.d.beams.get(id);
    if (!b || !b.hyd) return false;
    if (h.group && GROUPS.includes(h.group)) b.hyd.group = h.group;
    if (h.ext != null) b.hyd.ext = clampExt(h.ext);
    return true;
  }

  // copies of the selected members, moved by (dx, dy); nodes landing on existing nodes are
  // shared. Returns the new selection { nodes, beams } or { error }
  copy(beamIds, map) {
    const idMap = new Map(), out = { nodes: [], beams: [] };
    const nodeFor = (id) => {
      if (idMap.has(id)) return idMap.get(id);
      const p = this.pos(id), t = map(p.x, p.y);
      const r = this.ensureNode(t.x, t.y);
      if (r.error) throw new Error(r.error);
      idMap.set(id, r);
      if (!isAnchor(r)) { out.nodes.push(r); const src = this.d.nodes.get(id); const dst = this.d.nodes.get(r); if (src && dst && dst !== src) dst.joint = src.joint; }
      return r;
    };
    try {
      for (const id of beamIds) {
        const b = this.d.beams.get(id);
        if (!b) continue;
        const a = nodeFor(b.a), c = nodeFor(b.b);
        if (a === c) continue;
        const r = this.addBeam(a, c, b.mat);
        if (r.error) throw new Error(r.error);
        if (b.hyd && !r.same) this.setHyd(r.id, b.hyd);
        if (!r.same || !beamIds.includes(r.id)) out.beams.push(r.id);
      }
    } catch (e) { return { error: e.message }; }
    out.nodes = [...new Set(out.nodes)];
    return out;
  }
  // ---- patterns: several members from one gesture ----
  // Points on the straight line from a to b: a, the existing nodes lying on it (within tol), b,
  // and extra points so that no step is longer than maxStep. Each point is { x, y, node? }.
  linePoints(a, b, maxStep, tol = 0.15) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
    if (L < MIN_LEN) return [a, b];
    const on = [];
    const cand = [...this.info.anchors.map((q) => ({ x: q.x, y: q.y, node: q.id })), ...[...this.d.nodes.values()].filter((n) => this.beamsOf(n.id).length).map((n) => ({ x: n.x, y: n.y, node: n.id }))];
    for (const c of cand) {
      if (c.node === a.node || c.node === b.node) continue;
      const t = ((c.x - a.x) * dx + (c.y - a.y) * dy) / L2;
      if (t * L < 0.5 || (1 - t) * L < 0.5) continue;
      if (distSeg(c.x, c.y, a.x, a.y, b.x, b.y) <= tol) on.push({ ...c, t });
    }
    on.sort((p, q) => p.t - q.t);
    const pts = [a];
    for (const c of on) if (Math.hypot(c.x - pts[pts.length - 1].x, c.y - pts[pts.length - 1].y) >= 0.5) pts.push({ x: c.x, y: c.y, node: c.node });
    pts.push(b);
    // split steps that are too long into equal parts
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = out[out.length - 1], q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y), n = Math.max(1, Math.ceil(d / maxStep - 1e-9));
      for (let k = 1; k < n; k++) out.push({ x: r2(p.x + ((q.x - p.x) * k) / n), y: r2(p.y + ((q.y - p.y) * k) / n) });
      out.push(q);
    }
    return out;
  }
  // a chain of members from a to b, as long as needed, cut into pieces no longer than the
  // material allows (the whole road in one stroke)
  planChain(a, b, mat) {
    const pts = this.linePoints(a, b, MATERIALS[mat].maxLen);
    const beams = [];
    for (let i = 0; i < pts.length - 1; i++) beams.push([pts[i], pts[i + 1], mat]);
    return { pts, beams };
  }
  // a Warren truss along the line from a to b: the line is the bottom (or top) chord, over each
  // panel a triangle points up (dir 1) or down (dir -1), the tips are joined by a second chord.
  // Existing nodes on the line (e.g. the road) become the panel points; chord members only
  // where none exists yet.
  planTruss(a, b, mat, dir = 1) {
    const m = MATERIALS[mat], maxP = Math.min(m.maxLen, 4);
    const pts = this.linePoints(a, b, maxP);
    if (pts.length < 2) return { pts, beams: [] };
    const panels = [];
    for (let i = 0; i < pts.length - 1; i++) panels.push(Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y));
    const pMax = Math.max(...panels), pMed = [...panels].sort((x, y) => x - y)[Math.floor(panels.length / 2)];
    // nearly equilateral triangles; every diagonal stays within the longest allowed member
    const h = Math.max(MIN_LEN, Math.min(0.87 * pMed, Math.sqrt(Math.max(0, m.maxLen * m.maxLen - (pMax / 2) ** 2)) - 0.02));
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny < 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
    nx *= dir; ny *= dir;
    const beams = [], tips = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const tip = { x: r2((p.x + q.x) / 2 + nx * h), y: r2((p.y + q.y) / 2 + ny * h) };
      const hit = this.nodeAt(tip.x, tip.y, EPS);
      if (hit) tip.node = hit;
      tips.push(tip);
      const linked = p.node && q.node && this.findBeam(p.node, q.node);
      if (!linked) beams.push([p, q, mat]);
      beams.push([p, tip, mat], [tip, q, mat]);
      if (i > 0) beams.push([tips[i - 1], tip, mat]);
    }
    return { pts: [...pts, ...tips], beams, h };
  }
  // what a plan would cost and which of its members cannot be built (with the reason)
  planInfo(plan) {
    let cost = 0, ok = 0;
    const bad = [];
    for (const [p, q, mat] of plan.beams) {
      const pr = !this.allowed(mat) ? `${MATERIALS[mat].name} ist hier nicht freigeschaltet` : this.beamProblem(p.x, p.y, q.x, q.y, mat) || (!p.node && this.nodeAt(p.x, p.y, EPS) == null && this.nodeProblem(p.x, p.y)) || (!q.node && this.nodeAt(q.x, q.y, EPS) == null && this.nodeProblem(q.x, q.y)) || null;
      bad.push(pr);
      if (!pr) { ok++; if (!(p.node && q.node && this.findBeam(p.node, q.node))) cost += beamPrice(MATERIALS[mat], Math.hypot(q.x - p.x, q.y - p.y)); }
    }
    return { cost: Math.round(cost), ok, bad, firstProblem: bad.find((x) => x) || null };
  }
  // builds every member of a plan that can be built; returns the new member ids
  applyPlan(plan) {
    const ids = [];
    let failed = 0, error = null;
    for (const [p, q, mat] of plan.beams) {
      const r = this.addBeam(p.node || { x: p.x, y: p.y }, q.node || { x: q.x, y: q.y }, mat);
      if (r.error) { failed++; error = error || r.error; continue; }
      if (!r.same) ids.push(r.id);
    }
    return { ids, failed, error };
  }
  // the member that mirrors this one at the middle between start and goal, if it exists
  mirrorBeamOf(id) {
    const bm = this.d.beams.get(id);
    if (!bm) return null;
    const m = this.info.mirrorX, p = this.pos(bm.a), q = this.pos(bm.b);
    const na = this.nodeAt(2 * m - p.x, p.y, EPS), nb = this.nodeAt(2 * m - q.x, q.y, EPS);
    const r = na && nb ? this.findBeam(na, nb) : null;
    return r && r.id !== id ? r.id : null;
  }
  // a new node in the middle of a member: two members of the same material
  splitBeam(id) {
    const bm = this.d.beams.get(id);
    if (!bm) return { error: 'Stab nicht gefunden' };
    if (MATERIALS[bm.mat].hydraulic) return { error: 'Hydraulikzylinder lassen sich nicht teilen' };
    const p = this.pos(bm.a), q = this.pos(bm.b);
    if (Math.hypot(q.x - p.x, q.y - p.y) < 2 * MIN_LEN) return { error: 'Zu kurz zum Teilen' };
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    if (this.nodeAt(mx, my, EPS)) return { error: 'In der Mitte liegt schon ein Punkt' };
    const np = this.nodeProblem(mx, my);
    if (np) return { error: np };
    this.d.beams.delete(id);
    const mid = this.ensureNode(mx, my);
    const r1 = this.addBeam(bm.a, mid, bm.mat), r2b = this.addBeam(mid, bm.b, bm.mat);
    if (r1.error || r2b.error) return { error: r1.error || r2b.error };
    return { node: mid, beams: [r1.id, r2b.id] };
  }
  duplicate(beamIds, dx, dy) { return this.copy(beamIds, (x, y) => ({ x: x + dx, y: y + dy })); }
  mirror(beamIds) { const m = this.info.mirrorX; return this.copy(beamIds, (x, y) => ({ x: 2 * m - x, y })); }
}

// Automatic parts of the 3D bridge, from the same design: a cross girder under every road
// node joins the two side trusses, and nodes high above the deck get a top bracing. They add
// weight (applied to their node in the simulation) and cost, but no strength in the side plane.
export function autoParts(b) {
  const roadNodes = new Set();
  const roads = [];
  for (const beam of b.d.beams.values()) if (MATERIALS[beam.mat].road) { roadNodes.add(beam.a); roadNodes.add(beam.b); roads.push(beam); }
  const xbeams = [...roadNodes].filter((id) => !isAnchor(id));
  const deckY = (x) => {
    let y = -Infinity;
    for (const r of roads) {
      const p = b.pos(r.a), q = b.pos(r.b);
      if ((x >= p.x && x <= q.x) || (x >= q.x && x <= p.x)) {
        const t = Math.abs(q.x - p.x) < 1e-6 ? 0 : (x - p.x) / (q.x - p.x);
        y = Math.max(y, p.y + (q.y - p.y) * t);
      }
    }
    return y;
  };
  const braces = [];
  for (const n of b.d.nodes.values()) {
    if (roadNodes.has(n.id)) continue;
    const rigid = b.beamsOf(n.id).some((m) => MATERIALS[m.mat].rigid);
    if (!rigid) continue;
    const dy = deckY(n.x);
    if (dy > -Infinity && n.y - dy >= BRACE.clear) braces.push(n.id);
  }
  return { xbeams, braces };
}
