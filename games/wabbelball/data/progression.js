// Experience, levels and unlocks. Everything is earned by playing; there is nothing to buy.
import { COLORS, SKINS, BALLS, MAPS } from './content.js';
import { T } from './texts.js';
import { AI_LEVELS } from '../core/ai.js';

export const MAX_LEVEL = 50;

// Experience needed from level `lv` to the next one: the first levels come quickly (one or two
// matches), later ones take longer. Level 10 after about a dozen matches, level 50 after several
// hundred.
export const xpToNext = (lv) => (lv >= MAX_LEVEL ? 0 : 100 + 25 * (lv - 1) + 2 * (lv - 1) ** 2);

export function levelInfo(xp) {
  let lv = 1, rest = Math.max(0, Math.floor(xp || 0));
  while (lv < MAX_LEVEL && rest >= xpToNext(lv)) { rest -= xpToNext(lv); lv++; }
  return { level: lv, into: lv >= MAX_LEVEL ? 0 : rest, need: xpToNext(lv) };
}

export const LEVEL_FACTOR = { beginner: 0.5, easy: 0.75, normal: 1, hard: 1.4, expert: 1.8 };

// Experience of one match. r: { kind: 'ai'|'local'|'online', won, points, aiLevel, quick, longestRally, firstToday, counted }
export function matchXp(r) {
  const L = T.results.xpLines, lines = [];
  if (!r.counted) return { total: 0, lines };
  const share = r.kind === 'local' ? 0.6 : 1;
  const base = Math.round((r.quick ? 15 : 30) * share);
  lines.push([L.base, base]);
  if (r.points) lines.push([L.points, Math.round(r.points * 4 * share)]);
  if (r.won) {
    const f = r.kind === 'online' ? 1.5 : r.kind === 'ai' ? LEVEL_FACTOR[r.aiLevel] ?? 1 : 0.6;
    lines.push([r.kind === 'ai' ? `${L.win} (${T.ai.levels[r.aiLevel]?.name ?? ''})` : r.kind === 'online' ? `${L.win} (${L.online})` : `${L.win} (${L.local})`, Math.round((r.quick ? 25 : 50) * f)]);
  }
  if (r.longestRally > 10) lines.push([L.rally, Math.min(30, r.longestRally - 10)]);
  if (r.firstToday) lines.push([L.first, 40]);
  return { total: lines.reduce((a, l) => a + l[1], 0), lines };
}

export const drillXp = (first) => (first ? 80 : 30);

// ---------- unlocks ----------
const ALL = () => [
  ...COLORS.map((x) => ({ kind: 'color', ...x })),
  ...SKINS.map((x) => ({ kind: 'skin', ...x })),
  ...BALLS.map((x) => ({ kind: 'ball', ...x })),
  ...MAPS.map((x) => ({ kind: 'map', ...x })),
];

// Is the condition `u` met by the profile `p`?
export function meets(u, p) {
  if (!u) return true;
  const st = p.stats, lv = levelInfo(p.progress.xp).level;
  if (u.level) return lv >= u.level;
  if (u.wins) return st.wins >= u.wins;
  if (u.matches) return st.matches >= u.matches;
  if (u.training) return st.drillsDone >= u.training;
  if (u.achievements) return Object.keys(p.achievements).length >= u.achievements;
  if (u.beat) return (st.vsAi[u.beat]?.w || 0) > 0;
  if (u.rally) return st.longestRally >= u.rally;
  if (u.maps) return !!st.maps[u.maps];
  return false;
}

export function unlockText(u) {
  if (!u) return '';
  const U = T.unlock;
  if (u.level) return U.level(u.level);
  if (u.wins) return U.wins(u.wins);
  if (u.matches) return U.matches(u.matches);
  if (u.training) return U.training(u.training);
  if (u.achievements) return U.achievements(u.achievements);
  if (u.beat) return U.beat(T.ai.levels[u.beat]?.name || u.beat);
  if (u.rally) return U.rally(u.rally);
  if (u.maps) return U.maps(MAPS.find((m) => m.id === u.maps)?.name || u.maps);
  return '';
}

export const isUnlocked = (item, p) => meets(item.unlock, p);

// Everything that the profile has unlocked, as "kind:id" strings.
export function unlockedSet(p) {
  return new Set(ALL().filter((x) => isUnlocked(x, p)).map((x) => `${x.kind}:${x.id}`));
}

// Items unlocked between two states (for the messages after a match).
export function newlyUnlocked(before, after) {
  return ALL().filter((x) => after.has(`${x.kind}:${x.id}`) && !before.has(`${x.kind}:${x.id}`));
}

// The next few things to earn, ordered by how close they are.
export function roadmap(p, n = 6) {
  const lv = levelInfo(p.progress.xp).level;
  return ALL().filter((x) => x.unlock && !isUnlocked(x, p)).map((x) => {
    const u = x.unlock;
    const dist = u.level ? (u.level - lv) * 3 : u.wins ? (u.wins - p.stats.wins) * 2 : u.matches ? u.matches - p.stats.matches : u.training ? (u.training - p.stats.drillsDone) * 2 : u.achievements ? (u.achievements - Object.keys(p.achievements).length) * 3 : 12;
    return { ...x, dist };
  }).sort((a, b) => a.dist - b.dist).slice(0, n);
}

export const KIND_NAMES = { color: 'Farbe', skin: 'Look', ball: 'Ball', map: 'Strand' };
export const aiLevelIds = AI_LEVELS.map((l) => l.id);
