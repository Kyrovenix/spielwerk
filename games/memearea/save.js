// What Meme Area keeps in this browser (localStorage memearea.v1, synced with the account like the
// other games, see shared/savekeys.js): settings, avatar, a few statistics and the templates this
// device showed recently (so the picker can show others). No memes are stored.
const KEY = 'memearea.v1';
const DEFAULT = () => ({
  v: 1,
  set: { sfx: true, sfxVol: 0.8, music: true, musicVol: 0.35, motion: 'auto', filter: false },
  prof: { av: Math.floor(Math.random() * 16), c: Math.floor(Math.random() * 12) },
  stats: { games: 0, wins: 0, rounds: 0, memes: 0, best: 0, perfect: 0 },
  recent: [],
});

const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
export function loadSave() {
  const d = DEFAULT();
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  if (!raw || typeof raw !== 'object') return d;
  const s = raw.set || {};
  d.set = {
    sfx: s.sfx !== false, sfxVol: num(s.sfxVol, 0, 1, 0.8), music: s.music !== false, musicVol: num(s.musicVol, 0, 1, 0.35),
    motion: ['auto', 'full', 'calm'].includes(s.motion) ? s.motion : 'auto', filter: s.filter === true,
  };
  d.prof = { av: num(raw.prof?.av, 0, 15, d.prof.av) | 0, c: num(raw.prof?.c, 0, 11, d.prof.c) | 0 };
  for (const k of Object.keys(d.stats)) d.stats[k] = num(raw.stats?.[k], -1e9, 1e9, 0) | 0;
  d.recent = Array.isArray(raw.recent) ? raw.recent.filter((x) => typeof x === 'string' && x.length <= 40).slice(0, 400) : [];
  return d;
}

let pending = 0;
export function storeSave(d) {
  clearTimeout(pending);
  pending = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* full or blocked */ } }, 250);
}
export function flushSave(d) { clearTimeout(pending); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* full or blocked */ } }
