// The template picker: which templates the players get in a round.
//   - only templates of enabled categories (and animated ones only when allowed)
//   - in one game, a template comes again only when the pool is used up (then the pool is reset,
//     oldest first)
//   - templates this device showed recently are less likely (history across games)
//   - players get different templates (except in the mode "Same Meme")
//   - each player gets a queue: the first entry plus one per reroll, all different, so a reroll
//     never brings back what was just shown
//   - categories are balanced: a big category does not crowd out a small one
//   - well-known templates (x: true, only in an admin's private room) only with eff.xt: 1 mixed in
//     (three times as likely as a free one), 2 only those (the free ones if none fits)
// Deterministic for a given seed (tests, and every device could repeat the host's choice).
import { rng as makeRng } from './rng.js';

// t: { id, c: [categories], an: animated?, x: well-known? }
export function eligible(catalog, eff) {
  const xt = eff.xt || 0;
  const all = fits(catalog, eff).filter((t) => xt > 0 || !t.x);
  if (xt === 2) { const only = all.filter((t) => t.x); if (only.length) return only; return all.filter((t) => !t.x); }
  return all;
}
function fits(catalog, eff) {
  const cats = new Set(eff.cats || []);
  return catalog.filter((t) => {
    if (!t || t.off) return false;
    if (t.an && !eff.gif) return false;
    if (eff.gifOnly && !t.an) return false;
    const tc = t.c || [];
    if (eff.gifOnly) return true; // all animated templates count in a GIF battle
    return tc.some((c) => cats.has(c)) || (t.an && cats.has('gif'));
  });
}

// recent: Map id -> position in this device's history (0 = most recent) or a plain array of ids
function recencyFactor(recent, id) {
  const p = recent.get(id);
  if (p === undefined) return 1;
  if (p < 40) return 0.12;
  if (p < 120) return 0.35;
  if (p < 300) return 0.7;
  return 1;
}

// Weighted pick without replacement, balanced over categories.
function drawOne(pool, taken, eff, recent, rnd) {
  // group the still free templates by category
  const groups = new Map();
  for (const t of pool) {
    if (taken.has(t.id)) continue;
    const cs = (t.c || []).filter((c) => (eff.gifOnly ? true : eff.cats.includes(c)));
    if (t.an && eff.cats.includes('gif') && !cs.includes('gif')) cs.push('gif');
    for (const c of cs.length ? cs : ['_']) {
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(t);
    }
  }
  if (!groups.size) return null;
  // category weight: square root of its size, so big categories come more often but not always
  const gs = [...groups.entries()];
  let sum = 0;
  const gw = gs.map(([, list]) => { const w = Math.sqrt(list.length); sum += w; return w; });
  let r = rnd() * sum, gi = 0;
  for (; gi < gs.length - 1; gi++) { r -= gw[gi]; if (r <= 0) break; }
  const list = gs[gi][1];
  let tw = 0;
  const ws = list.map((t) => { const w = recencyFactor(recent, t.id) * (t.x && eff.xt === 1 ? 3 : 1); tw += w; return w; });
  let q = rnd() * tw, ti = 0;
  for (; ti < list.length - 1; ti++) { q -= ws[ti]; if (q <= 0) break; }
  return list[ti];
}

// seats: the participants (strings); perSeat: 1 + rerolls; used: Set of ids used in this game
// (in order of use, oldest first if it is an array). Returns { as: { seat: [ids] }, reset }.
export function pickRound({ catalog, eff, seats, perSeat, used = [], recent = [], seed }) {
  const rnd = makeRng(seed ?? Math.random());
  const pool = eligible(catalog, eff);
  const rec = recent instanceof Map ? recent : new Map((recent || []).map((id, i) => [id, i]));
  const usedList = used instanceof Set ? [...used] : (used || []).slice();
  const usedSet = new Set(usedList);
  const need = eff.same ? perSeat : seats.length * perSeat;
  let reset = false;
  // the templates not used yet in this game come first
  let taken = new Set(usedSet);
  const freeCount = pool.filter((t) => !taken.has(t.id)).length;
  if (freeCount < need) {
    // pool used up: start again, but keep the most recently used ones out if there is room
    reset = true;
    const keep = Math.max(0, Math.min(usedList.length, pool.length - need));
    taken = new Set(usedList.slice(usedList.length - keep));
  }
  const draw = () => {
    let t = drawOne(pool, taken, eff, rec, rnd);
    if (!t) { taken = new Set(); t = drawOne(pool, taken, eff, rec, rnd); }
    if (t) taken.add(t.id);
    return t ? t.id : null;
  };
  const as = {};
  if (!pool.length) { for (const s of seats) as[s] = []; return { as, reset, empty: true }; }
  if (eff.same) {
    const q = [];
    for (let k = 0; k < perSeat; k++) { const id = draw(); if (id && id !== q[q.length - 1]) q.push(id); }
    for (const s of seats) as[s] = q.slice();
  } else {
    // round-robin over the players, so the first templates of all players are drawn before rerolls
    for (const s of seats) as[s] = [];
    for (let k = 0; k < perSeat; k++) {
      for (const s of seats) {
        let id = draw();
        // a tiny pool: never the same template twice in a row in one queue
        if (id && as[s][as[s].length - 1] === id) id = draw();
        if (id && !as[s].includes(id)) as[s].push(id);
      }
    }
  }
  return { as, reset };
}

// ids of a round in the order they were used (for the `used` list of the game)
export function roundIds(as) {
  const out = [];
  for (const q of Object.values(as || {})) for (const id of q || []) if (!out.includes(id)) out.push(id);
  return out;
}

// the device history: newest first, at most `max` entries
export function pushRecent(list, ids, max = 400) {
  const out = [...ids.filter(Boolean), ...(list || []).filter((x) => !ids.includes(x))];
  return out.slice(0, max);
}
