// Career: six chapters of events, generated the same way for everyone.
import { TRACKS, ENVS } from './tracks.js';
import { CARS } from './cars.js';
import { rngKit } from '../util.js';

export const CHAPTERS = [
  { id: 1, name: 'Strassenstart', sub: 'Die ersten Rennen in der Klasse D', cls: ['D'], need: 0, n: 12, rival: 'Kestrel', prize: 'kz-senka', color: '#9aa4b2' },
  { id: 2, name: 'Aufsteiger', sub: 'Klasse D und C, erste Polizeieinsätze', cls: ['D', 'C', 'C'], need: 18, n: 13, rival: 'Mako_77', prize: 'ha-merrow', color: '#45c46a' },
  { id: 3, name: 'Die Liga', sub: 'Klasse C und B, Eliminierung und Infiziert', cls: ['C', 'B', 'B'], need: 42, n: 14, rival: 'NightVex', prize: 'kz-ginga', color: '#3a8dff' },
  { id: 4, name: 'Profiszene', sub: 'Klasse B und A, harte Duelle', cls: ['B', 'A', 'A'], need: 72, n: 14, rival: 'Zorya', prize: 'nv-polar', color: '#b05bff' },
  { id: 5, name: 'Elite', sub: 'Klasse A und S, Nachtjagden', cls: ['A', 'S', 'S'], need: 106, n: 14, rival: 'Blitzwerk', prize: 'au-fenice', color: '#ff9f1c' },
  { id: 6, name: 'Overdrive', sub: 'Nur Klasse S: das Finale', cls: ['S'], need: 144, n: 12, rival: 'Phantom', prize: 'or-x1', color: '#ff3b1f' },
];

const MODE_MIX = ['classic', 'classic', 'classic', 'elimination', 'knockdown', 'classic', 'timeattack', 'infected', 'escape', 'classic', 'drift', 'pursuit', 'classic', 'elimination'];
const CLASS_IDX = { D: 0, C: 1, B: 2, A: 3, S: 4 };
const BASE_CR = [2600, 4200, 6400, 9400, 13500];
const RANK_LIMIT = { D: [900, 1700], C: [1500, 2500], B: [2300, 3400], A: [3200, 4400], S: [4200, 5600] };
// reference speed for time stars (m/s average) per class
export const REF_SPEED = { D: 64, C: 70, B: 76, A: 82, S: 88 };

function build() {
  const out = [];
  for (const ch of CHAPTERS) {
    const r = rngKit('career-' + ch.id);
    const tracks = r.shuffle([...TRACKS]);
    for (let k = 0; k < ch.n; k++) {
      const last = k === ch.n - 1;
      const cls = last ? ch.cls[ch.cls.length - 1] : ch.cls[Math.min(ch.cls.length - 1, Math.floor(k / ch.n * ch.cls.length))];
      let mode = last ? 'duel' : MODE_MIX[(k + ch.id * 3) % MODE_MIX.length];
      if (ch.id === 1 && k < 3) mode = 'classic';
      const t = tracks[k % tracks.length];
      if ((mode === 'escape' || mode === 'pursuit') && t.type !== 'sprint') { const sp = tracks.find((x) => x.type === 'sprint' && x !== t); if (sp) Object.assign(t, {}); }
      const track = (mode === 'escape' || mode === 'pursuit') ? tracks.filter((x) => x.type === 'sprint')[k % 3] : mode === 'knockdown' || mode === 'drift' ? tracks.filter((x) => x.type === 'circuit')[k % 4] : t;
      const lim = RANK_LIMIT[cls];
      const prog = k / (ch.n - 1);
      const rankLimit = Math.round((lim[0] + (lim[1] - lim[0]) * (0.35 + prog * 0.65)) / 10) * 10;
      const pool = CARS.filter((c) => c.cls === cls && c.id !== ch.prize);
      const bpCar = last ? ch.prize : pool[Math.floor(r.r() * pool.length)].id;
      const ci = CLASS_IDX[cls];
      out.push({
        id: `c${ch.id}-${String(k + 1).padStart(2, '0')}`, chapter: ch.id, n: k + 1, mode, trackId: track.id, cls, rankLimit,
        laps: track.type === 'circuit' ? (mode === 'classic' && r.chance(0.3) ? 1 : track.laps) : 1,
        difficulty: last ? 'schwer' : prog < 0.3 ? 'leicht' : prog < 0.75 ? 'normal' : 'schwer',
        bots: mode === 'duel' ? 1 : mode === 'pursuit' ? 3 : mode === 'escape' || mode === 'timeattack' ? 0 : 7,
        traffic: mode === 'escape' || mode === 'pursuit' || r.chance(0.2),
        rival: last ? ch.rival : null,
        reward: { credits: Math.round(BASE_CR[ci] * (1 + prog * 0.6) / 100) * 100, bp: { car: bpCar, n: last ? 6 : 1 + Math.floor(r.r() * 3) }, tokens: last ? 60 : 10 + ci * 3, parts: k % 4 === 3 ? 1 : 0 },
        night: ENVS[track.env].time === 'night',
      });
    }
  }
  return out;
}
export const EVENTS = build();
export const eventById = (id) => EVENTS.find((e) => e.id === id) || null;
export const chapterEvents = (ch) => EVENTS.filter((e) => e.chapter === ch);

// stars for a result of one player in an event
export function starsFor(ev, res, trackLen) {
  const p = res.place, total = res.total;
  switch (ev.mode) {
    case 'classic': case 'elimination': case 'infected': return p === 1 ? 3 : p <= 2 ? 2 : p <= 3 ? 1 : 0;
    case 'duel': return p === 1 ? 3 : 0;
    case 'knockdown': { const k = res.st.kd; const b = [3, 6, 10].map((x) => Math.round(x * (1 + CLASS_IDX[ev.cls] * 0.1))); return k >= b[2] ? 3 : k >= b[1] ? 2 : k >= b[0] ? 1 : 0; }
    case 'timeattack': { const t = res.time; if (!t) return 0; const ref = timeTargets(ev, trackLen); return t <= ref[2] ? 3 : t <= ref[1] ? 2 : t <= ref[0] ? 1 : 0; }
    case 'drift': { const s = res.driftScore; const b = driftTargets(ev); return s >= b[2] ? 3 : s >= b[1] ? 2 : s >= b[0] ? 1 : 0; }
    case 'escape': return res.busted ? 0 : res.st.takedowns >= 2 || res.st.kd >= 2 ? 3 : res.st.wrecked <= 1 ? 2 : 1;
    case 'pursuit': return Math.min(3, res.takedowns || 0);
  }
  return p <= 3 ? 1 : 0;
}
export function timeTargets(ev, len) { const total = len * (ev.laps || 1); const v = REF_SPEED[ev.cls]; return [total / (v * 0.86), total / v, total / (v * 1.08)]; }
export function driftTargets(ev) { const k = 1 + CLASS_IDX[ev.cls] * 0.15; return [9000 * k, 18000 * k, 30000 * k].map((x) => Math.round(x / 500) * 500); }
export function goalText(ev, len) {
  switch (ev.mode) {
    case 'knockdown': { const b = [3, 6, 10].map((x) => Math.round(x * (1 + CLASS_IDX[ev.cls] * 0.1))); return `★ ${b[0]} · ★★ ${b[1]} · ★★★ ${b[2]} Knockdowns`; }
    case 'timeattack': { const t = timeTargets(ev, len).map((x) => fmtS(x)); return `★ ${t[0]} · ★★ ${t[1]} · ★★★ ${t[2]}`; }
    case 'drift': { const b = driftTargets(ev); return `★ ${b[0].toLocaleString('de-CH')} · ★★ ${b[1].toLocaleString('de-CH')} · ★★★ ${b[2].toLocaleString('de-CH')} Punkte`; }
    case 'escape': return '★ entkommen · ★★ höchstens 1 Crash · ★★★ 2 Streifen ausschalten';
    case 'pursuit': return '★ pro festgenommenem Raser';
    case 'duel': return '★★★ Duell gewinnen';
    default: return '★ Top 3 · ★★ Top 2 · ★★★ Sieg';
  }
}
const fmtS = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
