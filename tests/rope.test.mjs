// Tests for Rope Physics: the physics rules (gravity, ropes, pendulum, rolling, friction,
// stacking, collisions, pulley, frame rate), the mechanics of the level objects, the solution
// of every level (played like a calm player: every step only once everything rests, with
// different thinking pauses) and the save game. Run with:  node tests/rope.test.mjs
// (no dependencies; the game modules run without a browser)
const P = new URL('../games/rope/', import.meta.url).href;

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { World, Body, Joint, TICK, GRAVITY } = await import(P + 'physics.js');
const { Level, simulate, play } = await import(P + 'game.js');
const { WORLDS, LEVELS } = await import(P + 'levels/index.js');
const save = await import(P + 'save.js');

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { const info = fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b} (±${tol})`);
const run = (w, sec) => { for (let i = 0; i < Math.round(sec / TICK); i++) w.step(); };
const floor = (w, mu = 0.6, e = 0.2) => w.add(Body.box(0, 0, 60, 1, 0, { type: 'static', mu, e }));

// ---------- physics ----------
test('Freier Fall: 0,3 s ergeben ½·g·t²', () => {
  const w = new World();
  const b = w.add(Body.circle(0, 50, 0.4, { ld: 0 }));
  run(w, 0.3);
  near(50 - b.y, 0.5 * GRAVITY * 0.09, 0.05, 'Fallweg');
  return `${(50 - b.y).toFixed(2)} dm`;
});

test('Seil behält unter Last seine Länge (schweres Gewicht, Schwung)', () => {
  const w = new World();
  const b = w.add(Body.box(0, -6, 0.8, 0.8, 0, { density: 7.8 }));
  w.addJoint(new Joint('rope', { a: null, ax: 0, ay: 0, b, by: 0.4, len: 5.6 }));
  b.vx = 40;
  let max = 0;
  for (let i = 0; i < 900; i++) { w.step(); const [x, y] = b.toWorld(0, 0.4); max = Math.max(max, Math.hypot(x, y)); }
  ok(max <= 5.6 * 1.001, `Seil gedehnt auf ${max.toFixed(4)}`);
  return `${b.m.toFixed(1)} kg, max ${max.toFixed(4)} dm von 5,6`;
});

test('Seil zieht, drückt aber nicht', () => {
  const w = new World(); w.gy = 0;
  const b = w.add(Body.circle(3, 0, 0.4, { ld: 0 }));
  w.addJoint(new Joint('rope', { a: null, ax: 0, ay: 0, b, len: 3 }));
  b.vx = -10; run(w, 0.2);
  ok(b.x < 1.5 && b.vx < -9.9, `Seil bremst die Bewegung zum Anker: x=${b.x.toFixed(2)} vx=${b.vx.toFixed(2)}`);
  b.x = 2.9; b.vx = 10; run(w, 0.2);
  ok(Math.hypot(b.x, b.y) <= 3.001 && b.vx < 0.5, 'Seil hält nicht');
});

test('Pendelperiode stimmt mit der Theorie (90° Ausschlag)', () => {
  const w = new World();
  const b = w.add(Body.circle(5, 0, 0.42, { ld: 0, ad: 0 }));
  w.addJoint(new Joint('rope', { a: null, ax: 0, ay: 0, b, len: 5 }));
  let t = 0, prev = b.x; const cross = [];
  for (let i = 0; i < 900; i++) { w.step(); t += TICK; if (prev > 0 && b.x <= 0 && b.vx < 0) cross.push(t); prev = b.x; }
  const T = cross[1] - cross[0], theory = 2 * Math.PI * Math.sqrt(5 / GRAVITY) * 1.18034;
  near(T, theory, theory * 0.03, 'Periode');
  return `${T.toFixed(3)} s, Theorie ${theory.toFixed(3)} s`;
});

test('Kugel rollt mit 5/7·g·sin(α) den Hang hinunter', () => {
  const a = 0.3, w = new World();
  w.add(Body.box(0, 0, 60, 1, -a, { type: 'static', mu: 0.6 }));
  const r = 0.42, b = w.add(Body.circle(-10 * Math.cos(a) + Math.sin(a) * (0.5 + r), 10 * Math.sin(a) + Math.cos(a) * (0.5 + r), r, { density: 0.6, ld: 0, roll: 0 }));
  run(w, 0.1); const v0 = b.speed; run(w, 0.5);
  const acc = (b.speed - v0) / 0.5, theory = (5 / 7) * GRAVITY * Math.sin(a);
  near(acc, theory, theory * 0.03, 'Beschleunigung');
  return `${acc.toFixed(2)} dm/s², Theorie ${theory.toFixed(2)}`;
});

test('Haftreibung hält eine Kiste am Hang, Eis rutscht', () => {
  const slide = (mu) => {
    const a = 0.35, w = new World();
    w.add(Body.box(0, 0, 40, 1, -a, { type: 'static', mu }));
    const b = w.add(Body.box(-5 * Math.cos(a) + Math.sin(a), 5 * Math.sin(a) + Math.cos(a), 1, 1, -a, { density: 0.5, mu }));
    run(w, 0.4); const x0 = b.x; run(w, 3); return b.x - x0;
  };
  const wood = slide(0.6), ice = slide(0.03);
  ok(Math.abs(wood) < 0.01, `Holz rutscht ${wood}`);
  ok(ice > 5, `Eis rutscht nicht: ${ice}`);
  return `Holz ${wood.toFixed(4)} dm, Eis ${ice.toFixed(1)} dm in 3 s`;
});

test('Kistenstapel bleibt stabil stehen', () => {
  const w = new World(); floor(w);
  const bs = []; for (let i = 0; i < 6; i++) bs.push(w.add(Body.box(0.05 * (i % 2), 1 + i, 1, 1, 0, { density: 0.5 })));
  run(w, 8);
  for (const b of bs) ok(Math.abs(b.a) < 0.05 && Math.abs(b.x) < 0.2, `Kiste verrutscht: x=${b.x.toFixed(2)} a=${b.a.toFixed(2)}`);
  near(bs[5].y, 6.0, 0.05, 'Höhe');
});

test('Schnelle Kugel fliegt nicht durch eine dünne Wand', () => {
  for (const v of [40, 70, 95]) {
    const w = new World(); w.gy = 0;
    w.add(Body.box(0, 0, 10, 0.2, 0, { type: 'static' }));
    const b = w.add(Body.circle(0, 3, 0.3, { vy: -v }));
    run(w, 0.3);
    ok(b.y > 0.3 && b.vy > 0, `bei ${v} dm/s durchgeflogen`);
  }
});

test('Rückprall: Sprunghöhe sinkt mit e²', () => {
  const w = new World(); floor(w, 0.6, 0.6);
  const b = w.add(Body.circle(0, 10, 0.4, { e: 0.6, ld: 0 }));
  let peak = 0, down = false; const peaks = [];
  for (let i = 0; i < 600; i++) { w.step(); if (b.vy < 0) down = true; if (down && b.vy <= 0 && peak > 0) { peaks.push(peak); peak = 0; down = false; } if (b.vy > 0) peak = Math.max(peak, b.y); }
  const h0 = 10 - 0.9, h1 = peaks[0] - 0.9;
  near(h1 / h0, 0.36, 0.02, 'Verhältnis');
  return `${(h1 / h0).toFixed(3)}`;
});

test('Flaschenzug: a = g·(m1−m2)/(m1+m2)', () => {
  const w = new World();
  const A = w.add(Body.box(-2, 0, 1, 1, 0, { density: 2, ld: 0 })), B = w.add(Body.box(2, 0, 1, 1, 0, { density: 1, ld: 0 }));
  w.addJoint(new Joint('pulley', { a: A, b: B, g1: [-2, 5], g2: [2, 5], len: 10.001 }));
  run(w, 0.05); const v0 = A.vy; run(w, 0.3);
  near((A.vy - v0) / 0.3, -GRAVITY / 3, 0.5, 'Beschleunigung');
});

test('Physik unabhängig von der Bildrate (30, 60 und 144 fps)', () => {
  const def = LEVELS.find((l) => l.id === 'g02');
  const sim = (fps) => {
    const L = new Level(def);
    let acc = 0, n = 0;
    while (n < 300) { acc += 1 / fps; while (acc >= TICK && n < 300) { if (n === 60) L.cutRope('r1'); L.tick(); acc -= TICK; n++; } }
    const b = L.get('k').body; return [b.x, b.y];
  };
  const a = sim(30), b = sim(60), c = sim(144);
  ok(a[0] === b[0] && b[0] === c[0] && a[1] === c[1], `${a} / ${b} / ${c}`);
});

test('Förderband nimmt eine Kiste bergauf mit, eine Kugel rollt hinunter', () => {
  const go = (obj) => {
    const L = new Level({ id: 't', objs: [{ t: 'belt', id: 'b', x: 8, y: 3, w: 12, h: 0.5, a: 0.3, speed: 9 }, { ...obj, id: 'k', main: true }] });
    const b = L.get('k').body, x0 = b.x;
    for (let i = 0; i < 60; i++) L.tick();
    return b.x - x0;
  };
  const crate = go({ t: 'crate', x: 8, y: 3 + 0.75 / Math.cos(0.3), a: 0.3, w: 0.9, h: 0.9 });
  const ball = go({ t: 'ball', x: 8, y: 3 + 0.7 / Math.cos(0.3) });
  ok(crate > 2, `Kiste fährt nicht mit: ${crate}`);
  ok(ball < 0, `Kugel rollt nicht hinunter: ${ball}`);
  return `Kiste +${crate.toFixed(1)} dm, Kugel ${ball.toFixed(1)} dm in 0,5 s`;
});

test('Kiste rutscht über eine Kante, ohne Energie zu gewinnen', () => {
  const L = new Level({ id: 't', objs: [{ t: 'ramp', x1: 0.2, y1: 6.6, x2: 7.0, y2: 2.8, mat: 'ice' }, { t: 'block', x: 9.3, y: 2.6, w: 4.6, h: 0.4, mat: 'ice' }, { t: 'crate', id: 'k', x: 1.6, y: 6.6, a: -0.51, mat: 'ice', main: true }] });
  const b = L.get('k').body;
  let maxE = 0;
  for (let i = 0; i < 110; i++) { L.tick(); maxE = Math.max(maxE, 0.5 * b.speed ** 2 + GRAVITY * b.y); }
  ok(maxE <= GRAVITY * 6.6 * 1.02, `Energie gestiegen: ${maxE.toFixed(0)} > ${(GRAVITY * 6.6).toFixed(0)}`);
});

// ---------- level objects ----------
const lvl = (objs, extra = {}) => new Level({ id: 'test', objs, ...extra });
const ticks = (L, n) => { for (let i = 0; i < n; i++) L.tick(); };

test('Wischen schneidet getroffene Seile, auch zwei in einem Zug', () => {
  const L = lvl([{ t: 'anchor', id: 'a1', x: 6, y: 9 }, { t: 'anchor', id: 'a2', x: 10, y: 9 }, { t: 'ball', id: 'k', x: 8, y: 6, main: true }, { t: 'rope', id: 'r1', a: 'a1', b: 'k' }, { t: 'rope', id: 'r2', a: 'a2', b: 'k' }]);
  ticks(L, 10);
  ok(L.swipe(2, 2, 3, 3) === 0, 'Wischer ins Leere hat geschnitten');
  ok(L.swipe(5, 7.6, 11, 7.6) === 2, 'nicht beide Seile durchtrennt');
  ok(!L.get('r1').alive && !L.get('r2').alive);
  const y0 = L.get('k').body.y; ticks(L, 30);
  ok(L.get('k').body.y < y0 - 1, 'Kugel fällt nicht nach dem Schnitt');
  ok(L.chains.length === 4, `Seilenden: ${L.chains.length}`);
});

test('Stern zählt nur bei Berührung, Ziel nur, wenn Kugli wirklich drin ist', () => {
  const L = lvl([{ t: 'anchor', id: 'a', x: 8, y: 9 }, { t: 'ball', id: 'k', x: 8, y: 7, main: true }, { t: 'rope', id: 'r', a: 'a', b: 'k' }, { t: 'star', x: 9.4, y: 5 }, { t: 'star', x: 8, y: 4 }, { t: 'goal', x: 8, y: 0.4 }]);
  L.cutRope('r'); ticks(L, 240);
  ok(L.state === 'won' && L.got.size === 1, `Zustand ${L.state}, Sterne ${L.got.size}`);
  // a ball flying over the container does not win
  const M = lvl([{ t: 'ball', id: 'k', x: 1, y: 6, vx: 55, main: true }, { t: 'goal', x: 8, y: 0.4 }]);
  ticks(M, 240);
  ok(M.state === 'lost', `Vorbeiflug zählt: ${M.state}`);
});

test('Haken fängt Kugli auf und hält es mit einem neuen Seil', () => {
  const L = lvl([{ t: 'ball', id: 'k', x: 4, y: 6, vx: 12, main: true }, { t: 'hook', id: 'h', x: 7, y: 5.6, r: 2.2 }]);
  ticks(L, 120);
  ok(L.get('h').used && L.get('h-rope')?.alive, 'nicht gefangen');
  const b = L.get('k').body;
  ok(Math.hypot(b.x - 7, b.y - 5.6) <= L.get('h-rope').len + 0.01);
});

test('Ballon hebt Kugli an und platzt beim Antippen', () => {
  const L = lvl([{ t: 'ball', id: 'k', x: 5, y: 2, main: true }, { t: 'balloon', id: 'b', x: 5, y: 4 }, { t: 'rope', id: 'r', a: 'k', b: { id: 'b', p: [0, -0.8] } }]);
  ticks(L, 120);
  ok(L.get('k').body.y > 4, `steigt nicht: ${L.get('k').body.y}`);
  const bp = L.get('b').body;
  ok(L.tap(bp.x, bp.y) && !L.get('b').alive, 'platzt nicht');
  const y = L.get('k').body.y; ticks(L, 60);
  ok(L.get('k').body.y < y - 1, 'Kugli fällt nicht');
});

test('Schalter öffnet ein Tor, Falltür und Feder lösen sich', () => {
  const L = lvl([{ t: 'ball', id: 'k', x: 1, y: 1, main: true }, { t: 'door', id: 'd', x: 5, y: 3, w: 0.5, h: 2, open: [0, 2.4] }, { t: 'switch', id: 's', x: 2, y: 5, targets: ['d'] }]);
  const y0 = L.get('d').body.y;
  L.tap(2, 5); ticks(L, 120);
  near(L.get('d').body.y, y0 + 2.4, 0.05, 'Tor');
  const M = lvl([{ t: 'trapdoor', id: 'td', x: 5, y: 4, w: 2, tap: true }, { t: 'ball', id: 'k', x: 6, y: 4.6, main: true }]);
  ticks(M, 60); ok(M.get('k').body.y > 4.3, 'Falltür trägt nicht');
  M.tapId('td'); ticks(M, 60); ok(M.get('k').body.y < 3, 'Falltür öffnet nicht');
  const N = lvl([{ t: 'spring', id: 'sp', x: 5, y: 1, k: 500 }, { t: 'ball', id: 'k', x: 5, y: 1.7, main: true }]);
  ticks(N, 60); N.tapId('sp'); let top = 0; for (let i = 0; i < 120; i++) { N.tick(); top = Math.max(top, N.get('k').body.y); }
  ok(top > 4, `Feder schleudert nur auf ${top.toFixed(1)}`);
});

test('Gebläse bläst Kugli an, Magnet zieht Stahl an, aber kein Gummi', () => {
  const L = lvl([{ t: 'fan', id: 'f', x: 2, y: 5, a: 0, on: true }, { t: 'ball', id: 'k', x: 3, y: 5, main: true }]);
  ticks(L, 30); ok(L.get('k').body.vx > 3, `Gebläse wirkt nicht: ${L.get('k').body.vx}`);
  const M = lvl([{ t: 'magnet', id: 'm', x: 8, y: 5, mode: 'att', strength: 6000 }, { t: 'ball', id: 'k', x: 5, y: 5, mat: 'steel', main: true }, { t: 'ball', id: 'g', x: 11, y: 5 }], { g: 0 });
  ticks(M, 30);
  ok(M.get('k').body.x > 6.5, `Stahlkugel wird nicht angezogen: x=${M.get('k').body.x}`);
  ok(Math.abs(M.get('g').body.vx) < 1e-9, 'Gummi wird angezogen');
});

test('Schwerkraftfeld kehrt die Schwerkraft um, Portal behält den Schwung', () => {
  const L = lvl([{ t: 'gzone', id: 'z', x: 8, y: 5, w: 6, h: 10, dir: [0, 1], on: true }, { t: 'ball', id: 'k', x: 8, y: 5, main: true }]);
  ticks(L, 30); ok(L.get('k').body.vy > 10, 'fällt nicht nach oben');
  const M = lvl([{ t: 'ball', id: 'k', x: 3, y: 4, main: true }, { t: 'portal', id: 'pa', x: 3, y: 1, a: Math.PI / 2, to: 'pb' }, { t: 'portal', id: 'pb', x: 10, y: 6, a: 0, to: 'pa' }]);
  let v = 0; for (let i = 0; i < 120 && !v; i++) { const b = M.get('k').body; const vy = -b.vy; M.tick(); if (M.get('k').body.x > 9) v = [vy, M.get('k').body.vx]; }
  ok(v && Math.abs(v[0] - v[1]) < 2, `Schwung nicht erhalten: ${v}`);
});

test('Zerbrechliches Eis bricht unter einem schweren Stein, nicht unter Kugli', () => {
  const brk = (obj) => { const L = lvl([{ t: 'fragile', id: 'f', x: 8, y: 2, w: 3, h: 0.2, breakJ: 9 }, { ...obj, id: 'k', main: true }]); ticks(L, 90); return !L.get('f').alive; };
  ok(!brk({ t: 'ball', x: 8, y: 7 }), 'Kugli bricht das Eis');
  ok(brk({ t: 'ball', x: 8, y: 7, r: 0.5, mat: 'stone' }), 'Stein bricht das Eis nicht');
});

test('Druckplatte öffnet ihr Tor erst unter Last', () => {
  const objs = [
    { t: 'block', x: 5, y: 1, w: 3, h: 0.4 }, { t: 'plate', id: 'p', x: 5, y: 1.32, w: 1.6, kg: 1, targets: ['d'] },
    { t: 'door', id: 'd', x: 10, y: 2, w: 0.5, h: 2, open: [0, 2] },
    { t: 'anchor', id: 'a', x: 5, y: 6 }, { t: 'crate', id: 'c', x: 5, y: 4, w: 0.9, h: 0.9, mat: 'stone' }, { t: 'rope', id: 'r', a: 'a', b: { id: 'c', p: [0, 0.45] } },
    { t: 'block', x: 13, y: 1, w: 3, h: 0.4 }, { t: 'ball', id: 'k', x: 13, y: 1.65, main: true },
  ];
  const L = lvl(objs);
  ticks(L, 120); ok(!L.get('p').on && !L.get('d').on, 'Platte oder Tor ohne Last ausgelöst');
  L.cutRope('r'); ticks(L, 240); ok(L.get('p').on === true && L.get('d').on === true, 'Stein öffnet das Tor nicht');
});

test('Ruhe-Erkennung: erst wenn nichts mehr rollt, schwingt oder fährt', () => {
  const L = lvl([{ t: 'ramp', x1: 0, y1: 4, x2: 8, y2: 1, th: 0.4 }, { t: 'block', x: 10, y: 0.8, w: 4, h: 0.4 }, { t: 'block', x: 12.2, y: 2, w: 0.4, h: 2.8 }, { t: 'ball', id: 'k', x: 1, y: 4.2, main: true }]);
  let first = -1;
  for (let i = 0; i < 1200 && first < 0; i++) { L.tick(); if (L.atRest()) first = L.time; }
  const b = L.get('k').body;
  ok(first > 0.8, `zu früh in Ruhe (${first.toFixed(2)} s)`);
  ok(Math.abs(b.vx) < 0.5, `Kugel noch in Bewegung: ${b.vx.toFixed(2)}`);
  return `Ruhe nach ${first.toFixed(1)} s`;
});

test('Laufkatze rastet ein und fährt sanft an, die Last schwingt kaum', () => {
  const L = lvl([{ t: 'slider', id: 's', x1: 2, y1: 9, x2: 14, y2: 9, vmax: 6, amax: 5, snap: [0, 0.5, 1] }, { t: 'ball', id: 'k', x: 2, y: 6.6, main: true }, { t: 'rope', id: 'r', a: 's', b: 'k' }]);
  const s = L.get('s');
  s.dragTo(9.2, 9); ok(s.target === 0.5, `rastet nicht ein: ${s.target}`);
  let sw = 0;
  for (let i = 0; i < 900; i++) { L.tick(); if (s.pos === s.target) sw = Math.max(sw, Math.abs(L.get('k').body.x - 8)); }
  ok(Math.abs(s.pos - 0.5) < 1e-6, 'nicht angekommen');
  ok(sw < 0.35, `Last schwingt ${sw.toFixed(2)} dm`);
  return `Ausschlag ${sw.toFixed(2)} dm`;
});

test('Stahlkugel bleibt am eingeschalteten Magneten haften und fällt beim Ausschalten', () => {
  const L = lvl([{ t: 'magnet', id: 'm', x: 6, y: 6, strength: 9000, range: 6, mode: 'att', modes: ['off', 'att'] }, { t: 'ball', id: 'k', x: 4.6, y: 5.6, mat: 'steel', main: true }]);
  ticks(L, 360);
  const b = L.get('k').body;
  ok(Math.hypot(b.x - 6, b.y - 6) < 1.2 && b.speed < 0.5, `haftet nicht ruhig: ${b.x.toFixed(2)},${b.y.toFixed(2)} v ${b.speed.toFixed(2)}`);
  L.tapId('m'); ticks(L, 60); ok(b.y < 5, 'fällt nicht herunter');
});

test('Stacheln und Absturz beenden das Level', () => {
  const L = lvl([{ t: 'ball', id: 'k', x: 5, y: 3, main: true }, { t: 'spikes', x: 5, y: 0.5, w: 4 }]);
  ticks(L, 60); ok(L.state === 'lost' && L.reason === 'spikes', `${L.state} ${L.reason}`);
  const M = lvl([{ t: 'ball', id: 'k', x: 5, y: 3, main: true }]);
  ticks(M, 120); ok(M.state === 'lost' && M.reason === 'fall');
});

// ---------- levels ----------
test(`Leveldaten: ${LEVELS.length} Levels in ${WORLDS.length} Welten, eindeutig und vollständig`, () => {
  const ids = new Set();
  for (const l of LEVELS) {
    ok(!ids.has(l.id), `doppelt: ${l.id}`); ids.add(l.id);
    ok(l.name && l.hint && l.sol?.length, `${l.id}: Name, Hinweis oder Lösung fehlt`);
    ok(l.objs.filter((o) => o.t === 'star').length === 3, `${l.id}: nicht drei Sterne`);
    new Level(l);
  }
  for (const w of WORLDS) ok(w.levels.length === 12, `${w.name}: ${w.levels.length} Levels`);
});

const pauses = [() => 0, (i) => [1.5, 3, 0.7, 2][i % 4], (i) => [4, 0.2, 2.5, 1][i % 4], (i) => 0.4 + i * 1.3];
let calm = 0, calmTot = 0;
for (const l of LEVELS) {
  test(`Level ${l.num} ${l.name}: Lösung in Ruhe, mit drei Sternen, ohne Timing`, () => {
    ok(l.sol.every((a) => a.t === undefined), 'Lösung enthält Zeitpunkte');
    const r = play(l, l.sol);
    ok(r.won, `nicht geschafft (${r.reason || 'Zeit abgelaufen'})`);
    ok(r.stars === 3, `nur ${r.stars} Sterne`);
    for (const b of r.L.world.bodies) ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'NaN');
    ok(!play(l, [], { maxT: 20 }).won, 'gewinnt ohne jede Aktion');
    // the same steps with different thinking pauses between them: the result may not change
    let good = 0;
    for (const p of pauses) { const q = play(l, l.sol, { delay: p }); if (q.won && q.stars === 3) good++; }
    calm += good; calmTot += pauses.length;
    ok(good === pauses.length, `mit Denkpausen nur ${good}/${pauses.length}`);
    return `${r.time.toFixed(1)} s, ${l.sol.length} Schritt${l.sol.length > 1 ? 'e' : ''}, Pausen ${good}/${pauses.length}`;
  });
}

// ---------- saving ----------
test('Fortschritt, Bestwert und Erfolge werden gespeichert, andere Spiele bleiben unberührt', () => {
  store.clear();
  store.set('pinball.v1', '{"keep":1}');
  const d = save.load().data;
  const r = save.recordWin(d, LEVELS[0].id, 2, 3200, 0);
  ok(r.firstTime && r.ach.some((a) => a.id === 'first'), 'Erfolg «Erste Schritte» fehlt');
  save.recordWin(d, LEVELS[0].id, 1, 2500, 1);
  ok(d.levels[LEVELS[0].id].stars === 2 && d.levels[LEVELS[0].id].ms === 2500, 'Bestwert falsch');
  save.save(d);
  const back = save.load().data;
  ok(back.levels[LEVELS[0].id].stars === 2 && back.ach.first, 'nach dem Laden weg');
  ok(store.get('pinball.v1') === '{"keep":1}', 'fremder Spielstand verändert');
  ok([...store.keys()].every((k) => k === 'pinball.v1' || k.startsWith('ropephysics.')), 'unerwartete Schlüssel');
});

test('Levels und Welten öffnen sich nach Fortschritt und Sternen', () => {
  const d = save.defaults();
  ok(save.levelOpen(d, 0, 0) && !save.levelOpen(d, 0, 1), 'Start falsch');
  save.recordWin(d, WORLDS[0].levels[0].id, 1, 3000, 0);
  ok(save.levelOpen(d, 0, 1) && save.levelOpen(d, 0, 2) && !save.levelOpen(d, 0, 3), 'Überspringen falsch');
  ok(!save.worldOpen(d, 1), 'Welt 2 offen ohne Sterne');
  for (const l of WORLDS[0].levels.slice(0, 8)) save.recordWin(d, l.id, 3, 3000, 0);
  ok(save.worldOpen(d, 1), 'Welt 2 bleibt zu');
});

test('Beschädigter Speicherstand: Sicherung oder sichere Standardwerte', () => {
  store.clear();
  const d = save.defaults(); save.recordWin(d, LEVELS[0].id, 3, 3000, 0); save.save(d); save.save(d);
  store.set(save.KEY, '{kaputt');
  const r = save.load();
  ok(r.data.levels[LEVELS[0].id]?.stars === 3 && r.note, 'Sicherung nicht geladen');
  store.clear(); store.set(save.KEY, JSON.stringify({ levels: { [LEVELS[0].id]: { done: true, stars: 99 }, quatsch: { done: true } }, settings: { sfx: 7, quality: 'ultra' } }));
  const s = save.load().data;
  ok(s.levels[LEVELS[0].id].stars === 3 && !s.levels.quatsch && s.settings.sfx === 1 && s.settings.quality === 'auto', JSON.stringify(s.settings));
});

console.log(results.join('\n'));
console.log(`\nLösungen mit beliebigen Denkpausen: ${calm}/${calmTot} Durchläufe gewonnen`);
console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
