// Lobby settings, game modes and the values a round really uses.
// Everything that comes from the network goes through clean() first: unknown keys are dropped,
// numbers are clamped, so a changed client can not break the game of the others.

// ---------- categories ----------
// `id` is stored in the template catalog, the lobby settings and the admin overrides.
export const CATEGORIES = [
  { id: 'classic', icon: '⭐' },
  { id: 'animals', icon: '🐾' },
  { id: 'reactions', icon: '😮' },
  { id: 'internet', icon: '🌐' },
  { id: 'art', icon: '🖼️' },
  { id: 'sport', icon: '⚽' },
  { id: 'gaming', icon: '🎮' },
  { id: 'streamer', icon: '🎙️' },
  { id: 'spongebob', icon: '🧽' },
  { id: 'gif', icon: '🎞️' },
];
export const CAT_IDS = CATEGORIES.map((c) => c.id);

// ---------- game modes ----------
// A mode changes how a round is set up. New modes only need an entry here (and texts in i18n.js):
//   same      everybody gets the same template
//   gifOnly   only animated templates
//   rerolls   fixed number of rerolls (null: the lobby setting)
//   create    fixed creation time in seconds (null: the lobby setting)
//   vote      factor for the time per meme while voting
export const MODES = {
  normal: { icon: '🎲', same: false, gifOnly: false, rerolls: null, create: null, vote: 1 },
  same: { icon: '🪞', same: true, gifOnly: false, rerolls: 0, create: null, vote: 1 },
  speed: { icon: '⚡', same: false, gifOnly: false, rerolls: 1, create: 30, vote: 0.75 },
  gif: { icon: '🎞️', same: false, gifOnly: true, rerolls: null, create: null, vote: 1.15 },
  noreroll: { icon: '🔒', same: false, gifOnly: false, rerolls: 0, create: null, vote: 1 },
};
export const MODE_IDS = Object.keys(MODES);

// ---------- lobby settings ----------
export const LIMITS = {
  max: [2, 16], rounds: [1, 10], ct: [30, 180], vt: [0, 20], rr: [0, 5],
};
export const DEFAULTS = {
  max: 8, // players (spectators come on top, at most 8)
  rounds: 3,
  mode: 'normal',
  ct: 90, // seconds to create a meme
  vt: 0, // seconds per meme while voting, 0 = automatic (depends on the number of memes)
  rr: 2, // rerolls per round
  // all categories; `gif` holds every animated template, the others hold them by topic as well
  cats: CAT_IDS.slice(),
  gif: true, // animated templates allowed at all (off: no animated template, whatever the categories)
  bud: true, // Meme Buddy (only with three or more players)
  spec: true, // spectators allowed
  filt: true, // family filter for texts
  late: true, // players may join while the game is running (from the next round)
  lead: false, // results: only the host continues
  // well-known templates without a free license (0 off, 1 mixed in, 2 only those): only an admin who
  // hosts a private lobby can switch them on (firebase rules: ma/<code>/cfg/xt and xi)
  xt: 0,
};
export const PUBLIC_DEFAULTS = { ...DEFAULTS, max: 10 };

const clampInt = (v, [lo, hi], d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

// categories as a compact string on the network ("classic,animals")
export const catsToStr = (cats) => [...new Set(cats)].filter((c) => CAT_IDS.includes(c)).join(',');
export const catsFromStr = (s) => String(s || '').split(',').filter((c) => CAT_IDS.includes(c));

export function cleanCfg(c, base = DEFAULTS) {
  const o = c && typeof c === 'object' ? c : {};
  const cats = Array.isArray(o.cats) ? o.cats.filter((x) => CAT_IDS.includes(x)) : typeof o.cats === 'string' ? catsFromStr(o.cats) : base.cats;
  return {
    max: clampInt(o.max, LIMITS.max, base.max),
    rounds: clampInt(o.rounds, LIMITS.rounds, base.rounds),
    mode: MODE_IDS.includes(o.mode) ? o.mode : base.mode,
    ct: clampInt(o.ct, LIMITS.ct, base.ct),
    vt: o.vt === 0 || o.vt === '0' ? 0 : clampInt(o.vt, [5, 20], base.vt),
    rr: clampInt(o.rr, LIMITS.rr, base.rr),
    cats: [...new Set(cats)],
    gif: bool(o.gif, base.gif),
    bud: bool(o.bud, base.bud),
    spec: bool(o.spec, base.spec),
    filt: bool(o.filt, base.filt),
    late: bool(o.late, base.late),
    lead: bool(o.lead, base.lead),
    xt: clampInt(o.xt, [0, 2], base.xt ?? 0),
  };
}

// the settings as they are stored in the room (rules check the same shapes)
export function cfgToWire(c) {
  const x = cleanCfg(c);
  return { ...x, cats: catsToStr(x.cats) };
}

// What a round really uses, after the mode and the number of players.
// players: number of active players in the round; memes: expected number of memes to vote on.
export function effective(cfg, players, memes = players) {
  const c = cleanCfg(cfg);
  const m = MODES[c.mode] || MODES.normal;
  const auto = Math.max(7, Math.min(11, Math.round(12 - 0.33 * Math.max(2, memes))));
  const vt = Math.round((c.vt || auto) * m.vote * 10) / 10;
  return {
    mode: c.mode,
    same: m.same,
    gifOnly: m.gifOnly,
    gif: m.gifOnly ? true : c.gif,
    ct: m.create ?? c.ct,
    rr: m.rerolls ?? c.rr,
    vt: Math.max(4, Math.min(24, vt)),
    // Meme Buddy needs at least three players: with two, the only other meme would always get it
    bud: c.bud && players >= 3,
    cats: c.cats,
    filt: c.filt,
    xt: c.xt,
  };
}
