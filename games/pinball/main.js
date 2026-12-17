// Pinball Arcade: a collection of 2D pinball machines for the site. mount() builds the game
// into a container of the site, unmount() removes it with everything it started. The
// physics runs in fixed 1/120 s ticks; drawing interpolates between ticks, so the table
// plays the same at 30, 60 or 144 frames per second.
import { css as CSS, html as HTML, ICON } from './ui.js';
import { Renderer, SKINS } from './render.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Game, fmt } from './game.js';
import { TICK } from './engine.js';
import { Dmd } from './hud.js';
import * as store from './save.js';
import { TABLES, byId } from './tables/index.js';
import { lb, profile } from '../../shared/net.js';
import { navMove } from '../../shared/gamepad.js';
import { AutoQuality } from '../../shared/perf.js';
import { useTheme } from '../../shared/ui/theme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fmtTime = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : `${m} min`; };

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  let alive = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('pb');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ff3df2', accentInk: '#1a0019' });
  root.innerHTML = HTML;
  const $ = (id) => root.querySelector('#' + id);
  const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal });

  const loaded = store.load();
  const data = loaded.data, set = data.settings;
  let saveTimer = 0;
  const persist = (now) => { clearTimeout(saveTimer); if (now) store.save(data); else saveTimer = setTimeout(() => store.save(data), 400); };

  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const audio = new Audio();
  audio.setVolumes(set.sfx, set.music);
  audio.muted = set.muted;
  const renderer = new Renderer($('pb-cv'));
  let quality = set.quality === 'auto' ? (coarse ? 'medium' : 'high') : set.quality;
  renderer.setQuality(quality);
  renderer.skin = store.isUnlocked(data, set.skin) ? set.skin : 'chrome';
  renderer.trailOn = set.trail && store.isUnlocked(data, 'trail');
  renderer.night = set.night && store.isUnlocked(data, 'night');
  const dmd = new Dmd($('pb-dmd')), dmd2 = new Dmd($('pb-dmd2'));

  // ---------- state ----------
  let table = byId(data.table);
  let T = null, game = null;
  let mode = 'menu'; // menu | play | paused | over
  let menu = null; // current screen name
  let menuBack = null;
  let acc = 0, last = performance.now(), raf = 0;
  let playSec = 0;
  let L = { mode: 'overlay', rect: { x: 0, y: 0, w: 1, h: 2 } };
  let zonesT = 0, lastResult = null, perf = { n: 0, sum: 0, t: 0 }, fps = { n: 0, t: 0, v: 0 };

  function setTable(t, keepMenu) {
    table = t;
    data.table = t.id;
    T = t.build();
    game = new Game(T, t.Rules, { balls: 3 });
    renderer.setTable(T);
    dmd.setColor(t.dmd); dmd2.setColor(t.dmd);
    root.style.setProperty('--acc', t.color); root.style.setProperty('--acc2', t.color2);
    layout();
    audio.theme = t.id;
    if (!keepMenu) persist();
  }

  // ---------- layout ----------
  function layout() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W || !H) return;
    const sFull = Math.min(W / 540, H / 1080);
    let s, x, y, m;
    const spareW = W - 540 * Math.min(sFull, (H - 8) / 1080);
    if (spareW >= 250) {
      m = 'side';
      s = Math.min((H - 8) / 1080, (W - 250) / 540);
      x = (W - 540 * s) / 2; y = (H - 1080 * s) / 2;
    } else if (W >= 600 && Math.min(W / 540, (H - 92) / 1080) >= sFull * 0.9) {
      // tablets in portrait: a display bar above the table costs at most a tenth of its size
      m = 'top';
      s = Math.min(W / 540, (H - 92) / 1080);
      x = (W - 540 * s) / 2; y = 88 + (H - 88 - 1080 * s) / 2;
    } else {
      m = 'overlay';
      s = sFull;
      x = (W - 540 * s) / 2; y = (H - 1080 * s) / 2;
    }
    L = { mode: m, rect: { x, y, w: 540 * s, h: 1080 * s }, s, W, H };
    renderer.layout(W, H, L.rect);
    const sl = $('pb-sl'), sr = $('pb-sr');
    sl.hidden = sr.hidden = m !== 'side';
    $('pb-tb').hidden = m !== 'top';
    $('pb-ov').hidden = m !== 'overlay';
    if (m === 'side') {
      const pw = Math.min(340, x - 6);
      sl.style.width = sr.style.width = pw + 'px';
      sl.style.left = Math.max(0, x - pw - 4) + 'px';
      sr.style.left = (x + 540 * s + 4) + 'px';
      sl.classList.toggle('pb-compact', pw < 200); sr.classList.toggle('pb-compact', pw < 200);
    }
    if (m === 'overlay') { const ov = $('pb-ov'); ov.style.left = x + 'px'; ov.style.width = 540 * s + 'px'; ov.style.top = y + 'px'; }
    // buttons
    const pause = $('pb-pause'), mute = $('pb-mute');
    if (m === 'side') { pause.style.left = (W - 48) + 'px'; pause.style.top = '8px'; mute.style.left = (W - 96) + 'px'; mute.style.top = '8px'; }
    else { pause.style.left = Math.min(W - 46, x + 540 * s - 44) + 'px'; pause.style.top = (m === 'top' ? 24 : Math.max(4, y + 4)) + 'px'; mute.style.left = Math.min(W - 46, x + 540 * s - 44) + 'px'; mute.style.top = (m === 'top' ? 24 : Math.max(4, y + 4)) + 46 + 'px'; }
    if (m === 'overlay') mute.style.top = (Math.max(4, y + 4) + 46) + 'px';
    const nudge = $('pb-nudge');
    nudge.style.left = (x + 253 * s - 34) + 'px';
    nudge.style.top = (y + 1080 * s - 40) + 'px';
    // launcher zone over the plunger, at least a thumb wide
    const lw = Math.max(84, 80 * s), lh = Math.max(150, 260 * s);
    L.launch = { x: Math.min(W - lw, x + 540 * s - lw + 6), y: y + 1080 * s - lh, w: lw, h: lh };
    const lz = $('pb-launch');
    Object.assign(lz.style, { left: L.launch.x + 'px', top: L.launch.y + 'px', width: L.launch.w + 'px', height: L.launch.h + 'px' });
    $('pb-rotate').hidden = !(coarse && W > H * 1.25 && H < 560);
  }
  const ro = new ResizeObserver(() => { if (alive) { clearTimeout(ro.t); ro.t = setTimeout(layout, 60); } });
  ro.observe(root);
  // fonts arrive late: paint the table again once they are there
  document.fonts?.ready?.then(() => { if (alive) renderer.bake(); });

  // ---------- input ----------
  const isActive = () => alive && (!ctx.isActive || ctx.isActive());
  const canLaunch = () => mode === 'play' && game && game.state === 'play' && game.world.balls.some((b) => game.inLane(b) && !b.auto && b.y > 900);
  const input = new Input($('pb-touch'), {
    isActive,
    canLaunch,
    launchRect: () => L.launch,
    menuOpen: () => !!menu,
    onFirst: () => { ctx.activate?.(); audio.resume(); },
    onFlipper: (side, down) => {
      if (mode !== 'play' || !game) return;
      game.setFlipper(side, down);
      if (down && set.vibrate && coarse) try { navigator.vibrate?.(8); } catch { /* no vibration */ }
    },
    onAction: action,
  });

  function action(a) {
    if (a === 'pause') { if (mode === 'play') pause(); else if (mode === 'paused' && menu === 'pause') resume(); else if (menu) back(); return; }
    if (a === 'back') { back(); return; }
    if (a === 'mute') { toggleMute(); return; }
    if (a === 'restart') { if (mode === 'play') { pause(); openMenu('confirm'); } return; }
    if (a.startsWith('nudge')) {
      if (mode !== 'play' || !set.nudge) return;
      const d = { nudgeL: [-260, -60], nudgeR: [260, -60], nudgeU: [(Math.random() - 0.5) * 80, -330] }[a];
      game.nudge(d[0], d[1]);
      return;
    }
    if (a.startsWith('nav') && menu) {
      const el = $('pb-menu');
      if (a === 'navOk') { document.activeElement?.click?.(); return; }
      navMove(el, a.slice(3).toLowerCase());
    }
  }

  function toggleMute() {
    set.muted = !set.muted;
    audio.setMuted(set.muted);
    $('pb-mute').innerHTML = set.muted ? ICON.mute : ICON.sound;
    $('pb-mute').setAttribute('aria-label', set.muted ? 'Ton an' : 'Ton aus');
    persist();
  }
  $('pb-mute').innerHTML = set.muted ? ICON.mute : ICON.sound;
  on($('pb-mute'), 'click', () => { audio.resume(); toggleMute(); });
  on($('pb-pause'), 'click', () => { audio.resume(); if (mode === 'play') pause(); else if (mode === 'paused') resume(); });
  on($('pb-nudge'), 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); action('nudgeU'); });
  // pause when the tab is hidden or the window loses focus during play
  on(document, 'visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });

  // ---------- game flow ----------
  function startGame() {
    const challenge = set.mode === 'challenge' && store.isUnlocked(data, 'challenge');
    T = table.build();
    game = new Game(T, table.Rules, { balls: challenge ? 1 : 3, save: challenge ? 5 : 10 });
    renderer.setTable(T);
    layout();
    game.start();
    playSec = 0;
    mode = 'play';
    closeMenu();
    dmd.clear(); dmd2.clear();
    audio.resume();
    audio.music(table.id, 'normal');
    ctx.onStart?.();
    ctx.activate?.();
    if (coarse || input.lastDevice === 'touch') { zonesT = 2.6; $('pb-zones').hidden = false; $('pb-zones').style.opacity = '1'; }
    lastResult = null;
  }
  function pause() {
    if (mode !== 'play') return;
    mode = 'paused';
    input.releaseAll();
    game.setFlipper('L', false); game.setFlipper('R', false); game.setPlunge(null);
    audio.music(table.id, 'paused');
    audio.roll(0);
    openMenu('pause');
  }
  function resume() {
    if (mode !== 'paused') return;
    closeMenu();
    mode = 'play';
    last = performance.now(); acc = 0;
    audio.music(table.id, game.mb.active ? 'multiball' : 'normal');
  }
  function quitToMenu(screen = 'title') {
    if (game && (mode === 'play' || mode === 'paused') && game.state !== 'over' && game.state !== 'attract') {
      // an unfinished game still counts as playing time
      data.tables[table.id].time += playSec; data.totals.time += playSec; persist();
    }
    mode = 'menu';
    setTable(table, true);
    audio.music(table.id, 'attract');
    openMenu(screen);
  }
  function finishGame() {
    mode = 'over';
    const res = store.recordGame(data, table.id, game, playSec, profile.name || 'Du');
    lastResult = res;
    persist(true);
    if (res.unlocked.length) audio.play('lit');
    // online leaderboard: only the classic mode with three balls
    if (res.mode === 'classic' && game.score > 0 && profile.name && lb.submitPb) lb.submitPb(table.id, { score: game.score, missions: game.stats.missions, jackpots: game.stats.jackpots }, profile.name);
    setTimeout(() => { if (alive && mode === 'over') openMenu('over'); }, 1400);
  }

  // ---------- menus ----------
  function openMenu(name, backTo) {
    menu = name;
    menuBack = backTo || null;
    const el = $('pb-menu');
    el.hidden = false;
    el.classList.toggle('pb-clear', name === 'title');
    el.innerHTML = screens[name]();
    wire[name]?.(el);
    el.scrollTop = 0;
    const first = el.querySelector('[data-focus]') || el.querySelector('button');
    if (first && !coarse) first.focus({ preventScroll: true });
    $('pb-pause').hidden = true; $('pb-mute').hidden = name !== 'title';
    $('pb-nudge').hidden = true;
    $('pb-launch').hidden = true;
  }
  function closeMenu() {
    menu = null;
    $('pb-menu').hidden = true;
    $('pb-menu').innerHTML = '';
    $('pb-pause').hidden = false; $('pb-mute').hidden = false;
  }
  function back() {
    if (!menu) return;
    if (menu === 'pause') return resume();
    if (menu === 'confirm') return openMenu('pause');
    if (menuBack) return openMenu(menuBack);
    if (mode === 'paused') return openMenu('pause');
    if (menu === 'over') return;
    if (menu !== 'title') openMenu('title');
  }

  const tableBest = (id) => { const t = data.tables[id]; return t ? t.best : 0; };
  const closeBtn = '<button class="pb-btn sm pb-x" data-act="back" type="button">Zurück</button>';
  const keysHtml = () => `
    <h4>Touch</h4><ul><li>Linke Bildschirmhälfte: linker Flipper. Rechte Hälfte: rechter Flipper. Beide gleichzeitig gehen.</li>
    <li>Abschuss: Das Feld unten rechts halten und loslassen. Je länger du hältst oder je weiter du nach unten ziehst, desto stärker.</li>
    <li>«Stoss» unten in der Mitte stösst den Automaten an.</li></ul>
    <h4>Tastatur und Maus</h4><ul><li><b>← / A / Shift links</b>: linker Flipper · <b>→ / D / Shift rechts</b>: rechter Flipper</li>
    <li><b>Leertaste</b> (oder ↓, Enter): Abschuss halten und loslassen</li><li><b>Q · W / ↑ · E</b>: Anstossen nach links, vorne, rechts</li>
    <li><b>Esc / P</b>: Pause · <b>R</b>: Neustart · <b>M</b>: Ton ein/aus</li><li>Mausklick auf die linke oder rechte Hälfte bedient die Flipper.</li></ul>
    <h4>Controller</h4><ul><li><b>L1 / L2</b> und <b>R1 / R2</b>: Flipper · <b>✕ / A</b>: Abschuss · <b>△ / Y</b>, Steuerkreuz: Anstossen · <b>Options</b>: Pause</li></ul>`;

  const screens = {
    title: () => `
      <div class="pb-title">
        <div class="pb-logo pb-disp">Pinball<br>Arcade</div>
        <p class="pb-sub">${esc(table.name)} · Rekord ${fmt(tableBest(table.id))}</p>
        <div class="pb-btns">
          <button class="pb-btn pri" data-act="play" data-focus type="button">Spielen</button>
          <button class="pb-btn" data-act="tables" type="button">Automaten auswählen <small>${TABLES.length} Tische</small></button>
          <button class="pb-btn" data-act="scores" type="button">Highscores</button>
          <button class="pb-btn" data-act="ach" type="button">Erfolge <small>${Object.keys(data.ach).length} / ${store.ACH.length}</small></button>
          <button class="pb-btn" data-act="settings" type="button">Einstellungen</button>
          <button class="pb-btn" data-act="help" type="button">Anleitung</button>
          <button class="pb-btn" data-act="library" type="button">Zurück zur Spielebibliothek</button>
        </div>
        ${loaded.note ? `<p class="pb-note">${esc(loaded.note)}</p>` : ''}
      </div>`,
    tables: () => `
      <div class="pb-panel wide">
        <div class="pb-head"><h2 class="pb-disp">Automaten</h2>${closeBtn}</div>
        ${store.isUnlocked(data, 'challenge') ? `<div class="pb-tabs" role="tablist"><button type="button" data-mode="classic" aria-selected="${set.mode !== 'challenge'}">Klassisch: 3 Kugeln</button><button type="button" data-mode="challenge" aria-selected="${set.mode === 'challenge'}">Herausforderung: 1 Kugel</button></div>` : '<p class="pb-note">Nach drei Partien schaltest du die Herausforderung mit einer einzigen Kugel frei.</p>'}
        <div class="pb-cards">${TABLES.map((t) => `
          <button class="pb-tcard${t.id === table.id ? ' sel' : ''}" type="button" data-table="${t.id}" style="--c:${t.color}">
            <canvas data-prev="${t.id}" width="320" height="200"></canvas>
            <div class="in"><span class="t pb-disp">${esc(t.name)}</span><span class="d">${esc(t.short)}</span>
            <span class="b"><span>Rekord</span><span class="pb-num">${fmt(set.mode === 'challenge' ? data.tables[t.id].best1 : tableBest(t.id))}</span></span>
            <span class="pb-btn sm pri" style="margin-top:6px;font-size:18px;min-height:36px">Spielen</span></div>
          </button>`).join('')}</div>
      </div>`,
    scores: () => {
      const id = screens.scoreTab || table.id;
      const t = data.tables[id];
      const online = lb.pbRows ? lb.pbRows(id, t.best ? { score: t.best } : null, profile.name).slice(0, 10) : [];
      return `
      <div class="pb-panel wide">
        <div class="pb-head"><h2 class="pb-disp">Highscores</h2>${closeBtn}</div>
        <div class="pb-tabs" role="tablist">${TABLES.map((x) => `<button type="button" data-tab="${x.id}" aria-selected="${x.id === id}">${esc(x.name)}</button>`).join('')}</div>
        <div class="pb-stats">
          <div><b>${fmt(t.best)}</b><span>Rekord</span></div><div><b>${fmt(t.last)}</b><span>Letzte Partie</span></div>
          <div><b>${t.games}</b><span>Partien</span></div><div><b>${fmtTime(t.time)}</b><span>Spielzeit</span></div>
          <div><b>${t.multiballs}</b><span>Multiballs</span></div><div><b>${t.jackpots}</b><span>Jackpots</span></div>
          <div><b>${t.missions}</b><span>Missionen erfüllt</span></div><div><b>${t.best1 ? fmt(t.best1) : '–'}</b><span>Rekord mit 1 Kugel</span></div>
        </div>
        <h3 class="pb-disp">Auf diesem Gerät</h3>
        <div class="pb-list">${t.top.length ? t.top.map((e, i) => `<div><span>${i + 1}.</span><span>${esc(e.n)} <small class="pb-note">${esc(e.d)}${e.m === 'challenge' ? ' · 1 Kugel' : ''}</small></span><span>${fmt(e.s)}</span></div>`).join('') : '<p class="pb-note">Noch keine Partie auf diesem Automaten.</p>'}</div>
        <h3 class="pb-disp">Online</h3>
        <div class="pb-list">${online.length ? online.map((r, i) => `<div class="${r.me ? 'me' : ''}"><span>${i + 1}.</span><span>${esc(r.name)}</span><span>${fmt(r.score)}</span></div>`).join('') : '<p class="pb-note">Noch keine Einträge.</p>'}</div>
        <p class="pb-note">${esc(lb.status ? lb.status().text : '')}</p>
      </div>`;
    },
    ach: () => `
      <div class="pb-panel wide">
        <div class="pb-head"><h2 class="pb-disp">Erfolge</h2>${closeBtn}</div>
        <div class="pb-ach">${store.ACH.map((a) => `<div class="${data.ach[a.id] ? 'on' : ''}"><i>${data.ach[a.id] ? '★' : '?'}</i><span><b>${esc(a.name)}</b><small>${esc(a.desc)}${data.ach[a.id] ? ` · ${esc(data.ach[a.id])}` : ''}</small></span></div>`).join('')}</div>
        <h3 class="pb-disp">Freischaltungen</h3>
        <div class="pb-ach">${store.UNLOCKS.filter((u) => u.id !== 'chrome').map((u) => { const ok = store.isUnlocked(data, u.id); return `<div class="${ok ? 'on' : ''}"><i>${ok ? '✓' : '·'}</i><span><b>${esc(u.name)}</b><small>${ok ? (u.kind === 'skin' ? 'Kugel in den Einstellungen wählen' : u.kind === 'mode' ? 'In der Automatenauswahl' : 'In den Einstellungen einschalten') : esc(u.hint + (u.altHint ? ' ' + u.altHint : ''))}</small></span></div>`; }).join('')}</div>
        <div class="pb-stats">
          <div><b>${data.totals.games}</b><span>Partien</span></div><div><b>${fmtTime(data.totals.time)}</b><span>Spielzeit</span></div>
          <div><b>${data.totals.ramps}</b><span>Rampentreffer</span></div><div><b>${data.totals.multiballs}</b><span>Multiballs</span></div>
          <div><b>${data.totals.jackpots}</b><span>Jackpots</span></div><div><b>${data.totals.maxCombo}</b><span>Grösste Combo</span></div>
        </div>
      </div>`,
    settings: () => {
      const skins = Object.entries(SKINS).map(([id, s]) => { const ok = store.isUnlocked(data, id); return `<button type="button" data-skin="${id}" aria-pressed="${renderer.skin === id}" ${ok ? '' : 'disabled'} title="${esc(s.name)}${ok ? '' : ' (gesperrt)'}" aria-label="${esc(s.name)}" style="background:radial-gradient(circle at 35% 30%, ${s.c[0]}, ${s.c[1]} 30%, ${s.c[2]} 70%, ${s.c[3]})"></button>`; }).join('');
      const tog = (k, label, ok = true, note = '') => `<label for="pb-t-${k}">${esc(label)}${note ? `<br><small class="pb-note">${esc(note)}</small>` : ''}</label><button class="pb-tog" id="pb-t-${k}" type="button" data-tog="${k}" aria-pressed="${!!set[k] && ok}" ${ok ? '' : 'disabled'}></button>`;
      return `
      <div class="pb-panel">
        <div class="pb-head"><h2 class="pb-disp">Einstellungen</h2>${closeBtn}</div>
        <div class="pb-set">
          <label for="pb-sfx">Effekte</label><input id="pb-sfx" type="range" min="0" max="1" step="0.05" value="${set.sfx}">
          <label for="pb-mus">Musik</label><input id="pb-mus" type="range" min="0" max="1" step="0.05" value="${set.music}">
          ${tog('muted', 'Ton aus')}
          <label for="pb-q">Grafik</label><select id="pb-q"><option value="auto"${set.quality === 'auto' ? ' selected' : ''}>Automatisch (${quality === 'high' ? 'hoch' : quality === 'medium' ? 'mittel' : 'niedrig'})</option><option value="high"${set.quality === 'high' ? ' selected' : ''}>Hoch</option><option value="medium"${set.quality === 'medium' ? ' selected' : ''}>Mittel</option><option value="low"${set.quality === 'low' ? ' selected' : ''}>Niedrig</option></select>
          <label>Kugel</label><div class="pb-skins">${skins}</div>
          ${tog('trail', 'Leuchtspur', store.isUnlocked(data, 'trail'), store.isUnlocked(data, 'trail') ? '' : 'Freischalten: 5 Jackpots')}
          ${tog('night', 'Nachtbeleuchtung', store.isUnlocked(data, 'night'), store.isUnlocked(data, 'night') ? '' : 'Freischalten: 10 Partien')}
          ${tog('nudge', 'Anstossen erlaubt', true, 'Zu viele Stösse lösen TILT aus')}
          ${'vibrate' in navigator ? tog('vibrate', 'Vibration bei Flippern') : ''}
          ${tog('showFps', 'Bildrate anzeigen')}
        </div>
      </div>`;
    },
    help: () => `
      <div class="pb-panel wide">
        <div class="pb-head"><h2 class="pb-disp">Anleitung</h2>${closeBtn}</div>
        <div class="pb-help">
          <p>Halte die Kugel mit den Flippern im Spiel und triff Rampen, Bumper und Ziele. Eine Partie hat drei Kugeln. Wer Missionen erfüllt, Multiball startet und Combos schiesst, macht die grossen Punkte.</p>
          <h4>${esc(table.name)}</h4><ul>${table.help.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
          <h4>Auf allen Automaten</h4><ul>
            <li><b>Multiplikator</b>: 2×, 3×, 5× und 10×. Jede erfüllte Mission und die beleuchteten Bahnen erhöhen ihn. Er gilt für alle Punkte, bis die Kugel verloren geht.</li>
            <li><b>Combos</b>: Rampen, Orbits und Kicker innerhalb von vier Sekunden nacheinander zählen doppelt, dreifach und so weiter.</li>
            <li><b>Ball Save</b>: In den ersten Sekunden nach dem Abschuss kommt eine verlorene Kugel zurück. «SHOOT AGAIN» blinkt so lange.</li>
            <li><b>Extrakugel</b>: Leuchtet nach erfüllten Missionen. Wer sie trifft, spielt die Kugel nochmals.</li>
            <li><b>Anstossen</b>: Ein leichter Stoss bewegt die Kugel. Zu viele Stösse kurz nacheinander: TILT, die Flipper sind bis zur nächsten Kugel tot.</li>
            <li><b>Bonus</b>: Jeder Treffer sammelt Bonus, der am Ende der Kugel gutgeschrieben wird.</li></ul>
          ${keysHtml()}
        </div>
      </div>`,
    pause: () => `
      <div class="pb-panel">
        <h2 class="pb-disp">Pause</h2>
        <p>${esc(table.name)} · ${fmt(game.score)} Punkte · Kugel ${game.ball} von ${game.ballsTotal}</p>
        <div class="pb-btns">
          <button class="pb-btn pri" data-act="resume" data-focus type="button">Fortsetzen</button>
          <button class="pb-btn" data-act="confirm" type="button">Neustart</button>
          <button class="pb-btn" data-act="settings-p" type="button">Einstellungen</button>
          <button class="pb-btn" data-act="keys-p" type="button">Steuerung anzeigen</button>
          <button class="pb-btn" data-act="tables-q" type="button">Zur Automatenauswahl</button>
          <button class="pb-btn" data-act="library" type="button">Zur Spielebibliothek</button>
        </div>
      </div>`,
    keys: () => `<div class="pb-panel"><div class="pb-head"><h2 class="pb-disp">Steuerung</h2>${closeBtn}</div><div class="pb-help">${keysHtml()}</div></div>`,
    confirm: () => `
      <div class="pb-panel">
        <h2 class="pb-disp">Neu starten?</h2>
        <p>Die laufende Partie mit ${fmt(game.score)} Punkten wird beendet und nicht gewertet.</p>
        <div class="pb-btns"><button class="pb-btn pri" data-act="restart-yes" type="button">Ja, neu starten</button><button class="pb-btn" data-act="back" data-focus type="button">Weiterspielen</button></div>
      </div>`,
    over: () => {
      const r = lastResult || { newBest: false, unlocked: [], prevBest: 0, mode: 'classic' };
      const st = game.stats, best = r.mode === 'challenge' ? data.tables[table.id].best1 : data.tables[table.id].best;
      return `
      <div class="pb-panel">
        <span class="pb-lbl">${esc(table.name)} · Game Over${r.mode === 'challenge' ? ' · 1 Kugel' : ''}</span>
        <div class="pb-big pb-disp pb-num">${fmt(game.score)}</div>
        ${r.newBest ? `<span class="pb-rec">Neuer Rekord${r.prevBest ? ` · vorher ${fmt(r.prevBest)}` : ''}</span>` : `<p>Dein Rekord: ${fmt(best)}</p>`}
        <div class="pb-stats">
          <div><b>${st.balls}</b><span>Kugeln gespielt</span></div><div><b>${st.maxCombo}</b><span>Grösste Combo</span></div>
          <div><b>${st.jackpots}</b><span>Jackpots</span></div><div><b>${st.missions}</b><span>Missionen</span></div>
          <div><b>${st.multiballs}</b><span>Multiballs</span></div><div><b>${st.ramps}</b><span>Rampen</span></div>
        </div>
        ${r.unlocked.length ? `<div class="pb-ach">${r.unlocked.map((a) => `<div class="on"><i>★</i><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span></div>`).join('')}</div>` : ''}
        ${!profile.name && game.score > 0 && r.mode === 'classic' ? `<form class="pb-name" id="pb-nameform"><input id="pb-nm" maxlength="18" placeholder="Dein Name für die Bestenliste" autocomplete="nickname"><button class="pb-btn sm" type="submit">Eintragen</button></form>` : ''}
        <div class="pb-btns">
          <button class="pb-btn pri" data-act="play" data-focus type="button">Nochmals spielen</button>
          <button class="pb-btn" data-act="tables" type="button">Anderer Automat</button>
          <button class="pb-btn" data-act="title" type="button">Hauptmenü</button>
        </div>
        <p class="pb-note">${esc(lb.status ? lb.status().text : '')}</p>
      </div>`;
    },
  };

  const wire = {
    tables(el) {
      for (const cv of el.querySelectorAll('canvas[data-prev]')) drawPreview(cv, byId(cv.dataset.prev));
      el.querySelectorAll('[data-table]').forEach((b) => on(b, 'click', () => { setTable(byId(b.dataset.table), true); persist(); startGame(); }));
      el.querySelectorAll('[data-mode]').forEach((b) => on(b, 'click', () => { set.mode = b.dataset.mode; persist(); openMenu('tables', menuBack); }));
    },
    scores(el) {
      el.querySelectorAll('[data-tab]').forEach((b) => on(b, 'click', () => { screens.scoreTab = b.dataset.tab; openMenu('scores', menuBack); }));
    },
    settings(el) {
      on(el.querySelector('#pb-sfx'), 'input', (e) => { set.sfx = +e.target.value; audio.setVolumes(set.sfx, set.music); audio.play('bumper'); persist(); });
      on(el.querySelector('#pb-mus'), 'input', (e) => { set.music = +e.target.value; audio.setVolumes(set.sfx, set.music); persist(); });
      on(el.querySelector('#pb-q'), 'change', (e) => { set.quality = e.target.value; quality = set.quality === 'auto' ? (coarse ? 'medium' : 'high') : set.quality; renderer.setQuality(quality); layout(); autoQ.sync(quality); persist(); });
      el.querySelectorAll('[data-skin]').forEach((b) => on(b, 'click', () => { set.skin = b.dataset.skin; renderer.skin = set.skin; persist(); openMenu('settings', menuBack); }));
      el.querySelectorAll('[data-tog]').forEach((b) => on(b, 'click', () => {
        const k = b.dataset.tog;
        set[k] = !set[k];
        if (k === 'muted') { audio.setMuted(set.muted); $('pb-mute').innerHTML = set.muted ? ICON.mute : ICON.sound; }
        renderer.trailOn = set.trail && store.isUnlocked(data, 'trail');
        if (k === 'night') renderer.night = set.night && store.isUnlocked(data, 'night');
        $('pb-fps').hidden = !set.showFps;
        b.setAttribute('aria-pressed', String(!!set[k]));
        persist();
      }));
    },
    over(el) {
      const f = el.querySelector('#pb-nameform');
      if (f) on(f, 'submit', (e) => {
        e.preventDefault();
        const v = el.querySelector('#pb-nm').value;
        if (profile.setName(v)) {
          const t = data.tables[table.id];
          for (const x of t.top) if (x.n === 'Du') x.n = profile.name;
          persist();
          if (lb.submitPb) lb.submitPb(table.id, { score: game.score, missions: game.stats.missions, jackpots: game.stats.jackpots }, profile.name);
          f.outerHTML = `<p class="pb-note">Eingetragen als ${esc(profile.name)}.</p>`;
        }
      });
    },
  };

  on($('pb-menu'), 'click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    audio.resume(); audio.play('click');
    ctx.activate?.();
    const a = b.dataset.act;
    switch (a) {
      case 'play': startGame(); break;
      case 'tables': openMenu('tables', mode === 'over' ? null : menu === 'title' ? 'title' : null); if (mode === 'over') { mode = 'menu'; setTable(table, true); audio.music(table.id, 'attract'); } break;
      case 'tables-q': quitToMenu('tables'); break;
      case 'scores': openMenu('scores', 'title'); break;
      case 'ach': openMenu('ach', 'title'); break;
      case 'settings': openMenu('settings', 'title'); break;
      case 'settings-p': openMenu('settings', 'pause'); break;
      case 'keys-p': openMenu('keys', 'pause'); break;
      case 'help': openMenu('help', 'title'); break;
      case 'resume': resume(); break;
      case 'confirm': openMenu('confirm'); break;
      case 'restart-yes': data.tables[table.id].time += playSec; data.totals.time += playSec; persist(); startGame(); break;
      case 'title': if (mode === 'over') { mode = 'menu'; setTable(table, true); audio.music(table.id, 'attract'); } openMenu('title'); break;
      case 'back': back(); break;
      case 'library': if (mode === 'play' || mode === 'paused') { data.tables[table.id].time += playSec; data.totals.time += playSec; persist(true); } location.hash = '#'; break;
    }
  });
  on(root, 'keydown', (e) => { if (menu && e.key === 'Escape' && menu !== 'pause') { e.preventDefault(); e.stopPropagation(); back(); } });

  // small picture of a table for the selection cards
  function drawPreview(cv, t) {
    const Tp = t.build();
    const off = document.createElement('canvas');
    const k = 0.5;
    off.width = 540 * k; off.height = 1080 * k;
    const c = off.getContext('2d');
    c.scale(k, k);
    import('./art.js').then(({ paintBase, paintOver, insertShape }) => {
      if (!alive) return;
      paintBase(c, Tp); paintOver(c, Tp);
      for (const Lm of Tp.lamps) if (Math.random() < 0.5) insertShape(c, Lm, true, 1);
      const x = cv.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 200);
      g.addColorStop(0, '#0a0718'); g.addColorStop(1, t.color + '55');
      x.fillStyle = g; x.fillRect(0, 0, 320, 200);
      // the upper two thirds of the table, slightly tilted like looking into the cabinet
      x.save();
      x.translate(160, 8);
      x.transform(1, 0, -0.12, 1, 0, 0);
      x.drawImage(off, 0, 0, 270, 380, -96, 0, 216, 304);
      x.restore();
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 160, 320, 40);
    });
  }

  // ---------- HUD ----------
  const hudCache = {};
  const setText = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } };
  const setHidden = (id, v) => { if (hudCache['h' + id] !== v) { hudCache['h' + id] = v; $(id).hidden = v; } };
  function ballsHtml(g) { const n = g.ballsTotal + g.extraBalls, cur = g.ball; let s = ''; for (let i = 1; i <= Math.max(n, cur); i++) s += `<i class="${i < cur ? 'off' : ''}"></i>`; return s; }
  function hud(dt) {
    const g = game;
    const playing = mode === 'play' || mode === 'paused';
    const st = g.state === 'bonus' ? 'bonus' : playing && g.state === 'play' ? 'play' : mode === 'over' ? 'over' : 'attract';
    const top = data.tables[table.id];
    const attract = [[table.name.toUpperCase(), 'PINBALL ARCADE'], ['REKORD', fmt(top.best)], ...(top.top[1] ? [['PLATZ 2', fmt(top.top[1].s)]] : []), ['DRÜCKE START', coarse ? 'Tippe auf Spielen' : 'Enter oder Spielen']];
    const ds = { mode: st, score: g.score, ball: g.ball, balls: g.ballsTotal, mult: g.mult, info: g.mb.active ? 'MULTIBALL' : g.combo > 1 ? `COMBO ${g.combo}` : '', attract, bonus: g.bonusInfo, };
    ds.info = st === 'bonus' ? null : ds.info;
    if (st === 'bonus') ds.info = g.bonusInfo;
    const target = L.mode === 'side' ? dmd : L.mode === 'top' ? dmd2 : null;
    if (target) target.update(dt, { ...ds, info: st === 'bonus' ? g.bonusInfo : ds.info });
    if (L.mode === 'side') {
      setText('pb-score', fmt(g.score));
      const bh = ballsHtml(g); if (hudCache.balls !== bh) { hudCache.balls = bh; $('pb-balls').innerHTML = bh; }
      setText('pb-mult', g.mult + '×'); $('pb-mult').classList.toggle('on', g.mult > 1);
      setHidden('pb-combo', !(g.combo > 1 && g.comboT > 0)); setText('pb-combo', `COMBO ×${g.combo}`);
      setHidden('pb-mbchip', !g.mb.active);
      setHidden('pb-save', !(g.saveT > 0));
      setText('pb-best', fmt(top.best));
      const misKey = g.missions.map((m) => m.prog + '/' + m.goal + (m.done ? 'd' : '')).join(',') + g.missionRound;
      if (hudCache.mis !== misKey) {
        hudCache.mis = misKey;
        const cur = g.activeMission;
        $('pb-mis').innerHTML = g.missions.map((m, i) => `<div class="pb-mi${m.done ? ' done' : ''}${m === cur ? ' cur' : ''}"><b>${m.done ? '✓' : i + 1}</b><span>${esc(m.name)}</span><span>${m.prog}/${m.goal}</span></div>${m === cur ? `<div class="pb-bar"><i style="width:${(m.prog / m.goal) * 100}%"></i></div><div class="pb-note">${esc(m.desc)}</div>` : ''}`).join('');
        setText('pb-tname', `Missionen · Runde ${g.missionRound}`);
      }
      if (!hudCache.keys) { hudCache.keys = 1; $('pb-keys').innerHTML = '<kbd>← / A</kbd><span>linker Flipper</span><kbd>→ / D</kbd><span>rechter Flipper</span><kbd>Leertaste</kbd><span>Abschuss halten</span><kbd>Q W E</kbd><span>Anstossen</span><kbd>Esc</kbd><span>Pause</span><kbd>M</kbd><span>Ton</span>'; }
    } else if (L.mode === 'overlay') {
      setText('pb-ovs', fmt(g.score));
      const cur = g.activeMission;
      const line = st === 'bonus' ? `Bonus ${fmt(g.bonusInfo.shown)}` : g.mb.active ? 'MULTIBALL · Jackpots leuchten' : g.saveT > 0 ? 'BALL SAVE aktiv' : g.combo > 1 && g.comboT > 0 ? `COMBO ×${g.combo}` : cur ? `${cur.name} ${cur.prog}/${cur.goal}` : '';
      setText('pb-ovm', st === 'attract' ? table.name : line);
      const bh = ballsHtml(g); if (hudCache.ovb !== bh) { hudCache.ovb = bh; $('pb-ovb').innerHTML = bh; }
      setText('pb-ovx', g.mult + '×'); $('pb-ovx').classList.toggle('on', g.mult > 1);
    }
    // phone: short messages under the score
    if (L.mode === 'overlay') {
      const m = hud.msg;
      if (m && m.t > 0) { m.t -= dt; setHidden('pb-ovmsg', false); setText('pb-ovmsg', m.text + (m.sub ? ' · ' + m.sub : '')); $('pb-ovmsg').style.top = (L.rect.y + 64) + 'px'; }
      else setHidden('pb-ovmsg', true);
    } else setHidden('pb-ovmsg', true);
    // launcher hint and nudge button
    const showLaunch = canLaunch() && !menu;
    setHidden('pb-launch', !(showLaunch && (coarse || input.lastDevice === 'touch')));
    setHidden('pb-nudge', !(mode === 'play' && set.nudge && (coarse || input.lastDevice === 'touch')));
    if (zonesT > 0) { zonesT -= dt; if (zonesT <= 0.6) $('pb-zones').style.opacity = String(Math.max(0, zonesT / 0.6)); if (zonesT <= 0) $('pb-zones').hidden = true; }
  }

  // ---------- effects of the game ----------
  function effects() {
    const g = game;
    for (const f of g.fx) {
      if (f.type === 'sound') { if (mode === 'play' || f.name === 'gameOver' || f.name === 'bonusTick') audio.play(f.name, f.v); }
      else if (f.type === 'msg') { dmd.push(f); dmd2.push(f); hud.msg = { text: f.text, sub: f.sub, t: f.t }; renderer.effect(f, T); }
      else if (f.type === 'music') audio.music(table.id, f.mode);
      else if (f.type === 'over') finishGame();
      else renderer.effect(f, T);
    }
    g.fx.length = 0;
  }

  // ---------- loop ----------
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    const plunge = input.update();
    if (game) {
      if (mode === 'play') {
        game.setPlunge(canLaunch() ? plunge : null);
        acc += dt;
        let n = 0;
        while (acc >= TICK && n < 14) { game.tick(); acc -= TICK; n++; }
        if (n >= 14) acc = 0;
        if (game.state === 'play' || game.state === 'bonus') playSec += dt;
        // rolling sound from the fastest free ball
        let v = 0, ramp = false;
        for (const b of game.world.balls) if (!b.held && b.speed > v) { v = b.speed; ramp = !!b.ramp; }
        audio.roll(v, ramp);
        autoQuality(dt);
      } else if (mode === 'menu' || mode === 'over') {
        acc += dt;
        let n = 0;
        while (acc >= TICK && n < 6) { game.tick(); acc -= TICK; n++; }
        if (n >= 6) acc = 0;
      }
      effects();
      renderer.draw(game, mode === 'paused' ? 1 : acc / TICK, mode === 'paused' ? 0 : dt, { plungeHint: canLaunch() });
      hud(dt);
    }
    if (set.showFps) { fps.n++; fps.t += dt; if (fps.t > 0.5) { fps.v = Math.round(fps.n / fps.t); fps.n = 0; fps.t = 0; $('pb-fps').textContent = `${fps.v} fps · ${quality}`; } }
  }

  // automatic quality (shared/perf.js): only while a ball is in play, after a settling time, over
  // several seconds, one step at a time, never for a quality chosen by hand
  const autoQ = new AutoQuality({
    levels: ['low', 'medium', 'high'], level: quality, enabled: () => set.quality === 'auto',
    apply: (q) => { quality = q; renderer.setQuality(q); layout(); },
  });
  function autoQuality(dt) { autoQ.frame(dt, { playing: mode === 'play' }); }

  setTable(table, true);
  $('pb-fps').hidden = !set.showFps;
  openMenu('title');
  audio.theme = table.id;
  raf = requestAnimationFrame(frame);
  // the first touch or key also unlocks the sound and starts the attract music
  const unlock = () => { audio.resume(); if (mode === 'menu' && audio.mode === 'off') audio.music(table.id, 'attract'); };
  on(root, 'pointerdown', unlock); on(window, 'keydown', unlock);
  if (ctx.intent && TABLES.some((t) => t.id === ctx.intent)) { setTable(byId(ctx.intent), true); }

  const dev = { get game() { return game; }, get T() { return T; }, renderer, audio, input, data, startGame, pause, resume, openMenu, setTable: (id) => setTable(byId(id), true), layout: () => L, action };
  window.__pinball = dev;

  return {
    unmount() {
      theme.release();
      if (game && (mode === 'play' || mode === 'paused') && game.state !== 'over') { data.tables[table.id].time += playSec; data.totals.time += playSec; }
      store.save(data);
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(saveTimer); clearTimeout(ro.t);
      ac.abort();
      ro.disconnect();
      input.dispose();
      audio.close();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('pb');
      if (window.__pinball === dev) delete window.__pinball;
    },
  };
}
