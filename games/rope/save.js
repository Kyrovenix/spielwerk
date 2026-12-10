// Rope Physics: progress, achievements and settings in this browser. Only the keys of this game
// are read and written (ropephysics.v1 and its backup); other games' saves stay untouched.
import { WORLDS, LEVELS } from './levels/index.js';

export const KEY = 'ropephysics.v1';
const BAK = KEY + '.bak';

export const SKINS = [
  { id: 'kugli', name: 'Kugli', need: 0, desc: 'Orange, mit Streifen' },
  { id: 'minz', name: 'Minze', need: 15, desc: 'Kühles Türkis' },
  { id: 'gold', name: 'Gold', need: 36, desc: 'Poliertes Metall' },
  { id: 'glas', name: 'Glas', need: 70, desc: 'Durchsichtig, mit Glanz' },
  { id: 'lava', name: 'Lava', need: 110, desc: 'Glühende Risse' },
  { id: 'galaxie', name: 'Galaxie', need: 150, desc: 'Ein Stück Nachthimmel' },
];

export const ACH = [
  { id: 'first', name: 'Erste Schritte', desc: 'Das erste Level geschafft.' },
  { id: 'cut25', name: 'Schnippschnapp', desc: '25 Seile durchtrennt.' },
  { id: 'cut100', name: 'Seilmeister', desc: '100 Seile durchtrennt.' },
  { id: 'double', name: 'Doppelschnitt', desc: 'Zwei Seile mit einer Bewegung durchtrennt.' },
  { id: 'triple', name: 'Dreifachschnitt', desc: 'Drei Seile mit einer Bewegung durchtrennt.' },
  { id: 'perfect10', name: 'Perfekt', desc: 'Zehn Levels mit drei Sternen abgeschlossen.' },
  { id: 'world', name: 'Physikexperte', desc: 'Alle Levels einer Welt abgeschlossen.' },
  { id: 'worldstars', name: 'Perfektionist', desc: 'Alle Sterne einer Welt gesammelt.' },
  { id: 'nohint', name: 'Ohne Hilfe', desc: 'Zwölf Levels ohne Hinweis geschafft.' },
  { id: 'balloon10', name: 'Ballonfahrer', desc: 'Zehn Ballone platzen lassen.' },
  { id: 'plan', name: 'Vorausgedacht', desc: 'Ein Level mit drei oder mehr Schritten ohne Hinweis und mit drei Sternen gelöst.' },
  { id: 'stars100', name: 'Sternensammler', desc: '100 Sterne gesammelt.' },
  { id: 'allworlds', name: 'Weltreisender', desc: 'Alle fünf Welten freigeschaltet.' },
  { id: 'all', name: 'Meister der Physik', desc: 'Alle Levels abgeschlossen.' },
  { id: 'allstars', name: 'Sternenhimmel', desc: 'Jeden Stern im Spiel gesammelt.' },
];

export function defaults() {
  return {
    v: 1,
    levels: {}, // id -> { done, stars, ms, hints }
    stats: { cuts: 0, pops: 0, wins: 0, fails: 0, taps: 0, time: 0, multi: 0, restarts: 0, hints: 0, nohint: 0 },
    ach: {}, // id -> date
    settings: { sfx: 0.8, music: 0.4, quality: 'auto', hints: true, skin: 'kugli', trail: true, vibrate: true },
    last: null,
  };
}

const num = (v, d = 0, lo = 0, hi = 1e12) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);

// cleans a loaded object into a valid save
export function sanitize(raw) {
  const d = defaults();
  if (!raw || typeof raw !== 'object') return d;
  if (raw.levels && typeof raw.levels === 'object') {
    for (const l of LEVELS) {
      const r = raw.levels[l.id];
      if (!r || typeof r !== 'object' || !r.done) continue;
      d.levels[l.id] = { done: true, stars: num(r.stars, 0, 0, 3) | 0, ms: r.ms == null ? null : num(r.ms, null, 0, 3.6e6), hints: num(r.hints, 0, 0, 99) | 0 };
    }
  }
  if (raw.stats && typeof raw.stats === 'object') for (const k of Object.keys(d.stats)) d.stats[k] = num(raw.stats[k], 0);
  if (raw.ach && typeof raw.ach === 'object') for (const a of ACH) if (raw.ach[a.id]) d.ach[a.id] = String(raw.ach[a.id]).slice(0, 30);
  const s = raw.settings || {};
  d.settings.sfx = num(s.sfx, d.settings.sfx, 0, 1);
  d.settings.music = num(s.music, d.settings.music, 0, 1);
  d.settings.quality = ['auto', 'low', 'medium', 'high'].includes(s.quality) ? s.quality : 'auto';
  d.settings.hints = s.hints !== false;
  d.settings.trail = s.trail !== false;
  d.settings.vibrate = s.vibrate !== false;
  d.settings.skin = SKINS.some((k) => k.id === s.skin) ? s.skin : 'kugli';
  d.last = LEVELS.some((l) => l.id === raw.last) ? raw.last : null;
  return d;
}

export function load() {
  let note = null;
  try {
    const txt = localStorage.getItem(KEY);
    if (txt) return { data: sanitize(JSON.parse(txt)), note };
  } catch {
    note = 'Der Spielstand war beschädigt. Die letzte Sicherung wurde geladen.';
    try { const b = localStorage.getItem(BAK); if (b) return { data: sanitize(JSON.parse(b)), note }; } catch { /* no backup either */ }
    note = 'Der Spielstand war beschädigt und wurde zurückgesetzt.';
  }
  return { data: defaults(), note };
}

export function save(d) {
  try {
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BAK, prev);
    localStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch { return false; }
}

export function reset() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* blocked */ }
  return defaults();
}

// ---------- progress ----------
export const totalStars = (d) => Object.values(d.levels).reduce((s, l) => s + (l.stars || 0), 0);
export const worldStars = (d, wi) => WORLDS[wi].levels.reduce((s, l) => s + (d.levels[l.id]?.stars || 0), 0);
export const worldDone = (d, wi) => WORLDS[wi].levels.filter((l) => d.levels[l.id]?.done).length;
export const worldOpen = (d, wi) => wi === 0 || (totalStars(d) >= WORLDS[wi].need && worldDone(d, wi - 1) >= Math.min(8, WORLDS[wi - 1].levels.length));
// a level is open when the one before it (or the one before that) is done: one may be skipped
export function levelOpen(d, wi, li) {
  if (!worldOpen(d, wi)) return false;
  if (li === 0) return true;
  const L = WORLDS[wi].levels;
  return !!(d.levels[L[li - 1]?.id]?.done || (li >= 2 && d.levels[L[li - 2]?.id]?.done));
}
export const skinOpen = (d, id) => totalStars(d) >= (SKINS.find((s) => s.id === id)?.need ?? 1e9);

function unlock(d, id, out) {
  if (d.ach[id]) return;
  d.ach[id] = new Date().toISOString().slice(0, 10);
  out.push(ACH.find((a) => a.id === id));
}

// checks every achievement against the save; returns the new ones
export function checkAch(d) {
  const out = [];
  const st = d.stats, done = Object.values(d.levels).filter((l) => l.done);
  if (done.length >= 1) unlock(d, 'first', out);
  if (st.cuts >= 25) unlock(d, 'cut25', out);
  if (st.cuts >= 100) unlock(d, 'cut100', out);
  if (st.multi >= 2) unlock(d, 'double', out);
  if (st.multi >= 3) unlock(d, 'triple', out);
  if (done.filter((l) => l.stars >= 3).length >= 10) unlock(d, 'perfect10', out);
  if (WORLDS.some((w, wi) => w.levels.length && worldDone(d, wi) === w.levels.length)) unlock(d, 'world', out);
  if (WORLDS.some((w, wi) => w.levels.length && worldStars(d, wi) === w.levels.length * 3)) unlock(d, 'worldstars', out);
  if (st.nohint >= 12) unlock(d, 'nohint', out);
  if (st.pops >= 10) unlock(d, 'balloon10', out);
  if (Object.entries(d.levels).some(([id, l]) => l.done && l.stars >= 3 && l.hints === 0 && (LEVELS.find((x) => x.id === id)?.sol?.length ?? 0) >= 3)) unlock(d, 'plan', out);
  if (totalStars(d) >= 100) unlock(d, 'stars100', out);
  if (WORLDS.every((_, wi) => worldOpen(d, wi))) unlock(d, 'allworlds', out);
  if (LEVELS.length && done.length >= LEVELS.length) unlock(d, 'all', out);
  if (LEVELS.length && totalStars(d) >= LEVELS.length * 3) unlock(d, 'allstars', out);
  return out;
}

// stores a solved level; returns what is new
export function recordWin(d, id, stars, ms, hints) {
  const prev = d.levels[id];
  const before = totalStars(d);
  const openBefore = WORLDS.map((_, wi) => worldOpen(d, wi));
  const r = { firstTime: !prev?.done, moreStars: !prev || stars > (prev.stars || 0), faster: !prev || prev.ms == null || ms < prev.ms };
  d.levels[id] = { done: true, stars: Math.max(stars, prev?.stars || 0), ms: prev?.ms == null ? ms : Math.min(prev.ms, ms), hints: prev ? Math.min(prev.hints, hints) : hints };
  d.stats.wins++;
  if (!hints && r.firstTime) d.stats.nohint++;
  d.last = id;
  r.starsGained = totalStars(d) - before;
  r.worlds = WORLDS.map((w, wi) => (!openBefore[wi] && worldOpen(d, wi) ? w : null)).filter(Boolean);
  r.skins = SKINS.filter((s) => s.need > before && s.need <= totalStars(d));
  r.ach = checkAch(d);
  return r;
}
