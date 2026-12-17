// Online tests for Wabbelball: snapshot coding, authority and prediction under delay, jitter and
// lost packets, the Spielwerk room flow (with a stand-in for the room capability) and the real
// WebSocket server on localhost. Run with:  node tests/wabbelball-net.test.mjs
const W = new URL('../games/wabbelball/', import.meta.url).href;
const S = new URL('../server/wabbelball/', import.meta.url).href;

const P = await import(W + 'net/protocol.js');
const { Authority } = await import(W + 'net/authority.js');
const { PredictClient } = await import(W + 'net/client.js');
const { Match } = await import(W + 'core/match.js');
const R = await import(W + 'core/rules.js');
const { AIController } = await import(W + 'core/ai.js');
const { rng } = await import(W + 'core/rng.js');

let pass = 0, fail = 0;
const results = [];
const only = process.argv[2] || '';
async function test(name, fn) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  try { const info = await fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.stack || e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- protocol ----------
await test('Snapshot: Kodieren und Dekodieren gibt exakt denselben Zustand', () => {
  const m = new Match(R.rulesFor('standard'), { seed: 99 });
  const a = new AIController(0, { skill: 3, seed: 1, budgetMs: Infinity }), b = new AIController(1, { skill: 3, seed: 2, budgetMs: Infinity });
  for (let i = 0; i < 3000; i++) m.step(a.input(m), b.input(m));
  const json = JSON.parse(JSON.stringify(P.encodeState(m)));
  const d = P.decodeState(json);
  ok(d, 'dekodiert');
  const m2 = new Match(R.rulesFor('standard'), { seed: 99 });
  m2.setState(d);
  ok(m2.hash() === m.hash(), 'Fingerabdruck gleich');
  for (let i = 0; i < 500; i++) { m.step(1, 4); m2.step(1, 4); }
  ok(m2.hash() === m.hash(), 'auch nach 500 weiteren Schritten');
});

await test('Snapshot: kaputte oder manipulierte Daten werden abgelehnt', () => {
  const m = new Match(R.rulesFor('quick'), { seed: 5 });
  const good = P.encodeState(m);
  const bad = [
    null, [], good.slice(0, 40), good.map((v, i) => (i === 24 ? NaN : v)), good.map((v, i) => (i === 3 ? 5000 : v)),
    good.map((v, i) => (i === 1 ? 9 : v)), good.map((v, i) => (i === 40 ? [1, 2, 3] : v)), good.map((v, i) => (i === 25 ? 1e12 : v)),
  ];
  for (const b of bad) ok(P.decodeState(b) === null, `nicht abgelehnt: ${JSON.stringify(b)?.slice(0, 60)}`);
  ok(P.decodeState(good), 'gültiger Zustand angenommen');
});

await test('Tasteneingaben werden geprüft (Reihenfolge, Bereich, Länge)', () => {
  const list = P.cleanInputs([[1, 10, 4], [1, 11, 2], [2, 12, 9], [3, -1, 1], 'x', [4, 13, 1.5], [5, 14, 3], [6, 15, 7, 1]]);
  ok(JSON.stringify(list) === JSON.stringify([[1, 10, 4], [5, 14, 3]]), JSON.stringify(list));
  ok(P.cleanInputs(Array.from({ length: 100 }, (_, i) => [i, i, 1])).length === 32, 'höchstens 32');
});

await test('Raumcodes: 6 Zeichen, eindeutig lesbar, Prüfung', () => {
  const r = rng(3);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) { const c = P.newCode(r); ok(P.validCode(c), c); ok(!/[IO01]/.test(c), c); seen.add(c); }
  ok(seen.size > 1990, 'kaum Doppelte');
  ok(!P.validCode('abc') && !P.validCode('ABCDE1') && P.validCode(P.cleanCode(' k7m 2qx ')), 'Prüfung');
});

await test('Spielerdaten aus dem Netz werden bereinigt', () => {
  const p = P.cleanPlayer({ name: '<script>alert(1)</script>     sehr langer Name der zu lang ist', color: 'evil', skin: 'gold' });
  ok(!p.name.includes('<') && p.name.length <= 16 && p.color === 'blue' && p.skin === 'gold', JSON.stringify(p));
  ok(P.cleanGame({ id: 'x', seed: -1, cos: [] }) === null, 'Spiel ohne gültige Daten');
  const g = P.cleanGame({ id: 'abc', seed: 7, rules: { points: 999 }, mode: 'quick', map: 'mars', cos: [{ name: 'A' }, { name: 'B' }] });
  ok(g && g.rules.points === 99 && g.map === 'classic', JSON.stringify(g));
});

// ---------- authority and prediction over a simulated network ----------
// Both players are AIs: the host's AI plays on the authority's match, the guest's AI on its own
// predicted match. Messages travel with delay, jitter and losses.
function netMatch({ delay = 50, jitter = 20, loss = 0.05, seed = 11, mode = 'quick' }) {
  const r = rng(seed);
  const rules = R.rulesFor(mode);
  const auth = new Authority({ rules, seed });
  const cli = new PredictClient({ rules, seed, side: 1 });
  const hostAi = new AIController(0, { skill: 2.5, seed: 3, budgetMs: Infinity });
  const guestAi = new AIController(1, { skill: 2.5, seed: 4, budgetMs: Infinity });
  cli.read = () => guestAi.input(cli.m);
  cli.rtt = delay * 2;
  const toHost = [], toGuest = [];
  const send = (q, at, msg) => { if (r() >= loss) q.push({ at: at + delay + r() * jitter, msg: JSON.parse(JSON.stringify(msg)) }); };
  const dt = 1000 / 75;
  let now = 0, guestSteps = 0, mispredict = 0, compared = 0, acc = 0;
  const hostPos = new Map();
  let lastSend = -1e9;
  for (let i = 0; i < 75 * 600 && !auth.over; i++) {
    now += dt;
    // host
    auth.local(0, hostAi.input(auth.m));
    auth.step();
    hostPos.set(auth.m.s.tick, auth.m.p.blobs[1].x);
    if (auth.m.s.tick % 3 === 0) send(toGuest, now, auth.snapshot());
    // deliveries
    for (const q of [toHost, toGuest]) q.sort((a, b) => a.at - b.at);
    while (toHost.length && toHost[0].at <= now) auth.input(1, P.cleanInputs(toHost.shift().msg));
    while (toGuest.length && toGuest[0].at <= now) cli.receive(toGuest.shift().msg, now);
    // guest: like Session, steps at the speed the client asks for (a little faster or slower)
    acc += cli.speed(now);
    while (acc >= 1) { acc -= 1; cli.step(now); guestSteps++; }
    if (cli.dirty || (cli.unacked.length && now - lastSend > 50) || now - lastSend > 200) { cli.dirty = false; lastSend = now; send(toHost, now, cli.outbox()); }
    // how well does the guest know where it is itself? compare later with the host
    const t = cli.m.s.tick;
    if (hostPos.has(t - 30)) { /* filled below */ }
    cli._pos = cli._pos || new Map();
    cli._pos.set(t, cli.m.p.blobs[1].x);
  }
  for (const [t, x] of cli._pos) { const h = hostPos.get(t); if (h == null) continue; compared++; if (Math.abs(h - x) > 0.001) mispredict++; }
  // the last snapshot brings the guest to the end state of the authority
  const fin = auth.snapshot();
  cli.receive(fin, now + 1);
  cli.repredict();
  // the guest's state at the final step of the authority, rebuilt from the snapshot it received
  const check = new Match(rules, { seed });
  check.setState(P.decodeState(fin.st));
  return { auth, cli, check, mispredict, compared, steps: guestSteps };
}

await test('Online-Match bis zum Ende: Gast endet exakt im Zustand der Autorität (50 ms, ±20 ms, 5 % Verlust)', () => {
  const { auth, cli, check, mispredict, compared } = netMatch({});
  ok(auth.over, 'Match zu Ende');
  ok(check.hash() === auth.m.hash(), 'Snapshot gibt den exakten Endzustand');
  ok(cli.m.s.score.join() === auth.m.s.score.join() && cli.m.s.winner === auth.m.s.winner && cli.m.over, 'Gast zeigt dasselbe Ergebnis');
  const rate = mispredict / Math.max(1, compared);
  ok(rate < 0.2, `eigene Figur zu oft falsch vorhergesagt: ${(rate * 100).toFixed(1)} %`);
  return `Stand ${auth.m.s.score.join(':')}, eigene Position in ${(100 - rate * 100).toFixed(1)} % der Schritte exakt vorhergesagt`;
});

await test('Online unter schlechter Verbindung (150 ms, ±60 ms, 15 % Verlust) bleibt synchron', () => {
  const { auth, cli } = netMatch({ delay: 150, jitter: 60, loss: 0.15, seed: 23 });
  ok(auth.over, 'Match zu Ende');
  ok(cli.m.s.score.join() === auth.m.s.score.join() && cli.m.s.winner === auth.m.s.winner && cli.m.over, 'Gast zeigt dasselbe Ergebnis');
  return `Stand ${auth.m.s.score.join(':')}, ${cli.corrections} Korrekturen`;
});

await test('Autorität: späte Eingaben werden sofort genutzt, ferne Zukunft wird begrenzt, Wiederholungen ignoriert', () => {
  const a = new Authority({ rules: R.rulesFor('quick'), seed: 1 });
  for (let i = 0; i < 200; i++) a.step();
  a.input(1, [[1, 50, 1]]); // late
  a.step();
  ok(a.cur[1] === 1 && a.late[1] === 1, 'spät angekommene Taste gilt sofort');
  a.input(1, [[1, 999, 2]]); // same seq again
  a.input(1, [[2, 1e6, 2]]);
  ok(a.queue[1].length === 1 && a.queue[1][0][0] <= a.m.s.tick + 150, 'ferne Zukunft begrenzt, doppelte Nummer ignoriert');
});

await test('Autorität: verspätete Tasten behalten ihre Abstände, danach wieder pünktlich', () => {
  const a = new Authority({ rules: R.rulesFor('quick'), seed: 2 });
  for (let i = 0; i < 300; i++) a.step(); // step 300
  // jump for 12 steps from step 295 on: both changes come together, 6 steps late
  a.input(1, [[1, 295, 4], [2, 307, 0]]);
  const used = [];
  for (let i = 0; i < 30; i++) { a.step(); used.push(a.cur[1]); }
  ok(used[0] === 4, 'ab dem nächsten Schritt');
  ok(used.filter((k) => k === 4).length === 12, `Sprungtaste ${used.filter((k) => k === 4).length} statt 12 Schritte gehalten`);
  // far too late (more than LATE_MAX): every change still gets at least one step, in order
  a.input(1, [[3, 100, 1], [4, 101, 2], [5, 102, 0]]);
  const seen = [];
  for (let i = 0; i < 6; i++) { a.step(); seen.push(a.cur[1]); }
  ok(seen.slice(0, 3).join() === '1,2,0', `alle drei Tasten nacheinander: ${seen.join()}`);
  // after a pause the next key is used exactly at its step again
  const at = a.m.s.tick + 40;
  a.input(1, [[6, at, 2]]);
  while (a.m.s.tick < at - 1) { a.step(); ok(a.cur[1] === 0, 'noch nicht'); }
  a.step();
  ok(a.m.s.tick === at && a.cur[1] === 2, 'pünktlich');
});

// the host's message in a Spielwerk room, as net/room.js builds it
const hostMsg = (a, base, need = 0) => {
  const L = a.changesSince(base);
  const p = { T: a.m.s.tick, F: base, L: L || [], H: a.m.hash(), a: a.seq[1] };
  if (!L || need) { p.S = a.snapshot(); p.F = p.T; p.L = []; }
  return p;
};

await test('Tastenprotokoll: Gast rechnet aus Protokoll und Fingerabdruck exakt das Match des Gastgebers (80 ms, +40 ms Schwankung)', () => {
  const rules = R.rulesFor('quick'), seed = 17, r = rng(5);
  const auth = new Authority({ rules, seed });
  const cli = new PredictClient({ rules, seed, side: 1 });
  const hostAi = new AIController(0, { skill: 2.5, seed: 8, budgetMs: Infinity }), guestAi = new AIController(1, { skill: 2.5, seed: 9, budgetMs: Infinity });
  cli.read = () => guestAi.input(cli.m);
  cli.rtt = 180;
  // one stream per direction (in order, like the connection to Firebase); a presence shows only the newest message
  const pipe = () => ({ q: [], last: 0, send(at, msg) { this.last = Math.max(this.last, at + 80 + r() * 40); this.q.push({ at: this.last, msg: JSON.parse(JSON.stringify(msg)) }); }, take(now) { let m = null; while (this.q.length && this.q[0].at <= now) m = this.q.shift().msg; return m; } });
  const toHost = pipe(), toGuest = pipe();
  let now = 0, base = 0, need = 0, hostSent = -1e9, guestSent = -1e9, changed = -1, bytes = 0, n = 0;
  for (let i = 0; i < 75 * 600 && !auth.over; i++) {
    now += 1000 / 75;
    auth.local(0, hostAi.input(auth.m));
    auth.step();
    const g = toHost.take(now);
    if (g) { auth.input(1, P.cleanInputs(g.in)); if (g.b > base) { base = g.b; auth.trimLog(base); } need = g.need ? 1 : 0; }
    if (auth.changed[0] !== changed || need ? now - hostSent >= 30 : now - hostSent >= 200) {
      changed = auth.changed[0]; hostSent = now;
      const msg = hostMsg(auth, base, need);
      bytes += JSON.stringify(msg).length; n++;
      toGuest.send(now, msg);
    }
    const h = toGuest.take(now);
    if (h) cli.receiveLog(h, now);
    cli.step(now);
    if (cli.dirty || now - guestSent >= 250) { cli.dirty = false; guestSent = now; toHost.send(now, { in: cli.outbox(), k: cli.m.s.tick, b: cli.baseT, need: cli.need }); }
  }
  ok(auth.over, 'Match zu Ende');
  // the last message brings the guest exactly to the authority's end
  cli.receiveLog(hostMsg(auth, base), now + 500);
  ok(cli.mismatches === 0, `Fingerabdruck ${cli.mismatches} Mal verschieden`);
  ok(cli.baseT === auth.m.s.tick && cli.base.hash() === auth.m.hash(), 'Gast hat exakt den Endzustand');
  ok(cli.base.s.score.join() === auth.m.s.score.join() && cli.base.over, 'gleiches Ergebnis');
  const perSec = (bytes / n) * (n / (now / 1000));
  ok(perSec < 1200, `zu viele Daten vom Gastgeber: ${perSec.toFixed(0)} Zeichen pro Sekunde`);
  return `Stand ${auth.m.s.score.join(':')}, ${n} Nachrichten des Gastgebers, ${(bytes / n).toFixed(0)} Zeichen im Schnitt, ${perSec.toFixed(0)} Zeichen/s`;
});

await test('Tastenprotokoll: Lücke oder falscher Fingerabdruck → Gast fragt nach einem Snapshot und ist danach wieder exakt', () => {
  const rules = R.rulesFor('quick'), seed = 3;
  const auth = new Authority({ rules, seed });
  const cli = new PredictClient({ rules, seed, side: 1 });
  const keys = [0, 1, 1, 4, 0, 2, 2, 6, 0];
  let now = 0;
  const run = (steps) => { for (let i = 0; i < steps; i++) { now += 1000 / 75; auth.local(0, keys[(auth.m.s.tick >> 4) % keys.length]); auth.step(); } };
  run(300);
  cli.receiveLog(hostMsg(auth, 0), now);
  ok(cli.baseT === auth.m.s.tick && cli.base.hash() === auth.m.hash() && !cli.need, 'Protokoll von Anfang an');
  // something changed the guest's match (it can not happen, but if): the fingerprint shows it
  cli.base.p.ball.x += 1;
  run(20);
  cli.receiveLog(hostMsg(auth, cli.baseT), now);
  ok(cli.mismatches === 1 && cli.need === 1, 'Abweichung erkannt, Snapshot erbeten');
  run(5);
  cli.receiveLog(hostMsg(auth, cli.baseT, 1), now);
  ok(!cli.need && cli.base.hash() === auth.m.hash(), 'mit dem Snapshot wieder exakt');
  // the host no longer has the log back to the guest's step (it was trimmed): it sends a snapshot
  const old = cli.baseT;
  run(40);
  auth.trimLog(auth.m.s.tick - 5);
  const msg = hostMsg(auth, old);
  ok(msg.S && msg.L.length === 0, 'Gastgeber schickt einen Snapshot statt des Protokolls');
  cli.receiveLog(msg, now);
  ok(cli.baseT === auth.m.s.tick && cli.base.hash() === auth.m.hash(), 'wieder exakt');
  // a message whose log starts after the guest's step: ask
  run(10);
  const gap = hostMsg(auth, cli.baseT);
  gap.F = cli.baseT + 3;
  cli.receiveLog(gap, now);
  ok(cli.need === 1, 'Lücke erkannt');
});

await test('Wiederholung aus der Autorität spielt das Online-Match exakt nach', async () => {
  const { auth } = netMatch({ seed: 31 });
  const { ReplayPlayer } = await import(W + 'core/replay.js');
  const rep = auth.replay({ players: [{ name: 'A' }, { name: 'B' }] });
  const pl = new ReplayPlayer(rep);
  ok(pl.index(), 'Fingerabdruck stimmt');
});

// ---------- Spielwerk room (presence) with a stand-in for the room capability ----------
// Like shared/backend.js: a private room has seats; whoever creates it is the host (seat 0), the
// others take free seats; a full or missing room is refused. The search meets in a lobby.
function fakeRoomHub() {
  const rooms = new Map();
  let n = 0;
  const err = (code) => Object.assign(new Error(code), { code });
  return {
    sent: new Map(), // member -> [presence updates, characters]
    async use() {
      const hub = this;
      const handle = (r, peer, host, del) => {
        const me = { peer, presence: null, cbs: new Set(), host };
        r.members.set(peer, me);
        const notify = () => setTimeout(() => { for (const m of r.members.values()) for (const cb of m.cbs) cb(); }, 5);
        notify();
        return {
          seat: peer, host,
          async presence(st) {
            const s = JSON.stringify(st); if (s.length > 4096) { const e = new Error('too big'); e.code = 'invalid_argument'; throw e; }
            const key = r.name + '/' + peer;
            const c = hub.sent.get(key) || [0, 0]; c[0]++; c[1] += s.length; hub.sent.set(key, c);
            me.presence = JSON.parse(s); notify();
          },
          peers() { return [...r.members.values()].map((m) => ({ peer: m.peer, presence: m.presence, sameTab: m === me, host: m.host })); },
          onPeers(cb) { me.cbs.add(cb); return () => me.cbs.delete(cb); },
          onGone() { return () => {}; },
          async leave() { r.members.delete(peer); if (del) del(); notify(); },
        };
      };
      return {
        async join(name, { create = false, seats = 2 } = {}) {
          let r = rooms.get(name);
          if (create) {
            if (r) throw err('exists');
            r = { name, members: new Map(), seats };
            rooms.set(name, r);
            return handle(r, '0', true, () => rooms.delete(name));
          }
          if (!r) throw err('missing');
          for (let i = 1; i < r.seats; i++) if (!r.members.has(String(i))) return handle(r, String(i), false);
          throw err('full');
        },
        async lobby(game) {
          const name = 'lobby/' + game;
          const r = rooms.get(name) || { name, members: new Map(), seats: 1e9 };
          rooms.set(name, r);
          return handle(r, `p${++n}`, false);
        },
      };
    },
  };
}

function fakeApp(name, events) {
  return {
    data: { player: { name, color: name === 'Ana' ? 'blue' : 'blue', skin: 'classic', map: 'classic', ball: 'classic' }, last: { online: { mode: 'quick' } } },
    store: { save() {} }, audio: { play() {} }, toast(t) { events.push(['toast', t]); },
    input: { bits: () => 0 },
    startOnline(o) { this.online = o; events.push(['start', o.side]); },
    finishOnline(o) { events.push(['finish', o.sum?.score?.join(':')]); },
    abandonOnline(t) { events.push(['abandon', t]); },
    netState(t) { events.push(['net', t]); },
  };
}

await test('Spielwerk-Raum: Code erstellen, beitreten, bereit, Start, Tastenprotokoll, Ende (im echten Takt)', async () => {
  const hub = fakeRoomHub();
  globalThis.window = { spielwerk: hub };
  const { RoomNet } = await import(W + 'net/room.js');
  const eh = [], eg = [];
  const host = new RoomNet(fakeApp('Ana', eh)), guest = new RoomNet(fakeApp('Ben', eg));
  await host.create();
  ok(host.view === 'room' && P.validCode(host.code), 'Raum mit Code');
  await guest.join(host.code);
  await wait(30);
  ok(guest.host(), 'Gast sieht Gastgeber');
  ok(!host.lobbyInfo().canStart, 'noch nicht startbar');
  guest.setReady(true);
  await wait(30);
  ok(host.lobbyInfo().canStart, 'startbar, wenn der Gast bereit ist');
  host.start();
  await wait(30);
  ok(eh.some((e) => e[0] === 'start' && e[1] === 0) && eg.some((e) => e[0] === 'start' && e[1] === 1), 'beide gestartet');
  ok(host.app.online.game.cos[1].color !== host.app.online.game.cos[0].color, 'unterschiedliche Farben erzwungen');
  // run the match: host steps the authority, both exchange presence
  const hd = host.app.online.driver, gd = guest.app.online.driver;
  const ha = new AIController(0, { skill: 2.5, seed: 5, budgetMs: Infinity }), ga = new AIController(1, { skill: 2.5, seed: 6, budgetMs: Infinity });
  host.app.input.bits = () => ha.input(hd.m);
  gd.read = () => ga.input(gd.m);
  // 75 steps per second on a clock of its own: the guest's timing and the presence updates follow
  // the clock, so the match runs as in the browser, only faster
  const realPerf = globalThis.performance;
  let vnow = realPerf.now();
  const setClock = (v) => Object.defineProperty(globalThis, 'performance', { value: v, configurable: true, writable: true });
  setClock({ now: () => vnow });
  const before = new Map([...hub.sent].map(([k, v]) => [k, [...v]]));
  let t0 = vnow, hf, gf;
  try {
    // both keep running after the end (as in the browser) until both have counted the result
    const done = () => eh.some((e) => e[0] === 'finish') && eg.some((e) => e[0] === 'finish');
    for (let i = 0; i < 75 * 300 && !done(); i++) {
      vnow += 1000 / 75;
      hd.step();
      host.frame();
      guest.frame();
      gd.step();
      if (i % 3 === 0) await wait(0);
    }
    const secs = (vnow - t0) / 1000;
    ok(hd.m.over, 'Match zu Ende');
    ok(eh.some((e) => e[0] === 'finish') && eg.some((e) => e[0] === 'finish'), 'beide haben das Ergebnis');
    hf = eh.find((e) => e[0] === 'finish')[1]; gf = eg.find((e) => e[0] === 'finish')[1];
    ok(hf === gf, `gleiches Ergebnis ${hf} / ${gf}`);
    ok(guest.client.mismatches === 0, 'Fingerabdrücke immer gleich');
    // data: per second and per player (each update is downloaded by the other player)
    const rate = [...hub.sent].map(([k, v]) => { const b = before.get(k) || [0, 0]; return [(v[0] - b[0]) / secs, (v[1] - b[1]) / secs]; });
    // Protokoll 3: beide schicken jeden Tastenwechsel sofort (höchstens alle 20 ms), sonst alle 150 ms.
    // Die KI wechselt ihre Tasten sehr oft; Menschen kommen auf etwa 12 Updates pro Sekunde.
    for (const [n, chars] of rate) ok(n < 24 && chars < 4500, `zu viele Updates: ${n.toFixed(1)} pro Sekunde, ${chars.toFixed(0)} Zeichen pro Sekunde`);
    await host.leave(); await guest.leave();
    return `Ergebnis ${hf}, Updates pro Sekunde ${rate.map((x) => `${x[0].toFixed(1)} (${x[1].toFixed(0)} Zeichen)`).join(' / ')}`;
  } finally { setClock(realPerf); }
});

// a match between two RoomNets on a clock of its own; returns what both apps saw
async function playUntil(hub, { steps = 75 * 6, after } = {}) {
  globalThis.window = { spielwerk: hub };
  const { RoomNet } = await import(W + 'net/room.js');
  const eh = [], eg = [];
  const appOf = (name, ev) => Object.assign(fakeApp(name, ev), { forfeitOnline(o) { ev.push(['forfeit', o.why, o.winner]); } });
  const host = new RoomNet(appOf('Ana', eh)), guest = new RoomNet(appOf('Ben', eg));
  await host.create(); await guest.join(host.code); await wait(30);
  guest.setReady(true); await wait(30);
  host.start(); await wait(30);
  const realPerf = globalThis.performance;
  let vnow = realPerf.now();
  Object.defineProperty(globalThis, 'performance', { value: { now: () => vnow }, configurable: true, writable: true });
  const run = async (n, { h = true, g = true } = {}) => {
    for (let i = 0; i < n; i++) {
      vnow += 1000 / 75;
      if (h) { host.app.online.driver.step(); host.frame(); }
      if (g) { guest.frame(); guest.app.online.driver.step(); }
      if (i % 5 === 0) await wait(0);
    }
  };
  try {
    await run(steps);
    await after({ host, guest, eh, eg, run, advance: (ms) => { vnow += ms; } });
  } finally { Object.defineProperty(globalThis, 'performance', { value: realPerf, configurable: true, writable: true }); }
  for (const x of [host, guest]) { try { x.destroy(); } catch { /* gone */ } }
  return { eh, eg };
}

await test('Spielwerk-Raum: Gegner verlässt das laufende Match → sofort Sieg für den anderen, nur einmal', async () => {
  const { eh, eg } = await playUntil(fakeRoomHub(), {
    after: async ({ host, guest, run }) => {
      await guest.leave(); // in the menu: "Match verlassen"
      await wait(20);
      await run(10, { g: false });
      await run(150, { g: false }); // more frames: no second result
    },
  });
  const f = eh.filter((e) => e[0] === 'forfeit');
  ok(f.length === 1 && f[0][1] === 'left' && f[0][2] === 0, `Gastgeber gewinnt einmal: ${JSON.stringify(eh.filter((e) => e[0] !== 'net'))}`);
  ok(!eh.some((e) => e[0] === 'abandon') && !eg.some((e) => e[0] === 'forfeit'), 'kein Abbruch, der Verlassende gewinnt nicht');
  const g2 = await playUntil(fakeRoomHub(), { after: async ({ host, guest, run }) => { await host.leave(); await wait(20); await run(10, { h: false }); } });
  ok(g2.eg.some((e) => e[0] === 'forfeit' && e[1] === 'left' && e[2] === 1), 'auch der Gast gewinnt, wenn der Gastgeber geht');
});

await test('Spielwerk-Raum: Gegner verschwindet ohne Abmeldung → Countdown, dann Sieg; Rückkehr in der Frist spielt weiter', async () => {
  const { RECONNECT_MS } = await import(W + 'net/room.js');
  const { eh } = await playUntil(fakeRoomHub(), {
    after: async ({ guest, run, eh: seen }) => {
      await guest.lobby.leave(); // tab closed: the presence vanishes, no "bye"
      guest.lobby = null;
      await wait(20);
      await run(75 * 2, { g: false });
      ok(seen.some((e) => e[0] === 'net' && /Warte/.test(e[1] || '')), 'Countdown angezeigt');
      ok(!seen.some((e) => e[0] === 'forfeit'), 'noch kein Sieg während der Frist');
      await run(Math.ceil(RECONNECT_MS / (1000 / 75)) + 20, { g: false });
    },
  });
  ok(eh.some((e) => e[0] === 'forfeit' && e[1] === 'left'), 'nach der Frist gewinnt, wer geblieben ist');
  // a guest that is silent for 5 s and then sends again: no win, "wieder verbunden"
  const r = await playUntil(fakeRoomHub(), {
    after: async ({ run }) => {
      await run(75 * 5, { g: false });
      await run(75 * 3);
    },
  });
  ok(!r.eh.some((e) => e[0] === 'forfeit') && r.eh.some((e) => e[0] === 'toast' && /Wieder verbunden/.test(e[1])), `Rückkehr: weiter ohne Ergebnis ${JSON.stringify(r.eh.filter((e) => e[0] !== 'net').slice(-4))}`);
});

await test('Spielwerk-Raum: eigene Verbindung weg → kein Sieg, Match wird für niemanden gewertet', async () => {
  const { RECONNECT_MS } = await import(W + 'net/room.js');
  const { eh } = await playUntil(fakeRoomHub(), {
    after: async ({ host, run }) => {
      host.lobby.connected = () => false; // this browser lost the database
      await run(Math.ceil(RECONNECT_MS / (1000 / 75)) + 200, { g: false });
    },
  });
  ok(!eh.some((e) => e[0] === 'forfeit'), 'kein Sieg für den, dessen Verbindung weg ist');
  ok(eh.some((e) => e[0] === 'abandon'), 'Match abgebrochen');
  ok(eh.some((e) => e[0] === 'net' && /Deine Verbindung/.test(e[1] || '')), 'Meldung nennt die eigene Verbindung');
});

await test('Spielwerk-Raum: unbekannter Code, voller Raum, falsche Version', async () => {
  globalThis.window = { spielwerk: fakeRoomHub() };
  const { RoomNet } = await import(W + 'net/room.js');
  const e1 = [], e2 = [], e3 = [];
  const a = new RoomNet(fakeApp('Ana', e1)), b = new RoomNet(fakeApp('Ben', e2)), c = new RoomNet(fakeApp('Cem', e3));
  await b.join('ZZZZ'); ok(b.error.includes('ungültig'), 'falscher Code erkannt');
  await a.create(); await b.join(a.code); await wait(20); await c.join(a.code); await wait(30);
  ok(c.error.includes('voll') && c.view === 'hub', 'dritter Spieler: Raum voll');
  ok(b.host() && b.host().pr.name === 'Ana', 'Gastgeber ist, wer den Raum erstellt hat');
  // a guest that claims to be the host is still the guest (the room decides)
  b.st.role = 'host'; await b.push(true); await wait(30);
  ok(a.opponent() && !a.opponent().host && b.host()?.pr.name === 'Ana', 'Rolle aus der Präsenz zählt nicht');
  // a guest with another protocol version
  await b.leave(); await wait(20);
  const d = new RoomNet(fakeApp('Dan', []));
  await d.join(a.code);
  d.st.p = 999; await d.push(true); await wait(30);
  ok(a.error.includes('Version') || d.error.includes('Version'), 'Versionskonflikt gemeldet');
  for (const x of [a, c, d]) await x.leave();
});

await test('Spielwerk-Raum: Gegnersuche paart zwei Suchende automatisch', async () => {
  globalThis.window = { spielwerk: fakeRoomHub() };
  const { RoomNet } = await import(W + 'net/room.js');
  const e1 = [], e2 = [];
  const a = new RoomNet(fakeApp('Ana', e1)), b = new RoomNet(fakeApp('Ben', e2));
  await a.search(); await wait(10); await b.search();
  for (let i = 0; i < 60 && !(e1.some((e) => e[0] === 'start') && e2.some((e) => e[0] === 'start')); i++) { await wait(100); a.frame(); b.frame(); }
  ok(e1.some((e) => e[0] === 'start') && e2.some((e) => e[0] === 'start'), 'beide im Match');
  for (const x of [a, b]) x.destroy();
});

await test('Spielwerk-Raum: ohne Online nennt die Meldung den Grund (Anmeldung, Verbindung, nicht eingerichtet)', async () => {
  const { RoomNet } = await import(W + 'net/room.js');
  const { T } = await import(W + 'data/texts.js');
  const check = async (spielwerk) => { globalThis.window = { spielwerk }; const n = new RoomNet(fakeApp('Ana', [])); return { on: await n.init(), n }; };
  // the browser could not be signed in: the platform gives neither room nor user
  let r = await check({ async use() { return null; } });
  ok(!r.on && r.n.status === 'off' && r.n.reason === 'access' && r.n.offInfo().title === T.online.off.access.title, 'ohne Anmeldung: Hinweis auf die Anmeldung');
  ok(r.n.offInfo().steps.length === 3, 'drei Schritte zur Abhilfe');
  // access to the page, but the room does not connect
  r = await check({ async use(name) { return name === 'user' ? { isOwner: () => false } : null; } });
  ok(r.n.reason === 'conn' && r.n.offInfo().title === T.online.off.conn.title, 'mit Zugriff, aber ohne Raum: Hinweis auf die Verbindung');
  // a capability that throws counts as no connection, not as a crash
  r = await check({ use() { throw new Error('boom'); } });
  ok(r.n.status === 'off' && r.n.reason === 'conn', 'Fehler beim Laden: keine Verbindung');
  // no online service set up (no platform, or one that says so)
  r = await check(undefined);
  ok(r.n.reason === 'host' && r.n.offInfo().steps === null, 'ohne Online-Dienst');
  r = await check({ configured: false, async use() { return null; } });
  ok(r.n.reason === 'host', 'Online-Dienst nicht eingerichtet');
  // the owner gets the room and the screen shows how to invite (isOwner may answer with a promise)
  r = await check({ async use(name) { return name === 'user' ? { isOwner: async () => true } : { join() {} }; } });
  ok(r.on && r.n.owner === true && r.n.reason === '', 'Besitzer erkannt');
  // a presence the room refuses is reported once in the lobby, not silently swallowed
  const refuse = { async use(name) { return name === 'user' ? {} : { async join() { return { async presence() { const e = new Error('nein'); e.code = 'permission_denied'; throw e; }, peers: () => [], onPeers: () => () => {}, async leave() {} }; } }; } };
  globalThis.window = { spielwerk: refuse };
  const g = new RoomNet(fakeApp('Ben', []));
  await g.join('K7M2QX');
  ok(g.view === 'room' && g.error.includes('permission_denied'), 'abgelehnte Präsenz wird gemeldet');
  g.error = ''; await g.push(true);
  ok(!g.error, 'nur einmal gemeldet');
  g.destroy();
});

// ---------- the WebSocket server ----------
const { createServer } = await import(S + 'server.mjs');

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    const w = waiters.find((x) => x.f(m));
    if (w) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } else inbox.push(m);
  };
  return {
    ws, inbox,
    open: () => new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
    send: (o) => ws.send(JSON.stringify(o)),
    next: (f, ms = 3000) => { const hit = inbox.find(f); if (hit) { inbox.splice(inbox.indexOf(hit), 1); return Promise.resolve(hit); } return new Promise((res, rej) => { const w = { f, res }; waiters.push(w); setTimeout(() => rej(new Error('Zeitüberschreitung beim Warten')), ms); }); },
    close: () => ws.close(),
  };
}

await test('Server: Raum, Beitritt, Start, Snapshots, Eingaben, Ping, Verlassen', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', log: 'silent' });
  const port = await srv.listen();
  try {
    const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    ok(health.ok && !('rooms' in health) && !('players' in health), 'Statusseite (öffentlich ohne Zahlen)');
    const a = client(port), b = client(port);
    await Promise.all([a.open(), b.open()]);
    a.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'Ana', color: 'red' } });
    b.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'Ben', color: 'red' } });
    await a.next((m) => m.t === 'welcome'); await b.next((m) => m.t === 'welcome');
    a.send({ t: 'create', mode: 'quick' });
    const room = await a.next((m) => m.t === 'room');
    ok(P.validCode(room.code) && room.you === 'host', 'Raum');
    b.send({ t: 'join', code: room.code });
    await b.next((m) => m.t === 'room' && m.players.length === 2);
    b.send({ t: 'ready', on: true });
    await a.next((m) => m.t === 'room' && m.players.some((p) => !p.me && p.ready));
    a.send({ t: 'start' });
    const sa = await a.next((m) => m.t === 'start'), sb = await b.next((m) => m.t === 'start');
    ok(sa.side === 0 && sb.side === 1 && sa.game.seed === sb.game.seed, 'Start mit gleichem Spiel');
    ok(sa.game.cos[0].color !== sa.game.cos[1].color, 'Farben verschieden');
    b.send({ t: 'in', list: [[1, 300, 2], [2, 320, 4]] });
    b.send({ t: 'ping', n: 1, c: 123 });
    const pong = await b.next((m) => m.t === 'pong');
    ok(pong.n === 1 && pong.c === 123, 'Ping');
    await wait(800);
    const snaps = b.inbox.filter((m) => m.t === 'snap');
    ok(snaps.length >= 10, `Snapshots: ${snaps.length}`);
    ok(snaps.every((s) => P.decodeState(s.st)), 'alle Snapshots gültig');
    ok(snaps[snaps.length - 1].T > snaps[0].T, 'Schritte steigen');
    ok(snaps[snaps.length - 1].ack[1] === 2, 'Eingaben bestätigt');
    a.send({ t: 'leave' });
    await b.next((m) => m.t === 'peer' && m.state === 'gone');
    const end = await b.next((m) => m.t === 'end');
    ok(end.sum.winner === 1, 'wer bleibt, gewinnt');
    a.close(); b.close();
    return `${snaps.length} Snapshots in 0,8 s`;
  } finally { await srv.close(); }
});

await test('Server: Fehlerfälle (Version, Code, unbekannter Raum, voller Raum, Flut)', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', log: 'silent' });
  const port = await srv.listen();
  try {
    const v = client(port); await v.open();
    v.send({ t: 'hello', v: 999, player: {} });
    ok((await v.next((m) => m.t === 'error')).code === 'version', 'Version');
    const [a, b, c] = [client(port), client(port), client(port)];
    await Promise.all([a.open(), b.open(), c.open()]);
    for (const x of [a, b, c]) x.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'X' } });
    for (const x of [a, b, c]) await x.next((m) => m.t === 'welcome');
    a.send({ t: 'join', code: 'abc' }); ok((await a.next((m) => m.t === 'error')).code === 'code', 'ungültiger Code');
    a.send({ t: 'join', code: 'QQQQQQ' }); ok((await a.next((m) => m.t === 'error')).code === 'missing', 'unbekannter Raum');
    a.send({ t: 'create' }); const room = await a.next((m) => m.t === 'room');
    b.send({ t: 'join', code: room.code }); await b.next((m) => m.t === 'room');
    c.send({ t: 'join', code: room.code }); ok((await c.next((m) => m.t === 'error')).code === 'full', 'voller Raum');
    // a flood of messages does not stop the server
    for (let i = 0; i < 400; i++) c.send({ t: 'ping', n: i, c: i });
    c.send('kein json');
    await wait(300);
    const pongs = c.inbox.filter((m) => m.t === 'pong').length;
    ok(pongs > 50 && pongs < 400, `Flut begrenzt: ${pongs} Antworten`);
    const h = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    ok(h.ok, 'Server läuft weiter');
    for (const x of [a, b, c, v]) x.close();
  } finally { await srv.close(); }
});

await test('Server: Gegnersuche und Wiederverbinden mit Token', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', log: 'silent' });
  const port = await srv.listen();
  try {
    const a = client(port), b = client(port);
    await Promise.all([a.open(), b.open()]);
    a.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'Ana' } }); b.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'Ben' } });
    await a.next((m) => m.t === 'welcome');
    const wb = await b.next((m) => m.t === 'welcome');
    a.send({ t: 'seek', mode: 'quick' }); b.send({ t: 'seek', mode: 'quick' });
    await a.next((m) => m.t === 'start'); await b.next((m) => m.t === 'start');
    // b loses the connection and comes back with its token
    b.close();
    await a.next((m) => m.t === 'peer' && m.state === 'lost');
    const b2 = client(port); await b2.open();
    b2.send({ t: 'hello', v: P.PROTOCOL, player: { name: 'Ben' }, resume: wb.token });
    await b2.next((m) => m.t === 'welcome');
    const st = await b2.next((m) => m.t === 'start');
    ok(st.side === 1, 'wieder auf dem eigenen Platz');
    await a.next((m) => m.t === 'peer' && m.state === 'back');
    await b2.next((m) => m.t === 'snap');
    a.close(); b2.close();
  } finally { await srv.close(); }
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
