// Points. Nobody stores a score: every device computes it from the votes, which only the voters
// themselves can write (see firebase/database.rules.json). So a player can not change their points.
//
// A vote is worth +1000 (arrow up), 0 (neutral) or -1000 (arrow down). A meme gets the average of
// the votes of all other players of the round: everybody up = +1000, everybody down = -1000.
// A player who did not vote counts as neutral. Points can be negative.
// Meme Buddy (three or more players): once per round a player backs one meme of somebody else while
// it is shown. The backer gets half of that meme's vote points (also when they are negative); the
// meme gets +10 for every buddy it received.
export const VOTE_POINTS = 1000;
export const BUDDY_BONUS = 10;

const num = (v) => (v === 1 || v === -1 || v === 0 ? v : 0);

// round: { ord: [authorSeat by index], pl: [participant seats], votes: { k: { voterSeat: -1|0|1 } },
//          bud: { voterSeat: k }, budOn }
export function scoreRound(round) {
  const ord = round.ord || [];
  const pl = round.pl || [];
  const votes = round.votes || {};
  const bud = round.budOn ? round.bud || {} : {};
  const memes = ord.map((seat, k) => {
    const v = votes[k] || votes[String(k)] || {};
    const voters = pl.filter((s) => s !== seat);
    let sum = 0, ups = 0, downs = 0, mehs = 0, missing = 0;
    for (const s of voters) {
      const x = s in v ? num(v[s]) : null;
      if (x === null) { missing++; continue; }
      sum += x;
      if (x > 0) ups++; else if (x < 0) downs++; else mehs++;
    }
    const raw = voters.length ? Math.round((sum * VOTE_POINTS) / voters.length) : 0;
    const backers = Object.entries(bud).filter(([s, kk]) => String(kk) === String(k) && s !== seat && pl.includes(s)).map(([s]) => s);
    return { k, seat, raw, ups, downs, mehs, missing, voters: voters.length, backers, pts: raw + BUDDY_BONUS * backers.length };
  });
  const players = {};
  for (const s of pl) players[s] = { meme: 0, buddy: 0, total: 0, memeK: null, backed: null };
  for (const m of memes) {
    if (!players[m.seat]) players[m.seat] = { meme: 0, buddy: 0, total: 0, memeK: null, backed: null };
    players[m.seat].meme = m.pts;
    players[m.seat].memeK = m.k;
    for (const b of m.backers) {
      if (!players[b]) continue;
      players[b].buddy = Math.round(m.raw / 2);
      players[b].backed = m.k;
    }
  }
  for (const p of Object.values(players)) p.total = p.meme + p.buddy;
  return { memes, players };
}

// totals over all rounds: { seat: points }
export function addUp(results) {
  const t = {};
  for (const r of results) for (const [s, p] of Object.entries(r?.players || {})) t[s] = (t[s] || 0) + p.total;
  return t;
}

// ranks with shared places: 1, 1, 3 …  rows: [{ seat, total, … }] -> sorted copy with `rank`
export function rank(rows, key = 'total') {
  const sorted = rows.slice().sort((a, b) => b[key] - a[key] || String(a.name || '').localeCompare(String(b.name || '')) || String(a.seat).localeCompare(String(b.seat)));
  let last = null, place = 0;
  sorted.forEach((r, i) => {
    if (last === null || r[key] !== last) { place = i + 1; last = r[key]; }
    r.rank = place;
  });
  return sorted;
}

// winners: everybody on rank 1 (a tie gives several winners)
export const winners = (ranked) => ranked.filter((r) => r.rank === 1);
