'use strict';
// =====================================================================
//  Kapitel 4 „Style“: Lackieren, Sticker, RGB-Beleuchtung
// =====================================================================
const PAINT_COLORS = [
  { n: 'Rot', c: '#d62f2f' }, { n: 'Orange', c: '#f07c1a' }, { n: 'Gelb', c: '#f2c418' }, { n: 'Grün', c: '#2fa84f' },
  { n: 'Türkis', c: '#18b5b0' }, { n: 'Blau', c: '#2563d8' }, { n: 'Lila', c: '#7b3fd1' }, { n: 'Pink', c: '#e04f9a' },
  { n: 'Weiß', c: '#eceff1' }, { n: 'Silber', c: '#a9b0b8' }, { n: 'Schwarz', c: '#17181b' }, { n: 'Gold', c: '#c9a227' },
];
const FINISHES = { matt: { n: 'matt', rough: 0.82, metal: 0.05 }, glanz: { n: 'glänzend', rough: 0.16, metal: 0.12 }, metallic: { n: 'metallic', rough: 0.3, metal: 0.85 } };
const PAINT_REGIONS = { front: 'Front', top: 'Deckel', side: 'rechte Seitenwand', frame: 'Seitenteil-Rahmen' };
const STICKERS = { flames: 'Flammen', bolt: 'Blitz', skull: 'Totenkopf', dragon: 'Drache', star: 'Stern', heart: 'Herz', retro: 'Retro-Sonne', cat: 'Katze', gg: 'GG', noob: 'NOOB', leet: '1337', yopcs: 'Your Own PC Store', paw: 'Pfote', pad: 'Gamepad', wave: 'Welle', rgb: 'RGB' };
const RGB_MODES = { rainbow: 'Regenbogen', static: 'Statisch', breath: 'Atmen', off: 'Aus' };

const Modding = {
  sel: { color: 0, finish: 'glanz', sticker: 'flames', size: 0.07, rot: 0 },
  matCache: {}, stickerMats: {}, ghost: null,

  colorName(hex) { const c = PAINT_COLORS.find(p => p.c.toLowerCase() === String(hex).toLowerCase()); return c ? c.n : null; },
  unlocked() { return !!(Game.s && (Game.s.story.ch >= 4 || Game.s.story.flags.modding)); },

  // ------------------------------------------------------------ Sticker-Grafiken (alles gezeichnet)
  stickerTex(d) {
    return Tex.get('sticker:' + d, 256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.lineJoin = 'round'; g.lineCap = 'round';
      const outline = (fn, fill, stroke, lw) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw || 10; g.strokeStyle = stroke; g.stroke(); } };
      const text = (t, size, fill, stroke, y) => { g.font = '900 ' + size + 'px Chakra Petch, Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineWidth = 14; g.strokeStyle = stroke; g.strokeText(t, 128, y || 132); } g.fillStyle = fill; g.fillText(t, 128, y || 132); };
      switch (d) {
        case 'flames': {
          const fl = (x, hh, wd, col) => outline(() => { g.moveTo(x - wd, 230); g.bezierCurveTo(x - wd * 1.2, 160, x - wd * 0.2, 150, x - wd * 0.4, 230 - hh); g.bezierCurveTo(x + wd * 0.3, 180 - hh * 0.4, x + wd * 1.3, 170, x + wd, 230); g.closePath(); }, col);
          fl(128, 190, 70, '#ff4d1a'); fl(80, 120, 45, '#ff8a1a'); fl(178, 140, 45, '#ff8a1a'); fl(128, 110, 38, '#ffd21a'); break;
        }
        case 'bolt': outline(() => { g.moveTo(150, 10); g.lineTo(60, 140); g.lineTo(120, 140); g.lineTo(90, 246); g.lineTo(200, 100); g.lineTo(138, 100); g.lineTo(180, 10); g.closePath(); }, '#ffd21a', '#2a2a2a', 10); break;
        case 'skull':
          outline(() => { g.arc(128, 110, 80, Math.PI, 0); g.lineTo(208, 150); g.quadraticCurveTo(200, 190, 170, 195); g.lineTo(170, 230); g.lineTo(86, 230); g.lineTo(86, 195); g.quadraticCurveTo(56, 190, 48, 150); g.closePath(); }, '#f2f2ee', '#222', 10);
          g.fillStyle = '#222'; g.beginPath(); g.arc(95, 125, 24, 0, 7); g.arc(161, 125, 24, 0, 7); g.fill();
          g.beginPath(); g.moveTo(128, 150); g.lineTo(116, 175); g.lineTo(140, 175); g.closePath(); g.fill();
          for (let i = 0; i < 4; i++) g.fillRect(98 + i * 17, 200, 8, 26); break;
        case 'dragon':
          outline(() => { g.moveTo(30, 170); g.quadraticCurveTo(70, 110, 130, 120); g.lineTo(150, 70); g.lineTo(170, 118); g.quadraticCurveTo(215, 115, 236, 80); g.quadraticCurveTo(230, 140, 190, 150); g.lineTo(220, 200); g.lineTo(170, 165); g.quadraticCurveTo(120, 200, 80, 180); g.lineTo(60, 220); g.lineTo(50, 178); g.closePath(); }, '#2fa84f', '#0d3b1c', 8);
          g.fillStyle = '#ffd21a'; g.beginPath(); g.arc(205, 112, 6, 0, 7); g.fill(); break;
        case 'star': outline(() => { for (let i = 0; i < 10; i++) { const r = i % 2 ? 48 : 112, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(128 + Math.cos(a) * r, 132 + Math.sin(a) * r); } g.closePath(); }, '#ffd21a', '#b8860b', 8); break;
        case 'heart': outline(() => { g.moveTo(128, 220); g.bezierCurveTo(20, 150, 30, 40, 128, 85); g.bezierCurveTo(226, 40, 236, 150, 128, 220); g.closePath(); }, '#e8344e', '#7a0f1e', 8); break;
        case 'retro': {
          const gr = g.createLinearGradient(0, 30, 0, 220); gr.addColorStop(0, '#ffd21a'); gr.addColorStop(1, '#e04f9a');
          g.save(); g.beginPath(); g.arc(128, 140, 100, 0, 7); g.clip(); g.fillStyle = gr; g.fillRect(0, 0, w, h);
          g.fillStyle = 'rgba(0,0,0,0)'; g.globalCompositeOperation = 'destination-out';
          for (let i = 0; i < 6; i++) g.fillRect(0, 150 + i * 16, w, 4 + i * 1.5); g.restore(); break;
        }
        case 'cat':
          outline(() => { g.moveTo(60, 230); g.quadraticCurveTo(40, 120, 80, 100); g.lineTo(70, 40); g.lineTo(110, 85); g.quadraticCurveTo(128, 80, 146, 85); g.lineTo(186, 40); g.lineTo(176, 100); g.quadraticCurveTo(216, 120, 196, 230); g.closePath(); }, '#26262b', '#111', 6);
          g.fillStyle = '#ffd21a'; g.beginPath(); g.ellipse(102, 140, 12, 16, 0, 0, 7); g.ellipse(154, 140, 12, 16, 0, 0, 7); g.fill(); break;
        case 'gg': outline(() => g.arc(128, 128, 110, 0, 7), '#2563d8', '#0b2a66', 10); text('GG', 120, '#ffffff', null, 136); break;
        case 'noob': outline(() => { g.rect(14, 70, 228, 120); }, '#f2c418', '#222', 10); text('NOOB', 84, '#222', null, 134); break;
        case 'leet': outline(() => { g.rect(10, 80, 236, 100); }, '#0d0f12', '#2fa84f', 8); text('1337', 92, '#2fa84f', null, 134); break;
        case 'yopcs': outline(() => g.arc(128, 128, 116, 0, 7), '#1b2430', '#f2a33a', 12); text('YOUR OWN', 30, '#cfd8e3', null, 92); text('PC', 92, '#f2a33a', null, 148); text('STORE', 34, '#cfd8e3', null, 196); break;
        case 'paw':
          g.fillStyle = '#e04f9a'; g.beginPath(); g.ellipse(128, 165, 62, 52, 0, 0, 7); g.fill();
          for (const [x, y] of [[62, 100], [102, 62], [154, 62], [194, 100]]) { g.beginPath(); g.ellipse(x, y, 24, 30, 0, 0, 7); g.fill(); } break;
        case 'pad':
          outline(() => { g.moveTo(40, 110); g.quadraticCurveTo(128, 70, 216, 110); g.quadraticCurveTo(250, 200, 200, 205); g.quadraticCurveTo(128, 160, 56, 205); g.quadraticCurveTo(6, 200, 40, 110); g.closePath(); }, '#2b2d31', '#111', 6);
          g.fillStyle = '#eee'; g.fillRect(64, 125, 40, 12); g.fillRect(78, 111, 12, 40);
          for (const [x, y, c] of [[170, 118, '#2fa84f'], [190, 136, '#d62f2f'], [150, 136, '#2563d8'], [170, 154, '#f2c418']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } break;
        case 'wave':
          g.strokeStyle = '#2563d8'; g.lineWidth = 18;
          for (let i = 0; i < 3; i++) { g.beginPath(); for (let x = 10; x <= 246; x += 6) g.lineTo(x, 90 + i * 45 + Math.sin(x / 26 + i) * 18); g.stroke(); } break;
        case 'rgb': {
          g.font = '900 120px Chakra Petch, Arial Black'; g.textAlign = 'center'; g.textBaseline = 'middle';
          const gr = g.createLinearGradient(20, 0, 236, 0); gr.addColorStop(0, '#ff3b3b'); gr.addColorStop(0.5, '#3bff6b'); gr.addColorStop(1, '#3b7bff');
          g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeText('RGB', 128, 134); g.fillStyle = gr; g.fillText('RGB', 128, 134); break;
        }
      }
    }, { clamp: true });
  },
  stickerMat(d) {
    return this.stickerMats[d] || (this.stickerMats[d] = new THREE.MeshStandardMaterial({ map: this.stickerTex(d), transparent: true, alphaTest: 0.08, roughness: 0.45, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: true }));
  },
  stickerThumb(d) { const t = this.stickerTex(d); return t.image.toDataURL ? t.image.toDataURL() : ''; },

  // ------------------------------------------------------------ Lack
  paintMat(hex, finish, textured) {
    const key = hex + '|' + finish + '|' + (textured ? 't' : '');
    if (this.matCache[key]) return this.matCache[key];
    const F = FINISHES[finish] || FINISHES.glanz;
    const o = { color: new THREE.Color(hex), roughness: F.rough, metalness: F.metal };
    if (textured) o.map = Tex.meshFront('#d9d9d9');
    const m = finish === 'glanz' ? new THREE.MeshPhysicalMaterial(Object.assign(o, { clearcoat: 1, clearcoatRoughness: 0.08 })) : new THREE.MeshStandardMaterial(o);
    return (this.matCache[key] = m);
  },
  applyPaint(view) {
    const cp = PCSim.P(view.pc.caseUid); if (!cp) return;
    view.group.traverse(o => {
      if (!o.isMesh || !o.userData.paint) return;
      if (o.material === MAT.hit) return;
      if (!o.userData.origMat) o.userData.origMat = o.material;
      const reg = cp.paint && cp.paint[o.userData.paint];
      o.material = reg ? this.paintMat(reg.c, reg.f, !!o.userData.paintTex) : o.userData.origMat;
    });
  },
  paintRegion(pc, region) {
    if (!(Game.s.supplies.paint > 0)) return { ok: false, msg: 'Kein Sprühlack mehr – bei Teile-Express unter Verbrauchsmaterial nachbestellen.' };
    if (pc.rt.on) return { ok: false, msg: 'Schalte den PC zum Lackieren aus.' };
    const cp = PCSim.P(pc.caseUid);
    const col = PAINT_COLORS[this.sel.color];
    cp.paint = cp.paint || {};
    const cur = cp.paint[region];
    if (cur && cur.c === col.c && cur.f === this.sel.finish) return { ok: false, msg: 'Das ist schon in dieser Farbe lackiert.' };
    cp.paint[region] = { c: col.c, n: col.n, f: this.sel.finish };
    Game.useSupply('paint');
    Bus.emit('mod:paint', pc, region);
    return { ok: true, msg: PAINT_REGIONS[region] + ' in ' + col.n + ' (' + FINISHES[this.sel.finish].n + ') lackiert.' };
  },

  // ------------------------------------------------------------ Sticker
  syncStickers(view) {
    for (const m of view.stickerObjs || []) if (m.parent) m.parent.remove(m);
    view.stickerObjs = [];
    const cp = PCSim.P(view.pc.caseUid); if (!cp || !cp.stickers) return;
    cp.stickers.forEach((st, i) => {
      const parent = st.on === 'panel' ? view.panel : view.caseObj;
      if (!parent) return;
      const m = new THREE.Mesh(Models.geo('stk', () => new THREE.PlaneGeometry(1, 1)), this.stickerMat(st.d));
      m.scale.setScalar(st.s);
      const n = new THREE.Vector3(st.nx, st.ny, st.nz).normalize();
      m.position.set(st.x, st.y, st.z).addScaledVector(n, 0.0009);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      m.rotateZ(st.r || 0);
      m.userData.hit = { t: 'sticker', i };
      m.castShadow = false; m.receiveShadow = true;
      parent.add(m);
      view.stickerObjs.push(m);
    });
  },
  // Trefferpunkt in Gehäuse- bzw. Seitenteil-Koordinaten umrechnen
  surfaceFrame(view, found) {
    const onPanel = (() => { let o = found.obj; while (o) { if (o === view.panel) return true; o = o.parent; } return false; })();
    const parent = onPanel ? view.panel : view.caseObj;
    parent.updateMatrixWorld(true);
    const p = parent.worldToLocal(found.point.clone());
    let n = new THREE.Vector3(0, 0, 1);
    if (found.face) {
      n = found.face.normal.clone().transformDirection(found.obj.matrixWorld);
      const inv = new THREE.Quaternion(); parent.getWorldQuaternion(inv); inv.invert();
      n.applyQuaternion(inv).normalize();
    }
    return { on: onPanel ? 'panel' : 'case', p, n };
  },
  showGhost(view, found) {
    this.hideGhost();
    if (!found) return;
    const f = this.surfaceFrame(view, found);
    const parent = f.on === 'panel' ? view.panel : view.caseObj;
    const m = new THREE.Mesh(Models.geo('stk', () => new THREE.PlaneGeometry(1, 1)), this.ghostMat || (this.ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false })));
    this.ghostMat.map = this.stickerTex(this.sel.sticker); this.ghostMat.needsUpdate = true;
    m.scale.setScalar(this.sel.size);
    m.position.copy(f.p).addScaledVector(f.n, 0.0015);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.n);
    m.rotateZ(this.sel.rot);
    parent.add(m); this.ghost = m;
  },
  hideGhost() { if (this.ghost) { this.ghost.parent && this.ghost.parent.remove(this.ghost); this.ghost = null; } },
  placeSticker(view, found) {
    if (!(Game.s.supplies.stickers > 0)) return { ok: false, msg: 'Keine Sticker mehr – Sticker-Bogen bei Teile-Express bestellen.' };
    const f = this.surfaceFrame(view, found);
    const cp = PCSim.P(view.pc.caseUid);
    cp.stickers = cp.stickers || [];
    if (cp.stickers.length >= 24) return { ok: false, msg: 'Mehr Sticker passen beim besten Willen nicht drauf.' };
    cp.stickers.push({ d: this.sel.sticker, on: f.on, x: f.p.x, y: f.p.y, z: f.p.z, nx: f.n.x, ny: f.n.y, nz: f.n.z, r: this.sel.rot, s: this.sel.size });
    Game.useSupply('stickers');
    Bus.emit('mod:sticker', view.pc, this.sel.sticker);
    return { ok: true, msg: 'Sticker „' + STICKERS[this.sel.sticker] + '“ aufgeklebt.' };
  },
  removeSticker(view, i) {
    const cp = PCSim.P(view.pc.caseUid); if (!cp || !cp.stickers || !cp.stickers[i]) return { ok: false };
    const d = cp.stickers[i].d; cp.stickers.splice(i, 1);
    return { ok: true, msg: 'Sticker „' + STICKERS[d] + '“ abgezogen.' };
  },

  // ------------------------------------------------------------ RGB
  rgbSettings(pc) {
    const bd = PCSim.bootDrive(pc);
    const os = bd && bd.part.os;
    if (pc.rt && pc.rt.phase === 'desktop' && os && os.rgb) return os.rgb;
    return { mode: 'rainbow', color: '#d62f2f' };
  },
  rgbDevices(pc) {
    const out = [];
    for (const k of ['fan_f0', 'fan_f1', 'fan_r']) { const p = PCSim.P(pc.slots[k]); if (p && CATALOG[p.def].rgb) out.push({ slot: k, ok: PCSim.cable(pc, k) && !p.dead, name: Cat.fullName(CATALOG[p.def]) }); }
    for (let i = 0; i < 4; i++) { const p = PCSim.P(PCSim.get(pc, 'ram' + i)); if (p && CATALOG[p.def].rgb) out.push({ slot: 'ram' + i, ok: true, name: Cat.fullName(CATALOG[p.def]) }); }
    const c = PCSim.P(PCSim.get(pc, 'cooler')); if (c && CATALOG[c.def].rgb) out.push({ slot: 'cooler', ok: PCSim.cable(pc, 'cpuFan'), name: Cat.fullName(CATALOG[c.def]) });
    const l = PCSim.P(pc.slots.led); if (l) out.push({ slot: 'led', ok: PCSim.cable(pc, 'argb'), name: Cat.fullName(CATALOG[l.def]) });
    return out;
  },
  rgbFanCount(pc) { return this.rgbDevices(pc).filter(d => d.slot.startsWith('fan') && d.ok).length; },
  collectRgb(view) {
    view.rgbMeshes = [];
    for (const slot in view.parts) {
      view.parts[slot].obj.traverse(o => {
        if (o.isMesh && o.userData.rgb) {
          if (!o.userData.rgbOwn) { o.material = o.material.clone(); o.userData.rgbOwn = true; }
          view.rgbMeshes.push({ m: o, slot, ph: view.rgbMeshes.length * 0.17 });
        }
      });
    }
  },
  updateRgb(view, dt) {
    if (!view.rgbMeshes || !view.rgbMeshes.length) return;
    const pc = view.pc, on = pc.rt && pc.rt.on;
    const set = on ? this.rgbSettings(pc) : null;
    const t = performance.now() / 1000;
    const powered = slot => {
      if (!on) return false;
      if (slot.startsWith('fan')) { const p = PCSim.P(pc.slots[slot]); return !!p && !p.dead && PCSim.cable(pc, slot); }
      if (slot === 'led') return PCSim.cable(pc, 'argb');
      if (slot === 'cooler') return PCSim.cable(pc, 'cpuFan');
      return true;
    };
    const col = new THREE.Color();
    for (const r of view.rgbMeshes) {
      const m = r.m.material;
      if (!powered(r.slot) || set.mode === 'off') { m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; continue; }
      if (set.mode === 'rainbow') col.setHSL((t * 0.12 + r.ph) % 1, 1, 0.5);
      else { col.set(set.color); if (set.mode === 'breath') col.multiplyScalar(0.25 + 0.75 * Math.pow(Math.sin(t * 1.6) * 0.5 + 0.5, 2)); }
      m.emissive.copy(col); m.emissiveIntensity = 2.2;
      if (m.color) m.color.copy(col).lerp(new THREE.Color(1, 1, 1), 0.6);
    }
  },
};

// =====================================================================
//  Kapitel 4 „Style“ – Story
// =====================================================================
Story.ext[4] = {
  title: 'Style',
  job() { const s = Game.s; return s.jobs.find(j => j.tut === 'mod') || s.offers.find(j => j.tut === 'mod') || null; },
  pc() { const j = this.job(); return j && j.status !== 'done' ? Game.s.pcs[j.pcUid] : null; },
  start(migrated) {
    const s = Game.s;
    s.supplies.paint = (s.supplies.paint || 0) + 12;
    s.supplies.stickers = (s.supplies.stickers || 0) + 20;
    Game.mail('Jonas Becker', 'Lackieren, Sticker & RGB?', '<p>Moin! Alle reden davon, wie sauber du an PCs schraubst – krass. Mein Gehäuse ist aber hässlich wie die Nacht. Kannst du es <b>lackieren</b>, einen <b>Sticker</b> draufmachen und <b>RGB</b> einbauen? Die Lüfter hab ich schon gekauft, die schicke ich mit.</p><p>Jonas</p>', { app: 'jobs', label: 'Auftrag ansehen' });
    Game.mail('Onkel Bernd', 'Mein altes Airbrush-Zeug', '<p>Modding ist das neue Ding, sagen die jungen Leute. Ich hab dir mein altes <b>Sprühlack-Set</b> (12 Farben) und einen <b>Sticker-Bogen</b> in die Werkstatt gestellt.</p><ul><li>An der Werkbank: <b>Taste 9</b> = Lackierpistole, <b>Taste 0</b> = Sticker.</li><li><b>RGB</b>: RGB-Lüfter oder LED-Streifen einbauen, anschließen und im Programm <b>„Lichtwerk“</b> auf dem Kunden-PC einstellen.</li><li>Nachschub gibt es bei Teile-Express unter Verbrauchsmaterial und „RGB & LED“.</li></ul><p>Bernd</p>');
    if (!s.offers.some(o => o.tut === 'mod') && !s.jobs.some(j => j.tut === 'mod')) s.offers.unshift(Game.jonasJob());
    UI.toast('Neu an der Werkbank: Lackierpistole (9) und Sticker (0)!', 'good');
  },
  steps: [
    { t: 'Jonas hat dir geschrieben: Nimm „Mein Gehäuse soll endlich gut aussehen“ in PCHelfer an.', done: () => { const j = Story.ext[4].job(); return !!j && j.status !== 'offer'; } },
    { t: 'Hol Jonas’ Paket, stell es auf die Werkbank und pack es aus – seine RGB-Lüfter liegen dabei.', done: () => { const j = Story.ext[4].job(); const b = World.spots.bench && World.spots.bench.holds; return !!(j && b && b.type === 'pc' && b.data.pcUid === j.pcUid) || Story.flag('jonasDone'); } },
    { t: 'Lackierpistole (Taste 9): Wähle Rot und glänzend und lackiere Front und Deckel.', done: () => { const pc = Story.ext[4].pc(); if (!pc) return true; const cp = PCSim.P(pc.caseUid); return !!(cp.paint && cp.paint.front && cp.paint.front.n === 'Rot' && cp.paint.top && cp.paint.top.n === 'Rot'); } },
    { t: 'Sticker (Taste 0): Kleb den Flammen-Sticker aufs Glas oder an die Seite. [ ] = Größe, R = drehen.', done: () => { const pc = Story.ext[4].pc(); if (!pc) return true; const cp = PCSim.P(pc.caseUid); return !!(cp.stickers && cp.stickers.some(x => x.d === 'flames')); } },
    { t: 'Tausche die drei Gehäuselüfter gegen Jonas’ RGB-Lüfter und schließ sie ans Mainboard an.', done: () => { const pc = Story.ext[4].pc(); return !pc || Modding.rgbFanCount(pc) >= 3; } },
    { t: 'Einschalten, Monitor (M): Stell im Programm „Lichtwerk“ die Beleuchtung statisch auf Rot.', done: () => { const pc = Story.ext[4].pc(); if (!pc) return true; const o = Game.osOf(pc); return !!(o && o.rgb && o.rgb.mode === 'static' && Modding.colorName(o.rgb.color) === 'Rot'); } },
    { t: 'Ausschalten, Seitenteil zu und den PC an Jonas versenden.', done: () => Story.flag('jonasDone') },
  ],
  goals() {
    const s = Game.s, n = s.stats.modDone || 0;
    return [
      { t: 'Erledige 3 weitere Modding-Aufträge', p: Math.min(n, 3) + '/3', ok: n >= 3 },
      { t: 'Kontostand mindestens 9.000 €', p: U.eur(Math.round(s.money)), ok: s.money >= 9000 },
      { t: 'Bewertung mindestens 4,3 ★', p: U.num(Game.rating(), 1), ok: Game.rating() >= 4.3 },
    ];
  },
  complete() { Story.startChapter(5); },
};
for (const ev of ['mod:paint', 'mod:sticker', 'mod:rgb']) Bus.on(ev, () => Story.check());
