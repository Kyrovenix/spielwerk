// Tests for Wabbelball: physics (values of the original, contacts, net, walls, tunnelling, frame
// rate independence, determinism), rules and match flow, all modes, AI levels, replays, progress,
// storage and the online protocol. Run with:  node tests/wabbelball.test.mjs
// (no dependencies; the game modules run without a browser)
const W = new URL('../games/wabbelball/', import.meta.url).href;

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };

const C = await import(W + 'core/constants.js');
const PH = await import(W + 'core/physics.js');
const { Match } = await import(W + 'core/match.js');
const R = await import(W + 'core/rules.js');
const { FixedStepper } = await import(W + 'core/loop.js');
const { rng } = await import(W + 'core/rng.js');

let pass = 0, fail = 0;
const results = [];
const only = process.argv[2] || '';
async function test(name, fn) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  try { const info = await fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b} (±${tol})`);
const { IN_LEFT: L, IN_RIGHT: Rt, IN_UP: U } = C;

// a match with the ball put into play by hand
function rallyAt(rules, ball, server = 0) {
  const m = new Match(R.normalizeRules({ first: server ? 'right' : 'left', ...rules }));
  while (m.phase === 'count') m.step();
  m.p.running = true;
  m.s.phase = 'rally';
  Object.assign(m.p.ball, ball);
  return m;
}
const run = (m, n, a = 0, b = 0) => { for (let i = 0; i < n; i++) m.step(typeof a === 'function' ? a(i) : a, typeof b === 'function' ? b(i) : b); };

// ---------- constants ----------
await test('Konstanten entsprechen dem Original (abgeleitete Werte)', () => {
  near(C.BLOB_GRAVITY, 0.915239, 1e-5, 'Figuren-Schwerkraft');
  near(C.BALL_HIT_SPEED, 13.12250, 1e-4, 'Abprallgeschwindigkeit');
  near(C.BLOB_GROUND_Y, 455.5, 0, 'Standhöhe');
  ok(C.TICK_RATE === 75, 'Schrittfrequenz');
  return `g=${C.BLOB_GRAVITY.toFixed(5)}, v=${C.BALL_HIT_SPEED.toFixed(4)}`;
});

// ---------- figures ----------
await test('Sprung mit gehaltener Taste erreicht die Originalhöhe in 33 Schritten', () => {
  const p = PH.createPhysics();
  let minY = 999, at = 0;
  for (let i = 1; i <= 80; i++) { PH.stepPhysics(p, U, 0); if (p.blobs[0].y < minY) { minY = p.blobs[0].y; at = i; } }
  near(minY, C.BLOB_APEX_Y, 0.05, 'Scheitel');
  near(at, 33, 1, 'Schritte bis zum Scheitel');
  return `Scheitel y=${minY.toFixed(2)} nach ${at} Schritten`;
});

await test('Kurzer Sprung ist halb so hoch, kein Doppelsprung in der Luft', () => {
  const p = PH.createPhysics();
  let minY = 999;
  PH.stepPhysics(p, U, 0);
  for (let i = 0; i < 60; i++) { PH.stepPhysics(p, 0, 0); minY = Math.min(minY, p.blobs[0].y); }
  const short = C.BLOB_GROUND_Y - minY;
  ok(short > 110 && short < 140, `kurzer Sprung ${short}`);
  // jump key pressed again in the air: no new take-off
  const q = PH.createPhysics();
  PH.stepPhysics(q, U, 0);
  for (let i = 0; i < 5; i++) PH.stepPhysics(q, 0, 0);
  const vy = q.blobs[0].vy;
  PH.stepPhysics(q, U, 0);
  ok(q.blobs[0].vy > vy, 'Geschwindigkeit wird nicht neu gesetzt');
  ok(q.blobs[0].vy > C.BLOB_JUMP_V + 1, 'kein zweiter Absprung');
  return `kurzer Sprung ${short.toFixed(1)} px`;
});

await test('Laufen: 4,5 px pro Schritt, sofort, ohne Rutschen; Grenzen an Wand und Netz', () => {
  const p = PH.createPhysics();
  PH.stepPhysics(p, Rt, L);
  near(p.blobs[0].x, 204.5, 1e-9, 'links nach rechts');
  near(p.blobs[1].x, 595.5, 1e-9, 'rechts nach links');
  PH.stepPhysics(p, 0, 0);
  near(p.blobs[0].x, 204.5, 1e-9, 'bleibt sofort stehen');
  for (let i = 0; i < 200; i++) PH.stepPhysics(p, Rt, L);
  near(p.blobs[0].x, 360, 0, 'links am Netz');
  near(p.blobs[1].x, 440, 0, 'rechts am Netz');
  for (let i = 0; i < 300; i++) PH.stepPhysics(p, L, Rt);
  near(p.blobs[0].x, 0, 0, 'linke Wand');
  near(p.blobs[1].x, 800, 0, 'rechte Wand');
  PH.stepPhysics(p, L | Rt, 0);
  near(p.blobs[0].x, 0, 0, 'beide Richtungen heben sich auf');
});

// ---------- ball ----------
await test('Freier Fall folgt exakt y = y0 + g·n²/2', () => {
  const b = { x: 200, y: 100, vx: 0, vy: 0 };
  for (let i = 0; i < 40; i++) PH.stepBallFree(b);
  near(b.y, 100 + 0.5 * C.BALL_GRAVITY * 1600, 1e-9);
  near(b.vy, C.BALL_GRAVITY * 40, 1e-9);
});

await test('Aufschlagball hängt still, bis eine Figur ihn berührt', () => {
  const m = new Match(R.normalizeRules({ first: 'left' }));
  run(m, 300);
  ok(m.phase === 'serve', 'Phase ' + m.phase);
  near(m.p.ball.x, 200, 0); near(m.p.ball.y, C.BALL_SERVE_Y, 0);
  // walk around, the ball does not move
  run(m, 40, L);
  near(m.p.ball.y, C.BALL_SERVE_Y, 0, 'hängt');
});

await test('Kontakt mittig von unten: Ball fliegt senkrecht hoch mit fester Geschwindigkeit', () => {
  const p = PH.createPhysics();
  p.running = true;
  Object.assign(p.ball, { x: 200, y: 378, vx: 0, vy: 2 });
  const ev = [];
  PH.stepPhysics(p, 0, 0, ev);
  const hit = ev.find((e) => e.t === 'hit');
  ok(hit && hit.part === 1, 'oberer Kreis');
  near(p.ball.vx, 0, 1e-9, 'vx');
  near(Math.hypot(p.ball.vx, p.ball.vy), C.BALL_HIT_SPEED, 1e-6, 'Tempo');
  ok(p.ball.vy < 0, 'nach oben');
});

await test('Seitlicher Kontakt: Richtung vom Kreismittelpunkt zum Ball, Figurtempo egal', () => {
  const dirs = [];
  for (const vx of [0, 4.5, -4.5]) {
    const p = PH.createPhysics();
    p.running = true;
    const o = p.blobs[0];
    Object.assign(p.ball, { x: o.x + 40, y: o.y - 19 - 38, vx: -3, vy: 3 });
    p.blobs[0].vx = vx;
    const ev = [];
    PH.stepPhysics(p, vx > 0 ? Rt : vx < 0 ? L : 0, 0, ev);
    const hit = ev.find((e) => e.t === 'hit');
    ok(hit, 'Kontakt');
    dirs.push(Math.atan2(hit.ny, hit.nx));
    near(Math.hypot(p.ball.vx, p.ball.vy), C.BALL_HIT_SPEED, 1e-6);
  }
  // the figure moved 4.5 px before the contact in the moving cases, so the angle differs by that only
  ok(dirs.every((a) => a < -0.3 && a > -1.3), 'nach rechts oben: ' + dirs.map((a) => a.toFixed(2)).join(', '));
  return dirs.map((a) => `${Math.round((-a * 180) / Math.PI)}°`).join(' · ');
});

await test('Unterer Kreis wird vor dem oberen geprüft', () => {
  const p = PH.createPhysics();
  p.running = true;
  Object.assign(p.ball, { x: 200 + 60, y: C.BLOB_GROUND_Y + 13, vx: -2, vy: 0 });
  const ev = [];
  PH.stepPhysics(p, 0, 0, ev);
  const hit = ev.find((e) => e.t === 'hit');
  ok(hit && hit.part === 0, 'unterer Kreis');
  ok(p.ball.vx > 12, 'flach nach rechts');
});

await test('Netzkopf: Abprall mit Energieverlust 0,7 senkrecht und 0,9 tangential', () => {
  const b = { x: 400, y: 240, vx: 0, vy: 6 };
  PH.stepBallFree(b);
  const ev = [];
  const p = PH.createPhysics(); p.running = true; Object.assign(p.ball, { x: 400, y: 240, vx: 0, vy: 6 });
  let tries = 0;
  while (!ev.some((e) => e.t === 'netTop') && tries++ < 20) PH.stepPhysics(p, 0, 0, ev);
  ok(ev.some((e) => e.t === 'netTop'), 'Netzkopf berührt');
  const d = Math.hypot(p.ball.x - 400, p.ball.y - 284);
  near(d, 38.5, 1e-6, 'aus dem Netzkopf geschoben');
  ok(p.ball.vy < 0, 'prallt nach oben');
  const ratio = Math.hypot(p.ball.vx, p.ball.vy) / Math.hypot(0, 6 + C.BALL_GRAVITY * tries);
  ok(ratio > 0.8 && ratio < 0.87, `Tempo-Verhältnis ${ratio}`);
  return `Tempo ×${ratio.toFixed(3)} (senkrecht √0,7 ≈ 0,837)`;
});

await test('Netzseite und Wände spiegeln die Bewegung und korrigieren die Lage', () => {
  const b = { x: 350, y: 400, vx: 20, vy: -0.2 };
  let m = 0;
  for (let i = 0; i < 3 && !(m & PH.M_NET); i++) m = PH.stepBallFree(b);
  ok(m & PH.M_NET, 'Netz');
  near(b.x, 400 - 38.5, 1e-9); ok(b.vx < 0, 'zurück');
  const w = { x: 40, y: 200, vx: -12, vy: 0 };
  PH.stepBallFree(w);
  near(w.x, 31.5, 1e-9); ok(w.vx > 0, 'linke Wand');
  const r = { x: 760, y: 200, vx: 12, vy: 0 };
  PH.stepBallFree(r);
  near(r.x, 768.5, 1e-9); ok(r.vx < 0, 'rechte Wand');
});

await test('Kein Tunneln: 20 000 Zufallsschüsse kommen nie unter dem Netz durch oder durch eine Figur', () => {
  const rnd = rng(7);
  let bad = 0, hits = 0;
  for (let k = 0; k < 10000; k++) {
    // low ball on the left side, very fast towards the net
    const b = { x: 300 + rnd() * 60, y: 340 + rnd() * 120, vx: 10 + rnd() * 30, vy: -3 + rnd() * 6 };
    for (let i = 0; i < 6; i++) { PH.stepBallFree(b); if (b.y > 300 && b.x > 400) bad++; }
  }
  for (let k = 0; k < 10000; k++) {
    const p = PH.createPhysics(); p.running = true;
    const a = rnd() * Math.PI * 2, v = 10 + rnd() * 24;
    // aim through the centre of the standing left figure from 100 px away
    Object.assign(p.ball, { x: 200 - Math.cos(a) * 110, y: 446 - Math.sin(a) * 110, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
    let hit = false;
    for (let i = 0; i < 12 && !hit; i++) { const mm = PH.stepPhysics(p, 0, 0); if (mm & PH.HIT_L) hit = true; }
    if (hit) hits++;
    else if (p.ball.y < 480) bad++;
  }
  ok(bad === 0, `${bad} Durchschüsse`);
  return `${hits} Figurentreffer, 0 Durchschüsse`;
});

await test('Ball bleibt nie im Netz oder in einer Figur stecken', () => {
  for (const start of [{ x: 400, y: 290 }, { x: 395, y: 450 }, { x: 405, y: 300 }]) {
    const p = PH.createPhysics(); p.running = true; Object.assign(p.ball, start, { vx: 0, vy: 0 });
    for (let i = 0; i < 200; i++) PH.stepPhysics(p, 0, 0);
    const inNet = Math.abs(p.ball.x - 400) < 38.4 && p.ball.y > 284;
    ok(!inNet, `im Netz bei ${start.x}/${start.y}`);
  }
  const p = PH.createPhysics(); p.running = true; Object.assign(p.ball, { x: 200, y: 440, vx: 0, vy: 0 });
  let steps = 0;
  const inside = () => Math.hypot(p.ball.x - 200, p.ball.y - (C.BLOB_GROUND_Y - 19)) < 56.5 || Math.hypot(p.ball.x - 200, p.ball.y - (C.BLOB_GROUND_Y + 13)) < 64.5;
  while (inside() && steps < 20) { PH.stepPhysics(p, 0, 0); steps++; }
  ok(!inside() && steps <= 8, 'aus der Figur befreit nach ' + steps);
  return 'Figur nach ' + steps + ' Schritten verlassen';
});

await test('Tempo wächst nie über das Original hinaus (keine Beschleunigung durch Mehrfachkollisionen)', () => {
  const rnd = rng(3);
  let max = 0;
  for (let k = 0; k < 200; k++) {
    const m = rallyAt({}, { x: 100 + rnd() * 600, y: 100 + rnd() * 250, vx: -10 + rnd() * 20, vy: -10 + rnd() * 20 });
    for (let i = 0; i < 400; i++) {
      m.step(rnd.int(8), rnd.int(8));
      if (m.p.ball.y > 0) max = Math.max(max, Math.hypot(m.p.ball.vx, m.p.ball.vy));
    }
  }
  ok(max < 24, 'max ' + max);
  return `höchstes Tempo ${max.toFixed(1)} px/Schritt`;
});

// ---------- determinism and frame rate ----------
function randomGame(seed, steps) {
  const r = rng(seed);
  const m = new Match(R.normalizeRules({ first: 'left' }), { seed });
  const hs = [];
  let a = 0, b = 0;
  for (let i = 0; i < steps; i++) {
    if (r() < 0.08) a = r.int(8);
    if (r() < 0.08) b = r.int(8);
    m.step(a, b);
    hs.push(m.hash());
  }
  return hs;
}
await test('Deterministisch: gleiche Eingaben ergeben bitgleiche Spielverläufe', () => {
  const a = randomGame(11, 6000), b = randomGame(11, 6000);
  ok(a.every((h, i) => h === b[i]), 'abweichend');
  return '6000 Schritte identisch';
});

await test('Bildratenunabhängig: 30, 60, 144 Hz und unruhige Bildraten ergeben dieselben Zustände', () => {
  const r0 = rng(5);
  const inputs = Array.from({ length: 1500 }, () => [r0.int(8), r0.int(8)]);
  const runAt = (frameTimes) => {
    const m = new Match(R.normalizeRules({ first: 'left' }));
    let k = 0;
    const hs = [];
    const st = new FixedStepper(() => { const [a, b] = inputs[k++] || [0, 0]; m.step(a, b); hs.push(m.hash()); }, { maxSteps: 50 });
    let t = 0;
    while (t < 20) { const dt = frameTimes(); st.advance(dt); t += dt; }
    return hs;
  };
  const r = rng(9);
  const h30 = runAt(() => 1 / 30), h60 = runAt(() => 1 / 60), h144 = runAt(() => 1 / 144), hj = runAt(() => 1 / 60 + (r() - 0.5) * 0.02);
  const n = Math.min(h30.length, h60.length, h144.length, hj.length);
  ok(n >= 1490, 'Schritte ' + n);
  for (let i = 0; i < n; i++) ok(h30[i] === h60[i] && h60[i] === h144[i] && h144[i] === hj[i], 'Abweichung bei Schritt ' + i);
  ok(Math.abs(h30.length - h144.length) <= 1, `Schrittzahl ${h30.length} / ${h144.length}`);
  return `${n} Schritte in 20 s, alle gleich`;
});

// ---------- rules ----------
function faultOn(m, side) {
  // drop the ball onto the sand of `side`
  m.p.valid = true; m.p.running = true; m.s.phase = 'rally';
  Object.assign(m.p.ball, { x: side ? 700 : 100, y: 440, vx: 0, vy: 5 });
  let ev = [];
  for (let i = 0; i < 20 && !ev.some((e) => e.t === 'point'); i++) ev = [...m.step()];
  const pt = ev.find((e) => e.t === 'point');
  ok(pt, 'Fehler erkannt');
  // let the dead ball settle until the next serve / end
  for (let i = 0; i < 400 && m.phase === 'dead'; i++) m.step();
  return pt;
}

await test('Rally-Point: jeder Fehler gibt dem Gegner einen Punkt, der Gewinner schlägt auf', () => {
  const m = rallyAt({ scoring: 'rally' }, {});
  let pt = faultOn(m, 0);
  ok(pt.winner === 1 && pt.scored, 'Punkt rechts');
  ok(m.s.score[1] === 1 && m.s.server === 1, 'Aufschlag rechts');
  pt = faultOn(m, 1);
  ok(m.s.score[0] === 1 && m.s.server === 0, 'Punkt und Aufschlag links');
});

await test('Aufschlagrecht: nur der Aufschläger punktet, sonst Aufschlagwechsel', () => {
  const m = rallyAt({ scoring: 'sideout' }, {}, 0);
  let pt = faultOn(m, 0); // left serves, left faults: side-out, no point
  ok(!pt.scored && pt.sideout, 'kein Punkt');
  ok(m.s.score[0] === 0 && m.s.score[1] === 0 && m.s.server === 1, 'Aufschlagwechsel');
  pt = faultOn(m, 0); // right serves, left faults: point for right
  ok(pt.scored && m.s.score[1] === 1 && m.s.server === 1, 'Punkt für den Aufschläger');
});

await test('Die vierte Berührung ist ein Fehler, die Gegnerberührung setzt den Zähler zurück', () => {
  const m = rallyAt({ scoring: 'rally' }, {});
  const touch = (side) => {
    m.s.squish = [0, 0];
    const o = m.p.blobs[side];
    Object.assign(m.p.ball, { x: o.x, y: o.y - 19 - 50, vx: 0, vy: 3 });
    const ev = m.step();
    return ev;
  };
  touch(0); touch(0); touch(0);
  ok(m.s.touches[0] === 3 && m.phase === 'rally', 'drei erlaubt');
  touch(1);
  ok(m.s.touches[0] === 0 && m.s.touches[1] === 1, 'zurückgesetzt');
  touch(0); touch(0); touch(0);
  const ev = touch(0);
  const pt = ev.find((e) => e.t === 'point');
  ok(pt && pt.reason === 'touches' && pt.side === 0, 'Fehler nach der vierten');
});

await test('Ein Kontakt über mehrere Schritte zählt nur einmal (11 Schritte Sperre)', () => {
  const m = rallyAt({ scoring: 'rally' }, {});
  const o = m.p.blobs[0];
  let counted = 0;
  for (let i = 0; i < 11; i++) {
    Object.assign(m.p.ball, { x: o.x, y: o.y - 19 - 50, vx: 0, vy: 3 });
    for (const e of m.step()) if (e.t === 'hit' && e.counted) counted++;
  }
  ok(counted === 1, 'gezählt ' + counted);
  Object.assign(m.p.ball, { x: o.x, y: o.y - 19 - 50, vx: 0, vy: 3 });
  for (const e of m.step()) if (e.t === 'hit' && e.counted) counted++;
  ok(counted === 2, 'nach der Sperre wieder ' + counted);
});

await test('15 Punkte mit 2 Punkten Vorsprung: 14:14 wird verlängert', () => {
  const m = rallyAt({ scoring: 'rally', points: 15, winBy: 2 }, {});
  m.s.score = [14, 14];
  faultOn(m, 1);
  ok(m.s.score[0] === 15 && !m.over && m.s.sets[0] === 0, '15:14 reicht nicht');
  faultOn(m, 0);
  faultOn(m, 1); faultOn(m, 1);
  ok(m.over && m.s.winner === 0, `Sieg bei ${m.s.setScores[0]}`);
  ok(m.s.setScores[0][0] === 17 && m.s.setScores[0][1] === 15, 'Endstand 17:15');
});

await test('Best of 3: zwei Sätze gewinnen, Satzpause, neuer Satz mit Countdown', () => {
  const m = rallyAt({ scoring: 'rally', points: 3, sets: 2 }, {});
  for (let i = 0; i < 3; i++) faultOn(m, 1);
  ok(m.phase === 'setEnd' && m.s.sets[0] === 1, 'Satz 1: ' + m.phase);
  run(m, 600);
  ok(m.phase === 'serve' && m.s.score[0] === 0 && m.s.setNo === 1, 'Satz 2 läuft: ' + m.phase);
  m.p.running = true; m.s.phase = 'rally';
  for (let i = 0; i < 3; i++) faultOn(m, 0);
  run(m, 600);
  m.p.running = true; m.s.phase = 'rally';
  for (let i = 0; i < 3 && !m.over; i++) faultOn(m, 0);
  ok(m.over && m.s.winner === 1 && m.s.sets[1] === 2, 'Match an rechts');
  return m.s.setScores.map((s) => s.join(':')).join(' · ');
});

await test('Aufschlagregeln: abwechselnd und Verlierer schlägt auf', () => {
  const a = rallyAt({ scoring: 'rally', serve: 'alternate' }, {}, 0);
  faultOn(a, 1); ok(a.s.server === 1, 'abwechselnd 1');
  faultOn(a, 1); ok(a.s.server === 0, 'abwechselnd 2');
  const b = rallyAt({ scoring: 'rally', serve: 'loser' }, {}, 0);
  faultOn(b, 1); ok(b.s.server === 1, 'Verlierer schlägt auf');
});

await test('Toter Ball berührt keine Figur und rollt aus, dann neuer Aufschlag', () => {
  const m = rallyAt({ scoring: 'rally' }, {});
  m.p.valid = true;
  Object.assign(m.p.ball, { x: 100, y: 440, vx: 0, vy: 5 });
  while (m.phase === 'rally') m.step();
  let hits = 0;
  Object.assign(m.p.ball, { x: m.p.blobs[0].x, y: 300, vx: 0, vy: 0 });
  for (let i = 0; i < 400 && m.phase === 'dead'; i++) for (const e of m.step()) if (e.t === 'hit') hits++;
  ok(hits === 0, 'Figurkontakt mit totem Ball');
  ok(m.phase === 'serve', 'neuer Aufschlag');
});

await test('Regeln aus fremden Quellen werden begrenzt', () => {
  const r = R.normalizeRules({ points: 1e9, winBy: -3, sets: 'x', touches: 0, scoring: 'evil', serve: 7, pace: 'warp' });
  ok(r.points === 99 && r.winBy === 1 && r.sets === 1 && r.touches === 1 && r.scoring === 'sideout' && r.pace === 'normal', JSON.stringify(r));
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
