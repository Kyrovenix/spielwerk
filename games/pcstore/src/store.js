'use strict';
// =====================================================================
//  Kapitel 5 „Der eigene Laden“
//  Ladenlokal neben der Garage · Kunden an der Theke · Verkauf mit Feilschen ·
//  Ankauf gebrauchter Teile & PCs · Reparatur-Annahme und Abholung · Beratung
// =====================================================================

// Laufwege & Plätze im Laden (Weltkoordinaten x/z)
const SL = {
  queue: [[10.1, 0.05], [10.1, 0.8], [10.1, 1.55], [9.4, 2.15], [8.75, 1.55], [8.75, 0.85]],
  inside: [8.6, 2.45], outside: [8.6, 3.9], gate: [8.6, 9.8], street: [8.6, 12.8],
  show: [10.95, 1.75], sales: [10.1, -1.55],
};
const SC_KINDS = {
  buyPart:  { icon: '🛒', label: 'möchte etwas kaufen' },
  buyPC:    { icon: '🖥', label: 'sucht einen Fertig-PC' },
  repair:   { icon: '🔧', label: 'bringt einen PC zur Reparatur' },
  pickup:   { icon: '📦', label: 'holt einen PC ab' },
  sellPart: { icon: '💶', label: 'möchte etwas verkaufen' },
  sellPC:   { icon: '💶', label: 'möchte einen PC verkaufen' },
  advice:   { icon: '❓', label: 'hat eine Frage' },
  visit:    { icon: '🌴', label: 'kommt zu Besuch' },
};
const WISH = { cpu: 'einen Prozessor', mb: 'ein Mainboard', ram: 'Arbeitsspeicher', gpu: 'eine Grafikkarte', storage: 'eine SSD oder Festplatte', psu: 'ein Netzteil', cooler: 'einen CPU-Kühler', fan: 'Gehäuselüfter', case: 'ein Gehäuse', led: 'einen LED-Streifen' };
const GPU_TIER = { eco: 'ältere Spiele', '1080': '1080p-Gaming', '1440': '1440p-Gaming', '4k': '4K-Gaming' };
const GPU_PERF = { eco: 18, '1080': 33, '1440': 55, '4k': 95 };
const PERSONA_F = { senior: 1.04, picky: 1.0, teen: 0.88, business: 1.1, gamer: 0.98, student: 0.9, normal: 1.0 };
const SHELLO = { senior: 'Guten Tag, junger Mann!', picky: 'Guten Tag. Ich hoffe, Sie kennen sich aus.', teen: 'Yo!', business: 'Guten Tag.', gamer: 'Hey!', student: 'Hi!', normal: 'Hallo!' };
const SFLAVOR = { senior: ' Mein Enkel hat mir das aufgeschrieben.', teen: ' Mein Taschengeld ist aber knapp.', picky: ' Und bitte keine Billigware.', gamer: ' Muss schnell gehen, heute Abend ist Raid!', business: ' Das brauchen wir fürs Büro.', student: ' Als Studi bin ich knapp bei Kasse.', normal: '' };
const SREV = {
  sale5: ['Super Beratung, fairer Preis – so muss ein Laden sein!', 'Schnell bedient und das Teil passt perfekt. Gerne wieder!', 'Endlich ein PC-Laden, in dem man nicht wie ein Depp behandelt wird.', 'Netter Laden, gute Preise. Gerne wieder!'],
  sale4: ['Gute Ware, der Preis war okay.', 'Hat alles gepasst, nur ein bisschen teuer.', 'Kompetent. Beim Preis musste ich etwas verhandeln.'],
  sale3: ['Ganz okay, aber die Preise sind gesalzen.', 'Hat gedauert und war nicht billig.'],
  angry: ['Wucherpreise! Da bestelle ich lieber online.', 'Feilschen bis zum Umfallen – nein danke.'],
  buy5: ['Hat mir einen fairen Preis für meine alte Hardware gegeben. Top!', 'Unkomplizierter Ankauf, das Geld gab es sofort.'],
  buy4: ['Ankauf hat geklappt, ein bisschen mehr wäre schön gewesen.'],
  adv5: ['Hat mir super erklärt, was ich brauche – sogar ohne mir etwas anzudrehen!', 'Ehrliche Beratung, das findet man selten.'],
  adv2: ['Hat mir Mist erzählt. Mein Neffe sagt etwas ganz anderes.', 'Falsch beraten worden. Schade.'],
  pc5: ['Mein neuer PC ist der Wahnsinn! Läuft leise und schnell.', 'Fertig-PC gekauft, ausgepackt, läuft. Perfekt!'],
  broke: ['Das Teil war kaputt!! Geld zurück, aber trotzdem ärgerlich.', 'Defekte Ware verkauft bekommen. Nie wieder!'],
};
const NPC_SKIN = ['#f1c9a5', '#e8b98f', '#d9a066', '#c68642', '#a86b3c', '#8d5524', '#f5d6c6'];
const NPC_HAIR = ['#2b1d14', '#4a3020', '#6e4424', '#8a5a2b', '#d9b26a', '#1a1a1a', '#b03a2e'];
const NPC_PANTS = ['#2c3e50', '#34495e', '#3b3b3b', '#5d4037', '#1f3a5f', '#6b6b6b', '#4b5320'];
const gbText = gb => gb >= 1000 ? U.num(gb / 1000, gb % 1000 ? 1 : 0) + ' TB' : gb + ' GB';

const Store = {
  built: false, stage: 0, root: null, npcs: [], queue: [], nextSpawn: 0, rt: { returning: {} }, tagT: 0, dlg: null, doorT: 0,
  shelfGroup: null, tags: [], reg: null, _t: 0,

  // ------------------------------------------------------------ Zustand
  defState() {
    return { offered: false, rented: false, stage: 1, open: true, markup: 1.2, rentNext: 0, rentedDay: 0,
      stats: { sales: 0, revenue: 0, bought: 0, spent: 0, repairs: 0, dropoffs: 0, advice: 0, adviceOk: 0, pcsSold: 0, lost: 0 },
      log: [], complaints: [], today: { day: 0, n: 0, rev: 0 }, tutSeen: {} };
  },
  st() { return Game.s ? Game.s.store : null; },
  unlocked() { const s = this.st(); return !!(s && s.rented); },
  appVisible() { const s = this.st(); return !!(s && (s.offered || s.rented)); },
  markup() { const s = this.st(); return (s && s.markup) || 1.2; },
  absNow() { return Game.s.time.day * 1440 + Game.s.time.min; },
  isOpenTime() { const m = Game.s.time.min; return m >= 9 * 60 && m < 19 * 60; },
  isOpen() { const s = this.st(); return this.unlocked() && s.open && this.isOpenTime(); },
  today() { const s = this.st(), d = Game.s.time.day; if (!s.today || s.today.day !== d) s.today = { day: d, n: 0, rev: 0 }; return s.today; },
  ambience() { return typeof Staff !== 'undefined' && Staff.ambience ? Staff.ambience() : 0; },
  ambF() { return 1 + this.ambience() / 300; },
  rentAmount() { return this.st().stage >= 2 ? 750 : 450; },
  formal(n) { return ['senior', 'picky', 'business'].includes(n.persona); },
  du(n, du, sie) { return this.formal(n) ? sie : du; },
  log(type, text, v) {
    const s = this.st(); s.log.push({ day: Game.s.time.day, min: Math.floor(Game.s.time.min), type, text, v: Math.round((v || 0) * 100) / 100 });
    if (s.log.length > 150) s.log.splice(0, s.log.length - 150);
  },
  review(n, stars, text) {
    Game.s.reviews.push({ name: n.name, stars: U.clamp(Math.round(stars * 2) / 2, 1, 5), text, day: Game.s.time.day, store: true });
    UI.updateHud();
    Bus.emit('store:review', stars);
  },
  sayToast(n, text) { UI.toast('💬 ' + n.first + ': „' + text + '“', 'info'); },
  pretty(v) { if (v < 60) return Math.max(1, Math.round(v)); return Math.round((v + 1) / 10) * 10 - 1; },
  defective(p) { return !!(p.broken || p.dead || p.fanDead || p.artifact || p.smart === 'bad' || p.smart === 'dead'); },

  // ------------------------------------------------------------ Laden bauen
  afterLoad() {
    const s = Game.s;
    if (!s.store) s.store = this.defState();
    const st = s.store, def = this.defState();
    for (const k in def) if (st[k] == null) st[k] = def[k];
    for (const k in def.stats) if (st.stats[k] == null) st.stats[k] = 0;
    this.clearAll();
    // reservierte Ware ohne Karton zurück ins Lager
    const held = new Set();
    for (const c of World.carry) if (c.type === 'ware') for (const u of c.data.uids || []) held.add(u);
    if (Player.carrying && Player.carrying.type === 'ware') for (const u of Player.carrying.data.uids || []) held.add(u);
    for (const p of Object.values(s.parts)) if (p.loc === 'ware' && !held.has(p.uid)) p.loc = 'inv';
    // halbe Ankauf-PCs entsorgen
    for (const pc of Object.values(s.pcs)) if (String(pc.owner).startsWith('ankauf:')) Game.discardPC(pc.uid);
    for (const j of s.jobs) if (j.source === 'store' && j.ready) j.returnAt = Math.min(j.returnAt || 0, this.absNow() + 10);
    this.ensureBuilt();
    this.refreshShelf(); this.refreshTags(true);
  },
  ensureBuilt() {
    const st = Game.s && Game.s.store; if (!st || !st.rented) return;
    if (!this.built) this.build();
    if (st.stage >= 2 && this.stage < 2) this.buildStage2();
  },
  floorTex(rx, ry) {
    const base = Tex.get('storeTiles', 512, 512, (g, w, hh) => {
      g.fillStyle = '#b9bec3'; g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const s = 0.95 + Math.random() * 0.05;
        g.fillStyle = `rgb(${Math.round(220 * s)},${Math.round(223 * s)},${Math.round(226 * s)})`;
        g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
      }
      Tex.speckle(g, w, hh, 5000, 0.02, 0.07, false, 1);
      Tex.speckle(g, w, hh, 2500, 0.03, 0.08, true, 1);
    });
    const t = base.clone(); t.repeat.set(rx, ry); t.needsUpdate = true;
    return t;
  },
  signTex(key, a, b, w, hh, size) {
    return Tex.get('sign:' + key, w || 1024, hh || 128, (g, W, H) => {
      g.fillStyle = '#18202a'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#f2a33a'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
      g.font = '700 ' + (size || 70) + 'px Chakra Petch, Arial, sans-serif'; g.textBaseline = 'middle';
      const wa = g.measureText(a).width, wb = g.measureText(b).width, x0 = (W - wa - wb) / 2;
      g.fillStyle = '#f4f6f8'; g.fillText(a, x0, H / 2 + 3);
      g.fillStyle = '#f2a33a'; g.fillText(b, x0 + wa, H / 2 + 3);
    }, { clamp: true });
  },
  wallSign(text, w, hh, x, y, z, ry, parent) {
    const m = Models.plane(w, hh, Models.texMat(Tex.textLabel(text, { w: 512, h: Math.round(512 * hh / w), size: Math.min(70, Math.round(380 * hh / w)), fg: '#f0f0f0', bg: '#2d3a46' }), { transparent: false, depthWrite: true }), parent || this.root);
    m.position.set(x, y, z); m.rotation.y = ry || 0;
    return m;
  },
  // Durchbruch in der rechten Garagenwand
  openDoorway() {
    const W = World, M = Models, root = W.root;
    for (const m of [W.rightWall, W.rightLow, W.rightBrick]) if (m && m.parent) m.parent.remove(m);
    const wm = W.mats.wallMat, lm = W.mats.lowMat, sw = this.mats.wallMat, sa = this.mats.accMat;
    const pieces = [[3.4, -1.5], [2.05, 2.175]];
    for (const [len, cz] of pieces) { const m = M.B(0.2, 2.9, len, wm, 4.1, 1.45, cz, root); m.castShadow = true; }
    M.B(0.2, 0.75, 0.95, wm, 4.1, 2.525, 0.675, root);
    M.B(0.01, 1.0, 3.2, lm, 3.995, 0.5, -1.4, root, { noShadow: true });
    M.B(0.01, 1.0, 1.85, lm, 3.995, 0.5, 2.075, root, { noShadow: true });
    M.B(0.01, 2.85, 3.2, sw, 4.205, 1.425, -1.4, root, { noShadow: true });
    M.B(0.01, 2.85, 1.85, sw, 4.205, 1.425, 2.075, root, { noShadow: true });
    M.B(0.01, 0.72, 0.95, sw, 4.205, 2.51, 0.675, root, { noShadow: true });
    M.B(0.012, 1.0, 3.2, sa, 4.212, 0.5, -1.4, root, { noShadow: true });
    M.B(0.012, 1.0, 1.85, sa, 4.212, 0.5, 2.075, root, { noShadow: true });
    const fr = M.colMat('#e9e6de', 0.1, 0.5);
    M.B(0.24, 0.06, 1.07, fr, 4.1, 2.15, 0.675, root);
    M.B(0.24, 2.15, 0.06, fr, 4.1, 1.075, 0.17, root);
    M.B(0.24, 2.15, 0.06, fr, 4.1, 1.075, 1.18, root);
    const sg = M.plane(0.62, 0.16, M.texMat(Tex.textLabel('LADEN  →', { w: 512, h: 132, size: 70, fg: '#1b1206', bg: '#f2a33a' }), { transparent: false, depthWrite: true }), root);
    sg.position.set(3.985, 2.45, 0.675); sg.rotation.y = -Math.PI / 2;
    if (W.colRight) W.colRight.z1 = 0.2;
    W.colliders.push({ x0: 4.0, x1: 4.4, z0: 1.15, z1: 3.3 });
  },
  build() {
    if (this.built) return;
    this.built = true; this.stage = 1;
    const M = Models, W = World;
    const root = new THREE.Group(); root.name = 'store'; W.root.add(root); this.root = root;
    const wallMat = new THREE.MeshStandardMaterial({ map: Tex.plaster('#e7e2d8'), roughness: 0.92 });
    const accMat = M.colMat('#2f4a63', 0.1, 0.75);
    const brick = (W.mats && W.mats.brickMat) || M.colMat('#9a5a44', 0, 0.9);
    const ceilMat = new THREE.MeshStandardMaterial({ map: Tex.plaster('#cfcac0'), roughness: 0.95 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe3f2, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const frame = M.colMat('#2a2f36', 0.6, 0.4);
    const roofMat = M.colMat('#3a3d42', 0.3, 0.7);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9a2a, emissiveIntensity: 2 });
    this.mats = { wallMat, accMat, brick, ceilMat, glass, frame, roofMat, ledMat };
    const wall = (w, hh, d, x, y, z, mat) => { const m = M.B(w, hh, d, mat || wallMat, x, y, z, root); m.castShadow = true; return m; };
    this.openDoorway();

    // ---------------- Boden, Decke, Dach
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshStandardMaterial({ map: this.floorTex(8, 6), roughness: 0.55, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(8.2, 0.002, 0); floor.receiveShadow = true; root.add(floor);
    M.B(8.0, 0.05, 6.0, ceilMat, 8.2, 2.88, 0, root).castShadow = false;
    M.B(8.4, 0.12, 6.6, roofMat, 8.3, 2.98, 0, root);

    // ---------------- Wände
    wall(8.2, 2.9, 0.2, 8.3, 1.45, -3.1);
    M.B(8.0, 1.0, 0.01, accMat, 8.2, 0.5, -2.995, root, { noShadow: true });
    wall(0.2, 2.9, 0.8, 12.3, 1.45, -2.8);
    this.rightFill = [wall(0.2, 2.9, 1.6, 12.3, 1.45, -1.6), M.B(0.01, 1.0, 1.6, accMat, 12.195, 0.5, -1.6, root, { noShadow: true })];
    wall(0.2, 2.9, 4.0, 12.3, 1.45, 1.2);
    M.B(0.01, 1.0, 0.6, accMat, 12.195, 0.5, -2.7, root, { noShadow: true });
    M.B(0.01, 1.0, 3.8, accMat, 12.195, 0.5, 1.1, root, { noShadow: true });
    this.rightOuter = M.B(0.02, 2.95, 6.6, brick, 12.41, 1.47, 0, root);
    M.B(8.4, 2.95, 0.02, brick, 8.3, 1.47, -3.21, root);
    // Front: zwei Schaufenster, Schiebetür in der Mitte
    const fz = 3.1;
    wall(3.8, 0.55, 0.2, 6.1, 0.275, fz, accMat);
    wall(3.2, 0.55, 0.2, 10.8, 0.275, fz, accMat);
    wall(8.2, 0.55, 0.2, 8.3, 2.625, fz);
    for (const px of [4.35, 7.85, 9.35, 12.25]) wall(0.3, 1.8, 0.2, px, 1.45, fz);
    for (const [x, w] of [[6.1, 3.2], [10.8, 2.6]]) {
      M.B(w, 1.8, 0.02, glass, x, 1.45, fz, root, { noShadow: true });
      M.B(w, 0.04, 0.08, frame, x, 0.57, fz, root); M.B(w, 0.04, 0.08, frame, x, 2.33, fz, root);
      M.B(0.04, 1.8, 0.08, frame, x, 1.45, fz, root);
    }
    M.B(3.8, 0.55, 0.02, brick, 6.1, 0.275, 3.21, root); M.B(3.2, 0.55, 0.02, brick, 10.8, 0.275, 3.21, root);
    M.B(8.2, 0.55, 0.02, brick, 8.3, 2.625, 3.21, root);
    for (const px of [4.35, 7.85, 9.35, 12.25]) M.B(0.3, 1.8, 0.02, brick, px, 1.45, 3.21, root);
    M.B(0.12, 2.95, 0.04, brick, 4.16, 1.47, 3.21, root);
    // Schiebetür (öffnet automatisch)
    this.doorL = M.B(0.62, 2.3, 0.03, glass, 8.3, 1.15, 3.1, root, { noShadow: true });
    this.doorR = M.B(0.62, 2.3, 0.03, glass, 8.9, 1.15, 3.1, root, { noShadow: true });
    for (const [d, hx] of [[this.doorL, 0.26], [this.doorR, -0.26]]) {
      M.B(0.62, 0.05, 0.05, frame, 0, -1.13, 0, d); M.B(0.62, 0.05, 0.05, frame, 0, 1.13, 0, d);
      M.B(0.03, 0.18, 0.06, MAT.steel, hx, 0, 0.02, d);
    }
    M.B(1.3, 0.06, 0.12, frame, 8.6, 2.33, 3.1, root);
    // Ladenschild, Markise, Gehweg, Hecke
    const sign = M.plane(3.6, 0.45, new THREE.MeshStandardMaterial({ map: this.signTex('main', 'YOUR OWN ', 'PC STORE'), emissive: 0xffffff, emissiveMap: this.signTex('main', 'YOUR OWN ', 'PC STORE'), emissiveIntensity: 0.55, roughness: 0.5 }), root);
    sign.position.set(8.3, 2.62, 3.235);
    const aw = M.B(1.7, 0.05, 0.75, M.colMat('#c0392b', 0.1, 0.8), 8.6, 2.42, 3.55, root); aw.rotation.x = 0.12;
    const stone = M.colMat('#b8b3a8', 0, 0.95);
    const walk = M.plane(11.4, 1.4, stone, root); walk.rotation.x = -Math.PI / 2; walk.position.set(11.15, 0.004, 3.95); walk.receiveShadow = true;
    const path = M.plane(1.3, 5.2, stone, root); path.rotation.x = -Math.PI / 2; path.position.set(8.6, 0.003, 7.25); path.receiveShadow = true;
    const hedgeM = M.colMat('#3d6331', 0, 0.95);
    M.B(2.45, 0.9, 0.5, hedgeM, 6.72, 0.45, 9.8, root); M.B(7.5, 0.9, 0.5, hedgeM, 13.05, 0.45, 9.8, root); M.B(0.5, 0.9, 6.5, hedgeM, 16.8, 0.45, 6.55, root);
    for (const gx of [7.92, 9.28]) M.B(0.12, 1.15, 0.12, MAT.steelDark, gx, 0.575, 9.8, root);
    // Kollisionen
    W.colliders.push(
      { x0: 4.2, x1: 12.4, z0: -3.4, z1: -3.0 }, { x0: 4.2, x1: 8.0, z0: 3.0, z1: 3.3 }, { x0: 9.2, x1: 12.6, z0: 3.0, z1: 3.3 },
      { x0: 12.2, x1: 12.6, z0: -3.4, z1: -2.4 }, { x0: 12.2, x1: 12.6, z0: -0.8, z1: 3.3 },
      { x0: 5.4, x1: 17.0, z0: 9.55, z1: 10.05 }, { x0: 16.55, x1: 17.05, z0: -3.8, z1: 10.0 }, { x0: 12.4, x1: 17.0, z0: -3.8, z1: -3.35 });
    this.fillCol = { x0: 12.2, x1: 12.6, z0: -2.4, z1: -0.8 }; W.colliders.push(this.fillCol);

    // ---------------- Licht
    this.lights = [];
    const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ea, emissiveIntensity: 1.6 });
    for (const lx of [6.2, 10.2]) {
      M.B(1.4, 0.04, 0.45, panelMat, lx, 2.845, -0.2, root).castShadow = false;
      const pl = new THREE.PointLight(0xfff3e4, 5.5, 0, 2); pl.position.set(lx, 2.55, -0.2); root.add(pl); this.lights.push(pl);
    }

    // ---------------- Theke mit Kasse
    const ct = new THREE.Group(); ct.position.set(10.1, 0, -0.7); root.add(ct);
    M.B(3.0, 0.96, 0.56, M.colMat('#263240', 0.35, 0.55), 0, 0.48, 0, ct);
    M.B(3.12, 0.05, 0.72, MAT.woodTop, 0, 0.985, 0, ct);
    const logo = M.plane(1.7, 0.34, M.texMat(Tex.get('storeLogoSmall', 512, 100, (g, w, hh) => { g.clearRect(0, 0, w, hh); g.font = '700 46px Chakra Petch, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2a33a'; g.fillText('YOUR OWN PC STORE', w / 2, hh / 2); }, { clamp: true })), ct);
    logo.position.set(0, 0.62, 0.282);
    M.B(3.0, 0.02, 0.012, ledMat, 0, 0.93, 0.285, ct);
    M.RB(0.34, 0.1, 0.28, 0.02, MAT.black, 1.05, 1.06, -0.08, ct);
    const mon = M.monitor(0.34); mon.position.set(1.05, 1.01, 0.12); mon.rotation.y = Math.PI; ct.add(mon);
    this.reg = World.makeScreen(mon.userData.screen, 320, 180);
    M.C(0.03, 0.025, MAT.gold, -1.25, 1.022, 0.2, 'y', ct, 16);
    const regHit = M.B(0.5, 0.45, 0.45, MAT.hit, 1.05, 1.25, 0.02, ct);
    W.registerIA(regHit, { id: 'register', prompt: () => (Player.carrying ? null : { e: 'Kasse (Tagesbilanz & Preise)' }), act: k => { if (k === 'e') this.openRegister(); } });
    W.colliders.push({ x0: 8.55, x1: 11.65, z0: -1.06, z1: -0.34 });
    W.addSpot('counter', 'counter', 9.3, 1.012, -0.72, 0, ['pc', 'ware', 'box']);

    // ---------------- Ladenregal (Ware) hinter der Theke
    const sh = new THREE.Group(); sh.position.set(6.4, 0, -2.76); root.add(sh);
    const postM = M.colMat('#2f5fa0', 0.6, 0.45), boardM = M.colMat('#c9ccd0', 0.5, 0.45);
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) M.B(0.035, 1.95, 0.035, postM, sx * 1.38, 0.975, sz * 0.2, sh);
    this.shelfLevels = [0.1, 0.55, 1.0, 1.45, 1.9];
    for (const y of this.shelfLevels) M.B(2.8, 0.025, 0.46, boardM, 0, y, 0, sh);
    this.shelfGroup = new THREE.Group(); sh.add(this.shelfGroup);
    const shHit = M.B(2.85, 1.95, 0.5, MAT.hit, 0, 0.975, 0, sh);
    W.registerIA(shHit, {
      id: 'storeShelf',
      prompt: () => (Player.carrying ? (Player.carrying.type === 'ware' ? { e: 'Ware zurücklegen' } : null) : { e: 'Ware für Kunden holen', f: 'Lager ansehen' }),
      act: k => { if (Player.carrying) { if (Player.carrying.type === 'ware' && k === 'e') this.returnWare(Player.carrying); return; } if (k === 'e') this.pickWare(); else if (k === 'f') UI.openStorage(); },
    });
    this.wallSign('WARE & ZUBEHÖR', 1.4, 0.24, 6.4, 2.25, -2.985);
    W.colliders.push({ x0: 4.95, x1: 7.85, z0: -3.0, z1: -2.48 });

    // ---------------- Abholregal
    const ps = new THREE.Group(); ps.position.set(10.4, 0, -2.74); root.add(ps);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.B(0.04, 1.6, 0.04, postM, sx * 1.2, 0.8, sz * 0.22, ps);
    M.B(2.44, 0.03, 0.5, boardM, 0, 0.45, 0, ps); M.B(2.44, 0.03, 0.5, boardM, 0, 1.58, 0, ps);
    M.B(2.44, 1.6, 0.02, M.colMat('#3b4652', 0.3, 0.6), 0, 0.8, -0.24, ps);
    this.wallSign('ABHOLUNG', 1.0, 0.24, 10.4, 1.95, -2.985);
    ['pick0', 'pick1', 'pick2'].forEach((id, i) => W.addSpot(id, 'pick', 9.6 + i * 0.8, 0.465, -2.74, 0, ['pc']));
    W.colliders.push({ x0: 9.15, x1: 11.65, z0: -3.0, z1: -2.45 });

    // ---------------- PC-Ausstellung (Podest an der rechten Wand)
    M.B(0.72, 0.28, 2.16, M.colMat('#1f252d', 0.3, 0.5), 11.84, 0.14, 1.75, root);
    M.B(0.02, 0.02, 2.16, ledMat, 11.475, 0.27, 1.75, root);
    this.tags = [];
    ['show0', 'show1', 'show2'].forEach((id, i) => { const sp = W.addSpot(id, 'show', 11.86, 0.28, 1.05 + i * 0.7, 0, ['pc']); this.makeTag(sp, 11.47, 0.14, 1.05 + i * 0.7, -Math.PI / 2); });
    this.wallSign('PC-AUSSTELLUNG', 1.5, 0.26, 12.19, 2.15, 1.75, -Math.PI / 2);
    W.colliders.push({ x0: 11.46, x1: 12.2, z0: 0.66, z1: 2.84 });

    // ---------------- Abstellplätze, Möbelplätze
    [[6.4, 0.5], [7.2, 0.5], [6.4, 1.3], [7.2, 1.3]].forEach((p, i) => W.addSpot('sfloor' + i, 'floor', p[0], 0, p[1], 0, ['box', 'pc', 'ware', 'furn']));
    for (const id in W.spots) { const sp = W.spots[id]; if ((sp.kind === 'floor' || sp.kind === 'drop') && !sp.accepts.includes('furn')) sp.accepts.push('furn', 'ware'); }
    this.furnSpots([[5.05, 2.45, Math.PI, true], [7.05, 2.5, Math.PI], [11.6, 0.15, -Math.PI / 2], [4.72, -0.4, Math.PI / 2]], 0);
    const wb = W.addSpot('wbench2', 'furn', 4.65, 0, -1.85, Math.PI / 2, ['furn']);
    this.furnSpotPrompt(wb);

    // ---------------- Öffnungsschild an der Tür
    const osTex = on => Tex.textLabel(on ? 'GEÖFFNET' : 'GESCHLOSSEN', { w: 512, h: 180, size: 70, fg: '#ffffff', bg: on ? '#1f8f5f' : '#c43a3a' });
    this.osTex = osTex;
    this.openSign = M.plane(0.34, 0.12, new THREE.MeshBasicMaterial({ map: osTex(true), toneMapped: false }), root);
    this.openSign.position.set(9.35, 1.5, 2.99); this.openSign.rotation.y = Math.PI;
    this.openSign2 = M.plane(0.34, 0.12, new THREE.MeshBasicMaterial({ map: osTex(true), toneMapped: false }), root);
    this.openSign2.position.set(9.35, 1.5, 3.226);
    const osHit = M.B(0.4, 0.22, 0.08, MAT.hit, 9.35, 1.5, 2.97, root);
    W.registerIA(osHit, { id: 'openSign', prompt: () => (Player.carrying ? null : { e: this.st().open ? 'Laden schließen' : 'Laden öffnen' }), act: k => { if (k === 'e') this.toggleOpen(); } });
    this.updateOpenSign();
    this.refreshShelf();
    this.refreshTags(true);
  },
  furnSpots(list, start) {
    list.forEach((p, i) => { const sp = World.addSpot('furn' + (start + i), 'furn', p[0], 0, p[1], p[2] || 0, ['furn']); sp.big = !!p[3]; this.furnSpotPrompt(sp); });
  },
  furnSpotPrompt(sp) {
    const ia = sp.hit.userData.ia;
    ia.prompt = () => {
      const c = Player.carrying;
      if (!c || c.type !== 'furn' || sp.holds) return null;
      if (typeof Staff !== 'undefined' && Staff.slotOk && !Staff.slotOk(sp, c)) return null;
      return { e: 'Hier aufstellen' };
    };
  },
  buildStage2() {
    if (this.stage >= 2 || !this.built) return;
    this.stage = 2;
    const M = Models, W = World, root = this.root, { wallMat, accMat, brick, ceilMat, glass, frame, roofMat } = this.mats;
    const wall = (w, hh, d, x, y, z, mat) => { const m = M.B(w, hh, d, mat || wallMat, x, y, z, root); m.castShadow = true; return m; };
    for (const m of this.rightFill) if (m.parent) m.parent.remove(m);
    const ci = W.colliders.indexOf(this.fillCol); if (ci >= 0) W.colliders.splice(ci, 1);
    if (this.rightOuter && this.rightOuter.parent) this.rightOuter.parent.remove(this.rightOuter);
    M.B(0.01, 2.85, 0.8, wallMat, 12.405, 1.425, -2.8, root, { noShadow: true });
    M.B(0.01, 2.85, 4.0, wallMat, 12.405, 1.425, 1.2, root, { noShadow: true });
    wall(0.2, 0.6, 1.6, 12.3, 2.6, -1.6);
    const fr = M.colMat('#e9e6de', 0.1, 0.5);
    M.B(0.24, 2.3, 0.06, fr, 12.3, 1.15, -2.4, root); M.B(0.24, 2.3, 0.06, fr, 12.3, 1.15, -0.8, root); M.B(0.24, 0.06, 1.66, fr, 12.3, 2.3, -1.6, root);
    // Raum
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), new THREE.MeshStandardMaterial({ map: this.floorTex(4, 6), roughness: 0.55, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(14.4, 0.002, 0); floor.receiveShadow = true; root.add(floor);
    M.B(4.0, 0.05, 6.0, ceilMat, 14.4, 2.88, 0, root).castShadow = false;
    M.B(4.3, 0.12, 6.6, roofMat, 14.45, 2.98, 0, root);
    wall(4.2, 2.9, 0.2, 14.5, 1.45, -3.1); wall(0.2, 2.9, 6.4, 16.5, 1.45, 0);
    M.B(4.0, 1.0, 0.01, accMat, 14.4, 0.5, -2.995, root, { noShadow: true }); M.B(0.01, 1.0, 6.0, accMat, 16.395, 0.5, 0, root, { noShadow: true });
    wall(4.2, 0.55, 0.2, 14.5, 0.275, 3.1, accMat); wall(4.2, 0.55, 0.2, 14.5, 2.625, 3.1); wall(0.35, 1.8, 0.2, 16.425, 1.45, 3.1);
    M.B(3.85, 1.8, 0.02, glass, 14.325, 1.45, 3.1, root, { noShadow: true });
    M.B(3.85, 0.04, 0.08, frame, 14.325, 0.57, 3.1, root); M.B(3.85, 0.04, 0.08, frame, 14.325, 2.33, 3.1, root); M.B(0.04, 1.8, 0.08, frame, 14.325, 1.45, 3.1, root);
    M.B(4.2, 0.55, 0.02, brick, 14.5, 0.275, 3.21, root); M.B(4.2, 0.55, 0.02, brick, 14.5, 2.625, 3.21, root); M.B(0.35, 1.8, 0.02, brick, 16.425, 1.45, 3.21, root);
    M.B(0.02, 2.95, 6.6, brick, 16.61, 1.47, 0, root); M.B(4.3, 2.95, 0.02, brick, 14.5, 1.47, -3.21, root);
    const sign = M.plane(2.6, 0.36, new THREE.MeshStandardMaterial({ map: this.signTex('lounge', 'LOUNGE & ', 'WERKSTATT', 1024, 140, 64), emissive: 0xffffff, emissiveMap: this.signTex('lounge', 'LOUNGE & ', 'WERKSTATT', 1024, 140, 64), emissiveIntensity: 0.5 }), root);
    sign.position.set(14.4, 2.62, 3.235);
    this.wallSign('LOUNGE  →', 0.9, 0.2, 12.19, 2.5, -1.6, -Math.PI / 2);
    M.B(1.4, 0.04, 0.45, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ea, emissiveIntensity: 1.6 }), 14.4, 2.845, 0, root).castShadow = false;
    const pl = new THREE.PointLight(0xfff3e4, 5, 0, 2); pl.position.set(14.4, 2.55, 0); root.add(pl); this.lights.push(pl);
    W.colliders.push({ x0: 12.4, x1: 16.6, z0: -3.4, z1: -3.0 }, { x0: 16.4, x1: 16.8, z0: -3.4, z1: 3.3 }, { x0: 12.4, x1: 16.6, z0: 3.0, z1: 3.3 });
    // zweites Podest + Möbelplätze
    M.B(0.62, 0.25, 1.5, M.colMat('#1f252d', 0.3, 0.5), 14.3, 0.125, 0.9, root);
    M.B(0.62, 0.02, 0.02, this.mats.ledMat, 14.3, 0.245, 0.14, root);
    ['show3', 'show4'].forEach((id, i) => { const sp = W.addSpot(id, 'show', 14.3, 0.25, 0.55 + i * 0.7, 0, ['pc']); this.makeTag(sp, 13.985, 0.125, 0.55 + i * 0.7, -Math.PI / 2); });
    W.colliders.push({ x0: 13.98, x1: 14.62, z0: 0.14, z1: 1.66 });
    this.furnSpots([[13.3, -2.4, 0, true], [15.3, -2.4, 0, true], [15.85, 0.2, -Math.PI / 2, true], [13.2, 2.45, Math.PI], [15.6, 2.45, Math.PI], [12.9, 0.9, Math.PI / 2]], 4);
    this.refreshTags(true);
    Bus.emit('store:stage2');
  },

  // ------------------------------------------------------------ Schilder, Kasse, Regal
  makeTag(spot, x, y, z, ry) {
    const c = Tex.canvas(256, 120), t = Tex.tex(c, { clamp: true });
    const m = Models.plane(0.32, 0.15, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), this.root);
    m.position.set(x, y, z); m.rotation.y = ry;
    this.tags.push({ spot, c, t, key: null, uid: null, at: 0 });
  },
  refreshTags(force) {
    const now = performance.now();
    for (const T of this.tags) {
      const c = T.spot.holds, pc = c && c.type === 'pc' ? Game.s.pcs[c.data.pcUid] : null;
      const uid = pc ? pc.uid : null;
      if (!force && uid === T.uid && now - T.at < 8000 && T.key) continue;
      T.uid = uid; T.at = now;
      const lines = pc ? (pc.owner === 'player' ? [this.pcClass(pc), U.eur(this.pcList(pc))] : ['Kunden-PC', 'unverkäuflich']) : ['PC-Ausstellung', 'frei'];
      const key = lines.join('|'); if (key === T.key) continue; T.key = key;
      const g = T.c.getContext('2d');
      g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 256, 120); g.fillStyle = '#c0392b'; g.fillRect(0, 0, 256, 34);
      g.fillStyle = '#ffffff'; g.font = '700 21px Inter, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lines[0], 128, 18);
      g.fillStyle = '#1b1f24'; g.font = '700 44px Chakra Petch, Arial'; g.fillText(lines[1], 128, 80);
      T.t.needsUpdate = true;
    }
    this.drawRegister();
  },
  drawRegister() {
    const R = this.reg; if (!R || !Game.s) return;
    const st = this.st(), td = this.today();
    const key = [st.open, this.isOpen(), td.n, Math.round(td.rev), this.queue.length].join('|'); if (key === R.key) return; R.key = key;
    const g = R.ctx, w = R.w;
    g.fillStyle = '#0f1620'; g.fillRect(0, 0, w, R.h);
    g.fillStyle = '#f2a33a'; g.font = '700 30px Chakra Petch, Arial'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('KASSE', 16, 12);
    g.fillStyle = this.isOpen() ? '#46c98b' : '#ef5b5b'; g.font = '700 18px Inter, Arial'; g.textAlign = 'right'; g.fillText(this.isOpen() ? 'GEÖFFNET' : 'GESCHLOSSEN', w - 14, 20);
    g.textAlign = 'left'; g.fillStyle = '#dfe6ee'; g.font = '21px Inter, Arial';
    g.fillText('Kunden heute: ' + td.n, 16, 66); g.fillText('Umsatz heute: ' + U.eur(Math.round(td.rev)), 16, 98); g.fillText('Wartend: ' + this.queue.length, 16, 130);
    R.tex.needsUpdate = true;
  },
  refreshShelf() {
    const g = this.shelfGroup; if (!g || !Game.s) return;
    while (g.children.length) g.remove(g.children[0]);
    const units = this.units();
    const colors = { cpu: '#2b5fa8', mb: '#3b3f45', ram: '#7d2bd1', gpu: '#1e1f22', storage: '#2d8f6a', psu: '#2a2a2a', cooler: '#a8adb3', fan: '#202224', case: '#b08455', led: '#d63a8a' };
    const sizes = { cpu: [0.12, 0.05, 0.12], mb: [0.3, 0.07, 0.3], ram: [0.16, 0.04, 0.06], gpu: [0.32, 0.09, 0.16], storage: [0.12, 0.04, 0.1], psu: [0.2, 0.11, 0.18], cooler: [0.16, 0.18, 0.14], fan: [0.14, 0.04, 0.14], case: [0.26, 0.36, 0.4], led: [0.2, 0.03, 0.05] };
    let level = 1, x = -1.32;
    for (const cat of ['gpu', 'mb', 'psu', 'cpu', 'ram', 'storage', 'cooler', 'fan', 'led', 'case']) {
      const s = sizes[cat];
      for (const u of units.filter(v => v.def.cat === cat).slice(0, 10)) {
        if (x + s[0] > 1.36) { level++; x = -1.32; if (level >= this.shelfLevels.length) return; }
        const b = Models.RB(s[0], s[1], s[2], 0.004, Models.colMat(colors[cat], 0.2, 0.6), x + s[0] / 2, this.shelfLevels[level] + 0.013 + s[1] / 2, 0, g);
        b.castShadow = true; x += s[0] + 0.03;
      }
    }
  },
  toggleOpen() {
    const st = this.st(); st.open = !st.open;
    this.updateOpenSign(); this.drawRegister();
    Sfx.play('switch');
    UI.toast(st.open ? '🟢 Laden geöffnet (9–19 Uhr kommen Kunden).' : '🔴 Laden geschlossen – es kommen keine neuen Kunden.', 'info');
    OS.refreshApp && OS.refreshApp('store');
  },
  updateOpenSign() {
    if (!this.openSign) return;
    const on = this.st().open;
    this.openSign.material.map = this.osTex(on); this.openSign2.material.map = this.osTex(on);
    this.openSign.material.needsUpdate = true; this.openSign2.material.needsUpdate = true;
  },

  // ------------------------------------------------------------ Ware & Preise
  sellablePart(p) {
    if (p.loc !== 'inv' || p.owner !== 'player') return false;
    const d = CATALOG[p.def]; if (!d || ['supply', 'tool', 'furn', 'cmos'].includes(d.cat)) return false;
    if (p.known !== false && this.defective(p)) return false;
    return true;
  },
  units() {
    const groups = {};
    for (const p of Game.inventoryList()) {
      if (!this.sellablePart(p)) continue;
      const k = p.def + '|' + (p.used ? 'u' : 'n') + '|' + (p.known === false ? 'x' : 'k');
      (groups[k] = groups[k] || []).push(p);
    }
    const out = [];
    for (const k in groups) {
      const ps = groups[k], d = CATALOG[ps[0].def], kit = d.cat === 'ram' ? (d.kit || 1) : 1;
      for (let i = 0; i + kit <= ps.length; i += kit) out.push({ def: d, parts: ps.slice(i, i + kit), used: !!ps[0].used, known: ps[0].known !== false });
    }
    return out;
  },
  unitBase(d, used) { return Game.price(d) * (used ? 0.62 : 1); },
  unitList(u) { return this.pretty(this.unitBase(u.def, u.used) * this.markup()); },
  unitCost(u) {
    const d = u.def, per = d.kit ? Game.price(d) / d.kit : Game.price(d);
    return Math.round(U.sum(u.parts, p => (p.paid != null ? p.paid : p.used ? Game.usedValue(p) : per)) * 100) / 100;
  },
  unitTags(u) {
    const t = [[u.used ? 'gebraucht' : 'neu', u.used ? '' : 'new']];
    if (!u.known) t.push(['ungeprüft', 'bad']);
    if (u.parts.length > 1) t.push([u.parts.length + ' Stück', '']);
    return t;
  },
  unitFromWare(c) {
    const parts = (c.data.uids || []).map(uid => Game.s.parts[uid]).filter(Boolean);
    if (!parts.length) return null;
    return { def: CATALOG[c.data.def], parts, used: !!parts[0].used, known: parts[0].known !== false };
  },
  pickWare() {
    if (UI.modalOpen() || Player.carrying) return;
    const n = this.queue[0];
    const req = n && n.kind === 'buyPart' ? n.req : null;
    const units = this.units();
    const body = h('div', { class: 'store' });
    if (req) body.appendChild(h('div', { class: 'sc-wish' }, h('span', {}, 'Wunsch von ' + n.first), h('b', {}, this.reqShort(req))));
    else if (n && n.kind === 'buyPC') body.appendChild(h('p', { class: 'dim' }, n.first + ' sucht einen kompletten PC – den nimmst du aus der Ausstellung.'));
    if (!units.length) body.appendChild(h('p', { class: 'dim' }, 'Keine verkaufbare Ware im Lager. Bestell Nachschub am Büro-PC bei Teile-Express.'));
    const m = UI.modal({ title: 'Ware holen', body, wide: true, buttons: [{ label: 'Schließen', cls: 'ghost' }] });
    const byCat = {};
    for (const u of units) (byCat[u.def.cat] = byCat[u.def.cat] || []).push(u);
    for (const c of CAT_ORDER) {
      const L = byCat[c]; if (!L) continue;
      body.appendChild(h('div', { class: 'store-h' }, CAT[c].plural));
      const groups = {};
      for (const u of L) { const k = u.def.id + '|' + u.used + '|' + u.known; (groups[k] = groups[k] || []).push(u); }
      const keys = Object.keys(groups).sort((a, b) => (req && this.reqFits(req, groups[b][0]).ok ? 1 : 0) - (req && this.reqFits(req, groups[a][0]).ok ? 1 : 0));
      for (const k of keys) {
        const G = groups[k], u = G[0];
        const fit = req ? this.reqFits(req, u).ok : false;
        const img = h('img', { class: 'pr-img', alt: '' });
        const tu = Thumbs.get(u.def.id); if (tu) img.src = tu; else Thumbs.request(u.def.id, x => { if (x) img.src = x; });
        const tags = this.unitTags(u).map(t => h('span', { class: 'tag ' + t[1] }, t[0]));
        if (G.length > 1) tags.unshift(h('span', { class: 'tag cat' }, G.length + '× vorrätig'));
        if (fit) tags.unshift(h('span', { class: 'tag new' }, 'passt ✔'));
        body.appendChild(h('div', { class: 'pr' + (fit ? ' fit' : '') }, img,
          h('div', { class: 'pr-m' }, h('b', {}, Cat.fullName(u.def)), h('div', { class: 'pr-t' }, ...tags)),
          h('div', { class: 'pr-price' }, h('small', {}, 'Listenpreis'), h('b', {}, U.eur(this.unitList(u)))),
          h('button', { class: 'btn sm ' + (fit ? 'primary' : ''), onclick: () => { UI.closeModal(m); this.takeWare(u); } }, 'Entnehmen')));
      }
    }
  },
  takeWare(u) {
    if (Player.carrying) return;
    for (const p of u.parts) p.loc = 'ware';
    const d = u.def;
    const obj = Models.cardboardBox(0.3, 0.2, 0.26, (Cat.brandName(d) || CAT[d.cat].name).slice(0, 18), d.name.slice(0, 24));
    const c = { type: 'ware', obj, data: { uids: u.parts.map(p => p.uid), def: d.id, used: u.used, label: Cat.fullName(d) } };
    World.addCarry(c, null);
    Player.pickUp(c);
    World.refreshShelf();
    UI.toast('Du trägst: ' + Cat.fullName(d) + '. Gib es dem Kunden an der Theke (E).', 'info');
  },
  dropCarry(c) {
    if (Player.carrying === c) Player.carrying = null;
    World.removeCarry(c);
  },
  returnWare(c) {
    this.restoreWare(c.data);
    this.dropCarry(c);
    World.refreshShelf();
    Sfx.play('thud');
    UI.toast('Ware zurück ins Lager gelegt.', 'info');
  },
  restoreWare(data) { for (const uid of (data && data.uids) || []) { const p = Game.s.parts[uid]; if (p) p.loc = 'inv'; } },

  // ------------------------------------------------------------ Kundenwünsche (Teile)
  genPartReq() {
    const units = this.units();
    if (units.length && U.chance(0.7)) { const u = U.pick(units); return this.reqFromDef(u.def, u.used); }
    const cats = ['storage', 'ram', 'gpu', 'psu', 'fan', 'cooler', 'cpu', 'case'];
    if (Modding.unlocked()) cats.push('led');
    const pool = [];
    for (const c of cats) for (const d of Game.shopItems(c)) pool.push(d);
    return this.reqFromDef(U.pick(pool), false);
  },
  reqFromDef(d, used) {
    const r = { cat: d.cat, budget: null, spec: d.cat !== 'case' && U.chance(0.2) ? d.id : null };
    switch (d.cat) {
      case 'storage': r.gb = d.gb >= 2000 ? 2000 : d.gb >= 1000 ? 1000 : d.gb >= 500 ? 500 : 250; r.ssd = d.type !== 'hdd'; r.m2 = d.type === 'm2' && U.chance(0.35); break;
      case 'ram': r.mem = d.mem; r.gb = d.gb * (d.kit || 1); break;
      case 'gpu': r.tier = d.perf >= 95 ? '4k' : d.perf >= 55 ? '1440' : d.perf >= 33 ? '1080' : 'eco'; break;
      case 'psu': r.watt = Math.floor((d.real || d.watt) / 50) * 50; break;
      case 'fan': r.rgb = !!d.rgb; break;
      case 'cooler': r.socket = U.pick(d.sockets); r.aio = d.type === 'aio'; break;
      case 'cpu': case 'mb': r.socket = d.socket; break;
      case 'case': r.white = d.color === 'white'; break;
    }
    if (U.chance(0.4)) r.budget = Math.ceil(this.unitBase(d, used) * this.markup() * U.rand(1.0, 1.15) / 5) * 5;
    return r;
  },
  reqText(r) {
    if (r.spec) return 'genau das Modell „' + Cat.fullName(CATALOG[r.spec]) + '“';
    switch (r.cat) {
      case 'storage': return (r.ssd ? (r.m2 ? 'eine M.2-SSD' : 'eine SSD') : 'eine Festplatte oder SSD') + ' mit mindestens ' + gbText(r.gb);
      case 'ram': return r.gb + ' GB ' + r.mem + '-Arbeitsspeicher (zwei Riegel)';
      case 'gpu': return 'eine Grafikkarte für ' + GPU_TIER[r.tier];
      case 'psu': return 'ein Netzteil mit mindestens ' + r.watt + ' Watt';
      case 'fan': return r.rgb ? 'Gehäuselüfter mit RGB-Beleuchtung' : 'einen leisen Gehäuselüfter';
      case 'cooler': return (r.aio ? 'eine Wasserkühlung' : 'einen CPU-Kühler') + ' für Sockel ' + r.socket;
      case 'cpu': return 'einen Prozessor für Sockel ' + r.socket;
      case 'mb': return 'ein Mainboard für Sockel ' + r.socket;
      case 'case': return r.white ? 'ein weißes PC-Gehäuse' : 'ein PC-Gehäuse';
      case 'led': return 'einen ARGB-LED-Streifen';
    }
    return WISH[r.cat] || 'etwas';
  },
  reqShort(r) { const t = this.reqText(r); return t.charAt(0).toUpperCase() + t.slice(1) + (r.budget ? ' · bis ' + U.eur(r.budget) : ''); },
  partReqLine(n) {
    if (n.line) return n.line;
    const r = n.req, t = this.reqText(r), v = U.randi(0, 2);
    let s = SHELLO[n.persona] + ' ';
    s += v === 0 ? 'Ich suche ' + t + '.' : v === 1 ? (this.formal(n) ? 'Haben Sie ' : 'Habt ihr ') + t + '?' : 'Ich bräuchte ' + t + '.';
    if (r.budget) s += ' Mehr als ' + U.eur(r.budget) + ' möchte ich aber nicht ausgeben.';
    s += SFLAVOR[n.persona] || '';
    return (n.line = s);
  },
  reqFits(r, u) {
    const d = u.def;
    if (r.spec && d.id !== r.spec) return { ok: false, why: 'Hm, ich wollte eigentlich genau das Modell „' + Cat.fullName(CATALOG[r.spec]) + '“.' };
    if (d.cat !== r.cat) return { ok: false, why: 'Äh … ich brauche doch ' + (WISH[r.cat] || 'etwas anderes') + '!' };
    switch (r.cat) {
      case 'storage':
        if (d.gb < r.gb) return { ok: false, why: 'Die hat ja nur ' + gbText(d.gb) + ' – ich brauche mindestens ' + gbText(r.gb) + '.' };
        if (r.ssd && d.type === 'hdd') return { ok: false, why: 'Eine Festplatte? Ich wollte eine SSD, die ist viel schneller.' };
        if (r.m2 && d.type !== 'm2') return { ok: false, why: 'Ich brauche eine M.2-SSD – so ein kleines Kärtchen fürs Mainboard.' };
        break;
      case 'ram':
        if (d.mem !== r.mem) return { ok: false, why: d.mem + '? Mein Mainboard nimmt nur ' + r.mem + '.' };
        if (d.gb * (d.kit || 1) < r.gb) return { ok: false, why: 'Das sind nur ' + d.gb * (d.kit || 1) + ' GB. Ich brauche ' + r.gb + ' GB.' };
        break;
      case 'gpu': if (d.perf < GPU_PERF[r.tier]) return { ok: false, why: 'Reicht die wirklich für ' + GPU_TIER[r.tier] + '? Ich glaube, die ist zu schwach.' }; break;
      case 'psu': if ((d.real || d.watt) < r.watt) return { ok: false, why: 'Nur ' + (d.real || d.watt) + ' Watt? Ich brauche mindestens ' + r.watt + '.' }; break;
      case 'fan': if (r.rgb && !d.rgb) return { ok: false, why: 'Der leuchtet ja gar nicht! Ich wollte RGB.' }; break;
      case 'cooler':
        if (!d.sockets.includes(r.socket)) return { ok: false, why: 'Passt der überhaupt auf ' + r.socket + '? Laut Packung nicht.' };
        if (r.aio && d.type !== 'aio') return { ok: false, why: 'Ich wollte eine Wasserkühlung, keinen Luftkühler.' };
        if (d.type === 'stock') return { ok: false, why: 'Das ist doch so ein Boxed-Kühler – so einen habe ich schon.' };
        break;
      case 'cpu': case 'mb': if (d.socket !== r.socket) return { ok: false, why: 'Der Sockel passt nicht – ich habe ' + r.socket + '.' }; break;
      case 'case': if (r.white && d.color !== 'white') return { ok: false, why: 'Ich wollte doch ein weißes Gehäuse!' }; break;
    }
    return { ok: true };
  },
  tutReq() {
    const u = this.units().filter(x => !x.used);
    const ssd = u.find(x => x.def.cat === 'storage' && x.def.type !== 'hdd');
    if (ssd) return { cat: 'storage', gb: Math.min(1000, ssd.def.gb), ssd: true, budget: null, spec: null };
    if (u.length) { const r = this.reqFromDef(u[0].def, false); r.spec = null; r.budget = null; return r; }
    return { cat: 'storage', gb: 1000, ssd: true, budget: null, spec: null };
  },

  // ------------------------------------------------------------ Fertig-PCs
  showPCs() {
    const out = [];
    for (const id of ['show0', 'show1', 'show2', 'show3', 'show4']) {
      const sp = World.spots[id]; if (!sp || !sp.holds || sp.holds.type !== 'pc') continue;
      const pc = Game.s.pcs[sp.holds.data.pcUid]; if (pc && pc.owner === 'player') out.push({ spot: sp, c: sp.holds, pc });
    }
    return out;
  },
  pcValueRaw(pc, f) {
    let v = 0;
    for (const p of [PCSim.P(pc.caseUid), ...PCSim.installed(pc).map(e => e.part)]) {
      if (!p || p.included) continue; const d = CATALOG[p.def]; if (!d) continue;
      v += (d.kit ? Game.price(d) / d.kit : Game.price(d)) * f * (f < 1 && d.legacy ? 0.65 : 1);
    }
    return v;
  },
  pcValue(pc) {
    let v = 60;
    for (const p of [PCSim.P(pc.caseUid), ...PCSim.installed(pc).map(e => e.part)]) {
      if (!p || p.included) continue; const d = CATALOG[p.def]; if (!d) continue;
      v += (d.kit ? Game.price(d) / d.kit : Game.price(d)) * (p.used ? 0.6 : 1);
    }
    return v;
  },
  pcList(pc) { return this.pretty(this.pcValue(pc) * this.markup()); },
  pcClass(pc) {
    const pf = PCSim.perf(pc); if (!pf.cpuD) return 'unvollständig';
    if (pf.gD && pf.fps('neon', 2160) >= 60) return '4K-Gaming';
    if (pf.gD && pf.fps('neon', 1440) >= 60) return '1440p-Gaming';
    if (pf.gD && pf.fps('neon', 1080) >= 60) return '1080p-Gaming';
    return pf.gpuPerf > 0 ? 'Office & Multimedia' : 'unvollständig';
  },
  genPCReq() {
    const pcs = this.showPCs();
    let prof;
    if (pcs.length && U.chance(0.7)) prof = { '4K-Gaming': 'g4k', '1440p-Gaming': 'g1440', '1080p-Gaming': 'g1080' }[this.pcClass(U.pick(pcs).pc)] || 'office';
    else prof = U.weighted([['office', 3], ['g1080', 4], ['g1440', 3], ['g4k', 1]], x => x[1])[0];
    const P = {
      office: { budget: U.pick([600, 700, 800]), res: null, ram: 8, title: 'einen leisen PC fürs Büro und fürs Internet' },
      g1080: { budget: U.pick([1000, 1200, 1300]), res: 1080, ram: 16, title: 'einen Gaming-PC für 1080p' },
      g1440: { budget: U.pick([1600, 1800, 2100]), res: 1440, ram: 16, title: 'einen Gaming-PC für 1440p' },
      g4k: { budget: U.pick([3000, 3500, 4000]), res: 2160, ram: 32, title: 'einen 4K-Gaming-PC – das volle Programm' },
    }[prof];
    const r = Object.assign({ prof, white: U.chance(0.15) }, P);
    const want = { office: 'Office & Multimedia', g1080: '1080p-Gaming', g1440: '1440p-Gaming', g4k: '4K-Gaming' }[prof];
    const match = pcs.find(x => this.pcClass(x.pc) === want && !this.pcProblems(x.pc, r).length);
    if (match) r.budget = Math.min(Math.round(P.budget * 1.4 / 50) * 50, Math.max(r.budget, Math.ceil(this.pcList(match.pc) * (1 + 0.12 * Math.random()) / 50) * 50));
    return r;
  },
  pcReqShort(r) {
    return [r.res ? (r.res === 2160 ? '4K' : r.res + 'p') + '-Gaming (Neonstadt 2099 mit 60 FPS)' : 'Büro & Internet', 'mind. ' + r.ram + ' GB RAM', 'SSD', 'Fenster installiert', r.white ? 'weißes Gehäuse' : null, 'bis ' + U.eur(r.budget)].filter(Boolean).join(' · ');
  },
  pcProblems(pc, r) {
    const out = [];
    const iss = PCSim.issues(pc);
    if (iss.some(i => i.code === 'nopower' || i.code.startsWith('post_'))) return ['Der startet ja nicht mal!'];
    const os = Game.osOf(pc);
    if (!os) return ['Da ist ja gar kein Betriebssystem drauf.'];
    if ((os.viruses || []).some(v => v.active) || os.hijack) out.push('Da poppt ja Werbung auf – der hat Viren!');
    if (PCSim.get(pc, 'gpu') && os.driver !== 'current') out.push('Der Grafiktreiber fehlt ja noch.');
    if (!pc.panelOn) out.push('Da fehlt ja das Seitenteil!');
    if (iss.some(i => i.code === 'oc_unstable' || i.code === 'gpu_oc_unstable')) out.push('Der stürzt ja ab – die Übertaktung ist instabil!');
    if (iss.some(i => ['hot_cpu', 'hot_gpu', 'overheat_cpu', 'overheat_gpu', 'psu_weak'].includes(i.code))) out.push('Der wird beim Spielen zu heiß oder geht aus – so nicht!');
    const pf = PCSim.perf(pc);
    if (r.res) { const f = pf.fps('neon', r.res); if (f < 60) out.push('Neonstadt 2099 läuft in ' + RES[r.res].label + ' nur mit ' + f + ' FPS – ich wollte 60.'); }
    if (pf.ram.goodGb < r.ram) out.push('Nur ' + pf.ram.goodGb + ' GB Arbeitsspeicher? Ich brauche mindestens ' + r.ram + ' GB.');
    const bd = PCSim.bootDrive(pc); if (bd && CATALOG[bd.part.def].type === 'hdd') out.push('Mit einer Festplatte? Ich will eine schnelle SSD.');
    if (r.white && PCSim.caseDef(pc).color !== 'white') out.push('Ich wollte doch ein weißes Gehäuse.');
    return out;
  },
  removePC(c) {
    const pc = Game.s.pcs[c.data.pcUid];
    this.dropCarry(c);
    if (!pc) return;
    const v = Game.views[pc.uid]; if (v) v.dispose(); delete Game.views[pc.uid];
    for (const e of PCSim.installed(pc)) delete Game.s.parts[e.uid];
    delete Game.s.parts[pc.caseUid]; delete Game.s.pcs[pc.uid]; delete Game.carryOf[pc.uid];
  },

  // ------------------------------------------------------------ Ankauf, Reparatur, Beratung vorbereiten
  defectFor(d) { return d.cat === 'gpu' ? U.pick(['artifact', 'broken']) : d.cat === 'storage' ? 'smart' : d.cat === 'cooler' ? 'fanDead' : d.cat === 'fan' ? 'dead' : 'broken'; },
  defectText(d, k) {
    if (k === 'artifact') return 'Bildfehler im Test – die Karte ist defekt.';
    if (k === 'smart') return 'SMART-Werte im roten Bereich – das Laufwerk stirbt.';
    if (k === 'fanDead') return 'Der Lüfter am Kühler dreht nicht mehr.';
    if (k === 'dead') return 'Der Lüfter dreht nicht.';
    return { gpu: 'Kein Bild – die Grafikkarte ist tot.', psu: 'Der Netzteil-Tester zeigt nichts an – tot.', ram: 'Speichertest: Fehler!', mb: 'Kein POST – das Board ist hinüber.' }[d.cat] || 'Defekt.';
  },
  applyDefect(p, k) { if (k === 'artifact') p.artifact = true; else if (k === 'smart') p.smart = 'bad'; else if (k === 'fanDead') p.fanDead = true; else if (k === 'dead') p.dead = true; else p.broken = true; },
  genUsedPart(fixed) {
    let d;
    if (fixed && fixed.def && CATALOG[fixed.def]) d = CATALOG[fixed.def];
    else {
      const cat = U.pick(['gpu', 'gpu', 'gpu', 'cpu', 'ram', 'storage', 'psu', 'cooler', 'mb']), day = Game.s.time.day;
      d = U.pick(Cat.all().filter(x => x.cat === cat && x.released <= day && x.basePrice >= 25 && !(x.future && day - x.released < 10)));
    }
    const n = d.cat === 'ram' ? (d.kit || 2) : 1;
    const broken = !fixed && d.cat !== 'cpu' && U.chance(0.25);
    const honest = broken && U.chance(0.35);
    const fair = Math.max(5, Math.round(Game.price(d) * 0.45 * (d.legacy ? 0.65 : 1)));
    const name = Cat.fullName(d);
    const o = { type: 'part', def: d.id, n, broken, honest, fair, defect: broken ? this.defectFor(d) : null, inspected: false, claimWorking: !honest };
    if (honest) { o.min = Math.max(2, Math.round(fair * 0.1)); o.ask = Math.max(4, Math.round(fair * 0.3)); o.claim = 'Ich habe hier ' + name + '. Ehrlich gesagt: ' + this.defectText(d, o.defect) + ' Gibst du mir trotzdem ein paar Euro für Ersatzteile?'; }
    else { o.min = Math.round(fair * (0.72 + 0.18 * Math.random())); o.ask = Math.round(fair * (1.2 + 0.25 * Math.random())); o.claim = 'Ich möchte das hier verkaufen: ' + name + '. ' + U.pick(['Lief bis zuletzt einwandfrei!', 'Funktioniert top, ich habe nur aufgerüstet.', 'Ist wie neu, kaum benutzt!']); }
    if (fixed) { o.min = Math.round(fair * 0.8); o.ask = Math.round(fair * 1.2); }
    return o;
  },
  genUsedPC(n) {
    const s = Game.s;
    const stub = { id: 'a' + (s.seq++), customer: n.cust, faults: [], reqs: [], pay: {} };
    const pc = Game.buildCustomerPC(stub, { era: U.pick(['old', 'old', 'mid', 'mid', 'new']), tier: U.pick(['budget', 'mid', 'mid', 'high']) });
    pc.owner = 'ankauf:' + stub.id;
    const pool = U.shuffle(['dust', 'viruses', 'ram_dead', 'psu_dead', 'cmos', 'paste_dry', 'driver', 'gpu_artifact', 'cpufan_dead']);
    const want = U.chance(0.55) ? pool.slice(0, U.randi(1, 2)) : [];
    const applied = [];
    for (const f of want) { const F = FAULTS[f]; if (F.need && !F.need(pc)) continue; F.apply(pc, stub); applied.push(f); }
    const value = this.pcValueRaw(pc, 0.45);
    const honest = applied.length > 0 && U.chance(0.45);
    const fair = Math.max(20, Math.round(value * (applied.length ? 0.8 : 1) / 5) * 5);
    const cpu = PCSim.D(PCSim.get(pc, 'cpu')), gpu = PCSim.D(PCSim.get(pc, 'gpu'));
    const o = { type: 'pc', pcUid: pc.uid, faults: applied, honest, fair, broken: applied.length > 0, inspected: false, claimWorking: !honest,
      caseDef: PCSim.P(pc.caseUid).def, label: 'PC mit ' + Cat.fullName(cpu) + (gpu ? ' & ' + Cat.fullName(gpu) : ''), newValue: Math.round(this.pcValueRaw(pc, 1)) };
    if (honest) { o.min = Math.round(fair * 0.55); o.ask = Math.round(fair * 0.95); o.claim = 'Ich verkaufe meinen alten PC. Ehrlich gesagt: ' + applied.map(f => FAULTS[f].part).join(' und ') + ' – da stimmt etwas nicht.'; }
    else { o.min = Math.round(value * (0.65 + 0.15 * Math.random())); o.ask = Math.round(value * (1.15 + 0.25 * Math.random())); o.claim = 'Ich will meinen alten PC loswerden – ' + U.pick(['läuft einwandfrei!', 'top gepflegt, nie übertaktet!', 'ich brauche Platz für einen neuen.']); }
    n.pendingPc = pc.uid;
    return o;
  },
  makeStoreJob(n, easy) {
    const type = easy ? 'repair' : U.weighted([['repair', 6], ['virus', 3], ['clean', 2], ['upgrade', 1]], x => x[1])[0];
    const orig = Game.customerFor;
    let job;
    Game.customerFor = () => n.cust;
    try { job = Game.genJob(type); } finally { Game.customerFor = orig; }
    if (easy) {
      const f = U.pick(['psu_switch', 'fpanel', 'ram_loose', 'gpu_power', 'cpufan_cable']);
      job.faults = [f]; job.spec = f === 'gpu_power' ? { era: 'mid' } : null; job.explicit = false;
      job.title = FAULTS[f].title; job.text = SHELLO[n.persona] + ' ' + U.pick(FAULTS[f].sym); job.diff = 1; job.pay.labor = 60;
    }
    job.source = 'store'; job.story = !!easy;
    return Game.priceJob(job);
  },
  genAdvice() {
    const day = Game.s.time.day;
    const cur = cat => Cat.all().filter(d => d.cat === cat && !d.legacy && d.released <= day);
    const yesNo = ok => [{ t: 'Ja, das passt.', ok }, { t: 'Nein, das passt nicht.', ok: !ok }];
    const T = U.pick(['psu', 'psu', 'socket', 'ram', 'gpu', 'boot', 'virus', 'cmos', 'paste'].concat(Story.ocOff ? [] : ['oc']));
    if (T === 'psu') {
      const g = U.pick(cur('gpu')), w = U.pick([450, 550, 650, 750, 850, 1000]), rec = Cat.recPsu(g), ok = w >= rec;
      return { text: 'Ich will mir eine ' + Cat.fullName(g) + ' holen. Reicht dafür mein ' + w + '-Watt-Netzteil?', opts: [{ t: 'Ja, das reicht.', ok }, { t: 'Nein, da brauchst du ein stärkeres.', ok: !ok }], why: 'Laut Datenblatt werden für die Karte ' + rec + ' W empfohlen.' };
    }
    if (T === 'socket') {
      const c = U.pick(cur('cpu')), same = U.chance(0.5), mbs = cur('mb').filter(m => (m.socket === c.socket) === same), m = mbs.length ? U.pick(mbs) : U.pick(cur('mb'));
      return { text: 'Passt ein ' + Cat.fullName(c) + ' auf mein Mainboard ' + Cat.fullName(m) + '?', opts: yesNo(m.socket === c.socket), why: 'Laut Packung hat der Prozessor Sockel ' + c.socket + ' und das Board ' + m.socket + '.' };
    }
    if (T === 'ram') {
      const m = U.pick(cur('mb')), same = U.chance(0.5), rs = cur('ram').filter(r => (r.mem === m.mem) === same), r = rs.length ? U.pick(rs) : U.pick(cur('ram'));
      return { text: 'Kann ich ' + Cat.fullName(r) + ' in mein ' + Cat.fullName(m) + ' stecken?', opts: yesNo(r.mem === m.mem), why: 'Laut Handbuch nimmt das Board nur ' + m.mem + '.' };
    }
    if (T === 'gpu') {
      const L = cur('gpu'); const a = U.pick(L); let b = U.pick(L), guard = 0;
      while (Math.abs(a.perf - b.perf) < 8 && guard++ < 30) b = U.pick(L);
      const best = a.perf >= b.perf ? a : b;
      return { text: 'Was ist schneller zum Zocken: ' + Cat.fullName(a) + ' oder ' + Cat.fullName(b) + '?', opts: U.shuffle([{ t: Cat.fullName(a), ok: a === best }, { t: Cat.fullName(b), ok: b === best && a !== b }]), why: 'Im Test war die ' + Cat.fullName(best) + ' deutlich schneller.' };
    }
    const F = {
      boot: { text: 'Mein PC braucht morgens fünf Minuten zum Hochfahren. Was bringt am meisten?', opts: [{ t: 'Eine SSD statt der alten Festplatte', ok: true }, { t: 'Eine neue Maus', ok: false }, { t: 'Einen größeren Monitor', ok: false }], why: 'Mein Nachbar sagt, eine SSD wäre das Richtige.' },
      virus: { text: 'Bei mir poppt dauernd Werbung auf, obwohl ich gar nichts installiert habe. Was soll ich tun?', opts: [{ t: 'Virenscan machen und den Mist entfernen', ok: true }, { t: 'Einen neuen Monitor kaufen', ok: false }, { t: 'Einfach öfter neu starten', ok: false }], why: 'Das klingt doch eher nach Viren.' },
      cmos: { text: 'Jedes Mal, wenn ich den PC vom Strom nehme, stimmt danach die Uhrzeit nicht mehr. Woran liegt das?', opts: [{ t: 'Die CMOS-Knopfzelle ist leer – tauschen', ok: true }, { t: 'Das Netzteil ist zu stark', ok: false }, { t: 'Zu wenig Arbeitsspeicher', ok: false }], why: 'Da ist doch bestimmt die kleine Batterie auf dem Mainboard leer.' },
      oc: { text: 'Mein Kumpel sagt, ich soll meine CPU mit 1,55 Volt übertakten. Gute Idee?', opts: [{ t: 'Bloß nicht – über 1,40 V geht sie auf Dauer kaputt', ok: true }, { t: 'Klar, je mehr Volt, desto schneller', ok: false }, { t: 'Nur, wenn der PC leise ist', ok: false }], why: 'So viel Spannung ist doch gefährlich.' },
      paste: { text: 'Mein Prozessor wird beim Spielen über 95 Grad heiß, obwohl die Lüfter laufen. Was kann das sein?', opts: [{ t: 'Alte Wärmeleitpaste oder Staub – reinigen und neu auftragen', ok: true }, { t: 'Das ist ganz normal', ok: false }, { t: 'Die Grafikkarte ist zu schwach', ok: false }], why: 'Bei 95 Grad stimmt doch etwas mit der Kühlung nicht.' },
    }[T];
    return { text: F.text, opts: U.shuffle(F.opts.slice()), why: F.why };
  },

  // ------------------------------------------------------------ Kunden-Figuren
  look(cust) {
    const r = U.seeded(U.hash(cust.name || 'x'));
    const pick = a => a[Math.floor(r() * a.length)];
    const p = cust.persona;
    return {
      skin: pick(NPC_SKIN), hair: p === 'senior' ? pick(['#c9c9c9', '#a8a8a8', '#e0ddd5']) : pick(NPC_HAIR),
      shirt: cust.color || pick(AV_COLORS), pants: pick(NPC_PANTS), hairStyle: Math.floor(r() * 3),
      glasses: p === 'picky' || p === 'senior' || r() < 0.15, cap: p === 'teen' && r() < 0.7, capColor: pick(['#c0392b', '#2c3e50', '#27ae60', '#f39c12']),
      shirt2: cust.shirt2 || null,
    };
  },
  person(look) {
    const M = Models, g = new THREE.Group();
    const skin = M.colMat(look.skin, 0, 0.75), shirt = M.colMat(look.shirt, 0.05, 0.85), pants = M.colMat(look.pants, 0.05, 0.85), hair = M.colMat(look.hair, 0, 0.9), shoe = M.colMat('#1e1f22', 0.1, 0.6);
    const hip = 0.9;
    const leg = sx => { const p = new THREE.Group(); p.position.set(sx * 0.085, hip, 0); g.add(p); M.RB(0.13, 0.84, 0.14, 0.05, pants, 0, -0.42, 0, p); M.RB(0.12, 0.07, 0.24, 0.03, shoe, 0, -0.86, 0.04, p); return p; };
    const legL = leg(-1), legR = leg(1);
    M.RB(0.38, 0.6, 0.22, 0.08, shirt, 0, hip + 0.3, 0, g);
    if (look.shirt2) M.B(0.3, 0.25, 0.005, M.colMat(look.shirt2, 0, 0.8), 0, hip + 0.38, 0.112, g, { noShadow: true });
    const arm = sx => { const p = new THREE.Group(); p.position.set(sx * 0.235, hip + 0.56, 0); g.add(p); M.RB(0.095, 0.55, 0.11, 0.04, shirt, 0, -0.26, 0, p); M.mesh(M.geo('npcHand', () => new THREE.SphereGeometry(0.048, 10, 8)), skin, 0, -0.56, 0, p); return p; };
    const armL = arm(-1), armR = arm(1);
    M.C(0.05, 0.1, skin, 0, hip + 0.64, 0, 'y', g, 10);
    const head = M.mesh(M.geo('npcHead', () => new THREE.SphereGeometry(0.115, 18, 14)), skin, 0, hip + 0.8, 0, g);
    head.scale.set(0.95, 1.05, 1);
    M.mesh(M.geo('npcHair' + look.hairStyle, () => new THREE.SphereGeometry(0.123, 18, 10, 0, Math.PI * 2, 0, Math.PI * (look.hairStyle === 1 ? 0.62 : 0.5))), hair, 0, hip + 0.815, -0.006, g);
    if (look.hairStyle === 2) M.RB(0.2, 0.22, 0.08, 0.03, hair, 0, hip + 0.73, -0.085, g);
    for (const sx of [-1, 1]) M.B(0.022, 0.026, 0.01, MAT.black, sx * 0.042, hip + 0.82, 0.108, g, { noShadow: true });
    if (look.glasses) {
      const gm = M.colMat('#222222', 0.5, 0.3);
      for (const sx of [-1, 1]) M.B(0.05, 0.034, 0.006, gm, sx * 0.045, hip + 0.82, 0.117, g, { noShadow: true });
      M.B(0.04, 0.008, 0.006, gm, 0, hip + 0.826, 0.117, g, { noShadow: true });
    }
    if (look.cap) { const cm = M.colMat(look.capColor, 0.1, 0.7); M.C(0.125, 0.06, cm, 0, hip + 0.9, 0, 'y', g, 18); M.B(0.16, 0.012, 0.11, cm, 0, hip + 0.875, 0.12, g); }
    g.userData.anim = { legL, legR, armL, armR };
    return g;
  },
  bubbleTex(icon) {
    return Tex.get('bub:' + icon, 128, 128, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.fillStyle = 'rgba(255,255,255,0.96)'; g.beginPath(); g.arc(64, 56, 46, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(50, 94); g.lineTo(64, 122); g.lineTo(78, 94); g.fill();
      g.font = '54px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#222';
      g.fillText(icon, 64, 60);
    }, { clamp: true });
  },
  randomCustomer() {
    let c = null;
    for (let i = 0; i < 6; i++) { c = Game.customerFor(null); if (!this.npcs.some(n => n.name === c.name)) break; }
    return c;
  },
  slotPos(i) { const q = SL.queue; return i < q.length ? q[i].slice() : [9.0 + (i - q.length) * 0.45, 2.6]; },
  spawn(kind, opt) {
    opt = opt || {};
    const cust = opt.cust || this.randomCustomer();
    const g = this.person(this.look(cust));
    const fromLeft = U.chance(0.5);
    g.position.set(fromLeft ? -14 : 28, 0, SL.street[1] + U.rand(-0.25, 0.25));
    g.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
    this.root.add(g);
    const hit = Models.B(0.55, 1.85, 0.5, MAT.hit, 0, 0.92, 0, g);
    const bub = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleTex(SC_KINDS[kind].icon), transparent: true, depthWrite: false }));
    bub.scale.set(0.3, 0.3, 1); bub.position.y = 2.05; bub.visible = false; g.add(bub);
    const n = { id: U.uid('n'), kind, cust, name: cust.name, first: cust.first || cust.name.split(' ')[0], persona: cust.persona || 'normal', g, hit, bub, fromLeft,
      path: [], state: 'walk', slot: -1, speed: U.rand(1.05, 1.35), phase: U.rand(0, 6), talked: false, waitMin: 0, patience: opt.tut ? 5 : U.randi(2, 4),
      seed: opt.tut ? 1 : Math.random(), tut: opt.tut || null, page: 'intro', say: null, pause: 0, face: null };
    if (opt.job) n.job = opt.job;
    switch (kind) {
      case 'buyPart': n.req = opt.req || this.genPartReq(); break;
      case 'buyPC': n.req = this.genPCReq(); break;
      case 'repair': n.job = this.makeStoreJob(n, opt.tut === 'repair'); break;
      case 'sellPart': n.offer = this.genUsedPart(opt.fixed); break;
      case 'sellPC': n.offer = this.genUsedPC(n); break;
      case 'advice': n.q = this.genAdvice(); break;
    }
    World.registerIA(hit, { id: 'npc:' + n.id, npc: n, prompt: () => this.npcPrompt(n), act: k => this.npcAct(n, k) });
    this.npcs.push(n); this.queue.push(n); n.slot = this.queue.length - 1;
    const route = [SL.street, SL.gate, SL.outside, SL.inside].map(p => [p[0] + U.rand(-0.12, 0.12), p[1]]);
    if (kind === 'buyPC' && this.showPCs().length) route.push([SL.show[0], SL.show[1], 4, Math.PI / 2]);
    route.push(this.slotPos(n.slot));
    n.path = route;
    return n;
  },
  reslot() {
    this.queue.forEach((n, i) => {
      if (n.slot === i) return;
      n.slot = i;
      const p = this.slotPos(i);
      if (n.state === 'queue') { n.state = 'walk'; n.path = [p]; n.bub.visible = false; }
      else if (n.state === 'walk' && n.path.length) n.path[n.path.length - 1] = p;
    });
  },
  leave(n) {
    const i = this.queue.indexOf(n); if (i >= 0) this.queue.splice(i, 1);
    if (n.pendingPc) { Game.discardPC(n.pendingPc); n.pendingPc = null; }
    if (n.kind === 'pickup' && n.job && n.job.status !== 'done') { delete this.rt.returning[n.job.id]; n.job.returnAt = this.absNow() + 60; }
    n.state = 'leave'; n.bub.visible = false; n.pause = 0;
    n.path = [SL.inside, SL.outside, SL.gate, SL.street, [n.fromLeft ? -14 : 28, SL.street[1]]].map(p => [p[0] + U.rand(-0.12, 0.12), p[1]]);
    this.reslot();
    this.drawRegister();
  },
  despawn(n) {
    World.unregisterIA(n.g);
    if (n.g.parent) n.g.parent.remove(n.g);
    n.bub.material.dispose();
    const i = this.npcs.indexOf(n); if (i >= 0) this.npcs.splice(i, 1);
    const q = this.queue.indexOf(n); if (q >= 0) { this.queue.splice(q, 1); this.reslot(); }
  },
  clearAll() {
    if (this.dlg) this.close();
    for (const n of this.npcs.slice()) { if (n.pendingPc) { Game.discardPC(n.pendingPc); n.pendingPc = null; } this.despawn(n); }
    this.npcs = []; this.queue = []; this.rt.returning = {};
  },
  arrived(n) {
    if (n.state === 'leave') { this.despawn(n); return; }
    n.state = 'queue'; n.face = Math.PI; n.bub.visible = true;
    // Wer schon da ist, rückt vor Kunden, die noch unterwegs sind
    let i = this.queue.indexOf(n);
    while (i > 0 && this.queue[i - 1].state === 'walk') { const t = this.queue[i - 1]; this.queue[i - 1] = n; this.queue[i] = t; i--; }
    if (i !== n.slot) { this.reslot(); return; }
    if (this.queue[0] === n && !n.announced) {
      n.announced = true;
      const far = Main.mode !== 'fp' || Math.hypot(Player.pos.x - 10.1, Player.pos.z + 1.4) > 4.5;
      if (far && !(typeof Staff !== 'undefined' && Staff.salesOnDuty && Staff.salesOnDuty())) { Sfx.play('notify'); UI.toast('🛎 ' + n.name + ' wartet an der Theke – ' + SC_KINDS[n.kind].label + '.', 'info'); }
    }
  },
  angLerp(a, b, t) { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; },

  // ------------------------------------------------------------ Hauptschleife
  update(dt) {
    if (!this.built || !Game.s) return;
    if (this.doorL) {
      let near = Math.hypot(Player.pos.x - 8.6, Player.pos.z - 3.1) < 1.8;
      if (!near) for (const n of this.npcs) if (Math.hypot(n.g.position.x - 8.6, n.g.position.z - 3.1) < 1.8) { near = true; break; }
      this.doorT = U.clamp(this.doorT + (near ? dt : -dt) * 2.2, 0, 1);
      const e = U.ease.inOut(this.doorT);
      this.doorL.position.x = 8.3 - 0.58 * e; this.doorR.position.x = 8.9 + 0.58 * e;
    }
    for (const n of this.npcs.slice()) this.moveNpc(n, dt);
    this._t += dt;
    if (this._t >= 0.5) { const t = this._t; this._t = 0; this.tick(t); }
  },
  moveNpc(n, dt) {
    const g = n.g, A = g.userData.anim;
    if (n.pause > 0) {
      n.pause -= dt;
      if (n.face != null) g.rotation.y = this.angLerp(g.rotation.y, n.face, Math.min(1, dt * 5));
      for (const k of ['legL', 'legR', 'armL', 'armR']) A[k].rotation.x *= 0.85;
      return;
    }
    if (n.path.length) {
      const p = n.path[0];
      const dx = p[0] - g.position.x, dz = p[1] - g.position.z, d = Math.hypot(dx, dz), step = n.speed * dt;
      if (d <= step) {
        g.position.x = p[0]; g.position.z = p[1]; n.path.shift();
        if (p[2]) { n.pause = p[2]; n.face = p[3] != null ? p[3] : null; }
      } else { g.position.x += dx / d * step; g.position.z += dz / d * step; }
      if (d > 0.01) g.rotation.y = this.angLerp(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
      n.phase += dt * n.speed * 6;
      const s = Math.sin(n.phase);
      A.legL.rotation.x = s * 0.55; A.legR.rotation.x = -s * 0.55; A.armL.rotation.x = -s * 0.4; A.armR.rotation.x = s * 0.4;
      if (!n.path.length && !n.pause) this.arrived(n);
    } else {
      for (const k of ['legL', 'legR', 'armL', 'armR']) A[k].rotation.x *= 0.85;
      if (n.face != null) g.rotation.y = this.angLerp(g.rotation.y, n.face, Math.min(1, dt * 5));
      n.phase += dt; A.armL.rotation.z = -0.04 - Math.sin(n.phase * 0.8) * 0.02; A.armR.rotation.z = 0.04 + Math.sin(n.phase * 0.8) * 0.02;
    }
  },
  tick(tdt) {
    const s = Game.s, st = this.st(), now = this.absNow();
    if (!st || !st.rented) return;
    if (!s.story.flags.storeVisited && Player.pos.x > 4.6) { s.story.flags.storeVisited = true; Story.check(); }
    const gm = tdt * (Game.timeScale || 1);
    for (const n of this.queue) {
      if (n.state !== 'queue' || n.inDlg) continue;
      n.waitMin += gm;
      if (n.kind === 'visit' && n.waitMin > 120) { UI.toast('Onkel Bernd musste weiter zum Strand – er ruft dich an.', 'info'); this.leave(n); break; }
      if (n.waitMin > 160 && !['pickup', 'visit'].includes(n.kind) && !n.tut) { UI.toast(n.first + ' hatte keine Geduld mehr und ist gegangen.', 'warn'); st.stats.lost++; this.leave(n); break; }
    }
    this.checkPickups(now);
    this.spawnTick(now);
    this.tagT += tdt; if (this.tagT > 2) { this.tagT = 0; this.refreshTags(); }
    if (typeof Staff !== 'undefined' && Staff.serveTick) Staff.serveTick(tdt);
  },
  storeJobs() { return Game.s.jobs.filter(j => j.source === 'store' && j.status !== 'done'); },
  checkPickups(now) {
    for (const j of this.storeJobs()) {
      if (j.tech) continue;
      const c = World.carry.find(x => x.type === 'pc' && x.data.pcUid === j.pcUid);
      const pc = Game.s.pcs[j.pcUid];
      const onShelf = !!(c && c.spot && c.spot.kind === 'pick' && pc && !pc.rt.on);
      if (onShelf && !j.ready) {
        j.ready = true; j.returnAt = now + (j.story ? 3 : U.randi(20, 45));
        UI.toast('📦 Der PC von ' + j.customer.name + ' steht im Abholregal – ' + j.customer.name.split(' ')[0] + ' wird benachrichtigt.', 'good');
        Story.check();
      }
      if (!onShelf && j.ready && !this.rt.returning[j.id]) j.ready = false;
      if (j.ready && !this.rt.returning[j.id] && now >= j.returnAt && (this.isOpen() || j.story)) { this.rt.returning[j.id] = true; this.spawn('pickup', { cust: j.customer, job: j }); }
    }
  },
  forced() {
    const s = Game.s; if (s.story.ch !== 5) return null;
    const i = (s.story.stepX || {})[5] || 0;
    if (i < 2) return { kind: 'none' };
    if (i === 2 || i === 3) return { kind: 'buyPart', tut: 'sale' };
    if (i === 4) return { kind: 'repair', tut: 'repair' };
    if (i === 5 || i === 6) return { kind: 'none' };
    if (i === 7) return { kind: 'sellPart', tut: 'buy' };
    return null;
  },
  spawnTick(now) {
    const f = this.forced();
    if (f) {
      if (f.kind === 'none') return;
      if (this.npcs.some(n => n.tut === f.tut && n.state !== 'leave')) return;
      if (this.queue.some(n => n.kind !== 'pickup')) return;
      if (!this._tutAt) this._tutAt = now + 4;
      if (now < this._tutAt) return;
      this._tutAt = 0;
      this.spawnTut(f);
      return;
    }
    if (!this.isOpen() || this.queue.length >= 5) return;
    if (!this.nextSpawn || this.nextSpawn > now + 240) this.nextSpawn = now + U.rand(5, 20);
    if (now < this.nextSpawn) return;
    this.nextSpawn = now + U.rand(40, 80) / this.rate();
    this.spawn(this.pickKind());
  },
  rate() {
    const r = Game.rating() || 4;
    return (1 + this.ambience() / 60 + (this.st().stage >= 2 ? 0.25 : 0)) * U.clamp(0.8 + (r - 3.5) * 0.25, 0.7, 1.25);
  },
  pickKind() {
    const w = [['buyPart', 40], ['repair', this.storeJobs().length < 3 ? 20 : 0], ['buyPC', this.showPCs().length ? 14 : 0], ['sellPart', 13], ['sellPC', 5], ['advice', 12]];
    return U.weighted(w, x => x[1])[0];
  },
  spawnTut(f) {
    const st = this.st(); st.tutSeen = st.tutSeen || {};
    const first = !st.tutSeen[f.tut]; st.tutSeen[f.tut] = true;
    const named = id => Object.assign({}, CUSTOMERS.find(c => c.id === id));
    if (f.tut === 'sale') this.spawn('buyPart', { tut: 'sale', cust: first ? named('mia') : null, req: this.tutReq() });
    else if (f.tut === 'repair') this.spawn('repair', { tut: 'repair', cust: first ? named('gerda') : null });
    else if (f.tut === 'buy') this.spawn('sellPart', { tut: 'buy', cust: first ? named('tom') : null, fixed: { def: 'gpu_rtx3060' } });
  },

  // ------------------------------------------------------------ Gespräch an der Theke
  npcPrompt(n) {
    if (n.state !== 'queue') return null;
    if (this.queue[0] !== n) return { e: n.first + ' wartet …' };
    const c = Player.carrying;
    if (c) {
      if (c.type === 'ware' && n.kind === 'buyPart') return { e: 'Ware übergeben' };
      if (c.type === 'pc' && (n.kind === 'buyPC' || n.kind === 'pickup')) return { e: 'PC übergeben' };
      return null;
    }
    return { e: (n.talked ? 'Weiter mit ' : 'Sprechen mit ') + n.first };
  },
  npcAct(n, k) {
    if (k !== 'e' || n.state !== 'queue') return;
    if (this.queue[0] !== n) { UI.toast(n.first + ' ist gleich dran – erst der Kunde vorne an der Theke.', 'info'); return; }
    const c = Player.carrying;
    if (c && c.type === 'ware' && n.kind === 'buyPart') { this.giveWare(n, c); return; }
    if (c && c.type === 'pc' && (n.kind === 'buyPC' || n.kind === 'pickup')) { this.givePC(n, c); return; }
    if (c) return;
    if (!Game.s.story.flags.storeTalk) { Game.s.story.flags.storeTalk = true; Story.check(); }
    this.openDlg(n);
  },
  openDlg(n) {
    if (this.dlg && this.dlg.n !== n) this.close();
    if (!this.dlg) {
      const body = h('div', { class: 'sc' });
      const m = UI.modal({ title: 'An der Theke', body, onClose: () => { if (this.dlg && this.dlg.m === m) { this.dlg.n.inDlg = false; this.dlg = null; } } });
      this.dlg = { m, n, body };
    }
    n.inDlg = true; n.talked = true;
    this.render();
  },
  close() { if (this.dlg) UI.closeModal(this.dlg.m); },
  render() {
    const D = this.dlg; if (!D) return;
    const n = D.n, b = D.body;
    b.innerHTML = '';
    b.appendChild(this.dlgHead(n));
    const fn = this['pg_' + n.kind];
    if (fn) fn.call(this, n, b);
  },
  dlgHead(n) {
    const ini = U.initials(n.name);
    const pat = Math.max(0, n.H ? n.H.patience : n.patience);
    return h('div', { class: 'sc-h' }, h('div', { class: 'sc-av', style: { background: n.cust.color || '#5b6b7d' } }, ini),
      h('div', { class: 'sc-who' }, h('b', {}, n.name), h('small', {}, SC_KINDS[n.kind].label)),
      n.kind === 'visit' ? null : h('div', { class: 'sc-pat', title: 'Geduld' }, 'Geduld ', h('span', {}, '●'.repeat(Math.min(5, pat)) + '○'.repeat(Math.max(0, 4 - pat)))));
  },
  speech(t) { return h('div', { class: 'sc-say' }, t); },
  btns(list) { return h('div', { class: 'sc-btns' }, ...list.filter(Boolean).map(x => h('button', { class: 'btn ' + (x.cls || ''), onclick: x.fn }, x.label))); },

  // ---- Verkauf von Teilen
  pg_buyPart(n, b) {
    if (n.page === 'haggle') { this.pgHaggle(n, b); return; }
    b.appendChild(this.speech(n.say || this.partReqLine(n)));
    b.appendChild(h('div', { class: 'sc-wish' }, h('span', {}, 'Wunsch'), h('b', {}, this.reqShort(n.req))));
    const have = this.units().filter(u => this.reqFits(n.req, u).ok);
    b.appendChild(h('p', { class: 'sc-note' + (have.length ? '' : ' bad') }, have.length ? '✔ Passende Ware im Lager: ' + have.length + '× (z. B. ' + Cat.fullName(have[0].def) + '). Hol sie aus dem Regal hinter der Theke.' : '✖ Gerade nichts Passendes im Lager – beim nächsten Mal bei Teile-Express nachbestellen.'));
    b.appendChild(this.btns([
      { label: this.du(n, 'Ich hole es dir', 'Ich hole es Ihnen'), cls: 'primary', fn: () => { this.close(); UI.toast('Hol die Ware aus dem Regal hinter der Theke (E) und gib sie ' + n.first + ' (E).', 'info'); } },
      { label: 'Haben wir leider nicht', cls: 'ghost', fn: () => { this.close(); this.sayToast(n, 'Schade. Dann schau ich mal online.'); this.leave(n); } },
    ]));
  },
  giveWare(n, c) {
    const u = this.unitFromWare(c);
    if (!u) { UI.toast('Mit dieser Ware stimmt etwas nicht.', 'warn'); return; }
    n.talked = true;
    const fit = this.reqFits(n.req, u);
    if (!fit.ok) {
      n.patience--; n.say = fit.why;
      if (n.patience <= 0) { this.sayToast(n, fit.why + ' Ich geh dann mal.'); this.leave(n); return; }
      n.page = 'intro'; this.openDlg(n); return;
    }
    const list = this.unitList(u);
    let limit = this.unitBase(u.def, u.used) * (1.1 + 0.22 * n.seed) * (PERSONA_F[n.persona] || 1) * this.ambF();
    if (n.req.budget) limit = Math.min(limit, n.req.budget * (1 + 0.05 * n.seed));
    if (n.tut) limit = Math.max(limit, list * 1.05);
    n.unit = u; n.wareC = c;
    n.H = this.newH('sell', { price: list, ref: list, limit, patience: n.patience, defId: u.def.id, name: Cat.fullName(u.def), tags: this.unitTags(u),
      refs: [['Listenpreis', U.eur(list)], ['Dein Einkauf', U.eur(this.unitCost(u))]], intro: U.pick(['Oh, das sieht gut aus! Was soll es kosten?', 'Genau so etwas suche ich. Was willst du dafür haben?', 'Super! Und was kostet der Spaß?']) });
    n.page = 'haggle'; n.say = null;
    this.openDlg(n);
  },
  sellUnitCore(n, u, price, c, by) {
    const s = Game.s, st = this.st();
    const defects = u.parts.filter(p => this.defective(p)).map(p => ({ def: p.def, broken: !!p.broken, artifact: !!p.artifact, dead: !!p.dead, fanDead: !!p.fanDead, smart: p.smart || null }));
    for (const p of u.parts) delete s.parts[p.uid];
    if (c) this.dropCarry(c);
    Game.addMoney(price, 'Laden: ' + Cat.fullName(u.def) + (by ? ' (' + by + ')' : ''));
    st.stats.sales++; st.stats.revenue += price; const td = this.today(); td.n++; td.rev += price;
    this.log('Verkauf', Cat.fullName(u.def) + ' an ' + n.name + (by ? ' (' + by + ')' : ''), price);
    if (defects.length) st.complaints.push({ day: s.time.day + 1, name: n.name, price, label: Cat.fullName(u.def), parts: defects });
    const stars = this.saleStars(price / (this.unitBase(u.def, u.used) * 1.2), n.H ? n.H.rounds : 1);
    this.review(n, stars, U.pick(stars >= 4.5 ? SREV.sale5 : stars >= 4 ? SREV.sale4 : SREV.sale3));
    Sfx.play('cash');
    World.refreshShelf();
    Bus.emit('store:sale', n, price);
    this.leave(n);
  },
  saleStars(ratio, rounds) {
    let s = ratio <= 1.0 ? 5 : ratio <= 1.08 ? 4.5 : ratio <= 1.18 ? 4 : 3.5;
    if (rounds >= 3) s -= 0.5;
    if (this.ambience() >= 25) s += 0.5;
    return U.clamp(Math.round(s * 2) / 2, 2.5, 5);
  },

  // ---- Verkauf von Fertig-PCs
  pg_buyPC(n, b) {
    if (n.page === 'haggle') { this.pgHaggle(n, b); return; }
    const r = n.req;
    b.appendChild(this.speech(n.say || (SHELLO[n.persona] + ' Ich suche ' + r.title + (r.white ? ', am liebsten in Weiß' : '') + '. Mein Budget: ' + U.eur(r.budget) + '.')));
    b.appendChild(h('div', { class: 'sc-wish' }, h('span', {}, 'Wunsch'), h('b', {}, this.pcReqShort(r))));
    const shown = this.showPCs(), fits = shown.filter(x => !this.pcProblems(x.pc, r).length);
    b.appendChild(h('p', { class: 'sc-note' + (fits.length ? '' : ' bad') }, fits.length ? '✔ In der Ausstellung passt: ' + fits.map(x => x.pc.name + ' (' + U.eur(this.pcList(x.pc)) + ')').join(', ') : shown.length ? '✖ Keiner der ausgestellten PCs erfüllt alle Wünsche.' : '✖ In der Ausstellung steht kein PC. Bau einen in der Werkstatt („Eigener PC“) und stell ihn aufs Podest!'));
    b.appendChild(this.btns([
      { label: this.du(n, 'Ich zeige dir einen', 'Ich zeige Ihnen einen'), cls: 'primary', fn: () => { this.close(); UI.toast('Nimm einen PC aus der Ausstellung (F) und gib ihn ' + n.first + ' (E).', 'info'); } },
      { label: 'Gerade keiner da', cls: 'ghost', fn: () => { this.close(); this.sayToast(n, 'Schade. Vielleicht nächste Woche!'); this.leave(n); } },
    ]));
  },
  givePC(n, c) {
    const pc = Game.s.pcs[c.data.pcUid]; if (!pc) return;
    if (pc.rt.on) { UI.toast('Schalte den PC erst aus.', 'warn'); return; }
    n.talked = true;
    if (n.kind === 'pickup') { this.pickupFlow(n, c, pc); return; }
    if (pc.owner !== 'player') { n.say = 'Moment … das ist doch der PC von jemand anderem!'; n.page = 'intro'; this.openDlg(n); return; }
    const probs = this.pcProblems(pc, n.req);
    if (probs.length) {
      n.patience--; n.say = probs[0];
      if (n.patience <= 0) { this.sayToast(n, probs[0] + ' Dann eben nicht.'); this.leave(n); return; }
      n.page = 'intro'; this.openDlg(n); return;
    }
    const list = this.pcList(pc), value = this.pcValue(pc);
    const limit = Math.min(n.req.budget * (1 + 0.06 * n.seed), value * (1.12 + 0.25 * n.seed) * (PERSONA_F[n.persona] || 1) * this.ambF());
    n.pcC = c;
    n.H = this.newH('sell', { price: list, ref: list, limit, patience: n.patience, defId: PCSim.P(pc.caseUid).def, name: pc.name + ' · ' + this.pcClass(pc), tags: [[this.pcClass(pc), 'cat']],
      refs: [['Listenpreis', U.eur(list)], ['Teilewert', U.eur(Math.round(value))], ['Budget', U.eur(n.req.budget)]], intro: U.pick(['Der sieht ja super aus! Was soll der kosten?', 'Genau so einen suche ich. Was willst du dafür haben?']) });
    n.page = 'haggle'; n.say = null;
    this.openDlg(n);
  },
  sellPcCore(n, c, price, by) {
    const st = this.st(), pc = Game.s.pcs[c.data.pcUid]; if (!pc) return;
    const label = pc.name + ' (' + this.pcClass(pc) + ')';
    const defects = PCSim.installed(pc).some(e => this.defective(e.part));
    const base = this.pcValue(pc) * 1.2;
    this.removePC(c);
    Game.addMoney(price, 'Laden: ' + label + (by ? ' (' + by + ')' : ''));
    st.stats.sales++; st.stats.pcsSold++; st.stats.revenue += price; const td = this.today(); td.n++; td.rev += price;
    this.log('PC-Verkauf', label + ' an ' + n.name, price);
    if (defects) st.complaints.push({ day: Game.s.time.day + 1, name: n.name, price: Math.round(price * 0.2), label: label + ' (Nachbesserung)', parts: [] });
    const stars = this.saleStars(price / (base || price), n.H ? n.H.rounds : 1);
    this.review(n, stars, U.pick(stars >= 4.5 ? SREV.pc5 : SREV.sale4));
    Sfx.play('success'); Sfx.play('cash');
    this.refreshTags(true);
    UI.toast('🖥 Verkauft: ' + label + ' für ' + U.eur(price) + '!', 'good');
    Bus.emit('store:sale', n, price);
    this.leave(n);
  },

  // ---- Feilschen (gemeinsam für Verkauf und Ankauf)
  newH(mode, o) { return Object.assign({ mode, rounds: 0, last: null, pat0: Math.max(o.patience, 1) }, o, { price: Math.max(1, Math.round(o.price)) }); },
  haggle(H, x) {
    H.rounds++;
    const e = U.eur;
    if (H.mode === 'sell') {
      if (x <= H.limit + 0.001 || (H.last != null && x <= H.last)) return { ok: true, price: x };
      H.patience -= x > H.limit * 1.35 ? 2 : 1;
      if (H.patience <= 0) return { leave: true, text: U.pick(['Nee, das ist mir zu teuer. Ich schau woanders.', 'Vergiss es. Dann bestelle ich online.']) };
      const c = Math.floor(Math.min(H.limit, Math.max(H.last || 0, H.limit * (0.86 + 0.04 * H.rounds))));
      H.last = Math.max(H.last || 0, c);
      return { counter: H.last, text: x > H.limit * 1.35 ? 'Wie bitte?! ' + e(x) + '? Das ist ja Wucher! Höchstens ' + e(H.last) + '.' : U.pick(['Hm, ' + e(x) + ' ist mir zu viel. Ich würde ' + e(H.last) + ' zahlen.', e(x) + '? Puh. Wie wäre es mit ' + e(H.last) + '?', 'Online kostet das weniger … ' + e(H.last) + ', mehr nicht.']) };
    }
    if (x >= H.ask || (H.last != null && x >= H.last)) return { ok: true, price: x };
    if (x >= H.limit) {
      const p = 0.35 + 0.65 * (x - H.limit) / Math.max(1, H.ask - H.limit);
      if (Math.random() < p) return { ok: true, price: x };
    } else {
      H.patience -= x < H.limit * 0.6 ? 2 : 1;
      if (H.patience <= 0) return { leave: true, text: 'Dann verkaufe ich es eben online. Tschüss!' };
    }
    const c = Math.ceil(Math.max(H.limit, (x + (H.last || H.ask)) / 2));
    H.last = Math.min(H.last || H.ask, c);
    return { counter: H.last, text: x < H.limit * 0.6 ? 'Frechheit! Für ' + e(x) + ' bekommst du das nicht. Unter ' + e(H.last) + ' geht nichts.' : U.pick([e(x) + '? Das ist zu wenig. ' + e(H.last) + ' sollten es schon sein.', 'Nee, unter ' + e(H.last) + ' gebe ich das nicht her.']) };
  },
  hagglePanel(n, H) {
    const box = h('div', { class: 'hg' });
    const step = H.ref < 60 ? [1, 5] : H.ref < 400 ? [5, 20] : [10, 50];
    const set = v => { H.price = Math.max(1, Math.round(v)); this.render(); };
    box.appendChild(h('div', { class: 'hg-row' },
      h('button', { class: 'btn sm', onclick: () => set(H.price - step[1]) }, '−' + step[1]),
      h('button', { class: 'btn sm', onclick: () => set(H.price - step[0]) }, '−' + step[0]),
      h('b', { class: 'hg-price' }, U.eur(H.price)),
      h('button', { class: 'btn sm', onclick: () => set(H.price + step[0]) }, '+' + step[0]),
      h('button', { class: 'btn sm', onclick: () => set(H.price + step[1]) }, '+' + step[1])));
    const quick = H.mode === 'sell' ? [['Listenpreis', H.ref], ['−5 %', H.ref * 0.95], ['−10 %', H.ref * 0.9], ['+10 %', H.ref * 1.1]] : [['Fairer Preis', H.fair], ['−10 %', H.fair * 0.9], ['−25 %', H.fair * 0.75], ['Wunschpreis', H.ask]];
    box.appendChild(h('div', { class: 'hg-quick' }, ...quick.map(([l, v]) => h('button', { class: 'btn sm ghost', onclick: () => set(v) }, l))));
    box.appendChild(h('div', { class: 'hg-hint' }, H.mode === 'sell' ? 'Höherer Preis = mehr Gewinn, aber schlechtere Bewertung. Zu dreist und der Kunde geht.' : 'Wenig bieten spart Geld – zu wenig verärgert. Ungeprüfte Ware kann defekt sein!'));
    return box;
  },
  itemBox(H) {
    const box = h('div', { class: 'sc-item' });
    if (H.defId) { const img = h('img', { class: 'pr-img', alt: '' }); const tu = Thumbs.get(H.defId); if (tu) img.src = tu; else Thumbs.request(H.defId, u => { if (u) img.src = u; }); box.appendChild(img); }
    box.appendChild(h('div', { class: 'sc-item-m' }, h('b', {}, H.name), h('div', { class: 'pr-t' }, ...(H.tags || []).map(t => h('span', { class: 'tag ' + (t[1] || '') }, t[0])))));
    box.appendChild(h('div', { class: 'sc-refs' }, ...H.refs.map(([k, v]) => h('div', {}, h('span', {}, k), h('b', {}, v)))));
    return box;
  },
  pgHaggle(n, b) {
    const H = n.H;
    b.appendChild(this.speech(n.say || H.intro));
    b.appendChild(this.itemBox(H));
    if (H.mode === 'buy' && n.offer && !n.offer.inspected) b.appendChild(h('div', { class: 'sc-insp' }, h('span', {}, n.offer.type === 'pc' ? '🔍 Erst prüfen? Kostet 30 Minuten und zeigt alle Probleme.' : '🔍 Erst prüfen? Kostet 15 Minuten und zeigt, ob es wirklich funktioniert.'), h('button', { class: 'btn sm', onclick: () => this.inspect(n) }, 'Prüfen')));
    b.appendChild(this.hagglePanel(n, H));
    const bt = [{ label: (H.mode === 'sell' ? 'Für ' + U.eur(H.price) + ' anbieten' : U.eur(H.price) + ' bieten'), cls: 'primary', fn: () => this.makeOffer(n) }];
    if (H.last != null) bt.push({ label: 'Gegenangebot annehmen: ' + U.eur(H.last), fn: () => this.deal(n, H.last) });
    bt.push({ label: H.mode === 'sell' ? 'Moment, doch nicht' : 'Kein Interesse', cls: 'ghost', fn: () => this.cancelHaggle(n) });
    b.appendChild(this.btns(bt));
  },
  makeOffer(n) {
    const H = n.H, r = this.haggle(H, H.price);
    if (r.ok) { this.deal(n, r.price); return; }
    n.say = r.text;
    if (r.leave) {
      this.close(); this.sayToast(n, r.text);
      if (H.mode === 'sell' && H.rounds >= 2) this.review(n, 2, U.pick(SREV.angry));
      this.leave(n); return;
    }
    Sfx.play('ui'); this.render();
  },
  cancelHaggle(n) {
    if (n.H && n.H.mode === 'sell') { n.page = 'intro'; n.say = 'Okay … dann zeig mir gern etwas anderes.'; n.patience = Math.max(1, n.H.patience); n.H = null; this.close(); return; }
    this.close(); this.sayToast(n, 'Na gut, dann eben nicht.'); this.leave(n);
  },
  deal(n, price) {
    this.close();
    price = Math.round(price * 100) / 100;
    if (n.kind === 'buyPart') this.sellUnitCore(n, n.unit, price, n.wareC, null);
    else if (n.kind === 'buyPC') this.sellPcCore(n, n.pcC, price, null);
    else if (n.kind === 'sellPart') this.buyPartCore(n, price, null);
    else if (n.kind === 'sellPC') this.buyPcCore(n, price, null);
    Story.check();
  },

  // ---- Ankauf
  buyH(n) {
    const o = n.offer;
    const name = o.type === 'pc' ? o.label : Cat.fullName(CATALOG[o.def]) + (o.n > 1 ? ' (' + o.n + ' Riegel)' : '');
    const nw = o.type === 'pc' ? o.newValue : Game.price(CATALOG[o.def]);
    return this.newH('buy', { price: Math.round(o.fair * 0.8), ref: o.fair, fair: o.fair, ask: o.ask, limit: o.min, patience: n.patience, defId: o.type === 'pc' ? o.caseDef : o.def, name,
      tags: [['ungeprüft', 'bad']], refs: [['Neupreis', U.eur(nw)], ['Marktwert gebraucht', U.eur(o.fair)], ['Wunschpreis', U.eur(o.ask)]], intro: SHELLO[n.persona] + ' ' + o.claim });
  },
  pg_sellPart(n, b) { if (!n.H) n.H = this.buyH(n); this.pgHaggle(n, b); },
  pg_sellPC(n, b) { if (!n.H) n.H = this.buyH(n); this.pgHaggle(n, b); },
  inspect(n) {
    const o = n.offer; if (!o || o.inspected) return;
    o.inspected = true;
    Game.s.time.min += o.type === 'pc' ? 30 : 15;
    Sfx.play('click');
    const H = n.H;
    let probs = [];
    if (o.type === 'pc') {
      const pc = Game.s.pcs[o.pcUid];
      const iss = pc ? PCSim.issues(pc).filter(i => !['screws', 'panel', 'single_channel'].includes(i.code)) : [];
      probs = iss.filter(i => i.sev >= 2 || ['cmos', 'viruses', 'driver', 'hijack', 'dust'].includes(i.code)).map(i => i.text);
      o.found = probs;
    } else if (o.broken) probs = [this.defectText(CATALOG[o.def], o.defect)];
    if (probs.length) {
      if (o.claimWorking) {
        o.fair = Math.max(3, Math.round(o.fair * (o.type === 'pc' ? 0.6 : 0.15)));
        o.min = Math.max(2, Math.round(o.fair * 0.7)); o.ask = Math.max(3, Math.round(o.fair * 1.2));
        n.say = U.pick(['Was? Das … davon wusste ich nichts! Na gut, dann eben günstiger.', 'Oh. Ups. Das war mir nicht klar … Was gibst du mir trotzdem?']);
      } else n.say = 'Ja, wie gesagt – nicht mehr ganz fit.';
      H.tags = probs.slice(0, 3).map(p => ['✖ ' + p, 'bad']);
    } else { n.say = 'Siehst du? Läuft wie am ersten Tag!'; H.tags = [['geprüft ✔', 'new']]; }
    H.limit = o.min; H.ask = o.ask; H.fair = o.fair; H.ref = o.fair; H.last = null; H.price = Math.round(o.fair * 0.8);
    H.refs = [H.refs[0], ['Marktwert gebraucht', U.eur(o.fair)], ['Wunschpreis', U.eur(o.ask)]];
    this.render();
  },
  buyPartCore(n, price, by) {
    const o = n.offer, d = CATALOG[o.def], st = this.st();
    Game.addMoney(-price, 'Ankauf: ' + Cat.fullName(d) + (by ? ' (' + by + ')' : ''));
    const parts = [];
    for (let i = 0; i < o.n; i++) { const p = PCSim.newPart(d.id, 'player'); p.used = true; p.known = !!o.inspected; p.paid = Math.round(price / o.n * 100) / 100; parts.push(p); }
    if (o.broken) this.applyDefect(parts[0], o.defect);
    st.stats.bought++; st.stats.spent += price; this.today().n++;
    this.log('Ankauf', Cat.fullName(d) + ' von ' + n.name + (by ? ' (' + by + ')' : ''), -price);
    const stars = price >= o.min * 1.15 ? 5 : 4.5;
    this.review(n, stars, U.pick(stars >= 5 ? SREV.buy5 : SREV.buy4));
    Sfx.play('cash'); World.refreshShelf();
    UI.toast('💶 Angekauft: ' + Cat.fullName(d) + ' für ' + U.eur(price) + (o.inspected ? '.' : ' – ungeprüft! Teste es, bevor du es weiterverkaufst.'), o.inspected ? 'good' : 'warn');
    Bus.emit('store:bought', n, price);
    this.leave(n);
  },
  buyPcCore(n, price, by) {
    const o = n.offer, st = this.st(), pc = Game.s.pcs[o.pcUid]; if (!pc) return;
    Game.addMoney(-price, 'Ankauf: gebrauchter PC von ' + n.name + (by ? ' (' + by + ')' : ''));
    pc.owner = 'player'; pc.name = 'Gebrauchter PC (' + n.first + ')';
    for (const p of [PCSim.P(pc.caseUid), ...PCSim.installed(pc).map(e => e.part)]) if (p) { p.owner = 'player'; p.used = true; }
    n.pendingPc = null;
    const spot = this.freeDropSpot();
    Game.spawnCarry('pc', { pcUid: pc.uid }, spot ? spot.id : null);
    st.stats.bought++; st.stats.spent += price; this.today().n++;
    this.log('Ankauf', 'Gebrauchter PC von ' + n.name, -price);
    this.review(n, price >= o.min * 1.15 ? 5 : 4.5, U.pick(SREV.buy5));
    Sfx.play('cash');
    UI.toast('💶 PC angekauft! Er steht ' + (spot && spot.kind === 'counter' ? 'auf der Theke' : 'im Laden') + '. Überhol ihn in der Werkstatt und stell ihn in die Ausstellung.', 'good');
    Bus.emit('store:bought', n, price);
    this.leave(n);
  },

  // ---- Reparatur-Annahme und Abholung
  freeDropSpot() {
    const sp = World.spots;
    if (sp.counter && !sp.counter.holds) return sp.counter;
    for (const id of ['sfloor0', 'sfloor1', 'sfloor2', 'sfloor3']) if (sp[id] && !sp[id].holds) return sp[id];
    return World.freeSpot('floor');
  },
  pg_repair(n, b) {
    const j = n.job;
    b.appendChild(this.speech(n.say || j.text));
    const card = h('div', { class: 'sc-job' }, h('b', {}, j.title));
    const fp = Game.faultParts(j);
    if (fp.length) card.appendChild(h('div', { class: 'sc-hint' }, '🔍 Betroffen: ' + fp.join(', ')));
    if (j.reqs && j.reqs.length) card.appendChild(h('ul', {}, ...j.reqs.map(r => h('li', {}, r.text))));
    card.appendChild(h('div', { class: 'sc-pay' }, 'Arbeitslohn ' + U.eur(Game.priceJob(j).pay.labor) + ' + nötige Ersatzteile (+' + Math.round((Game.mode().parts - 1) * 100) + ' %) · bezahlt wird bei der Abholung'));
    b.appendChild(card);
    const full = this.storeJobs().length >= 3;
    if (full) b.appendChild(h('p', { class: 'sc-note bad' }, 'Das Abholregal ist voll: Schließ erst eine der 3 offenen Laden-Reparaturen ab.'));
    b.appendChild(this.btns([
      { label: 'Reparatur annehmen', cls: 'primary', fn: () => { if (full) { UI.toast('Erst eine Laden-Reparatur abschließen.', 'warn'); return; } this.close(); this.dropoffCore(n, null); } },
      { label: 'Ablehnen', cls: 'ghost', fn: () => { this.close(); this.sayToast(n, 'Schade. Dann versuche ich es beim Elektro-Koloss …'); if (j.prebuilt) Game.discardPC(j.pcUid); this.leave(n); } },
    ]));
  },
  dropoffCore(n, by) {
    const s = Game.s, j = n.job;
    s.jobs.push(j); j.acceptDay = s.time.day; j.status = 'arrived';
    if (!j.prebuilt || !s.pcs[j.pcUid]) {
      const pc = Game.buildCustomerPC(j, j.spec);
      j.pcUid = pc.uid;
      const applied = [];
      for (const f of j.faults) {
        const F = FAULTS[f]; if (!F) continue;
        if (F.need && !F.need(pc)) continue;
        if (f === 'psu_weak') Game.makePsuWeak(pc, j); else F.apply(pc, j);
        applied.push(f);
      }
      if (!applied.length && j.type !== 'upgrade') { FAULTS.ram_loose.apply(pc, j); applied.push('ram_loose'); j.text += ' Außerdem bleibt der Bildschirm schwarz und er piept dreimal – vielleicht der Arbeitsspeicher?'; }
      j.faults = applied;
      j.orig = Game.snapshot(pc);
    }
    const spot = this.freeDropSpot();
    Game.spawnCarry('pc', { pcUid: j.pcUid }, spot ? spot.id : null);
    this.st().stats.dropoffs++; this.today().n++;
    this.log('Annahme', j.customer.name + ': ' + j.title + (by ? ' (' + by + ')' : ''), 0);
    if (!by) UI.toast('🔧 Reparatur angenommen. Der PC steht ' + (spot && spot.kind === 'counter' ? 'auf der Theke' : 'im Laden') + '. Fertig repariert ins Abholregal hinter der Theke stellen!', 'good');
    this.sayToast(n, this.formal(n) ? 'Vielen Dank! Ich komme ihn abholen, wenn er fertig ist.' : 'Danke dir! Ich hole ihn ab, sobald er fertig ist.');
    Bus.emit('job:accepted', j);
    n.job = null;
    this.leave(n);
    Game.autosave();
  },
  pickupFlow(n, c, pc) {
    const j = n.job;
    if (!j || c.data.pcUid !== j.pcUid) { n.say = 'Hm, das ist aber nicht meiner. Ich bin wegen „' + (j ? j.title : 'meiner Reparatur') + '“ hier.'; n.page = 'intro'; this.openDlg(n); return; }
    n.ev = Game.evaluate(j, pc); n.pcC = c; n.page = 'handover'; n.say = null;
    this.openDlg(n);
  },
  pg_pickup(n, b) {
    const j = n.job;
    if (n.page === 'handover' && n.ev) {
      const ev = n.ev;
      b.appendChild(this.speech(ev.stars >= 4 ? 'Da ist er ja! Läuft er wieder?' : 'Und? Was ist mit meinem PC?'));
      const list = h('div', { class: 'ship-l' });
      for (const g of ev.good) list.appendChild(h('div', { class: 'ship-i good' }, g));
      for (const x of ev.notes) list.appendChild(h('div', { class: 'ship-i ' + (x.startsWith('✖') ? 'bad' : 'warn') }, x));
      if (!ev.good.length && !ev.notes.length) list.appendChild(h('div', { class: 'ship-i' }, 'Alles in Ordnung.'));
      b.appendChild(list);
      b.appendChild(h('div', { class: 'ship-sum' }, h('div', {}, h('span', {}, 'Erwartete Bewertung'), h('b', { html: U.starsHtml(ev.stars) })), h('div', {}, h('span', {}, 'Rechnung (inkl. Teile ' + U.eur(ev.partsCost) + ')'), h('b', {}, U.eur(ev.paid)))));
      if (!ev.boots) b.appendChild(h('p', { class: 'warnbox' }, 'Achtung: Der PC startet so nicht.'));
      b.appendChild(this.btns([{ label: 'Übergeben & kassieren', cls: 'primary', fn: () => { this.close(); this.pickupCore(n, n.pcC, n.ev, null); } }, { label: 'Doch noch mal ran', cls: 'ghost', fn: () => { n.page = 'intro'; this.close(); } }]));
      return;
    }
    const c = j ? World.carry.find(x => x.type === 'pc' && x.data.pcUid === j.pcUid) : null;
    const where = j && j.tech ? 'Der Techniker arbeitet noch daran.' : c && c.spot ? (c.spot.kind === 'pick' ? 'Er steht hinten im Abholregal.' : c.spot.kind === 'bench' ? 'Er steht noch auf der Werkbank.' : 'Er steht noch in der Werkstatt.') : '';
    b.appendChild(this.speech(n.say || (SHELLO[n.persona] + ' Ich wollte meinen PC abholen – „' + (j ? j.title : 'Reparatur') + '“.')));
    b.appendChild(h('p', { class: 'sc-note' }, where + ' Nimm ihn (F) und übergib ihn ' + n.first + ' (E).'));
    b.appendChild(this.btns([{ label: 'Kommt sofort', cls: 'primary', fn: () => this.close() }]));
  },
  pickupCore(n, c, ev, by) {
    const j = n.job, pc = Game.s.pcs[j.pcUid];
    if (Player.carrying === c) Player.carrying = null;
    Game.completeJob(j, pc, c, ev);
    delete this.rt.returning[j.id];
    this.st().stats.repairs++; const td = this.today(); td.n++; td.rev += ev.paid;
    this.log('Abholung', j.customer.name + ': ' + j.title + (by ? ' (' + by + ')' : ''), ev.paid);
    n.job = null;
    this.leave(n);
    Story.check();
  },

  // ---- Beratung
  pg_advice(n, b) {
    const q = n.q;
    b.appendChild(this.speech(n.say || (SHELLO[n.persona] + ' ' + q.text)));
    if (n.answered) { b.appendChild(this.btns([{ label: 'Gern geschehen', cls: 'primary', fn: () => this.close() }])); return; }
    b.appendChild(h('div', { class: 'sc-opts' }, ...q.opts.map((o, i) => h('button', { class: 'opt', onclick: () => this.answer(n, i) }, o.t))));
    b.appendChild(h('p', { class: 'sc-note' }, 'Tipp: Datenblätter stehen bei Teile-Express, Grundlagen im Handbuch am Büro-PC.'));
  },
  answer(n, i) {
    const q = n.q, ok = q.opts[i].ok;
    n.answered = true;
    this.adviceCore(n, ok, null);
    n.say = ok ? U.pick(['Super, danke! Das hilft mir echt.', 'Perfekt, genau das wollte ich wissen.']) + (n.tip ? ' Hier, ' + U.eur(n.tip) + ' für die Kaffeekasse!' : '') : 'Hm … ' + q.why + ' Na gut, tschüss.';
    this.render();
  },
  adviceCore(n, ok, by) {
    const st = this.st(); st.stats.advice++; this.today().n++;
    if (ok) { st.stats.adviceOk++; n.tip = U.randi(5, 15) * (n.persona === 'business' ? 2 : 1); Game.addMoney(n.tip, 'Trinkgeld für Beratung' + (by ? ' (' + by + ')' : '')); Sfx.play('cash'); this.review(n, 5, U.pick(SREV.adv5)); }
    else { Sfx.play('error'); this.review(n, 2.5, U.pick(SREV.adv2)); }
    this.log('Beratung', n.name + (ok ? ' – richtig' : ' – falsch') + (by ? ' (' + by + ')' : ''), ok ? n.tip : 0);
    this.leave(n);
  },

  // ------------------------------------------------------------ Kasse (an der Theke)
  openRegister() {
    if (UI.modalOpen()) return;
    const st = this.st(), td = this.today();
    const body = h('div', { class: 'sc' });
    const m = UI.modal({ title: 'Kasse', body, buttons: [{ label: 'Schließen', cls: 'primary' }] });
    const render = () => {
      body.innerHTML = '';
      body.appendChild(h('div', { class: 'ship-sum' }, h('div', {}, h('span', {}, 'Kunden heute'), h('b', {}, String(td.n))), h('div', {}, h('span', {}, 'Umsatz heute'), h('b', {}, U.eur(Math.round(td.rev))))));
      body.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Laden'), h('b', {}, (this.isOpen() ? '🟢 geöffnet' : st.open ? '🟠 außerhalb der Öffnungszeit (9–19 Uhr)' : '🔴 geschlossen'))));
      body.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Verkäufe gesamt'), h('b', {}, st.stats.sales + ' (' + U.eur(Math.round(st.stats.revenue)) + ')')));
      body.appendChild(h('div', { class: 'kv' }, h('span', {}, 'Nächste Miete'), h('b', {}, 'Tag ' + st.rentNext + ' · ' + U.eur(this.rentAmount()))));
      body.appendChild(h('div', { class: 'store-h' }, 'Preisniveau im Laden'));
      const row = h('div', { class: 'hg-quick' });
      for (const v of [1.0, 1.1, 1.2, 1.3, 1.4, 1.5]) row.appendChild(h('button', { class: 'btn sm ' + (Math.abs(st.markup - v) < 0.001 ? 'primary' : 'ghost'), onclick: () => { st.markup = v; this.refreshTags(true); render(); } }, '+' + Math.round((v - 1) * 100) + ' %'));
      body.appendChild(row);
      body.appendChild(h('p', { class: 'sc-note' }, 'Aufschlag auf den Einkaufspreis. +20 % ist üblich. Höher = mehr Gewinn, aber mehr Feilschen und schlechtere Bewertungen.'));
      body.appendChild(this.btns([{ label: st.open ? 'Laden schließen' : 'Laden öffnen', fn: () => { this.toggleOpen(); render(); } }]));
    };
    render();
  },

  // ------------------------------------------------------------ Miete, Ausbau, Tageswechsel
  rent() {
    const s = Game.s, st = this.st();
    if (st.rented) return true;
    if (!st.offered) return 'Das Ladenlokal ist noch nicht frei.';
    if (s.money < 1950) return 'Du brauchst ' + U.eur(1950) + ' (Kaution + erste Wochenmiete).';
    Game.addMoney(-1500, 'Kaution Ladenlokal'); Game.addMoney(-450, 'Ladenmiete (Woche)');
    st.rented = true; st.rentedDay = s.time.day; st.rentNext = s.time.day + 7;
    this.build();
    const gift = ['st_nv3_1tb', 'st_nv3_1tb', 'st_sata_1tb', 'ram_ddr4_3200_16', 'ram_ddr4_3200_16', 'ram_ddr4_3200_16', 'ram_ddr4_3200_16', 'ram_ddr5_6000_16', 'ram_ddr5_6000_16', 'gpu_rtx4060', 'psu_cx650', 'fan_p12', 'fan_p12', 'fan_p12argb', 'cool_af36'];
    for (const id of gift) { if (!CATALOG[id]) continue; const p = PCSim.newPart(id, 'player'); p.known = true; }
    World.refreshShelf();
    Game.mail('Onkel Bernd', 'Herzlichen Glückwunsch zum Laden!', '<p>Ich hab’s gehört – der Laden gehört dir! 🎉 Als Starthilfe habe ich dir beim Großhändler ein kleines <b>Startsortiment</b> besorgt: SSDs, Arbeitsspeicher, eine Grafikkarte, ein Netzteil, Lüfter und einen Kühler. Liegt alles im Lager.</p><ul><li>Kunden kommen an die <b>Theke</b>. Sprich sie an (E).</li><li>Ware holst du aus dem <b>Regal hinter der Theke</b> und gibst sie dem Kunden (E).</li><li>Beim Preis darfst du <b>feilschen</b> – aber übertreib es nicht.</li><li>Reparierte Kunden-PCs kommen ins <b>Abholregal</b>, dann holt der Kunde sie ab.</li><li>Eigene fertige PCs stellst du auf das <b>Podest</b> in der Ausstellung.</li><li>Am Türschild öffnest oder schließt du den Laden.</li></ul><p>Bernd</p>');
    Sfx.play('success');
    UI.toast('🏪 Der Laden gehört dir! Der Durchgang ist rechts neben dem Lagerregal.', 'good');
    Bus.emit('store:rented');
    Story.check();
    Game.autosave();
    return true;
  },
  expand() {
    const s = Game.s, st = this.st();
    if (st.stage >= 2) return true;
    if (s.story.ch < 6) return 'Der Ausbau wird ab Kapitel 6 möglich.';
    if (s.money < 12000) return 'Der Ausbau kostet ' + U.eur(12000) + '.';
    Game.addMoney(-12000, 'Ladenausbau: Lounge & Werkstatt');
    st.stage = 2;
    this.buildStage2();
    Sfx.play('success');
    UI.toast('🔨 Ausbau fertig: Hinter der Theke geht es jetzt in die Lounge & Werkstatt!', 'good');
    Bus.emit('store:expanded'); Story.check(); Game.autosave();
    return true;
  },
  onNewDay() {
    const s = Game.s, st = this.st(); if (!st) return;
    this.clearAll();
    if (!st.rented) return;
    if (s.time.day >= st.rentNext) {
      const rent = this.rentAmount(), wages = typeof Staff !== 'undefined' && Staff.wages ? Staff.wages() : 0;
      Game.addMoney(-rent, 'Ladenmiete (Woche)');
      if (wages) Game.addMoney(-wages, 'Löhne (Woche)');
      st.rentNext += 7;
      Game.mail('Hausverwaltung Özdemir', 'Wochenabrechnung', '<p>Miete für den Laden: <b>' + U.eur(rent) + '</b>' + (wages ? '<br>Löhne deiner Mitarbeiter: <b>' + U.eur(wages) + '</b>' : '') + '</p><p>Umsatz im Laden bisher: ' + U.eur(Math.round(st.stats.revenue)) + '. Weiter so!</p><p class="dim">Wurde von deinem Geschäftskonto abgebucht.</p>');
    }
    for (const c of st.complaints.filter(x => x.day <= s.time.day)) {
      Game.addMoney(-c.price, 'Reklamation: ' + c.label);
      for (const q of c.parts || []) { const p = PCSim.newPart(q.def, 'player'); p.used = true; p.known = true; p.broken = q.broken; p.artifact = q.artifact; p.dead = q.dead; p.fanDead = q.fanDead; if (q.smart) p.smart = q.smart; if (!this.defective(p)) p.broken = true; }
      s.reviews.push({ name: c.name, stars: 1.5, text: U.pick(SREV.broke), day: s.time.day, store: true });
      Game.mail(c.name, 'Reklamation: ' + c.label, '<p>Das, was ich bei Ihnen gekauft habe, ist <b>defekt</b>! Ich habe es zurückgebracht und mein Geld (' + U.eur(c.price) + ') zurückbekommen.</p><p>Bitte prüfen Sie gebrauchte Ware, bevor Sie sie verkaufen.</p>');
    }
    st.complaints = st.complaints.filter(x => x.day > s.time.day);
    World.refreshShelf();
  },

  // ------------------------------------------------------------ Büro-App „Laden“
  app(b, w) {
    const st = this.st(), s = Game.s;
    b.appendChild(h('div', { class: 'st-head' }, h('div', { class: 'st-logo' }, 'Your Own ', h('b', {}, 'PC Store')),
      h('div', { class: 'st-sub' }, st.rented ? (this.isOpen() ? '🟢 Geöffnet' : st.open ? '🟠 Außerhalb der Öffnungszeit' : '🔴 Geschlossen') + ' · täglich 9–19 Uhr' : 'Ladenlokal direkt neben deiner Garage')));
    if (!st.rented) {
      b.appendChild(h('div', { class: 'st-card' },
        h('h3', {}, 'Ehemals „Fahrrad Özdemir“ – direkt nebenan'),
        h('p', {}, 'Rund 48 m² Verkaufsfläche mit zwei Schaufenstern, Theke mit Kasse, Warenregal, Abholregal und einem Podest für Fertig-PCs. Ein Durchbruch verbindet den Laden mit deiner Werkstatt.'),
        h('div', { class: 'kv' }, h('span', {}, 'Kaution (einmalig)'), h('b', {}, U.eur(1500))),
        h('div', { class: 'kv' }, h('span', {}, 'Miete'), h('b', {}, U.eur(450) + ' pro Woche')),
        h('div', { class: 'kv' }, h('span', {}, 'Jetzt fällig (Kaution + 1. Woche)'), h('b', {}, U.eur(1950)))));
      if (!st.offered) b.appendChild(h('p', { class: 'fx-note' }, 'Das Ladenlokal ist noch vermietet.'));
      else b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn primary', onclick: () => { const r = this.rent(); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); OS.render && OS.render(); } }, 'Mietvertrag unterschreiben')));
      return;
    }
    w.tab = w.tab || 'over';
    const tabs = h('div', { class: 'fx-tabs' });
    [['over', 'Übersicht'], ['jobs', 'Laden-Reparaturen'], ['prices', 'Preise'], ['log', 'Kassenbuch'], ['expand', 'Ausbau']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'fx-tab' + (w.tab === k ? ' on' : ''), onclick: () => { w.tab = k; OS.renderWin(w); } }, l)));
    b.appendChild(tabs);
    const stat = (k, v) => h('div', { class: 'st-stat' }, h('span', {}, k), h('b', {}, v));
    if (w.tab === 'over') {
      const S = st.stats, td = this.today();
      b.appendChild(h('div', { class: 'st-grid' },
        stat('Kunden heute', String(td.n)), stat('Umsatz heute', U.eur(Math.round(td.rev))), stat('Wartend', String(this.queue.length)),
        stat('Verkäufe', String(S.sales)), stat('Umsatz gesamt', U.eur(Math.round(S.revenue))), stat('Fertig-PCs verkauft', String(S.pcsSold)),
        stat('Ankäufe', S.bought + ' (' + U.eur(Math.round(S.spent)) + ')'), stat('Reparaturen', String(S.repairs)), stat('Beratungen', S.adviceOk + '/' + S.advice + ' richtig'),
        stat('Ambiente', String(this.ambience())), stat('Nächste Miete', 'Tag ' + st.rentNext), stat('Wochenmiete', U.eur(this.rentAmount()))));
      b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn ' + (st.open ? '' : 'primary'), onclick: () => { this.toggleOpen(); OS.renderWin(w); } }, st.open ? 'Laden schließen' : 'Laden öffnen')));
      b.appendChild(h('p', { class: 'fx-note' }, 'So läuft der Laden: Kunden kommen von 9 bis 19 Uhr an die Theke. Ware holst du aus dem Regal hinter der Theke, Fertig-PCs aus der Ausstellung. Reparierte PCs kommen ins Abholregal. Mehr Kunden bekommst du mit guten Bewertungen und schöner Einrichtung (Kapitel 6).'));
    } else if (w.tab === 'jobs') {
      const L = this.storeJobs();
      if (!L.length) b.appendChild(h('p', { class: 'fx-note' }, 'Keine offenen Laden-Reparaturen. Kunden bringen ihre PCs direkt an die Theke.'));
      for (const j of L) b.appendChild(h('div', { class: 'st-row' }, h('span', {}, h('b', {}, j.customer.name), ' – ' + j.title), h('small', {}, Game.jobStatusText(j))));
    } else if (w.tab === 'prices') {
      b.appendChild(h('div', { class: 'st-card' }, h('h3', {}, 'Preisniveau'), h('p', {}, 'Aufschlag auf den Einkaufspreis für alles, was du im Laden verkaufst. Gebrauchte Ware kostet automatisch rund 40 % weniger.')));
      const row = h('div', { class: 'fx-row' });
      for (const v of [1.0, 1.1, 1.2, 1.3, 1.4, 1.5]) row.appendChild(h('button', { class: 'fx-btn ' + (Math.abs(st.markup - v) < 0.001 ? 'primary' : ''), onclick: () => { st.markup = v; this.refreshTags(true); OS.renderWin(w); } }, '+' + Math.round((v - 1) * 100) + ' %'));
      b.appendChild(row);
      b.appendChild(h('p', { class: 'fx-note' }, '+20 % ist üblich. Höhere Preise bringen mehr Gewinn pro Verkauf, aber Kunden feilschen mehr, gehen öfter und bewerten schlechter.'));
    } else if (w.tab === 'log') {
      const L = st.log.slice(-40).reverse();
      if (!L.length) b.appendChild(h('p', { class: 'fx-note' }, 'Noch keine Buchungen.'));
      for (const x of L) b.appendChild(h('div', { class: 'st-row' }, h('small', {}, 'Tag ' + x.day + ' ' + U.clock(x.min)), h('span', {}, x.type + ': ' + x.text), h('b', { class: x.v < 0 ? 'neg' : 'pos' }, x.v ? (x.v > 0 ? '+' : '') + U.eur(x.v) : '–')));
    } else {
      const can = st.stage < 2;
      b.appendChild(h('div', { class: 'st-card' },
        h('h3', {}, st.stage >= 2 ? '✔ Lounge & Werkstatt ausgebaut' : 'Ausbau: Lounge & Werkstatt'),
        h('p', {}, 'Ein Durchbruch hinter der Theke in den leerstehenden Raum nebenan: 7 weitere Möbelplätze, ein zweites Podest für Fertig-PCs und mehr Laufkundschaft.'),
        h('div', { class: 'kv' }, h('span', {}, 'Kosten'), h('b', {}, U.eur(12000))),
        h('div', { class: 'kv' }, h('span', {}, 'Neue Wochenmiete'), h('b', {}, U.eur(750)))));
      if (can) {
        if (s.story.ch < 6) b.appendChild(h('p', { class: 'fx-note' }, 'Herr Özdemir überlegt noch – der Ausbau wird in Kapitel 6 möglich.'));
        else b.appendChild(h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn primary', onclick: () => { const r = this.expand(); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); } }, 'Ausbau beauftragen (' + U.eur(12000) + ')')));
      }
    }
  },
};

OfficeApps.extra.push({ id: 'store', name: 'Laden', glyph: '🏪', color: '#c0392b', render: (b, p, w) => Store.app(b, w), w: 780, h: 560, x: 220, y: 40, visible: () => Store.appVisible() });

// =====================================================================
//  Kapitel 5 „Der eigene Laden“ – Story
// =====================================================================
Story.ext[5] = {
  title: 'Der eigene Laden',
  start(migrated) {
    const s = Game.s;
    if (!s.store) s.store = Store.defState();
    s.store.offered = true;
    Game.mail('Onkel Bernd', 'Ein Laden für dich!', '<p>Neffe, setz dich hin! Der Laden in der Innenstadt war leider viel zu teuer – aber rate mal: <b>Herr Özdemir</b> macht seinen Fahrradladen <b>direkt neben deiner Garage</b> dicht. Er geht in Rente und fährt nur noch selbst Rad.</p><p>Er würde ihn dir vermieten. Stell dir das vor: Kunden kommen rein, kaufen Teile, bringen ihre PCs vorbei … <b>Your Own PC Store</b>! Das Angebot findest du am Büro-PC in der neuen App <b>„Laden“</b>.</p><p>Bernd</p><p class="dim">PS: Wir machen einfach einen Durchbruch in die Werkstatt. Hab ich mit Özdemir schon geklärt. Glaube ich.</p>', { app: 'store', label: 'Laden-App öffnen' });
    Game.mail('Hausverwaltung Özdemir', 'Mietangebot: Ladenlokal nebenan', '<p>Sehr geehrter Nachbar,</p><p>mein Fahrradladen ist ab sofort frei: 48 m², Schaufenster, Theke, Regale – und ein Durchbruch zu Ihrer Garage ist erlaubt.</p><ul><li>Kaution: 1.500 €</li><li>Miete: 450 € pro Woche</li></ul><p>Den Vertrag können Sie am Computer in der App „Laden“ unterschreiben.</p><p>Mit freundlichen Grüßen<br>Mehmet Özdemir</p>', { app: 'store', label: 'Vertrag ansehen' });
    UI.toast('Neu am Büro-PC: die App „Laden“!', 'good');
  },
  steps: [
    { t: 'Onkel Bernd und Herr Özdemir haben dir geschrieben: Unterschreib am Büro-PC in der App „Laden“ den Mietvertrag.', done: () => Store.unlocked() },
    { t: 'Geh rüber in deinen neuen Laden – der Durchgang ist in der Werkstatt rechts neben dem Lagerregal.', done: () => Story.flag('storeVisited') },
    { t: 'Die erste Kundschaft kommt rein! Stell dich hinter die Theke und sprich sie an (E).', done: () => Story.flag('storeTalk') },
    { t: 'Hol die gewünschte Ware aus dem Regal hinter der Theke (E) und übergib sie an der Theke (E). Über den Preis darfst du verhandeln.', done: () => Store.st().stats.sales >= 1 },
    { t: 'Jemand bringt einen kaputten PC vorbei. Sprich die Person an und nimm die Reparatur an.', done: () => Store.st().stats.dropoffs >= 1 },
    { t: 'Trag den PC in die Werkstatt und repariere ihn (im Auftrag steht, was kaputt ist). Danach ausschalten und hinter der Theke ins Abholregal stellen.', done: () => Store.st().stats.repairs >= 1 || Game.s.jobs.some(j => j.source === 'store' && j.ready) },
    { t: 'Die Kundschaft kommt zum Abholen. Nimm den PC aus dem Abholregal (F) und übergib ihn an der Theke (E).', done: () => Store.st().stats.repairs >= 1 },
    { t: 'Jemand möchte dir eine gebrauchte Grafikkarte verkaufen. Prüf sie und kauf sie zu einem fairen Preis an.', done: () => Store.st().stats.bought >= 1 },
  ],
  goals() {
    const st = Store.st(), s = Game.s;
    return [
      { t: 'Verkaufe 10 Artikel im Laden', p: Math.min(st.stats.sales, 10) + '/10', ok: st.stats.sales >= 10 },
      { t: 'Kontostand mindestens 15.000 €', p: U.eur(Math.round(s.money)), ok: s.money >= 15000 },
      { t: 'Bewertung mindestens 4,3 ★', p: U.num(Game.rating(), 1), ok: Game.rating() >= 4.3 },
    ];
  },
  complete() { Story.startChapter(6); },
};
for (const ev of ['store:sale', 'store:bought', 'store:rented', 'store:review', 'store:expanded']) Bus.on(ev, () => Story.check());
