// Meme Area online: whole games with several simulated players against the local Firebase emulator
// (Realtime Database with the real rules from firebase/database.rules.json). Every player is its
// own Firebase app with its own (made up) account, and runs the real game code (games/memearea/net/room.js)
// over the real party rooms of the site (shared/backend.js).
//
// Start (Node.js and Java):  cd tests/rules  &&  npm install  &&  npm run test:memearea
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const PROJECT = 'demo-spielwerk';
if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Abbruch: Die Firebase-Emulatoren laufen nicht. Start mit: npm run test:memearea (im Ordner tests/rules)');
  process.exit(2);
}
const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
async function load(name) {
  for (const base of [here, process.cwd() + '/']) {
    try { return await import(pathToFileURL(createRequire(base).resolve(name)).href); } catch { /* next */ }
  }
  console.error(`Abbruch: ${name} fehlt. Im Ordner tests/rules "npm install" ausführen.`);
  process.exit(2);
}
const { initializeTestEnvironment } = await load('@firebase/rules-unit-testing');
const { initializeApp, deleteApp } = await load('firebase/app');
const R = await load('firebase/database');
const { partyApi, partySeats } = await import(pathToFileURL(root + 'shared/backend.js').href);
const { MemeNet } = await import(pathToFileURL(root + 'games/memearea/net/room.js').href);
const { rank } = await import(pathToFileURL(root + 'games/memearea/core/scoring.js').href);

const [dh, dp] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(/:(?=\d+$)/);
const [fh, fp] = process.env.FIRESTORE_EMULATOR_HOST.split(/:(?=\d+$)/);
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  database: { rules: readFileSync(root + 'firebase/database.rules.json', 'utf8'), host: dh, port: +dp },
  firestore: { rules: readFileSync(root + 'firebase/firestore.rules', 'utf8'), host: fh, port: +fp },
});
const admin = async (fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.database()); }); return out; };
const peek = (path) => admin((db) => db.ref(path).get().then((s) => s.val()));

let pass = 0, fail = 0;
const out = [];
async function test(name, fn) {
  const t0 = Date.now();
  try { const info = await fn(); pass++; out.push(`  ok    ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)${info ? ` – ${info}` : ''}`); }
  catch (e) { fail++; out.push(`  FAIL  ${name}: ${e?.stack || e}`); }
  console.log(out[out.length - 1]);
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(cond, ms = 15000, what = 'Bedingung') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await cond()) return true; await sleep(40); }
  throw new Error(`Zeitüberschreitung: ${what}`);
}
const denied = async (p) => { try { await p; } catch (e) { return /permission|denied/i.test(String(e?.code || e?.message || e)); } return false; };

// templates for the picker (ids as the real catalog has them)
const CATALOG = Array.from({ length: 60 }, (_, i) => ({ id: `t${String(i).padStart(3, '0')}`, c: [['animals', 'classic', 'sport', 'gaming'][i % 4]], an: i % 10 === 0 }));
const FAST = { intro: 300, voteIntro: 400, grace: 150, resultsBase: 900, resultsPer: 50, resultsMin: 900, resultsMax: 1500, finalPublic: 1500, heartbeat: 800, hostGone: 1200, absentLobby: 2500, absentGame: 4000, autoStart: 1200, autoWaitTwo: 1500, tick: 80, voteSlot: 1300 };

let nApp = 0;
const clients = [];
async function player(name, timing = {}, extra = {}) {
  const uid = `u${++nApp}${name.toLowerCase()}`;
  if (extra.admin) await admin((db) => db.ref(`admins/${uid}`).set(true));
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key', databaseURL: `http://${dh}:${dp}/?ns=${PROJECT}` }, `app-${uid}`);
  const db = R.getDatabase(app);
  R.connectDatabaseEmulator(db, dh, +dp, { mockUserToken: { sub: uid, user_id: uid, firebase: { sign_in_provider: 'anonymous' } } });
  const party = partyApi({ rtdb: db, R }, { uid: () => uid, touch: () => {} });
  const announce = async () => {
    const key = 'p' + Math.random().toString(36).slice(2, 16).padEnd(14, 'x');
    await R.update(R.ref(db), { [`lobby/ma/${key}`]: { p: '' }, [`lobbyown/${key}`]: uid });
    let last = '';
    return {
      async presence(o) { const s = JSON.stringify(o); if (s === last) return; last = s; await R.update(R.ref(db), { [`lobby/ma/${key}`]: { p: s } }); },
      async leave() { await R.update(R.ref(db), { [`lobby/ma/${key}`]: null, [`lobbyown/${key}`]: null }); },
    };
  };
  const net = new MemeNet({ party, announce, catalog: () => CATALOG, me: () => ({ n: name, c: nApp % 12, av: nApp % 16, l: 'de' }), recent: () => [], remember: () => {}, seatsString: partySeats, timing: { ...FAST, ...timing }, ...(extra.ext ? { ext: extra.ext } : {}) });
  const c = { name, uid, app, db, net, party };
  clients.push(c);
  return c;
}
async function close(...cs) {
  for (const c of cs) { try { await c.net.leave(true); } catch { /* gone */ } }
}
const layer = (tx) => ({ tx, x: 0.5, y: 0.2, w: 0.9, s: 0.08, r: 0, f: 'anton', c: '#ffffff', sc: '#000000', sw: 0.16, sh: 0, a: 'c', o: 1, b: false, i: false, u: true });
// a phase counts once its data is loaded (net.shown), as for the screens
const phase = (c, ph) => until(() => c.net.shown.ph === ph, 20000, `${c.name}: Phase ${ph}`);
async function voteWhenOpen(c, k, v) {
  await until(() => c.net.round?.win?.[k] && c.net.now() >= c.net.round.win[k].a + 50, 15000, `${c.name}: Fenster ${k}`);
  return c.net.vote(k, v);
}
const kOf = (c, seat) => c.net.round.ord.indexOf(seat);

// ---------------------------------------------------------------------------------------------------
await test('Private Lobby mit Code: zwei Spieler treten bei, Bereitschaft und Einstellungen', async () => {
  const A = await player('Anna'), B = await player('Ben');
  ok(await A.net.create({ pub: false }), 'erstellen');
  ok(A.net.isHost && A.net.seat === '0', 'Anna ist Host auf Platz 0');
  ok(/^[a-z2-9]{6}$/.test(A.net.code), 'Code ' + A.net.code);
  ok(await B.net.join(A.net.code.toUpperCase()), 'beitreten mit Code in Grossbuchstaben');
  await until(() => A.net.players().length === 2 && B.net.players().length === 2, 8000, 'beide sehen zwei Spieler');
  B.net.setReady(true);
  await until(() => A.net.peers.get(B.net.seat)?.pr.rd === true, 5000, 'Bereitschaft kommt an');
  ok(await A.net.setCfg({ rounds: 2, ct: 45, rr: 1 }), 'Host ändert Einstellungen');
  await until(() => B.net.cfg.rounds === 2 && B.net.cfg.ct === 45, 5000, 'Einstellungen kommen an');
  ok(!(await B.net.setCfg({ rounds: 5 })), 'Gast ändert keine Einstellungen');
  ok(await denied(B.net.h.set('cfg/rounds', 9)), 'Regel: Gast schreibt cfg nicht');
  await close(A, B);
});

await test('Partie mit zwei Spielern: Runden, Stimmen, Gleichstand, Ende, Nochmal', async () => {
  const A = await player('Alma', { ct: 12 }), B = await player('Bruno', { ct: 12 });
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei Spieler');
  await A.net.setCfg({ rounds: 2, rr: 2 });
  await until(() => B.net.cfg.rounds === 2, 5000, 'cfg');
  ok(!(await B.net.start()), 'nur der Host startet');
  ok(await A.net.start(), 'Start');
  await phase(A, 'create'); await phase(B, 'create');
  await until(() => A.net.queue.length === 3 && B.net.queue.length === 3, 8000, 'Vorlagen-Warteschlangen (1 + 2 Rerolls)');
  ok(!A.net.queue.some((t) => B.net.queue.includes(t)), 'verschiedene Vorlagen für verschiedene Spieler');
  ok(new Set(A.net.queue).size === 3, 'Reroll bringt nie dieselbe Vorlage');
  ok(await A.net.submit(1, [layer('Wenn der Code kompiliert')], null), 'Anna sendet (nach einem Reroll)');
  ok(await B.net.submit(0, [layer('Montagmorgen')], null), 'Bruno sendet');
  await phase(A, 'vote'); await phase(B, 'vote');
  ok(A.net.round.ord.length === 2 && B.net.subs.size === 2, 'beide Memes in der Abstimmung');
  const kA = kOf(A, A.net.seat), kB = kOf(A, B.net.seat);
  ok(!(await A.net.vote(kA, 1)), 'eigenes Meme kann man nicht bewerten');
  await Promise.all([voteWhenOpen(B, kA, 1), voteWhenOpen(A, kB, -1)]);
  // the vote can be changed while the meme is shown
  ok(await A.net.vote(kB, 1), 'Stimme ändern im Zeitfenster');
  await phase(A, 'results'); await phase(B, 'results');
  await until(() => A.net.results.has('r1') && B.net.results.has('r1'), 8000, 'Ergebnisse');
  const r1 = A.net.results.get('r1').score;
  ok(r1.players[A.net.seat].total === 1000 && r1.players[B.net.seat].total === 1000, 'beide +1000: ' + JSON.stringify(r1.players));
  const ranked = rank(A.net.totals());
  ok(ranked[0].rank === 1 && ranked[1].rank === 1, 'Gleichstand: zweimal Platz 1');
  // round 2 starts by itself
  await until(() => A.net.shown.rk === 'r2' && B.net.shown.rk === 'r2' && B.net.shown.ph === 'create', 15000, 'Runde 2');
  ok(await B.net.submit(0, [layer('Runde zwei')], null), 'Bruno sendet Runde 2');
  // Anna sends nothing: only Bruno's meme is voted on
  await phase(B, 'vote');
  ok(B.net.round.ord.length === 1, 'nur ein Meme, Anna hat nichts gesendet');
  await voteWhenOpen(A, 0, -1);
  await phase(A, 'final'); await phase(B, 'final');
  await until(() => B.net.results.size === 2, 5000, 'alle Runden');
  const t = Object.fromEntries(B.net.totals().map((r) => [r.seat, r.total]));
  ok(t[A.net.seat] === 1000 && t[B.net.seat] === 0, 'Summen über zwei Runden: ' + JSON.stringify(t));
  // old memes are removed once the next round starts
  const sub1 = await peek(`ma/${A.net.code}/sub/r1`);
  ok(sub1 === null, 'Memes der Runde 1 sind nach Runde 2 gelöscht');
  ok(await A.net.next(), 'Nochmal spielen');
  await phase(B, 'lobby');
  const left = await peek(`ma/${A.net.code}`);
  ok(!left.sub && !left.vote && !left.rnd && !left.as, 'Rundendaten aufgeräumt');
  await close(A, B);
});

await test('Drei Spieler: Stimmen plus, minus, neutral und Meme Buddy', async () => {
  const A = await player('Ada'), B = await player('Bo'), C = await player('Cem');
  await A.net.create(); await B.net.join(A.net.code); await C.net.join(A.net.code);
  await until(() => A.net.players().length === 3, 8000, 'drei Spieler');
  await A.net.setCfg({ rounds: 1, bud: true });
  await until(() => C.net.cfg.rounds === 1, 5000, 'cfg');
  await A.net.start();
  await Promise.all([phase(A, 'create'), phase(B, 'create'), phase(C, 'create')]);
  await until(() => A.net.queue.length && B.net.queue.length && C.net.queue.length, 8000, 'Vorlagen');
  await A.net.submit(0, [layer('A')]); await B.net.submit(0, [layer('B')]); await C.net.submit(0, [layer('C')]);
  await Promise.all([phase(A, 'vote'), phase(B, 'vote'), phase(C, 'vote')]);
  ok(A.net.round.bd === true, 'Meme Buddy an (drei Spieler)');
  const k = (s) => kOf(A, s);
  const order = A.net.round.ord.map((s, i) => [i, s]);
  // vote meme by meme, as they are shown
  for (const [kk, s] of order) {
    if (s === A.net.seat) { await Promise.all([voteWhenOpen(B, kk, 1), voteWhenOpen(C, kk, -1)]); }
    if (s === B.net.seat) {
      await Promise.all([voteWhenOpen(A, kk, 1), voteWhenOpen(C, kk, 1)]);
      ok(await A.net.buddy(kk), 'Ada wählt Bo als Meme Buddy');
      ok(!(await A.net.buddy(kk)), 'nur ein Buddy pro Runde');
    }
    if (s === C.net.seat) { await Promise.all([voteWhenOpen(A, kk, 0), voteWhenOpen(B, kk, -1)]); }
  }
  ok(await denied(B.net.h.set(`bud/${B.net.rk}/${B.net.seat}`, String(k(B.net.seat)))), 'Regel: eigener Buddy geht nicht');
  await Promise.all([phase(A, 'results'), phase(C, 'results')]);
  await until(() => C.net.results.has('r1'), 8000, 'Ergebnis');
  const p = C.net.results.get('r1').score.players;
  ok(p[A.net.seat].total === 500 && p[B.net.seat].total === 1010 && p[C.net.seat].total === -500, 'Punkte ' + JSON.stringify(p));
  await close(A, B, C);
});

await test('Firebase-Zugriffsschutz im Raum', async () => {
  const A = await player('Hana'), B = await player('Ivo'), X = await player('Fremd');
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei');
  const code = A.net.code;
  const xr = (p) => R.get(R.ref(X.db, `ma/${code}/${p}`));
  ok(await denied(xr('st')), 'Fremde lesen den Zustand nicht');
  ok(await denied(xr('peers')), 'Fremde lesen die Spieler nicht');
  ok(await denied(xr('seat')), 'niemand liest die Konto-IDs der Plätze');
  ok(await denied(B.net.h.get('seat')), 'auch Mitspieler lesen keine Konto-IDs');
  ok(await denied(B.net.h.set('st/ph', 'final')), 'Gast ändert die Phase nicht');
  ok(await denied(B.net.h.set('meta/h', B.net.seat)), 'Gast macht sich nicht zum Host, solange der Host da ist');
  ok(await denied(B.net.h.set('score', 99999)), 'es gibt kein Punktefeld zum Beschreiben');
  await A.net.start();
  await phase(B, 'create');
  ok(await denied(B.net.h.set(`sub/r1/${A.net.seat}`, { t: A.net.queue[0], k: '0', L: { 0: layer('fremd') } })), 'fremdes Meme schreiben geht nicht');
  ok(await denied(B.net.h.set(`sub/r1/${B.net.seat}`, { t: 'xyz-erfunden', k: '0', L: { 0: layer('x') } })), 'eine nicht zugeteilte Vorlage geht nicht');
  ok(await denied(B.net.h.set(`sub/r1/${B.net.seat}`, { t: B.net.queue[0], k: '0', L: { 0: { ...layer('x'), s: 5 } } })), 'Schriftgrösse ausserhalb der Grenzen');
  ok(await denied(B.net.h.set(`vote/r1/0/${B.net.seat}`, 1)), 'Stimme ausserhalb der Abstimmung');
  await A.net.submit(0, [layer('A')]); await B.net.submit(0, [layer('B')]);
  ok(await denied(R.get(R.ref(X.db, `ma/${code}/sub/r1`))), 'Memes sind für Fremde nicht lesbar');
  await phase(B, 'vote');
  const kB = kOf(B, B.net.seat), kA = kOf(B, A.net.seat);
  ok(await denied(B.net.h.set(`vote/r1/${kA}/${A.net.seat}`, 1)), 'für andere abstimmen geht nicht');
  ok(await denied(B.net.h.set(`vote/r1/${kB}/${B.net.seat}`, 1)), 'eigenes Meme bewerten geht nicht');
  await voteWhenOpen(B, kA, 1);
  ok(await denied(B.net.h.set(`vote/r1/${kA}/${B.net.seat}`, 5)), 'nur -1, 0 oder 1');
  ok(await denied(B.net.h.get('vote/r1')), 'Stimmen der anderen erst nach der Abstimmung');
  ok(await denied(A.net.h.set(`rnd/r1/ord/${kA}`, B.net.seat)), 'Reihenfolge lässt sich nachträglich nicht umbiegen (auch vom Host nicht)');
  await phase(B, 'results');
  ok((await B.net.h.get('vote/r1')) !== null, 'nach der Abstimmung sind die Stimmen lesbar');
  const v = await peek(`ma/${code}/vote/r1/${kA}`);
  ok(Object.keys(v).length === 1 && v[B.net.seat] === 1, 'eine Stimme pro Spieler und Meme');
  await close(A, B, X);
});

await test('Zuschauer sehen zu, bewerten aber nicht und sehen keine Memes vorzeitig', async () => {
  const A = await player('Lea'), B = await player('Max'), S = await player('Zuschauer');
  await A.net.create(); await B.net.join(A.net.code);
  ok(await S.net.join(A.net.code, { spectator: true }), 'als Zuschauer beitreten');
  ok(+S.net.seat >= 16 && S.net.spectator, 'Zuschauerplatz ' + S.net.seat);
  await until(() => A.net.spectators().length === 1, 8000, 'Zuschauer sichtbar');
  await A.net.start();
  await phase(S, 'create');
  ok(!S.net.playing && S.net.queue.length === 0, 'Zuschauer spielt nicht mit');
  await A.net.submit(0, [layer('A')]);
  ok(await denied(S.net.h.get('sub/r1')), 'Memes während der Erstellung nicht sichtbar');
  ok(await denied(S.net.h.set('sub/r1/16', { t: 'x', k: '0' })), 'Zuschauer sendet kein Meme');
  await B.net.submit(0, [layer('B')]);
  await phase(S, 'vote');
  ok(S.net.subs.size === 2, 'in der Abstimmung sieht der Zuschauer die Memes');
  await until(() => S.net.now() > S.net.round.win[0].a + 50, 8000, 'Fenster');
  ok(await denied(S.net.h.set(`vote/r1/0/${S.net.seat}`, 1)), 'Zuschauer stimmt nicht ab');
  await close(A, B, S);
});

await test('Host verlässt die Lobby und die laufende Partie: Host-Rechte gehen weiter', async () => {
  const A = await player('Hostin'), B = await player('Zweite'), C = await player('Dritter');
  await A.net.create(); await B.net.join(A.net.code); await C.net.join(A.net.code);
  await until(() => B.net.players().length === 3, 8000, 'drei');
  await A.net.leave();
  await until(() => B.net.isHost || C.net.isHost, 8000, 'neuer Host in der Lobby');
  const H = B.net.isHost ? B : C, O = H === B ? C : B;
  await until(() => H.net.players().length === 2 && O.net.players().length === 2, 8000, 'Hostin ist weg');
  ok(await H.net.start(), 'neuer Host startet');
  await phase(O, 'create');
  await H.net.submit(0, [layer('H')]);
  // the host loses the connection without leaving
  R.goOffline(H.db);
  await until(() => O.net.isHost, 15000, 'Übernahme nach Verbindungsabbruch des Hosts');
  await O.net.submit(0, [layer('O')]);
  await phase(O, 'vote');
  ok(O.net.round.ord.length === 2, 'beide Memes, auch das des abwesenden Hosts');
  R.goOnline(H.db);
  await phase(O, 'results');
  await close(H, O);
});

await test('Kurze Unterbrechung: Spieler behält Platz und spielt weiter', async () => {
  const A = await player('Nora'), B = await player('Otto');
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei');
  const seat = B.net.seat;
  R.goOffline(B.db);
  await until(() => !A.net.peers.has(seat), 8000, 'Abwesenheit sichtbar');
  await sleep(800);
  R.goOnline(B.db);
  await until(() => A.net.peers.has(seat), 10000, 'wieder da');
  ok(B.net.seat === seat && B.net.view === 'room', 'gleicher Platz');
  await A.net.start();
  await phase(B, 'create');
  ok(await B.net.submit(0, [layer('wieder da')]), 'senden nach der Unterbrechung');
  await close(A, B);
});

await test('Nach dem Neuladen zurück auf den eigenen Platz', async () => {
  const A = await player('Paula'), B = await player('Quinn');
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei');
  const seat = B.net.seat, code = A.net.code;
  // a reload: the old page is gone, a new page of the same browser (same account) joins again
  B.net.offs.forEach((f) => f()); clearInterval(B.net.timer); B.net.h = null;
  const B2 = new MemeNet({ ...B.net.env });
  ok(await B2.join(code), 'wieder beitreten');
  ok(B2.seat === seat, `gleicher Platz ${B2.seat} = ${seat}`);
  await B2.leave(true); await close(A);
});

await test('Spieler verlässt laufende Partie, Ablauf der Zeiten ohne Stimmen', async () => {
  const A = await player('Rita', { ct: 12 }), B = await player('Sam', { ct: 12 }), C = await player('Tom', { ct: 12 });
  await A.net.create(); await B.net.join(A.net.code); await C.net.join(A.net.code);
  await until(() => A.net.players().length === 3, 8000, 'drei');
  await A.net.setCfg({ rounds: 1 });
  await until(() => B.net.cfg.rounds === 1, 5000, 'cfg');
  await A.net.start();
  await phase(C, 'create');
  await A.net.submit(0, [layer('A')]); await C.net.submit(0, [layer('C')]);
  await C.net.leave();
  // Sam sends nothing; nobody votes: the time runs out
  await phase(A, 'vote');
  ok(A.net.round.ord.length === 2, 'Tom hat die Partie verlassen, sein Meme zählt');
  await phase(A, 'results');
  await until(() => A.net.results.has('r1'), 8000, 'Ergebnis');
  const p = A.net.results.get('r1').score.players;
  ok(Object.values(p).every((x) => x.total === 0), 'ohne Stimmen 0 Punkte: ' + JSON.stringify(p));
  await close(A, B);
});

await test('Erstellungszeit läuft ab (niemand sendet)', async () => {
  const A = await player('Uma', { ct: 10 }), B = await player('Vic', { ct: 10 });
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei');
  await A.net.setCfg({ rounds: 1 });
  await A.net.start();
  await phase(B, 'create');
  const t0 = Date.now();
  await until(() => B.net.st.ph === 'results' || B.net.st.ph === 'final', 20000, 'Ende ohne Memes');
  ok(Date.now() - t0 >= 9000, 'die Zeit wurde abgewartet');
  await close(A, B);
});

await test('Host entfernt einen Spieler: kein Wiederbeitritt', async () => {
  const A = await player('Wanda'), B = await player('Xaver');
  await A.net.create(); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2, 8000, 'zwei');
  const code = A.net.code;
  let kicked = false;
  B.net.on((w, d) => { if (w === 'error' && d === 'kicked') kicked = true; });
  ok(await A.net.kick(B.net.seat), 'entfernen');
  await until(() => kicked, 8000, 'Xaver merkt, dass er entfernt wurde');
  const again = await B.net.join(code);
  ok(!again && B.net.error === 'kicked', 'kein Wiederbeitritt: ' + B.net.error);
  await close(A, B);
});

await test('Öffentliche Spielersuche: drei Spieler landen in einer Lobby, die von selbst startet', async () => {
  const A = await player('Pub1'), B = await player('Pub2'), C = await player('Pub3');
  ok(await A.net.quick(), 'erste Suche öffnet eine Lobby');
  ok(A.net.meta.pub === true || A.net.isHost, 'öffentlich');
  await until(async () => (await peek('lobby/ma')) !== null, 8000, 'Lobby angekündigt');
  ok(await B.net.quick(), 'zweite Suche');
  ok(await C.net.quick(), 'dritte Suche');
  ok(B.net.code === A.net.code && C.net.code === A.net.code, `alle im selben Raum: ${A.net.code} ${B.net.code} ${C.net.code}`);
  await phase(C, 'create');
  ok(C.net.round.pl.length === 3, 'Partie startet von selbst mit drei Spielern');
  await close(A, B, C);
  await until(async () => (await peek('lobby/ma')) === null, 8000, 'Ankündigung entfernt');
});

await test('Aufräumen: leere Räume verschwinden, abgelaufene löscht jeder', async () => {
  const A = await player('Yara');
  await A.net.create();
  const code = A.net.code;
  await A.net.leave();
  ok((await peek(`ma/${code}`)) === null, 'letzter Spieler (Host) schliesst den Raum');
  // a room of a closed tab: expired, anybody may remove it
  await admin((db) => db.ref('ma/zzzzzz').set({ meta: { h: '0', x: Date.now() - 1000, s: ',0,1,', pub: false, v: 1, c: 0, hb: 0 }, seat: { 0: 'irgendwer' } }));
  const Z = await player('Zoe');
  ok(await Z.party.removeExpired('ma', 'zzzzzz'), 'abgelaufener Raum entfernt');
  ok((await peek('ma/zzzzzz')) === null, 'weg');
  await admin((db) => db.ref('ma/yyyyyy').set({ meta: { h: '0', x: Date.now() + 3600e3, s: ',0,1,', pub: false, v: 1, c: 0, hb: 0 }, seat: { 0: 'irgendwer' } }));
  ok(!(await Z.party.removeExpired('ma', 'yyyyyy')), 'laufende Räume darf niemand Fremdes löschen');
});

// ---------- well-known templates (no free license): only an admin hosting a private lobby ----------
const EXT = Array.from({ length: 6 }, (_, i) => ({ id: `x_Ext${String(i).padStart(17, '0')}`, c: ['classic'], an: false, x: true }));
const extPic = (id) => ({ m: 'image/png', d: 'iVBORw0KGgo' + 'A'.repeat(300), w: 500, h: 400, n: `Bekannt ${id.slice(-2)}`, fr: 1, c: 'classic' });
// what the game gives an admin's device; a normal device claiming the same is refused by the rules
const extEnv = { ext: { allowed: () => true, denied: () => false, list: async () => EXT, load: async (id) => extPic(id) } };

await test('Bekannte Templates: Admin als Host einer privaten Lobby teilt sie, nur Mitglieder sehen sie', async () => {
  const A = await player('Ada', { ct: 12 }, { ...extEnv, admin: true });
  const B = await player('Bea', { ct: 12 });
  const T = await player('Tom');
  await A.net.create({ pub: false }); await B.net.join(A.net.code);
  await until(() => A.net.players().length === 2 && B.net.players().length === 2, 8000, 'zwei Spieler');
  ok(await A.net.setCfg({ xt: 2, rounds: 1, rr: 1 }), 'Admin schaltet bekannte Templates ein');
  await until(() => B.net.cfg.xt === 2, 5000, 'Einstellung kommt an');
  ok(await A.net.start(), 'Start');
  await phase(A, 'create'); await phase(B, 'create');
  ok(A.net.queue.length === 2 && A.net.queue.every((id) => id.startsWith('x_')), `nur bekannte Templates: ${A.net.queue}`);
  ok(B.net.queue.length === 2 && B.net.queue.every((id) => id.startsWith('x_')), `auch für den Mitspieler: ${B.net.queue}`);
  const pic = await B.net.loadExt(B.net.queue[1]);
  ok(pic && pic.m === 'image/png' && pic.d.length > 100, 'Mitspieler lädt das Bild aus der Lobby');
  ok(await denied(R.get(R.ref(T.db, `ma/${A.net.code}/xi`))), 'Fremde lesen die Bilder nicht');
  ok(await denied(B.net.h.set(`xi/x_${'B'.repeat(20)}`, extPic('xB'))), 'Mitspieler legen keine Bilder ab');
  ok(await A.net.backToLobby(), 'zurück in die Lobby');
  ok((await peek(`ma/${A.net.code}/xi`)) === null, 'die Bilder sind mit der Partie gelöscht');
  await close(A, B, T);
});

await test('Bekannte Templates: kein Einschalten ohne Admin-Rolle oder in öffentlichen Lobbys', async () => {
  const H = await player('Hugo', {}, extEnv); // claims to be an admin, the database says no
  const G = await player('Gil');
  await H.net.create({ pub: false }); await G.net.join(H.net.code);
  await until(() => H.net.players().length === 2, 8000, 'zwei Spieler');
  ok(!(await H.net.setCfg({ xt: 1 })), 'Regel: ohne Admin-Rolle kein Einschalten');
  ok(await denied(H.net.h.set(`xi/x_${'H'.repeat(20)}`, extPic('xH'))), 'Regel: ohne Admin-Rolle keine Bilder in der Lobby');
  ok(H.net.cfg.xt === 0, 'bleibt aus');
  await close(H, G);
  const P = await player('Pia', {}, { ...extEnv, admin: true });
  await P.net.create({ pub: true });
  ok(!(await P.net.setCfg({ xt: 1 })), 'Regel: auch ein Admin nicht in einer öffentlichen Lobby');
  ok(await denied(P.net.h.set(`xi/x_${'P'.repeat(20)}`, extPic('xP'))), 'Regel: keine Bilder in einer öffentlichen Lobby');
  await close(P);
});

await test('Firestore: Meme-Area-Sammlungen (bekannte Templates nur für Admins)', async () => {
  const fsOf = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@beispiel.invalid`, email_verified: verified, firebase: { sign_in_provider: 'password' } }).firestore();
  await env.withSecurityRulesDisabled(async (c) => {
    await c.firestore().doc('admins/fsadmin').set({ name: 'Admin' });
    await c.firestore().doc('memeTpl/TplTest0000000000001').set({ n: 'Test', c: ['classic'] });
  });
  const adm = fsOf('fsadmin'), usr = fsOf('fsuser'), unv = fsOf('fsadmin', false), anon = env.unauthenticatedContext().firestore();
  const id = 'ExtTest0000000000001';
  const doc = { n: 'Bekannt', c: ['classic'], mime: 'image/webp', w: 500, h: 400, fr: 1, sz: 1000, d: 'A'.repeat(500), src: 'Test', at: new Date(), on: true, v: 1 };
  ok(await denied(usr.doc(`memeExt/${id}`).set(doc)), 'Mitglied legt keine bekannten Templates an');
  await adm.doc(`memeExt/${id}`).set(doc);
  ok((await adm.doc(`memeExt/${id}`).get()).exists, 'Admin legt an und liest');
  ok(await denied(usr.doc(`memeExt/${id}`).get()), 'Mitglied liest nicht');
  ok(await denied(anon.doc(`memeExt/${id}`).get()), 'ohne Anmeldung liest niemand');
  ok(await denied(unv.doc(`memeExt/${id}`).get()), 'Admin ohne bestätigte E-Mail liest nicht');
  ok(await denied(adm.doc(`memeExt/${id}`).set({ ...doc, d: 'A'.repeat(980000) })), 'zu grosses Bild wird abgewiesen');
  await adm.doc('memeExtIdx/all').set({ t: { [id]: { n: 'Bekannt', c: 'classic', a: 0, w: 500, h: 400, on: true } } });
  ok(await denied(usr.doc('memeExtIdx/all').get()), 'das Verzeichnis lesen nur Admins');
  ok(await denied(adm.doc('memeExtIdx/anders').set({ t: {} })), 'nur das eine Verzeichnis');
  ok((await anon.doc('memeTpl/TplTest0000000000001').get()).exists, 'angenommene Community-Vorlagen sind öffentlich');
  ok(await denied(usr.doc('memeTpl/TplTest0000000000001').set({ n: 'X' })), 'Community-Vorlagen schreibt nur der Admin');
  ok(await denied(usr.doc('memeCfg/catalog').set({ off: {} })), 'die Sammlung ändert nur der Admin');
  ok(await denied(usr.collection('memeReports').get()), 'Meldungen liest nur der Admin');
  const guest = env.authenticatedContext('fsgast', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  ok(await denied(guest.doc('memeSubs/SubTest0000000000001').set({ u: 'fsgast' })), 'Gäste reichen keine Vorlagen ein');
});

const within = (p, ms) => Promise.race([p, sleep(ms)]);
for (const c of clients) { try { await within(c.net.leave(true), 3000); } catch { /* gone */ } try { await within(deleteApp(c.app), 3000); } catch { /* gone */ } }
await within(env.cleanup(), 5000);
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
