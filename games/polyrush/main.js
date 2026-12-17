import * as THREE from 'three';
import { TRACKS, DIFF } from './tracks.js';
import { buildTrack } from './builder.js';
import { Race, GhostPlayer, encodeGhost, decodeGhost, progressCurve, PROG_STEP, GHOST_EVERY } from './race.js';
import { View, QUALITY } from './render.js';
import { THEMES } from './themes.js';
import { AudioEngine } from './audio.js';
import { store } from './net.js';
import { lb, profile } from '../../shared/net.js';
import { css as CSS, html as HTML } from './ui.js';
import { DT, SURF, fmtTime, fmtDelta, medalFor, medalTimes, MEDALS, clamp, zurichDate } from './common.js';
import { runHeadless, Bot } from './bot.js';
import { basisQuat } from './physics.js';
import { Input, glyph, navMove } from './input.js';
import {
  PIECES, PIECE, SURF_OPTS, WALL_OPTS, THEME_KEYS, WIDTHS, defaultParams, makeDef, overlapPieces,
  encodeTrack, decodeTrack, generateTrack, dailySeed,
} from './editor.js';
import { useTheme } from '../../shared/ui/theme.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (i) => String(i + 1).padStart(2, '0');
const DIFF_COLORS = ['', '#14b87c', '#2456ff', '#ff8a1f', '#ff4436', '#9b1dff'];
const CAR_COLORS = ['#ff4b2b', '#2456ff', '#14b87c', '#ffcc29', '#f2f4f7', '#9b1dff', '#ff3d9a', '#20242e'];
const PURPLE = '#a64dff';

TRACKS.forEach((d, i) => { d.kind = 'campaign'; d.index = i; });

// The racing game as a module of the site: mount() builds it into a container,
// unmount() removes it again with everything it started (loop, sound, listeners, WebGL).
function isTypingTarget(t) {
  if (!t) return false;
  if (t instanceof HTMLTextAreaElement || t.isContentEditable) return true;
  return t instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color'].includes(t.type);
}

export function mount(root, ctx = {}) {
  const ac = new AbortController();
  let alive = true;
  // window and document listeners all end with the AbortController
  const addEventListener = (t, f, o) => window.addEventListener(t, f, { ...(o && typeof o === 'object' ? o : {}), signal: ac.signal });
  const docListen = (t, f, o) => document.addEventListener(t, f, { ...(o && typeof o === 'object' ? o : {}), signal: ac.signal });
  const later = (fn, ms) => setTimeout(() => { if (alive) fn(); }, ms);
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('pr');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#3d6bff', accentInk: '#ffffff' });
  root.innerHTML = HTML;
  let onLb = null;

  const data = store.load();
  const audio = new AudioEngine();
  const input = new Input();
  const cache = new Map();
  function getTrack(def) {
    let t = cache.get(def.id);
    if (!t) {
      t = buildTrack(def, def.kind === 'campaign' ? def.index : -1);
      cache.set(def.id, t);
      if (cache.size > 30) cache.delete(cache.keys().next().value);
    } else if (t.def !== def) {
      // same geometry, newer definition (author time, name): keep the built track, swap the def
      if (def.spans && !def.spans.length && t.def.spans) def.spans.push(...t.def.spans);
      t.def = def;
    }
    return t;
  }

  let view = null;
  const G = {
    screen: 'boot',
    tab: 'campaign',
    sel: { campaign: TRACKS[0].id, custom: null, community: null },
    sceneId: null,
    def: null, race: null, test: false,
    acc: 0,
    prevP: new THREE.Vector3(), prevQ: new THREE.Quaternion(), curQ: new THREE.Quaternion(),
    rP: new THREE.Vector3(), rQ: new THREE.Quaternion(),
    gP: [new THREE.Vector3(), new THREE.Vector3()], gQ: [new THREE.Quaternion(), new THREE.Quaternion()],
    menuP: new THREE.Vector3(), menuQ: new THREE.Quaternion(),
    ghostSelf: null, ghostRec: null, recInfo: null, recToken: null, ghostMem: {}, synced: false,
    refProg: null, deltaB: -1,
    lastEnter: 0, lastEnterP: new THREE.Vector3(),
    splitT: 0, msgT: 0, teleport: false, sparks: false,
    fps: 0, frames: 0, fpsT: 0, finishInfo: null, settingsOpen: false, nameOpen: false, codeOpen: false,
    daily: null, hudKey: '',
    ed: null, rp: null,
  };

  // ---------- tracks: campaign, own workshop tracks, community, daily ----------
  const allUnlocked = () => !!G.unlockAll;
  const isUnlocked = (def) => def.kind !== 'campaign' || def.index === 0 || allUnlocked() || store.peek(TRACKS[def.index - 1].id).finished;
  function nextCampaign() {
    for (const d of TRACKS) if (isUnlocked(d) && !store.peek(d.id).finished) return d;
    return TRACKS.find((d) => d.id === G.sel.campaign) || TRACKS[TRACKS.length - 1];
  }

  const customDefs = new Map(); // entry.key -> def (rebuilt when the entry changes)
  function defOfEntry(e) {
    const sig = JSON.stringify([e.name, e.theme, e.width, e.pieces, e.author, e.by]);
    const c = customDefs.get(e.key);
    if (c && c.sig === sig) return c.def;
    const def = makeDef(e);
    def.kind = 'custom';
    def.entry = e;
    def.desc = e.imported ? `Importiert${e.by ? ` · von ${e.by}` : ''}` : 'Eigene Strecke aus der Werkstatt.';
    customDefs.set(e.key, { sig, def });
    return def;
  }
  const customList = () => data.custom.map(defOfEntry);

  const communityDefs = new Map(); // code -> def
  function communityList() {
    const out = [];
    for (const c of lb.community()) {
      let def = communityDefs.get(c.code);
      if (def === undefined) {
        const t = decodeTrack(c.code);
        def = t ? makeDef({ ...t, by: c.by }) : null;
        if (def && def.id !== c.id) def = null; // code does not match its id: ignore
        if (def) { def.kind = 'community'; def.desc = `Von ${c.by} geteilt.`; def.code = c.code; }
        communityDefs.set(c.code, def);
      }
      if (def && def.author != null) { def.by = c.by; def.mine = c.mine; out.push(def); }
    }
    return out;
  }

  const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  function dateLabel(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return `${DAYS[wd]}, ${d}. ${MONTHS[m - 1]}`;
  }
  function getDaily() {
    const date = zurichDate();
    if (G.daily && G.daily.date === date) return G.daily.def;
    const g = generateTrack(dailySeed(date), { name: 'Tagesstrecke' });
    if (!g) return null;
    const def = g.def;
    def.id = 'd' + date.replace(/-/g, '');
    def.name = 'Tagesstrecke';
    def.kind = 'daily';
    def.date = date;
    def.desc = 'Jeden Tag eine neue Strecke, für alle gleich. Um Mitternacht kommt die nächste.';
    cache.set(def.id, g.track);
    G.daily = { date, def };
    return def;
  }

  function defById(id) {
    if (!id) return null;
    return TRACKS.find((d) => d.id === id) || customList().find((d) => d.id === id) || communityList().find((d) => d.id === id)
      || (G.daily?.def.id === id ? G.daily.def : null);
  }

  const trackTitle = (def) => (def.kind === 'campaign' ? `${num(def.index)} ${def.name}` : def.kind === 'daily' ? `Tagesstrecke · ${dateLabel(def.date)}` : def.name);
  // Times go online for tracks other people can drive too.
  const isShared = (def) => def.kind === 'campaign' || def.kind === 'daily' || def.kind === 'community' || lb.community().some((c) => c.id === def.id);

  function detectQuality() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const tablet = coarse && Math.min(screen.width, screen.height) >= 700;
    if (cores <= 2 || (coarse && !tablet)) return 'low';
    return 'medium';
  }

  // ---------- scene management ----------
  function ensureScene(def, force = false) {
    if (!def || (G.sceneId === def.id && !force)) return;
    const tr = getTrack(def);
    view.setTrack(tr, data.carColor);
    G.sceneId = def.id;
    const s = tr.startPose;
    G.menuP.fromArray(s.p);
    basisQuat(new THREE.Vector3().fromArray(s.F), new THREE.Vector3().fromArray(s.U), G.menuQ);
    buildMinimap(tr);
  }

  function applyQuality(q) {
    data.quality = q;
    store.save();
    view.setQuality(q);
    const id = G.sceneId;
    G.sceneId = null;
    if (G.screen === 'editor' && G.ed) edRebuild(true);
    else if (id) ensureScene(G.race?.track.def || defById(id) || TRACKS[0]);
    if (G.race) view.setGateStates(G.race.cpHit);
    $('q-label').textContent = QUALITY[q].label;
    renderSettings();
  }

  // ---------- screens ----------
  const SCREENS = ['menu', 'tracks', 'pause', 'finish', 'editor', 'replay'];
  function setScreen(name) {
    G.screen = name;
    // a tapped button keeps focus on iPad; Enter must not click it again during the race
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    for (const s of SCREENS) $('scr-' + s).hidden = name !== s;
    $('hud').hidden = !['race', 'pause', 'finish'].includes(name);
    $('touch').hidden = !(name === 'race' && touchEnabled());
    root.classList.toggle('touch-ui', touchEnabled());
    root.dataset.screen = name;
    if (name !== 'editor') view?.setEditorMarks(null, []);
    audio.setMusicMode(name === 'race' ? 'race' : 'menu');
    if (input.last === 'pad') later(focusFirst, 30);
  }

  function focusFirst() {
    const root = activeRoot();
    if (!root || (document.activeElement && root.contains(document.activeElement) && document.activeElement !== document.body)) return;
    const el = root.querySelector('.btn.primary:not([disabled]), .tcard.sel, button:not([disabled])');
    el?.focus();
  }

  function activeRoot() {
    if (G.codeOpen) return $('scr-code');
    if (G.nameOpen) return $('scr-name');
    if (G.settingsOpen) return $('scr-settings');
    if (SCREENS.includes(G.screen)) return $('scr-' + G.screen);
    return null;
  }

  function openMenu() {
    G.race = null;
    G.test = false;
    ensureScene(defById(G.sel.campaign) || nextCampaign());
    updateMenu();
    setScreen('menu');
  }

  function openTracks(tab) {
    G.race = null;
    G.test = false;
    if (tab) G.tab = tab;
    renderTabs();
    renderGrid();
    renderDetail();
    const d = selectedDef();
    if (d) ensureScene(d);
    setScreen('tracks');
  }

  function updateMenu() {
    const nd = nextCampaign();
    $('play-sub').textContent = `${num(nd.index)} · ${nd.name}`;
    $('player-name').textContent = data.name || 'Fahrer';
    $('avatar').textContent = (data.name || '?').slice(0, 1).toUpperCase();
    $('avatar').style.setProperty('--car', data.carColor);
    $('q-label').textContent = QUALITY[data.quality]?.label || '';
    const counts = [0, 0, 0, 0, 0];
    let done = 0;
    for (const t of TRACKS) { const r = store.peek(t.id); if (r.finished) done++; counts[r.medal || 0]++; }
    $('medal-sum').innerHTML =
      `<span class="muted">${done} / ${TRACKS.length} beendet</span>` +
      [4, 3, 2, 1].map((m) => `<span title="${MEDALS[m].name}"><i class="medal" style="--c:${MEDALS[m].color}"></i>${counts[m]}</span>`).join('');
    const st = lb.status(), el = $('lb-status');
    el.textContent = st.text;
    el.className = 'lb-status ' + st.kind;
    // daily
    const dd = G.daily?.def;
    if (dd) {
      const r = store.peek(dd.id);
      const rows = lb.rankings(dd.id, data.name, r.pb);
      const rank = rows.findIndex((x) => x.me) + 1;
      $('daily-sub').textContent = r.pb != null
        ? `${dateLabel(dd.date)} · ${fmtTime(r.pb)}${rank && rows.length > 1 ? ` · Platz ${rank} von ${rows.length}` : ''}`
        : `${dateLabel(dd.date)} · noch nicht gefahren`;
    }
    $('ed-sub').textContent = data.custom.length ? `${data.custom.length} eigene ${data.custom.length === 1 ? 'Strecke' : 'Strecken'}` : 'Baue deine eigene Strecke';
    renderKeyHints();
  }

  function renderKeyHints() {
    const pad = input.last === 'pad', k = input.kind;
    $('menu-keys').innerHTML = pad
      ? `<kbd>${glyph(k, 'gas')}</kbd> Gas <kbd>${glyph(k, 'brake')}</kbd> Bremse <kbd>${glyph(k, 'steer')}</kbd> Lenken <kbd>${glyph(k, 'cp')}</kbd> Checkpoint <kbd>${glyph(k, 'restart')}</kbd> Neustart <kbd>${glyph(k, 'cam')}</kbd> Kamera`
      : '<kbd>W</kbd> Gas <kbd>S</kbd> Bremse <kbd>A</kbd><kbd>D</kbd> Lenken <kbd>R</kbd> Neustart <kbd>Enter</kbd> Checkpoint (2× Start) <kbd>C</kbd> Kamera';
    $('hud-hint').innerHTML = pad
      ? `<span><kbd>${glyph(k, 'gas')}</kbd> zum Starten</span><span><kbd>${glyph(k, 'cp')}</kbd> Checkpoint, 2× Start</span><span><kbd>${glyph(k, 'restart')}</kbd> Neustart</span><span><kbd>${glyph(k, 'pause')}</kbd> Pause</span>`
      : input.last === 'touch' || touchEnabled() && input.last !== 'kb'
        ? '<span>Gas geben zum Starten</span><span>Links ziehen zum Lenken</span>'
        : '<span><kbd>W</kbd> zum Starten</span><span><kbd>Enter</kbd> Checkpoint, 2× Start</span><span><kbd>R</kbd> Neustart</span><span><kbd>Esc</kbd> oder <kbd>P</kbd> Pause</span>';
  }

  // ---------- track list ----------
  function listFor(tab) {
    if (tab === 'campaign') return TRACKS;
    if (tab === 'custom') return customList();
    const out = communityList();
    const d = G.daily?.def;
    return d ? [d, ...out] : out;
  }

  function selectedDef() {
    const list = listFor(G.tab);
    let d = list.find((x) => x.id === G.sel[G.tab]);
    if (!d && G.tab === 'campaign') d = nextCampaign();
    if (!d) d = list[0] || null;
    if (d) G.sel[G.tab] = d.id;
    return d;
  }

  function renderTabs() {
    document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === G.tab)));
    $('custom-actions').hidden = G.tab !== 'custom';
  }

  function cardHtml(def) {
    const r = store.peek(def.id), ok = isUnlocked(def);
    const medal = def.author != null && r.medal ? `<i class="medal" style="--c:${MEDALS[r.medal].color}" title="${MEDALS[r.medal].name}"></i>` : def.author != null ? '<i class="medal empty"></i>' : '';
    const head = def.kind === 'campaign' ? `<span class="tnum display">${num(def.index)}</span>`
      : def.kind === 'daily' ? '<span class="tbadge">Heute</span>'
      : `<span class="tswatch" style="--a:${THEMES[def.theme].skyTop};--b:${THEMES[def.theme].ground[0]}"></span>`;
    const sub = def.kind === 'community' ? `von ${esc(def.by)}` : def.kind === 'custom' && def.author == null ? 'Nicht validiert' : '';
    return `
      <div class="top">${head}${ok ? medal : ''}</div>
      <div class="tname">${esc(def.kind === 'daily' ? dateLabel(def.date) : def.name)}</div>
      <div class="diff" title="${DIFF[def.diff]}">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= def.diff ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tpb">${ok ? (r.pb != null ? fmtTime(r.pb) : sub || 'Noch nicht gefahren') : 'Gesperrt'}</div>`;
  }

  function renderGrid() {
    const grid = $('track-grid');
    grid.innerHTML = '';
    const list = listFor(G.tab), cur = selectedDef();
    if (!list.length) {
      grid.innerHTML = G.tab === 'custom'
        ? '<p class="empty">Noch keine eigenen Strecken. Bau eine in der Werkstatt oder füge einen Code ein, den dir jemand geschickt hat.</p>'
        : `<p class="empty">${lb.online ? 'Noch niemand hat eine Strecke geteilt. Bau eine in der Werkstatt und veröffentliche sie.' : 'Geteilte Strecken erscheinen hier, sobald die Online-Rangliste verbunden ist.'}</p>`;
    }
    for (const def of list) {
      const ok = isUnlocked(def);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tcard' + (def === cur ? ' sel' : '') + (def.kind === 'daily' ? ' daily' : '');
      b.dataset.id = def.id;
      b.disabled = !ok;
      b.style.setProperty('--dc', DIFF_COLORS[def.diff]);
      b.innerHTML = cardHtml(def);
      b.addEventListener('click', () => selectCard(def));
      b.addEventListener('focus', () => { if (input.last !== 'kb' || G.screen === 'tracks') selectCard(def, true); });
      b.addEventListener('dblclick', () => ok && startRace(def));
      grid.appendChild(b);
    }
    const done = TRACKS.filter((t) => store.peek(t.id).finished).length;
    $('tracks-progress').textContent = G.tab === 'campaign' ? `${done} von ${TRACKS.length} beendet` : '';
  }

  function selectCard(def, quiet) {
    if (G.sel[G.tab] === def.id) return;
    if (!quiet) { audio.unlock(); audio.click(); }
    G.sel[G.tab] = def.id;
    document.querySelectorAll('#track-grid .tcard').forEach((c) => c.classList.toggle('sel', c.dataset.id === def.id));
    renderDetail();
    ensureScene(def);
  }

  function leaderboardRows(def, limit = 10) {
    const r = store.peek(def.id);
    const rows = lb.rankings(def.id, data.name, r.pb);
    if (!rows.length) return '<div class="lb-empty">Noch keine Zeiten. Fahr die erste!</div>';
    return rows.slice(0, limit).map((row, k) => {
      const m = medalFor(row.ms, def.author);
      const local = row.localOnly && lb.online && isShared(def) ? ' <span class="tag-local">nur hier</span>' : '';
      return `<div class="lb-row${row.me ? ' me' : ''}"><span class="rk">${k + 1}.</span><span class="nm">${m ? `<i class="medal" style="--c:${MEDALS[m].color}"></i> ` : ''}${esc(row.name)}${row.me ? ' (du)' : ''}${local}</span><span>${fmtTime(row.ms)}</span></div>`;
    }).join('');
  }

  const lbSourceNote = () => esc(lb.status().text);

  // Times driven while offline or before getting write access go online as soon as possible.
  function syncLocalTimes() {
    if (G.synced || !lb.online || !lb.canWrite || !lb.loaded) return;
    G.synced = true;
    const mine = lb.myDoc()?.times || {};
    const defs = [...TRACKS, ...(G.daily ? [G.daily.def] : []), ...communityList()];
    for (const t of defs) {
      const r = store.peek(t.id);
      if (r.pb == null || (mine[t.id] && mine[t.id].ms <= r.pb)) continue;
      lb.submit(t.id, r.pb, r.cps || [], store.ghost(t.id), data.name);
    }
  }

  function saveName(v) {
    v = String(v || '').trim().slice(0, 18);
    if (!v) return false;
    data.name = v;
    store.save();
    profile.setName(v);
    updateMenu();
    if (G.screen === 'tracks') renderDetail();
    $('p-name-cur').textContent = v;
    return true;
  }

  function medalList(def, r) {
    const mt = medalTimes(def.author);
    if (!mt) return '<p class="hint">Diese Strecke ist noch nicht validiert. Fahr sie in der Werkstatt einmal ins Ziel, dann wird deine Zeit zur Autor-Medaille.</p>';
    return `<div class="medal-list">${[4, 3, 2, 1].map((m) => `
      <div class="mrow${r.medal >= m ? ' got' : ''}"><i class="medal" style="--c:${MEDALS[m].color}"></i>${MEDALS[m].name}${r.medal >= m ? ' ✓' : ''}<span class="t">${fmtTime(mt[m])}</span></div>`).join('')}</div>`;
  }

  function renderDetail() {
    const def = selectedDef(), el = $('detail');
    if (!def) {
      el.innerHTML = G.tab === 'custom'
        ? '<span class="eyebrow">Werkstatt</span><h3 class="d-name display">Eigene Strecken</h3><p class="d-desc">Stecke aus Kurven, Loopings, Sprüngen und Hindernissen deine eigene Strecke zusammen, fahr sie einmal ins Ziel und teile sie.</p><button class="btn primary" id="d-new" type="button"><span class="lbl">Neue Strecke</span><small>N</small></button>'
        : '<span class="eyebrow">Community</span><h3 class="d-name display">Noch leer</h3><p class="d-desc">Hier erscheinen Strecken, die Spieler aus der Werkstatt veröffentlichen.</p>';
      $('d-new')?.addEventListener('click', () => edNew());
      return;
    }
    const r = store.peek(def.id), ok = isUnlocked(def), tr = getTrack(def);
    const theme = THEMES[def.theme];
    const eyebrow = def.kind === 'campaign' ? `Strecke ${num(def.index)} · ${esc(theme.name)}`
      : def.kind === 'daily' ? `Tagesstrecke · ${esc(theme.name)}`
      : def.kind === 'community' ? `Community · ${esc(theme.name)}` : `Eigene Strecke · ${esc(theme.name)}`;
    const ideal = idealTime(def);
    const hasGhost = !!(G.ghostMem[def.id] || store.ghost(def.id));
    let actions = '';
    if (ok) actions += `<button class="btn primary" id="d-play" type="button"><span class="lbl">Fahren</span><small>Enter</small></button>`;
    const extra = [];
    if (hasGhost && r.pb != null) extra.push('<button class="btn" id="d-replay" type="button"><span>Replay deiner Bestzeit</span><span aria-hidden="true">▶</span></button>');
    if (def.kind === 'custom') {
      extra.push('<button class="btn" id="d-edit" type="button"><span>In der Werkstatt bearbeiten</span><kbd>E</kbd></button>');
      extra.push(`<button class="btn" id="d-share" type="button"><span>${def.author == null ? 'Teilen (erst validieren)' : 'Teilen'}</span><span aria-hidden="true">↗</span></button>`);
      extra.push('<button class="btn danger" id="d-del" type="button"><span>Löschen</span></button>');
    }
    if (def.kind === 'community' || def.kind === 'daily') extra.push('<button class="btn" id="d-copy" type="button"><span>Als Vorlage in die Werkstatt</span><span aria-hidden="true">→</span></button>');
    el.innerHTML = `
      <div>
        <span class="eyebrow">${eyebrow}</span>
        <h3 class="d-name display">${esc(def.kind === 'daily' ? dateLabel(def.date) : def.name)}</h3>
      </div>
      <div class="row" style="align-items:center"><span class="chip" style="--dc:${DIFF_COLORS[def.diff]}">${DIFF[def.diff]}</span><span class="muted">${Math.round(tr.length / 10) * 10} m · ${tr.cpCount} Checkpoints</span></div>
      ${def.desc ? `<p class="d-desc">${esc(def.desc)}</p>` : ''}
      ${medalList(def, r)}
      <div class="pb-line"><span>Deine Bestzeit</span><strong>${r.pb != null ? fmtTime(r.pb) : '–'}</strong></div>
      ${ideal && r.pb != null && ideal < r.pb - 5 ? `<div class="pb-line ideal"><span title="Summe deiner besten Sektoren">Idealzeit aus besten Sektoren</span><strong>${fmtTime(ideal)}</strong></div>` : ''}
      <div>
        <span class="eyebrow">Rangliste</span>
        <div class="lb" style="margin-top:8px">${leaderboardRows(def)}</div>
        ${isShared(def) ? `<p class="lb-src" style="margin-top:8px">${lbSourceNote()}</p>` : '<p class="lb-src" style="margin-top:8px">Eigene Strecken haben eine Online-Rangliste, sobald du sie veröffentlichst.</p>'}
      </div>
      ${actions}
      ${extra.length ? `<div class="d-extra">${extra.join('')}</div>` : ''}
      ${!ok ? `<p class="hint">Beende zuerst Strecke ${num(def.index - 1)}, um diese Strecke freizuschalten.</p>` : ''}`;
    $('d-play')?.addEventListener('click', () => startRace(def));
    $('d-replay')?.addEventListener('click', () => openReplay(def, null, 'Bestzeit'));
    $('d-edit')?.addEventListener('click', () => edOpen(def.entry));
    $('d-share')?.addEventListener('click', () => shareTrack(def.entry));
    $('d-del')?.addEventListener('click', (ev) => deleteCustom(def.entry, ev.currentTarget));
    $('d-copy')?.addEventListener('click', () => {
      const t = decodeTrack(encodeTrack({ ...def, pieces: def.pieces }));
      edOpen(addCustom({ ...t, name: def.kind === 'daily' ? `Tagesstrecke ${def.date}` : `${def.name} (Kopie)`, author: null, by: '' }));
    });
  }

  // ---------- sectors ----------
  const sectorsOf = (cps, ms) => [...cps, ms].map((t, i, a) => Math.round(t - (i ? a[i - 1] : 0)));
  function idealTime(def) {
    const r = store.peek(def.id);
    if (!r.bestSec || !r.bestSec.length) return null;
    return r.bestSec.reduce((a, b) => a + b, 0);
  }

  // ---------- race ----------
  function startRace(def, opts = {}) {
    if (!def || !isUnlocked(def)) return;
    audio.unlock();
    G.test = !!opts.test;
    if (def.kind !== 'custom' || !G.test) G.sel[def.kind === 'daily' ? 'community' : def.kind] = def.id;
    ensureScene(def);
    const tr = getTrack(def);
    G.def = def;
    G.race = new Race(tr);
    G.acc = 0;
    G.teleport = true;
    G.finishInfo = null;
    G.splitT = 0;
    G.msgT = 0;
    G.lastEnter = 0;
    view.setGateStates([]);
    view.clearSkids();
    loadGhosts(tr);
    $('hud-track').textContent = trackTitle(def);
    $('p-exit-lbl').textContent = G.test ? 'Zurück in die Werkstatt' : 'Zur Streckenauswahl';
    resetDelta();
    setScreen('race');
    view.snapCamera = true;
  }

  function resetDelta() {
    G.deltaB = -1;
    const el = $('hud-delta');
    el.textContent = '';
    el.className = 'hud-delta';
  }

  // Own best run: memory first (just driven), then this device, then the copy saved online.
  function loadGhosts(tr) {
    const id = tr.def.id;
    G.ghostSelf = null;
    G.ghostRec = null;
    G.recInfo = null;
    const token = (G.recToken = {});
    const rec = store.peek(id);
    G.refProg = data.liveDelta && rec.prog && rec.prog.length ? rec.prog : null;
    const useSelf = (f) => {
      G.ghostSelf = data.ghostSelf ? new GhostPlayer(f) : null;
      if (!G.refProg && data.liveDelta && rec.pb != null) G.refProg = rec.prog = progressCurve(tr, f);
    };
    let f = G.ghostMem[id];
    if (!f) {
      const b = store.ghost(id);
      f = b && decodeGhost(b);
      if (f) G.ghostMem[id] = f;
    }
    if (f) useSelf(f);
    else if (lb.online && lb.uid && lb.myDoc()?.times?.[id]) {
      lb.fetchGhost(lb.uid, id).then((d) => {
        if (G.recToken !== token || !d?.data) return;
        const g = decodeGhost(d.data);
        if (g) { G.ghostMem[id] = g; useSelf(g); }
      });
    }
    if (data.ghostRecord && lb.online) {
      const best = lb.rankings(id, data.name, null).filter((r) => !r.localOnly)[0];
      if (best && !best.me) {
        lb.fetchGhost(best.id, id).then((d) => {
          if (G.recToken !== token || !d?.data) return;
          const g = decodeGhost(d.data);
          if (g) { G.ghostRec = new GhostPlayer(g); G.recInfo = best; }
        });
      }
    }
  }

  function restart() {
    if (!G.race) return;
    G.race.reset();
    loadGhosts(G.race.track);
    G.teleport = true;
    G.finishInfo = null;
    G.splitT = 0;
    G.lastEnter = 0;
    view.setGateStates([]);
    view.clearSkids();
    resetDelta();
    setScreen('race');
  }

  // Enter: back to the last checkpoint at a standstill, clock keeps running.
  // Enter again right away (or without having driven off) goes back to the start.
  function respawn() {
    const race = G.race;
    if (!race) return;
    if (race.finished || race.lastCp == null) { restart(); showMsg('Start', 0.8); return; }
    const now = race.tick;
    if (G.lastEnter && ((now - G.lastEnter) * DT < 1.5 || race.car.p.distanceTo(G.lastEnterP) < 3)) {
      restart();
      showMsg('Start', 0.8);
      return;
    }
    race.respawn();
    G.teleport = true;
    G.lastEnter = now || 1;
    G.lastEnterP.copy(race.car.p);
    view.setGateStates(race.cpHit);
    audio.respawn();
    showMsg('Checkpoint', 0.8);
  }

  function pause(on) {
    $('p-name-cur').textContent = data.name || '';
    if (on && G.screen === 'race') setScreen('pause');
    else if (!on && G.screen === 'pause') { setScreen('race'); G.acc = 0; }
  }

  function exitRace() {
    if (G.test && G.ed) edResume();
    else openTracks(G.def ? ({ campaign: 'campaign', custom: 'custom' })[G.def.kind] || 'community' : undefined);
  }

  function showSplit(delta) {
    const el = $('hud-split');
    el.textContent = fmtDelta(delta);
    el.className = 'hud-split show ' + (delta <= 0 ? 'ahead' : 'behind');
    G.splitT = 2.4;
  }

  function showMsg(text, t = 1.6) {
    const el = $('hud-msg');
    el.textContent = text;
    el.classList.add('show');
    G.msgT = t;
  }

  function handleEvents(race) {
    const def = race.track.def;
    for (const e of race.events) {
      switch (e.type) {
        case 'cp': {
          audio.cp();
          const pb = store.peek(def.id).cps;
          if (pb && pb[e.n - 1] != null) showSplit(e.ms - pb[e.n - 1]);
          view.setGateStates(race.cpHit);
          break;
        }
        case 'finish': onFinish(e.ms); break;
        case 'fall':
          audio.respawn();
          G.teleport = true;
          view.setGateStates(race.cpHit);
          G.lastEnter = 0;
          showMsg(race.lastCp != null ? 'Checkpoint' : 'Start', 1);
          break;
        case 'hit':
          audio.hit(e.s);
          if (e.s > 9) { view.shake = Math.min(0.7, e.s / 35); G.sparks = true; rumble(Math.min(1, e.s / 30), 140); }
          break;
        case 'land':
          audio.land(e.s);
          if (e.s > 14) { view.shake = Math.min(0.5, e.s / 50); rumble(Math.min(0.8, e.s / 40), 90); }
          break;
        case 'jump': audio.jump(); break;
        case 'boost': audio.boost(); rumble(0.25, 200); break;
        case 'missed': audio.fail(); showMsg(e.left === 1 ? 'Noch 1 Checkpoint' : `Noch ${e.left} Checkpoints`); break;
      }
    }
    race.events.length = 0;
  }

  // Controller vibration where the browser supports it (Chrome and Edge with most pads).
  function rumble(strength, ms) {
    const p = input.pad();
    const a = p?.vibrationActuator;
    if (!a || input.last !== 'pad') return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }); } catch { /* unsupported */ }
  }

  function onFinish(ms) {
    const race = G.race, def = race.track.def, rec = store.track(def.id);
    const prev = rec.pb;
    const isPb = prev == null || ms < prev;
    let validated = false;
    if (G.test && def.kind === 'custom' && def.entry) {
      const e = def.entry;
      if (e.author == null || ms < e.author) { e.author = Math.round(ms); e.updated = Date.now(); validated = true; def.author = e.author; }
    }
    const medal = medalFor(ms, def.author);
    const prevMedal = rec.medal || 0;
    const wasFinished = rec.finished;
    rec.finished = true;
    rec.medal = Math.max(prevMedal, medal);
    const secs = sectorsOf(race.cpTimes, ms);
    const prevBest = rec.bestSec && rec.bestSec.length === secs.length ? rec.bestSec.slice() : null;
    const pbSecs = prev != null && rec.cps && rec.cps.length === secs.length - 1 ? sectorsOf(rec.cps, prev) : null;
    rec.bestSec = secs.map((s, i) => (prevBest ? Math.min(prevBest[i], s) : s));
    const frames = race.ghost.frames();
    G.lastRun = { def, frames, ms };
    if (isPb) {
      rec.pb = Math.round(ms);
      rec.cps = race.cpTimes.map((x) => Math.round(x));
      rec.prog = race.progT.map((x) => Math.round(x));
      G.ghostMem[def.id] = frames;
      const b64 = encodeGhost(frames);
      store.setGhost(def.id, b64);
      if (isShared(def)) lb.submit(def.id, ms, rec.cps, b64, data.name);
    }
    store.save();
    audio.finish(medal);
    G.finishInfo = {
      ms, prev, isPb, medal, newMedal: medal > prevMedal, validated, secs, prevBest, pbSecs,
      unlockedNext: def.kind === 'campaign' && !wasFinished && def.index + 1 < TRACKS.length,
    };
    later(() => {
      if (G.race === race && race.finished && G.screen === 'race') showFinish();
    }, 900);
  }

  function sectorTable(f) {
    if (f.secs.length < 2) return '';
    const rows = f.secs.map((s, i) => {
      const best = f.prevBest ? s < f.prevBest[i] : false;
      const ref = f.pbSecs?.[i];
      const d = ref != null ? s - ref : null;
      const label = i < f.secs.length - 1 ? `CP ${i + 1}` : 'Ziel';
      return `<tr class="${best ? 'best' : ''}"><th>${i + 1}</th><td>${label}</td><td class="num">${(s / 1000).toFixed(3)}</td><td class="num ${d == null ? '' : d <= 0 ? 'ahead' : 'behind'}">${d == null ? '' : fmtDelta(d)}</td></tr>`;
    }).join('');
    return `<table class="sectors"><thead><tr><th></th><td>Sektor</td><td class="num">Zeit</td><td class="num">zur Bestzeit</td></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function showFinish() {
    const race = G.race, def = race.track.def, f = G.finishInfo;
    const mt = medalTimes(def.author), r = store.peek(def.id);
    const m = f.medal;
    let sub = '';
    if (f.validated) sub += `<span class="pill good">Validiert · Autorzeit ${fmtTime(def.author)}</span>`;
    if (f.isPb && f.prev != null) sub += `<span class="pill new">Neue Bestzeit ${fmtDelta(f.ms - f.prev)}</span>`;
    else if (f.isPb) sub += '<span class="pill new">Erste Zielankunft</span>';
    else sub += `<span class="pill bad">${fmtDelta(f.ms - f.prev)} zur Bestzeit</span>`;
    if (m) sub += `<span class="pill${f.newMedal ? ' good' : ''}">${MEDALS[m].name}${f.newMedal ? ' neu!' : ''}</span>`;
    if (mt && m < 4) sub += `<span class="muted">${MEDALS[m + 1].name}: ${fmtTime(mt[m + 1])}</span>`;
    const ideal = idealTime(def);
    const rows = lb.rankings(def.id, data.name, r.pb);
    const rank = rows.findIndex((x) => x.me) + 1;
    const nextDef = def.kind === 'campaign' && def.index + 1 < TRACKS.length ? TRACKS[def.index + 1] : null;
    const canNext = nextDef && isUnlocked(nextDef);
    $('finish-card').innerHTML = `
      <div class="f-top">
        ${m ? `<i class="medal lg" style="--c:${MEDALS[m].color}"></i>` : '<i class="medal lg empty"></i>'}
        <div><span class="eyebrow">Ziel · ${esc(trackTitle(def))}</span><div class="f-time display">${fmtTime(f.ms)}</div></div>
      </div>
      <div class="f-sub">${sub}</div>
      ${f.unlockedNext ? `<p class="hint"><strong>Strecke ${num(def.index + 1)} · ${esc(nextDef.name)}</strong> ist jetzt freigeschaltet.</p>` : ''}
      ${sectorTable(f)}
      ${ideal && r.pb != null && ideal < r.pb - 5 ? `<p class="hint ideal-line">Idealzeit aus deinen besten Sektoren: <strong>${fmtTime(ideal)}</strong>, also ${((r.pb - ideal) / 1000).toFixed(3)} s unter deiner Bestzeit.</p>` : ''}
      ${G.test ? '' : `<div>
        <span class="eyebrow">Rangliste${rank ? ` · Platz ${rank} von ${rows.length}` : ''}</span>
        <div class="lb" style="margin-top:8px">${leaderboardRows(def, 5)}</div>
      </div>`}
      <div class="row">
        <button class="btn primary" id="f-again" type="button"><span class="lbl">Nochmal</span><small>R</small></button>
        ${canNext ? '<button class="btn" id="f-next" type="button"><span>Nächste Strecke</span><span aria-hidden="true">→</span></button>' : ''}
        <button class="btn" id="f-replay" type="button"><span>Replay</span><span aria-hidden="true">▶</span></button>
      </div>
      <button class="btn ghost" id="f-tracks" type="button">${G.test ? 'Zurück in die Werkstatt' : 'Zur Streckenauswahl'}</button>`;
    $('f-again').addEventListener('click', restart);
    $('f-next')?.addEventListener('click', () => startRace(nextDef));
    $('f-replay').addEventListener('click', () => openReplay(def, G.lastRun.frames, 'Letzte Fahrt', G.lastRun.ms));
    $('f-tracks').addEventListener('click', exitRace);
    setScreen('finish');
  }

  // ---------- replay ----------
  function openReplay(def, frames, label, ms) {
    if (!frames) {
      frames = G.ghostMem[def.id];
      if (!frames) { const b = store.ghost(def.id); frames = b && decodeGhost(b); if (frames) G.ghostMem[def.id] = frames; }
      ms = store.peek(def.id).pb;
    }
    if (!frames || frames.length < 14) { toast('Für diese Strecke ist keine Fahrt gespeichert.'); return; }
    ensureScene(def);
    const n = frames.length / 7;
    G.rp = {
      def, frames, player: new GhostPlayer(frames), tick: 0, end: (n - 1) * GHOST_EVERY, playing: true, speed: 1,
      style: 'tv', label, ms, from: G.screen, p: new THREE.Vector3(), q: new THREE.Quaternion(), pp: new THREE.Vector3(), vel: new THREE.Vector3(), snap: true,
    };
    $('rp-title').textContent = `${label} · ${trackTitle(def)}`;
    $('rp-scrub').max = String(G.rp.end);
    renderReplayUi();
    view.clearSkids();
    setScreen('replay');
  }

  function renderReplayUi() {
    const rp = G.rp;
    if (!rp) return;
    $('rp-play').textContent = rp.playing ? 'Pause' : 'Weiter';
    document.querySelectorAll('#rp-speed button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === rp.speed)));
    document.querySelectorAll('#rp-cam button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === rp.style)));
  }

  function closeReplay() {
    const rp = G.rp;
    G.rp = null;
    if (rp?.from === 'finish' && G.race?.finished) { G.teleport = true; showFinish(); }
    else openTracks();
  }

  function replayFrame(dt) {
    const rp = G.rp;
    if (rp.playing) {
      rp.tick += dt * 120 * rp.speed;
      if (rp.tick >= rp.end) { rp.tick = rp.end; rp.playing = false; renderReplayUi(); }
    }
    rp.pp.copy(rp.p);
    rp.player.pose(rp.tick, rp.p, rp.q);
    const moved = rp.p.distanceTo(rp.pp);
    const teleport = rp.snap || moved > 12;
    if (!teleport && dt > 0 && rp.playing) rp.vel.copy(rp.p).sub(rp.pp).divideScalar(dt);
    else if (!rp.playing) rp.vel.set(0, 0, 0);
    rp.snap = false;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(rp.q);
    view.frame(dt, {
      mode: 'replay', camStyle: rp.style, carP: rp.p, carQ: rp.q, speed: rp.vel.length(), vel: rp.vel, fwd: rp.vel.dot(f), steer: 0,
      grounded: true, boost: 0, surf: 0, slip: 0, ghosts: [], obsT: rp.tick * DT, teleport, camMode: 0, sparks: false,
    });
    const ms = Math.min(rp.ms ?? Infinity, rp.tick * DT * 1000);
    $('rp-time').textContent = fmtTime(ms);
    $('rp-speedo').textContent = `${Math.round(rp.vel.length() * 3.6)} km/h`;
    if (document.activeElement !== $('rp-scrub')) $('rp-scrub').value = String(Math.round(rp.tick));
  }

  // ---------- HUD ----------
  let mini = null;
  function buildMinimap(tr) {
    const S = tr.samples, b = tr.bounds;
    const W = 340, pad = 26;
    const s = (W - pad * 2) / Math.max(b.maxX - b.minX, b.maxZ - b.minZ, 1);
    const ox = pad + ((W - pad * 2) - (b.maxX - b.minX) * s) / 2, oz = pad + ((W - pad * 2) - (b.maxZ - b.minZ) * s) / 2;
    const map = (x, z) => [ox + (x - b.minX) * s, oz + (z - b.minZ) * s];
    const path = new Path2D();
    let run = -1;
    for (const p of S) {
      const [x, y] = map(p.p[0], p.p[2]);
      if (p.run !== run) { path.moveTo(x, y); run = p.run; } else path.lineTo(x, y);
    }
    mini = { map, path, gates: tr.gates.map((g) => ({ type: g.type, xy: map(g.p[0], g.p[2]) })) };
  }

  function drawMinimap(race, ghostP) {
    const c = $('minimap'), g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    if (!mini) return;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 13;
    g.stroke(mini.path);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 7;
    g.stroke(mini.path);
    mini.gates.forEach((gt, k) => {
      g.fillStyle = gt.type === 'finish' ? '#ffcc29' : race.cpHit.includes(k) ? '#3dff8a' : '#2fd0ff';
      g.beginPath();
      g.arc(gt.xy[0], gt.xy[1], 7, 0, Math.PI * 2);
      g.fill();
    });
    if (ghostP) {
      const [x, y] = mini.map(ghostP.x, ghostP.z);
      g.fillStyle = 'rgba(127,214,255,0.9)';
      g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
    }
    const car = race.car, [x, y] = mini.map(car.p.x, car.p.z);
    const a = Math.atan2(car.f.z, car.f.x);
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = data.carColor;
    g.strokeStyle = '#0c1424';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, 9); g.lineTo(-5, 0); g.lineTo(-9, -9); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  }

  function updateHud(race, a, dt) {
    const def = race.track.def;
    const running = race.started && !race.finished;
    const ms = race.finished ? race.finishMs : race.timeMs + (running ? a * DT * 1000 : 0);
    $('hud-time').textContent = fmtTime(ms);
    $('hud-cp').textContent = `Checkpoint ${race.cpHit.length} / ${race.track.cpCount}`;
    const kmh = Math.round(race.car.v.length() * 3.6);
    $('hud-speed').textContent = kmh;
    $('hud-speedbar').style.width = Math.min(100, (kmh / 400) * 100) + '%';
    const rec = store.peek(def.id), mt = medalTimes(def.author);
    // the target line only changes on medals and PBs: rebuild it only then
    const key = `${def.id}|${rec.medal}|${rec.pb}|${def.author}`;
    if (key !== G.hudKey) {
      G.hudKey = key;
      const want = Math.min(4, (rec.medal || 0) + 1);
      $('hud-target').innerHTML = mt ? `<i class="medal" style="--c:${MEDALS[want].color}"></i>${MEDALS[want].name} ${fmtTime(mt[want])}` : G.test ? 'Fahr ins Ziel, um zu validieren' : '';
      $('hud-pb').textContent = rec.pb != null ? `Bestzeit ${fmtTime(rec.pb)}` : '';
    }
    $('hud-hint').hidden = race.started;
    // live gap to the personal best, every 10 m of track
    if (G.refProg && running && race.progB !== G.deltaB) {
      G.deltaB = race.progB;
      const b = race.progB, ref = G.refProg[b], cur = race.progT[b];
      const el = $('hud-delta');
      if (b >= 3 && ref != null && cur != null && b < G.refProg.length - 1) {
        const d = cur - ref;
        el.textContent = fmtDelta(d);
        el.className = 'hud-delta show ' + (d <= 0 ? 'ahead' : 'behind');
      }
    }
    if (G.splitT > 0 && (G.splitT -= dt) <= 0) $('hud-split').classList.remove('show');
    if (G.msgT > 0 && (G.msgT -= dt) <= 0) $('hud-msg').classList.remove('show');
    const fpsEl = $('hud-fps');
    fpsEl.hidden = !data.showFps;
    if (data.showFps) fpsEl.textContent = `${G.fps} FPS · ${QUALITY[data.quality].label}`;
  }

  // ---------- main loop ----------
  function drive() {
    if (G.auto && G.race) return G.auto.input(G.race.car);
    return input.drive();
  }

  let last = performance.now();
  let raf = 0;
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    tickFrame(now);
  }

  function tickFrame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    G.frames++;
    G.fpsT += dt;
    if (G.fpsT >= 0.5) { G.fps = Math.round(G.frames / G.fpsT); G.frames = 0; G.fpsT = 0; }
    for (const code of input.padActions(G.screen === 'race' && !G.settingsOpen, dt)) onKey(code, null);
    if (!view?.scene) return;

    const race = G.race;
    if (G.screen === 'replay' && G.rp) {
      replayFrame(dt);
      audio.engine({ active: false });
    } else if (G.screen === 'editor' && G.ed) {
      edFrame(dt);
      audio.engine({ active: false });
    } else if (race && ['race', 'pause', 'finish'].includes(G.screen)) {
      const live = G.screen !== 'pause';
      let inp = drive();
      if (live) {
        G.acc += dt;
        let n = 0;
        while (G.acc >= DT && n < 12) {
          G.prevP.copy(race.car.p);
          race.car.quat(G.prevQ);
          race.teleported = false;
          race.step(inp);
          if (race.teleported) { G.prevP.copy(race.car.p); race.car.quat(G.prevQ); G.teleport = true; }
          handleEvents(race);
          G.acc -= DT;
          n++;
        }
        if (n >= 12) G.acc = 0;
      }
      if (!race.started && !race.finished) { G.prevP.copy(race.car.p); race.car.quat(G.prevQ); }
      const a = live ? G.acc / DT : 0;
      race.car.quat(G.curQ);
      G.rP.lerpVectors(G.prevP, race.car.p, a);
      G.rQ.slerpQuaternions(G.prevQ, G.curQ, a);
      const tick = race.tick + (race.started && !race.finished ? a : 0);
      const ghosts = [G.ghostSelf, G.ghostRec].map((gp, k) => {
        const show = !!gp && gp.pose(tick, G.gP[k], G.gQ[k]);
        return { show, p: G.gP[k], q: G.gQ[k] };
      });
      const car = race.car;
      if (race.finished) inp = { throttle: 0, brake: 1, steer: 0 };
      view.frame(live ? dt : 0, {
        mode: 'race', carP: G.rP, carQ: G.rQ, speed: car.v.length(), vel: car.v, fwd: car.v.dot(car.f), steer: car.steer,
        grounded: car.grounded, boost: car.boostT, surf: car.surf, slip: car.slip, ghosts, obsT: tick * DT,
        teleport: G.teleport, camMode: data.camMode, sparks: G.sparks, braking: data.skids && inp.brake > 0.5 && race.started,
      });
      if (!data.skids) view.clearSkids();
      G.teleport = false;
      G.sparks = false;
      updateHud(race, a, dt);
      drawMinimap(race, ghosts[0].show ? ghosts[0].p : ghosts[1].show ? ghosts[1].p : null);
      audio.engine({
        active: live && G.screen === 'race', speed: car.v.length(), throttle: race.finished ? 0 : inp.throttle,
        grounded: car.grounded, slip: car.slip, boost: car.boostT > 0, ice: car.surf === SURF.ice,
      });
    } else {
      view.frame(dt, { mode: 'menu', carP: G.menuP, carQ: G.menuQ, obsT: view.time, offset: G.screen === 'tracks' ? 0 : 0.2 });
      audio.engine({ active: false });
    }
  }

  // ---------- workshop ----------
  const PARAM_LABEL = { surf: 'Belag', walls: 'Bande' };
  function newKey() { return 'k' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  function addCustom(t) {
    const e = {
      key: newKey(), name: t.name || 'Neue Strecke', theme: t.theme || 'meadow', width: t.width || 14,
      pieces: (t.pieces || []).map((p) => ({ ...p })), author: t.author ?? null, by: t.by || '', imported: !!t.imported, updated: Date.now(),
    };
    data.custom.unshift(e);
    store.save();
    return e;
  }

  // The viewer has no confirm() dialog: the button asks a second time itself.
  function deleteCustom(e, btn) {
    if (btn && !btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.querySelector('span').textContent = `«${e.name}» wirklich löschen? Nochmal tippen`;
      later(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.querySelector('span').textContent = 'Löschen'; } }, 3500);
      return;
    }
    const def = defOfEntry(e);
    if (lb.community().some((c) => c.id === def.id && c.mine)) lb.unpublishTrack(def.id);
    data.custom = data.custom.filter((x) => x !== e);
    store.save();
    G.sel.custom = null;
    openTracks('custom');
  }

  function edNew() {
    const n = data.custom.filter((e) => /^Neue Strecke/.test(e.name)).length;
    const e = addCustom({
      name: n ? `Neue Strecke ${n + 1}` : 'Neue Strecke', theme: 'meadow', width: 14,
      pieces: [{ ...defaultParams('turn'), dir: 'R' }, defaultParams('straight'), defaultParams('cp'), { ...defaultParams('turn'), dir: 'L' }, defaultParams('boost'), defaultParams('jump')],
    });
    edOpen(e);
  }

  function edOpen(e) {
    G.race = null;
    G.test = false;
    G.ed = {
      e, sel: e.pieces.length - 1, undo: [], redo: [], tpl: {}, track: null, def: null, bad: [], dirty: true,
      orbit: { yaw: 0.7, pitch: 0.75, dist: 150, target: new THREE.Vector3(), want: new THREE.Vector3(), manual: 0 },
    };
    edRebuild(true);
    edRender();
    setScreen('editor');
  }

  function edExit() {
    G.sel.custom = defOfEntry(G.ed.e).id;
    openTracks('custom');
  }

  function edResume() {
    G.race = null;
    G.test = false;
    edRebuild(true);
    edRender();
    setScreen('editor');
  }

  function edSnapshot() { return JSON.stringify({ p: G.ed.e.pieces, t: G.ed.e.theme, w: G.ed.e.width, a: G.ed.e.author }); }
  function edChange(fn, keepAuthor = false) {
    const ed = G.ed;
    ed.undo.push(edSnapshot());
    if (ed.undo.length > 120) ed.undo.shift();
    ed.redo.length = 0;
    fn();
    if (!keepAuthor) ed.e.author = null;
    ed.e.updated = Date.now();
    store.save();
    ed.dirty = true;
    edRender();
  }
  function edRestore(snap) {
    const o = JSON.parse(snap), e = G.ed.e;
    e.pieces = o.p; e.theme = o.t; e.width = o.w; e.author = o.a;
    G.ed.sel = Math.min(G.ed.sel, e.pieces.length - 1);
    store.save();
    G.ed.dirty = true;
    edRender();
  }
  function edUndo() { const ed = G.ed; if (!ed.undo.length) return; ed.redo.push(edSnapshot()); edRestore(ed.undo.pop()); }
  function edRedo() { const ed = G.ed; if (!ed.redo.length) return; ed.undo.push(edSnapshot()); edRestore(ed.redo.pop()); }

  function edAdd(k) {
    const ed = G.ed;
    if (ed.e.pieces.length >= 110) { toast('Mehr als 110 Teile passen nicht auf eine Strecke.'); return; }
    const pc = { ...defaultParams(k), ...(ed.tpl[k] || {}), k };
    edChange(() => { ed.e.pieces.splice(ed.sel + 1, 0, pc); ed.sel++; });
    audio.click();
  }
  function edDelete() {
    const ed = G.ed;
    if (ed.sel < 0 || !ed.e.pieces.length) return;
    edChange(() => { ed.e.pieces.splice(ed.sel, 1); ed.sel = Math.min(ed.sel, ed.e.pieces.length - 1); if (ed.sel < 0 && ed.e.pieces.length) ed.sel = 0; });
  }
  function edMove(d) {
    const ed = G.ed, i = ed.sel, j = i + d;
    if (i < 0 || j < 0 || j >= ed.e.pieces.length) return;
    edChange(() => { const p = ed.e.pieces; [p[i], p[j]] = [p[j], p[i]]; ed.sel = j; });
  }
  function edSetParam(name, v) {
    const ed = G.ed, pc = ed.e.pieces[ed.sel];
    if (!pc || pc[name] === v) return;
    edChange(() => { pc[name] = v; ed.tpl[pc.k] = { ...(ed.tpl[pc.k] || {}), [name]: v }; });
  }

  function edRebuild(force) {
    const ed = G.ed;
    if (!ed.dirty && !force) return;
    ed.dirty = false;
    const def = makeDef({ ...ed.e, author: null });
    def.kind = 'custom';
    let tr;
    try { tr = getTrack(def); } catch (err) { console.warn(err); return; }
    ed.def = def;
    ed.track = tr;
    ed.bad = overlapPieces(tr.def, tr);
    if (force || G.sceneId !== def.id) {
      view.setTrack(tr, data.carColor);
      G.sceneId = def.id;
      buildMinimap(tr);
    }
    const s = tr.startPose;
    G.menuP.fromArray(s.p);
    basisQuat(new THREE.Vector3().fromArray(s.F), new THREE.Vector3().fromArray(s.U), G.menuQ);
    edMarks();
    edStatus();
  }

  function edMarks() {
    const ed = G.ed, tr = ed.track;
    if (!tr) return;
    const sp = ed.def.spans;
    const at = ed.sel >= 0 && sp[ed.sel] ? tr.samples[Math.max(0, sp[ed.sel][1] - 1)] : tr.samples[Math.min(tr.samples.length - 1, 40)];
    const bad = ed.bad.map((i) => { const [a, b] = sp[i]; return tr.samples[Math.floor((a + b) / 2)].p; });
    view.setEditorMarks(at, bad);
    ed.orbit.want.fromArray(at.p);
  }

  function edFrame(dt) {
    const ed = G.ed;
    if (ed.dirty) edRebuild();
    const o = ed.orbit;
    o.target.lerp(o.want, 1 - Math.exp(-6 * dt));
    if (o.manual > 0) o.manual -= dt; else o.yaw += dt * 0.06;
    view.frame(dt, { mode: 'editor', orbit: o, carP: G.menuP, carQ: G.menuQ, obsT: view.time });
  }

  function optButtons(name, opts, cur) {
    return `<div class="seg sm" role="group" aria-label="${esc(name)}">${opts.map(([v, l]) => `<button type="button" data-p="${name}" data-v="${esc(JSON.stringify(v))}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }

  function edRender() {
    const ed = G.ed, e = ed.e;
    $('ed-name').value = e.name;
    document.querySelectorAll('#ed-theme button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === e.theme)));
    document.querySelectorAll('#ed-width button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === e.width)));
    // piece chips
    $('ed-chips').innerHTML = `<button type="button" class="pchip start${ed.sel < 0 ? ' sel' : ''}" data-i="-1">Start</button>` + e.pieces.map((p, i) => {
      const d = PIECE[p.k];
      const extra = p.k === 'turn' ? ` ${p.dir === 'L' ? '←' : '→'}${p.ang}°` : p.k === 'straight' ? ` ${p.len}` : p.k === 'climb' ? (p.dir === 'up' ? ' ↗' : ' ↘') : '';
      const surf = p.surf !== 'road' ? ` s-${p.surf}` : '';
      return `<button type="button" class="pchip${i === ed.sel ? ' sel' : ''}${ed.bad.includes(i) ? ' bad' : ''}${surf}${p.walls === 'none' ? ' open' : ''}" data-i="${i}" title="${esc(d.label)}">${esc(d.label)}${esc(extra)}</button>`;
    }).join('') + '<span class="pchip finish">Ziel</span>';
    const chipSel = $('ed-chips').querySelector('.sel');
    chipSel?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // params of the selected piece
    const pc = e.pieces[ed.sel];
    if (pc) {
      const d = PIECE[pc.k];
      let h = `<div class="ed-ph"><strong>${esc(d.label)}</strong><span class="muted">Teil ${ed.sel + 1} von ${e.pieces.length}</span></div>`;
      for (const [name, label, opts] of d.params) h += `<div class="ed-prow"><span>${esc(label)}</span>${optButtons(name, opts, pc[name])}</div>`;
      if (pc.k !== 'cp') {
        h += `<div class="ed-prow"><span>${PARAM_LABEL.surf}</span>${optButtons('surf', SURF_OPTS, pc.surf)}</div>`;
        h += `<div class="ed-prow"><span>${PARAM_LABEL.walls}</span>${optButtons('walls', WALL_OPTS, pc.walls)}</div>`;
      }
      h += `<div class="row ed-pmove"><button type="button" class="btn sm" id="ed-left" ${ed.sel <= 0 ? 'disabled' : ''}>← Nach vorn</button><button type="button" class="btn sm" id="ed-right" ${ed.sel >= e.pieces.length - 1 ? 'disabled' : ''}>Nach hinten →</button><button type="button" class="btn sm danger" id="ed-del">Entfernen</button></div>`;
      $('ed-params').innerHTML = h;
    } else {
      $('ed-params').innerHTML = '<p class="hint">Neue Teile kommen hinter das ausgewählte Teil. Wähl unten ein Teil aus, um es zu ändern.</p>';
    }
    $('ed-left')?.addEventListener('click', () => edMove(-1));
    $('ed-right')?.addEventListener('click', () => edMove(1));
    $('ed-del')?.addEventListener('click', edDelete);
    $('ed-undo').disabled = !ed.undo.length;
    $('ed-redo').disabled = !ed.redo.length;
    edStatus();
    if (ed.track) edMarks();
  }

  function edStatus() {
    const ed = G.ed, e = ed.e, tr = ed.track;
    if (!tr) return;
    const parts = [`${Math.round(tr.length / 10) * 10} m`, `${tr.cpCount} ${tr.cpCount === 1 ? 'Checkpoint' : 'Checkpoints'}`];
    let warn = '';
    if (ed.bad.length) warn = `<span class="warn">${ed.bad.length === 1 ? 'Ein Teil kreuzt' : `${ed.bad.length} Teile kreuzen`} die Strecke. Rot markiert, besser umbauen.</span>`;
    else if (!tr.cpCount && e.pieces.length > 6) warn = '<span class="hint-i">Tipp: Checkpoints helfen beim Neustart nach einem Sturz.</span>';
    $('ed-status').innerHTML = `<span>${parts.join(' · ')}</span>${e.author != null ? `<span class="ok">Validiert · ${fmtTime(e.author)}</span>` : '<span class="muted">Nicht validiert</span>'}${warn}`;
    $('ed-share').disabled = e.author == null;
    $('ed-share').title = e.author == null ? 'Fahr die Strecke zuerst einmal ins Ziel (Testfahrt).' : '';
  }

  function edTest() {
    const ed = G.ed;
    if (ed.dirty) edRebuild();
    const def = defOfEntry(ed.e);
    startRace(def, { test: true });
  }

  function edDice() {
    const ed = G.ed;
    const g = generateTrack(Math.floor(Math.random() * 1e9), { theme: ed.e.theme });
    if (!g) { toast('Kein Zufallsentwurf gefunden. Versuch es nochmal.'); return; }
    edChange(() => { ed.e.pieces = g.t.pieces; ed.e.width = g.t.width; ed.sel = ed.e.pieces.length - 1; });
    toast('Zufällige Strecke gebaut. Passe sie an, wie du willst.');
  }

  // ---------- share / import ----------
  function shareTrack(e) {
    if (!e) return;
    if (e.author == null) { toast('Fahr die Strecke zuerst einmal ins Ziel (Testfahrt), dann kannst du sie teilen.'); return; }
    const def = defOfEntry(e);
    const code = encodeTrack({ ...e, by: e.by || data.name });
    const published = lb.community().some((c) => c.id === def.id && c.mine);
    openCode({
      title: 'Strecke teilen', text: 'Schick diesen Code an Freunde. Sie fügen ihn unter Strecken › Eigene › Code einfügen ein.', code, readonly: true,
      extra: lb.online && lb.canWrite
        ? `<button class="btn" type="button" id="code-pub"><span>${published ? 'Veröffentlicht. Zurückziehen' : 'Für alle auf dieser Seite veröffentlichen'}</span><span aria-hidden="true">${published ? '✓' : '↑'}</span></button>`
        : '<p class="hint">Veröffentlichen geht, sobald du mit Schreibrechten in der Online-Rangliste angemeldet bist.</p>',
    });
    $('code-pub')?.addEventListener('click', async () => {
      try {
        if (published) await lb.unpublishTrack(def.id);
        else {
          await lb.publishTrack(def.id, code, data.name);
          // a time driven before publishing joins the new leaderboard right away
          const r = store.peek(def.id);
          if (r.pb != null) lb.submit(def.id, r.pb, r.cps || [], store.ghost(def.id), data.name);
        }
        toast(published ? 'Nicht mehr veröffentlicht.' : 'Veröffentlicht. Alle sehen sie unter Community.');
        closeCode();
      } catch { toast('Das hat nicht geklappt. Bist du online?'); }
    });
  }

  function importCode(text) {
    const t = decodeTrack(text);
    if (!t) return false;
    const def = makeDef(t);
    const dup = data.custom.find((e) => makeDef(e).id === def.id);
    const e = dup || addCustom({ ...t, imported: true });
    if (dup && dup.author == null && t.author != null) { dup.author = t.author; store.save(); }
    G.sel.custom = defOfEntry(e).id;
    openTracks('custom');
    toast(dup ? 'Diese Strecke hast du schon.' : `«${t.name}» importiert.`);
    return true;
  }

  function openCode(o) {
    G.codeOpen = true;
    $('code-title').textContent = o.title;
    $('code-text').textContent = o.text;
    const ta = $('code-area');
    ta.value = o.code || '';
    ta.readOnly = !!o.readonly;
    ta.placeholder = o.readonly ? '' : 'PR1.…';
    $('code-ok').querySelector('.lbl').textContent = o.readonly ? 'Kopieren' : 'Importieren';
    $('code-extra').innerHTML = o.extra || '';
    $('code-err').hidden = true;
    G.codeMode = o.readonly ? 'copy' : 'import';
    $('scr-code').hidden = false;
    later(() => { ta.focus(); if (o.readonly) ta.select(); }, 50);
  }
  function closeCode() { G.codeOpen = false; $('scr-code').hidden = true; }

  async function copyText(text, ta) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* blocked in some frames */ }
    try { ta.focus(); ta.select(); return document.execCommand('copy'); } catch { return false; }
  }

  // ---------- settings ----------
  function touchEnabled() {
    if (data.touch === 'on') return true;
    if (data.touch === 'off') return false;
    return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  }

  function renderSettings() {
    document.querySelectorAll('#seg-quality button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === data.quality)));
    document.querySelectorAll('#seg-cam button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === data.camMode)));
    document.querySelectorAll('#seg-touch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === data.touch)));
    $('quality-desc').textContent = QUALITY[data.quality].desc;
    $('vol-music').value = data.music;
    $('vol-sfx').value = data.sfx;
    $('chk-ghost-self').checked = data.ghostSelf;
    $('chk-ghost-rec').checked = data.ghostRecord;
    $('chk-fps').checked = data.showFps;
    $('chk-delta').checked = data.liveDelta;
    $('chk-skids').checked = data.skids;
    if (document.activeElement !== $('set-name')) $('set-name').value = data.name || '';
    const p = input.pad();
    $('pad-status').innerHTML = p
      ? `<strong>${esc(input.kind === 'ps' ? 'PlayStation-Controller' : 'Controller')} verbunden.</strong> ${glyph(input.kind, 'gas')} Gas, ${glyph(input.kind, 'brake')} Bremse (beide stufenlos), linker Stick lenkt, ${glyph(input.kind, 'cp')} Checkpoint, ${glyph(input.kind, 'restart')} Neustart, ${glyph(input.kind, 'cam')} Kamera, ${glyph(input.kind, 'pause')} Pause.`
      : 'Kein Controller erkannt. Schliess einen an und drück eine Taste, dann taucht er hier auf.';
    const sw = $('swatches');
    sw.innerHTML = '';
    for (const c of CAR_COLORS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.setProperty('--c', c);
      b.setAttribute('aria-label', `Farbe ${c}`);
      b.setAttribute('aria-pressed', String(c === data.carColor));
      b.addEventListener('click', () => {
        data.carColor = c;
        store.save();
        view.setCarColor(c);
        renderSettings();
        updateMenu();
      });
      sw.appendChild(b);
    }
  }

  function openSettings() {
    G.settingsOpen = true;
    renderSettings();
    $('scr-settings').hidden = false;
    if (input.last === 'pad') later(focusFirst, 30);
  }
  function closeSettings() {
    G.settingsOpen = false;
    $('scr-settings').hidden = true;
    setScreen(G.screen);
  }

  function openName(first) {
    G.nameOpen = true;
    $('name-input').value = data.name || '';
    $('name-cancel').hidden = !!first;
    $('scr-name').hidden = false;
    later(() => $('name-input').focus(), 50);
    G.nameFirst = first;
  }

  function closeName() {
    $('scr-name').hidden = true;
    G.nameOpen = false;
  }

  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast.h);
    toast.h = later(() => t.classList.remove('show'), 2800);
  }

  // ---------- keys (keyboard and gamepad share this) ----------
  function onKey(c, e) {
    if (G.codeOpen) {
      if (c === 'Escape' || c === 'PadBack') closeCode();
      else if (!e) menuNav(c);
      return;
    }
    if (G.nameOpen) {
      if ((c === 'Escape' || c === 'PadBack') && !G.nameFirst) closeName();
      else if (!e) menuNav(c);
      return;
    }
    if (G.settingsOpen) {
      if (c === 'Escape' || c === 'PadBack' || c === 'PadStart') closeSettings();
      else menuNav(c);
      return;
    }
    const s = G.screen;
    if (s === 'race') {
      if (c === 'KeyR') restart();
      else if (c === 'Enter' || c === 'NumpadEnter') { e?.preventDefault(); respawn(); }
      else if (c === 'Escape' || c === 'KeyP') pause(true);
      else if (c === 'KeyC') { data.camMode = (data.camMode + 1) % 3; store.save(); }
      return;
    }
    if (s === 'pause') {
      if (c === 'Escape' || c === 'KeyP' || c === 'PadStart' || c === 'PadBack') pause(false);
      else if (c === 'KeyR') { pause(false); restart(); }
      else menuNav(c);
      return;
    }
    if (s === 'finish') {
      if (c === 'KeyR' || c === 'PadY') restart();
      else if (c === 'Escape' || c === 'PadBack') exitRace();
      else menuNav(c);
      return;
    }
    if (s === 'replay') {
      const rp = G.rp;
      if (c === 'Escape' || c === 'PadBack') closeReplay();
      else if (c === 'Space' || c === 'PadOk' || c === 'KeyK') { rp.playing = !rp.playing; if (rp.playing && rp.tick >= rp.end) { rp.tick = 0; rp.snap = true; } renderReplayUi(); }
      else if (c === 'KeyC' || c === 'PadY' || c === 'PadR1') { const st = ['tv', 'chase', 'heli']; rp.style = st[(st.indexOf(rp.style) + 1) % 3]; rp.snap = true; view.snapCamera = true; renderReplayUi(); }
      else if (c === 'ArrowLeft' || c === 'KeyJ' || c === 'PadL1') { rp.tick = Math.max(0, rp.tick - 600); rp.snap = true; }
      else if (c === 'ArrowRight' || c === 'KeyL') { rp.tick = Math.min(rp.end, rp.tick + 600); rp.snap = true; }
      return;
    }
    if (s === 'editor') {
      if (e && isTypingTarget(e.target)) return;
      const ctrl = e && (e.ctrlKey || e.metaKey);
      if (ctrl && c === 'KeyZ') { e.preventDefault(); e.shiftKey ? edRedo() : edUndo(); return; }
      if (ctrl && c === 'KeyY') { e.preventDefault(); edRedo(); return; }
      if (ctrl) return;
      if (c === 'Escape' || c === 'PadBack') { edExit(); return; }
      if (c === 'Enter' && e && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); edTest(); return; }
      if (c === 'PadStart') { edTest(); return; }
      if (c === 'Backspace' || c === 'Delete' || c === 'PadX') { e?.preventDefault(); edDelete(); return; }
      if (c === 'PadL1' || (e && c === 'Comma')) { G.ed.sel = Math.max(-1, G.ed.sel - 1); edRender(); return; }
      if (c === 'PadR1' || (e && c === 'Period')) { G.ed.sel = Math.min(G.ed.e.pieces.length - 1, G.ed.sel + 1); edRender(); return; }
      if (e && !e.repeat && !e.shiftKey && !e.altKey) {
        const p = PIECES.find((x) => x.key === c);
        if (p) { edAdd(p.k); return; }
      }
      menuNav(c);
      return;
    }
    if (s === 'tracks') {
      if (c === 'Escape' || c === 'PadBack') { openMenu(); return; }
      if (c === 'PadL1' || c === 'PadR1') { const t = ['campaign', 'custom', 'community'], i = t.indexOf(G.tab); openTracks(t[(i + (c === 'PadR1' ? 1 : 2)) % 3]); return; }
      if (c === 'PadStart' || ((c === 'Enter' || c === 'NumpadEnter') && document.activeElement?.classList?.contains('tcard'))) {
        e?.preventDefault();
        startRace(selectedDef());
        return;
      }
      if (c === 'KeyN' && G.tab === 'custom' && e) { edNew(); return; }
      if (c === 'KeyE' && e) { const d = selectedDef(); if (d?.kind === 'custom') edOpen(d.entry); return; }
      menuNav(c);
      return;
    }
    if (s === 'menu') menuNav(c);
  }

  function menuNav(c) {
    const root = activeRoot();
    if (!root) return;
    if (c.startsWith('Arrow')) {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && a.type === 'range' && (c === 'ArrowLeft' || c === 'ArrowRight')) {
        if (input.last === 'pad') { a.value = String(Number(a.value) + (c === 'ArrowRight' ? 1 : -1) * Number(a.step || 0.05)); a.dispatchEvent(new Event('input', { bubbles: true })); }
        return;
      }
      if (a instanceof HTMLInputElement && a.type === 'text') return;
      if (input.last !== 'pad' && G.screen !== 'tracks' && !root.contains(a)) return;
      navMove(root, c);
    } else if (c === 'PadOk') {
      const a = document.activeElement;
      if (a && root.contains(a) && a !== document.body) a.click();
      else focusFirst();
    }
  }

  // ---------- touch controls ----------
  function capture(el, id) { try { el.setPointerCapture(id); } catch { /* pointer already gone */ } }
  function wireTouch() {
    const pad = $('t-steer'), knob = $('t-knob');
    let sid = null, x0 = 0;
    const range = () => Math.max(50, pad.clientWidth * 0.22);
    pad.addEventListener('pointerdown', (e) => {
      sid = e.pointerId; x0 = e.clientX; capture(pad, e.pointerId);
      input.setLast('touch');
      knob.style.left = `${e.clientX - pad.getBoundingClientRect().left}px`;
      pad.classList.add('on');
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const d = clamp((e.clientX - x0) / range(), -1, 1);
      input.touch.steer = Math.abs(d) < 0.06 ? 0 : d;
      knob.style.transform = `translateX(${d * range()}px)`;
    });
    const end = (e) => {
      if (e.pointerId !== sid) return;
      sid = null; input.touch.steer = 0; knob.style.transform = ''; pad.classList.remove('on');
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    for (const [id, key] of [['t-gas', 'gas'], ['t-brake', 'brake']]) {
      const b = $(id);
      const on = (e) => { e.preventDefault(); capture(b, e.pointerId); input.touch[key] = 1; b.classList.add('on'); input.setLast('touch'); audio.unlock(); };
      const off = () => { input.touch[key] = 0; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('lostpointercapture', off);
    }
    $('t-cp').addEventListener('click', () => respawn());
    $('t-restart').addEventListener('click', () => restart());
    for (const ev of ['contextmenu', 'selectstart']) $('touch').addEventListener(ev, (e) => e.preventDefault());
  }

  // ---------- editor orbit (drag to rotate, wheel or pinch to zoom) ----------
  function wireOrbit() {
    const st = $('stage');
    const pts = new Map();
    let pinch0 = 0;
    st.addEventListener('pointerdown', (e) => {
      if (G.screen !== 'editor') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      capture(st, e.pointerId);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    st.addEventListener('pointermove', (e) => {
      if (G.screen !== 'editor' || !pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId), o = G.ed.orbit;
      if (pts.size === 1) {
        o.yaw -= (e.clientX - p.x) * 0.006;
        o.pitch = clamp(o.pitch + (e.clientY - p.y) * 0.005, 0.12, 1.45);
      } else if (pts.size === 2) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0) o.dist = clamp(o.dist * (pinch0 / d), 30, 700);
        pinch0 = d;
      }
      p.x = e.clientX; p.y = e.clientY;
      o.manual = 6;
    });
    const up = (e) => { pts.delete(e.pointerId); pinch0 = 0; };
    st.addEventListener('pointerup', up);
    st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', (e) => {
      if (G.screen !== 'editor') return;
      e.preventDefault();
      const o = G.ed.orbit;
      o.dist = clamp(o.dist * Math.exp(e.deltaY * 0.0012), 30, 700);
      o.manual = 6;
    }, { passive: false });
  }

  function wireUi() {
    $('btn-play').addEventListener('click', () => startRace(nextCampaign()));
    $('btn-daily').addEventListener('click', () => { const d = getDaily(); if (d) startRace(d); else toast('Die Tagesstrecke konnte nicht gebaut werden.'); });
    $('btn-tracks').addEventListener('click', () => { G.sel.campaign = nextCampaign().id; openTracks('campaign'); });
    $('btn-editor').addEventListener('click', () => (data.custom.length ? openTracks('custom') : edNew()));
    $('btn-settings').addEventListener('click', openSettings);
    $('btn-lib').addEventListener('click', () => { location.hash = ''; });
    $('btn-player').addEventListener('click', () => openName(false));
    $('tracks-back').addEventListener('click', openMenu);
    document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => openTracks(b.dataset.tab)));
    $('btn-new').addEventListener('click', edNew);
    $('btn-import').addEventListener('click', () => openCode({ title: 'Code einfügen', text: 'Füge den Streckencode ein, den dir jemand geschickt hat. Er beginnt mit PR1.', code: '' }));
    $('settings-close').addEventListener('click', closeSettings);
    $('hud-pause').addEventListener('click', () => { audio.click(); if (G.screen === 'race') pause(true); else if (G.screen === 'pause') pause(false); });
    $('p-resume').addEventListener('click', () => pause(false));
    $('p-checkpoint').addEventListener('click', () => { pause(false); respawn(); });
    $('p-restart').addEventListener('click', () => { pause(false); restart(); });
    $('p-name').addEventListener('click', () => openName(false));
    $('p-settings').addEventListener('click', openSettings);
    $('name-cancel').addEventListener('click', closeName);
    $('set-name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (saveName($('set-name').value)) { $('set-name').blur(); toast('Name gespeichert'); }
    });
    $('p-exit').addEventListener('click', exitRace);
    document.querySelectorAll('#seg-quality button').forEach((b) => b.addEventListener('click', () => applyQuality(b.dataset.v)));
    document.querySelectorAll('#seg-cam button').forEach((b) => b.addEventListener('click', () => { data.camMode = Number(b.dataset.v); store.save(); renderSettings(); }));
    document.querySelectorAll('#seg-touch button').forEach((b) => b.addEventListener('click', () => { data.touch = b.dataset.v; store.save(); renderSettings(); setScreen(G.screen); }));
    const vol = () => { data.music = Number($('vol-music').value); data.sfx = Number($('vol-sfx').value); audio.setVolumes(data.music, data.sfx); store.save(); };
    $('vol-music').addEventListener('input', vol);
    $('vol-sfx').addEventListener('input', vol);
    $('chk-ghost-self').addEventListener('change', (e) => { data.ghostSelf = e.target.checked; store.save(); if (G.race) loadGhosts(G.race.track); });
    $('chk-ghost-rec').addEventListener('change', (e) => { data.ghostRecord = e.target.checked; store.save(); if (G.race) loadGhosts(G.race.track); });
    $('chk-fps').addEventListener('change', (e) => { data.showFps = e.target.checked; store.save(); });
    $('chk-delta').addEventListener('change', (e) => { data.liveDelta = e.target.checked; store.save(); if (G.race) loadGhosts(G.race.track); resetDelta(); });
    $('chk-skids').addEventListener('change', (e) => { data.skids = e.target.checked; store.save(); });
    $('name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!saveName($('name-input').value)) return;
      closeName();
      audio.unlock();
      if (!G.nameFirst) toast('Name gespeichert');
    });

    // code dialog
    $('code-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ta = $('code-area');
      if (G.codeMode === 'copy') { toast((await copyText(ta.value, ta)) ? 'Code kopiert' : 'Kopieren blockiert. Markier den Code und kopier ihn von Hand.'); return; }
      if (importCode(ta.value)) closeCode();
      else $('code-err').hidden = false;
    });
    $('code-cancel').addEventListener('click', closeCode);

    // workshop
    $('ed-back').addEventListener('click', edExit);
    $('ed-name').addEventListener('input', (e) => { G.ed.e.name = e.target.value.slice(0, 32) || 'Ohne Namen'; G.ed.e.updated = Date.now(); store.save(); });
    $('ed-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    document.querySelectorAll('#ed-theme button').forEach((b) => b.addEventListener('click', () => { if (G.ed.e.theme !== b.dataset.v) edChange(() => { G.ed.e.theme = b.dataset.v; }); }));
    document.querySelectorAll('#ed-width button').forEach((b) => b.addEventListener('click', () => { const w = Number(b.dataset.v); if (G.ed.e.width !== w) edChange(() => { G.ed.e.width = w; }); }));
    const pal = $('ed-palette');
    let grp = '';
    for (const p of PIECES) {
      if (p.group !== grp) { grp = p.group; pal.insertAdjacentHTML('beforeend', `<span class="ed-group">${esc(grp)}</span>`); }
      const key = p.key.replace('Key', '');
      pal.insertAdjacentHTML('beforeend', `<button type="button" class="piece" data-k="${p.k}"><span>${esc(p.label)}</span><kbd>${key}</kbd></button>`);
    }
    pal.addEventListener('click', (e) => { const b = e.target.closest('.piece'); if (b) edAdd(b.dataset.k); });
    $('ed-params').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-p]');
      if (b) edSetParam(b.dataset.p, JSON.parse(b.dataset.v));
    });
    $('ed-chips').addEventListener('click', (e) => {
      const b = e.target.closest('.pchip[data-i]');
      if (!b) return;
      G.ed.sel = Number(b.dataset.i);
      edRender();
    });
    $('ed-undo').addEventListener('click', edUndo);
    $('ed-redo').addEventListener('click', edRedo);
    $('ed-test').addEventListener('click', edTest);
    $('ed-share').addEventListener('click', () => shareTrack(G.ed.e));
    $('ed-dice').addEventListener('click', edDice);

    // replay
    $('rp-play').addEventListener('click', () => onKey('Space', null));
    $('rp-close').addEventListener('click', closeReplay);
    $('rp-scrub').addEventListener('input', (e) => { G.rp.tick = Number(e.target.value); G.rp.snap = true; });
    document.querySelectorAll('#rp-speed button').forEach((b) => b.addEventListener('click', () => { G.rp.speed = Number(b.dataset.v); renderReplayUi(); }));
    document.querySelectorAll('#rp-cam button').forEach((b) => b.addEventListener('click', () => { G.rp.style = b.dataset.v; G.rp.snap = true; view.snapCamera = true; renderReplayUi(); }));

    addEventListener('keydown', (e) => {
      if (ctx.isActive && !ctx.isActive()) return;
      const typing = isTypingTarget(e.target);
      if (typing && e.code !== 'Escape') return;
      const c = e.code;
      const driving = G.screen === 'race';
      if (driving && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
      if (G.screen === 'replay' && c === 'Space') e.preventDefault();
      input.setLast('kb');
      audio.unlock();
      input.keys.add(c);
      if (e.repeat && !(G.screen === 'tracks' && c.startsWith('Arrow'))) return;
      if (!driving && c.startsWith('Arrow') && G.screen !== 'editor' && G.screen !== 'replay') {
        // arrows move focus in menus (the track grid, dialogs)
        const root = activeRoot();
        if (root && (G.screen === 'tracks' || root.contains(document.activeElement))) { e.preventDefault(); navMove(root, c); return; }
      }
      onKey(c, e);
    });
    addEventListener('keyup', (e) => input.keys.delete(e.code));
    addEventListener('blur', () => { input.keys.clear(); input.touch.gas = input.touch.brake = input.touch.steer = 0; });
    for (const ev of ['pointerdown', 'touchend', 'click']) addEventListener(ev, () => audio.unlock(), { passive: true });
    docListen('visibilitychange', () => { if (document.hidden && G.screen === 'race') pause(true); });
    addEventListener('gamepadconnected', () => { input.padName = ''; input.pad() && input.padActions(false, 0); toast('Controller verbunden'); input.setLast('pad'); if (G.settingsOpen) renderSettings(); });
    input.onDevice = () => { renderKeyHints(); if (G.settingsOpen) renderSettings(); };
    wireTouch();
    wireOrbit();
  }

  function boot() {
    try {
      if (!data.quality || !QUALITY[data.quality]) data.quality = detectQuality();
      view = new View($('stage'));
      view.setQuality(data.quality);
    } catch (err) {
      $('boot-msg').textContent = 'WebGL konnte nicht gestartet werden. Probier einen aktuellen Browser oder aktiviere die Hardwarebeschleunigung.';
      console.error(err);
      return;
    }
    audio.setVolumes(data.music, data.sfx);
    root.classList.toggle('touch-ui', touchEnabled());
    wireUi();
    G.sel.campaign = nextCampaign().id;
    ensureScene(nextCampaign());
    lb.on(onLb = () => {
      syncLocalTimes();
      if (G.screen === 'tracks') { renderGrid(); renderDetail(); }
      if (G.screen === 'menu') updateMenu();
    });
    lb.init();
    $('boot').hidden = true;
    openMenu();
    // the daily track is generated and checked by the autopilot: do it after the first frame
    later(() => { getDaily(); if (G.screen === 'menu') updateMenu(); syncLocalTimes(); }, 60);
    // no name prompt here: the name comes from the Spielwerk profile (set on the site's profile page)
    raf = requestAnimationFrame(frame);
  }

  // Dev hooks for testing in the console.
  window.__polyrush = {
    unlockAll() { G.unlockAll = true; },
    G, TRACKS, getTrack, runHeadless, store, lb, startRace, applyQuality, getDaily, edNew, openTracks, openReplay, input, importCode,
    get view() { return view; },
    auto(on = true) { G.auto = on && G.race ? new Bot(G.race.track) : null; },
    // physics only, with events, no rendering: until the run finishes or n ticks have passed
    sim(n = 1e6) { const r = G.race; for (let i = 0; i < n && r && !r.finished; i++) { r.step(drive()); handleEvents(r); } },
    // advance n frames of dt seconds (for a hidden tab where requestAnimationFrame is paused)
    advance(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) tickFrame(last + dt * 1000); },
  };

  data.name = profile.name || data.name;
  const onName = (v) => { data.name = v; store.save(); $('p-name-cur').textContent = v; if (G.screen === 'menu') updateMenu(); };
  profile.on(onName);
  boot();
  // opened from the site's "Tagesstrecke" tile: straight onto today's track
  if (ctx.intent === 'daily') later(() => { const d = getDaily(); if (d) startRace(d); }, 150);

  return {
    unmount() {
      theme.release();
      alive = false;
      ac.abort();
      cancelAnimationFrame(raf);
      if (onLb) lb.off(onLb);
      profile.off(onName);
      try { audio.close(); } catch { /* already closed */ }
      try { view?.dispose(); } catch (e) { console.warn(e); }
      style.remove();
      root.innerHTML = '';
      root.classList.remove('pr', 'touch-ui');
      delete root.dataset.screen;
      if (window.__polyrush?.G === G) delete window.__polyrush;
    },
  };
}
