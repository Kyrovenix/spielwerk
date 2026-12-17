// Bridge Engineer: build bridges in a 2D side view, test them in a 3D world with real structural
// physics, improve them. mount() builds the game into a container of the site, unmount() removes
// it with everything it started.
// Modules: materials/vehicles (data), model (construction, terrain, editing), sim (physics),
// levels/solutions, editor (2D build mode), world/render3d/camera (3D), audio, save, ui.
import * as THREE from 'three';
import { MATERIALS, MAT_ORDER, matInfo, compLimit, XBEAM, BRACE } from './materials.js';
import { VEHICLES, VEHICLE_ORDER, totalMass, vehicleLength } from './vehicles.js';
import { Builder, Design, Terrain, JOINT_NAMES, JOINT_INFO, GROUPS, isAnchor, clampExt } from './model.js';
import { Sim, STEP } from './sim.js';
import { LEVELS, LEVEL, CHAPTERS, levelsOf, nextLevel, SANDBOX, SANDBOX_BY } from './levels.js';
import { SOLUTIONS, buildDesign } from './solutions.js';
import { Editor, BUILD_TOOLS } from './editor.js';
import { World, QUALITY } from './world.js';
import { BridgeView } from './render3d.js';
import { SimCamera } from './camera.js';
import { Sound } from './audio.js';
import * as store from './save.js';
import { css as CSS, ICON, esc, fmt, fmtFr, fmtKN, fmtT, pct, matSwatch } from './ui.js';
import { stressCss, biomeOf, timeOf } from './palette.js';
import { lb, profile } from '../../shared/net.js';
import { useTheme } from '../../shared/ui/theme.js';

const TOOL_NAMES = { joint: 'Gelenke', move: 'Verschieben', select: 'Auswahl', erase: 'Löschen' };
const BUILD_MODES = {
  single: ['Stab', 'Ein Stab pro Zug, höchstens so lang, wie das Material erlaubt.'],
  chain: ['Kette', 'Ziehe beliebig weit: Die Linie wird automatisch in Stäbe geteilt. So entsteht die ganze Strasse in einem Zug.'],
  truss: ['Fachwerk ▲', 'Ziehe entlang der Fahrbahn: Darüber entstehen Dreiecke mit einem Obergurt. Vorhandene Knoten werden genutzt.'],
  trussDown: ['Fachwerk ▼', 'Ziehe entlang der Fahrbahn: Darunter entstehen Dreiecke mit einem Untergurt. Vorhandene Knoten werden genutzt.'],
};
const MODE_TEXT = {
  tension: ['Zug', 'Der Stab wurde auseinandergerissen. Ein stärkeres Material, ein zweiter Lastweg oder ein höheres Fachwerk verringern den Zug.'],
  crush: ['Druck', 'Der Stab wurde zerdrückt. Stahl oder Beton tragen mehr Druck, ein höheres Fachwerk verteilt die Kraft.'],
  buckle: ['Knicken', 'Lange Druckstäbe knicken aus. Baue sie kürzer (mit einem Zwischenknoten) oder aus Stahl.'],
  bend: ['Biegung im Feld', 'Die Achsen haben die Fahrbahn zwischen zwei Knoten zu stark gebogen. Teile das Feld (lang drücken oder Rechtsklick auf die Fahrbahn: «Stab teilen») oder nimm die verstärkte Strasse. Ein stärkeres Fachwerk hilft hier kaum.'],
  enda: ['Biegung am Knoten', 'Am Knoten wirkte ein zu grosses Biegemoment. Dreiecke statt Rechtecke leiten Kräfte als Zug und Druck weiter.'],
  endb: ['Biegung am Knoten', 'Am Knoten wirkte ein zu grosses Biegemoment. Dreiecke statt Rechtecke leiten Kräfte als Zug und Druck weiter.'],
};

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  const on = (el, t, f, o = {}) => el.addEventListener(t, f, { ...o, signal });
  let alive = true, raf = 0;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('be');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffd23a', accentInk: '#201800' });
  root.innerHTML = `<canvas class="be-gl" tabindex="0"></canvas><canvas class="be-2d" tabindex="0" hidden></canvas>
    <div class="be-ui"></div><div class="be-toasts"></div>
    <div class="be-loading"><div><div class="be-spin"></div><b class="be-disp" style="font-size:30px">Bridge Engineer</b><span class="dim">Wird geladen …</span></div></div>`;
  const $ = (s) => root.querySelector(s);
  const glCanvas = $('.be-gl'), c2d = $('.be-2d'), ui = $('.be-ui');
  const isActive = () => alive && (!ctx.isActive || ctx.isActive());

  // ---------- data ----------
  const loaded = store.load();
  const D = loaded.data, S = D.settings;
  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const smallScreen = Math.min(screen.width, screen.height) < 600;
  if (!S.quality) S.quality = coarse ? (smallScreen ? 'low' : 'medium') : 'high';
  let saveT = 0;
  const persist = (now) => { clearTimeout(saveT); if (now) store.save(D); else saveT = setTimeout(() => store.save(D), 600); };
  let lastPointer = coarse ? 'touch' : 'mouse';
  on(root, 'pointerdown', (e) => { lastPointer = e.pointerType === 'mouse' ? 'mouse' : 'touch'; sound.resume(); ctx.activate?.(); }, { capture: true });

  // ---------- renderer and helpers ----------
  let Q = QUALITY[S.quality];
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: Q.aa, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !!Q.shadow;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);
  const simCam = new SimCamera(camera, glCanvas);
  const sound = new Sound();
  sound.setVolume(S.vol);

  const G = { mode: 'loading', level: null, b: null, sim: null, view: null, world: null, worldKey: null, acc: 0, paused: false, stress: S.stressDefault, sandbox: null, result: null, time: 0, intro: false, follow: 0 };
  let modal = null, ctxMenu = null;

  function toast(text, kind = '', ms = 2800) {
    if (!text) return;
    const box = $('.be-toasts');
    const el = document.createElement('div');
    el.className = 'be-toast ' + kind;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, ms);
  }
  function openModal(html, cls = '') {
    closeModal();
    const el = document.createElement('div');
    el.className = 'be-modal';
    el.innerHTML = `<div class="be-dialog be-panel ${cls}" role="dialog">${html}</div>`;
    root.appendChild(el);
    modal = el;
    on(el, 'pointerdown', (e) => { if (e.target === el && !el.dataset.sticky) closeModal(); });
    return el.firstElementChild;
  }
  function closeModal() { if (modal) { modal.remove(); modal = null; } }
  function confirmBox(title, text, ok, fn) {
    const d = openModal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="be-row end"><button class="be-btn" data-x="no">Abbrechen</button><button class="be-btn pri" data-x="yes">${esc(ok)}</button></div>`);
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (!b) return; closeModal(); if (b.dataset.x === 'yes') fn(); });
  }
  const stars = (n, max = 3) => `<span class="be-stars">${Array.from({ length: max }, (_, i) => ICON.star.replace('<svg', `<svg class="${i < n ? 'on' : ''}"`)).join('')}</span>`;

  // ---------- editor ----------
  const editor = new Editor(c2d, {
    coarse: () => lastPointer === 'touch',
    settings: () => ({ grid: S.grid, gridSize: S.gridSize, loupe: S.loupe }),
    insets: editorInsets,
    toast: (t, k) => toast(t, k),
    onChange: designChanged,
    onSelection: renderSelBar,
    onContext: openContext,
    sound: (k, a) => sound.play(k, a),
  });
  function editorInsets() {
    const r = root.getBoundingClientRect();
    const top = $('.be-top')?.getBoundingClientRect(), tools = $('.be-tools')?.getBoundingClientRect();
    const ins = { left: 12, right: 12, top: top ? top.bottom - r.top + 6 : 60, bottom: 12 };
    if (tools) { if (tools.height > tools.width) ins.left = tools.right - r.left + 8; else ins.bottom = r.bottom - tools.top + 8; }
    const modes = $('.be-modes:not([hidden])')?.getBoundingClientRect();
    if (modes && modes.height) { if (tools && tools.height > tools.width) ins.top = Math.max(ins.top, modes.bottom - r.top + 6); else ins.bottom = Math.max(ins.bottom, r.bottom - modes.top + 8); }
    return ins;
  }

  // ---------- 3D world ----------
  function ensureWorld(level) {
    const key = `${level.id}|${S.quality}`;
    if (G.world && G.worldKey === key) return G.world;
    G.world?.dispose();
    G.world = new World(renderer, S.quality).build(level, G.terrain && G.level === level ? G.terrain : new Terrain(level));
    G.worldKey = key;
    return G.world;
  }
  function disposeView() {
    G.view?.dispose(); G.view = null;
    G.sim = null;
    sound.stopAll();
  }

  // ---------- title screen with a bridge in action ----------
  function titleScreen() {
    G.mode = 'title';
    closeModal(); closeContext();
    disposeView();
    c2d.hidden = true; glCanvas.hidden = false;
    const L = LEVEL['3-1'];
    G.level = null;
    const world = ensureWorld(L);
    const startDemo = () => {
      G.view?.dispose();
      const b = buildDesign(L, SOLUTIONS['3-1']());
      G.sim = new Sim(L, b.d, { terrain: new Terrain(L) });
      G.view = new BridgeView(world.scene, G.sim, Q);
      G.demoT = 0;
    };
    startDemo();
    G.restartDemo = startDemo;
    simCam.setBounds({ x0: -2, x1: 42, y0: -4, y1: 12 });
    simCam.setMode('overview');
    simCam.want.yaw = 0.9; simCam.want.dist = 54; simCam.want.pitch = 0.18;
    simCam.snap();
    const t = store.totals(D);
    const last = LEVELS.find((l, i) => store.unlocked(D, i) && !D.levels[l.id]?.done) || null;
    ui.innerHTML = `<div class="be-screen be-title"><div class="be-shade"></div>
      <div style="position:relative;display:grid;gap:14px">
        <div class="be-logo be-disp">Bridge<span>Engineer</span></div>
        <p>Konstruiere Brücken in der Seitenansicht und schick Autos, Busse und Schwertransporte darüber. Die Physik rechnet jede Kraft in jedem Stab.</p>
        <div class="be-title-row">
          ${last ? `<button class="be-btn big pri" data-a="cont">${ICON.play}<span>${D.levels[LEVELS[0].id] ? 'Weiter' : 'Spielen'}: ${esc(last.id)} ${esc(last.name)}</span></button>` : ''}
          <button class="be-btn big ${last ? '' : 'pri'}" data-a="levels">${ICON.flag}<span>Levels</span></button>
          <button class="be-btn big" data-a="sandbox">${ICON.sandbox}<span>Sandbox</span></button>
          <button class="be-btn big" data-a="mats">${ICON.book}<span>Materialien</span></button>
          <button class="be-ib" data-a="settings" aria-label="Einstellungen">${ICON.gear}</button>
        </div>
        <div class="be-title-row"><span class="be-prog">${ICON.star}<span><b class="num">${t.stars}</b> / ${t.max} Sterne</span><span><b class="num">${t.done}</b> / ${t.levels} Levels</span></span>
          <button class="be-btn" data-a="lib">${ICON.back}<span>Zur Spielebibliothek</span></button></div>
      </div></div>`;
    ui.querySelector('.be-title').addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      sound.play('click');
      if (a === 'cont') openLevel(last);
      if (a === 'levels') levelScreen();
      if (a === 'sandbox') sandboxScreen();
      if (a === 'mats') materialsDialog();
      if (a === 'settings') settingsDialog();
      if (a === 'lib') location.hash = '';
    });
  }

  // ---------- level selection ----------
  let chapterSel = null;
  function levelScreen(ch) {
    G.mode = 'levels';
    closeModal(); closeContext(); disposeView();
    c2d.hidden = true; glCanvas.hidden = true;
    if (ch) chapterSel = ch;
    if (!chapterSel) { const i = LEVELS.findIndex((l, k) => store.unlocked(D, k) && !D.levels[l.id]?.done); chapterSel = i >= 0 ? LEVELS[i].ch : 1; }
    const t = store.totals(D);
    const chaps = CHAPTERS.map((c) => {
      const ls = levelsOf(c.n), got = ls.reduce((s, l) => s + (D.levels[l.id]?.stars || 0), 0);
      const open = store.chapterUnlocked(D, c.n);
      return `<button class="be-chap" data-ch="${c.n}" aria-pressed="${c.n === chapterSel}" ${open ? '' : 'disabled'}><span>Kapitel ${c.n}</span><b>${esc(c.name)}</b><span>${open ? `${ICON.star.replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px;color:#ffd23a;fill:#ffd23a"')} ${got}/${ls.length * 3}` : `${ICON.lock.replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px"')} gesperrt`}</span></button>`;
    }).join('');
    const C = CHAPTERS[chapterSel - 1];
    const cards = levelsOf(chapterSel).map((L) => {
      const i = LEVELS.indexOf(L), open = store.unlocked(D, i), r = D.levels[L.id];
      return `<button class="be-lv ${open ? '' : 'locked'}" data-l="${L.id}" ${open ? '' : 'disabled'}>
        <span class="be-n">${esc(L.id)}</span><b>${esc(L.name)}</b>
        <small>${open ? `${esc(biomeOf(L).name)} · ${(L.vehicles || []).map((v) => VEHICLES[v.type].short).filter((v, k, a) => a.indexOf(v) === k).join(', ')}` : 'Zuerst das Level davor schaffen'}</small>
        ${open ? `${stars(r?.stars || 0)}<small class="num">${r?.bestCost != null ? `Bestwert ${fmtFr(r.bestCost)}` : `Budget ${fmtFr(L.budget)}`}${r?.attempts ? ` · ${r.attempts} Tests` : ''}</small>` : ICON.lock}
      </button>`;
    }).join('');
    ui.innerHTML = `<div class="be-screen be-levels">
      <div class="be-head"><button class="be-ib" data-a="back" aria-label="Zurück">${ICON.back}</button><h2 class="be-disp">Levels</h2><span class="be-prog">${ICON.star} <b class="num">${t.stars}</b>/${t.max}</span></div>
      <div class="be-chaps">${chaps}</div>
      <p class="be-chap-desc">${esc(C.desc)}</p>
      <div class="be-grid">${cards}</div>
    </div>`;
    const sc = ui.querySelector('.be-levels');
    sc.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      sound.play('click');
      if (b.dataset.a === 'back') titleScreen();
      else if (b.dataset.ch) levelScreen(+b.dataset.ch);
      else if (b.dataset.l) openLevel(LEVEL[b.dataset.l]);
    });
  }

  // ---------- build mode ----------
  function openLevel(L, sandbox) {
    closeModal(); closeContext(); disposeView();
    G.mode = 'build';
    G.level = L;
    G.sandbox = sandbox || null;
    G.terrain = new Terrain(L);
    let design = new Design();
    const src = sandbox ? sandbox.design : D.levels[L.id]?.wip;
    if (src) design = Design.from(src);
    G.b = new Builder(L, design, { terrain: G.terrain, free: !!sandbox });
    // drop parts that do not fit this level (old saves)
    for (const bm of [...G.b.d.beams.values()]) { const p = G.b.pos(bm.a), q = G.b.pos(bm.b); if (!p || !q) G.b.d.beams.delete(bm.id); }
    G.b.prune();
    G.b.onChange = null;
    renderBuildUI();
    c2d.hidden = false; glCanvas.hidden = true;
    resize();
    editor.setLevel(L, G.b);
    editor.mode = S.buildMode || 'single'; editor.sym = !!S.sym;
    const allowed = toolsFor();
    if (!allowed.includes(editor.tool)) editor.setTool(allowed[0]);
    renderTools();
    designChanged(true);
    requestAnimationFrame(() => { resize(); editor.fit(); });
    // the 3D world is built in the background while the player plans
    setTimeout(() => { if (G.mode === 'build' && G.level === L) { try { ensureWorld(L); } catch (e) { console.warn(e); } } }, 250);
    if (!sandbox && (!D.levels[L.id]?.attempts || S.help) && !G.introShown?.[L.id]) { (G.introShown ||= {})[L.id] = true; introDialog(); }
  }
  const toolsFor = () => [...BUILD_TOOLS.filter((t) => G.b.allowed(t)), ...(G.b.joints() ? ['joint'] : []), 'move', 'select', 'erase'];

  function renderBuildUI() {
    const L = G.level, sb = G.sandbox;
    ui.innerHTML = `
      <div class="be-top">
        <button class="be-ib be-panel" data-a="menu" aria-label="Menü">${ICON.menu}</button>
        <div class="be-lvname be-panel"><b>${sb ? 'Sandbox' : `${esc(L.id)} ${esc(L.name)}`}</b><span>${sb ? esc(L.name) : esc(biomeOf(L).name + ' · ' + timeOf(L).name)}</span></div>
        <div class="be-budget be-panel" data-a="cost"><div class="be-row"><span id="be-cost">Fr. 0</span><span class="dim" id="be-bud">${sb ? 'Sandbox' : fmtFr(L.budget)}</span></div><div class="be-meter" ${sb ? 'hidden' : ''}><i id="be-mbar" style="width:0%"></i></div></div>
        <div class="be-spacer"></div>
        <div class="be-group be-panel">
          <button class="be-ib" data-a="undo" aria-label="Rückgängig" title="Rückgängig (Strg+Z)">${ICON.undo}</button>
          <button class="be-ib" data-a="redo" aria-label="Wiederherstellen" title="Wiederherstellen (Strg+Y)">${ICON.redo}</button>
          <button class="be-ib be-hide-s" data-a="grid" aria-label="Raster" title="Raster (G)">${ICON.grid}</button>
          <button class="be-ib be-hide-s" data-a="fit" aria-label="Ansicht anpassen" title="Ansicht anpassen (F)">${ICON.fit}</button>
          ${G.lastRun ? `<button class="be-ib" data-a="run" aria-label="Belastung vom letzten Test" title="Belastung vom letzten Test">${ICON.stress}</button>` : ''}
        </div>
        <button class="be-btn pri big be-test" data-a="test" title="Testen (Leertaste)">${ICON.play}<span>Testen</span></button>
      </div>
      <div class="be-tools be-panel" role="toolbar" aria-label="Werkzeuge"></div>
      <div class="be-modes be-panel" role="toolbar" aria-label="Baumodus"></div>
      <div class="be-info be-panel" ${S.infoClosed !== false || root.clientWidth < 560 || root.clientHeight < 470 ? 'hidden' : ''}></div>
      <div class="be-selbar be-panel" hidden></div>`;
    ui.querySelector('.be-top').addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'menu') buildMenu();
      if (a === 'undo') { if (G.b.undo()) { editor.pruneSel(); editor.dirty = true; designChanged(); sound.play('undo'); } }
      if (a === 'redo') { if (G.b.redo()) { editor.pruneSel(); editor.dirty = true; designChanged(); sound.play('undo'); } }
      if (a === 'grid') { S.grid = !S.grid; persist(); editor.dirty = true; updateTop(); toast(S.grid ? `Raster ${fmt(S.gridSize, S.gridSize < 1 ? 2 : 0)} m` : 'Raster aus'); }
      if (a === 'fit') editor.fit();
      if (a === 'run') { editor.showRun = !editor.showRun; editor.dirty = true; updateTop(); }
      if (a === 'test') startTest();
      if (a === 'cost') costDialog();
    });
    ui.querySelector('.be-modes').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mode) setBuildMode(b.dataset.mode);
      else if (b.hasAttribute('data-sym')) toggleSym();
    });
    ui.querySelector('.be-tools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      // tapping the active tool again shows or hides its info card (it starts hidden on phones)
      if (b.dataset.t === editor.tool) { const box = ui.querySelector('.be-info'); box.hidden = !box.hidden; S.infoClosed = box.hidden; persist(); return; }
      setTool(b.dataset.t);
    });
    renderTools();
  }

  function setTool(t) {
    if (!toolsFor().includes(t)) return;
    editor.setTool(t);
    sound.play('tool');
    if (S.infoClosed && BUILD_TOOLS.includes(t)) { /* keep closed */ }
    renderTools();
  }

  function renderTools() {
    const box = ui.querySelector('.be-tools');
    if (!box) return;
    const list = toolsFor();
    let k = 0;
    const btn = (t) => {
      const m = MATERIALS[t];
      const key = m ? ++k : { joint: 'J', move: 'V', select: 'S', erase: 'X' }[t];
      return `<button class="be-tool" data-t="${t}" aria-pressed="${editor.tool === t}" title="${esc(m ? m.name : TOOL_NAMES[t])}">${m ? matSwatch(m) : ICON[t === 'select' ? 'select' : t]}<span>${esc(m ? (t === 'road2' ? 'Verstärkt' : m.name.replace('Stahlseil', 'Seil')) : t === 'move' ? 'Bewegen' : TOOL_NAMES[t])}</span><span class="be-key">${key}</span></button>`;
    };
    const mats = list.filter((t) => MATERIALS[t]), other = list.filter((t) => !MATERIALS[t]);
    box.innerHTML = mats.map(btn).join('') + '<hr>' + other.map(btn).join('');
    renderInfo();
    renderModes();
  }

  // build modes for the chosen material (single member, chain, truss) and symmetric building
  function renderModes() {
    const box = ui.querySelector('.be-modes');
    if (!box) return;
    const ms = editor.modesFor(), symOnly = editor.tool === 'erase';
    box.hidden = !ms.length && !symOnly;
    if (box.hidden) return;
    const cur = editor.bmode;
    box.innerHTML = ms.map((m) => `<button class="be-mode" data-mode="${m}" aria-pressed="${cur === m}" title="${esc(BUILD_MODES[m][1])} (B)">${ICON['m_' + m]}<span>${esc(BUILD_MODES[m][0])}</span></button>`).join('')
      + (ms.length ? '<span class="be-sep"></span>' : '')
      + `<button class="be-mode" data-sym aria-pressed="${editor.sym}" title="Symmetrisch: Was du baust oder löschst, passiert auch gespiegelt auf der anderen Seite (Y)">${ICON.m_sym}<span>Symmetrisch</span></button>`;
  }
  function setBuildMode(m) {
    if (!editor.modesFor().includes(m)) return;
    editor.mode = S.buildMode = m; editor.pending = null; persist();
    sound.play('tool');
    toast(BUILD_MODES[m][1], '', 4200);
    renderModes(); editor.dirty = true;
  }
  function toggleSym() {
    editor.sym = S.sym = !editor.sym; persist();
    sound.play('tool');
    toast(editor.sym ? 'Symmetrisch: Alles wird an der blauen Mittellinie gespiegelt.' : 'Symmetrisch aus', '', 3200);
    renderModes(); editor.dirty = true;
  }

  function renderInfo() {
    const box = ui.querySelector('.be-info');
    if (!box) return;
    const t = editor.tool, m = MATERIALS[t];
    if (m) {
      const i = matInfo(t, 3), long = compLimit(m, m.maxLen) / 1000;
      box.innerHTML = `<h4>${matSwatch(m)} ${esc(m.name)}<button data-a="close" aria-label="Schliessen">${ICON.close}</button></h4>
        <p>${esc(m.desc)}</p>
        <div class="be-kv">
          <span>Preis</span><span>${fmtFr(m.price)}/m${m.base ? ` + ${fmtFr(m.base)}` : ''}</span>
          <span>Gewicht</span><span>${fmt(m.mass)} kg/m</span>
          <span>Länge</span><span>bis ${fmt(m.maxLen)} m</span>
          <span>Zug</span><span>${fmt(i.T)} kN</span>
          <span>Druck</span><span>${m.C ? `${fmt(i.CL)} kN bei 3 m${long * 1000 < m.C - 1 ? `, ${fmt(Math.round(long))} kN bei ${fmt(m.maxLen)} m` : ''}` : 'keiner (hängt durch)'}</span>
          ${m.Mmax ? `<span>Biegung</span><span>${i.MS ? `${fmt(i.MS)} kNm im Feld, ${fmt(i.M)} kNm am Knoten` : `${fmt(i.M)} kNm`}</span>` : ''}
        </div>
        <p style="font-size:11.5px">Werte für das Trägerpaar beider Brückenseiten.</p>`;
    } else {
      const help = {
        joint: 'Tippe auf einen Knoten, um zwischen biegesteif, Gelenk und Trenngelenk zu wechseln. Trenngelenke lassen Klappen auseinanderfahren.',
        move: 'Ziehe einen Knoten an eine neue Stelle. Ausgewählte Teile bewegen sich gemeinsam. Auf freier Fläche verschiebst du die Ansicht.',
        select: 'Tippe Teile an oder ziehe ein Rechteck. Danach: kopieren, spiegeln, Material ändern oder löschen.',
        erase: 'Tippe auf einen Stab oder Knoten, oder wische darüber, um mehrere zu löschen.',
      }[t];
      box.innerHTML = `<h4>${ICON[t === 'select' ? 'select' : t]} ${esc(TOOL_NAMES[t])}<button data-a="close" aria-label="Schliessen">${ICON.close}</button></h4><p>${esc(help)}</p>`;
    }
    box.querySelector('[data-a=close]').onclick = () => { S.infoClosed = true; box.hidden = true; persist(); };
  }

  function updateTop() {
    if (G.mode !== 'build' || !G.b) return;
    const c = G.b.cost(), L = G.level;
    const el = $('#be-cost');
    if (el) {
      el.textContent = fmtFr(c.total);
      const bar = $('#be-mbar');
      if (bar && !G.sandbox) {
        const f = c.total / L.budget;
        bar.style.width = `${Math.min(100, f * 100)}%`;
        bar.parentElement.classList.toggle('over', f > 1);
        bar.parentElement.classList.toggle('near', f > 0.9 && f <= 1);
        el.classList.toggle('bad', f > 1);
      }
    }
    const u = ui.querySelector('[data-a=undo]'), r = ui.querySelector('[data-a=redo]');
    if (u) u.disabled = !G.b.undoStack.length;
    if (r) r.disabled = !G.b.redoStack.length;
    ui.querySelector('[data-a=grid]')?.classList.toggle('on', S.grid);
    ui.querySelector('[data-a=run]')?.classList.toggle('on', editor.showRun);
  }

  function designChanged(initial) {
    updateTop();
    renderSelBar();
    if (initial) return;
    const json = G.b.d.toJSON();
    if (G.sandbox) { G.sandbox.design = json; D.sandbox.last = { env: G.sandbox.env, vehicles: G.sandbox.vehicles, design: json }; }
    else store.levelRec(D, G.level.id).wip = json;
    persist();
  }

  // ---------- selection bar and context menu ----------
  function renderSelBar() {
    const bar = ui.querySelector('.be-selbar');
    if (!bar || G.mode !== 'build') return;
    const beams = [...editor.selBeams()], nodes = [...editor.sel.nodes];
    if (!beams.length && !nodes.length) { bar.hidden = true; return; }
    bar.hidden = false;
    const hyds = beams.map((id) => G.b.d.beams.get(id)).filter((b) => b?.hyd);
    const mats = BUILD_TOOLS.filter((t) => G.b.allowed(t));
    const h0 = hyds[0]?.hyd;
    bar.innerHTML = `<span class="be-cnt">${beams.length} ${beams.length === 1 ? 'Stab' : 'Stäbe'}</span>
      <button class="be-btn" data-a="dup">${ICON.copy}<span>Kopieren</span></button>
      <button class="be-btn" data-a="mirror">${ICON.mirror}<span>Spiegeln</span></button>
      <select class="be-btn" data-a="mat" aria-label="Material ändern"><option value="">Material …</option>${mats.map((m) => `<option value="${m}">${esc(MATERIALS[m].name)}</option>`).join('')}</select>
      <button class="be-btn danger" data-a="del">${ICON.trash}<span>Löschen</span></button>
      <button class="be-ib" data-a="clear" aria-label="Auswahl aufheben">${ICON.close}</button>
      ${h0 ? `<div class="be-hydset"><span class="be-eyebrow">Hydraulik</span><span class="be-seg">${GROUPS.map((g) => `<button data-g="${g}" aria-pressed="${h0.group === g}">${g}</button>`).join('')}</span>
        <input type="range" min="40" max="180" step="1" value="${Math.round(h0.ext * 100)}" data-a="ext" aria-label="Ausfahren auf"><b class="num" id="be-extv">${Math.round(h0.ext * 100)} %</b></div>` : ''}`;
    bar.onclick = (e) => {
      const b = e.target.closest('[data-a],[data-g]');
      if (!b) return;
      if (b.dataset.g) { G.b.begin(); for (const h of hyds) G.b.setHyd(h.id, { group: b.dataset.g }); G.b.commit(); designChanged(); renderSelBar(); editor.dirty = true; return; }
      const a = b.dataset.a;
      if (a === 'dup') editor.duplicateSelection();
      if (a === 'mirror') editor.mirrorSelection();
      if (a === 'del') { editor.deleteSelection(); sound.play('remove'); }
      if (a === 'clear') editor.clearSel();
    };
    const sel = bar.querySelector('[data-a=mat]');
    sel.onchange = () => {
      if (!sel.value) return;
      G.b.begin();
      const r = G.b.setMat(beams, sel.value);
      G.b.commit();
      if (r.error && !r.n) toast(r.error, 'bad'); else { toast(`${r.n} ${r.n === 1 ? 'Stab' : 'Stäbe'}: ${MATERIALS[sel.value].name}`); sound.play('place', sel.value); }
      editor.changed();
    };
    const rng = bar.querySelector('[data-a=ext]');
    if (rng) {
      rng.oninput = () => { $('#be-extv').textContent = `${rng.value} %`; };
      rng.onchange = () => { G.b.begin(); for (const h of hyds) G.b.setHyd(h.id, { ext: +rng.value / 100 }); G.b.commit(); designChanged(); editor.dirty = true; };
    }
  }

  function closeContext() { ctxMenu?.remove(); ctxMenu = null; }
  function openContext(info) {
    closeContext();
    const el = document.createElement('div');
    el.className = 'be-ctx be-panel';
    const items = [];
    if (info.node) {
      const anchor = isAnchor(info.node), n = G.b.d.nodes.get(info.node);
      items.push(`<span class="be-eyebrow">${anchor ? 'Ankerpunkt' : 'Knoten'}</span>`);
      if (!anchor && G.b.joints()) for (const j of ['rigid', 'hinge', 'split', 'splitR']) items.push(`<button data-j="${j}">${n.joint === j ? ICON.check : '<svg></svg>'}${esc(JOINT_NAMES[j])}</button>`);
      items.push(`<button data-a="from">${ICON.build}Hier bauen</button>`);
      items.push(`<button data-a="selnode">${ICON.select}Auswählen</button>`);
      if (!anchor) items.push(`<button data-a="delnode">${ICON.trash}Knoten löschen</button>`);
    } else {
      const bm = G.b.d.beams.get(info.beam);
      if (!bm) return;
      const L = G.b.len(bm);
      items.push(`<span class="be-eyebrow">${esc(MATERIALS[bm.mat].name)} · ${fmt(L, 2)} m · ${fmtFr(MATERIALS[bm.mat].price * L + (MATERIALS[bm.mat].base || 0))}</span>`);
      for (const m of BUILD_TOOLS.filter((t) => G.b.allowed(t) && t !== bm.mat)) items.push(`<button data-m="${m}">${matSwatch(MATERIALS[m])}${esc(MATERIALS[m].name)}</button>`);
      if (bm.hyd) items.push(`<button data-a="selbeam">${ICON.hyd}Hydraulik einstellen</button>`);
      else items.push(`<button data-a="selbeam">${ICON.select}Auswählen</button>`);
      if (!bm.hyd && L >= 0.8) items.push(`<button data-a="split">${ICON.m_chain}Stab teilen</button>`);
      items.push(`<button data-a="delbeam">${ICON.trash}Stab löschen</button>`);
    }
    el.innerHTML = items.join('');
    root.appendChild(el);
    const r = root.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(6, Math.min(r.width - w - 6, info.sx + 10))}px`;
    el.style.top = `${Math.max(6, Math.min(r.height - h - 6, info.sy + 10))}px`;
    ctxMenu = el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      closeContext();
      G.b.begin();
      if (b.dataset.j) { G.b.setJoint(info.node, b.dataset.j); toast(JOINT_INFO[b.dataset.j], '', 4200); sound.play('joint'); }
      if (b.dataset.m) { const res = G.b.setMat([info.beam], b.dataset.m); if (res.error && !res.n) toast(res.error, 'bad'); else sound.play('place', b.dataset.m); }
      const a = b.dataset.a;
      if (a === 'delnode') { G.b.removeNode(info.node); sound.play('remove'); }
      if (a === 'delbeam') { for (const id of editor.withMirror([info.beam])) G.b.removeBeam(id); sound.play('remove'); }
      if (a === 'split') {
        const ids = editor.withMirror([info.beam]);
        let err = null;
        for (const id of ids) { const r = G.b.splitBeam(id); if (r.error) err = err || r.error; }
        if (err && ids.length === 1) toast(err, 'bad'); else { sound.play('place', G.b.d.beams.get(info.beam)?.mat || 'road'); toast('Geteilt: In der Mitte sitzt jetzt ein neuer Knoten.', 'good'); }
      }
      G.b.commit();
      if (a === 'from') { if (!BUILD_TOOLS.includes(editor.tool)) setTool(toolsFor()[0]); editor.pending = info.node; editor.dirty = true; }
      if (a === 'selnode') { editor.setTool(editor.tool === 'move' ? 'move' : 'select'); renderTools(); editor.selectIds([info.node], []); }
      if (a === 'selbeam') { editor.setTool(editor.tool === 'move' ? 'move' : 'select'); renderTools(); editor.selectIds([], [info.beam]); }
      editor.changed();
    });
  }
  on(root, 'pointerdown', (e) => { if (ctxMenu && !ctxMenu.contains(e.target)) closeContext(); }, { capture: true });

  // ---------- dialogs of the build mode ----------
  function introDialog() {
    const L = G.level;
    const vs = (L.vehicles || []).map((v) => VEHICLES[v.type]);
    const total = vs.reduce((s, v) => s + v.bodies.reduce((a, b) => a + b.mass, 0), 0);
    const rules = [];
    if (L.ships) rules.push(`${ICON.ship}<span>${L.ships.length > 1 ? `${L.ships.length} Schiffe fahren` : 'Ein Schiff fährt'} unter der Brücke durch. Die markierte Durchfahrt muss dann frei sein.</span>`);
    if (L.phases) rules.push(`${ICON.hyd}<span>Hydraulik der Gruppe A fährt nach Fahrplan aus und wieder ein.</span>`);
    if (L.stops) rules.push(`${ICON.flag}<span>${L.stops.some((s) => s.closed) ? 'Eine Ampel hält den Verkehr an, bis die Brücke geschlossen ist.' : 'Fahrzeuge halten an der markierten Stelle an.'}</span>`);
    if (L.noGo) rules.push(`${ICON.close}<span>${esc(L.noGo.map((z) => z.label).join(', '))}: Dieser Bereich darf nie berührt werden.</span>`);
    if (L.ice) rules.push(`${ICON.info}<span>Glatteis: Die Räder greifen nur schwach.</span>`);
    if (L.hydMax) rules.push(`${ICON.hyd}<span>Hydraulik höchstens ${fmt(L.hydMax / 1000)} kN und langsam.</span>`);
    if (L.gapOk) rules.push(`${ICON.info}<span>Die Fahrbahn darf eine Lücke haben.</span>`);
    const d = openModal(`<button class="be-ib be-x" data-a="close" aria-label="Schliessen">${ICON.close}</button>
      <span class="be-eyebrow">Kapitel ${L.ch} · ${esc(CHAPTERS[L.ch - 1].name)} · Level ${esc(L.id)}</span>
      <h3>${esc(L.name)}</h3>
      <p>${esc(L.task)}</p>
      <div class="be-facts">
        <div class="be-fact"><span>Spannweite</span><b class="num">${fmt(Math.abs(L.anchors[L.goal][0] - L.anchors[L.start][0]))} m</b></div>
        <div class="be-fact"><span>Budget</span><b class="num">${fmtFr(L.budget)}</b></div>
        <div class="be-fact"><span>Verkehr</span><b class="num">${vs.length} · ${fmtT(total)}</b></div>
      </div>
      <div class="be-chips">${vs.map((v) => `<span class="be-chip">${ICON.car}${esc(v.name)} · ${fmtT(v.bodies.reduce((a, b) => a + b.mass, 0))}</span>`).join('')}</div>
      <div class="be-chips">${L.materials.map((m) => `<span class="be-chip">${matSwatch(MATERIALS[m])}${esc(MATERIALS[m].name)}</span>`).join('')}${L.joints ? `<span class="be-chip">${ICON.joint}Gelenke</span>` : ''}</div>
      ${rules.length ? `<ul class="be-goals">${rules.map((r) => `<li>${r}</li>`).join('')}</ul>` : ''}
      <ul class="be-goals">
        <li>${stars(1)}<span>Alle Fahrzeuge erreichen das Ziel</span></li>
        <li>${stars(2)}<span>… und die Brücke kostet höchstens ${fmtFr(L.budget)}</span></li>
        <li>${stars(3)}<span>… höchstens ${fmtFr(L.star3)} und kein Bauteil bricht</span></li>
      </ul>
      <details class="be-hint"><summary style="cursor:pointer;font-weight:700">Tipp anzeigen</summary><p style="margin-top:6px">${esc(L.hint)}</p></details>
      <div class="be-row end"><button class="be-btn big pri" data-a="go">${ICON.build}<span>Bauen</span></button></div>`, 'wide');
    d.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'go' || a === 'close') { closeModal(); sound.play('click'); } });
  }

  function costDialog() {
    const c = G.b.cost();
    const rows = c.items.sort((a, b) => b.cost - a.cost).map((it) => `<tr><td>${matSwatch(MATERIALS[it.mat])} ${esc(MATERIALS[it.mat].name)}</td><td>${it.n}</td><td>${fmt(it.len, 1)} m</td><td>${fmtFr(it.cost)}</td></tr>`).join('');
    const d = openModal(`<h3>Kosten</h3>
      <table class="be-tab"><tr><th>Material</th><th>Stäbe</th><th>Länge</th><th>Kosten</th></tr>${rows || '<tr><td colspan="4">Noch nichts gebaut.</td></tr>'}
      ${c.xbeams ? `<tr><td>Querträger (automatisch)</td><td>${c.xbeams}</td><td>–</td><td>${fmtFr(c.xbeams * XBEAM.price)}</td></tr>` : ''}
      ${c.braces ? `<tr><td>Querverband oben (automatisch)</td><td>${c.braces}</td><td>–</td><td>${fmtFr(c.braces * BRACE.price)}</td></tr>` : ''}
      ${c.joints ? `<tr><td>Gelenke</td><td></td><td></td><td>${fmtFr(c.joints)}</td></tr>` : ''}
      <tr><td><b>Total</b></td><td></td><td></td><td><b>${fmtFr(c.total)}</b></td></tr></table>
      <p class="dim" style="font-size:13px">Jeder Stab der Seitenansicht steht zweimal in der Brücke: links und rechts der ${fmt(4.6, 1)} m breiten Fahrbahn. Querträger unter jedem Fahrbahnknoten verbinden beide Seiten. Sie wiegen ${fmt(XBEAM.mass)} kg und tragen nichts zur Festigkeit in der Seitenansicht bei.</p>
      <div class="be-row end"><button class="be-btn pri" data-a="ok">OK</button></div>`);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-a=ok]')) closeModal(); });
  }

  function buildMenu() {
    const L = G.level, sb = G.sandbox, rec = sb ? null : D.levels[L.id];
    const d = openModal(`<button class="be-ib be-x" data-a="close" aria-label="Schliessen">${ICON.close}</button><h3>Menü</h3>
      <div style="display:grid;gap:8px">
        ${sb ? `<button class="be-btn big" data-a="save">${ICON.save}<span>Speichern unter …</span></button>
          <button class="be-btn big" data-a="veh">${ICON.car}<span>Fahrzeuge wählen</span></button>
          <button class="be-btn big" data-a="sbx">${ICON.sandbox}<span>Sandbox-Übersicht</span></button>`
        : `<button class="be-btn big" data-a="task">${ICON.flag}<span>Auftrag anzeigen</span></button>
          ${rec?.solved ? `<button class="be-btn big" data-a="best">${ICON.star}<span>Beste Lösung laden (${fmtFr(rec.bestCost)})</span></button>` : ''}
          <button class="be-btn big" data-a="levels">${ICON.folder}<span>Levelauswahl</span></button>`}
        <button class="be-btn big" data-a="mats">${ICON.book}<span>Materialien</span></button>
        <button class="be-btn big" data-a="settings">${ICON.gear}<span>Einstellungen</span></button>
        <button class="be-btn big danger" data-a="clear">${ICON.trash}<span>Alles abreissen</span></button>
        <button class="be-btn big" data-a="title">${ICON.back}<span>Hauptmenü</span></button>
      </div>`);
    d.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      sound.play('click');
      closeModal();
      if (a === 'task') introDialog();
      if (a === 'best') { G.b.replace(Design.from(rec.solved)); editor.clearSel(); editor.changed(); toast('Beste Lösung geladen. Rückgängig mit Strg+Z.', 'good'); }
      if (a === 'levels') levelScreen(L.ch);
      if (a === 'mats') materialsDialog();
      if (a === 'settings') settingsDialog();
      if (a === 'clear') confirmBox('Alles abreissen?', 'Alle gebauten Teile werden entfernt. Mit «Rückgängig» holst du sie zurück.', 'Abreissen', () => { G.b.replace(new Design()); editor.clearSel(); editor.changed(); sound.play('remove'); });
      if (a === 'title') titleScreen();
      if (a === 'save') saveSlotDialog();
      if (a === 'veh') vehicleDialog(() => { G.level = sandboxLevel(G.sandbox); G.b.level = G.level; editor.level = G.level; editor.dirty = true; });
      if (a === 'sbx') sandboxScreen();
    });
  }

  // ---------- the test ----------
  function startTest() {
    if (G.mode !== 'build') return;
    closeContext();
    const issues = G.b.check();
    const errors = issues.filter((i) => !i.warn), warns = issues.filter((i) => i.warn);
    if (errors.length) {
      sound.play('error');
      const d = openModal(`<h3>Noch nicht bereit</h3>${errors.map((i) => `<div class="be-fail">${esc(i.text)}</div>`).join('')}${warns.map((i) => `<div class="be-hint">${esc(i.text)}</div>`).join('')}<div class="be-row end"><button class="be-btn pri" data-a="ok">Weiterbauen</button></div>`);
      d.addEventListener('click', (e) => { if (e.target.closest('[data-a=ok]')) closeModal(); });
      return;
    }
    if (warns.length && !G.skipWarn) {
      const d = openModal(`<h3>Hinweis</h3>${warns.map((i) => `<div class="be-hint">${esc(i.text)}</div>`).join('')}<div class="be-row end"><button class="be-btn" data-a="no">Weiterbauen</button><button class="be-btn pri" data-a="go">Trotzdem testen</button></div>`);
      d.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; closeModal(); if (a === 'go') { G.skipWarn = true; startTest(); G.skipWarn = false; } });
      return;
    }
    runSim(true);
  }

  function runSim(fromEditor) {
    const L = G.level;
    closeModal();
    disposeView();
    const world = ensureWorld(L);
    G.sim = new Sim(L, G.b.d.clone(), { terrain: G.terrain, manual: !!G.sandbox });
    G.view = new BridgeView(world.scene, G.sim, Q);
    G.view.stress = G.stress;
    G.view.showMarker = true;
    G.acc = 0; G.paused = false; G.result = null; G.resultT = null; G.creakT = 0; G.hornDone = {}; G.follow = 0;
    G.mode = 'sim';
    G.runCost = G.b.cost().total;
    c2d.hidden = true; glCanvas.hidden = false;
    resize();
    // the same framing as the editor, then a turn into the 3D view
    const xs = [...G.b.d.nodes.values()].map((n) => n.x).concat(L.anchors.map((a) => a[0]));
    const ys = [...G.b.d.nodes.values()].map((n) => n.y).concat(L.anchors.map((a) => a[1]));
    simCam.setBounds({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys, ...(L.water != null ? [L.water] : [])), y1: Math.max(...ys) });
    if (fromEditor) {
      const v = editor.view;
      simCam.matchEditor(v.cx, v.cy, editor.H / v.z);
      simCam.touched = false;
      G.turnT = 1.1;
      G.cut = 3.9;
    } else { simCam.setMode('overview'); G.turnT = 0; }
    simCam.mode = 'side';
    renderHUD();
    sound.play('start');
    ctx.onStart?.();
  }

  function renderHUD() {
    const sb = !!G.sandbox;
    ui.innerHTML = `<div class="be-hud">
      <div class="be-hud-top">
        <button class="be-btn be-panel" data-a="build" title="Zurück zum Bauen (Esc)">${ICON.build}<span>Bauen</span></button>
        <div class="be-stat be-panel"><span class="be-k">Zeit</span><span id="be-t">0,0 s</span><span class="be-k">Fahrzeuge</span><span id="be-veh">0/0</span></div>
        <div class="be-stat be-panel" data-a="stress" title="Belastungsanzeige (B)" style="cursor:pointer"><i class="be-dot" id="be-ud"></i><span class="be-k">Max. Belastung</span><span id="be-u">0 %</span><span class="be-k">Brüche</span><span id="be-br">0</span></div>
        <div class="be-spacer" style="flex:1"></div>
        <div class="be-group be-panel">
          <button class="be-ib" data-a="stress" aria-label="Belastung anzeigen" title="Belastung (B)">${ICON.stress}</button>
          <button class="be-ib" data-cam="overview" aria-label="Übersicht" title="Übersicht">${ICON.eye}</button>
          <button class="be-ib" data-cam="follow" aria-label="Fahrzeug folgen" title="Fahrzeug folgen (C)">${ICON.car}</button>
          <button class="be-ib" data-cam="side" aria-label="Seitenansicht" title="Seitenansicht">${ICON.side}</button>
        </div>
      </div>
      <div class="be-hud-bot">
        <div class="be-legend be-panel" ${G.stress ? '' : 'hidden'}><span>0 %</span><i></i><span>100 %</span></div>
        <div style="flex:1"></div>
        ${sb ? `<div class="be-group be-panel"><span class="be-eyebrow" style="align-self:center;padding:0 6px">Hydraulik</span>${GROUPS.map((g) => `<button class="be-ib" data-h="${g}" aria-pressed="false">${g}</button>`).join('')}</div>` : ''}
        <div class="be-group be-panel">
          <span class="be-seg">${[0.5, 1, 2].map((s) => `<button data-sp="${s}" aria-pressed="${S.speed === s}">${fmt(s, s < 1 ? 1 : 0)}×</button>`).join('')}</span>
          <button class="be-ib" data-a="pause" aria-label="Pause" title="Pause (Leertaste)">${ICON.pause}</button>
          <button class="be-ib" data-a="restart" aria-label="Neu starten" title="Neu starten (R)">${ICON.restart}</button>
        </div>
      </div>
    </div>`;
    const hud = ui.querySelector('.be-hud');
    hud.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a],[data-cam],[data-sp],[data-h]');
      if (!b) return;
      sound.play('click');
      if (b.dataset.cam) setCam(b.dataset.cam);
      if (b.dataset.sp) { S.speed = +b.dataset.sp; persist(); hud.querySelectorAll('[data-sp]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.sp === S.speed))); }
      if (b.dataset.h) { const g = b.dataset.h, onNow = !G.sim.groups[g]; G.sim.setGroup(g, onNow); b.classList.toggle('on', onNow); }
      const a = b.dataset.a;
      if (a === 'build') backToBuild();
      if (a === 'stress') toggleStress();
      if (a === 'pause') togglePause();
      if (a === 'restart') runSim(false);
    });
    updateHUDButtons();
  }
  function updateHUDButtons() {
    ui.querySelectorAll('[data-a=stress]').forEach((b) => b.classList?.toggle('on', G.stress));
    ui.querySelector('[data-a=pause]')?.classList.toggle('on', G.paused);
    const p = ui.querySelector('[data-a=pause]'); if (p) p.innerHTML = G.paused ? ICON.play : ICON.pause;
    ui.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('on', simCam.mode === b.dataset.cam));
    const lg = ui.querySelector('.be-legend'); if (lg) lg.hidden = !G.stress;
  }
  function toggleStress() { G.stress = !G.stress; if (G.view) G.view.stress = G.stress; updateHUDButtons(); }
  function togglePause() { G.paused = !G.paused; updateHUDButtons(); }
  function setCam(m) {
    if (m === 'follow') {
      const act = G.sim.vehicles.filter((v) => v.state !== 'queued' && v.state !== 'done');
      if (simCam.mode === 'follow' && act.length > 1) G.follow = (G.follow + 1) % act.length;
    }
    simCam.setMode(m);
    G.turnT = 0;
    updateHUDButtons();
  }

  let hudT = 0;
  function updateHUD(dt) {
    hudT += dt;
    if (hudT < 0.12) return;
    hudT = 0;
    const s = G.sim;
    if (!s) return;
    let u = 0;
    for (const b of s.beams) if (!b.broken && !b.piece && b.util > u) u = b.util;
    const arrived = s.vehicles.filter((v) => v.state === 'arrived' || v.state === 'done').length;
    const set = (id, t) => { const el = $(id); if (el && el.textContent !== t) el.textContent = t; };
    set('#be-t', `${fmt(s.t, 1)} s`);
    set('#be-veh', `${arrived}/${s.vehicles.length}`);
    set('#be-u', `${Math.round(u * 100)} % · Spitze ${Math.round(s.maxUtil * 100)} %`);
    set('#be-br', String(s.breaks));
    const dot = $('#be-ud'); if (dot) dot.style.setProperty('--c', stressCss(Math.min(1, u)));
    G.curU = u;
  }

  function handleEvents() {
    const s = G.sim;
    if (!s) return;
    const ev = s.events;
    let hydLevel = null;
    for (const e of ev) {
      if (G.mode === 'title') continue;
      switch (e.type) {
        case 'break':
          sound.play('break', e.mat);
          if (s.breaks === 1) banner('Bauteil gebrochen', 'bad');
          if (s.breaks === 6) sound.play('collapse');
          break;
        case 'arrive': sound.play('arrive'); break;
        case 'splash': sound.play('splash'); break;
        case 'crash': sound.play('impact', 6); break;
        case 'shipHit': sound.play('horn'); sound.play('collapse'); break;
        case 'lock': case 'unlock': sound.play('lock'); break;
        case 'hydStart': hydLevel = 1; break;
        case 'hydStop': if (hydLevel == null) hydLevel = s.beams.some((b) => b.hyd?.moving) ? 1 : 0; break;
        case 'success': banner('Geschafft!', 'good'); sound.play('success'); break;
        case 'fail': banner(e.code === 'time' ? 'Zeit abgelaufen' : 'Nicht geschafft', 'bad'); setTimeout(() => sound.play('fail'), 400); break;
        default: break;
      }
    }
    ev.length = 0;
    if (G.mode !== 'sim') return;
    if (hydLevel != null) sound.hydraulics(hydLevel);
    for (const sh of s.ships) if (s.t >= sh.t0 && !G.hornDone[sh.t0]) { G.hornDone[sh.t0] = true; sound.play('horn'); }
    // lamps of the traffic lights
    (G.level.stops || []).forEach((st, i) => G.world?.setLamp(i, s.t >= (st.until || 0) && (!st.closed || s.closed)));
    // creaking under high load
    G.creakT -= 1;
    if ((G.curU || 0) > 0.65 && Math.random() < (G.curU - 0.6) * 0.08) sound.play('creak', Math.min(1, G.curU));
  }

  function banner(text, kind) {
    const old = ui.querySelector('.be-banner'); old?.remove();
    const b = document.createElement('div');
    b.className = `be-banner be-panel ${kind}`;
    b.textContent = text;
    ui.querySelector('.be-hud')?.appendChild(b);
    setTimeout(() => b.remove(), 2200);
  }

  function engineSounds() {
    const s = G.sim;
    if (!s || G.mode !== 'sim') return;
    const st = G.level.anchors[G.level.start][0], go = G.level.anchors[G.level.goal][0];
    for (const v of s.vehicles) {
      if (v.state === 'queued' || v.state === 'done' || G.paused) { sound.stopEngine(v.idx); continue; }
      const p = v.parts[0], dx = s.x[p] - camera.position.x, dy = s.y[p] - camera.position.y, dz = -camera.position.z;
      const dist = Math.hypot(dx, dy, dz);
      const vol = Math.max(0, Math.min(1, 1.4 - dist / 90));
      const x = s.x[p];
      sound.engine(v.idx, v.type, { speed: Math.min(1, Math.abs(v.speed) / v.def.speed), load: Math.max(0, Math.min(1, v.F / (v.mass * 2.5))), vol, bridge: x > st && x < go });
    }
  }

  function showResult() {
    const s = G.sim, L = G.level, res = s.result(), cost = G.runCost;
    G.result = res;
    // peaks and first failure for the editor
    const peaks = new Map();
    for (const b of s.beams) if (!b.piece) peaks.set(b.id, Math.max(peaks.get(b.id) || 0, b.peak));
    const ff = res.firstFail;
    G.lastRun = { peaks, firstFail: ff ? { id: ff.id, label: `Zuerst gebrochen: ${(MODE_TEXT[ff.mode] || ['Bruch'])[0]}` } : null };
    if (G.sandbox) {
      const d = openModal(`<h3>${res.success ? 'Geschafft!' : 'Nicht geschafft'}</h3>${resultFacts(res, cost)}${res.success ? '' : failText(res)}
        <div class="be-row end"><button class="be-btn" data-a="again">${ICON.restart}<span>Nochmal</span></button><button class="be-btn pri" data-a="build">${ICON.build}<span>Bauen</span></button></div>`);
      modal.dataset.sticky = '1';
      d.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'build') backToBuild(); if (a === 'again') runSim(false); });
      return;
    }
    const rec = store.recordRun(D, L, res, cost, G.b.d.toJSON());
    persist(true);
    if (res.success) {
      const t = store.totals(D);
      lb.submitBe?.({ stars: t.stars, levels: t.done }, profile.name);
    }
    const next = nextLevel(L.id);
    const best = D.levels[L.id];
    const crit = [
      [res.success, 'Alle Fahrzeuge am Ziel'],
      [res.success && cost <= L.budget, `Innerhalb des Budgets (${fmtFr(L.budget)})`],
      [res.success && cost <= L.star3 && res.breaks === 0, `Höchstens ${fmtFr(L.star3)}, keine Schäden`],
    ];
    const d = openModal(`<h3 style="text-align:center">${res.success ? 'Geschafft!' : 'Nicht geschafft'}</h3>
      ${res.success ? `<div class="be-result-stars">${[0, 1, 2].map((i) => ICON.star.replace('<svg', `<svg class="${i < rec.stars ? 'on' : ''}" style="animation-delay:${0.15 + i * 0.25}s"`)).join('')}</div>` : ''}
      ${resultFacts(res, cost)}
      <ul class="be-goals">${crit.map(([ok, t]) => `<li>${ok ? `<span class="good">${ICON.check}</span>` : `<span class="dim">${ICON.close}</span>`}<span>${esc(t)}</span></li>`).join('')}</ul>
      ${res.success ? (rec.newBest ? '<div class="be-hint">Neuer Bestwert für dieses Level.</div>' : best?.bestCost != null && best.bestCost < cost ? `<p class="dim">Dein Bestwert: ${fmtFr(best.bestCost)}</p>` : '') : failText(res)}
      <div class="be-row end">
        <button class="be-btn" data-a="again">${ICON.restart}<span>Nochmal ansehen</span></button>
        <button class="be-btn ${res.success ? '' : 'pri'}" data-a="build">${ICON.build}<span>${res.success ? 'Verbessern' : 'Zurück zum Bauen'}</span></button>
        ${res.success && next ? `<button class="be-btn pri" data-a="next">${ICON.play}<span>Nächstes Level</span></button>` : ''}
        ${res.success && !next ? `<button class="be-btn pri" data-a="levels">${ICON.flag}<span>Levels</span></button>` : ''}
      </div>`, 'wide');
    modal.dataset.sticky = '1';
    if (res.success) for (let i = 0; i < rec.stars; i++) setTimeout(() => sound.play('star', i), 350 + i * 250);
    d.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      sound.play('click');
      if (a === 'again') runSim(false);
      if (a === 'build') backToBuild();
      if (a === 'next') openLevel(next);
      if (a === 'levels') levelScreen(L.ch);
    });
  }
  function resultFacts(res, cost) {
    const L = G.level;
    return `<div class="be-facts">
      <div class="be-fact"><span>Kosten</span><b class="num ${!G.sandbox && cost > L.budget ? 'bad' : ''}">${fmtFr(cost)}</b></div>
      <div class="be-fact"><span>Max. Belastung</span><b class="num" style="color:${stressCss(Math.min(1, res.maxUtil))}">${pct(res.maxUtil)}</b></div>
      <div class="be-fact"><span>Brüche</span><b class="num ${res.breaks ? 'bad' : 'good'}">${res.breaks}</b></div>
      <div class="be-fact"><span>Am Ziel</span><b class="num">${res.arrived}/${res.total}</b></div>
    </div>`;
  }
  function failText(res) {
    const ff = res.firstFail;
    let s = `<div class="be-fail"><b>${esc(res.reason?.text || 'Die Brücke hat nicht gehalten.')}</b>`;
    if (ff) {
      const [name, tip] = MODE_TEXT[ff.mode] || ['Bruch', ''];
      const m = MATERIALS[ff.mat];
      const axial = `${ff.N >= 0 ? 'Zug' : 'Druck'} ${fmtKN(Math.abs(ff.N))}`;
      // bending and axial force add up: a member breaks below its pure bending limit when it also pulls or pushes hard
      const force = ff.mode === 'bend' || ff.mode === 'enda' || ff.mode === 'endb'
        ? `Biegemoment ${fmt(Math.round(ff.M / 1000))} kNm von höchstens ${fmt(Math.round(ff.Mmax / 1000))} kNm${ff.lim > 0 && Math.abs(ff.N) > 0.15 * ff.lim ? `, gleichzeitig ${axial} von höchstens ${fmtKN(ff.lim)}` : ''}`
        : `${axial} bei höchstens ${fmtKN(ff.lim)}`;
      s += `<span>Zuerst gebrochen nach ${fmt(ff.t, 1)} s: ${esc(m.name)}${ff.mode === 'bend' && ff.L ? ` (Feld ${fmt(ff.L, 1)} m)` : ''} bei x = ${fmt(ff.x, 1)} m durch ${esc(name)} (${esc(force)}).</span><span class="dim">${esc(tip)}</span>`;
    } else if (res.reason?.code === 'ship') s += '<span class="dim">Die Klappen müssen weiter öffnen oder früher oben sein. Prüfe Gruppe und Ausfahrlänge der Hydraulik.</span>';
    else if (res.reason?.code === 'stuck' || res.reason?.code === 'flip') s += '<span class="dim">Zu steile Stellen oder Knicke in der Fahrbahn bremsen Fahrzeuge aus.</span>';
    s += '<span class="dim">Im Bauen-Modus ist das Bauteil rot markiert. Die Farben zeigen die Belastung aus diesem Test.</span>';
    return s + '</div>';
  }

  function backToBuild() {
    closeModal();
    disposeView();
    G.mode = 'build';
    renderBuildUI();
    c2d.hidden = false; glCanvas.hidden = true;
    resize();
    editor.setLastRun(G.lastRun);
    editor.dirty = true;
    designChanged(true);
  }

  // ---------- sandbox ----------
  function sandboxLevel(sb) {
    const env = SANDBOX_BY[sb.env] || SANDBOX[0];
    return { ...env, vehicles: sb.vehicles.map((t, i) => ({ type: t, delay: i * 1.4 })) };
  }
  function sandboxScreen() {
    G.mode = 'levels';
    closeModal(); closeContext(); disposeView();
    c2d.hidden = true; glCanvas.hidden = true;
    const last = D.sandbox.last;
    G.sbPick = G.sbPick || { env: last?.env || SANDBOX[0].id, vehicles: last?.vehicles?.length ? last.vehicles.slice() : ['car', 'van'] };
    const P = G.sbPick;
    ui.innerHTML = `<div class="be-screen be-levels">
      <div class="be-head"><button class="be-ib" data-a="back" aria-label="Zurück">${ICON.back}</button><h2 class="be-disp">Sandbox</h2></div>
      <p class="be-chap-desc">Freies Bauen ohne Budget mit allen Materialien. Wähle eine Landschaft und die Fahrzeuge für den Test.</p>
      <span class="be-eyebrow">Landschaft</span>
      <div class="be-envs">${SANDBOX.map((s) => `<button class="be-env" data-env="${s.id}" aria-pressed="${P.env === s.id}"><b>${esc(s.name)}</b><span>${esc(s.desc)}</span></button>`).join('')}</div>
      <span class="be-eyebrow">Testfahrzeuge (in dieser Reihenfolge)</span>
      <div class="be-chips" id="be-conv">${P.vehicles.map((t, i) => `<button class="be-chip" data-rm="${i}" title="Entfernen">${ICON.car}${esc(VEHICLES[t].name)} ${ICON.close}</button>`).join('') || '<span class="dim">Keine Fahrzeuge: Die Brücke wird nur unter Eigengewicht getestet.</span>'}</div>
      <div class="be-chips">${VEHICLE_ORDER.map((t) => `<button class="be-chip" data-add="${t}">${ICON.plus}${esc(VEHICLES[t].name)} · ${fmtT(totalMass(t))}</button>`).join('')}</div>
      <div class="be-row" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="be-btn big pri" data-a="new">${ICON.build}<span>Neue Brücke</span></button>
        ${last?.design && last.env === P.env ? `<button class="be-btn big" data-a="cont">${ICON.play}<span>Weiterbauen</span></button>` : ''}
      </div>
      <span class="be-eyebrow">Gespeicherte Brücken</span>
      <div class="be-slots">${D.sandbox.slots.length ? D.sandbox.slots.map((s, i) => `<div class="be-slot"><b>${esc(s.name)}</b><span class="dim">${esc(SANDBOX_BY[s.env]?.name || '')}</span><button class="be-btn" data-load="${i}">Laden</button><button class="be-ib" data-del="${i}" aria-label="Löschen">${ICON.trash}</button></div>`).join('') : '<span class="dim">Noch keine. Im Sandbox-Menü: «Speichern unter …».</span>'}</div>
    </div>`;
    ui.querySelector('.be-levels').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      sound.play('click');
      if (b.dataset.a === 'back') titleScreen();
      if (b.dataset.env) { P.env = b.dataset.env; sandboxScreen(); }
      if (b.dataset.add) { if (P.vehicles.length < 8) P.vehicles.push(b.dataset.add); else toast('Höchstens 8 Fahrzeuge.', 'bad'); sandboxScreen(); }
      if (b.dataset.rm) { P.vehicles.splice(+b.dataset.rm, 1); sandboxScreen(); }
      if (b.dataset.a === 'new' || b.dataset.a === 'cont') {
        const sb = { env: P.env, vehicles: P.vehicles.slice(), design: b.dataset.a === 'cont' ? last.design : null };
        openLevel(sandboxLevel(sb), sb);
      }
      if (b.dataset.load) { const s = D.sandbox.slots[+b.dataset.load]; const sb = { env: s.env, vehicles: s.vehicles.slice(), design: s.design }; P.env = s.env; P.vehicles = s.vehicles.slice(); openLevel(sandboxLevel(sb), sb); }
      if (b.dataset.del) confirmBox('Brücke löschen?', `«${D.sandbox.slots[+b.dataset.del].name}» wird gelöscht.`, 'Löschen', () => { D.sandbox.slots.splice(+b.dataset.del, 1); persist(true); sandboxScreen(); });
    });
  }
  function saveSlotDialog() {
    const d = openModal(`<h3>Speichern unter</h3><input type="text" maxlength="32" id="be-sname" placeholder="Name der Brücke" value="${esc(G.sandbox.name || `${SANDBOX_BY[G.sandbox.env]?.name || 'Brücke'} ${D.sandbox.slots.length + 1}`)}">
      <div class="be-row end"><button class="be-btn" data-a="no">Abbrechen</button><button class="be-btn pri" data-a="ok">${ICON.save}<span>Speichern</span></button></div>`);
    const inp = d.querySelector('#be-sname');
    setTimeout(() => inp.focus(), 50);
    const doSave = () => {
      const name = inp.value.trim().slice(0, 32) || 'Brücke';
      G.sandbox.name = name;
      const slot = { id: Date.now().toString(36), name, env: G.sandbox.env, vehicles: G.sandbox.vehicles.slice(), design: G.b.d.toJSON(), savedAt: new Date().toISOString() };
      const i = D.sandbox.slots.findIndex((s) => s.name === name);
      if (i >= 0) D.sandbox.slots[i] = slot; else D.sandbox.slots.unshift(slot);
      D.sandbox.slots = D.sandbox.slots.slice(0, 24);
      persist(true);
      closeModal();
      toast(`«${name}» gespeichert.`, 'good');
    };
    d.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'ok') doSave(); if (a === 'no') closeModal(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSave(); });
  }
  function vehicleDialog(done) {
    const sb = G.sandbox;
    const draw = () => {
      const d = openModal(`<h3>Fahrzeuge</h3>
        <div class="be-chips">${sb.vehicles.map((t, i) => `<button class="be-chip" data-rm="${i}">${ICON.car}${esc(VEHICLES[t].name)} ${ICON.close}</button>`).join('') || '<span class="dim">Keine Fahrzeuge.</span>'}</div>
        <div class="be-chips">${VEHICLE_ORDER.map((t) => `<button class="be-chip" data-add="${t}">${ICON.plus}${esc(VEHICLES[t].name)} · ${fmtT(totalMass(t))}</button>`).join('')}</div>
        <div class="be-row end"><button class="be-btn pri" data-a="ok">Fertig</button></div>`);
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.add && sb.vehicles.length < 8) { sb.vehicles.push(b.dataset.add); draw(); }
        if (b.dataset.rm) { sb.vehicles.splice(+b.dataset.rm, 1); draw(); }
        if (b.dataset.a === 'ok') { closeModal(); D.sandbox.last = { env: sb.env, vehicles: sb.vehicles, design: G.b.d.toJSON() }; persist(); done(); }
      });
    };
    draw();
  }

  // ---------- materials overview and settings ----------
  function materialsDialog() {
    const have = new Set(store.unlockedMaterials(D));
    const firstCh = (m) => (LEVELS.find((l) => l.materials.includes(m)) || { ch: 6 }).ch;
    const rows = MAT_ORDER.map((id) => {
      const m = MATERIALS[id], i = matInfo(id, 3), open = have.has(id);
      return `<tr class="${open ? '' : 'locked'}"><td>${matSwatch(m)} ${esc(m.name)}${open ? '' : ` <span class="dim">(ab Kapitel ${firstCh(id)})</span>`}</td><td>${fmt(m.price)}${m.base ? ` + ${fmt(m.base)}` : ''}</td><td>${fmt(m.mass)}</td><td>${fmt(i.T)}</td><td>${m.C ? fmt(i.CL) : '–'}</td><td>${m.Mmax ? (i.MS ? `${fmt(i.M)} (Feld ${fmt(i.MS)})` : fmt(i.M)) : '–'}</td><td>${fmt(m.maxLen)}</td></tr>`;
    }).join('');
    const d = openModal(`<button class="be-ib be-x" data-a="close" aria-label="Schliessen">${ICON.close}</button><h3>Materialien</h3>
      <div style="overflow-x:auto"><table class="be-tab"><tr><th>Material</th><th>Fr./m</th><th>kg/m</th><th>Zug kN</th><th>Druck kN (3 m)</th><th>Biegung kNm</th><th>max. m</th></tr>${rows}</table></div>
      <p>Alle Werte gelten für das Trägerpaar: Jeder Stab der Seitenansicht steht links und rechts der Fahrbahn. Lange Druckstäbe knicken früher aus (Euler: Die Knicklast sinkt mit dem Quadrat der Länge).</p>
      <p><b>Knoten:</b> ${esc(JOINT_INFO.rigid)} <b>Gelenk:</b> ${esc(JOINT_INFO.hinge)} <b>Trenngelenk:</b> ${esc(JOINT_INFO.split)}</p>
      <p><b>Belastung:</b> Jeder Stab vergleicht Zug oder Druck und das Biegemoment mit seiner Grenze. Grün ist wenig, Rot kurz vor dem Bruch. Über 100 % bricht er, und die Last wandert zu den Nachbarn.</p>
      <div class="be-row end"><button class="be-btn pri" data-a="close">OK</button></div>`, 'wide');
    d.addEventListener('click', (e) => { if (e.target.closest('[data-a=close]')) closeModal(); });
  }

  function settingsDialog() {
    const seg = (key, opts) => `<span class="be-seg" data-k="${key}">${opts.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(S[key]) === String(v)}">${esc(l)}</button>`).join('')}</span>`;
    const d = openModal(`<button class="be-ib be-x" data-a="close" aria-label="Schliessen">${ICON.close}</button><h3>Einstellungen</h3>
      <div class="be-set">
        <label>Grafik<small>Niedrig spart Akku auf Handy und Tablet.</small></label>${seg('quality', [['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch']])}
        <label>Lautstärke</label><input type="range" min="0" max="1" step="0.05" value="${S.vol}" data-k="vol">
        <label>Raster beim Bauen</label><input type="checkbox" data-k="grid" ${S.grid ? 'checked' : ''}>
        <label>Rasterweite</label>${seg('gridSize', [[0.25, '0,25 m'], [0.5, '0,5 m'], [1, '1 m'], [2, '2 m']])}
        <label>Lupe beim Bauen mit dem Finger</label><input type="checkbox" data-k="loupe" ${S.loupe ? 'checked' : ''}>
        <label>Belastung im Test sofort zeigen</label><input type="checkbox" data-k="stressDefault" ${S.stressDefault ? 'checked' : ''}>
        <label>Auftrag bei jedem Level zeigen</label><input type="checkbox" data-k="help" ${S.help ? 'checked' : ''}>
        <label>Alle Levels freischalten<small>Für alle, die springen möchten.</small></label><input type="checkbox" data-k="unlockAll" ${S.unlockAll ? 'checked' : ''}>
      </div>
      <div class="be-row" style="justify-content:space-between"><button class="be-btn danger" data-a="reset">Fortschritt löschen</button><button class="be-btn pri" data-a="close">Fertig</button></div>`);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const sg = b.closest('[data-k]');
      if (sg && b.dataset.v != null) {
        const k = sg.dataset.k, v = k === 'gridSize' ? +b.dataset.v : b.dataset.v;
        S[k] = v;
        sg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        if (k === 'quality') applyQuality();
        editor.dirty = true; persist();
      }
      if (b.dataset.a === 'close') { closeModal(); if (G.mode === 'build') { updateTop(); } if (G.mode === 'levels' && ui.querySelector('.be-levels') && !G.sandbox) { /* refresh list */ } }
      if (b.dataset.a === 'reset') confirmBox('Fortschritt löschen?', 'Sterne, Bestwerte, gebaute Brücken und Sandbox-Speicher werden gelöscht. Einstellungen bleiben.', 'Löschen', () => { const keep = { ...S }; Object.assign(D, store.defaults()); Object.assign(D.settings, keep); persist(true); toast('Fortschritt gelöscht.'); titleScreen(); });
    });
    d.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      if (e.target.type === 'checkbox') S[k] = e.target.checked;
      else S[k] = +e.target.value;
      if (k === 'vol') { sound.setVolume(S.vol); sound.play('click'); }
      editor.dirty = true; persist();
    });
  }
  function applyQuality() {
    Q = QUALITY[S.quality];
    renderer.shadowMap.enabled = !!Q.shadow;
    renderer.shadowMap.needsUpdate = true;
    resize();
    // the world and the bridge are rebuilt for the new quality
    if (G.mode === 'title') titleScreen();
    else if (G.mode === 'sim') runSim(false);
    else { G.world?.dispose(); G.world = null; G.worldKey = null; }
    toast(`Grafik: ${Q.name}`);
  }

  // ---------- keyboard ----------
  on(window, 'keydown', (e) => {
    if (!isActive()) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (k === 'Escape') {
      if (ctxMenu) { closeContext(); return; }
      if (modal && !modal.dataset.sticky) { closeModal(); e.preventDefault(); return; }
      if (G.mode === 'sim' && !modal) { backToBuild(); e.preventDefault(); return; }
      if (G.mode === 'build') { if (editor.pending || editor.sel.nodes.size || editor.sel.beams.size) { editor.cancel(); editor.clearSel(); } else buildMenu(); e.preventDefault(); }
      return;
    }
    if (modal) return;
    if (G.mode === 'build') {
      const tools = toolsFor(), mats = tools.filter((x) => MATERIALS[x]);
      if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey ? G.b.redo() : G.b.undo()) { editor.pruneSel(); editor.dirty = true; designChanged(); sound.play('undo'); } return; }
      if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); if (G.b.redo()) { editor.pruneSel(); editor.dirty = true; designChanged(); sound.play('undo'); } return; }
      if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); editor.duplicateSelection(); return; }
      if (ctrl) return;
      if (/^[1-9]$/.test(k) && mats[+k - 1]) { setTool(mats[+k - 1]); return; }
      const map = { j: 'joint', v: 'move', m: 'move', s: 'select', x: 'erase', e: 'erase' };
      if (map[k.toLowerCase()] && tools.includes(map[k.toLowerCase()])) { setTool(map[k.toLowerCase()]); return; }
      if (k === 'Delete' || k === 'Backspace') { if (editor.deleteSelection()) sound.play('remove'); e.preventDefault(); return; }
      if (k === 'g' || k === 'G') { S.grid = !S.grid; persist(); editor.dirty = true; updateTop(); return; }
      if (k === 'b' || k === 'B') { const ms = editor.modesFor(); if (ms.length > 1) setBuildMode(ms[(ms.indexOf(editor.bmode) + 1) % ms.length]); return; }
      if (k === 'y' || k === 'Y') { toggleSym(); return; }
      if (k === 'f' || k === 'F') { editor.fit(); return; }
      if (k === ' ' || k === 'Enter') { e.preventDefault(); startTest(); return; }
      if (k === '+' || k === '=') { editor.zoomAt(1.2, editor.W / 2, editor.H / 2); return; }
      if (k === '-') { editor.zoomAt(1 / 1.2, editor.W / 2, editor.H / 2); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (arrows[k]) {
        e.preventDefault();
        const [dx, dy] = arrows[k];
        if (editor.sel.nodes.size || editor.sel.beams.size) { const g = S.grid ? S.gridSize : 0.1; editor.nudgeSelection(dx * g, dy * g); }
        else editor.panBy(-dx * 60, dy * 60);
      }
      return;
    }
    if (G.mode === 'sim') {
      if (k === ' ') { e.preventDefault(); togglePause(); }
      if (k === 'b' || k === 'B') toggleStress();
      if (k === 'r' || k === 'R') runSim(false);
      if (k === 'c' || k === 'C') setCam('follow');
      if (k === '1' || k === '2' || k === '3') { S.speed = [0.5, 1, 2][+k - 1]; persist(); renderHUD(); }
    }
  });

  // ---------- resize and loop ----------
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(Math.min(dpr, Q.pixel));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    editor.resize(w, h, Math.min(dpr, 2));
  }
  const ro = new ResizeObserver(() => { if (alive) { resize(); if (G.mode === 'build') editor.dirty = true; } });
  ro.observe(root);

  let last = performance.now();
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    G.time += dt;
    if (G.mode === 'build') { editor.frame(dt); return; }
    if ((G.mode === 'sim' || G.mode === 'title') && G.world) {
      const s = G.sim;
      if (s && !G.paused && !modal?.dataset.sticky || (s && G.mode === 'sim' && !G.paused && G.result && s.t < (s.endT || 0) + 8)) {
        G.acc += dt * (G.mode === 'title' ? 1 : S.speed);
        let n = 0;
        while (G.acc >= STEP && n < 6) { s.step(); G.acc -= STEP; n++; }
        if (n === 6) G.acc = 0;
      }
      handleEvents();
      if (G.mode === 'title') { G.demoT += dt; simCam.want.yaw += dt * 0.05; if (s && (s.status !== 'running' && s.t > (s.endT || 0) + 4 || G.demoT > 40)) G.restartDemo(); }
      if (G.mode === 'sim' && s) {
        if (G.turnT > 0) { G.turnT -= dt; if (G.turnT <= 0 && !simCam.touched) { simCam.setMode('overview'); updateHUDButtons(); } }
        if (s.status !== 'running' && !G.result && s.t > (s.endT || 0) + 1.8) showResult();
        updateHUD(dt);
        engineSounds();
      }
      let fp = null;
      if (simCam.mode === 'follow' && s) {
        const act = s.vehicles.filter((v) => v.state !== 'queued' && v.state !== 'done');
        const v = act[G.follow % Math.max(1, act.length)] || act[0];
        if (v) { const p = s.bodyPose(v, 0); fp = { x: p.x, y: p.y }; }
      }
      simCam.update(dt, fp);
      // section view while the camera looks from the side, the landscape grows back after
      const cutWant = G.mode === 'sim' && simCam.mode === 'side' ? 3.9 : 400;
      G.cut = G.cut == null ? cutWant : G.cut + (cutWant - G.cut) * (1 - Math.exp(-dt * (cutWant > G.cut ? 0.9 : 6)));
      G.world.setCut(G.cut);
      G.view?.update(G.time);
      G.world.update(dt);
      renderer.toneMappingExposure = G.world.tod?.exp || 0.95;
      renderer.render(G.world.scene, camera);
    }
  }

  // ---------- start ----------
  function boot() {
    profile.load?.();
    lb.init?.();
    resize();
    if (ctx.intent === 'sandbox') sandboxScreen(); else titleScreen();
    $('.be-loading').hidden = true;
    if (loaded.note) toast(loaded.note, 'bad', 6000);
    raf = requestAnimationFrame(frame);
  }
  setTimeout(() => {
    try { boot(); } catch (err) {
      console.error(err);
      const l = $('.be-loading span'); if (l) l.textContent = 'Bridge Engineer konnte nicht gestartet werden. Lade die Seite neu.';
    }
  }, 30);
  on(document, 'visibilitychange', () => { if (document.hidden) persist(true); });

  // hooks for tests in the browser console
  const dev = { G, D, editor, startTest, openLevel, titleScreen, levelScreen, sandboxScreen, backToBuild, runSim, LEVEL, SOLUTIONS, buildDesign, get sim() { return G.sim; }, get cam() { return simCam; } };
  window.__bridge = dev;

  return {
    unmount() {
      theme.release();
      persist(true);
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      editor.dispose();
      simCam.dispose();
      sound.close();
      G.view?.dispose();
      G.world?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('be');
      if (window.__bridge === dev) delete window.__bridge;
    },
  };
}
