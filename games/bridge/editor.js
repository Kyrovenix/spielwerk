// The 2D build mode: an exact side view of the bridge on a canvas. One finger or the mouse
// builds, moves, selects and erases; two fingers (or the wheel and the right mouse button) zoom
// and pan; a long press opens the context menu. Every edit goes through the Builder, so the
// editor never holds a second copy of the construction.
import { MATERIALS, beamPrice } from './materials.js';
import { isAnchor, distSeg, isSplit, segsCross, MIN_LEN } from './model.js';
import { biomeOf, timeOf, mix, stressCss } from './palette.js';
import { VEHICLES } from './vehicles.js';

export const BUILD_TOOLS = ['road', 'road2', 'wood', 'steel', 'cable', 'concrete', 'hydraulic'];
const LONG_PRESS = 480;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const FONT = "'Archivo', 'Segoe UI', system-ui, sans-serif";

export class Editor {
  constructor(canvas, opts) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.opts = opts; // { coarse(), settings(), insets(), toast(text, kind), onChange(), onSelection(), onContext(info), onTool() }
    this.view = { cx: 10, cy: 0, z: 30 };
    this.tool = 'road';
    this.mode = 'single'; // build mode: single member, chain, truss up or down
    this.sym = false; // mirror everything at the middle between start and goal
    this.sel = { nodes: new Set(), beams: new Set() };
    this.pending = null;
    this.drag = null;
    this.pointers = new Map();
    this.hover = null;
    this.dirty = true;
    this.lastRun = null;
    this.showRun = false;
    this.time = 0;
    this.W = 1; this.H = 1; this.dpr = 1;
    this.ac = new AbortController();
    const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal: this.ac.signal });
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(canvas, 'pointermove', (e) => this.move(e));
    on(canvas, 'pointerup', (e) => this.up(e));
    on(canvas, 'pointercancel', (e) => this.up(e, true));
    on(canvas, 'pointerleave', () => { if (!this.drag) { this.hover = null; this.dirty = true; } });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(canvas, 'wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    // iOS: keep the page from zooming with a pinch inside the editor
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) on(canvas, ev, (e) => e.preventDefault());
  }

  dispose() { this.ac.abort(); clearTimeout(this.pressT); }

  setLevel(level, builder) {
    this.level = level;
    this.b = builder;
    this.terrain = builder.terrain;
    this.biome = biomeOf(level);
    this.tod = timeOf(level);
    this.clearSel();
    this.pending = null;
    this.lastRun = null;
    this.showRun = false;
    this.makeBackdrop();
    this.fit();
  }

  get coarse() { return this.opts.coarse(); }
  get snapPx() { return this.coarse ? 24 : 13; }
  get set() { return this.opts.settings(); }

  // ---------- view ----------
  resize(w, h, dpr) {
    this.W = w; this.H = h; this.dpr = dpr;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.dirty = true;
  }
  toScreen(x, y) { return [(x - this.view.cx) * this.view.z + this.W / 2, this.H / 2 - (y - this.view.cy) * this.view.z]; }
  toWorld(sx, sy) { return { x: (sx - this.W / 2) / this.view.z + this.view.cx, y: (this.H / 2 - sy) / this.view.z + this.view.cy }; }
  fit() {
    const L = this.level;
    if (!L) return;
    const [bx0, by0, bx1, by1] = L.build;
    let x0 = bx0, x1 = bx1, y0 = by0, y1 = by1;
    for (const a of L.anchors) { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]); }
    for (const s of L.ships || []) y1 = Math.max(y1, s.top);
    const ins = this.opts.insets();
    const aw = Math.max(100, this.W - ins.left - ins.right), ah = Math.max(100, this.H - ins.top - ins.bottom);
    const mx = aw < 520 ? 2.5 : 8; // narrow phone screens: less bank, more bridge
    x0 -= mx; x1 += mx; y0 -= 3; y1 += 4;
    const z = clamp(Math.min(aw / (x1 - x0), ah / (y1 - y0)), 4, 56);
    this.view.z = z;
    this.view.cx = (x0 + x1) / 2 - (ins.left - ins.right) / 2 / z;
    this.view.cy = (y0 + y1) / 2 + (ins.top - ins.bottom) / 2 / z;
    this.dirty = true;
  }
  zoomAt(f, sx, sy) {
    const before = this.toWorld(sx, sy);
    this.view.z = clamp(this.view.z * f, 4, 160);
    const after = this.toWorld(sx, sy);
    this.view.cx += before.x - after.x; this.view.cy += before.y - after.y;
    this.limitView();
    this.dirty = true;
  }
  panBy(dx, dy) { this.view.cx -= dx / this.view.z; this.view.cy += dy / this.view.z; this.limitView(); this.dirty = true; }
  limitView() {
    const L = this.level;
    if (!L) return;
    const [x0, y0, x1, y1] = L.build;
    this.view.cx = clamp(this.view.cx, x0 - 40, x1 + 40);
    this.view.cy = clamp(this.view.cy, y0 - 30, y1 + 30);
  }

  // ---------- tools and selection ----------
  setTool(t) {
    if (this.tool === t) return;
    this.tool = t;
    this.pending = null;
    if (t !== 'select' && t !== 'move') this.clearSel();
    this.dirty = true;
  }
  clearSel() { this.sel.nodes.clear(); this.sel.beams.clear(); this.opts.onSelection?.(); this.dirty = true; }
  selectIds(nodes, beams) {
    for (const n of nodes || []) this.sel.nodes.add(n);
    for (const b of beams || []) this.sel.beams.add(b);
    this.opts.onSelection?.(); this.dirty = true;
  }
  // nodes moved by a selection: selected nodes plus the ends of selected members
  selNodes() {
    const s = new Set([...this.sel.nodes].filter((id) => !isAnchor(id) && this.b.d.nodes.has(id)));
    for (const id of this.sel.beams) { const bm = this.b.d.beams.get(id); if (bm) { if (!isAnchor(bm.a)) s.add(bm.a); if (!isAnchor(bm.b)) s.add(bm.b); } }
    return s;
  }
  selBeams() {
    const s = new Set([...this.sel.beams].filter((id) => this.b.d.beams.has(id)));
    for (const bm of this.b.d.beams.values()) if (this.sel.nodes.has(bm.a) && this.sel.nodes.has(bm.b)) s.add(bm.id);
    return s;
  }
  pruneSel() {
    for (const id of [...this.sel.nodes]) if (!isAnchor(id) && !this.b.d.nodes.has(id)) this.sel.nodes.delete(id);
    for (const id of [...this.sel.beams]) if (!this.b.d.beams.has(id)) this.sel.beams.delete(id);
  }
  changed() { this.pruneSel(); this.dirty = true; this.opts.onChange?.(); }

  // ---------- hit tests ----------
  hitNode(p, px = this.snapPx, except) {
    const r = px / this.view.z;
    let best = null, bd = r;
    for (const a of this.b.info.anchors) { const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < bd && a.id !== except) { bd = d; best = a.id; } }
    for (const n of this.b.d.nodes.values()) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd + 1e-9 && n.id !== except) { bd = d; best = n.id; } }
    return best;
  }
  hitBeam(p, px = this.snapPx * 0.8) {
    const r = px / this.view.z;
    let best = null, bd = r;
    for (const bm of this.b.d.beams.values()) {
      const a = this.b.pos(bm.a), c = this.b.pos(bm.b);
      const d = distSeg(p.x, p.y, a.x, a.y, c.x, c.y);
      if (d < bd) { bd = d; best = bm.id; }
    }
    return best;
  }
  snapGrid(p) {
    const s = this.set;
    if (!s.grid) return { x: p.x, y: p.y };
    const g = s.gridSize;
    return { x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g };
  }
  // end point of a new member from `from` toward p: a node nearby, the grid, at most maxLen
  buildTarget(fromId, p) {
    const m = MATERIALS[this.tool] || MATERIALS.road;
    const a = this.b.pos(fromId);
    const hit = this.hitNode(p, this.snapPx, fromId);
    if (hit) {
      const q = this.b.pos(hit);
      if (Math.hypot(q.x - a.x, q.y - a.y) <= m.maxLen + 1e-6) return { x: q.x, y: q.y, node: hit };
    }
    let q = this.snapGrid(p);
    const L = Math.hypot(q.x - a.x, q.y - a.y);
    if (L > m.maxLen) {
      const k = m.maxLen / Math.hypot(p.x - a.x, p.y - a.y);
      const c = { x: a.x + (p.x - a.x) * k, y: a.y + (p.y - a.y) * k };
      q = c;
      if (this.set.grid) {
        const g = this.set.gridSize;
        let best = null, bd = Infinity;
        for (const fx of [Math.floor, Math.ceil]) for (const fy of [Math.floor, Math.ceil]) {
          const t = { x: fx(c.x / g) * g, y: fy(c.y / g) * g };
          if (Math.hypot(t.x - a.x, t.y - a.y) > m.maxLen + 1e-6) continue;
          const d = Math.hypot(t.x - c.x, t.y - c.y);
          if (d < bd) { bd = d; best = t; }
        }
        if (best) q = best;
      }
      const hit2 = this.hitNode(q, 6, fromId);
      if (hit2) { const h = this.b.pos(hit2); if (Math.hypot(h.x - a.x, h.y - a.y) <= m.maxLen + 1e-6) return { x: h.x, y: h.y, node: hit2, clamped: true }; }
      return { ...q, clamped: true };
    }
    return q;
  }
  targetProblem(fromId, t) {
    const a = this.b.pos(fromId);
    if (!this.b.allowed(this.tool)) return `${MATERIALS[this.tool].name} ist hier nicht freigeschaltet`;
    if (t.node === fromId) return 'Zu kurz';
    const pr = this.b.beamProblem(a.x, a.y, t.x, t.y, this.tool);
    if (pr) return pr;
    if (!t.node) { const np = this.b.nodeProblem(t.x, t.y); if (np) return np; }
    return null;
  }

  // ---------- build modes ----------
  modesFor(t = this.tool) {
    const m = MATERIALS[t];
    if (!m) return [];
    if (m.hydraulic) return ['single'];
    if (m.road || m.cable) return ['single', 'chain'];
    return ['single', 'chain', 'truss', 'trussDown'];
  }
  // the mode that applies to the current material (a truss of road makes no sense: chain)
  get bmode() {
    const ms = this.modesFor();
    if (ms.includes(this.mode)) return this.mode;
    return this.mode !== 'single' && ms.includes('chain') ? 'chain' : 'single';
  }
  // end point without a length limit: a node nearby or the grid
  freeTarget(p, except) {
    const hit = this.hitNode(p, this.snapPx, except);
    if (hit) return { ...this.b.pos(hit), node: hit };
    return this.snapGrid(p);
  }
  planFor(from, t) {
    const a = { ...this.b.pos(from), node: from };
    if (Math.hypot(t.x - a.x, t.y - a.y) < MIN_LEN) return null;
    const b = t.node ? { x: t.x, y: t.y, node: t.node } : { x: t.x, y: t.y };
    const md = this.bmode;
    const plan = md === 'chain' ? this.b.planChain(a, b, this.tool) : this.b.planTruss(a, b, this.tool, md === 'trussDown' ? -1 : 1);
    plan.info = this.b.planInfo(plan);
    return plan;
  }
  // mirrored copies of new members (symmetric building); members that cannot be mirrored stay single
  mirrorIds(ids) {
    let n = 0;
    for (const id of ids) {
      const r = this.b.mirror([id]);
      if (!r.error) n += r.beams.length;
    }
    this.b.prune();
    return n;
  }
  // members to remove together with these when building symmetrically
  withMirror(ids) {
    if (!this.sym) return ids;
    const out = new Set(ids);
    for (const id of ids) { const m = this.b.mirrorBeamOf(id); if (m) out.add(m); }
    return [...out];
  }
  mirrorNode(id) {
    if (!this.sym || isAnchor(id)) return null;
    const p = this.b.pos(id), m = this.b.info.mirrorX;
    const r = this.b.nodeAt(2 * m - p.x, p.y, 0.04);
    return r && r !== id && !isAnchor(r) ? r : null;
  }
  finishPlan(from, tgt) {
    const plan = this.planFor(from, tgt);
    if (!plan) { this.dirty = true; return; }
    if (!plan.info.ok) { this.opts.toast(plan.info.firstProblem || 'Hier lässt sich nichts bauen', 'bad'); this.opts.sound?.('error'); this.dirty = true; return; }
    this.b.begin();
    const r = this.b.applyPlan(plan);
    const mir = this.sym ? this.mirrorIds(r.ids) : 0;
    this.b.commit();
    if (!r.ids.length && !mir) { this.opts.toast(r.error || 'Das steht schon so da.', r.error ? 'bad' : ''); this.dirty = true; return; }
    this.opts.sound?.('place', this.tool);
    const n = r.ids.length + mir;
    this.opts.toast(`${n} ${n === 1 ? 'Stab' : 'Stäbe'} gebaut${mir ? ' (gespiegelt)' : ''}${r.failed ? `. ${r.failed} nicht möglich: ${r.error}` : ''}`, r.failed ? 'bad' : 'good');
    // a chain goes on from its end with the next tap
    this.pending = this.bmode === 'chain' ? (tgt.node || this.b.nodeAt(tgt.x, tgt.y, 0.05)) : null;
    this.changed();
  }

  // ---------- pointer input ----------
  local(e) { const r = this.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e) {
    if (!this.b) return;
    this.c.setPointerCapture?.(e.pointerId);
    const [sx, sy] = this.local(e);
    this.pointers.set(e.pointerId, { sx, sy, x0: sx, y0: sy, type: e.pointerType });
    if (this.pointers.size === 2) {
      // second finger: zoom and pan, whatever the first finger started
      this.abortGesture();
      const [p, q] = [...this.pointers.values()];
      this.drag = { type: 'pinch', d0: Math.hypot(p.sx - q.sx, p.sy - q.sy), mx: (p.sx + q.sx) / 2, my: (p.sy + q.sy) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    const w = this.toWorld(sx, sy);
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) {
      this.drag = { type: 'pan', sx, sy, right: e.button === 2, moved: false, w };
      return;
    }
    const node = this.hitNode(w), beam = node ? null : this.hitBeam(w);
    this.press = { node, beam, sx, sy, t: performance.now() };
    if (e.pointerType !== 'mouse') {
      clearTimeout(this.pressT);
      this.pressT = setTimeout(() => this.longPress(), LONG_PRESS);
    }
    const t = this.tool;
    if (BUILD_TOOLS.includes(t)) {
      if (node) { this.drag = { type: 'build', from: node, sx, sy, cur: null, moved: false, touch: e.pointerType !== 'mouse' }; return; }
      this.drag = { type: 'tap', sx, sy, w, then: 'pan' };
      return;
    }
    if (t === 'erase') {
      this.b.begin();
      this.drag = { type: 'erase', last: w, n: 0, sx, sy, moved: false, node, beam };
      return;
    }
    if (t === 'move') {
      if (node && !isAnchor(node)) {
        const ids = this.sel.nodes.has(node) || [...this.sel.beams].some((id) => { const bm = this.b.d.beams.get(id); return bm && (bm.a === node || bm.b === node); }) ? [...this.selNodes()] : [node];
        const start = new Map(ids.map((id) => [id, { ...this.b.pos(id) }]));
        this.b.begin();
        this.drag = { type: 'move', ids, start, w0: w, anchor: node, sx, sy, moved: false, ok: true, touch: e.pointerType !== 'mouse' };
        return;
      }
      this.drag = { type: 'tap', sx, sy, w, then: 'pan' };
      return;
    }
    if (t === 'select') {
      if (node || beam) { this.drag = { type: 'tap', sx, sy, w, then: 'none' }; return; }
      this.drag = { type: 'rect', a: w, b: w, sx, sy, moved: false, add: e.shiftKey || this.sel.nodes.size + this.sel.beams.size > 0 };
      return;
    }
    if (t === 'joint') { this.drag = { type: 'tap', sx, sy, w, then: 'pan' }; return; }
    this.drag = { type: 'pan', sx, sy };
  }

  move(e) {
    const [sx, sy] = this.local(e);
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      // hover with the mouse
      if (e.pointerType === 'mouse' && this.b) {
        const w = this.toWorld(sx, sy);
        const node = this.hitNode(w);
        this.hover = { w, node, beam: node ? null : this.hitBeam(w), sx, sy };
        this.dirty = true;
      }
      return;
    }
    const dx = sx - p.sx, dy = sy - p.sy;
    p.sx = sx; p.sy = sy;
    const d = this.drag;
    if (!d) return;
    const far = Math.hypot(sx - p.x0, sy - p.y0) > (p.type === 'mouse' ? 4 : 9);
    if (far) clearTimeout(this.pressT);
    const w = this.toWorld(sx, sy);
    if (d.type === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!b) return;
      const dist = Math.hypot(a.sx - b.sx, a.sy - b.sy), mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2;
      if (d.d0 > 10) this.zoomAt(dist / d.d0, mx, my);
      this.panBy(mx - d.mx, my - d.my);
      d.d0 = dist; d.mx = mx; d.my = my;
      return;
    }
    if (d.type === 'tap') {
      if (!far) return;
      if (d.then === 'pan') { this.drag = { type: 'pan', sx, sy }; this.panBy(sx - d.sx, sy - d.sy); }
      return;
    }
    if (d.type === 'pan') { if (far) d.moved = true; this.panBy(dx, dy); return; }
    if (d.type === 'build') {
      if (far) d.moved = true;
      if (!d.moved) return;
      if (this.bmode !== 'single') {
        d.cur = this.freeTarget(w, d.from);
        d.plan = this.planFor(d.from, d.cur);
        d.problem = !d.plan ? 'Zu kurz' : d.plan.info.ok ? null : d.plan.info.firstProblem;
      } else {
        d.plan = null;
        d.cur = this.buildTarget(d.from, w);
        d.problem = this.targetProblem(d.from, d.cur);
      }
      d.lsx = sx; d.lsy = sy;
      this.edgePan(sx, sy);
      this.dirty = true;
      return;
    }
    if (d.type === 'move') {
      if (far) d.moved = true;
      if (!d.moved) return;
      let ox = w.x - d.w0.x, oy = w.y - d.w0.y;
      // the grabbed node snaps to the grid, the others keep their offsets
      const s0 = d.start.get(d.anchor);
      const tgt = this.snapGrid({ x: s0.x + ox, y: s0.y + oy });
      ox = tgt.x - s0.x; oy = tgt.y - s0.y;
      const pos = new Map();
      for (const [id, s] of d.start) pos.set(id, { x: s.x + ox, y: s.y + oy });
      d.problem = this.b.moveProblem(pos);
      for (const [id, q] of pos) { const n = this.b.d.nodes.get(id); if (n) { n.x = q.x; n.y = q.y; } }
      d.lsx = sx; d.lsy = sy;
      this.edgePan(sx, sy);
      this.dirty = true;
      return;
    }
    if (d.type === 'erase') {
      if (far) d.moved = true;
      if (!d.moved) return;
      this.eraseAlong(d.last, w, d);
      d.last = w;
      this.dirty = true;
      return;
    }
    if (d.type === 'rect') { if (far) d.moved = true; d.b = w; this.dirty = true; }
  }

  up(e, cancel) {
    clearTimeout(this.pressT);
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    const d = this.drag;
    if (!d || !p) { if (!this.pointers.size) this.drag = null; return; }
    if (d.type === 'pinch') { if (this.pointers.size === 0) this.drag = null; return; }
    if (this.pointers.size) return;
    this.drag = null;
    if (cancel || d.done) { if (d.type === 'move' || d.type === 'erase') { this.b.cancel(); this.changed(); } this.dirty = true; return; }
    const [sx, sy] = this.local(e);
    const w = this.toWorld(sx, sy);
    if (d.type === 'pan') { if (d.right && !d.moved) this.context(d.w, sx, sy); return; }
    if (d.type === 'tap') { this.tap(w, sx, sy); return; }
    if (d.type === 'build') {
      if (!d.moved) { this.tapBuild(d.from); return; }
      if (this.bmode !== 'single') { this.finishPlan(d.from, d.cur || this.freeTarget(w, d.from)); return; }
      this.finishBuild(d.from, d.cur || this.buildTarget(d.from, w));
      return;
    }
    if (d.type === 'move') {
      if (!d.moved) { this.b.cancel(); this.tap(w, sx, sy); return; }
      if (d.problem) {
        this.b.cancel();
        this.opts.toast(d.problem, 'bad');
        this.opts.sound?.('error');
      } else { this.b.commit(); this.opts.sound?.('move'); }
      this.changed();
      return;
    }
    if (d.type === 'erase') {
      if (!d.moved) {
        if (d.node && !isAnchor(d.node)) { const mn = this.mirrorNode(d.node); this.b.removeNode(d.node); if (mn) this.b.removeNode(mn); d.n++; }
        else if (d.beam) { for (const id of this.withMirror([d.beam])) this.b.removeBeam(id); d.n++; }
      }
      this.b.commit();
      if (d.n) { this.opts.sound?.('remove'); this.changed(); }
      return;
    }
    if (d.type === 'rect') {
      if (!d.moved) { this.clearSel(); return; }
      const x0 = Math.min(d.a.x, d.b.x), x1 = Math.max(d.a.x, d.b.x), y0 = Math.min(d.a.y, d.b.y), y1 = Math.max(d.a.y, d.b.y);
      const inR = (q) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
      if (!d.add) this.sel.nodes.clear(), this.sel.beams.clear();
      for (const n of this.b.d.nodes.values()) if (inR(n)) this.sel.nodes.add(n.id);
      for (const bm of this.b.d.beams.values()) if (inR(this.b.pos(bm.a)) && inR(this.b.pos(bm.b))) this.sel.beams.add(bm.id);
      this.opts.onSelection?.();
      this.dirty = true;
    }
  }

  abortGesture() {
    const d = this.drag;
    clearTimeout(this.pressT);
    if (d && (d.type === 'move' || d.type === 'erase')) { this.b.cancel(); this.changed(); }
    this.drag = null;
    this.dirty = true;
  }

  longPress() {
    const pr = this.press;
    if (!pr || !this.drag || this.drag.type === 'pinch') return;
    const d = this.drag;
    if (d.moved) return;
    const target = pr.node || pr.beam;
    if (!target) return;
    if (d.type === 'move' || d.type === 'erase') this.b.cancel();
    d.done = true;
    this.drag = null;
    this.context(this.toWorld(pr.sx, pr.sy), pr.sx, pr.sy);
  }

  context(w, sx, sy) {
    const node = this.hitNode(w), beam = node ? null : this.hitBeam(w);
    if (!node && !beam) return;
    this.opts.onContext?.({ node, beam, sx, sy });
  }

  edgePan(sx, sy) {
    const m = 36, s = 7;
    let dx = 0, dy = 0;
    if (sx < m) dx = s; else if (sx > this.W - m) dx = -s;
    if (sy < m) dy = s; else if (sy > this.H - m) dy = -s;
    if (dx || dy) this.panBy(dx, dy);
  }

  tap(w, sx, sy) {
    const t = this.tool;
    const node = this.hitNode(w), beam = node ? null : this.hitBeam(w);
    if (BUILD_TOOLS.includes(t)) {
      if (this.pending) {
        if (this.bmode !== 'single') { this.finishPlan(this.pending, node ? { ...this.b.pos(node), node } : this.freeTarget(w, this.pending)); return; }
        const tgt = node ? { ...this.b.pos(node), node } : this.buildTarget(this.pending, w);
        this.finishBuild(this.pending, tgt, true);
      }
      return;
    }
    if (t === 'joint') {
      if (!node) return;
      if (isAnchor(node)) { this.opts.toast('Ankerpunkte sind immer drehbar gelagert.', ''); return; }
      if (!this.b.joints()) { this.opts.toast('Gelenke gibt es ab Kapitel 5.', 'bad'); return; }
      this.b.begin();
      const j = this.b.cycleJoint(node);
      this.b.commit();
      this.opts.sound?.('joint');
      this.opts.toast({ rigid: 'Biegesteifer Knoten', hinge: 'Gelenk: Die Stäbe drehen sich frei', split: 'Trenngelenk: Senkrechte Stäbe gehören nach links', splitR: 'Trenngelenk: Senkrechte Stäbe gehören nach rechts' }[j], '');
      this.changed();
      return;
    }
    if (t === 'select' || t === 'move') {
      if (node) { if (this.sel.nodes.has(node)) this.sel.nodes.delete(node); else this.sel.nodes.add(node); }
      else if (beam) { if (this.sel.beams.has(beam)) this.sel.beams.delete(beam); else this.sel.beams.add(beam); }
      else this.clearSel();
      this.opts.onSelection?.();
      this.dirty = true;
    }
  }

  // tap on a node with a build tool: start (or end) a member there
  tapBuild(id) {
    if (this.pending && this.pending !== id) {
      if (this.bmode !== 'single') { this.finishPlan(this.pending, { ...this.b.pos(id), node: id }); return; }
      this.finishBuild(this.pending, { ...this.b.pos(id), node: id }, true);
      return;
    }
    this.pending = this.pending === id ? null : id;
    if (this.pending) this.opts.toast('Startpunkt gewählt. Tippe dorthin, wo der Stab enden soll.', '');
    this.dirty = true;
  }

  finishBuild(from, tgt, chain) {
    const pr = this.targetProblem(from, tgt);
    if (pr) { this.opts.toast(pr, 'bad'); this.opts.sound?.('error'); this.dirty = true; return; }
    this.b.begin();
    const r = this.b.addBeam(from, tgt.node || { x: tgt.x, y: tgt.y }, this.tool);
    if (r.error) { this.b.cancel(); this.opts.toast(r.error, 'bad'); this.opts.sound?.('error'); this.dirty = true; return; }
    if (this.sym && !r.same) this.mirrorIds([r.id]);
    this.b.commit();
    this.opts.sound?.(r.same ? 'click' : 'place', this.tool);
    if (r.replaced) this.opts.toast(`Material geändert: ${MATERIALS[this.tool].name}`, '');
    this.pending = chain ? r.b : null; // tapping on: the new end is the next start
    this.changed();
  }

  eraseAlong(a, b, d) {
    const r = (this.coarse ? 14 : 8) / this.view.z;
    const ids = [];
    for (const bm of this.b.d.beams.values()) {
      const p = this.b.pos(bm.a), q = this.b.pos(bm.b);
      if (segsCross(a.x, a.y, b.x, b.y, p.x, p.y, q.x, q.y) || distSeg(b.x, b.y, p.x, p.y, q.x, q.y) < r) ids.push(bm.id);
    }
    for (const id of this.withMirror(ids)) { this.b.removeBeam(id); d.n++; }
    const n = this.hitNode(b, this.coarse ? 16 : 10);
    if (n && !isAnchor(n)) { const mn = this.mirrorNode(n); this.b.removeNode(n); if (mn) this.b.removeNode(mn); d.n++; }
    if (ids.length || n) { this.opts.sound?.('remove'); this.pruneSel(); this.opts.onChange?.(); }
  }

  // ---------- commands ----------
  cancel() { this.pending = null; this.abortGesture(); this.dirty = true; }
  deleteSelection() {
    if (!this.sel.nodes.size && !this.sel.beams.size) return false;
    this.b.begin();
    this.b.removeMany([...this.sel.nodes], [...this.sel.beams]);
    this.b.commit();
    this.clearSel();
    this.changed();
    return true;
  }
  duplicateSelection() {
    const beams = [...this.selBeams()];
    if (!beams.length) { this.opts.toast('Wähle zuerst Stäbe aus.', 'bad'); return; }
    const g = this.set.grid ? this.set.gridSize : 0.5;
    this.b.begin();
    let r = null;
    for (const k of [2, 3, 4, 6, -2, -3]) { r = this.b.duplicate(beams, g * k, 0); if (!r.error) break; this.b.cancel(); this.b.begin(); }
    if (!r || r.error) { this.b.cancel(); this.opts.toast(r?.error || 'Kein Platz für die Kopie.', 'bad'); return; }
    this.b.commit();
    this.clearSel();
    this.selectIds(r.nodes, r.beams);
    this.opts.toast('Kopiert. Ziehe die Kopie mit «Verschieben» an ihren Platz.', '');
    this.changed();
  }
  mirrorSelection() {
    const beams = [...this.selBeams()];
    if (!beams.length) { this.opts.toast('Wähle zuerst Stäbe aus.', 'bad'); return; }
    this.b.begin();
    const r = this.b.mirror(beams);
    if (r.error) { this.b.cancel(); this.opts.toast(r.error, 'bad'); return; }
    this.b.commit();
    this.clearSel();
    this.selectIds(r.nodes, r.beams);
    this.opts.toast('Gespiegelt an der Mitte zwischen Start und Ziel.', 'good');
    this.changed();
  }
  nudgeSelection(dx, dy) {
    const ids = [...this.selNodes()];
    if (!ids.length) return;
    const pos = new Map(ids.map((id) => { const p = this.b.pos(id); return [id, { x: p.x + dx, y: p.y + dy }]; }));
    this.b.begin();
    const r = this.b.moveNodes(pos);
    if (r.error) { this.b.cancel(); this.opts.toast(r.error, 'bad'); return; }
    this.b.commit();
    this.changed();
  }

  setLastRun(run) { this.lastRun = run; this.showRun = !!run; this.dirty = true; }

  // ---------- drawing ----------
  makeBackdrop() {
    // distant hills as a silhouette, from the level id
    let h = 0;
    for (const ch of this.level.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
    this.hills = [];
    for (let layer = 0; layer < 2; layer++) {
      const pts = [];
      let y = rnd() * 6;
      for (let x = -200; x <= 300; x += 12) { y += (rnd() - 0.5) * 8; y = clamp(y, -2, 18 + layer * 6); pts.push([x, y]); }
      this.hills.push(pts);
    }
  }

  frame(dt) {
    this.time += dt;
    const anim = this.showRun && this.lastRun?.firstFail;
    if (this.dirty || anim || this.pending || (this.drag && (this.drag.type === 'build' || this.drag.type === 'move'))) { this.draw(); this.dirty = false; }
  }

  draw() {
    const g = this.g, L = this.level;
    if (!L) return;
    const { W, H } = this, z = this.view.z;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const S = (x, y) => this.toScreen(x, y);
    const tod = this.tod, bio = this.biome;
    // sky
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, tod.top); sky.addColorStop(1, tod.hor);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // distant hills in screen space, drifting slowly with the view (parallax)
    this.hills.forEach((pts, i) => {
      const k = 2.2 + i * 1.4, base = H * (0.5 + i * 0.08), amp = H * (0.008 - i * 0.002);
      const shift = -this.view.cx * k * 0.6;
      g.beginPath(); g.moveTo(-10, H);
      for (let j = 0; j < pts.length; j++) { const px = W / 2 + pts[j][0] * k * 2 + shift; if (px < -80 || px > W + 80) continue; g.lineTo(px, base - pts[j][1] * amp); }
      g.lineTo(W + 10, H); g.closePath();
      g.fillStyle = i ? mix(tod.hor, bio.grass, 0.35) : mix(tod.top, bio.rock2, 0.2);
      g.globalAlpha = i ? 0.55 : 0.5;
      g.fill();
      g.globalAlpha = 1;
    });
    // pylons (behind the bridge)
    for (const p of L.pylons || []) {
      const [x0, y0] = S(p.x - 0.7, p.y1 + 0.4), [x1, y1] = S(p.x + 0.7, p.y0);
      g.fillStyle = '#b9b4aa'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x0 + (x1 - x0) * 0.6, y0, (x1 - x0) * 0.4, y1 - y0);
    }
    // water
    if (L.water != null) {
      const [, wy] = S(0, L.water);
      g.fillStyle = mix(bio.water, '#ffffff', 0.12);
      g.globalAlpha = 0.85; g.fillRect(0, wy, W, H - wy); g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x < W; x += 6) g.lineTo(x, wy + Math.sin(x * 0.05 + this.time * 2) * 1.5);
      g.stroke();
    }
    // terrain
    const strata = bio.strata;
    for (const poly of this.terrain.polys) {
      g.beginPath();
      poly.forEach((p, i) => { const [x, y] = S(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath();
      const [, top] = S(0, Math.max(...poly.map((p) => p[1])));
      const gr = g.createLinearGradient(0, top, 0, top + 30 * z);
      gr.addColorStop(0, bio.soil); gr.addColorStop(1, mix(bio.rock2, '#000000', 0.2));
      g.fillStyle = gr; g.fill();
      if (strata) {
        g.save(); g.clip();
        g.strokeStyle = 'rgba(255,230,200,0.12)'; g.lineWidth = Math.max(1, z * 0.5);
        for (let yy = Math.floor(this.terrain.minY); yy < 30; yy += 2.5) { const [, sy] = S(0, yy); g.beginPath(); g.moveTo(0, sy); g.lineTo(W, sy + 3); g.stroke(); }
        g.restore();
      }
    }
    // surface lines: grass on gentle slopes, rock on steep ones
    g.lineCap = 'round';
    const wl = L.water ?? -Infinity, low = this.terrain.minY + 0.6;
    for (const s of this.terrain.segs) {
      const steep = Math.abs(s.ey) > Math.abs(s.ex) * 1.2, my = (s.ay + s.by) / 2;
      const [x0, y0] = S(s.ax, s.ay), [x1, y1] = S(s.bx, s.by);
      g.strokeStyle = steep ? bio.rock : my < wl + 0.3 || my < low ? bio.bed : bio.grass;
      g.lineWidth = Math.max(2, z * (steep ? 0.15 : 0.32));
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    // roads on the banks
    const st = this.b.info.start, go = this.b.info.goal;
    g.strokeStyle = '#3d4249'; g.lineWidth = Math.max(3, z * 0.3);
    const roadLine = (xa, xb) => { g.beginPath(); for (let x = xa; x <= xb; x += 1) { const [sx, sy] = S(x, this.terrain.surfaceY(x) + 0.04); if (x === xa) g.moveTo(sx, sy); else g.lineTo(sx, sy); } g.stroke(); };
    roadLine(st.x - 60, st.x); roadLine(go.x, go.x + 60);
    // build area
    const [bx0, by0] = S(L.build[0], L.build[3]), [bx1, by1] = S(L.build[2], L.build[1]);
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    g.setLineDash([8, 6]); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.strokeRect(bx0, by0, bx1 - bx0, by1 - by0); g.setLineDash([]);
    // symmetry axis when building mirrored
    if (this.sym) {
      const [ax] = S(this.b.info.mirrorX, 0);
      g.setLineDash([10, 6]); g.strokeStyle = 'rgba(80,190,255,0.8)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(ax, by0); g.lineTo(ax, by1); g.stroke(); g.setLineDash([]);
    }
    // grid
    if (this.set.grid) {
      const gs = this.set.gridSize;
      const step = gs * z < 7 ? gs * Math.ceil(7 / (gs * z)) : gs;
      g.lineWidth = 1;
      const xs = Math.ceil(L.build[0] / step) * step, ys = Math.ceil(L.build[1] / step) * step;
      for (let x = xs; x <= L.build[2] + 1e-6; x += step) { const major = Math.abs(x / 5 - Math.round(x / 5)) < 1e-6; g.strokeStyle = major ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.13)'; const [sx] = S(x, 0); g.beginPath(); g.moveTo(Math.round(sx) + 0.5, by0); g.lineTo(Math.round(sx) + 0.5, by1); g.stroke(); }
      for (let y = ys; y <= L.build[3] + 1e-6; y += step) { const major = Math.abs(y / 5 - Math.round(y / 5)) < 1e-6; g.strokeStyle = major ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.13)'; const [, sy] = S(0, y); g.beginPath(); g.moveTo(bx0, Math.round(sy) + 0.5); g.lineTo(bx1, Math.round(sy) + 0.5); g.stroke(); }
    }
    // forbidden zones and ship clearances
    g.font = `600 ${clamp(z * 0.45, 11, 14)}px ${FONT}`;
    for (const zn of L.noGo || []) this.hatch(zn.r, 'rgba(255,80,60,0.18)', 'rgba(255,80,60,0.65)', zn.label);
    for (const sh of L.ships || []) this.hatch([sh.x0, L.water ?? this.terrain.minY, sh.x1, sh.top], 'rgba(90,170,255,0.14)', 'rgba(120,190,255,0.8)', `Schiff ${Math.round(sh.t0)}–${Math.round(sh.t1)} s`);
    // stops (traffic lights)
    for (const sp of L.stops || []) {
      const [x, y] = S(sp.x, this.terrain.surfaceY(sp.x) > -50 ? Math.max(this.terrain.surfaceY(sp.x), 0) : 0);
      g.fillStyle = '#20252c'; g.fillRect(x - 2, y - 26, 4, 26); g.fillRect(x - 5, y - 36, 10, 14);
      g.fillStyle = sp.closed ? '#ff5b4a' : '#ffd23a'; g.beginPath(); g.arc(x, y - 29, 3.5, 0, 7); g.fill();
    }
    // vehicles waiting on the left, goal flag on the right
    this.drawQueue(S, st);
    const gx = L.goalX ?? go.x + 12, [fx, fy] = S(gx, this.terrain.surfaceY(gx));
    g.fillStyle = '#20252c'; g.fillRect(fx - 1.5, fy - 34, 3, 34);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(fx + 1.5 + i * 5, fy - 34 + j * 5, 5, 5); }

    // members
    const run = this.showRun ? this.lastRun : null;
    const drawBeam = (bm, p, q, ghost) => this.drawBeam(g, bm, p, q, z, ghost, run);
    for (const bm of this.b.d.beams.values()) drawBeam(bm, this.b.pos(bm.a), this.b.pos(bm.b));
    // selection highlight
    if (this.sel.beams.size || this.sel.nodes.size) {
      g.strokeStyle = 'rgba(80,190,255,0.9)'; g.lineWidth = Math.max(4, z * 0.22) + 6; g.globalAlpha = 0.45;
      for (const id of this.selBeams()) { const bm = this.b.d.beams.get(id); const [x0, y0] = S(this.b.pos(bm.a).x, this.b.pos(bm.a).y), [x1, y1] = S(this.b.pos(bm.b).x, this.b.pos(bm.b).y); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.globalAlpha = 1;
    }
    // first failure of the last test
    if (run?.firstFail) {
      const ff = run.firstFail, bm = this.b.d.beams.get(ff.id);
      if (bm) {
        const p = this.b.pos(bm.a), q = this.b.pos(bm.b);
        const [x, y] = S((p.x + q.x) / 2, (p.y + q.y) / 2);
        const r = 14 + Math.sin(this.time * 5) * 4;
        g.strokeStyle = '#ff3b30'; g.lineWidth = 3;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
        g.fillStyle = 'rgba(20,24,30,0.86)';
        const txt = ff.label || 'Hier zuerst gebrochen';
        g.font = `700 12px ${FONT}`;
        const tw = g.measureText(txt).width;
        g.fillRect(x - tw / 2 - 7, y - r - 28, tw + 14, 20);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y - r - 18); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      }
    }
    // nodes
    for (const n of this.b.d.nodes.values()) this.drawNode(g, n, S, z);
    for (const a of this.b.info.anchors) this.drawAnchor(g, a, S, z, a.id === st.id || a.id === go.id);
    // hover, pending start, drag preview
    const hv = this.hover;
    if (hv && !this.drag && !this.coarse) {
      if (hv.node) { const p = this.b.pos(hv.node); const [x, y] = S(p.x, p.y); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); }
      else if (hv.beam && (this.tool === 'erase' || this.tool === 'select')) { const bm = this.b.d.beams.get(hv.beam); if (bm) { const p = this.b.pos(bm.a), q = this.b.pos(bm.b); const [x0, y0] = S(p.x, p.y), [x1, y1] = S(q.x, q.y); g.strokeStyle = this.tool === 'erase' ? 'rgba(255,80,60,0.7)' : 'rgba(80,190,255,0.7)'; g.lineWidth = 8; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
      if (this.pending && BUILD_TOOLS.includes(this.tool)) {
        if (this.bmode !== 'single') { const t = this.freeTarget(hv.w, this.pending), plan = this.planFor(this.pending, t); if (plan) this.previewPlan(g, plan, S, z); }
        else { const t = this.buildTarget(this.pending, hv.w); this.preview(g, this.pending, t, this.targetProblem(this.pending, t), S, z); }
      }
    }
    if (this.pending) {
      const p = this.b.pos(this.pending);
      if (p) { const [x, y] = S(p.x, p.y); const r = 11 + Math.sin(this.time * 6) * 2.5; g.strokeStyle = '#ffd23a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
      else this.pending = null;
    }
    const d = this.drag;
    if (d?.type === 'build' && d.cur) { if (d.plan) this.previewPlan(g, d.plan, S, z); else if (this.bmode === 'single') this.preview(g, d.from, d.cur, d.problem, S, z); }
    if (d?.type === 'move' && d.moved) {
      const p = this.b.pos(d.anchor), [x, y] = S(p.x, p.y);
      g.strokeStyle = d.problem ? '#ff5b4a' : '#4cd17a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 12, 0, 7); g.stroke();
      if (d.problem) this.label(g, d.problem, x, y - 26, '#ff5b4a');
    }
    if (d?.type === 'rect' && d.moved) {
      const [x0, y0] = S(d.a.x, d.a.y), [x1, y1] = S(d.b.x, d.b.y);
      g.fillStyle = 'rgba(80,190,255,0.12)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = 'rgba(80,190,255,0.9)'; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
    }
    // magnifier above the finger while building or moving
    if (d && d.touch && (d.type === 'build' || d.type === 'move') && d.moved && this.set.loupe !== false && d.lsx != null) this.loupe(d.lsx, d.lsy);
  }

  hatch(r, fill, stroke, label) {
    const g = this.g;
    const [x0, y0] = this.toScreen(r[0], r[3]), [x1, y1] = this.toScreen(r[2], r[1]);
    g.fillStyle = fill; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    g.strokeStyle = stroke; g.globalAlpha = 0.35; g.lineWidth = 1;
    for (let k = -Math.abs(y1 - y0); k < x1 - x0; k += 10) { g.beginPath(); g.moveTo(x0 + k, y1); g.lineTo(x0 + k + (y1 - y0), y0); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
    g.strokeStyle = stroke; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
    if (label) { g.fillStyle = stroke; g.fillText(label, x0 + 6, y0 + 16); }
  }

  drawQueue(S, st) {
    const g = this.g, L = this.level, z = this.view.z;
    let x = st.x - 4;
    const list = L.vehicles || [];
    const paint = ['#d93a2b', '#2a6fd0', '#f0c228', '#e9ecef', '#2f9a55', '#ff8a3d'];
    for (let i = 0; i < Math.min(list.length, 6); i++) {
      const v = VEHICLES[list[i].type];
      if (!v) continue;
      const x1 = Math.max(...v.bodies.map((b) => b.x1)), x0 = Math.min(...v.bodies.map((b) => b.x0));
      const ox = x - x1;
      const gy = this.terrain.surfaceY(ox);
      g.globalAlpha = Math.max(0.35, 0.95 - i * 0.12);
      for (const bd of v.bodies) {
        const floor = 0.35 + Math.min(...bd.axles.map((a) => a.r)) * 0.6;
        const [a, b] = S(ox + bd.x0, gy + bd.h), [c, d] = S(ox + bd.x1, gy + floor);
        const col = bd.model === 'hay' ? '#d9b75a' : bd.model === 'lowloader' ? '#8b9096' : paint[(i * 3) % paint.length];
        const car = v.model === 'car' || v.model === 'sport';
        g.fillStyle = '#20252c';
        g.beginPath(); g.roundRect?.(a - 1.5, b - 1.5, c - a + 3, d - b + 3, 4) ?? g.rect(a - 1.5, b - 1.5, c - a + 3, d - b + 3); g.fill();
        g.fillStyle = col;
        if (car) {
          const mid = b + (d - b) * 0.5;
          g.fillRect(a, mid, c - a, d - mid);
          g.fillStyle = '#9fc4e8'; g.fillRect(a + (c - a) * 0.22, b + 2, (c - a) * 0.5, mid - b - 2);
        } else {
          g.fillRect(a, b, c - a, d - b);
          if (bd.x1 === x1) { g.fillStyle = '#9fc4e8'; g.fillRect(c - Math.max(4, z * 0.5), b + (d - b) * 0.18, Math.max(3, z * 0.4), (d - b) * 0.3); }
        }
        for (const ax of bd.axles) { const [wx, wy] = S(ox + ax.x, gy + ax.r); g.fillStyle = '#16191e'; g.beginPath(); g.arc(wx, wy, Math.max(2, ax.r * z), 0, 7); g.fill(); g.fillStyle = '#9aa1aa'; g.beginPath(); g.arc(wx, wy, Math.max(1, ax.r * z * 0.45), 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
      x = ox + x0 - 2.5;
    }
  }

  drawBeam(g, bm, p, q, z, ghost, run) {
    const m = MATERIALS[bm.mat];
    const [x0, y0] = this.toScreen(p.x, p.y), [x1, y1] = this.toScreen(q.x, q.y);
    const w = Math.max(m.cable ? 2 : 3.5, z * m.thick * (m.road ? 0.9 : 0.8));
    g.lineCap = 'round';
    let color = m.color;
    const peak = run?.peaks?.get(bm.id);
    if (peak != null) color = stressCss(peak);
    if (m.hydraulic) {
      const t = 0.55;
      const mx = x0 + (x1 - x0) * t, my = y0 + (y1 - y0) * t;
      g.strokeStyle = peak != null ? color : m.rod; g.lineWidth = w * 0.45; g.beginPath(); g.moveTo(mx, my); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, my); g.stroke();
      if (bm.hyd && z > 9) {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        g.fillStyle = '#20252c'; g.beginPath(); g.arc(cx, cy - w, 9, 0, 7); g.fill();
        g.fillStyle = '#ffd23a'; g.font = `800 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(bm.hyd.group, cx, cy - w + 0.5); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      }
      return;
    }
    if (ghost) g.globalAlpha = 0.6;
    g.strokeStyle = m.road && peak == null ? '#1d2126' : 'rgba(0,0,0,0.35)';
    g.lineWidth = w + 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    if (m.road && z > 8 && peak == null) {
      g.strokeStyle = m.edge; g.lineWidth = Math.max(1, w * 0.12); g.setLineDash([w * 0.9, w * 0.9]);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    }
    if (m.id === 'steel' && z > 14 && peak == null) {
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = Math.max(1, w * 0.18);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.globalAlpha = 1;
  }

  drawNode(g, n, S, z) {
    if (!this.b.beamsOf(n.id).length) return;
    const [x, y] = S(n.x, n.y);
    const r = clamp(z * 0.16, 3.5, 7);
    const sel = this.sel.nodes.has(n.id);
    if (isSplit(n.joint)) {
      g.fillStyle = '#20252c'; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fill();
      g.fillStyle = '#ffd23a';
      g.beginPath(); g.arc(x - 1.5, y, r, Math.PI / 2, Math.PI * 1.5); g.fill();
      g.beginPath(); g.arc(x + 1.5, y, r, -Math.PI / 2, Math.PI / 2); g.fill();
      g.strokeStyle = '#20252c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r - 2); g.lineTo(x, y + r + 2); g.stroke();
      if (n.joint === 'splitR' || n.joint === 'split') {
        g.fillStyle = '#ffd23a'; const dx = n.joint === 'splitR' ? 1 : -1;
        g.beginPath(); g.moveTo(x + dx * (r + 4), y + r + 6); g.lineTo(x + dx * (r + 9), y + r + 3); g.lineTo(x + dx * (r + 4), y + r); g.fill();
      }
    } else if (n.joint === 'hinge') {
      g.fillStyle = '#20252c'; g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.fill();
      g.strokeStyle = '#ffd23a'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    } else {
      g.fillStyle = '#20252c'; g.beginPath(); g.arc(x, y, r + 1.5, 0, 7); g.fill();
      g.fillStyle = '#f2f5f9'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    if (sel) { g.strokeStyle = '#50beff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.stroke(); }
  }

  drawAnchor(g, a, S, z, road) {
    const [x, y] = S(a.x, a.y);
    const r = clamp(z * 0.22, 5, 9);
    g.fillStyle = road ? '#ffd23a' : '#e8a33a';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - r * 1.2, y + r * 1.6); g.lineTo(x + r * 1.2, y + r * 1.6); g.closePath(); g.fill();
    g.strokeStyle = '#20252c'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#20252c'; g.beginPath(); g.arc(x, y, r * 0.75, 0, 7); g.fill();
    g.fillStyle = road ? '#ffd23a' : '#f6c463'; g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fill();
    if (this.sel.nodes.has(a.id)) { g.strokeStyle = '#50beff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.stroke(); }
  }

  preview(g, from, t, problem, S, z) {
    const a = this.b.pos(from);
    const [x0, y0] = S(a.x, a.y), [x1, y1] = S(t.x, t.y);
    const m = MATERIALS[this.tool];
    g.globalAlpha = 0.75;
    this.drawBeam(g, { mat: this.tool, hyd: m.hydraulic ? { group: 'A' } : null }, a, t, z, true, null);
    g.globalAlpha = 1;
    g.strokeStyle = problem ? '#ff5b4a' : '#4cd17a'; g.lineWidth = 2; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    g.fillStyle = problem ? '#ff5b4a' : '#4cd17a'; g.beginPath(); g.arc(x1, y1, 6, 0, 7); g.fill();
    const L = Math.hypot(t.x - a.x, t.y - a.y);
    const txt = problem || `${L.toFixed(2).replace('.', ',')} m · Fr. ${beamPrice(m, L)}${t.clamped ? ' · max.' : ''}`;
    this.label(g, txt, (x0 + x1) / 2, Math.min(y0, y1) - 18, problem ? '#ff5b4a' : null);
  }

  // ghost of a pattern while dragging: every member, the ones that cannot be built in red,
  // the mirrored half faintly when building symmetrically
  previewPlan(g, plan, S, z) {
    const { info } = plan, m = this.b.info.mirrorX;
    const draw = (mirror) => {
      plan.beams.forEach(([p, q, mat], i) => {
        const P = mirror ? { x: 2 * m - p.x, y: p.y } : p, Q = mirror ? { x: 2 * m - q.x, y: q.y } : q;
        g.globalAlpha = mirror ? 0.3 : 0.75;
        this.drawBeam(g, { mat }, P, Q, z, true, null);
        if (info.bad[i] && !mirror) {
          const [x0, y0] = S(P.x, P.y), [x1, y1] = S(Q.x, Q.y);
          g.globalAlpha = 1; g.strokeStyle = '#ff5b4a'; g.lineWidth = 2.5; g.setLineDash([5, 4]);
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
        }
      });
      g.globalAlpha = 1;
    };
    if (this.sym) draw(true);
    draw(false);
    for (const p of plan.pts) { const [x, y] = S(p.x, p.y); g.fillStyle = p.node ? '#4cd17a' : '#f2f5f9'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    const xs = plan.pts.map((p) => S(p.x, p.y));
    const cx = xs.reduce((a, p) => a + p[0], 0) / xs.length, cy = Math.min(...xs.map((p) => p[1]));
    const n = info.ok;
    const txt = !n ? info.firstProblem || 'Nicht möglich' : `${n} ${n === 1 ? 'Stab' : 'Stäbe'} · Fr. ${info.cost.toLocaleString('de-CH')}${this.sym ? ' ×2' : ''}${info.bad.some(Boolean) ? ` · ${info.bad.filter(Boolean).length} nicht möglich` : ''}`;
    this.label(g, txt, cx, cy - 22, n && !info.bad.some(Boolean) ? null : '#ff5b4a');
  }

  label(g, txt, x, y, color) {
    g.font = `700 12px ${FONT}`;
    const w = g.measureText(txt).width;
    x = clamp(x, w / 2 + 8, this.W - w / 2 - 8);
    y = clamp(y, 16, this.H - 16);
    g.fillStyle = 'rgba(15,20,28,0.85)';
    g.beginPath(); g.roundRect?.(x - w / 2 - 7, y - 11, w + 14, 22, 6) ?? g.rect(x - w / 2 - 7, y - 11, w + 14, 22); g.fill();
    g.fillStyle = color || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + 0.5); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }

  loupe(sx, sy) {
    const g = this.g, R = 56, k = 2.2;
    const cx = clamp(sx, R + 6, this.W - R - 6), cy = sy - 110 < R + 6 ? sy + 110 : sy - 110;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const d = this.dpr, src = (R / k) * d;
    try { g.drawImage(this.c, sx * d - src, sy * d - src, src * 2, src * 2, (cx - R) * d, (cy - R) * d, R * 2 * d, R * 2 * d); } catch { /* not supported */ }
    g.restore();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(cx - 8, cy); g.lineTo(cx + 8, cy); g.moveTo(cx, cy - 8); g.lineTo(cx, cy + 8); g.stroke();
  }
}
