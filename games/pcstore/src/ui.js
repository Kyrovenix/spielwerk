'use strict';
// =====================================================================
//  Benutzeroberfläche: HUD, Hinweise, Dialoge, Menüs, Werkbank-Panels
// =====================================================================
const UI = {
  root: null, modals: [], settings: { sens: 1, vol: 0.7, music: 0.35, shadows: true, quality: 1 },

  init() {
    this.root = document.getElementById('ui');
    try { const s = JSON.parse(localStorage.getItem('yopcs_settings') || 'null'); if (s) Object.assign(this.settings, s); } catch (e) {}
    this.applySettings();
    const hud = h('div', { class: 'hud', id: 'hud' },
      h('div', { class: 'hud-card' },
        h('div', { class: 'hud-time' }, h('span', { id: 'hudDay' }), h('b', { id: 'hudClock' })),
        h('div', { class: 'hud-money' }, h('b', { id: 'hudMoney' }), h('span', { class: 'hud-delta', id: 'hudDelta' })),
        h('div', { class: 'hud-rating', id: 'hudRating' })),
      h('div', { class: 'obj', id: 'obj' }, h('div', { class: 'obj-h', id: 'objH' }), h('div', { class: 'obj-l', id: 'objL' })));
    this.root.appendChild(hud);
    this.root.appendChild(h('div', { class: 'toasts', id: 'toasts' }));
    this.root.appendChild(h('div', { class: 'cross', id: 'cross' }, h('i')));
    this.root.appendChild(h('div', { class: 'prompt', id: 'prompt' }));
    this.root.appendChild(h('div', { class: 'carry', id: 'carryInfo' }));
    this.root.appendChild(h('div', { class: 'fade', id: 'fade' }));
    this.root.appendChild(h('div', { class: 'held', id: 'held' }));
    this.root.appendChild(h('div', { class: 'clickplay', id: 'clickPlay' }, '🖱 Klick ins Bild, um weiterzuspielen'));
    window.addEventListener('keydown', e => this.onKey(e));
  },
  applySettings() {
    const s = this.settings;
    if (typeof Player !== 'undefined') Player.sens = 0.0022 * s.sens;
    Sfx.setVolume(s.vol); Sfx.setMusic(s.music);
    if (Main.renderer) { Main.renderer.shadowMap.enabled = s.shadows; Main.setQuality(s.quality); }
    try { localStorage.setItem('yopcs_settings', JSON.stringify(s)); } catch (e) {}
  },
  onKey(e) {
    if (e.code === 'Escape') {
      const top = this.modals[this.modals.length - 1];
      if (top && top.esc !== false) { this.closeModal(top); e.preventDefault(); return; }
    }
    if (this.modalOpen()) return;
    if (Main.mode === 'screen') { if (OS.key(e)) e.preventDefault(); return; }
    if (Main.mode === 'fp' && e.code === 'Escape') { this.openPause(); }
    if (Main.mode === 'fp' && e.code === 'Tab') { e.preventDefault(); this.openStorage(); }
  },
  modalOpen() { return this.modals.length > 0; },

  // ------------------------------------------------------------ HUD
  updateHud(delta) {
    if (!Game.s) return;
    const s = Game.s;
    const el = id => document.getElementById(id);
    el('hudDay').textContent = U.WD[(s.time.day - 1) % 7] + ' · Tag ' + s.time.day;
    el('hudClock').textContent = U.clock(s.time.min);
    el('hudMoney').textContent = U.eur(Math.round(s.money));
    el('hudMoney').classList.toggle('neg', s.money < 0);
    const r = Game.rating();
    el('hudRating').innerHTML = s.reviews.length ? U.starsHtml(r) + ' <small>' + U.num(r, 1) + ' (' + s.reviews.length + ')</small>' : '<small>noch keine Bewertungen</small>';
    if (delta) {
      const d = el('hudDelta'); d.textContent = (delta > 0 ? '+' : '−') + U.eur(Math.abs(delta));
      d.className = 'hud-delta show ' + (delta > 0 ? 'pos' : 'negd');
      clearTimeout(this._dt); this._dt = setTimeout(() => d.classList.remove('show'), 2500);
    }
  },
  setObjectives(title, items, prog) {
    const H = document.getElementById('objH'), L = document.getElementById('objL'); if (!H) return;
    H.innerHTML = U.esc(title) + (prog ? ' <small>' + prog + '</small>' : '');
    L.innerHTML = '';
    for (const it of items) L.appendChild(h('div', { class: 'obj-i' + (it.ok ? ' ok' : '') + (it.cur ? ' cur' : '') }, h('span', { class: 'obj-b' }, it.ok ? '✔' : '›'), h('span', {}, it.t)));
  },
  setPrompt(p) {
    const el = document.getElementById('prompt'); if (!el) return;
    if (!p) { el.classList.remove('on'); el.innerHTML = ''; }
    else {
      const parts = [];
      if (p.e) parts.push('<kbd>E</kbd> ' + U.esc(p.e));
      if (p.f) parts.push('<kbd>F</kbd> ' + U.esc(p.f));
      if (p.q) parts.push('<kbd>Q</kbd> ' + U.esc(p.q));
      const html = parts.join('<span class="sep"></span>');
      if (el.innerHTML !== html) el.innerHTML = html;
      el.classList.add('on');
    }
    const c = document.getElementById('carryInfo');
    const car = Player.carrying;
    if (car) {
      const nm = car.type === 'pc' ? (Game.s.pcs[car.data.pcUid] || {}).name || 'PC' : car.type === 'ware' ? 'Ware: ' + (car.data.label || '') : car.type === 'furn' ? (CATALOG[car.data.def] || {}).name || 'Möbelstück' : car.data.kind === 'pc' ? 'Paket (' + (car.data.label || 'PC') + ')' : 'Paket von Teile-Express';
      c.innerHTML = '🖐 Du trägst: <b>' + U.esc(nm) + '</b> · <kbd>Q</kbd> abstellen';
      c.classList.add('on');
    } else c.classList.remove('on');
  },
  updateCrosshair() {
    const c = document.getElementById('cross'); if (!c) return;
    c.classList.toggle('on', Main.mode === 'fp' && !this.modalOpen());
    const cp = document.getElementById('clickPlay');
    if (cp) cp.classList.toggle('on', Main.mode === 'fp' && !this.modalOpen() && typeof Player !== 'undefined' && Player.active && !Player.locked && !Player.dragLook);
  },
  toast(msg, type) {
    const box = document.getElementById('toasts'); if (!box) return;
    const t = h('div', { class: 'toast ' + (type || 'info') }, msg);
    box.appendChild(t);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => t.classList.add('on'), 16);
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 400); }, 4200 + Math.min(4000, msg.length * 25));
  },
  fade(on, cb) {
    const f = document.getElementById('fade');
    f.classList.toggle('on', on);
    if (cb) setTimeout(cb, 650);
  },

  // ------------------------------------------------------------ Modale Fenster
  modal(opts) {
    const m = { esc: opts.esc, onClose: opts.onClose };
    const back = h('div', { class: 'modal-back' + (opts.cls ? ' ' + opts.cls : '') });
    const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : '') });
    if (opts.title) box.appendChild(h('div', { class: 'modal-h' }, h('b', {}, opts.title), opts.noX ? null : h('button', { class: 'modal-x', onclick: () => this.closeModal(m) }, '✕')));
    const body = h('div', { class: 'modal-b' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    box.appendChild(body);
    if (opts.buttons) {
      const f = h('div', { class: 'modal-f' });
      for (const b of opts.buttons) f.appendChild(h('button', { class: 'btn ' + (b.cls || ''), onclick: () => { if (b.keep) { b.fn && b.fn(); return; } this.closeModal(m); b.fn && b.fn(); } }, b.label));
      box.appendChild(f);
    }
    back.appendChild(box);
    back.addEventListener('mousedown', e => { if (e.target === back && opts.esc !== false) this.closeModal(m); });
    this.root.appendChild(back);
    m.el = back; m.body = body;
    this.modals.push(m);
    if (Main.mode === 'fp') { Player.unlock(); }
    this.updateCrosshair();
    setTimeout(() => back.classList.add('on'), 16);
    Sfx.play('ui');
    return m;
  },
  closeModal(m) {
    const i = this.modals.indexOf(m); if (i < 0) return;
    this.modals.splice(i, 1);
    m.el.remove();
    if (m.onClose) m.onClose();
    if (!this.modals.length && Main.mode === 'fp' && !this._noRelock) Player.lock();
    this.updateCrosshair();
  },
  closeAll() { for (const m of this.modals.slice()) this.closeModal(m); },
  dialog(title, html, buttons) { return this.modal({ title, body: html, buttons: buttons || [{ label: 'OK', cls: 'primary' }] }); },
  confirm(title, text, yes, fn) { return this.modal({ title, body: '<p>' + U.esc(text) + '</p>', buttons: [{ label: 'Abbrechen', cls: 'ghost' }, { label: yes, cls: 'primary', fn }] }); },

  // ------------------------------------------------------------ Titel & Pause
  openTitle() {
    const has = Game.hasSave();
    const box = h('div', { class: 'title-b' },
      h('div', { class: 'title-logo' }, h('span', {}, 'Your Own'), h('b', {}, 'PC Store')),
      h('p', { class: 'title-sub' }, 'Schrauben, reparieren, aufrüsten – von der Garage zum eigenen Laden.'),
      h('div', { class: 'title-btns' },
        has ? h('button', { class: 'btn primary big', onclick: () => this.startGame(true) }, 'Weiterspielen') : null,
        h('button', { class: 'btn ' + (has ? 'ghost' : 'primary') + ' big', onclick: () => {
          const go = () => this.pickMode(m => this.startGame(false, m));
          if (has) this.confirm('Neues Spiel?', 'Dein bisheriger Spielstand wird überschrieben.', 'Neu anfangen', go);
          else go();
        } }, 'Neues Spiel'),
        h('button', { class: 'btn ghost', onclick: () => this.openControls() }, 'Steuerung'),
        h('button', { class: 'btn ghost', onclick: () => this.openSettings() }, 'Einstellungen'),
        // Spielwerk: back to the site's game library (the page around this frame)
        h('button', { class: 'btn ghost', onclick: () => { try { Game.autosave?.(); } catch (e) { /* not started */ } try { window.parent.postMessage({ spielwerk: 'library' }, location.origin); } catch (e) { /* standalone */ } } }, 'Zur Spielebibliothek')),
      h('div', { class: 'title-foot' }, 'Version 2 · Garage, Werkstatt & eigener Laden'));
    this.title = this.modal({ body: box, esc: false, cls: 'title-back', noX: true });
  },
  // Schwierigkeit für ein neues Spiel wählen
  pickMode(cb) {
    let sel = 'easy';
    const list = h('div', { class: 'mode-list' });
    const draw = () => {
      list.innerHTML = '';
      for (const M of Object.values(MODES)) list.appendChild(h('button', { class: 'mode-opt' + (sel === M.id ? ' on' : ''), onclick: () => { sel = M.id; draw(); } },
        h('b', {}, M.name + (M.id === 'easy' ? ' (empfohlen)' : '')), h('span', {}, M.desc)));
    };
    draw();
    const body = h('div', {}, h('p', {}, 'Wie großzügig soll deine Kundschaft bezahlen? Das lässt sich später jederzeit in den Einstellungen ändern.'), list);
    this.modal({ title: 'Schwierigkeit', body, buttons: [{ label: 'Zurück', cls: 'ghost' }, { label: 'Los geht’s', cls: 'primary', fn: () => cb(sel) }] });
  },
  startGame(load, mode) {
    this._noRelock = true;
    if (this.title) this.closeModal(this.title);
    this._noRelock = false;
    Game.start(load, mode);
    Main.setMode('fp');
    Player.setActive(true);
    if (!load) {
      this.modal({ title: 'Willkommen in der Garage!', body: '<p>Onkel Bernd hat dir seine Werkstatt überlassen. Repariere PCs, bau Wunsch-Rechner und mach dir einen Namen.</p><p><kbd>WASD</kbd> laufen · <kbd>Maus</kbd> umsehen · <kbd>E</kbd> benutzen · <kbd>F</kbd> tragen · <kbd>Esc</kbd> Menü</p><p class="dim">Klick ins Bild, um die Maus zu fangen. Deine Aufgabe steht oben links.</p>', buttons: [{ label: 'Los geht’s', cls: 'primary', fn: () => Player.lock() }] });
    } else Player.lock();
    this.updateCrosshair();
  },
  openPause() {
    if (this.modalOpen() || Main.mode !== 'fp') return;
    const body = h('div', { class: 'pause' },
      h('button', { class: 'btn primary big', onclick: () => this.closeModal(m) }, 'Weiterspielen'),
      h('button', { class: 'btn', onclick: () => { Game.save(); } }, 'Speichern'),
      h('button', { class: 'btn', onclick: () => this.openControls() }, 'Steuerung'),
      h('button', { class: 'btn', onclick: () => this.openSettings() }, 'Einstellungen'),
      h('button', { class: 'btn ghost', onclick: () => this.openExport() }, 'Spielstand kopieren / einfügen'),
      h('div', { class: 'pause-stats' }, 'Tag ' + Game.s.time.day + ' · ' + Game.s.stats.done + ' Aufträge erledigt · ' + U.eur(Math.round(Game.s.stats.earned)) + ' verdient'));
    const m = this.modal({ title: 'Pause', body, cls: 'pause-back' });
  },
  openControls() {
    this.dialog('Steuerung', `<table class="keys">
      <tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>Laufen (<kbd>Shift</kbd> schneller)</td></tr>
      <tr><td><kbd>Maus</kbd></td><td>Umsehen (Klick ins Bild fängt die Maus)</td></tr>
      <tr><td><kbd>E</kbd> / Linksklick</td><td>Benutzen, auspacken, abstellen</td></tr>
      <tr><td><kbd>F</kbd></td><td>Paket oder PC tragen</td></tr>
      <tr><td><kbd>Q</kbd></td><td>Getragenes in der Nähe abstellen</td></tr>
      <tr><td><kbd>Tab</kbd></td><td>Lager ansehen</td></tr>
      <tr><td colspan="2"><b>An der Werkbank</b></td></tr>
      <tr><td>Rechtsklick ziehen · <kbd>A</kbd>/<kbd>D</kbd></td><td>PC drehen · <kbd>W</kbd>/<kbd>S</kbd> neigen</td></tr>
      <tr><td><kbd>Shift</kbd> + Rechtsklick ziehen</td><td>Ansicht verschieben</td></tr>
      <tr><td>Mausrad · Doppelklick</td><td>Zoom · auf Stelle zoomen</td></tr>
      <tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>Ausbauen · Einbauen · Kabel (alles Nötige wird markiert)</td></tr>
      <tr><td><kbd>4</kbd>–<kbd>0</kbd></td><td>Paste, Isopropanol, Druckluft, Netzteil-Tester, POST-Karte, Lack, Sticker</td></tr>
      <tr><td><kbd>R</kbd></td><td>CPU in der Hand drehen · Sticker drehen</td></tr>
      <tr><td><kbd>[</kbd> <kbd>]</kbd></td><td>Sticker kleiner / größer</td></tr>
      <tr><td colspan="2"><b>Im Laden</b></td></tr>
      <tr><td><kbd>E</kbd> auf Kunden</td><td>Sprechen · Ware oder PC übergeben</td></tr>
      <tr><td><kbd>E</kbd> am Regal hinter der Theke</td><td>Ware für Kunden holen</td></tr>
      <tr><td><kbd>P</kbd> · <kbd>M</kbd></td><td>Einschalten · Monitor</td></tr>
      <tr><td><kbd>Esc</kbd></td><td>Teil zurücklegen / Werkbank verlassen</td></tr></table>`);
  },
  openSettings() {
    const s = this.settings;
    const row = (label, input) => h('label', { class: 'set-row' }, h('span', {}, label), input);
    const rng = (k, min, max, step) => { const i = h('input', { type: 'range', min, max, step, value: s[k] }); i.addEventListener('input', () => { s[k] = +i.value; this.applySettings(); }); return i; };
    const sh = h('input', { type: 'checkbox' }); sh.checked = s.shadows; sh.addEventListener('change', () => { s.shadows = sh.checked; this.applySettings(); });
    const q = h('select', {}, h('option', { value: '0.75' }, 'Leistung'), h('option', { value: '1' }, 'Ausgewogen'), h('option', { value: '1.5' }, 'Schön'));
    q.value = String(s.quality); q.addEventListener('change', () => { s.quality = +q.value; this.applySettings(); });
    const body = h('div', { class: 'settings' },
      row('Mausempfindlichkeit', rng('sens', 0.3, 2.5, 0.05)), row('Lautstärke', rng('vol', 0, 1, 0.05)), row('Radio-Lautstärke', rng('music', 0, 1, 0.05)),
      row('Schatten', sh), row('Grafikqualität', q));
    // Schwierigkeit gehört zum Spielstand – nur während eines laufenden Spiels
    if (Game.s) {
      const ms = h('select', {}, ...Object.values(MODES).map(M => h('option', { value: M.id }, M.name)));
      ms.value = Game.mode().id;
      const note = h('p', { class: 'set-note' }, Game.mode().desc + ' Gilt sofort für alle offenen Aufträge.');
      ms.addEventListener('change', () => { Game.setMode(ms.value); note.textContent = Game.mode().desc + ' Gilt sofort für alle offenen Aufträge.'; this.updateHud(); });
      body.appendChild(row('Schwierigkeit', ms));
      body.appendChild(note);
    }
    this.modal({ title: 'Einstellungen', body, buttons: [{ label: 'Fertig', cls: 'primary' }] });
  },
  openExport() {
    const ta = h('textarea', { class: 'export', rows: 6, spellcheck: 'false' });
    ta.value = Game.serialize();
    const body = h('div', {}, h('p', {}, 'Kopiere diesen Text, um deinen Spielstand zu sichern. Zum Laden einen gesicherten Text einfügen und auf „Laden“ klicken.'), ta);
    this.modal({ title: 'Spielstand', body, buttons: [
      { label: 'Kopieren', cls: 'ghost', keep: true, fn: () => { ta.select(); try { navigator.clipboard.writeText(ta.value).then(() => this.toast('Kopiert.', 'good'), () => {}); } catch (e) {} } },
      { label: 'Laden', cls: 'primary', fn: () => { if (Game.load(ta.value.trim())) { Game.afterLoad(); Game.save(true); this.toast('Spielstand geladen.', 'good'); } else this.toast('Das ist kein gültiger Spielstand.', 'bad'); } },
    ] });
  },

  // ------------------------------------------------------------ Lager & Schrott
  partRow(p, extra) {
    const d = CATALOG[p.def];
    const own = Game.ownerName(p);
    const tags = [];
    if (own) tags.push(h('span', { class: 'tag cust' }, 'Kunde: ' + own));
    if (p.owner === 'player' && !p.used && p.known && !p.broken) tags.push(h('span', { class: 'tag new' }, 'neu'));
    if (p.known && (p.broken || p.smart === 'bad' || p.smart === 'dead')) tags.push(h('span', { class: 'tag bad' }, 'defekt'));
    if (p.dust > 0.5) tags.push(h('span', { class: 'tag' }, 'verstaubt'));
    if (d.cat === 'cpu' && p.paste !== 'none') tags.push(h('span', { class: 'tag' }, 'Pastenreste'));
    const img = h('img', { class: 'pr-img', alt: '' });
    const tu = Thumbs.get(d.id); if (tu) img.src = tu; else Thumbs.request(d.id, u => { if (u) img.src = u; });
    return h('div', { class: 'pr' }, img, h('div', { class: 'pr-m' }, h('b', {}, Game.partLabel(p)), h('div', { class: 'pr-t' }, h('span', { class: 'tag cat' }, CAT[d.cat].name), ...tags)), extra || null);
  },
  openStorage() {
    if (this.modalOpen()) return;
    const inv = Game.inventoryList();
    const body = h('div', { class: 'store' });
    const s = Game.s;
    body.appendChild(h('div', { class: 'store-sup' },
      h('span', {}, '🧴 Wärmeleitpaste: ' + s.supplies.paste), h('span', {}, '🧻 Isopropanol: ' + s.supplies.iso), h('span', {}, '💨 Druckluft: ' + s.supplies.air),
      h('span', {}, '🔌 Netzteil-Tester: ' + (s.tools.psutest ? 'ja' : '–')), h('span', {}, '📟 POST-Karte: ' + (s.tools.postcard ? 'ja' : '–')), h('span', {}, '🪛 Akkuschrauber: ' + (s.tools.drill ? 'ja' : '–'))));
    if (!inv.length) body.appendChild(h('p', { class: 'dim' }, 'Das Lager ist leer. Teile bestellst du am Büro-PC bei Teile-Express.'));
    const byCat = {};
    for (const p of inv) (byCat[CATALOG[p.def].cat] = byCat[CATALOG[p.def].cat] || []).push(p);
    for (const c of CAT_ORDER) {
      if (!byCat[c]) continue;
      body.appendChild(h('div', { class: 'store-h' }, CAT[c].plural + ' (' + byCat[c].length + ')'));
      for (const p of byCat[c]) body.appendChild(this.partRow(p));
    }
    this.modal({ title: 'Lager', body, wide: true, buttons: [{ label: 'Teile verkaufen / entsorgen', cls: 'ghost', fn: () => setTimeout(() => this.openScrap(), 0) }, { label: 'Schließen', cls: 'primary' }] });
  },
  openScrap() {
    if (this.modalOpen()) return;
    const body = h('div', { class: 'store' });
    const m = this.modal({ title: 'Elektroschrott & Kleinanzeigen', body, wide: true, buttons: [{ label: 'Schließen', cls: 'primary' }] });
    const render = () => {
      body.innerHTML = '';
      body.appendChild(h('p', { class: 'dim' }, 'Funktionierende eigene Teile verkaufst du online gebraucht (ca. 45 % vom Neupreis, alte Modelle weniger). Defekte Teile kannst du „für Bastler“ inserieren (ca. 12 %) oder für den Schrottwert entsorgen. Kundenteile gehen mit dem Auftrag zurück.'));
      const inv = Game.inventoryList().filter(p => p.owner === 'player');
      if (!inv.length) body.appendChild(h('p', {}, 'Keine eigenen Teile im Lager.'));
      for (const p of inv) {
        const bad = p.known && (p.broken || p.smart === 'bad' || p.smart === 'dead' || p.fanDead || p.dead || p.artifact);
        const unknownBad = !p.known && (p.broken || p.smart === 'bad' || p.fanDead || p.dead);
        const btn = bad || unknownBad
          ? h('span', { class: 'scrap-btns' },
            h('button', { class: 'btn sm', onclick: () => { Game.sellDefect(p); render(); } }, 'Als defekt verkaufen (+' + U.eur(Game.defectValue(p)) + ')'),
            h('button', { class: 'btn sm ghost', onclick: () => { Game.scrapPart(p); Sfx.play('thud'); render(); } }, 'Entsorgen (+' + U.eur(Game.scrapValue(p)) + ')'))
          : h('button', { class: 'btn sm ghost', onclick: () => { Game.sellUsed(p); render(); } }, 'Verkaufen (+' + U.eur(Game.usedValue(p)) + ')');
        body.appendChild(this.partRow(p, btn));
      }
    };
    render();
  },

  // ------------------------------------------------------------ Neuer PC, Versand
  newBuildDialog() {
    const cases = Game.inventoryList().filter(p => CATALOG[p.def].cat === 'case' && p.owner === 'player');
    if (!cases.length) { this.dialog('Neuen PC aufbauen', '<p>Du brauchst zuerst ein <b>Gehäuse</b>. Bestell eins am Büro-PC bei Teile-Express – zusammen mit Mainboard, CPU, RAM, Netzteil, SSD und Kühler.</p>'); return; }
    const jobs = Game.activeJobs().filter(j => j.type === 'build' && !j.pcUid);
    let selCase = cases[0].uid, selJob = jobs[0] ? jobs[0].id : '';
    const body = h('div', { class: 'nb' });
    const render = () => {
      body.innerHTML = '';
      body.appendChild(h('div', { class: 'store-h' }, 'Gehäuse'));
      for (const p of cases) body.appendChild(h('button', { class: 'opt' + (selCase === p.uid ? ' on' : ''), onclick: () => { selCase = p.uid; render(); } }, Cat.fullName(CATALOG[p.def])));
      body.appendChild(h('div', { class: 'store-h' }, 'Für wen?'));
      for (const j of jobs) body.appendChild(h('button', { class: 'opt' + (selJob === j.id ? ' on' : ''), onclick: () => { selJob = j.id; render(); } }, j.customer.name + ' – ' + j.title + ' (' + U.eur(j.pay.budget) + ')'));
      body.appendChild(h('button', { class: 'opt' + (selJob === '' ? ' on' : ''), onclick: () => { selJob = ''; render(); } }, 'Eigener PC (fürs Lager)'));
    };
    render();
    this.modal({ title: 'Neuen PC aufbauen', body, buttons: [{ label: 'Abbrechen', cls: 'ghost' }, { label: 'Gehäuse aufstellen', cls: 'primary', fn: () => Game.startBuild(selCase, selJob || null) }] });
  },
  shipDialog(job, pc, ev, onShip) {
    const body = h('div', { class: 'ship' });
    body.appendChild(h('div', { class: 'ship-h' }, h('b', {}, job.customer.name), h('span', {}, job.title)));
    const list = h('div', { class: 'ship-l' });
    for (const g of ev.good) list.appendChild(h('div', { class: 'ship-i good' }, g));
    for (const n of ev.notes) list.appendChild(h('div', { class: 'ship-i ' + (n.startsWith('✖') ? 'bad' : 'warn') }, n));
    if (!ev.good.length && !ev.notes.length) list.appendChild(h('div', { class: 'ship-i' }, 'Alles in Ordnung.'));
    body.appendChild(list);
    if (ev.leftovers.length) body.appendChild(h('p', { class: 'dim' }, 'Altteile des Kunden im Lager: ' + ev.leftovers.map(p => Cat.fullName(CATALOG[p.def])).join(', ') + ' – funktionierende gehen mit zurück, defekte entsorgst du.'));
    body.appendChild(h('div', { class: 'ship-sum' },
      h('div', {}, h('span', {}, 'Erwartete Bewertung'), h('b', { html: U.starsHtml(ev.stars) })),
      h('div', {}, h('span', {}, job.type === 'build' ? 'Festpreis (Teile ' + U.eur(ev.partsCost) + ')' : 'Bezahlung (inkl. Teile ' + U.eur(ev.partsCost) + ')'), h('b', {}, U.eur(ev.paid)))));
    if (!ev.boots) body.appendChild(h('p', { class: 'warnbox' }, 'Achtung: Der PC startet so nicht. Willst du ihn wirklich so verschicken?'));
    this.modal({ title: 'Versandkontrolle', body, buttons: [{ label: 'Weiter reparieren', cls: 'ghost' }, { label: 'Verpacken & versenden', cls: 'primary', fn: onShip }] });
  },

  // ------------------------------------------------------------ Werkbank-Oberfläche
  buildBench() {
    this.closeBench();
    const W = Workbench;
    const root = h('div', { class: 'wb', id: 'wb' });
    const top = h('div', { class: 'wb-top' },
      h('div', { class: 'wb-title', id: 'wbTitle' }),
      h('div', { class: 'wb-actions' },
        h('button', { class: 'btn sm', onclick: () => { W.turn += Math.PI / 2; } }, '↺ Drehen (Q)'),
        h('button', { class: 'btn sm', onclick: () => { W.turn = 0; W.pitch = 0.32; W.pan.set(0, 0, 0); W.dist = 0.95; } }, '⌂ Ansicht'),
        h('button', { class: 'btn sm', id: 'wbPower', onclick: () => W.pressPower() }, '⏻ Einschalten (P)'),
        h('button', { class: 'btn sm', onclick: () => W.openScreen() }, '🖥 Monitor (M)'),
        h('button', { class: 'btn sm ghost', onclick: () => W.exit() }, '✕ Verlassen (Esc)')));
    root.appendChild(top);
    root.appendChild(h('div', { class: 'wb-tools', id: 'wbTools' }));
    root.appendChild(h('div', { class: 'wb-pick', id: 'wbPick' }));
    const side = h('div', { class: 'wb-side' },
      h('div', { class: 'wb-tabs', id: 'wbTabs' }),
      h('div', { class: 'wb-panel', id: 'wbPanel' }));
    root.appendChild(side);
    root.appendChild(h('div', { class: 'wb-hint', id: 'wbHint' }));
    root.appendChild(h('div', { class: 'wb-post', id: 'wbPost' }));
    root.appendChild(h('div', { class: 'wb-live', id: 'wbLive' }));
    root.appendChild(h('div', { class: 'wb-pal', id: 'wbPal' }));
    this.root.appendChild(root);
    this.benchTools();
    this.benchRefresh();
    document.getElementById('cross').classList.remove('on');
    this.setPrompt(null);
  },
  closeBench() { const e = document.getElementById('wb'); if (e) e.remove(); this.showHeld(null); },
  benchTools() {
    const box = document.getElementById('wbTools'); if (!box) return;
    box.innerHTML = '';
    box.appendChild(h('div', { class: 'wb-th' }, 'Arbeiten'));
    for (const t of TOOLS) {
      if (t.id === 'paste') box.appendChild(h('div', { class: 'wb-th' }, 'Werkzeuge'));
      if (t.ch && !Modding.unlocked()) continue;
      const owned = !t.tool || Game.s.tools[t.tool];
      const cnt = t.supply ? Game.s.supplies[t.supply] : null;
      const on = Workbench.tool === t.id || (t.id === 'postcard' && Workbench.pc && Workbench.pc.postcard);
      box.appendChild(h('button', { class: 'wb-tool' + (t.mode ? ' mode' : '') + (on ? ' on' : '') + (owned ? '' : ' off'), title: t.name + ' – ' + t.desc, onclick: () => Workbench.selectTool(t.id) },
        h('span', { class: 'wb-ti' }, t.icon), h('span', { class: 'wb-tk' }, t.key),
        t.mode ? h('span', { class: 'wb-tn' }, h('b', {}, t.name), h('small', {}, t.desc)) : h('span', { class: 'wb-tn' }, t.name),
        cnt != null ? h('em', {}, String(cnt)) : null));
    }
  },
  benchPickOpen() { const e = document.getElementById('wbPick'); return !!(e && e.classList.contains('on')); },
  // Einbau-Menü: was kann ich einsetzen?
  benchPick(open) {
    const e = document.getElementById('wbPick'); if (!e) return;
    const W = Workbench;
    if (open === false || !W.active) { e.classList.remove('on'); e.innerHTML = ''; return; }
    if (open === undefined && !e.classList.contains('on')) return;
    e.classList.add('on'); e.innerHTML = '';
    const pc = W.pc, job = Game.pcJob(pc);
    e.appendChild(h('div', { class: 'pk-h' }, h('b', {}, '📦 Was möchtest du einbauen?'), h('button', { class: 'modal-x', onclick: () => this.benchPick(false) }, '✕')));
    if (pc.rt.on) e.appendChild(h('p', { class: 'pk-note bad' }, 'Schalte den PC zuerst aus (P).'));
    if (!pc.panelOn) e.appendChild(h('button', { class: 'pk-it special', onclick: () => W.attachPanel() }, h('span', { class: 'pk-ic' }, '🪟'), h('span', { class: 'pk-m' }, h('b', {}, 'Seitenteil wieder anbringen'), h('small', {}, 'danach die 2 Rändelschrauben festdrehen'))));
    const cats = new Set(SLOT_KEYS.map(k => SLOTS[k].cat));
    const inv = Game.inventoryList().filter(p => { const d = CATALOG[p.def]; return d && cats.has(d.cat); });
    const groups = [
      ['Aus diesem PC ausgebaut', inv.filter(p => p.lastPc === pc.uid)],
      ['Teile des Kunden', inv.filter(p => p.lastPc !== pc.uid && job && p.owner === 'job:' + job.id)],
      ['Aus deinem Lager', inv.filter(p => p.lastPc !== pc.uid && p.owner === 'player')],
    ];
    let any = false;
    for (const [title, list] of groups) {
      if (!list.length) continue;
      any = true;
      e.appendChild(h('div', { class: 'pk-g' }, title));
      const seen = {};
      const rows = [];
      for (const p of list) {
        const k = p.def + '|' + (p.used ? 1 : 0) + '|' + (p.known === false ? 0 : 1) + '|' + (p.known !== false && Store.defective(p) ? 1 : 0) + '|' + (p.lastPc === pc.uid ? p.uid : '');
        if (seen[k]) { seen[k].n++; continue; }
        seen[k] = { p, n: 1 }; rows.push(seen[k]);
      }
      rows.sort((a, b) => CAT_ORDER.indexOf(CATALOG[a.p.def].cat) - CAT_ORDER.indexOf(CATALOG[b.p.def].cat));
      for (const r of rows) {
        const p = r.p, d = CATALOG[p.def], cands = W.slotCands(p);
        const where = !cands.length ? 'kein freier Platz' : cands.length === 1 ? '→ ' + SLOTS[cands[0].slot].label : '→ ' + cands.length + ' mögliche Plätze';
        const img = h('img', { class: 'pk-img', alt: '' });
        const tu = Thumbs.get(d.id); if (tu) img.src = tu; else Thumbs.request(d.id, u => { if (u) img.src = u; });
        const tags = [];
        if (r.n > 1) tags.push(h('span', { class: 'tag cat' }, r.n + '×'));
        if (p.known !== false && Store.defective(p)) tags.push(h('span', { class: 'tag bad' }, 'defekt'));
        else if (p.known === false) tags.push(h('span', { class: 'tag bad' }, 'ungeprüft'));
        if (p.used) tags.push(h('span', { class: 'tag' }, 'gebraucht'));
        e.appendChild(h('button', { class: 'pk-it' + (cands.length ? '' : ' off'), onclick: () => W.pickPart(p.uid) }, img,
          h('span', { class: 'pk-m' }, h('b', {}, Cat.fullName(d)), h('small', {}, CAT[d.cat].name + ' ' + where), tags.length ? h('span', { class: 'pr-t' }, ...tags) : null)));
      }
    }
    if (!any && pc.panelOn) e.appendChild(h('p', { class: 'pk-note' }, 'Keine Teile zum Einbauen. Ausgebaute Teile landen hier, neue bestellst du bei Teile-Express.'));
    else if (!any) e.appendChild(h('p', { class: 'pk-note' }, 'Keine weiteren Teile im Teilefach.'));
  },
  benchCables() {
    const p = document.getElementById('wbPanel'); if (!p) return;
    const W = Workbench, pc = W.pc; p.innerHTML = '';
    p.appendChild(h('p', { class: 'dim' }, 'Alle Kabel dieses PCs. „Zeigen“ markiert beide Enden gelb und dreht die Ansicht dorthin.'));
    let n = 0;
    for (const k of CABLE_KEYS) {
      if (!PCSim.endpointsPresent(pc, k)) continue;
      if (k === 'gpuPwr' && !PCSim.gpuNeedsPower(pc)) continue;
      n++;
      const c = CABLES[k], on = PCSim.cable(pc, k), sel = W.selCable === k;
      p.appendChild(h('div', { class: 'cb-row' + (sel ? ' sel' : '') },
        h('span', { class: 'cb-dot ' + (on ? 'on' : 'off') }),
        h('div', { class: 'cb-m' }, h('b', {}, c.label), h('small', {}, W.endName(c.a) + ' ↔ ' + W.endName(c.b) + ' · ' + (on ? 'verbunden' : 'nicht verbunden'))),
        h('button', { class: 'btn sm ghost', onclick: () => W.cableShow(k) }, 'Zeigen'),
        h('button', { class: 'btn sm ' + (on ? '' : 'primary'), onclick: () => W.cableToggle(k) }, on ? 'Abziehen' : 'Anstecken')));
    }
    if (pc.slots.psu) {
      p.appendChild(h('div', { class: 'cb-row' }, h('span', { class: 'cb-dot ' + (pc.powerCord ? 'on' : 'off') }),
        h('div', { class: 'cb-m' }, h('b', {}, 'Netzkabel (Steckdose)'), h('small', {}, 'hinten am Netzteil · ' + (pc.powerCord ? 'eingesteckt' : 'nicht eingesteckt'))),
        h('button', { class: 'btn sm ' + (pc.powerCord ? '' : 'primary'), onclick: () => { W.toggleCord(); W.after(); } }, pc.powerCord ? 'Abziehen' : 'Einstecken')));
    }
    if (!n) p.appendChild(h('p', { class: 'dim' }, 'Noch keine Kabel möglich – erst Netzteil und Mainboard einbauen.'));
  },
  benchPalette() {
    const e = document.getElementById('wbPal'); if (!e) return;
    const W = Workbench, sel = Modding.sel;
    e.innerHTML = '';
    if (!W.active || (W.tool !== 'paint' && W.tool !== 'sticker')) { e.classList.remove('on'); return; }
    e.classList.add('on');
    if (W.tool === 'paint') {
      const sw = h('div', { class: 'pal-sw' });
      PAINT_COLORS.forEach((c, i) => sw.appendChild(h('button', { class: 'sw' + (sel.color === i ? ' on' : ''), title: c.n, style: { background: c.c }, onclick: () => { sel.color = i; this.benchPalette(); W.updateHover(true); } })));
      const fin = h('div', { class: 'pal-fin' });
      for (const k in FINISHES) fin.appendChild(h('button', { class: 'chip' + (sel.finish === k ? ' on' : ''), onclick: () => { sel.finish = k; this.benchPalette(); W.updateHover(true); } }, FINISHES[k].n));
      e.appendChild(h('div', { class: 'pal-h' }, h('b', {}, '🎨 ' + PAINT_COLORS[sel.color].n + ', ' + FINISHES[sel.finish].n), h('span', {}, 'Lack übrig: ' + (Game.s.supplies.paint || 0))));
      e.appendChild(sw); e.appendChild(fin);
    } else {
      const grid = h('div', { class: 'pal-st' });
      for (const k in STICKERS) {
        const img = h('img', { alt: STICKERS[k], title: STICKERS[k] }); img.src = Modding.stickerThumb(k);
        grid.appendChild(h('button', { class: 'st' + (sel.sticker === k ? ' on' : ''), onclick: () => { sel.sticker = k; this.benchPalette(); W.updateHover(true); } }, img));
      }
      e.appendChild(h('div', { class: 'pal-h' }, h('b', {}, '🏷 ' + STICKERS[sel.sticker] + ' · Größe ' + Math.round(sel.size * 100) + ' cm'), h('span', {}, '[ ] Größe · R drehen · übrig: ' + (Game.s.supplies.stickers || 0))));
      e.appendChild(grid);
    }
  },
  benchHint(text, cls) {
    const e = document.getElementById('wbHint'); if (!e) return;
    e.textContent = text || ''; e.className = 'wb-hint ' + (cls || '');
  },
  showHeld(text) {
    const e = document.getElementById('held'); if (!e) return;
    if (!text) { e.classList.remove('on'); return; }
    e.textContent = '✋ ' + text; e.classList.add('on');
  },
  moveHeld(x, y) { const e = document.getElementById('held'); if (e && e.classList.contains('on')) { e.style.left = (x + 18) + 'px'; e.style.top = (y + 14) + 'px'; } },
  benchRefresh() {
    const W = Workbench; if (!W.active) return;
    const pc = W.pc;
    const t = document.getElementById('wbTitle');
    if (t) t.innerHTML = '<b>' + U.esc(pc.name) + '</b> <span class="pill ' + (pc.rt.on ? 'on' : '') + '">' + (pc.rt.on ? 'läuft' : 'aus') + '</span>';
    const pb = document.getElementById('wbPower'); if (pb) pb.textContent = pc.rt.on ? '⏻ Ausschalten (P)' : '⏻ Einschalten (P)';
    const tabs = document.getElementById('wbTabs');
    if (tabs) {
      tabs.innerHTML = '';
      [['job', 'Auftrag'], ['inv', 'Teilefach'], ['cable', 'Kabel'], ['pc', 'PC-Status']].forEach(([k, l]) => tabs.appendChild(h('button', { class: 'wb-tab' + (W.tab === k ? ' on' : ''), onclick: () => { W.tab = k; this.benchRefresh(); } }, l)));
    }
    if (W.tab === 'inv') this.benchInv(); else if (W.tab === 'pc') this.benchPc(); else if (W.tab === 'cable') this.benchCables(); else this.benchJob();
    this.benchTools();
    this.benchPost();
  },
  benchJob() {
    const p = document.getElementById('wbPanel'); if (!p) return;
    const pc = Workbench.pc; const job = Game.pcJob(pc);
    p.innerHTML = '';
    if (!job) { p.appendChild(h('p', {}, 'Eigener PC ohne Auftrag.')); return; }
    p.appendChild(h('div', { class: 'jb-c' }, h('span', { class: 'ph-av', style: { background: job.customer.color } }, U.initials(job.customer.name)), h('div', {}, h('b', {}, job.customer.name), h('div', { class: 'dim' }, job.title))));
    p.appendChild(h('p', { class: 'jb-t' }, '„' + job.text + '“'));
    // Gleiche Prüfung wie beim Versand
    let ev = null; try { ev = Game.evaluate(job, pc); } catch (e) { ev = null; }
    if (ev) {
      const open = ev.notes.filter(n => n.startsWith('✖') || n.startsWith('⚠'));
      const where = job.source === 'store' ? 'ins Abholregal hinter der Theke stellen' : 'zum Packtisch tragen (F) und dort versenden (E)';
      if (!open.length && ev.boots) p.appendChild(h('div', { class: 'jb-done' }, h('b', {}, '✔ Alles erledigt!'), h('span', {}, 'PC ausschalten, Werkbank verlassen (Esc) und ' + where + '. Erst dann ist der Auftrag abgeschlossen. Erwartet: ' + ev.stars + ' ★ · ' + U.eur(ev.paid))));
      else p.appendChild(h('div', { class: 'jb-open' }, h('b', {}, 'Noch offen:'), ...open.slice(0, 5).map(n => h('span', {}, n)), !ev.boots ? h('span', {}, '✖ Der PC startet so nicht') : null));
    }
    const fl = (job.faults || []).filter(f => FAULTS[f] && FAULTS[f].part);
    if (fl.length) {
      p.appendChild(h('div', { class: 'store-h' }, 'Was ist kaputt?'));
      for (const f of fl) {
        const okNow = FAULTS[f].ok(pc, job);
        const todo = !okNow && FAULTS[f].todo ? FAULTS[f].todo(pc, job) : null;
        p.appendChild(h('div', { class: 'jb-h' + (okNow ? ' ok' : '') }, h('b', {}, (okNow ? '✔ ' : '🔧 ') + FAULTS[f].part), h('span', {}, FAULTS[f].hint), todo ? h('span', { class: 'jb-todo' }, '➜ ' + todo) : null));
      }
    }
    if (job.reqs && job.reqs.length) {
      const perf = PCSim.perf(pc);
      p.appendChild(h('div', { class: 'store-h' }, 'Anforderungen'));
      for (const r of job.reqs) {
        let live = '';
        if (r.k === 'fps') live = ' → aktuell ca. ' + perf.fps(r.game, r.res) + ' FPS' + (perf.gD && perf.driver !== 'current' ? ' (noch ohne Grafiktreiber)' : '');
        if (r.k === 'budget') { const spent = U.sum(PCSim.installed(pc).filter(e => e.part.owner === 'player'), e => e.def.kit ? Game.price(e.def) / e.def.kit : Game.price(e.def)); live = ' → bisher ' + U.eur(spent); }
        if (r.k === 'ramMin' || r.k === 'ram') live = ' → ' + perf.ram.gb + ' GB';
        if (r.k === 'mt') live = ' → aktuell ' + perf.mt;
        if (r.k === 'temp' || r.k === 'gtemp') { const th = PCSim.thermals(pc, 1); live = ' → aktuell ca. ' + (r.k === 'temp' ? th.cpuT : th.gpuT) + ' °C'; }
        if (r.k === 'safeV') { const co = PCSim.cpuOc(pc); live = co.on ? ' → eingestellt ' + co.v.toFixed(2).replace('.', ',') + ' V' : ' → Standard'; }
        if (r.k === 'stable') { const sk = Game.stableOk(pc); live = sk.ok ? ' → bestanden ✔' : ' → ' + sk.why; }
        const rr = ev && ev.reqRes.find(x => x.r === r);
        const ok = rr ? rr.ok : null;
        p.appendChild(h('div', { class: 'jb-r' + (ok === true ? ' ok' : ok === false ? ' no' : '') }, (ok === true ? '✔ ' : ok === false ? '✖ ' : '• ') + r.text + live));
      }
    }
    if (job.type === 'build') p.appendChild(h('p', { class: 'dim' }, 'Festpreis ' + U.eur(job.pay.budget) + ' – je günstiger deine Teile, desto mehr bleibt hängen.'));
    else p.appendChild(h('p', { class: 'dim' }, 'Arbeitslohn ' + U.eur(job.pay.labor) + '. Nötige Ersatzteile zahlt der Kunde (+' + Math.round((Game.mode().parts - 1) * 100) + ' %). Unnötig getauschte Teile nicht.'));
    const lo = Game.inventoryList().filter(x => x.owner === 'job:' + job.id);
    if (lo.length) p.appendChild(h('p', { class: 'dim' }, 'Ausgebaute Teile des Kunden im Teilefach: ' + lo.length));
    p.appendChild(h('div', { class: 'store-h' }, 'Werkstatt-Tipps'));
    p.appendChild(h('p', { class: 'dim' }, 'Erst Symptome prüfen: Einschalten, auf Lüfter, LEDs und Piepen achten. Das Handbuch am Büro-PC erklärt die Codes. Der Diagnose-Stick (F8 beim Start) testet RAM und Laufwerke.'));
  },
  benchInv() {
    const W = Workbench; if (!W.active || W.tab !== 'inv') return;
    const p = document.getElementById('wbPanel'); if (!p) return;
    p.innerHTML = '';
    const inv = Game.inventoryList();
    const cats = ['all'].concat(CAT_ORDER.filter(c => inv.some(x => CATALOG[x.def].cat === c)));
    const f = h('div', { class: 'inv-f' });
    for (const c of cats) f.appendChild(h('button', { class: 'chip' + (W.invFilter === c ? ' on' : ''), onclick: () => { W.invFilter = c; this.benchInv(); } }, c === 'all' ? 'Alle' : CAT[c].name));
    p.appendChild(f);
    const list = inv.filter(x => W.invFilter === 'all' || CATALOG[x.def].cat === W.invFilter);
    if (!list.length) p.appendChild(h('p', { class: 'dim' }, 'Keine Teile. Bestell welche am Büro-PC.'));
    for (const part of list) {
      const d = CATALOG[part.def];
      if (d.cat === 'case') continue;
      const row = this.partRow(part, h('button', { class: 'btn sm primary', onclick: () => W.pickPart(part.uid) }, 'Einbauen'));
      if (W.held && W.held.uid === part.uid) row.classList.add('held-row');
      p.appendChild(row);
    }
    p.appendChild(h('p', { class: 'dim' }, '„Einbauen“ setzt das Teil ein oder markiert die passenden Plätze grün. Rechtsklick legt es zurück.'));
  },
  benchPc() {
    const p = document.getElementById('wbPanel'); if (!p) return;
    const pc = Workbench.pc; p.innerHTML = '';
    for (const e of PCSim.installed(pc)) {
      if (e.slot === 'cmos') continue;
      p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, SLOTS[e.slot].label), h('b', {}, Cat.fullName(e.def))));
    }
    const draw = PCSim.powerDraw(pc, 1), cap = PCSim.psuCapacity(pc);
    { const g = PCSim.D(PCSim.get(pc, 'gpu')); const rec = Math.max(450, Math.ceil(draw * 1.3 / 50) * 50, g ? Cat.recPsu(g) : 0); p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, 'Empfohlenes Netzteil'), h('b', {}, 'ab ' + rec + ' W'))); }
    p.appendChild(h('div', { class: 'store-h' }, 'Strom'));
    p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, 'Bedarf unter Last'), h('b', { class: draw > cap ? 'bad' : '' }, draw + ' W / ' + (cap || '–') + ' W')));
    p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, 'Netzkabel / Schalter'), h('b', {}, (pc.powerCord ? 'eingesteckt' : 'nicht eingesteckt') + ' · ' + (pc.psuSwitch ? 'I' : '0'))));
    p.appendChild(h('div', { class: 'store-h' }, 'Kabel'));
    for (const k of CABLE_KEYS) {
      if (!PCSim.endpointsPresent(pc, k)) continue;
      if (k === 'gpuPwr' && !PCSim.gpuNeedsPower(pc)) continue;
      const on = PCSim.cable(pc, k);
      p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, CABLES[k].label), h('b', { class: on ? 'ok' : 'bad' }, on ? 'verbunden' : 'frei')));
    }
    if (pc.rt.on && pc.rt.th) {
      p.appendChild(h('div', { class: 'store-h' }, 'Live'));
      p.appendChild(h('div', { class: 'kv sm' }, h('span', {}, 'CPU / GPU'), h('b', {}, pc.rt.th.cpuT + ' °C / ' + pc.rt.th.gpuT + ' °C')));
    }
  },
  benchPost() {
    const e = document.getElementById('wbPost'); if (!e) return;
    const pc = Workbench.pc;
    if (!pc.postcard || !Game.s.tools.postcard) { e.classList.remove('on'); return; }
    e.classList.add('on');
    const code = pc.rt.on && pc.rt.post ? pc.rt.post.code : '  ';
    e.innerHTML = '<small>POST</small><b>' + U.esc(code) + '</b>';
    e.title = POST_CODES[code] || '';
  },
  benchTick() {
    this._bt = (this._bt || 0) + 1;
    if (this._bt % 30 !== 0) return;
    const pc = Workbench.pc;
    const live = document.getElementById('wbLive');
    if (live) {
      if (pc.rt.on && pc.rt.th) { live.classList.add('on'); live.innerHTML = '🌡 CPU <b>' + pc.rt.th.cpuT + ' °C</b> · GPU <b>' + pc.rt.th.gpuT + ' °C</b>'; }
      else live.classList.remove('on');
    }
    this.benchPost();
  },
};
