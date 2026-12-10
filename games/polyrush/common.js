export const DT = 1 / 120;
export const SURF = { road: 0, ice: 1, sand: 2, boost: 3, jump: 4 };
export const SURF_NAMES = ['road', 'ice', 'sand', 'boost', 'jump'];
export const CT = { ROAD: 1, WALL: 2, SOLID: 4 };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const approach = (v, t, step) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step));

export function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '-:--.---';
  ms = Math.max(0, Math.floor(ms));
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}

export function fmtDelta(ms) {
  const a = Math.abs(ms);
  return (ms < 0 ? '−' : '+') + (a >= 60000 ? fmtTime(a) : (a / 1000).toFixed(3));
}

export const MEDALS = [
  null,
  { key: 'bronze', name: 'Bronze', color: '#c98048' },
  { key: 'silver', name: 'Silber', color: '#aab6c3' },
  { key: 'gold', name: 'Gold', color: '#f2b705' },
  { key: 'author', name: 'Autor', color: '#14c38e' },
];

// FNV-1a, 32 bit, as 8 hex digits (stable ids for custom tracks).
export function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Today's date in Swiss time as YYYY-MM-DD; the daily track switches at midnight in Zurich.
export function zurichDate(d = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(d); } catch { return d.toISOString().slice(0, 10); }
}

export function medalTimes(author) {
  if (author == null) return null;
  const r = (x) => Math.ceil(x / 100) * 100;
  return { 4: author, 3: r(author * 1.1), 2: r(author * 1.3), 1: r(author * 1.6) };
}

export function medalFor(ms, author) {
  if (ms == null || author == null) return 0;
  ms = Math.round(ms);
  const t = medalTimes(author);
  for (let m = 4; m >= 1; m--) if (ms <= t[m]) return m;
  return 0;
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
