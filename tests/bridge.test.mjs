// Tests for Bridge Engineer: member forces against hand calculations, breaking and buckling,
// cables, frame rate independence, the road check, the editing model with undo, costs, the
// 2D → 3D data path, vehicles, hydraulics with split joints and ships, saving, and a reference
// solution for every level. Run with:  node tests/bridge.test.mjs
// (no dependencies; the game modules run without a browser)
const P = new URL('../games/bridge/', import.meta.url).href;

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { MATERIALS, G, compLimit, XBEAM } = await import(P + 'materials.js');
const { Builder, Design, Terrain, autoParts } = await import(P + 'model.js');
const { Sim, STEP } = await import(P + 'sim.js');
const { LEVELS, LEVEL } = await import(P + 'levels.js');
const { SOLUTIONS, buildDesign } = await import(P + 'solutions.js');
const save = await import(P + 'save.js');
const VEH = await import(P + 'vehicles.js');

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { const info = fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const near = (a, b, rel, msg) => ok(Math.abs(a - b) <= Math.abs(b) * rel, `${msg || ''} ${a.toFixed(1)} statt ${b.toFixed(1)} (±${rel * 100} %)`);

// a plain gap without vehicles for the statics tests
const flat = (G0 = 12, extra = {}) => ({ id: 't', ground: [[-80, 0], [0, 0], [0, -10], [G0, -10], [G0, 0], [G0 + 80, 0]], anchors: [[0, 0], [G0, 0], [0, -4], [G0, -4]], start: 0, goal: 1, build: [-2, -10, G0 + 2, 12], materials: Object.keys(MATERIALS), joints: true, vehicles: [], ...extra });
function design(L, beams, joints = []) {
  const b = new Builder(L, new Design(), { free: true });
  for (const [a, c, m] of beams) { const r = b.addBeam({ x: a[0], y: a[1] }, { x: c[0], y: c[1] }, m); if (r.error) throw new Error(r.error); }
  for (const [x, y, j] of joints) b.setJoint(b.nodeAt(x, y, 0.05), j);
  return b;
}
const run = (s, sec) => { for (let i = 0; i < Math.round(sec / STEP); i++) s.step(); };
const pOf = (s, b, x, y) => s.pid.get(b.nodeAt(x, y, 0.05));

// ---------- statics ----------
test('Seil-V: Zugkraft = m·g / (2·sin α)', () => {
  const L = flat(12);
  const b = design(L, [[[0, 0], [6, -2], 'cable'], [[6, -2], [12, 0], 'cable']]);
  const s = new Sim(L, b.d);
  s.addMass(pOf(s, b, 6, -2), 5000);
  run(s, 3);
  const m = s.m[pOf(s, b, 6, -2)], sin = 2 / Math.hypot(6, 2);
  const want = (m * G) / (2 * sin);
  for (const sb of s.beams) near(sb.N, want, 0.03, 'Seilkraft');
  return `${Math.round(s.beams[0].N / 1000)} kN, erwartet ${Math.round(want / 1000)} kN`;
});

test('Dreibock: Druck in den Streben = m·g / (2·sin 45°)', () => {
  const L = flat(6);
  const b = design(L, [[[0, 0], [3, 3], 'steel'], [[3, 3], [6, 0], 'steel']]);
  const s = new Sim(L, b.d);
  s.addMass(pOf(s, b, 3, 3), 8000);
  run(s, 3);
  const m = s.m[pOf(s, b, 3, 3)], want = -(m * G) / (2 * Math.SQRT1_2);
  for (const sb of s.beams) near(sb.N, want, 0.04, 'Strebenkraft');
  return `${Math.round(s.beams[0].N / 1000)} kN`;
});

test('Physik unabhängig von der Bildrate (30, 60 und 144 fps gleich)', () => {
  const L = LEVEL['1-2'];
  const sim = (fps) => {
    const s = new Sim(L, buildDesign(L, SOLUTIONS['1-2']()).d);
    let acc = 0, n = 0;
    while (n < 360) { acc += 1 / fps; while (acc >= STEP && n < 360) { s.step(); acc -= STEP; n++; } }
    return [s.x[s.n - 1], s.y[s.n - 1], s.maxUtil].join();
  };
  const a = sim(30), c = sim(144), d = sim(60);
  ok(a === c && c === d, `${a} / ${c} / ${d}`);
});

// ---------- strength ----------
test('Holz: 80 % der Grenzlast hält, 130 % bricht', () => {
  const L = flat(6);
  const lim = compLimit(MATERIALS.wood, Math.hypot(3, 3));
  const tryLoad = (f) => {
    const b = design(L, [[[0, 0], [3, 3], 'wood'], [[3, 3], [6, 0], 'wood']], [[3, 3, 'hinge']]);
    const s = new Sim(L, b.d);
    const p = pOf(s, b, 3, 3);
    s.addMass(p, (f * lim * 2 * Math.SQRT1_2) / G - s.m[p]);
    run(s, 3);
    return s.breaks;
  };
  ok(tryLoad(0.8) === 0, 'bricht bei 80 %');
  ok(tryLoad(1.3) > 0, 'hält 130 %');
});

test('Knicken: lange Druckstäbe tragen weniger und knicken aus', () => {
  const w = MATERIALS.wood;
  ok(compLimit(w, 2) === w.C && compLimit(w, 5) < w.C * 0.4, 'Knicklast sinkt nicht mit der Länge');
  // 4,9 m lange Streben: Knicken bei rund 49 kN, zerdrückt erst bei 130 kN. Last: rund 70 kN
  const L = flat(7);
  const b = design(L, [[[0, 0], [3.5, 3.4], 'wood'], [[3.5, 3.4], [7, 0], 'wood']], [[3.5, 3.4, 'hinge']]);
  const s = new Sim(L, b.d);
  const p = pOf(s, b, 3.5, 3.4);
  s.addMass(p, 10000);
  run(s, 3);
  ok(s.firstFail && s.firstFail.mode === 'buckle', `Versagen: ${s.firstFail?.mode}`);
  return `${Math.round(compLimit(w, 2) / 1000)} kN bei 2 m, ${Math.round(compLimit(w, 4.88) / 1000)} kN bei 4,9 m`;
});

test('Stahlseil nimmt keinen Druck auf', () => {
  const L = flat(6);
  const b = design(L, [[[0, 0], [3, 3], 'cable'], [[3, 3], [6, 0], 'cable']]);
  const s = new Sim(L, b.d);
  s.addMass(pOf(s, b, 3, 3), 3000);
  run(s, 1.2);
  ok(s.beams.every((x) => x.N > -1), 'Seil trägt Druck');
  ok(s.y[pOf(s, b, 3, 3)] < 2, 'Der Knoten wird von den Seilen gestützt');
});

test('Bruch: Ein gebrochener Stab teilt sich in zwei hängende Stücke', () => {
  const L = LEVEL['1-2'];
  const b = buildDesign(L, SOLUTIONS['1-2']());
  for (const bm of [...b.d.beams.values()]) if (bm.mat !== 'road') b.d.beams.delete(bm.id);
  b.prune();
  const s = Sim.run(L, b.d);
  ok(s.status === 'fail' && s.breaks > 0, `Strasse allein trägt 12 m: ${s.status}`);
  ok(s.firstFail && b.d.beams.has(s.firstFail.id), 'Erstes Versagen ohne Stab-ID der Konstruktion');
  ok(s.beams.filter((x) => x.piece).length >= 1, 'keine Bruchstücke');
  return `${s.firstFail.mode} nach ${s.firstFail.t.toFixed(1)} s, ${s.breaks} Brüche`;
});

// ---------- model and editor ----------
test('Fahrbahn muss in gemeinsamen Punkten durchgehen', () => {
  const L = LEVEL['1-2'];
  const b = new Builder(L, new Design());
  b.addBeam('A0', { x: 4, y: 0 }, 'road'); b.addBeam({ x: 4, y: 0 }, { x: 8, y: 0 }, 'road'); b.addBeam({ x: 8, y: 0 }, 'A1', 'road');
  ok(b.roadPath().ok, 'durchgehende Fahrbahn nicht erkannt');
  const c = new Builder(L, new Design());
  c.addBeam('A0', { x: 4, y: 0 }, 'road'); c.addBeam({ x: 3.5, y: 0.01 }, { x: 7.5, y: 0 }, 'road'); c.addBeam({ x: 8, y: 0 }, 'A1', 'road');
  ok(!c.roadPath().ok, 'nur überlappende Teile gelten als Strasse');
});

test('Bauregeln: Maximallänge, Gelände, Materialfreigabe', () => {
  const L = LEVEL['1-2'];
  const b = new Builder(L, new Design());
  ok(b.addBeam('A0', { x: 4.5, y: 0 }, 'road').error, '4,5 m Strasse erlaubt');
  ok(b.addBeam('A0', { x: -0.5, y: -3 }, 'wood').error, 'Punkt im Gelände erlaubt');
  ok(b.addBeam('A0', { x: 3, y: 1 }, 'steel').error, 'Stahl in Kapitel 1 erlaubt');
  ok(!b.addBeam('A0', { x: 3, y: 1 }, 'wood').error, 'gültiger Holzstab abgelehnt');
});

test('Rückgängig, Wiederherstellen, Kopieren, Spiegeln, ungültiges Verschieben', () => {
  const L = LEVEL['1-2'];
  const b = new Builder(L, new Design());
  b.begin(); b.addBeam('A0', { x: 3, y: 0 }, 'road'); b.commit();
  b.begin(); const r = b.addBeam({ x: 3, y: 0 }, { x: 1.5, y: 2 }, 'wood'); b.commit();
  ok(b.d.beams.size === 2);
  b.undo(); ok(b.d.beams.size === 1, 'Rückgängig');
  b.redo(); ok(b.d.beams.size === 2, 'Wiederherstellen');
  b.begin(); const m = b.mirror([...b.d.beams.keys()]); b.commit();
  ok(!m.error && b.d.beams.size === 4 && b.nodeAt(9, 0, 0.01) && b.nodeAt(10.5, 2, 0.01), 'Spiegeln an der Mitte');
  b.begin(); const c = b.duplicate([r.id], 0, 2); b.commit();
  ok(!c.error && b.d.beams.size === 5, 'Kopieren');
  const id = b.nodeAt(1.5, 2, 0.01);
  b.begin(); const mv = b.moveNodes(new Map([[id, { x: -0.5, y: -3 }]]));
  ok(mv.error, 'Verschieben ins Gelände erlaubt'); b.cancel();
  ok(Math.abs(b.pos(id).y - 2) < 1e-9, 'abgelehntes Verschieben verändert den Punkt');
});

test('Baumodi: Strasse in einem Zug, Fachwerk auf vorhandenen Knoten', () => {
  const L = LEVEL['2-1'], b = new Builder(L, new Design());
  const st = b.info.start, go = b.info.goal;
  b.begin();
  const road = b.applyPlan(b.planChain({ x: st.x, y: st.y, node: st.id }, { x: go.x, y: go.y, node: go.id }, 'road'));
  ok(road.ids.length === 4 && !road.failed && b.roadPath().ok, `Strasse: ${road.ids.length} Teile`);
  const tr = b.planTruss({ x: st.x, y: st.y, node: st.id }, { x: go.x, y: go.y, node: go.id }, 'steel', 1);
  ok(tr.beams.every(([p, q]) => Math.hypot(q.x - p.x, q.y - p.y) <= MATERIALS.steel.maxLen + 1e-6), 'Fachwerkstab zu lang');
  const r = b.applyPlan(tr);
  b.commit();
  ok(r.ids.length === 11 && !r.failed, `Fachwerk: ${r.ids.length} Stäbe`);
  ok([...b.d.beams.values()].filter((x) => x.mat === 'road').length === 4, 'Fachwerk hat die Fahrbahn verändert');
  const s = Sim.run(L, b.d);
  ok(s.status === 'success', `zwei Gesten bauen keine tragfähige Brücke: ${s.reason?.text}`);
  b.undo(); ok(b.d.beams.size === 0, 'ein Rückgängig entfernt nicht beide Gesten');
  return `${Math.round(s.maxUtil * 100)} % Auslastung`;
});

test('Stab teilen und Spiegelpartner finden', () => {
  const L = LEVEL['2-1'], b = new Builder(L, new Design());
  const r = b.addBeam('A0', { x: 4, y: 0 }, 'road');
  const sp = b.splitBeam(r.id);
  ok(!sp.error && b.d.beams.size === 2 && b.nodeAt(2, 0, 0.01), 'Teilen');
  const m = b.info.mirrorX;
  const x = b.addBeam({ x: 4, y: 0 }, { x: 5, y: 3 }, 'steel'), y = b.addBeam({ x: 2 * m - 4, y: 0 }, { x: 2 * m - 5, y: 3 }, 'steel');
  ok(b.mirrorBeamOf(x.id) === y.id && b.mirrorBeamOf(y.id) === x.id, 'Spiegelpartner nicht gefunden');
  const before = b.d.beams.size; ok(!b.mirror([sp.beams[0]]).error && b.d.beams.size === before + 1, 'Spiegeln');
});

test('Kosten: Material pro Meter, Querträger unter Fahrbahnknoten', () => {
  const L = LEVEL['1-1'];
  const b = new Builder(L, new Design());
  b.addBeam('A0', { x: 3, y: 0 }, 'road'); b.addBeam({ x: 3, y: 0 }, 'A1', 'road');
  const c = b.cost();
  ok(c.total === Math.round(6 * MATERIALS.road.price) + XBEAM.price, `Kosten ${c.total}`);
  ok(c.xbeams === 1);
  return `Fr. ${c.total}`;
});

test('2D → 3D: Simulation und Darstellung nutzen dieselben Knoten und Stäbe', () => {
  const L = LEVEL['2-1'];
  const b = buildDesign(L, SOLUTIONS['2-1']());
  const s = new Sim(L, b.d);
  for (const n of b.d.nodes.values()) {
    const p = s.pid.get(n.id);
    ok(p != null && s.x[p] === n.x && s.y[p] === n.y, `Knoten ${n.id} verschoben`);
  }
  ok(s.beams.length === b.d.beams.size && s.beams.every((x) => b.d.beams.has(x.id)), 'Stäbe stimmen nicht überein');
  const auto = autoParts(b);
  ok(auto.xbeams.length === s.auto.xbeams.length && auto.xbeams.length > 0, 'Querträger nicht aus derselben Konstruktion');
  // the cross girders weigh on their nodes
  const id = auto.xbeams[0], p = s.pid.get(id);
  const own = b.beamsOf(id).reduce((m, x) => m + MATERIALS[x.mat].mass * b.len(x) / 2, 0);
  ok(Math.abs(s.m[p] - own - XBEAM.mass) < 1e-6, 'Gewicht der Querträger fehlt');
  return `${b.d.nodes.size} Knoten, ${s.beams.length} Stäbe, ${auto.xbeams.length} Querträger`;
});

// ---------- vehicles and special mechanics ----------
test('Auto fährt über eine gute Brücke und kommt an', () => {
  const s = Sim.run(LEVEL['1-1'], buildDesign(LEVEL['1-1'], SOLUTIONS['1-1']()).d);
  ok(s.status === 'success' && s.result().arrived === 1, s.reason?.text);
});

test('Lastwagen bricht ein Holzfachwerk, Stahl hält', () => {
  const L = LEVEL['2-1'];
  const b = buildDesign(L, SOLUTIONS['2-1']());
  ok(Sim.run(L, b.d).status === 'success', 'Stahl hält nicht');
  for (const bm of b.d.beams.values()) if (bm.mat === 'steel') bm.mat = 'wood';
  const s = Sim.run(L, b.d);
  ok(s.status === 'fail' && s.breaks > 0, 'Holz trägt 16 Tonnen');
  return s.reason.text;
});

// a deck resting on fixed supports every Ls metres: only the bending between the nodes acts
function deckOnSupports(Ls, n, mat, type) {
  const anchors = []; for (let i = 0; i <= n; i++) anchors.push([i * Ls, 0]);
  const L = { id: 't', ground: [[-80, 0], [0, 0], [0, -3], [n * Ls, -3], [n * Ls, 0], [n * Ls + 80, 0]], anchors, start: 0, goal: n, build: [-1, -3, n * Ls + 1, 4], materials: Object.keys(MATERIALS), vehicles: [{ type, delay: 0 }] };
  const beams = []; for (let i = 0; i < n; i++) beams.push([[i * Ls, 0], [(i + 1) * Ls, 0], mat]);
  return new Sim(L, design(L, beams).d);
}
test('Fahrbahn: mehrere Achsen auf einem Feld ergeben das Moment der Statik', () => {
  // Kipplaster (4 Achsen) über 4 m Felder: grösstes Moment eines Einfeldträgers unter dem Achszug
  const { VEHICLES } = VEH;
  const v = VEHICLES.dump.bodies[0], Ls = 4;
  const ax = v.axles.map((a) => ({ x: a.x, F: v.mass * a.load * G }));
  let want = 0;
  for (let s0 = -5; s0 < Ls + 5; s0 += 0.01) for (const a of ax) {
    const p = a.x + s0; if (p <= 0 || p >= Ls) continue;
    let M = 0; for (const b of ax) { const q = b.x + s0; if (q > 0 && q < Ls) M += (b.F * (q < p ? q * (Ls - p) : p * (Ls - q))) / Ls; }
    want = Math.max(want, M);
  }
  const s = deckOnSupports(Ls, 5, 'road2', 'dump');
  let pk = 0;
  while (s.status === 'running' && s.t < s.timeLimit) { s.step(); for (const b of s.beams) pk = Math.max(pk, b.Mloc); }
  near(pk, want, 0.06, 'Feldmoment');
  return `${Math.round(pk / 1000)} kNm, Statik ${Math.round(want / 1000)} kNm`;
});

test('Schwertransport: verstärkte Strasse hält 5 m Felder, normale Strasse bricht bei 4 m', () => {
  const a = deckOnSupports(5, 5, 'road2', 'heavy');
  while (a.status === 'running' && a.t < a.timeLimit) a.step();
  ok(a.status === 'success' && a.maxUtil < 0.9, `verstärkte Strasse: ${a.status}, ${Math.round(a.maxUtil * 100)} %`);
  const b = deckOnSupports(4, 5, 'road', 'heavy');
  while (b.status === 'running' && b.t < b.timeLimit) b.step();
  ok(b.firstFail && b.firstFail.mat === 'road' && b.firstFail.mode === 'bend', `normale Strasse: ${b.status} ${b.firstFail?.mode}`);
  const c = deckOnSupports(3, 6, 'road', 'heavy');
  while (c.status === 'running' && c.t < c.timeLimit) c.step();
  ok(c.status === 'success', `normale Strasse 3 m: ${c.status}`);
  return `5 m verstärkt ${Math.round(a.maxUtil * 100)} %, 3 m normal ${Math.round(c.maxUtil * 100)} %`;
});

test('Rampe: kein Schlag am Knick (Ausrundung, Fahrer bremsen, Tandemachse)', () => {
  // Fahrbahn auf festen Lagern, vom flachen Ufer 30 % steil hinauf aufs obere Ufer: die Felder an
  // Senke und Kuppe dürfen nicht viel mehr tragen müssen als auf flacher Strasse
  const field = (slope) => {
    const n = 4, Ls = 3.6, pts = [];
    for (let i = 0; i <= n; i++) pts.push([i * Ls, +(i * Ls * slope).toFixed(3)]);
    const top = pts[n][1];
    const L = { id: 't', ground: [[-80, 0], [0, 0], [0, -6], [n * Ls, -6], [n * Ls, top], [n * Ls + 80, top]], anchors: pts, start: 0, goal: n, build: [-1, -6, n * Ls + 1, top + 4], materials: ['road'], vehicles: [{ type: 'truck', delay: 0 }] };
    const beams = []; for (let i = 0; i < n; i++) beams.push([pts[i], pts[i + 1], 'road']);
    const s = new Sim(L, design(L, beams).d);
    s.breakBeam = () => {};
    let pk = 0;
    while (s.status === 'running' && s.t < s.timeLimit) { s.step(); for (const b of s.beams) pk = Math.max(pk, b.Mloc); }
    ok(s.status === 'success', `Lastwagen kommt nicht an: ${s.reason?.text}`);
    return pk;
  };
  const flat = field(0), ramp = field(0.3);
  ok(ramp < flat * 1.7, `Feldmoment am Knick ${Math.round(ramp / 1000)} kNm, flach ${Math.round(flat / 1000)} kNm`);
  return `flach ${Math.round(flat / 1000)} kNm, 30 % Rampe ${Math.round(ramp / 1000)} kNm`;
});

test('Eine Strasse allein überspannt 12 m nicht (Level 1-2)', () => {
  const L = LEVEL['1-2'], a = L.anchors[L.start], g = L.anchors[L.goal];
  const beams = []; for (let i = 0; i < 3; i++) beams.push([[a[0] + ((g[0] - a[0]) * i) / 3, a[1] + ((g[1] - a[1]) * i) / 3], [a[0] + ((g[0] - a[0]) * (i + 1)) / 3, a[1] + ((g[1] - a[1]) * (i + 1)) / 3], 'road']);
  const s = new Sim(L, design(L, beams).d);
  while (s.status === 'running' && s.t < s.timeLimit) s.step();
  ok(s.status !== 'success', 'die blosse Strasse hat gehalten');
});

test('Klappbrücke: braucht Trenngelenk und muss öffnen', () => {
  const L = LEVEL['5-2'];
  const ref = Sim.run(L, buildDesign(L, SOLUTIONS['5-2']()).d);
  ok(ref.status === 'success' && ref.breaks === 0, `Referenz: ${ref.reason?.text}`);
  const sol = SOLUTIONS['5-2'](); sol.joints = [];
  const noSplit = Sim.run(L, buildDesign(L, sol).d);
  ok(noSplit.status === 'fail', 'Klappen öffnen ohne Trenngelenk');
  const closed = Sim.run({ ...L, phases: [] }, buildDesign(L, SOLUTIONS['5-2']()).d);
  ok(closed.status === 'fail' && closed.reason.code === 'ship', 'Schiff fährt durch eine geschlossene Brücke');
});

test('Gegengewicht: schwache Hydraulik gibt ohne Beton nach', () => {
  const L = LEVEL['5-4'];
  ok(Sim.run(L, buildDesign(L, SOLUTIONS['5-4']()).d).status === 'success', 'Referenz scheitert');
  const sol = SOLUTIONS['5-4']();
  for (const bm of sol.beams) if (bm[2] === 'concrete') bm[2] = 'steel';
  const s = Sim.run(L, buildDesign(L, sol).d);
  ok(s.status === 'fail', 'ohne Gegengewicht geschafft');
  ok(s.beams.some((x) => x.hyd && x.hyd.slip > 0), 'Überdruckventil hat nicht nachgegeben');
});

// ---------- every level ----------
test('Alle 36 Levels: Referenzlösung schafft 3 Sterne ohne Schaden', () => {
  ok(LEVELS.length >= 30, `${LEVELS.length} Levels`);
  const bad = [];
  for (const L of LEVELS) {
    const b = buildDesign(L, SOLUTIONS[L.id]());
    for (const bm of b.d.beams.values()) if (!L.materials.includes(bm.mat)) bad.push(`${L.id}: ${bm.mat} nicht erlaubt`);
    for (const n of b.d.nodes.values()) if (n.joint !== 'rigid' && !L.joints) bad.push(`${L.id}: Gelenk nicht erlaubt`);
    const s = Sim.run(L, b.d), r = s.result(), cost = b.cost().total;
    if (save.starsFor(L, r, cost) !== 3) bad.push(`${L.id}: ${r.success ? `${cost} Fr., ${r.breaks} Brüche, ${Math.round(r.maxUtil * 100)} %` : r.reason?.text}`);
  }
  ok(!bad.length, bad.join('; '));
  return `${LEVELS.length} Levels in ${new Set(LEVELS.map((l) => l.ch)).size} Kapiteln`;
});

// ---------- saving ----------
test('Sterne: 1 geschafft, 2 im Budget, 3 sparsam und ohne Schaden', () => {
  const L = LEVEL['1-2'], ok3 = { success: true, breaks: 0, maxUtil: 0.6 };
  ok(save.starsFor(L, { success: false }, 100) === 0);
  ok(save.starsFor(L, ok3, L.budget + 1) === 1);
  ok(save.starsFor(L, ok3, L.budget) === 2 || L.star3 >= L.budget);
  ok(save.starsFor(L, ok3, L.star3) === 3);
  ok(save.starsFor(L, { ...ok3, breaks: 1 }, L.star3) === 2, 'Schaden ergibt 3 Sterne');
});

test('Speichern: Bestwert, Versuche, fremde Spielstände bleiben, Sicherung', () => {
  store.clear();
  store.set('pinball.v1', '{"keep":1}');
  const d = save.load().data;
  const L = LEVEL['1-1'];
  save.recordRun(d, L, { success: false, breaks: 2 }, 900, { n: [], b: [] });
  const r = save.recordRun(d, L, { success: true, breaks: 0, maxUtil: 0.4, arrived: 1 }, 1050, { n: [], b: [], v: 1 });
  ok(r.stars === 3 && r.first, 'Sterne falsch');
  save.save(d);
  const back = save.load().data.levels['1-1'];
  ok(back.stars === 3 && back.bestCost === 1050 && back.attempts === 2 && back.solved, JSON.stringify(back));
  ok(store.get('pinball.v1') === '{"keep":1}', 'fremde Spieldaten verändert');
  save.save({ ...d, stats: { ...d.stats, runs: 9 } });
  store.set(save.KEY, '{kaputt');
  const rr = save.load();
  ok(rr.note && rr.data.levels['1-1'].stars === 3, 'Sicherung nicht geladen');
  ok(save.unlocked(rr.data, 1) && !save.unlocked(rr.data, 2), 'Freischaltung falsch');
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exitCode = 1;
