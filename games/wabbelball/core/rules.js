// Rules of a match and the preset game modes.
//
// scoring 'sideout' (Aufschlagrecht, the classic system): only the serving side scores. If the
//   receiving side wins the rally it gets the serve, but no point (Blobby Volley 2: rules/classic.lua).
// scoring 'rally' (Rally-Point): every rally gives a point (Blobby Volley 2: rules/default.lua).
// serve (only with rally scoring): who serves the next rally: 'winner' (as in the original),
//   'alternate' or 'loser'. With side-out scoring the rally winner always serves.
import { TICK_RATE } from './constants.js';

const sec = (s) => Math.round(s * TICK_RATE);

// How long the pauses of the match flow last, in steps. Part of the rules so that a match runs
// the same on every device and in a replay.
export const PACES = {
  normal: { count: sec(1), countSteps: 3, deadMin: sec(0.8), deadMax: sec(3.5), setEnd: sec(4) },
  quick: { count: sec(0.6), countSteps: 3, deadMin: sec(0.45), deadMax: sec(2), setEnd: sec(2.5) },
};

export const RULE_DEFAULTS = {
  points: 15, // points to win a set
  winBy: 2, // minimum lead
  sets: 1, // sets needed to win the match (1, 2 = best of 3, 3 = best of 5)
  decider: 0, // points of a deciding set (0 = like the others)
  touches: 3, // touches per side, the next one is a fault
  scoring: 'sideout',
  serve: 'winner',
  first: 'random', // 'left' | 'right' | 'random'
  pace: 'normal',
};

// The modes of the menu. `rules` start from RULE_DEFAULTS.
export const MODES = [
  { id: 'quick', rules: { points: 5, scoring: 'rally', pace: 'quick' }, replays: false },
  { id: 'standard', rules: { points: 15, scoring: 'sideout' } },
  { id: 'bo3', rules: { points: 15, sets: 2, scoring: 'rally' } },
  { id: 'bo5', rules: { points: 11, sets: 3, scoring: 'rally' } },
  { id: 'rally', rules: { points: 15, scoring: 'rally' } },
  { id: 'custom', rules: {} },
];
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[1];

const int = (v, lo, hi, d) => { v = Math.round(+v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const one = (v, list, d) => (list.includes(v) ? v : d);

// Every value checked and kept in range, so rules from storage, a replay file or the network can
// never produce an impossible match.
export function normalizeRules(r = {}) {
  const d = RULE_DEFAULTS;
  return {
    points: int(r.points, 1, 99, d.points),
    winBy: int(r.winBy, 1, 5, d.winBy),
    sets: int(r.sets, 1, 5, d.sets),
    decider: int(r.decider, 0, 99, d.decider),
    touches: int(r.touches, 1, 9, d.touches),
    scoring: one(r.scoring, ['sideout', 'rally'], d.scoring),
    serve: one(r.serve, ['winner', 'alternate', 'loser'], d.serve),
    first: one(r.first, ['left', 'right', 'random'], d.first),
    pace: one(r.pace, Object.keys(PACES), d.pace),
  };
}

export const rulesFor = (modeId, extra = {}) => normalizeRules({ ...RULE_DEFAULTS, ...modeById(modeId).rules, ...extra });

// Target of the current set (the deciding set may differ).
export function setTarget(rules, setsWon) {
  const deciding = setsWon[0] === rules.sets - 1 && setsWon[1] === rules.sets - 1 && rules.sets > 1;
  return deciding && rules.decider > 0 ? rules.decider : rules.points;
}

// Would the next rally won by `side` win the set? (With side-out scoring only the server can score.)
export function hasSetPoint(rules, st, side) {
  if (rules.scoring === 'sideout' && st.server !== side) return false;
  const t = setTarget(rules, st.sets), a = st.score[side] + 1, b = st.score[1 - side];
  return a >= t && a - b >= rules.winBy;
}
export const hasMatchPoint = (rules, st, side) => hasSetPoint(rules, st, side) && st.sets[side] + 1 >= rules.sets;

// Short human readable summary of rules (German) for menus and the result screen.
export function rulesLabel(r) {
  const sys = r.scoring === 'sideout' ? 'Aufschlagrecht' : 'Rally-Point';
  const sets = r.sets === 1 ? '1 Satz' : `Best of ${r.sets * 2 - 1}`;
  return `${r.points} Punkte · ${sets} · ${r.winBy} Vorsprung · ${r.touches} Berührungen · ${sys}`;
}
