'use strict';
// =====================================================================
//  PCView – 3D-Darstellung eines PCs (Gehäuse, Teile, Schrauben, Kabel)
// =====================================================================
const _v1 = () => new THREE.Vector3();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

class PCView {
  constructor(pc) {
    this.pc = pc;
    this.group = new THREE.Group();
    this.group.name = 'pc:' + pc.uid;
    this.group.userData.pcUid = pc.uid;
    const cd = PCSim.caseDef(pc) || CATALOG.case_4000d;
    this.caseObj = Models.pcCase(cd);
    this.group.add(this.caseObj);
    this.anchors = {};
    this.caseObj.traverse(o => { if (o.name && o.name.startsWith('anchor_')) this.anchors[o.name.slice(7)] = o; });
    this.panel = this.caseObj.getObjectByName('panelL');
    this.powerBtn = this.caseObj.getObjectByName('powerButton');
    this.pwrLed = this.caseObj.getObjectByName('pwrLed');
    this.parts = {};
    this.mbObj = null;
    this.dyn = new THREE.Group(); this.dyn.name = 'dyn'; this.group.add(this.dyn);
    this.screwRoot = new THREE.Group(); this.group.add(this.screwRoot);
    this.cableRoot = new THREE.Group(); this.group.add(this.cableRoot);
    this.slotHits = {};
    this.hits = [];
    this.rotors = [];
    this.anim = [];
    this.makeCaseSlotHits();
    this.tagCase();
    this.sync();
  }

  tagCase() {
    this.caseObj.traverse(o => {
      if (!o.isMesh) return;
      const r = o.userData.role;
      if (r === 'panel') o.userData.hit = { t: 'panel' };
      else if (r === 'powerButton') o.userData.hit = { t: 'power' };
      else if (!o.userData.hit) o.userData.hit = { t: 'case' };
    });
  }

  makeCaseSlotHits() {
    const M = Models;
    const mk = (slot, w, h, d, parent, x, y, z) => {
      const m = M.B(w, h, d, MAT.hit, x || 0, y || 0, z || 0, parent);
      m.userData.hit = { t: 'slot', slot }; m.castShadow = false;
      this.slotHits[slot] = m;
    };
    mk('psu', 0.15, 0.086, 0.14, this.anchors.psu, 0, 0, 0.072);
    mk('drive0', 0.11, 0.035, 0.15, this.anchors.drive0);
    mk('drive1', 0.11, 0.035, 0.15, this.anchors.drive1);
    mk('fan_f0', 0.12, 0.12, 0.03, this.anchors.fan_f0);
    mk('fan_f1', 0.12, 0.12, 0.03, this.anchors.fan_f1);
    mk('fan_r', 0.12, 0.12, 0.03, this.anchors.fan_r);
    if (this.anchors.led) mk('led', 0.03, 0.02, 0.38, this.anchors.led);
    const mbH = new THREE.Object3D(); mbH.position.set(CASE_DIM.TRAY_X, CASE_DIM.MB_TOP - 0.305, CASE_DIM.MB_REAR); mbH.rotation.y = -Math.PI / 2;
    this.caseObj.add(mbH);
    mk('mb', 0.244, 0.305, 0.01, mbH, 0.122, 0.1525, 0.004);
  }

  // Wo ein Teil im Modell sitzt
  slotParent(slot) {
    const s = SLOTS[slot];
    if (s.host === 'case') {
      if (slot === 'mb') return this.caseObj;
      return this.anchors[slot.startsWith('drive') ? slot : slot === 'psu' ? 'psu' : slot];
    }
    if (!this.mbObj) return null;
    return this.mbObj.getObjectByName('anchor_' + slot);
  }
  placePart(slot, obj, def) {
    const parent = this.slotParent(slot); if (!parent) return false;
    parent.add(obj);
    obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0);
    if (slot === 'mb') {
      const Hmb = def.form === 'mATX' ? 0.244 : 0.305;
      obj.position.set(CASE_DIM.TRAY_X, CASE_DIM.MB_TOP - Hmb, CASE_DIM.MB_REAR);
      obj.rotation.y = -Math.PI / 2;
    } else if (slot === 'psu') {
      obj.position.z = (def.len || 0.14) / 2;
    }
    return true;
  }

  // ------------------------------------------------------------ Abgleich mit dem Zustand
  sync() {
    const pc = this.pc;
    // Mainboard zuerst
    const mbUid = pc.slots.mb || null;
    if ((this.parts.mb && this.parts.mb.uid) !== mbUid) {
      if (this.parts.mb) { this.parts.mb.obj.parent && this.parts.mb.obj.parent.remove(this.parts.mb.obj); }
      for (const k of MB_SLOTS) delete this.parts[k];
      delete this.parts.mb;
      this.mbObj = null;
      if (mbUid) {
        const def = PCSim.D(mbUid);
        const obj = Models.mb(def, PCSim.P(mbUid));
        this.placePart('mb', obj, def);
        this.parts.mb = { uid: mbUid, obj };
        this.mbObj = obj;
        this.tagMB(obj);
      }
    }
    for (const slot of SLOT_KEYS) {
      if (slot === 'mb') continue;
      const want = PCSim.get(pc, slot);
      const have = this.parts[slot];
      if ((have && have.uid) === want) continue;
      if (have) { have.obj.parent && have.obj.parent.remove(have.obj); delete this.parts[slot]; }
      if (want) {
        const def = PCSim.D(want), part = PCSim.P(want);
        const obj = Models.part(def, part);
        if (this.placePart(slot, obj, def)) {
          this.parts[slot] = { uid: want, obj };
          this.tagPart(slot, obj);
        }
      }
    }
    this.syncDetails();
    if (typeof Modding !== 'undefined') { Modding.applyPaint(this); Modding.syncStickers(this); Modding.collectRgb(this); }
    this.buildScrews();
    this.buildCables();
    this.collectHits();
  }
  tagMB(obj) {
    obj.traverse(o => {
      if (!o.isMesh) return;
      const r = o.userData.role || '';
      if (r.startsWith('latch_ram')) o.userData.hit = { t: 'latch', which: 'ram', i: +r.slice(9) };
      else if (r === 'latch_pcie') o.userData.hit = { t: 'latch', which: 'pcie' };
      else if (r === 'lever') o.userData.hit = { t: 'lever' };
      else if (r.startsWith('port_')) o.userData.hit = { t: 'port', key: r.slice(5).replace('sataD0', 'sataD0') };
      else if (r.startsWith('slot_')) o.userData.hit = { t: 'slot', slot: r.slice(5) };
      else o.userData.hit = { t: 'part', slot: 'mb' };
    });
  }
  tagPart(slot, obj) {
    obj.traverse(o => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const r = o.userData.role || '';
      if (r === 'port_gpuPwr') o.userData.hit = { t: 'port', key: 'gpuPwr' };
      else if (r === 'iec') o.userData.hit = { t: 'cord' };
      else if (r === 'psuSwitch') o.userData.hit = { t: 'switch' };
      else o.userData.hit = { t: 'part', slot };
    });
    if (slot === 'led' && obj.userData.port) {
      const p = obj.userData.port;
      const hb = Models.B(0.016, 0.014, 0.02, MAT.hit, p.x, p.y, p.z, obj);
      hb.userData.hit = { t: 'port', key: 'argb' };
    }
    if (slot.startsWith('drive') && obj.userData.ports) {
      const i = slot.slice(-1);
      for (const [k, key] of [['data', 'sataD' + i], ['power', 'sataP' + i]]) {
        const p = obj.userData.ports[k];
        const h = Models.B(0.02, 0.012, 0.012, MAT.hit, p.x, p.y, p.z, obj);
        h.userData.hit = { t: 'port', key };
      }
    }
  }
  syncDetails() {
    const pc = this.pc;
    const mb = PCSim.mbPart(pc);
    // Seitenteil
    if (this.panel) {
      const want = pc.panelOn;
      if (this.panel.userData.on !== want) {
        this.panel.userData.on = want;
        const from = this.panel.position.x;
        if (want) { this.panel.visible = true; Tween.run(0.35, k => { this.panel.position.x = U.lerp(from, 0, k); }); }
        else Tween.run(0.35, k => { this.panel.position.x = U.lerp(from, -0.09, k); }, () => { if (!this.pc.panelOn) this.panel.visible = false; });
      }
    }
    // Hebel, Klammern
    if (this.mbObj && mb) {
      const lev = this.mbObj.getObjectByName('lever');
      const lp = this.mbObj.getObjectByName('loadplate');
      const open = mb.st.lever === 'open';
      if (lev) this.animRot(lev, 'x', open ? 1.9 : 0);
      if (lp) this.animRot(lp, 'x', open ? -1.85 : 0);
      for (let i = 0; i < 4; i++) {
        const lt = this.mbObj.getObjectByName('latch_ram' + i); if (!lt) continue;
        this.animRot(lt, 'x', mb.st.ramLatch[i] ? 0 : -0.62);
      }
      const pl = this.mbObj.getObjectByName('latch_pcie');
      if (pl) this.animRot(pl, 'y', mb.st.pcieLatch ? 0 : -0.7);
      // Kondensatoren (defektes Mainboard)
      if (this.mbObj.userData.caps) this.mbObj.userData.caps.forEach((c, i) => {
        c.material = mb.broken && i === 1 ? MAT.capBad : MAT.cap;
        c.scale.set(1, mb.broken && i === 1 ? 1.35 : 1, 1);
      });
    }
    // RAM-Sitz
    for (let i = 0; i < 4; i++) {
      const e = this.parts['ram' + i]; if (!e || !mb) continue;
      const seated = mb.st.ramSeated[i] && mb.st.ramLatch[i];
      e.obj.position.z = seated ? 0 : 0.005;
      e.obj.rotation.y = seated ? 0 : 0.05;
    }
    // Wärmeleitpaste
    const cpuE = this.parts.cpu;
    if (cpuE) Models.updateCpuPaste(cpuE.obj, PCSim.P(cpuE.uid).paste);
    // Staub
    for (const slot of ['cooler', 'gpu', 'psu']) {
      const e = this.parts[slot]; if (!e) continue;
      const d = e.obj.getObjectByName('dust'); if (d) d.material.opacity = U.clamp((PCSim.P(e.uid).dust || 0) * 0.95, 0, 0.95);
    }
    // Slotbleche verdecken / freigeben
    const g = this.parts.gpu ? PCSim.D(this.parts.gpu.uid) : null;
    const nSlots = g ? Math.ceil(g.slots || 2) : 0;
    for (let i = 0; i < 7; i++) { const sc = this.caseObj.getObjectByName('slotcover' + i); if (sc) sc.visible = i >= nSlots; }
    // Netzteilschalter
    const psuE = this.parts.psu;
    if (psuE) { const r = psuE.obj.getObjectByName('rocker'); if (r) r.rotation.x = pc.psuSwitch ? -0.25 : 0.25; }
    this.updatePowerVisuals();
  }
  animRot(obj, axis, target) {
    if (Math.abs(obj.rotation[axis] - target) < 0.001) return;
    const from = obj.rotation[axis];
    Tween.run(0.25, k => { obj.rotation[axis] = U.lerp(from, target, k); });
  }
  updatePowerVisuals() {
    const pc = this.pc, on = pc.rt && pc.rt.on;
    if (this.pwrLed) this.pwrLed.material = on ? MAT.ledWhite : MAT.ledOff;
    if (this.mbObj) {
      const post = pc.rt && pc.rt.post;
      const leds = {};
      if (on && post) { for (const k in post.leds) leds[k] = 'amber'; }
      Models.setLeds(this.mbObj, leds);
      Models.setQcode(this.mbObj, on && post ? post.code : null);
    }
    // Rotoren sammeln
    this.rotors = [];
    if (!on) return;
    const post = pc.rt.post;
    if (!post || !post.fans) return;
    const cool = this.parts.cooler;
    if (cool) { const cp = PCSim.P(cool.uid); if (PCSim.cable(pc, 'cpuFan') && !cp.fanDead) for (const r of cool.obj.userData.rotors || []) this.rotors.push({ r, s: 14 }); }
    const gp = this.parts.gpu;
    if (gp) { const p = PCSim.P(gp.uid); if (!p.broken && (!PCSim.gpuNeedsPower(pc) || PCSim.cable(pc, 'gpuPwr'))) for (const r of gp.obj.userData.rotors || []) this.rotors.push({ r, s: 9 }); }
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) {
      const e = this.parts[k]; if (!e) continue;
      const p = PCSim.P(e.uid); if (p.dead || !PCSim.cable(pc, k)) continue;
      const r = e.obj.getObjectByName('rotor'); if (r) this.rotors.push({ r, s: 11 });
    }
  }
  update(dt) {
    for (const o of this.rotors) o.r.rotation.z += o.s * dt;
    if (typeof Modding !== 'undefined') Modding.updateRgb(this, dt);
  }

  // ------------------------------------------------------------ Schrauben
  screwPositions() {
    // Liefert {set: [{parent, p, n, kind}]}
    const pc = this.pc, out = {};
    const cs = this.caseObj.userData.screwSets;
    if (pc.panelOn) out.panel = cs.panel.map(s => Object.assign({ parent: this.caseObj }, s));
    if (pc.slots.psu) out.psu = cs.psu.map(s => Object.assign({ parent: this.caseObj }, s));
    if (PCSim.get(pc, 'gpu')) out.gpu = cs.gpu.map(s => Object.assign({ parent: this.caseObj }, s));
    for (const k of ['drive0', 'drive1']) if (pc.slots[k]) out[k] = cs[k].map(s => Object.assign({ parent: this.caseObj }, s));
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) {
      const e = this.parts[k]; if (!e) continue;
      out[k] = (e.obj.userData.screwPts || []).map(s => Object.assign({ parent: this.anchors[k], kind: 'black' }, s));
    }
    const ce = this.parts.cooler;
    if (ce) out.cooler = (ce.obj.userData.screwPts || []).map(s => Object.assign({ parent: this.mbObj.getObjectByName('anchor_cooler') }, s));
    for (const k of ['m2_0', 'm2_1']) {
      if (!this.parts[k]) continue;
      out[k] = [{ parent: this.mbObj.getObjectByName('anchor_' + k), p: new THREE.Vector3(0.0805, 0, 0.0035), n: Z_AXIS.clone(), kind: 'normal' }];
    }
    if (this.mbObj) out.mb = (this.mbObj.userData.screwPts || []).map(s => Object.assign({ parent: this.mbObj, kind: 'normal' }, s));
    return out;
  }
  buildScrews() {
    for (const s of this.screwObjs || []) if (s.parent) s.parent.remove(s);
    this.screwObjs = [];
    const pos = this.screwPositions();
    for (const set in pos) {
      const arr = set === 'mb' ? this.pc.screws.mb : PCSim.screwArr(this.pc, set);
      if (!arr) continue;
      pos[set].forEach((sp, i) => {
        const inn = !!arr[i];
        let o;
        if (inn) o = Models.screw(sp.kind || 'normal');
        else {
          o = new THREE.Group();
          const r = sp.kind === 'thumb' ? 0.0055 : 0.0038;
          const ring = new THREE.Mesh(Models.geo('ghostRing' + r, () => new THREE.TorusGeometry(r, 0.0009, 6, 18)), MAT.ghostScrew);
          o.add(ring);
        }
        const hit = new THREE.Mesh(Models.geo('screwHit', () => new THREE.SphereGeometry(0.0085, 8, 6)), MAT.hit);
        o.add(hit);
        o.position.copy(sp.p);
        o.quaternion.setFromUnitVectors(Z_AXIS, sp.n.clone().normalize());
        o.traverse(c => { if (c.isMesh) c.userData.hit = { t: 'screw', set, i, inn }; });
        o.userData.screwInfo = { set, i, inn };
        sp.parent.add(o);
        this.screwObjs.push(o);
      });
    }
  }
  animateScrew(set, i, out, done) {
    const o = this.screwObjs.find(s => s.userData.screwInfo.set === set && s.userData.screwInfo.i === i);
    if (!o) { done && done(); return; }
    const start = o.position.clone();
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
    const dur = Game.s && Game.s.tools.drill ? 0.18 : 0.42;
    if (out) {
      Tween.run(dur, k => { o.position.copy(start).addScaledVector(dir, 0.009 * k); o.rotateZ(0.35); }, done, U.ease.linear);
    } else {
      const s2 = Models.screw('normal'); s2.quaternion.copy(o.quaternion); s2.position.copy(start).addScaledVector(dir, 0.009); o.parent.add(s2);
      Tween.run(dur, k => { s2.position.copy(start).addScaledVector(dir, 0.009 * (1 - k)); s2.rotateZ(-0.35); }, () => { s2.parent && s2.parent.remove(s2); done && done(); }, U.ease.linear);
    }
    return dur;
  }

  // ------------------------------------------------------------ Kabel
  localPos(obj, local) {
    const v = local ? local.clone() : new THREE.Vector3();
    obj.localToWorld(v);
    return this.group.worldToLocal(v);
  }
  roleObj(root, role) {
    let f = null; if (!root) return null;
    root.traverse(o => { if (!f && o.userData.role === role && o.isMesh) f = o; });
    return f;
  }
  portPoint(key) {
    // Position am Zielanschluss (lokal im PC)
    const mb = this.mbObj;
    const mbPort = r => { const o = this.roleObj(mb, r); return o ? this.localPos(o, new THREE.Vector3(0, 0, 0.008)) : null; };
    switch (key) {
      case 'atx24': return mbPort('port_atx24');
      case 'eps8': return mbPort('port_eps8');
      case 'cpuFan': return mbPort('port_cpuFan');
      case 'fan_f0': case 'fan_f1': case 'fan_r': return mbPort('port_' + key);
      case 'fpanel': return mbPort('port_fpanel');
      case 'argb': return mbPort('port_argb');
      case 'sataD0': case 'sataD1': return mbPort('port_' + key);
      case 'gpuPwr': {
        const e = this.parts.gpu; if (!e) return null;
        const p = (e.obj.userData.pwrPts || [])[0]; return p ? this.localPos(e.obj, p) : null;
      }
    }
    return null;
  }
  // Beide Enden eines Kabels (lokal im PC): a = Quelle (Netzteil, Lüfter, Laufwerk …), b = Anschluss
  cableEnds(key) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.group.updateMatrixWorld(true);
    const psuL = (PCSim.D(this.pc.slots.psu) || {}).len || 0.14;
    const psuFront = this.pc.slots.psu ? V(0.02, 0.07, -0.227 + psuL) : null;
    const off = { atx24: 0, eps8: 0.022, gpuPwr: -0.022, sataP0: 0.044, sataP1: -0.044 }[key] || 0;
    const psuEnd = psuFront ? psuFront.clone().add(V(0, off, 0)) : null;
    switch (key) {
      case 'atx24': case 'eps8': case 'gpuPwr': return { a: psuEnd, b: this.portPoint(key) };
      case 'cpuFan': return { a: this.parts.cooler ? this.localPos(this.parts.cooler.obj, V(0.03, 0.06, 0.03)) : null, b: this.portPoint('cpuFan') };
      case 'fan_f0': case 'fan_f1': case 'fan_r': return { a: this.parts[key] ? this.localPos(this.parts[key].obj, V(0.055, -0.055, 0)) : null, b: this.portPoint(key) };
      case 'sataD0': case 'sataD1': return { a: this.drivePort('drive' + key.slice(-1), 'data'), b: this.portPoint(key) };
      case 'sataP0': case 'sataP1': return { a: psuEnd, b: this.drivePort('drive' + key.slice(-1), 'power') };
      case 'argb': return { a: this.parts.led ? this.localPos(this.parts.led.obj, this.parts.led.obj.userData.port) : null, b: this.portPoint('argb') };
      case 'fpanel': return { a: V(0.0, 0.08, 0.2), b: this.portPoint('fpanel') };
    }
    return { a: null, b: null };
  }
  drivePort(slot, which) {
    const e = this.parts[slot]; if (!e || !e.obj.userData.ports) return null;
    return this.localPos(e.obj, e.obj.userData.ports[which]);
  }
  buildCables() {
    for (const c of this.cableObjs || []) { if (c.parent) c.parent.remove(c); c.geometry && c.geometry.dispose(); }
    this.cableObjs = [];
    const pc = this.pc; if (!this.mbObj && !pc.slots.psu) return;
    this.group.updateMatrixWorld(true);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const psuL = (PCSim.D(pc.slots.psu) || {}).len || 0.14;
    const psuFront = V(0.02, 0.07, -0.227 + psuL);
    const add = (key, pts, r, mat) => {
      if (pts.some(p => !p)) return;
      const m = Models.cable(pts, r, mat);
      m.userData.hit = { t: 'cable', key };
      this.cableRoot.add(m); this.cableObjs.push(m);
    };
    const has = k => PCSim.cable(pc, k);
    if (has('atx24')) { const e = this.portPoint('atx24'); if (e) add('atx24', [psuFront, V(0.06, 0.12, -0.02), V(0.072, 0.2, 0.04), V(e.x - 0.004, e.y - 0.02, e.z + 0.03), e], 0.0065); }
    if (has('eps8')) { const e = this.portPoint('eps8'); if (e) add('eps8', [V(0.0, 0.09, -0.08), V(0.075, 0.2, -0.17), V(0.078, 0.43, -0.205), V(e.x, e.y + 0.012, e.z), e], 0.0042); }
    if (has('gpuPwr')) { const e = this.portPoint('gpuPwr'); if (e) add('gpuPwr', [V(-0.01, 0.09, -0.12), V(e.x + 0.01, 0.16, e.z - 0.01), V(e.x - 0.01, e.y - 0.05, e.z), e], 0.0045); }
    if (has('cpuFan') && this.parts.cooler) {
      const e = this.portPoint('cpuFan'); const s = this.localPos(this.parts.cooler.obj, V(0.03, 0.06, 0.03));
      if (e) add('cpuFan', [s, V((s.x + e.x) / 2, Math.max(s.y, e.y) + 0.01, (s.z + e.z) / 2), e], 0.0014, MAT.cable);
    }
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) {
      if (!has(k) || !this.parts[k]) continue;
      const e = this.portPoint(k); const s = this.localPos(this.parts[k].obj, V(0.055, -0.055, 0));
      if (e) add(k, [s, V((s.x + e.x) / 2 + 0.01, (s.y + e.y) / 2, (s.z + e.z) / 2), e], 0.0014);
    }
    for (const i of ['0', '1']) {
      const slot = 'drive' + i;
      if (has('sataD' + i)) { const s = this.drivePort(slot, 'data'), e = this.portPoint('sataD' + i); if (s && e) add('sataD' + i, [s, V(s.x + 0.03, s.y + 0.03, s.z - 0.03), V(e.x, e.y - 0.01, e.z + 0.03), e], 0.0022, MAT.cableRed); }
      if (has('sataP' + i)) { const s = this.drivePort(slot, 'power'); if (s) add('sataP' + i, [psuFront, V(0.05, 0.11, 0.02), V(s.x + 0.03, s.y + 0.015, s.z - 0.02), s], 0.003); }
    }
    if (has('argb') && this.parts.led) { const s = this.localPos(this.parts.led.obj, this.parts.led.obj.userData.port), e = this.portPoint('argb'); if (s && e) add('argb', [s, V(s.x + 0.02, s.y - 0.03, s.z - 0.03), V(e.x - 0.012, e.y + 0.02, e.z + 0.03), e], 0.0015); }
    if (has('fpanel')) { const e = this.portPoint('fpanel'); if (e) add('fpanel', [V(0.0, 0.08, 0.2), V(0.05, 0.12, 0.1), V(e.x - 0.01, e.y - 0.01, e.z + 0.02), e], 0.0018); }
    // Netzkabel hinten
    if (pc.powerCord && this.parts.psu) {
      const s = this.localPos(this.parts.psu.obj, V(0.045, -0.016, -(psuL / 2) - 0.005));
      const m = Models.cable([s, V(s.x, s.y - 0.01, s.z - 0.08), V(s.x - 0.05, -0.0, s.z - 0.25), V(s.x - 0.3, -0.01, s.z - 0.35)], 0.0045);
      m.userData.hit = { t: 'cord' };
      this.cableRoot.add(m); this.cableObjs.push(m);
    }
  }

  // ------------------------------------------------------------ Trefferliste
  collectHits() {
    const list = [];
    this.group.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && o.userData.hit && o.visible !== false) list.push(o); });
    this.hits = list;
  }
  visibleChain(o) {
    while (o) { if (o.visible === false) return false; o = o.parent; }
    return true;
  }

  // Geister-Vorschau eines Teils an einem Steckplatz
  showGhost(slot, def, ok) {
    this.hideGhost();
    const parent = this.slotParent(slot); if (!parent) return;
    const g = Models.part(def, null);
    g.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = ok ? MAT.ghost : MAT.ghostBad; o.castShadow = false; o.userData = {}; } });
    this.placePart(slot, g, def);
    this.ghost = g;
  }
  hideGhost() { if (this.ghost) { this.ghost.parent && this.ghost.parent.remove(this.ghost); this.ghost = null; } }

  dispose() {
    for (const c of this.cableObjs || []) c.geometry && c.geometry.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
