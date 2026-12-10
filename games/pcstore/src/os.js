'use strict';
// =====================================================================
//  Strom, POST, BIOS, Betriebssystem „Fenster 11“, Diagnose-Stick,
//  Installations-Stick, Büro-PC-Apps (Aufträge, Shop, Post, Bank, Hilfe)
// =====================================================================
const h = U.h;

// ------------------------------------------------------------ Strom
const Power = {
  on(pc) {
    const post = PCSim.post(pc);
    pc.rt.post = post;
    if (!post.power) {
      pc.rt.on = false;
      UI.toast(post.noButton ? 'Klick … nichts passiert. Der Taster scheint keine Wirkung zu haben.' : 'Klick … nichts passiert. Kein Lüfter, keine LED.', 'warn');
      Bus.emit('power:dead', pc, post);
      return false;
    }
    const co = PCSim.cpuOc(pc);
    if (co.on && co.state === 'nopost') { PCSim.mbPart(pc).bios.oc.on = false; post.warnings.push('ocfail'); }
    pc.rt.on = true; pc.rt.t = 0; pc.rt.crashed = null; pc.rt.load = 0.05; pc.rt.sub = null; pc.rt.apps = {}; pc.rt.tick = 0; pc.rt.loadT = 0;
    pc.rt.cmosSeen = false; pc.rt.fanSeen = false; pc.rt.ocSeen = false; pc.rt.desktopShown = false; pc.rt.biosBak = null;
    pc.rt.phase = post.stage === 'ok' || post.stage === 'boot' ? 'post' : 'nosignal';
    Sfx.hum(true, 0.45);
    if (post.beep) Tween.wait(1.0, () => { if (pc.rt.on) Sfx.beeps(post.beep); });
    Bus.emit('power:on', pc, post);
    OS.changed(pc);
    return true;
  },
  off(pc, quiet) {
    if (!pc.rt.on) return;
    if (pc.rt.phase === 'bios' && pc.rt.biosBak) { const mb = PCSim.mbPart(pc); if (mb) mb.bios = U.deepCopy(pc.rt.biosBak); pc.rt.biosBak = null; }
    pc.rt.on = false; pc.rt.phase = 'off'; pc.rt.load = 0; pc.rt.apps = {};
    Sfx.hum(false);
    Bus.emit('power:off', pc);
    OS.changed(pc);
  },
  cut(pc, reason) {
    if (!pc.rt.on) return;
    this.off(pc);
    pc.rt.crashed = reason;
    UI.toast('Der PC ist plötzlich ausgegangen' + (reason ? ' (' + reason + ')' : '') + '.', 'bad');
    Sfx.play('fail');
  },
  restart(pc) { this.off(pc); Tween.wait(0.6, () => this.on(pc)); },
  unplugged(pc) {
    if (!PCSim.cmosOk(pc)) { const mb = PCSim.mbPart(pc); if (mb) { mb.bios.saved = false; mb.bios.xmp = false; mb.bios.boot = null; mb.bios.timeOk = false; } }
  },
  // laufende PCs simulieren (Last, Hitze, Abstürze)
  tick(pc, dt) {
    const rt = pc.rt; if (!rt.on) return;
    rt.t += dt; rt.tick += dt;
    if (rt.tick < 1) return;
    rt.tick = 0;
    const post = rt.post;
    let load = rt.load || 0.05;
    const bd = PCSim.bootDrive(pc);
    if (rt.phase === 'desktop' && bd && bd.part.os && (bd.part.os.viruses || []).some(v => v.kind === 'miner' && v.active && !(rt.killed || []).includes(v.proc))) load = Math.max(load, 0.85);
    rt.curLoad = load;
    const th = PCSim.thermals(pc, load);
    rt.th = th;
    Sfx.hum(true, 0.35 + load * 0.5 + (th.cpuT > 85 ? 0.3 : 0));
    if (th.shutdown && rt.t > 3) {
      this.cut(pc, th.shutdown === 'cpu' ? 'CPU über 105 °C – Notabschaltung' : 'Grafikkarte überhitzt');
      Bus.emit('crash', pc, 'heat');
      return;
    }
    if (load > 0.5 && PCSim.powerDraw(pc, load) > PCSim.psuCapacity(pc)) {
      this.cut(pc, 'Netzteil überlastet');
      Bus.emit('crash', pc, 'psu');
      return;
    }
    const ri = PCSim.ramInfo(pc);
    if (ri.broken.length && (rt.phase === 'desktop' || rt.phase === 'diag')) {
      const p = load > 0.5 ? 0.12 : 0.012;
      if (Math.random() < p && rt.phase === 'desktop') { OS.bsod(pc, 'MEMORY_MANAGEMENT'); return; }
    }
    const gP = PCSim.P(PCSim.get(pc, 'gpu'));
    if (bd && bd.part.smart === 'bad' && rt.phase === 'desktop' && Math.random() < 0.02) { OS.bsod(pc, 'CRITICAL_PROCESS_DIED'); return; }
    if (gP && gP.artifact && rt.phase === 'desktop' && load > 0.5 && Math.random() < 0.08) { OS.bsod(pc, 'VIDEO_TDR_FAILURE'); return; }
    rt.loadT = load > 0.5 ? (rt.loadT || 0) + 1 : 0;
    if (rt.phase === 'desktop' || rt.phase === 'diag') {
      const co = PCSim.cpuOc(pc);
      let pr = 0;
      if (co.on && co.state === 'unstable') pr = load > 0.5 ? 0.22 : 0.012;
      else if (co.on && co.state === 'weak' && load > 0.5 && rt.loadT > 10) pr = 0.14;
      if (pr && Math.random() < pr) {
        if (rt.phase === 'desktop') OS.bsod(pc, U.pick(['CLOCK_WATCHDOG_TIMEOUT', 'WHEA_UNCORRECTABLE_ERROR']));
        else { UI.toast('Stresstest: Rechenfehler! Der Prozessor ist mit dieser Übertaktung nicht stabil.', 'bad'); this.restart(pc); }
        Bus.emit('crash', pc, 'oc');
        return;
      }
      if (rt.phase === 'desktop' && load > 0.5) {
        const go = PCSim.gpuOc(pc);
        if (go.state === 'crash' && Math.random() < 0.3) { OS.bsod(pc, 'VIDEO_TDR_FAILURE'); Bus.emit('crash', pc, 'gpuoc'); return; }
      }
    }
  },
};

// ------------------------------------------------------------ Vorschaubilder (3D) für den Shop
const Thumbs = {
  cache: {}, queue: [], busy: false, renderer: null,
  get(defId) { return this.cache[defId] || null; },
  request(defId, cb) {
    if (this.cache[defId]) { cb(this.cache[defId]); return; }
    this.queue.push({ defId, cb });
    if (!this.busy) this.pump();
  },
  setup() {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(240, 180); r.setPixelRatio(1);
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    this.renderer = r;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new TA.RoomEnvironment(), 0.04).texture;
    const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(1, 2, 2); this.scene.add(l);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    this.cam = new THREE.PerspectiveCamera(30, 240 / 180, 0.01, 20);
  },
  pump() {
    if (!this.queue.length) { this.busy = false; return; }
    this.busy = true;
    if (!this.renderer) this.setup();
    const job = this.queue.shift();
    if (this.cache[job.defId]) { job.cb(this.cache[job.defId]); setTimeout(() => this.pump(), 0); return; }
    try {
      const def = CATALOG[job.defId];
      const fake = { uid: 'thumb', def: def.id, paste: 'none', dust: 0 };
      const obj = Models.part(def, fake);
      const pivot = new THREE.Group(); pivot.add(obj); this.scene.add(pivot);
      const box = new THREE.Box3().setFromObject(obj);
      const c = box.getCenter(new THREE.Vector3()); const s = box.getSize(new THREE.Vector3());
      obj.position.sub(c);
      const rad = Math.max(s.x, s.y, s.z);
      const dirs = { cpu: [0.3, 1.2, 1.2], ram: [1.4, 0.5, 0.9], m2: [0.2, 1.2, 1] };
      let d = [1.2, 0.8, 1.4];
      if (def.cat === 'cpu') { pivot.rotation.x = -Math.PI / 2; d = [0.2, 1.4, 1.0]; }
      if (def.cat === 'ram') { pivot.rotation.set(0, Math.PI / 2, Math.PI / 2); d = [0.4, 0.6, 1.5]; }
      if (def.cat === 'mb') { pivot.rotation.y = 0; d = [0.2, 0.4, 1.6]; }
      if (def.cat === 'gpu') { pivot.rotation.x = -0.3; d = [0.4, -0.6, 1.4]; }
      if (def.cat === 'storage' && def.type === 'm2') { pivot.rotation.x = -Math.PI / 2.4; d = [0.1, 0.8, 1.4]; }
      if (def.cat === 'cooler') { pivot.rotation.x = -Math.PI / 2; d = [1.2, 0.8, 1.4]; }
      const dir = new THREE.Vector3(d[0], d[1], d[2]).normalize();
      this.cam.position.copy(dir.multiplyScalar(rad * 2.3));
      this.cam.lookAt(0, 0, 0);
      this.renderer.render(this.scene, this.cam);
      const url = this.renderer.domElement.toDataURL('image/png');
      this.scene.remove(pivot);
      this.cache[job.defId] = url;
      job.cb(url);
    } catch (e) { console.warn('Thumb', job.defId, e); job.cb(null); }
    setTimeout(() => this.pump(), 16);
  },
};

// ------------------------------------------------------------ Bildschirm-Overlay
const OS = {
  cur: null, root: null, area: null, wm: null, popTimer: 0,
  W: 1280, H: 720,

  // Monitor-Texturen
  changed(pc) {
    if (this.cur && this.cur.pc === pc) this.render();
    this.drawMonitor(pc);
    if (Workbench.active && Workbench.pc === pc) { Workbench.view.updatePowerVisuals(); UI.benchRefresh(); }
    else { const v = Game.viewOf && Game.viewOf(pc); if (v) v.updatePowerVisuals(); }
  },
  benchPC() { const sp = World.spots.bench; return sp && sp.holds && sp.holds.type === 'pc' ? Game.s.pcs[sp.holds.data.pcUid] : null; },
  drawMonitor(pc) {
    if (pc && pc !== this.benchPC()) return;
    const S = World.screens.bench; if (!S) return;
    const g = S.ctx, w = S.w, hh = S.h;
    pc = this.benchPC();
    World.benchMonitor.userData.led.material = pc && pc.rt.on ? MAT.ledWhite : MAT.ledAmber;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, hh);
    if (!pc || !pc.rt.on) { S.tex.needsUpdate = true; return; }
    const ph = pc.rt.phase;
    const txt = (s, x, y, size, col, font) => { g.fillStyle = col || '#ddd'; g.font = (size || 16) + 'px ' + (font || 'JetBrains Mono, monospace'); g.fillText(s, x, y); };
    if (ph === 'nosignal') {
      g.fillStyle = 'rgba(40,40,40,0.9)'; g.fillRect(w / 2 - 90, hh / 2 - 22, 180, 44);
      txt('Kein Signal', w / 2 - 54, hh / 2 + 6, 18, '#ddd', 'Inter, Arial');
    } else if (ph === 'post' || ph === 'cmoserr' || ph === 'fanerr' || ph === 'noboot' || ph === 'ocerr') {
      const mbD = PCSim.D(pc.slots.mb);
      txt((mbD ? Cat.brandName(mbD) : '').toUpperCase(), 30, 60, 34, '#e8e8e8', 'Chakra Petch, Arial');
      const lines = this.postLines(pc);
      lines.forEach((l, i) => txt(l, 30, 110 + i * 22, 15, '#cfcfcf'));
      if (ph !== 'post') txt(ph === 'noboot' ? 'Kein Startgerät gefunden!' : ph === 'cmoserr' ? 'CMOS Checksum Error – F1' : ph === 'ocerr' ? 'Übertaktung fehlgeschlagen – F1' : 'CPU Fan Error! – F1', 30, 300, 17, '#ff6b5a');
    } else if (ph === 'bios') {
      g.fillStyle = '#10161f'; g.fillRect(0, 0, w, hh);
      g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, 40); txt('UEFI BIOS', 16, 27, 18, '#fff', 'Chakra Petch, Arial');
      g.fillStyle = '#1b2430'; for (let i = 0; i < 5; i++) g.fillRect(20, 60 + i * 50, w - 40, 36);
    } else if (ph === 'booting') {
      g.fillStyle = '#05080f'; g.fillRect(0, 0, w, hh);
      this.drawLogo(g, w / 2 - 30, hh / 2 - 50, 60);
      const t = Date.now() / 200;
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.7 * ((i + t) % 5) / 5) + ')'; g.beginPath(); g.arc(w / 2 - 24 + i * 12, hh / 2 + 40, 3, 0, 7); g.fill(); }
    } else if (ph === 'desktop') {
      this.drawDesktopThumb(g, w, hh, pc);
    } else if (ph === 'bsod') {
      g.fillStyle = '#1a5fb4'; g.fillRect(0, 0, w, hh);
      txt(':(', 40, 120, 80, '#fff', 'Inter, Arial');
      txt('Auf dem PC ist ein Problem aufgetreten.', 40, 180, 20, '#fff', 'Inter, Arial');
      txt('Stoppcode: ' + (pc.rt.stop || ''), 40, 230, 15, '#fff', 'Inter, Arial');
    } else if (ph === 'ransom') {
      g.fillStyle = '#5a0b0b'; g.fillRect(0, 0, w, hh); txt('IHRE DATEIEN WURDEN', 40, 120, 30, '#fff', 'Chakra Petch'); txt('VERSCHLÜSSELT!', 40, 160, 30, '#ffd166', 'Chakra Petch');
    } else if (ph === 'diag' || ph === 'install' || ph === 'bootmenu') {
      g.fillStyle = ph === 'install' ? '#0d2a4f' : '#0b0f0c'; g.fillRect(0, 0, w, hh);
      txt(ph === 'install' ? 'Fenster 11 Setup' : ph === 'diag' ? 'DIAGNOSE-STICK v3' : 'Boot-Menü', 30, 50, 22, ph === 'diag' ? '#7CFC9A' : '#fff');
    }
    if (pc.rt.post && pc.rt.post.artifacts && ph !== 'off') {
      for (let i = 0; i < 14; i++) { g.fillStyle = ['#f0f', '#0f0', '#0ff', '#ff0'][i % 4]; g.fillRect(Math.random() * w, Math.random() * hh, U.rand(20, 120), 2); }
    }
    S.tex.needsUpdate = true;
  },
  drawLogo(g, x, y, s) {
    const gr = g.createLinearGradient(x, y, x + s, y + s); gr.addColorStop(0, '#3d8bff'); gr.addColorStop(1, '#1b4fd6');
    g.fillStyle = gr; this.rr(g, x, y, s, s, s * 0.18); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.92)';
    const m = s * 0.16, gap = s * 0.06, q = (s - 2 * m - gap) / 2;
    g.fillRect(x + m, y + m, q, q); g.fillRect(x + m + q + gap, y + m, q, q); g.fillRect(x + m, y + m + q + gap, q, q); g.fillRect(x + m + q + gap, y + m + q + gap, q, q);
  },
  rr(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); },
  drawDesktopThumb(g, w, hh, pc) {
    const gr = g.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#1d3b78'); gr.addColorStop(1, '#5c8fd6');
    g.fillStyle = gr; g.fillRect(0, 0, w, hh);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(w * 0.7, hh * 0.35, 120, 0, 7); g.fill();
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; this.rr(g, 14, 14 + i * 54, 34, 34, 6); g.fill(); }
    g.fillStyle = 'rgba(20,24,32,0.85)'; g.fillRect(0, hh - 30, w, 30);
    this.drawLogo(g, w / 2 - 11, hh - 26, 22);
    const os = pc && pc.slots ? (PCSim.bootDrive(pc) || {}).part : null;
    if (os && os.os && os.os.viruses && os.os.viruses.some(v => v.kind === 'adware' && v.active)) {
      for (let i = 0; i < 3; i++) { g.fillStyle = '#fff'; g.fillRect(80 + i * 140, 50 + i * 50, 200, 110); g.fillStyle = '#e8232a'; g.fillRect(80 + i * 140, 50 + i * 50, 200, 22); }
    }
    if (this.cur && this.cur.pc === pc && this.wm) {
      this.wm.wins.forEach((wd, i) => { g.fillStyle = 'rgba(245,246,248,0.96)'; g.fillRect(120 + i * 30, 60 + i * 24, 360, 220); g.fillStyle = '#e3e7ee'; g.fillRect(120 + i * 30, 60 + i * 24, 360, 22); });
    }
  },
  drawOffice() {
    const S = World.screens.office; if (!S) return;
    const g = S.ctx;
    this.drawDesktopThumb(g, S.w, S.h, { rt: {} });
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.font = '600 15px Inter, Arial';
    const unread = Game.s ? Game.s.mails.filter(m => !m.read).length : 0;
    g.fillText(Game.s ? U.clock(Game.s.time.min) : '', S.w - 58, S.h - 10);
    if (unread) { g.fillStyle = '#e8432a'; g.beginPath(); g.arc(40, 30, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 13px Inter'; g.fillText(String(unread), 36, 35); }
    S.tex.needsUpdate = true;
  },

  postLines(pc) {
    const cpu = PCSim.D(PCSim.get(pc, 'cpu')); const ri = PCSim.ramInfo(pc);
    const lines = [
      'UEFI-BIOS v' + (2.1 + (U.hash(pc.uid) % 7) / 10).toFixed(1) + '   (c) Mainboard-Hersteller',
      'CPU: ' + (cpu ? Cat.fullName(cpu) : '–') + (cpu ? ' @ ' + String(cpu.base).replace('.', ',') + ' GHz' : ''),
      'Arbeitsspeicher: ' + ri.gb + ' GB ' + ri.type + '-' + ri.speed + (ri.dual ? ' Dual-Channel' : ri.sticks.length ? ' Single-Channel' : ''),
    ];
    for (const d of PCSim.drives(pc)) if (d.visible) lines.push((d.slot.startsWith('m2') ? 'NVMe: ' : 'SATA: ') + Cat.fullName(d.def));
    lines.push('', 'ENTF = BIOS-Setup    F8 = Boot-Menü');
    return lines;
  },

  // ------------------------------------------------------------ Overlay öffnen/schließen
  openCustomer(pc) { this.show('customer', pc); },
  openOffice() { this.show('office', null); },
  show(kind, pc) {
    if (this.cur) this.close(true);
    this.prevMode = Main.mode;
    this.cur = { kind, pc };
    Player.setActive(false); Player.unlock();
    Main.setMode('screen');
    const root = h('div', { class: 'scr', id: 'screen' });
    const bez = h('div', { class: 'scr-bezel' });
    const area = h('div', { class: 'scr-area' });
    bez.appendChild(area); root.appendChild(bez);
    const bar = h('div', { class: 'scr-bar' },
      h('button', { class: 'btn ghost', onclick: () => this.close() }, kind === 'office' ? '← Zurück in die Garage (Esc)' : '← Zurück zur Werkbank (Esc)'),
      h('span', { class: 'scr-hint', id: 'scrHint' }, kind === 'office' ? 'Dein Büro-PC' : 'Kunden-PC: ' + (pc ? pc.name : '')));
    root.appendChild(bar);
    document.getElementById('ui').appendChild(root);
    this.root = root; this.area = area;
    this.fit();
    this.wm = { wins: [], z: 10 };
    setTimeout(() => root.classList.add('on'), 16);
    Sfx.play('ui');
    this.render();
  },
  fit() {
    if (!this.area) return;
    const s = Math.min((innerWidth * 0.94) / this.W, (innerHeight - 90) / this.H);
    this.area.style.transform = 'scale(' + s + ')';
    this.area.parentElement.style.width = (this.W * s + 28) + 'px';
    this.area.parentElement.style.height = (this.H * s + 28) + 'px';
  },
  close(silent) {
    if (!this.cur) return;
    const kind = this.cur.kind;
    if (this.root) this.root.remove();
    this.root = null; this.area = null; this.cur = null; this.wm = null;
    if (silent) return;
    if (kind === 'customer' && Workbench.active) Main.setMode('bench');
    else { Main.setMode('fp'); Player.setActive(true); Player.lock(); }
    Game.autosave();
  },
  key(e) {
    if (!this.cur) return false;
    if (e.code === 'Escape') { this.close(); return true; }
    const pc = this.cur.pc;
    if (this.cur.kind === 'customer' && pc && pc.rt.on) {
      const ph = pc.rt.phase;
      if (e.code === 'Delete' && (ph === 'post' || ph === 'booting' || ph === 'noboot' || ph === 'cmoserr' || ph === 'fanerr' || ph === 'ocerr')) { this.goBios(pc); return true; }
      if (e.code === 'F8' && (ph === 'post' || ph === 'noboot')) { this.setPhase(pc, 'bootmenu'); return true; }
      if (e.code === 'F1' && (ph === 'cmoserr' || ph === 'fanerr' || ph === 'ocerr')) { this.continueBoot(pc, ph); return true; }
    }
    return false;
  },
  setPhase(pc, ph) { pc.rt.phase = ph; pc.rt.pt = 0; this.changed(pc); },

  // ------------------------------------------------------------ Ablauf beim Starten (wird jede Frame aufgerufen)
  tick(dt) {
    for (const pc of Object.values(Game.s.pcs)) {
      if (!pc.rt || !pc.rt.on) continue;
      Power.tick(pc, dt);
      if (!pc.rt.on) continue;
      pc.rt.pt = (pc.rt.pt || 0) + dt;
      const ph = pc.rt.phase;
      if (ph === 'post' && pc.rt.toBios) { pc.rt.toBios = false; this.goBios(pc); }
      else if (ph === 'post' && pc.rt.pt > 3.2) this.afterPost(pc);
      else if (ph === 'booting' && pc.rt.pt > (this.slowDrive(pc) ? 6.5 : 2.6)) this.finishBoot(pc);
      else if (ph === 'bsod' && pc.rt.pt > 6) Power.restart(pc);
    }
    if (this.cur && this.cur.kind === 'customer') {
      const pc = this.cur.pc;
      if (pc.rt.phase === 'desktop') this.desktopTick(pc, dt);
      this.liveTick(dt);
    }
    if (this.cur && this.cur.kind === 'office') this.liveTick(dt);
    this._mt = (this._mt || 0) + dt;
    if (this._mt > 0.5) { this._mt = 0; const b = this.benchPC(); if (b && b.rt.on) this.drawMonitor(b); this.drawOffice(); }
  },
  slowDrive(pc) { const bd = PCSim.bootDrive(pc); if (!bd) return false; return CATALOG[bd.part.def].type === 'hdd' || bd.part.smart === 'bad'; },
  afterPost(pc) { this.continueBoot(pc); },
  continueBoot(pc, from) {
    if (from === 'cmoserr') pc.rt.cmosSeen = true;
    if (from === 'fanerr') pc.rt.fanSeen = true;
    if (from === 'ocerr') pc.rt.ocSeen = true;
    const post = pc.rt.post;
    if (post.warnings.includes('ocfail') && !pc.rt.ocSeen) { this.setPhase(pc, 'ocerr'); return; }
    if (post.warnings.includes('cmos') && !pc.rt.cmosSeen) { this.setPhase(pc, 'cmoserr'); return; }
    if (post.warnings.includes('cpufan') && !pc.rt.fanSeen) { this.setPhase(pc, 'fanerr'); return; }
    if (pc.rt.bootFrom) { const b = pc.rt.bootFrom; pc.rt.bootFrom = null; this.setPhase(pc, b); return; }
    const bd = PCSim.bootDrive(pc);
    if (!bd) { this.setPhase(pc, 'noboot'); return; }
    this.setPhase(pc, 'booting');
  },
  finishBoot(pc) {
    const bd = PCSim.bootDrive(pc);
    if (!bd) { this.setPhase(pc, 'noboot'); return; }
    if (bd.part.os.ransom) { this.setPhase(pc, 'ransom'); return; }
    pc.rt.killed = [];
    pc.rt.popT = 4;
    Sfx.play('boot');
    this.setPhase(pc, 'desktop');
    Bus.emit('os:desktop', pc);
  },
  bsod(pc, code) {
    pc.rt.stop = code; Sfx.play('error');
    if (this.cur && this.cur.pc === pc) this.wm = { wins: [], z: 10 };
    this.setPhase(pc, 'bsod');
    Bus.emit('crash', pc, 'bsod');
  },
  goBios(pc) { const mb = PCSim.mbPart(pc); pc.rt.biosBak = mb ? U.deepCopy(mb.bios) : null; this.setPhase(pc, 'bios'); pc.rt.biosTab = 'main'; },

  // ------------------------------------------------------------ Rendern
  render() {
    if (!this.cur || !this.area) return;
    const a = this.area; a.innerHTML = '';
    a.className = 'scr-area';
    if (this.cur.kind === 'office') { this.renderDesktop(a, null); return; }
    const pc = this.cur.pc;
    if (!pc.rt.on) {
      a.classList.add('black');
      a.appendChild(h('div', { class: 'osd' }, pc.rt.crashed ? 'Kein Signal – der PC ist ausgegangen' : 'Kein Signal'));
      return;
    }
    const ph = pc.rt.phase;
    const fn = { nosignal: 'rNoSignal', post: 'rPost', cmoserr: 'rPost', fanerr: 'rPost', ocerr: 'rPost', noboot: 'rPost', bios: 'rBios', bootmenu: 'rBootMenu', booting: 'rBooting', desktop: 'rDesktopC', bsod: 'rBsod', ransom: 'rRansom', diag: 'rDiag', install: 'rInstall' }[ph];
    if (fn) this[fn](a, pc);
    if (pc.rt.post && pc.rt.post.artifacts) a.appendChild(h('div', { class: 'artifacts' }));
  },
  rNoSignal(a) { a.classList.add('black'); a.appendChild(h('div', { class: 'osd' }, 'Kein Signal')); },
  rPost(a, pc) {
    a.classList.add('post');
    const mbD = PCSim.D(pc.slots.mb);
    a.appendChild(h('div', { class: 'post-logo' }, mbD ? Cat.brandName(mbD).toUpperCase() : ''));
    const box = h('pre', { class: 'post-text' }, this.postLines(pc).join('\n'));
    a.appendChild(box);
    const ph = pc.rt.phase;
    if (ph === 'cmoserr') a.appendChild(h('div', { class: 'post-err' }, 'CMOS Checksum Error – Standardwerte geladen.\nCMOS-Datum/Uhrzeit nicht gesetzt.\n\nF1: Weiter    ENTF: BIOS-Setup'));
    if (ph === 'ocerr') a.appendChild(h('div', { class: 'post-err' }, 'Übertaktung fehlgeschlagen!\nMit den eingestellten Werten konnte der PC nicht starten.\nDas Mainboard hat die Standardwerte geladen.\n\nF1: Weiter    ENTF: BIOS-Setup'));
    if (ph === 'fanerr') a.appendChild(h('div', { class: 'post-err' }, 'CPU Fan Error!\nDer CPU-Lüfter dreht nicht.\n\nF1: Trotzdem fortfahren'));
    if (ph === 'noboot') a.appendChild(h('div', { class: 'post-err' }, 'Kein Startgerät gefunden.\nStartmedium einlegen und neu starten,\noder F8 für das Boot-Menü drücken.'));
    const btns = h('div', { class: 'post-btns' });
    btns.appendChild(h('button', { class: 'pbtn', onclick: () => this.goBios(pc) }, 'ENTF  BIOS-Setup'));
    if (ph === 'post' || ph === 'noboot') btns.appendChild(h('button', { class: 'pbtn', onclick: () => this.setPhase(pc, 'bootmenu') }, 'F8  Boot-Menü'));
    if (ph === 'cmoserr' || ph === 'fanerr' || ph === 'ocerr') btns.appendChild(h('button', { class: 'pbtn', onclick: () => this.continueBoot(pc, ph) }, 'F1  Weiter'));
    a.appendChild(btns);
  },
  rBooting(a) {
    a.classList.add('booting');
    a.appendChild(h('div', { class: 'fx-logo big' }));
    a.appendChild(h('div', { class: 'spinner' }, h('i'), h('i'), h('i'), h('i'), h('i')));
  },
  rBsod(a, pc) {
    a.classList.add('bsod');
    a.appendChild(h('div', { class: 'bsod-face' }, ':('));
    a.appendChild(h('div', { class: 'bsod-txt' }, 'Auf dem PC ist ein Problem aufgetreten, und er muss neu gestartet werden. Es werden einige Fehlerinformationen gesammelt, und dann wird ein Neustart für Sie ausgeführt.'));
    a.appendChild(h('div', { class: 'bsod-pct' }, '42 % abgeschlossen'));
    a.appendChild(h('div', { class: 'bsod-code' }, 'Stoppcode: ' + (pc.rt.stop || 'UNKNOWN')));
  },
  rRansom(a, pc) {
    a.classList.add('ransom');
    a.appendChild(h('div', { class: 'ransom-box' },
      h('div', { class: 'ransom-title' }, '🔒 IHRE DATEIEN WURDEN VERSCHLÜSSELT'),
      h('p', {}, 'Alle Fotos, Dokumente und Videos auf diesem Computer sind verschlüsselt. Zahlen Sie 0,5 Bitcoin innerhalb von 72 Stunden, sonst werden die Daten gelöscht.'),
      h('p', { class: 'dim' }, 'Werkstatt-Tipp: Niemals zahlen. Ausschalten, vom Installations-Stick starten und Fenster neu installieren. Die Daten des Kunden sind leider verloren, wenn kein Backup existiert.'),
      h('div', { class: 'ransom-timer' }, '71:59:13')));
  },
  rBootMenu(a, pc) {
    a.classList.add('bootmenu');
    const box = h('div', { class: 'bm-box' }, h('div', { class: 'bm-title' }, 'Bitte Startgerät auswählen:'));
    const opts = [];
    for (const d of PCSim.drives(pc)) if (d.visible) opts.push({ label: (d.slot.startsWith('m2') ? 'NVMe: ' : 'SATA: ') + Cat.fullName(d.def) + (d.part.os && d.part.os.installed ? '  (Fenster 11)' : '  (leer)'), go: () => { pc.rt.bootOnce = d.slot; this.bootSlot(pc, d.slot); } });
    if (Game.s.tools.usbInstall) opts.push({ label: 'USB: Fenster-11-Installationsstick', go: () => this.setPhase(pc, 'install') });
    if (Game.s.tools.usbDiag) opts.push({ label: 'USB: Diagnose-Stick', go: () => { pc.rt.diag = { tool: null }; this.setPhase(pc, 'diag'); } });
    opts.push({ label: 'UEFI-BIOS-Setup', go: () => this.goBios(pc) });
    for (const o of opts) box.appendChild(h('button', { class: 'bm-opt', onclick: o.go }, o.label));
    box.appendChild(h('div', { class: 'bm-hint' }, '↑↓ auswählen · Enter starten (oder anklicken)'));
    a.appendChild(box);
  },
  bootSlot(pc, slot) {
    const p = PCSim.P(PCSim.get(pc, slot));
    if (!p || !p.os || !p.os.installed) { this.setPhase(pc, 'noboot'); return; }
    const mb = PCSim.mbPart(pc); const prev = mb.bios.boot; mb.bios.boot = slot;
    this.setPhase(pc, 'booting');
    mb.bios.boot = prev || slot;
  },

  // ------------------------------------------------------------ BIOS
  rBios(a, pc) {
    a.classList.add('bios');
    const mb = PCSim.mbPart(pc); const mbD = CATALOG[mb.def];
    const tab = pc.rt.biosTab || 'main';
    const top = h('div', { class: 'bios-top' }, h('b', {}, 'UEFI BIOS Utility'), h('span', {}, Cat.fullName(mbD)), h('span', { class: 'bios-clock' }, mb.bios.timeOk ? U.WD[(Game.s.time.day - 1) % 7] + '  ' + U.clock(Game.s.time.min) : '01.01.2020  00:00'));
    a.appendChild(top);
    const tabs = h('div', { class: 'bios-tabs' });
    [['main', 'Übersicht'], ['set', 'Einstellungen'], ['oc', 'Übertakten'], ['boot', 'Boot'], ['exit', 'Speichern & Beenden']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'bios-tab' + (tab === k ? ' on' : ''), onclick: () => { pc.rt.biosTab = k; this.render(); } }, l)));
    a.appendChild(tabs);
    const body = h('div', { class: 'bios-body' });
    a.appendChild(body);
    const row = (k, v, cls) => h('div', { class: 'bios-row ' + (cls || '') }, h('span', {}, k), h('b', {}, v));
    const cpu = PCSim.D(PCSim.get(pc, 'cpu')); const ri = PCSim.ramInfo(pc);
    const th = PCSim.thermals(pc, 0.05);
    const cool = PCSim.P(PCSim.get(pc, 'cooler'));
    const fanRpm = cool && PCSim.cable(pc, 'cpuFan') && !cool.fanDead ? (900 + U.hash(pc.uid) % 400) + ' U/min' : 'N/A';
    if (tab === 'main') {
      body.appendChild(row('Prozessor', cpu ? Cat.fullName(cpu) : '–'));
      body.appendChild(row('Arbeitsspeicher', ri.gb + ' GB ' + ri.type + '-' + ri.speed + ' MT/s' + (ri.sticks.length ? (ri.dual ? ' (Dual-Channel)' : ' (Single-Channel)') : '')));
      ri.sticks.forEach(r => body.appendChild(row('   DIMM ' + SLOTS['ram' + r.i].label.replace('RAM-Slot ', ''), Cat.fullName(CATALOG[r.p.def]), 'sub')));
      for (const d of PCSim.drives(pc)) body.appendChild(row(d.slot.startsWith('m2') ? 'M.2-Laufwerk' : 'SATA-Port ' + (+d.slot.slice(-1) + 1), d.visible ? Cat.fullName(d.def) : 'nicht erkannt', d.visible ? '' : 'warn'));
      body.appendChild(row('CPU-Temperatur', th.cpuT + ' °C', th.cpuT > 80 ? 'warn' : ''));
      body.appendChild(row('CPU-Lüfter', fanRpm, fanRpm === 'N/A' ? 'warn' : ''));
      body.appendChild(row('CMOS-Batterie', PCSim.cmosOk(pc) ? 'OK (3,0 V)' : 'leer (2,1 V)', PCSim.cmosOk(pc) ? '' : 'warn'));
    } else if (tab === 'set') {
      const rated = ri.rated, jed = MEM_JEDEC[ri.type] || rated;
      const xmpName = cpu && cpu.brand === 'amd' ? 'EXPO' : 'XMP';
      const x = h('div', { class: 'bios-row' }, h('span', {}, 'Speicherprofil (' + xmpName + ')'),
        h('button', { class: 'bios-toggle' + (mb.bios.xmp ? ' on' : ''), onclick: () => { mb.bios.xmp = !mb.bios.xmp; mb.bios.dirty = true; this.render(); } }, mb.bios.xmp ? 'Aktiviert (' + rated + ' MT/s)' : 'Aus (' + Math.min(rated, jed) + ' MT/s)'));
      body.appendChild(x);
      body.appendChild(h('div', { class: 'bios-help' }, 'Mit ' + xmpName + ' läuft der Arbeitsspeicher mit seiner vollen Geschwindigkeit. Ohne Profil nur mit dem langsamen Standardtakt.'));
      body.appendChild(h('div', { class: 'bios-row' }, h('span', {}, 'Datum & Uhrzeit'), h('button', { class: 'bios-toggle' + (mb.bios.timeOk ? ' on' : ''), onclick: () => { mb.bios.timeOk = true; mb.bios.dirty = true; this.render(); } }, mb.bios.timeOk ? 'Gestellt' : 'Jetzt synchronisieren')));
      body.appendChild(h('div', { class: 'bios-row' }, h('span', {}, 'CPU-Lüfter-Warnung'), h('b', {}, 'Aktiviert')));
      body.appendChild(h('div', { class: 'bios-help dim' }, 'Übertakten folgt in einem späteren Update.'));
    } else if (tab === 'oc') {
      this.biosOc(body, pc, mb, cpu, row);
    } else if (tab === 'boot') {
      const list = PCSim.drives(pc).filter(d => d.visible);
      body.appendChild(h('div', { class: 'bios-help' }, 'Startreihenfolge – das oberste Laufwerk mit Betriebssystem wird gestartet.'));
      const order = list.slice().sort((x, y) => (y.slot === mb.bios.boot) - (x.slot === mb.bios.boot));
      order.forEach((d, i) => body.appendChild(h('div', { class: 'bios-row' }, h('span', {}, (i + 1) + '. ' + Cat.fullName(d.def) + (d.part.os && d.part.os.installed ? '  · Fenster 11' : '  · kein System')),
        i === 0 ? h('b', {}, 'Startlaufwerk') : h('button', { class: 'bios-toggle', onclick: () => { mb.bios.boot = d.slot; mb.bios.dirty = true; this.render(); } }, 'Nach oben'))));
      if (!list.length) body.appendChild(row('Laufwerke', 'keine erkannt', 'warn'));
      body.appendChild(h('div', { class: 'bios-help' }, 'Einmalig von einem USB-Stick starten: F8 beim Einschalten (Boot-Menü).'));
    } else {
      body.appendChild(h('button', { class: 'bios-big', onclick: () => { mb.bios.saved = true; mb.bios.dirty = false; pc.rt.biosBak = null; if (PCSim.cmosOk(pc)) mb.bios.persist = true; UI.toast('BIOS-Einstellungen gespeichert.', 'good'); Bus.emit('bios:saved', pc); Power.restart(pc); } }, 'Änderungen speichern & neu starten (F10)'));
      body.appendChild(h('button', { class: 'bios-big ghost', onclick: () => { if (pc.rt.biosBak) { mb.bios = U.deepCopy(pc.rt.biosBak); pc.rt.biosBak = null; } this.continueBoot(pc, 'cmoserr'); } }, 'Ohne Speichern verlassen'));
      if (!PCSim.cmosOk(pc)) body.appendChild(h('div', { class: 'bios-help warn' }, 'Hinweis: Die CMOS-Batterie ist leer – Einstellungen gehen verloren, sobald der PC vom Strom getrennt wird.'));
    }
    a.appendChild(h('div', { class: 'bios-foot' }, 'F1 Hilfe · F10 Speichern · ESC zurück zur Werkbank'));
  },

  biosOc(body, pc, mb, cpu, row) {
    const sup = PCSim.ocSupport(pc);
    if (!sup.ok) { body.appendChild(row('CPU-Übertakten', 'nicht möglich', 'warn')); body.appendChild(h('div', { class: 'bios-help' }, sup.msg)); return; }
    const o = PCSim.ocDefaults(mb);
    const stock = PCSim.stockClock(cpu);
    if (!o.ghz) o.ghz = stock;
    const fmt = v => v.toFixed(1).replace('.', ',');
    const sign = n => (n > 0 ? '+' : '') + n;
    body.appendChild(h('div', { class: 'bios-row' }, h('span', {}, 'CPU-Übertaktung'),
      h('button', { class: 'bios-toggle' + (o.on ? ' on' : ''), onclick: () => { o.on = !o.on; if (!o.ghz) o.ghz = stock; mb.bios.dirty = true; this.render(); } }, o.on ? 'Manuell' : 'Standard (automatischer Boost)')));
    if (!o.on) {
      body.appendChild(h('div', { class: 'bios-help' }, 'Im Standardmodus taktet die CPU unter Volllast mit ' + fmt(stock) + ' GHz auf allen Kernen. Für mehr Leistung auf „Manuell“ stellen.'));
      body.appendChild(h('div', { class: 'bios-help dim' }, 'Undervolting: Mit „Manuell“ kannst du auch den Standardtakt mit weniger Spannung fahren – kühler und leiser, solange es stabil bleibt.'));
      return;
    }
    const clampG = v => Math.round(U.clamp(v, stock - 0.6, stock + 0.8) * 10) / 10;
    const clampV = v => Math.round(U.clamp(v, OC.vMin, OC.vMax) * 100) / 100;
    const step = (label, val, dec, inc, cls) => h('div', { class: 'bios-row ' + (cls || '') }, h('span', {}, label),
      h('div', { class: 'bios-step' }, h('button', { class: 'bios-toggle', onclick: dec }, '−'), h('b', {}, val), h('button', { class: 'bios-toggle', onclick: inc }, '+')));
    body.appendChild(step('All-Core-Takt (Standard ' + fmt(stock) + ' GHz)', fmt(o.ghz) + ' GHz', () => { o.ghz = clampG(o.ghz - 0.1); mb.bios.dirty = true; this.render(); }, () => { o.ghz = clampG(o.ghz + 0.1); mb.bios.dirty = true; this.render(); }));
    const zone = o.v > OC.vSafe + 0.001 ? 'danger' : o.v > OC.vWarn + 0.001 ? 'warn' : '';
    body.appendChild(step('CPU-Spannung (Vcore)', o.v.toFixed(2).replace('.', ',') + ' V', () => { o.v = clampV(o.v - 0.01); mb.bios.dirty = true; this.render(); }, () => { o.v = clampV(o.v + 0.01); mb.bios.dirty = true; this.render(); }, zone));
    const pos = (o.v - OC.vMin) / (OC.vMax - OC.vMin) * 100;
    body.appendChild(h('div', { class: 'bios-vbar' }, h('i', { class: 'z1' }), h('i', { class: 'z2' }), h('i', { class: 'z3' }), h('em', { style: { left: pos + '%' } })));
    const k = o.ghz / stock, heat = k * Math.pow(o.v / OC.vStock, 2);
    body.appendChild(h('div', { class: 'bios-help' }, 'Leistung ' + sign(Math.round((k - 1) * 100)) + ' % · Abwärme und Stromverbrauch ' + sign(Math.round((heat - 1) * 100)) + ' %'));
    body.appendChild(h('div', { class: 'bios-help' + (zone ? ' warn' : '') }, zone === 'danger'
      ? 'Über 1,40 V: Für den Dauerbetrieb zu hoch – das schadet der CPU auf Dauer, Kunden akzeptieren das nicht.'
      : zone === 'warn' ? 'Erhöhte Spannung: Jetzt ist gute Kühlung Pflicht.'
      : 'Tipp: Takt in 0,1-GHz-Schritten erhöhen und jedes Mal den Stresstest laufen lassen. Stürzt er ab: Spannung leicht erhöhen oder Takt senken.'));
    body.appendChild(h('button', { class: 'bios-big ghost', onclick: () => { o.on = false; o.ghz = stock; o.v = OC.vStock; mb.bios.dirty = true; this.render(); } }, 'Standardwerte laden (F5)'));
  },

  // ------------------------------------------------------------ Diagnose-Stick
  rDiag(a, pc) {
    a.classList.add('diag');
    const d = pc.rt.diag || (pc.rt.diag = {});
    a.appendChild(h('div', { class: 'diag-head' }, h('b', {}, 'DIAGNOSE-STICK v3'), h('span', {}, 'Werkstatt-Edition')));
    const side = h('div', { class: 'diag-side' });
    const main = h('div', { class: 'diag-main' });
    const tools = [['mem', 'Speichertest'], ['disk', 'Laufwerkstest (SMART)'], ['stress', 'Stresstest & Temperaturen'], ['clone', 'Laufwerk klonen'], ['info', 'Systeminfo']];
    tools.forEach(([k, l]) => side.appendChild(h('button', { class: 'diag-btn' + (d.tool === k ? ' on' : ''), onclick: () => { d.tool = k; this.render(); } }, l)));
    side.appendChild(h('button', { class: 'diag-btn', onclick: () => Power.restart(pc) }, '↻ Neustart'));
    side.appendChild(h('button', { class: 'diag-btn', onclick: () => Power.off(pc) }, '⏻ Ausschalten'));
    a.appendChild(h('div', { class: 'diag-wrap' }, side, main));
    const T = d.tool;
    if (!T) { main.appendChild(h('pre', {}, 'Willkommen.\n\nWähle links ein Werkzeug.\n\n· Speichertest findet defekte RAM-Riegel\n· Laufwerkstest zeigt den Zustand von SSDs/HDDs\n· Stresstest prüft Kühlung und Netzteil unter Volllast\n· Klonen kopiert System und Daten auf ein neues Laufwerk')); return; }
    if (T === 'mem') this.toolMem(main, pc, d);
    if (T === 'disk') this.toolDisk(main, pc);
    if (T === 'stress') this.toolStress(main, pc, 'diag');
    if (T === 'clone') this.toolClone(main, pc, d);
    if (T === 'info') this.toolInfo(main, pc);
  },
  toolMem(main, pc, d) {
    const ri = PCSim.ramInfo(pc);
    const st = pc.rt.apps.mem;
    if (!st) {
      main.appendChild(h('pre', {}, 'MemTest – prüft jeden RAM-Riegel einzeln.\nErkannt: ' + ri.sticks.length + ' Riegel, ' + ri.gb + ' GB'));
      main.appendChild(h('button', { class: 'diag-go', onclick: () => { pc.rt.apps.mem = { t: 0, dur: 9 }; this.render(); } }, 'Test starten'));
      return;
    }
    const pct = Math.min(100, Math.round(st.t / st.dur * 100));
    main.appendChild(h('pre', { id: 'memlog' }, 'Durchlauf 1/1 · ' + pct + ' %\n'));
    main.appendChild(h('div', { class: 'diag-bar' }, h('i', { style: { width: pct + '%' } })));
    if (pct >= 100) {
      const res = h('div', { class: 'diag-res' });
      for (const r of ri.sticks) {
        r.p.known = true;
        res.appendChild(h('div', { class: 'diag-line ' + (r.p.broken ? 'bad' : 'good') }, SLOTS['ram' + r.i].label + ': ' + Cat.fullName(CATALOG[r.p.def]) + ' → ' + (r.p.broken ? U.randi(37, 900) + ' Fehler gefunden ✖' : '0 Fehler ✔')));
      }
      main.appendChild(res);
      main.appendChild(h('button', { class: 'diag-go', onclick: () => { pc.rt.apps.mem = null; this.render(); } }, 'Erneut testen'));
      if (!st.done) { st.done = true; Bus.emit('tool:memtest', pc); }
    }
  },
  toolDisk(main, pc) {
    const list = PCSim.drives(pc);
    if (!list.length) { main.appendChild(h('pre', {}, 'Keine Laufwerke eingebaut.')); return; }
    for (const d of list) {
      const p = d.part; if (d.visible || p.smart !== 'dead') p.known = true;
      const s = !d.visible ? (p.smart === 'dead' ? 'Antwortet nicht – defekt' : 'Nicht erkannt (Kabel prüfen)') : p.smart === 'bad' ? 'KRITISCH – ' + U.randi(180, 900) + ' defekte Sektoren, bald Ausfall!' : p.smart === 'warn' ? 'Warnung – erste defekte Sektoren' : 'Gesund (100 %)';
      main.appendChild(h('div', { class: 'diag-line ' + (!d.visible || p.smart === 'bad' ? 'bad' : p.smart === 'warn' ? 'warn' : 'good') },
        Cat.fullName(d.def) + ' — ' + s + (p.os && p.os.installed ? ' · enthält Fenster 11' : '') + (p.data ? ' · Kundendaten' : '')));
    }
    Bus.emit('tool:disk', pc);
  },
  toolClone(main, pc, d) {
    const list = PCSim.drives(pc).filter(x => x.visible || x.part.smart === 'bad');
    const src = list.filter(x => x.part.os && x.part.os.installed);
    const st = pc.rt.apps.clone;
    if (st) {
      const pct = Math.min(100, Math.round(st.t / st.dur * 100));
      main.appendChild(h('pre', {}, 'Klone ' + Cat.fullName(st.src.def) + '\n   → ' + Cat.fullName(st.dst.def) + '\n\n' + pct + ' %'));
      main.appendChild(h('div', { class: 'diag-bar' }, h('i', { style: { width: pct + '%' } })));
      if (pct >= 100) {
        if (!st.done) { st.done = true; st.dst.part.os = U.deepCopy(st.src.part.os); st.dst.part.data = st.src.part.data; Bus.emit('tool:clone', pc, st.src.part, st.dst.part); }
        main.appendChild(h('div', { class: 'diag-line good' }, 'Fertig! System und Daten wurden kopiert. Stell im BIOS das neue Laufwerk als Startlaufwerk ein.'));
        main.appendChild(h('button', { class: 'diag-go', onclick: () => { pc.rt.apps.clone = null; this.render(); } }, 'OK'));
      }
      return;
    }
    if (!src.length) { main.appendChild(h('pre', {}, 'Kein Laufwerk mit System gefunden.')); return; }
    if (list.length < 2) { main.appendChild(h('pre', {}, 'Zum Klonen müssen zwei Laufwerke eingebaut sein:\ndas alte (Quelle) und ein neues (Ziel).')); return; }
    d.src = d.src && list.find(x => x.slot === d.src) ? d.src : src[0].slot;
    const targets = list.filter(x => x.slot !== d.src);
    d.dst = d.dst && targets.find(x => x.slot === d.dst) ? d.dst : targets[0].slot;
    const sel = (lbl, opts, val, set) => h('div', { class: 'diag-sel' }, h('span', {}, lbl), ...opts.map(o => h('button', { class: 'diag-btn sm' + (o.slot === val ? ' on' : ''), onclick: () => { set(o.slot); this.render(); } }, Cat.fullName(o.def))));
    main.appendChild(sel('Quelle:', src, d.src, v => d.src = v));
    main.appendChild(sel('Ziel:', targets, d.dst, v => d.dst = v));
    main.appendChild(h('div', { class: 'diag-line warn' }, 'Alle Daten auf dem Ziel werden überschrieben.'));
    main.appendChild(h('button', { class: 'diag-go', onclick: () => {
      const s = list.find(x => x.slot === d.src), t = list.find(x => x.slot === d.dst);
      pc.rt.apps.clone = { t: 0, dur: s.part.smart === 'bad' ? 16 : 10, src: s, dst: t }; this.render();
    } }, 'Klonen starten'));
  },
  toolInfo(main, pc) {
    const p = PCSim.perf(pc); const ri = p.ram;
    const lines = [
      'Mainboard:   ' + Cat.fullName(PCSim.D(pc.slots.mb)),
      'Prozessor:   ' + (p.cpuD ? Cat.fullName(p.cpuD) : '–'),
      'RAM:         ' + ri.gb + ' GB ' + ri.type + '-' + ri.speed + (ri.dual ? ' Dual' : ' Single') + '-Channel',
      'Grafik:      ' + (p.gD ? Cat.fullName(p.gD) : 'integriert'),
      'Netzteil:    ' + Cat.fullName(PCSim.D(pc.slots.psu)),
      'Leistung:    ca. ' + PCSim.powerDraw(pc, 1) + ' W unter Volllast',
    ];
    main.appendChild(h('pre', {}, lines.join('\n')));
  },
  toolStress(main, pc, ctx) {
    const st = pc.rt.apps.stress;
    if (!st) {
      main.appendChild(h('pre', { class: ctx === 'diag' ? '' : 'plain' }, 'Belastet CPU und Grafikkarte 30 Sekunden lang voll.\nZeigt Temperaturen und Stromverbrauch.\nStürzt der PC ab, stimmt etwas mit Kühlung, Netzteil oder RAM nicht.'));
      main.appendChild(h('button', { class: ctx === 'diag' ? 'diag-go' : 'fx-btn primary', onclick: () => { pc.rt.apps.stress = { t: 0, dur: 30, maxC: 0, maxG: 0, log: [] }; pc.rt.load = 1; this.render(); } }, 'Stresstest starten'));
      if (pc.lastTest) main.appendChild(h('div', { class: (ctx === 'diag' ? 'diag-line ' : 'fx-note ') + (pc.lastTest.ok ? 'good' : 'bad') }, 'Letzter Test: ' + (pc.lastTest.ok ? 'bestanden' : 'abgebrochen') + ' · CPU max ' + pc.lastTest.cpuT + ' °C · GPU max ' + pc.lastTest.gpuT + ' °C'));
      return;
    }
    const th = pc.rt.th || PCSim.thermals(pc, 1);
    const pct = Math.min(100, Math.round(st.t / st.dur * 100));
    const box = h('div', { class: 'stress-box' });
    box.appendChild(h('div', { class: 'stress-row' }, h('span', {}, 'CPU'), h('b', { class: th.cpuT > 90 ? 'hot' : '' }, (st.curC || 30) + ' °C')));
    box.appendChild(h('div', { class: 'stress-row' }, h('span', {}, 'GPU'), h('b', { class: th.gpuT > 85 ? 'hot' : '' }, (st.curG || 30) + ' °C')));
    box.appendChild(h('div', { class: 'stress-row' }, h('span', {}, 'Leistung'), h('b', {}, PCSim.powerDraw(pc, 1) + ' W / ' + PCSim.psuCapacity(pc) + ' W')));
    box.appendChild(h('div', { class: 'diag-bar' }, h('i', { style: { width: pct + '%' } })));
    main.appendChild(box);
    if (st.failed) {
      main.appendChild(h('div', { class: (ctx === 'diag' ? 'diag-line ' : 'fx-note ') + 'bad' }, 'Abgebrochen: Bildfehler bei Volllast – die Grafikkarten-Übertaktung ist nicht stabil.'));
      main.appendChild(h('button', { class: ctx === 'diag' ? 'diag-go' : 'fx-btn', onclick: () => { pc.rt.apps.stress = null; this.render(); OS.refreshApp('bm'); } }, 'OK'));
      return;
    }
    if (pct >= 100) {
      if (!st.done) { st.done = true; pc.rt.load = 0.05; pc.lastTest = { ok: true, cpuT: st.maxC, gpuT: st.maxG, day: Game.s.time.day, sig: PCSim.ocSig(pc) }; Bus.emit('tool:stress', pc, true); }
      main.appendChild(h('div', { class: (ctx === 'diag' ? 'diag-line ' : 'fx-note ') + 'good' }, 'Bestanden! Max. CPU ' + st.maxC + ' °C, max. GPU ' + st.maxG + ' °C.'));
      main.appendChild(h('button', { class: ctx === 'diag' ? 'diag-go' : 'fx-btn', onclick: () => { pc.rt.apps.stress = null; this.render(); } }, 'OK'));
    } else main.appendChild(h('button', { class: ctx === 'diag' ? 'diag-btn' : 'fx-btn', onclick: () => { pc.rt.apps.stress = null; pc.rt.load = 0.05; this.render(); } }, 'Abbrechen'));
  },
  // laufende Fortschrittsanzeigen
  liveTick(dt) {
    const pc = this.cur && this.cur.pc;
    this._lt = (this._lt || 0) + dt;
    const apps = pc && pc.rt.apps;
    let rerender = false;
    const running = new Set();
    if (apps) {
      for (const k of ['mem', 'clone', 'scan', 'install', 'driver', 'bench']) {
        const st = apps[k]; if (st && !st.done) { if (st.t < st.dur) st.t += dt; rerender = true; running.add(k); }
      }
      const s = apps.stress;
      if (s && !s.done && pc.rt.on) {
        s.t += dt;
        const th = pc.rt.th || PCSim.thermals(pc, 1);
        const ramp = Math.min(1, s.t / 8);
        s.curC = Math.round(U.lerp(38, th.cpuT, ramp)); s.curG = Math.round(U.lerp(36, th.gpuT, ramp));
        s.maxC = Math.max(s.maxC, s.curC); s.maxG = Math.max(s.maxG, s.curG);
        const ri = PCSim.ramInfo(pc);
        const goS = PCSim.gpuOc(pc);
        if (pc.rt.phase === 'desktop' && goS.state === 'artifact' && s.t > 8 && !s.failed) { s.failed = true; s.done = true; pc.rt.load = 0.05; pc.lastTest = { ok: false, cpuT: s.maxC, gpuT: s.maxG }; UI.toast('Stresstest abgebrochen: Bildfehler! Die Grafikkarten-Übertaktung ist zu hoch.', 'bad'); Sfx.play('error'); }
        if (ri.broken.length && s.t > 6 && !s.bsod) { s.bsod = true; pc.lastTest = { ok: false, cpuT: s.maxC, gpuT: s.maxG }; if (pc.rt.phase === 'desktop') { this.bsod(pc, 'MEMORY_MANAGEMENT'); return; } else { UI.toast('Stresstest: Rechenfehler entdeckt – vermutlich defekter Arbeitsspeicher!', 'bad'); } }
        rerender = true; running.add('stress');
      }
      if (s && !pc.rt.on && !s.done) { pc.lastTest = { ok: false, cpuT: s.maxC, gpuT: s.maxG }; }
    }
    if (rerender && this._lt > 0.25) {
      this._lt = 0;
      if (pc && pc.rt.phase === 'desktop') {
        const map = { av: ['scan'], drv: ['driver'], bm: ['bench', 'stress'] };
        this.refreshWins(w => (map[w.id] || []).some(k => running.has(k)));
      } else this.render();
    }
    if (this.cur && this.cur.kind === 'office' && this._lt > 1) { this._lt = 0; this.refreshClock(); }
  },

  // ------------------------------------------------------------ Installations-Stick
  rInstall(a, pc) {
    a.classList.add('install');
    const st = pc.rt.apps.install;
    const box = h('div', { class: 'inst-box' }, h('div', { class: 'fx-logo' }), h('h2', {}, 'Fenster 11 installieren'));
    a.appendChild(box);
    if (st) {
      const pct = Math.min(100, Math.round(st.t / st.dur * 100));
      box.appendChild(h('p', {}, pct < 100 ? 'Fenster wird installiert … bitte nicht ausschalten.' : 'Installation abgeschlossen.'));
      box.appendChild(h('div', { class: 'inst-bar' }, h('i', { style: { width: pct + '%' } })));
      if (pct >= 100) {
        if (!st.done) {
          st.done = true;
          const p = st.part; const hadData = p.data;
          p.os = Game.freshOS(); p.data = false; p.smartKnown = true;
          const mb = PCSim.mbPart(pc); mb.bios.boot = st.slot;
          Bus.emit('os:installed', pc, p, hadData);
        }
        box.appendChild(h('button', { class: 'fx-btn primary', onclick: () => Power.restart(pc) }, 'Jetzt neu starten'));
      }
      return;
    }
    const list = PCSim.drives(pc).filter(d => d.visible);
    if (!list.length) { box.appendChild(h('p', {}, 'Es wurde kein Laufwerk gefunden. Baue eine SSD ein und schließe sie an.')); return; }
    box.appendChild(h('p', {}, 'Wähle das Laufwerk für die Installation:'));
    for (const d of list) {
      const warn = d.part.os && d.part.os.installed;
      box.appendChild(h('button', { class: 'inst-opt', onclick: () => {
        const go = () => { pc.rt.apps.install = { t: 0, dur: d.def.type === 'hdd' ? 22 : 12, part: d.part, slot: d.slot }; this.render(); };
        if (warn || d.part.data) UI.confirm('Laufwerk löschen?', 'Auf ' + Cat.fullName(d.def) + ' ist bereits ein System' + (d.part.data ? ' mit Kundendaten (Fotos, Dokumente)' : '') + '. Alles darauf wird gelöscht.', 'Löschen & installieren', go);
        else go();
      } }, Cat.fullName(d.def) + (warn ? '  · enthält ein System' : '  · leer')));
    }
  },

  // ------------------------------------------------------------ Fenster-Desktop (Kunde & Büro)
  rDesktopC(a, pc) { this.renderDesktop(a, pc); },
  renderDesktop(a, pc) {
    a.classList.add('fx');
    const office = !pc;
    const desk = h('div', { class: 'fx-desk' });
    const icons = h('div', { class: 'fx-icons' });
    const apps = office ? OfficeApps.list() : CustApps.list(pc);
    for (const ap of apps) {
      const badge = ap.badge ? ap.badge() : 0;
      icons.appendChild(h('button', { class: 'fx-icon', onclick: () => this.openApp(ap, pc) },
        h('span', { class: 'fx-ico', style: { background: ap.color } }, ap.glyph, badge ? h('em', {}, String(badge)) : null), h('span', { class: 'fx-lbl' }, ap.name)));
    }
    desk.appendChild(icons);
    const wins = h('div', { class: 'fx-wins' }); desk.appendChild(wins);
    this.winsEl = wins;
    a.appendChild(desk);
    // Start-Knopf: beim Kunden-PC Menü mit Neustart und Neustart direkt ins BIOS
    const startBtn = h('div', { class: 'fx-start' + (pc ? ' click' : ''), title: pc ? 'Start: Neu starten / BIOS' : '' }, h('span', { class: 'fx-logo sm' }));
    if (pc) {
      // Stil direkt mitliefern: die style.css kann noch aus dem Browser-Zwischenspeicher kommen
      if (!document.getElementById('fx-smenu-css')) {
        const st = document.createElement('style'); st.id = 'fx-smenu-css';
        st.textContent = '.fx-start.click{cursor:pointer}.fx-start.click:hover{background:rgba(0,0,0,.08)}'
          + '.fx-smenu{position:absolute;left:10px;bottom:56px;width:330px;background:rgba(246,248,252,.97);border-radius:10px;box-shadow:0 12px 34px rgba(0,0,0,.35);padding:10px;z-index:50}'
          + '.fx-smenu-t{font-weight:700;font-size:13px;color:#55606e;margin:2px 6px 8px}'
          + '.fx-smenu button{display:block;width:100%;text-align:left;border:0;background:transparent;padding:10px 12px;border-radius:7px;font:600 15px var(--f-body);color:#1b1f24;cursor:pointer}'
          + '.fx-smenu button:hover{background:#dde6f3}'
          + '.fx-smenu-n{font-size:12px;color:#66707c;margin:8px 6px 2px;line-height:1.35}';
        document.head.appendChild(st);
      }
      const menu = h('div', { class: 'fx-smenu', style: { display: 'none' } },
        h('div', { class: 'fx-smenu-t' }, 'Ein/Aus'),
        h('button', { onclick: () => { menu.style.display = 'none'; Power.restart(pc); } }, '↻  Neu starten'),
        h('button', { onclick: () => { menu.style.display = 'none'; pc.rt.toBios = true; Power.restart(pc); } }, '⚙  Neu starten ins BIOS'),
        h('div', { class: 'fx-smenu-n' }, 'Ins BIOS kommst du auch, wenn du beim Starten ENTF drückst oder auf „ENTF BIOS-Setup“ klickst.'));
      startBtn.addEventListener('click', e => { e.stopPropagation(); menu.style.display = menu.style.display === 'none' ? 'block' : 'none'; });
      desk.addEventListener('mousedown', () => { menu.style.display = 'none'; });
      a.appendChild(menu);
    }
    const tb = h('div', { class: 'fx-task' },
      startBtn,
      h('div', { class: 'fx-tasks', id: 'fxTasks' }),
      h('div', { class: 'fx-tray' }, h('span', {}, '📶'), h('span', {}, '🔊'), h('span', { id: 'fxClock' }, U.clock(Game.s.time.min))));
    a.appendChild(tb);
    // Fenster neu einhängen
    for (const w of this.wm.wins) { wins.appendChild(w.el); }
    this.refreshTasks();
    if (!this.wm.wins.length && office && !this._officeOpened) { this._officeOpened = true; const ap = apps.find(x => x.id === (Game.s.mails.some(m => !m.read) ? 'mail' : 'jobs')); if (ap) this.openApp(ap, null); }
    if (pc && !this.wm.wins.length && !pc.rt.desktopShown) {
      pc.rt.desktopShown = true;
      const bd = PCSim.bootDrive(pc);
      if (bd && bd.part.os && bd.part.os.hijack) setTimeout(() => { const b = CustApps.list(pc).find(x => x.id === 'browser'); if (b && this.cur && this.cur.pc === pc) this.openApp(b, pc); }, 1200);
    }
  },
  refreshClock() { const c = document.getElementById('fxClock'); if (c) c.textContent = U.clock(Game.s.time.min); },
  refreshTasks() {
    const t = document.getElementById('fxTasks'); if (!t) return;
    t.innerHTML = '';
    for (const w of this.wm.wins) t.appendChild(h('button', { class: 'fx-tb' + (w.top ? ' on' : ''), onclick: () => this.focusWin(w) }, w.title.slice(0, 22)));
  },
  openApp(ap, pc) {
    const ex = this.wm.wins.find(w => w.id === ap.id);
    if (ex) { this.focusWin(ex); return; }
    const w = { id: ap.id, title: ap.name, ap, pc };
    const el = h('div', { class: 'fx-win' + (ap.wide ? ' wide' : '') + (ap.popup ? ' popup' : '') });
    const n = this.wm.wins.length;
    el.style.left = (ap.x != null ? ap.x : 150 + n * 34) + 'px'; el.style.top = (ap.y != null ? ap.y : 30 + n * 26) + 'px';
    if (ap.w) el.style.width = ap.w + 'px'; if (ap.h) el.style.height = ap.h + 'px';
    const bar = h('div', { class: 'fx-bar' }, h('span', { class: 'fx-bar-ico', style: { background: ap.color } }, ap.glyph), h('span', { class: 'fx-bar-t' }, ap.name),
      h('button', { class: 'fx-x', onclick: (e) => { e.stopPropagation(); this.closeWin(w); } }, '✕'));
    const body = h('div', { class: 'fx-body' });
    el.appendChild(bar); el.appendChild(body);
    w.el = el; w.body = body;
    el.addEventListener('mousedown', () => this.focusWin(w));
    this.drag(bar, el);
    this.wm.wins.push(w);
    if (this.winsEl) this.winsEl.appendChild(el);
    this.focusWin(w);
    this.renderWin(w);
    Sfx.play('ui');
    Bus.emit('app:open', ap.id, pc);
  },
  drag(bar, el) {
    bar.addEventListener('mousedown', e => {
      if (e.target.tagName === 'BUTTON') return;
      const s = this.area.getBoundingClientRect().width / this.W;
      const sx = e.clientX, sy = e.clientY, ox = parseFloat(el.style.left), oy = parseFloat(el.style.top);
      const mv = ev => { el.style.left = U.clamp(ox + (ev.clientX - sx) / s, -200, this.W - 120) + 'px'; el.style.top = U.clamp(oy + (ev.clientY - sy) / s, 0, this.H - 80) + 'px'; };
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    });
  },
  focusWin(w) {
    for (const x of this.wm.wins) x.top = false;
    w.top = true; w.el.style.zIndex = ++this.wm.z;
    this.refreshTasks();
  },
  closeWin(w) {
    const i = this.wm.wins.indexOf(w); if (i >= 0) this.wm.wins.splice(i, 1);
    w.el.remove(); this.refreshTasks();
    if (w.ap.onClose) w.ap.onClose(w);
  },
  renderWin(w) {
    const sc = w.body.scrollTop;
    w.body.innerHTML = '';
    try { w.ap.render(w.body, w.pc, w); } catch (e) { console.error(e); w.body.appendChild(h('pre', {}, 'Fehler: ' + e.message)); }
    w.body.scrollTop = sc;
  },
  refreshWins(filter) {
    if (!this.wm) return;
    for (const w of this.wm.wins) if (!filter || filter(w)) this.renderWin(w);
  },
  refreshApp(id) { if (!this.wm) return; const w = this.wm.wins.find(x => x.id === id); if (w) this.renderWin(w); },

  // Werbe-Popups von Adware
  desktopTick(pc, dt) {
    const bd = PCSim.bootDrive(pc); if (!bd || !bd.part.os) return;
    const ad = (bd.part.os.viruses || []).find(v => v.kind === 'adware' && v.active && !(pc.rt.killed || []).includes(v.proc));
    if (!ad) return;
    pc.rt.popT = (pc.rt.popT || 6) - dt;
    if (pc.rt.popT <= 0) { pc.rt.popT = U.rand(5, 11); this.spawnPopup(pc); }
  },
  spawnPopup(pc) {
    if (!this.wm || this.wm.wins.filter(w => w.ap.popup).length > 5) return;
    const ads = [
      ['🎉 Herzlichen Glückwunsch!', 'Sie sind der 1.000.000. Besucher! Holen Sie sich jetzt Ihr GRATIS-Smartphone!'],
      ['⚠ Ihr PC ist langsam!', '47 Probleme gefunden. Jetzt PC-TURBO 3000 für nur 49,99 € kaufen!'],
      ['💌 3 neue Nachrichten', 'Single-Frauen in Ihrer Nähe wollen Sie kennenlernen!'],
      ['💶 500 € Gutschein', 'Nur heute! Gutschein für den Elektro-Koloss einlösen!'],
      ['🔥 Kreuzfahrt gewonnen!', 'Geben Sie nur noch schnell Ihre Kontodaten ein …'],
    ];
    const a = U.pick(ads);
    const id = 'pop' + Math.random().toString(36).slice(2, 7);
    const ap = { id, name: a[0], glyph: '!', color: '#e8232a', popup: true, w: 330, x: U.randi(120, 860), y: U.randi(20, 380),
      render: (b) => {
        b.appendChild(h('div', { class: 'ad' }, h('p', {}, a[1]),
          h('button', { class: 'ad-btn', onclick: () => { this.spawnPopup(pc); this.spawnPopup(pc); Sfx.play('popup'); } }, 'JETZT ABHOLEN!')));
      } };
    this.openApp(ap, pc);
    Sfx.play('popup');
  },
};
window.addEventListener('resize', () => OS.fit());

// =====================================================================
//  Apps auf dem Kunden-PC
// =====================================================================
const SYS_PROCS = [
  ['System', 0.3, 12], ['Desktopfenster-Manager', 1.2, 84], ['Fenster-Explorer', 0.6, 96], ['Wächter-Schutzdienst', 0.4, 140], ['Audiodienst', 0.1, 22], ['Druckwarteschlange', 0, 10],
];
const CustApps = {
  os(pc) { const bd = PCSim.bootDrive(pc); return bd ? bd.part.os : null; },
  list(pc) {
    const os = this.os(pc);
    const L = [
      { id: 'av', name: 'Wächter Antivirus', glyph: '🛡', color: '#1f8f5f', render: (b, p, w) => this.av(b, p, w), w: 600 },
      { id: 'tm', name: 'Task-Manager', glyph: '📊', color: '#3a6fd8', render: (b, p, w) => this.tm(b, p, w), w: 620 },
      { id: 'sys', name: 'Systeminfo', glyph: 'ℹ', color: '#5b6b7d', render: (b, p) => this.sys(b, p), w: 560 },
      { id: 'drv', name: 'Treiber-Center', glyph: '⚙', color: '#7a4fd0', render: (b, p) => this.drv(b, p), w: 520 },
      { id: 'bm', name: 'BenchMax', glyph: '⏱', color: '#d9822b', render: (b, p, w) => this.bm(b, p, w), w: 620 },
      { id: 'browser', name: 'Browser', glyph: '🌐', color: '#2b8fd9', render: (b, p, w) => this.browser(b, p, w), w: 700, h: 480 },
      { id: 'files', name: 'Dateien', glyph: '📁', color: '#d9a92b', render: (b, p) => this.files(b, p), w: 560 },
    ];
    // TaktWerk nur, solange Übertakten Teil des Spiels ist – oder zum Zurücksetzen einer noch aktiven Übertaktung
    if ((!Story.ocOff && (Game.s.story.ch >= 3 || Game.s.story.flags.taktwerk)) || (pc && PCSim.gpuOc(pc).on)) L.splice(5, 0, { id: 'tw', name: 'TaktWerk', glyph: '🔥', color: '#c0392b', render: (b, p, w) => this.tw(b, p, w), w: 600 });
    if (Modding.unlocked()) L.splice(6, 0, { id: 'rgb', name: 'Lichtwerk', glyph: '💡', color: '#7b3fd1', render: (b, p, w) => this.rgb(b, p, w), w: 560 });
    if (os && os.viruses && os.viruses.some(v => v.kind === 'adware' && v.active)) L.push({ id: 'turbo', name: 'PC-TURBO 3000', glyph: '🚀', color: '#e8232a', render: (b) => { b.appendChild(h('div', { class: 'ad' }, h('p', {}, 'Ihr PC hat 1.337 Fehler! Jetzt die Vollversion kaufen!'), h('button', { class: 'ad-btn' }, 'KAUFEN 49,99 €'))); }, w: 360 });
    return L;
  },
  procs(pc) {
    const os = this.os(pc); const killed = pc.rt.killed || [];
    const out = SYS_PROCS.map(p => ({ name: p[0], cpu: p[1], ram: p[2], sys: true }));
    if (os) for (const v of os.viruses || []) if (v.active && v.proc && !killed.includes(v.proc)) out.push({ name: v.proc, cpu: v.kind === 'miner' ? 88 + U.randi(0, 9) : U.rand(0.5, 3).toFixed(1) * 1, ram: v.kind === 'miner' ? 1400 : 60, virus: v });
    const st = pc.rt.apps.stress; if (st && !st.done) out.push({ name: 'BenchMax-Stresstest', cpu: 99, ram: 800 });
    return out;
  },
  av(b, pc, w) {
    const os = this.os(pc); const st = pc.rt.apps.scan;
    const threats = (os.viruses || []).filter(v => v.active);
    const head = h('div', { class: 'av-head ' + (threats.length && st && st.done ? 'bad' : 'good') }, h('b', {}, st && st.done ? (st.found.filter(v => v.active).length ? 'Bedrohungen gefunden' : 'Keine Bedrohungen') : 'Schutz aktiv'), h('span', {}, 'Definitionen von heute'));
    b.appendChild(head);
    if (!st || (st.done && st.closed)) {
      b.appendChild(h('div', { class: 'fx-row' },
        h('button', { class: 'fx-btn primary', onclick: () => { pc.rt.apps.scan = { t: 0, dur: 7, kind: 'quick', found: [] }; OS.renderWin(w); } }, 'Schnellscan'),
        h('button', { class: 'fx-btn', onclick: () => { pc.rt.apps.scan = { t: 0, dur: 16, kind: 'full', found: [] }; OS.renderWin(w); } }, 'Vollständiger Scan')));
      b.appendChild(h('p', { class: 'fx-note' }, 'Der Schnellscan prüft die üblichen Orte. Der vollständige Scan findet auch gut versteckte Schädlinge.'));
      return;
    }
    if (!st.done) {
      const pct = Math.min(100, Math.round(st.t / st.dur * 100));
      const files = ['C:\\Fenster\\System32\\kernel.dll', 'C:\\Benutzer\\Downloads\\gutschein.exe', 'C:\\Programme\\Browser\\ext\\', 'C:\\Benutzer\\AppData\\Roaming\\', 'C:\\Fenster\\Temp\\upd.tmp'];
      b.appendChild(h('p', {}, (st.kind === 'quick' ? 'Schnellscan' : 'Vollständiger Scan') + ' läuft … ' + pct + ' %'));
      b.appendChild(h('div', { class: 'fx-bar-p' }, h('i', { style: { width: pct + '%' } })));
      b.appendChild(h('p', { class: 'fx-mono' }, files[Math.floor(st.t * 3) % files.length]));
      if (pct >= 100) {
        st.done = true;
        st.found = threats.filter(v => st.kind === 'full' || v.quick);
        Sfx.play(st.found.length ? 'error' : 'success');
        Bus.emit('av:scanned', pc, st);
        setTimeout(() => OS.renderWin(w), 10);
      }
      return;
    }
    const list = h('div', { class: 'av-list' });
    if (!st.found.length) list.appendChild(h('p', {}, '✔ Keine Bedrohungen gefunden.' + (st.kind === 'quick' && threats.length ? '' : '')));
    for (const v of st.found) {
      list.appendChild(h('div', { class: 'av-item ' + (v.active ? '' : 'done') }, h('div', {}, h('b', {}, v.name), h('div', { class: 'fx-mono' }, v.file)),
        v.active ? h('button', { class: 'fx-btn danger', onclick: () => { this.removeThreat(pc, v); OS.renderWin(w); } }, 'Entfernen') : h('span', { class: 'ok' }, 'entfernt ✔')));
    }
    b.appendChild(list);
    b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn', onclick: () => { st.closed = true; OS.renderWin(w); } }, 'Neuer Scan')));
  },
  removeThreat(pc, v) {
    const killed = pc.rt.killed || [];
    if (v.kind === 'ransom') { UI.toast('Die Dateien bleiben verschlüsselt – hier hilft nur Neuinstallation.', 'warn'); return; }
    if (v.proc && !killed.includes(v.proc) && (v.kind === 'miner' || v.kind === 'trojan')) {
      UI.dialog('Wächter Antivirus', '<p><b>Entfernen fehlgeschlagen.</b></p><p>Die Datei wird vom laufenden Prozess <code>' + U.esc(v.proc) + '</code> verwendet. Beende den Prozess im Task-Manager und versuche es erneut.</p>');
      Sfx.play('error'); return;
    }
    v.active = false;
    const os = this.os(pc);
    Sfx.play('success');
    UI.toast(v.name + ' entfernt.', 'good');
    if (v.kind === 'hijacker') UI.toast('Die Browser-Startseite ist aber noch verstellt – im Browser zurücksetzen.', 'info');
    if (v.kind === 'adware' && OS.wm) for (const w of OS.wm.wins.slice()) if (w.ap.popup) OS.closeWin(w);
    Bus.emit('virus:removed', pc, v);
  },
  tm(b, pc, w) {
    w.tab = w.tab || 'p';
    const tabs = h('div', { class: 'fx-tabs' });
    [['p', 'Prozesse'], ['l', 'Leistung'], ['a', 'Autostart']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'fx-tab' + (w.tab === k ? ' on' : ''), onclick: () => { w.tab = k; OS.renderWin(w); } }, l)));
    b.appendChild(tabs);
    const os = this.os(pc);
    if (w.tab === 'p') {
      const procs = this.procs(pc);
      const tot = Math.min(100, Math.round(U.sum(procs, p => +p.cpu)));
      const tbl = h('div', { class: 'tm-tbl' }, h('div', { class: 'tm-h' }, h('span', {}, 'Name'), h('span', {}, 'CPU ' + tot + ' %'), h('span', {}, 'RAM'), h('span', {})));
      for (const p of procs) {
        tbl.appendChild(h('div', { class: 'tm-r' + (p.cpu > 50 ? ' hot' : '') }, h('span', {}, p.name), h('span', {}, (+p.cpu).toFixed(1).replace('.', ',') + ' %'), h('span', {}, p.ram + ' MB'),
          h('button', { class: 'fx-btn sm', onclick: () => {
            if (p.sys) { if (p.name === 'System' || p.name === 'Desktopfenster-Manager') { OS.bsod(pc, 'CRITICAL_PROCESS_DIED'); return; } UI.toast('„' + p.name + '“ startet sofort wieder neu.', 'info'); return; }
            if (p.virus) { (pc.rt.killed = pc.rt.killed || []).push(p.virus.proc); Sfx.play('click'); UI.toast('Prozess ' + p.name + ' beendet.', 'info'); Bus.emit('proc:killed', pc, p.virus); }
            else if (p.name === 'BenchMax-Stresstest') { pc.rt.apps.stress = null; pc.rt.load = 0.05; }
            OS.renderWin(w);
          } }, 'Beenden')));
      }
      b.appendChild(tbl);
    } else if (w.tab === 'l') {
      const th = pc.rt.th || PCSim.thermals(pc, pc.rt.curLoad || 0.05);
      const load = Math.round((pc.rt.curLoad || 0.05) * 100);
      const ri = PCSim.ramInfo(pc);
      b.appendChild(h('div', { class: 'tm-perf' },
        this.gauge('CPU-Auslastung', load + ' %', load), this.gauge('CPU-Temperatur', th.cpuT + ' °C', th.cpuT), this.gauge('GPU-Temperatur', th.gpuT + ' °C', th.gpuT),
        this.gauge('Arbeitsspeicher', ri.gb + ' GB ' + ri.type + '-' + ri.speed, 40)));
      if (th.cpuT > 85) b.appendChild(h('p', { class: 'fx-note bad' }, 'Die CPU ist auffällig heiß. Kühler, Lüfter und Wärmeleitpaste prüfen – oder läuft ein Prozess mit sehr hoher Last?'));
    } else {
      const entries = [{ n: 'Wächter Antivirus', s: 'Aktiviert', v: null }, { n: 'Audio-Assistent', s: 'Aktiviert', v: null }];
      for (const v of os.viruses || []) if (v.active && v.auto) entries.push({ n: v.auto, s: v.autoOff ? 'Deaktiviert' : 'Aktiviert', v });
      const tbl = h('div', { class: 'tm-tbl' }, h('div', { class: 'tm-h' }, h('span', {}, 'Programm'), h('span', {}, 'Status'), h('span', {}), h('span', {})));
      for (const e of entries) tbl.appendChild(h('div', { class: 'tm-r' }, h('span', {}, e.n), h('span', {}, e.s), h('span', {}),
        e.v ? h('button', { class: 'fx-btn sm', onclick: () => { e.v.autoOff = !e.v.autoOff; OS.renderWin(w); } }, e.v.autoOff ? 'Aktivieren' : 'Deaktivieren') : h('span')));
      b.appendChild(tbl);
      b.appendChild(h('p', { class: 'fx-note' }, 'Unbekannte Einträge im Autostart sind oft Schadprogramme.'));
    }
  },
  gauge(label, val, pct) {
    return h('div', { class: 'gauge' }, h('span', {}, label), h('b', {}, val), h('div', { class: 'gbar' }, h('i', { style: { width: U.clamp(pct, 0, 100) + '%', background: pct > 85 ? '#e5484d' : pct > 70 ? '#f2a33a' : '#3fbf7f' } })));
  },
  sys(b, pc) {
    const p = PCSim.perf(pc); const ri = p.ram;
    const mbD = PCSim.D(pc.slots.mb);
    const rows = [
      ['Betriebssystem', 'Fenster 11 Home'], ['Mainboard', Cat.fullName(mbD)], ['Prozessor', p.cpuD ? Cat.fullName(p.cpuD) + ' (' + p.cpuD.cores + ' Kerne)' : '–'],
      ['Arbeitsspeicher', ri.gb + ' GB ' + ri.type + '-' + ri.speed + ' · ' + (ri.dual ? 'Dual-Channel' : 'Single-Channel') + (ri.speed < ri.rated ? ' · XMP/EXPO aus' : '')],
      ['Grafik', p.gD ? Cat.fullName(p.gD) + ' · Treiber: ' + ({ current: 'aktuell', old: 'veraltet', none: 'Basis-Anzeigetreiber' })[p.driver] : 'integrierte Grafik'],
    ];
    for (const d of PCSim.drives(pc)) rows.push(['Laufwerk', Cat.fullName(d.def) + (d.visible ? '' : ' (nicht erkannt)')]);
    for (const r of rows) b.appendChild(h('div', { class: 'kv' }, h('span', {}, r[0]), h('b', {}, r[1])));
  },
  drv(b, pc) {
    const os = this.os(pc); const g = PCSim.D(PCSim.get(pc, 'gpu'));
    const st = pc.rt.apps.driver;
    if (!g) { b.appendChild(h('p', {}, 'Keine separate Grafikkarte gefunden – die integrierte Grafik nutzt den Standardtreiber.')); return; }
    b.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Grafikkarte'), h('b', {}, Cat.fullName(g))));
    b.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Installierter Treiber'), h('b', { class: os.driver === 'current' ? 'ok' : 'bad' }, { current: 'aktuell (Version 2026.11)', old: 'veraltet (Version 2023.4)', none: 'Basis-Anzeigetreiber (kein Herstellertreiber)' }[os.driver])));
    if (st && !st.done) {
      const pct = Math.min(100, Math.round(st.t / st.dur * 100));
      b.appendChild(h('p', {}, 'Lade und installiere Treiber … ' + pct + ' %'));
      b.appendChild(h('div', { class: 'fx-bar-p' }, h('i', { style: { width: pct + '%' } })));
      if (pct >= 100) { st.done = true; os.driver = 'current'; Sfx.play('success'); UI.toast('Grafiktreiber installiert.', 'good'); Bus.emit('driver:installed', pc); setTimeout(() => OS.refreshApp('drv'), 20); }
      return;
    }
    if (os.driver !== 'current') b.appendChild(h('button', { class: 'fx-btn primary', onclick: () => { pc.rt.apps.driver = { t: 0, dur: 6 }; OS.refreshApp('drv'); } }, 'Neuesten Treiber installieren'));
    else b.appendChild(h('p', { class: 'fx-note good' }, '✔ Alles aktuell.'));
  },
  bm(b, pc, w) {
    w.game = w.game || 'neon'; w.res = w.res || 1440;
    const st = pc.rt.apps.bench;
    const sel = h('div', { class: 'fx-row' });
    for (const k in GAMES) sel.appendChild(h('button', { class: 'fx-btn sm' + (w.game === k ? ' primary' : ''), onclick: () => { w.game = k; OS.renderWin(w); } }, GAMES[k].name));
    b.appendChild(sel);
    const rs = h('div', { class: 'fx-row' });
    for (const r of [1080, 1440, 2160]) rs.appendChild(h('button', { class: 'fx-btn sm' + (w.res === r ? ' primary' : ''), onclick: () => { w.res = r; OS.renderWin(w); } }, RES[r].label));
    b.appendChild(rs);
    if (st && !st.done) {
      const pct = Math.min(100, Math.round(st.t / st.dur * 100));
      const cur = Math.max(1, Math.round(st.target * U.rand(0.85, 1.1)));
      b.appendChild(h('div', { class: 'bm-run' }, h('div', { class: 'bm-fps' }, cur + ' FPS'), h('div', { class: 'bm-scene' }), st.artifact ? h('div', { class: 'artifacts' }) : null));
      b.appendChild(h('div', { class: 'fx-bar-p' }, h('i', { style: { width: pct + '%' } })));
      if (pct >= 100) {
        st.done = true; pc.rt.load = 0.05;
        const res = { game: st.game, res: st.res, fps: st.target, day: Game.s.time.day, score: st.score, invalid: !!st.artifact };
        (pc.benchResults = pc.benchResults || []).push(res);
        Bus.emit('bench:result', pc, res);
        setTimeout(() => OS.renderWin(w), 20);
      }
      return;
    }
    if (st && st.done) {
      if (st.artifact) b.appendChild(h('p', { class: 'fx-note bad' }, 'Bildfehler erkannt – Ergebnis ungültig. Die Grafikkarten-Übertaktung ist zu hoch.'));
      b.appendChild(h('div', { class: 'bm-result' }, h('span', {}, GAMES[st.game].name + ' · ' + RES[st.res].label), h('b', {}, st.target + ' FPS'),
        h('em', {}, st.target >= 120 ? 'butterweich' : st.target >= 60 ? 'flüssig' : st.target >= 40 ? 'spielbar' : 'ruckelt')));
      b.appendChild(h('div', { class: 'bm-score' }, 'BenchMax-Punkte: ', h('b', {}, U.num(st.score || 0))));
    }
    b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn primary', onclick: () => {
      const pf = PCSim.perf(pc); const f = pf.fps(w.game, w.res);
      const go = PCSim.gpuOc(pc);
      pc.rt.apps.bench = { t: 0, dur: 5, target: Math.max(1, Math.round(f * U.rand(0.97, 1.03))), game: w.game, res: w.res, score: Math.round(pf.score * U.rand(0.985, 1.015)), artifact: go.state === 'artifact' || go.state === 'crash' };
      pc.rt.load = 1; OS.renderWin(w);
    } }, 'Benchmark starten'),
    h('button', { class: 'fx-btn', onclick: () => { w.stress = !w.stress; OS.renderWin(w); } }, w.stress ? 'Stresstest ausblenden' : 'Stresstest …')));
    if (w.stress) { const box = h('div', { class: 'stress-in' }); b.appendChild(box); OS.toolStress(box, pc, 'os'); }
  },
  browser(b, pc, w) {
    const os = this.os(pc);
    const hij = os.hijack;
    const ext = (os.viruses || []).some(v => v.kind === 'hijacker' && v.active);
    w.page = w.page || 'home';
    const url = w.page === 'settings' ? 'browser://einstellungen' : hij ? 'http://www.supersuche24.biz/?ref=gutschein' : 'https://www.quack-suche.de';
    b.appendChild(h('div', { class: 'br-bar' }, h('button', { class: 'fx-btn sm', onclick: () => { w.page = 'home'; OS.renderWin(w); } }, '⌂'), h('div', { class: 'br-url' }, url),
      h('button', { class: 'fx-btn sm', onclick: () => { w.page = 'settings'; OS.renderWin(w); } }, '⋮ Einstellungen')));
    if (w.page === 'settings') {
      b.appendChild(h('h3', {}, 'Einstellungen'));
      b.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Startseite'), h('b', {}, hij ? 'supersuche24.biz' : 'quack-suche.de'),
        hij ? h('button', { class: 'fx-btn sm primary', onclick: () => { if (ext) { UI.toast('Die Erweiterung „Gutschein-Helfer“ stellt die Seite sofort wieder um. Entferne erst den Schädling mit dem Virenscanner.', 'warn'); return; } os.hijack = false; Sfx.play('success'); UI.toast('Startseite zurückgesetzt.', 'good'); Bus.emit('browser:reset', pc); OS.renderWin(w); } }, 'Zurücksetzen') : null));
      b.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Erweiterungen'), h('b', {}, ext ? 'Gutschein-Helfer 2.3 (unbekannte Quelle)' : 'keine')));
      return;
    }
    if (hij) {
      b.appendChild(h('div', { class: 'spam' }, h('h2', {}, 'SuperSuche24'), h('input', { placeholder: 'Suchen … und gewinnen!' }),
        h('div', { class: 'spam-ads' }, h('div', {}, '💊 Abnehmen im Schlaf!'), h('div', {}, '🎰 Casino-Bonus 500 %'), h('div', {}, '📱 Gratis Smartphone!'))));
    } else {
      b.appendChild(h('div', { class: 'quack' }, h('h2', {}, 'quack'), h('input', { placeholder: 'Im Netz suchen' }), h('p', { class: 'fx-note' }, 'Schnell. Privat. Mit Ente.')));
    }
  },
  rgb(b, pc, w) {
    const os = this.os(pc);
    const dev = Modding.rgbDevices(pc);
    b.appendChild(h('div', { class: 'tw-head lw' }, h('b', {}, 'LICHTWERK'), h('span', {}, dev.length + ' RGB-Gerät' + (dev.length === 1 ? '' : 'e') + ' erkannt')));
    if (!dev.length) { b.appendChild(h('p', { class: 'fx-note' }, 'Keine RGB-Geräte gefunden. Baue RGB-Lüfter, RGB-Arbeitsspeicher oder einen LED-Streifen ein und schließ sie an.')); return; }
    for (const d of dev) b.appendChild(h('div', { class: 'kv' }, h('span', {}, d.name), h('b', { class: d.ok ? 'ok' : 'bad' }, d.ok ? 'verbunden' : 'kein Strom/Kabel')));
    const cur = os.rgb || { mode: 'rainbow', color: '#d62f2f' };
    if (!w.pend) w.pend = Object.assign({}, cur);
    const P = w.pend;
    const modes = h('div', { class: 'fx-row' });
    for (const k in RGB_MODES) modes.appendChild(h('button', { class: 'fx-btn sm' + (P.mode === k ? ' primary' : ''), onclick: () => { P.mode = k; OS.renderWin(w); } }, RGB_MODES[k]));
    b.appendChild(h('p', { class: 'fx-note' }, 'Effekt:')); b.appendChild(modes);
    if (P.mode === 'static' || P.mode === 'breath') {
      const sw = h('div', { class: 'lw-sw' });
      for (const c of PAINT_COLORS) sw.appendChild(h('button', { class: 'sw' + (P.color === c.c ? ' on' : ''), title: c.n, style: { background: c.c }, onclick: () => { P.color = c.c; OS.renderWin(w); } }));
      b.appendChild(h('p', { class: 'fx-note' }, 'Farbe: ' + (Modding.colorName(P.color) || '–'))); b.appendChild(sw);
    }
    const applied = os.rgb && os.rgb.mode === P.mode && os.rgb.color === P.color;
    b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn primary', onclick: () => { os.rgb = { mode: P.mode, color: P.color }; Sfx.play('success'); UI.toast('Lichtwerk: Beleuchtung übernommen.', 'good'); Bus.emit('mod:rgb', pc); OS.renderWin(w); } }, 'Anwenden')));
    b.appendChild(h('p', { class: 'fx-note' + (applied ? ' good' : '') }, applied ? '✔ Aktiv. Die Einstellung bleibt gespeichert, solange Fenster läuft.' : 'Noch nicht übernommen.'));
  },
  tw(b, pc, w) {
    const os = this.os(pc); const g = PCSim.D(PCSim.get(pc, 'gpu'));
    b.appendChild(h('div', { class: 'tw-head' }, h('b', {}, 'TAKTWERK'), h('span', {}, g ? Cat.fullName(g) : 'keine Grafikkarte')));
    if (!g) { b.appendChild(h('p', {}, 'Keine separate Grafikkarte gefunden – TaktWerk tunt nur Grafikkarten. Die CPU übertaktest du im BIOS.')); return; }
    if (os.driver !== 'current') { b.appendChild(h('p', { class: 'fx-note bad' }, 'Zuerst den aktuellen Grafiktreiber installieren (Treiber-Center).')); return; }
    const def0 = { core: 0, mem: 0, pl: 100, fan: 'auto' };
    if (!w.pend) w.pend = Object.assign({}, def0, os.gpuOc || {});
    const P = w.pend;
    const plMax = PCSim.gpuPlMax(g);
    const info = h('div', { class: 'tw-info' });
    const upd = () => {
      const go = PCSim.gpuOc(pc, P);
      const saved = os.gpuOc; os.gpuOc = P; const th = PCSim.thermals(pc, 1); const draw = PCSim.powerDraw(pc, 1); os.gpuOc = saved;
      info.innerHTML = '';
      info.appendChild(h('div', {}, h('span', {}, 'Boost-Takt'), h('b', {}, U.num(PCSim.gpuBaseMhz(g) + P.core) + ' MHz')));
      info.appendChild(h('div', {}, h('span', {}, 'Mehrleistung (geschätzt)'), h('b', {}, '+' + U.num((go.k - 1) * 100, 1) + ' %')));
      info.appendChild(h('div', {}, h('span', {}, 'GPU unter Last · System'), h('b', { class: th.gpuT > 85 ? 'hot' : '' }, th.gpuT + ' °C · ' + draw + ' W')));
    };
    const slider = (label, key, min, max, stepv, fmt) => {
      const val = h('b', {}, fmt(P[key]));
      const inp = h('input', { type: 'range', min, max, step: stepv, value: P[key] });
      inp.addEventListener('input', () => { P[key] = +inp.value; val.textContent = fmt(P[key]); upd(); });
      return h('div', { class: 'tw-sl' }, h('span', {}, label), inp, val);
    };
    b.appendChild(slider('Core-Takt', 'core', 0, 300, 5, v => '+' + v + ' MHz'));
    b.appendChild(slider('Speichertakt', 'mem', 0, 2000, 50, v => '+' + v + ' MHz'));
    b.appendChild(slider('Power-Limit', 'pl', 100, plMax, 1, v => v + ' %'));
    const fans = h('div', { class: 'fx-row' }, h('span', { class: 'fx-note', style: { margin: '6px 8px 0 0' } }, 'Lüfterkurve:'));
    for (const [k, l] of [['quiet', 'Leise'], ['auto', 'Automatisch'], ['max', 'Maximal']]) fans.appendChild(h('button', { class: 'fx-btn sm' + (P.fan === k ? ' primary' : ''), onclick: () => { P.fan = k; OS.renderWin(w); } }, l));
    b.appendChild(fans);
    b.appendChild(info); upd();
    const applied = os.gpuOc && JSON.stringify(os.gpuOc) === JSON.stringify(P);
    b.appendChild(h('div', { class: 'fx-row' },
      h('button', { class: 'fx-btn primary', onclick: () => { os.gpuOc = Object.assign({}, P); Sfx.play('success'); UI.toast('TaktWerk: Einstellungen übernommen. Jetzt mit BenchMax testen!', 'good'); Bus.emit('gpuoc:applied', pc); OS.renderWin(w); } }, 'Anwenden'),
      h('button', { class: 'fx-btn', onclick: () => { w.pend = Object.assign({}, def0); os.gpuOc = null; UI.toast('TaktWerk: Standardwerte.', 'info'); OS.renderWin(w); } }, 'Zurücksetzen')));
    b.appendChild(h('p', { class: 'fx-note' + (applied ? ' good' : '') }, applied ? '✔ Diese Einstellungen sind aktiv.' : 'Noch nicht übernommen – „Anwenden“ klicken.'));
    b.appendChild(h('p', { class: 'fx-note' }, 'In kleinen Schritten erhöhen und jedes Mal mit BenchMax prüfen. Bildfehler oder Abstürze heißen: zu viel. Mehr Power-Limit gibt dem Core-Takt Luft, macht die Karte aber wärmer.'));
  },
  files(b, pc) {
    const os = this.os(pc); const bd = PCSim.bootDrive(pc);
    const data = bd && bd.part.data;
    const owner = pc.name.replace('PC von ', '');
    const items = data ? ['Fotos/Urlaub_Mallorca_2019', 'Fotos/Enkel_Geburtstag.jpg', 'Dokumente/Steuer_2025.pdf', 'Dokumente/Rezepte.docx', 'Musik/Schlager_Mix.mp3', 'Videos/Hochzeit.mp4'] : ['(keine eigenen Dateien)'];
    b.appendChild(h('p', { class: 'fx-note' }, 'Benutzer: ' + (data ? owner : 'Neuer Benutzer')));
    for (const it of items) b.appendChild(h('div', { class: 'file' }, (it.includes('/') ? '📄 ' : '') + it + (os.ransom && data ? '.locked' : '')));
  },
};

// =====================================================================
//  Apps auf dem Büro-PC
// =====================================================================
const OfficeApps = {
  extra: [],
  list() {
    const L = [
      { id: 'jobs', name: 'PCHelfer Aufträge', glyph: '🧰', color: '#d9822b', render: (b, p, w) => this.jobs(b, w), wide: true, w: 980, h: 600, x: 120, y: 24, badge: () => Game.s.offers.length },
      { id: 'shop', name: 'Teile-Express', glyph: '🛒', color: '#2b8fd9', render: (b, p, w) => this.shop(b, w), wide: true, w: 1060, h: 620, x: 100, y: 14 },
      { id: 'mail', name: 'Post', glyph: '✉', color: '#3a6fd8', render: (b, p, w) => this.mail(b, w), wide: true, w: 900, h: 560, x: 160, y: 40, badge: () => Game.s.mails.filter(m => !m.read).length },
      { id: 'bank', name: 'Bank', glyph: '🏦', color: '#1f8f5f', render: (b) => this.bank(b), w: 640, h: 520, x: 260, y: 60 },
      { id: 'help', name: 'Handbuch', glyph: '📘', color: '#5b6b7d', render: (b, p, w) => this.help(b, w), wide: true, w: 860, h: 560, x: 200, y: 50 },
    ];
    for (const x of this.extra) if (!x.visible || x.visible()) L.push(x);
    return L;
  },
  // -------------------------------------------- Aufträge
  jobs(b, w) {
    w.tab = w.tab || 'offers';
    const head = h('div', { class: 'ph-head' }, h('div', { class: 'ph-logo' }, 'PC', h('b', {}, 'Helfer')), h('div', { class: 'ph-sub' }, 'Reparaturen & Wunsch-PCs aus deiner Region'),
      h('div', { class: 'ph-rating' }, h('span', { html: U.starsHtml(Game.rating()) }), h('small', {}, Game.s.reviews.length + ' Bewertungen')));
    b.appendChild(head);
    const tabs = h('div', { class: 'fx-tabs' });
    const act = Game.activeJobs();
    [['offers', 'Neue Anfragen (' + Game.s.offers.length + ')'], ['active', 'Meine Aufträge (' + act.length + ')'], ['reviews', 'Bewertungen'], ['done', 'Erledigt']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'fx-tab' + (w.tab === k ? ' on' : ''), onclick: () => { w.tab = k; OS.renderWin(w); } }, l)));
    b.appendChild(tabs);
    const box = h('div', { class: 'ph-list' }); b.appendChild(box);
    if (w.tab === 'offers') {
      if (!Game.storyAllows('jobs')) { box.appendChild(h('p', { class: 'fx-note' }, 'Erledige zuerst den Auftrag von Opa Heinz – dann schaltet PCHelfer dein Werkstatt-Profil frei.')); return; }
      if (!Game.s.offers.length) box.appendChild(h('p', { class: 'fx-note' }, 'Gerade keine neuen Anfragen. Morgen früh kommen neue rein.'));
      for (const j of Game.s.offers) box.appendChild(this.jobCard(j, w, true));
      box.appendChild(h('p', { class: 'fx-note' }, 'Gleichzeitig annehmbar: ' + Game.maxActive() + ' Aufträge. Neue Anfragen kommen jeden Morgen.'));
    } else if (w.tab === 'active') {
      if (!act.length) box.appendChild(h('p', { class: 'fx-note' }, 'Keine laufenden Aufträge.'));
      for (const j of act) box.appendChild(this.jobCard(j, w, false));
    } else if (w.tab === 'reviews') {
      if (!Game.s.reviews.length) box.appendChild(h('p', { class: 'fx-note' }, 'Noch keine Bewertungen.'));
      for (const r of Game.s.reviews.slice().reverse()) box.appendChild(h('div', { class: 'rev' }, h('div', {}, h('b', {}, r.name), h('span', { html: U.starsHtml(r.stars) }), h('small', {}, 'Tag ' + r.day)), h('p', {}, r.text)));
    } else {
      const done = Game.s.jobs.filter(j => j.status === 'done').slice(-30).reverse();
      if (!done.length) box.appendChild(h('p', { class: 'fx-note' }, 'Noch nichts erledigt.'));
      for (const j of done) box.appendChild(h('div', { class: 'ph-done' }, h('b', {}, j.customer.name), h('span', {}, j.title), h('span', { html: U.starsHtml(j.result ? j.result.stars : 0) }), h('b', {}, U.eur(j.result ? j.result.paid : 0))));
    }
  },
  jobCard(j, w, offer) {
    if (j.status !== 'done') Game.priceJob(j);
    const typeL = { repair: 'Reparatur', upgrade: 'Aufrüstung', virus: 'Viren & Software', build: 'Wunsch-PC', clean: 'Reinigung', oc: 'Übertakten', mod: 'Modding', store: 'Laden' }[j.type] || j.type;
    const card = h('div', { class: 'ph-card' + (j.story ? ' story' : '') });
    card.appendChild(h('div', { class: 'ph-av', style: { background: j.customer.color } }, U.initials(j.customer.name)));
    const mid = h('div', { class: 'ph-mid' },
      h('div', { class: 'ph-top' }, h('b', {}, j.customer.name), h('span', { class: 'ph-type t-' + j.type }, typeL), h('span', { class: 'ph-diff' }, '🔧'.repeat(j.diff || 1))),
      h('div', { class: 'ph-title' }, j.title),
      h('p', { class: 'ph-text' }, j.text));
    if (j.reqs && j.reqs.length) mid.appendChild(h('ul', { class: 'ph-reqs' }, ...j.reqs.map(r => h('li', {}, r.text))));
    const jpc = j.pcUid && Game.s.pcs[j.pcUid];
    if (jpc && j.type !== 'build') mid.appendChild(this.pcSpecs(jpc, j));
    else if (offer && j.type !== 'build') mid.appendChild(h('div', { class: 'ph-note2' }, '🖥 Die PC-Daten (Prozessor, Netzteil, Strombedarf …) siehst du nach dem Annehmen unter „Meine Aufträge“.'));
    const fp = Game.faultParts(j);
    if (fp.length && !j.tut) mid.appendChild(h('div', { class: 'ph-hint' }, '🔍 Betroffen: ' + fp.join(', ')));
    card.appendChild(mid);
    const pay = j.type === 'build' ? 'Festpreis ' + U.eur(j.pay.budget) : 'Lohn ' + U.eur(j.pay.labor) + ' + Teile';
    const right = h('div', { class: 'ph-right' }, h('div', { class: 'ph-pay' }, pay));
    if (offer) {
      right.appendChild(h('button', { class: 'fx-btn primary', onclick: () => { const r = Game.acceptJob(j.id); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); OS.render(); } }, 'Annehmen'));
      right.appendChild(h('button', { class: 'fx-btn sm', onclick: () => { Game.declineJob(j.id); OS.renderWin(w); } }, 'Ablehnen'));
    } else {
      right.appendChild(h('div', { class: 'ph-status' }, Game.jobStatusText(j)));
      if (j.type === 'build' && !j.pcUid) right.appendChild(h('p', { class: 'fx-note' }, 'Bestell die Teile und stell ein Gehäuse auf die Werkbank.'));
      if (j.status !== 'done' && Game.canCancel(j) === true) right.appendChild(h('button', { class: 'fx-btn sm', onclick: () => {
        const txt = j.type === 'build'
          ? '<p>' + U.esc(j.customer.name) + ' sucht sich jemand anderen. Du bekommst kein Geld, aber auch keine schlechte Bewertung.</p><p>Schon eingebaute Teile bleiben bei dir: Der angefangene PC gehört dann dir.</p>'
          : '<p>' + U.esc(j.customer.name) + ' bekommt den PC unrepariert zurück. Du bekommst keinen Lohn, aber auch keine schlechte Bewertung.</p><p>Teile, die du schon eingebaut hast, werden dir erstattet.</p>';
        UI.modal({ title: 'Auftrag abbrechen?', body: txt, buttons: [{ label: 'Weitermachen', cls: 'ghost' }, { label: 'Auftrag abbrechen', cls: 'primary', fn: () => { const r = Game.cancelJob(j.id); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); OS.render && OS.render(); } }] });
      } }, 'Auftrag abbrechen'));
    }
    card.appendChild(right);
    return card;
  },
  // PC-Daten eines Kunden-PCs mit Netzteil-Empfehlung
  pcSpecs(pc, j) {
    const rows = [];
    const add = (k, v, cls) => rows.push(h('div', { class: 'ph-spec' + (cls ? ' ' + cls : '') }, h('span', {}, k), h('b', {}, v)));
    const name = slot => { const d = PCSim.D(PCSim.get(pc, slot)); return d ? Cat.fullName(d) : '–'; };
    add('Prozessor', name('cpu') + (PCSim.D(PCSim.get(pc, 'cpu')) ? ' (Sockel ' + PCSim.D(PCSim.get(pc, 'cpu')).socket + ')' : ''));
    add('Mainboard', name('mb'));
    const ri = PCSim.ramInfo(pc);
    add('Arbeitsspeicher', ri.sticks.length ? ri.sticks.length + '× ' + CATALOG[ri.sticks[0].p.def].gb + ' GB ' + (ri.type || '') + ' = ' + ri.gb + ' GB' : '–');
    add('Grafikkarte', PCSim.get(pc, 'gpu') ? name('gpu') : 'keine (Grafik im Prozessor)');
    const psuD = PCSim.D(pc.slots.psu);
    add('Netzteil', psuD ? Cat.fullName(psuD) + ' (' + psuD.watt + ' W)' : '–');
    const drives = PCSim.installed(pc).filter(e => e.def.cat === 'storage').map(e => Cat.fullName(e.def));
    add('Laufwerke', drives.join(', ') || '–');
    add('CPU-Kühler', name('cooler'));
    add('Gehäuse', Cat.fullName(PCSim.caseDef(pc)));
    const draw = PCSim.powerDraw(pc, 1), g = PCSim.D(PCSim.get(pc, 'gpu'));
    const rec = Math.max(450, Math.ceil(draw * 1.3 / 50) * 50, g ? Cat.recPsu(g) : 0);
    add('Strombedarf unter Last', 'ca. ' + draw + ' W → Netzteil ab ' + rec + ' W empfohlen', 'hl');
    const det = h('details', { class: 'ph-specs' }, h('summary', {}, '🖥 PC-Daten anzeigen'), ...rows);
    if ((j.faults || []).some(f => f === 'psu_dead' || f === 'psu_weak')) det.open = true;
    return det;
  },
  // -------------------------------------------- Shop
  shop(b, w) {
    w.cat = w.cat || 'cpu'; w.q = w.q || '';
    const cart = Game.cart;
    const wrap = h('div', { class: 'sh-wrap' });
    const side = h('div', { class: 'sh-side' }, h('div', { class: 'sh-logo' }, 'Teile', h('b', {}, '-Express')));
    const searching = () => !!(w.q || '').trim();
    for (const c of CAT_ORDER) {
      if (c === 'cmos') continue;
      if (c === 'furn' && !(typeof Store !== 'undefined' && Store.unlocked())) continue;
      side.appendChild(h('button', { class: 'sh-cat' + (w.cat === c && !searching() ? ' on' : ''), onclick: () => { w.cat = c; w.q = ''; OS.renderWin(w); } }, CAT[c].plural));
    }
    side.appendChild(h('button', { class: 'sh-cat' + (w.cat === 'cmos' && !searching() ? ' on' : ''), onclick: () => { w.cat = 'cmos'; w.q = ''; OS.renderWin(w); } }, 'Kleinteile'));
    const main = h('div', { class: 'sh-main' });
    // Suche (Lupe): filtert über alle Kategorien, ohne das Fenster neu aufzubauen (das Feld behält den Fokus)
    const inp = h('input', { type: 'search', class: 'sh-q', placeholder: 'Teile suchen – z. B. „RTX 5060“, „AM5“, „DDR5 32 GB“, „weiß“', value: w.q || '', spellcheck: 'false', autocomplete: 'off' });
    const clr = h('button', { class: 'sh-qx', title: 'Suche löschen', onclick: () => { w.q = ''; inp.value = ''; fill(); inp.focus(); } }, '✕');
    main.appendChild(h('label', { class: 'sh-search' }, h('span', { class: 'sh-lupe' }, '🔍'), inp, clr));
    const bar = h('div', { class: 'sh-bar' });
    const grid = h('div', { class: 'sh-grid' });
    main.appendChild(bar); main.appendChild(grid);
    const itemEl = (d, withCat) => {
      const img = h('img', { class: 'sh-img', alt: '' });
      const tu = Thumbs.get(d.id);
      if (tu) img.src = tu; else Thumbs.request(d.id, u => { if (u) img.src = u; });
      const owned = d.cat === 'tool' && Game.s.tools[d.tool];
      const price = Game.price(d);
      const specs = Cat.specs(d).slice(0, 3).map(s => s[0] + ': ' + s[1]).join(' · ');
      const isNew = Game.isNew(d);
      const drop = Game.priceDrop(d);
      return h('div', { class: 'sh-item' },
        isNew ? h('span', { class: 'sh-new' }, 'NEU') : drop ? h('span', { class: 'sh-new drop' }, '−' + drop + ' %') : null,
        img, withCat ? h('div', { class: 'sh-catl' }, d.cat === 'cmos' ? 'Kleinteile' : (CAT[d.cat] ? CAT[d.cat].name : '')) : null,
        h('div', { class: 'sh-name' }, Cat.fullName(d)), h('div', { class: 'sh-spec' }, d.desc || specs),
        h('div', { class: 'sh-foot' }, h('b', {}, U.eur(price) + (d.kit > 1 ? ' / ' + d.kit + 'er' : '')),
          owned ? h('span', { class: 'ok' }, 'vorhanden') : h('button', { class: 'fx-btn sm primary', onclick: () => { Game.addToCart(d.id); OS.renderWin(w); Sfx.play('ui'); } }, '+ Warenkorb')));
    };
    const fill = () => {
      const q = (w.q || '').trim();
      const items = q ? Game.shopSearch(q) : Game.shopItems(w.cat);
      bar.innerHTML = ''; grid.innerHTML = '';
      bar.appendChild(h('b', {}, q ? 'Suche: „' + q + '“' : w.cat === 'cmos' ? 'Kleinteile' : CAT[w.cat].plural));
      bar.appendChild(h('span', { class: 'sh-count' }, items.length + ' Artikel'));
      clr.style.visibility = q ? 'visible' : 'hidden';
      side.querySelectorAll('.sh-cat').forEach(btn => btn.classList.toggle('on', !q && btn.textContent === (w.cat === 'cmos' ? 'Kleinteile' : CAT[w.cat].plural)));
      if (!items.length) grid.appendChild(h('p', { class: 'fx-note' }, q ? 'Nichts gefunden. Probier ein anderes Wort, z. B. die Marke oder „Netzteil“.' : 'Keine Artikel.'));
      for (const d of items) grid.appendChild(itemEl(d, !!q));
    };
    inp.addEventListener('input', () => { w.q = inp.value; fill(); });
    fill();
    if (w.q) setTimeout(() => { try { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }, 0);
    // Warenkorb
    const cs = h('div', { class: 'sh-cart' }, h('b', {}, '🛒 Warenkorb'));
    if (!cart.length) cs.appendChild(h('p', { class: 'fx-note' }, 'Noch leer.'));
    let sum = 0;
    for (const it of cart) {
      const d = CATALOG[it.id]; const p = Game.price(d) * it.n; sum += p;
      cs.appendChild(h('div', { class: 'sh-ci' }, h('span', {}, it.n + '× ' + Cat.fullName(d)), h('b', {}, U.eur(p)),
        h('button', { class: 'fx-x sm', onclick: () => { Game.removeFromCart(it.id); OS.renderWin(w); } }, '−')));
    }
    if (cart.length) {
      w.express = !!w.express;
      const ship = Game.shipping(sum, w.express);
      cs.appendChild(h('div', { class: 'sh-ship' },
        h('label', {}, h('input', { type: 'radio', name: 'ship', checked: !w.express, onchange: () => { w.express = false; OS.renderWin(w); } }), ' Standard – ' + Game.deliveryText(false) + (ship.std === 0 ? ' (gratis)' : ' (' + U.eur(ship.std) + ')')),
        h('label', {}, h('input', { type: 'radio', name: 'ship', checked: w.express, onchange: () => { w.express = true; OS.renderWin(w); } }), ' Express – ' + Game.deliveryText(true) + ' (' + U.eur(ship.exp) + ')')));
      const total = sum + (w.express ? ship.exp : ship.std);
      cs.appendChild(h('div', { class: 'sh-total' }, h('span', {}, 'Gesamt'), h('b', {}, U.eur(total))));
      cs.appendChild(h('button', { class: 'fx-btn primary wide', onclick: () => { const r = Game.placeOrder(w.express); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); } }, 'Jetzt bestellen'));
      cs.appendChild(h('p', { class: 'fx-note' }, 'Kontostand: ' + U.eur(Game.s.money)));
    }
    const ord = Game.s.orders.filter(o => !o.delivered);
    if (ord.length) {
      cs.appendChild(h('b', { class: 'sh-sub' }, '📦 Unterwegs'));
      for (const o of ord) cs.appendChild(h('div', { class: 'sh-ci' }, h('span', {}, o.items.reduce((a, i) => a + i.n, 0) + ' Artikel'), h('b', {}, Game.etaText(o.eta))));
    }
    wrap.appendChild(side); wrap.appendChild(main); wrap.appendChild(cs);
    b.appendChild(wrap);
  },
  // -------------------------------------------- Post
  mail(b, w) {
    const mails = Game.s.mails.slice().reverse();
    w.sel = w.sel || (mails[0] && mails[0].id);
    const wrap = h('div', { class: 'ml-wrap' });
    const list = h('div', { class: 'ml-list' });
    for (const m of mails) list.appendChild(h('button', { class: 'ml-it' + (m.read ? '' : ' unread') + (w.sel === m.id ? ' on' : ''), onclick: () => { w.sel = m.id; OS.renderWin(w); } },
      h('b', {}, m.from), h('span', {}, m.subject), h('small', {}, 'Tag ' + m.day + ' · ' + U.clock(m.min))));
    const view = h('div', { class: 'ml-view' });
    const m = Game.s.mails.find(x => x.id === w.sel);
    if (m) {
      if (!m.read) { m.read = true; Bus.emit('mail:read', m); setTimeout(() => { OS.render(); }, 0); }
      view.appendChild(h('div', { class: 'ml-head' }, h('b', {}, m.subject), h('div', {}, 'Von: ' + m.from + ' · Tag ' + m.day + ', ' + U.clock(m.min))));
      view.appendChild(h('div', { class: 'ml-body', html: m.body }));
      if (m.action) view.appendChild(h('button', { class: 'fx-btn primary', onclick: () => { const ap = this.list().find(a => a.id === m.action.app); if (ap) OS.openApp(ap, null); } }, m.action.label));
    } else view.appendChild(h('p', { class: 'fx-note' }, 'Keine Nachrichten.'));
    wrap.appendChild(list); wrap.appendChild(view);
    b.appendChild(wrap);
  },
  // -------------------------------------------- Bank
  bank(b) {
    b.appendChild(h('div', { class: 'bk-bal' }, h('span', {}, 'Kontostand'), h('b', { class: Game.s.money < 0 ? 'bad' : '' }, U.eur(Game.s.money))));
    const days = Game.s.balHist.slice(-14);
    if (days.length > 1) {
      const max = Math.max(...days.map(d => d.v), 100), min = Math.min(0, ...days.map(d => d.v));
      const svgW = 560, svgH = 110;
      const pts = days.map((d, i) => [10 + i * ((svgW - 20) / (days.length - 1)), svgH - 10 - (d.v - min) / (max - min) * (svgH - 20)]);
      const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      b.appendChild(h('div', { class: 'bk-chart', html: `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="110"><path d="${path} L${pts[pts.length - 1][0]},${svgH} L${pts[0][0]},${svgH} Z" fill="rgba(31,143,95,0.12)"/><path d="${path}" fill="none" stroke="#1f8f5f" stroke-width="2.5"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.5" fill="#1f8f5f"/>`).join('')}</svg>` }));
    }
    const list = h('div', { class: 'bk-list' });
    for (const t of Game.s.tx.slice(-40).reverse()) list.appendChild(h('div', { class: 'bk-row' }, h('small', {}, 'Tag ' + t.day), h('span', {}, t.text), h('b', { class: t.v < 0 ? 'bad' : 'ok' }, (t.v > 0 ? '+' : '') + U.eur(t.v))));
    b.appendChild(list);
    if (Game.s.money < 300) b.appendChild(h('button', { class: 'fx-btn primary', onclick: () => { Game.askUncle(); OS.render(); } }, 'Onkel Bernd um Hilfe bitten'));
  },
  // -------------------------------------------- Handbuch
  help(b, w) {
    w.tab = w.tab || 'start';
    const tabs = h('div', { class: 'fx-tabs' });
    [['start', 'So geht’s'], ['bench', 'Werkbank'], ['diag', 'Fehlersuche'], ['codes', 'Piep- & POST-Codes'], ['oc', 'Übertakten'], ['mod', 'Modding'], ['laden', 'Laden & Team'], ['compat', 'Kompatibilität']].filter(([k]) => !(k === 'oc' && Story.ocOff)).forEach(([k, l]) => tabs.appendChild(h('button', { class: 'fx-tab' + (w.tab === k ? ' on' : ''), onclick: () => { w.tab = k; OS.renderWin(w); } }, l)));
    b.appendChild(tabs);
    const c = h('div', { class: 'help' }); b.appendChild(c);
    const H = {
      start: `<h3>Dein Arbeitstag</h3><ol><li><b>Aufträge annehmen</b> – in <i>PCHelfer</i>. Kunden-PCs kommen als Paket in die Lieferzone vor dem Garagentor.</li><li><b>Paket holen</b> – hinschauen, <kbd>F</kbd> tragen, an der Werkbank <kbd>E</kbd> abstellen und auspacken.</li><li><b>Reparieren</b> – an der Werkbank <kbd>E</kbd>. Fehler suchen, Teile tauschen, testen.</li><li><b>Teile bestellen</b> – bei <i>Teile-Express</i>. Pakete kommen in die Lieferzone, auspacken legt alles ins Lager.</li><li><b>Versenden</b> – fertigen PC auf den Packtisch stellen und <kbd>E</kbd>.</li><li><b>Feierabend</b> – an der Haustür schlafen. Am Morgen kommen neue Anfragen.</li></ol><h3>Steuerung</h3><p><kbd>WASD</kbd> laufen · <kbd>Maus</kbd> umsehen · <kbd>E</kbd> benutzen · <kbd>F</kbd> tragen · <kbd>Q</kbd> Getragenes abstellen · <kbd>Esc</kbd> Menü</p>`,
      bench: `<h3>Werkbank</h3><p><kbd>Rechtsklick ziehen</kbd> oder <kbd>A</kbd>/<kbd>D</kbd> dreht den PC, <kbd>W</kbd>/<kbd>S</kbd> neigt die Ansicht, <kbd>Mausrad</kbd> zoomt, <kbd>Doppelklick</kbd> zoomt auf eine Stelle. <kbd>Q</kbd>/<kbd>E</kbd> drehen in 90°-Schritten.</p><h3>Arbeiten (Menü links)</h3><p><kbd>1</kbd> <b>Ausbauen</b>: Teil anklicken – alles, was vorher gelöst werden muss (Schrauben, Kabel, Klammern, Hebel), wird orange markiert. Markierung anklicken erledigt den Schritt. Ist alles gelöst, erscheint ein grüner Haken: Klick = herausnehmen.</p><p><kbd>2</kbd> <b>Einbauen</b>: Es öffnet sich ein Menü mit allen ausgebauten Teilen (zuerst die aus diesem PC), deinen Lagerteilen und dem Seitenteil. Teil wählen – es wird eingesetzt oder die passenden Plätze werden grün markiert. Danach die grün markierten Schrauben festdrehen.</p><p><kbd>3</kbd> <b>Kabel</b>: Jeder Anschluss ist markiert – blau = verbunden, grün = frei. Ein Klick zeigt beide Enden gelb (z. B. am Netzteil), der zweite Klick steckt an oder zieht ab. Rechts im Reiter „Kabel“ steht die Liste aller Kabel.</p><h3>Werkzeuge</h3><p><kbd>4</kbd> Wärmeleitpaste · <kbd>5</kbd> Isopropanol · <kbd>6</kbd> Druckluft · <kbd>7</kbd> Netzteil-Tester · <kbd>8</kbd> POST-Karte · <kbd>9</kbd> Lackierpistole · <kbd>0</kbd> Sticker (ab Kapitel 4)</p><p><b>Strom:</b> Netzkabel hinten am Netzteil einstecken, Schalter auf I, dann Einschalttaster oben (<kbd>P</kbd>). Bild gibt es auf dem Monitor links (<kbd>M</kbd>).</p>`,
      diag: `<h3>Typische Symptome</h3><table><tr><td>Geht gar nicht an</td><td>Netzkabel, Netzteilschalter, Front-Panel-Stecker, Netzteil (Tester!)</td></tr><tr><td>Lüfter drehen, kein Bild</td><td>RAM (Sitz/defekt), Grafikkarte oder deren Stromkabel, CPU-Stromkabel, Mainboard</td></tr><tr><td>Stürzt beim Spielen ab</td><td>Hitze (Staub, Paste, Lüfter), zu schwaches Netzteil, defekter RAM</td></tr><tr><td>Bluescreens</td><td>Arbeitsspeicher (Speichertest), sterbende SSD/HDD</td></tr><tr><td>Langsam, Werbefenster</td><td>Viren/Adware, voller Autostart, alte HDD</td></tr><tr><td>Kein Bootgerät</td><td>SATA-Kabel, Laufwerk defekt, Bootreihenfolge im BIOS</td></tr><tr><td>Uhrzeit falsch, CMOS-Fehler</td><td>CMOS-Batterie (CR2032) leer</td></tr></table><p>Mit dem <b>Diagnose-Stick</b> (F8 beim Start) testest du RAM und Laufwerke, auch wenn kein System mehr startet. Tausch-Test: Ein Teil aus deinem Lager gegen das verdächtige tauschen.</p>`,
      codes: `<h3>Piepcodes</h3><table>${Object.entries(BEEP_CODES).map(([k, v]) => `<tr><td><code>${k.replace(/S/g, 'kurz').replace(/L/g, 'lang')}</code></td><td>${v}</td></tr>`).join('')}</table><h3>POST-Codes (POST-Karte / Code-Anzeige)</h3><table>${Object.entries(POST_CODES).map(([k, v]) => `<tr><td><code>${k}</code></td><td>${v}</td></tr>`).join('')}</table><h3>Debug-LEDs auf dem Mainboard</h3><p>CPU · DRAM · VGA · BOOT – die LED, die beim Start leuchten bleibt, zeigt den Fehlerbereich.</p>`,
      oc: `<h3>So übertaktest du</h3><ol><li><b>Ausgangswert messen:</b> BenchMax (FPS) und Systeminfo/Task-Manager (Leistung, Temperaturen).</li><li><b>Grafikkarte:</b> TaktWerk öffnen, Core-Takt in 15–25-MHz-Schritten und Speichertakt in 100–200-MHz-Schritten erhöhen. Power-Limit etwas hoch gibt dem Core-Takt Luft. „Anwenden“, dann BenchMax: Bildfehler oder Absturz = zu viel.</li><li><b>Arbeitsspeicher:</b> Im BIOS XMP/EXPO einschalten – das bringt Leistung ohne Risiko.</li><li><b>Prozessor:</b> BIOS (ENTF) → Reiter „Übertakten“ → Manuell. Takt in 0,1-GHz-Schritten rauf; stürzt der Stresstest ab, Spannung um 0,01–0,02 V erhöhen oder Takt senken.</li><li><b>Stresstest</b> nach jeder Änderung. Erst wenn er besteht, ist der PC kundentauglich.</li></ol><h3>Spannung (Vcore)</h3><table><tr><td>bis 1,35 V</td><td>unkritisch</td></tr><tr><td>1,36–1,40 V</td><td>nur mit guter Kühlung</td></tr><tr><td>über 1,40 V</td><td>für den Dauerbetrieb zu hoch – Kunden lehnen das ab</td></tr></table><h3>Gut zu wissen</h3><p><b>Silizium-Lotterie:</b> Jeder Chip ist anders – zwei gleiche CPUs schaffen unterschiedliche Takte. <b>Wärme:</b> Mehr Takt und vor allem mehr Spannung erzeugen deutlich mehr Abwärme. Boxed-Kühler reichen dafür nicht. <b>Undervolting:</b> Standardtakt mit weniger Spannung macht den PC kühler und leiser. <b>Nicht jede CPU lässt sich übertakten:</b> Bei Intel nur K-Modelle auf Z-Mainboards, bei AMD alles außer A-Chipsätzen. Klappt ein Start nach dem Übertakten nicht, lädt das Mainboard automatisch die Standardwerte.</p>`,
      mod: `<h3>Lackieren</h3><p>An der Werkbank <kbd>9</kbd> wählen, Farbe und Oberfläche (matt, glänzend, metallic) unten aussuchen und auf Front, Deckel, rechte Seitenwand oder den Seitenteil-Rahmen klicken. Jeder Bereich verbraucht eine Ladung Sprühlack. Der PC muss dafür aus sein.</p><h3>Sticker</h3><p><kbd>0</kbd> wählen, Motiv aussuchen, mit <kbd>[</kbd> <kbd>]</kbd> die Größe und mit <kbd>R</kbd> die Drehung ändern und dann auf das Gehäuse oder Glas klicken. Mit der Hand oder dem Sticker-Werkzeug ziehst du Sticker wieder ab.</p><h3>RGB</h3><p>RGB-Lüfter, RGB-Arbeitsspeicher, RGB-Wasserkühlungen und LED-Streifen leuchten, sobald sie Strom haben (Lüfterkabel bzw. ARGB-Kabel am Mainboard). Im Programm <b>Lichtwerk</b> auf dem Kunden-PC stellst du Effekt und Farbe ein – Regenbogen, statisch, atmen oder aus.</p><h3>Modding-Aufträge</h3><p>Kunden geben Farben, Sticker und Beleuchtung genau vor. Lies die Anforderungen im Auftrag an der Werkbank – dort siehst du auch, was schon erfüllt ist.</p>`,
      laden: `<h3>Dein Laden</h3><p>Der Laden ist durch den Durchgang rechts neben dem Lagerregal mit der Werkstatt verbunden. Von 9 bis 19 Uhr kommen Kunden an die <b>Theke</b> (Schild an der Tür: geöffnet/geschlossen). Das Symbol über dem Kopf zeigt, was sie wollen: 🛒 kaufen · 🖥 Fertig-PC · 🔧 Reparatur · 📦 Abholung · 💶 Ankauf · ❓ Frage.</p><h3>Verkaufen</h3><p>Kunden ansprechen (<kbd>E</kbd>), Ware aus dem <b>Regal hinter der Theke</b> holen (<kbd>E</kbd>) und dem Kunden geben (<kbd>E</kbd>). Fertig-PCs stellst du aufs <b>Podest</b> in der Ausstellung; der Preis steht auf dem Schild davor. Beim Preis darfst du <b>feilschen</b>: Gegenangebote annehmen oder neu bieten – zu teuer, und der Kunde geht.</p><h3>Reparaturen im Laden</h3><p>Angenommene PCs stehen auf der Theke. Repariere sie in der Werkstatt, schalte sie aus und stell sie ins <b>Abholregal</b>. Der Kunde kommt dann vorbei und bezahlt bei der Übergabe.</p><h3>Ankauf</h3><p>Kunden verkaufen dir gebrauchte Teile oder ganze PCs. <b>Prüfen</b> kostet etwas Zeit, zeigt aber Defekte. Ungeprüftes kann kaputt sein – verkaufst du es weiter, gibt es eine Reklamation.</p><h3>Team & Einrichtung (Kapitel 6)</h3><p>In der App <b>„Personal“</b> stellst du jemanden für den <b>Verkauf</b> (bedient Kunden, wenn du nicht da bist) und für die <b>Technik</b> ein (repariert an der Werkbank 2 Reparaturen, Viren und Reinigungen). Möbel gibt es bei Teile-Express unter „Einrichtung“: auspacken, tragen (<kbd>F</kbd>) und auf einen Möbelplatz stellen (<kbd>E</kbd>). Schöne Möbel bringen <b>Ambiente</b> – das lockt mehr Kunden an.</p><h3>Kosten</h3><p>Miete 450 € pro Woche (nach dem Ausbau 750 €), dazu die Löhne. Wird alles automatisch mit der Wochenabrechnung abgebucht.</p>`,
      compat: `<h3>Sockel & Speicher</h3><table>${Object.entries(SOCKET).map(([k, v]) => `<tr><td>${k}</td><td>${v.vendor === 'amd' ? BRAND.amd : BRAND.intel} · ${v.mem.join('/')}</td></tr>`).join('')}</table><p>CPU und Mainboard brauchen denselben Sockel. RAM-Typ (DDR4/DDR5) muss zum Mainboard passen. Zwei Riegel gehören in <b>A2 und B2</b> (2. und 4. Slot vom Prozessor aus) für Dual-Channel.</p><p>Grafikkarte: Länge muss ins Gehäuse passen, das Netzteil braucht genug Leistung und PCIe-Stecker. Kühler: Höhe beachten.</p>`,
    };
    c.innerHTML = H[w.tab];
  },
};
