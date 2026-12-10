// Flaggenquiz: the learning progress and what else the game remembers in this browser. One
// localStorage key of its own (flaggenquiz.v1) and a backup of the previous state; other games'
// saves stay untouched. Every answer is stored at once, so a reload never loses progress.
import { COUNTRIES } from './data.js';

export const KEY = 'flaggenquiz.v1';
const BAK = KEY + '.bak';
const CODES = new Set(COUNTRIES.map((c) => c.c));

export const REG_IDS = ['world', 'eu', 'as', 'af', 'na', 'sa', 'oc'];
export const COUNTS = [10, 25, 50, 100, 'all', 'endless'];
export const DIFFS = ['easy', 'medium', 'hard'];

// A flag counts as mastered once it was recognised in three different rounds in a row; a wrong
// answer starts the count again.
export const MASTER_ROUNDS = 3;
export const LEVELS = [
  { id: 0, name: 'Noch nicht gelernt' },
  { id: 1, name: 'In Bearbeitung' },
  { id: 2, name: 'Fast gelernt' },
  { id: 3, name: 'Beherrscht' },
];

export function defaults() {
  return {
    v: 1,
    // per flag: c right answers, w wrong answers, s rounds in a row with a right answer,
    // r id of the last round that counted, e 1 while it is on the list of mistakes,
    // f 1 once seen as a flash card, t time of the last answer (ms)
    flags: {},
    round: 0, // rounds started so far; the id of the newest round
    stats: { rounds: 0, answers: 0, right: 0, time: 0, best: 0, cards: 0 },
    records: {}, // `${reg}|${count}|${diff}` -> { right, total, ms, streak, at }
    history: [], // the latest rounds, newest first
    settings: { sound: true, reg: 'world', count: 10, diff: 'medium', learnReg: 'world', view: 'grid' },
  };
}

const num = (v, lo = 0, hi = 1e12) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : lo);
const int = (v, lo = 0, hi = 1e9) => Math.round(num(v, lo, hi));
const day = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? v : null);
const cnt = (v) => (COUNTS.includes(v) ? v : null);

// repairs whatever came out of storage into a valid state
export function sanitize(raw) {
  const d = defaults();
  if (!raw || typeof raw !== 'object') return d;
  if (raw.flags && typeof raw.flags === 'object') {
    for (const [k, f] of Object.entries(raw.flags)) {
      if (!CODES.has(k) || !f || typeof f !== 'object') continue;
      const o = { c: int(f.c), w: int(f.w), s: int(f.s, 0, 999), r: int(f.r), e: f.e ? 1 : 0, f: f.f ? 1 : 0, t: int(f.t, 0, 1e14) };
      if (o.c || o.w || o.f) d.flags[k] = o;
    }
  }
  d.round = int(raw.round);
  const s = raw.stats || {};
  for (const k of Object.keys(d.stats)) d.stats[k] = int(s[k], 0, 1e13);
  if (raw.records && typeof raw.records === 'object') {
    for (const [k, r] of Object.entries(raw.records)) {
      const [reg, c, diff] = k.split('|');
      const count = c === 'all' || c === 'endless' ? c : +c;
      if (!REG_IDS.includes(reg) || !cnt(count) || !DIFFS.includes(diff) || !r || typeof r !== 'object') continue;
      const total = int(r.total, 1, 1e6);
      d.records[k] = { right: Math.min(int(r.right), total), total, ms: int(r.ms, 0, 1e10), streak: int(r.streak), at: day(r.at) };
    }
  }
  if (Array.isArray(raw.history)) {
    d.history = raw.history.slice(0, 30).filter((h) => h && typeof h === 'object').map((h) => ({
      at: day(h.at), mode: h.mode === 'review' ? 'review' : 'quiz', reg: REG_IDS.includes(h.reg) ? h.reg : 'world',
      count: cnt(h.count === 'all' || h.count === 'endless' ? h.count : +h.count) ?? 'all', diff: DIFFS.includes(h.diff) ? h.diff : 'medium',
      right: int(h.right), total: int(h.total), ms: int(h.ms, 0, 1e10), streak: int(h.streak), done: !!h.done,
    }));
  }
  const st = raw.settings || {};
  d.settings.sound = st.sound !== false;
  if (REG_IDS.includes(st.reg)) d.settings.reg = st.reg;
  if (cnt(st.count)) d.settings.count = st.count;
  if (DIFFS.includes(st.diff)) d.settings.diff = st.diff;
  if (REG_IDS.includes(st.learnReg)) d.settings.learnReg = st.learnReg;
  if (st.view === 'cards') d.settings.view = 'cards';
  return d;
}

export function load() {
  let txt = null;
  try { txt = localStorage.getItem(KEY); } catch { return { data: defaults(), note: 'Der Browser erlaubt keinen Speicher. Der Fortschritt bleibt nur bis zum Schliessen der Seite.' }; }
  if (!txt) return { data: defaults(), note: null };
  try { return { data: sanitize(JSON.parse(txt)), note: null }; } catch {
    try { const b = localStorage.getItem(BAK); if (b) return { data: sanitize(JSON.parse(b)), note: 'Der Speicherstand war beschädigt. Die letzte Sicherung wurde geladen.' }; } catch { /* broken too */ }
    return { data: defaults(), note: 'Der Speicherstand war beschädigt und wurde zurückgesetzt.' };
  }
}

export function save(data) {
  try {
    const json = JSON.stringify(data);
    const prev = localStorage.getItem(KEY);
    if (prev && prev !== json) { try { localStorage.setItem(BAK, prev); } catch { /* no room for the backup */ } }
    localStorage.setItem(KEY, json);
    return true;
  } catch { return false; }
}

export function reset() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* blocked */ }
  return defaults();
}

// ---------- learning progress ----------
// 0 not learned yet, 1 in progress, 2 almost learned, 3 mastered
export function level(f) {
  if (!f || !(f.c || f.w || f.f)) return 0;
  if (f.s >= MASTER_ROUNDS) return 3;
  if (f.s >= MASTER_ROUNDS - 1) return 2;
  return 1;
}
export const levelOf = (data, code) => level(data.flags[code]);

// how many of the given flags are on each level
export function levelCounts(data, codes = COUNTRIES.map((c) => c.c)) {
  const n = [0, 0, 0, 0];
  for (const c of codes) n[levelOf(data, c)]++;
  return n;
}
export const masteredCount = (data) => COUNTRIES.reduce((s, c) => s + (levelOf(data, c.c) === 3 ? 1 : 0), 0);

// the open mistakes: flags whose last answer was wrong, the most recent first
export function mistakes(data) {
  return Object.entries(data.flags).filter(([, f]) => f.e).sort((a, b) => b[1].t - a[1].t).map(([k]) => k);
}

export function startRound(data) {
  data.round += 1;
  return data.round;
}

// One answer. A right answer moves the flag one step on, but only once per round; a wrong one
// sends it back to the start and onto the list of mistakes. Returns the level before and after.
export function answer(data, code, right, roundId, now = Date.now()) {
  const f = (data.flags[code] ||= { c: 0, w: 0, s: 0, r: 0, e: 0, f: 0, t: 0 });
  const before = level(f);
  if (right) {
    f.c++;
    if (f.r !== roundId) { f.s++; f.r = roundId; }
    f.e = 0;
  } else {
    f.w++;
    f.s = 0;
    f.r = roundId;
    f.e = 1;
  }
  f.t = now;
  data.stats.answers++;
  if (right) data.stats.right++;
  return { before, after: level(f) };
}

// a flash card that was looked at: the flag counts as being learned from now on
export function sawCard(data, code) {
  const f = (data.flags[code] ||= { c: 0, w: 0, s: 0, r: 0, e: 0, f: 0, t: 0 });
  f.f = 1;
  data.stats.cards++;
}

export const recordKey = (reg, count, diff) => `${reg}|${count}|${diff}`;

// is run a better result than the stored record? Endless rounds count the longest streak,
// all others the share of right answers and then the time
export function better(run, rec) {
  if (!rec) return true;
  if (run.count === 'endless') return run.streak > rec.streak || (run.streak === rec.streak && run.right > rec.right);
  const a = run.right / run.total, b = rec.right / rec.total;
  return a > b + 1e-9 || (Math.abs(a - b) <= 1e-9 && run.ms < rec.ms);
}

// A finished (or ended) round: statistics, history and the record of its settings. Only
// complete quiz rounds (and endless rounds) can set a record. Returns { record, prev }.
export function finishRound(data, run) {
  const st = data.stats;
  st.rounds++;
  st.time += Math.max(0, Math.round(run.ms));
  st.best = Math.max(st.best, run.streak);
  data.history.unshift({ at: new Date().toISOString(), mode: run.mode, reg: run.reg, count: run.count, diff: run.diff, right: run.right, total: run.total, ms: Math.round(run.ms), streak: run.streak, done: !!run.done });
  data.history = data.history.slice(0, 30);
  if (run.mode !== 'quiz' || !run.total || !(run.done || run.count === 'endless')) return { record: false, prev: null };
  const k = recordKey(run.reg, run.count, run.diff), prev = data.records[k] || null;
  if (better(run, prev)) {
    data.records[k] = { right: run.right, total: run.total, ms: Math.round(run.ms), streak: run.streak, at: new Date().toISOString() };
    return { record: true, prev };
  }
  return { record: false, prev };
}
