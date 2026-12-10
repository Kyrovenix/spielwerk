// Progress and settings of Bridge Engineer in the browser (localStorage under its own keys, so
// no other game of the site is touched), with a backup of the previous save. Per level: best
// stars, lowest cost of a successful bridge, that bridge, the work in progress and the number
// of attempts. Sandbox bridges go into named slots.
import { LEVELS } from './levels.js';
import { MAT_ORDER } from './materials.js';

export const KEY = 'bridgeengineer.v1';
export const SETTINGS_DEF = { quality: null, vol: 0.7, grid: true, gridSize: 1, loupe: true, stressDefault: false, unlockAll: false, speed: 1, help: true, buildMode: 'single', sym: false, infoClosed: true };

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

export function defaults() {
  return { game: 'bridgeengineer', v: 1, levels: {}, sandbox: { slots: [], last: null }, settings: { ...SETTINGS_DEF }, stats: { runs: 0, breaks: 0, crossings: 0 } };
}

const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
function clean(d) {
  const out = defaults();
  if (!d || typeof d !== 'object' || d.game !== 'bridgeengineer') return out;
  for (const L of LEVELS) {
    const r = d.levels?.[L.id];
    if (!r || typeof r !== 'object') continue;
    out.levels[L.id] = {
      stars: Math.max(0, Math.min(3, num(r.stars) | 0)), bestCost: r.bestCost == null ? null : num(r.bestCost, null), attempts: Math.max(0, num(r.attempts) | 0),
      done: !!r.done, solved: r.solved && typeof r.solved === 'object' ? r.solved : null, wip: r.wip && typeof r.wip === 'object' ? r.wip : null, bestUtil: r.bestUtil == null ? null : num(r.bestUtil, null),
    };
  }
  if (Array.isArray(d.sandbox?.slots)) out.sandbox.slots = d.sandbox.slots.filter((s) => s && typeof s === 'object' && s.design).slice(0, 24).map((s) => ({ id: String(s.id || Date.now()), name: String(s.name || 'Brücke').slice(0, 32), env: String(s.env || ''), vehicles: Array.isArray(s.vehicles) ? s.vehicles.filter((x) => typeof x === 'string').slice(0, 8) : ['car'], design: s.design, savedAt: s.savedAt || null }));
  if (d.sandbox?.last && typeof d.sandbox.last === 'object') out.sandbox.last = d.sandbox.last;
  const s = d.settings || {};
  out.settings = {
    quality: ['low', 'medium', 'high'].includes(s.quality) ? s.quality : null,
    vol: Math.max(0, Math.min(1, num(s.vol, 0.7))), grid: s.grid !== false, gridSize: [0.25, 0.5, 1, 2].includes(+s.gridSize) ? +s.gridSize : 1,
    loupe: s.loupe !== false, stressDefault: !!s.stressDefault, unlockAll: !!s.unlockAll, speed: [0.5, 1, 2].includes(+s.speed) ? +s.speed : 1, help: s.help !== false,
    buildMode: ['single', 'chain', 'truss', 'trussDown'].includes(s.buildMode) ? s.buildMode : 'single', sym: !!s.sym, infoClosed: s.infoClosed !== false,
  };
  out.stats = { runs: num(d.stats?.runs) | 0, breaks: num(d.stats?.breaks) | 0, crossings: num(d.stats?.crossings) | 0 };
  return out;
}

export function load() {
  const raw = get(KEY);
  if (!raw) return { data: defaults() };
  try { return { data: clean(JSON.parse(raw)) }; } catch {
    if (!get(KEY + '.broken')) set(KEY + '.broken', raw);
    const bak = get(KEY + '.bak');
    if (bak) { try { return { data: clean(JSON.parse(bak)), note: 'Der Spielstand war beschädigt. Die Sicherung davor wurde geladen.' }; } catch { /* broken too */ } }
    return { data: defaults(), note: 'Der Spielstand war beschädigt und wurde zurückgesetzt. Eine Kopie wurde aufbewahrt.' };
  }
}

export function save(d) {
  let json;
  try { json = JSON.stringify(d); } catch { return false; }
  const prev = get(KEY);
  if (prev && prev !== json) set(KEY + '.bak', prev);
  if (set(KEY, json)) return true;
  // full: drop the backup and try again
  try { localStorage.removeItem(KEY + '.bak'); } catch { /* blocked */ }
  return set(KEY, json);
}

export const levelRec = (d, id) => d.levels[id] || (d.levels[id] = { stars: 0, bestCost: null, attempts: 0, done: false, solved: null, wip: null, bestUtil: null });

// stars of a run: 1 crossed, 2 within budget, 3 at or below the 3-star cost without any damage
export function starsFor(level, res, cost) {
  if (!res.success) return 0;
  let s = 1;
  if (level.sandbox) return 1;
  if (cost <= level.budget) s = 2;
  if (cost <= level.star3 && res.breaks === 0 && res.maxUtil < 1) s = 3;
  return s;
}

// stores a finished test; returns what changed
export function recordRun(d, level, res, cost, design) {
  d.stats.runs++;
  d.stats.breaks += res.breaks || 0;
  d.stats.crossings += res.arrived || 0;
  const r = levelRec(d, level.id);
  r.attempts++;
  const stars = starsFor(level, res, cost);
  const out = { stars, newStars: false, newBest: false, first: false };
  if (!res.success) return out;
  if (!r.done) out.first = true;
  r.done = true;
  if (stars > r.stars) { out.newStars = true; r.stars = stars; }
  if (r.bestCost == null || cost < r.bestCost) { out.newBest = r.bestCost != null; r.bestCost = cost; r.solved = design; r.bestUtil = res.maxUtil; }
  return out;
}

export function totals(d) {
  let stars = 0, done = 0;
  for (const L of LEVELS) { const r = d.levels[L.id]; if (r) { stars += r.stars; if (r.done) done++; } }
  return { stars, done, max: LEVELS.length * 3, levels: LEVELS.length };
}

export function unlocked(d, idx) {
  if (d.settings.unlockAll || idx <= 0) return true;
  return !!d.levels[LEVELS[idx - 1].id]?.done;
}
export function chapterUnlocked(d, ch) { const i = LEVELS.findIndex((l) => l.ch === ch); return unlocked(d, i); }

// materials the player can use somewhere: those of every reachable level
export function unlockedMaterials(d) {
  const s = new Set();
  LEVELS.forEach((L, i) => { if (unlocked(d, i)) for (const m of L.materials) s.add(m); });
  return MAT_ORDER.filter((m) => s.has(m));
}
