// Rope Physics: a physics puzzle game for the site. mount() builds the game into a container
// of the site, unmount() removes it with everything it started. The physics runs in fixed
// ticks of 1/120 s and is drawn with interpolation, so it plays the same at any frame rate.
import { css as CSS, html as HTML, ICON } from './ui.js';
import { View, QUALITY } from './render.js';
import { Sound } from './audio.js';
import { Level, TICK } from './game.js';
import { WORLDS, LEVELS, byId } from './levels/index.js';
import * as store from './save.js';
import { lb, profile } from '../../shared/net.js';
import { useTheme } from '../../shared/ui/theme.js';
import { AutoQuality } from '../../shared/perf.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = (ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
const SKIN_COLORS = { kugli: '#ff8a1f', minz: '#34d6b4', gold: '#ffc23d', glas: 'rgba(190,230,255,.6)', lava: '#ff6a1a', galaxie: '#3a1f6e' };
const ACTION_WORD = { cut: 'Schneide dieses Seil durch.', tap: 'Tippe hier.', drag: 'Ziehe diesen Schlitten.' };

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  let alive = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('rp');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#6cc04a', accentInk: '#0b1a08' });
  root.innerHTML = HTML;
  const $ = (id) => root.querySelector('#' + id);
  const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal });

  const loaded = store.load();
  const data = loaded.data, set = data.settings;
  let saveTimer = 0;
  const persist = (now) => { clearTimeout(saveTimer); if (now) store.save(data); else saveTimer = setTimeout(() => store.save(data), 500); };

  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const qName = () => (set.quality === 'auto' ? (coarse ? 'medium' : 'high') : set.quality);
  let view;
  try { view = new View($('rp-cv'), qName()); } catch (e) {
    root.innerHTML = '<div class="rp-screen rp-modal"><div class="rp-card"><h2 class="rp-disp">Kein WebGL</h2><p>Dieser Browser kann keine 3D-Grafik anzeigen. Aktiviere die Hardwarebeschleunigung oder probiere einen anderen Browser.</p></div></div>';
    return { unmount() {
      theme.release(); root.innerHTML = ''; root.classList.remove('rp'); style.remove(); } };
  }
  const audio = new Sound();
  audio.setVolumes(set.sfx, set.music);

  // ---------- state ----------
  let screen = 'title';
  let L = null, cur = null, demo = null;
  let acc = 0, last = performance.now(), raf = 0, clock = 0;
  let hintStep = 0, hintsUsed = 0, hintId = null, tipT = 0;
  let failT = 0, winT = 0, idleShown = false;
  let selWorld = cur ? cur.world : Math.max(0, WORLDS.findIndex((_, wi) => store.worldOpen(data, wi) && store.worldDone(data, wi) < WORLDS[wi].levels.length));
  if (data.last) selWorld = byId(data.last)?.world ?? selWorld;
  if (selWorld < 0) selWorld = 0;
  const loopsOn = new Set();

  const isActive = () => alive && (!ctx.isActive || ctx.isActive());
  const setAcc = (wi) => { root.style.setProperty('--acc', WORLDS[wi].color); root.style.setProperty('--acc2', WORLDS[wi].color2); };

  // ---------- toasts ----------
  const toasts = [];
  let toastBusy = false;
  function toast(title, sub) {
    toasts.push([title, sub]);
    if (!toastBusy) nextToast();
  }
  function nextToast() {
    const t = toasts.shift();
    const el = $('rp-toast');
    if (!t) { toastBusy = false; el.classList.remove('on'); return; }
    toastBusy = true;
    el.innerHTML = `${ICON.star}<div>${esc(t[0])}${t[1] ? `<small>${esc(t[1])}</small>` : ''}</div>`;
    el.classList.add('on');
    setTimeout(() => { if (!alive) return; el.classList.remove('on'); setTimeout(() => alive && nextToast(), 350); }, 2600);
  }
  if (loaded.note) setTimeout(() => toast(loaded.note), 400);

  // ---------- screens ----------
  const SCREENS = ['rp-title', 'rp-worlds', 'rp-levels', 'rp-achs', 'rp-sets', 'rp-pausem', 'rp-winm'];
  function show(name) {
    screen = name;
    const map = { title: 'rp-title', worlds: 'rp-worlds', levels: 'rp-levels', achs: 'rp-achs', sets: 'rp-sets', pause: 'rp-pausem', win: 'rp-winm' };
    for (const id of SCREENS) $(id).hidden = map[name] !== id;
    const inLevel = name === 'play' || name === 'pause' || name === 'win';
    $('rp-hud').hidden = !inLevel;
    if (!inLevel) { $('rp-tip').hidden = true; $('rp-msg').hidden = true; audio.stopLoops(); loopsOn.clear(); }
    layout();
    root.querySelector(`#${map[name] || 'rp-trail'} button`)?.focus?.({ preventScroll: true });
  }

  function demoLevel(wi) {
    // a level of the world plays itself behind the menus, with its tested solution
    const pool = WORLDS[wi].levels;
    if (!pool.length) return;
    const k = demo && demo.def.world === wi ? (demo.k + 1) % pool.length : 0;
    const def = byId(pool[k].id);
    L = new Level(def);
    cur = null;
    demo = { k, def, i: 0, end: 0, wait: 0 };
    view.build(L, set.skin);
    setAcc(wi);
  }

  function titleScreen() {
    const tot = store.totalStars(data), max = LEVELS.length * 3;
    const next = nextLevel();
    $('rp-title').innerHTML = `
      <div class="rp-logo rp-disp">Rope <b>Physics</b><small>Schneiden · Schwingen · Treffen</small></div>
      <div class="rp-tot">${ICON.star}<span>${tot} / ${max} Sterne</span></div>
      <div class="rp-menu">
        <button class="rp-b rp-main" type="button" data-a="play">${ICON.play}${next && data.levels[LEVELS[0].id] ? 'Weiterspielen' : 'Spielen'}</button>
        <div class="rp-b2"><button class="rp-b" type="button" data-a="levels">${ICON.grid}Levelauswahl</button><button class="rp-b" type="button" data-a="worlds">Welten</button></div>
        <div class="rp-b2"><button class="rp-b" type="button" data-a="achs">Erfolge</button><button class="rp-b" type="button" data-a="sets">Einstellungen</button></div>
        <button class="rp-b" type="button" data-a="lib">${ICON.back}Zur Spielebibliothek</button>
      </div>`;
    show('title');
    if (!demo || demo.def.world !== selWorld) demoLevel(selWorld);
  }

  function nextLevel() {
    // the first open level that is not solved yet, else the last one played
    for (let wi = 0; wi < WORLDS.length; wi++) {
      if (!store.worldOpen(data, wi)) continue;
      const lv = WORLDS[wi].levels.findIndex((l, li) => !data.levels[l.id]?.done && store.levelOpen(data, wi, li));
      if (lv >= 0) return byId(WORLDS[wi].levels[lv].id);
    }
    return byId(data.last) || LEVELS[0];
  }

  function worldsScreen() {
    const tot = store.totalStars(data);
    $('rp-worlds').innerHTML = `
      <div class="rp-head"><button class="rp-ib" type="button" data-a="title" aria-label="Zurück">${ICON.back}</button><h2 class="rp-disp">Welten</h2><span class="rp-tot">${ICON.star}${tot}</span></div>
      <div class="rp-worlds">${WORLDS.map((w, wi) => {
        const open = store.worldOpen(data, wi), n = w.levels.length;
        return `<button class="rp-world" type="button" data-w="${wi}" style="--c1:${w.color};--c2:${w.color2}" ${open && n ? '' : 'disabled'}>
          <span class="rp-wnum">${wi + 1}</span>
          <strong>${esc(w.name)}</strong><span>${esc(w.sub)}</span>
          ${open ? `<span class="rp-wstat"><span>${store.worldDone(data, wi)} / ${n} Levels</span><span>★ ${store.worldStars(data, wi)} / ${n * 3}</span></span>`
            : `<span class="rp-lockinfo">${ICON.lock}${!n ? 'In Arbeit' : `${w.need} Sterne und 8 Levels in ${esc(WORLDS[wi - 1].name)}`}</span>`}
        </button>`;
      }).join('')}</div>`;
    show('worlds');
  }

  function levelsScreen(wi = selWorld) {
    selWorld = wi;
    setAcc(wi);
    const w = WORLDS[wi], nxt = nextLevel();
    $('rp-levels').innerHTML = `
      <div class="rp-head"><button class="rp-ib" type="button" data-a="worlds" aria-label="Zurück">${ICON.back}</button><h2 class="rp-disp">${esc(w.name)}</h2><span class="rp-tot">${ICON.star}${store.worldStars(data, wi)} / ${w.levels.length * 3}</span><span class="rp-sub">${esc(w.sub)}</span></div>
      <div class="rp-levels">${w.levels.map((l, li) => {
        const r = data.levels[l.id], open = store.levelOpen(data, wi, li);
        return `<button class="rp-lv${r?.done ? ' rp-done' : ''}${nxt && nxt.id === l.id ? ' rp-next' : ''}" type="button" data-l="${l.id}" ${open ? '' : 'disabled'} aria-label="Level ${wi * 12 + li + 1}: ${esc(l.name)}">
          <b>${open ? li + 1 : ICON.lock}</b><small>${esc(l.name)}</small>
          <span class="rp-ls">${[0, 1, 2].map((k) => `<span class="${(r?.stars || 0) > k ? 'on' : ''}">${ICON.star}</span>`).join('')}</span>
        </button>`;
      }).join('')}</div>`;
    show('levels');
    if (!demo || demo.def.world !== wi) demoLevel(wi);
  }

  function achScreen() {
    const st = data.stats;
    const done = Object.values(data.levels).filter((l) => l.done).length;
    $('rp-achs').innerHTML = `
      <div class="rp-head"><button class="rp-ib" type="button" data-a="title" aria-label="Zurück">${ICON.back}</button><h2 class="rp-disp">Erfolge</h2><span class="rp-tot">${Object.keys(data.ach).length} / ${store.ACH.length}</span></div>
      <div class="rp-stats">
        <div><b>${done}</b><span>Levels geschafft</span></div><div><b>${store.totalStars(data)}</b><span>Sterne</span></div>
        <div><b>${st.cuts}</b><span>Seile durchtrennt</span></div><div><b>${st.pops}</b><span>Ballone geplatzt</span></div>
        <div><b>${st.fails}</b><span>Abstürze</span></div><div><b>${Math.round(st.time / 60)} min</b><span>Spielzeit</span></div>
      </div>
      <div class="rp-list">${store.ACH.map((a) => `<div class="rp-ach${data.ach[a.id] ? ' on' : ''}"><i>${ICON.star}</i><div><strong>${esc(a.name)}</strong><span>${esc(a.desc)}</span></div></div>`).join('')}</div>`;
    show('achs');
  }

  function setScreen(from = screenBefore) {
    screenBefore = from;
    const tot = store.totalStars(data);
    $('rp-sets').innerHTML = `
      <div class="rp-head"><button class="rp-ib" type="button" data-a="setback" aria-label="Zurück">${ICON.back}</button><h2 class="rp-disp">Einstellungen</h2></div>
      <div class="rp-set">
        <label class="rp-row2"><span>Effekte</span><input type="range" min="0" max="1" step="0.05" value="${set.sfx}" data-s="sfx"></label>
        <label class="rp-row2"><span>Musik</span><input type="range" min="0" max="1" step="0.05" value="${set.music}" data-s="music"></label>
        <label class="rp-row2"><span>Grafik<small>Auto wählt Mittel auf Tablets und Handys, Hoch am PC.</small></span>
          <select data-s="quality">${[['auto', 'Auto'], ...Object.entries(QUALITY).map(([k, v]) => [k, v.label])].map(([k, l]) => `<option value="${k}"${set.quality === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="rp-row2"><span>Tipp zu Beginn eines neuen Levels</span><button class="rp-tog" type="button" data-t="hints" aria-pressed="${set.hints}" aria-label="Tipps"></button></div>
        <div class="rp-row2"><span>Leuchtspur beim Schneiden</span><button class="rp-tog" type="button" data-t="trail" aria-pressed="${set.trail}" aria-label="Leuchtspur"></button></div>
        ${navigator.vibrate ? `<div class="rp-row2"><span>Vibration bei Aufprall</span><button class="rp-tog" type="button" data-t="vibrate" aria-pressed="${set.vibrate}" aria-label="Vibration"></button></div>` : ''}
        <div class="rp-row2" style="grid-template-columns:1fr"><span>Kugli<small>Neue Kugeln gibt es für gesammelte Sterne (${tot} gesammelt).</small></span>
          <div class="rp-skins">${store.SKINS.map((s) => { const open = store.skinOpen(data, s.id); return `<button class="rp-skin" type="button" data-skin="${s.id}" aria-pressed="${set.skin === s.id}" ${open ? '' : 'disabled'} style="--sk:${SKIN_COLORS[s.id]}"><i></i>${esc(s.name)}<small>${open ? esc(s.desc) : `ab ${s.need} ★`}</small></button>`; }).join('')}</div></div>
        <div class="rp-row2"><span>Fortschritt löschen<small>Setzt Levels, Sterne und Erfolge dieses Spiels zurück. Andere Spiele bleiben unverändert.</small></span><button class="rp-b" type="button" data-a="reset">Löschen</button></div>
      </div>`;
    show('sets');
  }
  let screenBefore = 'title';

  // ---------- playing ----------
  function startLevel(def, restarting) {
    if (!def) return;
    cur = def; demo = null;
    selWorld = def.world;
    setAcc(def.world);
    L = new Level(def);
    view.build(L, set.skin);
    acc = 0; hintStep = restarting ? hintStep : 0; hintsUsed = restarting ? hintsUsed : 0; failT = 0; winT = 0; idleShown = false;
    view.setHint(null); hintId = null;
    audio.stopLoops(); loopsOn.clear();
    $('rp-lnum').textContent = `${WORLDS[def.world].name} · ${def.index + 1} / ${WORLDS[def.world].levels.length}`;
    $('rp-lname').textContent = def.name;
    updStars();
    $('rp-msg').hidden = true;
    $('rp-restart').classList.remove('rp-pulse');
    show('play');
    if (!restarting && set.hints && def.hint && !data.levels[def.id]?.done) tip(def.hint, 6);
    else $('rp-tip').hidden = true;
    audio.music(true, def.world);
    data.last = def.id;
    persist();
    if (!restarting) ctx.onStart?.();
  }

  function restart() {
    if (!cur) return;
    data.stats.restarts++;
    startLevel(cur, true);
  }

  function updStars() {
    const n = L ? L.got.size : 0;
    $('rp-hstars').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < n));
  }

  function tip(text, sec = 5) {
    const el = $('rp-tip');
    el.innerHTML = text;
    el.hidden = false;
    tipT = sec;
  }

  function hint() {
    if (!L || screen !== 'play' || !cur) return;
    const sol = cur.sol || [];
    if (!sol.length) { tip(esc(cur.hint || 'Probiere verschiedene Reihenfolgen aus.')); return; }
    const k = Math.min(hintStep, sol.length - 1);
    const a = sol[k];
    const id = a.cut || a.tap || a.drag;
    const word = a.cut ? ACTION_WORD.cut : a.tap ? ACTION_WORD.tap : ACTION_WORD.drag;
    tip(`<b>Hinweis ${k + 1} / ${sol.length}:</b> ${esc(a.say || word)}`, 8);
    hintId = id;
    // a tap step points at the spot that reacts to a tap (a winch: its drum, not the middle of its rope)
    view.setHint(() => { const e = L.get(id); if (!e) return null; return a.tap && e.tapPoint ? e.tapPoint() : L.posOf(id); });
    hintStep = Math.min(sol.length, hintStep + 1);
    hintsUsed++;
    data.stats.hints++;
    audio.ui();
  }

  function handle(evs) {
    const playing = !demo;
    for (const ev of evs) {
      view.effect(ev);
      if (!playing) continue;
      switch (ev.type) {
        case 'cut': audio.cut(ev.tension); if (!ev.quiet) data.stats.cuts++; if (hintId === ev.id) clearHint(); break;
        case 'hit':
          audio.hit(ev.v, ev.ma, ev.mb);
          if (set.vibrate && coarse && ev.v > 40 && navigator.vibrate) try { navigator.vibrate(12); } catch { /* not allowed */ }
          break;
        case 'star': audio.star(ev.n); updStars(); break;
        case 'win': winT = 1.0; audio.music(true); $('rp-tip').hidden = true; view.setHint(null); break;
        case 'lose':
          audio.lose(); data.stats.fails++;
          $('rp-msg').innerHTML = `${ev.reason === 'spikes' ? 'Autsch!' : ev.reason === 'pop' ? 'Geplatzt!' : 'Daneben!'}<small>Gleich geht es von vorne los</small>`;
          $('rp-msg').hidden = false;
          failT = 1.4;
          break;
        case 'pop': audio.pop(); if (ev.kind === 'tap') data.stats.pops++; if (hintId === ev.id) clearHint(); break;
        case 'toggle':
          if (ev.kind === 'spring') audio.spring(); else audio.click(ev.on);
          if (['fan', 'magnet', 'gzone'].includes(ev.kind)) { audio.loop(ev.id, ev.kind, ev.on); if (ev.on) loopsOn.add(ev.id); else loopsOn.delete(ev.id); }
          if (hintId === ev.id) clearHint();
          break;
        case 'switch': audio.click(ev.on); if (hintId === ev.id) clearHint(); break;
        case 'break': audio.shatter(); break;
        case 'portal': audio.whoosh(); break;
        case 'attach': audio.attach(); break;
        case 'ring': audio.ring(ev.ok); break;
        default:
      }
    }
  }
  function clearHint() { view.setHint(null); hintId = null; }

  function winDialog() {
    const stars = L.got.size, ms = Math.round(L.time * 1000);
    const r = store.recordWin(data, cur.id, stars, ms, hintsUsed);
    persist(true);
    const tot = store.totalStars(data), done = Object.values(data.levels).filter((l) => l.done).length;
    if (lb.submitRp) lb.submitRp({ stars: tot, levels: done }, profile.name);
    const nxt = LEVELS[LEVELS.indexOf(cur) + 1];
    const canNext = nxt && store.levelOpen(data, nxt.world, nxt.index);
    const news = [];
    if (r.firstTime) news.push('Neues Level geschafft');
    else if (r.moreStars) news.push('Mehr Sterne als bisher');
    if (!r.firstTime && r.faster) news.push('Schneller als bisher');
    $('rp-winm').innerHTML = `<div class="rp-card">
      <h2 class="rp-disp">${stars === 3 ? 'Perfekt!' : stars ? 'Geschafft!' : 'Im Ziel!'}</h2>
      <div class="rp-wstars">${[0, 1, 2].map((k) => `<i class="${k < stars ? 'on' : ''}">${ICON.star}</i>`).join('')}</div>
      <div class="rp-facts"><span>Zeit <b>${fmtS(ms)}</b></span><span>Bestzeit <b>${fmtS(data.levels[cur.id].ms)}</b></span><span>Sterne gesamt <b>${tot}</b></span></div>
      ${news.length ? `<p class="rp-new">${esc(news.join(' · '))}</p>` : ''}
      ${r.worlds.map((w) => `<p class="rp-new">Neue Welt offen: ${esc(w.name)}</p>`).join('')}
      ${stars < 3 ? '<p>Für drei Sterne muss Kugli unterwegs alle Sterne berühren.</p>' : ''}
      <div class="rp-btns rp-row">
        <button class="rp-b" type="button" data-a="again">${ICON.restart}Nochmal</button>
        <button class="rp-b" type="button" data-a="levels">${ICON.grid}Levels</button>
      </div>
      ${canNext ? `<button class="rp-b rp-main" type="button" data-a="next">${ICON.play}Nächstes Level</button>` : `<button class="rp-b rp-main" type="button" data-a="levels">Levelauswahl</button>`}
    </div>`;
    show('win');
    audio.win(stars);
    for (const a of r.ach) toast(`Erfolg: ${a.name}`, a.desc);
    for (const s of r.skins) toast(`Neuer Kugli: ${s.name}`, 'In den Einstellungen wählbar');
  }

  function pauseDialog() {
    if (screen !== 'play') return;
    $('rp-pausem').innerHTML = `<div class="rp-card">
      <h2 class="rp-disp">Pause</h2><p>${esc(WORLDS[cur.world].name)} · Level ${cur.index + 1}: ${esc(cur.name)}</p>
      <div class="rp-btns">
        <button class="rp-b rp-main" type="button" data-a="resume">${ICON.play}Weiter</button>
        <div class="rp-btns rp-row"><button class="rp-b" type="button" data-a="again">${ICON.restart}Neustart</button><button class="rp-b" type="button" data-a="levels">${ICON.grid}Levels</button></div>
        <div class="rp-btns rp-row"><button class="rp-b" type="button" data-a="sets">Einstellungen</button><button class="rp-b" type="button" data-a="title">Hauptmenü</button></div>
      </div></div>`;
    show('pause');
    audio.stopLoops(); loopsOn.clear();
  }

  function resume() {
    show('play');
    // machines that were running hum again
    for (const e of L.ents) if (['fan', 'magnet', 'gzone'].includes(e.t) && e.on) { audio.loop(e.id, e.t, true); loopsOn.add(e.id); }
    last = performance.now();
  }

  // ---------- clicks in the menus ----------
  on(root, 'click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    audio.resume();
    const a = b.dataset.a;
    if (b.dataset.w != null) { audio.ui(); levelsScreen(+b.dataset.w); return; }
    if (b.dataset.l) { audio.ui(); startLevel(byId(b.dataset.l)); return; }
    if (b.dataset.skin) { set.skin = b.dataset.skin; persist(); audio.ui(); setScreen(); if (L) view.build(L, set.skin); return; }
    if (b.dataset.t) { set[b.dataset.t] = !set[b.dataset.t]; b.setAttribute('aria-pressed', String(set[b.dataset.t])); persist(); return; }
    if (b.id === 'rp-pause') { audio.ui(); pauseDialog(); return; }
    if (b.id === 'rp-restart') { restart(); return; }
    if (b.id === 'rp-hint') { hint(); return; }
    if (b.id === 'rp-zoom') { view.setZoom(1); return; }
    if (b.id === 'rp-rotok') { $('rp-rotate').hidden = true; rotDismissed = true; return; }
    if (!a) return;
    audio.ui();
    if (a === 'play') startLevel(nextLevel());
    else if (a === 'levels') levelsScreen(cur ? cur.world : selWorld);
    else if (a === 'worlds') worldsScreen();
    else if (a === 'achs') achScreen();
    else if (a === 'sets') setScreen(screen === 'pause' ? 'pause' : screen);
    else if (a === 'setback') { if (screenBefore === 'pause') { show('pause'); } else titleScreen(); }
    else if (a === 'title') titleScreen();
    else if (a === 'lib') { location.hash = ''; }
    else if (a === 'resume') resume();
    else if (a === 'again') restart();
    else if (a === 'next') { const n = LEVELS[LEVELS.indexOf(cur) + 1]; if (n) startLevel(n); }
    else if (a === 'reset') {
      if (b.dataset.sure) { const fresh = store.reset(); Object.assign(data, fresh); Object.assign(set, fresh.settings); persist(true); audio.setVolumes(set.sfx, set.music); toast('Fortschritt gelöscht'); titleScreen(); }
      else { b.dataset.sure = '1'; b.textContent = 'Wirklich löschen?'; }
    }
  });
  on(root, 'input', (e) => {
    const k = e.target.dataset?.s;
    if (!k) return;
    if (k === 'sfx' || k === 'music') { set[k] = +e.target.value; audio.setVolumes(set.sfx, set.music); }
    if (k === 'quality') { set.quality = e.target.value; view.setQuality(qName()); layout(); autoQ.sync(qName()); }
    persist();
  });

  // ---------- touch and mouse on the play area ----------
  const trail = $('rp-trail');
  const tctx = trail.getContext('2d');
  const ptrs = new Map(); // id -> {mode, x, y, wx, wy, pts, t0, moved, type}
  let viewG = null; // two-finger view gesture
  const trails = []; // finished swipes fading out

  function local(e) { const r = trail.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  on(trail, 'pointerdown', (e) => {
    audio.resume();
    ctx.activate?.();
    if (screen !== 'play' || !L) return;
    e.preventDefault();
    if (tipT > 0 && !hintId) { $('rp-tip').hidden = true; tipT = 0; }
    try { trail.setPointerCapture(e.pointerId); } catch { /* ok */ }
    const [x, y] = local(e);
    const w = view.pick(x, y);
    if (!w) return;
    const touch = e.pointerType !== 'mouse';
    const p = { mode: 'swipe', x, y, wx: w[0], wy: w[1], pts: [[x, y, clock]], t0: clock, moved: 0, touch, cuts: 0 };
    if (e.button === 1 || e.button === 2) p.mode = 'pan';
    // a second finger right after the first one: zoom and move the view
    if (touch && ptrs.size === 1) {
      const [o] = ptrs.values();
      if (clock - o.t0 < 0.2 && o.moved < 12 && o.mode === 'swipe') { o.mode = 'view'; p.mode = 'view'; viewG = null; }
    }
    if (p.mode === 'swipe') {
      const upp = view.unitPerPx();
      const g = L.grab(w[0], w[1], (touch ? 24 : 8) * upp);
      if (g) { p.mode = 'drag'; p.ent = g; g.dragTo(w[0], w[1]); }
      else {
        const hit = L.tap(w[0], w[1], (touch ? 22 : 6) * upp);
        if (hit) p.tapped = hit;
      }
    }
    ptrs.set(e.pointerId, p);
  });

  on(trail, 'pointermove', (e) => {
    const [x, y] = local(e);
    const p = ptrs.get(e.pointerId);
    if (!p) {
      // mouse hover: show what reacts to a click
      if (e.pointerType === 'mouse' && L && screen === 'play') {
        const w = view.pick(x, y), upp = view.unitPerPx();
        const t = w && L.tappableAt(w[0], w[1], 6 * upp), g = w && L.grab(w[0], w[1], 8 * upp);
        trail.classList.toggle('rp-hover', !!t); trail.classList.toggle('rp-grab', !!g && !t);
      }
      return;
    }
    if (screen !== 'play' || !L) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of evs.length ? evs : [e]) {
      const [cx, cy] = local(ce);
      p.moved += Math.hypot(cx - p.x, cy - p.y);
      if (p.mode === 'swipe') {
        const w = view.pick(cx, cy);
        if (!w) continue;
        const tol = (p.touch ? 13 : 7) * view.unitPerPx();
        const n = L.swipe(p.wx, p.wy, w[0], w[1], tol);
        if (n) { p.cuts += n; if (p.cuts > data.stats.multi) data.stats.multi = p.cuts; }
        p.wx = w[0]; p.wy = w[1];
        p.pts.push([cx, cy, clock]);
        if (p.pts.length > 60) p.pts.shift();
      } else if (p.mode === 'drag') {
        const w = view.pick(cx, cy);
        if (w) p.ent.dragTo(w[0], w[1]);
      } else if (p.mode === 'pan' && view.zoom > 1) {
        const a = view.pick(p.x, p.y), b = view.pick(cx, cy);
        if (a && b) view.pan(a[0] - b[0], a[1] - b[1]);
      }
      p.x = cx; p.y = cy;
    }
    if (p.mode === 'view') viewGesture();
    if (p.mode === 'swipe' && p.moved > 18 && clock - (p.sw || 0) > 0.12) { p.sw = clock; audio.swish(); }
  });

  function viewGesture() {
    const vs = [...ptrs.values()].filter((p) => p.mode === 'view');
    if (vs.length < 2) return;
    const [a, b] = vs;
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (!viewG) { viewG = { d, mx, my, z: view.zoom }; return; }
    const w = view.pick(mx, my);
    view.setZoom(viewG.z * (d / Math.max(20, viewG.d)), w?.[0], w?.[1]);
    const p0 = view.pick(viewG.mx, viewG.my), p1 = view.pick(mx, my);
    if (p0 && p1) view.pan(p0[0] - p1[0], p0[1] - p1[1]);
    viewG.mx = mx; viewG.my = my;
  }

  const up = (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    if (p.mode === 'swipe' && p.pts.length > 1) trails.push({ pts: p.pts, end: clock });
    ptrs.delete(e.pointerId);
    if (p.mode === 'view') viewG = null;
  };
  on(trail, 'pointerup', up);
  on(trail, 'pointercancel', up);
  on(trail, 'contextmenu', (e) => e.preventDefault());
  on(trail, 'wheel', (e) => {
    if (screen !== 'play' || !L) return;
    e.preventDefault();
    const [x, y] = local(e), w = view.pick(x, y);
    view.setZoom(view.zoom * Math.exp(-e.deltaY * 0.0015), w?.[0], w?.[1]);
  }, { passive: false });
  // the page must not scroll or zoom while a finger is on the play area
  on(trail, 'touchmove', (e) => e.preventDefault(), { passive: false });

  function drawTrails() {
    const dpr = trail.width / Math.max(1, trail.clientWidth);
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, trail.width, trail.height);
    if (!set.trail) return;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const life = 0.22;
    const all = [...trails, ...[...ptrs.values()].filter((p) => p.mode === 'swipe').map((p) => ({ pts: p.pts, end: clock }))];
    tctx.lineCap = 'round'; tctx.lineJoin = 'round';
    for (const tr of all) {
      const pts = tr.pts.filter((q) => clock - q[2] < life);
      for (let i = 1; i < pts.length; i++) {
        const k = 1 - (clock - pts[i][2]) / life;
        tctx.strokeStyle = `rgba(255,255,255,${0.85 * k})`;
        tctx.lineWidth = 1 + 7 * k;
        tctx.shadowColor = 'rgba(160,220,255,0.9)'; tctx.shadowBlur = 10 * k;
        tctx.beginPath(); tctx.moveTo(pts[i - 1][0], pts[i - 1][1]); tctx.lineTo(pts[i][0], pts[i][1]); tctx.stroke();
      }
    }
    tctx.shadowBlur = 0;
    for (let i = trails.length - 1; i >= 0; i--) if (clock - trails[i].end > life) trails.splice(i, 1);
  }

  // ---------- keys ----------
  on(window, 'keydown', (e) => {
    if (!isActive()) return;
    const tg = e.target;
    if (tg instanceof HTMLInputElement || tg instanceof HTMLSelectElement) return;
    audio.resume();
    const k = e.key.toLowerCase();
    if (screen === 'play') {
      if (k === 'r') { e.preventDefault(); restart(); }
      else if (k === 'escape' || k === 'p') { e.preventDefault(); pauseDialog(); }
      else if (k === 'h') hint();
      else if (k === '+' || k === '=') view.setZoom(view.zoom * 1.2);
      else if (k === '-') view.setZoom(view.zoom / 1.2);
      else if (k === '0') view.setZoom(1);
    } else if (screen === 'pause') {
      if (k === 'escape' || k === 'p') { e.preventDefault(); resume(); }
      else if (k === 'r') restart();
    } else if (screen === 'win') {
      if (k === 'enter' || k === 'n') { const n = LEVELS[LEVELS.indexOf(cur) + 1]; if (n && store.levelOpen(data, n.world, n.index)) startLevel(n); }
      else if (k === 'r') restart();
      else if (k === 'escape') levelsScreen(cur.world);
    } else if (k === 'escape') {
      if (screen === 'levels') worldsScreen();
      else if (screen === 'worlds' || screen === 'achs') titleScreen();
      else if (screen === 'sets') { if (screenBefore === 'pause') show('pause'); else titleScreen(); }
    }
  });

  // ---------- layout ----------
  let rotDismissed = false;
  function layout() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    const top = screen === 'play' || screen === 'pause' || screen === 'win' ? Math.round(root.querySelector('.rp-top')?.getBoundingClientRect().height || 60) : 0;
    view.resize(w, h, top);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    trail.width = Math.round(w * dpr); trail.height = Math.round(h * dpr);
    $('rp-rotate').hidden = rotDismissed || !(coarse && h > w && w < 700 && screen === 'play');
  }
  const ro = new ResizeObserver(() => { if (alive) layout(); });
  ro.observe(root);
  on(document, 'visibilitychange', () => { if (document.hidden && screen === 'play') pauseDialog(); last = performance.now(); });

  // ---------- loop ----------
  const autoQ = new AutoQuality({
    levels: ['low', 'medium', 'high'], level: view.qname || qName(), enabled: () => set.quality === 'auto',
    apply: (q) => { view.setQuality(q); layout(); },
  });
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    clock += dt;
    if (L) {
      const run = demo || screen === 'play' || screen === 'win';
      if (run) {
        acc += dt * api.timeScale;
        let n = 0;
        while (acc >= TICK && n < 12) {
          if (demo) {
            // the demo plays like a calm player: the next step of the tested solution comes once
            // everything has rested for a moment (or after a while at the latest)
            const s = demo.def.sol || [];
            demo.wait += TICK;
            if (demo.i < s.length && (L.restT >= 0.9 || demo.wait > 6)) {
              const a = s[demo.i++];
              if (a.cut) L.cutRope(a.cut); else if (a.tap) L.tapId(a.tap); else if (a.drag) { const e = L.get(a.drag); if (e) e.target = a.to; }
              L.restT = 0; demo.wait = 0;
            } else if (demo.i >= s.length && demo.wait > 10) demo.stuck = true;
          }
          L.tick();
          handle(L.drain());
          acc -= TICK; n++;
        }
        if (n === 12) acc = 0;
        if (screen === 'play') data.stats.time += dt;
      }
      if (demo && (L.state !== 'play' || demo.stuck)) { demo.end += dt; if (demo.end > 2.2) demoLevel(selWorld); }
      view.frame(L, run ? acc / TICK : 1, dt, clock);
    }
    // timers in a level
    if (screen === 'play' && L) {
      if (failT > 0) { failT -= dt; if (failT <= 0) restart(); }
      if (winT > 0) { winT -= dt; if (winT <= 0) winDialog(); }
      if (tipT > 0) { tipT -= dt; if (tipT <= 0 && !hintId) $('rp-tip').hidden = true; }
      const idle = L.state === 'play' && L.idleT > 3 && L.time > 3;
      if (idle !== idleShown) { idleShown = idle; $('rp-restart').classList.toggle('rp-pulse', idle); }
      $('rp-zoom').hidden = view.zoom <= 1.01;
    }
    drawTrails();
    audio.tick();
    // keep the frame rate near 60 on slow devices (shared/perf.js): only while a level is played,
    // after a settling time, measured over several seconds, one step at a time
    autoQ.frame(dt, { playing: screen === 'play' });
  }

  // ---------- start ----------
  titleScreen();
  layout();
  raf = requestAnimationFrame(frame);
  if (ctx.intent && byId(ctx.intent)) startLevel(byId(ctx.intent));

  const api = {
    unmount() {
      theme.release();
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      clearTimeout(saveTimer);
      store.save(data);
      audio.close();
      view.dispose();
      root.innerHTML = '';
      root.classList.remove('rp');
      style.remove();
    },
    // for tests: the running level and the view
    get level() { return L; },
    get view() { return view; },
    get screen() { return screen; },
    start: (id) => startLevel(byId(id)),
    timeScale: 1,
  };
  // automated browser tests reach the running game through ?ropetest
  if (/[?&]ropetest\b/.test(location.search)) window.__rope = api;
  return api;
}
