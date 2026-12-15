// Tests der Sicherheitsregeln (firebase/firestore.rules und firebase/database.rules.json) gegen die
// lokalen Firebase-Emulatoren, mit einer Demo-Projekt-ID und künstlichen Konten. Kein echtes Projekt,
// keine echten Konten.
//
// Start (Node.js und Java nötig):
//   cd tests/rules
//   npm install
//   npm test            (startet die Emulatoren, führt die Tests aus und beendet sie wieder)
//
// Ohne laufende Emulatoren bricht der Test sofort mit einer Meldung ab.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const PROJECT = 'demo-spielwerk';
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) {
  console.error('Abbruch: Die Firebase-Emulatoren laufen nicht (FIRESTORE_EMULATOR_HOST und FIREBASE_DATABASE_EMULATOR_HOST fehlen).\nStart mit: npm test (im Ordner tests/rules)');
  process.exit(2);
}
for (const h of [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_DATABASE_EMULATOR_HOST]) {
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(h)) { console.error('Abbruch: Die Emulatoren müssen lokal laufen, nicht auf ' + h); process.exit(2); }
}

// die Bibliotheken aus tests/rules/node_modules (npm install) oder aus dem aktuellen Ordner
const here = fileURLToPath(new URL('.', import.meta.url));
async function load(name) {
  for (const base of [here, process.cwd() + '/']) {
    try { return await import(pathToFileURL(createRequire(base).resolve(name)).href); } catch { /* next */ }
  }
  console.error(`Abbruch: ${name} fehlt. Im Ordner tests/rules "npm install" ausführen.`);
  process.exit(2);
}
const RUT = await load('@firebase/rules-unit-testing');
const firebase = (await load('firebase/compat/app')).default;
await load('firebase/compat/firestore');
await load('firebase/compat/database');
const { initializeTestEnvironment, assertFails, assertSucceeds } = RUT;
const FV = firebase.firestore.FieldValue, TS = firebase.firestore.Timestamp, SV = firebase.database.ServerValue;

const root = fileURLToPath(new URL('../../', import.meta.url));
const [fh, fp] = process.env.FIRESTORE_EMULATOR_HOST.split(/:(?=\d+$)/);
const [dh, dp] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(/:(?=\d+$)/);
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { rules: readFileSync(root + 'firebase/firestore.rules', 'utf8'), host: fh, port: +fp },
  database: { rules: readFileSync(root + 'firebase/database.rules.json', 'utf8'), host: dh, port: +dp },
});

// ---------- künstliche Identitäten ----------
const member = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@beispiel.invalid`, email_verified: verified, firebase: { sign_in_provider: 'password' } });
const guest = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } });
const ctx = {
  a: member('kontoA'), b: member('kontoB'), u: member('unbestaetigt', false),
  admin: member('admin1'), adminU: member('admin2', false), g: guest('gast1'), g2: guest('gast2'), nobody: env.unauthenticatedContext(),
};
const fs = (c) => c.firestore();
const rt = (c) => c.database();
const PA = 'PidKontoA0000000001', PB = 'PidKontoB0000000001';

let pass = 0, fail = 0;
const out = [];
async function test(name, fn) {
  try { await fn(); pass++; out.push(`  ok    ${name}`); } catch (e) { fail++; out.push(`  FAIL  ${name}: ${e?.message || e}`); }
}
const ok = (p) => assertSucceeds(p);
const no = (p) => assertFails(p);
const iso = () => new Date().toISOString();

async function seed() {
  await env.clearFirestore();
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await d.doc('admins/admin1').set({ name: 'Admin' });
    await d.doc('admins/admin2').set({ name: 'Admin ohne Bestätigung' });
    await d.doc('site/config').set({ banner: '', names: 'badname\nverboten' });
    await d.doc('pids/kontoB').set({ p: PB });
    await d.doc('owners/' + PB).set({ u: 'kontoB' });
    await d.doc('lb/kontoA').set({ name: 'Anna alt', times: { t01: { ms: 20000, cps: [1, 2], at: iso() } }, likes: { wabbelball: 1 }, seen: { wabbelball: '2026-12-01' } });
    const r = c.database();
    await r.ref('admins/admin1').set(true);
  });
}

// ---------- Firestore ----------
async function firestoreTests() {
  await seed();
  const A = fs(ctx.a), B = fs(ctx.b);

  await test('SW-06: Konto A legt öffentliche Spieler-ID an (pids + owners zusammen)', async () => {
    const bt = A.batch(); bt.set(A.doc('pids/kontoA'), { p: PA }); bt.set(A.doc('owners/' + PA), { u: 'kontoA' });
    await ok(bt.commit());
  });
  await test('SW-06: die Spieler-ID lässt sich nicht nachträglich ändern', () => no(A.doc('pids/kontoA').set({ p: 'AndereId000000000001' })));
  await test('SW-06: fremde Spieler-ID kann nicht übernommen werden', async () => {
    const bt = B.batch(); bt.set(B.doc('owners/' + PA), { u: 'kontoB' });
    await no(bt.commit());
  });
  await test('SW-06: owners/ ist nicht lesbar (Konto-ID bleibt privat)', () => no(fs(ctx.nobody).doc('owners/' + PA).get()));
  await test('SW-06: pids/ nur für die Person selbst', async () => { await ok(A.doc('pids/kontoA').get()); await no(B.doc('pids/kontoA').get()); });
  await test('unbestätigtes Konto bekommt keine Spieler-ID', async () => {
    const U = fs(ctx.u), bt = U.batch(); bt.set(U.doc('pids/unbestaetigt'), { p: 'PidUnbest0000000001' }); bt.set(U.doc('owners/PidUnbest0000000001'), { u: 'unbestaetigt' });
    await no(bt.commit());
  });

  const base = { name: 'Anna', v: 2, wb: { xp: 120, level: 2, wins: 1, at: iso() } };
  await test('SW-02/05: gültiger Bestenlisten-Eintrag', () => ok(A.doc('board/' + PA).set(base)));
  await test('SW-02: unbekanntes Feld wird abgewiesen', () => no(A.doc('board/' + PA).set({ ...base, vf: { xp: 1 } }, { merge: true })));
  await test('SW-02: Stufe ausserhalb des Bereichs wird abgewiesen', () => no(A.doc('board/' + PA).set({ wb: { xp: 120, level: 99, wins: 1 } }, { merge: true })));
  await test('SW-05: Text statt Zahl wird abgewiesen', () => no(A.doc('board/' + PA).set({ wb: { xp: '<b>x</b>', level: 2, wins: 1 } }, { merge: true })));
  await test('SW-05: Sterne über dem Maximum (Bridge 108) werden abgewiesen', () => no(A.doc('board/' + PA).set({ be: { stars: 500, levels: 3 } }, { merge: true })));
  await test('SW-05: Zeit einer Strecke mit lk', () => ok(A.doc('board/' + PA).set({ lk: 't01', times: { t01: { ms: 19500, c: '4000,9000', at: iso() } } }, { merge: true })));
  await test('SW-05: zwei neue Strecken auf einmal werden abgewiesen', () => no(A.doc('board/' + PA).set({ lk: 't02', times: { t02: { ms: 19500 }, t03: { ms: 19500 } } }, { merge: true })));
  await test('SW-05: Eintrag ohne passenden lk wird abgewiesen', () => no(A.doc('board/' + PA).set({ lk: 't09', times: { t04: { ms: 19500 } } }, { merge: true })));
  await test('SW-05: übergrosse Zwischenzeiten werden abgewiesen', () => no(A.doc('board/' + PA).set({ lk: 't05', times: { t05: { ms: 19500, c: '1,'.repeat(400) } } }, { merge: true })));
  await test('SW-05: alte Tageswerte entfernen geht', async () => {
    await ok(A.doc('board/' + PA).set({ lk: 'd20261201', fwd: { d20261201: { score: 10, wave: 1, kills: 2, acc: 0.5 } } }, { merge: true }));
    await ok(A.doc('board/' + PA).set({ lk: 'd20261215', fwd: { d20261201: FV.delete(), d20261215: { score: 12, wave: 1, kills: 2, acc: 0.5 } } }, { merge: true }));
  });
  await test('SW-02: anderes Konto schreibt nicht in A', () => no(B.doc('board/' + PA).set({ wb: { xp: 9999, level: 10, wins: 50 } }, { merge: true })));
  await test('Gast schreibt nicht in die Bestenliste', () => no(fs(ctx.g).doc('board/' + PA).set({ name: 'X' }, { merge: true })));
  await test('gesperrter Name wird abgewiesen', () => no(A.doc('board/' + PA).set({ name: 'BadName' }, { merge: true })));
  await test('Name mit < > wird abgewiesen', () => no(A.doc('board/' + PA).set({ name: '<img src=x>' }, { merge: true })));
  await test('SW-02: Geist in erlaubter Grösse', () => ok(A.doc(`board/${PA}/ghosts/t01`).set({ ms: 19500, data: 'QUJD', hz: 30 })));
  await test('SW-05: Geist mit fremden Zeichen wird abgewiesen', () => no(A.doc(`board/${PA}/ghosts/t01`).set({ ms: 19500, data: 'ab<c', hz: 30 })));
  await test('SW-05: zu grosser Geist wird abgewiesen', () => no(A.doc(`board/${PA}/ghosts/t02`).set({ ms: 19500, data: 'A'.repeat(240004), hz: 30 })));

  // Sperren
  await test('Sperre: Admin setzt Timeout für A', () => ok(fs(ctx.admin).doc('mod/kontoA').set({ bu: TS.fromMillis(Date.now() + 3600e3), bp: false, bw: 'Test', ba: FV.serverTimestamp() })));
  await test('Sperre: gesperrtes Konto schreibt nicht in die Bestenliste', () => no(A.doc('board/' + PA).set({ wb: { xp: 130, level: 2, wins: 1 } }, { merge: true })));
  await test('Sperre: A sieht die eigene Sperre', () => ok(A.doc('mod/kontoA').get()));
  await test('Sperre: B sieht die Sperre von A nicht', () => no(B.doc('mod/kontoA').get()));
  await test('Sperre: A kann die eigene Sperre nicht löschen', () => no(A.doc('mod/kontoA').delete()));
  await test('Sperre: Admin hebt die Sperre auf, danach geht es wieder', async () => {
    await ok(fs(ctx.admin).doc('mod/kontoA').delete());
    await ok(A.doc('board/' + PA).set({ wb: { xp: 130, level: 2, wins: 1 } }, { merge: true }));
  });
  await test('Sperre: Bann für immer', async () => {
    await ok(fs(ctx.admin).doc('mod/kontoA').set({ bp: true, ba: FV.serverTimestamp() }));
    await no(A.doc('board/' + PA).set({ wb: { xp: 131, level: 2, wins: 1 } }, { merge: true }));
    await ok(fs(ctx.admin).doc('mod/kontoA').delete());
  });
  await test('Sperre: nur der Admin setzt Sperren', async () => { await no(B.doc('mod/kontoA').set({ bp: true })); await no(fs(ctx.adminU).doc('mod/kontoA').set({ bp: true })); });

  // Admin-Umbenennung
  await test('Admin ersetzt einen Namen in der Bestenliste', () => ok(fs(ctx.admin).doc('board/' + PA).set({ name: 'Spieler' }, { merge: true })));

  // Strecken
  const tr = { o: PA, by: 'Anna', code: 'PR1.' + 'a'.repeat(40), at: iso() };
  await test('SW-05: Strecke teilen', () => ok(A.doc('tracks/c0123abcd').set(tr)));
  await test('SW-05: zu lange Strecke wird abgewiesen', () => no(A.doc('tracks/c0123abce').set({ ...tr, code: 'PR1.' + 'a'.repeat(12000) })));
  await test('SW-05: fremde Spieler-ID beim Teilen wird abgewiesen', () => no(B.doc('tracks/c0123abcf').set({ ...tr, o: PA })));
  await test('B löscht die Strecke von A nicht', () => no(B.doc('tracks/c0123abcd').delete()));
  await test('Admin löscht eine Strecke', () => ok(fs(ctx.admin).doc('tracks/c0123abcd').delete()));

  // Stimmen
  await test('SW-06: Stimme und Summe zusammen', () => ok(A.runTransaction(async (t) => {
    t.set(A.doc('votes/kontoA'), { g: { wabbelball: 1 }, k: 'wabbelball' });
    t.set(A.doc('stats/likes'), { up: { wabbelball: 1 }, down: {} });
  })));
  await test('SW-06: Summe ohne Stimme lässt sich nicht erhöhen', () => no(A.doc('stats/likes').set({ up: { wabbelball: 5 }, down: {} })));
  await test('SW-06: Stimme ohne Summe wird abgewiesen', () => no(A.doc('votes/kontoA').set({ g: { wabbelball: -1 }, k: 'wabbelball' })));
  await test('SW-06: Stimme wechseln (hoch zu runter)', () => ok(A.runTransaction(async (t) => {
    t.set(A.doc('votes/kontoA'), { g: { wabbelball: -1 }, k: 'wabbelball' });
    t.set(A.doc('stats/likes'), { up: { wabbelball: 0 }, down: { wabbelball: 1 } });
  })));
  await test('SW-06: Summe springt nicht um zwei', () => no(A.runTransaction(async (t) => {
    t.set(A.doc('votes/kontoA'), { g: { wabbelball: 1 }, k: 'wabbelball' });
    t.set(A.doc('stats/likes'), { up: { wabbelball: 2 }, down: { wabbelball: 0 } });
  })));
  await test('SW-06: zwei Spiele in einem Schreibvorgang werden abgewiesen', () => no(A.runTransaction(async (t) => {
    t.set(A.doc('votes/kontoA'), { g: { wabbelball: 1, flaggen: 1 }, k: 'flaggen' });
    t.set(A.doc('stats/likes'), { up: { wabbelball: 1, flaggen: 1 }, down: { wabbelball: 0 } });
  })));
  await test('SW-06: Stimme zurücknehmen', () => ok(A.runTransaction(async (t) => {
    t.set(A.doc('votes/kontoA'), { g: {}, k: 'wabbelball' });
    t.set(A.doc('stats/likes'), { up: { wabbelball: 0 }, down: { wabbelball: 0 } });
  })));
  await test('SW-06: einzelne Stimmen sind privat', async () => { await no(B.doc('votes/kontoA').get()); await ok(fs(ctx.nobody).doc('stats/likes').get()); });
  await test('Gast stimmt nicht ab', () => no(fs(ctx.g).runTransaction(async (t) => {
    t.set(fs(ctx.g).doc('votes/gast1'), { g: { flaggen: 1 }, k: 'flaggen' });
    t.set(fs(ctx.g).doc('stats/likes'), { up: { wabbelball: 0, flaggen: 1 }, down: { wabbelball: 1 } });
  })));

  // Spielerverzeichnis
  const G = fs(ctx.g);
  await test('Verzeichnis: Gast trägt seinen Namen ein', () => ok(G.doc('players/gast1').set({ n: 'Gletscherfuchs', o: '', k: 'g', s: FV.serverTimestamp() })));
  await test('Verzeichnis: Gast gibt sich nicht als Konto aus', () => no(fs(ctx.g2).doc('players/gast2').set({ n: 'Fuchs', o: '', k: 'm', s: FV.serverTimestamp() })));
  await test('Verzeichnis: gleicher Name gleich nochmals wird gebremst', () => no(G.doc('players/gast1').set({ n: 'Gletscherfuchs', o: '', k: 'g', s: FV.serverTimestamp() })));
  await test('Verzeichnis: neuer Name geht sofort', () => ok(G.doc('players/gast1').set({ n: 'Bergdohle', o: 'Bergdohle', k: 'g', s: FV.serverTimestamp() })));
  await test('Verzeichnis: gesperrter Name wird abgewiesen', () => no(G.doc('players/gast1').set({ n: 'verboten', o: '', k: 'g', s: FV.serverTimestamp() })));
  await test('Verzeichnis: andere sehen den Eintrag nicht', async () => { await no(A.doc('players/gast1').get()); await no(A.collection('players').get()); });
  await test('Verzeichnis: der Admin sieht alle Einträge', () => ok(fs(ctx.admin).collection('players').orderBy('s', 'desc').limit(50).get()));
  await test('Verzeichnis: unbestätigter Admin sieht nichts', () => no(fs(ctx.adminU).collection('players').get()));

  // Einstellungen der Seite
  const cfg = { banner: 'Hallo', games: { overdrive: { title: 'Overdrive X' } }, off: { overdrive: 1, pcstore: 2 }, pause: { on: true, from: null, until: TS.fromMillis(Date.now() + 3600e3), plan: true, slots: '123450800-1200,672200-0600', title: 'Spielwerk macht Pause', text: 'Bis gleich' }, names: 'badname\nverboten' };
  await test('SW-11: der Admin speichert gültige Einstellungen', () => ok(fs(ctx.admin).doc('site/config').set(cfg)));
  await test('SW-11: ungültiger Stundenplan wird abgewiesen', () => no(fs(ctx.admin).doc('site/config').set({ ...cfg, pause: { ...cfg.pause, slots: '9x' } })));
  await test('SW-11: unbekanntes Spiel wird abgewiesen', () => no(fs(ctx.admin).doc('site/config').set({ ...cfg, off: { ufo: 1 } })));
  await test('SW-11: zusätzliches Feld wird abgewiesen', () => no(fs(ctx.admin).doc('site/config').set({ ...cfg, script: '<script>' })));
  // Firestore wertet pro Anfrage höchstens 1000 Ausdrücke aus: jede gültige Konfiguration muss hineinpassen
  // (bis 15.12.2026 scheiterte das Speichern ab 6 Spielen mit eigenen Texten)
  const GAMES12 = ['wabbelball', 'flaggen', 'pcstore', 'overdrive', 'bridge', 'rope', 'pinball', 'aircraft', 'factory', 'hoehenrausch', 'firnwache', 'polyrush'];
  const xs = (n) => 'x'.repeat(n);
  // der grösste Stundenplan: 40 Zeiten, alle mit allen Tagen
  const slotsMax = Array.from({ length: 40 }, (_, i) => `1234567${String(i % 24).padStart(2, '0')}00-${String((i + 1) % 24).padStart(2, '0')}30`).join(',');
  const full = {
    banner: xs(240), v: 2, names: 'gesperrt\n'.repeat(2222).slice(0, 20000),
    games: Object.fromEntries(GAMES12.map((g) => [g, { title: xs(40), hook: xs(140), tagline: xs(300), badge: xs(20) }])),
    off: Object.fromEntries(GAMES12.map((g, i) => [g, i % 2 ? 1 : 2])),
    pause: { on: true, from: TS.fromMillis(Date.now() + 3600e3), until: TS.fromMillis(Date.now() + 7200e3), plan: true, slots: slotsMax, title: xs(60), text: xs(300) },
  };
  const legacy = { banner: '', games: { bridge: { badge: '' }, flaggen: { badge: '' }, hoehenrausch: { title: 'Murmelirun' }, overdrive: { badge: '' }, pcstore: { badge: '' }, rope: { badge: '' } } };
  const mine = { ...legacy, off: {}, names: '', v: 2, pause: { on: true, plan: false, slots: '', title: '', text: '' } };
  const seedCfg = (d) => env.withSecurityRulesDisabled((c) => (d ? c.firestore().doc('site/config').set(d) : c.firestore().doc('site/config').delete()));
  const adminCfg = (d) => fs(ctx.admin).doc('site/config').set(d);
  await test('SW-11: alte Konfiguration mit 6 Spieltexten lässt sich weiter speichern', async () => { await seedCfg(legacy); await ok(adminCfg(mine)); });
  await test('SW-11: alles ausgereizt (12 Spiele mit allen Texten, voller Stundenplan) neu anlegen', async () => { await seedCfg(null); await ok(adminCfg(full)); });
  await test('SW-11: alles ausgereizt, dann nur einen Spieltext oder die Pause ändern', async () => {
    await seedCfg(full);
    await ok(adminCfg({ ...full, games: { ...full.games, bridge: { title: 'Neu' } } }));
    await ok(adminCfg({ ...full, games: { ...full.games, bridge: { title: 'Neu' } }, pause: { ...full.pause, on: false } }));
  });
  await test('SW-11: Spieltexte und Pausentext mit Zeilenumbruch', () => ok(adminCfg({ ...mine, games: { ...mine.games, rope: { tagline: 'Zeile 1\nZeile 2' } }, pause: { ...mine.pause, text: 'Bis\nbald' } })));
  await test('SW-11: falsche Spieltexte werden abgewiesen', async () => {
    const g = (o) => ({ ...mine, games: { ...mine.games, bridge: o } });
    for (const bad of [{ title: xs(41) }, { tagline: xs(301) }, { badge: xs(21) }, { title: 7 }, { title: ['a'] }, { color: 'rot' }]) await no(adminCfg(g(bad)));
    await no(adminCfg({ ...mine, games: { ...mine.games, bridge: 'x' } }));
    await no(adminCfg({ ...mine, games: { ufo: { title: 'x' } } }));
  });
  await test('SW-11: falsche Werte bei Spiele an/aus, Pause und Ankündigung werden abgewiesen', async () => {
    for (const off of [{ overdrive: 3 }, { overdrive: 0 }, { overdrive: '1' }, { ufo: 1 }]) await no(adminCfg({ ...mine, off }));
    for (const p of [{ title: xs(61) }, { text: 5 }, { on: 'ja' }, { until: 123 }, { slots: slotsMax + ',12345670000-0100' }, { x: 1 }]) await no(adminCfg({ ...mine, pause: { ...mine.pause, ...p } }));
    await no(adminCfg({ ...mine, pause: 'an' }));
    await no(adminCfg({ ...mine, banner: xs(241) }));
  });
  await seedCfg(cfg);
  await test('SW-11: andere Dokumente in site/ sind gesperrt', () => no(fs(ctx.admin).doc('site/other').set({ banner: 'x' })));
  await test('SW-11: Konfiguration löschen ist gesperrt', () => no(fs(ctx.admin).doc('site/config').delete()));
  await test('SW-11: normales Konto, Gast, unbestätigter Admin schreiben nicht', async () => {
    await no(A.doc('site/config').set(cfg)); await no(G.doc('site/config').set(cfg)); await no(fs(ctx.adminU).doc('site/config').set(cfg));
  });
  await test('SW-11: Rolle kann sich niemand selbst geben', async () => { await no(A.doc('admins/kontoA').set({ name: 'ich' })); await no(fs(ctx.admin).doc('admins/kontoB').set({ name: 'B' })); });
  await test('SW-11: nach dem Entzug der Rolle wird abgewiesen', async () => {
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('admins/admin1').delete());
    await no(fs(ctx.admin).doc('site/config').set(cfg));
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('admins/admin1').set({ name: 'Admin' }));
  });

  // private Daten
  await test('SW-09: Profil ohne E-Mail anlegen', () => ok(A.doc('users/kontoA').set({ first: 'Anna', last: 'Test', created: FV.serverTimestamp() })));
  await test('SW-09: E-Mail im Profil wird abgewiesen', () => no(B.doc('users/kontoB').set({ first: 'Ben', last: 'Test', email: 'b@beispiel.invalid', created: FV.serverTimestamp() })));
  await test('SW-09: Erstellzeitpunkt bleibt fest', () => no(A.doc('users/kontoA').set({ first: 'Anna', last: 'Test', created: TS.fromMillis(0) })));
  await test('SW-09: fremdes Profil nicht lesbar', () => no(B.doc('users/kontoA').get()));
  const head = (k, n = 1, v = '{}') => ({ k, t: Date.now(), st: FV.serverTimestamp(), del: false, n, v });
  await test('SW-09: bekannter Spielstand', () => ok(A.doc('saves/kontoA/keys/k_polyrush%2Ev1').set(head('polyrush.v1'))));
  await test('SW-07/09: fremder Schlüssel wird abgewiesen', () => no(A.doc('saves/kontoA/keys/k_fremd%2Ekey').set(head('fremd.key'))));
  await test('SW-09: Dokument-ID passt nicht zum Schlüssel', () => no(A.doc('saves/kontoA/keys/k_pinball%2Ev1').set(head('polyrush.v1'))));
  await test('SW-09: Sicherungskopie (.bak) wird nicht gesendet', () => no(A.doc('saves/kontoA/keys/k_pinball%2Ev1%2Ebak').set(head('pinball.v1.bak'))));
  await test('SW-09: Spielstand in zwei Teilen', async () => {
    const t = Date.now(), bt = A.batch();
    bt.set(A.doc('saves/kontoA/keys/k_wabbelball%2Esave'), { k: 'wabbelball.save', t, st: FV.serverTimestamp(), del: false, n: 2, v: 'a' });
    bt.set(A.doc('saves/kontoA/keys/k_wabbelball%2Esave~1'), { k: 'wabbelball.save', t, st: FV.serverTimestamp(), i: 1, v: 'b' });
    await ok(bt.commit());
  });
  await test('SW-09: Teil ohne passenden Kopf wird abgewiesen', () => no(A.doc('saves/kontoA/keys/k_wabbelball%2Esave~2').set({ k: 'wabbelball.save', t: 1, st: FV.serverTimestamp(), i: 2, v: 'c' })));
  await test('SW-09: zu viele Teile werden abgewiesen', () => no(A.doc('saves/kontoA/keys/k_pinball%2Ev1').set(head('pinball.v1', 40))));
  await test('SW-09: Spielstände anderer sind gesperrt', async () => { await no(B.doc('saves/kontoA/keys/k_polyrush%2Ev1').get()); await no(B.doc('saves/kontoA/keys/k_polyrush%2Ev1').set(head('polyrush.v1'))); });
  await test('Gäste speichern nicht in der Cloud', () => no(G.doc('saves/gast1/keys/k_polyrush%2Ev1').set(head('polyrush.v1'))));
  // SW-13: Konto löschen
  await test('SW-13: während der Sperre schreibt das Konto keine Spielstände', async () => {
    await ok(fs(ctx.admin).doc('mod/kontoA').set({ bp: true, bw: 'Konto wird gelöscht' }));
    await no(A.doc('saves/kontoA/keys/k_polyrush%2Ev1').set(head('polyrush.v1')));
    await no(A.doc('users/kontoA').set({ first: 'Anna', last: 'Neu', created: FV.serverTimestamp() }));
  });
  await test('SW-13: der Admin listet und löscht die Spielstände und das Profil', async () => {
    const D = fs(ctx.admin);
    const list = await ok(D.collection('saves/kontoA/keys').get());
    for (const d of list.docs) await ok(d.ref.delete());
    await ok(D.doc('users/kontoA').delete());
    await no(D.doc('saves/kontoA/keys/k_polyrush%2Ev1').get()); // einzeln lesen: nur die Person selbst
    await ok(D.doc('mod/kontoA').delete());
  });
  await test('SW-13: andere Konten listen keine fremden Spielstände', () => no(B.collection('saves/kontoA/keys').get()));

  // Übernahme alter Einträge durch den Admin
  await test('SW-06: der Admin vergibt eine Spieler-ID für einen alten Eintrag', async () => {
    const D = fs(ctx.admin), bt = D.batch(); bt.set(D.doc('pids/altkonto'), { p: 'PidAltKonto00000001' }); bt.set(D.doc('owners/PidAltKonto00000001'), { u: 'altkonto' });
    await ok(bt.commit());
    await ok(D.doc('board/PidAltKonto00000001').set({ name: 'Alt', v: 2, wb: { xp: 10, level: 1, wins: 0 } }));
  });
  await test('SW-06: ein normales Konto vergibt keine Spieler-ID für andere', async () => {
    const bt = B.batch(); bt.set(B.doc('pids/fremd'), { p: 'PidFremd00000000001' }); bt.set(B.doc('owners/PidFremd00000000001'), { u: 'fremd' });
    await no(bt.commit());
  });

  // alte Bestenliste
  await test('alte Bestenliste: lesen geht', () => ok(fs(ctx.nobody).doc('lb/kontoA').get()));
  await test('alte Bestenliste: neu schreiben geht nicht mehr', () => no(A.doc('lb/kontoA').set({ name: 'Anna' }, { merge: true })));
  await test('alte Bestenliste: B löscht nicht den Eintrag von A', () => no(B.doc('lb/kontoA').delete()));
  await test('alte Bestenliste: als übernommen markieren (für einen Rückfall bleibt der Eintrag)', async () => {
    await no(B.doc('lb/kontoA').update({ moved: true }));
    await no(A.doc('lb/kontoA').update({ moved: true, name: 'Neu' }));
    await ok(A.doc('lb/kontoA').update({ moved: true }));
  });
  await test('alte Bestenliste: A löscht den eigenen alten Eintrag', () => ok(A.doc('lb/kontoA').delete()));
}

// ---------- Realtime Database (Online-Räume) ----------
async function databaseTests() {
  await seed();
  const H = rt(ctx.a), Gu = rt(ctx.g), T = rt(ctx.b);
  const room = 'rooms/wb-abcd23';
  const x = () => Date.now() + 3600e3;
  await test('SW-03: Host erstellt einen Raum mit einem Gästeplatz', () => ok(H.ref(room).set({ meta: { s: '1', x: x() }, seat: { 0: 'kontoA' }, peers: { 0: { p: '{}' } } })));
  await test('SW-03: ein anderes Konto übernimmt den Raum nicht', () => no(T.ref(room).set({ meta: { s: '1', x: x() }, seat: { 0: 'kontoB' } })));
  await test('SW-03: Raum ohne gültige Ablaufzeit wird abgewiesen', () => no(T.ref('rooms/wb-zzzz22').set({ meta: { s: '1', x: Date.now() + 864e5 }, seat: { 0: 'kontoB' } })));
  await test('SW-03: Fremde sehen nur, dass der Raum existiert', async () => { await ok(T.ref(room + '/meta').get()); await no(T.ref(room + '/peers').get()); await no(T.ref(room + '/seat').get()); });
  await test('SW-03: Gast nimmt den freien Platz', () => ok(Gu.ref(room + '/seat/1').set('gast1')));
  await test('SW-10: Raum voll: kein zweiter Gast', async () => { await no(T.ref(room + '/seat/1').set('kontoB')); await no(T.ref(room + '/seat/2').set('kontoB')); });
  await test('SW-03: Gast schreibt nur den eigenen Platz', async () => { await ok(Gu.ref(room + '/peers/1').set({ p: '{"v":"wb1"}' })); await no(Gu.ref(room + '/peers/0').set({ p: '{}' })); });
  await test('SW-03: Mitglieder lesen, Fremde nicht', async () => { await ok(Gu.ref(room + '/peers').get()); await ok(H.ref(room + '/peers').get()); await no(T.ref(room + '/peers').get()); });
  await test('SW-03: Fremde schreiben keine Präsenz', () => no(T.ref(room + '/peers/1/p').set('{}')));
  await test('SW-10: zu grosse Präsenz wird abgewiesen', () => no(Gu.ref(room + '/peers/1').set({ p: 'x'.repeat(8001) })));
  await test('SW-03: Host gibt einen Platz frei, danach hat der Gast keinen Zugriff mehr', async () => {
    await ok(H.ref(room + '/seat/1').remove());
    await no(Gu.ref(room + '/peers').get());
  });
  await test('SW-03: Gast kommt zurück (Reconnect) und verlässt den Raum', async () => {
    await ok(Gu.ref().update({ [room + '/seat/1']: 'gast1', [room + '/peers/1']: { p: '{}' } }));
    await ok(Gu.ref(room + '/peers/1').remove());
    await ok(Gu.ref(room + '/seat/1').remove());
  });
  await test('SW-10: Host verlängert die Ablaufzeit, andere nicht', async () => { await ok(H.ref(room + '/meta/x').set(x())); await no(Gu.ref(room + '/meta/x').set(x())); });
  await test('SW-10: abgelaufene Räume darf jeder entfernen, laufende nicht', async () => {
    await env.withSecurityRulesDisabled((c) => c.database().ref('rooms/ox-old22').set({ meta: { s: '123', x: Date.now() - 1000 }, seat: { 0: 'kontoB' } }));
    await no(T.ref(room).remove());
    await ok(Gu.ref('rooms/ox-old22').remove());
  });
  await test('SW-03: Raumname mit fremden Zeichen wird abgewiesen', () => no(H.ref('rooms/xx-ABCD').set({ meta: { s: '1', x: x() }, seat: { 0: 'kontoA' } })));
  await test('Sperre: gesperrte Person nimmt keinen Platz und erstellt keinen Raum', async () => {
    await ok(rt(ctx.admin).ref('bans/kontoB').set(Date.now() + 3600e3));
    await no(T.ref(room + '/seat/1').set('kontoB'));
    await no(T.ref('rooms/ox-neu22').set({ meta: { s: '123', x: x() }, seat: { 0: 'kontoB' } }));
    await ok(rt(ctx.admin).ref('bans/kontoB').remove());
    await ok(T.ref('rooms/ox-neu22').set({ meta: { s: '123', x: x() }, seat: { 0: 'kontoB' } }));
  });
  await test('Sperre: nur RTDB-Admins setzen Sperren', () => no(T.ref('bans/gast1').set(Date.now() + 1e6)));
  await test('SW-03: Gegnersuche: eigener Eintrag mit Zuordnung', () => ok(Gu.ref().update({ 'lobby/wb/pgast1abcdef': { p: '{"seek":1}' }, 'lobbyown/pgast1abcdef': 'gast1' })));
  await test('SW-03: Gegnersuche: fremden Eintrag überschreiben geht nicht', () => no(T.ref('lobby/wb/pgast1abcdef').set({ p: '{}' })));
  await test('SW-03: Gegnersuche: alle Angemeldeten lesen, die Zuordnung bleibt privat', async () => { await ok(T.ref('lobby/wb').get()); await no(T.ref('lobbyown').get()); await no(rt(ctx.nobody).ref('lobby/wb').get()); });
  await test('SW-10: Gegnersuche: grosse Einträge werden abgewiesen', () => no(Gu.ref('lobby/wb/pgast1abcdef/p').set('x'.repeat(1600))));
  await test('SW-03: Gegnersuche: Eintrag beim Gehen entfernen', () => ok(Gu.ref().update({ 'lobby/wb/pgast1abcdef': null, 'lobbyown/pgast1abcdef': null })));
}

await firestoreTests();
await databaseTests();
await env.cleanup();
console.log(out.join('\n'));
console.log(`\nRegeln: ${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
