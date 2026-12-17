// Every menu screen. Screens render HTML strings; buttons carry data-act/data-arg and one
// delegated handler runs the action. Arrows, the d-pad and the left stick move focus.
import { navMove } from '../../../shared/gamepad.js';
import { CARS, carById, CLASSES, CLASS_COLORS, STAT_KEYS, STAT_NAMES, MAX_LEVEL, levelCap, perf, maxRank, fuelMax, refuelCost, CAR_COLORS, FINISHES, DESIGNS, RIM_STYLES, RIM_COLORS, CALIPER_COLORS, BRANDS } from '../data/cars.js';
import { TRACKS, ENVS, trackById } from '../data/tracks.js';
import { CHAPTERS, EVENTS, chapterEvents, goalText, eventById } from '../data/career.js';
import { modeName, LOGIN } from '../data/daily.js';
import { GFX_OPTIONS, GAME_OPTIONS, AUDIO_OPTIONS, GFX_PRESETS } from '../settings.js';
import { MODES } from '../game/race.js';
import { GLYPH, DEVICE_NAMES } from '../input.js';
import { esc, fmtNum, fmtShort, fmtTime, fmtCountdown, msUntilZurichMidnight, clamp } from '../util.js';
import { newCode, cleanCfg } from '../net.js';
import { shownName } from '../../../shared/net.js';
import { Track } from '../game/track.js';

const ICON = { career: '🏁', daily: '📅', multi: '👥', quick: '⚡', garage: '🔧', shop: '🎁' };
const cls = (c) => `<span class="ox-cls" style="--cc:${CLASS_COLORS[c]}">${c}</span>`;
const stars = (n, max) => `<span class="ox-stars">${'★'.repeat(n)}<s>${'★'.repeat(Math.max(0, max - n))}</s></span>`;
const crs = (n) => `<span class="ox-cr">${fmtNum(n)} Cr</span>`;
const tks = (n) => `<span class="ox-tk">${fmtNum(n)} Tokens</span>`;
const trackLen = new Map();
const lenOf = (id) => { if (!trackLen.has(id)) trackLen.set(id, new Track(trackById(id)).len); return trackLen.get(id); };

export class UI {
  constructor(app, layer) {
    this.app = app; this.layer = layer;
    this.el = document.createElement('div'); this.el.className = 'ox-ui';
    layer.appendChild(this.el);
    this.stack = []; this.cur = null; this.p = {};
    this.toastEl = document.createElement('div'); this.toastEl.className = 'ox-toast'; layer.appendChild(this.toastEl);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('focusin', (e) => { if (e.target.closest('button')) this.app.audio.play('tick', { vol: 0.4 }); });
    this.el.addEventListener('pointerdown', () => this.app.audio.unlock());
    this.selCar = null; this.garageFilter = 'all'; this.chapter = 1; this.selEvent = null;
    this.split = { slots: [], mode: 'classic', track: 0, laps: 2, bots: 4, difficulty: 'normal', allCars: true };
    this.quick = { mode: 'classic', track: 0, laps: 2, bots: 7, difficulty: 'normal', traffic: false };
    this.setTab = 'gfx';
  }

  get g() { return GLYPH[this.app.input.hintKind()] || GLYPH.kb; }
  hint(k, text) { const g = this.g[k]; return g ? `<span class="ox-hint"><span class="g">${esc(g)}</span>${esc(text)}</span>` : ''; }

  go(name, p = {}, push = true) {
    if (push && this.cur && this.cur !== name) this.stack.push({ name: this.cur, p: this.p });
    this.cur = name; this.p = p;
    this.render(true);
    this.app.audio.play('ok', { vol: 0.5 });
  }
  back() {
    const S = SCREENS[this.cur];
    if (S?.back && S.back(this) === false) return;
    const prev = this.stack.pop();
    if (!prev) return;
    this.cur = prev.name; this.p = prev.p; this.render(true);
    this.app.audio.play('back', { vol: 0.5 });
  }
  home() { this.stack = []; this.cur = 'hub'; this.p = {}; this.render(true); }
  render(focus = false) {
    const S = SCREENS[this.cur]; if (!S) return;
    const keep = !focus && document.activeElement && this.el.contains(document.activeElement) ? document.activeElement.dataset.fid : null;
    const scroll = this.el.querySelector('.ox-scroll')?.scrollTop || 0;
    this.el.innerHTML = `<div class="ox-scr on" data-s="${this.cur}">${S.html(this, this.p)}</div>`;
    if (S.garage !== undefined) this.app.setGarageMode(S.garage, S.car ? S.car(this) : null);
    S.mount?.(this, this.el.firstChild, this.p);
    const sc = this.el.querySelector('.ox-scroll'); if (sc && !focus) sc.scrollTop = scroll;
    if (keep) { const k = this.el.querySelector(`[data-fid="${CSS.escape(keep)}"]`); if (k) { k.focus({ preventScroll: true }); return; } }
    if (focus || !this.el.contains(document.activeElement)) { const f = this.el.querySelector('[data-first]') || this.el.querySelector('button:not([disabled])'); f?.focus({ preventScroll: true }); }
  }
  onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const S = SCREENS[this.cur], act = b.dataset.act, arg = b.dataset.arg;
    if (act === 'back') return this.back();
    if (act === 'go') return this.go(arg);
    const fn = S?.act?.[act] || GLOBAL[act];
    if (fn) fn(this, arg, b);
  }
  toast(t) { const d = document.createElement('div'); d.textContent = t; this.toastEl.appendChild(d); setTimeout(() => d.remove(), 2900); }
  modal(title, text, buttons) {
    return new Promise((res) => {
      const ov = document.createElement('div'); ov.className = 'ox-ov';
      ov.innerHTML = `<div class="ox-panel ox-modal"><h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ''}<div class="ox-row">${buttons.map((b, i) => `<button class="ox-btn ${b.pri ? 'pri' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
      this.layer.appendChild(ov);
      this.modalEl = ov;
      const done = (v) => { ov.remove(); this.modalEl = null; res(v); this.render(); };
      ov.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) done(buttons[+b.dataset.i].v ?? +b.dataset.i); });
      ov.querySelector('.pri, button')?.focus();
      ov.cancel = () => done(null);
    });
  }
  overlay(html, onClick) {
    const ov = document.createElement('div'); ov.className = 'ox-ov'; ov.innerHTML = html; this.layer.appendChild(ov); this.modalEl = ov;
    ov.addEventListener('click', (e) => onClick?.(e, ov));
    ov.cancel = () => { ov.remove(); this.modalEl = null; this.render(); };
    return ov;
  }

  // gamepad and keyboard in menus
  nav(m) {
    const root = this.modalEl || this.el;
    if (m.up) navMove(root, 'up'); if (m.down) navMove(root, 'down'); if (m.left) navMove(root, 'left'); if (m.right) navMove(root, 'right');
    if (m.ok) { const a = document.activeElement; if (a && root.contains(a)) { a.click(); } }
    if (m.back) { if (this.modalEl) this.modalEl.cancel?.(); else this.back(); }
    const S = SCREENS[this.cur];
    if (!this.modalEl) { if (m.tabL) S?.tab?.(this, -1); if (m.tabR) S?.tab?.(this, 1); if (m.x) S?.x?.(this); if (m.y) S?.y?.(this); }
  }
  tick(dt) { const S = SCREENS[this.cur]; S?.tick?.(this, dt); }
}

// ---------- shared pieces ----------
function top(ui, lib = false) {
  const s = ui.app.save.d;
  const need = ui.app.save.xpNeed();
  return `<div class="ox-top"><div class="ox-logo">OVER<b>DRIVE</b> <i>X</i></div>
    <div class="ox-lvl"><span class="n">${s.level}</span><div><div class="nm">${esc(ui.app.playerName())}</div><div class="b"><i style="width:${Math.round(s.xp / need * 100)}%"></i></div></div></div>
    <span class="ox-sp"></span>
    <span class="ox-chip"><i>🪙</i><span class="ox-cr">${fmtNum(s.credits)}</span></span>
    <span class="ox-chip"><i>💠</i><span class="ox-tk">${fmtNum(s.tokens)}</span></span>
    <button class="ox-btn sm" data-act="go" data-arg="settings">⚙ Einstellungen</button>${lib ? '<button class="ox-btn sm" data-act="lib">‹ Zur Spielebibliothek</button>' : ''}</div>`;
}
function foot(ui, extra = '', back = true) {
  return `<div class="ox-foot">${back ? `<button class="ox-btn sm" data-act="back">‹ Zurück</button>` : ''}${ui.hint('ok', 'Auswählen')}${back ? ui.hint('back', 'Zurück') : ''}${extra}</div>`;
}
function page(ui, title, sub, body, extra = '') {
  return `${top(ui)}<div class="ox-page"><div class="ox-ph"><h1>${title}</h1><div class="ox-dim">${sub}</div></div>${body}</div>${foot(ui, extra)}`;
}
function carLine(ui, c, extra = '') {
  const own = ui.app.save.own(c.id);
  return `<span>${cls(c.cls)}</span><span><b>${esc(c.name)}</b><br><span class="ox-dim">${own?.stars ? `${stars(own.stars, c.stars)} · Rang ${ui.app.save.perfOf(c.id).rank}` : `Gesperrt · ${own?.bp || 0}/${ui.app.save.bpNeed(c.id) ?? '–'} Blaupausen`}</span></span>${extra}`;
}
function fuelPips(ui, id) {
  const f = ui.app.save.fuel(id);
  return `<span class="ox-fuel" title="Tank">${Array.from({ length: f.max }, (_, i) => `<i class="${i < f.n ? 'on' : ''}"></i>`).join('')}</span>${f.n < f.max ? `<span class="ox-dim" style="font:600 calc(var(--u)*1.1)/1 Archivo">+1 in ${fmtCountdown(f.next)}</span>` : ''}`;
}
function rewardText(r) {
  const out = [];
  if (r.credits) out.push(`<span class="ox-cr">+${fmtNum(r.credits)} Cr</span>`);
  if (r.tokens) out.push(`<span class="ox-tk">+${r.tokens} Tokens</span>`);
  if (r.bp) out.push(`<span>+${r.bp.n} Blaupausen ${esc(carById(r.bp.car)?.name || '')}</span>`);
  if (r.pack) out.push(`<span>Paket: ${r.pack === 'pro' ? 'Pro' : 'Standard'}</span>`);
  if (r.wild) out.push(`<span>+${r.wild} Joker</span>`);
  return out.join('');
}

// ---------- actions usable everywhere ----------
const GLOBAL = {
  async startEvent(ui, _a) {},
  // back to the site's game library (the site unmounts the game)
  lib() { location.hash = ''; },
};

// race launcher: picks car and fuel, then hands the config to the app
async function launch(ui, meta, carId) {
  const app = ui.app, save = app.save;
  const car = carById(carId);
  if (meta.useFuel) {
    const f = save.fuel(carId);
    if (f.n <= 0) {
      const v = await ui.modal('Tank leer', `Der ${esc(car.name)} ist leer. Er füllt sich von selbst wieder (nächste Ladung in ${fmtCountdown(f.next)}). Sofort tanken kostet ${fmtNum(refuelCost(car))} Credits.`, [{ label: 'Tanken', pri: true, v: 'fuel' }, { label: 'Anderes Auto', v: null }]);
      if (v !== 'fuel') return;
      if (!save.refuel(carId)) { ui.toast('Nicht genug Credits'); return; }
    }
    save.useFuel(carId);
  }
  if (meta.daily) save.useRun(meta.daily);
  app.startRace(meta, carId);
}

// ---------- screens ----------
const SCREENS = {
  title: {
    garage: 'hub',
    html: (ui) => `<div class="ox-title"><div class="ox-logo">OVER<b>DRIVE</b><br><i>X</i></div>
      <div class="ox-dim" style="font:600 calc(var(--u)*1.8)/1.3 Archivo;margin-top:calc(var(--u)*2);max-width:calc(var(--u)*60)">Arcade-Rennen mit Nitro, Rampen, Knockdowns und Polizei. 60 Autos, 24 Strecken, Karriere, Tagesevents, Splitscreen und Online.</div>
      <div class="press">Drücke ${esc(ui.g.ok || 'Enter')} zum Starten</div><button class="ox-btn pri" data-act="start" data-first style="margin-top:calc(var(--u)*2);width:max-content">Los geht's</button>
      <button class="ox-btn sm" data-act="lib" style="margin-top:calc(var(--u)*1.2);width:max-content">‹ Zur Spielebibliothek</button></div>`,
    act: { start: (ui) => { ui.app.audio.unlock(); ui.app.onStart(); ui.home(); } },
    back: () => false,
  },

  hub: {
    garage: 'hub',
    car: (ui) => ui.app.save.d.current,
    html(ui) {
      const s = ui.app.save, d = s.d, cur = carById(d.current), p = s.perfOf(d.current), own = s.own(d.current);
      const ch = [...CHAPTERS].reverse().find((c) => s.chapterOpen(c.id)) || CHAPTERS[0];
      const tasks = s.taskState();
      const daily = s.today();
      const runs = daily.events.reduce((a, e) => a + s.runsLeft(e), 0);
      const cars = s.ownedList().length;
      const free = !d.daily.freePack;
      return `${top(ui, true)}
      <div class="ox-tiles">
        <button class="ox-tile big" style="--tc:${ch.color}" data-act="go" data-arg="career" data-first><span class="tag">Kapitel ${ch.id} · ${esc(ch.name)}</span><span class="ic">${ICON.career}</span><h2>Karriere</h2><p>★ ${s.careerStars()} von ${EVENTS.length * 3} · ${esc(ch.sub)}</p></button>
        <button class="ox-tile" style="--tc:#3fb6ff" data-act="go" data-arg="daily"><span class="tag">${runs} Läufe übrig</span><span class="ic">${ICON.daily}</span><h2>Tagesevents</h2><p>Neue in ${fmtCountdown(msUntilZurichMidnight())}</p></button>
        <button class="ox-tile" style="--tc:#b05bff" data-act="go" data-arg="multi"><span class="ic">${ICON.multi}</span><h2>Mehrspieler</h2><p>Splitscreen bis 4 · Online live</p></button>
        <button class="ox-tile" style="--tc:#ffd23a" data-act="go" data-arg="quick"><span class="ic">${ICON.quick}</span><h2>Freies Rennen</h2><p>Alle 24 Strecken, alle Modi</p></button>
        <button class="ox-tile" style="--tc:#3fd18b" data-act="go" data-arg="garage"><span class="ic">${ICON.garage}</span><h2>Garage</h2><p>${cars} von ${CARS.length} Autos</p></button>
        <button class="ox-tile big" style="--tc:#ff9f1c;min-height:calc(var(--u)*11)" data-act="go" data-arg="shop">${free ? '<span class="tag">Gratis-Paket bereit</span>' : ''}<span class="ic">${ICON.shop}</span><h2>Shop</h2><p>Pakete mit Blaupausen, Joker und Import-Teilen. Ohne echtes Geld.</p></button>
      </div>
      <div class="ox-carcard ox-panel">
        <div class="ox-row">${cls(cur.cls)}<span class="ox-dim" style="font:700 calc(var(--u)*1.3)/1 Archivo;text-transform:uppercase;letter-spacing:.1em">${esc(BRANDS[cur.brand].name)}</span><span class="ox-sp"></span>${stars(own.stars, cur.stars)}</div>
        <h2>${esc(cur.model)}</h2>
        <div class="ox-row" style="margin-top:calc(var(--u)*1)"><span class="ox-rank"><small>RANG</small>${p.rank}</span><span class="ox-sp"></span>${fuelPips(ui, cur.id)}</div>
        <div class="ox-row" style="margin-top:calc(var(--u)*1.2)"><button class="ox-btn sm" data-act="go" data-arg="garage">Auto wechseln</button><button class="ox-btn sm" data-act="paint">Lackieren</button></div>
      </div>
      <div class="ox-tasks">${tasks.map((t) => `<div class="ox-task"><b>${esc(t.text)}</b>${t.have} / ${t.n}${t.claimed ? ' ✓' : ''}<div class="ox-pbar ${t.done ? 'done' : ''}"><i style="width:${Math.round(t.have / t.n * 100)}%"></i></div></div>`).join('')}</div>`;
    },
    act: { paint: (ui) => { ui.selCar = ui.app.save.d.current; ui.go('paint', { id: ui.app.save.d.current }); } },
    back: () => false,
    tick(ui, dt) { ui.t = (ui.t || 0) + dt; if (ui.t > 30) { ui.t = 0; ui.render(); } },
  },

  // ----- career -----
  career: {
    garage: 'hub',
    html(ui) {
      const s = ui.app.save, ch = CHAPTERS.find((c) => c.id === ui.chapter);
      const open = s.chapterOpen(ch.id);
      const evs = chapterEvents(ch.id);
      if (!ui.selEvent || eventById(ui.selEvent)?.chapter !== ch.id) ui.selEvent = evs.find((e) => !(s.d.career[e.id]?.stars >= 3))?.id || evs[0].id;
      const ev = eventById(ui.selEvent), tr = trackById(ev.trackId), env = ENVS[tr.env];
      const my = s.d.career[ev.id]?.stars || 0;
      const tabs = CHAPTERS.map((c) => `<button class="ox-tab ${c.id === ch.id ? 'on' : ''} ${s.chapterOpen(c.id) ? '' : 'lock'}" data-act="chap" data-arg="${c.id}">${c.id}. ${esc(c.name)}</button>`).join('');
      const cards = evs.map((e) => {
        const t = trackById(e.trackId), st = s.d.career[e.id]?.stars || 0;
        return `<button class="ox-card ${e.id === ev.id ? 'sel' : ''} ${open ? '' : 'lock'}" data-act="sel" data-arg="${e.id}" data-fid="${e.id}" ${e.id === ev.id ? 'data-first' : ''}><span class="n">EVENT ${e.n}${e.mode === 'duel' ? ' · BOSS' : ''}</span><h3>${esc(modeName(e.mode))}</h3><span class="m">${esc(t.name)} · ${esc(ENVS[t.env].name)}</span><span class="bot">${cls(e.cls)}<span class="ox-dim" style="font:700 calc(var(--u)*1.1)/1 Archivo">max. Rang ${e.rankLimit}</span><span class="ox-sp"></span>${stars(st, 3)}</span></button>`;
      }).join('');
      const det = `<div class="ox-panel ox-det">
        <span class="ox-dim" style="font:700 calc(var(--u)*1.2)/1 Archivo;letter-spacing:.12em;text-transform:uppercase">Kapitel ${ch.id} · Event ${ev.n}</span>
        <h2>${esc(modeName(ev.mode))}</h2>
        <p class="ox-dim" style="margin:0;font:600 calc(var(--u)*1.3)/1.4 Archivo">${esc(MODES[ev.mode]?.desc || '')}</p>
        <dl class="ox-kv"><dt>Strecke</dt><dd>${esc(tr.name)}</dd><dt>Schauplatz</dt><dd>${esc(env.name)} · ${esc(env.sub)}</dd><dt>Klasse</dt><dd>${cls(ev.cls)} bis Rang ${ev.rankLimit}</dd>${tr.type === 'circuit' && !['knockdown', 'drift'].includes(ev.mode) ? `<dt>Runden</dt><dd>${ev.laps}</dd>` : ''}<dt>Gegner</dt><dd>${ev.mode === 'duel' ? esc(ev.rival) : ev.bots ? ev.bots + ' · ' + ev.difficulty : 'keine'}</dd><dt>Ziele</dt><dd>${goalText(ev, lenOf(ev.trackId))}</dd></dl>
        <div><span class="ox-dim" style="font:700 calc(var(--u)*1.1)/1 Archivo;text-transform:uppercase;letter-spacing:.1em">Belohnung</span><div class="ox-rw" style="margin-top:calc(var(--u)*.6)"><span class="ox-cr">${fmtNum(ev.reward.credits)} Cr</span><span>${ev.reward.bp.n}× Blaupause ${esc(carById(ev.reward.bp.car).name)}</span><span class="ox-tk">★★★: ${ev.reward.tokens} Tokens</span>${ev.reward.parts ? '<span>Import-Teil</span>' : ''}</div></div>
        <div class="ox-row" style="margin-top:auto">${stars(my, 3)}<span class="ox-sp"></span><button class="ox-btn pri" data-act="pick" ${open ? '' : 'disabled'}>${open ? 'Auto wählen' : `Ab ★ ${ch.need}`}</button></div></div>`;
      return page(ui, 'Karriere', `${esc(ch.sub)}. Sterne öffnen die nächsten Kapitel.`, `<div class="ox-tabs">${tabs}</div><div class="ox-split"><div class="ox-scroll"><div class="ox-grid">${cards}</div></div>${det}</div>`, ui.hint('l1', '') + ui.hint('r1', 'Kapitel'));
    },
    act: {
      chap: (ui, a) => { ui.chapter = +a; ui.selEvent = null; ui.render(); },
      sel: (ui, a) => { if (ui.selEvent === a) return SCREENS.career.act.pick(ui); ui.selEvent = a; ui.render(); },
      pick: (ui) => { const ev = eventById(ui.selEvent); if (!ui.app.save.chapterOpen(ev.chapter)) return; ui.go('carsel', { meta: { kind: 'career', event: ev, cls: ev.cls, rankLimit: ev.rankLimit, useFuel: true } }); },
    },
    tab: (ui, d) => { ui.chapter = clamp(ui.chapter + d, 1, CHAPTERS.length); ui.selEvent = null; ui.render(true); },
  },

  carsel: {
    garage: 'garage',
    car: (ui) => ui.selCar,
    html(ui, p) {
      const s = ui.app.save, m = p.meta;
      const list = s.ownedList().filter((c) => !m.cls || c.cls === m.cls).sort((a, b) => s.perfOf(b.id).rank - s.perfOf(a.id).rank);
      if (!ui.selCar || !list.find((c) => c.id === ui.selCar)) ui.selCar = list.find((c) => c.id === s.d.current)?.id || list[0]?.id || null;
      const c = ui.selCar && carById(ui.selCar);
      const rows = list.map((x) => `<button class="ox-li ${x.id === ui.selCar ? 'sel' : ''}" data-act="sel" data-arg="${x.id}" data-fid="${x.id}" ${x.id === ui.selCar ? 'data-first' : ''}>${carLine(ui, x, `<span>${m.useFuel ? fuelPips(ui, x.id) : ''}</span>`)}</button>`).join('');
      let det = '<div class="ox-panel ox-det"><h2>Kein passendes Auto</h2><p class="ox-dim">Für dieses Event brauchst du ein Auto der Klasse ' + (m.cls || '') + '. Blaupausen gibt es in Karriere-Events, Tagesevents und im Shop (Klassen-Pakete).</p><div class="ox-row"><button class="ox-btn pri" data-act="go" data-arg="shop">Zum Shop</button><button class="ox-btn" data-act="go" data-arg="daily">Tagesevents</button></div></div>';
      if (c) {
        const pf = s.perfOf(c.id);
        const capped = m.rankLimit && pf.rank > m.rankLimit;
        det = `<div class="ox-panel ox-det"><div class="ox-row">${cls(c.cls)}${stars(s.own(c.id).stars, c.stars)}</div><h2>${esc(c.name)}</h2>
          <div class="ox-row"><span class="ox-rank"><small>RANG</small>${capped ? m.rankLimit : pf.rank}</span>${capped ? `<span class="ox-dim" style="font:600 calc(var(--u)*1.2)/1.3 Archivo">auf Rang ${m.rankLimit} begrenzt (eigentlich ${pf.rank})</span>` : ''}</div>
          ${statBars(c, s.own(c.id))}
          ${m.useFuel ? `<div class="ox-row">Tank ${fuelPips(ui, c.id)}</div>` : ''}
          <div class="ox-row" style="margin-top:auto"><button class="ox-btn" data-act="go" data-arg="garage">Garage</button><span class="ox-sp"></span><button class="ox-btn pri" data-act="race">Los geht's</button></div></div>`;
      }
      return page(ui, 'Fahrzeugwahl', m.event ? `${esc(modeName(m.event.mode))} · ${esc(trackById(m.event.trackId).name)}${m.cls ? ` · Klasse ${m.cls}` : ''}` : 'Wähle dein Auto', `<div class="ox-split car"><div class="ox-scroll"><div class="ox-list">${rows || '<p class="ox-dim">Noch keine Autos dieser Klasse.</p>'}</div></div><div></div>${det}</div>`, ui.hint('y', 'Starten'));
    },
    act: {
      sel: (ui, a) => { if (ui.selCar === a) return SCREENS.carsel.act.race(ui); ui.selCar = a; ui.render(); },
      race: (ui) => { if (!ui.selCar) return; launch(ui, ui.p.meta, ui.selCar); },
    },
    y: (ui) => SCREENS.carsel.act.race(ui),
  },

  // ----- daily -----
  daily: {
    garage: 'hub',
    html(ui) {
      const s = ui.app.save, D = s.today(), tasks = s.taskState();
      const cards = D.events.map((e, i) => {
        const left = s.runsLeft(e);
        const t = trackById(e.trackId);
        const rw = e.kind === 'hunt' ? `bis 3 Blaupausen ${esc(carById(e.reward.bpCar).name)}` : e.kind === 'cup' ? 'Sieg: Klassen-Paket' : e.kind === 'credits' ? 'bis 42’000 Credits' : 'bis 40 Tokens + Bestenliste';
        return `<button class="ox-card" data-act="ev" data-arg="${i}" ${i === 0 ? 'data-first' : ''} ${left ? '' : 'disabled'} style="min-height:calc(var(--u)*17)"><span class="n">${esc(e.title.toUpperCase())}</span><h3>${esc(e.sub)}</h3><span class="m">${esc(modeName(e.mode))} · ${esc(t.name)}${e.cls ? ` · Klasse ${e.cls}` : ''}</span><span class="m">${rw}</span><span class="bot"><span class="ox-dim" style="font:700 calc(var(--u)*1.2)/1 Archivo">${left} von ${e.runs} Läufen</span></span></button>`;
      }).join('');
      const tl = tasks.map((t) => `<div class="ox-opt"><span><b style="font:italic 800 calc(var(--u)*1.4)/1 Saira;text-transform:uppercase">${esc(t.text)}</b><div class="ox-pbar ${t.done ? 'done' : ''}" style="width:calc(var(--u)*24)"><i style="width:${Math.round(t.have / t.n * 100)}%"></i></div></span>${t.claimed ? '<span class="ox-dim">Abgeholt ✓</span>' : `<button class="ox-btn sm ${t.done ? 'pri' : ''}" data-act="claim" data-arg="${t.k}" ${t.done ? '' : 'disabled'}>${rewardText(t.reward)}</button>`}</div>`).join('');
      const L = s.d.login;
      const cal = LOGIN.map((r, i) => `<span class="ox-chip" style="${i < (L.idx % 7 || (L.lastDay ? 7 : 0)) ? 'opacity:.45' : ''}">Tag ${i + 1}: ${r.credits ? fmtShort(r.credits) + ' Cr' : r.tokens ? r.tokens + ' Tk' : r.pack ? (r.pack === 'pro' ? 'Pro-Paket' : 'Paket') : r.wild + ' Joker'}</span>`).join('');
      return page(ui, 'Tagesevents', `Neue Events in ${fmtCountdown(msUntilZurichMidnight())}. Gleich für alle, die heute spielen.`,
        `<div class="ox-split" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)"><div class="ox-scroll"><div class="ox-grid" style="grid-template-columns:1fr 1fr">${cards}</div><div class="ox-row" style="flex-wrap:wrap;margin-top:calc(var(--u)*1.4)">${cal}</div></div>
         <div class="ox-panel ox-det"><h2>Tagesaufgaben</h2><div class="ox-col">${tl}</div><div class="ox-row" style="margin-top:auto"><span class="ox-dim">Alle vier erledigt: Truhe mit 40 Tokens und 10’000 Credits</span><span class="ox-sp"></span><button class="ox-btn ${s.chestReady() ? 'pri' : ''}" data-act="chest" ${s.chestReady() ? '' : 'disabled'}>${s.d.daily.chest ? 'Truhe geöffnet' : 'Truhe öffnen'}</button></div></div></div>`);
    },
    act: {
      async ev(ui, a) {
        const s = ui.app.save, e = s.today().events[+a];
        if (!s.runsLeft(e)) return;
        let meta = { kind: 'daily', dailyEv: e, daily: e, event: { ...e, rankLimit: null }, cls: e.cls, useFuel: true };
        if (e.kind === 'credits') {
          const tier = await ui.modal('Stufe wählen', 'Höhere Stufen bringen mehr Credits, die Gegner sind stärker.', e.tiers.map((t, i) => ({ label: `${t.name} · Klasse ${t.cls} · ${fmtShort(t.credits)} Cr`, v: i, pri: i === 1 })));
          if (tier == null) return;
          meta = { ...meta, tier: e.tiers[tier], cls: e.tiers[tier].cls, event: { ...e, cls: e.tiers[tier].cls, difficulty: e.tiers[tier].difficulty } };
        }
        ui.go('carsel', { meta });
      },
      claim(ui, k) { const r = ui.app.save.claimTask(k); if (r) { ui.app.audio.play('buy'); ui.toast('Belohnung abgeholt'); ui.render(); } },
      chest(ui) { const r = ui.app.save.claimChest(); if (r) { ui.app.audio.play('level'); ui.toast('+40 Tokens · +10’000 Credits'); ui.render(); } },
    },
    tick(ui, dt) { ui.t = (ui.t || 0) + dt; if (ui.t > 1) { ui.t = 0; const d = ui.el.querySelector('.ox-ph .ox-dim'); if (d) d.textContent = `Neue Events in ${fmtCountdown(msUntilZurichMidnight())}. Gleich für alle, die heute spielen.`; } },
  },

  // ----- garage -----
  garage: {
    garage: 'garage',
    car: (ui) => ui.selCar || ui.app.save.d.current,
    html(ui) {
      const s = ui.app.save, f = ui.garageFilter;
      const list = CARS.filter((c) => f === 'all' || f === 'own' ? (f === 'own' ? s.owned(c.id) : true) : c.cls === f);
      if (!ui.selCar || !list.find((c) => c.id === ui.selCar)) ui.selCar = list.find((c) => c.id === s.d.current)?.id || list[0]?.id;
      const c = carById(ui.selCar), own = s.own(c.id);
      const tabs = [['all', 'Alle'], ['own', 'Meine'], ...CLASSES.map((k) => [k, 'Klasse ' + k])].map(([k, l]) => `<button class="ox-tab ${k === f ? 'on' : ''}" data-act="filter" data-arg="${k}">${l}</button>`).join('');
      const rows = list.map((x) => `<button class="ox-li ${x.id === ui.selCar ? 'sel' : ''} ${s.owned(x.id) ? '' : 'lock'}" data-act="sel" data-arg="${x.id}" data-fid="${x.id}" ${x.id === ui.selCar ? 'data-first' : ''}>${carLine(ui, x, x.id === s.d.current ? '<span class="ox-tk">AKTIV</span>' : '<span></span>')}</button>`).join('');
      const ownedNow = own?.stars > 0;
      const need = s.bpNeed(c.id);
      const pf = s.perfOf(c.id);
      const det = `<div class="ox-panel ox-det">
        <div class="ox-row">${cls(c.cls)}<span class="ox-dim" style="font:700 calc(var(--u)*1.2)/1 Archivo;text-transform:uppercase;letter-spacing:.1em">${esc(BRANDS[c.brand].name)} · ${esc(BRANDS[c.brand].land)}</span><span class="ox-sp"></span>${stars(own?.stars || 0, c.stars)}</div>
        <h2>${esc(c.model)}</h2>
        <div class="ox-row"><span class="ox-rank"><small>RANG</small>${ownedNow ? pf.rank : '–'}</span><span class="ox-dim">max. ${maxRank(c)}</span><span class="ox-sp"></span>${ownedNow ? fuelPips(ui, c.id) : ''}</div>
        ${statBars(c, own || { stars: 1, up: {} }, ownedNow ? ui : null)}
        <div class="ox-row"><span>Blaupausen</span><div class="ox-pbar" style="flex:1"><i style="width:${need ? Math.min(100, Math.round((own?.bp || 0) / need * 100)) : 100}%"></i></div><span>${need ? `${own?.bp || 0}/${need}` : 'Maximum'}</span></div>
        <div class="ox-row ox-dim" style="font:600 calc(var(--u)*1.15)/1.3 Archivo">Joker ${c.cls}: ${s.d.wild[c.cls]} · Import-Teile ${c.cls}: ${s.d.parts[c.cls]} · Tank ${fuelMax(c)} Ladungen</div>
        <div class="ox-row" style="margin-top:auto;flex-wrap:wrap">
          ${ownedNow ? `<button class="ox-btn ${s.canStarUp(c.id) ? 'pri' : ''}" data-act="star" ${s.canStarUp(c.id) ? '' : 'disabled'}>★ Stern verbessern</button><button class="ox-btn" data-act="paint">Lackieren</button>${c.id !== s.d.current ? '<button class="ox-btn pri" data-act="use">Fahren</button>' : ''}` : `<span class="ox-dim">Freischalten mit ${need} Blaupausen</span>${s.d.wild[c.cls] + (own?.bp || 0) >= need ? '<button class="ox-btn pri" data-act="unlock">Mit Jokern freischalten</button>' : ''}`}
        </div></div>`;
      return page(ui, 'Garage', `${s.ownedList().length} von ${CARS.length} Autos. Upgrades kosten Credits, die letzten Stufen Import-Teile.`, `<div class="ox-tabs">${tabs}</div><div class="ox-split car"><div class="ox-scroll"><div class="ox-list">${rows}</div></div><div></div>${det}</div>`, ui.hint('l1', '') + ui.hint('r1', 'Filter') + ui.hint('x', 'Lackieren'));
    },
    act: {
      filter: (ui, a) => { ui.garageFilter = a; ui.render(); },
      sel: (ui, a) => { ui.selCar = a; ui.render(); },
      up: (ui, k) => { if (ui.app.save.upgrade(ui.selCar, k)) { ui.app.audio.play('buy'); ui.render(); } else ui.app.audio.play('error'); },
      star: (ui) => { if (ui.app.save.starUp(ui.selCar)) { ui.app.audio.play('level'); ui.toast('Neuer Stern!'); ui.render(); } },
      use: (ui) => { ui.app.save.d.current = ui.selCar; ui.app.save.save(); ui.toast(carById(ui.selCar).name + ' ist jetzt aktiv'); ui.render(); },
      paint: (ui) => ui.go('paint', { id: ui.selCar }),
      unlock: (ui) => {
        const s = ui.app.save, c = carById(ui.selCar), o = s.ensureCar(c.id), need = s.bpNeed(c.id) - o.bp;
        if (s.d.wild[c.cls] < need) return;
        s.d.wild[c.cls] -= need; o.bp += need; s.addBp(c.id, 0); ui.app.audio.play('level'); ui.toast(c.name + ' freigeschaltet!'); ui.render();
      },
    },
    tab: (ui, d) => { const k = ['all', 'own', ...CLASSES]; ui.garageFilter = k[(k.indexOf(ui.garageFilter) + d + k.length) % k.length]; ui.render(true); },
    x: (ui) => { if (ui.app.save.owned(ui.selCar)) ui.go('paint', { id: ui.selCar }); },
  },

  paint: {
    garage: 'paint',
    car: (ui) => ui.p.id,
    html(ui, p) {
      const s = ui.app.save, c = carById(p.id), pt = s.paintOf(p.id);
      const sw = (key, list) => `<div class="ox-swatches">${list.map((col) => `<button class="ox-sw ${String(pt[key]).toLowerCase() === col.toLowerCase() ? 'on' : ''}" style="--c:${col}" data-act="set" data-arg="${key}|${col}" aria-label="${col}"></button>`).join('')}</div>`;
      const opts = (key, list) => `<div class="ox-tabs">${list.map(([v, l]) => `<button class="ox-tab ${String(pt[key]) === String(v) ? 'on' : ''}" data-act="set" data-arg="${key}|${v}">${esc(l)}</button>`).join('')}</div>`;
      return page(ui, 'Lackiererei', `${esc(c.name)} · Lackieren ist kostenlos.`, `<div class="ox-split" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)"><div class="ox-panel ox-det ox-scroll">
        <h3>Farbe</h3>${sw('color', CAR_COLORS)}
        <h3>Oberfläche</h3>${opts('finish', FINISHES)}
        <h3>Design</h3>${opts('design', DESIGNS)}
        <h3>Akzentfarbe</h3>${sw('accent', CAR_COLORS)}
        <h3>Felgen</h3>${opts('rim', RIM_STYLES)}${sw('rimColor', RIM_COLORS)}
        <h3>Bremssättel</h3>${sw('caliper', CALIPER_COLORS)}
        <h3>Unterbodenlicht</h3><div class="ox-tabs"><button class="ox-tab ${!pt.glow ? 'on' : ''}" data-act="set" data-arg="glow|">Aus</button></div>${sw('glow', ['#ff3b1f', '#3fb6ff', '#3fd18b', '#b04bff', '#ffd23a', '#ffffff'])}
      </div><div></div></div>`);
    },
    act: {
      set(ui, a) {
        const [k, v] = a.split('|');
        const val = ['design', 'rim'].includes(k) ? +v : v || null;
        ui.app.save.setPaint(ui.p.id, { [k]: val });
        ui.app.refreshGarageCar(ui.p.id, k === 'glow' || k === 'rim');
        ui.render();
      },
    },
  },

  // ----- shop -----
  shop: {
    garage: 'hub',
    html(ui) {
      const s = ui.app.save, d = s.d;
      const packs = [
        { k: 'free', name: 'Tagespaket', sub: '3 Karten der Klassen D bis B. Einmal pro Tag gratis.', price: d.daily.freePack ? 'Morgen wieder' : 'Gratis', can: !d.daily.freePack, cur: null },
        { k: 'standard', name: 'Standard-Paket', sub: '3 Karten: Blaupausen D bis B, Import-Teile oder Credits.', price: '18’000 Cr', can: d.credits >= 18000, cost: { credits: 18000 } },
        { k: 'pro', name: 'Pro-Paket', sub: '4 Karten: Blaupausen B und A, Import-Teile, Joker.', price: '45 Tokens', can: d.tokens >= 45, cost: { tokens: 45 } },
        { k: 'elite', name: 'Elite-Paket', sub: '5 Karten: sichere S-Blaupausen, A/S-Joker und Teile.', price: '120 Tokens', can: d.tokens >= 120, cost: { tokens: 120 } },
        { k: 'joker', name: 'Joker-Paket', sub: '7 Joker: passen auf jedes Auto ihrer Klasse.', price: '70 Tokens', can: d.tokens >= 70, cost: { tokens: 70 } },
        ...CLASSES.map((c, i) => ({ k: 'class', cls: c, name: `Klassen-Paket ${c}`, sub: `4 Karten nur aus Klasse ${c}.`, price: i < 2 ? `${fmtNum([15000, 26000][i])} Cr` : `${[50, 80, 120][i - 2]} Tokens`, can: i < 2 ? d.credits >= [15000, 26000][i] : d.tokens >= [50, 80, 120][i - 2], cost: i < 2 ? { credits: [15000, 26000][i] } : { tokens: [50, 80, 120][i - 2] } })),
        { k: 'swap', name: 'Credits tauschen', sub: '50 Tokens werden zu 30’000 Credits.', price: '50 Tokens', can: d.tokens >= 50, cost: { tokens: 50 } },
        { k: 'parts', name: 'Import-Teile', sub: '2 Import-Teile deiner aktiven Klasse.', price: '22’000 Cr', can: d.credits >= 22000, cost: { credits: 22000 } },
      ];
      ui.packs = packs;
      return page(ui, 'Shop', 'Alles wird im Spiel verdient: Credits in jedem Rennen, Tokens in Karriere, Tagesaufgaben und Level-ups. Kein echtes Geld.',
        `<div class="ox-scroll" style="flex:1"><div class="ox-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${packs.map((p, i) => `<button class="ox-card" data-act="buy" data-arg="${i}" ${i === 0 ? 'data-first' : ''} ${p.can ? '' : 'disabled'} style="min-height:calc(var(--u)*16);${p.cls ? `--acc:${CLASS_COLORS[p.cls]}` : ''}"><span class="n">${p.cls ? cls(p.cls) : '🎁'}</span><h3>${esc(p.name)}</h3><span class="m">${esc(p.sub)}</span><span class="bot"><b class="${p.cost?.tokens ? 'ox-tk' : 'ox-cr'}" style="font:italic 900 calc(var(--u)*1.8)/1 Saira">${esc(p.price)}</b></span></button>`).join('')}</div></div>`);
    },
    act: {
      async buy(ui, a) {
        const s = ui.app.save, p = ui.packs[+a]; if (!p?.can) return;
        if (p.k !== 'free') { const ok = await ui.modal(p.name, `${esc(p.sub)}<br><br>Preis: <b>${esc(p.price)}</b>`, [{ label: 'Kaufen', pri: true, v: 1 }, { label: 'Abbrechen', v: 0 }]); if (!ok) return; }
        if (p.cost?.credits) { if (s.d.credits < p.cost.credits) return; s.d.credits -= p.cost.credits; }
        if (p.cost?.tokens) { if (s.d.tokens < p.cost.tokens) return; s.d.tokens -= p.cost.tokens; }
        if (p.k === 'swap') { s.d.credits += 30000; s.save(); ui.app.audio.play('buy'); ui.toast('+30’000 Credits'); ui.render(); return; }
        if (p.k === 'parts') { const c = carById(s.d.current).cls; s.d.parts[c] += 2; s.save(); ui.app.audio.play('buy'); ui.toast(`+2 Import-Teile Klasse ${c}`); ui.render(); return; }
        if (p.k === 'free') s.d.daily.freePack = true;
        const cards = s.openPack(p.k === 'free' ? 'standard' : p.k, p.cls);
        ui.app.audio.play('buy');
        showPack(ui, p.name, cards);
      },
    },
  },

  // ----- multiplayer -----
  multi: {
    garage: 'hub',
    html: (ui) => page(ui, 'Mehrspieler', 'Gegeneinander auf einem Bildschirm oder live über diese Seite.', `<div class="ox-tiles" style="position:static;width:calc(var(--u)*70)">
      <button class="ox-tile big" style="--tc:#b05bff" data-act="go" data-arg="split" data-first><span class="ic">🎮</span><h2>Splitscreen</h2><p>2 bis 4 Spieler an einem Bildschirm. Jeder mit eigenem Controller, zwei teilen sich die Tastatur. Alle Autos frei.</p></button>
      <button class="ox-tile big" style="--tc:#3fb6ff" data-act="go" data-arg="online"><span class="ic">🌐</span><h2>Online live</h2><p>Raum erstellen, Code teilen, zusammen fahren. Ohne Konto, nur mit deinem Namen.</p></button></div>`),
  },

  split: {
    garage: 'hub',
    html(ui) {
      const S = ui.split, app = ui.app;
      const slots = [0, 1, 2, 3].map((i) => {
        const sl = S.slots[i];
        if (!sl) return `<div class="ox-panel ox-det" style="opacity:.6"><h3>Spieler ${i + 1}</h3><p class="ox-dim" style="margin:0;font:600 calc(var(--u)*1.3)/1.4 Archivo">Zum Beitreten: ${esc(ui.g.ok === '✕' ? '✕' : 'A')} auf einem Controller, Leertaste (Tastatur links) oder Enter (Tastatur rechts).</p></div>`;
        const c = carById(sl.car);
        return `<div class="ox-panel ox-det" style="--acc:${PCOL[i]}"><div class="ox-row"><h3 style="color:${PCOL[i]}">Spieler ${i + 1}</h3><span class="ox-sp"></span><span class="ox-dim">${esc(devName(app, sl.device))}</span></div>
          <div class="ox-sel"><button data-act="car" data-arg="${i}|-1">◀</button><span>${cls(c.cls)} ${esc(c.name)}</span><button data-act="car" data-arg="${i}|1">▶</button></div>
          <button class="ox-btn sm" data-act="kick" data-arg="${i}">Entfernen</button></div>`;
      }).join('');
      const t = TRACKS[S.track];
      return page(ui, 'Splitscreen', 'Bis zu vier Spieler. Bots füllen das Feld auf.', `<div class="ox-split" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)"><div class="ox-grid" style="grid-template-columns:1fr 1fr;align-content:start">${slots}</div>
        <div class="ox-panel ox-det">
          ${sel('Modus', 'mode', modeName(S.mode))}${sel('Strecke', 'track', `${t.name} · ${ENVS[t.env].name}`)}${t.type === 'circuit' ? sel('Runden', 'laps', S.laps) : ''}${sel('Bots', 'bots', S.bots)}${sel('Schwierigkeit', 'diff', S.difficulty)}${sel('Bildaufteilung', 'layout', app.set.splitLayout === 'v' ? 'Links / rechts' : 'Oben / unten')}
          <button class="ox-btn pri" data-act="start" ${S.slots.length >= 1 ? '' : 'disabled'} style="margin-top:auto" data-first>${S.slots.length >= 2 ? 'Rennen starten' : S.slots.length === 1 ? 'Allein starten' : 'Warte auf Spieler'}</button></div></div>`);
    },
    tick(ui) {
      for (const dev of ui.app.input.joinPressed()) {
        if (ui.split.slots.some((s) => s.device === dev) || ui.split.slots.length >= 4) continue;
        const own = ui.app.save.d.current;
        ui.split.slots.push({ device: dev, car: ui.split.slots.length ? CARS[(ui.split.slots.length * 13 + 20) % CARS.length].id : own });
        ui.app.audio.play('ok'); ui.render();
      }
    },
    act: {
      car: (ui, a) => { const [i, d] = a.split('|').map(Number); const sl = ui.split.slots[i]; const k = CARS.findIndex((c) => c.id === sl.car); sl.car = CARS[(k + d + CARS.length) % CARS.length].id; ui.render(); },
      kick: (ui, a) => { ui.split.slots.splice(+a, 1); ui.render(); },
      opt: (ui, a) => splitOpt(ui, a),
      start(ui) {
        const S = ui.split; if (!S.slots.length) return;
        const t = TRACKS[S.track];
        const humans = S.slots.map((sl, i) => ({ name: `Spieler ${i + 1}`, carId: sl.car, paint: ui.app.save.owned(sl.car) ? ui.app.save.paintOf(sl.car) : undefined, own: { stars: carById(sl.car).stars, up: { top: 8, acc: 8, han: 8, nit: 8 } }, device: sl.device }));
        ui.app.startRace({ kind: 'split', cfg: { trackId: t.id, mode: S.mode, laps: S.laps, bots: S.bots, difficulty: S.difficulty, humans, traffic: false } });
      },
    },
  },

  online: {
    garage: 'hub',
    mount(ui) { const net = ui.app.net; if (!ui.netHook) { ui.netHook = () => { if (ui.cur === 'online') ui.render(); }; net.on(ui.netHook); } net.init().then(() => { if (ui.cur === 'online') ui.render(); }); },
    back(ui) { ui.app.net.leave(); return true; },
    html(ui) {
      const net = ui.app.net, s = ui.app.save;
      if (net.status === 'wait' || net.status === 'idle') return page(ui, 'Online live', 'Verbinde …', '<p class="ox-dim">Einen Moment.</p>');
      if (net.status === 'off') return page(ui, 'Online live', 'Hier nicht verfügbar.', `<div class="ox-panel ox-det" style="max-width:calc(var(--u)*80)"><p style="margin:0;font:600 calc(var(--u)*1.5)/1.5 Archivo">Live-Rennen brauchen eine Verbindung zu den Online-Diensten von Spielwerk. Lade die Seite neu oder versuch es in einem anderen Netz. Splitscreen funktioniert überall.</p><button class="ox-btn pri" data-act="go" data-arg="split" data-first style="width:max-content">Zum Splitscreen</button></div>`);
      if (!net.lobby) {
        return page(ui, 'Online live', 'Erstelle einen Raum und teile den Code, oder tritt mit einem Code bei.', `<div class="ox-row" style="gap:calc(var(--u)*2);align-items:stretch">
          <div class="ox-panel ox-det" style="width:calc(var(--u)*44)"><h2>Raum erstellen</h2><p class="ox-dim" style="margin:0">Du bist Gastgeber: du wählst Strecke und Modus, deine Bots fahren mit.</p><button class="ox-btn pri" data-act="create" data-first>Erstellen</button></div>
          <div class="ox-panel ox-det" style="width:calc(var(--u)*44)"><h2>Beitreten</h2><input class="ox-input" id="ox-code" maxlength="5" placeholder="CODE" autocomplete="off"><button class="ox-btn" data-act="join">Beitreten</button></div></div>`);
      }
      const peers = net.peers(), host = net.host, me = net.state;
      // the host's settings arrive checked (net.js, cleanCfg): known track and mode, whole numbers
      const hp = net.hostPeer(), cfg = cleanCfg(host ? me.cfg : hp?.cfg) || cleanCfg({});
      const t = trackById(cfg.trackId) || TRACKS[0];
      const rows = peers.map((p) => `<div class="ox-tr ${p.me ? 'me' : ''}"><span class="p">${p.host ? '★' : '·'}</span><span>${esc(shownName(p.name, 'Fahrer'))} · ${esc(carById(p.car)?.name || '')}</span><span>${p.host ? 'Gastgeber' : p.ready ? '<span style="color:#3fd18b">bereit</span>' : 'wartet'}</span></div>`).join('');
      const opts = host ? `${sel('Modus', 'nmode', modeName(cfg.mode))}${sel('Strecke', 'ntrack', `${t.name} · ${ENVS[t.env].name}`)}${t.type === 'circuit' ? sel('Runden', 'nlaps', cfg.laps) : ''}${sel('Bots', 'nbots', cfg.bots)}` : `<dl class="ox-kv"><dt>Modus</dt><dd>${esc(modeName(cfg.mode))}</dd><dt>Strecke</dt><dd>${esc(t.name)}</dd><dt>Runden</dt><dd>${esc(String(cfg.laps))}</dd><dt>Bots</dt><dd>${esc(String(cfg.bots))}</dd></dl>`;
      const myCar = carById(me.car);
      return page(ui, `Raum ${esc(net.code)}`, 'Teile den Code. Alle brauchen Zugang zu dieser Seite.', `<div class="ox-split"><div class="ox-panel ox-det"><h2>Fahrer (${peers.length})</h2><div class="ox-col">${rows}</div>
        <div class="ox-sel" style="margin-top:auto"><button data-act="ncar" data-arg="-1">◀</button><span>${cls(myCar.cls)} ${esc(myCar.name)}</span><button data-act="ncar" data-arg="1">▶</button></div></div>
        <div class="ox-panel ox-det">${opts}<div class="ox-row" style="margin-top:auto"><button class="ox-btn" data-act="leave">Verlassen</button><span class="ox-sp"></span>${host ? `<button class="ox-btn pri" data-act="nstart" data-first>Rennen starten</button>` : `<button class="ox-btn ${me.ready ? '' : 'pri'}" data-act="ready" data-first>${me.ready ? 'Nicht bereit' : 'Bereit'}</button>`}</div></div></div>`);
    },
    act: {
      async create(ui) { const n = ui.app.net, s = ui.app.save; try { await n.open(newCode(), true, { name: ui.app.playerName(), car: s.d.current, paint: compactPaint(s.paintOf(s.d.current)) }); await n.set({ cfg: { trackId: TRACKS[0].id, mode: 'classic', laps: 2, bots: 3, seq: 0 } }); } catch (e) { ui.toast(e.message || 'Fehler'); } ui.render(true); },
      async join(ui) { const code = (ui.el.querySelector('#ox-code')?.value || '').trim().toUpperCase(); if (code.length < 4) { ui.toast('Code eingeben'); return; } const n = ui.app.net, s = ui.app.save; try { await n.open(code, false, { name: ui.app.playerName(), car: s.d.current, paint: compactPaint(s.paintOf(s.d.current)) }); } catch (e) { ui.toast(e.message || 'Fehler'); } ui.render(true); },
      leave: async (ui) => { await ui.app.net.leave(); ui.render(true); },
      ready: (ui) => { const n = ui.app.net; n.set({ ready: !n.state.ready }); ui.render(); },
      ncar: (ui, a) => { const s = ui.app.save, list = s.ownedList(), n = ui.app.net; const k = list.findIndex((c) => c.id === n.state.car); const c = list[(k + +a + list.length) % list.length]; n.set({ car: c.id, paint: compactPaint(s.paintOf(c.id)) }); ui.render(); },
      opt: (ui, a) => netOpt(ui, a),
      nstart: (ui) => { const n = ui.app.net, cfg = { ...n.state.cfg, seq: (n.state.cfg.seq || 0) + 1, seed: Math.floor(Math.random() * 1e9) }; n.set({ cfg, phase: 'race' }); ui.app.startOnline(cfg); },
    },
    tick(ui) {
      const n = ui.app.net; if (!n.lobby || n.host) return;
      const hp = n.hostPeer();
      if (hp?.phase === 'race' && hp.cfg?.seq && hp.cfg.seq !== ui.lastSeq) { ui.lastSeq = hp.cfg.seq; ui.app.startOnline(cleanCfg(hp.cfg)); }
    },
  },

  // ----- free race -----
  quick: {
    garage: 'hub',
    html(ui) {
      const Q = ui.quick, t = TRACKS[Q.track], car = carById(ui.app.save.d.current);
      return page(ui, 'Freies Rennen', 'Alle Strecken, alle Modi, ohne Tank. Halbe Credits.', `<div class="ox-split" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)"><div class="ox-panel ox-det">
        ${sel('Modus', 'mode', modeName(Q.mode))}${sel('Strecke', 'track', `${t.name} · ${ENVS[t.env].name}`)}${t.type === 'circuit' && !['knockdown', 'drift'].includes(Q.mode) ? sel('Runden', 'laps', Q.laps) : ''}${['timeattack', 'escape', 'duel', 'pursuit'].includes(Q.mode) ? '' : sel('Gegner', 'bots', Q.bots)}${sel('Schwierigkeit', 'diff', Q.difficulty)}${sel('Verkehr', 'traffic', Q.traffic ? 'An' : 'Aus')}
        <p class="ox-dim" style="margin:0;font:600 calc(var(--u)*1.3)/1.4 Archivo">${esc(MODES[Q.mode].desc)}</p></div>
        <div class="ox-panel ox-det"><span class="ox-dim" style="font:700 calc(var(--u)*1.2)/1 Archivo;text-transform:uppercase;letter-spacing:.1em">Dein Auto</span><h2>${esc(car.name)}</h2><div class="ox-row">${cls(car.cls)}<span class="ox-rank"><small>RANG</small>${ui.app.save.perfOf(car.id).rank}</span></div>
        <div class="ox-row" style="margin-top:auto"><button class="ox-btn" data-act="go" data-arg="garage">Auto wechseln</button><span class="ox-sp"></span><button class="ox-btn pri" data-act="start" data-first>Starten</button></div></div></div>`);
    },
    act: {
      opt: (ui, a) => quickOpt(ui, a),
      start(ui) {
        const Q = ui.quick, t = TRACKS[Q.track];
        let trackId = t.id;
        if ((Q.mode === 'escape' || Q.mode === 'pursuit') && t.type !== 'sprint') trackId = TRACKS.find((x) => x.type === 'sprint' && x.env === t.env)?.id || 'azur-riviera';
        if ((Q.mode === 'knockdown' || Q.mode === 'drift') && t.type !== 'circuit') trackId = TRACKS.find((x) => x.type === 'circuit' && x.env === t.env)?.id || 'azur-ring';
        const car = carById(ui.app.save.d.current);
        ui.app.startRace({ kind: 'quick', cfg: { trackId, mode: Q.mode, laps: Q.laps, bots: Q.bots, difficulty: Q.difficulty, traffic: Q.traffic, botClass: car.cls } }, car.id);
      },
    },
  },

  // ----- settings -----
  settings: {
    garage: 'hub',
    html(ui) {
      const tab = ui.setTab, set = ui.app.set;
      const tabs = [['gfx', 'Grafik'], ['game', 'Spiel'], ['audio', 'Audio'], ['ctrl', 'Steuerung'], ['prof', 'Profil']].map(([k, l]) => `<button class="ox-tab ${tab === k ? 'on' : ''}" data-act="tab" data-arg="${k}">${l}</button>`).join('');
      let body = '';
      if (tab === 'gfx' || tab === 'game' || tab === 'audio') {
        const list = tab === 'gfx' ? GFX_OPTIONS : tab === 'game' ? GAME_OPTIONS : AUDIO_OPTIONS;
        body = `<div class="ox-col">${list.map((o) => `<div class="ox-opt"><span>${esc(o.label)}</span><div class="ox-sel"><button data-act="opt" data-arg="${o.k}|-1" data-fid="${o.k}-">◀</button><span>${esc(optLabel(o, set[o.k]))}</span><button data-act="opt" data-arg="${o.k}|1" data-fid="${o.k}+">▶</button></div></div>`).join('')}</div>`;
        if (tab === 'gfx') body = `<p class="ox-dim" style="margin:0 0 calc(var(--u)*1);font:600 calc(var(--u)*1.25)/1.4 Archivo">Grafikkarte: ${esc(ui.app.gpu || 'unbekannt')}. Änderungen wirken sofort.</p>` + body;
      } else if (tab === 'ctrl') {
        const pads = ui.app.input.padList();
        body = `<div class="ox-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <div class="ox-panel ox-det"><h3>Controller (PS5)</h3><dl class="ox-kv"><dt>Linker Stick · Steuerkreuz</dt><dd>Lenken</dd><dt>R2</dt><dd>Gas (wenn Auto-Gas aus)</dd><dt>L2 · □</dt><dd>Bremsen, Driften</dd><dt>2× L2</dt><dd>360°-Dreher</dd><dt>✕ · R1</dt><dd>Nitro, 2× bei voller Leiste: Schockwelle</dd><dt>✕ im gelben Fenster</dt><dd>Perfekter Nitro</dd><dt>△</dt><dd>Kamera</dd><dt>L1</dt><dd>Zurückschauen</dd><dt>Create</dt><dd>Zurücksetzen</dd><dt>Options</dt><dd>Pause</dd></dl></div>
          <div class="ox-panel ox-det"><h3>Tastatur</h3><dl class="ox-kv"><dt>← → · A D</dt><dd>Lenken</dd><dt>↑ · W</dt><dd>Gas</dd><dt>↓ · S · Shift</dt><dd>Bremsen, Driften</dd><dt>Leertaste · N</dt><dd>Nitro</dd><dt>C</dt><dd>Kamera</dd><dt>Q</dt><dd>Zurückschauen</dd><dt>R</dt><dd>Zurücksetzen</dd><dt>Esc · P</dt><dd>Pause</dd><dt>Splitscreen</dt><dd>WASD + Leertaste / Pfeile + Enter</dd></dl></div>
          <div class="ox-panel ox-det"><h3>Verbunden</h3>${pads.length ? pads.map((p) => `<p style="margin:0">🎮 ${esc(p.kind === 'ps' ? 'PlayStation-Controller' : 'Controller')} · ${esc(p.id.replace(/\s*\(.*$/, '').slice(0, 40))}</p>`).join('') : '<p class="ox-dim" style="margin:0">Kein Controller erkannt. Drücke eine Taste am Controller.</p>'}<p class="ox-dim" style="margin:0;font:600 calc(var(--u)*1.2)/1.4 Archivo">Vibration funktioniert in Chrome und Edge. Die adaptiven Trigger des DualSense kann der Browser nicht ansteuern.</p></div></div>`;
      } else {
        const st = ui.app.save.d.stats;
        body = `<div class="ox-split"><div class="ox-panel ox-det"><h3>Name in den Bestenlisten</h3><div class="ox-row"><input class="ox-input" id="ox-name" maxlength="18" value="${esc(ui.app.playerName())}" style="text-transform:none;letter-spacing:0;width:calc(var(--u)*30)"><button class="ox-btn" data-act="name">Speichern</button></div>
          <dl class="ox-kv"><dt>Rennen</dt><dd>${fmtNum(st.races)}</dd><dt>Siege</dt><dd>${fmtNum(st.wins)}</dd><dt>Gefahrene km</dt><dd>${fmtNum(st.km)}</dd><dt>Knockdowns</dt><dd>${fmtNum(st.kd)}</dd><dt>Barrel Rolls</dt><dd>${fmtNum(st.rolls)}</dd><dt>Perfekte Nitros</dt><dd>${fmtNum(st.perfect)}</dd><dt>Höchstgeschwindigkeit</dt><dd>${Math.round(st.top * 3.6)} km/h</dd></dl></div>
          <div class="ox-panel ox-det"><h3>Spielstand</h3><p class="ox-dim" style="margin:0">Dein Fortschritt liegt in diesem Browser. Karriere-Sterne und Zeitrekorde erscheinen in der Bestenliste der Seite.</p><button class="ox-btn" data-act="reset" style="margin-top:auto">Spielstand zurücksetzen</button></div></div>`;
      }
      return page(ui, 'Einstellungen', 'Bis ins letzte Detail. Ultra und Extrem verlangen eine starke Grafikkarte.', `<div class="ox-tabs">${tabs}</div><div class="ox-scroll" style="flex:1">${body}</div>`, ui.hint('l1', '') + ui.hint('r1', 'Reiter'));
    },
    act: {
      tab: (ui, a) => { ui.setTab = a; ui.render(true); },
      opt(ui, a) {
        const [k, d] = a.split('|'); const all = [...GFX_OPTIONS, ...GAME_OPTIONS, ...AUDIO_OPTIONS]; const o = all.find((x) => x.k === k);
        const set = ui.app.set; let v = set[k];
        if (o.type === 'toggle') v = !v;
        else if (o.type === 'select') { const vals = o.opts.map((x) => x[0]); v = vals[(vals.findIndex((x) => String(x) === String(v)) + +d + vals.length) % vals.length]; }
        else v = clamp(Math.round((v + +d * o.step) / o.step) * o.step, o.min, o.max);
        ui.app.changeSetting(k, v);
        ui.render();
      },
      name(ui) { const v = ui.el.querySelector('#ox-name')?.value || ''; if (ui.app.setName(v)) ui.toast('Name gespeichert'); },
      async reset(ui) { const v = await ui.modal('Zurücksetzen?', 'Alle Autos, Credits und Sterne in diesem Browser gehen verloren.', [{ label: 'Zurücksetzen', v: 1 }, { label: 'Abbrechen', pri: true, v: 0 }]); if (v) { ui.app.save.reset(); ui.toast('Spielstand zurückgesetzt'); ui.render(); } },
    },
    tab: (ui, d) => { const k = ['gfx', 'game', 'audio', 'ctrl', 'prof']; ui.setTab = k[(k.indexOf(ui.setTab) + d + k.length) % k.length]; ui.render(true); },
  },

  // ----- results -----
  results: {
    garage: null,
    html(ui, p) {
      const R = p.res, me = R.players[0], rw = p.rewards || {};
      const title = p.title || (me.place === 1 ? 'Sieg!' : `${me.place}. Platz`);
      const rows = R.order.map((o) => `<div class="ox-tr ${o.human && !o.remote ? 'me' : ''}"><span class="p">${o.out ? '×' : o.place}</span><span>${esc(o.name)} <span class="ox-dim">· ${esc(o.car)}</span></span><span>${o.busted ? 'gestellt' : o.out ? 'raus' : o.time ? fmtTime(o.time * 1000) : '–'}</span></div>`).join('');
      const st = me.st;
      const facts = [['Zeit', me.time && me.time < 1e5 ? fmtTime(me.time * 1000) : '–'], ['Knockdowns', st.kd], ['Barrel Rolls · 360°', `${st.rolls} · ${st.flats + st.spins}`], ['Knapp vorbei', st.near], ['Perfekte Nitros', st.perfect], ['Höchstgeschw.', Math.round(st.top * 3.6) + ' km/h']];
      if (R.mode === 'drift') facts.unshift(['Drift-Punkte', fmtNum(me.driftScore)]);
      if (R.mode === 'pursuit') facts.unshift(['Festnahmen', `${me.takedowns}/${me.suspects}`]);
      return `<div class="ox-page" style="inset:calc(var(--u)*3)"><div class="ox-ph"><h1>${esc(title)}</h1>${rw.forfeit ? `<div style="font:700 calc(var(--u)*1.6)/1.3 Archivo;color:#fff" role="status">${esc(rw.forfeit)}</div>` : ''}<div class="ox-dim">${esc(modeName(R.mode))} · ${esc(R.track.name)}</div></div>
        <div class="ox-res"><div class="ox-panel ox-det">
          ${p.stars != null ? `<div class="ox-row"><span style="font-size:calc(var(--u)*4)">${stars(p.stars, 3)}</span>${p.newStars ? `<span class="ox-tk">+${p.newStars} neue Sterne</span>` : ''}</div>` : ''}
          <dl class="ox-kv">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
          <div class="ox-rw">${rw.credits ? `<span class="ox-cr">+${fmtNum(rw.credits)} Cr</span>` : ''}${rw.xp ? `<span>+${rw.xp} XP</span>` : ''}${rw.tokens ? `<span class="ox-tk">+${rw.tokens} Tokens</span>` : ''}${(rw.bp || []).map((b) => `<span>+${b.n} Blaupausen ${esc(carById(b.car).name)}</span>`).join('')}${rw.parts ? `<span>+${rw.parts} Import-Teil</span>` : ''}${rw.record ? '<span class="ox-tk">Neuer Rekord!</span>' : ''}</div>
          ${(rw.levelUps || []).map((l) => `<div class="ox-row"><span class="ox-cls" style="--cc:#ffd23a">${l.level}</span><b>Level ${l.level}!</b><span class="ox-cr">+${fmtNum(l.credits)} Cr</span><span class="ox-tk">+${l.tokens} Tokens</span></div>`).join('')}
          ${(rw.unlocked || []).map((id) => `<div class="ox-row"><b style="color:#ffd23a">Neues Auto: ${esc(carById(id).name)}</b></div>`).join('')}
          <div class="ox-row" style="margin-top:auto"><button class="ox-btn" data-act="again" ${p.canAgain ? '' : 'disabled'}>Nochmal</button><span class="ox-sp"></span><button class="ox-btn pri" data-act="next" data-first>Weiter</button></div></div>
          <div class="ox-panel ox-det ox-scroll"><h3>Rangliste</h3><div class="ox-col" style="gap:calc(var(--u)*.4)">${rows}</div></div></div></div>`;
    },
    act: {
      next: (ui) => { ui.app.leaveResults(); },
      again: (ui) => { ui.app.retry(); },
    },
    back: (ui) => { ui.app.leaveResults(); return false; },
  },
};

// ---------- option helpers ----------
const PCOL = ['#ff3b1f', '#3fb6ff', '#3fd18b', '#ffd23a'];
function devName(app, dev) { if (dev?.startsWith('pad:')) return (app.input.kind(dev) === 'ps' ? 'PS-Controller ' : 'Controller ') + (+dev.slice(4) + 1); return DEVICE_NAMES[dev] || dev; }
function sel(label, key, value) { return `<div class="ox-opt"><span>${esc(label)}</span><div class="ox-sel"><button data-act="opt" data-arg="${key}|-1" data-fid="${key}-">◀</button><span>${esc(String(value))}</span><button data-act="opt" data-arg="${key}|1" data-fid="${key}+">▶</button></div></div>`; }
const MODE_LIST = ['classic', 'elimination', 'knockdown', 'infected', 'timeattack', 'drift', 'escape', 'pursuit', 'duel'];
const DIFFS = ['leicht', 'normal', 'schwer', 'legende'];
const cyc = (arr, cur, d) => arr[(arr.indexOf(cur) + d + arr.length) % arr.length];
function quickOpt(ui, a) {
  const [k, d0] = a.split('|'), d = +d0, Q = ui.quick;
  if (k === 'mode') Q.mode = cyc(MODE_LIST, Q.mode, d);
  if (k === 'track') Q.track = (Q.track + d + TRACKS.length) % TRACKS.length;
  if (k === 'laps') Q.laps = clamp(Q.laps + d, 1, 5);
  if (k === 'bots') Q.bots = clamp(Q.bots + d, 0, 9);
  if (k === 'diff') Q.difficulty = cyc(DIFFS, Q.difficulty, d);
  if (k === 'traffic') Q.traffic = !Q.traffic;
  ui.render();
}
function splitOpt(ui, a) {
  const [k, d0] = a.split('|'), d = +d0, S = ui.split;
  if (k === 'mode') S.mode = cyc(['classic', 'elimination', 'knockdown', 'infected', 'drift'], S.mode, d);
  if (k === 'track') S.track = (S.track + d + TRACKS.length) % TRACKS.length;
  if (k === 'laps') S.laps = clamp(S.laps + d, 1, 5);
  if (k === 'bots') S.bots = clamp(S.bots + d, 0, 7);
  if (k === 'diff') S.difficulty = cyc(DIFFS, S.difficulty, d);
  if (k === 'layout') ui.app.changeSetting('splitLayout', ui.app.set.splitLayout === 'v' ? 'h' : 'v');
  ui.render();
}
function netOpt(ui, a) {
  const [k, d0] = a.split('|'), d = +d0, n = ui.app.net, c = { ...n.state.cfg };
  if (k === 'nmode') c.mode = cyc(['classic', 'elimination', 'knockdown', 'infected'], c.mode || 'classic', d);
  if (k === 'ntrack') { const i = TRACKS.findIndex((t) => t.id === c.trackId); c.trackId = TRACKS[(i + d + TRACKS.length) % TRACKS.length].id; }
  if (k === 'nlaps') c.laps = clamp((c.laps || 2) + d, 1, 5);
  if (k === 'nbots') c.bots = clamp((c.bots ?? 3) + d, 0, 6);
  n.set({ cfg: c }); ui.render();
}
function optLabel(o, v) {
  if (o.type === 'toggle') return v ? 'An' : 'Aus';
  if (o.type === 'select') return o.opts.find((x) => String(x[0]) === String(v))?.[1] ?? String(v);
  return o.fmt ? o.fmt(v) : String(v);
}
export function compactPaint(p) { return { c: p.color, f: p.finish, d: p.design, a: p.accent, r: p.rim, rc: p.rimColor, k: p.caliper }; }
export function expandPaint(p, car) { if (!p) return undefined; return { color: p.c, finish: p.f, design: p.d, accent: p.a, rim: p.r, rimColor: p.rc, caliper: p.k, number: 7 }; }

function statBars(c, own, ui) {
  const p = perf(c, own), mx = c.max, mn = c.base;
  const fmt = { top: (v) => Math.round(v) + ' km/h', acc: (v) => v.toFixed(2) + ' s', han: (v) => Math.round(v) + ' %', nit: (v) => Math.round(v) + ' km/h' };
  return `<div class="ox-col" style="gap:calc(var(--u)*.7)">${STAT_KEYS.map((k) => {
    const frac = k === 'acc' ? (mn.acc - p.acc) / (mn.acc - mx.acc || 1) : (p[k] - mn[k]) / ((mx[k] - mn[k]) || 1);
    const base = 0.35;
    const w = Math.round((base + (1 - base) * clamp(frac, 0, 1)) * 100);
    let btn = '<span></span>';
    if (ui) {
      const info = ui.app.save.upgradeInfo(c.id, k);
      if (info) {
        const lvl = own.up?.[k] || 0, cap = levelCap(c, own.stars);
        btn = info.max ? '<span class="ox-dim">MAX</span>' : `<button class="ox-btn sm ${info.ok ? 'pri' : ''}" data-act="up" data-arg="${k}" ${info.ok ? '' : 'disabled'} data-fid="up-${k}" title="${info.locked ? 'Mehr Sterne nötig' : ''}">${info.locked ? '★ nötig' : `${fmtShort(info.cost)} Cr${info.parts ? ` + ${info.parts} Teil` : ''}`}</button>`;
        btn = `<span class="ox-row" style="gap:calc(var(--u)*.6)"><span class="ox-pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'on' : i < cap ? 'cap' : ''}"></i>`).join('')}</span>${btn}</span>`;
      }
    }
    return `<div class="ox-stat"><span>${STAT_NAMES[k]}</span><span class="bar"><i style="width:${w}%"></i></span><span class="v">${fmt[k](p[k])}</span>${btn}</div>`;
  }).join('')}</div>`;
}

function showPack(ui, name, cards) {
  const html = `<div class="ox-col" style="align-items:center;gap:calc(var(--u)*3)"><h2 style="font-size:calc(var(--u)*5)">${esc(name)}</h2><div class="ox-pack">${cards.map((c, i) => {
    let inner = '';
    if (c.type === 'bp') { const car = carById(c.car); inner = `<span>${cls(car.cls)}</span><h3>${esc(car.name)}</h3><span class="big">+${c.n}</span><span>Blaupausen${c.unlocked ? ' · <b style="color:#ffd23a">FREIGESCHALTET!</b>' : ''}</span>`; }
    else if (c.type === 'wild') inner = `<span>${cls(c.cls)}</span><h3>Joker</h3><span class="big">+${c.n}</span><span>für jedes Auto der Klasse ${c.cls}</span>`;
    else if (c.type === 'parts') inner = `<span>${cls(c.cls)}</span><h3>Import-Teile</h3><span class="big">+${c.n}</span><span>für die letzten Upgrade-Stufen</span>`;
    else inner = `<h3>Credits</h3><span class="big ox-cr">+${fmtShort(c.n)}</span>`;
    const cc = c.type === 'bp' || c.type === 'wild' || c.type === 'parts' ? CLASS_COLORS[c.type === 'bp' ? carById(c.car).cls : c.cls] : '#ffd23a';
    return `<div class="ox-pc ${c.rare ? 'rare' : ''}" data-i="${i}" style="--cc:${cc}55"><div class="bk"><div class="ox-logo">O<b>X</b></div></div><div class="fr">${inner}</div></div>`;
  }).join('')}</div><button class="ox-btn pri" data-done>Alle aufdecken</button></div>`;
  let opened = 0;
  const ov = ui.overlay(html, (e, ov2) => {
    const card = e.target.closest('.ox-pc');
    const flip = (el) => { if (el.classList.contains('open')) return; el.classList.add('open'); opened++; ui.app.audio.play('reveal', { rare: el.classList.contains('rare') }); };
    if (card) flip(card);
    if (e.target.closest('[data-done]')) {
      const all = [...ov2.querySelectorAll('.ox-pc')];
      if (opened < all.length) all.forEach((el, i) => setTimeout(() => flip(el), i * 180));
      else ov2.cancel();
      const b = ov2.querySelector('[data-done]'); b.textContent = 'Fertig';
    }
  });
  ov.querySelector('[data-done]')?.focus();
  for (const c of cards) if (c.unlocked) setTimeout(() => ui.toast('Neues Auto: ' + carById(c.car).name), 600);
}

export { SCREENS };
