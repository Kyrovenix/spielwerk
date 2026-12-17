// Wabbelball online über eine nachgebildete Firebase-Verbindung, in simulierter Zeit.
// Gastgeber und Gast sind KIs; jeder läuft mit dem echten Code (RoomNet, Session, Vorhersage) in
// seiner eigenen Bildschleife mit 60 Bildern pro Sekunde. Die Verbindung hat Verzögerung,
// Schwankungen, einzelne Ausreisser und kurze Aussetzer (wie schlechtes WLAN). Gemessen wird, was
// beide auf dem Bildschirm sehen (Sprünge, Hänger), ob die Tasten des Gastes im bestätigten Match
// ankommen, ob beide exakt dasselbe Match rechnen, und wie viele Daten Firebase ausliefert.
// Seit Protokoll 3 sagen beide Seiten voraus (net/peer.js): Auch der Gastgeber sieht den Gast mit
// kleinen Korrekturen, dafür sind sie auf beiden Seiten klein. Genaue Vorher-nachher-Zahlen liefert
// tests/wabbelball-netbench.mjs.
// Start:  node tests/wabbelball-online-sim.test.mjs            (dauert wenige Sekunden)
//         node tests/wabbelball-online-sim.test.mjs schlecht    (nur ein Profil, mit allen Zahlen)
const W = new URL('../games/wabbelball/', import.meta.url).href;
const only = process.argv[2] || '';

// ---------- simulierte Zeit und Zufall (jeder Lauf gleich) ----------
let vnow = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => vnow }, configurable: true, writable: true });
Date.now = () => 1_700_000_000_000 + Math.floor(vnow);
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let rnd = mulberry(1);
Math.random = mulberry(2);
Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } }, configurable: true, writable: true });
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
globalThis.clearInterval = (box) => { if (box) cancelled.add(box.id); };
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

// ---------- Verbindungen (je Richtung Browser <-> Firebase) ----------
const PROFILES = {
  gut: { base: 20, jitter: 4, spikeP: 0.01, spikeMs: 40, stallEvery: 0, stall: [0, 0], longFrameP: 0.005 },
  wackelig: { base: 30, jitter: 12, spikeP: 0.04, spikeMs: 120, stallEvery: 8, stall: [150, 500], longFrameP: 0.01 },
  schlecht: { base: 45, jitter: 25, spikeP: 0.08, spikeMs: 200, stallEvery: 5, stall: [200, 900], longFrameP: 0.02 },
};
const OVERHEAD = 110; // Hülle, Pfad, WebSocket und TLS pro Nachricht (Schätzung)

function makeHub(prof, total) {
  const members = new Map();
  const traffic = { writes: { host: 0, guest: 0 }, down: { host: 0, guest: 0 }, up: { host: 0, guest: 0 } };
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
        // like shared/backend.js: whoever creates the room is its host (the room says so, not the presence)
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
              traffic.writes[who]++; traffic.up[who] += wire;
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
const { Match } = await import(W + 'core/match.js');
const { AIController } = await import(W + 'core/ai.js');
const { TICK_RATE } = await import(W + 'core/constants.js');

// one match: host with a good connection, guest with the given one
async function simulate(guestProfile, seconds, seed) {
  vnow = 0; heap.length = 0; cancelled.clear(); rnd = mulberry(seed * 7919 + 13); Math.random = mulberry(seed * 104729 + 7);
  const prof = { host: PROFILES.gut, guest: PROFILES[guestProfile] };
  const total = seconds * 1000;
  const hub = makeHub(prof, total + 10000);
  globalThis.window = { spielwerk: hub };
  const { RoomNet } = await import(W + 'net/room.js');
  const rec = { truth: [], authIn: [], guestIn: [], gFrames: [], hFrames: [] };
  const app = (who) => {
    const a = {
      data: { player: { name: who, color: who === 'host' ? 'red' : 'blue', skin: 'classic', map: 'classic', ball: 'classic' }, last: { online: { mode: 'standard' } } },
      store: { save() {} }, audio: { play() {} }, toast() {}, input: { bits: () => 0 },
      startOnline(o) {
        this.online = o;
        this.ses = new Session({ driver: o.driver, map: 'classic', ball: 'classic', cos: o.game.cos, me: o.side, sfx: () => {}, particles: null, calm: false, names: true, onEvent: () => {} });
      },
      finishOnline(o) { this.finished = o; }, abandonOnline(t) { this.abandoned = t; }, forfeitOnline(o) { this.forfeit = o; }, netState() {},
      frame(dt) {
        if (this.ses) {
          this.ses.frame(dt);
          const v = this.ses.view, m = this.ses.m;
          (who === 'host' ? rec.hFrames : rec.gFrames).push([vnow, m.s.tick - 1 + this.ses.stepper.alpha, v.blobs[0].x, v.blobs[0].y, v.blobs[1].x, v.blobs[1].y, v.ball.x, v.ball.y]);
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
  for (let i = 0; i < 5; i++) await step();
  H.net.start();
  for (let i = 0; i < 10; i++) await step();
  if (!H.ses || !G.ses) throw new Error('Match nicht gestartet');
  const hostAi = new AIController(0, { skill: 2.5, seed: seed + 1, budgetMs: Infinity });
  const guestAi = new AIController(1, { skill: 2.5, seed: seed + 2, budgetMs: Infinity });
  H.input.bits = () => hostAi.input(H.online.driver.m) & 7;
  G.input.bits = () => { const m = G.online.driver.m, k = guestAi.input(m) & 7; rec.guestIn[m.s.tick + 1] = k; return k; };
  hub.startNet();
  const t0 = vnow;
  const loop = (a, p) => {
    let last = vnow;
    const f = () => {
      const dt = (vnow - last) / 1000; last = vnow;
      a.frame(dt);
      let next = 1000 / 60 + (rnd() - 0.5) * 2;
      if (rnd() < p.longFrameP) next += 50 * rnd(); // the browser is busy for a moment
      if (vnow - t0 < total) at(vnow + next, f);
    };
    at(vnow + 1000 / 60, f);
  };
  loop(H, prof.host); loop(G, prof.guest);
  while (vnow - t0 < total) { runUntil(vnow + 50); await settle(); }
  const dur = (vnow - t0) / 1000, perMin = (x) => x / (dur / 60);
  // the confirmed match (identical on both sides): positions per step and the keys the guest's side used
  {
    const rp = H.net.peer.replay({ title: 'sim' });
    const m = new Match(rp.rules, { seed: rp.seed });
    let k = 0, keys = 0;
    for (let t = 1; t <= H.net.peer.C; t++) {
      while (k < rp.inputs.length && rp.inputs[k] <= t) { keys = rp.inputs[k + 1]; k += 2; }
      m.step(keys & 7, (keys >> 3) & 7);
      rec.truth[t] = [m.p.blobs[0].x, m.p.blobs[0].y, m.p.blobs[1].x, m.p.blobs[1].y, m.p.ball.x, m.p.ball.y];
      rec.authIn[t] = (keys >> 3) & 7;
    }
  }

  // the guest's picture: jumps beyond what an object can move in a frame (resets excluded)
  const jumps = (frames, i, vx, vy) => {
    let n15 = 0, n40 = 0;
    for (let k = 1; k < frames.length; k++) {
      const F = frames[k], P = frames[k - 1], d = Math.max(0.2, F[1] - P[1]);
      const e = Math.hypot(Math.max(0, Math.abs(F[i] - P[i]) - vx * d), Math.max(0, Math.abs(F[i + 1] - P[i + 1]) - vy * d));
      if (e > 150) continue;
      if (e > 15) n15++; if (e > 40) n40++;
    }
    return { over15: perMin(n15), over40: perMin(n40) };
  };
  // the guest's clock: frames in which the shown game time did not follow the real time (after the
  // first two seconds of the countdown, in which the guest takes up its lead)
  let hitches = 0;
  for (let k = 1; k < rec.gFrames.length; k++) {
    const F = rec.gFrames[k], P = rec.gFrames[k - 1];
    if (F[0] - rec.gFrames[0][0] > 2000 && Math.abs((F[1] - P[1]) - ((F[0] - P[0]) / 1000) * TICK_RATE) > 0.6) hitches++;
  }
  // the guest's keys at the host: every change that the host never used is lost
  const runs = (arr) => { const out = []; let last = -1; for (let t = 1; t < arr.length; t++) { const v = arr[t]; if (v === undefined || v === last) continue; out.push([t, v]); last = v; } return out; };
  const gr = runs(rec.guestIn), ar = runs(rec.authIn);
  let lost = 0, j = 0;
  for (const [t, v] of gr) {
    if (t > rec.truth.length - 200) break;
    while (j < ar.length && ar[j][0] < t - 2) j++;
    let k = j; while (k < ar.length && ar[k][0] <= t + 120 && ar[k][1] !== v) k++;
    if (k < ar.length && ar[k][0] <= t + 120) j = k + 1; else lost++;
  }
  const mbh = (b) => (b / dur) * 3600 / 1e6;
  const tr = hub.traffic;
  return {
    seconds: dur, score: H.online.driver.m.s.score.join(':'),
    mbh: mbh(tr.down.host + tr.down.guest), mbhEcho: mbh(tr.down.host + tr.down.guest + tr.up.host + tr.up.guest),
    writes: [tr.writes.host / dur, tr.writes.guest / dur],
    hitches: perMin(hitches),
    hostBlob: jumps(rec.gFrames, 2, 4.5, 16), ownBlob: jumps(rec.gFrames, 4, 4.5, 16), ball: jumps(rec.gFrames, 6, 26, 26),
    hostView: jumps(rec.hFrames, 4, 4.5, 16), hostOwn: jumps(rec.hFrames, 2, 4.5, 16),
    lost, keyChanges: gr.length, mismatches: G.net.client.mismatches,
  };
}

// ---------- Tests ----------
let pass = 0, fail = 0;
const results = [];
const ok = (c, msg) => { if (!c) throw new Error(msg); };
const f1 = (x) => x.toFixed(1);
for (const [name, seed] of [['gut', 7], ['wackelig', 8], ['schlecht', 9]]) {
  if (only && name !== only) continue;
  const label = `Online-Simulation, Verbindung des Gastes ${name} (60 s)`;
  try {
    const r = await simulate(name, 60, seed);
    if (only) console.log(JSON.stringify(r, null, 1));
    ok(r.mismatches === 0, `Gast und Gastgeber rechnen verschieden (${r.mismatches} Fingerabdrücke)`);
    ok(r.lost === 0, `${r.lost} Tastenwechsel des Gastes gingen verloren`);
    // Protokoll 3: jeder Tastenwechsel geht sofort raus (KI wechselt sehr oft), sonst alle 150 ms
    ok(r.mbh < 60, `zu viele Daten: ${f1(r.mbh)} MB pro Stunde`);
    ok(r.writes[0] < 22 && r.writes[1] < 22, `zu viele Updates: ${r.writes.map(f1).join(' / ')} pro Sekunde`);
    ok(r.hitches < 10, `Spieltakt des Gastes hakt ${f1(r.hitches)} Mal pro Minute`);
    ok(r.hostBlob.over40 < 15 && r.ball.over40 < 5, `Sprünge beim Gast: Gastgeber ${f1(r.hostBlob.over40)}, Ball ${f1(r.ball.over40)} pro Minute über 40 Pixel`);
    ok(r.hostView.over40 < 15, `Sprünge beim Gastgeber: Gast ${f1(r.hostView.over40)} pro Minute über 40 Pixel`);
    // eigene Tasten werden nie verschoben: die eigene Figur springt auf keiner Seite
    ok(r.ownBlob.over15 < 5 && r.hostOwn.over15 < 5, `eigene Figur springt: Gast ${f1(r.ownBlob.over15)}, Gastgeber ${f1(r.hostOwn.over15)} Mal pro Minute`);
    pass++;
    results.push(`  ok    ${label} (${f1(r.mbh)} MB/h, ${r.writes.map(f1).join(' / ')} Updates/s, Hänger ${f1(r.hitches)}/min, Sprünge > 40 px beim Gast: Gastgeber ${f1(r.hostBlob.over40)}/min, Ball ${f1(r.ball.over40)}/min, beim Gastgeber: Gast ${f1(r.hostView.over40)}/min, ${r.keyChanges} Tastenwechsel, Stand ${r.score})`);
  } catch (e) { fail++; results.push(`  FAIL  ${label}: ${e.stack || e.message}`); }
}
console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exitCode = fail ? 1 : 0;
process.exit();
