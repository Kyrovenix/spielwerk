// Tests for the systems around the match: KI levels, replays (recording, playback, sharing),
// statistics, experience and levels, unlocks, achievements, the save game (checking, migration,
// backup, damaged data), key bindings and the training drills.
// Run with:  node tests/wabbelball-systems.test.mjs
const W = new URL('../games/wabbelball/', import.meta.url).href;

const { Match } = await import(W + 'core/match.js');
const R = await import(W + 'core/rules.js');
const { AIController, AI_LEVELS } = await import(W + 'core/ai.js');
const RP = await import(W + 'core/replay.js');
const { MatchStats } = await import(W + 'core/stats.js');
const PR = await import(W + 'data/progression.js');
const { ACHIEVEMENTS, checkAchievements } = await import(W + 'data/achievements.js');
const ST = await import(W + 'save/store.js');
const IN = await import(W + 'input/input.js');
const { Drill, Tutorial, launch } = await import(W + 'game/training.js');
const K = await import(W + 'core/constants.js');
const { rng } = await import(W + 'core/rng.js');
const { T } = await import(W + 'data/texts.js');
const C = await import(W + 'data/content.js');

let pass = 0, fail = 0;
const results = [];
const only = process.argv[2] || '';
async function test(name, fn) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  try { const info = await fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.stack || e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };

// an AI match, reproducible (no time budget)
function aiMatch(skillL, skillR, seed, mode = 'quick', rec = false) {
  const m = new Match(R.rulesFor(mode), { seed });
  const a = new AIController(0, { skill: skillL, seed: seed + 1, budgetMs: Infinity }), b = new AIController(1, { skill: skillR, seed: seed + 2, budgetMs: Infinity });
  const r = rec ? new RP.Recorder({ mode, players: [{ name: 'A' }, { name: 'B' }] }) : null;
  const st = new MatchStats();
  for (let i = 0; i < 75 * 1200 && !m.over; i++) {
    const ka = a.input(m), kb = b.input(m);
    r?.input(m.s.tick + 1, ka, kb);
    const ev = m.step(ka, kb);
    st.feed(ev, m);
    r?.events(ev, m);
  }
  return { m, r, st };
}

// ---------- AI ----------
await test('KI: stärkere Stufen schlagen schwächere (Experte gegen Anfänger, Schwer gegen Leicht)', () => {
  let a = 0, b = 0;
  for (let s = 0; s < 4; s++) { if (aiMatch(4, 0, 100 + s).m.s.winner === 0) a++; if (aiMatch(1, 3, 200 + s).m.s.winner === 1) b++; }
  ok(a >= 4 && b >= 3, `Experte ${a}/4, Schwer ${b}/4`);
  return `Experte gewinnt ${a}/4, Schwer gewinnt ${b}/4`;
});

await test('KI: Ballwechsel werden mit der Stufe länger, Denkzeit bleibt im Budget', () => {
  const avg = (s) => { const { st } = aiMatch(s, s, 300 + s * 7); return st.contacts / Math.max(1, st.rallies); };
  const lo = avg(0), hi = avg(4);
  ok(hi > lo * 1.5, `Anfänger ${lo.toFixed(1)}, Experte ${hi.toFixed(1)}`);
  const ai = new AIController(0, { skill: 4, seed: 9, budgetMs: 1.5 });
  const m = new Match(R.rulesFor('standard'), { seed: 9 });
  let worst = 0;
  for (let i = 0; i < 3000; i++) { const t0 = performance.now(); const k = ai.input(m); worst = Math.max(worst, performance.now() - t0); m.step(k, 0); }
  ok(worst < 25, `längste Denkzeit ${worst.toFixed(1)} ms`);
  return `Berührungen pro Ballwechsel ${lo.toFixed(1)} → ${hi.toFixed(1)}, längste Denkzeit ${worst.toFixed(1)} ms`;
});

// Share of gentle lobs (as a new player sends them: high and slow from the other half) that a level
// gets back over the net. Reproducible: fixed seeds, no time budget.
function gentleReturn(skill, n) {
  const r = rng(4242);
  let back = 0;
  for (let t = 0; t < n; t++) {
    const X = t % 2, m = new Match(R.rulesFor('standard'), { seed: 7 + t });
    const ai = new AIController(X, { skill, seed: 300 + t, budgetMs: Infinity });
    for (let i = 0; i < 40; i++) m.step(0, 0);
    const a = (r.range(55, 80) * Math.PI) / 180, sx = X ? r.range(100, 330) : r.range(470, 700);
    launch(m, sx, r.range(280, 360), (X ? 1 : -1) * K.BALL_HIT_SPEED * Math.cos(a), -K.BALL_HIT_SPEED * Math.sin(a));
    let touched = false, done = false;
    for (let i = 0; i < 500 && !done; i++) {
      const k = ai.input(m);
      for (const e of m.step(X ? 0 : k, X ? k : 0)) { if (e.t === 'hit' && e.counted && e.side === X) touched = true; if (e.t === 'point') done = true; }
      if (touched && (X ? m.p.ball.x < K.NET_X - 40 : m.p.ball.x > K.NET_X + 40)) { back++; done = true; }
    }
  }
  return back / n;
}

await test('KI: Anfänger und Leicht lassen einfache Bälle oft fallen, Normal kaum', () => {
  const b = gentleReturn(0, 120), e = gentleReturn(1, 120), nm = gentleReturn(2, 120);
  ok(b >= 0.4 && b <= 0.72, `Anfänger ${b.toFixed(2)}`);
  ok(e >= b + 0.1 && e <= 0.9, `Leicht ${e.toFixed(2)}`);
  ok(nm >= 0.9, `Normal ${nm.toFixed(2)}`);
  const pc = (x) => `${Math.round(x * 100)} %`;
  return `einfache Bälle zurückgespielt: Anfänger ${pc(b)}, Leicht ${pc(e)}, Normal ${pc(nm)}`;
});

await test('KI: alle Stufen und Stile spielen ohne Fehler ein Match zu Ende', () => {
  for (const [i, l] of AI_LEVELS.entries()) for (const style of ['allround', 'angriff', 'abwehr', 'taktik', 'netz']) {
    const m = new Match(R.rulesFor('quick'), { seed: i * 13 + style.length });
    const a = new AIController(0, { skill: i, style, seed: 1, budgetMs: Infinity }), b = new AIController(1, { skill: 2, seed: 2, budgetMs: Infinity });
    for (let k = 0; k < 75 * 900 && !m.over; k++) m.step(a.input(m), b.input(m));
    ok(m.over, `${l.id}/${style} nicht fertig`);
  }
});

// ---------- replays ----------
await test('Wiederholung: Aufnahme und Wiedergabe ergeben exakt dasselbe Match', () => {
  const { m, r } = aiMatch(3, 2, 77, 'standard', true);
  const rep = r.finish(m);
  ok(rep.inputs.length < rep.ticks, 'nur Änderungen gespeichert');
  const pl = new RP.ReplayPlayer(rep);
  ok(pl.index(), 'Fingerabdruck stimmt');
  pl.seek(Math.floor(rep.ticks / 2));
  ok(pl.tick === Math.floor(rep.ticks / 2), 'Springen');
  pl.seek(100);
  while (!pl.done) pl.step();
  ok(pl.m.hash() === rep.hash && pl.m.s.score.join() === m.s.score.join(), 'nach Rückspulen gleiches Ende');
  ok(rep.highlights.length >= 1 && rep.highlights.every((h) => h.b > h.a), 'Highlights gefunden');
  return `${rep.ticks} Schritte, ${rep.inputs.length / 2} Tastenwechsel, ${rep.highlights.length} Highlights`;
});

await test('Wiederholung: Code zum Teilen hin und zurück, kaputte Codes werden abgelehnt', async () => {
  const { m, r } = aiMatch(2, 2, 88, 'quick', true);
  const rep = RP.cleanReplay(r.finish(m));
  const code = await RP.encodeReplay(rep);
  ok(code.startsWith('WB1.'), 'gepackt');
  const back = await RP.decodeReplay(code);
  ok(new RP.ReplayPlayer(back).index(), 'eingefügter Code spielt exakt ab');
  for (const bad of ['', 'hallo', 'WB1.AAAA', code.slice(0, code.length / 2), 'WB1J.' + Buffer.from('{"v":1}').toString('base64url')]) {
    let err = '';
    try { await RP.decodeReplay(bad); } catch (e) { err = e.message; }
    ok(err && /[äöüÄÖÜß]|Code|Wiederholung|Eingaben|Version|Physik/.test(err), `kein deutscher Fehler für ${bad.slice(0, 20)}: ${err}`);
  }
  const other = { ...rep, physics: 99 };
  ok(RP.validateReplay(other).includes('Physik'), 'andere Physikversion erkannt');
  return `Code ${code.length} Zeichen`;
});

// ---------- statistics ----------
await test('Statistik: Punkte, Berührungen und Fehler passen zum Spielstand', () => {
  const { m, st } = aiMatch(3, 3, 55, 'standard');
  const s = st.summary(m);
  ok(s.side[0].points === m.s.score[0] && s.side[1].points === m.s.score[1], 'Punkte = Spielstand (ein Satz)');
  ok(s.rallies === m.s.rally, 'Anzahl Ballwechsel');
  ok(s.side[0].faultsGround + s.side[0].faultsTouches + s.side[1].faultsGround + s.side[1].faultsTouches === s.rallies, 'jeder Ballwechsel endet mit genau einem Fehler');
  ok(s.contacts === s.side[0].hits + s.side[1].hits, 'Berührungen');
  ok(s.maxBallKmh > 50 && s.maxBallKmh < 200, `Ballgeschwindigkeit ${s.maxBallKmh}`);
  return `${s.score.join(':')}, ${s.rallies} Ballwechsel, längster ${s.longestRally}, ${s.maxBallKmh} km/h`;
});

// ---------- progression ----------
await test('Stufen: 50 Stufen, erste schnell, spätere langsamer; Erfahrung pro Match', () => {
  ok(PR.levelInfo(0).level === 1 && PR.levelInfo(99).level === 1 && PR.levelInfo(100).level === 2, 'Stufe 2 bei 100 EP');
  let total = 0;
  for (let l = 1; l < 50; l++) { ok(PR.xpToNext(l + 1) >= PR.xpToNext(l) || l === 49, 'steigend'); total += PR.xpToNext(l); }
  ok(PR.levelInfo(total).level === 50 && PR.levelInfo(total * 10).level === 50, 'Stufe 50 ist das Maximum');
  const win = PR.matchXp({ kind: 'ai', counted: true, won: true, points: 15, aiLevel: 'expert', longestRally: 30, firstToday: true });
  const lose = PR.matchXp({ kind: 'ai', counted: true, won: false, points: 3, aiLevel: 'beginner', longestRally: 4 });
  ok(win.total > lose.total && lose.total > 0, 'Sieg gibt mehr');
  ok(PR.matchXp({ kind: 'ai', counted: false }).total === 0, 'abgebrochenes Match gibt nichts');
  const m10 = Math.round(Array.from({ length: 9 }, (_, i) => PR.xpToNext(i + 1)).reduce((a, b) => a + b) / 170);
  return `Stufe 50 nach ${total} EP, Stufe 10 nach etwa ${m10} Matches`;
});

await test('Freischaltungen: nur durch Spielen, nichts zu kaufen; Mindestumfang erfüllt', () => {
  const p = ST.defaults();
  const start = PR.unlockedSet(p);
  ok(start.has('color:blue') && start.has('map:classic') && start.has('ball:classic') && !start.has('skin:gold'), 'Startauswahl');
  ok(C.COLORS.length >= 12 && C.SKINS.length >= 10 && C.BALLS.length >= 8 && C.MAPS.length >= 6, 'Mindestanzahl Inhalte');
  for (const x of [...C.COLORS, ...C.SKINS, ...C.BALLS, ...C.MAPS]) if (x.unlock) ok(PR.unlockText(x.unlock).length > 3, `Text für ${x.id}`);
  p.progress.xp = 1e6; p.stats.wins = 100; p.stats.matches = 100; p.stats.drillsDone = 6; p.stats.longestRally = 50;
  for (const l of AI_LEVELS) p.stats.vsAi[l.id].w = 1;
  for (const mp of C.MAPS) p.stats.maps[mp.id] = 1;
  for (const a of ACHIEVEMENTS.slice(0, 12)) p.achievements[a.id] = 1;
  const all = PR.unlockedSet(p);
  ok(all.size === C.COLORS.length + C.SKINS.length + C.BALLS.length + C.MAPS.length, `alles freischaltbar: ${all.size}`);
  ok(PR.newlyUnlocked(start, all).length === all.size - start.size, 'neu freigeschaltet');
});

await test('Erfolge: mindestens 20, jeder erreichbar, keiner doppelt vergeben', () => {
  ok(ACHIEVEMENTS.length >= 20 && new Set(ACHIEVEMENTS.map((a) => a.id)).size === ACHIEVEMENTS.length, 'Anzahl und eindeutige Namen');
  const p = ST.defaults();
  ok(checkAchievements(p, null).length === 0, 'neues Profil hat keine');
  Object.assign(p.stats, { matches: 300, wins: 120, bestStreak: 8, longestRally: 70, maxBallKmh: 120, local: 2, seconds: 9000, drillsDone: 6 });
  p.stats.online = { m: 3, w: 2, l: 1 };
  for (const l of AI_LEVELS) p.stats.vsAi[l.id].w = 2;
  p.stats.modes.bo5.w = 1;
  for (const mp of C.MAPS) p.stats.maps[mp.id] = 1;
  for (const d of Object.keys(p.training)) p.training[d].done = true;
  p.tutorialDone = true; p.flags.favReplay = true; p.progress.xp = 1e6;
  const r = { counted: true, won: true, points: 15, against: 0, comeback: 6, savedMatchBall: true, smashes: 12, blocks: 6, aces: 4, map: 'night' };
  const got = checkAchievements(p, r);
  ok(got.length === ACHIEVEMENTS.length, `erreicht: ${got.length} von ${ACHIEVEMENTS.length}`);
  ok(checkAchievements(p, r).length === 0, 'nicht doppelt');
  return `${ACHIEVEMENTS.length} Erfolge`;
});

// ---------- save game ----------
await test('Spielstand: Prüfung begrenzt und bereinigt alle Werte', () => {
  const d = ST.validate({ player: { name: '<b>x</b>'.repeat(10), color: 'neon', skin: 'gold', ball: 1 }, settings: { master: 7, particles: -2, quality: 'mega', bindings: { kb1: { left: ['Escape'] } } }, progress: { xp: -5 }, stats: { wins: 'viele', vsAi: { expert: { w: 1e99 } } }, achievements: { 'first-win': 123, 'gibt-es-nicht': 1 }, history: [null, { score: [1e9, -1] }] });
  ok(!d.player.name.includes('<') && d.player.name.length <= 16 && d.player.color === 'blue' && d.player.skin === 'gold' && d.player.ball === 'classic', 'Spieler');
  ok(d.settings.master === 1 && d.settings.particles === 0 && d.settings.quality === 'auto', 'Einstellungen');
  ok(d.settings.bindings.kb1.left[0] === 'KeyA', 'reservierte Taste abgelehnt');
  ok(d.progress.xp === 0 && d.stats.wins === 0 && d.stats.vsAi.expert.w === 1e9, 'Zahlen');
  ok(d.achievements['first-win'] === 123 && !('gibt-es-nicht' in d.achievements), 'Erfolge');
  ok(d.history.length === 1 && d.history[0].score[0] === 999 && d.history[0].score[1] === 0, 'Verlauf');
});

await test('Spielstand: Migration von Version 1, Sicherung, beschädigte Daten, neuere Version', () => {
  const ls = new ST.MemoryStorage();
  ls.setItem(ST.SAVE_KEY, JSON.stringify({ v: 1, name: 'Alt', color: 'red', xp: 500, settings: { volume: 0.3 } }));
  let s = new ST.Store(ls);
  ok(s.data.player.name === 'Alt' && s.data.player.color === 'red' && s.data.progress.xp === 500 && s.data.settings.master === 0.3 && s.data.v === ST.SAVE_VERSION, 'Version 1 übernommen');
  ok(ls.getItem(ST.SAVE_KEY + '.bak'), 'Sicherung angelegt');
  s.data.stats.wins = 7; s.flush();
  ls.setItem(ST.SAVE_KEY, '{kaputt');
  s = new ST.Store(ls);
  ok(s.notice === 'recovered' && s.data.player.name === 'Alt', 'aus der Sicherung geladen');
  ok(ls.getItem(ST.SAVE_KEY + '.bad') === '{kaputt', 'beschädigte Daten aufbewahrt');
  ls.setItem(ST.SAVE_KEY, '{kaputt'); ls.removeItem(ST.SAVE_KEY + '.bak');
  s = new ST.Store(ls);
  ok(s.notice === 'resetBroken' && s.data.progress.xp === 0, 'ohne Sicherung: Neubeginn mit Meldung');
  ls.setItem(ST.SAVE_KEY, JSON.stringify({ v: 99, player: { name: 'Zukunft' } }));
  s = new ST.Store(ls);
  ok(s.readOnly && s.notice === 'newer' && !s.flush(), 'neuere Version wird nicht überschrieben');
});

await test('Spielstand: Export und Import, Zurücksetzen löscht nur Wabbelball', () => {
  const ls = new ST.MemoryStorage();
  ls.setItem('polyrush.v1', 'andere Spiele bleiben');
  const s = new ST.Store(ls);
  s.data.player.name = 'Exporte'; s.data.progress.xp = 1234; s.flush();
  const text = s.exportText();
  const t = new ST.Store(new ST.MemoryStorage());
  ok(t.importText(text) && t.data.player.name === 'Exporte' && t.data.progress.xp === 1234, 'Import');
  ok(!t.importText('Unsinn') && !t.importText('WBSAVE.%%%'), 'falscher Text abgelehnt');
  s.reset();
  ok(s.data.progress.xp === 0 && ls.getItem('polyrush.v1') === 'andere Spiele bleiben', 'nur eigene Daten zurückgesetzt');
});

// ---------- key bindings ----------
await test('Tastenbelegung: Standard, Konflikte, reservierte Tasten', () => {
  const d = IN.cleanBindings(null);
  ok(d.kb1.left[0] === 'KeyA' && d.kb1.right[0] === 'KeyD' && d.kb1.jump[0] === 'KeyW' && d.kb2.left[0] === 'ArrowLeft' && d.kb2.jump[0] === 'ArrowUp', 'Standard laut Vorgabe');
  const c = IN.cleanBindings({ kb1: { jump: ['ArrowUp'] }, kb2: { jump: ['ArrowUp'] } });
  ok(c.kb1.jump[0] === 'ArrowUp' && !c.kb2.jump.includes('ArrowUp') && c.kb2.jump.length === 0 || c.kb2.jump.every((k) => k !== 'ArrowUp'), 'keine Taste doppelt');
  ok(IN.keyOwner(d, 'KeyD').join() === 'kb1,right' && IN.keyOwner(d, 'KeyQ') === null, 'Besitzer');
  ok(IN.keyName('ArrowLeft') === 'Pfeil links' && IN.keyName('Space') === 'Leertaste' && IN.keyName('KeyW') === 'W', 'deutsche Namen');
  ok(IN.padButtonName(0, 'ps') === '✕' && IN.padButtonName(0, 'xbox') === 'A', 'Controller-Namen');
});

// ---------- training ----------
await test('Training: jede Übung baut Versuche auf und zählt Erfolge nur bei echten Treffern', () => {
  for (const id of ['serve', 'receive', 'juggle', 'smash', 'block', 'target']) {
    const d = new Drill(id);
    const m = new Match(d.rules, { seed: 3, training: true, hooks: { respawn: (mm) => d.respawn(mm) } });
    d.begin(m);
    const right = d.rightSource();
    for (let i = 0; i < 75 * 30; i++) { const ev = m.step(0, right ? right.read(m) : 0); for (const e of ev) d.event(e, { m }); }
    ok(d.count === 0 || id === 'block' || id === 'receive', `${id}: Erfolg ohne eigenes Spiel (${d.count})`);
    ok(m.s.phase !== 'end', `${id}: läuft`);
  }
  // serve drill with a scripted serve: jump under the ball and hit it over the net
  const d = new Drill('serve');
  const m = new Match(d.rules, { seed: 4, training: true, hooks: { respawn: (mm) => d.respawn(mm) } });
  d.begin(m);
  const ai = new AIController(0, { skill: 4, seed: 5, budgetMs: Infinity });
  for (let i = 0; i < 75 * 120 && !d.done; i++) { const ev = m.step(ai.input(m), 0); for (const e of ev) d.event(e, { m }); }
  ok(d.done && d.count >= 10, `Aufschlagübung mit KI-Händen: ${d.count}`);
  return 'Aufschlagübung durch die KI geschafft';
});

await test('Anleitung: 7 Schritte mit Texten, Schritt 1 erkennt das Laufen zu den Markierungen', () => {
  const tu = new Tutorial({ left: 'A', right: 'D', jump: 'W' });
  ok(T.tutorial.steps.length === 7 && tu.n === 7, '7 Schritte');
  const m = new Match(tu.rules, { seed: 1, training: true, hooks: { respawn: (mm) => tu.respawn(mm) } });
  tu.begin(m);
  const ses = { m };
  let i = 0;
  // run left to the first mark, then right to the second
  for (; i < 300 && !tu.ok; i++) { const target = tu.spots.find((s) => !s.done)?.x ?? 0; const me = m.p.blobs[0].x; m.step(me > target + 4 ? 1 : me < target - 4 ? 2 : 0, 0); tu.tick(ses); }
  ok(tu.ok, 'Schritt 1 geschafft');
  ok(tu.status().text === T.tutorial.steps[0].done, 'Erfolgstext');
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
