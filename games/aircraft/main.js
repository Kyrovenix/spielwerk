// Aircraft Assembly: build aircraft from parts, fly them in an open world, earn credits with
// missions and research new technology. mount() builds the game into a container of the site,
// unmount() removes it with everything it started.
// Modules: parts/design (construction), physics (flight model), terrain/world (open world),
// editor (hangar), flight (a running flight), missions/career (progress), hud/input/audio.
import * as THREE from 'three';
import { PART, PARTS, TECH, TECH_BY, TIER_NAMES, HANGAR_LEVELS, partsOfTech, FUEL_PRICE } from './parts.js';
import { Design } from './design.js';
import { analyze } from './physics.js';
import { Terrain, AIRPORTS, AIRPORT, POIS, POI, runwayStart } from './terrain.js';
import { World, QUALITY, WEATHER } from './world.js';
import { Editor } from './editor.js';
import { Flight, startFor } from './flight.js';
import { Hud, makeMapImage, drawWorldMap } from './hud.js';
import { Input, ACTIONS, defaultBindings, keyName } from './input.js';
import { Sound } from './audio.js';
import { generateOffers, MissionRun, checkRequirements, TYPE_NAMES, CHALLENGES, CHALLENGE, describe } from './missions.js';
import { QUESTS, QUEST, GIVERS, questOffer, openQuests, questNeeds } from './quests.js';
import { Career, readSave, writeSave, saveMeta, deleteSave, exportFile, importFile, designCode, designFromCode, SETTINGS_KEY } from './career.js';
import { TEMPLATES, buildTemplate } from './templates.js';
import { css as CSS, esc, fmt, fmtCr, fmtKg, fmtSpeed, fmtDist, fmtDur, fmtClock, ICON } from './ui.js';
import { lb, profile } from '../../shared/net.js';
import { renderIcons } from './models.js';
import { useTheme } from '../../shared/ui/theme.js';

const DEF = { quality: null, vol: 0.7, engVol: 0.8, fov: 65, mouseSens: 1, invertMouse: false, invertPad: false, keyResponse: 3.2, mouseCenter: 0.6, bindings: null, lastMode: null, timeFlow: 1, showFps: false, touch: null };

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  const on = (el, t, f, o = {}) => el.addEventListener(t, f, { ...o, signal });
  let alive = true, raf = 0;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('aa');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffd23a', accentInk: '#201800' });
  root.innerHTML = `<canvas class="aa-gl" id="aa-gl" tabindex="0"></canvas><canvas class="aa-hud" id="aa-hud" hidden></canvas>
    <div id="aa-layer"></div><div class="aa-toasts" id="aa-toasts"></div>
    <div class="aa-loading" id="aa-loading"><div><b class="aa-logo" style="font-size:42px">Aircraft<span>Assembly</span></b><span class="dim" id="aa-load-t">Wird geladen …</span><div class="aa-bar"><i id="aa-load-b" style="width:5%"></i></div></div></div>`;
  const $ = (id) => root.querySelector('#' + id);
  const layer = $('aa-layer');

  // ---------- settings ----------
  const set = loadSettings();
  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  if (!set.quality || !QUALITY[set.quality]) set.quality = coarse ? 'low' : 'medium';
  if (!set.bindings) set.bindings = defaultBindings();
  for (const a of ACTIONS) if (!set.bindings[a.id]) set.bindings[a.id] = a.keys.slice();
  if (set.touch == null) set.touch = coarse;
  const saveSet = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(set)); } catch { /* blocked */ } };

  // ---------- renderer ----------
  const canvas = $('aa-gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sound = new Sound();
  sound.setVolume(set.vol); sound.setEngineVolume(set.engVol);
  const hud = new Hud($('aa-hud'));
  const isActive = () => alive && (!ctx.isActive || ctx.isActive());

  const G = { mode: 'loading', career: null, editor: null, flight: null, world: null, terrain: new Terrain(), mapImg: null, selOffer: null, unsaved: false, hubTab: 'hangar' };
  let modal = null;

  function toast(text, kind = '', ms = 3400) {
    if (!text) return;
    const box = $('aa-toasts');
    const el = document.createElement('div');
    el.className = 'aa-toast ' + kind;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  }

  // ---------- generic dialogs ----------
  function openModal(html, cls = 'aa-modal') {
    closeModal();
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    root.appendChild(el);
    modal = el;
    return el;
  }
  function closeModal() { if (modal) { modal.remove(); modal = null; } }
  function confirmBox(title, text, ok, fn, cancel = 'Abbrechen') {
    const el = openModal(`<div class="aa-dialog aa-panel"><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="row"><button class="aa-btn" data-x="no">${esc(cancel)}</button><button class="aa-btn pri" data-x="yes">${esc(ok)}</button></div></div>`);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (!b) return; closeModal(); if (b.dataset.x === 'yes') fn(); });
  }

  // ---------- world (built in the background) ----------
  let worldPromise = null;
  function ensureWorld(onProgress) {
    if (G.world) return Promise.resolve(G.world);
    if (!worldPromise) {
      worldPromise = G.terrain.build((p) => { G.terrainProgress = p; onProgress?.(p * 0.8); }).then(() => {
        G.mapImg = makeMapImage(G.terrain, 1024);
        G.world = new World(renderer, G.terrain, set.quality);
        return G.world;
      });
    }
    return worldPromise;
  }

  // ---------- career ----------
  function loadMode(mode, fresh) {
    let c = null, note = null;
    if (!fresh) { const r = readSave(mode); c = r.career; note = r.note; }
    if (!c) c = Career.create(mode);
    G.career = c;
    set.lastMode = mode; saveSet();
    if (note) setTimeout(() => toast(note, 'bad', 6000), 300);
    return c;
  }
  function saveGame(quiet) {
    if (!G.career) return;
    const r = writeSave(G.career);
    if (!r.ok) toast(r.error, 'bad', 6000);
    else if (!quiet) toast('Spielstand gespeichert.', 'good');
    if (G.career.mode === 'career') {
      const s = G.career.s;
      lb.submitAa?.({ earned: s.stats.earned, missions: s.missions, tier: G.career.tier, designs: G.career.designs.length }, profile.name);
    }
  }
  const prog = () => {
    const c = G.career, d = c.activeDesign;
    const a = d ? analyze(d, { fuel: d.fuel }) : null;
    return { missions: c.s.missions, tier: c.tier, cargoMax: a ? a.cargoCap : 0, seatsMax: a ? a.seats : 0, caps: { camera: a?.hasCamera, sensor: a?.feat?.sensor, floats: a?.floats } };
  };
  function offersAt(apId) {
    const c = G.career;
    if (!c.s.offers[apId]) c.s.offers[apId] = { seed: c.s.offerSeed++, list: null };
    const o = c.s.offers[apId];
    if (!o.list) o.list = generateOffers(apId, prog(), o.seed);
    return o.list;
  }
  function refreshOffers(apId) { const c = G.career; c.s.offers[apId] = { seed: c.s.offerSeed++, list: null }; return offersAt(apId); }

  // ---------- editor ----------
  function ensureEditor() {
    if (G.editor) return G.editor;
    G.editor = new Editor({
      renderer, root: layer, sound,
      host: {
        unlocked: (t) => !G.career || G.career.unlocked(t),
        get free() { return !G.career || G.career.free; },
        isActive,
        activate: () => { ctx.activate?.(); sound.resume(); },
        toast, confirm: confirmBox,
        templates: () => templatePicker(),
        save: () => commitDesign(true),
        fly: () => flyFromEditor(),
        menu: () => leaveEditor(),
        costInfo: (d) => costInfo(d),
        loadout: (d) => ({ fuel: d.fuel, ...(G.selOffer ? { cargo: G.selOffer.kg || 0, pax: G.selOffer.pax || 0 } : {}) }),
        changed: () => { G.unsaved = true; updateEdMoney(); },
        placed: () => tutCheck(),
        statsChanged: () => tutCheck(),
      },
    });
    G.editor.el.hidden = true;
    return G.editor;
  }
  function updateEdMoney() {
    const e = G.editor;
    if (!e) return;
    const c = G.career;
    e.el.querySelector('#aa-ed-money').innerHTML = !c || c.free ? 'Sandbox · alles frei' : `${ICON.coin} ${fmtCr(c.money)}`;
  }
  function costInfo(d) {
    const c = G.career;
    if (!c || c.free) return null;
    const cost = c.editCost(d);
    const locked = c.lockedParts(d);
    if (locked.length) return { ok: false, text: `Nicht erforscht: ${locked.join(', ')}` };
    if (cost > 0) return { ok: c.canPay(cost), text: `Neue Bauteile: ${fmtCr(cost)} · Kontostand ${fmtCr(c.money)}` };
    if (cost < 0) return { ok: true, text: `Ausgebaute Teile: +${fmtCr(-cost)} beim Speichern` };
    return { ok: true, text: `Wert des Flugzeugs: ${fmtCr(d.value())}` };
  }
  function commitDesign(showToast) {
    const e = G.editor, d = e.design;
    if (!d.parts.length) { toast('Das Flugzeug hat noch keine Bauteile.', 'bad'); return false; }
    const r = G.career.commit(d);
    if (!r.ok) { toast(r.text, 'bad', 5000); sound.play('error'); return false; }
    G.unsaved = false;
    if (showToast) { toast(r.text, 'good'); sound.play(r.cost > 0 ? 'coin' : 'click'); }
    saveGame(true);
    updateEdMoney();
    e.updateStats();
    return true;
  }
  function openEditor(design) {
    const e = ensureEditor();
    G.mode = 'editor';
    showLayer('editor');
    e.active = true;
    e.el.hidden = false;
    e.ensureIcons();
    if (design) e.load(design);
    updateEdMoney();
    e.renderItems();
    G.unsaved = false;
    tutShow();
  }
  function leaveEditor() {
    const go = () => { G.editor.active = false; G.editor.el.hidden = true; G.unsaved = false; openHub('hangar'); };
    if (G.unsaved && G.editor.design.parts.length) confirmBox('Änderungen speichern?', G.career.free ? 'Der Entwurf wurde verändert.' : `Der Entwurf wurde verändert. ${costInfo(G.editor.design)?.text || ''}`, 'Speichern', () => { if (commitDesign(true)) go(); }, 'Verwerfen');
    else go();
    // "Verwerfen" (cancel) also leaves
    if (modal) modal.addEventListener('click', (e) => { const b = e.target.closest('[data-x="no"]'); if (b) go(); });
  }
  function flyFromEditor() {
    if (!G.editor.design.parts.length) { toast('Baue zuerst ein Flugzeug.', 'bad'); return; }
    if (!commitDesign(false)) return;
    G.editor.active = false; G.editor.el.hidden = true;
    startFlight({ design: G.career.design(G.editor.design.id), offer: G.selOffer });
  }
  function templatePicker() {
    const c = G.career;
    const el = openModal(`<div class="aa-box aa-panel" style="width:min(760px,100%)"><h3>Vorlagen</h3><p class="dim" style="margin:0">Fertige Entwürfe zum Weiterbauen. In der Karriere zahlst du die Bauteile beim Speichern.</p>
      <div class="aa-grid">${TEMPLATES.map((t) => {
        const d = buildTemplate(t.id), a = analyze(d, { fuel: 1 });
        const locked = c && !c.free ? c.lockedParts(d) : [];
        return `<div class="aa-card"><h4>${esc(t.name)} <span class="aa-tag ${['', 'good', 'sky', 'acc', 'bad', 'bad'][t.tier]}">${esc(TIER_NAMES[t.tier])}</span></h4><p>${esc(t.desc)}</p>
          <div class="row"><span class="aa-tag">${fmtKg(a.mass)}</span><span class="aa-tag">${fmtSpeed(a.vmax)}</span><span class="aa-tag">${fmtCr(d.value())}</span></div>
          ${locked.length ? `<p class="bad">Gesperrt: ${esc(locked.slice(0, 3).join(', '))}${locked.length > 3 ? ' …' : ''}</p>` : `<button class="aa-btn pri" data-tpl="${t.id}">Laden</button>`}</div>`;
      }).join('')}</div><div class="row" style="display:flex;justify-content:flex-end"><button class="aa-btn" data-x="close">Schliessen</button></div></div>`, 'aa-over');
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tpl) {
        const d = buildTemplate(b.dataset.tpl);
        const cur = G.editor.design;
        // keep the id of the design being edited, so it replaces it on save
        if (cur.parts.length && G.career.design(cur.id)) { d.id = cur.id; d.paid = cur.paid; d.name = cur.name; }
        closeModal();
        G.editor.load(d);
        G.unsaved = true;
        tutCheck();
      } else closeModal();
    });
  }

  // ---------- layer switching ----------
  function showLayer(which) {
    for (const el of layer.querySelectorAll(':scope > [data-layer]')) el.hidden = el.dataset.layer !== which;
    $('aa-hud').hidden = which !== 'flight';
    if (G.editor) G.editor.el.hidden = which !== 'editor';
  }
  function screen(name, html) {
    let el = layer.querySelector(`:scope > [data-layer="${name}"]`);
    if (!el) { el = document.createElement('div'); el.dataset.layer = name; layer.appendChild(el); }
    el.innerHTML = html;
    return el;
  }

  // ---------- title ----------
  function titleScreen() {
    G.mode = 'title';
    if (G.editor) { G.editor.active = false; }
    const cm = saveMeta('career'), sm = saveMeta('sandbox');
    const el = screen('title', `<div class="aa-title"><div class="aa-tcard">
      <h1 class="aa-logo">Aircraft<span>Assembly</span></h1>
      <p>Baue Flugzeuge aus einzelnen Teilen, teste sie in einer offenen Inselwelt und verdiene mit Aufträgen das Geld für neue Technik.</p>
      <div class="aa-menu">
        <button class="aa-btn pri wide" data-go="career">${cm && !cm.broken ? 'Karriere fortsetzen' : 'Karriere starten'}<small>${cm && !cm.broken ? `${fmtCr(cm.money)} · ${cm.missions} Aufträge` : 'mit Einführung'}</small></button>
        <button class="aa-btn" data-go="sandbox">Sandbox<small>alles frei</small></button>
        <button class="aa-btn" data-go="editor">Flugzeugeditor<small>${set.lastMode === 'career' ? 'Karriere' : 'Sandbox'}</small></button>
        <button class="aa-btn" data-go="fleet">Gespeicherte Flugzeuge<small>${(cm?.designs || 0) + (sm?.designs || 0)}</small></button>
        <button class="aa-btn" data-go="challenges">Herausforderungen<small>${CHALLENGES.length}</small></button>
        <button class="aa-btn" data-go="settings">Einstellungen</button>
        <button class="aa-btn" data-go="controls">Steuerung</button>
        <button class="aa-btn" data-go="lib">Zur Spielebibliothek</button>
      </div>
      ${cm && !cm.broken ? '<button class="aa-btn" data-go="newcareer" style="justify-self:start">Neue Karriere beginnen</button>' : ''}
      <span class="aa-tnote">Karriere und Sandbox speichern getrennt und automatisch im Browser.</span>
    </div></div>`);
    showLayer('title');
    el.onclick = (e) => {
      const b = e.target.closest('[data-go]'); if (!b) return;
      if (b.dataset.go === 'lib') { location.hash = ''; return; }
      sound.resume(); sound.play('click'); ctx.onStart?.();
      const g = b.dataset.go;
      if (g === 'career') { loadMode('career'); openHub(); }
      else if (g === 'newcareer') confirmBox('Neue Karriere?', 'Der bisherige Karriere-Spielstand wird überschrieben. Exportiere ihn vorher, wenn du ihn behalten willst.', 'Neu beginnen', () => { deleteSave('career'); loadMode('career', true); saveGame(true); openHub(); });
      else if (g === 'sandbox') { loadMode('sandbox'); openHub(); }
      else if (g === 'editor') { loadMode(set.lastMode === 'career' ? 'career' : 'sandbox'); openEditorFor(G.career.activeDesign); }
      else if (g === 'fleet') { loadMode(set.lastMode === 'career' ? 'career' : 'sandbox'); openHub('fleet'); }
      else if (g === 'challenges') { loadMode(set.lastMode === 'career' ? 'career' : 'sandbox'); openHub('challenges'); }
      else if (g === 'settings') settingsDialog();
      else if (g === 'controls') controlsDialog();
    };
    // the hangar turns slowly behind the menu
    const e = ensureEditor();
    e.el.hidden = true;
    const d = (G.career && G.career.activeDesign) || buildTemplate('lerche');
    e.load(d.clone ? d.clone() : d);
    e.cam.want.yaw = 0.9;
  }

  function openEditorFor(d) {
    const c = G.career;
    const ap = AIRPORT[c.s.location];
    if (!c.free && !ap.hangar) { toast(`In ${ap.name} gibt es keinen Hangar. Fliege nach Hafenstadt, Lindental oder Südhafen oder lass das Flugzeug überführen.`, 'bad', 6000); openHub('missions'); return; }
    openEditor(d ? d.clone() : newDesign());
  }
  function newDesign() { const d = new Design(); d.name = `Entwurf ${(G.career?.designs.length || 0) + 1}`; return d; }

  // ---------- hub ----------
  const TABS = [['hangar', 'Hangar', ICON.hangar], ['quests', 'Quests', ICON.star], ['missions', 'Aufträge', ICON.flag], ['research', 'Forschung', ICON.research], ['fleet', 'Flotte', ICON.plane], ['challenges', 'Herausforderungen', ICON.trophy], ['stats', 'Statistik', ICON.info]];
  function openHub(tab) {
    G.mode = 'hub';
    if (tab) G.hubTab = tab;
    if (G.editor) { G.editor.active = false; }
    if (!G.career) loadMode('career');
    renderHub();
    showLayer('hub');
    tutShow();
  }
  function renderHub() {
    const c = G.career, ap = AIRPORT[c.s.location];
    const researchReady = !c.free && TECH.some((t) => { const s = c.techState(t.id); return !s.done && s.ready && s.afford; });
    const el = screen('hub', `<div class="aa-hub">
      <div class="aa-hub-top">
        <h2>${c.free ? 'Sandbox' : 'Karriere'}</h2>
        <span class="loc">${esc(ap.name)}</span>
        ${c.free ? '' : `<span class="aa-money">${ICON.coin}${fmt(Math.round(c.money))}</span>`}
        <div class="aa-tabs">${TABS.filter(([k]) => !(c.free && k === 'research')).map(([k, n, ic]) => `<button class="${G.hubTab === k ? 'on' : ''}" data-tab="${k}">${ic}${n}${k === 'research' && researchReady ? '<i class="dot"></i>' : ''}</button>`).join('')}</div>
        <button class="aa-btn" data-act="menu">${ICON.menu}<span>Menü</span></button>
      </div>
      <div class="aa-hub-body" id="aa-hub-body"></div></div>`);
    el.onclick = hubClick;
    const body = el.querySelector('#aa-hub-body');
    body.innerHTML = { hangar: hubHangar, quests: hubQuests, missions: hubMissions, research: hubResearch, fleet: hubFleet, challenges: hubChallenges, stats: hubStats }[G.hubTab]();
    // inputs inside the hub
    for (const inp of body.querySelectorAll('select[data-set]')) inp.onchange = () => { G.career.s[inp.dataset.set] = inp.dataset.num ? +inp.value : inp.value; if (inp.dataset.set === 'location') { G.selOffer = null; } renderHub(); };
  }

  function designCard(d, sel) {
    const c = G.career, a = analyze(d, { fuel: d.fuel });
    const dmg = c.repairCost(d);
    return `<div class="aa-card${sel ? ' sel' : ''}">
      <h4>${esc(d.name)} ${sel ? '<span class="aa-tag acc">aktiv</span>' : ''}</h4>
      <div class="row"><span class="aa-tag ${['good', 'warn', 'bad'][a.level]}" style="color:${['#3fd18b', '#ffb547', '#ff6a5a'][a.level]}">${esc(a.verdict)}</span></div>
      <dl class="aa-kv"><dt>Masse</dt><dd>${fmtKg(a.mass)}</dd><dt>Höchsttempo</dt><dd>${a.vmax ? fmtSpeed(a.vmax) : '–'}</dd><dt>Reichweite</dt><dd>${a.range && Number.isFinite(a.range) ? fmtDist(a.range) : '–'}</dd><dt>Zuladung</dt><dd>${fmtKg(a.cargoCap || 0)}${a.seats ? ` · ${a.seats} Sitze` : ''}</dd><dt>Teile · Wert</dt><dd>${d.parts.length} · ${fmtCr(d.value())}</dd>${dmg ? `<dt>Schaden</dt><dd class="bad">Reparatur ${fmtCr(dmg)}</dd>` : ''}</dl>
      <div class="row">
        <button class="aa-btn" data-act="edit" data-id="${d.id}">${ICON.wrench}<span>Bearbeiten</span></button>
        ${sel ? '' : `<button class="aa-btn" data-act="select" data-id="${d.id}">Auswählen</button>`}
        ${dmg ? `<button class="aa-btn" data-act="repair" data-id="${d.id}">Reparieren</button>` : ''}
        <button class="aa-ib" data-act="rename" data-id="${d.id}" title="Umbenennen">✎</button>
        <button class="aa-ib" data-act="dupd" data-id="${d.id}" title="Kopie anlegen">${ICON.copy}</button>
        <button class="aa-ib" data-act="code" data-id="${d.id}" title="Bauplan-Code">${ICON.export}</button>
        <button class="aa-ib" data-act="sell" data-id="${d.id}" title="${c.free ? 'Löschen' : 'Verkaufen'}">${ICON.trash}</button>
      </div></div>`;
  }

  function hubHangar() {
    const c = G.career, ap = AIRPORT[c.s.location], d = c.activeDesign;
    const canEdit = c.free || ap.hangar;
    const lvl = HANGAR_LEVELS[c.s.hangar], next = HANGAR_LEVELS[c.s.hangar + 1];
    const wOpts = Object.entries(WEATHER).map(([k, w]) => `<option value="${k}"${c.s.weather === k ? ' selected' : ''}>${esc(w.name)}</option>`).join('');
    const tOpts = [[6.5, 'Morgen'], [10, 'Vormittag'], [13, 'Mittag'], [17.5, 'Abend'], [20.3, 'Dämmerung'], [23, 'Nacht']].map(([h, n]) => `<option value="${h}"${Math.abs(c.s.time - h) < 0.4 ? ' selected' : ''}>${n}</option>`).join('');
    return `
      <div class="aa-sec"><h3>Startbereit</h3><span class="dim">${esc(ap.name)} · ${esc(ap.label)}</span></div>
      <div class="aa-grid">
        <div class="aa-card">
          <h4>Fliegen</h4>
          ${d ? `<p>Mit «${esc(d.name)}»${G.selOffer ? ` und dem Auftrag «${esc(G.selOffer.title)}»` : ' im freien Flug'}.</p>` : '<p>Noch kein Flugzeug gebaut. Öffne den Editor.</p>'}
          ${c.free ? `<label class="aa-set" style="grid-template-columns:auto 1fr"><span>Startort</span><select data-set="location">${AIRPORTS.map((a) => `<option value="${a.id}"${a.id === c.s.location ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
          <label class="aa-set" style="grid-template-columns:auto 1fr"><span>Wetter</span><select data-set="weather">${wOpts}</select><span>Tageszeit</span><select data-set="time" data-num="1">${tOpts}</select></label>
          <div class="row"><button class="aa-btn pri big" data-act="fly" ${d ? '' : 'disabled'}>${ICON.plane}<span>Fliegen</span></button>${G.selOffer ? '<button class="aa-btn" data-act="unsel">Ohne Auftrag</button>' : ''}</div>
        </div>
        <div class="aa-card">
          <h4>Flugzeugeditor</h4>
          <p>${canEdit ? 'Baue ein neues Flugzeug oder verbessere dein aktives.' : `Hier gibt es keinen Hangar. Hangars stehen in Hafenstadt, Lindental und Südhafen.`}</p>
          <div class="row">${canEdit ? `${d ? `<button class="aa-btn pri" data-act="edit" data-id="${d.id}">${ICON.wrench}<span>${esc(d.name)} bearbeiten</span></button>` : ''}<button class="aa-btn" data-act="newd">${ICON.plus}<span>Neues Flugzeug</span></button>` : `<button class="aa-btn" data-act="ferry">Zum Hangar überführen (${fmtCr(ferryCost())})</button>`}</div>
        </div>
        ${c.free ? '' : `<div class="aa-card"><h4>${esc(lvl.name)}</h4><p>${c.designs.length} von ${lvl.slots} Plätzen belegt.</p>${next ? `<div class="row"><button class="aa-btn" data-act="hangarup" ${c.canPay(next.cost) ? '' : 'disabled'}>Ausbauen: ${esc(next.name)} (${next.slots} Plätze) · ${fmtCr(next.cost)}</button></div>` : '<p>Grösste Ausbaustufe.</p>'}</div>`}
      </div>
      ${d ? `<div class="aa-sec" style="margin-top:16px"><h3>Aktives Flugzeug</h3></div><div class="aa-grid">${designCard(d, true)}</div>` : ''}`;
  }
  function ferryCost() {
    const c = G.career, ap = AIRPORT[c.s.location];
    const h = AIRPORTS.filter((a) => a.hangar).sort((a, b) => Math.hypot(a.x - ap.x, a.z - ap.z) - Math.hypot(b.x - ap.x, b.z - ap.z))[0];
    return c.free ? 0 : Math.round(150 + Math.hypot(h.x - ap.x, h.z - ap.z) * 0.04);
  }

  function hubMissions() {
    const c = G.career, ap = AIRPORT[c.s.location], d = c.activeDesign;
    const a = d ? analyze(d, { fuel: d.fuel }) : null;
    const list = offersAt(c.s.location);
    return `<div class="aa-sec"><h3>Aufträge ab ${esc(ap.name)}</h3><span class="dim">${d ? `Für «${esc(d.name)}»: ${fmtKg(a.cargoCap || 0)} Fracht, ${a.seats || 0} Sitze` : 'Kein Flugzeug ausgewählt'}</span>
      <button class="aa-btn" data-act="reroll" style="margin-left:auto">${ICON.rotate}<span>Neue Angebote</span></button></div>
      <div class="aa-grid">${list.map((o) => {
        const why = a ? checkRequirements(o, a) : 'Kein Flugzeug';
        const sel = G.selOffer && G.selOffer.id === o.id;
        return `<div class="aa-card${sel ? ' sel' : ''}"><h4>${esc(o.title)}</h4>
          <div class="row"><span class="aa-tag sky">${esc(TYPE_NAMES[o.type])}</span>${o.to ? `<span class="aa-tag">${esc(AIRPORT[o.to].name)} · ${o.dist.toFixed(1)} km</span>` : ''}${o.kg ? `<span class="aa-tag">${fmtKg(o.kg)}</span>` : ''}${o.pax ? `<span class="aa-tag">${o.pax} Pers.</span>` : ''}${o.time ? `<span class="aa-tag">${Math.round(o.time / 60)} min</span>` : ''}</div>
          <p>${esc(o.desc || describe(o))}</p>
          <div class="row"><span class="aa-reward">${c.free ? '' : fmtCr(o.reward)}</span>${why ? `<span class="bad" style="font-size:12px">${esc(why)}</span>` : `<button class="aa-btn ${sel ? '' : 'pri'}" data-act="${sel ? 'unsel' : 'accept'}" data-id="${o.id}" style="margin-left:auto">${sel ? 'Angenommen' : 'Annehmen'}</button>`}</div></div>`;
      }).join('')}</div>`;
  }

  function hubQuests() {
    const c = G.career, d = c.activeDesign;
    const a = d ? analyze(d, { fuel: d.fuel }) : null;
    const done = c.s.quests || {};
    const open = openQuests(done);
    const chains = Object.entries(GIVERS).map(([k, g]) => {
      const list = QUESTS.filter((q) => q.giver === k);
      const n = list.filter((q) => done[q.id]).length;
      const cur = open.find((q) => q.giver === k);
      const avatar = `<span style="width:42px;height:42px;border-radius:50%;background:${g.color};display:grid;place-items:center;font:900 20px var(--disp);color:#0d1420;flex:none">${esc(g.name.split(' ').map((x) => x[0]).join('').slice(-2))}</span>`;
      let body;
      if (!cur) body = `<p class="good">Alle Aufträge von ${esc(g.name.split(' ')[0])} erledigt.</p>`;
      else {
        const off = questOffer(cur), need = questNeeds(cur);
        const why = a ? checkRequirements(off, a) : 'Kein Flugzeug ausgewählt.';
        const sel = G.selOffer && G.selOffer.id === off.id;
        const stages = cur.stages.map((s) => `<li>${esc(stageText(s))}</li>`).join('');
        body = `<h4 style="margin-top:4px">${esc(cur.title)}</h4><p style="color:#e4ebf5;font-style:italic">«${esc(cur.intro)}»</p>
          <ol style="margin:0;padding-left:18px;display:grid;gap:3px;font-size:12.5px;color:var(--dim)">${stages}</ol>
          <div class="row">${need.cargo ? `<span class="aa-tag">${fmtKg(need.cargo)} Fracht</span>` : ''}${need.seats ? `<span class="aa-tag">${need.seats} Sitz${need.seats > 1 ? 'e' : ''}</span>` : ''}${need.camera ? '<span class="aa-tag">Bordkamera</span>' : ''}${cur.time ? `<span class="aa-tag">${Math.round(cur.time / 60)} min</span>` : ''}${cur.gift ? `<span class="aa-tag good">Geschenk: ${esc(TECH_BY[cur.gift].name)}</span>` : ''}</div>
          <div class="row"><span class="aa-reward">${c.free ? '' : fmtCr(cur.reward)}</span>${why ? `<span class="bad" style="font-size:12px">${esc(why)}</span>` : `<button class="aa-btn ${sel ? '' : 'pri'}" data-act="${sel ? 'unsel' : 'quest'}" data-id="${cur.id}" style="margin-left:auto">${sel ? 'Angenommen' : 'Annehmen'}</button>`}</div>`;
      }
      return `<div class="aa-card${cur && G.selOffer?.id === 'q-' + cur.id ? ' sel' : ''}"><div class="row" style="flex-wrap:nowrap;gap:10px">${avatar}<div><b style="font:800 17px var(--cond);text-transform:uppercase">${esc(g.name)}</b><div class="dim" style="font-size:12px">${esc(g.role)} · ${n}/${list.length}</div></div></div>${body}</div>`;
    }).join('');
    return `<div class="aa-sec"><h3>Quests</h3><span class="dim">Leute auf den Inseln brauchen Hilfe. Landen, laden, suchen, abwerfen: jede Etappe wird im Flug geprüft. Fracht und Fluggäste machen das Flugzeug schwerer.</span></div><div class="aa-grid">${chains}</div>`;
  }
  function stageText(s) {
    const ap = s.at ? AIRPORT[s.at].name : '';
    switch (s.do) {
      case 'load': return `${ap}: ${s.item} laden (${s.kg} kg)`;
      case 'unload': return `${ap}: ${s.item} abliefern`;
      case 'board': return `${ap}: ${s.who} steigt ein`;
      case 'leave': return `${ap}: ${s.who} steigt aus`;
      case 'wait': return `${ap}: landen und warten`;
      case 'fly': return `Tief über ${s.name} fliegen`;
      case 'search': return `${s.areas.length} Suchgebiete tief überfliegen`;
      case 'drop': return `${s.n} ${s.n > 1 ? 'Kisten' : 'Kiste'} über ${s.name} abwerfen (O)`;
      case 'photo': return `Fotografieren (P)${s.hours ? ` zwischen ${s.hours[0]} und ${s.hours[1]} Uhr` : ''}`;
      default: return '';
    }
  }

  function hubResearch() {
    const c = G.career;
    if (c.free) return '<p class="dim">In der Sandbox ist alles erforscht.</p>';
    const cols = [1, 2, 3, 4, 5].map((tier) => `<div class="col"><b>Stufe ${tier} · ${esc(TIER_NAMES[tier])}</b>${TECH.filter((t) => t.tier === tier).map((t) => {
      const s = c.techState(t.id);
      const parts = partsOfTech(t.id);
      return `<div class="aa-card ${s.done ? 'done' : s.ready ? '' : 'lock'}"><h4>${esc(t.name)}${s.done ? ' <span class="aa-tag good">erforscht</span>' : ''}</h4><p>${esc(t.desc)}</p>
        <p class="aa-req">${parts.map((p) => esc(p.name)).join(' · ')}</p>
        ${s.done ? '' : `<div class="aa-req">${(s.checks || []).map((ch) => `<div class="${ch.ok ? 'ok' : ''}">${ch.ok ? '✓' : '○'} ${esc(ch.text)}</div>`).join('')}</div>
        <div class="row"><span class="aa-reward">${fmtCr(t.cost)}</span><button class="aa-btn pri" data-act="research" data-id="${t.id}" style="margin-left:auto" ${s.ready && s.afford ? '' : 'disabled'}>Erforschen</button></div>`}</div>`;
    }).join('')}</div>`).join('');
    return `<div class="aa-sec"><h3>Technologiebaum</h3><span class="dim">Forschung kostet Credits und braucht erreichte Meilensteine.</span></div><div class="aa-tech">${cols}</div>`;
  }

  function hubFleet() {
    const c = G.career;
    return `<div class="aa-sec"><h3>Flotte</h3><span class="dim">${c.designs.length} von ${c.slots} Plätzen</span>
      <button class="aa-btn" data-act="newd" style="margin-left:auto">${ICON.plus}<span>Neues Flugzeug</span></button>
      <button class="aa-btn" data-act="importcode">${ICON.import}<span>Bauplan-Code einfügen</span></button></div>
      ${c.designs.length ? `<div class="aa-grid">${c.designs.map((d) => designCard(d, d.id === c.s.active)).join('')}</div>` : '<p class="dim">Noch keine gespeicherten Flugzeuge.</p>'}`;
  }

  function hubChallenges() {
    const c = G.career;
    return `<div class="aa-sec"><h3>Herausforderungen</h3><span class="dim">${Object.keys(c.s.challenges).length} von ${CHALLENGES.length} geschafft. Sie werden in jedem Flug anhand der echten Flugdaten geprüft.</span></div>
      <div class="aa-grid">${CHALLENGES.map((ch) => { const ok = !!c.s.challenges[ch.id]; return `<div class="aa-card${ok ? ' sel' : ''}"><h4>${esc(ch.name)} ${ok ? '<span class="aa-tag good">geschafft</span>' : ''}</h4><p>${esc(ch.desc)}</p>${c.free ? '' : `<span class="aa-reward">${fmtCr(ch.reward)}</span>`}</div>`; }).join('')}</div>`;
  }

  function hubStats() {
    const c = G.career, s = c.s.stats;
    const found = Object.keys(c.s.discovered).length;
    return `<div class="aa-sec"><h3>Statistik</h3></div><div class="aa-stat">
      <div class="aa-card"><dl class="aa-kv"><dt>Flüge</dt><dd>${s.flights}</dd><dt>Flugzeit</dt><dd>${fmtDur(s.flightTime)}</dd><dt>Strecke</dt><dd>${fmtDist(s.distance)}</dd><dt>Landungen</dt><dd>${s.landings}</dd><dt>Abstürze</dt><dd>${s.crashes}</dd></dl></div>
      <div class="aa-card"><dl class="aa-kv"><dt>Aufträge</dt><dd>${c.s.missions}</dd><dt>Fracht geliefert</dt><dd>${fmtKg(s.cargo)}</dd><dt>Fluggäste</dt><dd>${s.pax}</dd><dt>Rennen · Gold</dt><dd>${s.races} · ${s.gold}</dd><dt>Fotos</dt><dd>${s.photos}</dd></dl></div>
      <div class="aa-card"><dl class="aa-kv"><dt>Höchste Höhe</dt><dd>${fmt(s.maxAlt)} m</dd><dt>Höchsttempo</dt><dd>${fmtSpeed(s.maxSpeed)}</dd><dt>Entdeckungen</dt><dd>${found} / ${POIS.length}</dd><dt>Flugplätze besucht</dt><dd>${Object.keys(c.s.visited).length} / ${AIRPORTS.length}</dd></dl></div>
      ${c.free ? '' : `<div class="aa-card"><dl class="aa-kv"><dt>Verdient</dt><dd>${fmtCr(s.earned)}</dd><dt>Ausgegeben</dt><dd>${fmtCr(s.spent)}</dd><dt>Forschungen</dt><dd>${c.s.techs.length - 1} / ${TECH.length - 1}</dd><dt>Technologiestufe</dt><dd>${c.tier}</dd></dl></div>`}
      <div class="aa-card"><h4>Entdeckungen</h4><p>${POIS.map((p) => (c.s.discovered[p.id] ? `<span class="good">${esc(p.name)}</span>` : '<span class="dim">???</span>')).join(' · ')}</p></div></div>`;
  }

  function hubClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    sound.play('click');
    const c = G.career;
    if (b.dataset.tab) { G.hubTab = b.dataset.tab; renderHub(); tutCheck(); return; }
    const a = b.dataset.act, id = b.dataset.id;
    if (a === 'menu') return hubMenu();
    if (a === 'fly') { const d = c.activeDesign; if (d) startFlight({ design: d, offer: G.selOffer }); return; }
    if (a === 'edit') return openEditorFor(c.design(id));
    if (a === 'newd') { if (!c.free && c.designs.length >= c.slots) { toast('Der Hangar ist voll. Verkaufe ein Flugzeug oder baue den Hangar aus.', 'bad'); return; } return openEditorFor(null); }
    if (a === 'select') { c.s.active = id; G.selOffer = null; saveGame(true); renderHub(); return; }
    if (a === 'repair') { const r = c.repair(c.design(id)); toast(r.text, r.ok ? 'good' : 'bad'); saveGame(true); renderHub(); return; }
    if (a === 'rename') { const d = c.design(id); const n = prompt('Neuer Name', d.name); if (n) { c.rename(id, n); saveGame(true); renderHub(); } return; }
    if (a === 'dupd') { const d = c.design(id); const cp = d.clone(); cp.id = 'a' + Date.now().toString(36); cp.name = d.name + ' (Kopie)'; cp.paid = 0; cp.damage = {}; openEditorFor(cp); return; }
    if (a === 'code') { const code = designCode(c.design(id)); navigator.clipboard?.writeText(code).then(() => toast('Bauplan-Code kopiert.', 'good'), () => prompt('Bauplan-Code', code)); return; }
    if (a === 'importcode') { const code = prompt('Bauplan-Code einfügen'); if (code) { try { const d = designFromCode(code); openEditorFor(d); toast('Bauplan geladen. Speichern übernimmt ihn in deinen Hangar.', 'good'); } catch (err) { toast(err.message, 'bad'); } } return; }
    if (a === 'sell') { const d = c.design(id); confirmBox(c.free ? 'Flugzeug löschen?' : 'Flugzeug verkaufen?', c.free ? `«${d.name}» wird gelöscht.` : `«${d.name}» wird für ${fmtCr(Math.round((d.paid || 0) * 0.8))} verkauft (80 % des Werts).`, c.free ? 'Löschen' : 'Verkaufen', () => { const v = c.sell(id); if (v) sound.play('coin'); saveGame(true); renderHub(); }); return; }
    if (a === 'quest') { G.selOffer = questOffer(QUEST[id]); toast('Quest angenommen. Starte mit «Fliegen» im Hangar-Tab.', 'good'); renderHub(); tutCheck(); return; }
    if (a === 'accept') { G.selOffer = offersAt(c.s.location).find((o) => o.id === id) || null; toast('Auftrag angenommen. Starte im Hangar mit «Fliegen».', 'good'); renderHub(); tutCheck(); return; }
    if (a === 'unsel') { G.selOffer = null; renderHub(); return; }
    if (a === 'reroll') { G.selOffer = null; refreshOffers(c.s.location); renderHub(); return; }
    if (a === 'research') { const r = c.research(id); toast(r.text, r.ok ? 'good' : 'bad'); if (r.ok) { sound.play('research'); saveGame(true); G.editor?.renderItems(); } renderHub(); return; }
    if (a === 'hangarup') { const r = c.upgradeHangar(); toast(r.text, r.ok ? 'good' : 'bad'); if (r.ok) { sound.play('coin'); saveGame(true); } renderHub(); return; }
    if (a === 'ferry') { const cost = ferryCost(); if (!c.pay(cost, 'ferry')) { toast('Nicht genug Credits.', 'bad'); return; } const ap = AIRPORT[c.s.location]; c.s.location = AIRPORTS.filter((x) => x.hangar).sort((x, y) => Math.hypot(x.x - ap.x, x.z - ap.z) - Math.hypot(y.x - ap.x, y.z - ap.z))[0].id; G.selOffer = null; saveGame(true); toast(`Überführt nach ${AIRPORT[c.s.location].name}.`, 'good'); renderHub(); return; }
  }

  function hubMenu() {
    const c = G.career;
    const el = openModal(`<div class="aa-box aa-panel" style="width:min(420px,100%)"><h3>Menü</h3>
      <button class="aa-btn" data-m="save">${ICON.save}<span>Spielstand speichern</span></button>
      <button class="aa-btn" data-m="export">${ICON.export}<span>Als Datei exportieren</span></button>
      <button class="aa-btn" data-m="import">${ICON.import}<span>Spielstand importieren</span></button>
      <button class="aa-btn" data-m="settings">${ICON.gear}<span>Einstellungen</span></button>
      <button class="aa-btn" data-m="controls">${ICON.key}<span>Steuerung</span></button>
      ${c.free ? '' : '<button class="aa-btn" data-m="tut">Einführung neu starten</button>'}
      <button class="aa-btn" data-m="title">Hauptmenü</button>
      <button class="aa-btn pri" data-m="close">Zurück</button></div>`, 'aa-over');
    el.onclick = async (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const m = b.dataset.m;
      closeModal();
      if (m === 'save') saveGame();
      else if (m === 'export') exportFile(c);
      else if (m === 'import') { try { const nc = await importFile(); G.career = nc; saveGame(); toast('Spielstand importiert.', 'good'); openHub('hangar'); } catch (err) { toast(err.message, 'bad'); } }
      else if (m === 'settings') settingsDialog();
      else if (m === 'controls') controlsDialog();
      else if (m === 'tut') { c.s.tutorial = { done: false, step: 0 }; tutShow(); }
      else if (m === 'title') { saveGame(true); titleScreen(); }
    };
  }

  // ---------- settings ----------
  function settingsDialog() {
    const el = openModal(`<div class="aa-box aa-panel"><h3>Einstellungen</h3><div class="aa-set">
      <span>Grafikqualität</span><select data-k="quality">${Object.entries(QUALITY).map(([k, q]) => `<option value="${k}"${set.quality === k ? ' selected' : ''}>${q.name}</option>`).join('')}</select>
      <span>Lautstärke</span><input type="range" data-k="vol" min="0" max="1" step="0.05" value="${set.vol}">
      <span>Motorengeräusch</span><input type="range" data-k="engVol" min="0" max="1" step="0.05" value="${set.engVol}">
      <span>Sichtfeld (FOV)</span><input type="range" data-k="fov" min="50" max="90" step="1" value="${set.fov}">
      <span>Tastenreaktion</span><input type="range" data-k="keyResponse" min="1.5" max="6" step="0.1" value="${set.keyResponse}">
      <span>Mausempfindlichkeit</span><input type="range" data-k="mouseSens" min="0.3" max="2.5" step="0.05" value="${set.mouseSens}">
      <span>Maus-Rückstellung</span><input type="range" data-k="mouseCenter" min="0" max="2" step="0.1" value="${set.mouseCenter}">
      <span>Maus invertieren</span><input type="checkbox" data-k="invertMouse" ${set.invertMouse ? 'checked' : ''}>
      <span>Controller invertieren</span><input type="checkbox" data-k="invertPad" ${set.invertPad ? 'checked' : ''}>
      <span>Tageszeit läuft</span><select data-k="timeFlow"><option value="0"${!set.timeFlow ? ' selected' : ''}>Feste Tageszeit</option><option value="1"${set.timeFlow === 1 ? ' selected' : ''}>1 Stunde in 2 Minuten</option><option value="4"${set.timeFlow === 4 ? ' selected' : ''}>1 Stunde in 30 Sekunden</option></select>
      <span>Touch-Steuerung</span><input type="checkbox" data-k="touch" ${set.touch ? 'checked' : ''}>
      <span>Bilder pro Sekunde zeigen</span><input type="checkbox" data-k="showFps" ${set.showFps ? 'checked' : ''}>
      </div><p class="dim" style="margin:0;font-size:12.5px">Die Grafikqualität wirkt ab dem nächsten Laden der Welt (Seite neu laden).</p>
      <div style="display:flex;justify-content:flex-end"><button class="aa-btn pri" data-x="close">Fertig</button></div></div>`, 'aa-over');
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k; if (!k) return;
      const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : (k === 'timeFlow' ? +e.target.value : e.target.value);
      set[k] = v; saveSet();
      if (k === 'vol') sound.setVolume(v);
      if (k === 'engVol') sound.setEngineVolume(v);
      if (k === 'fov' && G.flight) G.flight.o.settings.fov = v;
    });
    el.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) closeModal(); });
  }

  function controlsDialog() {
    const render = () => `<div class="aa-box aa-panel" style="width:min(640px,100%)"><h3>Steuerung</h3>
      <p class="dim" style="margin:0;font-size:12.5px">Klicke auf eine Taste und drücke die neue. Esc bricht ab. <b>Tipp:</b> Strg+W schliesst in manchen Browsern den Tab. Im Vollbild ist das gesperrt, sonst kannst du «Schub verringern» auf eine andere Taste legen.</p>
      <div class="aa-keys">${ACTIONS.map((a) => `<span>${esc(a.name)}</span>${[0, 1].map((i) => `<button data-a="${a.id}" data-i="${i}">${esc(keyName(set.bindings[a.id][i]))}</button>`).join('')}`).join('')}</div>
      <p class="dim" style="margin:0;font-size:12.5px">Maus: N schaltet die Maussteuerung ein (Klick ins Bild sperrt den Zeiger, das Mausrad regelt dann den Schub). Ohne Maussteuerung dreht Ziehen die Kamera und das Mausrad zoomt. Controller: linker Stick Quer- und Höhenruder, rechter Stick oder L1/R1 Seitenruder, R2/L2 Schub, ✕ Bremse, □ Fahrwerk, ○ Klappen, △ Kamera.</p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="aa-btn" data-x="reset">Standard</button><button class="aa-btn pri" data-x="close">Fertig</button></div></div>`;
    const el = openModal(render(), 'aa-over');
    let waiting = null;
    const capture = (e) => {
      if (!waiting) return;
      e.preventDefault(); e.stopPropagation();
      if (e.code !== 'Escape') { set.bindings[waiting.a][waiting.i] = e.code; saveSet(); }
      waiting = null;
      el.innerHTML = render();
    };
    window.addEventListener('keydown', capture, { capture: true, signal });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a) { waiting = { a: b.dataset.a, i: +b.dataset.i }; b.classList.add('wait'); b.textContent = 'Taste …'; return; }
      if (b.dataset.x === 'reset') { set.bindings = defaultBindings(); saveSet(); el.innerHTML = render(); return; }
      if (b.dataset.x === 'close') { window.removeEventListener('keydown', capture, { capture: true }); closeModal(); }
    });
  }

  // ---------- flight ----------
  const input = new Input(canvas, { isActive: () => isActive() && !modal && G.mode === 'flight', bindings: () => set.bindings, settings: () => set, onAction: (a) => flightAction(a) });

  async function startFlight({ design, offer }) {
    const c = G.career;
    if (!design) return;
    // requirements of the mission
    let a = analyze(design, { fuel: design.fuel, cargo: offer?.kg || 0, pax: offer?.pax || 0 });
    if (offer) { const why = checkRequirements(offer, a); if (why) { toast(why, 'bad', 5000); return; } }
    if (a.level === 2 && !c.free) toast('Achtung: Die Bewertung sagt, dass dieses Flugzeug wahrscheinlich nicht fliegt.', 'bad', 5000);
    // fuel for this flight
    const fuelKg = (a.fuelCap || 0) * design.fuel, kwh = a.batCap || 0;
    const have = Math.min(design.fuelLeft ?? 0, a.fuelCap || 0), haveKwh = Math.min(design.kwhLeft ?? 0, kwh);
    let fuelFrac = design.fuel, batFrac = 1;
    const cost = c.fuelCost(Math.max(0, fuelKg - have), Math.max(0, kwh - haveKwh));
    if (cost > 0 && c.canPay(cost)) { c.pay(cost, 'fuel'); toast(`Getankt für ${fmtCr(cost)}.`); }
    else if (cost > 0) {
      // not enough credits: buy what the account allows, at least an emergency fill of 15 %
      const budget = Math.max(0, Math.floor(c.money));
      const share = budget / cost;
      c.pay(budget, 'fuel');
      fuelFrac = a.fuelCap ? Math.max(0.15, (have + share * Math.max(0, fuelKg - have)) / a.fuelCap) : 0;
      batFrac = kwh ? Math.max(0.15, (haveKwh + share * Math.max(0, kwh - haveKwh)) / kwh) : 1;
      toast(`Zu wenig Credits für volle Tanks: ${Math.round(fuelFrac * 100)} % getankt.`, 'bad', 5000);
    }
    const apId = offer?.startAt || offer?.from || c.s.location;
    const ap = AIRPORT[apId];
    if (ap.type === 'water' && !a.floats) { toast('Hier kann nur ein Wasserflugzeug starten. Lass das Flugzeug überführen.', 'bad'); return; }
    G.mode = 'loadingWorld';
    const ld = $('aa-loading');
    ld.hidden = false;
    $('aa-load-t').textContent = 'Die Welt wird geladen …';
    try { await ensureWorld((p) => { $('aa-load-b').style.width = Math.round(10 + p * 90) + '%'; }); }
    catch (err) { console.error(err); $('aa-load-t').textContent = 'Die Welt konnte nicht geladen werden.'; return; }
    if (!alive) return;
    const world = G.world;
    const weatherKey = c.free ? c.s.weather : c.s.weather;
    world.setWeather(weatherKey);
    world.setTime(c.s.time);
    world.clearMarkers();
    const mission = offer ? new MissionRun(offer, G.terrain) : null;
    if (mission) mission.setup(world);
    G.flight?.dispose();
    const start = startFor(apId, 'runway');
    // the runway direction is chosen against the wind
    const windFrom = 230 + (c.s.offerSeed * 37) % 60;
    const into = ((ap.hdg - windFrom + 540) % 360) - 180;
    if (Math.abs(into) > 90 && ap.type !== 'mountain' && ap.type !== 'field') Object.assign(start, runwayStart(ap, true));
    G.flight = new Flight({
      world, terrain: G.terrain, design, load: { fuel: fuelFrac, battery: batFrac, cargo: offer?.kg || 0, pax: offer?.pax || 0, damage: design.damage }, start, weather: WEATHER[weatherKey], windDir: windFrom,
      hour: () => G.career.s.time,
      sound, settings: set, mission, challengesDone: Object.keys(c.s.challenges), discovered: c.s.discovered, visited: c.s.visited,
      onEvent: flightEvent,
    });
    if (offer?.type === 'quest') setTimeout(() => radio(offer.giver.name, `Los geht's! Erste Etappe: ${stageText(offer.stages[0])}.`), 1200);
    G.flightInfo = { design, offer, startAp: apId, t0: performance.now(), fuel0: G.flight.craft.fuel, kwh0: G.flight.craft.charge };
    G.mode = 'flight';
    ld.hidden = true;
    input.enabled = true;
    input.setMouse(false);
    buildFlightUI();
    showLayer('flight');
    resize();
    G.flight.camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    c.stat('flights', 1);
    tutShow();
    canvas.focus();
    ctx.activate?.();
    sound.resume();
    lockKeys();
  }

  function buildFlightUI() {
    const el = screen('flight', `<div class="aa-fl">
      <div class="aa-mission aa-panel" id="aa-fl-mis" hidden></div>
      <div class="aa-fl-btns"><button class="aa-ib" data-f="map" title="Karte (M)">${ICON.map}</button><button class="aa-ib" data-f="cam" title="Kamera (C)">${ICON.camera}</button><button class="aa-ib" data-f="pause" title="Pause (Esc)">${ICON.menu}</button></div>
      <div class="aa-alert" id="aa-fl-alert" hidden></div>
      <div class="aa-banner" id="aa-fl-ban" hidden></div>
      ${set.touch ? `<div class="aa-touch"><div class="aa-tstick" id="aa-ts"><i></i></div><div class="aa-tthr" id="aa-tt"><i style="height:0%"></i></div>
        <div class="aa-tbtns"><button data-f="gear">Fahrwerk</button><button data-f="flaps">Klappen</button><button data-f="brake">Bremse</button><button data-f="cam">Kamera</button></div></div>` : ''}
      <div id="aa-fps" style="position:absolute;right:12px;top:54px;font:600 11px Archivo;color:#a3b4cd" ${set.showFps ? '' : 'hidden'}></div></div>`);
    el.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f; if (f === 'map') flightAction('map'); if (f === 'cam') flightAction('camera'); if (f === 'pause') flightAction('pause'); if (f === 'gear') flightAction('gear'); if (f === 'flaps') flightAction('flaps'); };
    // touch stick and throttle
    G.touch = { x: 0, y: 0, brake: 0 };
    if (set.touch) {
      const ts = el.querySelector('#aa-ts'), tt = el.querySelector('#aa-tt');
      const stick = (e) => { const r = ts.getBoundingClientRect(); const x = clampN(((e.clientX - r.left) / r.width) * 2 - 1), y = clampN(((e.clientY - r.top) / r.height) * 2 - 1); G.touch.x = x; G.touch.y = y; ts.firstElementChild.style.transform = `translate(${x * 46}px, ${y * 46}px)`; };
      ts.addEventListener('pointerdown', (e) => { ts.setPointerCapture(e.pointerId); stick(e); });
      ts.addEventListener('pointermove', (e) => { if (e.buttons) stick(e); });
      ts.addEventListener('pointerup', () => { G.touch.x = 0; G.touch.y = 0; ts.firstElementChild.style.transform = ''; });
      const thr = (e) => { const r = tt.getBoundingClientRect(); const v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); if (G.flight) G.flight.craft.ctl.throttle = v; };
      tt.addEventListener('pointerdown', (e) => { tt.setPointerCapture(e.pointerId); thr(e); });
      tt.addEventListener('pointermove', (e) => { if (e.buttons) thr(e); });
      const br = el.querySelector('[data-f="brake"]');
      br.addEventListener('pointerdown', () => { G.touch.brake = 1; });
      br.addEventListener('pointerup', () => { G.touch.brake = 0; });
    }
  }
  const clampN = (v) => Math.max(-1, Math.min(1, v));

  // camera look by dragging
  let look = { dx: 0, dy: 0, drag: false };
  on(canvas, 'pointerdown', (e) => { if (G.mode !== 'flight' || input.mouse.on) return; if (e.pointerType === 'touch' && set.touch) return; look.drag = true; look.x = e.clientX; look.y = e.clientY; canvas.setPointerCapture?.(e.pointerId); ctx.activate?.(); sound.resume(); });
  on(canvas, 'pointermove', (e) => { if (!look.drag) return; look.dx += e.clientX - look.x; look.dy += e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; });
  on(canvas, 'pointerup', () => { look.drag = false; });

  function flightAction(a) {
    const f = G.flight;
    if (!f || G.mode !== 'flight') return;
    const c = f.craft, ctl = c.ctl;
    if (G.mapOpen && a !== 'map' && a !== 'pause') return;
    switch (a) {
      case 'gear': if (c.M.wheels.some((w) => w.retract)) { if (ctl.gear && c.out.onGround) { toast('Am Boden bleibt das Fahrwerk draussen.'); break; } ctl.gear = ctl.gear ? 0 : 1; toast(ctl.gear ? 'Fahrwerk ausfahren' : 'Fahrwerk einfahren'); } else toast('Festes Fahrwerk: lässt sich nicht einziehen.'); break;
      case 'flaps': if (c.M.strips.some((s) => s.role === 'flap')) { ctl.flaps = ctl.flaps >= 0.99 ? 0 : Math.round((ctl.flaps + 1 / 3) * 3) / 3; sound.play('flaps'); toast(`Landeklappen Stufe ${Math.round(ctl.flaps * 3)}`); } else toast('Keine Landeklappen eingebaut.'); break;
      case 'airbrake': if (c.M.airbrakes.length) { ctl.airbrake = ctl.airbrake ? 0 : 1; toast(ctl.airbrake ? 'Luftbremse ausgefahren' : 'Luftbremse eingefahren'); } else toast('Keine Luftbremse eingebaut.'); break;
      case 'camera': f.setCam('next'); toast(camName(f.camMode)); break;
      case 'cockpit': f.setCam('cockpit'); break;
      case 'reset': resetFlight(); break;
      case 'map': toggleMap(); break;
      case 'photo': {
        // the gamepad shares one button for photo and drop
        if (f.o.mission?.st?.do === 'drop') { flightAction('drop'); break; }
        const r = f.photo(); toast(r.text, r.ok ? 'good' : 'bad'); if (r.ok) G.career.stat('photos', 1); break;
      }
      case 'drop': { const r = f.drop(); toast(r.text, r.ok ? 'good' : 'bad'); break; }
      case 'autopilot': f.setAutopilot(!f.ap); break;
      case 'chute': if (c.M.chutes.some((x) => x.part.alive)) { ctl.chute = !ctl.chute; toast(ctl.chute ? 'Fallschirm ausgelöst!' : 'Fallschirm abgeworfen.'); } else toast('Kein Fallschirm an Bord.'); break;
      case 'lights': ctl.lights = !ctl.lights; if (!c.M.lights.length) toast('Keine Scheinwerfer eingebaut.'); break;
      case 'mouse': input.setMouse(!input.mouse.on); toast(input.mouse.on ? 'Maussteuerung an: klicke ins Bild. Mausrad = Schub.' : 'Maussteuerung aus.'); break;
      case 'interact': airportMenu(); break;
      case 'pause': if (G.mapOpen) toggleMap(); else pauseMenu(); break;
      default: break;
    }
  }
  const camName = (m) => ({ chase: 'Verfolgerkamera', orbit: 'Freie Aussenkamera (ziehen zum Drehen)', side: 'Seitenansicht', onboard: 'Bordkamera', cockpit: 'Cockpit' }[m]);

  function flightEvent(type, data, kind) {
    const c = G.career;
    switch (type) {
      case 'toast': toast(data, kind); break;
      case 'takeoff': tutCheck(); break;
      case 'touchdown': if (data.vs > 3) toast(`Harte Landung: ${data.vs.toFixed(1)} m/s`, 'bad'); else if (data.vs < 1) toast(`Sanfte Landung: ${data.vs.toFixed(1)} m/s`, 'good'); break;
      case 'landed': { const ap = AIRPORT[data.ap]; toast(`Gelandet: ${ap.name}. Enter öffnet das Flughafen-Menü.`, 'good', 4500); c.s.visited[data.ap] = 1; tutCheck(); break; }
      case 'crash': c.stat('crashes', 1); setTimeout(() => crashDialog(data.reason), 1400); break;
      case 'challenge': { if (!c.s.challenges[data.id]) { c.s.challenges[data.id] = new Date().toISOString(); c.earn(data.reward); sound.play('success'); banner('Herausforderung geschafft', data.name + (c.free ? '' : ` · +${fmtCr(data.reward)}`)); saveGame(true); } break; }
      case 'discover': { c.s.discovered[data.id] = true; c.earn(400); sound.play('coin'); toast(`Entdeckt: ${data.name}${c.free ? '' : ' · +400 Cr'}`, 'gold', 4500); saveGame(true); break; }
      case 'mission':
        if (data.type === 'radio') { sound.play('ap'); radio(data.who, data.text); break; }
        if (data.type === 'gate') sound.play('ring'); else sound.play('coin');
        toast(data.text, 'good', 1800); break;
      case 'missionEnd': missionResult(data); break;
      case 'camera': break;
      default: break;
    }
  }

  // radio message of a quest character, shown under the mission panel
  function radio(who, text) {
    let el = root.querySelector('.aa-radio');
    if (!el) { el = document.createElement('div'); el.className = 'aa-radio aa-panel'; root.appendChild(el); }
    el.innerHTML = `<span class="aa-eyebrow">Funk</span><b>${esc(who || 'Funk')}</b><p>${esc(text)}</p>`;
    el.hidden = false;
    clearTimeout(radio.t);
    radio.t = setTimeout(() => { el.hidden = true; }, 7000);
  }

  function banner(title, sub) {
    const b = $('aa-fl-ban');
    if (!b) return;
    b.innerHTML = `<b>${esc(title)}</b><span>${esc(sub || '')}</span>`;
    b.hidden = false;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => { b.hidden = true; }, 3200);
  }

  function missionResult(m) {
    const c = G.career, o = m.o, r = m.result;
    if (r.ok) {
      c.earn(r.reward);
      c.s.missions++;
      if (o.kg) c.stat('cargo', o.kg);
      if (o.pax) c.stat('pax', o.pax);
      if (o.type === 'race') { c.stat('races', 1); if (m.medal === 3) c.stat('gold', 1); }
      if (o.type === 'quest') {
        c.s.quests = c.s.quests || {};
        c.s.quests[o.quest] = new Date().toISOString();
        const q = QUEST[o.quest];
        if (q.gift && !c.hasTech(q.gift) && !c.free) { c.s.techs.push(q.gift); r.lines.push([`Geschenk: Forschung «${TECH_BY[q.gift].name}»`, 0]); }
        for (const s of q.stages) if (s.do === 'unload' || s.do === 'drop') c.stat('cargo', s.kg);
      }
      if (o.to) c.s.location = o.to;
      c.s.offers[c.s.location] = { seed: c.s.offerSeed++, list: null };
      if (o.from && o.from !== c.s.location) c.s.offers[o.from] = { seed: c.s.offerSeed++, list: null };
      G.selOffer = null;
      sound.play('success');
      saveGame(true);
    } else { sound.play('fail'); G.selOffer = null; }
    setTimeout(() => {
      if (!G.flight) return;
      const kind = o.type === 'quest' ? 'Quest' : 'Auftrag';
      const el = openModal(`<div class="aa-box aa-panel"><h3>${kind} ${r.ok ? 'erfüllt' : 'gescheitert'}</h3><p class="dim" style="margin:0">${esc(o.title)}</p>
        ${r.ok ? `<div class="aa-result">${r.lines.map(([t, v], i) => `<div><span>${esc(t)}</span><span>${i === 0 ? fmtCr(v) : v ? (v > 0 ? '+' : '') + v + ' %' : ''}</span></div>`).join('')}<div class="tot"><span>Lohn</span><span>${c.free ? '–' : fmtCr(r.reward)}</span></div></div>` : `<p>${esc(r.text)}</p>`}
        <div class="grid2"><button class="aa-btn pri" data-r="go">Weiterfliegen</button><button class="aa-btn" data-r="hub">Zum Hangar-Menü</button></div></div>`, 'aa-over');
      el.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; closeModal(); if (b.dataset.r === 'hub') endFlight(); };
    }, r.ok ? 900 : 300);
  }

  function crashDialog(reason) {
    if (!G.flight || modal) return;
    const c = G.career;
    const fee = c.free ? 0 : Math.round(200 + G.flightInfo.design.value() * 0.04);
    const el = openModal(`<div class="aa-box aa-panel"><h3>Absturz</h3><p>${esc(reason || 'Das Flugzeug ist zerstört.')}</p>${c.free ? '' : `<p class="dim">Bergung und Rücktransport: ${fmtCr(fee)}. Beschädigte Teile werden im Hangar repariert.</p>`}
      <div class="grid2"><button class="aa-btn pri" data-r="reset">Neu starten (R)</button><button class="aa-btn" data-r="hub">Zum Hangar-Menü</button></div></div>`, 'aa-over');
    el.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; closeModal(); if (fee) { c.pay(Math.min(fee, Math.max(0, c.money)), 'recovery'); } if (b.dataset.r === 'reset') resetFlight(true); else endFlight(true); };
  }

  function resetFlight(afterCrash) {
    const f = G.flight; if (!f) return;
    closeModal();
    if (f.crashed && !afterCrash && !G.career.free) { const fee = Math.round(200 + G.flightInfo.design.value() * 0.04); G.career.pay(Math.min(fee, Math.max(0, G.career.money)), 'recovery'); }
    const mission = f.o.mission;
    if (mission && mission.state === 'active') { mission.cleanup(); const m2 = new MissionRun(mission.o, G.terrain); m2.setup(G.world); f.o.mission = m2; f.missionReported = false; }
    f.spawn(false);
    f.stats.airborneOnce = false;
    toast('Zurückgesetzt auf die Startposition.');
  }

  function pauseMenu() {
    const f = G.flight; if (!f) return;
    f.paused = true; sound.pauseFlight(true);
    const c = f.craft, gs = Math.hypot(c.vel.x, c.vel.z);
    const atAp = c.out.onGround && gs < 2 && c.groundAirport;
    const el = openModal(`<div class="aa-box aa-panel" style="width:min(420px,100%)"><h3>Pause</h3>
      <button class="aa-btn pri" data-p="go">${ICON.play}<span>Weiterfliegen</span></button>
      <button class="aa-btn" data-p="reset">${ICON.rotate}<span>Neu starten (R)</span></button>
      <button class="aa-btn" data-p="map">${ICON.map}<span>Karte (M)</span></button>
      <button class="aa-btn" data-p="settings">${ICON.gear}<span>Einstellungen</span></button>
      <button class="aa-btn" data-p="controls">${ICON.key}<span>Steuerung</span></button>
      <button class="aa-btn" data-p="end">${ICON.hangar}<span>${atAp ? `Flug beenden in ${esc(AIRPORT[c.groundAirport].name)}` : 'Flug abbrechen'}</span></button>
      <button class="aa-btn" data-p="title">Hauptmenü</button></div>`, 'aa-over');
    const resume = () => { closeModal(); f.paused = false; sound.pauseFlight(false); canvas.focus(); };
    el.onclick = (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const p = b.dataset.p;
      if (p === 'go') resume();
      else if (p === 'reset') { resume(); resetFlight(); }
      else if (p === 'map') { resume(); toggleMap(); }
      else if (p === 'settings') settingsDialog();
      else if (p === 'controls') controlsDialog();
      else if (p === 'end') { closeModal(); endFlight(); }
      else if (p === 'title') { closeModal(); endFlight(false, true); }
    };
  }

  function airportMenu() {
    const f = G.flight; if (!f) return;
    const c = f.craft, gs = Math.hypot(c.vel.x, c.vel.z);
    if (!(c.out.onGround && gs < 2 && c.groundAirport)) { toast('Das Flughafen-Menü gibt es, wenn das Flugzeug auf einem Flugplatz steht.'); return; }
    const ap = AIRPORT[c.groundAirport], car = G.career;
    f.paused = true; sound.pauseFlight(true);
    const need = Math.max(0, (c.fuelCap || 0) * G.flightInfo.design.fuel - c.fuel), kwh = Math.max(0, (c.batCap || 0) - c.charge);
    const fuelCost = car.fuelCost(need, kwh);
    const el = openModal(`<div class="aa-box aa-panel" style="width:min(460px,100%)"><h3>${esc(ap.name)}</h3><p class="dim" style="margin:0">${esc(ap.label)} · ${ap.elev} m</p>
      <button class="aa-btn" data-a="fuel" ${need + kwh > 0.5 ? '' : 'disabled'}>${ICON.fuel}<span>Auftanken${fuelCost ? ` · ${fmtCr(fuelCost)}` : ''}</span></button>
      <button class="aa-btn" data-a="missions">${ICON.flag}<span>Aufträge ab hier</span></button>
      <button class="aa-btn" data-a="end">${ICON.hangar}<span>Flug beenden${ap.hangar ? ' und in den Hangar' : ''}</span></button>
      <button class="aa-btn pri" data-a="go">${ICON.play}<span>Weiterfliegen</span></button></div>`, 'aa-over');
    el.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'fuel') { if (!car.pay(fuelCost, 'fuel')) { toast('Nicht genug Credits.', 'bad'); return; } for (const t of c.M.tanks) t.fuel = t.cap * G.flightInfo.design.fuel; for (const t of c.M.batteries) t.charge = t.cap; c.refresh(false); toast('Aufgetankt.', 'good'); sound.play('coin'); closeModal(); f.paused = false; sound.pauseFlight(false); }
      else if (a === 'missions') { closeModal(); car.s.location = ap.id; endFlight(false, false, 'missions'); }
      else if (a === 'end') { closeModal(); endFlight(); }
      else { closeModal(); f.paused = false; sound.pauseFlight(false); }
    };
  }

  // ends the flight: damage and fuel go back to the design, the location changes
  function endFlight(afterCrash, toTitle, tab) {
    const f = G.flight; if (!f) return;
    const c = G.career, info = G.flightInfo, craft = f.craft;
    const gs = Math.hypot(craft.vel.x, craft.vel.z);
    const stoppedAt = craft.out.onGround && gs < 2 && craft.groundAirport && !f.crashed ? craft.groundAirport : null;
    if (stoppedAt) c.s.location = stoppedAt;
    else if (!f.crashed && !c.free) { const fee = Math.round(150 + info.design.value() * 0.02); c.pay(Math.min(fee, Math.max(0, c.money)), 'recovery'); toast(`Rücktransport nach ${AIRPORT[c.s.location].name}: ${fmtCr(fee)}`); }
    // the aircraft keeps its damage and the fuel left
    const d = c.design(info.design.id);
    if (d && !c.free) {
      const rep = f.damageReport();
      d.damage = f.crashed ? Object.fromEntries(d.parts.map((p) => [p.id, Math.min(rep[p.id] ?? 1, 0.25)])) : rep;
      d.fuelLeft = f.crashed ? 0 : craft.fuel; d.kwhLeft = f.crashed ? 0 : craft.charge;
    }
    if (d && c.free) { d.fuelLeft = d.kwhLeft = 0; }
    c.stat('flightTime', (performance.now() - info.t0) / 1000);
    c.stat('distance', f.stats.dist);
    c.statMax('maxAlt', f.stats.maxAlt);
    c.statMax('maxSpeed', f.stats.maxSpeed);
    c.stat('landings', f.stats.landings);
    if (f.o.mission && f.o.mission.state === 'active') G.selOffer = f.o.mission.o;
    f.o.mission?.cleanup();
    root.querySelector('.aa-radio')?.remove();
    f.dispose();
    G.flight = null;
    G.mapOpen = false;
    input.enabled = false;
    input.setMouse(false);
    unlockKeys();
    saveGame(true);
    void afterCrash;
    if (toTitle) titleScreen(); else openHub(tab || 'hangar');
  }

  // ---------- map ----------
  const mapView = { zoom: 1, px: 0, pz: 0 };
  function toggleMap() {
    const f = G.flight;
    if (G.mapOpen) { $('aa-map')?.remove(); G.mapOpen = false; return; }
    if (!f || !G.mapImg) return;
    G.mapOpen = true;
    const el = document.createElement('div');
    el.className = 'aa-mapw'; el.id = 'aa-map';
    el.innerHTML = `<div class="hd"><h3>Karte</h3><span class="dim">Klick setzt einen Wegpunkt (ohne Auftrag) · Mausrad zoomt · Ziehen verschiebt</span><button class="aa-btn" data-m="clear" style="margin-left:auto">Wegpunkt löschen</button><button class="aa-btn pri" data-m="close">Schliessen (M)</button></div><canvas></canvas>`;
    root.appendChild(el);
    const cv = el.querySelector('canvas');
    let drag = null, geo = null;
    const draw = () => {
      const c = f.craft;
      const extra = [];
      if (f.o.mission) for (const m of f.o.mission.markerIds || []) extra.push({ x: m.position.x, z: m.position.z, color: '#e05a9c' });
      geo = drawWorldMap(cv, G.mapImg, { craft: { x: c.pos.x, z: c.pos.z, hdg: f.heading() }, target: f.targetPos, waypoint: f.o.mission ? null : f.o.waypoint, discovered: G.career.s.discovered, extra }, mapView);
    };
    draw();
    G.mapDraw = draw;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); mapView.zoom = Math.max(1, Math.min(5, mapView.zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; mapView.px += e.clientX - drag.x; mapView.pz += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; draw(); });
    cv.addEventListener('pointerup', (e) => {
      if (drag && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5 && geo && !f.o.mission) {
        const r = cv.getBoundingClientRect();
        const wx = ((e.clientX - r.left - geo.ox) / geo.size) * 24000 - 12000, wz = ((e.clientY - r.top - geo.oz) / geo.size) * 24000 - 12000;
        f.o.waypoint = { x: wx, y: 0, z: wz, label: 'Wegpunkt' };
        draw();
      }
      drag = null;
    });
    el.querySelector('.hd').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'clear') { f.o.waypoint = null; draw(); } else toggleMap(); });
  }

  // ---------- flight UI per frame ----------
  let misT = 0;
  function updateFlightUI(dt) {
    const f = G.flight;
    misT -= dt;
    if (misT <= 0) {
      misT = 0.25;
      const box = $('aa-fl-mis');
      const m = f.o.mission;
      if (box) {
        if (m) {
          const o = m.o;
          const left = o.time ? o.time - m.t : null;
          box.hidden = false;
          box.innerHTML = `<span class="aa-eyebrow">${esc(o.giver ? 'Quest · ' + o.giver.name : TYPE_NAMES[o.type])}${m.state !== 'active' ? (m.state === 'done' ? ' · erfüllt' : ' · gescheitert') : ''}</span><b>${esc(o.title)}</b><div class="obj">${esc(m.objective())}</div>
            <div class="meta">${o.kg ? `<span>Fracht <b>${fmtKg(o.kg)}</b></span>` : ''}${o.pax ? `<span>Gäste <b>${o.pax}</b></span>` : ''}${left != null ? `<span>Zeit <b class="${left < 0 ? 'bad' : ''}">${left < 0 ? '+' : ''}${fmtClock(Math.abs(left))}</b></span>` : `<span>Zeit <b>${fmtClock(m.t)}</b></span>`}${G.career.free ? '' : `<span>Lohn <b>${fmtCr(o.reward)}</b></span>`}</div>`;
        } else if (f.o.waypoint) { box.hidden = false; box.innerHTML = '<span class="aa-eyebrow">Freier Flug</span><b>Wegpunkt</b><div class="obj">Folge der gelben Markierung.</div>'; }
        else box.hidden = true;
      }
      // alerts
      const al = $('aa-fl-alert');
      if (al) {
        const a = f.alerts;
        const t = f.crashed ? '' : a.pull ? 'Terrain – hochziehen!' : a.stall ? 'Strömungsabriss' : a.over === 2 ? 'Zu schnell' : a.over === 1 ? 'Überlastung' : (f.craft.fuelCap && f.craft.fuel < f.craft.fuelCap * 0.08 && f.craft.fuel > 0) ? 'Wenig Treibstoff' : '';
        al.hidden = !t; al.textContent = t;
        al.className = 'aa-alert' + (a.stall || a.pull || a.over ? '' : ' amber');
      }
      if (set.showFps) { const fp = $('aa-fps'); if (fp) fp.textContent = `${Math.round(G.fps || 0)} FPS · ${renderer.info.render.calls} Draw Calls`; }
      if (set.touch && G.flight) { const tt = root.querySelector('#aa-tt i'); if (tt) tt.style.height = Math.round(G.flight.craft.ctl.throttle * 100) + '%'; }
    }
  }

  function lockKeys() { try { if (document.fullscreenElement && navigator.keyboard?.lock) navigator.keyboard.lock().catch(() => {}); } catch { /* not supported */ } }
  function unlockKeys() { try { navigator.keyboard?.unlock?.(); } catch { /* not supported */ } }
  on(document, 'fullscreenchange', () => { if (G.mode === 'flight') { if (document.fullscreenElement) lockKeys(); else unlockKeys(); } });

  // ---------- tutorial ----------
  const TUT = [
    { t: 'Willkommen im Hangar', p: 'Hier baust du dein erstes Flugzeug aus einzelnen Teilen. Diese Einführung zeigt dir jeden Schritt. Mit «Vorlage» kannst du auch die fertige «Lerche» laden und später umbauen.', where: 'hub', next: true },
    { t: 'Editor öffnen', p: 'Klicke im Hangar auf <b>«Neues Flugzeug»</b>.', where: 'hub', done: () => G.mode === 'editor' },
    { t: 'Das Cockpit', p: 'Links ist der Bauteilkatalog. Wähle unter <b>Cockpit</b> das <b>«Cockpit klein»</b> und klicke ins Bild. Das erste Teil sitzt immer in der Mitte.', where: 'editor', done: () => G.editor.design.parts.some((p) => PART[p.type].cockpit) },
    { t: 'Der Rumpf', p: 'Hänge hinten an das Cockpit einen <b>Rumpftank</b> (Energie), dann ein <b>langes Rumpfsegment</b> und das <b>Hecksegment</b> (Rumpf). Fahre mit der Maus auf die Rückseite: Grün heisst, das Teil passt.', where: 'editor', done: () => G.editor.design.parts.some((p) => p.type === 'heck_s' || p.type === 'heck_m') },
    { t: 'Flügel', p: 'Wähle <b>Flügel lang</b> und klicke seitlich an den Rumpf, etwa auf den Tank. Die <b>Symmetrie</b> (X) setzt den zweiten Flügel automatisch. Der gelbe Ball ist der <b>Schwerpunkt</b>, der blaue Ring der <b>Neutralpunkt</b>: Der Schwerpunkt muss davor liegen.', where: 'editor', done: () => G.editor.stats?.span > 5 },
    { t: 'Leitwerk', p: 'Setze ein <b>Höhenleitwerk</b> seitlich ans Heck und ein <b>Seitenleitwerk</b> oben aufs Heck.', where: 'editor', done: () => G.editor.design.parts.some((p) => p.type.startsWith('seitenleitwerk')) && G.editor.design.parts.filter((p) => p.type.startsWith('hoehenleitwerk')).length >= 2 },
    { t: 'Steuerflächen', p: 'Querruder, Höhenruder und Seitenruder hängen schon automatisch an den Flügeln und Leitwerken (Knopf <b>R+</b> oben). Fehlt eines, findest du es unter <b>Steuerflächen</b>: über die Fläche fahren, das Ruder rastet an der Hinterkante ein.', where: 'editor', done: () => { const r = G.editor.stats?.roles; return r && r.roll > 0 && r.pitch > 0 && r.yaw > 0; } },
    { t: 'Motor', p: 'Wähle unter <b>Antrieb</b> den <b>kleinen Propellermotor</b> und setze ihn vorne an das Cockpit. Der Tank versorgt ihn mit Treibstoff.', where: 'editor', done: () => G.editor.design.parts.some((p) => PART[p.type].kind === 'engine') },
    { t: 'Fahrwerk', p: 'Ein <b>Bugfahrwerk</b> unter die Nase und zwei <b>Hauptfahrwerke</b> unter die Flügel, etwas hinter den Schwerpunkt. Rechts siehst du, ob das Flugzeug sicher steht.', where: 'editor', done: () => G.editor.design.parts.filter((p) => PART[p.type].kind === 'gear').length >= 3 },
    { t: 'Bewertung prüfen', p: 'Rechts steht, wie flugfähig der Entwurf ist: <b class="good">Grün</b> ist gut, Gelb schwierig, Rot nicht flugfähig. Die Punkte darunter sagen, was fehlt. Wenn alles passt: <b>«Testflug»</b> oben rechts.', where: 'editor', done: () => G.mode === 'flight' },
    { t: 'Gas geben', p: 'Halte <b>Shift</b>, bis der Schub (gelber Balken links unten) voll ist. Das Flugzeug rollt über die Piste. <b>A</b> und <b>D</b> bzw. <b>Q</b> und <b>E</b> halten es auf der Mittellinie.', where: 'flight', done: () => G.flight && G.flight.craft.ctl.throttle > 0.8 },
    { t: 'Abheben', p: 'Bei etwa 100 km/h (Tempo-Anzeige links) drückst du <b>S</b>: Die Nase hebt sich und das Flugzeug fliegt. <b>W</b> senkt die Nase wieder.', where: 'flight', done: () => G.flight && G.flight.stats.airborneOnce },
    { t: 'Kurven fliegen', p: 'Mit <b>A</b>/<b>D</b> rollst du in die Kurve, mit <b>S</b> ziehst du leicht mit. <b>C</b> wechselt die Kamera, <b>M</b> zeigt die Karte. Fliege eine Runde und komm zurück zur Piste.', where: 'flight', next: true },
    { t: 'Landen', p: 'Richte dich auf die Piste aus, nimm Schub weg (<b>Strg</b>) und sinke langsam. Kurz vor dem Boden die Nase leicht heben. Auf dem Boden bremst die <b>Leertaste</b>. Halte an, dann öffnet <b>Enter</b> das Flughafen-Menü.', where: 'flight', done: () => G.flight && G.flight.stats.landings > 0 },
    { t: 'Die erste Quest', p: 'Unter <b>Quests</b> warten Leute auf deine Hilfe, unter <b>Aufträge</b> findest du schnelle Jobs. Nimm etwas an und starte mit «Fliegen». Mit dem Geld kaufst du Teile und Forschung. Viel Erfolg!', where: 'hub', done: () => !!G.selOffer, last: true },
  ];
  function tutShow() {
    const c = G.career;
    let el = root.querySelector('.aa-tut');
    if (!c || c.free || c.s.tutorial.done) { el?.remove(); return; }
    const st = TUT[c.s.tutorial.step];
    if (!st) { c.s.tutorial.done = true; el?.remove(); return; }
    const here = st.where === 'hub' ? G.mode === 'hub' : st.where === 'editor' ? G.mode === 'editor' : G.mode === 'flight';
    if (!here) { el?.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'aa-tut aa-panel'; root.appendChild(el); }
    el.classList.toggle('top', G.mode === 'flight');
    el.classList.toggle('side', G.mode === 'hub');
    el.classList.toggle('ed', G.mode === 'editor');
    el.innerHTML = `<div class="hd"><b>${esc(st.t)}</b><button class="aa-ib" data-t="skip" title="Einführung beenden">${ICON.close}</button></div><p>${st.p}</p>
      <div class="row"><span class="step">Schritt ${c.s.tutorial.step + 1} von ${TUT.length}</span>${st.where === 'hub' && c.s.tutorial.step === 0 ? '<button class="aa-btn" data-t="tpl">Vorlage «Lerche» laden</button>' : ''}${st.next || st.last ? `<button class="aa-btn pri" data-t="next">${st.last ? 'Fertig' : 'Weiter'}</button>` : ''}</div>`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'skip') { c.s.tutorial.done = true; el.remove(); saveGame(true); return; }
      if (b.dataset.t === 'tpl') { const d = buildTemplate('lerche'); openEditor(d); c.s.tutorial.step = 9; tutShow(); return; }
      c.s.tutorial.step++;
      if (st.last) c.s.tutorial.done = true;
      tutShow();
    };
  }
  function tutCheck() {
    const c = G.career;
    if (!c || c.free || c.s.tutorial.done) return;
    const st = TUT[c.s.tutorial.step];
    if (st && st.done && st.done()) { c.s.tutorial.step++; sound.play('click'); if (st.last) c.s.tutorial.done = true; }
    tutShow();
  }

  // ---------- resize and loop ----------
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const Q = QUALITY[set.quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pixel));
    renderer.setSize(w, h, false);
    if (G.editor) G.editor.resize(w, h);
    if (G.flight) { G.flight.camera.aspect = w / h; G.flight.camera.updateProjectionMatrix(); }
    hud.resize(w, h);
    if (G.mapOpen) G.mapDraw?.();
  }
  const ro = new ResizeObserver(() => { if (alive) resize(); });
  ro.observe(root);

  let last = performance.now(), fpsT = 0, frames = 0, tutT = 0, autoT = 0;
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const real = (now - last) / 1000;
    const dt = Math.min(0.1, real);
    last = now;
    frames++; fpsT += real;
    if (fpsT > 0.5) { G.fps = frames / fpsT; frames = 0; fpsT = 0; }
    if (document.hidden) return;
    if (G.mode === 'flight' && G.flight) {
      const f = G.flight;
      const u = input.update(dt);
      if (G.touch && set.touch) { u.roll = clampN(u.roll + G.touch.x); u.pitch = clampN(u.pitch + G.touch.y); u.brake = Math.max(u.brake, G.touch.brake); }
      if (input.camZoom) { f.camDist = Math.max(0.4, Math.min(4, f.camDist * Math.exp(input.camZoom * 0.001))); input.camZoom = 0; }
      u.lookDX = look.dx; u.lookDY = look.dy; u.dragging = look.drag; look.dx = 0; look.dy = 0;
      if (!modal && !G.mapOpen) f.frame(dt, u);
      else if (G.mapOpen && !modal) { f.paused = false; f.frame(dt, u); }
      // the time of day moves on
      if (set.timeFlow && !f.paused) { G.career.s.time = (G.career.s.time + (dt / 120) * set.timeFlow) % 24; G.world.timeAcc = (G.world.timeAcc || 0) + dt; if (G.world.timeAcc > 2) { G.world.timeAcc = 0; G.world.setTime(G.career.s.time); } }
      G.world.update(dt, f.camera, f.craftObj.position);
      G.world.windsocks(f.windAt(f.craft.pos.x, f.craft.pos.y, f.craft.pos.z, { x: 0, y: 0, z: 0 }));
      renderer.toneMappingExposure = G.world.exposure || 0.65;
      renderer.render(G.world.scene, f.camera);
      hud.draw(f.hudState(f.camera, root.clientWidth, root.clientHeight), G.mapImg);
      updateFlightUI(dt);
      if (G.mapOpen) { G.mapT = (G.mapT || 0) + dt; if (G.mapT > 0.5) { G.mapT = 0; G.mapDraw?.(); } }
      tutT += dt; if (tutT > 0.5) { tutT = 0; tutCheck(); }
      autoT += dt; if (autoT > 60) { autoT = 0; saveGame(true); }
    } else if (G.editor) {
      if (G.mode === 'title' || G.mode === 'hub') G.editor.cam.want.yaw += dt * 0.08;
      G.editor.frame(dt);
      renderer.toneMappingExposure = 1.0;
      renderer.render(G.editor.scene, G.editor.camera);
      if (G.mode === 'editor') { tutT += dt; if (tutT > 0.5) { tutT = 0; tutCheck(); } }
    }
  }

  // ---------- start ----------
  function boot() {
    profile.load?.();
    lb.init?.();
    ensureEditor();
    resize();
    // icons for the catalogue in the background
    setTimeout(() => { try { G.editor.ensureIcons(); } catch (e) { console.warn(e); } }, 50);
    titleScreen();
    $('aa-loading').hidden = true;
    raf = requestAnimationFrame(frame);
    // build the terrain while the player is in the menus
    setTimeout(() => ensureWorld().catch((e) => console.error(e)), 600);
    if (ctx.intent === 'sandbox') { loadMode('sandbox'); openHub(); }
  }
  setTimeout(() => {
    try { boot(); }
    catch (err) {
      console.error(err);
      $('aa-load-t').textContent = 'Aircraft Assembly konnte nicht gestartet werden. Lade die Seite neu und versuch es nochmal.';
    }
  }, 30);

  on(document, 'visibilitychange', () => { if (document.hidden && G.career) saveGame(true); });
  on(window, 'keydown', (e) => {
    if (!isActive()) return;
    if (modal && e.code === 'Escape' && !e.defaultPrevented && !modal.querySelector('.wait')) {
      // Esc closes dialogs; in flight it also ends the pause
      e.preventDefault();
      closeModal();
      if (G.flight) { G.flight.paused = false; sound.pauseFlight(false); canvas.focus(); }
      return;
    }
    if (modal) return;
    if (e.code === 'Escape' && G.mode === 'hub') { e.preventDefault(); hubMenu(); }
  });

  // hooks for tests in the console
  const dev = { G, set, renderer, startFlight, openHub, openEditor, titleScreen, saveGame, loadMode, analyze, buildTemplate, flightAction, endFlight, get flight() { return G.flight; } };
  window.__aircraft = dev;

  return {
    unmount() {
      theme.release();
      if (G.flight) { try { endFlight(false, true); } catch { /* ignore */ } }
      if (G.career) saveGame(true);
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      input.dispose();
      unlockKeys();
      sound.close();
      G.flight?.dispose();
      G.editor?.dispose();
      G.world?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('aa');
      if (window.__aircraft === dev) delete window.__aircraft;
    },
  };

  function loadSettings() {
    try { const r = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); if (r && typeof r === 'object') return { ...DEF, ...r }; } catch { /* blocked */ }
    return { ...DEF };
  }
}

export { PARTS, TECH, FUEL_PRICE, POI, renderIcons };
