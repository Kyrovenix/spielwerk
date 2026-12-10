// Building tools and pointer controls of Factory Tycoon: selecting, placing with a see-through
// preview (red where it does not fit), dragging belt runs, demolishing (also by rectangle),
// moving, buying land, and the camera gestures for mouse and touch.
import * as THREE from 'three';
import { MAP, PLOT, PLOTS, BUILDING, DX, DZ, REFUND } from './data.js';
import { buildingModel, MAT_KINDS, beltGeometries } from './models.js';
import { outPort, portsOf } from './sim.js';

const H = MAP / 2;
const fmt = (n) => Math.round(n).toLocaleString('de-CH');

export class Controls {
  constructor(o) {
    Object.assign(this, o); // root, canvas, getSim, world, rcam, ui, sound, signal, blocked
    this.tool = 'select';
    this.type = null;
    this.rot = 0;
    this.flip = false;
    this.hover = null;
    this.drag = null;
    this.sel = 0;
    this.moveId = 0;
    this.pointers = new Map();
    this.touchGhost = null;
    this.portsAll = false;   // G: show the inputs and outputs of every building
    this.extraPorts = [];
    this.hoverId = 0;
    this.portKey = '';
    this._g = new THREE.Vector3();
    this.ghosts = new Map();
    this.okMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, emissive: '#2bd16b', emissiveIntensity: 0.35, depthWrite: false });
    this.badMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, emissive: '#ff3b2f', emissiveIntensity: 0.7, depthWrite: false });
    this.ghostRoot = new THREE.Group();
    this.world.scene.add(this.ghostRoot);
    // footprint and the output arrow
    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2bd16b', transparent: true, opacity: 0.28, depthWrite: false }));
    this.foot.position.y = 0.05; this.foot.renderOrder = 3; this.foot.visible = false;
    this.world.scene.add(this.foot);
    const ar = new THREE.Shape();
    // points along -z (north) at rotation 0, like belts
    ar.moveTo(-0.16, -0.2); ar.lineTo(0.16, -0.2); ar.lineTo(0.16, 0.02); ar.lineTo(0.32, 0.02); ar.lineTo(0, 0.38); ar.lineTo(-0.32, 0.02); ar.lineTo(-0.16, 0.02); ar.closePath();
    const ag = new THREE.ShapeGeometry(ar).rotateX(-Math.PI / 2);
    this.arrowGeo = ag;
    this.outArrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }));
    this.outArrow.renderOrder = 7; this.outArrow.visible = false;
    this.world.scene.add(this.outArrow);
    // belt run preview
    this.beltCap = 512;
    this.beltGhost = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }), this.beltCap);
    this.beltGhost.renderOrder = 7; this.beltGhost.count = 0; this.beltGhost.frustumCulled = false;
    this.beltGhost.setColorAt(0, new THREE.Color(1, 1, 1));
    const bg = beltGeometries();
    this.beltBase = new THREE.InstancedMesh(bg.frame[0].metal, this.okMat, this.beltCap);
    this.beltBase.count = 0; this.beltBase.frustumCulled = false;
    for (const g of [...bg.frame.slice(1).map((f) => f.metal), ...bg.surf]) g.dispose();
    this.world.scene.add(this.beltGhost, this.beltBase);
    this.bind();
  }

  get sim() { return this.getSim(); }

  // ---------- tools ----------
  setTool(tool, type = null) {
    if (tool === 'build' && !type) tool = 'select';
    this.cancelDrag();
    if (this.tool === 'move' && this.moveId) this.moveId = 0;
    this.tool = tool;
    this.type = type;
    if (tool === 'build' && BUILDING[type]?.kind === 'belt') this.flip = false;
    if (tool !== 'select') this.select(0);
    this.touchGhost = null;
    this.ui.touchReady?.(false);
    this.ui.toolChanged(tool, type);
    this.refreshGhost();
    this.world.ovU.uGrid.value = tool === 'build' || tool === 'move' ? 1 : 0;
    this.world.ovU.uLand.value = tool === 'land' ? 1 : 0;
    this.world.ovU.uPower.value = this.powerView || (tool === 'build' && BUILDING[type]?.area != null) ? 1 : 0;
  }
  togglePowerView() {
    this.powerView = !this.powerView;
    this.world.ovU.uPower.value = this.powerView || (this.tool === 'build' && BUILDING[this.type]?.area != null) ? 1 : 0;
    return this.powerView;
  }
  rotate(d = 1) {
    if (this.drag?.belt) { this.flip = !this.flip; this.updateBeltDrag(); return; }
    if (this.tool === 'build' || this.tool === 'move') { this.rot = (this.rot + d + 4) & 3; this.refreshGhost(); return true; }
    if (this.tool === 'select' && this.sel) { const ok = this.sim.rotate(this.sel, d); if (ok) this.sound.play('click'); return ok; }
    return false;
  }
  select(id) {
    if (this.sel === id) return;
    this.sel = id;
    this.ui.selected(id);
  }
  escape() {
    if (this.drag) { this.cancelDrag(); return true; }
    if (this.tool !== 'select') { this.setTool('select'); return true; }
    if (this.sel) { this.select(0); return true; }
    return false;
  }
  cancelDrag() {
    this.drag = null;
    this.beltGhost.count = 0; this.beltBase.count = 0;
    this.world.rect.visible = false;
  }

  // ---------- pointer ----------
  bind() {
    const c = this.canvas, sig = { signal: this.signal };
    c.addEventListener('contextmenu', (e) => e.preventDefault(), sig);
    c.addEventListener('pointerdown', (e) => this.down(e), sig);
    window.addEventListener('pointermove', (e) => this.move(e), sig);
    window.addEventListener('pointerup', (e) => this.up(e), sig);
    window.addEventListener('pointercancel', (e) => this.up(e, true), sig);
    c.addEventListener('wheel', (e) => { if (this.blocked()) return; e.preventDefault(); this.rcam.zoom(Math.pow(1.0015, e.deltaY * (e.deltaMode === 1 ? 30 : 1)), e.clientX, e.clientY); }, { passive: false, signal: this.signal });
    c.addEventListener('pointerleave', () => { if (!this.drag) { this.hover = null; this.refreshGhost(); } }, sig);
  }

  tileAt(cx, cy) {
    const g = this.rcam.ground(cx, cy, this._g);
    if (!g) return null;
    return { gx: g.x + H, gz: g.z + H, x: Math.floor(g.x + H), z: Math.floor(g.z + H) };
  }

  down(e) {
    if (this.blocked()) return;
    this.activate?.();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, type: e.pointerType });
    if (this.pointers.size === 2) {
      // second finger: camera gesture, whatever the first one did
      this.cancelDrag();
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    const t = this.tileAt(e.clientX, e.clientY);
    this.hover = t;
    const touch = e.pointerType === 'touch';
    if (e.button === 2) { this.drag = { kind: 'rotate', moved: 0 }; return; }
    if (e.button === 1) { this.drag = { kind: 'pan', moved: 0 }; e.preventDefault(); return; }
    if (this.tool === 'build' && BUILDING[this.type].kind === 'belt' && t) {
      this.drag = { kind: 'belt', belt: true, a: t, b: t, moved: 0 };
      this.updateBeltDrag();
      return;
    }
    if (this.tool === 'demolish' && t) { this.drag = { kind: 'rect', a: t, b: t, moved: 0 }; this.updateRect(); return; }
    this.drag = { kind: 'click', moved: 0, touch, t };
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (p) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (this.pinch.d > 10) this.rcam.zoom(this.pinch.d / Math.max(10, d), mx, my);
        let da = ang - this.pinch.a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
        this.rcam.want.yaw += da;
        this.rcam.panPixels(mx - this.pinch.mx, my - this.pinch.my);
        this.pinch = { d, a: ang, mx, my };
        return;
      }
      const D = this.drag;
      if (D) {
        D.moved += Math.abs(dx) + Math.abs(dy);
        if (D.kind === 'rotate') { this.rcam.rotatePixels(dx, dy); return; }
        if (D.kind === 'pan' || (D.kind === 'click' && D.moved > 6 && !(this.tool === 'move' && this.moveId && !D.touch))) { D.kind = 'pan'; this.rcam.panPixels(dx, dy); return; }
      }
    }
    if (e.target !== this.canvas && !this.drag) return;
    if (this.blocked() && !this.drag) return;
    const t = this.tileAt(e.clientX, e.clientY);
    this.pointer = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch' && this.tool === 'build' && !this.drag?.belt) return; // the ghost jumps on tap
    this.hover = t;
    if (this.drag?.belt && t) { this.drag.b = t; this.updateBeltDrag(); }
    else if (this.drag?.kind === 'rect' && t) { this.drag.b = t; this.updateRect(); }
    this.refreshGhost();
  }

  up(e, cancel) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pinch) { if (this.pointers.size < 2) { this.pinch = null; } this.drag = null; return; }
    const D = this.drag;
    if (!p || !D) return;
    this.drag = null;
    if (cancel) { this.cancelDrag(); return; }
    if (D.kind === 'rotate') { if (D.moved < 6) this.escape(); return; }
    if (D.kind === 'pan') return;
    if (D.kind === 'belt') { this.commitBelts(D); return; }
    if (D.kind === 'rect') { this.commitRect(D); return; }
    if (D.kind === 'click') this.click(this.tileAt(e.clientX, e.clientY), D.touch);
  }

  click(t, touch) {
    if (!t) return;
    const sim = this.sim;
    if (this.tool === 'select') {
      const en = sim.at(t.x, t.z);
      this.select(en ? en.id : 0);
      if (en) this.sound.play('click');
      return;
    }
    if (this.tool === 'build') {
      const p = this.placePos(t);
      if (touch && (!this.touchGhost || this.touchGhost.x !== p.x || this.touchGhost.z !== p.z)) {
        // on touch the first tap shows the preview, the second one builds
        this.touchGhost = p; this.hover = t; this.refreshGhost();
        this.ui.touchReady(true);
        return;
      }
      const r = sim.place(this.type, p.x, p.z, this.rot);
      if (r.ok) { this.sound.play('place'); this.ui.placed(this.type); this.touchGhost = null; this.ui.touchReady?.(false); }
      else { this.sound.play('error'); this.ui.toast(r.reason, 'bad'); }
      this.refreshGhost();
      return;
    }
    if (this.tool === 'demolish') return;
    if (this.tool === 'move') {
      if (!this.moveId) {
        const en = sim.at(t.x, t.z);
        if (!en || en.def.kind === 'hq') { if (en) this.ui.toast('Die Zentrale bleibt, wo sie ist.', 'bad'); return; }
        this.moveId = en.id; this.rot = en.r;
        this.ui.hint(`${en.def.name}: neuen Platz anklicken. R dreht, Esc bricht ab.`);
        this.refreshGhost();
        return;
      }
      const en = sim.ents.get(this.moveId);
      if (!en) { this.moveId = 0; return; }
      const p = this.placePos(t, en.def.s);
      const r = sim.move(this.moveId, p.x, p.z, this.rot);
      if (r.ok) { this.sound.play('place'); this.moveId = 0; this.ui.hint(''); }
      else { this.sound.play('error'); this.ui.toast(r.reason, 'bad'); }
      this.refreshGhost();
      return;
    }
    if (this.tool === 'land') {
      const px = Math.floor(t.x / PLOT), pz = Math.floor(t.z / PLOT);
      if (px < 0 || pz < 0 || px >= PLOTS || pz >= PLOTS) return;
      if (sim.plots[pz * PLOTS + px]) { this.ui.toast('Dieses Grundstück gehört dir schon.'); return; }
      if (!sim.plotBuyable(px, pz)) { this.ui.toast('Du kannst nur Grundstücke direkt neben deinem Land kaufen.', 'bad'); return; }
      this.ui.confirm(`Grundstück kaufen?`, `16 × 16 Felder für ${fmt(sim.plotPrice())} Cr. Danach kannst du dort bauen.`, 'Kaufen', () => {
        const r = sim.buyPlot(px, pz);
        if (r.ok) { this.sound.play('coin'); this.ui.toast('Grundstück gekauft', 'good'); }
        else { this.sound.play('error'); this.ui.toast(r.reason, 'bad'); }
      });
    }
  }

  placePos(t, s = BUILDING[this.type]?.s || 1) {
    if (s === 1) return { x: t.x, z: t.z };
    return { x: Math.round(t.gx - s / 2), z: Math.round(t.gz - s / 2) };
  }

  // L-shaped run from a to b: first along the longer axis (or the other way when flipped)
  beltPath(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    if (!dx && !dz) return [{ x: a.x, z: a.z, dir: this.rot }];
    let first = Math.abs(dx) >= Math.abs(dz) ? 'x' : 'z';
    if (this.flip) first = first === 'x' ? 'z' : 'x';
    const out = [];
    const dirX = dx > 0 ? 1 : 3, dirZ = dz > 0 ? 2 : 0;
    let x = a.x, z = a.z;
    const legs = first === 'x' ? [['x', dx, dirX], ['z', dz, dirZ]] : [['z', dz, dirZ], ['x', dx, dirX]];
    for (let li = 0; li < 2; li++) {
      const [ax, d, dir] = legs[li];
      const n = Math.abs(d), st = Math.sign(d);
      for (let i = 0; i < n; i++) {
        out.push({ x, z, dir });
        if (ax === 'x') x += st; else z += st;
      }
    }
    // the last tile keeps the direction of the last leg
    const lastDir = out.length ? out[out.length - 1].dir : this.rot;
    out.push({ x, z, dir: lastDir });
    return out.filter((p) => p.x >= 0 && p.z >= 0 && p.x < MAP && p.z < MAP).slice(0, this.beltCap);
  }

  updateBeltDrag() {
    const D = this.drag;
    if (!D?.belt) return;
    const path = this.beltPath(D.a, D.b);
    D.path = path;
    const sim = this.sim, m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    let cost = 0, bad = 0;
    path.forEach((p, i) => {
      const chk = sim.canPlace(this.type, p.x, p.z, p.dir);
      const o = sim.at(p.x, p.z);
      const ok = chk.ok;
      if (!ok) bad++; else if (!(o && o.type === this.type && o.dir === p.dir)) cost += o ? Math.max(0, BUILDING[this.type].cost - o.def.cost) : sim.costOf(this.type);
      q.setFromAxisAngle(v.set(0, 1, 0), -p.dir * Math.PI / 2);
      m.compose(v.set(p.x - H + 0.5, 0.28, p.z - H + 0.5), q, one);
      this.beltGhost.setMatrixAt(i, m);
      this.beltGhost.setColorAt(i, col.set(ok ? '#5cff9a' : '#ff5a4a'));
      m.compose(v.set(p.x - H + 0.5, 0, p.z - H + 0.5), q, one);
      this.beltBase.setMatrixAt(i, m);
    });
    this.beltGhost.count = path.length; this.beltBase.count = path.length;
    this.beltGhost.instanceMatrix.needsUpdate = true; this.beltGhost.instanceColor.needsUpdate = true; this.beltBase.instanceMatrix.needsUpdate = true;
    D.cost = cost; D.bad = bad;
    const money = sim.sandbox ? Infinity : sim.money;
    this.ui.tip(`${BUILDING[this.type].name}: ${path.length} Felder${cost ? ` · ${fmt(cost)} Cr` : ''}${bad ? ` · ${bad} blockiert` : ''}${cost > money ? ' · zu wenig Geld' : ''}<br><small>R: Ecke umdrehen · Rechtsklick: abbrechen</small>`, this.pointer);
  }

  commitBelts(D) {
    const path = D.path || this.beltPath(D.a, D.b);
    this.cancelDrag();
    this.ui.tip('');
    const r = this.sim.placeBelts(path, this.type);
    if (r.placed) { this.sound.play('place'); this.ui.placed(this.type, r.placed); }
    else if (r.reason) { this.sound.play('error'); this.ui.toast(r.reason, 'bad'); }
    if (r.placed && r.failed) this.ui.toast(`${r.failed} Felder nicht gebaut: ${r.reason}`, 'bad');
    if (path.length === 1 && r.placed) this.rot = path[0].dir;
  }

  updateRect() {
    const D = this.drag, R = this.world.rect;
    const x0 = Math.min(D.a.x, D.b.x), x1 = Math.max(D.a.x, D.b.x), z0 = Math.min(D.a.z, D.b.z), z1 = Math.max(D.a.z, D.b.z);
    R.visible = true;
    R.position.set((x0 + x1 + 1) / 2 - H, 0.06, (z0 + z1 + 1) / 2 - H);
    R.scale.set(x1 - x0 + 1, 1, z1 - z0 + 1);
    const ids = this.rectEnts(x0, z0, x1, z1);
    let refund = 0;
    for (const id of ids) refund += this.sim.sandbox ? 0 : Math.round(this.sim.ents.get(id).def.cost * REFUND);
    this.ui.tip(ids.size ? `Abreissen: ${ids.size} ${ids.size === 1 ? 'Objekt' : 'Objekte'}${refund ? ` · +${fmt(refund)} Cr zurück` : ''}` : 'Abreissen: Objekt anklicken oder Rechteck ziehen', this.pointer);
  }
  rectEnts(x0, z0, x1, z1) {
    const ids = new Set(), sim = this.sim;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const e = sim.at(x, z); if (e && e.def.kind !== 'hq') ids.add(e.id); }
    return ids;
  }
  commitRect(D) {
    const x0 = Math.min(D.a.x, D.b.x), x1 = Math.max(D.a.x, D.b.x), z0 = Math.min(D.a.z, D.b.z), z1 = Math.max(D.a.z, D.b.z);
    this.world.rect.visible = false;
    this.ui.tip('');
    const ids = this.rectEnts(x0, z0, x1, z1);
    if (!ids.size) { const e = this.sim.at(D.a.x, D.a.z); if (e?.def.kind === 'hq') this.ui.toast('Die Zentrale kann nicht abgerissen werden.', 'bad'); return; }
    const go = () => {
      let refund = 0;
      for (const id of ids) { const r = this.sim.remove(id); if (r.ok) refund += r.refund; }
      this.sound.play('remove');
      this.ui.toast(`${ids.size} ${ids.size === 1 ? 'Objekt' : 'Objekte'} abgerissen${refund ? `, ${fmt(refund)} Cr zurück` : ''}. Inhalte liegen jetzt in der Zentrale.`);
    };
    if (ids.size > 25) this.ui.confirm(`${ids.size} Objekte abreissen?`, `Du bekommst ${Math.round(REFUND * 100)} % der Baukosten zurück.`, 'Abreissen', go);
    else go();
  }

  // ---------- preview ----------
  ghost(type) {
    let g = this.ghosts.get(type);
    if (g) return g;
    g = new THREE.Group();
    const model = buildingModel(type);
    for (const p of model.parts) for (const k of MAT_KINDS) if (p.geos[k]) { const m = new THREE.Mesh(p.geos[k], this.okMat); m.renderOrder = 4; g.add(m); }
    g.visible = false;
    this.ghostRoot.add(g);
    this.ghosts.set(type, g);
    return g;
  }

  refreshGhost() {
    this.extraPorts = [];
    this.hoverId = 0;
    this.ghostKey = '';
    this.refreshInner();
    this.applyPorts();
  }

  // arrows on the ground: green where goods go in, yellow where they come out
  applyPorts(force) {
    const sim = this.sim;
    const belt = this.tool === 'build' && BUILDING[this.type]?.kind === 'belt';
    const all = this.portsAll || belt;
    const key = [all, sim.version, this.sel, this.hoverId, this.ghostKey, this.moveId].join('|');
    if (!force && key === this.portKey) return;
    this.portKey = key;
    const list = [];
    const add = (def, x, z, r, skip) => {
      const P = portsOf(def, x, z, r);
      for (const p of P.out) list.push({ ...p, out: true });
      for (const p of P.inp) list.push(p);
    };
    if (all) { for (const e of sim.ents.values()) if (e.def.kind !== 'belt' && e.id !== this.moveId) add(e.def, e.x, e.z, e.r); }
    else for (const id of new Set([this.sel, this.hoverId])) { const e = id && sim.ents.get(id); if (e && e.id !== this.moveId) add(e.def, e.x, e.z, e.r); }
    for (const p of this.extraPorts) list.push(p);
    this.world.setPorts(list);
  }
  togglePorts() { this.portsAll = !this.portsAll; this.applyPorts(true); return this.portsAll; }
  confirmTouch() {
    if (this.tool !== 'build' || !this.touchGhost) return false;
    const r = this.sim.place(this.type, this.touchGhost.x, this.touchGhost.z, this.rot);
    if (r.ok) { this.sound.play('place'); this.ui.placed(this.type); this.touchGhost = null; this.ui.touchReady(false); }
    else { this.sound.play('error'); this.ui.toast(r.reason, 'bad'); }
    this.refreshGhost();
    return r.ok;
  }

  refreshInner() {
    for (const g of this.ghosts.values()) g.visible = false;
    this.foot.visible = false; this.outArrow.visible = false;
    this.world.areaLine.visible = false;
    const sim = this.sim, W = this.world;
    W.hoverQuad.visible = false;
    W.ovU.uHover.value.set(-9, -9);
    const t = this.touchGhost ? { ...this.hover, gx: this.touchGhost.x + (BUILDING[this.type]?.s || 1) / 2, gz: this.touchGhost.z + (BUILDING[this.type]?.s || 1) / 2, x: this.touchGhost.x, z: this.touchGhost.z } : this.hover;
    if (this.drag?.belt) return;
    if (!t) { if (!this.drag) this.ui.tip(''); this.showSelection(); return; }
    if (this.tool === 'build' || (this.tool === 'move' && this.moveId)) {
      const en = this.tool === 'move' ? sim.ents.get(this.moveId) : null;
      const type = en ? en.type : this.type;
      const def = BUILDING[type];
      if (def.kind === 'belt') {
        // single belt preview: one arrow
        const chk = sim.canPlace(type, t.x, t.z, this.rot);
        this.footAt(t.x, t.z, 1, chk.ok);
        this.arrowAt(t.x, t.z, this.rot, chk.ok ? '#5cff9a' : '#ff5a4a');
        this.ui.tip(chk.ok ? `${def.name} · ${fmt(sim.costOf(type))} Cr<br><small>Klicken und ziehen legt eine Strecke · R dreht</small>` : chk.reason, this.pointer);
        return;
      }
      const p = this.placePos(t, def.s);
      const chk = sim.canPlace(type, p.x, p.z, this.rot, en ? en.id : 0);
      const g = this.ghost(type);
      g.visible = true;
      g.position.set(p.x + def.s / 2 - H, 0.01, p.z + def.s / 2 - H);
      g.rotation.y = -this.rot * Math.PI / 2;
      for (const m of g.children) m.material = chk.ok ? this.okMat : this.badMat;
      this.footAt(p.x, p.z, def.s, chk.ok);
      const P = portsOf(def, p.x, p.z, this.rot);
      for (const q of P.out) this.extraPorts.push({ ...q, out: true });
      for (const q of P.inp) this.extraPorts.push(q);
      this.ghostKey = `${type}:${p.x}:${p.z}:${this.rot}`;
      if (def.area != null) {
        const a = def.area;
        W.areaLine.visible = true;
        W.areaLine.position.set(p.x + def.s / 2 - H, 0.06, p.z + def.s / 2 - H);
        W.areaLine.scale.set(def.s + 2 * a, 1, def.s + 2 * a);
      }
      let info = `<b>${def.name}</b>${en ? '' : ` · ${fmt(chk.cost ?? sim.costOf(type))} Cr`}`;
      if (chk.cover && chk.ok) info += `<br>Ertrag ${Math.round(chk.cover.f * 100)} %${def.id === 'holzfaeller' ? ` (${chk.cover.n} Bäume)` : ''}`;
      if (def.kw > 0) info += `<br><small>${def.kw} kW Strom</small>`;
      if (def.kw < 0) info += `<br><small>liefert bis ${-def.kw} kW</small>`;
      if (!chk.ok) info += `<br><span class="bad">${chk.reason}</span>`;
      if (P.out.length || P.inp.length) info += `<br><small>${P.inp.length ? '<span class="good">Grün</span> = Eingang' : ''}${P.inp.length && P.out.length ? ' · ' : ''}${P.out.length ? '<span class="warn">Gelb</span> = Ausgang' : ''}</small>`;
      info += `<br><small>${en ? 'Klicken: hier abstellen' : 'Klicken: bauen'} · R: drehen · Rechtsklick: fertig</small>`;
      this.ui.tip(info, this.pointer);
      return;
    }
    if (this.tool === 'demolish') {
      const en = sim.at(t.x, t.z);
      if (en) { this.hoverEnt(en, '#ff5a4a'); this.ui.tip(en.def.kind === 'hq' ? 'Die Zentrale kann nicht abgerissen werden.' : `${en.def.name} abreissen${sim.sandbox ? '' : ` · +${fmt(Math.round(en.def.cost * REFUND))} Cr`}`, this.pointer); }
      else this.ui.tip('Abreissen: Objekt anklicken oder Rechteck ziehen', this.pointer);
      return;
    }
    if (this.tool === 'land') {
      const px = Math.floor(t.x / PLOT), pz = Math.floor(t.z / PLOT);
      W.ovU.uHover.value.set(px, pz);
      if (px < 0 || pz < 0 || px >= PLOTS || pz >= PLOTS) { this.ui.tip(''); return; }
      const own = sim.plots[pz * PLOTS + px];
      this.ui.tip(own ? 'Dein Grundstück' : sim.plotBuyable(px, pz) ? `Grundstück kaufen: ${fmt(sim.plotPrice())} Cr` : 'Nur Grundstücke neben deinem Land sind kaufbar', this.pointer);
      return;
    }
    if (this.tool === 'move') {
      const en = sim.at(t.x, t.z);
      if (en) this.hoverEnt(en, '#5ad8ff');
      this.ui.tip(en ? `${en.def.name} verschieben` : 'Verschieben: Gebäude anklicken', this.pointer);
      return;
    }
    // select
    const en = sim.at(t.x, t.z);
    if (en && en.id !== this.sel) { this.hoverEnt(en, '#ffd23a'); if (en.def.kind !== 'belt') this.hoverId = en.id; }
    const warn = en?.def.kind === 'belt' && (en.bad === 'output' ? 'führt in einen Ausgang' : en.bad === 'noinput' ? 'führt in etwas ohne Eingang' : en.why === 'wrong' ? 'bringt eine Ware, die nicht passt' : '');
    this.ui.tip(en && !this.drag ? `<b>${en.def.name}</b>${warn ? ` · <span class="bad">${warn}</span>` : ''}${en.def.kind !== 'belt' && en.def.kind !== 'pole' ? '<br><small><span class="good">Grün</span> = Eingang · <span class="warn">Gelb</span> = Ausgang · Klicken für Details</small>' : ''}` : '', this.pointer);
    this.showSelection();
  }

  showSelection() {
    const W = this.world, en = this.sel ? this.sim.ents.get(this.sel) : null;
    if (!en) { W.selBox.visible = false; if (this.sel) this.select(0); return; }
    const b = W.batches.get(en.type);
    const h = en.def.kind === 'belt' ? 0.35 : (b?.height || 1) + 0.1;
    W.selBox.visible = true;
    W.selBox.position.set(en.x + en.s / 2 - H, 0, en.z + en.s / 2 - H);
    W.selBox.scale.set(en.s + 0.06, h, en.s + 0.06);
    if (en.def.area != null) {
      W.areaLine.visible = true;
      W.areaLine.position.set(en.x + en.s / 2 - H, 0.06, en.z + en.s / 2 - H);
      W.areaLine.scale.set(en.s + 2 * en.def.area, 1, en.s + 2 * en.def.area);
    }
  }
  hoverEnt(en, color) {
    const q = this.world.hoverQuad;
    q.visible = true;
    q.material.color.set(color);
    q.position.set(en.x + en.s / 2 - H, 0.045, en.z + en.s / 2 - H);
    q.scale.set(en.s, 1, en.s);
  }
  footAt(x, z, s, ok) {
    this.foot.visible = true;
    this.foot.material.color.set(ok ? '#2bd16b' : '#ff3b2f');
    this.foot.position.set(x + s / 2 - H, 0.05, z + s / 2 - H);
    this.foot.scale.set(s, 1, s);
  }
  arrowAt(x, z, dir, color) {
    this.outArrow.visible = true;
    this.outArrow.material.color.set(color);
    this.outArrow.position.set(x - H + 0.5, 0.3, z - H + 0.5);
    this.outArrow.rotation.set(0, -dir * Math.PI / 2, 0);
  }

  update() {
    // keep the selection box on a building that moves or turns
    if (this.tool === 'select' && !this.drag) this.showSelection();
    this.applyPorts();
  }

  dispose() {
    for (const g of this.ghosts.values()) this.ghostRoot.remove(g);
    this.okMat.dispose(); this.badMat.dispose();
    this.arrowGeo.dispose();
    this.beltGhost.dispose(); this.beltBase.dispose();
  }
}
