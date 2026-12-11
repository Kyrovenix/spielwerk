// What travels over the network, and how it is checked. Shared by the browser (Spielwerk room and
// WebSocket client) and the Node server (server/wabbelball). Nothing here touches the DOM.
//
// The authority (host in the browser, or the server) runs the match. Players send only their
// keys, tagged with the step they are meant for: [seq, tick, keys]. The server sends snapshots
// of the whole match state plus the keys it used at that step. JSON keeps every number exact, so
// a client that loads a snapshot and simulates on gets exactly the authority's result. The host in
// a Spielwerk room sends only the log of the keys it used (`cleanLog`) and a fingerprint; the match
// is deterministic, so the guest computes the same states from it (see net/client.js).
import { normalizeRules } from '../core/rules.js';
import { createPhysics } from '../core/physics.js';
import { MAX_REPLAY_TICKS } from '../core/replay.js';

// 2: the host in a Spielwerk room sends its key log instead of snapshots (older pages must reload)
export const PROTOCOL = 2;
export const CODE_LEN = 6;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newCode(rand = Math.random) {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}
export const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
export const validCode = (v) => typeof v === 'string' && v.length === CODE_LEN && [...v].every((c) => CODE_CHARS.includes(c));

const PHASES = ['count', 'serve', 'rally', 'dead', 'setEnd', 'end'];
const REASONS = ['', 'ground', 'touches'];
const PENDING = ['', 'set', 'end'];

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// ---------- match state ----------
export function encodeState(m) {
  const s = m.s, p = m.p, b = p.ball, L = p.blobs[0], R = p.blobs[1];
  return [
    s.tick, PHASES.indexOf(s.phase), s.pt, s.score[0], s.score[1], s.sets[0], s.sets[1], s.setNo, s.server, s.setServer,
    s.touches[0], s.touches[1], s.squish[0], s.squish[1], s.sqWall, s.sqGround, s.fault, REASONS.indexOf(s.reason), PENDING.indexOf(s.pending),
    s.winner, s.lastSetWinner, s.rally, s.rallyStart, s.ballSide,
    b.x, b.y, b.vx, b.vy, b.rot, b.spin, p.valid ? 1 : 0, p.running ? 1 : 0,
    L.x, L.y, L.vx, L.vy, R.x, R.y, R.vx, R.vy,
    s.setScores.flat(),
  ];
}

// Checked decoding; returns { s, p } for Match.setState or null when anything is off.
export function decodeState(a) {
  if (!Array.isArray(a) || a.length !== 41) return null;
  for (let i = 0; i < 40; i++) if (!fin(a[i])) return null;
  const [tick, ph, pt, s0, s1, w0, w1, setNo, server, setServer, t0, t1, q0, q1, sqW, sqG, fault, reason, pending, winner, lsw, rally, rallyStart, ballSide] = a;
  if (!int(tick, 0, MAX_REPLAY_TICKS) || !int(ph, 0, 5) || !int(pt, 0, 1e7) || !int(setNo, 0, 9)) return null;
  for (const v of [s0, s1]) if (!int(v, 0, 999)) return null;
  for (const v of [w0, w1]) if (!int(v, 0, 5)) return null;
  for (const v of [server, setServer, ballSide]) if (!int(v, 0, 1)) return null;
  for (const v of [t0, t1, q0, q1, sqW, sqG]) if (!int(v, 0, 99)) return null;
  for (const v of [fault, winner, lsw]) if (!int(v, -1, 1)) return null;
  if (!int(reason, 0, 2) || !int(pending, 0, 2) || !int(rally, 0, 1e6) || !int(rallyStart, 0, MAX_REPLAY_TICKS)) return null;
  for (let i = 24; i < 40; i++) if (Math.abs(a[i]) > 1e6) return null;
  const ss = a[40];
  if (!Array.isArray(ss) || ss.length % 2 || ss.length > 18 || !ss.every((v) => int(v, 0, 999))) return null;
  const p = createPhysics();
  Object.assign(p.ball, { x: a[24], y: a[25], vx: a[26], vy: a[27], rot: a[28], spin: a[29] });
  p.valid = a[30] === 1; p.running = a[31] === 1;
  Object.assign(p.blobs[0], { x: a[32], y: a[33], vx: a[34], vy: a[35] });
  Object.assign(p.blobs[1], { x: a[36], y: a[37], vx: a[38], vy: a[39] });
  const setScores = [];
  for (let i = 0; i < ss.length; i += 2) setScores.push([ss[i], ss[i + 1]]);
  return {
    s: {
      tick, phase: PHASES[ph], pt, score: [s0, s1], sets: [w0, w1], setNo, setScores, server, setServer, touches: [t0, t1], squish: [q0, q1],
      sqWall: sqW, sqGround: sqG, fault, reason: REASONS[reason], pending: PENDING[pending], winner, lastSetWinner: lsw, rally, rallyStart, ballSide,
    },
    p,
  };
}

// ---------- keys ----------
// list of [seq, tick, keys]; at most 32 entries, increasing seq
export function cleanInputs(list, maxTick = MAX_REPLAY_TICKS) {
  if (!Array.isArray(list)) return [];
  const out = [];
  let last = -1;
  for (const e of list.slice(-32)) {
    if (!Array.isArray(e) || e.length !== 3) continue;
    const [seq, tick, keys] = e;
    if (!int(seq, 0, 1e9) || seq <= last || !int(tick, 0, maxTick) || !int(keys, 0, 7)) continue;
    out.push([seq, tick, keys]);
    last = seq;
  }
  return out;
}

// The authority's key log: flat [tick, keys, tick, keys, ...] with rising ticks; keys hold both
// sides (left | right << 3). Returns the list, or null when anything is off.
export function cleanLog(L) {
  if (!Array.isArray(L) || L.length % 2 || L.length > 8000) return null;
  let last = -1;
  for (let i = 0; i < L.length; i += 2) {
    const t = L[i], k = L[i + 1];
    if (!int(t, 1, MAX_REPLAY_TICKS) || t <= last || !int(k, 0, 63)) return null;
    last = t;
  }
  return L;
}

// ---------- players and match settings ----------
const COLOR_IDS = ['blue', 'red', 'green', 'yellow', 'orange', 'violet', 'teal', 'pink', 'coral', 'mint', 'black', 'white', 'gold', 'silver'];
const SKIN_IDS = ['classic', 'retro', 'ice', 'tropical', 'carbon', 'lava', 'chrome', 'space', 'robot', 'gold'];
const BALL_IDS = ['classic', 'bw', 'bluewhite', 'retro', 'tropical', 'carbon', 'neon', 'gold'];
const MAP_IDS = ['classic', 'tropical', 'sunset', 'morning', 'cloudy', 'night'];

export function cleanPlayer(p) {
  const name = String(p?.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Gast';
  return { name, color: COLOR_IDS.includes(p?.color) ? p.color : 'blue', skin: SKIN_IDS.includes(p?.skin) ? p.skin : 'classic' };
}

export function cleanGame(g) {
  if (!g || typeof g !== 'object') return null;
  if (!int(g.seed, 0, 0xffffffff) || typeof g.id !== 'string' || g.id.length > 24) return null;
  const cos = Array.isArray(g.cos) && g.cos.length === 2 ? g.cos.map(cleanPlayer) : null;
  if (!cos) return null;
  return {
    id: g.id, seed: g.seed, rules: normalizeRules(g.rules), mode: ['quick', 'standard', 'rally', 'bo3', 'bo5', 'custom'].includes(g.mode) ? g.mode : 'standard',
    map: MAP_IDS.includes(g.map) ? g.map : 'classic', ball: BALL_IDS.includes(g.ball) ? g.ball : 'classic', cos,
  };
}

// final numbers of a match as sent by the authority (shown to the other player as they are)
export function cleanSummary(x) {
  if (!x || typeof x !== 'object') return null;
  const n = (v, hi = 1e6) => (int(v, 0, hi) ? v : 0);
  const side = (o) => Object.fromEntries(['points', 'hits', 'smashes', 'blocks', 'aces', 'jumps', 'serves', 'servePoints', 'sideouts', 'faultsGround', 'faultsTouches', 'streak', 'bestStreak'].map((k) => [k, n(o?.[k])]));
  if (!Array.isArray(x.side) || x.side.length !== 2) return null;
  return {
    ticks: n(x.ticks, MAX_REPLAY_TICKS), seconds: n(x.seconds), score: [n(x.score?.[0], 999), n(x.score?.[1], 999)], sets: [n(x.sets?.[0], 5), n(x.sets?.[1], 5)],
    setScores: Array.isArray(x.setScores) ? x.setScores.slice(0, 9).map((s) => [n(s?.[0], 999), n(s?.[1], 999)]) : [], winner: x.winner === 0 || x.winner === 1 ? x.winner : -1,
    rallies: n(x.rallies), contacts: n(x.contacts), longestRally: n(x.longestRally), longestRallySec: fin(x.longestRallySec) ? Math.max(0, Math.min(1e5, x.longestRallySec)) : 0, maxBallKmh: n(x.maxBallKmh, 999),
    comeback: [n(x.comeback?.[0], 999), n(x.comeback?.[1], 999)], side: x.side.map(side),
  };
}
