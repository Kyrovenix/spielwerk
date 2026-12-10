// Tests for Pinball Arcade: ball physics, flippers, plunger, ramps, gates, scoring, combos,
// missions, multiball, ball save, extra ball, tilt, stuck balls, saves and a long bot run
// on every table. Run with:  node tests/pinball.test.mjs
// (no dependencies; the game modules run without a browser)
const P = new URL('../games/pinball/', import.meta.url).href;

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { World, TICK, BALL_R } = await import(P + 'engine.js');
const { Game, MULTS, BASE } = await import(P + 'game.js');
const { TABLES } = await import(P + 'tables/index.js');
const save = await import(P + 'save.js');

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { const info = fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b} (±${tol})`);
const T = (id) => TABLES.find((t) => t.id === id);
const run = (w, sec, inp = {}) => { for (let i = 0; i < Math.round(sec / TICK); i++) w.tick(inp); };
// a bare box with one wall for the basic physics
function box(extra = {}) {
  return { W: 600, H: 1200, gravity: 1300, drainY: 5000, walls: [{ pts: [[0, 0], [0, 1200], [600, 1200], [600, 0], [0, 0]], mat: 'wood' }], flippers: [], ...extra };
}
let seed = 1;
Math.random = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };

// ---------- physics ----------
test('Kugel beschleunigt mit der Neigung des Spielfelds', () => {
  const w = new World(box());
  const b = w.addBall(300, 100);
  run(w, 0.5);
  const expect = 0.5 * 1300 * 0.25;
  near(b.y - 100, expect, expect * 0.08, 'Fallweg');
  ok(b.vy > 600 && b.vy < 660, `vy ${b.vy}`);
  return `${Math.round(b.y - 100)} mm in 0,5 s`;
});

test('Schnelle Kugel (6 m/s) fliegt nicht durch eine dünne Wand', () => {
  for (const v of [2000, 4000, 6000]) {
    const w = new World(box({ walls: [{ pts: [[100, 600], [500, 600]], mat: 'metal' }] , gravity: 0 }));
    w.g = 0;
    const b = w.addBall(300, 400, 0, v);
    run(w, 0.3);
    ok(b.y < 600 - BALL_R + 1, `Kugel bei ${v} mm/s auf der falschen Seite: y=${b.y.toFixed(1)}`);
    ok(b.vy < 0, 'prallt nicht zurück');
  }
});

test('Rückprall hängt vom Material ab: Gummi stärker als Metall', () => {
  const bounce = (mat) => { const w = new World(box({ walls: [{ pts: [[100, 600], [500, 600]], mat }] })); w.g = 0; const b = w.addBall(300, 500, 0, 2000); run(w, 0.2); return -b.vy; };
  const r = bounce('rubber'), m = bounce('metal');
  ok(r > m * 1.8, `Gummi ${r} vs Metall ${m}`);
  return `Gummi ${Math.round(r)} mm/s, Metall ${Math.round(m)} mm/s`;
});

test('Zwei Kugeln stossen zusammen und tauschen den Impuls', () => {
  const w = new World(box()); w.g = 0;
  const a = w.addBall(200, 600, 1500, 0), c = w.addBall(400, 600, -1500, 0);
  run(w, 0.15);
  ok(a.vx < -1000 && c.vx > 1000, `vx ${a.vx} ${c.vx}`);
  ok(Math.hypot(a.x - c.x, a.y - c.y) >= BALL_R * 2 - 0.5, 'Kugeln überlappen');
});

test('Flipper schlägt die Kugel: Abgang über 2 m/s', () => {
  const w = new World(T('neon').build());
  const f = w.flippers[0];
  const b = w.addBall(f.x + 55, f.y - 24); // on the lowered left flipper
  run(w, 0.05);
  run(w, 0.12, { L: true });
  ok(b.vy < -2000, `vy ${b.vy.toFixed(0)}`);
  return `${Math.round(b.speed)} mm/s`;
});

test('Zeitpunkt zählt: früher und später Schlag ergeben verschiedene Richtungen', () => {
  const dir = (wait) => {
    const w = new World(T('neon').build());
    const f = w.flippers[0];
    const b = w.addBall(f.x - 10, f.y - 60);
    run(w, wait); run(w, 0.15, { L: true });
    return Math.atan2(b.vy, b.vx);
  };
  const a1 = dir(0.12), a2 = dir(0.22);
  ok(Math.abs(a1 - a2) > 0.08, `${a1} ${a2}`);
  return `${((a1 * 180) / Math.PI).toFixed(0)}° vs ${((a2 * 180) / Math.PI).toFixed(0)}°`;
});

test('Gehaltener Flipper fängt die Kugel (Cradle)', () => {
  const w = new World(T('neon').build());
  const f = w.flippers[0];
  run(w, 0.1, { L: true });
  const b = w.addBall(f.x + 45, f.y - 70);
  run(w, 3, { L: true });
  ok(b.speed < 40, `Kugel rollt noch mit ${b.speed.toFixed(0)}`);
  ok(Math.hypot(b.x - f.x, b.y - f.y) < f.len + 20, 'Kugel liegt nicht auf dem Flipper');
});

test('Schnelle Kugel fällt nicht durch den Flipper', () => {
  for (const v of [3000, 5000]) {
    const w = new World(T('neon').build());
    const f = w.flippers[0];
    const tx = f.x + Math.cos(f.rest) * 45, ty = f.y + Math.sin(f.rest) * 45;
    const b = w.addBall(tx, ty - 120, 0, v);
    run(w, 0.15);
    ok(b.y < ty, `durch den Flipper bei ${v} mm/s`);
  }
});

test('Plunger: voller Zug bringt die Kugel ins Spiel, schwacher nicht', () => {
  const launch = (pull) => {
    const w = new World(T('neon').build());
    const b = w.addBall(512, 996);
    run(w, 0.6, { plunge: pull }); run(w, 2.5);
    return w.events.some((e) => e.id === 'inPlay') || b.x < 494;
  };
  ok(launch(1), 'voller Zug kommt nicht durchs Tor');
  ok(!launch(0.15), 'schwacher Zug kommt durch');
});

test('Einweg-Tor: hinauf frei, zurück gesperrt', () => {
  const w = new World(T('neon').build());
  const up = w.addBall(512, 330, 0, -1200);
  w.g = 0; run(w, 0.15);
  ok(up.y < 270, `nicht durch: y=${up.y.toFixed(0)}`);
  const w2 = new World(T('neon').build()); w2.g = 0;
  const down = w2.addBall(515, 240, 0, 1200);
  run(w2, 0.2);
  ok(!(down.x > 494 && down.y > 300), 'Kugel fällt zurück in die Abschussbahn');
});

test('Bumper stösst die Kugel aktiv weg', () => {
  const w = new World(T('neon').build());
  const bu = w.T.bumpers[0];
  const b = w.addBall(bu.x, bu.y - bu.r - BALL_R - 20, 0, 200);
  run(w, 0.15);
  ok(b.speed >= bu.kick * 0.85, `nur ${b.speed.toFixed(0)}`);
});

test('Rampe: schwache Kugel rollt zurück, starke schafft sie', () => {
  const tryRamp = (v) => {
    const w = new World(T('neon').build());
    const r = w.ramps[0];
    const p0 = r.path[0];
    const b = w.addBall(p0[0] - r.entryDir[0] * 20, p0[1] - r.entryDir[1] * 20, r.entryDir[0] * v, r.entryDir[1] * v);
    const ev = [];
    for (let i = 0; i < 300; i++) { w.tick({}); ev.push(...w.events.map((e) => e.type)); w.events.length = 0; }
    return { made: ev.includes('ramp'), fail: ev.includes('rampFail'), back: b.layer === 1 };
  };
  const slow = tryRamp(900), fast = tryRamp(2600);
  ok(!slow.made && slow.fail && slow.back, `langsam ${JSON.stringify(slow)}`);
  ok(fast.made, 'schnelle Kugel schafft die Rampe nicht');
});

test('Physik unabhängig von der Bildrate (30, 60 und 144 fps gleich)', () => {
  // the game loop collects frame time and runs whole ticks: any frame rate gives the same ticks
  const sim = (fps) => {
    const w = new World(T('space').build());
    const b = w.addBall(250, 200, 300, 0);
    let acc = 0, n = 0;
    while (n < 360) { acc += 1 / fps; while (acc >= TICK && n < 360) { w.tick({}); acc -= TICK; n++; } }
    return [b.x, b.y];
  };
  const a = sim(30), c = sim(144), d = sim(60);
  ok(a[0] === c[0] && a[1] === c[1] && a[0] === d[0], `${a} / ${c} / ${d}`);
});

// ---------- rules ----------
function game(id = 'neon', opts) { const t = T(id); const g = new Game(t.build(), t.Rules, opts); g.start(); return g; }
const ballOf = (g) => g.world.balls[0];
const launchIn = (g) => { const b = ballOf(g); b.x = 253; b.y = 640; b.lane = false; g.awaitLaunch = false; g.saveT = 0; g.saveUsed = true; return b; };

test('Punkte: ein Bumpertreffer zählt nur einmal pro Kontakt', () => {
  const g = game();
  const b = launchIn(g);
  const bu = g.T.bumpers[0];
  const before = g.score;
  const ev = { type: 'hit', kind: 'bumper', el: bu, ball: b, v: 800, x: bu.x, y: bu.y };
  g.handle(ev); g.handle(ev); g.handle(ev);
  ok(g.score - before === BASE.bumperLit, `vergeben: ${g.score - before}`);
});

test('Multiplikator: 1× 2× 3× 5× 10×, zurück auf 1× bei neuer Kugel', () => {
  const g = game();
  const seen = [g.mult];
  for (let i = 0; i < 5; i++) { g.multUp(); seen.push(g.mult); }
  ok(seen.join() === '1,2,3,5,10,10', seen.join());
  const s0 = g.score; g.award(100); ok(g.score - s0 === 1000, 'zählt nicht 10×');
  g.nextBall();
  ok(g.mult === 1, 'nicht zurückgesetzt');
});

test('Combo: Rampen in Folge zählen 1×, 2×, 3×, nach 4 Sekunden vorbei', () => {
  const g = game();
  launchIn(g);
  const s = [g.shot('ramp'), g.shot('ramp'), g.shot('orbitL')];
  ok(s.join() === '1,2,3', s.join());
  for (let i = 0; i < 500; i++) g.tick();
  ok(g.shot('ramp') === 1, 'Combo läuft weiter');
  ok(g.stats.maxCombo === 3);
});

test('Neon City: Mission «Energie-Bumper» mit drei Bumpern', () => {
  const g = game();
  const b = launchIn(g);
  for (const bu of g.T.bumpers) { g.world.t += 1; g.handle({ type: 'hit', kind: 'bumper', el: bu, ball: b, v: 800, x: bu.x, y: bu.y }); }
  ok(g.missions[0].done, 'Mission nicht erfüllt');
  ok(g.mult === 2, 'Mission erhöht den Multiplikator nicht');
});

test('Neon City: Energieziele, Rampe, Multiball mit drei echten Kugeln', () => {
  const g = game();
  const b = launchIn(g);
  for (const t of g.T.targets.filter((x) => x.group === 'energy')) { g.world.t += 1; g.handle({ type: 'hit', kind: 'target', el: t, ball: b, v: 900, nx: t.seg.nx, ny: t.seg.ny }); }
  ok(g.rules.mbLit, 'Multiball nicht bereit');
  g.handle({ type: 'ramp', id: 'cyber', el: g.T.ramps[0], ball: b });
  ok(g.mb.active, 'Multiball startet nicht');
  for (let i = 0; i < 600; i++) g.tick();
  ok(g.world.balls.length === 3, `${g.world.balls.length} Kugeln auf dem Feld`);
  ok(g.missions[3].done, 'Mission Multiball');
  // two balls drain: multiball ends, the player keeps the current ball number
  const ballNo = g.ball;
  g.saveT = 0; g.saveGrace = 0;
  g.drain(g.world.balls[0]); g.drain(g.world.balls[0]);
  ok(!g.mb.active, 'Multiball endet nicht');
  ok(g.ball === ballNo && g.state === 'play' && g.world.balls.length === 1, 'Multiball hat eine Kugel gekostet');
});

test('Jackpot im Multiball', () => {
  const g = game();
  const b = launchIn(g);
  g.rules.mbLit = true;
  g.handle({ type: 'ramp', id: 'cyber', el: g.T.ramps[0], ball: b });
  const s0 = g.score;
  g.handle({ type: 'ramp', id: 'cyber', el: g.T.ramps[0], ball: b });
  ok(g.stats.jackpots === 1 && g.score - s0 >= BASE.jackpot, `${g.stats.jackpots} Jackpots, +${g.score - s0}`);
});

test('Ball Save: verlorene Kugel kommt zurück, Kugelnummer bleibt', () => {
  const g = game();
  for (let i = 0; i < 200 && !g.saveT; i++) { g.setPlunge(i < 60 ? 1 : null); g.tick(); }
  ok(g.saveT > 0, 'Ball Save startet nicht nach dem Abschuss');
  g.drain(ballOf(g));
  ok(g.ball === 1 && g.state === 'play', 'Kugel verloren trotz Ball Save');
  ok(g.queue.length + g.world.balls.length === 1, 'keine neue Kugel');
});

test('Drei Kugeln, dann Game Over mit Bonus', () => {
  const g = game();
  for (let k = 0; k < 3; k++) {
    launchIn(g);
    g.award(1000);
    g.drain(ballOf(g));
    ok(g.state === 'bonus', 'kein Bonus');
    for (let i = 0; i < 600 && g.state === 'bonus'; i++) g.tick();
  }
  ok(g.state === 'over', `Zustand ${g.state}`);
  ok(g.stats.balls === 3);
});

test('Extrakugel: dieselbe Kugelnummer wird nochmals gespielt', () => {
  const g = game();
  launchIn(g);
  g.lightExtra(); ok(g.collectExtra(0, 0));
  g.drain(ballOf(g));
  for (let i = 0; i < 600 && g.state === 'bonus'; i++) g.tick();
  ok(g.ball === 1 && g.extraBalls === 0, `Kugel ${g.ball}`);
});

test('Tilt: zu viele Stösse sperren Flipper und Punkte', () => {
  const g = game();
  launchIn(g);
  for (let i = 0; i < 4; i++) g.nudge(0, -300);
  ok(g.tilted && g.world.flippers.every((f) => !f.enabled), 'kein Tilt');
  const s0 = g.score; g.award(5000);
  ok(g.score === s0, 'Punkte trotz Tilt');
  g.drain(ballOf(g));
  ok(g.bonusInfo.total === 0, 'Bonus trotz Tilt');
});

test('Einzelne Stösse mit Pause lösen keinen Tilt aus', () => {
  const g = game();
  launchIn(g);
  for (let k = 0; k < 6; k++) { g.nudge(200, -100); for (let i = 0; i < 400; i++) g.tick(); }
  ok(!g.tilted);
});

test('Feststeckende Kugel wird befreit, ohne dass sie zählt', () => {
  const g = game();
  const b = launchIn(g);
  // wedge the ball: no gravity, no movement
  g.world.g = 0; b.vx = 0; b.vy = 0;
  for (let i = 0; i < 120 * 9; i++) { b.vx = 0; b.vy = 0; g.tick(); }
  ok(g.ball === 1 && g.state === 'play', 'Kugel gilt als verloren');
  ok(!g.world.balls.includes(b), 'Kugel nicht ersetzt');
});

test('Space Explorer: zwei Kugeln andocken, dritte startet Multiball', () => {
  const g = game('space');
  launchIn(g);
  g.rules.lockLit = true;
  const st = g.T.saucers.find((s) => s.id === 'station');
  for (let k = 0; k < 3; k++) {
    const b = g.world.balls.find((x) => !x.held && !g.inLane(x)) || ballOf(g);
    b.x = st.x; b.y = st.y; b.vx = 0; b.vy = 0; b.held = { kind: 'saucer', obj: st, t: 0, sx: st.x, sy: st.y, k: 1 };
    g.handle({ type: 'saucerReady', id: 'station', el: st, ball: b });
    for (let i = 0; i < 300; i++) g.tick();
  }
  ok(g.mb.active, 'kein Multiball');
  ok(g.ballsInPlay >= 3, `${g.ballsInPlay} Kugeln`);
});

test('Jungle Temple: Glyphen öffnen das Tor, die Kammer gibt einen Schatz', () => {
  const g = game('jungle');
  const b = launchIn(g);
  for (const t of g.T.targets.filter((x) => x.group === 'glyph')) { g.world.t += 1; g.handle({ type: 'hit', kind: 'target', el: t, ball: b, v: 900, nx: t.seg.nx, ny: t.seg.ny }); }
  for (let i = 0; i < 120; i++) g.tick();
  ok(g.T.doors[0].open > 0.9, 'Tor bleibt zu');
  ok(g.missions[0].done);
  g.rules.onSaucer('chamber');
  ok(g.rules.found === 1 && g.rules.treasureX === 2, 'kein Schatz');
});

test('Turbo Racing: zwei Rampen ergeben eine Runde, schnelle Runde ist Rekord', () => {
  const g = game('turbo');
  const b = launchIn(g);
  g.handle({ type: 'ramp', id: 'rampL', el: g.T.ramps[0], ball: b });
  g.world.t += 4;
  g.handle({ type: 'ramp', id: 'rampR', el: g.T.ramps[1], ball: b });
  ok(g.rules.laps === 1 && g.missions[0].prog === 1, 'keine Runde');
  ok(g.missions[3].done, 'Rennrekord unter 6 s nicht erkannt');
});

test('Turbo Racing: Ampel nur in der richtigen Reihenfolge', () => {
  const g = game('turbo');
  const b = launchIn(g);
  const hit = (id) => { const t = g.T.targets.find((x) => x.id === id); g.world.t += 1; g.handle({ type: 'hit', kind: 'target', el: t, ball: b, v: 900, nx: t.seg.nx, ny: t.seg.ny }); };
  hit('ampR'); hit('ampG'); ok(!g.missions[2].done, 'falsche Reihenfolge zählt');
  hit('ampR'); hit('ampY'); hit('ampG'); ok(g.missions[2].done, 'richtige Reihenfolge zählt nicht');
});

// ---------- saving ----------
test('Highscore, Statistik und Erfolge werden gespeichert', () => {
  store.clear();
  store.set('polyrush.v1', '{"keep":1}');
  const d = save.load().data;
  const g = game();
  g.score = 123456; g.stats.ramps = 7;
  const r = save.recordGame(d, 'neon', g, 300, 'Testi');
  ok(r.newBest && d.tables.neon.best === 123456 && d.tables.neon.top[0].n === 'Testi');
  ok(r.unlocked.some((a) => a.id === 'first'), 'First Flip fehlt');
  save.save(d);
  const back = save.load().data;
  ok(back.tables.neon.best === 123456 && back.totals.ramps === 7 && back.ach.first, 'nach dem Laden weg');
  ok(store.get('polyrush.v1') === '{"keep":1}', 'fremde Spieldaten verändert');
});

test('Beschädigter Speicherstand: Sicherung oder sichere Standardwerte', () => {
  store.clear();
  const d = save.defaults(); d.tables.space.best = 999; save.save(d); save.save({ ...d, help: true });
  store.set(save.KEY, '{kaputt');
  const r = save.load();
  ok(r.data.tables.space.best === 999 && r.note, 'Sicherung nicht geladen');
  store.clear(); store.set(save.KEY, '{"tables":{"neon":{"best":"viel","top":[{"s":"x"}]}},"settings":{"sfx":7}}');
  const s = save.load().data;
  ok(s.tables.neon.best === 0 && s.tables.neon.top.length === 0 && s.settings.sfx === 1, JSON.stringify(s.tables.neon));
});

// ---------- long runs ----------
for (const t of TABLES) {
  test(`Dauertest ${t.name}: 4 Minuten Spiel ohne Fehler, Ausreisser oder Hänger`, () => {
    const g = new Game(t.build(), t.Rules, { balls: 3 });
    g.start();
    let hold = { L: 0, R: 0 }, plungeT = 0, pull = 0, games = 0, lost = 0, freed = 0;
    for (let i = 0; i < 4 * 60 * 120; i++) {
      const W = g.world;
      for (const b of W.balls) for (const f of W.flippers) {
        if (b.held || f.def?.side) continue;
        const tx = f.x + Math.cos(f.rest) * f.len * 0.6, ty = f.y + Math.sin(f.rest) * f.len * 0.6;
        if (Math.hypot(b.x - tx, b.y - ty) < 55 && b.vy > -200 && Math.random() < 0.5) hold[f.id] = 0.15 + Math.random() * 0.2;
      }
      hold.L -= TICK; hold.R -= TICK;
      g.setFlipper('L', hold.L > 0); g.setFlipper('R', hold.R > 0);
      if (g.awaitLaunch && W.balls.some((b) => g.inLane(b) && !b.auto)) { if (plungeT <= 0) { plungeT = 0.6; pull = 0.55 + Math.random() * 0.45; } plungeT -= TICK; g.setPlunge(plungeT > 0.05 ? pull : null); } else g.setPlunge(null);
      g.tick();
      for (const f of g.fx) if (f.type === 'msg') { if (f.text === 'KUGEL NEU EINGESETZT') lost++; if (f.text === 'KUGEL BEFREIT') freed++; }
      g.fx.length = 0;
      for (const b of W.balls) ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'NaN');
      if (g.state === 'over') { games++; g.start(); }
    }
    ok(lost === 0, `${lost} Kugeln haben den Tisch verlassen`);
    ok(freed === 0, `${freed} Kugeln mussten befreit werden`);
    return `${games} Partien, Rekord ${g.score}`;
  });
}

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
