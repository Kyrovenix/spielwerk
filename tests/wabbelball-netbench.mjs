// Messung: Wie genau sehen Gastgeber und Gast online, was wirklich passiert?
// Läuft mit dem echten Code (RoomNet, Session, Vorhersage) über eine nachgebildete Firebase-Verbindung
// in simulierter Zeit, mit 60 Bildern pro Sekunde auf beiden Seiten. Danach wird das Match aus den
// bestätigten Tasten beider Seiten exakt nachgerechnet ("Wahrheit") und mit dem verglichen, was jede
// Seite in jedem Bild gezeigt hat.
//
//   node tests/wabbelball-netbench.mjs                       neue Version, alle Profile, schnelle A-D-Wechsel
//   node tests/wabbelball-netbench.mjs --dir <pfad>/games/wabbelball   eine andere Version (z. B. das Backup)
//   Optionen: --profile gut|wackelig|schlecht  --input ad|ai  --secs 60  --seed 1  --json
//
// Gemessen (je Seite, in Spielfeld-Einheiten; das Feld ist 800 breit, auf einem 1600 px breiten
// Bildschirm ist eine Einheit also 2 px):
//   fremde Figur  Abweichung der gezeigten Figur des Gegners von ihrer echten Position im selben Spielschritt
//   eigene Figur  dasselbe für die eigene Figur (zeigt, ob eigene Tasten verschoben wurden)
//   Ball          dasselbe für den Ball
//   Sprünge       Bilder, in denen die fremde Figur weiter springt, als sie laufen kann (> 15 und > 40 Einheiten)
//   Daten         MB pro Stunde, die Firebase an beide Spieler ausliefert, und Updates pro Sekunde
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DIR = opt('dir', new URL('../games/wabbelball/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const W = pathToFileURL(resolve(DIR) + '/').href;
const PROFILE = opt('profile', 'all'), INPUT = opt('input', 'ad'), SECS = +opt('secs', 60), SEED = +opt('seed', 1), JSON_OUT = args.includes('--json');
// frames per second of the host and the guest (different screens: 30, 60, 144 Hz)
const FPS = { host: +opt('fpsHost', 60), guest: +opt('fpsGuest', 60) };

// ---------- simulierte Zeit und Zufall (jeder Lauf gleich) ----------
let vnow = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => vnow }, configurable: true, writable: true });
Date.now = () => 1_700_000_000_000 + Math.floor(vnow);
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let rnd = mulberry(1);
Math.random = mulberry(2);
Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } }, configurable: true, writable: true });
globalThis.sessionStorage = { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); } };
const expo = (mean) => -Math.log(1 - rnd()) * mean;

const heap = [];
let evSeq = 0;
const less = (a, b) => a.at < b.at || (a.at === b.at && a.seq < b.seq);
function hpush(e) { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } }
function hpop() { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; }
const cancelled = new Set();
const at = (t, fn) => { const e = { at: t, seq: evSeq++, fn }; hpush(e); return e.seq; };
function runUntil(t) {
  while (heap.length && heap[0].at <= t) { const e = hpop(); if (cancelled.has(e.seq)) { cancelled.delete(e.seq); continue; } vnow = Math.max(vnow, e.at); e.fn(); }
  vnow = Math.max(vnow, t);
}
globalThis.setTimeout = (fn, ms = 0, ...a) => at(vnow + Math.max(0, +ms || 0), () => fn(...a));
globalThis.clearTimeout = (id) => { if (id != null) cancelled.add(id); };
globalThis.setInterval = (fn, ms) => { const box = { id: 0 }; const run = () => { box.id = at(vnow + ms, run); fn(); }; box.id = at(vnow + ms, run); return box; };
globalThis.clearInterval = (box) => { if (box && typeof box === 'object') cancelled.add(box.id); else if (box != null) cancelled.add(box); };
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

// ---------- Verbindungen (je Richtung Browser <-> Firebase), wie tests/wabbelball-online-sim.test.mjs ----------
const PROFILES = {
  gut: { base: 20, jitter: 4, spikeP: 0.01, spikeMs: 40, stallEvery: 0, stall: [0, 0], longFrameP: 0.005 },
  wackelig: { base: 30, jitter: 12, spikeP: 0.04, spikeMs: 120, stallEvery: 8, stall: [150, 500], longFrameP: 0.01 },
  schlecht: { base: 45, jitter: 25, spikeP: 0.08, spikeMs: 200, stallEvery: 5, stall: [200, 900], longFrameP: 0.02 },
};
const OVERHEAD = 110;

function makeHub(prof, total) {
  const members = new Map();
  const traffic = { writes: { host: 0, guest: 0 }, down: { host: 0, guest: 0 } };
  const conn = {};
  for (const who of ['host', 'guest']) {
    const p = prof[who], st = [];
    if (p.stallEvery) { let t = 3000 + expo(p.stallEvery * 1000); while (t < total) { const d = p.stall[0] + rnd() * (p.stall[1] - p.stall[0]); st.push([t, t + d]); t += d + expo(p.stallEvery * 1000); } }
    conn[who] = { up: 0, down: 0, stalls: st };
  }
  const stalled = (c, t) => { for (const [a, b] of c.stalls) if (t >= a && t < b) return b; return t; };
  let net = false, n = 0;
  return {
    traffic, startNet() { net = true; },
    async use(what) {
      if (what === 'user') return { isOwner: async () => false };
      return {
        async join(room, { create = false } = {}) {
          const peer = `p${++n}abcdefgh`;
          const me = { peer, who: null, view: new Map([[peer, null]]), cbs: new Set(), room, timer: null, last: null, host: !!create };
          for (const o of members.values()) if (o.room === room) { me.view.set(o.peer, o.latest ?? null); o.view.set(peer, null); }
          members.set(peer, me);
          const notify = (m) => { if (m.timer != null) return; m.timer = setTimeout(() => { m.timer = null; for (const cb of [...m.cbs]) cb(); }, 0); };
          for (const o of members.values()) if (o.room === room) notify(o);
          return {
            me,
            async presence(st) {
              const s = JSON.stringify(st ?? null);
              if (s === me.last) return;
              me.last = s; me.latest = JSON.parse(s); me.view.set(peer, me.latest); notify(me);
              const who = me.who || 'host', wire = JSON.stringify(s).length + OVERHEAD;
              traffic.writes[who]++;
              for (const o of members.values()) {
                if (o === me || o.room !== room) continue;
                const deliver = () => { o.view.set(peer, JSON.parse(s)); traffic.down[o.who] += wire; notify(o); };
                if (!net) { deliver(); continue; }
                const pu = prof[who], pd = prof[o.who], cu = conn[who], cd = conn[o.who];
                let ts = stalled(cu, vnow + pu.base + expo(pu.jitter) + (rnd() < pu.spikeP ? rnd() * pu.spikeMs : 0));
                ts = cu.up = Math.max(ts, cu.up + 0.05);
                let td = stalled(cd, ts + pd.base + expo(pd.jitter) + (rnd() < pd.spikeP ? rnd() * pd.spikeMs : 0));
                td = cd.down = Math.max(td, cd.down + 0.05);
                at(td, deliver);
              }
            },
            peers() { return [...me.view].map(([p, pr]) => ({ peer: p, presence: pr, sameTab: p === peer, host: !!members.get(p)?.host })); },
            onPeers(cb) { me.cbs.add(cb); return () => me.cbs.delete(cb); },
            onGone() { return () => {}; },
            connected() { return true; },
            async leave() { members.delete(peer); for (const o of members.values()) { o.view.delete(peer); notify(o); } },
          };
        },
      };
    },
  };
}

const { Session } = await import(W + 'game/session.js');
const { AIController } = await import(W + 'core/ai.js');
const { Match } = await import(W + 'core/match.js');
const { TICK_RATE, IN_LEFT, IN_RIGHT, IN_UP } = await import(W + 'core/constants.js');

// a human who runs left and right as fast as possible (100 to 200 ms per direction), sometimes jumps
function adPlayer(seed) {
  const r = mulberry(seed);
  let dir = IN_LEFT, until = 0, jumpUntil = 0;
  return () => {
    if (vnow >= until) { dir = dir === IN_LEFT ? IN_RIGHT : IN_LEFT; until = vnow + 100 + r() * 100; if (r() < 0.15) jumpUntil = vnow + 120 + r() * 200; }
    return dir | (vnow < jumpUntil ? IN_UP : 0);
  };
}

async function simulate(profileName, seconds, seed, input) {
  vnow = 0; heap.length = 0; cancelled.clear(); rnd = mulberry(seed * 7919 + 13); Math.random = mulberry(seed * 104729 + 7);
  const prof = { host: PROFILES[profileName], guest: PROFILES[profileName] };
  const total = seconds * 1000;
  const hub = makeHub(prof, total + 10000);
  globalThis.window = { spielwerk: hub };
  const { RoomNet } = await import(W + 'net/room.js');
  const frames = { host: [], guest: [] };
  const app = (who) => {
    const a = {
      data: { player: { name: who, color: who === 'host' ? 'red' : 'blue', skin: 'classic', map: 'classic', ball: 'classic' }, last: { online: { mode: 'standard' } } },
      store: { save() {} }, audio: { play() {} }, toast() {}, input: { bits: () => 0 },
      startOnline(o) { this.online = o; this.ses = new Session({ driver: o.driver, map: 'classic', ball: 'classic', cos: o.game.cos, me: o.side, sfx: () => {}, particles: null, calm: false, names: true, onEvent: () => {} }); },
      finishOnline(o) { this.finished = o; }, abandonOnline(t) { this.abandoned = t; }, forfeitOnline(o) { this.forfeit = o; }, netState() {},
      frame(dt) {
        if (this.ses) {
          this.ses.frame(dt);
          const v = this.ses.view, m = this.ses.m;
          frames[who].push([vnow, m.s.tick - 1 + this.ses.stepper.alpha, v.blobs[0].x, v.blobs[0].y, v.blobs[1].x, v.blobs[1].y, v.ball.x, v.ball.y]);
        }
        this.net.frame(dt);
      },
    };
    a.net = new RoomNet(a);
    return a;
  };
  const H = app('host'), G = app('guest');
  const step = async () => { runUntil(vnow + 5); await settle(); };
  await H.net.create(); await step(); H.net.lobby.me.who = 'host';
  await G.net.join(H.net.code); await step(); G.net.lobby.me.who = 'guest';
  for (let i = 0; i < 5; i++) await step();
  G.net.setReady(true);
  hub.startNet();
  // a few seconds in the lobby (round trip measurement), then the match
  const lobbyLoop = (a) => { const f = () => { a.net.frame(1 / 60); if (!a.ses) at(vnow + 1000 / 60, f); }; at(vnow + 1000 / 60, f); };
  lobbyLoop(H); lobbyLoop(G);
  for (let i = 0; i < 400; i++) await step();
  H.net.start();
  for (let i = 0; i < 200 && !(H.ses && G.ses); i++) await step();
  if (!H.ses || !G.ses) throw new Error('Match nicht gestartet');
  if (input === 'ai') {
    const ha = new AIController(0, { skill: 2.5, seed: seed + 1, budgetMs: Infinity }), ga = new AIController(1, { skill: 2.5, seed: seed + 2, budgetMs: Infinity });
    H.input.bits = () => ha.input(H.online.driver.m) & 7;
    G.input.bits = () => ga.input(G.online.driver.m) & 7;
  } else {
    const ha = adPlayer(seed * 31 + 1), ga = adPlayer(seed * 31 + 2);
    H.input.bits = ha; G.input.bits = ga;
  }
  const t0 = vnow;
  const loop = (a, p, fps) => {
    let last = vnow;
    const f = () => {
      const dt = (vnow - last) / 1000; last = vnow;
      a.frame(dt);
      let next = 1000 / fps + (rnd() - 0.5) * 2;
      if (rnd() < p.longFrameP) next += 50 * rnd();
      if (vnow - t0 < total) at(vnow + next, f);
    };
    at(vnow + 1000 / 60, f);
  };
  loop(H, prof.host, FPS.host); loop(G, prof.guest, FPS.guest);
  while (vnow - t0 < total) { runUntil(vnow + 50); await settle(); }
  // a moment for the last messages, so both confirm as much as possible
  for (let i = 0; i < 40; i++) { runUntil(vnow + 50); await settle(); }
  const dur = (vnow - t0) / 1000;

  // the truth: the match from the keys the host confirmed (replay), step by step
  const hn = H.net, gn = G.net;
  const rep = (hn.peer || hn.auth).replay({ title: 'bench' });
  const truth = [];
  const m = new Match(rep.rules, { seed: rep.seed });
  const inp = rep.inputs;
  let k = 0, keys = 0;
  const pos = () => [m.p.blobs[0].x, m.p.blobs[0].y, m.p.blobs[1].x, m.p.blobs[1].y, m.p.ball.x, m.p.ball.y];
  truth[0] = pos();
  const lastTick = rep.ticks || Math.max(...frames.host.map((f) => Math.floor(f[1]) + 1));
  for (let t = 1; t <= lastTick; t++) {
    while (k < inp.length && inp[k] <= t) { keys = inp[k + 1]; k += 2; }
    m.step(keys & 7, (keys >> 3) & 7);
    truth[t] = pos();
  }
  const T = truth.length - 1;
  // how far each side's picture was from the truth
  const view = (fr, who) => {
    const remote = who === 'host' ? 1 : 0, own = 1 - remote;
    const err = { remote: [], own: [], ball: [] };
    let j15 = 0, j40 = 0, n = 0;
    for (let i = 0; i < fr.length; i++) {
      const f = fr[i], s = f[1];
      if (f[0] - t0 < 3000 || s < 1 || s >= T) continue;
      const a = Math.floor(s), w = s - a, A = truth[a], B = truth[a + 1];
      if (!A || !B) continue;
      const tx = (j) => A[j] + (B[j] - A[j]) * w;
      const e = (j) => Math.hypot(f[2 + j] - tx(j), f[3 + j] - tx(j + 1));
      // steps in which the truth itself jumps (new serve, new set) are left out
      const leap = (j, lim) => Math.abs(B[j] - A[j]) > lim || Math.abs(B[j + 1] - A[j + 1]) > lim;
      if (!leap(remote * 2, 60)) err.remote.push(e(remote * 2));
      if (!leap(own * 2, 60)) err.own.push(e(own * 2));
      if (!leap(4, 120)) err.ball.push(e(4));
      n++;
      if (i > 0) {
        const P = fr[i - 1], d = Math.max(0.2, f[1] - P[1]);
        const ex = Math.hypot(Math.max(0, Math.abs(f[2 + remote * 2] - P[2 + remote * 2]) - 4.5 * d), Math.max(0, Math.abs(f[3 + remote * 2] - P[3 + remote * 2]) - 16 * d));
        if (ex <= 150) { if (ex > 15) j15++; if (ex > 40) j40++; }
      }
    }
    const st = (a) => { const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0; return { mean: a.reduce((x, y) => x + y, 0) / (a.length || 1), p95: q(0.95), max: s[s.length - 1] || 0 }; };
    return { frames: n, remote: st(err.remote), own: st(err.own), ball: st(err.ball), jumps15: j15 / (dur / 60), jumps40: j40 / (dur / 60) };
  };
  const tr = hub.traffic;
  const peerOf = (net) => net.peer || net.client || null;
  const delays = [peerOf(hn)?.D ?? 0, peerOf(gn)?.D ?? 0];
  return {
    profile: profileName, input, seconds: Math.round(dur), steps: T,
    host: view(frames.host, 'host'), guest: view(frames.guest, 'guest'),
    delayMs: delays.map((d) => Math.round(d * 1000 / TICK_RATE)),
    mbh: ((tr.down.host + tr.down.guest) / dur) * 3600 / 1e6,
    writes: [tr.writes.host / dur, tr.writes.guest / dur],
    rtt: Math.round(hn.rtt || 0),
    mismatches: peerOf(gn)?.mismatches ?? 0,
  };
}

const profiles = PROFILE === 'all' ? Object.keys(PROFILES) : [PROFILE];
const out = [];
for (const p of profiles) out.push(await simulate(p, SECS, SEED, INPUT));
if (JSON_OUT) console.log(JSON.stringify(out, null, 1));
else {
  const f = (x) => x.toFixed(1);
  console.log(`Version: ${DIR}\nEingabe: ${INPUT === 'ad' ? 'schnelle A-D-Wechsel (100–200 ms) beider Spieler' : 'KI gegen KI'}, ${SECS} s je Profil, Bildrate Gastgeber/Gast ${FPS.host}/${FPS.guest} Hz\n`);
  for (const r of out) {
    console.log(`Profil ${r.profile} (RTT gemessen ${r.rtt} ms, Eingabeverzögerung Gastgeber/Gast ${r.delayMs.join('/')} ms, ${f(r.mbh)} MB/h, ${r.writes.map(f).join('/')} Updates/s)`);
    for (const who of ['host', 'guest']) {
      const v = r[who];
      console.log(`  ${who === 'host' ? 'Gastgeber' : 'Gast     '}  fremde Figur Ø ${f(v.remote.mean)} · 95 % ${f(v.remote.p95)} · max ${f(v.remote.max)}   Ball Ø ${f(v.ball.mean)} · 95 % ${f(v.ball.p95)} · max ${f(v.ball.max)}   eigene Figur Ø ${f(v.own.mean)} · max ${f(v.own.max)}   Sprünge > 15: ${f(v.jumps15)}/min, > 40: ${f(v.jumps40)}/min`);
    }
  }
}
process.exit(0);
