'use strict';
// =====================================================================
//  Kapitel 6 „Expansion“
//  Mitarbeiter (Verkauf & Technik) · Einrichtung mit Ambiente · Ausbau ·
//  Finale mit Preisverleihung und Onkel Bernds Besuch
// =====================================================================

// ---------------------------------------------------------------- Einrichtung (Katalog)
CAT.furn = { name: 'Einrichtung', plural: 'Einrichtung' };
if (!CAT_ORDER.includes('furn')) CAT_ORDER.push('furn');
const FURN = [
  { id: 'furn_plant',   name: 'Monstera im Topf',               price: 49,  amb: 4,  model: 'plant',   size: 'small', fp: [0.45, 0.45], use: 'Gießen',          desc: 'Grün macht glücklich – und Kunden bleiben länger.' },
  { id: 'furn_poster',  name: 'Poster-Aufsteller „LAN-Party“',   price: 39,  amb: 2,  model: 'poster',  size: 'small', fp: [0.6, 0.4],                           desc: 'Werbung für die nächste LAN-Party in der Turnhalle.' },
  { id: 'furn_chair',   name: 'Gaming-Stuhl zum Probesitzen',     price: 199, amb: 5,  model: 'chair',   size: 'small', fp: [0.6, 0.6],  use: 'Probesitzen',     desc: 'Rot-schwarz, mit Nackenkissen. Kunden lieben ihn.' },
  { id: 'furn_coffee',  name: 'Kaffeebar',                        price: 249, amb: 6,  model: 'coffee',  size: 'small', fp: [0.9, 0.55], use: 'Kaffee trinken',  desc: 'Siebträger und Tassen – Gratis-Kaffee macht Laune.' },
  { id: 'furn_neon',    name: 'Neon-Schild „GAMING“',             price: 129, amb: 8,  model: 'neon',    size: 'small', fp: [0.9, 0.3],                           desc: 'Leuchtet in Pink und Blau. Unverzichtbar.' },
  { id: 'furn_arcade',  name: 'Retro-Arcade-Automat',             price: 690, amb: 12, model: 'arcade',  size: 'small', fp: [0.7, 0.75], use: 'Eine Runde spielen', desc: 'Pixel-Klassiker zum Anspielen – Kinder und Väter stehen Schlange.' },
  { id: 'furn_rug',     name: 'Teppich „Platine“',                price: 89,  amb: 3,  model: 'rug',     size: 'big',                                            desc: 'Sieht aus wie ein Mainboard. Fast.' },
  { id: 'furn_sofa',    name: 'Lounge-Sofa',                      price: 299, amb: 7,  model: 'sofa',    size: 'big',   fp: [1.6, 0.8],  use: 'Kurz hinsetzen',  desc: 'Bequemes Sofa für wartende Kunden.' },
  { id: 'furn_vitrine', name: 'Glasvitrine mit Beleuchtung',      price: 449, amb: 10, model: 'vitrine', size: 'big',   fp: [0.9, 0.5],                           desc: 'Zeigt teure Hardware ins rechte Licht.' },
  { id: 'furn_screen',  name: 'Bildschirmwand mit Spiele-Demo',   price: 899, amb: 14, model: 'screen',  size: 'big',   fp: [1.6, 0.6],  use: 'Demo ansehen',    desc: 'Drei Monitore mit laufender Neonstadt-2099-Demo.' },
  { id: 'furn_bench2',  name: 'Werkbank 2 (für Techniker)',       price: 690, amb: 0,  model: 'bench2',  size: 'bench', fp: [1.6, 0.7],                           desc: 'Eigener Arbeitsplatz für einen Techniker. Gehört hinter die Theke an die linke Wand (eigener Platz).' },
];
for (const f of FURN) P(Object.assign({ cat: 'furn', brand: 'generic' }, f));

const STAFF_BIO = {
  sales: ['Hat drei Jahre im Elektro-Koloss gearbeitet – und ist geflohen.', 'Verkauft angeblich Sand in der Wüste.', 'Kennt jedes Spiel seit 1998 und redet gern darüber.', 'Freundlich, pünktlich, liebt Kassenbons.', 'War Klassensprecher*in. Dreimal.'],
  tech: ['Hat schon mit zwölf den Familien-PC zerlegt (und wieder zusammengebaut).', 'Ausgebildete IT-Systemelektronik-Fachkraft.', 'Löten ist wie Yoga, steht in der Bewerbung.', 'Repariert nebenbei Spielkonsolen auf dem Flohmarkt.', 'Hat ein eigenes Multimeter. Mit Namen.'],
};
const ROLE = { sales: 'Verkauf', tech: 'Technik' };

const Staff = {
  vis: {}, serving: null, serveT: 0, trophy: null, _t: 0,

  // ------------------------------------------------------------ Zustand
  defState() { return { list: [], cand: [], candDay: -99, seq: 1 }; },
  st() { return Game.s ? Game.s.staff : null; },
  appVisible() { return !!(Game.s && (Game.s.story.ch >= 6 || (this.st() && this.st().list.length))); },
  sales() { const s = this.st(); return s ? s.list.find(x => x.role === 'sales') || null : null; },
  techs() { const s = this.st(); return s ? s.list.filter(x => x.role === 'tech') : []; },
  salesOnDuty() { return !!this.sales() && Store.isOpenTime(); },
  wages() { const s = this.st(); return s ? U.sum(s.list, x => x.wage) : 0; },
  afterLoad() {
    const s = Game.s;
    if (!s.staff) s.staff = this.defState();
    const def = this.defState();
    for (const k in def) if (s.staff[k] == null) s.staff[k] = def[k];
    this.rebuildCols();
    this.syncNpcs();
    if (s.story.flags.finale) this.placeTrophy();
  },
  onNewDay() {
    const s = this.st(); if (!s) return;
    if (Game.s.story.ch >= 6 && Game.s.time.day - s.candDay >= 7) this.refreshCands();
  },

  // ------------------------------------------------------------ Möbel
  placedFurn() { return World.carry.filter(c => c.type === 'furn' && c.spot && c.spot.kind === 'furn' && c.spot.id !== 'wbench2'); },
  ambience() { return U.sum(this.placedFurn(), c => (CATALOG[c.data.def] || {}).amb || 0); },
  bench2() { const sp = World.spots.wbench2; return !!(sp && sp.holds && sp.holds.type === 'furn' && sp.holds.data.def === 'furn_bench2'); },
  slotOk(spot, c) {
    const d = CATALOG[c.data.def]; if (!d) return false;
    if (spot.id === 'wbench2') return d.id === 'furn_bench2';
    if (spot.kind !== 'furn') return true;
    if (d.id === 'furn_bench2') return false;
    if (d.size === 'big' && !spot.big) return false;
    return true;
  },
  addCol(c, spot) {
    this.removeCol(c);
    if (!spot || spot.kind !== 'furn') return;
    const d = CATALOG[c.data.def]; if (!d || !d.fp) return;
    const rot = Math.abs(Math.sin(spot.rotY)) > 0.5, w = rot ? d.fp[1] : d.fp[0], dd = rot ? d.fp[0] : d.fp[1];
    c.col = { x0: spot.pos.x - w / 2, x1: spot.pos.x + w / 2, z0: spot.pos.z - dd / 2, z1: spot.pos.z + dd / 2, furn: true };
    World.colliders.push(c.col);
  },
  removeCol(c) { if (c.col) { const i = World.colliders.indexOf(c.col); if (i >= 0) World.colliders.splice(i, 1); c.col = null; } },
  rebuildCols() {
    for (let i = World.colliders.length - 1; i >= 0; i--) if (World.colliders[i].furn) World.colliders.splice(i, 1);
    for (const c of World.carry) if (c.type === 'furn') { c.col = null; if (c.spot) this.addCol(c, c.spot); }
  },
  furnPrompt(c) {
    const d = CATALOG[c.data.def] || {};
    const onSlot = c.spot && c.spot.kind === 'furn';
    return { e: onSlot && d.use ? d.use : null, f: onSlot ? 'Tragen' : 'Tragen – im Laden auf einen Möbelplatz stellen' };
  },
  furnAct(c, k) {
    const d = CATALOG[c.data.def] || {};
    if (k !== 'e') return;
    if (!(c.spot && c.spot.kind === 'furn')) { Player.pickUp(c); return; }
    const lines = {
      furn_plant: ['Die Monstera bedankt sich mit einem neuen Blatt. 🌿'],
      furn_chair: ['Bequem! Fast zu bequem zum Arbeiten.', 'Du drehst dich dreimal im Kreis. Niemand hat es gesehen.'],
      furn_coffee: ['Mmh, frischer Kaffee. ☕ Du fühlst dich hellwach.', 'Ein Espresso, dann geht es weiter.'],
      furn_arcade: ['Highscore! Auf dem Automaten steht jetzt „YOU“ ganz oben. 🕹', 'Game Over … noch eine Runde? Lieber nicht, die Kundschaft wartet.'],
      furn_sofa: ['Du sitzt kurz auf dem Sofa. Herrlich.'],
      furn_screen: ['Neonstadt 2099 sieht auf drei Monitoren unglaublich aus.'],
    }[c.data.def];
    if (lines) { UI.toast(U.pick(lines), 'info'); Sfx.play(c.data.def === 'furn_arcade' ? 'success' : 'ui'); }
  },

  // ---- 3D-Modelle der Möbel (Vorderseite zeigt nach +z)
  furnModel(def) {
    const M = Models, g = new THREE.Group(); g.userData.furn = def.id;
    switch (def.model) {
      case 'plant': {
        M.C(0.17, 0.34, M.colMat('#b8643a', 0.05, 0.8), 0, 0.17, 0, 'y', g, 18);
        M.C(0.155, 0.02, M.colMat('#3b2a1c', 0, 1), 0, 0.335, 0, 'y', g, 18);
        const l1 = M.colMat('#2f7a3a', 0, 0.7), l2 = M.colMat('#3f9a4a', 0, 0.7), stem = M.colMat('#4a6a2a', 0, 0.8);
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2, r = 0.14 + (i % 3) * 0.05, y = 0.6 + (i % 4) * 0.15;
          M.C(0.008, y - 0.32, stem, Math.cos(a) * r * 0.45, 0.32 + (y - 0.32) / 2, Math.sin(a) * r * 0.45, 'y', g, 6);
          const l = M.mesh(M.geo('leaf', () => new THREE.SphereGeometry(0.12, 10, 6)), i % 2 ? l1 : l2, Math.cos(a) * r, y, Math.sin(a) * r, g);
          l.scale.set(1.15, 0.22, 0.75); l.rotation.set(0.35, -a, 0.4);
        }
        break;
      }
      case 'poster': {
        const wood = M.colMat('#8a6a48', 0, 0.8);
        for (const sx of [-1, 1]) { const leg = M.B(0.04, 1.5, 0.04, wood, sx * 0.25, 0.75, 0.05, g); leg.rotation.x = -0.08; }
        const back = M.B(0.04, 1.4, 0.04, wood, 0, 0.7, -0.2, g); back.rotation.x = 0.25;
        const pst = M.plane(0.55, 0.77, new THREE.MeshStandardMaterial({ map: Tex.poster('lan'), roughness: 0.6 }), g);
        pst.position.set(0, 1.05, 0.08); pst.rotation.x = -0.08;
        break;
      }
      case 'chair': {
        const blk = M.colMat('#1b1c1f', 0.2, 0.6), red = M.colMat('#c0392b', 0.1, 0.6);
        M.RB(0.5, 0.1, 0.5, 0.03, blk, 0, 0.5, 0, g);
        const back = M.RB(0.5, 0.78, 0.1, 0.04, blk, 0, 0.95, -0.24, g); back.rotation.x = -0.12;
        for (const sx of [-1, 1]) { const s = M.B(0.07, 0.7, 0.012, red, sx * 0.14, 0.95, -0.18, g); s.rotation.x = -0.12; }
        M.RB(0.26, 0.12, 0.08, 0.03, red, 0, 1.28, -0.2, g);
        M.C(0.03, 0.36, MAT.steel, 0, 0.27, 0, 'y', g, 10);
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const leg = M.B(0.3, 0.03, 0.04, blk, Math.cos(a) * 0.15, 0.07, Math.sin(a) * 0.15, g); leg.rotation.y = -a; }
        for (const sx of [-1, 1]) M.B(0.06, 0.05, 0.3, blk, sx * 0.28, 0.68, -0.02, g);
        break;
      }
      case 'coffee': {
        M.B(0.9, 0.88, 0.55, M.colMat('#5d4030', 0.1, 0.6), 0, 0.44, 0, g);
        M.B(0.94, 0.04, 0.58, MAT.woodTop, 0, 0.9, 0, g);
        M.RB(0.34, 0.38, 0.3, 0.02, M.colMat('#c9ccd0', 0.85, 0.28), -0.18, 1.11, -0.06, g);
        M.B(0.26, 0.12, 0.01, MAT.black, -0.18, 1.18, 0.095, g);
        M.C(0.02, 0.06, MAT.steel, -0.18, 1.0, 0.04, 'y', g, 10);
        const cup = M.colMat('#f4f1ea', 0, 0.4);
        for (let i = 0; i < 3; i++) M.C(0.035, 0.07, cup, 0.12 + i * 0.09, 0.955, 0.08, 'y', g, 14);
        const sg = M.plane(0.5, 0.14, M.texMat(Tex.textLabel('KAFFEE GRATIS', { w: 512, h: 140, size: 60, fg: '#fff', bg: '#5d4030' }), { transparent: false, depthWrite: true }), g);
        sg.position.set(0, 0.62, 0.277);
        break;
      }
      case 'neon': {
        const fr = M.colMat('#1b1c1f', 0.4, 0.5);
        for (const sx of [-1, 1]) M.B(0.04, 1.55, 0.04, fr, sx * 0.4, 0.775, 0, g);
        M.B(0.88, 0.04, 0.3, fr, 0, 0.02, 0, g);
        M.B(0.86, 0.42, 0.03, MAT.black, 0, 1.3, -0.02, g);
        const tex = Tex.get('neonGaming', 512, 256, (c, w, hh) => {
          c.clearRect(0, 0, w, hh);
          c.font = '700 120px Chakra Petch, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.shadowColor = '#ff3fb5'; c.shadowBlur = 28; c.fillStyle = '#ff7fd0'; c.fillText('GAMING', w / 2, hh / 2 - 12);
          c.shadowColor = '#3fd8ff'; c.shadowBlur = 20; c.fillStyle = '#9feaff'; c.fillRect(70, hh - 46, w - 140, 10);
        }, { clamp: true });
        const p = M.plane(0.84, 0.42, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), g);
        p.position.set(0, 1.3, 0.0);
        break;
      }
      case 'arcade': {
        const body = M.colMat('#2b1a4a', 0.2, 0.6), stripe = M.colMat('#f2a33a', 0.1, 0.6);
        M.B(0.66, 1.72, 0.72, body, 0, 0.86, 0, g);
        for (const sx of [-1, 1]) { M.B(0.005, 1.4, 0.06, stripe, sx * 0.333, 0.9, 0.2, g); M.B(0.005, 1.4, 0.04, M.colMat('#3fd8ff', 0.1, 0.6), sx * 0.333, 0.9, 0.1, g); }
        const scr = Tex.get('arcadeScr', 256, 200, (c, w, hh) => {
          c.fillStyle = '#05060a'; c.fillRect(0, 0, w, hh);
          const cols = ['#ff4fa3', '#4fff8a', '#4fc3ff', '#ffe14f'];
          for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) { c.fillStyle = cols[r]; c.fillRect(20 + k * 28, 20 + r * 24, 16, 12); }
          c.fillStyle = '#fff'; c.fillRect(w / 2 - 12, hh - 30, 24, 10);
          c.font = '700 16px monospace'; c.fillStyle = '#ffe14f'; c.fillText('HIGHSCORE 99999', 60, hh - 6);
        }, { clamp: true });
        const s = M.plane(0.5, 0.4, new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }), g);
        s.position.set(0, 1.3, 0.335); s.rotation.x = -0.18;
        const cp = M.B(0.66, 0.06, 0.32, MAT.black, 0, 1.0, 0.46, g); cp.rotation.x = 0.25;
        M.C(0.012, 0.08, MAT.steel, -0.15, 1.07, 0.47, 'y', g, 8);
        M.mesh(M.geo('arcBall', () => new THREE.SphereGeometry(0.03, 12, 8)), M.colMat('#d6452b', 0.1, 0.4), -0.15, 1.12, 0.47, g);
        ['#ff4fa3', '#4fff8a', '#4fc3ff', '#ffe14f'].forEach((col, i) => M.C(0.02, 0.02, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8 }), 0.04 + i * 0.07, 1.05, 0.48, 'y', g, 12));
        const mq = M.plane(0.6, 0.16, new THREE.MeshBasicMaterial({ map: Tex.textLabel('PIXEL', { w: 512, h: 140, size: 96, fg: '#ffe14f', bg: '#1a0f33' }), toneMapped: false }), g);
        mq.position.set(0, 1.62, 0.362);
        break;
      }
      case 'rug': {
        const tex = Tex.get('rugPcb', 512, 320, (c, w, hh) => {
          c.fillStyle = '#1f5c36'; c.fillRect(0, 0, w, hh);
          c.strokeStyle = 'rgba(216,173,69,0.85)'; c.lineWidth = 5;
          for (let i = 0; i < 26; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * hh; c.moveTo(x, y); for (let k = 0; k < 3; k++) { if (k % 2) x += U.rand(-140, 140); else y += U.rand(-90, 90); c.lineTo(x, y); } c.stroke(); c.fillStyle = '#d8ad45'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); }
          c.fillStyle = '#141619'; c.fillRect(w / 2 - 60, hh / 2 - 60, 120, 120); c.strokeStyle = '#c5c9ce'; c.lineWidth = 6; c.strokeRect(w / 2 - 60, hh / 2 - 60, 120, 120);
          c.strokeStyle = '#e9e6de'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, hh - 14);
        }, { clamp: true });
        const r = M.plane(1.6, 1.0, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), g);
        r.rotation.x = -Math.PI / 2; r.position.y = 0.006; r.receiveShadow = true;
        break;
      }
      case 'sofa': {
        const fab = M.colMat('#2c6e73', 0, 0.95), fab2 = M.colMat('#f2a33a', 0, 0.9);
        M.RB(1.6, 0.42, 0.8, 0.05, fab, 0, 0.25, 0, g);
        M.RB(1.6, 0.45, 0.2, 0.05, fab, 0, 0.62, -0.32, g);
        for (const sx of [-1, 1]) M.RB(0.18, 0.55, 0.8, 0.05, fab, sx * 0.8, 0.35, 0, g);
        const k = M.RB(0.4, 0.36, 0.12, 0.05, fab2, -0.45, 0.6, -0.16, g); k.rotation.x = -0.2;
        break;
      }
      case 'vitrine': {
        const dark = M.colMat('#1f252d', 0.3, 0.5);
        M.B(0.9, 0.8, 0.5, dark, 0, 0.4, 0, g);
        const glass = new THREE.MeshPhysicalMaterial({ color: 0xd8ecf8, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
        M.B(0.88, 0.9, 0.48, glass, 0, 1.25, 0, g, { noShadow: true });
        M.B(0.9, 0.04, 0.5, dark, 0, 1.72, 0, g);
        M.B(0.84, 0.015, 0.02, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff0ff, emissiveIntensity: 2 }), 0, 1.69, 0.2, g);
        M.B(0.84, 0.01, 0.44, glass, 0, 1.22, 0, g, { noShadow: true });
        M.B(0.32, 0.09, 0.16, MAT.blackGloss, -0.2, 0.85, 0, g); M.B(0.3, 0.05, 0.14, M.colMat('#7d2bd1', 0.3, 0.4), 0.22, 0.83, 0.02, g);
        M.B(0.14, 0.05, 0.14, M.colMat('#2b5fa8', 0.3, 0.4), -0.18, 1.255, 0.02, g); M.B(0.24, 0.12, 0.14, M.colMat('#1e1f22', 0.4, 0.4), 0.18, 1.29, 0, g);
        break;
      }
      case 'screen': {
        M.B(1.6, 0.04, 0.6, MAT.woodDark, 0, 0.74, 0, g);
        for (const sx of [-1, 1]) M.B(0.05, 0.72, 0.5, MAT.steelBlack, sx * 0.75, 0.36, 0, g);
        const demo = Tex.get('demoScreen', 320, 180, (c, w, hh) => {
          const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#1a0f33'); gr.addColorStop(1, '#ff4fa3'); c.fillStyle = gr; c.fillRect(0, 0, w, hh);
          c.fillStyle = '#0b0b14'; for (let i = 0; i < 14; i++) { const bw = 12 + Math.random() * 26, bh = 40 + Math.random() * 100; c.fillRect(i * 24, hh - bh, bw, bh); }
          c.fillStyle = '#ffe14f'; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, hh - Math.random() * 130, 2, 2);
          c.font = '700 20px Chakra Petch, Arial'; c.fillStyle = '#fff'; c.fillText('NEONSTADT 2099', 12, 26);
        }, { clamp: true });
        [-0.52, 0, 0.52].forEach((x, i) => {
          const mon = M.monitor(0.5); mon.position.set(x, 0.76, -0.05); mon.rotation.y = (i - 1) * -0.25; g.add(mon);
          mon.userData.screen.material = new THREE.MeshBasicMaterial({ map: demo, toneMapped: false });
        });
        break;
      }
      case 'bench2': {
        const steel = M.colMat('#3b4a5c', 0.6, 0.45);
        M.B(1.6, 0.05, 0.7, MAT.woodTop, 0, 0.875, 0, g);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.B(0.05, 0.85, 0.05, steel, sx * 0.75, 0.425, sz * 0.3, g);
        M.B(1.5, 0.03, 0.62, steel, 0, 0.18, 0, g);
        M.B(0.9, 0.004, 0.5, MAT.mat, -0.2, 0.902, 0.02, g);
        const pc = Models.pcCase(CATALOG.case_lancool216); pc.position.set(-0.25, 0.9, 0); pc.rotation.y = 0.5; g.add(pc);
        const mon = M.monitor(0.42); mon.position.set(0.5, 0.9, -0.2); mon.rotation.y = -0.3; g.add(mon);
        M.B(0.45, 0.5, 0.55, M.colMat('#b9402f', 0.5, 0.45), 0.5, 0.5, 0, g);
        break;
      }
      case 'trophy': {
        M.B(0.16, 0.06, 0.16, MAT.blackGloss, 0, 0.03, 0, g);
        const gold = M.colMat('#e3b341', 1, 0.25);
        M.C(0.05, 0.12, gold, 0, 0.12, 0, 'y', g, 16);
        M.C(0.022, 0.14, M.colMat('#c0392b', 0.1, 0.5), 0, 0.25, 0, 'y', g, 12);
        M.C(0.008, 0.16, gold, 0, 0.4, 0, 'y', g, 8);
        M.B(0.03, 0.01, 0.006, gold, 0, 0.485, 0, g);
        const pl = M.plane(0.12, 0.04, M.texMat(Tex.textLabel('BESTER PC-LADEN', { w: 512, h: 150, size: 54, fg: '#e3b341', bg: '#111' }), { transparent: false, depthWrite: true }), g);
        pl.position.set(0, 0.03, 0.081);
        break;
      }
      default: M.RB(0.5, 0.5, 0.5, 0.03, M.colMat('#8a6a48', 0, 0.8), 0, 0.25, 0, g);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  },

  // ------------------------------------------------------------ Bewerbungen & Team
  refreshCands() {
    const s = this.st(); if (!s) return;
    s.candDay = Game.s.time.day;
    s.cand = [];
    for (const role of ['sales', 'sales', 'tech', 'tech']) {
      const skill = U.weighted([[1, 45], [2, 35], [3, 20]], x => x[1])[0];
      const wage = role === 'sales' ? [0, 250, 350, 480][skill] + U.randi(0, 4) * 10 : [0, 380, 520, 700][skill] + U.randi(0, 5) * 10;
      s.cand.push({ id: 'c' + (s.seq++), name: U.pick(FIRST) + ' ' + U.pick(LAST), role, skill, wage, bio: U.pick(STAFF_BIO[role]), color: U.pick(AV_COLORS) });
    }
  },
  hire(cid) {
    const s = this.st(); const c = s.cand.find(x => x.id === cid); if (!c) return 'Bewerbung nicht gefunden.';
    if (s.list.some(x => x.role === c.role)) return c.role === 'sales' ? 'Du hast schon jemanden für den Verkauf – die Theke ist nur eine.' : 'Du hast schon jemanden für die Technik – es gibt nur eine zweite Werkbank.';
    s.cand = s.cand.filter(x => x !== c);
    const m = Object.assign({}, c, { id: 's' + (s.seq++), hired: Game.s.time.day, busy: null, auto: true });
    s.list.push(m);
    Game.mail(m.name, 'Danke für die Zusage!', '<p>Hallo Chef,</p><p>ich freue mich riesig! Ab sofort bin ich ' + (m.role === 'sales' ? 'an der <b>Theke</b> und bediene die Kundschaft, wenn du gerade woanders bist' : 'an der <b>Werkbank 2</b> hinter der Theke und repariere PCs (Reparatur, Viren, Reinigung)') + '.</p><p>Mein Wochenlohn (' + U.eur(m.wage) + ') wird zusammen mit der Ladenmiete abgebucht.</p><p>' + m.name + '</p>');
    Sfx.play('success');
    UI.toast('🧑‍💼 ' + m.name + ' arbeitet jetzt für dich (' + ROLE[m.role] + ').', 'good');
    this.syncNpcs();
    Bus.emit('staff:hired', m);
    Story.check(); Game.autosave();
    return true;
  },
  fire(id) {
    const s = this.st(); const m = s.list.find(x => x.id === id); if (!m) return;
    if (m.busy) { const j = Game.jobById(m.busy); if (j) this.returnJob(j, 'Ich habe den PC zurück in die Werkstatt gestellt.'); }
    s.list = s.list.filter(x => x !== m);
    UI.toast(m.name + ' arbeitet nicht mehr für dich.', 'info');
    this.syncNpcs(); Game.autosave();
  },

  // ---- Mitarbeiter-Figuren
  syncNpcs() {
    for (const k in this.vis) { const v = this.vis[k]; World.unregisterIA(v.g); if (v.g.parent) v.g.parent.remove(v.g); }
    this.vis = {};
    if (!Store.built || !this.st()) return;
    for (const m of this.st().list) {
      const g = Store.person(Store.look({ name: m.name, color: m.color, persona: 'normal', shirt2: m.role === 'sales' ? '#f2a33a' : '#d8dde3' }));
      const pos = m.role === 'sales' ? [SL.sales[0], SL.sales[1], 0] : this.bench2() ? [5.4, -1.85, -Math.PI / 2] : [5.6, -1.4, Math.PI / 2];
      g.position.set(pos[0], 0, pos[1]); g.rotation.y = pos[2];
      Store.root.add(g);
      const hit = Models.B(0.55, 1.85, 0.5, MAT.hit, 0, 0.92, 0, g);
      World.registerIA(hit, { id: 'staff:' + m.id, prompt: () => (Player.carrying ? null : { e: 'Mit ' + m.name.split(' ')[0] + ' reden' }), act: k => { if (k === 'e') this.talk(m); } });
      this.vis[m.id] = { g, m, ph: Math.random() * 6 };
    }
  },
  talk(m) {
    const first = m.name.split(' ')[0];
    let t;
    if (m.role === 'sales') t = U.pick(['Läuft, Chef! Ich kümmere mich um die Kundschaft, wenn du in der Werkstatt bist.', 'Heute war schon jemand da, der eine „Grafikkarte für Excel“ wollte. Ich hab’s überlebt.', 'Wenn du selbst bedienen willst, sprich die Leute einfach vor mir an.']);
    else if (!this.bench2()) t = 'Ich brauche eine eigene Werkbank! Bestell bei Teile-Express unter „Einrichtung“ die „Werkbank 2“ und stell sie hinter der Theke an die linke Wand.';
    else if (m.busy) { const j = Game.jobById(m.busy); t = 'Ich sitze gerade an „' + (j ? j.title : '…') + '“. Noch ca. ' + Math.max(1, Math.round((j && j.techLeft) || 0)) + ' Minuten.'; }
    else t = m.auto ? 'Gerade nichts zu tun. Sobald ein passender Auftrag reinkommt, schnappe ich ihn mir.' : 'Gib mir in der App „Personal“ einen Auftrag, dann lege ich los.';
    UI.toast('💬 ' + first + ': „' + t + '“', 'info');
  },

  // ------------------------------------------------------------ Verkauf: automatische Bedienung
  serveTick(tdt) {
    const sp = this.sales();
    const n = Store.queue[0];
    if (!sp || !n || n.state !== 'queue' || n.inDlg || n.kind === 'visit' || !Store.isOpenTime()) { this.serving = null; this.serveT = 0; return; }
    if (this.serving !== n) { this.serving = n; this.serveT = 0; }
    this.serveT += tdt;
    if (this.serveT < [0, 24, 17, 11][sp.skill]) return;
    this.serveT = -1e9;
    try { this.autoServe(n, sp); } catch (e) { console.error(e); }
  },
  autoServe(n, sp) {
    const by = sp.name.split(' ')[0], sk = sp.skill, S = Store;
    const say = t => UI.toast('🧑‍💼 ' + by + ': ' + t, 'info');
    switch (n.kind) {
      case 'buyPart': {
        const fits = S.units().filter(u => u.known && S.reqFits(n.req, u).ok).sort((a, b) => S.unitList(a) - S.unitList(b));
        if (!fits.length) { say('„' + S.reqShort(n.req) + '“ hatten wir leider nicht da.'); S.st().stats.lost++; S.leave(n); return; }
        const u = fits[0], list = S.unitList(u);
        let limit = S.unitBase(u.def, u.used) * (1.1 + 0.22 * n.seed) * (PERSONA_F[n.persona] || 1) * S.ambF();
        if (n.req.budget) limit = Math.min(limit, n.req.budget * (1 + 0.05 * n.seed));
        const price = Math.round(Math.min(list, limit * (0.94 + 0.03 * sk)));
        if (price < S.unitCost(u) * 0.95) { say(n.first + ' war es zu teuer.'); S.leave(n); return; }
        S.sellUnitCore(n, u, price, null, by);
        say('Verkauft: ' + Cat.fullName(u.def) + ' für ' + U.eur(price) + '.');
        return;
      }
      case 'buyPC': {
        const x = S.showPCs().find(v => !S.pcProblems(v.pc, n.req).length && S.pcList(v.pc) <= n.req.budget * 1.06);
        if (!x) { say('Für ' + n.first + ' hatten wir keinen passenden Fertig-PC.'); S.leave(n); return; }
        const price = Math.round(Math.min(S.pcList(x.pc), n.req.budget));
        S.sellPcCore(n, x.c, price, by);
        return;
      }
      case 'repair': {
        if (S.storeJobs().length >= 3) { say('Das Abholregal ist voll – ' + n.first + ' kommt ein andermal.'); S.leave(n); return; }
        S.dropoffCore(n, by);
        say('Reparatur von ' + (n.cust.name) + ' angenommen. Der PC steht im Laden.');
        return;
      }
      case 'pickup': {
        const j = n.job; if (!j) { S.leave(n); return; }
        const c = World.carry.find(v => v.type === 'pc' && v.data.pcUid === j.pcUid && v.spot && v.spot.kind === 'pick');
        if (!c) { this.serveT = 0; this.serving = n; return; }
        const ev = Game.evaluate(j, Game.s.pcs[j.pcUid]);
        S.pickupCore(n, c, ev, by);
        say('PC an ' + j.customer.name + ' übergeben (' + U.eur(ev.paid) + ').');
        return;
      }
      case 'sellPart': {
        const o = n.offer;
        if (sk >= 2) { o.inspected = true; if (o.broken) { say('Hab ' + Cat.fullName(CATALOG[o.def]) + ' geprüft: defekt. Nicht angekauft.'); S.leave(n); return; } }
        const price = Math.max(o.min, Math.round(o.fair * (0.82 + 0.05 * sk)));
        if (price > o.fair * 1.05) { say('Für ' + n.first + ' war der Preis zu hoch – nicht angekauft.'); S.leave(n); return; }
        S.buyPartCore(n, price, by);
        return;
      }
      case 'sellPC': {
        if (sk < 3) { say('PC-Ankauf überlasse ich lieber dir, Chef. ' + n.first + ' kommt ein andermal.'); S.leave(n); return; }
        const o = n.offer; o.inspected = true;
        if (o.broken) { say('Den PC von ' + n.first + ' habe ich geprüft – zu viele Probleme, nicht angekauft.'); S.leave(n); return; }
        S.buyPcCore(n, Math.max(o.min, Math.round(o.fair * 0.9)), by);
        return;
      }
      case 'advice': {
        const ok = Math.random() < [0, 0.65, 0.82, 0.95][sk];
        S.adviceCore(n, ok, by);
        say(ok ? n.first + ' gut beraten. 👍' : 'Ups, bei ' + n.first + ' lag ich wohl daneben.');
        return;
      }
    }
  },

  // ------------------------------------------------------------ Technik: Aufträge abarbeiten
  carryFor(j) { return World.carry.find(c => c.data && c.data.pcUid === j.pcUid && (c.type === 'pc' || (c.type === 'box' && c.data.kind === 'pc'))); },
  techOk(j) { return j.status === 'arrived' && !j.tech && !j.ready && !j.tut && ['repair', 'virus', 'clean'].includes(j.type); },
  techJobs() {
    return Game.s.jobs.filter(j => {
      if (!this.techOk(j)) return false;
      if (Workbench.active && Workbench.pc && Workbench.pc.uid === j.pcUid) return false;
      if (Player.carrying && Player.carrying.data && Player.carrying.data.pcUid === j.pcUid) return false;
      const pc = Game.s.pcs[j.pcUid]; if (!pc || pc.rt.on) return false;
      return !!this.carryFor(j);
    });
  },
  techDur(j, t) { return (50 + (j.diff || 1) * 45 + (j.faults || []).length * 20) * [0, 1.35, 1.1, 0.85][t.skill]; },
  assign(jobId, tid) {
    const t = this.st().list.find(x => x.id === tid), j = Game.jobById(jobId);
    if (!t || !j) return 'Nicht gefunden.';
    if (!this.bench2()) return 'Dafür braucht es die „Werkbank 2“ hinter der Theke.';
    if (t.busy) return t.name.split(' ')[0] + ' arbeitet schon an einem Auftrag.';
    if (!this.techJobs().includes(j)) return 'Dieser Auftrag kann gerade nicht übergeben werden.';
    const c = this.carryFor(j);
    World.removeCarry(c);
    const v = Game.views[j.pcUid]; if (v) v.dispose(); delete Game.views[j.pcUid]; delete Game.carryOf[j.pcUid];
    j.tech = t.id; j.techLeft = Math.round(this.techDur(j, t)); t.busy = j.id;
    UI.toast('🧑‍🔧 ' + t.name.split(' ')[0] + ' übernimmt „' + j.title + '“ von ' + j.customer.name + ' (ca. ' + j.techLeft + ' Min.).', 'good');
    Sfx.play('pickup');
    Bus.emit('staff:assigned', j);
    Game.autosave();
    return true;
  },
  returnJob(j, why) {
    const t = this.st().list.find(x => x.id === j.tech); if (t) t.busy = null;
    j.tech = null; j.techLeft = 0;
    const spot = World.freeSpot('floor') || World.freeSpot('stage');
    Game.spawnCarry('pc', { pcUid: j.pcUid }, spot ? spot.id : null);
    if (why) UI.toast('🧑‍🔧 ' + why, 'info');
  },
  autoFix(j, pc, t) {
    const missing = [];
    const take = (pred, label) => {
      const p = Game.inventoryList().find(x => x.owner === 'player' && x.known !== false && !Store.defective(x) && pred(CATALOG[x.def], x));
      if (!p) { missing.push(label); return null; }
      return p;
    };
    const swap = (slot, p) => { const old = PCSim.get(pc, slot); if (old) { const op = PCSim.P(old); if (op) op.loc = 'inv'; } PCSim.set(pc, slot, p.uid); p.loc = 'pc:' + pc.uid; };
    for (const f of j.faults) {
      const F = FAULTS[f]; if (!F || F.ok(pc, j)) continue;
      switch (f) {
        case 'psu_switch': pc.psuSwitch = true; break;
        case 'fpanel': pc.cables.fpanel = true; break;
        case 'gpu_power': pc.cables.gpuPwr = true; break;
        case 'cpufan_cable': { const mb = PCSim.mbPart(pc); if (mb) mb.st.cables.cpuFan = true; break; }
        case 'sata_loose': for (const k of ['sataD0', 'sataD1', 'sataP0', 'sataP1']) if (PCSim.endpointsPresent(pc, k)) pc.cables[k] = true; break;
        case 'ram_loose': { const st = PCSim.ramState(pc); if (st) for (let i = 0; i < 4; i++) { st.ramSeated[i] = true; st.ramLatch[i] = true; } break; }
        case 'dust': for (const p of [...PCSim.installed(pc).map(e => e.part), PCSim.P(pc.caseUid)]) if (p && p.dust != null) p.dust = 0.05; Game.useSupply('air'); break;
        case 'paste_dry': { const c = PCSim.P(PCSim.get(pc, 'cpu')); if (c) c.paste = 'fresh'; Game.useSupply('paste'); Game.useSupply('iso'); break; }
        case 'driver': { const o = Game.osOf(pc); if (o) o.driver = 'current'; break; }
        case 'viruses': { const o = Game.osOf(pc); if (o) { for (const v of o.viruses || []) v.active = false; o.hijack = false; } break; }
        case 'oc_unstable': { const mb = PCSim.mbPart(pc); if (mb && mb.bios.oc) mb.bios.oc.on = false; const o = Game.osOf(pc); if (o) o.gpuOc = null; break; }
        case 'cmos': { const p = take(d => d.cat === 'cmos', 'eine CMOS-Knopfzelle (CR2032)'); if (p) { swap('cmos', p); const mb = PCSim.mbPart(pc); mb.bios.timeOk = true; mb.bios.saved = true; } break; }
        case 'psu_dead': case 'psu_weak': {
          const cur = PCSim.D(pc.slots.psu) || {};
          const need = f === 'psu_weak' ? PCSim.powerDraw(pc, 1) * 1.1 : (cur.real || cur.watt || 400) * 0.95;
          const p = take(d => d.cat === 'psu' && (d.real || d.watt) >= need, 'ein Netzteil mit mindestens ' + Math.ceil(need / 50) * 50 + ' W');
          if (p) swap('psu', p); break;
        }
        case 'gpu_dead': case 'gpu_artifact': { const perf = (j.orig && j.orig.gpuPerf) || 0; const p = take(d => d.cat === 'gpu' && d.perf >= perf * 0.9, 'eine Grafikkarte, mindestens so stark wie die alte'); if (p) swap('gpu', p); break; }
        case 'ram_dead': {
          for (const r of PCSim.ramInfo(pc).broken) {
            const old = CATALOG[r.p.def];
            const p = take(d => d.cat === 'ram' && d.mem === old.mem && d.gb >= old.gb, 'einen ' + old.mem + '-Riegel mit ' + old.gb + ' GB');
            if (p) swap('ram' + r.i, p);
          }
          break;
        }
        case 'cpufan_dead': {
          const cd = PCSim.D(PCSim.get(pc, 'cpu'));
          const p = take(d => d.cat === 'cooler' && d.type !== 'aio' && cd && d.sockets.includes(cd.socket), 'einen CPU-Kühler für ' + (cd ? cd.socket : '?'));
          if (p) { swap('cooler', p); const c = PCSim.P(PCSim.get(pc, 'cpu')); if (c) c.paste = 'fresh'; Game.useSupply('paste'); }
          break;
        }
        case 'drive_failing': {
          if (t.skill < 3) { missing.push('Datenrettung (das kann nur ein Profi – Stufe 3)'); break; }
          const slot = Game.osSlot(pc); const oldP = slot ? PCSim.P(PCSim.get(pc, slot)) : null;
          if (!oldP) break;
          const od = CATALOG[oldP.def];
          const p = take(d => d.cat === 'storage' && (slot.startsWith('m2') ? d.type === 'm2' : d.type !== 'm2') && d.gb >= od.gb, 'ein neues Laufwerk mit mindestens ' + gbText(od.gb));
          if (p) { p.os = U.deepCopy(oldP.os); p.data = true; swap(slot, p); }
          break;
        }
        case 'mb_dead': missing.push('einen Mainboard-Tausch (das macht der Chef besser selbst)'); break;
      }
    }
    if (!missing.length) {
      PCSim.assemble(pc); pc.powerCord = false;
      if (t.skill === 1 && U.chance(0.25)) { const k = U.pick(['psu', 'fan_r']); if (pc.screws[k] && pc.screws[k].length) pc.screws[k][0] = false; }
    }
    return { missing };
  },
  finishTech(j, t) {
    const pc = Game.s.pcs[j.pcUid];
    t.busy = null;
    if (!pc) { j.tech = null; return; }
    const res = this.autoFix(j, pc, t);
    j.tech = null; j.techLeft = 0;
    const first = t.name.split(' ')[0];
    if (res.missing.length) {
      const spot = World.freeSpot('floor') || World.freeSpot('stage');
      Game.spawnCarry('pc', { pcUid: pc.uid }, spot ? spot.id : null);
      Game.mail(t.name, 'Mir fehlt ein Teil', '<p>Chef, beim PC von <b>' + U.esc(j.customer.name) + '</b> („' + U.esc(j.title) + '“) komme ich nicht weiter. Mir fehlt: <b>' + U.esc(res.missing.join(', ')) + '</b>.</p><p>Ich habe den PC in die Werkstatt gestellt. Bestell das Teil oder mach den Rest selbst – dann gib ihn mir gern wieder.</p><p>' + U.esc(first) + '</p>');
      return;
    }
    if (j.source === 'store') {
      const spot = ['pick0', 'pick1', 'pick2'].map(id => World.spots[id]).find(sp => sp && !sp.holds) || Store.freeDropSpot();
      Game.spawnCarry('pc', { pcUid: pc.uid }, spot ? spot.id : null);
      UI.toast('🧑‍🔧 ' + first + ' hat den PC von ' + j.customer.name + ' repariert' + (spot && spot.kind === 'pick' ? ' und ins Abholregal gestellt.' : '.'), 'good');
    } else {
      const ev = Game.evaluate(j, pc);
      const dummy = { obj: new THREE.Group(), spot: null, data: { pcUid: pc.uid }, type: 'pc' };
      Game.completeJob(j, pc, dummy, ev);
      UI.toast('🧑‍🔧 ' + first + ' hat den PC von ' + j.customer.name + ' repariert und verschickt (' + U.num(ev.stars, 1) + ' ★, ' + U.eur(ev.paid) + ').', 'good');
    }
    Game.autosave();
  },

  // ------------------------------------------------------------ Hauptschleife
  update(dt) {
    if (!Game.s || !this.st()) return;
    for (const k in this.vis) {
      const v = this.vis[k], A = v.g.userData.anim; v.ph += dt;
      A.armL.rotation.z = -0.04 - Math.sin(v.ph * 0.8) * 0.02; A.armR.rotation.z = 0.04 + Math.sin(v.ph * 0.8) * 0.02;
      if (v.m.role === 'tech' && v.m.busy) { A.armR.rotation.x = -0.9 + Math.sin(v.ph * 6) * 0.15; A.armL.rotation.x = -0.6; }
      else { A.armR.rotation.x *= 0.9; A.armL.rotation.x *= 0.9; }
    }
    this._t += dt;
    if (this._t < 1) return;
    const gm = this._t * (Game.timeScale || 1); this._t = 0;
    const hour = Game.s.time.min / 60;
    const working = hour >= 8 && hour < 20;
    for (const t of this.techs()) {
      if (t.busy) {
        const j = Game.jobById(t.busy);
        if (!j || j.status === 'done') { t.busy = null; continue; }
        if (working) { j.techLeft -= gm; if (j.techLeft <= 0) this.finishTech(j, t); }
      } else if (t.auto && working && this.bench2()) {
        const L = this.techJobs().sort((a, b) => (b.source === 'store') - (a.source === 'store'));
        if (L.length) this.assign(L[0].id, t.id);
      }
    }
  },

  // ------------------------------------------------------------ Büro-App „Personal“
  app(b, w) {
    const s = this.st();
    if (!s.cand.length && Game.s.story.ch >= 6) this.refreshCands();
    b.appendChild(h('div', { class: 'st-head' }, h('div', { class: 'st-logo' }, 'Personal ', h('b', {}, '& Team')), h('div', { class: 'st-sub' }, s.list.length + ' Mitarbeiter · Löhne ' + U.eur(this.wages()) + ' pro Woche')));
    w.tab = w.tab || (s.list.length ? 'team' : 'cand');
    const tabs = h('div', { class: 'fx-tabs' });
    [['team', 'Mein Team'], ['cand', 'Bewerbungen (' + s.cand.length + ')'], ['tech', 'Technik-Aufträge']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'fx-tab' + (w.tab === k ? ' on' : ''), onclick: () => { w.tab = k; OS.renderWin(w); } }, l)));
    b.appendChild(tabs);
    const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
    if (w.tab === 'team') {
      if (!s.list.length) b.appendChild(h('p', { class: 'fx-note' }, 'Noch niemand eingestellt. Schau bei den Bewerbungen vorbei!'));
      for (const m of s.list) {
        const j = m.busy ? Game.jobById(m.busy) : null;
        const status = m.role === 'sales' ? 'Bedient Kunden an der Theke, wenn du nicht innerhalb von ' + [0, 24, 17, 11][m.skill] + ' Sekunden selbst kommst.' : !this.bench2() ? '⚠ Braucht die „Werkbank 2“ (Teile-Express → Einrichtung).' : j ? 'Arbeitet an „' + j.title + '“ (' + j.customer.name + ') – noch ca. ' + Math.max(1, Math.round(j.techLeft)) + ' Min.' : 'Wartet auf Arbeit.';
        const card = h('div', { class: 'st-card' },
          h('h3', {}, m.name + ' · ' + ROLE[m.role] + ' ' + stars(m.skill)),
          h('p', {}, status),
          h('div', { class: 'kv' }, h('span', {}, 'Wochenlohn'), h('b', {}, U.eur(m.wage))),
          h('div', { class: 'kv' }, h('span', {}, 'Dabei seit'), h('b', {}, 'Tag ' + m.hired)));
        const row = h('div', { class: 'fx-row' });
        if (m.role === 'tech') row.appendChild(h('button', { class: 'fx-btn ' + (m.auto ? 'primary' : ''), onclick: () => { m.auto = !m.auto; OS.renderWin(w); } }, m.auto ? '✔ Holt sich Aufträge selbst' : 'Aufträge nur auf Zuweisung'));
        row.appendChild(h('button', { class: 'fx-btn sm', onclick: () => UI.confirm('Entlassen?', m.name + ' wirklich entlassen?', 'Entlassen', () => { this.fire(m.id); OS.renderWin(w); }) }, 'Entlassen'));
        card.appendChild(row);
        b.appendChild(card);
      }
    } else if (w.tab === 'cand') {
      b.appendChild(h('p', { class: 'fx-note' }, 'Neue Bewerbungen kommen jede Woche. Pro Bereich kannst du eine Person einstellen: eine für den Verkauf an der Theke und eine für die Technik an der Werkbank 2.'));
      for (const c of s.cand) {
        const taken = s.list.some(x => x.role === c.role);
        b.appendChild(h('div', { class: 'st-card' },
          h('h3', {}, c.name + ' · ' + ROLE[c.role] + ' ' + stars(c.skill)),
          h('p', {}, c.bio + ' ' + (c.role === 'sales' ? ['', 'Feilscht noch etwas zögerlich.', 'Verkauft solide und berät meistens richtig.', 'Verkaufsprofi: schnell, freundlich, fast immer richtig.'][c.skill] : ['', 'Braucht etwas länger und vergisst schon mal eine Schraube.', 'Arbeitet zügig und sauber.', 'Profi: sehr schnell, rettet sogar Daten von sterbenden Laufwerken.'][c.skill])),
          h('div', { class: 'kv' }, h('span', {}, 'Wochenlohn'), h('b', {}, U.eur(c.wage))),
          h('div', { class: 'fx-row' }, h('button', { class: 'fx-btn primary', disabled: taken || null, onclick: () => { const r = this.hire(c.id); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); } }, taken ? 'Bereich schon besetzt' : 'Einstellen'))));
      }
    } else {
      const T = this.techs()[0];
      if (!T) { b.appendChild(h('p', { class: 'fx-note' }, 'Du hast noch niemanden für die Technik eingestellt.')); return; }
      if (!this.bench2()) b.appendChild(h('p', { class: 'fx-note bad' }, '⚠ ' + T.name.split(' ')[0] + ' braucht die „Werkbank 2“: bei Teile-Express unter „Einrichtung“ bestellen, auspacken und hinter der Theke an die linke Wand stellen.'));
      b.appendChild(h('p', { class: 'fx-note' }, 'Der Techniker übernimmt Reparaturen, Viren-Entfernung und Reinigungen. Benötigte Ersatzteile nimmt er aus deinem Lager. Fertige Online-Aufträge verschickt er selbst, Laden-PCs stellt er ins Abholregal.'));
      const L = this.techJobs();
      if (!L.length) b.appendChild(h('p', { class: 'fx-note' }, 'Gerade keine passenden Aufträge (das Paket bzw. der PC muss schon da sein).'));
      for (const j of L) b.appendChild(h('div', { class: 'st-row' }, h('span', {}, h('b', {}, j.customer.name), ' – ' + j.title + ' · Betroffen: ' + Game.faultParts(j).join(', ')),
        h('button', { class: 'fx-btn sm primary', onclick: () => { const r = this.assign(j.id, T.id); if (r !== true) UI.toast(r, 'warn'); OS.renderWin(w); } }, 'Übergeben')));
    }
  },

  // ------------------------------------------------------------ Finale
  placeTrophy() {
    if (this.trophy || !Store.built) return;
    const t = this.furnModel({ model: 'trophy', id: 'trophy' });
    t.position.set(10.55, 1.01, -0.86); t.rotation.y = 0.4;
    Store.root.add(t); this.trophy = t;
  },
  finale() {
    const s = Game.s;
    s.story.flags.finale = true;
    this.placeTrophy();
    Game.mail('Stadtanzeiger', '🏆 Goldener Schraubenzieher geht an „Your Own PC Store“', '<p>Die Leserinnen und Leser haben abgestimmt: Der beste PC-Laden der Stadt ist <b>Your Own PC Store</b>!</p><p>„Angefangen hat alles in der Garage meines Onkels“, verrät der Inhaber. Heute gibt es dort Reparaturen, Wunsch-PCs, Modding und eine Lounge mit Arcade-Automat. Der Elektro-Koloss wollte sich zu dem Ergebnis nicht äußern.</p><p class="dim">Der Pokal steht ab sofort auf der Theke.</p>');
    Game.mail('Onkel Bernd', 'Ich komme vorbei!', '<p>Junge, ich hab’s in der Zeitung gelesen! Ich sitze schon im Flieger. Ich komme in den Laden – halt mir einen Kaffee warm!</p><p>Bernd</p>');
    Story.startChapter(7);
    if (Store.built) Store.spawn('visit', { cust: { id: 'bernd', name: 'Onkel Bernd', first: 'Bernd', color: '#e67e22', persona: 'normal', shirt2: '#f1c40f' } });
    Sfx.play('success');
    setTimeout(() => {
      UI.modal({ title: '🏆 Geschafft!', body: '<p><b>Herzlichen Glückwunsch!</b> Aus Onkel Bernds alter Garage ist der beste PC-Laden der Stadt geworden – mit Werkstatt, Laden, Team und Lounge.</p><p>Das Spiel geht im <b>freien Spiel</b> weiter: Neue Hardware-Generationen erscheinen, Kunden kommen, Aufträge laufen weiter. Onkel Bernd ist übrigens gerade auf dem Weg in deinen Laden …</p><p class="dim">Danke fürs Spielen von „Your Own PC Store“!</p>', buttons: [{ label: 'Weiterspielen', cls: 'primary' }] });
    }, 400);
    Game.autosave();
  },
};

Store.pg_visit = function (n, b) {
  b.appendChild(this.speech('Na, mein Junge? Schau dich an! Aus meiner alten Garage hast du den besten PC-Laden der Stadt gemacht. Ich bin so stolz – ich habe sogar meinen Cocktail stehen lassen!'));
  b.appendChild(h('p', { class: 'sc-note' }, 'Onkel Bernd ist extra aus Mallorca gekommen – im Hawaiihemd.'));
  b.appendChild(this.btns([{ label: 'Danke, Onkel Bernd!', cls: 'primary', fn: () => {
    this.close();
    this.sayToast(n, 'Hier, ein kleines Geschenk. Und jetzt zeig mir diese Lounge! … Ach, später. Erst Strand.');
    Game.addMoney(1000, 'Geschenk von Onkel Bernd'); Sfx.play('cash');
    this.leave(n);
  } }]));
};

OfficeApps.extra.push({ id: 'staff', name: 'Personal', glyph: '🧑‍💼', color: '#8e44ad', render: (b, p, w) => Staff.app(b, w), w: 820, h: 580, x: 180, y: 30, visible: () => Staff.appVisible() });

Bus.on('placed', (c, spot) => { if (c && c.type === 'furn') { Staff.addCol(c, spot); if (spot && spot.id === 'wbench2') Staff.syncNpcs(); Story.check(); } });
Bus.on('pickup', c => { if (c && c.type === 'furn') { const was = c.col; Staff.removeCol(c); if (was && c.data.def === 'furn_bench2') Staff.syncNpcs(); } });

// =====================================================================
//  Kapitel 6 „Expansion“ – Story
// =====================================================================
Story.ext[6] = {
  title: 'Expansion',
  start(migrated) {
    const s = Game.s;
    if (!s.staff) s.staff = Staff.defState();
    Staff.refreshCands();
    Game.mail('Onkel Bernd', 'Du brauchst Hilfe!', '<p>Neffe, du kannst nicht gleichzeitig an der Theke stehen und Netzteile tauschen. Zeit für ein <b>Team</b>!</p><ul><li>In der neuen App <b>„Personal“</b> findest du Bewerbungen: jemand für den <b>Verkauf</b> (bedient Kunden, wenn du in der Werkstatt bist) und jemand für die <b>Technik</b> (repariert PCs an einer zweiten Werkbank).</li><li>Bei Teile-Express gibt es jetzt <b>Einrichtung</b>: Pflanzen, Sofa, Arcade-Automat … Schöne Möbel bringen <b>Ambiente</b> – das lockt mehr Kunden an und macht sie spendabler.</li><li>Herr Özdemir sagt, der Raum hinter dem Laden ist frei. In der App „Laden“ kannst du <b>ausbauen</b>.</li></ul><p>Bernd</p>', { app: 'staff', label: 'Personal öffnen' });
    UI.toast('Neu am Büro-PC: die App „Personal“ – und Einrichtung bei Teile-Express!', 'good');
  },
  steps: [
    { t: 'Stell am Büro-PC in der App „Personal“ jemanden ein – für den Verkauf an der Theke oder für die Technik.', done: () => Staff.st().list.length >= 1 },
    { t: 'Mach den Laden gemütlicher: Bestell bei Teile-Express unter „Einrichtung“ ein Möbelstück, pack es aus und stell es im Laden auf einen Möbelplatz (E).', done: () => Staff.placedFurn().length >= 1 },
    { t: 'Erweitere den Laden: App „Laden“ → Reiter „Ausbau“ (12.000 €).', done: () => Store.st().stage >= 2 },
  ],
  goals() {
    const s = Game.s, st = Store.st();
    return [
      { t: 'Ambiente mindestens 30', p: Staff.ambience() + '/30', ok: Staff.ambience() >= 30 },
      { t: 'Kontostand mindestens 30.000 €', p: U.eur(Math.round(s.money)), ok: s.money >= 30000 },
      { t: 'Bewertung mindestens 4,5 ★', p: U.num(Game.rating(), 1), ok: Game.rating() >= 4.5 },
      { t: 'Verkaufe insgesamt 25 Artikel im Laden', p: Math.min(st.stats.sales, 25) + '/25', ok: st.stats.sales >= 25 },
    ];
  },
  complete() { Staff.finale(); },
};
for (const ev of ['staff:hired', 'staff:assigned', 'store:stage2']) Bus.on(ev, () => Story.check());
