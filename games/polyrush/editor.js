// Track pieces for the workshop, the share code and the generator for the daily track.
// A custom track is a list of pieces; each piece is laid by the same Turtle as the campaign.
import { jump } from './tracks.js';
import { buildTrack, findOverlaps } from './builder.js';
import { hashStr, mulberry } from './common.js';
import { runHeadless } from './bot.js';

// Shared options for every piece: surface and barriers.
export const SURF_OPTS = [['road', 'Asphalt'], ['ice', 'Eis'], ['sand', 'Sand']];
export const WALL_OPTS = [['both', 'Mit Bande'], ['none', 'Ohne']];

// k: key; params: [name, label, options [[value, label]], default index]
export const PIECES = [
  { k: 'straight', label: 'Gerade', group: 'Strasse', key: 'KeyW',
    params: [['len', 'Länge', [[20, '20 m'], [40, '40 m'], [70, '70 m'], [110, '110 m']], 1]],
    lay(T, p) { T.straight(p.len); } },
  { k: 'turn', label: 'Kurve', group: 'Strasse', key: 'KeyA',
    params: [
      ['dir', 'Richtung', [['L', 'Links'], ['R', 'Rechts']], 1],
      ['ang', 'Winkel', [[45, '45°'], [90, '90°'], [135, '135°'], [180, '180°']], 1],
      ['rad', 'Radius', [[24, 'Eng'], [40, 'Mittel'], [64, 'Weit']], 1],
      ['bank', 'Neigung', [[0, 'Flach'], [15, '15°'], [35, '35°'], [55, '55°']], 1],
    ],
    lay(T, p) { T.turn(p.dir === 'L' ? -p.ang : p.ang, p.rad, { bank: p.bank }); } },
  { k: 'climb', label: 'Steigung', group: 'Strasse', key: 'KeyS',
    params: [
      ['dir', 'Richtung', [['up', 'Hoch'], ['down', 'Runter']], 0],
      ['deg', 'Gefälle', [[8, '8°'], [15, '15°']], 0],
      ['len', 'Länge', [[20, '20 m'], [45, '45 m']], 0],
    ],
    lay(T, p) { const d = p.dir === 'up' ? p.deg : -p.deg; T.slope(d, 22); T.straight(p.len); T.slope(0, 22); } },
  { k: 'bump', label: 'Kuppe', group: 'Strasse', key: 'KeyQ', params: [],
    lay(T) { T.slope(7, 18); T.straight(10); T.slope(-7, 26); T.straight(8); T.slope(0, 18); } },
  { k: 'cp', label: 'Checkpoint', group: 'Strasse', key: 'KeyC', params: [],
    lay(T) { T.straight(6); T.cp(); T.straight(6); } },
  { k: 'loop', label: 'Looping', group: 'Spezial', key: 'KeyL',
    params: [['side', 'Versatz', [['R', 'Rechts'], ['L', 'Links']], 0], ['rad', 'Grösse', [[15, 'Normal'], [18, 'Gross']], 0]],
    lay(T, p) { T.loop(p.rad, { left: p.side === 'L' }); T.straight(15); } },
  { k: 'jump', label: 'Sprung', group: 'Spezial', key: 'KeyJ',
    params: [['size', 'Lücke', [[0, 'Kurz'], [1, 'Mittel'], [2, 'Weit']], 1]],
    lay(T, p, o) {
      const g = [[24, 4, -6], [30, 6, -7], [36, 8, -8]][p.size];
      jump(T, { ramp: 10 + p.size, gap: g[0], drop: g[1], land: g[2], landLen: 45, surf: o.surf !== 'road' ? o.surf : undefined });
    } },
  { k: 'wall', label: 'Wallride', group: 'Spezial', key: 'KeyR',
    params: [['side', 'Seite', [['L', 'Links'], ['R', 'Rechts']], 0], ['len', 'Länge', [[30, '30 m'], [50, '50 m']], 0]],
    lay(T, p) { T.twist(p.side === 'L' ? -82 : 82, 25); T.straight(p.len); T.twist(0, 25); } },
  { k: 'boost', label: 'Booster', group: 'Spezial', key: 'KeyB',
    params: [['len', 'Länge', [[10, 'Kurz'], [20, 'Lang']], 0]],
    lay(T, p) { T.boost(p.len); T.straight(10); } },
  { k: 'padwall', label: 'Pad + Mauer', group: 'Spezial', key: 'KeyP', params: [],
    lay(T) { T.straight(10); T.pad(6); T.straight(15); T.obstacle('barrier', { h: 2.6 }); T.straight(80); } },
  { k: 'padup', label: 'Pad hoch', group: 'Spezial', key: 'KeyU', params: [],
    lay(T) { T.straight(10); T.pad(6); T.gap(22, 4, 0); T.straight(80); } },
  { k: 'pendulum', label: 'Pendel', group: 'Hindernis', key: 'KeyH', params: [],
    lay(T, p, o) { T.straight(12); T.obstacle('pendulum', { phase: o.n * 1.7 }); T.straight(26); } },
  { k: 'slider', label: 'Schieber', group: 'Hindernis', key: 'KeyX', params: [],
    lay(T, p, o) { T.straight(12); T.obstacle('slider', { phase: o.n * 1.3 }); T.straight(22); } },
  { k: 'spinner', label: 'Drehbalken', group: 'Hindernis', key: 'KeyD',
    params: [['dir', 'Drehung', [[1, 'Rechts'], [-1, 'Links']], 0]],
    lay(T, p, o) { T.straight(12); T.obstacle('spinner', { speed: 1.2 * p.dir, phase: o.n * 0.9 }); T.straight(30); } },
];
export const PIECE = Object.fromEntries(PIECES.map((p) => [p.k, p]));

export const THEME_KEYS = ['meadow', 'canyon', 'alpine', 'sunset', 'night'];
export const WIDTHS = [10, 12, 14, 16];

export function defaultParams(k) {
  const d = PIECE[k], o = { k, surf: 'road', walls: 'both' };
  for (const [name, , opts, di] of d.params) o[name] = opts[di][0];
  return o;
}

// Lays the pieces and records which samples each piece produced (for overlap marks).
function layPieces(T, pieces, spans) {
  T.straight(40);
  pieces.forEach((pc, n) => {
    const d = PIECE[pc.k];
    if (!d) return;
    const from = T.samples.length;
    T.surface(pc.surf || 'road');
    T.walls(pc.walls || 'both');
    d.lay(T, pc, { n, surf: pc.surf || 'road' });
    T.surface('road');
    T.walls('both');
    if (spans) spans.push([from, T.samples.length]);
  });
  T.straight(20);
  T.finish();
}

// Geometry key: two tracks with the same pieces, theme and width share a leaderboard.
export function geometryKey(t) {
  const p = t.pieces.map((pc) => {
    const d = PIECE[pc.k], a = [pc.k, pc.surf || 'road', pc.walls || 'both'];
    for (const [name] of d.params) a.push(pc[name]);
    return a;
  });
  return JSON.stringify([t.theme, t.width, p]);
}

// Track definition the game can drive. t: {name, theme, width, pieces, author, by}
export function makeDef(t, prefix = 'c') {
  const key = geometryKey(t), h = hashStr(key);
  const spans = [];
  return {
    id: t.id || prefix + h,
    name: t.name || 'Ohne Namen',
    theme: THEME_KEYS.includes(t.theme) ? t.theme : 'meadow',
    width: WIDTHS.includes(t.width) ? t.width : 14,
    author: t.author ?? null,
    diff: t.diff ?? estimateDiff(t.pieces),
    desc: t.desc || '',
    by: t.by || '',
    seed: parseInt(h.slice(0, 6), 16) % 9973 + 100,
    custom: true,
    pieces: t.pieces,
    spans,
    build(T) { spans.length = 0; layPieces(T, t.pieces, spans); },
  };
}

export function estimateDiff(pieces) {
  let score = 0;
  for (const p of pieces) {
    if (['loop', 'jump', 'padwall', 'padup'].includes(p.k)) score += 1;
    if (['wall', 'pendulum', 'slider', 'spinner'].includes(p.k)) score += 1.5;
    if (p.surf === 'ice') score += 0.8;
    if (p.walls === 'none') score += 0.7;
    if (p.k === 'turn' && p.rad === 24 && p.ang >= 135) score += 0.6;
  }
  return Math.max(1, Math.min(5, 1 + Math.floor(score / 3)));
}

// Overlap check: indices of pieces whose road runs into another part of the track.
export function overlapPieces(def, track) {
  const hits = findOverlaps(track), bad = new Set();
  const pieceOf = (i) => def.spans.findIndex(([a, b]) => i >= a && i < b);
  for (const h of hits) { const a = pieceOf(h.i), b = pieceOf(h.j); if (a >= 0) bad.add(a); if (b >= 0) bad.add(b); }
  return [...bad].sort((a, b) => a - b);
}

// ---------- share code ----------
const b64u = {
  enc(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); },
};

export function encodeTrack(t) {
  const p = t.pieces.map((pc) => {
    const d = PIECE[pc.k], a = [pc.k, (pc.surf || 'road')[0], pc.walls === 'none' ? 0 : 1];
    for (const [name] of d.params) a.push(pc[name]);
    return a;
  });
  return 'PR1.' + b64u.enc(JSON.stringify({ n: t.name, t: t.theme, w: t.width, a: t.author ?? null, b: t.by || '', p }));
}

export function decodeTrack(code) {
  try {
    // the length is checked before anything is decoded (shared tracks are at most 12000 characters)
    if (String(code).length > 20000) return null;
    const m = String(code).trim().match(/PR1\.([A-Za-z0-9_-]+)/);
    if (!m) return null;
    const o = JSON.parse(b64u.dec(m[1]));
    if (!o || !Array.isArray(o.p) || o.p.length > 120) return null;
    const S = { r: 'road', i: 'ice', s: 'sand' };
    const pieces = [];
    for (const a of o.p) {
      const d = PIECE[a?.[0]];
      if (!d) return null;
      const pc = { k: d.k, surf: S[a[1]] || 'road', walls: a[2] === 0 ? 'none' : 'both' };
      d.params.forEach(([name, , opts, di], i) => {
        const v = a[3 + i];
        pc[name] = opts.some((x) => x[0] === v) ? v : opts[di][0];
      });
      pieces.push(pc);
    }
    const author = Number.isFinite(o.a) && o.a > 1000 ? Math.round(o.a) : null;
    return {
      name: String(o.n || 'Geteilte Strecke').replace(/[\u0000-\u001f]/g, '').slice(0, 32),
      theme: THEME_KEYS.includes(o.t) ? o.t : 'meadow',
      width: WIDTHS.includes(o.w) ? o.w : 14,
      author, by: String(o.b || '').slice(0, 18), pieces,
    };
  } catch { return null; }
}

// ---------- generator ----------
// Builds a track from a seed. Candidates whose road crosses itself, or that the autopilot
// cannot finish cleanly, are thrown away. Everything is computed from the seed, so everyone
// gets the same daily track.
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
function weighted(rnd, table) {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let x = rnd() * sum;
  for (const [v, w] of table) { x -= w; if (x <= 0) return v; }
  return table[table.length - 1][0];
}

function candidate(rnd, opts) {
  const n = opts.pieces ?? (13 + Math.floor(rnd() * 5));
  const out = [];
  let lastSpecial = -3, lastObstacle = -9, cps = 0;
  const cpEvery = Math.max(3, Math.round(n / 4));
  for (let i = 0; i < n; i++) {
    if (i > 1 && i % cpEvery === 0 && cps < 4) { out.push(defaultParams('cp')); cps++; }
    const prev = out[out.length - 1];
    let k = weighted(rnd, [
      ['straight', 2], ['turn', 6], ['climb', 1.5], ['bump', 0.8], ['boost', 1.2],
      ['loop', i - lastSpecial > 2 ? 1 : 0], ['jump', i - lastSpecial > 2 ? 1.4 : 0], ['wall', i - lastSpecial > 2 ? 0.9 : 0],
      ['padwall', i - lastSpecial > 3 ? 0.4 : 0], ['padup', i - lastSpecial > 3 ? 0.3 : 0],
      ['pendulum', i - lastObstacle > 5 ? 0.35 : 0], ['slider', i - lastObstacle > 5 ? 0.35 : 0], ['spinner', i - lastObstacle > 5 ? 0.35 : 0],
    ]);
    if (prev && prev.k === k && k !== 'turn') k = 'turn';
    const pc = defaultParams(k);
    for (const [name, , o] of PIECE[k].params) pc[name] = pick(rnd, o)[0];
    if (k === 'turn') {
      pc.rad = weighted(rnd, [[24, 1], [40, 3], [64, 2]]);
      pc.ang = weighted(rnd, [[45, 3], [90, 4], [135, 1.5], [180, pc.rad === 24 ? 0.6 : 1]]);
      pc.bank = pc.ang >= 135 ? weighted(rnd, [[15, 1], [35, 2], [55, 1]]) : weighted(rnd, [[0, 2], [15, 2], [35, 1]]);
    }
    if (['loop', 'jump', 'wall', 'padwall', 'padup'].includes(k)) {
      lastSpecial = i;
      // speed before stunts
      if (rnd() < 0.7) out.push({ ...defaultParams('boost'), len: 10 });
    }
    if (['pendulum', 'slider', 'spinner'].includes(k)) lastObstacle = i;
    if (k === 'straight' && rnd() < opts.ice) pc.surf = 'ice';
    if (k === 'straight' && rnd() < opts.sand) pc.surf = 'sand';
    if (k === 'turn' && rnd() < opts.ice * 0.6) pc.surf = 'ice';
    if ((k === 'straight' || (k === 'turn' && pc.ang <= 90)) && rnd() < opts.open) pc.walls = 'none';
    out.push(pc);
  }
  return out;
}

export function generateTrack(seed, opts = {}) {
  const o = { ice: 0.12, sand: 0.08, open: 0.08, ...opts };
  for (let attempt = 0; attempt < 60; attempt++) {
    const rnd = mulberry((seed * 7919 + attempt * 104729) >>> 0);
    const theme = opts.theme ?? THEME_KEYS[Math.floor(rnd() * THEME_KEYS.length)];
    const local = { ...o };
    if (theme === 'alpine') local.ice *= 2.5;
    if (theme === 'canyon') local.sand *= 2.5;
    const t = { name: opts.name || 'Zufallsstrecke', theme, width: pick(rnd, [12, 14, 14, 16]), pieces: candidate(rnd, local), author: null };
    const def = makeDef(t);
    let track;
    try { track = buildTrack(def, -1); } catch { continue; }
    if (findOverlaps(track).length) continue;
    if (track.length < 700 || track.length > 2400) continue;
    // The autopilot has to finish without falling off; its time becomes the author medal
    // (the campaign medals were set the same way).
    const run = runHeadless(track, 200);
    if (!run.ok || run.falls > 0) continue;
    t.author = Math.ceil(run.ms / 100) * 100;
    def.author = t.author;
    return { t, def, track, attempt, bot: run.ms };
  }
  return null;
}

// Daily seed: the date digits, so it stays the same all day for everyone.
export function dailySeed(date) { return Number(date.replace(/-/g, '')) % 2147483647; }
