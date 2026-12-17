// The save game: profile, settings, progress, statistics, achievements. Stored as JSON in
// localStorage under one key, with a version number, a backup copy of the last good state and
// a check of every value when it is read. Older versions are migrated step by step.
//
//   wabbelball.save      current save game
//   wabbelball.save.bak  the last save game that loaded without problems
//   wabbelball.save.bad  a damaged save game is kept here once, so nothing is lost silently
import { DEFAULT_BINDINGS, cleanBindings } from '../input/input.js';
import { COLORS, SKINS, BALLS, MAPS } from '../data/content.js';
import { MODES, normalizeRules, RULE_DEFAULTS } from '../core/rules.js';
import { AI_OPPONENTS, AI_LEVELS, AI_STYLES } from '../core/ai.js';
import { TRAINING_DRILLS } from '../data/drills.js';
import { ACHIEVEMENTS } from '../data/achievements.js';

export const SAVE_KEY = 'wabbelball.save';
export const SAVE_VERSION = 2;
const HISTORY = 40;

const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export function defaults() {
  return {
    v: SAVE_VERSION,
    created: Date.now(),
    player: { name: 'Spieler 1', color: 'blue', skin: 'classic', ball: 'classic', map: 'classic' },
    p2: { name: 'Spieler 2', color: 'red', skin: 'classic' },
    settings: {
      quality: 'auto', particles: 2, anim: true, parallax: true, fps: false,
      master: 0.8, sfx: 0.9, menu: 0.6, ambience: 0.5, mute: false,
      names: true, marker: true, calm: reduceMotion(), contrast: false, uiScale: 0, colorHelp: false,
      bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)), deadzone: 0.3, vibration: true,
      touchSize: 1, touchOpacity: 0.55, touchSwap: false, touchShow: 'auto',
      quickMap: 'random', aiAdaptive: false, autoReplay: true,
    },
    progress: { xp: 0, lastDay: '' },
    stats: {
      matches: 0, wins: 0, losses: 0, points: 0, against: 0, hits: 0, smashes: 0, blocks: 0, aces: 0, jumps: 0, seconds: 0,
      longestRally: 0, maxBallKmh: 0, streak: 0, bestStreak: 0, perfect: 0, drillsDone: 0, local: 0,
      online: { m: 0, w: 0, l: 0 },
      vsAi: Object.fromEntries(AI_LEVELS.map((l) => [l.id, { w: 0, l: 0 }])),
      modes: Object.fromEntries(MODES.map((m) => [m.id, { m: 0, w: 0, l: 0 }])),
      maps: {},
    },
    training: Object.fromEntries(TRAINING_DRILLS.map((d) => [d.id, { best: 0, done: false, runs: 0 }])),
    achievements: {},
    history: [],
    tutorialDone: false,
    flags: { favReplay: false, seenUnlocks: [] },
    last: {
      single: { opp: AI_OPPONENTS[0].id, level: 'beginner', style: '', mode: 'standard', map: 'classic', side: 0 },
      local: { mode: 'standard', map: 'classic', d1: 'kb1', d2: 'kb2' },
      custom: { ...RULE_DEFAULTS },
      online: { mode: 'standard' },
    },
  };
}

// ---------- checking ----------
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const str = (v, n, d) => (typeof v === 'string' ? v.slice(0, n) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const ids = (list) => list.map((x) => x.id);
const BIG = 1e9;

export function cleanName(v, d) {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || d;
}

// Every value checked against its type and range; unknown fields are dropped.
export function validate(raw) {
  const d = defaults(), r = raw && typeof raw === 'object' ? raw : {};
  const o = d;
  o.created = int(r.created, 0, 9e15, d.created);
  const P = r.player || {};
  o.player = {
    name: cleanName(P.name, d.player.name), color: pick(P.color, ids(COLORS), d.player.color), skin: pick(P.skin, ids(SKINS), d.player.skin),
    ball: pick(P.ball, ids(BALLS), d.player.ball), map: pick(P.map, ids(MAPS), d.player.map),
  };
  const Q = r.p2 || {};
  o.p2 = { name: cleanName(Q.name, d.p2.name), color: pick(Q.color, ids(COLORS), d.p2.color), skin: pick(Q.skin, ids(SKINS), d.p2.skin) };
  const S = r.settings || {}, ds = d.settings;
  o.settings = {
    quality: pick(S.quality, ['auto', 'low', 'medium', 'high', 'ultra'], ds.quality), particles: int(S.particles, 0, 3, ds.particles), anim: bool(S.anim, ds.anim),
    parallax: bool(S.parallax, ds.parallax), fps: bool(S.fps, ds.fps),
    master: num(S.master, 0, 1, ds.master), sfx: num(S.sfx, 0, 1, ds.sfx), menu: num(S.menu, 0, 1, ds.menu), ambience: num(S.ambience, 0, 1, ds.ambience), mute: bool(S.mute, ds.mute),
    names: bool(S.names, ds.names), marker: bool(S.marker, ds.marker), calm: bool(S.calm, ds.calm), contrast: bool(S.contrast, ds.contrast), uiScale: int(S.uiScale, 0, 2, ds.uiScale), colorHelp: bool(S.colorHelp, ds.colorHelp),
    bindings: cleanBindings(S.bindings), deadzone: num(S.deadzone, 0.05, 0.8, ds.deadzone), vibration: bool(S.vibration, ds.vibration),
    touchSize: num(S.touchSize, 0.7, 1.5, ds.touchSize), touchOpacity: num(S.touchOpacity, 0.15, 1, ds.touchOpacity), touchSwap: bool(S.touchSwap, ds.touchSwap), touchShow: pick(S.touchShow, ['auto', 'on', 'off'], ds.touchShow),
    quickMap: pick(S.quickMap, ['random', ...ids(MAPS)], ds.quickMap), aiAdaptive: bool(S.aiAdaptive, ds.aiAdaptive), autoReplay: bool(S.autoReplay, ds.autoReplay),
  };
  o.progress = { xp: int(r.progress?.xp, 0, BIG, 0), lastDay: str(r.progress?.lastDay, 10, '') };
  const st = r.stats || {}, dst = d.stats;
  for (const k of Object.keys(dst)) if (typeof dst[k] === 'number') o.stats[k] = int(st[k], 0, BIG, 0);
  o.stats.online = { m: int(st.online?.m, 0, BIG, 0), w: int(st.online?.w, 0, BIG, 0), l: int(st.online?.l, 0, BIG, 0) };
  for (const l of AI_LEVELS) o.stats.vsAi[l.id] = { w: int(st.vsAi?.[l.id]?.w, 0, BIG, 0), l: int(st.vsAi?.[l.id]?.l, 0, BIG, 0) };
  for (const m of MODES) o.stats.modes[m.id] = { m: int(st.modes?.[m.id]?.m, 0, BIG, 0), w: int(st.modes?.[m.id]?.w, 0, BIG, 0), l: int(st.modes?.[m.id]?.l, 0, BIG, 0) };
  for (const m of MAPS) if (st.maps?.[m.id]) o.stats.maps[m.id] = int(st.maps[m.id], 0, BIG, 1);
  for (const dr of TRAINING_DRILLS) {
    const t = r.training?.[dr.id] || {};
    o.training[dr.id] = { best: int(t.best, 0, 99999, 0), done: bool(t.done, false), runs: int(t.runs, 0, BIG, 0) };
  }
  o.stats.drillsDone = Math.max(o.stats.drillsDone, TRAINING_DRILLS.filter((x) => o.training[x.id].done).length);
  const known = new Set(ACHIEVEMENTS.map((a) => a.id));
  for (const [k, v] of Object.entries(r.achievements || {})) if (known.has(k)) o.achievements[k] = int(v, 0, 9e15, Date.now());
  o.history = Array.isArray(r.history) ? r.history.slice(0, HISTORY).filter((h) => h && typeof h === 'object').map((h) => ({
    date: int(h.date, 0, 9e15, 0), kind: pick(h.kind, ['ai', 'local', 'online'], 'ai'), mode: pick(h.mode, ids(MODES), 'standard'), opp: str(h.opp, 24, ''), level: str(h.level, 12, ''),
    score: [int(h.score?.[0], 0, 999, 0), int(h.score?.[1], 0, 999, 0)], sets: [int(h.sets?.[0], 0, 9, 0), int(h.sets?.[1], 0, 9, 0)], won: bool(h.won, false), side: int(h.side, 0, 1, 0), map: pick(h.map, ids(MAPS), 'classic'),
    // online match ended because a player left: 'opp' (the other one, we won) or 'self'
    ...(h.forfeit === 'opp' || h.forfeit === 'self' ? { forfeit: h.forfeit } : {}),
  })) : [];
  o.tutorialDone = bool(r.tutorialDone, false);
  o.flags = { favReplay: bool(r.flags?.favReplay, false), seenUnlocks: Array.isArray(r.flags?.seenUnlocks) ? r.flags.seenUnlocks.filter((x) => typeof x === 'string').slice(0, 200) : [] };
  const L = r.last || {}, dl = d.last;
  o.last = {
    single: {
      opp: pick(L.single?.opp, AI_OPPONENTS.map((x) => x.id), dl.single.opp), level: pick(L.single?.level, ids(AI_LEVELS), dl.single.level),
      style: pick(L.single?.style, ['', ...Object.keys(AI_STYLES)], ''), mode: pick(L.single?.mode, ids(MODES), dl.single.mode), map: pick(L.single?.map, ['random', ...ids(MAPS)], dl.single.map), side: int(L.single?.side, 0, 1, 0),
    },
    local: { mode: pick(L.local?.mode, ids(MODES), dl.local.mode), map: pick(L.local?.map, ['random', ...ids(MAPS)], dl.local.map), d1: str(L.local?.d1, 10, 'kb1'), d2: str(L.local?.d2, 10, 'kb2') },
    custom: normalizeRules(L.custom || {}),
    online: { mode: pick(L.online?.mode, ['quick', 'standard', 'rally', 'bo3'], 'standard') },
  };
  return o;
}

// ---------- migration ----------
// Version 1 (development builds) kept name, colour and experience at the top level and the
// volume as one number.
const MIGRATIONS = {
  1: (r) => ({
    ...r,
    v: 2,
    player: { name: r.name, color: r.color, skin: r.skin, ball: r.ball, map: r.map },
    progress: { xp: r.xp || 0 },
    settings: { ...(r.settings || {}), master: r.settings?.volume ?? 0.8 },
  }),
};

export function migrate(raw) {
  let r = raw;
  if (!r || typeof r !== 'object') return null;
  let v = Number.isInteger(r.v) ? r.v : 1;
  if (v > SAVE_VERSION) return { newer: true, data: r };
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) return null;
    r = step(r);
    v = r.v;
  }
  return { data: r };
}

// ---------- storage ----------
export class Store {
  constructor(storage = globalThis.localStorage) {
    this.ls = storage;
    this.ok = true;
    this.notice = '';
    this.listeners = new Set();
    this.timer = 0;
    this.d = this.load();
  }

  read(key) {
    try { const s = this.ls.getItem(key); return s == null ? undefined : JSON.parse(s); } catch (e) { return e instanceof SyntaxError ? null : undefined; }
  }

  load() {
    let raw;
    try { raw = this.ls.getItem(SAVE_KEY); } catch { this.ok = false; this.notice = 'storageOff'; return defaults(); }
    if (raw == null) return defaults();
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    const m = parsed && migrate(parsed);
    if (m && !m.newer) {
      const d = validate(m.data);
      try { this.ls.setItem(SAVE_KEY + '.bak', JSON.stringify(d)); } catch { /* full */ }
      return d;
    }
    if (m?.newer) { this.readOnly = true; this.notice = 'newer'; return validate(m.data); }
    // damaged: keep it aside once and try the backup
    try { if (this.ls.getItem(SAVE_KEY + '.bad') == null) this.ls.setItem(SAVE_KEY + '.bad', raw.slice(0, 200000)); } catch { /* full */ }
    const bak = this.read(SAVE_KEY + '.bak');
    const mb = bak && migrate(bak);
    if (mb && !mb.newer) { this.notice = 'recovered'; return validate(mb.data); }
    this.notice = 'resetBroken';
    return defaults();
  }

  get data() { return this.d; }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  // write soon (several changes in a row are written once)
  save(now = false) {
    clearTimeout(this.timer);
    if (now) return this.flush();
    this.timer = setTimeout(() => this.flush(), 250);
    return true;
  }

  flush() {
    clearTimeout(this.timer);
    if (this.readOnly) return false;
    this.d.v = SAVE_VERSION;
    try { this.ls.setItem(SAVE_KEY, JSON.stringify(this.d)); this.failed = false; } catch { this.failed = true; for (const f of this.listeners) f('saveError'); return false; }
    for (const f of this.listeners) f('saved');
    return true;
  }

  // a full new start (only after the player confirmed it)
  reset() {
    this.d = defaults();
    try { this.ls.removeItem(SAVE_KEY + '.bak'); this.ls.removeItem(SAVE_KEY + '.bad'); } catch { /* blocked */ }
    return this.flush();
  }

  exportText() { return 'WBSAVE.' + btoa(unescape(encodeURIComponent(JSON.stringify(this.d)))); }

  importText(text) {
    const t = String(text || '').trim();
    let raw;
    try { raw = JSON.parse(t.startsWith('WBSAVE.') ? decodeURIComponent(escape(atob(t.slice(7)))) : t); } catch { return false; }
    const m = migrate(raw);
    if (!m || m.newer) return false;
    this.d = validate(m.data);
    return this.flush();
  }

  size() { try { return Math.round(((this.ls.getItem(SAVE_KEY) || '').length + (this.ls.getItem(SAVE_KEY + '.bak') || '').length) / 1024); } catch { return 0; } }

  addHistory(h) { this.d.history.unshift(h); this.d.history.length = Math.min(this.d.history.length, HISTORY); }
}

// A storage stand-in when localStorage is blocked (tests, private modes that throw).
export class MemoryStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
