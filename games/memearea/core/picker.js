// The template picker: which templates the players get in a round.
//   - only templates of enabled categories (and animated ones only when allowed)
//   - in one game, use up the eligible pool before dealing a fresh set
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
function drawOne(pool, eff, recent, rnd) {
  // group the still free templates by category
  const groups = new Map();
  for (const t of pool) {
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

// A preference never empties the pool. In particular a small category can be all GIFs,
// all one subject or even a single picture.
function prefer(list, test) {
  const matches = list.filter(test);
  return matches.length ? matches : list;
}

// Only the host draws. Persist the unfinished deck in the existing "used" field, so that
// even a host change in the middle of a second pass keeps the remaining cards intact.
export function pickRound({ catalog, eff, seats, perSeat, used = [], recent = [], previous = {}, seed }) {
  const rnd = makeRng(seed ?? Math.random());
  const pool = eligible(catalog, eff);
  const rec = recent instanceof Map ? recent : new Map((recent || []).map((id, i) => [id, i]));
  const as = Object.fromEntries(seats.map((s) => [s, []]));
  if (!pool.length) return { as, reset: false, empty: true };
  const byId = new Map(pool.map((t) => [t.id, t]));
  const motif = (id) => byId.get(id)?.motif || id;
  const taken = new Set([...used].filter((id) => byId.has(id)));
  const players = eff.same ? seats.slice(0, 1) : seats;
  const deck = [], dealt = new Set();
  let last = [...taken].at(-1);
  let reset = false, slot = 0, animation = 0, offset = 0;
  // Deal all first choices before reserving any rerolls. Rotate the animation slot
  // within each block of four so the same seat does not always get the loop.
  for (let k = 0; k < Math.min(perSeat, byId.size); k++) {
    // A small category can run out halfway through a row. Continue around the
    // same deck. Each time a row starts at card zero again, shift the seats by
    // one so nobody gets the same card twice in their own queue.
    if (k && slot % byId.size === 0) offset++;
    for (let j = 0; j < players.length; j++, slot++) {
      const s = players[(j + offset) % players.length];
      const q = as[s];
      if (taken.size === byId.size) { taken.clear(); reset = true; }
      if (slot >= byId.size) {
        const id = deck[slot % byId.size];
        q.push(id);
        taken.add(id);
        continue;
      }
      const available = pool.filter((t) => !dealt.has(t.id));
      let options = prefer(available, (t) => !taken.has(t.id));
      // Nobody needs to report which reroll they stopped on. Prefer a different
      // subject from every slot of this seat's last deal, then the other seats.
      const prev = Object.values(previous?.[s] || {});
      const earlier = new Set([...prev, ...q].map(motif));
      options = prefer(options, (t) => motif(t.id) !== motif(q.at(-1) || prev[0]));
      options = prefer(options, (t) => !prev.includes(t.id));
      options = prefer(options, (t) => !earlier.has(motif(t.id)));
      options = prefer(options, (t) => motif(t.id) !== motif(last));
      if (slot % 4 === 0) animation = rnd.int(4);
      const wantAnimation = slot % 4 === animation;
      options = prefer(options, (t) => !!t.an === wantAnimation);
      const t = drawOne(options, eff, rec, rnd);
      q.push(t.id);
      deck.push(t.id);
      dealt.add(t.id);
      taken.add(t.id);
      last = t.id;
    }
  }
  if (eff.same) for (const s of seats.slice(1)) as[s] = as[seats[0]].slice();
  return { as, reset, nextUsed: [...taken] };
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
