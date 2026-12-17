// The game as a whole: one canvas with the beach, the screens over it, the running match (or the
// demo match behind the menu), input, sound, saving. One App per mount; destroy() removes every
// listener, timer, sound and element it made.
import { Renderer, QUALITIES } from '../render/renderer.js';
import { Session, aiSource } from './session.js';
import { Drill, Tutorial } from './training.js';
import { Input, keyName } from '../input/input.js';
import { TouchPad } from '../input/touch.js';
import { Audio } from '../audio/audio.js';
import { Store, MemoryStorage } from '../save/store.js';
import { ReplayDB } from '../save/replaydb.js';
import { ReplayPlayer } from '../core/replay.js';
import { Match } from '../core/match.js';
import { AIController, AI_LEVELS, levelIndex } from '../core/ai.js';
import { rulesFor, rulesLabel, modeById, hasMatchPoint, normalizeRules } from '../core/rules.js';
import { freshSeed } from '../core/rng.js';
import { copyPhysics } from '../core/physics.js';
import { MAPS } from '../data/content.js';
import { T } from '../data/texts.js';
import { matchXp, levelInfo, unlockedSet, newlyUnlocked, drillXp, isUnlocked } from '../data/progression.js';
import { checkAchievements } from '../data/achievements.js';
import { Hud } from '../ui/hud.js';
import { h, clear } from '../ui/dom.js';
import { SCREENS } from '../ui/screens.js';
import { lb, profile } from '../../../shared/net.js';
import { cleanName } from '../save/store.js';
import { AutoQuality } from '../../../shared/perf.js';

const PARTICLES = [0, 0.5, 1, 1.5];
const QORDER = ['low', 'medium', 'high', 'ultra'];

function storage() {
  try { const ls = globalThis.localStorage; const k = '__wb_test'; ls.setItem(k, '1'); ls.removeItem(k); return ls; } catch { return null; }
}

export class App {
  constructor(mount, ctx) {
    this.ctx = ctx;
    const ls = storage();
    this.store = new Store(ls || new MemoryStorage());
    if (!ls) this.store.notice = 'storageOff';
    // the name of the site's profile, as long as the player has not chosen one in the game
    try { if (this.store.data.player.name === 'Spieler 1' && profile.name) this.store.data.player.name = cleanName(profile.name, 'Spieler 1'); } catch { /* no profile */ }
    this.db = new ReplayDB();
    this.audio = new Audio();
    this.ac = new AbortController();
    this.timers = new Set();

    // DOM: canvas, touch buttons, HUD, screens, dialogs, messages
    this.el = h('div', { class: 'wb-root', tabindex: '-1' });
    this.cv = h('canvas', { class: 'wb-cv', 'aria-label': 'Spielfeld', role: 'img' });
    this.el.append(this.cv);
    mount.append(this.el);
    this.r = new Renderer(this.cv);
    this.input = new Input(this.el, ctx, { bindings: this.store.data.settings.bindings });
    this.touch = new TouchPad(this.el, this.input);
    this.hud = new Hud(this.el, { onPause: () => this.pause() });
    this.hud.show(false);
    this.layer = h('div', { class: 'wb-layer' });
    this.modalEl = h('div');
    this.toastEl = h('div', { class: 'wb-toasts', role: 'status', 'aria-live': 'polite' });
    this.el.append(this.layer, this.modalEl, this.toastEl);

    this.state = 'menu';
    this.stack = [];
    this.ses = null;
    this.demo = null;
    this.paused = false;
    this.autoQ = this.initialQuality();
    this.perf = { dt: 0, work: 0, n: 0, lowered: false };
    // automatic quality (shared/perf.js): measured only during a match, after a settling time,
    // over several seconds; one step at a time; never when the player chose a quality
    this.autoQuality = new AutoQuality({
      levels: QORDER, level: this.autoQ, enabled: () => this.settings.quality === 'auto',
      apply: (q) => { this.autoQ = q; this.applySettings(); },
      onChange: (q, dir) => { if (dir < 0 && !this.perf.lowered) { this.perf.lowered = true; this.toast(T.toasts.lowPerf); } },
    });
    this.sawTouch = false;

    this.input.gameKeys = () => (this.state === 'match' || this.state === 'training' || this.state === 'online') && !this.paused && !this.stack.length && !this.modal;
    this.input.onMenu = (a) => this.menuAction(a);
    this.input.onPads = () => this.screen?.api?.refresh?.();
    this.input.onPress = () => { if (this.instantSes) this.endInstant(); };
    const sig = { signal: this.ac.signal };
    const unlock = (e) => {
      if (e.pointerType === 'touch') this.sawTouch = true;
      if (this.audio.unlock()) this.audio.setVolumes(this.store.data.settings);
    };
    this.el.addEventListener('pointerdown', unlock, sig);
    this.el.addEventListener('keydown', unlock, sig);
    addEventListener('keydown', (e) => { if (this.ctx.isActive()) unlock(e); }, sig);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.autoPause();
      // online: the other player sees "away" and waits instead of thinking the connection broke
      if (this.state === 'online') this.net?.setAway?.(document.hidden);
    }, sig);
    // the page is being closed during an online match: tell the other player (best effort)
    addEventListener('pagehide', () => { if (this.state === 'online') this.net?.byeNow?.(); }, sig);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);
    this.store.on((what) => { if (what === 'saveError') this.toast(T.settings.saveError); });

    this.applySettings();
    this.resize();
    this.startDemo();
    this.go('main');
    if (this.store.notice && T.toasts[this.store.notice]) this.later(() => this.toast(T.toasts[this.store.notice]), 600);
    this.db.ready.then((ok) => { if (!ok) this.replayNotice = T.replays.noStore; });
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  get data() { return this.store.data; }
  get settings() { return this.store.data.settings; }
  later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); return id; }

  initialQuality() {
    const cores = navigator.hardwareConcurrency || 4, small = Math.min(screen.width || 1000, screen.height || 1000) < 700;
    return cores <= 2 ? 'low' : small || cores <= 4 ? 'medium' : 'high';
  }

  // ---------- settings ----------
  applySettings() {
    const s = this.settings;
    const q = s.quality === 'auto' ? this.autoQ : s.quality;
    if (this.r.quality !== q) this.r.setQuality(q);
    this.r.setOptions({ anim: s.anim && !s.calm, parallax: s.parallax && !s.calm, particles: PARTICLES[s.particles], calm: s.calm, markers: s.names, indicator: s.marker });
    this.el.classList.toggle('wb-contrast', s.contrast);
    this.el.classList.toggle('wb-calm', s.calm);
    this.el.classList.toggle('wb-fs1', s.uiScale === 1);
    this.el.classList.toggle('wb-fs2', s.uiScale === 2);
    this.audio.setVolumes(s);
    this.input.setBindings(s.bindings);
    this.input.deadzone = s.deadzone;
    this.input.vibrate = s.vibration;
    if (this.ses) { this.ses.calm = s.calm; this.ses.o.names = s.names; }
    if (this.demo) this.demo.calm = s.calm;
    this.hud.setFps(s.fps ? ' ' : '');
    this.updateTouch();
    this.resize();
  }

  resize() {
    const w = this.el.clientWidth, h2 = this.el.clientHeight;
    if (!w || !h2) return;
    let layout = { top: 0, bottom: 0 };
    if (this.touch.mode !== 'off' && h2 > w * 1.05) layout = { top: 96, bottom: Math.min(230, h2 * 0.3) };
    else if (this.touch.mode !== 'off') layout = { top: 0, bottom: 0 };
    this.r.resize(w, h2, devicePixelRatio || 1, layout);
  }

  // which touch buttons are needed now
  updateTouch() {
    const s = this.settings, st = this.state;
    let mode = 'off';
    const playing = (st === 'match' || st === 'training' || st === 'online') && this.ses;
    if (playing) {
      const devs = this.localDevices || [];
      const show = s.touchShow === 'on' || (s.touchShow === 'auto' && (this.sawTouch || matchMedia('(pointer: coarse)').matches));
      if (devs.includes('touchL') || devs.includes('touchR')) mode = 'two';
      else if (show && (devs.includes('any') || devs.includes('touch'))) mode = 'one';
    }
    if (mode !== this.touch.mode || this.touchKey !== `${s.touchSize}|${s.touchOpacity}|${s.touchSwap}`) {
      this.touchKey = `${s.touchSize}|${s.touchOpacity}|${s.touchSwap}`;
      this.touch.set(mode, { swap: s.touchSwap, size: s.touchSize, opacity: s.touchOpacity });
      this.resize();
    }
  }

  // ---------- frame ----------
  frame(now) {
    this.raf = requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const t0 = performance.now();
    try {
      this.input.poll(now);
      const s = this.ses || this.demo;
      if (s) {
        if (this.state !== 'menu' && !this.ses.paused && !this.ctx.isActive() && this.state !== 'online' && this.state !== 'replay') this.autoPause();
        const shown = this.instantSes || s;
        if (this.instantSes) { this.instantSes.frame(dt); s.age += dt; } else s.frame(dt);
        this.drill?.tick?.(s);
        if (this.drill && this.trainUi) this.trainUi.update();
        const tr = this.drill;
        this.r.draw(shown.picture({ overlay: tr ? (ctx, t) => tr.overlay(ctx, t) : null }));
        if (this.ses) this.hud.update();
      }
      this.net?.frame?.(dt);
      if (this.state === 'online' && this.net && (this.netTick = (this.netTick || 0) + 1) % 30 === 0) {
        this.hud.setNet(this.net.quality());
        if (this.settings.fps) this.hud.setDiag(this.net.diagnostics?.());
      }
      else if (this.state !== 'online' && this.netTick) { this.netTick = 0; this.hud.setNet(null); this.hud.setDiag(null); }
      this.screen?.api?.frame?.(dt);
    } catch (err) {
      console.error(err);
      if (!this.crashed) { this.crashed = true; this.recover(); }
    }
    this.monitor(dt, performance.now() - t0);
  }

  // frame rate display, and the automatic quality (only with "Automatisch", only while playing)
  monitor(dt, work) {
    const p = this.perf;
    p.dt += dt; p.work += work; p.n++;
    const playing = (this.state === 'match' || this.state === 'training' || this.state === 'online') && !!this.ses && !this.ses.paused && !this.stack.length;
    this.autoQuality.frame(dt, { playing, workMs: work });
    if (p.n < 90) return;
    const adt = p.dt / p.n, aw = p.work / p.n;
    if (this.settings.fps) this.hud.setFps(`${Math.round(1 / Math.max(1e-3, adt))} fps · ${aw.toFixed(1)} ms · ${this.r.quality}`);
    p.dt = 0; p.work = 0; p.n = 0;
  }

  recover() {
    this.toast(T.common.error);
    try { this.endSession(); } catch { /* keep going */ }
    this.state = 'menu';
    this.startDemo();
    this.home();
    this.later(() => { this.crashed = false; }, 2000);
  }

  // ---------- screens ----------
  go(name, params = {}) {
    if (this.screen) this.screen.api?.hide?.();
    this.stack.push({ name, params });
    this.show();
  }
  replace(name, params = {}) { this.stack.pop(); this.go(name, params); }
  back() {
    if (this.stack.length <= 1) { if (this.state === 'menu') return; this.stack.length = 0; this.renderScreen(); return; }
    this.stack.pop();
    this.show();
  }
  home() { this.stack = []; if (this.state === 'menu') this.go('main'); else this.renderScreen(); }
  show() { this.renderScreen(); }

  renderScreen() {
    this.screen?.api?.destroy?.();
    clear(this.layer);
    this.screen = null;
    const top = this.stack[this.stack.length - 1];
    if (!top) { this.hud.show(!!this.ses && this.state !== 'menu'); return; }
    const make = SCREENS[top.name];
    if (!make) { console.warn('unknown screen', top.name); return; }
    const api = make(this, top.params) || {};
    this.screen = { name: top.name, api };
    if (api.el) this.layer.append(api.el);
    this.hud.show(!!this.ses && this.state !== 'menu' && api.hud !== false && !!api.overGame);
    // focus for keyboard and controller players
    requestAnimationFrame(() => {
      const f = api.el?.querySelector('[data-autofocus]') || api.el?.querySelector('button:not([disabled]), [href], input, select');
      if (f && this.ctx.isActive()) f.focus({ preventScroll: true });
    });
  }

  menuAction(a) {
    if (this.modal) {
      if (a === 'back') this.modal.close(false);
      else if (['up', 'down', 'left', 'right'].includes(a)) Input.nav(this.modal.el, a);
      else if (a === 'ok') document.activeElement?.click?.();
      return;
    }
    if (a === 'pause') {
      if (this.state === 'match' || this.state === 'training' || this.state === 'online') { if (this.stack.length) this.resume(); else this.pause(); }
      else if (this.state === 'replay') this.screen?.api?.togglePlay?.();
      else this.back();
      return;
    }
    if (a === 'back') {
      if (this.screen?.api?.onBack) { this.screen.api.onBack(); return; }
      if (this.ses && this.state !== 'menu' && !this.stack.length) { this.pause(); return; }
      if (this.ses && this.stack.length === 1 && this.screen?.name === 'pause') { this.resume(); return; }
      this.audio.play('ui-back');
      this.back();
      return;
    }
    if (!this.screen) return;
    if (['up', 'down', 'left', 'right'].includes(a)) {
      if (Input.nav(this.screen.api.el || this.layer, a)) this.audio.play('ui-move');
    } else if (a === 'ok') document.activeElement?.click?.();
    else if (a === 'prev' || a === 'next') this.screen.api.cycleTab?.(a === 'next' ? 1 : -1);
  }

  // ---------- dialogs and messages ----------
  toast(text, { gold = false, ms = 3200 } = {}) {
    const t = h('div', { class: `wb-toast${gold ? ' wb-gold' : ''}`, text });
    this.toastEl.append(t);
    while (this.toastEl.children.length > 3) this.toastEl.firstChild.remove();
    this.later(() => t.remove(), ms);
  }

  // confirm dialog; returns a promise of true/false. typeWord: the player must type it first
  confirm({ title, text, ok = T.common.ok, cancel = T.common.cancel, danger = false, typeWord = '' }) {
    return new Promise((resolve) => {
      const prev = document.activeElement;
      let input = null;
      const okBtn = h('button', { type: 'button', class: `wb-btn ${danger ? 'wb-warn' : 'wb-pri'}`, text: ok });
      const cancelBtn = cancel ? h('button', { type: 'button', class: 'wb-btn', text: cancel, 'data-autofocus': danger ? '' : null }) : null;
      if (typeWord) {
        input = h('input', { class: 'wb-input', type: 'text', autocomplete: 'off', 'aria-label': T.settings.resetType, placeholder: typeWord });
        okBtn.disabled = true;
        input.addEventListener('input', () => { okBtn.disabled = input.value.trim().toUpperCase() !== typeWord; });
      }
      const dlg = h('div', { class: 'wb-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'wb-dlg-t' },
        h('h2', { id: 'wb-dlg-t', text: title }), text ? h('p', { text }) : null,
        typeWord ? h('p', { class: 'wb-small wb-dimtxt', text: T.settings.resetType }) : null, input,
        h('div', { class: 'wb-foot' }, cancelBtn, okBtn));
      const wrap = h('div', { class: 'wb-modal' }, dlg);
      const close = (v) => { wrap.remove(); this.modal = null; this.audio.play(v ? 'ui-ok' : 'ui-back'); prev?.focus?.({ preventScroll: true }); resolve(v); };
      okBtn.addEventListener('click', () => close(true));
      cancelBtn?.addEventListener('click', () => close(false));
      wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap && cancel) close(false); });
      // keep the focus inside the dialog
      dlg.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const f = [...dlg.querySelectorAll('button:not([disabled]), input')];
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      });
      this.modalEl.append(wrap);
      this.modal = { el: dlg, close };
      requestAnimationFrame(() => (input || cancelBtn || okBtn).focus());
    });
  }

  // a dialog with any content (rebinding, import/export)
  dialog(title, body, buttons = []) {
    const prev = document.activeElement;
    const dlg = h('div', { class: 'wb-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', { text: title }), body, h('div', { class: 'wb-foot' }, ...buttons));
    const wrap = h('div', { class: 'wb-modal' }, dlg);
    const close = () => { wrap.remove(); if (this.modal?.el === dlg) this.modal = null; prev?.focus?.({ preventScroll: true }); };
    this.modalEl.append(wrap);
    this.modal = { el: dlg, close };
    requestAnimationFrame(() => (dlg.querySelector('[data-autofocus]') || dlg.querySelector('textarea, input, button'))?.focus());
    return { close, el: dlg };
  }

  // ---------- demo match behind the menus ----------
  startDemo() {
    if (this.demo) return;
    const p = this.data;
    const maps = MAPS.filter((m) => isUnlocked(m, p));
    const map = p.player.map && maps.some((m) => m.id === p.player.map) ? p.player.map : maps[0].id;
    this.r.setMap(map);
    this.audio.ambience(map);
    const opp = ['coral', 'green', 'violet', 'orange', 'teal'][(Math.random() * 5) | 0];
    this.demo = new Session({
      rules: rulesFor('standard'), seed: freshSeed(),
      sources: [aiSource(new AIController(0, { skill: 2 + Math.random() * 1.5, seed: freshSeed() })), aiSource(new AIController(1, { skill: 2 + Math.random() * 1.5, seed: freshSeed(), style: 'angriff' }))],
      cos: [{ name: p.player.name, color: p.player.color, skin: p.player.skin }, { name: 'Demo', color: opp === p.player.color ? 'red' : opp, skin: 'classic' }],
      ball: p.player.ball, map, particles: this.r.particles, calm: this.settings.calm, names: false, noIntro: true,
      onEvent: (e) => { if (e.t === 'matchEnd') this.later(() => { if (this.demo && this.demo.ended) { this.demo = null; if (this.state === 'menu') this.startDemo(); } }, 3500); },
    });
  }

  // ---------- matches ----------
  // setup: { kind: 'ai'|'local', modeId, rules, map, ball, players: [p0, p1], me, adaptive }
  //   p: { name, color, skin, device } or { name, color, skin, ai: { level, style } }
  startMatch(setup) {
    this.endSession();
    const p = this.data;
    const map = setup.map === 'random' || !setup.map ? this.randomMap() : setup.map;
    const seed = setup.seed ?? freshSeed();
    const rules = normalizeRules(setup.rules || rulesFor(setup.modeId));
    this.setup = { ...setup, map, rules, seed };
    this.localDevices = setup.players.filter((x) => x.device).map((x) => x.device);
    this.ais = [null, null];
    const sources = setup.players.map((pl, side) => {
      if (pl.ai) {
        const ai = new AIController(side, { skill: levelIndex(pl.ai.level), style: pl.ai.style, seed: seed + side * 7 });
        this.ais[side] = ai;
        return aiSource(ai);
      }
      const dev = pl.device || 'any';
      return { kind: 'local', dev, read: () => this.input.bits(dev) };
    });
    const mode = modeById(setup.modeId);
    this.matchFlags = { oppMatchBall: false };
    this.ses = new Session({
      rules, seed, sources, map, ball: setup.ball || p.player.ball,
      cos: setup.players.map((x) => ({ name: x.name, color: x.color, skin: x.skin })),
      record: true, me: setup.kind === 'local' ? -1 : setup.me,
      meta: { mode: setup.modeId, players: setup.players.map((x) => ({ name: x.name, color: x.color, skin: x.skin, kind: x.ai ? 'ai' : 'human', level: x.ai?.level || '' })), ball: setup.ball || p.player.ball, map },
      sfx: (n, o) => this.audio.play(n, o), particles: this.r.particles, calm: this.settings.calm, names: this.settings.names,
      onEvent: (e, s) => this.matchEvent(e, s),
      onInstant: modeById(setup.modeId).replays === false ? null : (inst) => this.queueInstant(inst),
    });
    this.beginPlay('match', map, `${T.modes[setup.modeId]?.name || ''}`);
  }

  beginPlay(state, map, label) {
    this.demo = null;
    this.state = state;
    this.paused = false;
    this.r.setMap(map);
    this.r.particles.clear();
    this.audio.ambience(map);
    this.hud.setup(this.ses, { label, colorHelp: this.settings.colorHelp });
    this.stack = [];
    this.renderScreen();
    this.hud.show(true);
    this.updateTouch();
    this.ctx.activate?.();
    this.ctx.onStart?.();
  }

  randomMap() {
    const maps = MAPS.filter((m) => isUnlocked(m, this.data));
    return maps[(Math.random() * maps.length) | 0].id;
  }

  matchEvent(e, ses) {
    this.hud.event(e, ses);
    const m = ses.m, st = this.setup;
    if (!st) return;
    // controller vibration for the local players
    if (e.t === 'hit' && e.counted) { const d = st.players[e.side]?.device; if (d) this.input.rumble(d, 0, 0.35 + e.power * 0.4, 60); }
    if (e.t === 'point') {
      const d = st.players[e.side]?.device;
      if (d) this.input.rumble(d, 0.5, 0.3, 180);
      // the mitwachsende AI: a little stronger when it falls behind, weaker when it leads
      if (st.adaptive && st.kind === 'ai') {
        const ai = this.ais[1 - st.me], base = levelIndex(st.players[1 - st.me].ai.level);
        const diff = m.s.score[st.me] - m.s.score[1 - st.me] + (m.s.sets[st.me] - m.s.sets[1 - st.me]) * 4;
        ai?.setSkill(Math.max(0, Math.min(4, base + Math.max(-1, Math.min(1, diff * 0.15)))));
      }
    }
    if (e.t === 'serveReady' && st.kind === 'ai' && hasMatchPoint(m.rules, m.s, 1 - st.me)) this.matchFlags.oppMatchBall = true;
    if (e.t === 'matchEnd') this.later(() => { if (this.ses === ses) this.finishMatch(ses); }, 2600);
  }

  // a finished local match
  async finishMatch(ses) {
    const m = ses.m;
    let replay = null;
    if (ses.rec) replay = ses.rec.finish(m, { title: `${this.setup.players[0].name} – ${this.setup.players[1].name}` });
    await this.recordResult({ sum: ses.stats.summary(m), winner: m.s.winner, replay, ses });
  }

  // profile, experience, achievements and the replay of a finished match (local or online)
  async recordResult({ sum, winner, replay, ses, abandoned = false, forfeit = null }) {
    const st = this.setup, p = this.data;
    const me = st.kind === 'local' ? 0 : st.me, opp = 1 - me;
    const won = winner === me;
    const S = p.stats, my = sum.side[me];
    const before = unlockedSet(p), lvBefore = levelInfo(p.progress.xp).level;
    const today = new Date().toISOString().slice(0, 10);
    const firstToday = p.progress.lastDay !== today;
    p.progress.lastDay = today;
    S.matches++;
    if (st.kind === 'local') S.local++;
    else {
      if (won) { S.wins++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); } else { S.losses++; S.streak = 0; }
      if (won && sum.side[opp].points === 0 && !forfeit) S.perfect++;
    }
    S.points += my.points; S.against += sum.side[opp].points; S.hits += my.hits; S.smashes += my.smashes; S.blocks += my.blocks; S.aces += my.aces; S.jumps += my.jumps;
    S.seconds += sum.seconds;
    S.longestRally = Math.max(S.longestRally, sum.longestRally);
    S.maxBallKmh = Math.max(S.maxBallKmh, sum.maxBallKmh);
    S.maps[st.map] = (S.maps[st.map] || 0) + 1;
    const md = S.modes[st.modeId];
    if (md) { md.m++; if (st.kind !== 'local') { if (won) md.w++; else md.l++; } }
    const aiLevel = st.kind === 'ai' ? st.players[opp].ai.level : '';
    if (aiLevel && S.vsAi[aiLevel]) { if (won) S.vsAi[aiLevel].w++; else S.vsAi[aiLevel].l++; }
    const r = {
      kind: st.kind, counted: true, won: st.kind === 'local' ? false : won, points: my.points, against: sum.side[opp].points, aiLevel, quick: st.modeId === 'quick',
      longestRally: sum.longestRally, firstToday, smashes: my.smashes, blocks: my.blocks, aces: my.aces, comeback: sum.comeback[me], savedMatchBall: this.matchFlags.oppMatchBall, map: st.map,
    };
    const xp = matchXp(r);
    if (forfeit) {
      // a win because the other player left: the win bonus counts as far as the match got
      const L = T.results.xpLines;
      xp.lines = xp.lines.map(([k, v]) => (k.startsWith(L.win) ? [L.forfeitWin, Math.round(v * forfeit.progress)] : [k, v]));
      xp.total = xp.lines.reduce((a, l) => a + l[1], 0);
    }
    p.progress.xp += xp.total;
    const lvAfter = levelInfo(p.progress.xp).level;
    const achievements = checkAchievements(p, r);
    const unlocks = newlyUnlocked(before, unlockedSet(p));
    if (st.kind === 'online') { S.online.m++; if (won) S.online.w++; else S.online.l++; }
    this.store.addHistory({ date: Date.now(), kind: st.kind, mode: st.modeId, opp: st.players[opp].name, level: aiLevel, score: [sum.score[me], sum.score[opp]], sets: [sum.sets[me], sum.sets[opp]], won, side: me, map: st.map, ...(forfeit ? { forfeit: 'opp' } : {}) });
    this.store.save(true);
    this.submitBoard();
    // the replay is kept automatically (the newest few) and can be marked as favourite
    if (replay) {
      const res = await this.db.put(replay);
      if (!res.ok) this.toast(T.replays.storeFull);
    }
    this.lastResult = { sum, me, won, xp, lvBefore, lvAfter, achievements, unlocks, replay, setup: st, local: st.kind === 'local', online: st.kind === 'online', abandoned, forfeit, names: [st.players[0].name, st.players[1].name] };
    for (const a of achievements) this.later(() => { this.audio.play('achievement'); this.toast(T.toasts.achievement(a.name), { gold: true }); }, 900);
    if (lvAfter > lvBefore) this.later(() => this.audio.play('levelup'), 400);
    if (!ses || this.ses === ses) { this.stack = []; this.go('results', this.lastResult); }
  }

  // ---------- online ----------
  // game: checked match settings; side: where this player stands; driver: authority (host) or
  // prediction (guest / server); net: the connection (room or server)
  startOnline({ game, side, driver, net }) {
    this.endSession();
    this.setup = {
      kind: 'online', modeId: game.mode, rules: game.rules, map: game.map, me: side, seed: game.seed,
      players: game.cos.map((c, i) => ({ ...c, device: i === side ? 'any' : null })),
    };
    this.localDevices = ['any'];
    this.matchFlags = { oppMatchBall: false };
    this.ses = new Session({
      driver, map: game.map, ball: game.ball, cos: game.cos, me: side,
      sfx: (n, o) => this.audio.play(n, o), particles: this.r.particles, calm: this.settings.calm, names: this.settings.names,
      onEvent: (e, s) => {
        if (e.t === 'matchEnd') { this.hud.event(e, s); return; } // the authority confirms the end
        this.hud.event(e, s);
        if (e.t === 'hit' && e.counted && e.side === side) this.input.rumble(this.input.lastDevice, 0, 0.35 + e.power * 0.4, 60);
      },
    });
    this.beginPlay('online', game.map, `${T.online.title} · ${T.modes[game.mode]?.name || ''}`);
    this.netShown = '';
  }

  // the end as decided by the authority; a result the guest could not confirm with its own copy of
  // the match is not counted (no experience, no win)
  finishOnline({ sum, winner, replay, unverified = false }) {
    if (this.state !== 'online') return;
    const ses = this.ses;
    if (unverified) {
      this.toast(T.online.errors.unverified, { ms: 6000 });
      this.later(() => { if (this.ses === ses) this.toMenu(); }, 2600);
      return;
    }
    this.later(() => { if (this.ses === ses) this.recordResult({ sum, winner, replay, ses }); }, 2600);
  }

  // our own connection broke and did not come back in time: the match counts for nobody
  abandonOnline(text) {
    if (this.state !== 'online' || !this.ses) return;
    this.toast(`${text} ${T.online.abandonedNote}`, { ms: 6000 });
    this.toMenu();
  }

  // The other player left the running match (on purpose, or did not come back in time): the one who
  // stayed wins. Counted once (the net layer finishes a match only once). The win counts fully only
  // for a match that was really played: the win bonus grows with the points reached, so leaving at
  // once can not be used to hand out cheap wins.
  forfeitOnline({ why, sum, winner, replay }) {
    if (this.state !== 'online' || !this.ses) return;
    const ses = this.ses;
    const st = this.setup;
    const target = st?.rules?.points || 15;
    const progress = Math.max(0.25, Math.min(1, Math.max(sum.score[0], sum.score[1], ...(sum.setScores || []).flat()) / target + (sum.sets[0] + sum.sets[1]) * 0.5));
    this.audio.play('matchWin', {});
    this.recordResult({ sum: { ...sum, winner }, winner, replay, ses, forfeit: { why, progress } });
  }

  // leaving a running online match on purpose: it counts as a loss (the other player wins)
  async quitOnline() {
    if (this.state !== 'online' || !this.ses || !this.net) return;
    if (this.net.finished) { this.toMenu(); return; }
    const ok = await this.confirm({ title: T.pause.quit, text: T.online.leaveConfirm, ok: T.online.leaveOk, danger: true });
    if (!ok || this.state !== 'online') return;
    if (this.net.finished) { this.toMenu(); return; }
    this.recordForfeitLoss();
    this.toMenu();
  }

  recordForfeitLoss() {
    const st = this.setup, p = this.data;
    if (!st || st.kind !== 'online') return;
    const S = p.stats;
    S.matches++; S.losses++; S.streak = 0; S.online.m++; S.online.l++;
    const md = S.modes[st.modeId];
    if (md) { md.m++; md.l++; }
    const opp = 1 - st.me;
    const sc = this.ses?.m?.s;
    this.store.addHistory({ date: Date.now(), kind: 'online', mode: st.modeId, opp: st.players[opp].name, level: '', score: sc ? [sc.score[st.me], sc.score[opp]] : [0, 0], sets: sc ? [sc.sets[st.me], sc.sets[opp]] : [0, 0], won: false, side: st.me, map: st.map, forfeit: 'self' });
    this.store.save(true);
  }

  // connection message in the HUD ('' hides it)
  netState(text) {
    if (text === this.netShown) return;
    this.netShown = text;
    if (text) this.hud.showMsg(text, '', 0); else this.hud.hideMsg();
  }

  // after the other player left: 'room' plays again (same room if it is still open, otherwise a new
  // private room with a new code), 'search' looks for a new opponent
  onlineAgain(how) {
    const net = this.net;
    this.endSession(); this.state = 'menu'; this.startDemo(); this.stack = [];
    this.go('main'); this.go('online');
    if (!net) return;
    if (how === 'search') { net.backToRoom?.(); net.search?.(); return; }
    if (net.lobby && net.role === 'host') net.backToRoom?.();
    else { net.backToRoom?.(); net.create?.(); }
  }

  rematch() {
    const st = this.setup;
    if (!st) return;
    if (st.kind === 'online') { this.endSession(); this.state = 'menu'; this.startDemo(); this.net?.backToRoom?.(); this.stack = []; this.go('main'); this.go('online'); return; }
    this.startMatch({ ...st, seed: undefined, map: st.map });
  }

  // ---------- training and tutorial ----------
  startTraining(id) {
    this.endSession();
    const drill = id === 'tutorial' ? new Tutorial(this.keyNames()) : new Drill(id, { skill: 1.2 });
    this.drill = drill;
    this.localDevices = ['any'];
    const p = this.data, map = p.player.map;
    this.setup = null;
    this.ses = new Session({
      rules: drill.rules, seed: freshSeed(), training: true, hooks: { respawn: (m) => drill.respawn(m) },
      sources: [{ kind: 'local', dev: 'any', read: () => this.input.bits('any') }, drill.rightSource()],
      cos: [{ name: p.player.name, color: p.player.color, skin: p.player.skin }, { name: id === 'tutorial' ? 'Pia' : T.training.title, color: p.player.color === 'mint' ? 'orange' : 'mint', skin: 'classic' }],
      ball: p.player.ball, map, me: 0, sfx: (n, o) => this.audio.play(n, o), particles: this.r.particles, calm: this.settings.calm, names: false, noIntro: true,
      onEvent: (e, s) => drill.event(e, s),
    });
    drill.begin(this.ses.m);
    copyPhysics(this.ses.prev, this.ses.m.p);
    const onDone = () => {
      this.audio.play('setWin', { good: true });
      if (id === 'tutorial') this.finishTutorial(); else this.finishDrill(drill);
      this.trainUi?.update(true);
    };
    drill.onDone = onDone;
    drill.onStep = () => { this.audio.play('ui-ok'); this.trainUi?.update(true); };
    this.beginPlay('training', map, T.hud.training);
    this.trainUi = SCREENS.trainingHud(this, { drill, id });
    this.hud.extra.append(this.trainUi.el);
  }

  keyNames() {
    const b = this.settings.bindings, dev = this.input.lastDevice;
    if (dev.startsWith('pad')) return { left: 'Stick links', right: 'Stick rechts', jump: '✕ / A' };
    if (dev === 'touch' || this.sawTouch) return { left: 'der linken Taste', right: 'der rechten Taste', jump: 'der Sprungtaste' };
    return { left: `${keyName(b.kb1.left[0])} / ${keyName(b.kb2.left[0])}`, right: `${keyName(b.kb1.right[0])} / ${keyName(b.kb2.right[0])}`, jump: `${keyName(b.kb1.jump[0])} / ${keyName(b.kb2.jump[0])}` };
  }

  finishDrill(d) {
    const p = this.data, t = p.training[d.id];
    if (!t) return;
    const first = !t.done;
    t.done = true; t.runs++;
    t.best = Math.max(t.best, d.best);
    p.stats.drillsDone = Object.values(p.training).filter((x) => x.done).length;
    const before = unlockedSet(p), lv = levelInfo(p.progress.xp).level;
    p.progress.xp += drillXp(first);
    this.afterProgress(before, lv);
  }

  finishTutorial() {
    const p = this.data;
    const before = unlockedSet(p), lv = levelInfo(p.progress.xp).level;
    if (!p.tutorialDone) p.progress.xp += 100;
    p.tutorialDone = true;
    this.afterProgress(before, lv);
  }

  afterProgress(before, lvBefore) {
    const p = this.data;
    const ach = checkAchievements(p, null);
    const un = newlyUnlocked(before, unlockedSet(p));
    this.store.save(true);
    this.submitBoard();
    for (const a of ach) this.toast(T.toasts.achievement(a.name), { gold: true });
    for (const u of un) this.toast(T.toasts.unlocked(u.name), { gold: true });
    if (levelInfo(p.progress.xp).level > lvBefore) { this.audio.play('levelup'); this.toast(T.toasts.level(levelInfo(p.progress.xp).level), { gold: true }); }
  }

  // the site's leaderboard: level, experience and wins (only when the site is connected)
  submitBoard() {
    try {
      const p = this.data;
      lb.submitWb?.({ xp: p.progress.xp, level: levelInfo(p.progress.xp).level, wins: p.stats.wins }, profile.name || p.player.name)?.catch?.(() => {});
    } catch { /* offline or blocked */ }
  }

  // ---------- replays ----------
  async playReplay(rep, { from = 0, to = 0 } = {}) {
    this.endSession();
    const pl = new ReplayPlayer(rep);
    const ok = pl.index();
    const driver = { get m() { return pl.m; }, step: () => pl.step() };
    this.localDevices = [];
    this.ses = new Session({
      driver, map: rep.map || 'classic', ball: rep.ball || 'classic', cos: rep.players.map((x) => ({ name: x.name, color: x.color || 'blue', skin: x.skin || 'classic' })),
      me: -1, sfx: (n, o) => this.audio.play(n, o), particles: this.r.particles, calm: this.settings.calm, names: this.settings.names, noIntro: true,
      onEvent: (e, s) => this.hud.event(e, s),
    });
    this.player = pl;
    if (from) this.seekReplay(from);
    this.beginPlay('replay', rep.map || 'classic', T.hud.replay);
    this.go('replayView', { rep, ok, from, to });
  }

  seekReplay(tick) {
    const pl = this.player, s = this.ses;
    if (!pl || !s) return;
    pl.seek(tick);
    copyPhysics(s.prev, pl.m.p);
    s.interp(1);
    this.r.particles.clear();
    this.hud.hideMsg();
    this.hud.update(true);
  }

  // ---------- instant replay of a special rally (long rally, smash) ----------
  queueInstant(inst) {
    if (!this.settings.autoReplay || this.state !== 'match') return;
    const ses = this.ses;
    this.later(() => { if (this.ses === ses && !ses.paused && !this.stack.length && !this.instantSes && ses.m.s.phase === 'dead') this.showInstant(inst); }, 700);
  }

  showInstant(inst) {
    const main = this.ses;
    main.pause(true);
    const m = new Match(main.m.rules, { seed: main.m.seed });
    m.setState(inst.st);
    const keys = inst.keys;
    // only the last seconds of the rally: the steps before are simulated quietly
    let i = Math.max(0, keys.length / 2 - 240) * 2;
    for (let j = 0; j < i; j += 2) m.step(keys[j], keys[j + 1]);
    const driver = { m, step: () => { if (i >= keys.length) { this.later(() => this.endInstant(), 400); i = Infinity; return null; } if (i === Infinity) return null; const ev = m.step(keys[i], keys[i + 1]); i += 2; return ev; } };
    this.instantSes = new Session({
      driver, map: this.setup.map, ball: main.ballDesign, cos: main.cos, me: -1, particles: this.r.particles, calm: this.settings.calm, names: false, noIntro: true,
      sfx: (n, o) => this.audio.play(n, { ...o, vol: (o?.vol ?? 1) * 0.6 }),
    });
    this.instantSes.setSpeed(0.55);
    const btn = h('button', { type: 'button', class: 'wb-btn', text: T.hud.skip, on: { click: () => this.endInstant() } });
    this.instantUi = h('div', { class: 'wb-train wb-instant', role: 'status' }, h('b', { text: T.hud.replay }), btn);
    this.hud.extra.append(this.instantUi);
    // a fresh key press, tap or controller button skips; keys still held from the rally do not
    this.instantKey = (e) => { if (!e.repeat && e.target !== btn && this.ctx.isActive()) this.endInstant(); };
    addEventListener('keydown', this.instantKey);
    this.el.addEventListener('pointerdown', this.instantKey);
  }

  endInstant() {
    if (!this.instantSes) return;
    this.instantSes = null;
    this.instantUi?.remove();
    this.instantUi = null;
    removeEventListener('keydown', this.instantKey);
    this.el.removeEventListener('pointerdown', this.instantKey);
    this.r.particles.clear();
    if (this.ses && !this.stack.length) this.ses.pause(false);
  }

  // ---------- pause and leaving ----------
  pause() {
    this.endInstant();
    if (!this.ses || this.state === 'menu' || this.state === 'replay') return;
    if (this.stack.length) return;
    if (this.state !== 'online') this.ses.pause(true);
    this.paused = this.state !== 'online';
    this.touch.release();
    this.audio.play('ui-ok');
    this.go('pause');
  }

  resume() {
    if (!this.ses) return;
    this.stack = [];
    this.renderScreen();
    this.paused = false;
    this.ses.pause(false);
    this.hud.show(true);
    this.ctx.activate?.();
  }

  autoPause() {
    if (this.ses && !this.ses.paused && (this.state === 'match' || this.state === 'training') && !this.stack.length) this.pause();
  }

  endSession() {
    this.endInstant();
    this.ses = null;
    this.drill = null;
    this.player = null;
    this.trainUi?.el.remove();
    this.trainUi = null;
    this.paused = false;
    this.localDevices = [];
    this.hud.show(false);
    this.touch.set('off');
  }

  // back to the main menu with the demo behind it
  toMenu() {
    this.net?.leave?.();
    this.endSession();
    this.state = 'menu';
    this.startDemo();
    this.stack = [];
    this.go('main');
    this.resize();
  }

  // leave Wabbelball: back to the overview of the site
  exit() { location.hash = '#'; }

  destroy() {
    cancelAnimationFrame(this.raf);
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.ac.abort();
    this.ro.disconnect();
    try { this.net?.leave?.(); } catch { /* gone */ }
    this.screen?.api?.destroy?.();
    this.input.destroy();
    this.touch.destroy();
    this.audio.destroy();
    this.store.flush();
    this.db.close();
    this.ses = null; this.demo = null;
    this.el.remove();
  }
}

export { QUALITIES, AI_LEVELS };
