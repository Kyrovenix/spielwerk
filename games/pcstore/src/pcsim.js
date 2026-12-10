'use strict';
// =====================================================================
//  PC-Simulation: Steckplätze, Regeln für Aus-/Einbau, Kabel, Schrauben,
//  Einschalten (POST), Temperaturen, Leistung, Prüfung
// =====================================================================

// Steckplätze: host 'case' = direkt im Gehäuse, 'mb' = auf dem Mainboard
const SLOTS = {
  mb:     { cat: 'mb', host: 'case', label: 'Mainboard', screws: 'mb' },
  psu:    { cat: 'psu', host: 'case', label: 'Netzteil', screws: 'psu' },
  drive0: { cat: 'storage', types: ['sata', 'hdd'], host: 'case', label: 'Laufwerksschacht 1', screws: 'drive0' },
  drive1: { cat: 'storage', types: ['sata', 'hdd'], host: 'case', label: 'Laufwerksschacht 2', screws: 'drive1' },
  fan_f0: { cat: 'fan', host: 'case', label: 'Frontlüfter unten', screws: 'fan_f0' },
  fan_f1: { cat: 'fan', host: 'case', label: 'Frontlüfter oben', screws: 'fan_f1' },
  fan_r:  { cat: 'fan', host: 'case', label: 'Hecklüfter', screws: 'fan_r' },
  led:    { cat: 'led', host: 'case', label: 'LED-Streifen (oben)' },
  cpu:    { cat: 'cpu', host: 'mb', label: 'CPU-Sockel' },
  cooler: { cat: 'cooler', host: 'mb', label: 'CPU-Kühler', screws: 'cooler' },
  ram0:   { cat: 'ram', host: 'mb', label: 'RAM-Slot A1', idx: 0 },
  ram1:   { cat: 'ram', host: 'mb', label: 'RAM-Slot A2', idx: 1 },
  ram2:   { cat: 'ram', host: 'mb', label: 'RAM-Slot B1', idx: 2 },
  ram3:   { cat: 'ram', host: 'mb', label: 'RAM-Slot B2', idx: 3 },
  gpu:    { cat: 'gpu', host: 'mb', label: 'PCIe-x16-Slot', screws: 'gpu' },
  m2_0:   { cat: 'storage', types: ['m2'], host: 'mb', label: 'M.2-Slot 1', screws: 'm2_0', idx: 0 },
  m2_1:   { cat: 'storage', types: ['m2'], host: 'mb', label: 'M.2-Slot 2 (unter der Grafikkarte)', screws: 'm2_1', idx: 1 },
  cmos:   { cat: 'cmos', host: 'mb', label: 'CMOS-Batterie' },
};
const SLOT_KEYS = Object.keys(SLOTS);
const MB_SLOTS = SLOT_KEYS.filter(k => SLOTS[k].host === 'mb');
const CASE_SLOTS = SLOT_KEYS.filter(k => SLOTS[k].host === 'case');

const CABLES = {
  atx24:  { label: '24-Pin-Mainboard-Stromkabel', a: 'psu', b: 'mb' },
  eps8:   { label: '8-Pin-CPU-Stromkabel', a: 'psu', b: 'mb' },
  gpuPwr: { label: 'PCIe-Stromkabel der Grafikkarte', a: 'psu', b: 'gpu' },
  cpuFan: { label: 'CPU-Lüfterkabel', a: 'cooler', b: 'mb', host: 'mb' },
  fan_f0: { label: 'Lüfterkabel (Front unten)', a: 'fan_f0', b: 'mb' },
  fan_f1: { label: 'Lüfterkabel (Front oben)', a: 'fan_f1', b: 'mb' },
  fan_r:  { label: 'Lüfterkabel (Heck)', a: 'fan_r', b: 'mb' },
  sataD0: { label: 'SATA-Datenkabel (Schacht 1)', a: 'drive0', b: 'mb' },
  sataD1: { label: 'SATA-Datenkabel (Schacht 2)', a: 'drive1', b: 'mb' },
  sataP0: { label: 'SATA-Stromkabel (Schacht 1)', a: 'psu', b: 'drive0' },
  sataP1: { label: 'SATA-Stromkabel (Schacht 2)', a: 'psu', b: 'drive1' },
  fpanel: { label: 'Front-Panel-Stecker (Power-Taster)', a: 'case', b: 'mb' },
  argb:   { label: 'ARGB-Kabel (LED-Streifen)', a: 'led', b: 'mb' },
};
const CABLE_KEYS = Object.keys(CABLES);

const SCREW_COUNT = { panel: 2, psu: 4, gpu: 2, drive0: 2, drive1: 2, fan_f0: 4, fan_f1: 4, fan_r: 4, cooler: 4, m2_0: 1, m2_1: 1 };
const SCREW_LABEL = { panel: 'Rändelschraube Seitenteil', psu: 'Netzteilschraube', gpu: 'Slotblech-Schraube', drive0: 'Laufwerksschraube', drive1: 'Laufwerksschraube', fan_f0: 'Lüfterschraube', fan_f1: 'Lüfterschraube', fan_r: 'Lüfterschraube', cooler: 'Kühlerschraube', m2_0: 'M.2-Schraube', m2_1: 'M.2-Schraube', mb: 'Mainboard-Schraube' };

const GAMES = {
  neon:    { name: 'Neonstadt 2099', k: 0.78, c: 1.45 },
  drachen: { name: 'Drachenreich',   k: 1.12, c: 1.95 },
  pixel:   { name: 'Pixel Royale',   k: 2.7,  c: 3.2 },
};
const RES = { 1080: { f: 1.48, label: '1080p' }, 1440: { f: 1.0, label: '1440p' }, 2160: { f: 0.52, label: '4K' } };

const POST_CODES = {
  '--': 'Mainboard bekommt keinen Strom oder ist defekt',
  '00': 'CPU nicht erkannt (CPU, CPU-Stromkabel oder Mainboard prüfen)',
  '55': 'Arbeitsspeicher nicht erkannt (RAM-Riegel prüfen)',
  'd6': 'Keine Grafikausgabe (Grafikkarte, deren Stromkabel oder Monitoranschluss prüfen)',
  'A2': 'Kein Startlaufwerk gefunden (SSD/HDD, Kabel, Bootreihenfolge)',
  'A0': 'Start erfolgreich – Übergabe an das Betriebssystem',
};
const BEEP_CODES = {
  'S': 'Alles in Ordnung',
  'S S S': 'Arbeitsspeicher-Fehler',
  'L S S S': 'Grafikfehler',
  'L L': 'CPU-Überhitzung / kein Kühler',
};

// Übertakten: Spannungsgrenzen
const OC = { vMin: 1.10, vMax: 1.50, vStock: 1.25, vWarn: 1.35, vSafe: 1.40 };

const PCSim = {
  reg: {}, // Teile-Register (Game.s.parts)

  P(uid) { return uid ? this.reg[uid] : null; },
  D(uid) { const p = this.P(uid); return p ? CATALOG[p.def] : null; },

  // ------------------------------------------------------------ Teile
  newPart(defId, owner, extra) {
    const d = CATALOG[defId]; if (!d) throw new Error('Unbekanntes Teil ' + defId);
    const p = { uid: U.uid('p'), def: defId, owner: owner || 'player', loc: 'inv', cond: 100 };
    switch (d.cat) {
      case 'cpu': p.paste = 'none'; p.sil = (Math.random() + Math.random()) / 2; break;
      case 'cooler': p.dust = 0; p.fanDead = false; break;
      case 'fan': p.dust = 0; p.dead = false; break;
      case 'gpu': p.dust = 0; p.sil = (Math.random() + Math.random()) / 2; break;
      case 'psu': p.dust = 0; break;
      case 'storage': p.smart = 'ok'; p.os = null; p.data = false; break;
      case 'cmos': p.charge = 1; break;
      case 'mb':
        p.sub = {}; for (const k of MB_SLOTS) p.sub[k] = null;
        p.st = { ramLatch: [true, true, true, true], ramSeated: [true, true, true, true], pcieLatch: true, lever: 'closed', screws: { cooler: [false, false, false, false], m2_0: [false], m2_1: [false] }, cables: { cpuFan: false } };
        p.bios = { xmp: false, boot: null, saved: true, timeOk: true };
        if (!(extra && extra.noBattery) && owner !== 'thumb') {
          const b = { uid: U.uid('p'), def: 'cmos_cr2032', owner: owner || 'player', loc: 'mb:' + p.uid, cond: 100, charge: 1, known: true };
          this.reg[b.uid] = b; p.sub.cmos = b.uid;
        }
        break;
      case 'case': p.dust = 0; break;
    }
    if (extra) Object.assign(p, extra);
    this.reg[p.uid] = p;
    return p;
  },
  // ------------------------------------------------------------ PCs
  newPC(caseUid, owner, name) {
    const pc = {
      uid: U.uid('pc'), name: name || 'PC', owner: owner || 'player', caseUid,
      slots: {}, screws: {}, cables: {}, panelOn: true, psuSwitch: true, powerCord: false, postcard: false,
    };
    for (const k of CASE_SLOTS) pc.slots[k] = null;
    for (const k of ['panel', 'psu', 'gpu', 'drive0', 'drive1', 'fan_f0', 'fan_f1', 'fan_r']) pc.screws[k] = new Array(SCREW_COUNT[k]).fill(false);
    pc.screws.panel = [true, true];
    pc.screws.mb = [];
    for (const k of CABLE_KEYS) if (k !== 'cpuFan') pc.cables[k] = false;
    const cp = this.P(caseUid); if (cp) cp.loc = 'pc:' + pc.uid;
    pc.rt = this.freshRt();
    return pc;
  },
  freshRt() { return { on: false, phase: 'off', post: null, t: 0, crashed: null, load: 0 }; },

  mbPart(pc) { return this.P(pc.slots.mb); },
  get(pc, slot) {
    const s = SLOTS[slot]; if (!s) return null;
    if (s.host === 'case') return pc.slots[slot] || null;
    const mb = this.mbPart(pc); return mb ? (mb.sub[slot] || null) : null;
  },
  set(pc, slot, uid) {
    const s = SLOTS[slot];
    if (s.host === 'case') pc.slots[slot] = uid;
    else { const mb = this.mbPart(pc); if (mb) mb.sub[slot] = uid; }
  },
  screwArr(pc, key) {
    if (key === 'cooler' || key === 'm2_0' || key === 'm2_1') { const mb = this.mbPart(pc); return mb ? mb.st.screws[key] : null; }
    return pc.screws[key] || null;
  },
  cable(pc, key) {
    if (key === 'cpuFan') { const mb = this.mbPart(pc); return mb ? !!mb.st.cables.cpuFan : false; }
    return !!pc.cables[key];
  },
  setCable(pc, key, v) {
    if (key === 'cpuFan') { const mb = this.mbPart(pc); if (mb) mb.st.cables.cpuFan = v; return; }
    pc.cables[key] = v;
  },
  ramState(pc) { const mb = this.mbPart(pc); return mb ? mb.st : null; },
  caseDef(pc) { return this.D(pc.caseUid); },
  // Alle eingebauten Teile (inkl. Mainboard-Unterbau)
  installed(pc) {
    const out = [];
    for (const k of SLOT_KEYS) { const u = this.get(pc, k); if (u) out.push({ slot: k, uid: u, part: this.P(u), def: this.D(u) }); }
    return out;
  },
  slotExists(pc, slot) {
    const s = SLOTS[slot];
    if (s.host === 'case') return true;
    const mb = this.mbPart(pc); if (!mb) return false;
    const md = CATALOG[mb.def];
    if (s.cat === 'ram') return s.idx < (md.ramSlots || 4);
    if (slot.startsWith('m2_')) return s.idx < (md.m2 || 1);
    return true;
  },
  screwSetFor(slot) { return SLOTS[slot] ? SLOTS[slot].screws : null; },
  partCables(pc, slot) {
    // Kabel, die an diesem Teil hängen
    return CABLE_KEYS.filter(k => CABLES[k].a === slot || CABLES[k].b === slot || (slot === 'mb' && CABLES[k].b === 'mb' && k !== 'cpuFan'));
  },
  endpointsPresent(pc, key) {
    const c = CABLES[key];
    const has = e => e === 'case' ? true : !!this.get(pc, e);
    return has(c.a) && has(c.b);
  },
  gpuNeedsPower(pc) {
    const g = this.D(this.get(pc, 'gpu')); return !!(g && (g.pin16 || g.pcie8 > 0));
  },
  gpuPowerSupport(pc) {
    const g = this.D(this.get(pc, 'gpu')); const p = this.D(pc.slots.psu);
    if (!g || !p) return { ok: false, msg: 'Netzteil fehlt.' };
    if (g.pin16) {
      if (p.pin16 > 0) return { ok: true, how: '16-Pin-Kabel' };
      if (p.pcie8 >= g.adapter8) return { ok: true, how: 'Adapter (' + g.adapter8 + '× 8-Pin)' };
      return { ok: false, msg: `Das Netzteil hat zu wenige PCIe-Stecker (die Karte braucht ${g.adapter8}× 8-Pin über Adapter, vorhanden: ${p.pcie8}).` };
    }
    if (p.pcie8 >= g.pcie8) return { ok: true, how: g.pcie8 + '× 8-Pin' };
    return { ok: false, msg: `Das Netzteil hat zu wenige PCIe-Stecker (benötigt ${g.pcie8}, vorhanden ${p.pcie8}).` };
  },

  // ------------------------------------------------------------ Regeln
  removeBlocker(pc, slot) {
    const uid = this.get(pc, slot); if (!uid) return 'Da ist nichts eingebaut.';
    if (pc.rt.on) return 'Schalte den PC zuerst aus.';
    if (pc.panelOn) return 'Nimm zuerst das Seitenteil ab (2 Rändelschrauben hinten).';
    const st = this.ramState(pc);
    const conn = this.partCables(pc, slot).filter(k => this.cable(pc, k));
    switch (slot) {
      case 'psu':
        if (pc.powerCord) return 'Zieh zuerst das Netzkabel hinten am Netzteil ab.';
        if (conn.length) return 'Zieh zuerst alle Netzteilkabel ab: ' + conn.map(k => CABLES[k].label).join(', ') + '.';
        if (this.anyScrew(pc, 'psu')) return 'Dreh zuerst die 4 Netzteilschrauben hinten am Gehäuse heraus.';
        break;
      case 'gpu':
        if (this.cable(pc, 'gpuPwr')) return 'Zieh zuerst das PCIe-Stromkabel von der Grafikkarte ab.';
        if (this.anyScrew(pc, 'gpu')) return 'Dreh zuerst die 2 Slotblech-Schrauben hinten am Gehäuse heraus.';
        if (st && st.pcieLatch) return 'Drück zuerst die PCIe-Verriegelung am Ende des Slots auf.';
        break;
      case 'cooler':
        if (this.cable(pc, 'cpuFan')) return 'Zieh zuerst das CPU-Lüfterkabel vom Mainboard ab.';
        if (this.anyScrew(pc, 'cooler')) return 'Löse zuerst die 4 Kühlerschrauben.';
        break;
      case 'cpu':
        if (this.get(pc, 'cooler')) return 'Nimm zuerst den CPU-Kühler ab.';
        if (st && st.lever !== 'open') return 'Öffne zuerst den Sockelhebel.';
        break;
      case 'ram0': case 'ram1': case 'ram2': case 'ram3': {
        const i = SLOTS[slot].idx;
        if (st && st.ramLatch[i] && st.ramSeated[i]) return 'Öffne zuerst die Halteklammer am oberen Slot-Ende.';
        break;
      }
      case 'm2_0': case 'm2_1':
        if (slot === 'm2_1' && this.get(pc, 'gpu')) return 'Die Grafikkarte verdeckt diesen M.2-Slot – baue sie zuerst aus.';
        if (this.anyScrew(pc, slot)) return 'Dreh zuerst die kleine M.2-Schraube heraus.';
        break;
      case 'cmos':
        if (this.get(pc, 'gpu')) return 'Die Grafikkarte verdeckt die Batterie – baue sie zuerst aus.';
        break;
      case 'drive0': case 'drive1':
        if (conn.length) return 'Zieh zuerst die SATA-Kabel am Laufwerk ab.';
        if (this.anyScrew(pc, slot)) return 'Dreh zuerst die Laufwerksschrauben heraus.';
        break;
      case 'led':
        if (this.cable(pc, 'argb')) return 'Zieh zuerst das ARGB-Kabel vom Mainboard ab.';
        break;
      case 'fan_f0': case 'fan_f1': case 'fan_r':
        if (this.cable(pc, slot)) return 'Zieh zuerst das Lüfterkabel vom Mainboard ab.';
        if (this.anyScrew(pc, slot)) return 'Dreh zuerst die 4 Lüfterschrauben heraus.';
        break;
      case 'mb': {
        if (this.get(pc, 'gpu')) return 'Baue zuerst die Grafikkarte aus (sie ist am Gehäuse verschraubt).';
        const mc = ['atx24', 'eps8', 'fan_f0', 'fan_f1', 'fan_r', 'sataD0', 'sataD1', 'fpanel', 'argb'].filter(k => this.cable(pc, k));
        if (mc.length) return 'Zieh zuerst alle Kabel vom Mainboard ab: ' + mc.map(k => CABLES[k].label).join(', ') + '.';
        if (pc.screws.mb.some(Boolean)) return 'Dreh zuerst alle Mainboard-Schrauben heraus.';
        break;
      }
    }
    return null;
  },
  anyScrew(pc, key) { const a = this.screwArr(pc, key); return !!(a && a.some(Boolean)); },
  allScrews(pc, key) { const a = this.screwArr(pc, key); return !a || a.every(Boolean); },

  // Kann Teil p in Slot? → null = ja, sonst Grund
  installBlocker(pc, slot, p) {
    const s = SLOTS[slot]; const d = CATALOG[p.def];
    if (!s || !d || d.cat !== s.cat) return 'Das passt hier nicht hin.';
    if (s.types && !s.types.includes(d.type)) return s.types[0] === 'm2' ? 'Hier passen nur M.2-SSDs.' : 'In den Laufwerksschacht passen nur SATA-SSDs und Festplatten.';
    if (pc.rt.on) return 'Schalte den PC zuerst aus.';
    if (pc.panelOn) return 'Nimm zuerst das Seitenteil ab.';
    if (s.host === 'mb' && !this.mbPart(pc)) return 'Baue zuerst ein Mainboard ein.';
    if (!this.slotExists(pc, slot)) return 'Diesen Steckplatz hat das Mainboard nicht.';
    if (this.get(pc, slot)) return 'Der Platz ist schon belegt.';
    const mbD = this.D(pc.slots.mb), cs = this.caseDef(pc), st = this.ramState(pc);
    // Was aus genau diesem PC ausgebaut wurde, passt auch wieder hinein
    const same = p.lastPc === pc.uid;
    switch (slot) {
      case 'mb':
        if (cs && !cs.forms.includes(d.form)) return `Das Gehäuse unterstützt keine ${d.form}-Mainboards.`;
        if (d.form === 'ATX' && cs && cs.forms.indexOf('ATX') < 0) return 'Zu groß für dieses Gehäuse.';
        break;
      case 'cpu':
        if (d.socket !== mbD.socket) return `Falscher Sockel: Die CPU braucht ${d.socket}, das Mainboard hat ${mbD.socket}.`;
        if (st.lever !== 'open') return 'Öffne zuerst den Sockelhebel.';
        break;
      case 'cooler':
        if (!this.get(pc, 'cpu')) return 'Setze zuerst eine CPU ein.';
        if (!d.sockets.includes(mbD.socket)) return `Der Kühler passt nicht auf Sockel ${mbD.socket}.`;
        if (!same && d.type === 'aio' && cs && (cs.rad || 0) < d.rad) return 'Kein Platz für einen ' + d.rad + '-mm-Radiator: Das Gehäuse schafft oben ' + (cs.rad ? 'nur ' + cs.rad + ' mm.' : 'gar keinen.');
        if (!same && cs && d.h > cs.coolerMax + 0.0001) return `Der Kühler ist zu hoch für das Gehäuse (${Math.round(d.h * 1000)} mm, erlaubt ${Math.round(cs.coolerMax * 1000)} mm).`;
        if (st.lever !== 'closed') return 'Schließe zuerst den Sockelhebel.';
        break;
      case 'ram0': case 'ram1': case 'ram2': case 'ram3':
        if (d.mem !== mbD.mem) return `Passt nicht: ${d.mem}-Riegel in einem ${mbD.mem}-Slot (die Kerbe sitzt anders).`;
        if (st.ramLatch[s.idx]) return 'Öffne zuerst die Halteklammer am Slot.';
        break;
      case 'gpu':
        if (!same && cs && d.len > cs.gpuMax + 0.0001) return `Die Karte ist zu lang für das Gehäuse (${Math.round(d.len * 1000)} mm, Platz für ${Math.round(cs.gpuMax * 1000)} mm).`;
        break;
      case 'm2_1':
        if (this.get(pc, 'gpu')) return 'Die Grafikkarte verdeckt diesen Slot.';
        break;
      case 'cmos':
        if (this.get(pc, 'gpu')) return 'Die Grafikkarte verdeckt die Batteriehalterung.';
        break;
    }
    return null;
  },

  // ------------------------------------------------------------ Aktionen
  install(pc, slot, p) {
    const b = this.installBlocker(pc, slot, p); if (b) return { ok: false, msg: b };
    this.set(pc, slot, p.uid);
    p.loc = 'pc:' + pc.uid;
    const key = this.screwSetFor(slot);
    const mb = this.mbPart(pc);
    if (slot === 'mb') {
      pc.screws.mb = new Array(CATALOG[p.def].form === 'mATX' ? 6 : 9).fill(false);
      for (const k of MB_SLOTS) { const u = p.sub[k]; if (u) this.P(u).loc = 'pc:' + pc.uid; }
    } else if (key) {
      const arr = new Array(SCREW_COUNT[key]).fill(false);
      if (key === 'cooler' || key === 'm2_0' || key === 'm2_1') mb.st.screws[key] = arr; else pc.screws[key] = arr;
    }
    for (const k of this.partCables(pc, slot)) if (slot !== 'mb') this.setCable(pc, k, false);
    if (SLOTS[slot].cat === 'ram') { mb.st.ramLatch[SLOTS[slot].idx] = true; mb.st.ramSeated[SLOTS[slot].idx] = true; }
    if (slot === 'gpu') mb.st.pcieLatch = true;
    return { ok: true };
  },
  remove(pc, slot) {
    const b = this.removeBlocker(pc, slot); if (b) return { ok: false, msg: b };
    const uid = this.get(pc, slot); const p = this.P(uid);
    this.set(pc, slot, null);
    p.loc = 'inv';
    if (slot === 'mb') {
      pc.screws.mb = [];
      for (const k of MB_SLOTS) { const u = p.sub[k]; if (u) this.P(u).loc = 'mb:' + p.uid; }
    }
    if (slot === 'cooler') { const cpu = this.P(this.get(pc, 'cpu')); if (cpu && (cpu.paste === 'fresh' || cpu.paste === 'dry')) cpu.paste = 'dirty'; }
    if (SLOTS[slot].cat === 'ram') { const st = this.ramState(pc); st.ramSeated[SLOTS[slot].idx] = true; }
    return { ok: true, part: p };
  },
  toggleScrew(pc, key, idx, tool) {
    const arr = this.screwArr(pc, key); if (!arr) return { ok: false, msg: 'Hier ist keine Schraube.' };
    if (key !== 'panel' && tool !== 'driver') return { ok: false, msg: 'Schrauben drehst du unter „Ausbauen“ (1) oder „Einbauen“ (2).' };
    if (key !== 'panel' && pc.panelOn && !['psu', 'gpu'].includes(key)) return { ok: false, msg: 'Nimm zuerst das Seitenteil ab.' };
    if (key === 'panel' && !pc.panelOn) return { ok: false, msg: 'Das Seitenteil ist nicht montiert.' };
    if (pc.rt.on && key !== 'panel') return { ok: false, msg: 'Schalte den PC zuerst aus.' };
    if (key === 'mb' && !pc.slots.mb) return { ok: false };
    arr[idx] = !arr[idx];
    return { ok: true, now: arr[idx] };
  },
  toggleLatch(pc, which, idx) {
    const st = this.ramState(pc); if (!st) return { ok: false };
    if (pc.rt.on) return { ok: false, msg: 'Schalte den PC zuerst aus.' };
    if (pc.panelOn) return { ok: false, msg: 'Nimm zuerst das Seitenteil ab.' };
    if (which === 'pcie') {
      st.pcieLatch = !st.pcieLatch;
      return { ok: true, now: st.pcieLatch ? 'zu' : 'offen' };
    }
    const has = !!this.get(pc, 'ram' + idx);
    if (st.ramLatch[idx]) { st.ramLatch[idx] = false; if (has) st.ramSeated[idx] = false; return { ok: true, now: 'offen' }; }
    st.ramLatch[idx] = true;
    if (has) { st.ramSeated[idx] = true; return { ok: true, now: 'zu', msg: 'Klick – der Riegel sitzt jetzt fest im Slot.' }; }
    return { ok: true, now: 'zu' };
  },
  toggleLever(pc) {
    const st = this.ramState(pc); if (!st) return { ok: false };
    if (pc.rt.on) return { ok: false, msg: 'Schalte den PC zuerst aus.' };
    if (pc.panelOn) return { ok: false, msg: 'Nimm zuerst das Seitenteil ab.' };
    if (this.get(pc, 'cooler')) return { ok: false, msg: 'Der CPU-Kühler sitzt über dem Hebel – nimm ihn zuerst ab.' };
    st.lever = st.lever === 'open' ? 'closed' : 'open';
    return { ok: true, now: st.lever };
  },
  togglePanel(pc) {
    if (pc.panelOn) {
      if (pc.screws.panel.some(Boolean)) return { ok: false, msg: 'Dreh zuerst die 2 Rändelschrauben hinten am Seitenteil heraus.' };
      pc.panelOn = false; return { ok: true, now: false };
    }
    pc.panelOn = true; pc.screws.panel = [false, false];
    return { ok: true, now: true };
  },
  toggleCable(pc, key) {
    if (pc.rt.on) return { ok: false, msg: 'Kabel nie im laufenden Betrieb umstecken – schalte zuerst aus.' };
    if (pc.panelOn) return { ok: false, msg: 'Nimm zuerst das Seitenteil ab.' };
    const now = this.cable(pc, key);
    if (now) { this.setCable(pc, key, false); return { ok: true, now: false }; }
    if (!this.endpointsPresent(pc, key)) {
      const c = CABLES[key];
      const miss = [c.a, c.b].filter(e => e !== 'case' && !this.get(pc, e)).map(e => SLOTS[e] ? SLOTS[e].label : e);
      return { ok: false, msg: 'Dafür fehlt noch: ' + miss.join(', ') + '.' };
    }
    if (key === 'gpuPwr') {
      if (!this.gpuNeedsPower(pc)) return { ok: false, msg: 'Diese Grafikkarte braucht kein extra Stromkabel.' };
      const s = this.gpuPowerSupport(pc); if (!s.ok) return { ok: false, msg: s.msg };
    }
    if (key.startsWith('sataP')) {
      const p = this.D(pc.slots.psu); const used = ['sataP0', 'sataP1'].filter(k => this.cable(pc, k)).length;
      if (p && used >= p.sata) return { ok: false, msg: 'Das Netzteil hat keinen freien SATA-Stromstecker mehr.' };
    }
    if (key.startsWith('sataD')) {
      const m = this.D(pc.slots.mb); const used = ['sataD0', 'sataD1'].filter(k => this.cable(pc, k)).length;
      if (m && used >= m.sata) return { ok: false, msg: 'Das Mainboard hat keinen freien SATA-Anschluss.' };
    }
    this.setCable(pc, key, true);
    return { ok: true, now: true };
  },
  applyPaste(pc) {
    const cpu = this.P(this.get(pc, 'cpu'));
    if (!cpu) return { ok: false, msg: 'Es ist keine CPU eingesetzt.' };
    if (this.get(pc, 'cooler')) return { ok: false, msg: 'Nimm zuerst den Kühler ab.' };
    if (cpu.paste === 'fresh') return { ok: false, msg: 'Auf der CPU ist schon frische Wärmeleitpaste.' };
    if (cpu.paste === 'dirty' || cpu.paste === 'dry') return { ok: false, msg: 'Entferne zuerst die alten Pastenreste mit Isopropanol (Taste 5).' };
    cpu.paste = 'fresh';
    return { ok: true };
  },
  cleanPaste(pc) {
    const cpu = this.P(this.get(pc, 'cpu'));
    if (!cpu) return { ok: false, msg: 'Es ist keine CPU eingesetzt.' };
    if (this.get(pc, 'cooler')) return { ok: false, msg: 'Nimm zuerst den Kühler ab.' };
    if (cpu.paste === 'none') return { ok: false, msg: 'Die CPU ist schon sauber.' };
    cpu.paste = 'none';
    return { ok: true };
  },
  blowDust(pc, slot) {
    const p = slot === 'case' ? this.P(pc.caseUid) : this.P(this.get(pc, slot));
    if (!p) return { ok: false };
    if (pc.rt.on) return { ok: false, msg: 'Niemals in laufende Lüfter pusten – schalte zuerst aus.' };
    if ((p.dust || 0) < 0.05) return { ok: false, msg: 'Das ist schon sauber.' };
    p.dust = 0;
    return { ok: true };
  },

  // ------------------------------------------------------------ Anschalten & POST
  bootDrive(pc) {
    const mb = this.mbPart(pc); if (!mb) return null;
    const cand = [];
    for (const k of ['m2_0', 'm2_1', 'drive0', 'drive1']) {
      const p = this.P(this.get(pc, k)); if (!p) continue;
      if (k.startsWith('drive')) { const i = k.slice(-1); if (!this.cable(pc, 'sataD' + i) || !this.cable(pc, 'sataP' + i)) continue; }
      if (p.smart === 'dead') continue;
      cand.push({ slot: k, part: p });
    }
    const pref = mb.bios.boot;
    cand.sort((a, b) => (b.slot === pref) - (a.slot === pref));
    return cand.find(c => c.part.os && c.part.os.installed) || null;
  },
  drives(pc) {
    const out = [];
    for (const k of ['m2_0', 'm2_1', 'drive0', 'drive1']) {
      const p = this.P(this.get(pc, k)); if (!p) continue;
      let visible = true;
      if (k.startsWith('drive')) { const i = k.slice(-1); visible = this.cable(pc, 'sataD' + i) && this.cable(pc, 'sataP' + i); }
      if (p.smart === 'dead') visible = false;
      out.push({ slot: k, part: p, def: CATALOG[p.def], visible });
    }
    return out;
  },
  cmosOk(pc) {
    const c = this.P(this.get(pc, 'cmos'));
    return !!(c && c.charge > 0.05);
  },
  post(pc) {
    const R = { power: false, fans: false, leds: {}, code: '--', beep: null, display: false, stage: 'nopower', warnings: [], reason: '' };
    const psuP = this.P(pc.slots.psu), mb = this.mbPart(pc);
    if (!pc.powerCord) { R.reason = 'Netzkabel steckt nicht'; return R; }
    if (!pc.psuSwitch) { R.reason = 'Netzteilschalter steht auf 0'; return R; }
    if (!psuP || psuP.broken) { R.reason = psuP ? 'Netzteil defekt' : 'kein Netzteil'; return R; }
    if (!mb) { R.reason = 'kein Mainboard'; return R; }
    if (!this.cable(pc, 'atx24')) { R.reason = '24-Pin-Kabel fehlt'; return R; }
    if (!this.cable(pc, 'fpanel')) { R.reason = 'Power-Taster nicht angeschlossen'; R.noButton = true; return R; }
    R.power = true; R.fans = true;
    if (mb.broken) { R.stage = 'nopost'; R.code = '--'; R.reason = 'Mainboard defekt'; return R; }
    const cpuP = this.P(this.get(pc, 'cpu')), cpuD = cpuP && CATALOG[cpuP.def];
    const mbD = CATALOG[mb.def];
    if (!this.cable(pc, 'eps8') || !cpuP || cpuP.broken || cpuD.socket !== mbD.socket || mb.st.lever !== 'closed') {
      R.stage = 'cpu'; R.code = '00'; R.leds.cpu = 1;
      R.reason = !this.cable(pc, 'eps8') ? 'CPU-Stromkabel fehlt' : !cpuP ? 'keine CPU' : mb.st.lever !== 'closed' ? 'Sockelhebel offen' : 'CPU defekt';
      return R;
    }
    // RAM
    const ram = [0, 1, 2, 3].map(i => ({ i, p: this.P(this.get(pc, 'ram' + i)) })).filter(r => r.p);
    const loose = ram.some(r => !mb.st.ramSeated[r.i] || !mb.st.ramLatch[r.i]);
    const good = ram.filter(r => !r.p.broken);
    if (!ram.length || loose || !good.length) {
      R.stage = 'ram'; R.code = '55'; R.leds.dram = 1; R.beep = 'S S S';
      R.reason = !ram.length ? 'kein RAM' : loose ? 'RAM-Riegel sitzt nicht richtig' : 'RAM defekt';
      return R;
    }
    // Grafik
    const gP = this.P(this.get(pc, 'gpu'));
    if (gP) {
      if (gP.broken || (this.gpuNeedsPower(pc) && !this.cable(pc, 'gpuPwr'))) {
        R.stage = 'vga'; R.code = 'd6'; R.leds.vga = 1; R.beep = 'L S S S';
        R.reason = gP.broken ? 'Grafikkarte defekt' : 'GPU-Stromkabel fehlt';
        return R;
      }
    } else if (!cpuD.igpu) {
      R.stage = 'vga'; R.code = 'd6'; R.leds.vga = 1; R.beep = 'L S S S'; R.reason = 'keine Grafikausgabe (CPU ohne Grafikeinheit)';
      return R;
    }
    R.display = true;
    if (gP && gP.artifact) R.artifacts = true;
    // Warnungen
    if (!this.cmosOk(pc) || mb.bios.timeOk === false) { R.warnings.push('cmos'); }
    const cooler = this.P(this.get(pc, 'cooler'));
    if (!cooler) R.warnings.push('nocooler');
    else if (!this.cable(pc, 'cpuFan') || cooler.fanDead) R.warnings.push('cpufan');
    // Laufwerk
    const bd = this.bootDrive(pc);
    if (!bd) { R.stage = 'boot'; R.code = 'A2'; R.leds.boot = 1; R.beep = 'S'; R.reason = 'kein Startlaufwerk'; return R; }
    R.bootSlot = bd.slot;
    R.stage = 'ok'; R.code = 'A0'; R.beep = 'S';
    return R;
  },

  // ------------------------------------------------------------ Thermik & Leistung
  workingCaseFans(pc) {
    let n = 0, air = 0;
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) {
      const p = this.P(pc.slots[k]); if (!p || p.dead || !this.cable(pc, k)) continue;
      n++; air += (CATALOG[p.def].air || 1) * (1 - 0.5 * (p.dust || 0));
    }
    return { n, air };
  },
  // ------------------------------------------------------------ Übertakten
  sil(p) { if (p.sil == null) p.sil = (U.hash(p.uid) % 1000) / 1000; return p.sil; },
  ocSupport(pc) {
    const mb = this.mbPart(pc), cpu = this.P(this.get(pc, 'cpu'));
    if (!mb || !cpu) return { ok: false, msg: 'Dafür braucht es Mainboard und CPU.' };
    const md = CATALOG[mb.def], cd = CATALOG[cpu.def];
    if (cd.brand === 'amd') return /^A/.test(md.chipset) ? { ok: false, msg: 'Der ' + md.chipset + '-Chipsatz erlaubt kein Übertakten.' } : { ok: true };
    if (!cd.oc) return { ok: false, msg: 'Der ' + Cat.fullName(cd) + ' hat einen gesperrten Multiplikator – übertakten lassen sich nur K-Modelle.' };
    if (!md.oc) return { ok: false, msg: 'Das Mainboard mit ' + md.chipset + '-Chipsatz erlaubt kein CPU-Übertakten – dafür braucht es einen Z-Chipsatz.' };
    return { ok: true };
  },
  stockClock(cd) { return Math.round(cd.boost * 0.93 * 10) / 10; },
  ocDefaults(mb) { if (!mb.bios.oc) mb.bios.oc = { on: false, ghz: 0, v: OC.vStock }; return mb.bios.oc; },
  cpuOc(pc) {
    const mb = this.mbPart(pc), cpu = this.P(this.get(pc, 'cpu'));
    const R = { on: false, ghz: 0, stock: 0, v: OC.vStock, k: 1, heat: 1, excess: -99, state: 'stock', fmax: 0 };
    if (!mb || !cpu) return R;
    const cd = CATALOG[cpu.def];
    R.stock = this.stockClock(cd); R.ghz = R.stock;
    const o = mb.bios.oc;
    if (!o || !o.on || !this.ocSupport(pc).ok) return R;
    const s = this.sil(cpu);
    const head = 1 + 4 * s + 30 * (o.v - OC.vStock) * (0.6 + 0.8 * s);
    R.on = true; R.ghz = o.ghz; R.v = o.v;
    R.fmax = R.stock * (1 + head / 100);
    R.excess = (o.ghz / R.fmax - 1) * 100;
    R.state = R.excess <= 0 ? 'stable' : R.excess <= 1.5 ? 'weak' : R.excess <= 4.5 ? 'unstable' : 'nopost';
    R.k = o.ghz / R.stock;
    R.heat = R.k * Math.pow(o.v / OC.vStock, 2);
    return R;
  },
  gpuPlMax(gD) { return gD.tdp >= 250 ? 120 : gD.tdp >= 160 ? 115 : 110; },
  gpuBaseMhz(gD) { return 2250 + (U.hash(gD.id) % 45) * 10; },
  gpuOc(pc, override) {
    const R = { on: false, core: 0, mem: 0, pl: 100, fan: 'auto', k: 1, heat: 1, fanF: 1, state: 'stock' };
    const g = this.P(this.get(pc, 'gpu')); if (!g) return R;
    let o = override;
    if (!o) { const bd = this.bootDrive(pc); o = bd && bd.part.os && bd.part.os.gpuOc; }
    if (!o) return R;
    const s = this.sil(g);
    const coreMax = 60 + 190 * s + (o.pl > 100 ? 25 : 0), memMax = 500 + 1300 * s;
    R.core = o.core || 0; R.mem = o.mem || 0; R.pl = o.pl || 100; R.fan = o.fan || 'auto';
    R.on = R.core > 0 || R.mem > 0 || R.pl !== 100;
    const plF = Math.min(1, 0.7 + (R.pl - 100) / 33);
    R.k = 1 + (R.core / 3000) * plF + R.mem / 33000 + (R.pl - 100) * 0.0015;
    R.heat = (R.pl / 100) * (1 + R.core / 6000);
    R.fanF = R.fan === 'max' ? 0.8 : R.fan === 'quiet' ? 1.12 : 1;
    R.coreEx = R.core - coreMax; R.memEx = R.mem - memMax;
    R.state = (R.coreEx > 40 || R.memEx > 300) ? 'crash' : (R.coreEx > 0 || R.memEx > 0) ? 'artifact' : 'stable';
    if (!R.on) R.state = 'stock';
    return R;
  },
  ocSig(pc) {
    const mb = this.mbPart(pc); const bd = this.bootDrive(pc);
    return JSON.stringify([mb && mb.bios.oc, mb && mb.bios.xmp, bd && bd.part.os && bd.part.os.gpuOc, this.get(pc, 'cooler'), (this.P(this.get(pc, 'cpu')) || {}).paste]);
  },
  thermals(pc, load) {
    load = load == null ? 1 : load;
    const cpuP = this.P(this.get(pc, 'cpu')), cpuD = cpuP && CATALOG[cpuP.def];
    const cool = this.P(this.get(pc, 'cooler')), coolD = cool && CATALOG[cool.def];
    const casep = this.P(pc.caseUid);
    const cf = this.workingCaseFans(pc);
    const airflow = U.clamp(0.8 + 0.08 * cf.air, 0.78, 1.06) * (1 - 0.2 * ((casep && casep.dust) || 0)) * (pc.panelOn ? 1 : 1.02);
    const R = { cpuT: 30, gpuT: 30, throttle: false, shutdown: null, airflow };
    if (cpuD) {
      const co = this.cpuOc(pc);
      const heat = (cpuD.tdp + (cpuD.pwr - cpuD.tdp) * 0.5) * co.heat * (0.12 + 0.88 * load);
      let cap = 8; // ohne Kühler
      if (coolD) {
        const paste = { fresh: 1, dry: 0.55, dirty: 0.45, none: 0.3 }[cpuP.paste || 'none'];
        const fanOk = this.cable(pc, 'cpuFan') && !cool.fanDead;
        const aio = coolD.type === 'aio';
        cap = coolD.cap * paste * (1 - 0.5 * (cool.dust || 0)) * (fanOk ? 1 : aio ? 0.12 : 0.33) * (aio ? 0.5 + 0.5 * airflow : airflow);
      }
      R.cpuT = Math.round(30 + 55 * heat / Math.max(1, cap));
      R.cpuCap = cap; R.cpuHeat = heat;
      if (R.cpuT > 95) R.throttle = true;
      if (R.cpuT > 104) { R.shutdown = 'cpu'; R.cpuT = 105; }
    }
    const gP = this.P(this.get(pc, 'gpu')), gD = gP && CATALOG[gP.def];
    if (gD && !gP.broken) {
      const go = this.gpuOc(pc);
      const heat = gD.tdp * go.heat * (0.08 + 0.92 * load);
      const cap = gD.tdp * 1.12 * (1 - 0.48 * (gP.dust || 0)) * airflow;
      R.gpuT = Math.round(32 + 41 * go.fanF * heat / Math.max(1, cap));
      if (R.gpuT > 88) R.throttle = true;
      if (R.gpuT > 96) { R.shutdown = R.shutdown || 'gpu'; R.gpuT = Math.min(R.gpuT, 98); }
    }
    return R;
  },
  powerDraw(pc, load) {
    load = load == null ? 1 : load;
    let w = 45;
    const cpuD = this.D(this.get(pc, 'cpu')); if (cpuD) w += cpuD.pwr * this.cpuOc(pc).heat * (0.15 + 0.85 * load);
    const gD = this.D(this.get(pc, 'gpu')); if (gD) w += gD.tdp * this.gpuOc(pc).heat * (0.06 + 0.94 * load) * 1.08;
    for (const k of ['ram0', 'ram1', 'ram2', 'ram3']) if (this.get(pc, k)) w += 4;
    for (const d of this.drives(pc)) w += d.def.type === 'hdd' ? 8 : 4;
    w += this.workingCaseFans(pc).n * 3;
    return Math.round(w);
  },
  psuCapacity(pc) {
    const p = this.P(pc.slots.psu); const d = p && CATALOG[p.def];
    if (!d) return 0;
    return Math.round((d.real || d.watt) * (1 - 0.15 * (p.dust || 0)));
  },
  ramInfo(pc) {
    const mb = this.mbPart(pc); const mbD = mb && CATALOG[mb.def];
    const sticks = [0, 1, 2, 3].map(i => ({ i, p: this.P(this.get(pc, 'ram' + i)) })).filter(r => r.p);
    const gb = U.sum(sticks, r => CATALOG[r.p.def].gb);
    const good = sticks.filter(r => !r.p.broken);
    const chA = sticks.some(r => r.i < 2), chB = sticks.some(r => r.i >= 2);
    const dual = chA && chB;
    const rated = sticks.length ? Math.min(...sticks.map(r => CATALOG[r.p.def].speed)) : 0;
    const type = mbD ? mbD.mem : '';
    const speed = mb && mb.bios.xmp ? rated : Math.min(rated, MEM_JEDEC[type] || rated);
    return { sticks, gb, goodGb: U.sum(good, r => CATALOG[r.p.def].gb), dual, rated, speed, type, broken: sticks.filter(r => r.p.broken) };
  },
  perf(pc) {
    const cpuD = this.D(this.get(pc, 'cpu')); const gP = this.P(this.get(pc, 'gpu')); const gD = gP && CATALOG[gP.def];
    const ri = this.ramInfo(pc);
    const bd = this.bootDrive(pc);
    const os = bd && bd.part.os;
    const driver = os ? os.driver : 'none';
    const co = this.cpuOc(pc), go = this.gpuOc(pc);
    let gpuPerf = gD ? gD.perf * go.k : (cpuD && cpuD.igpu ? 6 : 0);
    const cpuK = 1 + (co.k - 1) * 0.85;
    const vram = gD ? gD.vram : 2;
    const driverF = !gD ? 1 : driver === 'current' ? 1 : driver === 'old' ? 0.86 : 0.22;
    const ramF = (ri.gb < 8 ? 0.6 : ri.gb < 16 ? 0.86 : 1) * (ri.dual ? 1 : 0.87) * (ri.type === 'DDR5' ? (ri.speed >= 6000 ? 1 : 0.95) : (ri.speed >= 3200 ? 1 : 0.94));
    const th = this.thermals(pc, 1);
    const thF = th.throttle ? 0.72 : 1;
    const minerF = os && os.viruses && os.viruses.some(v => v.kind === 'miner' && v.active) ? 0.6 : 1;
    const fps = (game, res) => {
      const G = GAMES[game], rr = RES[res];
      if (!cpuD || !gpuPerf) return 0;
      let vr = 1;
      if (res === 2160 && vram < 12) vr = 0.72; else if (res === 1440 && vram < 8) vr = 0.85; else if (vram < 6) vr = 0.8;
      const g = gpuPerf * G.k * rr.f * driverF * vr;
      const c = cpuD.game * cpuK * G.c * ramF;
      return Math.max(1, Math.round(Math.min(g, c) * thF * minerF));
    };
    const score = cpuD ? Math.round((gpuPerf * driverF * 88 + cpuD.mt * co.k * ramF * 22) * thF * minerF) : 0;
    return { cpuD, gD, gpuPerf, ram: ri, fps, mt: cpuD ? Math.round(cpuD.mt * co.k * ramF * thF * minerF) : 0, st: cpuD ? Math.round(cpuD.st * co.k) : 0, driver, co, go, score };
  },
  noiseLevel(pc) {
    const cool = this.D(this.get(pc, 'cooler'));
    let n = cool ? cool.noise * 2 : 6;
    let fans = 0;
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) { const d = this.D(pc.slots[k]); if (d) fans += d.noise; }
    n += fans * 0.6;
    const go = this.gpuOc(pc);
    if (go.fan === 'max') n += 1.5; else if (go.fan === 'quiet') n -= 1;
    const th = this.thermals(pc, 1);
    if (th.cpuT > 85) n += 2;
    if (th.gpuT > 80) n += 1.5;
    return Math.round(U.clamp(n, 1, 10) * 10) / 10;
  },

  // ------------------------------------------------------------ Gesamtprüfung (für Bewertung & Diagnose)
  issues(pc) {
    const out = [];
    const add = (code, sev, text, extra) => out.push(Object.assign({ code, sev, text }, extra || {}));
    const save = { cord: pc.powerCord, sw: pc.psuSwitch };
    pc.powerCord = true;
    const post = this.post(pc);
    pc.powerCord = save.cord;
    if (!post.power) add('nopower', 3, post.noButton ? 'Der Einschaltknopf hat keine Funktion' : 'PC lässt sich nicht einschalten', { reason: post.reason });
    else if (post.stage !== 'ok') add('post_' + post.stage, 3, { nopost: 'Kein Bild – Mainboard startet nicht', cpu: 'Kein Bild – CPU-Fehler', ram: 'Kein Bild – Arbeitsspeicher-Fehler', vga: 'Kein Bild – Grafikfehler', boot: 'Startet nicht: kein Startlaufwerk' }[post.stage], { reason: post.reason });
    if (post.artifacts) add('artifacts', 2, 'Bildfehler (bunte Streifen)');
    if (post.warnings.includes('cmos')) add('cmos', 1, 'CMOS-Fehlermeldung beim Start, Uhrzeit falsch');
    if (post.warnings.includes('nocooler')) add('nocooler', 3, 'Kein CPU-Kühler montiert');
    if (post.warnings.includes('cpufan')) add('cpufan', 2, 'CPU-Lüfter dreht nicht („CPU Fan Error“)');
    const ri = this.ramInfo(pc);
    if (ri.broken.length && post.stage === 'ok') add('ram_errors', 2, 'Abstürze durch defekten Arbeitsspeicher');
    if (post.power && post.stage === 'ok') {
      const th = this.thermals(pc, 1);
      if (th.shutdown === 'cpu') add('overheat_cpu', 3, 'CPU überhitzt unter Last und schaltet ab');
      else if (th.cpuT > 95) add('hot_cpu', 2, 'CPU wird unter Last sehr heiß (' + th.cpuT + ' °C)');
      if (th.shutdown === 'gpu') add('overheat_gpu', 3, 'Grafikkarte überhitzt beim Spielen');
      else if (th.gpuT > 88) add('hot_gpu', 2, 'Grafikkarte wird sehr heiß (' + th.gpuT + ' °C)');
      const draw = this.powerDraw(pc, 1), cap = this.psuCapacity(pc);
      if (draw > cap) add('psu_weak', 3, `Netzteil zu schwach (${draw} W Bedarf, ${cap} W verfügbar) – Absturz unter Last`);
      const bd = this.bootDrive(pc);
      if (bd) {
        const os = bd.part.os;
        if (bd.part.smart === 'bad') add('drive_bad', 2, 'Startlaufwerk ist am Sterben (SMART-Fehler)');
        if (os) {
          const vs = (os.viruses || []).filter(v => v.active);
          if (os.ransom) add('ransom', 3, 'Dateien sind verschlüsselt (Erpressungstrojaner)');
          if (vs.length) add('viruses', 2, vs.length + ' Schadprogramm' + (vs.length > 1 ? 'e' : '') + ' aktiv', { n: vs.length });
          if (os.hijack) add('hijack', 1, 'Browser-Startseite ist umgeleitet');
          if (this.get(pc, 'gpu') && os.driver !== 'current') add('driver', 1, os.driver === 'none' ? 'Kein Grafiktreiber installiert' : 'Veralteter Grafiktreiber');
        }
      }
    }
    // Montagequalität
    let miss = 0;
    const sets = ['panel', 'psu', 'gpu', 'drive0', 'drive1', 'fan_f0', 'fan_f1', 'fan_r', 'cooler', 'm2_0', 'm2_1'];
    for (const k of sets) {
      const owner = k === 'panel' ? 'panel' : (k === 'gpu' ? 'gpu' : (k === 'cooler' ? 'cooler' : k));
      if (k !== 'panel' && !this.get(pc, owner)) continue;
      if (k === 'panel' && !pc.panelOn) continue;
      const a = this.screwArr(pc, k); if (a) miss += a.filter(x => !x).length;
    }
    if (pc.slots.mb) miss += pc.screws.mb.filter(x => !x).length;
    if (miss) add('screws', 1, miss + (miss === 1 ? ' Schraube fehlt' : ' Schrauben fehlen'), { n: miss });
    if (!pc.panelOn) add('panel', 2, 'Seitenteil nicht montiert');
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) if (pc.slots[k] && !this.cable(pc, k)) add('fan_unplugged', 1, 'Ein Gehäuselüfter ist nicht angeschlossen');
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) { const p = this.P(pc.slots[k]); if (p && p.dead) add('fan_dead', 1, 'Ein Gehäuselüfter ist defekt'); }
    const cool = this.P(this.get(pc, 'cooler'));
    const dustParts = [cool, this.P(this.get(pc, 'gpu')), this.P(pc.slots.psu), this.P(pc.caseUid), this.P(pc.slots.fan_f0), this.P(pc.slots.fan_f1), this.P(pc.slots.fan_r)].filter(Boolean);
    if (dustParts.some(p => (p.dust || 0) > 0.5)) add('dust', 1, 'Stark verstaubt');
    const cpuP = this.P(this.get(pc, 'cpu'));
    if (cpuP && cool && cpuP.paste !== 'fresh') add('paste', 2, cpuP.paste === 'none' ? 'Keine Wärmeleitpaste zwischen CPU und Kühler' : 'Wärmeleitpaste ist alt/eingetrocknet');
    if (ri.sticks.length === 2 && !ri.dual) add('single_channel', 1, 'RAM im falschen Slot (nur Single-Channel)');
    const co = this.cpuOc(pc), go = this.gpuOc(pc);
    if (co.on && co.state !== 'stable') add('oc_unstable', co.state === 'weak' ? 2 : 3, 'CPU-Übertaktung instabil – Abstürze unter Last');
    if (go.on && go.state !== 'stable') add('gpu_oc_unstable', 3, 'Grafikkarten-Übertaktung instabil (Bildfehler und Treiberabstürze)');
    if (co.on && co.v > OC.vSafe + 0.001) add('oc_voltage', 2, 'CPU-Spannung zu hoch für den Dauerbetrieb (' + co.v.toFixed(2).replace('.', ',') + ' V)');
    return out;
  },

  // PC komplett „fertig montiert" setzen (für Kunden-PCs)
  assemble(pc) {
    const mb = this.mbPart(pc);
    pc.panelOn = true; pc.screws.panel = [true, true];
    if (mb) {
      pc.screws.mb = new Array(CATALOG[mb.def].form === 'mATX' ? 6 : 9).fill(true);
      mb.st.lever = 'closed'; mb.st.pcieLatch = true;
      for (let i = 0; i < 4; i++) { mb.st.ramLatch[i] = true; mb.st.ramSeated[i] = true; }
      for (const k of ['cooler', 'm2_0', 'm2_1']) mb.st.screws[k] = new Array(SCREW_COUNT[k]).fill(!!this.get(pc, k));
      mb.st.cables.cpuFan = !!this.get(pc, 'cooler');
    }
    for (const k of ['psu', 'gpu', 'drive0', 'drive1', 'fan_f0', 'fan_f1', 'fan_r']) pc.screws[k] = new Array(SCREW_COUNT[k]).fill(!!this.get(pc, k));
    for (const k of CABLE_KEYS) if (k !== 'cpuFan') pc.cables[k] = this.endpointsPresent(pc, k) && (k !== 'gpuPwr' || this.gpuNeedsPower(pc));
    for (const k of ['sataD1', 'sataP1']) if (!pc.slots.drive1) pc.cables[k] = false;
    pc.psuSwitch = true;
  },
};
