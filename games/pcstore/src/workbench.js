'use strict';
// =====================================================================
//  Werkbank-Modus: PC drehen, Ausbauen / Einbauen / Kabel mit Markierungen,
//  Spezialwerkzeuge, Diagnose
// =====================================================================
const TOOLS = [
  { id: 'remove',   key: '1', name: 'Ausbauen',           icon: '🔧', desc: 'Teil anklicken – was vorher gelöst werden muss, wird markiert', mode: true },
  { id: 'install',  key: '2', name: 'Einbauen',           icon: '📦', desc: 'Teil auswählen, einsetzen, markierte Schrauben festdrehen', mode: true },
  { id: 'cable',    key: '3', name: 'Kabel',              icon: '🔌', desc: 'Alle Anschlüsse markiert – abziehen oder anstecken', mode: true },
  { id: 'paste',    key: '4', name: 'Wärmeleitpaste',     icon: '🧴', desc: 'Auf die CPU auftragen', supply: 'paste' },
  { id: 'iso',      key: '5', name: 'Isopropanol & Tuch', icon: '🧻', desc: 'Alte Paste entfernen', supply: 'iso' },
  { id: 'air',      key: '6', name: 'Druckluft',          icon: '💨', desc: 'Staub wegblasen', supply: 'air' },
  { id: 'psutest',  key: '7', name: 'Netzteil-Tester',    icon: '🔋', desc: 'Netzteil prüfen', tool: 'psutest' },
  { id: 'postcard', key: '8', name: 'POST-Karte',         icon: '📟', desc: 'Startcodes anzeigen', tool: 'postcard' },
  { id: 'paint',    key: '9', name: 'Lackierpistole',     icon: '🎨', desc: 'Gehäuse lackieren', supply: 'paint', ch: 4 },
  { id: 'sticker',  key: '0', name: 'Sticker',            icon: '🏷', desc: 'Sticker aufkleben', supply: 'stickers', ch: 4 },
];
const WB_MODES = ['remove', 'install', 'cable'];
// Farben der Markierungen: lösen/Schritt = orange, festdrehen/frei/einsetzen = grün, verbunden = blau, ausgewählt = gelb
const MARK_COL = { out: '#f2a33a', step: '#f2a33a', in: '#46c98b', free: '#46c98b', slot: '#46c98b', ready: '#46c98b', plug: '#3fb8ff', sel: '#ffe14f', bad: '#ef5b5b' };

const Workbench = {
  active: false, carry: null, pc: null, view: null,
  tool: 'remove', held: null, target: null, selCable: null, marks: [],
  yaw: 0, pitch: 0.32, dist: 0.95, turn: 0, pan: null,
  mouse: { x: 0, y: 0, nx: 0, ny: 0, down: false, rdown: false, lastX: 0, lastY: 0, moved: 0 },
  hover: null, hlObjs: [], hlCache: new Map(),
  raycaster: null, busy: false, invFilter: 'all', tab: 'job',

  init() {
    this.raycaster = new THREE.Raycaster();
    const cv = Main.canvas;
    cv.addEventListener('mousemove', e => this.onMove(e));
    cv.addEventListener('mousedown', e => this.onDown(e));
    window.addEventListener('mouseup', e => this.onUp(e));
    cv.addEventListener('wheel', e => { if (!this.active) return; e.preventDefault(); this.dist = U.clamp(this.dist * (e.deltaY > 0 ? 1.1 : 0.9), 0.32, 1.6); }, { passive: false });
    cv.addEventListener('dblclick', e => { if (!this.active || !this.hoverPoint) return; this.focusOn(this.hoverPoint); });
    window.addEventListener('keydown', e => this.onKey(e));
  },
  isMode() { return WB_MODES.includes(this.tool); },

  enter(c) {
    const pc = Game.s.pcs[c.data.pcUid];
    if (!pc) { UI.toast('Dieser PC ist unbekannt.', 'warn'); return; }
    this.active = true; this.carry = c; this.pc = pc; this.view = c.view;
    this.held = null; this.tool = 'remove'; this.target = null; this.selCable = null; this.turn = 0; this.pan = new THREE.Vector3();
    if (this.tab === 'cable') this.tab = 'job';
    Player.setActive(false); Player.unlock();
    Main.setMode('bench');
    this.updateTarget();
    this.yaw = 0; this.pitch = 0.32; this.dist = 0.95;
    const from = { p: Main.camera.position.clone(), q: Main.camera.quaternion.clone() };
    const to = this.camPose();
    this.busy = true;
    Tween.run(0.6, k => {
      Main.camera.position.lerpVectors(from.p, to.p, k);
      Main.camera.quaternion.slerpQuaternions(from.q, to.q, k);
    }, () => { this.busy = false; });
    UI.buildBench();
    this.refresh();
    this.rebuildMarks();
    Bus.emit('bench:enter', pc);
  },
  exit() {
    if (!this.active) return;
    this.setHighlight(null); this.view.hideGhost(); this.clearMarks(); if (typeof Modding !== 'undefined') Modding.hideGhost();
    this.view.group.rotation.y = this.carry.spot ? this.carry.spot.rotY : this.view.group.rotation.y;
    this.active = false; this.held = null; this.target = null; this.selCable = null;
    UI.closeBench();
    const from = { p: Main.camera.position.clone(), q: Main.camera.quaternion.clone() };
    Player.applyCamera();
    const to = { p: Main.camera.position.clone(), q: Main.camera.quaternion.clone() };
    Main.camera.position.copy(from.p); Main.camera.quaternion.copy(from.q);
    Main.setMode('anim');
    Tween.run(0.45, k => { Main.camera.position.lerpVectors(from.p, to.p, k); Main.camera.quaternion.slerpQuaternions(from.q, to.q, k); }, () => {
      Main.setMode('fp'); Player.setActive(true); Player.lock();
    });
    Bus.emit('bench:exit', this.pc);
    Game.autosave();
  },
  updateTarget() {
    const g = this.view.group;
    g.updateMatrixWorld(true);
    this.base = g.localToWorld(new THREE.Vector3(0, 0.25, 0));
  },
  camPose() {
    const t = this.base.clone().add(this.pan);
    const cp = Math.cos(this.pitch);
    const p = new THREE.Vector3(t.x + Math.sin(this.yaw) * cp * this.dist, t.y + Math.sin(this.pitch) * this.dist, t.z + Math.cos(this.yaw) * cp * this.dist);
    const m = new THREE.Matrix4().lookAt(p, t, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    return { p, q };
  },
  focusOn(pt) {
    const rel = pt.clone().sub(this.base);
    rel.clampLength(0, 0.3);
    const from = this.pan.clone();
    Tween.run(0.3, k => { this.pan.lerpVectors(from, rel, k); });
    this.dist = Math.max(0.36, this.dist * 0.7);
  },
  update(dt) {
    if (!this.active) return;
    if (!this.busy) {
      if (Keys.isDown('KeyA')) this.turn += dt * 1.8;
      if (Keys.isDown('KeyD')) this.turn -= dt * 1.8;
      if (Keys.isDown('KeyW')) this.pitch = U.clamp(this.pitch + dt * 1.2, -0.35, 1.35);
      if (Keys.isDown('KeyS')) this.pitch = U.clamp(this.pitch - dt * 1.2, -0.35, 1.35);
      const spotRot = this.carry.spot ? this.carry.spot.rotY : 0;
      const g = this.view.group;
      g.rotation.y += (spotRot + this.turn - g.rotation.y) * Math.min(1, dt * 10);
      const pose = this.camPose();
      Main.camera.position.copy(pose.p); Main.camera.quaternion.copy(pose.q);
      this.updateHover();
    }
    // Markierungen pulsieren
    const k = 1 + 0.16 * Math.sin(performance.now() / 170);
    for (const s of this.marks) { const b = s.userData.base * (s.userData.pulse ? k : 1); s.scale.set(b, b, 1); }
    UI.benchTick && UI.benchTick();
  },
  setTurn(a) { this.turn = a; },

  // ------------------------------------------------------------ Eingabe
  onMove(e) {
    if (!this.active) return;
    const r = Main.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    this.mouse.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.mouse.ny = -((e.clientY - r.top) / r.height) * 2 + 1;
    if (this.mouse.rdown) {
      const dx = e.clientX - this.mouse.lastX, dy = e.clientY - this.mouse.lastY;
      this.mouse.moved += Math.abs(dx) + Math.abs(dy);
      if (e.shiftKey) {
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(Main.camera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(Main.camera.quaternion);
        this.pan.addScaledVector(right, -dx * 0.0012 * this.dist).addScaledVector(up, dy * 0.0012 * this.dist);
        this.pan.clampLength(0, 0.32);
      } else {
        this.turn += dx * 0.008;
        this.pitch = U.clamp(this.pitch + dy * 0.005, -0.35, 1.35);
      }
    }
    this.mouse.lastX = e.clientX; this.mouse.lastY = e.clientY;
    UI.moveHeld && UI.moveHeld(e.clientX, e.clientY);
  },
  onDown(e) {
    if (!this.active || this.busy) return;
    this.mouse.lastX = e.clientX; this.mouse.lastY = e.clientY;
    if (e.button === 2) { this.mouse.rdown = true; this.mouse.moved = 0; return; }
    if (e.button === 1) { e.preventDefault(); return; }
    if (e.button === 0) { this.onMove(e); this.updateHover(true); this.click(); }
  },
  onUp(e) {
    if (!this.active) return;
    if (e.button === 2) {
      this.mouse.rdown = false;
      if (this.mouse.moved < 4) { if (this.held) this.dropHeld(); else if (this.selCable) { this.selCable = null; this.rebuildMarks(); this._lastKey = null; } }
    }
  },
  onKey(e) {
    if (!this.active || UI.modalOpen() || Main.mode !== 'bench') return;
    if (e.code === 'Escape') {
      if (this.held) this.dropHeld();
      else if (this.selCable) { this.selCable = null; this.rebuildMarks(); this._lastKey = null; }
      else if (UI.benchPickOpen && UI.benchPickOpen()) UI.benchPick(false);
      else this.exit();
      e.preventDefault(); return;
    }
    const t = TOOLS.find(t => 'Digit' + t.key === e.code);
    if (t) { this.selectTool(t.id); return; }
    if (this.tool === 'sticker' && !this.held) {
      if (e.code === 'BracketLeft' || e.code === 'Minus') { Modding.sel.size = Math.max(0.03, Math.round((Modding.sel.size - 0.01) * 100) / 100); UI.benchPalette(); this.updateHover(true); return; }
      if (e.code === 'BracketRight' || e.code === 'Equal') { Modding.sel.size = Math.min(0.16, Math.round((Modding.sel.size + 0.01) * 100) / 100); UI.benchPalette(); this.updateHover(true); return; }
      if (e.code === 'KeyR') { Modding.sel.rot += Math.PI / 8; this.updateHover(true); return; }
    }
    if (e.code === 'KeyR' && this.held) { this.held.rot = ((this.held.rot || 0) + 1) % 4; UI.toast('Gedreht – ' + (this.held.rot === 0 ? 'Markierung zeigt jetzt zur Ecke unten links ✔' : 'Markierung zeigt in eine andere Ecke'), 'info'); this._lastKey = null; this.updateHover(true); }
    if (e.code === 'KeyQ') this.turn += Math.PI / 2;
    if (e.code === 'KeyE') this.turn -= Math.PI / 2;
    if (e.code === 'KeyP') this.pressPower();
    if (e.code === 'KeyM') this.openScreen();
  },
  selectTool(id) {
    const t = TOOLS.find(x => x.id === id); if (!t) return;
    if (t.ch && !Modding.unlocked()) { UI.toast(t.name + ' schaltest du in Kapitel 4 frei.', 'info'); return; }
    if (t.tool && !Game.s.tools[t.tool]) { UI.toast(t.name + ' besitzt du noch nicht – gibt es bei Teile-Express.', 'warn'); return; }
    if (t.supply && !(Game.s.supplies[t.supply] > 0)) { UI.toast(t.name + ' ist leer – Nachschub bei Teile-Express bestellen.', 'warn'); }
    if (id === 'postcard') { this.togglePostcard(); return; }
    const was = this.tool;
    if (this.held && id !== 'install') this.dropHeld();
    this.tool = id; this.target = null; this.selCable = null;
    if (id !== 'sticker') Modding.hideGhost();
    if (id === 'cable') this.tab = 'cable'; else if (this.tab === 'cable') this.tab = 'job';
    UI.benchRefresh(); UI.benchPalette(); this._lastKey = null;
    if (id === 'install') UI.benchPick(was === 'install' ? !UI.benchPickOpen() : true); else UI.benchPick(false);
    this.rebuildMarks();
    this.updateHover(true);
    Sfx.play('ui');
  },
  hold(uid) {
    const p = PCSim.P(uid); if (!p) return;
    this.held = { uid, rot: CATALOG[p.def].cat === 'cpu' ? U.randi(1, 3) : 0 };
    this.tool = 'install';
    UI.benchTools(); UI.showHeld(Cat.fullName(CATALOG[p.def]) + (CATALOG[p.def].cat === 'cpu' ? '  ·  R = drehen' : ''));
    Sfx.play('pickup');
  },
  dropHeld() {
    this.held = null; this.view.hideGhost(); UI.showHeld(null); UI.benchInv();
    this.rebuildMarks(); this._lastKey = null;
  },

  // ------------------------------------------------------------ Markierungen
  markTex(kind) {
    return Tex.get('mark:' + kind, 64, 64, (g, w) => {
      const c = MARK_COL[kind] || '#ffffff';
      g.clearRect(0, 0, w, w);
      g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fillStyle = 'rgba(10,14,20,0.6)'; g.fill();
      g.lineWidth = 6; g.strokeStyle = c; g.stroke();
      g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      if (kind === 'out') line(20, 32, 44, 32);
      else if (kind === 'in' || kind === 'free') { line(20, 32, 44, 32); line(32, 20, 32, 44); }
      else if (kind === 'plug' || kind === 'sel') { g.beginPath(); g.arc(32, 32, 10, 0, Math.PI * 2); g.fill(); }
      else if (kind === 'slot') { g.beginPath(); g.moveTo(19, 24); g.lineTo(45, 24); g.lineTo(32, 43); g.closePath(); g.fill(); }
      else if (kind === 'ready') { line(20, 33, 29, 42); line(29, 42, 45, 23); }
      else if (kind === 'bad') { line(23, 23, 41, 41); line(41, 23, 23, 41); }
      else { line(32, 18, 32, 34); g.beginPath(); g.arc(32, 44, 4, 0, Math.PI * 2); g.fill(); }
    }, { clamp: true });
  },
  addMark(pos, kind, hit, ref) {
    if (!pos) return null;
    const mat = new THREE.SpriteMaterial({ map: this.markTex(kind), depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false });
    const s = new THREE.Sprite(mat);
    const base = kind === 'sel' ? 0.062 : 0.05;
    s.scale.set(base, base, 1); s.renderOrder = 1000; s.position.copy(pos);
    s.userData.hit = Object.assign({ t: 'mark', kind }, hit);
    s.userData.ref = ref || null; s.userData.base = base; s.userData.pulse = kind !== 'plug';
    this.view.group.add(s);
    this.marks.push(s);
    return s;
  },
  clearMarks() {
    for (const s of this.marks) { if (s.parent) s.parent.remove(s); s.material.dispose(); }
    this.marks = [];
  },
  posOf(o) { return this.view.group.worldToLocal(o.getWorldPosition(new THREE.Vector3())); },
  centerOf(o) { return this.view.group.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())); },
  panelPoint() { return new THREE.Vector3(-CASE_DIM.W / 2 - 0.015, CASE_DIM.H * 0.55, 0); },
  slotObj(slot) {
    const v = this.view;
    if (v.slotHits[slot]) return v.slotHits[slot];
    let f = null;
    if (v.mbObj) v.mbObj.traverse(o => { if (!f && o.userData.hit && o.userData.hit.t === 'slot' && o.userData.hit.slot === slot) f = o; });
    if (!f) { const a = v.slotParent(slot); if (a) f = a; }
    return f;
  },
  slotPoint(slot) { const o = this.slotObj(slot); return o ? (o.isMesh ? this.centerOf(o) : this.posOf(o)) : null; },
  screwObj(set, i) { return (this.view.screwObjs || []).find(x => x.userData.screwInfo.set === set && x.userData.screwInfo.i === i) || null; },
  cableObj(key) { return (this.view.cableObjs || []).find(c => c.userData.hit && c.userData.hit.key === key) || null; },
  rebuildMarks() {
    this.clearMarks();
    if (!this.active || !this.view) return;
    const pc = this.pc;
    this.view.group.updateMatrixWorld(true);
    if (this.tool === 'remove') {
      if (this.target && !(this.target === 'panel' ? pc.panelOn : PCSim.get(pc, this.target))) this.target = null;
      if (this.target) {
        const steps = this.removeSteps(this.target);
        for (const s of steps) this.markStep(s);
        if (!steps.length) { if (this.target === 'panel') this.addMark(this.panelPoint(), 'ready', { act: 'panel' }, this.view.panel); else this.markPart(this.target, 'ready'); }
      } else if (pc.panelOn && !pc.rt.on) {
        const st = this.removeSteps('panel');
        if (st.length) for (const s of st) this.markStep(s); else this.addMark(this.panelPoint(), 'step', { act: 'panel' }, this.view.panel);
      }
    } else if (this.tool === 'install') {
      if (this.held) {
        const p = PCSim.P(this.held.uid);
        for (const c of this.slotCands(p)) {
          this.addMark(this.slotPoint(c.slot), c.block ? 'bad' : 'slot', { act: 'slot', slot: c.slot, block: c.block || null }, this.slotObj(c.slot));
          if (c.block) for (const s of this.installSteps(c.slot, p)) this.markStep(s);
        }
      } else {
        this.markLoose();
        if (!pc.panelOn) this.addMark(this.panelPoint(), 'in', { act: 'panel' }, null);
      }
    } else if (this.tool === 'cable') this.markCables();
  },
  markStep(s) {
    const v = this.view;
    switch (s.k) {
      case 'screw': { const o = this.screwObj(s.set, s.i); if (o) this.addMark(this.posOf(o), 'out', { act: 'screw', set: s.set, i: s.i, inn: true }, o); break; }
      case 'cable': { const e = v.cableEnds(s.key); for (const side of ['a', 'b']) if (e[side]) this.addMark(e[side], 'plug', { act: 'unplug', key: s.key }, this.cableObj(s.key)); break; }
      case 'latch': { const o = v.mbObj && v.mbObj.getObjectByName(s.which === 'pcie' ? 'latch_pcie' : 'latch_ram' + s.i); if (o) this.addMark(this.posOf(o), 'step', { act: 'latch', which: s.which, i: s.i }, o); break; }
      case 'lever': { const o = v.mbObj && v.mbObj.getObjectByName('lever'); if (o) this.addMark(this.posOf(o), 'step', { act: 'lever' }, o); break; }
      case 'cord': { const o = v.parts.psu && v.roleObj(v.parts.psu.obj, 'iec'); if (o) this.addMark(this.posOf(o), 'step', { act: 'cord' }, o); break; }
      case 'panel': this.addMark(this.panelPoint(), 'step', { act: 'panel' }, v.panel); break;
      case 'part': this.markPart(s.slot, 'step'); break;
    }
  },
  markPart(slot, kind) { const e = this.view.parts[slot]; if (!e) return; this.addMark(this.centerOf(e.obj), kind, { act: 'part', slot, ready: kind === 'ready' }, e.obj); },
  // Einbauen: lose Schrauben und offene Klammern zum Festmachen
  markLoose() {
    const pc = this.pc, v = this.view, st = PCSim.ramState(pc);
    for (const o of v.screwObjs || []) {
      const si = o.userData.screwInfo; if (si.inn) continue;
      if (pc.panelOn && !['panel', 'psu', 'gpu'].includes(si.set)) continue;
      this.addMark(this.posOf(o), 'in', { act: 'screw', set: si.set, i: si.i, inn: false }, o);
    }
    if (pc.panelOn || !st || !v.mbObj) return;
    for (let i = 0; i < 4; i++) if (PCSim.get(pc, 'ram' + i) && !(st.ramLatch[i] && st.ramSeated[i])) { const o = v.mbObj.getObjectByName('latch_ram' + i); if (o) this.addMark(this.posOf(o), 'in', { act: 'latch', which: 'ram', i }, o); }
    if (PCSim.get(pc, 'gpu') && !st.pcieLatch) { const o = v.mbObj.getObjectByName('latch_pcie'); if (o) this.addMark(this.posOf(o), 'in', { act: 'latch', which: 'pcie' }, o); }
    if (PCSim.get(pc, 'cpu') && !PCSim.get(pc, 'cooler') && st.lever === 'open') { const o = v.mbObj.getObjectByName('lever'); if (o) this.addMark(this.posOf(o), 'in', { act: 'lever' }, o); }
  },
  markCables() {
    const pc = this.pc, v = this.view;
    for (const key of CABLE_KEYS) {
      if (!PCSim.endpointsPresent(pc, key)) continue;
      if (key === 'gpuPwr' && !PCSim.gpuNeedsPower(pc)) continue;
      const e = v.cableEnds(key), on = PCSim.cable(pc, key), sel = this.selCable === key;
      for (const side of sel ? ['a', 'b'] : ['b']) {
        const p = e[side] || e[side === 'a' ? 'b' : 'a']; if (!p) continue;
        this.addMark(p, sel ? 'sel' : on ? 'plug' : 'free', { act: 'cable', key, side }, this.cableObj(key));
      }
    }
    if (v.parts.psu) { const o = v.roleObj(v.parts.psu.obj, 'iec'); if (o) this.addMark(this.posOf(o), pc.powerCord ? 'plug' : 'free', { act: 'cord' }, o); }
  },

  // ------------------------------------------------------------ Was muss vorher passieren?
  removeSteps(slot) {
    const pc = this.pc, S = [], st = PCSim.ramState(pc);
    const screws = set => { const a = PCSim.screwArr(pc, set); if (a) a.forEach((v, i) => { if (v) S.push({ k: 'screw', set, i, text: (SCREW_LABEL[set] || 'Schraube') + ' lösen' }); }); };
    const cable = key => { if (PCSim.cable(pc, key)) S.push({ k: 'cable', key, text: CABLES[key].label + ' abziehen' }); };
    if (pc.rt.on) return [{ k: 'off', text: 'PC ausschalten (P)' }];
    if (slot === 'panel') { screws('panel'); return S; }
    if (pc.panelOn) { screws('panel'); S.push({ k: 'panel', text: 'Seitenteil abnehmen' }); return S; }
    switch (slot) {
      case 'psu': if (pc.powerCord) S.push({ k: 'cord', text: 'Netzkabel abziehen' }); for (const k of PCSim.partCables(pc, 'psu')) cable(k); screws('psu'); break;
      case 'gpu': cable('gpuPwr'); screws('gpu'); if (st && st.pcieLatch) S.push({ k: 'latch', which: 'pcie', text: 'PCIe-Verriegelung öffnen' }); break;
      case 'cooler': cable('cpuFan'); screws('cooler'); break;
      case 'cpu':
        if (PCSim.get(pc, 'cooler')) S.push({ k: 'part', slot: 'cooler', text: 'CPU-Kühler ausbauen' });
        else if (st && st.lever !== 'open') S.push({ k: 'lever', text: 'Sockelhebel öffnen' });
        break;
      case 'ram0': case 'ram1': case 'ram2': case 'ram3': { const i = SLOTS[slot].idx; if (st && st.ramLatch[i] && st.ramSeated[i]) S.push({ k: 'latch', which: 'ram', i, text: 'Halteklammer öffnen' }); break; }
      case 'm2_0': case 'm2_1': if (slot === 'm2_1' && PCSim.get(pc, 'gpu')) S.push({ k: 'part', slot: 'gpu', text: 'Grafikkarte ausbauen' }); screws(slot); break;
      case 'cmos': if (PCSim.get(pc, 'gpu')) S.push({ k: 'part', slot: 'gpu', text: 'Grafikkarte ausbauen' }); break;
      case 'drive0': case 'drive1': for (const k of PCSim.partCables(pc, slot)) cable(k); screws(slot); break;
      case 'led': cable('argb'); break;
      case 'fan_f0': case 'fan_f1': case 'fan_r': cable(slot); screws(slot); break;
      case 'mb':
        if (PCSim.get(pc, 'gpu')) S.push({ k: 'part', slot: 'gpu', text: 'Grafikkarte ausbauen' });
        for (const k of ['atx24', 'eps8', 'fan_f0', 'fan_f1', 'fan_r', 'sataD0', 'sataD1', 'fpanel', 'argb']) cable(k);
        screws('mb');
        break;
    }
    return S;
  },
  stepsText(steps) {
    const n = {}, order = [];
    for (const s of steps) { if (!n[s.text]) { n[s.text] = 0; order.push(s.text); } n[s.text]++; }
    return order.map(t => (n[t] > 1 ? n[t] + '× ' : '') + t).join(' · ');
  },
  slotCands(p) {
    const pc = this.pc, d = CATALOG[p.def], out = [];
    for (const k of SLOT_KEYS) {
      const s = SLOTS[k]; if (s.cat !== d.cat) continue;
      if (s.types && !s.types.includes(d.type)) continue;
      if (s.host === 'mb' && !PCSim.mbPart(pc)) continue;
      if (!PCSim.slotExists(pc, k) || PCSim.get(pc, k)) continue;
      out.push({ slot: k, block: PCSim.installBlocker(pc, k, p) });
    }
    return out;
  },
  installSteps(slot, p) {
    const pc = this.pc, S = [], st = PCSim.ramState(pc), d = CATALOG[p.def];
    if (pc.rt.on) return [{ k: 'off', text: 'PC ausschalten (P)' }];
    if (pc.panelOn) { const a = pc.screws.panel; a.forEach((v, i) => { if (v) S.push({ k: 'screw', set: 'panel', i, text: 'Rändelschraube lösen' }); }); S.push({ k: 'panel', text: 'Seitenteil abnehmen' }); return S; }
    if (d.cat === 'cpu' && st && st.lever !== 'open') S.push({ k: 'lever', text: 'Sockelhebel öffnen' });
    if (d.cat === 'cooler' && st && st.lever !== 'closed') S.push({ k: 'lever', text: 'Sockelhebel schließen' });
    if (d.cat === 'ram' && st && st.ramLatch[SLOTS[slot].idx]) S.push({ k: 'latch', which: 'ram', i: SLOTS[slot].idx, text: 'Halteklammer öffnen' });
    if ((slot === 'm2_1' || slot === 'cmos') && PCSim.get(pc, 'gpu')) S.push({ k: 'part', slot: 'gpu', text: 'Grafikkarte ausbauen' });
    return S;
  },

  // ------------------------------------------------------------ Anvisieren
  activeFilter(hit) {
    if (hit.t === 'mark') return true;
    if (this.held) return hit.t === 'slot';
    if (hit.t === 'slot') return false;
    if (this.tool === 'paint' || this.tool === 'sticker') return hit.t === 'case' || hit.t === 'panel' || hit.t === 'sticker';
    if (this.tool === 'cable') return ['cable', 'port', 'cord', 'power', 'switch'].includes(hit.t);
    return true;
  },
  paintRegionOf(found) {
    if (!found) return null;
    if (found.hit.t === 'panel') return 'frame';
    return found.obj.userData.paint || null;
  },
  updateHover(force) {
    this.raycaster.setFromCamera({ x: this.mouse.nx, y: this.mouse.ny }, Main.camera);
    let found = null;
    if (this.marks.length) {
      const mh = this.raycaster.intersectObjects(this.marks, false);
      if (mh.length) found = { hit: mh[0].object.userData.hit, obj: mh[0].object, point: mh[0].point };
    }
    const mon = World.benchMonitor && World.benchMonitor.userData.screen;
    if (!found) {
      const cands = this.view.hits.slice();
      if (mon && !this.held) cands.push(mon);
      const hits = this.raycaster.intersectObjects(cands, false);
      for (const h of hits) {
        if (h.object === mon) { found = { hit: { t: 'monitor' }, obj: mon, point: h.point }; break; }
        const hit = h.object.userData.hit; if (!hit) continue;
        if (!this.view.visibleChain(h.object)) continue;
        if (!this.activeFilter(hit)) continue;
        if (this.held && hit.t === 'slot') {
          const p = PCSim.P(this.held.uid); const d = CATALOG[p.def];
          if (!SLOTS[hit.slot] || SLOTS[hit.slot].cat !== d.cat) continue;
        }
        found = { hit, obj: h.object, point: h.point, face: h.face };
        break;
      }
    }
    if (this.tool === 'sticker' && !this.held) {
      if (found && (found.hit.t === 'case' || found.hit.t === 'panel')) Modding.showGhost(this.view, found); else Modding.hideGhost();
    } else if (Modding.ghost) Modding.hideGhost();
    const key = found ? JSON.stringify(found.hit) + (this.tool === 'paint' ? this.paintRegionOf(found) : '') + (this.held ? this.held.rot : '') : null;
    this.hoverPoint = found ? found.point : null;
    if (!force && key === this._lastKey) return;
    this._lastKey = key;
    this.hover = found;
    this.setHighlight(found);
    if (this.held) {
      const slot = found ? (found.hit.t === 'slot' ? found.hit.slot : found.hit.t === 'mark' && found.hit.act === 'slot' ? found.hit.slot : null) : null;
      if (slot) {
        const p = PCSim.P(this.held.uid); const d = CATALOG[p.def];
        let b = PCSim.installBlocker(this.pc, slot, p);
        if (!b && d.cat === 'cpu' && (this.held.rot || 0) !== 0) b = 'Falsch herum! Das goldene Dreieck muss zur Markierung am Sockel (R = drehen).';
        this.view.showGhost(slot, d, !b);
        UI.benchHint(b ? '✖ ' + b : '✔ Klick: ' + Cat.fullName(d) + ' in ' + SLOTS[slot].label + ' einsetzen', b ? 'bad' : 'good');
      } else if (found && found.hit.t === 'mark') { this.view.hideGhost(); UI.benchHint(this.describeMark(found.hit), ''); }
      else { this.view.hideGhost(); UI.benchHint('Klick auf einen grün markierten Platz. Rechtsklick oder Esc legt das Teil zurück.', ''); }
      return;
    }
    UI.benchHint(found ? this.describe(found.hit, found) : this.idleHint(), found && found.bad ? 'bad' : '');
  },
  idleHint() {
    const pc = this.pc;
    if (this.tool === 'remove') {
      if (pc.rt.on) return 'Ausbauen: Schalte den PC zuerst aus (P).';
      if (pc.panelOn) return 'Ausbauen: Erst die 2 markierten Rändelschrauben hinten lösen (PC drehen mit A/D), dann das Seitenteil abnehmen.';
      if (this.target) { const s = this.removeSteps(this.target); return s.length ? 'Noch zu tun: ' + this.stepsText(s) : 'Alles gelöst – klick auf den grünen Haken, um das Teil herauszunehmen.'; }
      return 'Ausbauen: Klick auf ein Teil – alles, was vorher gelöst werden muss, wird markiert.';
    }
    if (this.tool === 'install') return pc.panelOn ? 'Einbauen: Grüne Markierungen = festdrehen. Teile einsetzen geht erst ohne Seitenteil.' : 'Einbauen: Teil im Menü links wählen (Taste 2). Grüne Markierungen = festdrehen bzw. schließen, grünes Plus am Rand = Seitenteil anbringen.';
    if (this.tool === 'cable') return 'Kabel: Blau = verbunden, Grün = frei. Klick auf eine Markierung zeigt beide Enden (gelb), zweiter Klick steckt an bzw. zieht ab.';
    return 'Fahre mit der Maus über Teile. Rechtsklick ziehen = drehen, Mausrad = Zoom, Doppelklick = heranzoomen.';
  },
  unitOf(found) {
    const h = found.hit, v = this.view;
    if (h.t === 'mark') return found.obj.userData.ref || null;
    if (h.t === 'part' && v.parts[h.slot]) return v.parts[h.slot].obj;
    if (h.t === 'screw') { let o = found.obj; while (o && !o.userData.screwInfo) o = o.parent; return o || found.obj; }
    if (h.t === 'panel') return v.panel;
    if (h.t === 'power') return v.powerBtn;
    if (h.t === 'latch' || h.t === 'lever') { let o = found.obj; while (o.parent && !(o.name && (o.name.startsWith('latch') || o.name === 'lever'))) o = o.parent; return o; }
    if (h.t === 'switch') { let o = found.obj; while (o.parent && o.name !== 'switch') o = o.parent; return o; }
    if (h.t === 'case') return null;
    return found.obj;
  },
  setHighlight(found) {
    for (const [m, orig] of this.hlObjs) m.material = orig;
    this.hlObjs = [];
    if (!found) return;
    if (this.tool === 'paint') {
      const reg = this.paintRegionOf(found); if (!reg) return;
      const meshes = [];
      this.view.group.traverse(o => { if (o.isMesh && o.userData.paint === reg && o.material !== MAT.hit) meshes.push(o); });
      for (const o of meshes) {
        let hm = this.hlCache.get(o.material);
        if (!hm) { hm = o.material.clone(); if (hm.emissive) { hm.emissive = new THREE.Color(0xf2a33a); hm.emissiveIntensity = 0.32; } this.hlCache.set(o.material, hm); }
        this.hlObjs.push([o, o.material]); o.material = hm;
      }
      return;
    }
    if (this.tool === 'sticker' && found.hit.t !== 'sticker') return;
    const unit = this.unitOf(found); if (!unit) return;
    unit.traverse(o => {
      if (!(o.isMesh || o.isInstancedMesh) || !o.material || o.material === MAT.hit || Array.isArray(o.material)) return;
      if (o.material.visible === false) return;
      let hm = this.hlCache.get(o.material);
      if (!hm) {
        hm = o.material.clone();
        if (hm.emissive) { hm.emissive = new THREE.Color(0xf2a33a); hm.emissiveIntensity = 0.32; }
        else if (hm.color) { hm.color = hm.color.clone().lerp(new THREE.Color(0xf2a33a), 0.5); }
        this.hlCache.set(o.material, hm);
      }
      this.hlObjs.push([o, o.material]);
      o.material = hm;
    });
  },
  endName(e) { return e === 'case' ? 'Gehäusefront (Einschaltknopf)' : e === 'mb' ? 'Mainboard' : e === 'psu' ? 'Netzteil' : e === 'gpu' ? 'Grafikkarte' : e === 'cooler' ? 'CPU-Kühler' : SLOTS[e] ? SLOTS[e].label : e; },
  cableText(key) {
    const c = CABLES[key], on = PCSim.cable(this.pc, key), sel = this.selCable === key;
    return c.label + ': ' + this.endName(c.a) + ' ↔ ' + this.endName(c.b) + (on ? (sel ? ' – Klick: abziehen' : ' – verbunden · Klick zeigt beide Enden') : (sel ? ' – Klick auf eine gelbe Markierung: anstecken' : ' – nicht verbunden · Klick zeigt, wo es hingehört'));
  },
  describeMark(h) {
    const pc = this.pc;
    switch (h.act) {
      case 'screw': return (SCREW_LABEL[h.set] || 'Schraube') + (h.inn ? ' – Klick: herausdrehen' : ' – Klick: festdrehen');
      case 'unplug': return CABLES[h.key].label + ' – Klick: abziehen';
      case 'cable': return this.cableText(h.key);
      case 'latch': { const st = PCSim.ramState(pc); const zu = h.which === 'pcie' ? st.pcieLatch : st.ramLatch[h.i]; return (h.which === 'pcie' ? 'PCIe-Verriegelung' : 'RAM-Halteklammer') + ' – Klick: ' + (zu ? 'öffnen' : 'schließen'); }
      case 'lever': { const st = PCSim.ramState(pc); return 'Sockelhebel – Klick: ' + (st.lever === 'open' ? 'schließen' : 'öffnen'); }
      case 'cord': return 'Netzkabel – Klick: ' + (pc.powerCord ? 'abziehen' : 'einstecken');
      case 'panel': return pc.panelOn ? 'Seitenteil – Klick: abnehmen' : 'Seitenteil – Klick: wieder anbringen';
      case 'part': { const d = PCSim.D(PCSim.get(pc, h.slot)); return (d ? Cat.fullName(d) : SLOTS[h.slot].label) + (h.ready ? ' – alles gelöst · Klick: herausnehmen' : ' – muss zuerst raus · Klick zeigt die Schritte'); }
      case 'slot': return SLOTS[h.slot].label + (h.block ? ' – vorher: ' + h.block : ' – Klick: hier einsetzen');
    }
    return '';
  },
  describe(h, found) {
    const pc = this.pc, tool = this.tool;
    const yes = ' – Klick: ';
    if (h.t === 'mark') return this.describeMark(h);
    if (tool === 'paint') {
      const reg = this.paintRegionOf(found);
      if (!reg) return 'Hier kann man nicht lackieren – nur Front, Deckel, rechte Seitenwand und Seitenteil-Rahmen.';
      const col = PAINT_COLORS[Modding.sel.color];
      return PAINT_REGIONS[reg] + yes + 'in ' + col.n + ' (' + FINISHES[Modding.sel.finish].n + ') lackieren · Lack übrig: ' + (Game.s.supplies.paint || 0);
    }
    if (h.t === 'sticker') return 'Sticker' + (tool === 'remove' || tool === 'sticker' ? yes + 'abziehen' : '');
    if (tool === 'sticker') return 'Sticker „' + STICKERS[Modding.sel.sticker] + '“' + yes + 'aufkleben · [ ] Größe · R drehen · übrig: ' + (Game.s.supplies.stickers || 0);
    switch (h.t) {
      case 'monitor': return 'Werkbank-Monitor' + yes + 'Bildschirm benutzen (M)';
      case 'part': {
        const uid = PCSim.get(pc, h.slot), p = PCSim.P(uid), d = CATALOG[p.def];
        const name = Cat.fullName(d);
        if (tool === 'air') return name + ((p.dust || 0) > 0.05 ? yes + 'Staub wegblasen' : ' – sauber');
        if (tool === 'paste' && h.slot === 'cpu') return name + yes + 'Wärmeleitpaste auftragen';
        if (tool === 'iso' && h.slot === 'cpu') return name + yes + 'alte Wärmeleitpaste entfernen';
        if (tool === 'psutest' && h.slot === 'psu') return name + yes + 'mit dem Netzteil-Tester prüfen';
        let extra = '';
        if (h.slot === 'cpu') extra = ' · Paste: ' + ({ fresh: 'frisch', dry: 'eingetrocknet', dirty: 'alte Reste', none: 'keine' }[p.paste]);
        if (d.cat === 'ram') { const st = PCSim.ramState(pc); if (!st.ramSeated[SLOTS[h.slot].idx]) extra = ' · sitzt schief im Slot!'; }
        if (tool === 'install') return name + extra + ' – ist eingebaut (Herausnehmen unter „Ausbauen“, Taste 1)';
        if (tool !== 'remove') return name + extra;
        const st = this.removeSteps(h.slot);
        return name + extra + (st.length ? ' – vorher ' + st.length + ' Schritt' + (st.length > 1 ? 'e' : '') + ' · Klick markiert sie' : yes + 'herausnehmen');
      }
      case 'screw': {
        const lbl = h.set === 'mb' ? SCREW_LABEL.mb : (SCREW_LABEL[h.set] || 'Schraube');
        if (tool === 'remove') return lbl + (h.inn ? yes + 'herausdrehen' : ' – schon draußen (festdrehen unter „Einbauen“)');
        if (tool === 'install') return lbl + (!h.inn ? yes + 'festdrehen' : ' – sitzt fest (lösen unter „Ausbauen“)');
        return lbl;
      }
      case 'latch': {
        const st = PCSim.ramState(pc);
        if (h.which === 'pcie') return 'PCIe-Verriegelung (' + (st.pcieLatch ? 'zu' : 'offen') + ')' + yes + (st.pcieLatch ? 'öffnen' : 'schließen');
        return 'RAM-Halteklammer ' + SLOTS['ram' + h.i].label.replace('RAM-Slot ', '') + ' (' + (st.ramLatch[h.i] ? 'zu' : 'offen') + ')' + yes + (st.ramLatch[h.i] ? 'öffnen' : 'schließen');
      }
      case 'lever': { const st = PCSim.ramState(pc); return 'Sockelhebel (' + (st.lever === 'open' ? 'offen' : 'geschlossen') + ')' + yes + (st.lever === 'open' ? 'schließen' : 'öffnen'); }
      case 'port': case 'cable': {
        if (tool === 'cable') return this.cableText(h.key);
        const on = PCSim.cable(pc, h.key);
        return CABLES[h.key].label + (on ? ' – verbunden' + yes + 'abziehen' : ' – frei' + yes + 'Kabel anschließen');
      }
      case 'panel': return 'Seitenteil' + (pc.panelOn ? (pc.screws.panel.some(Boolean) ? ' – erst hinten die 2 Rändelschrauben lösen' : yes + 'abnehmen') : '');
      case 'power': return 'Einschalttaster' + yes + (pc.rt.on ? 'ausschalten' : 'einschalten') + ' (P)';
      case 'switch': return 'Netzteilschalter (' + (pc.psuSwitch ? 'I = an' : '0 = aus') + ')' + yes + 'umschalten';
      case 'cord': return 'Netzkabel-Buchse' + yes + (pc.powerCord ? 'Kabel abziehen' : 'Netzkabel einstecken');
      case 'case': return tool === 'air' ? 'Gehäuse' + yes + 'Staub wegblasen' : 'Gehäuse ' + Cat.fullName(PCSim.caseDef(pc));
      case 'slot': return SLOTS[h.slot].label;
    }
    return '';
  },

  // ------------------------------------------------------------ Klick
  click() {
    if (this.busy) return;
    const f = this.hover;
    if (f && f.hit.t === 'mark') return this.clickMark(f.hit);
    if (this.held) {
      if (!f || f.hit.t !== 'slot') { UI.toast('Klicke auf einen grün markierten Platz.', 'info'); return; }
      return this.installHeld(f.hit.slot);
    }
    if (!f) return;
    const h = f.hit, pc = this.pc;
    let r = null;
    if (this.tool === 'paint' && (h.t === 'case' || h.t === 'panel')) {
      const reg = this.paintRegionOf(f);
      if (!reg) { UI.toast('Diese Stelle lässt sich nicht lackieren.', 'info'); return; }
      const res = Modding.paintRegion(pc, reg);
      if (!res.ok) { UI.toast(res.msg, 'warn'); return; }
      Sfx.play('spray', { dur: 0.9 }); Main.dustPuff(f.point, PAINT_COLORS[Modding.sel.color].c);
      UI.toast(res.msg, 'good'); this.after(); UI.benchPalette(); return;
    }
    if (h.t === 'sticker' && (this.tool === 'remove' || this.tool === 'sticker')) {
      const res = Modding.removeSticker(this.view, h.i);
      if (res.ok) { Sfx.play('tape'); UI.toast(res.msg, 'info'); this.after(); }
      return;
    }
    if (this.tool === 'sticker' && (h.t === 'case' || h.t === 'panel')) {
      const res = Modding.placeSticker(this.view, f);
      if (!res.ok) { UI.toast(res.msg, 'warn'); return; }
      Sfx.play('tape'); UI.toast(res.msg, 'good'); Modding.hideGhost(); this.after(); UI.benchPalette(); return;
    }
    switch (h.t) {
      case 'monitor': this.openScreen(); return;
      case 'screw': return this.doScrew(h, false);
      case 'part': return this.doPart(h.slot);
      case 'latch': r = h.which === 'pcie' ? PCSim.toggleLatch(pc, 'pcie') : PCSim.toggleLatch(pc, 'ram', h.i); if (r.ok) Sfx.play('latch'); break;
      case 'lever': r = PCSim.toggleLever(pc); if (r.ok) Sfx.play('latch'); break;
      case 'port': case 'cable':
        if (this.tool === 'psutest' && h.key === 'atx24') return this.psuTest();
        if (this.tool === 'cable') return this.cableClick(h.key);
        r = PCSim.toggleCable(pc, h.key); if (r.ok) Sfx.play('cable');
        if (r.ok && r.now && h.key === 'gpuPwr') { const s = PCSim.gpuPowerSupport(pc); if (s.how) UI.toast('Angeschlossen über ' + s.how + '.', 'info'); }
        break;
      case 'panel': r = PCSim.togglePanel(pc); if (r.ok) Sfx.play('part'); break;
      case 'power': this.pressPower(); return;
      case 'switch': pc.psuSwitch = !pc.psuSwitch; Sfx.play('switch'); r = { ok: true }; if (!pc.psuSwitch && pc.rt.on) Power.cut(pc, 'Netzteil ausgeschaltet'); break;
      case 'cord': r = this.toggleCord(); break;
      case 'case':
        if (this.tool === 'air') return this.doAir('case');
        return;
    }
    this.result(r);
  },
  result(r) {
    if (r && !r.ok && r.msg) { UI.toast(r.msg, 'warn'); Sfx.play('click'); }
    if (r && r.ok && r.msg) UI.toast(r.msg, 'good');
    this.after();
  },
  toggleCord() {
    const pc = this.pc;
    pc.powerCord = !pc.powerCord; Sfx.play('cable');
    if (!pc.powerCord && pc.rt.on) Power.cut(pc, 'Stromkabel gezogen');
    if (!pc.powerCord) Power.unplugged(pc);
    return { ok: true };
  },
  clickMark(h) {
    const pc = this.pc; let r = null;
    switch (h.act) {
      case 'screw': return this.doScrew({ set: h.set, i: h.i, inn: h.inn }, true);
      case 'unplug': r = PCSim.toggleCable(pc, h.key); if (r.ok) Sfx.play('cable'); break;
      case 'cable': return this.cableClick(h.key);
      case 'latch': r = h.which === 'pcie' ? PCSim.toggleLatch(pc, 'pcie') : PCSim.toggleLatch(pc, 'ram', h.i); if (r.ok) Sfx.play('latch'); break;
      case 'lever': r = PCSim.toggleLever(pc); if (r.ok) Sfx.play('latch'); break;
      case 'cord': r = this.toggleCord(); break;
      case 'panel':
        r = PCSim.togglePanel(pc);
        if (r.ok) { Sfx.play('part'); if (r.now) { r.msg = 'Seitenteil sitzt – jetzt die 2 grün markierten Rändelschrauben hinten festdrehen.'; if (this.tool !== 'install') this.tool = 'install'; } else if (this.target === 'panel') this.target = null; }
        UI.benchPick();
        break;
      case 'part':
        if (this.tool !== 'remove') { this.dropHeldQuiet(); this.tool = 'remove'; UI.benchPick(false); UI.benchTools(); }
        return this.doPart(h.slot);
      case 'slot': return this.installHeld(h.slot);
    }
    this.result(r);
  },
  dropHeldQuiet() { if (this.held) { this.held = null; this.view.hideGhost(); UI.showHeld(null); } },
  cableClick(key) {
    const pc = this.pc;
    if (this.selCable !== key) { this.selCable = key; Sfx.play('ui'); this.rebuildMarks(); this._lastKey = null; this.updateHover(true); return; }
    const r = PCSim.toggleCable(pc, key);
    if (!r.ok) { if (r.msg) UI.toast(r.msg, 'warn'); Sfx.play('click'); return; }
    Sfx.play('cable');
    if (r.now && key === 'gpuPwr') { const s = PCSim.gpuPowerSupport(pc); if (s.how) UI.toast('Angeschlossen über ' + s.how + '.', 'info'); }
    UI.toast(CABLES[key].label + (r.now ? ' angesteckt ✔' : ' abgezogen'), r.now ? 'good' : 'info');
    this.selCable = null;
    this.after();
  },
  // Direkt aus der Kabelliste (rechts)
  cableToggle(key) { this.selCable = key; this.cableClick(key); },
  cableShow(key) {
    if (this.tool !== 'cable') this.selectTool('cable');
    this.selCable = key; this.rebuildMarks(); this._lastKey = null;
    const e = this.view.cableEnds(key), p = e.b || e.a;
    if (p) this.focusOn(this.view.group.localToWorld(p.clone()));
    this.updateHover(true); UI.benchRefresh();
  },
  after() {
    this.view.sync();
    this.rebuildMarks();
    this._lastKey = null; this.updateHover(true);
    UI.benchRefresh();
    UI.benchPick();
    Bus.emit('pc:changed', this.pc);
  },
  doScrew(h, viaMark) {
    const pc = this.pc;
    if (!viaMark) {
      if (!this.isMode() || this.tool === 'cable') { UI.toast('Schrauben drehst du unter „Ausbauen“ (1) oder „Einbauen“ (2).', 'info'); return; }
      if (this.tool === 'remove' && !h.inn) { UI.toast('Diese Schraube ist schon draußen. Festdrehen geht unter „Einbauen“ (2).', 'info'); return; }
      if (this.tool === 'install' && h.inn) { UI.toast('Die Schraube sitzt fest. Lösen geht unter „Ausbauen“ (1).', 'info'); return; }
    }
    const r = h.set === 'mb' ? this.mbScrew(h) : PCSim.toggleScrew(pc, h.set, h.i, 'driver');
    if (!r.ok) { if (r.msg) UI.toast(r.msg, 'warn'); return; }
    const out = !r.now;
    this.busy = true;
    Sfx.play(Game.s.tools.drill && h.set !== 'panel' ? 'drill' : 'screw', { n: 5, gap: Game.s.tools.drill ? 0.03 : 0.07 });
    const done = () => { this.busy = false; this.after(); };
    this.view.animateScrew(h.set, h.i, out, done);
  },
  mbScrew(h) {
    const pc = this.pc;
    if (pc.rt.on) return { ok: false, msg: 'Schalte den PC zuerst aus.' };
    if (pc.panelOn) return { ok: false, msg: 'Nimm zuerst das Seitenteil ab.' };
    pc.screws.mb[h.i] = !pc.screws.mb[h.i];
    return { ok: true, now: pc.screws.mb[h.i] };
  },
  doPart(slot) {
    const pc = this.pc, t = this.tool;
    if (t === 'air') return this.doAir(slot);
    if (t === 'paste' && slot === 'cpu') {
      if (!(Game.s.supplies.paste > 0)) { UI.toast('Keine Wärmeleitpaste mehr – im Shop nachbestellen.', 'warn'); return; }
      const r = PCSim.applyPaste(pc); if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
      Game.useSupply('paste'); Sfx.play('paste'); UI.toast('Erbsengroßer Klecks Wärmeleitpaste – perfekt.', 'good'); return this.after();
    }
    if (t === 'iso' && slot === 'cpu') {
      if (!(Game.s.supplies.iso > 0)) { UI.toast('Kein Isopropanol mehr.', 'warn'); return; }
      const r = PCSim.cleanPaste(pc); if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
      Game.useSupply('iso'); Sfx.play('wipe'); UI.toast('CPU ist blitzblank.', 'good'); return this.after();
    }
    if (t === 'psutest' && slot === 'psu') return this.psuTest();
    if (t === 'install') { UI.toast('Zum Herausnehmen links „Ausbauen“ (Taste 1) wählen.', 'info'); return; }
    if (t !== 'remove') { UI.toast('Wähle links „Ausbauen“ (Taste 1), um Teile herauszunehmen.', 'info'); return; }
    const steps = this.removeSteps(slot);
    if (steps.length) {
      this.target = slot; this.rebuildMarks(); this._lastKey = null; this.updateHover(true);
      if (steps[0].k === 'off') UI.toast('Schalte den PC zuerst aus (P).', 'warn');
      else UI.toast('Vorher erledigen (markiert): ' + this.stepsText(steps), 'info');
      Sfx.play('click');
      return;
    }
    const r = PCSim.remove(pc, slot);
    if (!r.ok) { UI.toast(r.msg, 'warn'); Sfx.play('click'); return; }
    r.part.lastPc = pc.uid; r.part.lastSlot = slot;
    if (this.target === slot) this.target = null;
    const e = this.view.parts[slot];
    Sfx.play('part');
    if (e) {
      const obj = e.obj; const start = obj.position.clone();
      const dir = new THREE.Vector3(0, 0, 1);
      if (slot === 'psu') dir.set(0, 0, -1); else if (slot.startsWith('drive')) dir.set(-1, 0, 0); else if (slot.startsWith('fan')) dir.set(0, 0, 1);
      this.busy = true;
      Tween.run(0.3, k => { obj.position.copy(start).addScaledVector(dir, 0.06 * k); }, () => { this.busy = false; this.after(); UI.benchInv(); });
    } else this.after();
    UI.toast(Cat.fullName(CATALOG[r.part.def]) + ' ausgebaut – liegt im Teilefach (Einbauen = Taste 2).', 'info');
    Bus.emit('part:removed', pc, slot, r.part);
  },
  doAir(slot) {
    const pc = this.pc;
    if (!(Game.s.supplies.air > 0)) { UI.toast('Die Druckluftdose ist leer.', 'warn'); return; }
    const r = PCSim.blowDust(pc, slot);
    if (!r.ok) { if (r.msg) UI.toast(r.msg, 'warn'); return; }
    Game.useSupply('air'); Sfx.play('spray', { dur: 0.8 });
    if (slot === 'case') { for (const k of ['fan_f0', 'fan_f1', 'fan_r']) { const p = PCSim.P(pc.slots[k]); if (p) p.dust = 0; } }
    Main.dustPuff(this.hoverPoint || this.base);
    UI.toast('Pfff – Staubwolke! Sauber.', 'good');
    this.after();
  },
  // Einbauen über das Menü: Teil wählen → automatisch einsetzen oder Plätze markieren
  pickPart(uid) {
    const p = PCSim.P(uid); if (!p) return;
    const d = CATALOG[p.def], name = Cat.fullName(d);
    if (this.pc.rt.on) { UI.toast('Schalte den PC zuerst aus (P).', 'warn'); return; }
    const cands = this.slotCands(p);
    if (!cands.length) { UI.toast('Für ' + name + ' gibt es gerade keinen freien, passenden Platz.', 'warn'); return; }
    if (this.tool !== 'install') { this.tool = 'install'; this.target = null; this.selCable = null; UI.benchTools(); }
    UI.benchPick(false);
    this.hold(uid);
    if (d.cat !== 'cpu') {
      const ok = cands.filter(c => !c.block);
      const pref = ok.find(c => c.slot === p.lastSlot && p.lastPc === this.pc.uid);
      const pick = pref || (cands.length === 1 && ok.length === 1 ? ok[0] : null);
      if (pick) { this.installHeld(pick.slot); return; }
    }
    this.rebuildMarks(); this._lastKey = null; this.updateHover(true);
    const blocked = cands.every(c => c.block);
    if (blocked) { const st = this.installSteps(cands[0].slot, p); UI.toast('Vorher noch erledigen (markiert): ' + (st.length ? this.stepsText(st) : cands[0].block), 'warn'); }
    else UI.toast(d.cat === 'cpu' ? 'CPU: Mit R drehen, bis das goldene Dreieck zur Markierung passt, dann auf den grün markierten Sockel klicken.' : 'Klick auf einen der grün markierten Plätze.', 'info');
  },
  attachPanel() {
    const pc = this.pc;
    if (pc.panelOn) return;
    if (this.held) this.dropHeldQuiet();
    const r = PCSim.togglePanel(pc);
    if (!r.ok) { UI.toast(r.msg, 'warn'); return; }
    Sfx.play('part');
    this.tool = 'install'; UI.benchPick(false);
    UI.toast('Seitenteil sitzt – jetzt die 2 grün markierten Rändelschrauben hinten festdrehen (PC drehen mit A/D).', 'info');
    this.after();
  },
  installHeld(slot) {
    const p = PCSim.P(this.held.uid); const d = CATALOG[p.def];
    if (d.cat === 'cpu' && (this.held.rot || 0) !== 0) { UI.toast('Falsch herum! Dreh die CPU mit R, bis das goldene Dreieck zur Markierung passt.', 'warn'); Sfx.play('fail'); return; }
    const r = PCSim.install(this.pc, slot, p);
    if (!r.ok) { UI.toast(r.msg, 'warn'); Sfx.play('fail'); return; }
    Sfx.play(d.cat === 'ram' || d.cat === 'gpu' ? 'insert' : 'part');
    this.view.hideGhost();
    this.held = null; UI.showHeld(null);
    const tips = {
      cpu: 'CPU sitzt. Schließe jetzt den grün markierten Sockelhebel.',
      cooler: 'Kühler aufgesetzt – die 4 grün markierten Schrauben festdrehen und unter „Kabel“ das Lüfterkabel anstecken.',
      gpu: 'Karte eingerastet. Die 2 markierten Slotblech-Schrauben festdrehen und unter „Kabel“ das PCIe-Stromkabel anstecken.',
      psu: 'Netzteil drin – die 4 markierten Schrauben hinten festdrehen, dann unter „Kabel“ die Kabel anstecken.',
      mb: 'Mainboard eingesetzt – alle markierten Mainboard-Schrauben festdrehen.',
      drive0: 'Laufwerk eingeschoben – festschrauben und unter „Kabel“ SATA-Daten- und Stromkabel anstecken.', drive1: 'Laufwerk eingeschoben – festschrauben und unter „Kabel“ die SATA-Kabel anstecken.',
      m2_0: 'M.2-SSD eingesteckt – mit der markierten kleinen Schraube sichern.', m2_1: 'M.2-SSD eingesteckt – mit der markierten kleinen Schraube sichern.',
      led: 'LED-Streifen hält magnetisch. Unter „Kabel“ das ARGB-Kabel anstecken.',
    };
    if (d.cat === 'cooler') { const cpu = PCSim.P(PCSim.get(this.pc, 'cpu')); if (cpu && cpu.paste !== 'fresh') UI.toast('Achtung: Ohne frische Wärmeleitpaste wird die CPU sehr heiß!', 'warn'); else UI.toast(tips.cooler, 'info'); }
    else if (tips[slot]) UI.toast(tips[slot], 'info');
    else if (d.cat === 'fan') UI.toast('Lüfter eingesetzt – 4 markierte Schrauben festdrehen und unter „Kabel“ das Lüfterkabel anstecken.', 'info');
    else if (d.cat === 'ram') UI.toast('Riegel steckt – die Halteklammer ist eingerastet.', 'info');
    this.after();
    UI.benchInv();
    Bus.emit('part:installed', this.pc, slot, p);
  },
  psuTest() {
    const pc = this.pc;
    if (!Game.s.tools.psutest) { UI.toast('Du hast keinen Netzteil-Tester.', 'warn'); return; }
    const psu = PCSim.P(pc.slots.psu); if (!psu) { UI.toast('Kein Netzteil eingebaut.', 'warn'); return; }
    if (PCSim.cable(pc, 'atx24')) { UI.toast('Zieh zuerst den 24-Pin-Stecker vom Mainboard ab – der Tester kommt da dran.', 'warn'); return; }
    if (!pc.powerCord || !pc.psuSwitch) { UI.toast('Für den Test braucht das Netzteil Strom: Netzkabel einstecken und Schalter auf I.', 'warn'); return; }
    Sfx.play('cable');
    psu.known = true;
    const real = (CATALOG[psu.def].real || CATALOG[psu.def].watt);
    if (psu.broken) UI.dialog('Netzteil-Tester', '<div class="tester bad"><b>FAIL</b><br>+12V: 0,0 V · +5V: 0,0 V · +3,3V: 0,0 V<br>PG: —</div><p>Das Netzteil liefert keine Spannung. Es ist <b>defekt</b>.</p>');
    else UI.dialog('Netzteil-Tester', `<div class="tester good"><b>PASS</b><br>+12V: 12,0${U.randi(1, 9)} V · +5V: 5,0${U.randi(0, 6)} V · +3,3V: 3,3${U.randi(0, 5)} V<br>-12V: -11,9 V · 5VSB: 5,0 V · PG: 260 ms</div><p>Alle Spannungen in Ordnung.${CATALOG[psu.def].real ? ' Hinweis: Billig-Netzteil, schafft real wohl nur ~' + real + ' W.' : ''}</p>`);
    Bus.emit('tool:psutest', pc, !psu.broken);
  },
  togglePostcard() {
    const pc = this.pc;
    pc.postcard = !pc.postcard;
    Sfx.play('cable');
    UI.toast(pc.postcard ? 'POST-Karte eingesteckt – beim Einschalten erscheint der Code oben rechts.' : 'POST-Karte abgezogen.', 'info');
    UI.benchRefresh();
  },
  pressPower() {
    const pc = this.pc;
    Sfx.play('press');
    if (pc.rt.on) { Power.off(pc); this.after(); return; }
    Power.on(pc);
    this.after();
  },
  openScreen() {
    const pc = this.pc;
    if (!pc.rt.on) { UI.toast('Der PC ist aus – drück den Einschalttaster (P).', 'info'); return; }
    OS.openCustomer(pc);
  },
  refresh() { UI.benchRefresh(); },
};
