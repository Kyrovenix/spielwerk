// Tests for the Flaggenquiz: the data set (195 states, flag files and their proportions, the
// similarity lists), the questions (four different answers, exactly one right, the right one on
// a random place, the three difficulty levels), the rounds (no flag twice, the endless round, the
// round of mistakes), the learning levels, records, the save game and the leaderboard rows.
// Run with:  node tests/flaggen.test.mjs   (no dependencies; the game modules run without a browser)
import fs from 'fs';

const P = new URL('../games/flaggen/', import.meta.url);
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { COUNTRIES, REGIONS, SIMILAR, LOOKALIKE, NAMELIKE } = await import(new URL('data.js', P));
const Q = await import(new URL('quiz.js', P));
const S = await import(new URL('save.js', P));
const { Leaderboard } = await import(new URL('../../shared/net.js', P));

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { const info = fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
// a seeded random function, so failures can be repeated
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const CODES = new Set(COUNTRIES.map((c) => c.c));

// ---------- the data set ----------
// the 193 members of the United Nations (ISO 3166-1 codes)
const UN = 'af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cr ci hr cu cy cz kp cd dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa kr md ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd sr se ch sy tj th tl tg to tt tn tr tm tv ug ua ae gb tz us uy uz vu ve vn ye zm zw'.split(' ');

test('195 Staaten: 193 UNO-Mitglieder, Vatikanstadt und Palästina', () => {
  ok(UN.length === 193 && new Set(UN).size === 193, 'Liste der UNO-Mitglieder');
  ok(COUNTRIES.length === 195, `${COUNTRIES.length} Staaten`);
  ok(CODES.size === 195, 'doppelte Codes');
  for (const c of UN) ok(CODES.has(c), `UNO-Mitglied fehlt: ${c}`);
  ok(CODES.has('va') && CODES.has('ps'), 'Beobachterstaaten fehlen');
});

test('Namen eindeutig, jedes Land mit Hauptstadt und Kontinent', () => {
  const names = COUNTRIES.map((c) => c.n);
  ok(new Set(names).size === 195, 'doppelte Namen');
  const regs = new Set(REGIONS.map((r) => r.id));
  for (const c of COUNTRIES) {
    ok(c.n && c.cap && c.n.trim() === c.n, `Name oder Hauptstadt fehlt: ${c.c}`);
    ok(regs.has(c.reg) && c.reg !== 'world', `Kontinent: ${c.c}`);
    ok([1, 2, 3].includes(c.k), `Bekanntheit: ${c.c}`);
    ok(!/ß/.test(c.n + c.cap + (c.note || '')), `Schweizer Schreibung (ss): ${c.c}`);
  }
});

test('Kontinente: 45 Europa, 47 Asien, 54 Afrika, 23 Nord-, 12 Südamerika, 14 Ozeanien', () => {
  const n = {};
  for (const c of COUNTRIES) n[c.reg] = (n[c.reg] || 0) + 1;
  const want = { eu: 45, as: 47, af: 54, na: 23, sa: 12, oc: 14 };
  for (const [k, v] of Object.entries(want)) ok(n[k] === v, `${k}: ${n[k]} statt ${v}`);
});

test('Jede Flagge liegt als SVG im Projekt, mit viewBox und den Proportionen aus den Daten', () => {
  let bytes = 0;
  for (const c of COUNTRIES) {
    const f = new URL(`flags/${c.c}.svg`, P);
    ok(fs.existsSync(f), `Datei fehlt: ${c.c}.svg`);
    const s = fs.readFileSync(f, 'utf8');
    bytes += s.length;
    const root = s.match(/<svg\b[^>]*>/)?.[0] || '';
    const vb = root.match(/viewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
    const w = +root.match(/\swidth="([\d.]+)"/)?.[1], h = +root.match(/\sheight="([\d.]+)"/)?.[1];
    ok(vb && vb.length === 4, `viewBox fehlt: ${c.c}`);
    ok(Math.abs(vb[2] / vb[3] - c.r) < 0.002, `Proportion ${c.c}: ${vb[2] / vb[3]} statt ${c.r}`);
    ok(w && h && Math.abs(w / h - c.r) < 0.002, `width/height passen nicht zur viewBox: ${c.c}`);
    ok(!/<script|href="http|xlink:href="http|<image\b/i.test(s), `externe Inhalte oder Skripte in ${c.c}.svg`);
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
});

test('Proportionen: Schweiz und Vatikan quadratisch, Nepal höher als breit, Katar 11:28', () => {
  const r = (c) => COUNTRIES.find((x) => x.c === c).r;
  ok(r('ch') === 1 && r('va') === 1, 'quadratisch');
  ok(r('np') < 1, 'Nepal');
  ok(Math.abs(r('qa') - 28 / 11) < 0.001, 'Katar');
  ok(Math.abs(r('be') - 15 / 13) < 0.001 && Math.abs(r('ne') - 7 / 6) < 0.001 && Math.abs(r('us') - 1.9) < 0.001, 'Belgien, Niger, USA');
  for (const c of COUNTRIES) if (c.fmt && c.c !== 'tg') { const [h, w] = c.fmt.split(':').map(Number); ok(Math.abs(w / h - c.r) < 0.01, `Format ${c.c}: ${c.fmt}`); }
});

test('Ähnlichkeitslisten: 20 Flaggen je Land, aufsteigend, gültige Codes', () => {
  for (const c of COUNTRIES) {
    const l = SIMILAR[c.c];
    ok(Array.isArray(l) && l.length === 20, `Liste ${c.c}`);
    for (let i = 0; i < l.length; i++) {
      ok(CODES.has(l[i][0]) && l[i][0] !== c.c, `Code ${c.c}: ${l[i][0]}`);
      if (i) ok(l[i][1] >= l[i - 1][1], `Reihenfolge ${c.c}`);
    }
  }
  for (const g of [...LOOKALIKE, ...NAMELIKE]) for (const c of g) ok(CODES.has(c), `Gruppe mit unbekanntem Code ${c}`);
  const close = (a, b) => SIMILAR[a].slice(0, 5).some(([k]) => k === b);
  ok(close('ro', 'td') && close('id', 'mc') && close('au', 'nz') && close('ie', 'ci'), 'bekannte Doppelgänger fehlen oben in den Listen');
});

// ---------- questions ----------
test('Jede Frage: vier verschiedene Antworten, genau eine richtig (alle Länder, alle Stufen)', () => {
  const rnd = rng(7);
  let n = 0;
  for (const diff of ['easy', 'medium', 'hard']) {
    for (const c of COUNTRIES) {
      for (const reg of ['world', c.reg]) {
        const q = Q.question(c.c, diff, reg, rnd);
        ok(q.options.length === 4, `${c.c} ${diff}: ${q.options.length} Antworten`);
        ok(new Set(q.options).size === 4, `${c.c} ${diff}: doppelte Antwort`);
        ok(new Set(q.options.map((o) => Q.BY.get(o).n)).size === 4, `${c.c} ${diff}: doppelter Name`);
        ok(q.options.filter((o) => o === c.c).length === 1 && q.options[q.answer] === c.c, `${c.c} ${diff}: richtige Antwort`);
        for (const o of q.options) ok(CODES.has(o), `${c.c} ${diff}: unbekannte Antwort ${o}`);
        n++;
      }
    }
  }
  return `${n} Fragen`;
});

test('Die richtige Antwort steht zufällig auf Platz 1 bis 4', () => {
  const rnd = rng(11), at = [0, 0, 0, 0], N = 8000;
  for (let i = 0; i < N; i++) at[Q.question(COUNTRIES[i % 195].c, 'medium', 'world', rnd).answer]++;
  for (const k of at) ok(Math.abs(k / N - 0.25) < 0.02, `Verteilung ${at.join('/')}`);
  return at.map((k) => `${Math.round((k / N) * 100)} %`).join(' · ');
});

test('Einfach: nur bekannte Länder, Antworten mit klar verschiedenen Flaggen', () => {
  const rnd = rng(3);
  for (const reg of ['world', 'eu', 'as', 'af', 'na', 'sa', 'oc']) {
    const pool = Q.pool(reg, 'easy');
    ok(pool.length > 0, `leerer Pool ${reg}`);
    for (const code of pool) {
      ok(Q.BY.get(code).k <= 2, `unbekanntes Land im einfachen Pool: ${code}`);
      const near = Q.confusable(code);
      for (const d of Q.distractors(code, 'easy', reg, rnd)) {
        ok(Q.BY.get(d).k <= 2, `${code}: unbekannte Antwort ${d}`);
        ok(!near.has(d), `${code}: ähnliche Flagge ${d} als Antwort`);
      }
    }
  }
  return `${Q.pool('world', 'easy').length} bekannte Länder`;
});

test('Mittel: zufällige Antworten aus der gewählten Region', () => {
  const rnd = rng(5);
  for (const reg of ['eu', 'af', 'sa', 'oc']) for (const code of Q.pool(reg, 'medium')) for (const d of Q.distractors(code, 'medium', reg, rnd)) ok(Q.BY.get(d).reg === reg, `${code}: ${d} nicht aus ${reg}`);
  const seen = new Set();
  for (let i = 0; i < 200; i++) for (const d of Q.distractors('ch', 'medium', 'world', rnd)) seen.add(d);
  ok(seen.size > 100, `zu wenig Abwechslung (${seen.size})`);
});

test('Schwer: die bekannten Doppelgänger kommen als Antworten', () => {
  const rnd = rng(9);
  const hits = (code, other, n = 50) => { let k = 0; for (let i = 0; i < n; i++) if (Q.distractors(code, 'hard', 'world', rnd).includes(other)) k++; return k / n; };
  const pairs = [['ro', 'td'], ['td', 'ro'], ['id', 'mc'], ['mc', 'id'], ['au', 'nz'], ['nz', 'au'], ['ie', 'ci'], ['co', 'ec'], ['sn', 'ml'], ['jo', 'ps'], ['ht', 'li']];
  for (const [a, b] of pairs) ok(hits(a, b) >= 0.9, `${a} ohne ${b}`);
  // and they are really alike: the mean distance of the hard answers is far below the medium ones
  const mean = (diff) => { let s = 0, n = 0; for (const c of COUNTRIES) for (const d of Q.distractors(c.c, diff, 'world', rnd)) { const x = Q.distance(c.c, d); s += x == null ? 80 : x; n++; } return s / n; };
  const h = mean('hard'), m = mean('medium');
  ok(h < m - 25, `schwer ${h.toFixed(1)} / mittel ${m.toFixed(1)}`);
  return `Abstand schwer ${h.toFixed(0)}, mittel ${m.toFixed(0)}`;
});

// ---------- rounds ----------
test('Normale Runden: keine Flagge doppelt, richtige Anzahl', () => {
  const rnd = rng(21);
  for (const reg of ['world', 'eu', 'as', 'af', 'na', 'sa', 'oc']) for (const diff of ['easy', 'medium', 'hard']) for (const count of [10, 25, 50, 100, 'all']) {
    if (!Q.countFits(reg, diff, count)) continue;
    const r = new Q.Round({ reg, count, diff }, rnd);
    const want = count === 'all' ? Q.pool(reg, diff).length : count;
    ok(r.total === want, `${reg}/${diff}/${count}: ${r.total} statt ${want}`);
    const asked = [];
    for (let q = r.next(); q; q = r.next()) { asked.push(q.code); if (asked.length > 300) break; }
    ok(asked.length === want, `${reg}/${diff}/${count}: ${asked.length} Fragen`);
    ok(new Set(asked).size === asked.length, `${reg}/${diff}/${count}: Flagge doppelt`);
    for (const c of asked) ok(reg === 'world' || Q.BY.get(c).reg === reg, `${c} nicht aus ${reg}`);
  }
});

test('Alle Länder der Welt: jede der 195 Flaggen genau einmal', () => {
  const r = new Q.Round({ reg: 'world', count: 'all', diff: 'medium' }, rng(4));
  const asked = new Set();
  for (let q = r.next(); q; q = r.next()) asked.add(q.code);
  ok(asked.size === 195 && r.asked === 195, `${asked.size} Flaggen`);
});

test('Vorausschauen (zum Vorladen) verändert die Reihenfolge nicht', () => {
  const a = new Q.Round({ reg: 'eu', count: 25, diff: 'hard' }, rng(8)), b = new Q.Round({ reg: 'eu', count: 25, diff: 'hard' }, rng(8));
  const la = [], lb2 = [];
  for (let q = a.next(); q; q = a.next()) la.push(q.code);
  for (;;) { b.peek(0); b.peek(1); b.peek(2); const q = b.next(); if (!q) break; lb2.push(q.code); }
  ok(la.join() === lb2.join(), 'andere Reihenfolge');
});

test('Endlosmodus: jeder Durchgang fragt alle Flaggen der Region, nie zweimal hintereinander', () => {
  const r = new Q.Round({ reg: 'oc', count: 'endless', diff: 'medium' }, rng(13));
  ok(r.endless && r.total === Infinity, 'endlos');
  const asked = [];
  for (let i = 0; i < 14 * 6; i++) asked.push(r.next().code);
  for (let p = 0; p < 6; p++) ok(new Set(asked.slice(p * 14, p * 14 + 14)).size === 14, `Durchgang ${p + 1} unvollständig`);
  for (let i = 1; i < asked.length; i++) ok(asked[i] !== asked[i - 1], 'gleiche Flagge direkt nacheinander');
  ok(r.progress().pass === 6 && Math.abs(r.progress().share - 1) < 1e-9, 'Fortschritt');
});

test('Fehler wiederholen: genau die falsch beantworteten Flaggen', () => {
  const codes = ['ro', 'td', 'np', 'ch', 'kg'];
  const r = new Q.Round({ mode: 'review', codes, reg: 'world', diff: 'hard', count: 'all' }, rng(2));
  const asked = [];
  for (let q = r.next(); q; q = r.next()) asked.push(q.code);
  ok(asked.length === 5 && asked.slice().sort().join() === codes.slice().sort().join(), asked.join());
});

test('Anzahl Fragen: zu grosse Runden werden nicht angeboten', () => {
  ok(!Q.countFits('oc', 'medium', 25) && Q.countFits('oc', 'medium', 10) && Q.countFits('oc', 'medium', 'all') && Q.countFits('oc', 'medium', 'endless'), 'Ozeanien');
  ok(!Q.countFits('sa', 'easy', 10) && Q.roundSize('sa', 'easy', 'all') === Q.pool('sa', 'easy').length, 'Südamerika einfach');
  ok(Q.countFits('world', 'medium', 100) && Q.roundSize('world', 'medium', 100) === 100, 'Welt');
});

// ---------- learning levels ----------
test('Beherrscht erst nach drei verschiedenen Runden mit richtiger Antwort', () => {
  const d = S.defaults();
  ok(S.levelOf(d, 'ch') === 0, 'neu');
  let r = S.startRound(d);
  S.answer(d, 'ch', true, r);
  ok(S.levelOf(d, 'ch') === 1, 'nach Runde 1');
  S.answer(d, 'ch', true, r); S.answer(d, 'ch', true, r);
  ok(S.levelOf(d, 'ch') === 1, 'mehrere richtige Antworten in derselben Runde zählen nur einmal');
  r = S.startRound(d); S.answer(d, 'ch', true, r);
  ok(S.levelOf(d, 'ch') === 2, 'nach Runde 2: fast gelernt');
  r = S.startRound(d); S.answer(d, 'ch', true, r);
  ok(S.levelOf(d, 'ch') === 3 && S.masteredCount(d) === 1, 'nach Runde 3: beherrscht');
});

test('Ein Fehler setzt zurück und kommt auf die Fehlerliste, eine richtige Antwort nimmt ihn herunter', () => {
  const d = S.defaults();
  for (let i = 0; i < 4; i++) S.answer(d, 'td', true, S.startRound(d));
  ok(S.levelOf(d, 'td') === 3, 'beherrscht');
  const r = S.startRound(d);
  const lv = S.answer(d, 'td', false, r);
  ok(lv.before === 3 && lv.after === 1 && S.mistakes(d).includes('td'), 'zurückgesetzt und auf der Fehlerliste');
  S.answer(d, 'td', true, r);
  ok(!S.mistakes(d).includes('td') && d.flags.td.s === 0, 'in derselben Runde: von der Liste, aber kein Schritt');
  S.answer(d, 'td', true, S.startRound(d));
  ok(d.flags.td.s === 1 && d.flags.td.c === 6 && d.flags.td.w === 1, 'Zähler');
});

test('Lernkarten zählen als «In Bearbeitung», nie als beherrscht', () => {
  const d = S.defaults();
  for (let i = 0; i < 5; i++) S.sawCard(d, 'np');
  ok(S.levelOf(d, 'np') === 1 && d.stats.cards === 5, 'Lernkarte');
  const n = S.levelCounts(d);
  ok(n[1] === 1 && n[0] === 194, n.join('/'));
});

test('Rekorde: Quote, dann Zeit; Endlos die längste Serie; Abbrüche und Fehlerrunden zählen nicht', () => {
  const d = S.defaults();
  const base = { mode: 'quiz', reg: 'eu', count: 10, diff: 'medium', total: 10, streak: 4, done: true };
  ok(S.finishRound(d, { ...base, right: 8, ms: 60000 }).record, 'erster Rekord');
  ok(!S.finishRound(d, { ...base, right: 7, ms: 30000 }).record, 'schlechter');
  ok(S.finishRound(d, { ...base, right: 8, ms: 50000 }).record, 'gleich gut, schneller');
  ok(!S.finishRound(d, { ...base, right: 10, ms: 9000, done: false }).record, 'abgebrochen');
  ok(!S.finishRound(d, { ...base, mode: 'review', right: 10, ms: 9000 }).record, 'Fehlerrunde');
  ok(d.records['eu|10|medium'].right === 8 && d.records['eu|10|medium'].ms === 50000, 'gespeicherter Rekord');
  const e = { mode: 'quiz', reg: 'world', count: 'endless', diff: 'hard', done: true, ms: 1 };
  ok(S.finishRound(d, { ...e, right: 30, total: 40, streak: 12 }).record, 'endlos 1');
  ok(!S.finishRound(d, { ...e, right: 80, total: 90, streak: 11 }).record, 'endlos: kürzere Serie');
  ok(S.finishRound(d, { ...e, right: 31, total: 33, streak: 12 }).record, 'endlos: gleiche Serie, mehr richtig');
  ok(d.stats.rounds === 8 && d.stats.best === 12 && d.history.length === 8, 'Statistik und Verlauf');
});

// ---------- saving ----------
test('Speichern und Laden: der Fortschritt übersteht ein Neuladen', () => {
  store.clear();
  const d = S.defaults();
  const r = S.startRound(d);
  S.answer(d, 'ch', true, r); S.answer(d, 'np', false, r);
  d.settings.sound = false; d.settings.reg = 'af'; d.settings.count = 'endless'; d.settings.diff = 'hard';
  S.finishRound(d, { mode: 'quiz', reg: 'af', count: 'endless', diff: 'hard', right: 1, total: 2, ms: 4000, streak: 1, done: true });
  ok(S.save(d), 'speichern');
  const back = S.load();
  ok(!back.note, back.note);
  ok(JSON.stringify(back.data) === JSON.stringify(d), 'nicht identisch');
});

test('Beschädigte oder fremde Daten werden repariert, die Sicherung springt ein', () => {
  store.clear();
  const good = S.defaults();
  S.answer(good, 'de', true, S.startRound(good));
  S.save(good);
  S.answer(good, 'fr', true, good.round);
  S.save(good); // the backup now holds the state before this answer
  store.set(S.KEY, '{kaputt');
  const r = S.load();
  ok(r.note && r.data.flags.de?.c === 1 && !r.data.flags.fr, 'Sicherung nicht geladen');
  const junk = S.sanitize({ flags: { xx: { c: 3 }, ch: { c: 'abc', w: 2.6, s: 1e9, e: 'ja' }, fr: { c: -3 }, np: null }, stats: { answers: NaN }, settings: { reg: 'mars', count: 7, diff: 'ultra', sound: 0 }, records: { 'mars|10|easy': { right: 1, total: 1 }, 'eu|10|easy': { right: 50, total: 10, ms: 5 } }, history: 'x' });
  ok(!junk.flags.xx && !junk.flags.np && !junk.flags.fr && junk.flags.ch.c === 0 && junk.flags.ch.w === 3 && junk.flags.ch.s === 999 && junk.flags.ch.e === 1, 'Flaggen');
  ok(junk.settings.reg === 'world' && junk.settings.count === 10 && junk.settings.diff === 'medium' && junk.settings.sound === true, 'Einstellungen');
  ok(!junk.records['mars|10|easy'] && junk.records['eu|10|easy'].right === 10, 'Rekorde');
  ok(Array.isArray(junk.history) && junk.history.length === 0 && junk.stats.answers === 0, 'Rest');
});

test('Zurücksetzen löscht nur die eigenen Daten', () => {
  store.clear();
  store.set('ropephysics.v1', '{"keep":1}');
  store.set('spielwerk.profile', '{"name":"A"}');
  S.save(S.defaults()); S.save(S.defaults());
  S.reset();
  ok(!store.has(S.KEY) && !store.has(S.KEY + '.bak'), 'nicht gelöscht');
  ok(store.get('ropephysics.v1') === '{"keep":1}' && store.has('spielwerk.profile'), 'fremde Daten verändert');
});

// ---------- leaderboard ----------
test('Bestenliste: nach beherrschten Flaggen oder längster Serie, der eigene Stand ersetzt den alten', () => {
  const lb = new Leaderboard();
  lb.uid = 'me';
  lb.players.set('a', { name: 'Alpha', fq: { mastered: 120, streak: 30 } });
  lb.players.set('b', { name: 'Beta', fq: { mastered: 80, streak: 55 } });
  lb.players.set('me', { name: 'Ich', fq: { mastered: 10, streak: 5 } });
  lb.players.set('c', { name: 'Ohne Quiz' });
  let rows = lb.fqRows('mastered', { mastered: 90, streak: 7 }, 'Ich');
  ok(rows.map((r) => r.name).join() === 'Alpha,Ich,Beta', rows.map((r) => r.name).join());
  ok(rows[1].me && rows[1].mastered === 90 && rows[1].streak === 7, 'eigener Stand');
  rows = lb.fqRows('streak', null, 'Ich');
  ok(rows.map((r) => r.name).join() === 'Beta,Alpha,Ich', 'nach Serie');
  ok(lb.playerCount('flaggen') === 3, 'Spielerzahl');
});

console.log(`Flaggenquiz: ${pass} bestanden, ${fail} fehlgeschlagen\n` + results.join('\n'));
if (fail) process.exit(1);
