// What Pinball Arcade remembers in this browser: settings, high scores and statistics per
// table, achievements and unlocked cosmetics. One localStorage key of its own
// ("pinball.v1"), a backup of the previous state, safe defaults for anything missing or
// broken, and nothing outside this key is ever touched.
export const KEY = 'pinball.v1';
export const TABLE_IDS = ['neon', 'space', 'jungle', 'turbo'];

export const DEFAULT_SETTINGS = { sfx: 0.8, music: 0.5, muted: false, quality: 'auto', skin: 'chrome', trail: false, night: false, nudge: true, vibrate: true, launcher: 'hold', showFps: false, mode: 'classic' };

const tableDefaults = () => ({ best: 0, last: 0, games: 0, time: 0, multiballs: 0, jackpots: 0, missions: 0, ramps: 0, maxCombo: 0, best1: 0, top: [] });

export function defaults() {
  return {
    v: 1, settings: { ...DEFAULT_SETTINGS }, table: 'neon',
    tables: Object.fromEntries(TABLE_IDS.map((id) => [id, tableDefaults()])),
    totals: { games: 0, time: 0, ramps: 0, multiballs: 0, jackpots: 0, maxCombo: 0, extraBalls: 0, skill: 0, missions: 0, best: 0 },
    ach: {}, help: false,
  };
}

const num = (v, d = 0) => (Number.isFinite(+v) && +v >= 0 ? +v : d);

// repairs whatever came out of storage into a valid state
export function sanitize(raw) {
  const d = defaults();
  if (!raw || typeof raw !== 'object') return d;
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  for (const k of Object.keys(d.settings)) if (typeof s[k] === typeof d.settings[k]) d.settings[k] = s[k];
  d.settings.sfx = Math.min(1, num(d.settings.sfx, 0.8)); d.settings.music = Math.min(1, num(d.settings.music, 0.5));
  if (!['auto', 'high', 'medium', 'low'].includes(d.settings.quality)) d.settings.quality = 'auto';
  if (!['hold', 'pull'].includes(d.settings.launcher)) d.settings.launcher = 'hold';
  if (!['classic', 'challenge'].includes(d.settings.mode)) d.settings.mode = 'classic';
  if (TABLE_IDS.includes(raw.table)) d.table = raw.table;
  for (const id of TABLE_IDS) {
    const t = raw.tables?.[id];
    if (!t || typeof t !== 'object') continue;
    const o = d.tables[id];
    for (const k of Object.keys(o)) if (k !== 'top') o[k] = num(t[k]);
    if (Array.isArray(t.top)) o.top = t.top.filter((e) => e && Number.isFinite(+e.s)).slice(0, 10).map((e) => ({ s: Math.round(+e.s), d: String(e.d || '').slice(0, 10), n: String(e.n || 'Du').slice(0, 18), m: e.m === 'challenge' ? 'challenge' : 'classic' }));
  }
  for (const k of Object.keys(d.totals)) d.totals[k] = num(raw.totals?.[k]);
  if (raw.ach && typeof raw.ach === 'object') for (const [k, v] of Object.entries(raw.ach)) if (ACH.some((a) => a.id === k)) d.ach[k] = String(v).slice(0, 10);
  d.help = !!raw.help;
  return d;
}

export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { return { data: defaults(), note: null }; }
  if (!raw) return { data: defaults(), note: null };
  try { return { data: sanitize(JSON.parse(raw)), note: null }; } catch {
    // keep the broken copy once and fall back to the backup
    try { if (!localStorage.getItem(KEY + '.broken')) localStorage.setItem(KEY + '.broken', raw); } catch { /* full */ }
    try { const b = localStorage.getItem(KEY + '.bak'); if (b) return { data: sanitize(JSON.parse(b)), note: 'Der Speicherstand war beschädigt, die Sicherung wurde geladen.' }; } catch { /* broken too */ }
    return { data: defaults(), note: 'Der Speicherstand war beschädigt und wurde zurückgesetzt.' };
  }
}

export function save(data) {
  try {
    const json = JSON.stringify(data);
    const prev = localStorage.getItem(KEY);
    if (prev && prev !== json) { try { localStorage.setItem(KEY + '.bak', prev); } catch { /* no room for the backup */ } }
    localStorage.setItem(KEY, json);
    return true;
  } catch { return false; }
}

export const today = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };

// records a finished game; returns { newBest, rank, unlocked: [achievements] }
export function recordGame(data, tableId, g, seconds, name) {
  const t = data.tables[tableId], T = data.totals, st = g.stats;
  const mode = g.ballsTotal === 1 ? 'challenge' : 'classic';
  const score = Math.round(g.score);
  const prevBest = mode === 'challenge' ? t.best1 : t.best;
  t.games++; t.last = score; t.time += seconds;
  t.multiballs += st.multiballs; t.jackpots += st.jackpots; t.missions += st.missions; t.ramps += st.ramps;
  t.maxCombo = Math.max(t.maxCombo, st.maxCombo);
  if (mode === 'challenge') t.best1 = Math.max(t.best1, score); else t.best = Math.max(t.best, score);
  let rank = -1;
  if (score > 0) {
    t.top.push({ s: score, d: today(), n: name || 'Du', m: mode });
    t.top.sort((a, b) => b.s - a.s);
    t.top = t.top.slice(0, 10);
    rank = t.top.findIndex((e) => e.s === score && e.d === today());
  }
  T.games++; T.time += seconds; T.ramps += st.ramps; T.multiballs += st.multiballs; T.jackpots += st.jackpots;
  T.maxCombo = Math.max(T.maxCombo, st.maxCombo); T.extraBalls += st.extraBalls; T.skill += st.skill; T.missions += st.missions;
  T.best = Math.max(T.best, score);
  const unlocked = checkAchievements(data, { tableId, score, g });
  return { newBest: score > prevBest && score > 0, prevBest, rank, unlocked, mode };
}

// ---------- achievements and unlocks ----------
export const ACH = [
  { id: 'first', name: 'First Flip', desc: 'Die erste Partie gespielt.', test: (d) => d.totals.games >= 1 },
  { id: 'million', name: 'Millionaire', desc: 'Eine Million Punkte in einer Partie.', test: (d, r) => r && r.score >= 1e6 },
  { id: 'mbmaster', name: 'Multiball Master', desc: 'Zehn Multiballs gestartet.', test: (d) => d.totals.multiballs >= 10 },
  { id: 'ramps', name: 'Ramp Expert', desc: '100 Rampentreffer insgesamt.', test: (d) => d.totals.ramps >= 100 },
  { id: 'combo', name: 'Perfect Combo', desc: 'Eine Combo aus fünf Schüssen.', test: (d) => d.totals.maxCombo >= 5 },
  { id: 'legend', name: 'Arcade Legend', desc: 'Auf allen vier Automaten mindestens 500\'000 Punkte.', test: (d) => TABLE_IDS.every((id) => Math.max(d.tables[id].best, d.tables[id].best1) >= 5e5) },
  { id: 'jackpots', name: 'Jackpot Hunter', desc: '25 Jackpots gesammelt.', test: (d) => d.totals.jackpots >= 25 },
  { id: 'missions', name: 'Missionsprofi', desc: 'Alle vier Missionen eines Automaten in einer Partie.', test: (d, r) => r && r.g.missionRound > 1 },
  { id: 'skill', name: 'Skill Shot', desc: 'Den ersten Skill Shot getroffen.', test: (d) => d.totals.skill >= 1 },
  { id: 'extra', name: 'Nochmals!', desc: 'Die erste Extrakugel verdient.', test: (d) => d.totals.extraBalls >= 1 },
  { id: 'tour', name: 'Welttournee', desc: 'Alle vier Automaten gespielt.', test: (d) => TABLE_IDS.every((id) => d.tables[id].games > 0) },
  { id: 'marathon', name: 'Marathon', desc: 'Eine Stunde Spielzeit insgesamt.', test: (d) => d.totals.time >= 3600 },
  { id: 'calm', name: 'Ruhige Hand', desc: '250\'000 Punkte ohne Anstossen.', test: (d, r) => r && r.score >= 250000 && r.g.stats.nudges === 0 },
];

export function checkAchievements(data, run) {
  const out = [];
  for (const a of ACH) {
    if (data.ach[a.id]) continue;
    let ok = false;
    try { ok = !!a.test(data, run); } catch { ok = false; }
    if (ok) { data.ach[a.id] = today(); out.push(a); }
  }
  return out;
}

// cosmetics: none of them changes the physics or the scoring
export const UNLOCKS = [
  { id: 'chrome', kind: 'skin', name: 'Chrom', need: null },
  { id: 'gold', kind: 'skin', name: 'Gold', need: 'million', hint: 'Millionaire freischalten' },
  { id: 'neon', kind: 'skin', name: 'Neon', need: 'mbmaster', hint: 'Multiball Master freischalten', alt: (d) => d.totals.multiballs >= 3, altHint: 'oder 3 Multiballs' },
  { id: 'black', kind: 'skin', name: 'Schwarzchrom', need: 'legend', hint: 'Arcade Legend freischalten' },
  { id: 'plasma', kind: 'skin', name: 'Plasma', need: 'combo', hint: 'Perfect Combo freischalten' },
  { id: 'racing', kind: 'skin', name: 'Rennrot', need: null, test: (d) => d.tables.turbo.best >= 250000, hint: '250\'000 auf Turbo Racing' },
  { id: 'trail', kind: 'fx', name: 'Leuchtspur', need: 'jackpots', hint: 'Jackpot Hunter freischalten', alt: (d) => d.totals.jackpots >= 5, altHint: 'oder 5 Jackpots' },
  { id: 'night', kind: 'fx', name: 'Nachtbeleuchtung', need: null, test: (d) => d.totals.games >= 10, hint: '10 Partien spielen' },
  { id: 'challenge', kind: 'mode', name: 'Herausforderung: eine Kugel', need: null, test: (d) => d.totals.games >= 3, hint: '3 Partien spielen' },
];
export function isUnlocked(data, id) {
  const u = UNLOCKS.find((x) => x.id === id);
  if (!u) return false;
  if (!u.need && !u.test) return true;
  if (u.need && data.ach[u.need]) return true;
  if (u.test && u.test(data)) return true;
  if (u.alt && u.alt(data)) return true;
  return false;
}
