// Replays. A match is fully determined by its rules, its seed and the inputs of both sides, so a
// replay stores only the moments in which an input changed ("tick, keys"). Playing it back runs
// the same simulation again. On loading, the whole match is simulated once to find the end, check
// the fingerprint and keep a snapshot every few seconds, so jumping to any moment is quick.
//
// Format (version 1):
//   { v: 1, physics, id, date, mode, rules, seed, players: [{name, color, skin, kind, level}],
//     ball, map, inputs: [tick, keys, tick, keys, …], ticks, hash, score, sets, setScores, winner,
//     highlights: [{a, b, kind, side, label}], fav }
//   keys = left | right << 3 (bits see constants IN_*), valid from that tick on.
import { Match } from './match.js';
import { normalizeRules } from './rules.js';
import { PHYSICS_VERSION, TICK_RATE } from './constants.js';
import { newId } from './rng.js';

export const REPLAY_VERSION = 1;
export const MAX_REPLAY_TICKS = TICK_RATE * 60 * 90; // 90 minutes are more than any match needs
const KEY_EVERY = TICK_RATE * 4;

// ---------- recording ----------
export class Recorder {
  constructor(meta = {}) {
    this.meta = meta;
    this.inputs = [];
    this.last = -1;
    this.points = []; // per rally: {a, b, hits, side, smash, setWon, matchWon, matchPoint, closeness}
    this.rallyHits = 0;
    this.rallyA = 0;
    this.lastSmash = false;
    this.full = false;
  }

  // inputs used for the step that will have number `tick`
  input(tick, a, b) {
    if (this.full) return;
    const v = (a & 7) | ((b & 7) << 3);
    if (v !== this.last) { this.inputs.push(tick, v); this.last = v; }
    if (tick > MAX_REPLAY_TICKS) this.full = true;
  }

  // events of the step, to find the highlights
  events(ev, m) {
    for (const e of ev) {
      if (e.t === 'serve') { this.rallyHits = 0; this.rallyA = Math.max(0, m.s.tick - TICK_RATE * 1.2); this.lastSmash = false; }
      else if (e.t === 'hit' && e.counted) {
        this.rallyHits++;
        const toward = e.side === 0 ? e.nx > 0.2 : e.nx < -0.2;
        this.lastSmash = e.air && e.ny > 0.15 && toward;
      } else if (e.t === 'point') {
        const before = [e.score[0] - (e.scored && e.winner === 0 ? 1 : 0), e.score[1] - (e.scored && e.winner === 1 ? 1 : 0)];
        this.points.push({
          a: this.rallyA, b: m.s.tick + Math.round(TICK_RATE * 1.4), hits: this.rallyHits, side: e.winner,
          smash: this.lastSmash && e.reason === 'ground', setWon: e.setWon, matchWon: e.matchWon,
          close: Math.abs(before[0] - before[1]) <= 1 && Math.max(before[0], before[1]) >= 5,
          sec: (m.s.tick - this.rallyA) / TICK_RATE,
        });
      }
    }
  }

  // the finished replay
  finish(m, extra = {}) {
    const s = m.s;
    return {
      v: REPLAY_VERSION,
      physics: PHYSICS_VERSION,
      id: newId(12),
      date: Date.now(),
      ...this.meta,
      rules: { ...m.rules },
      seed: m.seed,
      inputs: this.inputs.slice(),
      ticks: s.tick,
      hash: m.hash(),
      score: [s.score[0], s.score[1]],
      sets: [s.sets[0], s.sets[1]],
      setScores: s.setScores.map((x) => [x[0], x[1]]),
      winner: s.winner,
      highlights: pickHighlights(this.points, s.tick),
      fav: false,
      ...extra,
    };
  }
}

// The best moments: long rallies, smashes that end a rally, set and match balls, close scores.
export function pickHighlights(points, ticks) {
  const scored = points.map((p) => {
    let w = p.hits * 1.2 + p.sec * 0.25;
    let kind = 'rally';
    if (p.smash) { w += 6; kind = 'smash'; }
    if (p.close) w += 3;
    if (p.setWon) { w += 7; kind = 'set'; }
    if (p.matchWon) { w += 12; kind = 'match'; }
    return { ...p, w, kind };
  });
  const top = scored.filter((p) => p.w >= 6 || p.matchWon).sort((x, y) => y.w - x.w).slice(0, 6);
  return top.sort((x, y) => x.a - y.a).map((p) => ({
    a: Math.max(0, p.a), b: Math.min(ticks, p.b), kind: p.kind, side: p.side,
    label: p.kind === 'match' ? 'Matchball' : p.kind === 'set' ? 'Satzball' : p.kind === 'smash' ? 'Schmetterball' : `Ballwechsel mit ${p.hits} Berührungen`,
  }));
}

// ---------- checking a replay from storage or from a file ----------
export function validateReplay(r) {
  if (!r || typeof r !== 'object') return 'Das ist keine Wiederholung.';
  if (r.v !== REPLAY_VERSION) return 'Diese Wiederholung stammt aus einer anderen Spielversion.';
  if (r.physics !== PHYSICS_VERSION) return 'Diese Wiederholung wurde mit einer anderen Physik aufgenommen und kann nicht abgespielt werden.';
  if (!Array.isArray(r.inputs) || r.inputs.length % 2 || r.inputs.length > 400000) return 'Die Eingaben der Wiederholung sind beschädigt.';
  let last = 0;
  for (let i = 0; i < r.inputs.length; i += 2) {
    const t = r.inputs[i], k = r.inputs[i + 1];
    if (!Number.isInteger(t) || t < last || t < 1 || !Number.isInteger(k) || k < 0 || k > 63) return 'Die Eingaben der Wiederholung sind beschädigt.';
    last = t;
  }
  if (!Number.isInteger(r.ticks) || r.ticks < 1 || r.ticks > MAX_REPLAY_TICKS) return 'Die Länge der Wiederholung ist ungültig.';
  if (!Number.isInteger(r.seed >>> 0)) return 'Die Wiederholung ist beschädigt.';
  if (!Array.isArray(r.players) || r.players.length !== 2) return 'Die Spielerangaben fehlen.';
  return null;
}

// Clean copy with only known fields and sane values (texts shortened, numbers in range).
export function cleanReplay(r) {
  const str = (v, n) => String(v ?? '').slice(0, n);
  const pl = (p) => ({ name: str(p?.name, 24) || 'Spieler', color: str(p?.color, 16), skin: str(p?.skin, 16), kind: ['human', 'ai', 'online'].includes(p?.kind) ? p.kind : 'human', level: str(p?.level, 12) });
  return {
    v: REPLAY_VERSION, physics: PHYSICS_VERSION, id: str(r.id, 24) || newId(12), date: +r.date || Date.now(), mode: str(r.mode, 16), title: str(r.title, 60),
    rules: normalizeRules(r.rules), seed: r.seed >>> 0, players: [pl(r.players[0]), pl(r.players[1])], ball: str(r.ball, 16), map: str(r.map, 16),
    inputs: r.inputs.slice(), ticks: r.ticks | 0, hash: r.hash >>> 0,
    score: [r.score?.[0] | 0, r.score?.[1] | 0], sets: [r.sets?.[0] | 0, r.sets?.[1] | 0],
    setScores: Array.isArray(r.setScores) ? r.setScores.slice(0, 9).map((x) => [x?.[0] | 0, x?.[1] | 0]) : [],
    winner: [0, 1].includes(r.winner) ? r.winner : -1,
    highlights: Array.isArray(r.highlights) ? r.highlights.slice(0, 12).filter((h) => h && Number.isInteger(h.a) && Number.isInteger(h.b) && h.b > h.a).map((h) => ({ a: h.a, b: h.b, kind: str(h.kind, 10), side: h.side ? 1 : 0, label: str(h.label, 60) })) : [],
    fav: !!r.fav, online: !!r.online,
  };
}

// ---------- playback ----------
export class ReplayPlayer {
  constructor(rep) {
    this.rep = rep;
    this.m = new Match(rep.rules, { seed: rep.seed });
    this.idx = 0;
    this.keys = 0;
    this.frames = null;
    this.ok = null;
  }

  get tick() { return this.m.s.tick; }
  get done() { return this.m.s.tick >= this.rep.ticks; }

  // one step; returns the events or null at the end
  step() {
    if (this.done) return null;
    const t = this.m.s.tick + 1, inp = this.rep.inputs;
    while (this.idx < inp.length && inp[this.idx] <= t) { this.keys = inp[this.idx + 1]; this.idx += 2; }
    return this.m.step(this.keys & 7, (this.keys >> 3) & 7);
  }

  // Simulate the whole replay once: snapshots for seeking and the fingerprint check.
  index() {
    if (this.frames) return this.ok;
    const save = this.m.getState();
    const idx = this.idx, keys = this.keys;
    this.restart();
    this.frames = [];
    while (!this.done) {
      if (this.m.s.tick % KEY_EVERY === 0) this.frames.push({ tick: this.m.s.tick, st: this.m.getState(), idx: this.idx, keys: this.keys });
      this.step();
    }
    this.ok = this.m.hash() === (this.rep.hash >>> 0);
    this.m.setState(save);
    this.idx = idx; this.keys = keys;
    return this.ok;
  }

  restart() {
    this.m = new Match(this.rep.rules, { seed: this.rep.seed });
    this.idx = 0; this.keys = 0;
  }

  // jump to a tick (without events)
  seek(tick) {
    tick = Math.max(0, Math.min(this.rep.ticks, tick | 0));
    if (!this.frames) this.index();
    let f = null;
    for (const k of this.frames) { if (k.tick <= tick) f = k; else break; }
    if (f && (f.tick > this.m.s.tick || tick < this.m.s.tick)) {
      this.m.setState(f.st);
      this.idx = f.idx; this.keys = f.keys;
    } else if (!f || tick < this.m.s.tick) this.restart();
    while (this.m.s.tick < tick) this.step();
  }
}

// ---------- text form for copying and pasting ----------
// "WB1." + base64url of the deflated JSON (plain JSON when the browser cannot compress).
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeReplay(rep) {
  const json = new TextEncoder().encode(JSON.stringify(rep));
  if (typeof CompressionStream === 'function') {
    try { return 'WB1.' + b64(await pipe(json, new CompressionStream('deflate-raw'))); } catch { /* plain below */ }
  }
  return 'WB1J.' + b64(json);
}

const fail = (msg) => Object.assign(new Error(msg), { wb: true });

export async function decodeReplay(text) {
  const t = String(text || '').trim().replace(/\s+/g, '');
  if (t.length > 3_000_000) throw fail('Der Text ist zu lang für eine Wiederholung.');
  let json;
  try {
    if (t.startsWith('WB1.')) {
      if (typeof DecompressionStream !== 'function') throw fail('Dieser Browser kann die Wiederholung nicht entpacken.');
      const raw = await pipe(unb64(t.slice(4)), new DecompressionStream('deflate-raw'));
      if (raw.length > 8_000_000) throw fail('Die Wiederholung ist zu gross.');
      json = new TextDecoder().decode(raw);
    } else if (t.startsWith('WB1J.')) json = new TextDecoder().decode(unb64(t.slice(5)));
    else if (t.startsWith('{')) json = t;
    else throw fail('Das ist kein Wiederholungs-Code von Wabbelball.');
  } catch (e) {
    throw e.wb ? e : fail('Der Code ist unvollständig oder beschädigt.');
  }
  let r;
  try { r = JSON.parse(json); } catch { throw fail('Der Code ist unvollständig oder beschädigt.'); }
  const err = validateReplay(r);
  if (err) throw fail(err);
  return cleanReplay(r);
}
