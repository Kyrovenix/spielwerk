// Small helpers shared by every part of Overdrive X. No three.js in here, so the site can
// import the data files (tracks, cars) without loading the engine.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const smoothstep = (e0, e1, x) => smooth((x - e0) / (e1 - e0));
export const approach = (v, t, step) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step));
// frame-rate independent smoothing towards a target
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const TAU = Math.PI * 2;
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const sign = (v) => (v < 0 ? -1 : 1);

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

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// random helpers on a seeded generator
export function rngKit(seed) {
  const r = mulberry(typeof seed === 'string' ? hashStr(seed) : seed);
  const k = {
    r,
    f: (a = 0, b = 1) => a + (b - a) * r(),
    i: (a, b) => Math.floor(a + (b - a + 1) * r()),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
    shuffle: (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
    weighted: (items, w) => { let s = 0; for (const x of w) s += x; let t = r() * s; for (let i = 0; i < items.length; i++) { t -= w[i]; if (t <= 0) return items[i]; } return items[items.length - 1]; },
  };
  return k;
}

// value noise (smooth, deterministic) for terrain and textures
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4, seed = 0, lac = 2, gain = 0.5) {
  let s = 0, amp = 1, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, y * f, seed + i * 31); n += amp; amp *= gain; f *= lac; }
  return s / n;
}
// ridged noise for mountains
export function ridged(x, y, oct = 4, seed = 0) {
  let s = 0, amp = 1, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x * f, y * f, seed + i * 17) * 2 - 1); s += amp * v * v; n += amp; amp *= 0.5; f *= 2.1; }
  return s / n;
}

export function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '-:--.---';
  ms = Math.max(0, Math.floor(ms));
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}
export const fmtNum = (n) => Math.round(n).toLocaleString('de-CH');
export const fmtShort = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',') + ' Mio.' : n >= 1e4 ? Math.round(n / 1000) + 'k' : fmtNum(n));

// Day in Swiss time (the site switches its daily content at midnight in Zurich)
export function zurichDate(d = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(d); } catch { return d.toISOString().slice(0, 10); }
}
export const dayId = (d) => 'd' + zurichDate(d).replace(/-/g, '');
export function weekdayZurich(d = new Date()) {
  try {
    const w = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Zurich', weekday: 'short' }).format(d);
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(w);
  } catch { return d.getDay(); }
}
export function msUntilZurichMidnight(now = new Date()) {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const g = (t) => +p.find((x) => x.type === t).value;
    return ((24 * 3600) - (g('hour') % 24) * 3600 - g('minute') * 60 - g('second')) * 1000;
  } catch { return 0; }
}
export function fmtCountdown(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m}:${String(r).padStart(2, '0')}`;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
