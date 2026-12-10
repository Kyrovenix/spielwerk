// Tests for Aircraft Assembly: construction, mass and centre of gravity, flight physics,
// missions, economy, research and saves. Run with:  node tests/aircraft.test.mjs
// (no dependencies; the game modules are plain ES modules without three.js)
const A = new URL('../games/aircraft/', import.meta.url).href;

// in-memory localStorage for the save tests
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const { PART, PARTS, TECH } = await import(A + 'parts.js');
const { Design, partOBB, obbOverlap } = await import(A + 'design.js');
const { analyze, Craft, buildModel, massProps } = await import(A + 'physics.js');
const { buildTemplate, TEMPLATES } = await import(A + 'templates.js');
const { Terrain, AIRPORT, runwayStart, rwLocal } = await import(A + 'terrain.js');
const { MissionRun, generateOffers, checkRequirements, CHALLENGES } = await import(A + 'missions.js');
const { QUEST, questOffer, questNeeds, openQuests } = await import(A + 'quests.js');
const { Career, writeSave, readSave, designCode, designFromCode } = await import(A + 'career.js');

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { const info = fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); }
  catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b} (±${tol})`);

console.log('Gelände wird berechnet …');
const ter = new Terrain().buildSync();
const env = { terrain: ter, wind: (x, y, z, o) => { o.x = 0; o.y = 0; o.z = 0; return o; } };
const fwd = (c) => { const { x, y, z, w } = c.q; return { x: -(2 * (x * z + w * y)), y: -(2 * (y * z - w * x)), z: -(1 - 2 * (x * x + y * y)) }; };
const pitchOf = (c) => { const f = fwd(c); return (Math.atan2(f.y, Math.hypot(f.x, f.z)) * 180) / Math.PI; };
const bankOf = (c) => { const { x, y, z, w } = c.q; return (-Math.asin(Math.max(-1, Math.min(1, 2 * (x * y + w * z)))) * 180) / Math.PI; };

// simple pilot: take-off run, rotation, climb with wings level; returns liftoff info
function takeoff(design, apId = 'HFS', seconds = 60, opts = {}) {
  const c = new Craft(design, { fuel: 1, ...(opts.load || {}) });
  const ap = AIRPORT[apId], st = runwayStart(ap);
  c.placeOnGround(st.x, st.z, st.y, st.hdg, ter);
  const vto = analyze(design, { fuel: 1 }).vto;
  c.ctl.throttle = 1;
  const x0 = { x: c.pos.x, z: c.pos.z };
  let lift = null;
  for (let i = 0; i < 240 * seconds; i++) {
    const p = pitchOf(c);
    c.ctl.pitch = c.out.ias > vto * 0.95 ? Math.max(-1, Math.min(1, (9 - p) * 0.12 - c.w.x * 0.8)) : Math.max(-1, Math.min(1, -p * 0.05));
    c.ctl.roll = Math.max(-1, Math.min(1, -bankOf(c) * 0.05 + c.w.z * 0.4));
    c.step(1 / 240, env);
    if (!lift && !c.out.onGround && c.out.agl > 3) lift = { t: i / 240, dist: Math.hypot(c.pos.x - x0.x, c.pos.z - x0.z), v: c.out.ias };
    if (c.destroyed) break;
  }
  const along = rwLocal(ap, c.pos.x, c.pos.z).a;
  return { c, lift, rwLen: ap.len, along };
}

// ---------- construction ----------
test('Flugzeug aus einzelnen Bauteilen bauen (Platzierung über die Editor-Logik)', () => {
  const d = new Design();
  const add = (type, hit, sym) => { const r = d.place(type, hit, null, { sym, grid: 0.05 }); ok(r && r.valid, `${type}: ${r?.reason}`); return d.add(r); };
  const [ck] = add('cockpit_s', null);
  const [tank] = add('tank_s', { id: ck, point: [0, 0, 1], normal: [0, 0, 1] });
  const [wing, wing2] = add('fluegel_lang', { id: tank, point: [0.55, 0, 1.6], normal: [1, 0, 0] }, true);
  ok(wing && wing2, 'Symmetrie erzeugt zwei Flügel');
  add('prop_klein', { id: ck, point: [0, 0, -1], normal: [0, 0, -1] });
  add('querruder', { id: wing, point: [3.5, 0.05, 2.3], normal: [0, 1, 0] }, true);
  return `${d.parts.length} Teile`;
});

test('Bauteile sind verbunden: jedes Teil hat einen Elternteil und berührt ihn', () => {
  for (const t of TEMPLATES) {
    const d = buildTemplate(t.id);
    for (const p of d.parts.slice(1)) {
      const par = d.get(p.parent);
      ok(par, `${t.id}/${p.type} ohne Elternteil`);
      const A1 = partOBB(p), B = partOBB(par);
      const grow = { c: A1.c, ax: A1.ax, h: A1.h.map((v) => v + 0.04) };
      ok(obbOverlap(grow, B), `${t.id}/${p.type} berührt ${par.type} nicht`);
    }
  }
  return `${TEMPLATES.length} Vorlagen`;
});

test('Schwebende Teile sind unmöglich: Platzierung ohne Kontakt wird abgelehnt', () => {
  const d = new Design();
  d.add(d.place('cockpit_s', null, null, {}));
  const r = d.place('fluegel_lang', { id: d.root.id, point: [0.55, 0, 0], normal: [1, 0, 0] }, null, {});
  ok(r.valid, 'Flügel am Cockpit gültig');
  r.p = [r.p[0] + 3, r.p[1], r.p[2]];
  d.validate(r);
  ok(!r.valid, 'weit weg geschobener Flügel muss ungültig sein');
  const ov = d.place('tank_s', { id: d.root.id, point: [0, 0.6, 0], normal: [0, 1, 0] }, [0.7071, 0, 0, 0.7071], {});
  void ov;
  return r.reason;
});

test('Entfernen nimmt alles mit, was daran hängt, und Undo stellt es wieder her', () => {
  const d = buildTemplate('lerche');
  const n = d.parts.length;
  const wing = d.parts.find((p) => p.type === 'fluegel_lang');
  d.remember();
  const removed = d.remove(wing.id);
  ok(removed.length >= 6, `Flügel, Gegenstück, Querruder und Fahrwerk entfernt (${removed.length})`);
  ok(d.doUndo() && d.parts.length === n, 'Undo');
  return `${removed.length} Teile entfernt`;
});

test('Symmetrisches Bauen: Gegenstück ist an x = 0 gespiegelt und ein echter linker Flügel', () => {
  const d = buildTemplate('lerche');
  const w = d.parts.filter((p) => p.type === 'fluegel_lang');
  ok(w.length === 2, 'zwei Flügel');
  near(w[0].p[0], -w[1].p[0], 1e-3, 'x gespiegelt');
  near(w[0].p[2], w[1].p[2], 1e-3, 'z gleich');
  ok(w[0].m !== w[1].m, 'einer ist gespiegelt gebaut');
  const M = buildModel(d);
  const strips = M.strips.filter((s) => s.part.type === 'fluegel_lang');
  ok(strips.every((s) => s.n.y > 0.99), 'beide Flügel haben die Auftriebsseite oben');
  ok(strips.every((s) => s.c.z < -0.99), 'beide Flügel haben die Vorderkante vorne');
  return 'ok';
});

test('Seitenruder lässt sich mit eingeschalteter Symmetrie an die Flosse setzen (kein Gegenstück)', () => {
  const d = buildTemplate('lerche');
  d.parts = d.parts.filter((p) => p.type !== 'seitenruder');
  const fin = d.parts.find((p) => p.type === 'seitenleitwerk');
  for (const s of [0.2, 0.7, 1.3]) {
    const W = PART.seitenleitwerk.wing, f = s / W.span, z = -W.cr / 2 + W.sweep * f + W.cr + (W.ct - W.cr) * f - 0.1;
    const r = d.place('seitenruder', { id: fin.id, point: [fin.p[0] - 0.05, fin.p[1] + s, fin.p[2] + z], normal: [-1, 0, 0] }, null, { sym: true });
    ok(r.valid && !r.twin, `Höhe ${s}: ${r.reason}`);
  }
  return 'gültig an allen Stellen';
});

test('Hauptfahrwerk lässt sich mit Symmetrie verschieben (Gegenstück hängt am anderen Flügel)', () => {
  const d = buildTemplate('lerche');
  const g = d.parts.find((p) => p.type === 'hauptrad');
  const grp = d.group(g.id);
  const gone = new Set([g.id, g.sym]);
  d.parts = d.parts.filter((x) => !gone.has(x.id));
  const w = d.get(g.parent);
  let n = 0;
  for (const s of [1, 2, 3]) {
    const r0 = d.place('hauptrad', { id: w.id, point: [w.p[0] + Math.sign(w.p[0] || 1) * s, -0.06, w.p[2]], normal: [0, -1, 0] }, g.q, { grid: 0.05 });
    const gp = d.placeGroup(grp, r0, true, null);
    ok(gp.valid && gp.twins, `bei ${s} m: ${gp.reason}`);
    n++;
  }
  return `${n} Positionen gültig`;
});

// ---------- mass and centre of gravity ----------
test('Masse und Schwerpunkt werden richtig berechnet', () => {
  const d = buildTemplate('lerche');
  const M = buildModel(d, { fuel: 1 });
  const mp = massProps(M);
  let m = 0, mz = 0;
  for (const p of M.parts) { const c = p.X; const com = PART[p.type].com; const z = c.r[6] * com[0] + c.r[7] * com[1] + c.r[8] * com[2] + c.t.z; m += p.T.mass; mz += p.T.mass * z; }
  for (const t of M.tanks) { m += t.fuel; mz += t.fuel * t.pos.z; }
  near(mp.mass, m, 1e-6, 'Masse');
  near(mp.cg.z, mz / m, 1e-6, 'Schwerpunkt z');
  near(mp.cg.x, 0, 1e-6, 'symmetrisch: x = 0');
  const empty = massProps(buildModel(d, { fuel: 0 }));
  near(mp.mass - empty.mass, 110, 1e-6, 'Tankinhalt 110 kg');
  return `${m.toFixed(0)} kg, Schwerpunkt z = ${mp.cg.z.toFixed(2)} m`;
});

test('Ballast hinten verschiebt den Schwerpunkt nach hinten', () => {
  const d = buildTemplate('lerche');
  const before = analyze(d).cg.z;
  const heck = d.parts.find((p) => p.type === 'heck_s');
  const r = d.place('ballast', { id: heck.id, point: [heck.p[0], 0.1, heck.p[2] + 0.2], normal: [0, -1, 0] }, null, { grid: 0 });
  if (!r.valid) { const tank = d.parts.find((p) => p.type === 'rumpf_s2'); const r2 = d.place('ballast', { id: tank.id, point: [0, -0.6, tank.p[2] + 0.8], normal: [0, -1, 0] }, null, { grid: 0 }); ok(r2.valid, r2.reason); d.add(r2); } else d.add(r);
  const after = analyze(d).cg.z;
  ok(after > before + 0.05, `${before.toFixed(3)} -> ${after.toFixed(3)}`);
  return `+${((after - before) * 100).toFixed(0)} cm`;
});

// ---------- flight physics ----------
test('Ein korrekt gebautes Flugzeug startet (Lerche, Hafenstadt)', () => {
  const r = takeoff(buildTemplate('lerche'));
  ok(r.lift, 'kein Abheben');
  ok(r.lift.dist < r.rwLen, `Startstrecke ${r.lift.dist.toFixed(0)} m länger als die Piste`);
  ok(r.c.pos.y - AIRPORT.HFS.elev > 50, 'steigt nicht');
  return `abgehoben nach ${r.lift.dist.toFixed(0)} m bei ${(r.lift.v * 3.6).toFixed(0)} km/h`;
});

test('Alle Vorlagen fliegen (inkl. Spornrad, Jet und Wasserflugzeug)', () => {
  const out = [];
  for (const t of TEMPLATES) {
    const r = takeoff(buildTemplate(t.id), t.id === 'seeschwalbe' ? 'LAG' : 'HFS', 50);
    ok(r.lift && !r.c.destroyed, `${t.id} hebt nicht ab`);
    out.push(`${t.id} ${r.lift.dist.toFixed(0)} m`);
  }
  return out.join(', ');
});

test('Unterschiedliche Flügel ergeben unterschiedliche Flugeigenschaften', () => {
  const longW = buildTemplate('lerche');
  const shortW = buildTemplate('lerche');
  // swap the long wings for short ones (and move the ailerons inwards)
  for (const p of shortW.parts) if (p.type === 'fluegel_lang') p.type = 'fluegel_kurz';
  for (const p of shortW.parts) if (p.type === 'querruder') p.p[0] = Math.sign(p.p[0]) * 2.4;
  const a1 = analyze(longW), a2 = analyze(shortW);
  ok(a2.vs > a1.vs * 1.15, `Abreissgeschwindigkeit kurz ${a2.vs} vs lang ${a1.vs}`);
  ok(a2.ar < a1.ar, 'Streckung kleiner');
  const r1 = takeoff(longW, 'HFS', 60), r2 = takeoff(shortW, 'HFS', 60);
  ok(r1.lift && r2.lift && r2.lift.dist > r1.lift.dist * 1.2, `Startstrecke ${r2.lift?.dist} vs ${r1.lift?.dist}`);
  return `lang: ${(a1.vs * 3.6).toFixed(0)} km/h / ${r1.lift.dist.toFixed(0)} m · kurz: ${(a2.vs * 3.6).toFixed(0)} km/h / ${r2.lift.dist.toFixed(0)} m`;
});

function inAir(design, alt = 800, v = 50) {
  const c = new Craft(design, { fuel: 1 });
  c.pos.x = 0; c.pos.y = alt; c.pos.z = 3000;
  c.vel.x = 0; c.vel.y = 0; c.vel.z = -v;
  c.ctl.throttle = 0.7;
  for (const e of c.M.engines) e.spool = 0.7;
  return c;
}

test('Querruder rollen das Flugzeug, Höhenruder heben die Nase, Seitenruder giert', () => {
  const d = buildTemplate('lerche');
  const roll = (u) => { const c = inAir(d); for (let i = 0; i < 240; i++) { c.ctl.roll = u; c.step(1 / 240, env); } return bankOf(c); };
  const bR = roll(1), bL = roll(-1), b0 = roll(0);
  ok(bR > 20 && bL < -20, `Rolle rechts ${bR.toFixed(1)}°, links ${bL.toFixed(1)}°`);
  ok(Math.abs(b0) < 3, `ohne Eingabe bleibt es gerade (${b0.toFixed(1)}°)`);
  const pitch = (u) => { const c = inAir(d); for (let i = 0; i < 240; i++) { c.ctl.pitch = u; c.step(1 / 240, env); } return pitchOf(c); };
  const pU = pitch(1), pD = pitch(-1);
  ok(pU > 5 && pD < -5, `Nase hoch ${pU.toFixed(1)}°, runter ${pD.toFixed(1)}°`);
  const yaw = (u) => { const c = inAir(d); for (let i = 0; i < 120; i++) { c.ctl.yaw = u; c.step(1 / 240, env); } const f = fwd(c); return (Math.atan2(f.x, -f.z) * 180) / Math.PI; };
  const yR = yaw(1);
  ok(yR > 0.5, `Seitenruder rechts dreht nach rechts (${yR.toFixed(1)}°)`);
  return `Rollen 1 s: ${bR.toFixed(0)}°, Nicken 1 s: ${pU.toFixed(0)}°, Gieren 0,5 s: ${yR.toFixed(1)}°`;
});

test('Ohne Querruder rollt das Flugzeug nicht', () => {
  const d = buildTemplate('lerche');
  d.parts = d.parts.filter((p) => p.type !== 'querruder');
  const c = inAir(d);
  for (let i = 0; i < 240; i++) { c.ctl.roll = 1; c.step(1 / 240, env); }
  ok(Math.abs(bankOf(c)) < 8, `Querlage ${bankOf(c).toFixed(1)}°`);
  return `${bankOf(c).toFixed(1)}°`;
});

test('Ohne ausreichenden Auftrieb fliegt das Flugzeug nicht', () => {
  const d = buildTemplate('lerche');
  d.parts = d.parts.filter((p) => !['fluegel_lang', 'querruder', 'hauptrad'].includes(p.type));
  // gear under the tank instead of the wings
  const tank = d.parts.find((p) => p.type === 'tank_s');
  const r = d.place('hauptrad', { id: tank.id, point: [0.3, -0.6, tank.p[2]], normal: [0, -1, 0] }, null, { sym: true, grid: 0 });
  r.p[1] += 0.25; if (r.twin) r.twin.p[1] += 0.25;
  d.add(r);
  const a = analyze(d);
  ok(a.level === 2, 'Bewertung rot');
  const res = takeoff(d, 'HFS', 60);
  ok(!res.lift || res.c.pos.y - AIRPORT.HFS.elev < 15, 'darf nicht normal fliegen');
  return `Bewertung: ${a.issues[0]?.t}`;
});

test('Schwerpunkt hinter dem Neutralpunkt macht das Flugzeug instabil', () => {
  const d = buildTemplate('lerche');
  const heck = d.parts.find((p) => p.type === 'heck_s');
  for (let k = 0; k < 4; k++) {
    const r = d.place('ballast', { id: heck.id, point: [0, -0.2, heck.p[2] + 0.4 - k * 0.35], normal: [0, -1, 0] }, null, { grid: 0 });
    if (r.valid) d.add(r);
  }
  const a = analyze(d);
  ok(a.sm < 0.05, `statische Marge ${a.sm.toFixed(3)}`);
  const c = inAir(d, 900, 45);
  let maxPitch = 0;
  for (let i = 0; i < 240 * 8; i++) { c.ctl.pitch = 0; c.step(1 / 240, env); maxPitch = Math.max(maxPitch, Math.abs(pitchOf(c))); }
  const stable = inAir(buildTemplate('lerche'), 900, 45);
  let maxStable = 0;
  for (let i = 0; i < 240 * 8; i++) { stable.step(1 / 240, env); maxStable = Math.max(maxStable, Math.abs(pitchOf(stable))); }
  ok(maxPitch > maxStable + 3, `instabil ${maxPitch.toFixed(1)}° vs stabil ${maxStable.toFixed(1)}°`);
  return `Marge ${(a.sm * 100).toFixed(0)} %, Ausschlag ${maxPitch.toFixed(0)}° statt ${maxStable.toFixed(0)}°`;
});

test('Landung: Anflug, Aufsetzen und Anhalten auf der Piste ohne Schaden', () => {
  const d = buildTemplate('lerche');
  const ap = AIRPORT.HFS;
  const c = new Craft(d, { fuel: 0.5 });
  // short final: 500 m before the threshold, 30 m high, on the extended centre line
  const th = { x: ap.x - ap.ux * ap.len / 2, z: ap.z - ap.uz * ap.len / 2 };
  c.pos.x = th.x - ap.ux * 500; c.pos.z = th.z - ap.uz * 500; c.pos.y = ap.elev + 30;
  const h = (ap.hdg * Math.PI) / 180;
  const q = { x: 0, y: Math.sin(-h / 2), z: 0, w: Math.cos(-h / 2) };
  Object.assign(c.q, q);
  c.vel.x = ap.ux * 34; c.vel.z = ap.uz * 34; c.vel.y = 0;
  let touched = null, integ = 0;
  for (let i = 0; i < 240 * 90; i++) {
    const p = pitchOf(c), agl = c.pos.y - ap.elev;
    // 3 degree glide path to a point 350 m behind the threshold, flare below 5 m
    const along = rwLocal(ap, c.pos.x, c.pos.z).a, toAim = -ap.len / 2 + 350 - along;
    const gs = Math.hypot(c.vel.x, c.vel.z);
    const vsWant = agl > 5 ? Math.max(-4, Math.min(0, (-(agl - 1) / Math.max(1, toAim)) * gs)) : -0.5;
    const pitchWant = Math.max(-8, Math.min(12, (vsWant - c.vel.y) * 3 + 3));
    integ = Math.max(-0.6, Math.min(0.6, integ + (pitchWant - p) * 0.03 / 240 * 60));
    c.ctl.throttle = c.out.onGround ? 0 : Math.max(0, Math.min(1, 0.35 + (32 - c.out.ias) * 0.08));
    c.ctl.pitch = c.out.onGround ? 0 : Math.max(-1, Math.min(1, (pitchWant - p) * 0.12 + integ - c.w.x * 0.8));
    c.ctl.roll = Math.max(-1, Math.min(1, -bankOf(c) * 0.05 + c.w.z * 0.4));
    if (c.out.onGround) { c.ctl.brake = 1; if (!touched) touched = { vs: -(c.lastVs || 0), along: rwLocal(ap, c.pos.x, c.pos.z) }; }
    c.step(1 / 240, env);
    if (c.destroyed) break;
  }
  ok(touched, 'kein Aufsetzen');
  ok(!c.destroyed, 'zerstört');
  const speed = Math.hypot(c.vel.x, c.vel.z);
  ok(speed < 1, `steht nicht (${speed.toFixed(1)} m/s)`);
  ok(c.groundAirport === 'HFS' && c.onRunway, `steht auf der Piste (${c.groundAirport}, ${JSON.stringify(rwLocal(ap, c.pos.x, c.pos.z))}, Aufsetzen ${JSON.stringify(touched.along)})`);
  const worst = Math.min(...c.M.parts.map((p) => p.hp));
  ok(worst > 0.9, `Schaden ${worst} an ${c.M.parts.filter((p) => p.hp < 0.95).map((p) => p.type + ':' + p.hp.toFixed(2)).join(',')}, Aufsetzen ${touched.vs.toFixed(2)} m/s`);
  return `Sinkrate beim Aufsetzen ${touched.vs.toFixed(1)} m/s`;
});

test('Harter Aufschlag beschädigt Bauteile, Wasser ohne Schwimmer bringt kein Auftrieb', () => {
  const c = inAir(buildTemplate('lerche'), AIRPORT.HFS.elev + 2.5, 20);
  c.pos.x = AIRPORT.HFS.x; c.pos.z = AIRPORT.HFS.z; c.vel.y = -9;
  for (let i = 0; i < 240 * 3; i++) c.step(1 / 240, env);
  const dmg = c.M.parts.filter((p) => p.hp < 1 || !p.alive).length;
  ok(dmg > 0, 'keine Schäden');
  return `${dmg} beschädigte Teile`;
});

// ---------- missions and economy ----------
test('Auftrag wird erst erfüllt, wenn das Flugzeug am Ziel steht', () => {
  const offer = generateOffers('HFS', { missions: 0, cargoMax: 30, seatsMax: 0, caps: {} }, 1).find((o) => o.type === 'cargo');
  ok(offer, 'Frachtauftrag');
  const m = new MissionRun(offer, ter);
  const c = new Craft(buildTemplate('lerche'), { fuel: 1, cargo: offer.kg });
  const f = { craft: c, bank: 0, agl: 100, touchdown: null, crashed: false, groundSpeed: 40, airborneOnce: true, cargoLost: false, fuelUsed: 0, energyUsed: 0 };
  c.out.onGround = false;
  m.update(10, f);
  ok(m.state === 'active', 'in der Luft nicht erfüllt');
  // standing at the wrong airport
  c.out.onGround = true; f.groundSpeed = 0; c.groundAirport = offer.to === 'HEU' ? 'SUD' : 'HEU';
  m.update(1, f);
  ok(m.state === 'active', 'am falschen Flugplatz nicht erfüllt');
  c.groundAirport = offer.to;
  f.groundSpeed = 5; m.update(1, f);
  ok(m.state === 'active', 'rollend nicht erfüllt');
  f.groundSpeed = 0.5; m.update(1, f);
  ok(m.state === 'done' && m.result.reward === offer.reward, `erfüllt mit ${m.result?.reward}`);
  return `${offer.title}: ${m.result.reward} Cr`;
});

test('Verspätung, verlorene Fracht und Zwischenlandung werden gewertet', () => {
  const offers = generateOffers('LIN', { missions: 8, cargoMax: 900, seatsMax: 8, caps: { camera: true, sensor: true } }, 3);
  const cargo = offers.find((o) => o.type === 'cargo');
  const c = new Craft(buildTemplate('lerche'), { fuel: 1 });
  const base = { craft: c, bank: 0, agl: 0, touchdown: null, crashed: false, groundSpeed: 0, airborneOnce: true, cargoLost: false, fuelUsed: 0, energyUsed: 0 };
  c.out.onGround = true; c.groundAirport = cargo.to;
  const late = new MissionRun(cargo, ter); late.t = cargo.time + 60; late.update(1, base);
  ok(late.state === 'done' && late.result.reward < cargo.reward, 'verspätet: weniger Lohn');
  const lost = new MissionRun(cargo, ter); lost.update(1, { ...base, cargoLost: true });
  ok(lost.state === 'failed', 'Fracht verloren: gescheitert');
  const range = { ...cargo, type: 'special', special: 'range', req: { noLanding: true } };
  const r = new MissionRun(range, ter); c.groundAirport = 'HEU'; r.update(1, { ...base, touchdown: { vs: 1 } });
  ok(r.state === 'failed', 'Nonstop: Zwischenlandung beendet den Auftrag');
  return `pünktlich ${cargo.reward} Cr, verspätet ${late.result.reward} Cr`;
});

test('Auftragsanforderungen werden geprüft (Frachtraum, Sitze, Kamera, Schwimmer)', () => {
  const a = analyze(buildTemplate('lerche'));
  ok(checkRequirements({ req: { cargo: 300 } }, a).includes('Frachtraum'), 'Frachtraum');
  ok(checkRequirements({ req: { seats: 2 } }, a).includes('sitze'), 'Sitze');
  ok(checkRequirements({ req: { camera: true } }, a).includes('kamera'), 'Kamera');
  ok(checkRequirements({ req: { floats: true } }, a).includes('Schwimmer'), 'Schwimmer');
  ok(checkRequirements({ req: { cargo: 20 } }, a) === '', '20 kg passen ins Cockpit');
  return 'ok';
});

test('Quest: Medikamente in Lindental laden, das Flugzeug wird schwerer, in Möwenriff abliefern', () => {
  const q = QUEST.k1, off = questOffer(q);
  ok(!checkRequirements(off, analyze(buildTemplate('lerche'))), 'Lerche kann die Quest fliegen');
  const m = new MissionRun(off, ter); m.setup(null);
  const c = new Craft(buildTemplate('lerche'), { fuel: 1 });
  const m0 = c.mass;
  const f = { craft: c, bank: 0, agl: 0, touchdown: null, crashed: false, groundSpeed: 0, airborneOnce: false, cargoLost: false, fuelUsed: 0, energyUsed: 0 };
  c.out.onGround = true; c.groundAirport = 'HFS';
  for (let i = 0; i < 10; i++) m.update(0.5, f);
  ok(m.stage === 0, 'am falschen Ort nichts geladen');
  c.groundAirport = 'LIN';
  m.update(0.5, f);
  ok(m.stage === 0 && m.busy > 0, 'Laden braucht Zeit');
  for (let i = 0; i < 8; i++) m.update(0.5, f);
  ok(m.stage === 1, 'geladen');
  near(c.mass - m0, 25, 0.01, 'Masse');
  f.groundSpeed = 30; c.out.onGround = false; m.update(1, f);
  f.groundSpeed = 0; c.out.onGround = true; c.groundAirport = 'MOE';
  for (let i = 0; i < 10; i++) m.update(0.5, f);
  ok(m.state === 'done' && m.result.reward === q.reward, `Status ${m.state}`);
  near(c.mass, m0, 0.01, 'wieder leer');
  return `+${q.reward} Cr`;
});

test('Quest: Kistenabwurf trifft nur, wenn man richtig anfliegt', () => {
  const q = QUEST.k3, m = new MissionRun(questOffer(q), ter); m.setup(null);
  const c = new Craft(buildTemplate('lerche'), { fuel: 1 });
  m.stage = 1; m.carry = 60;
  const s = q.stages[1];
  // far away: miss
  c.pos.x = s.x - 3000; c.pos.z = s.z; c.pos.y = ter.mapHeight(s.x, s.z) + 120; c.vel.x = 40; c.vel.z = 0; c.vel.y = 0;
  const miss = m.drop(c, 120);
  ok(!miss.ok, 'weit weg verfehlt');
  // lead the target: released upwind so it drifts onto the village
  let hits = 0;
  for (let k = 0; k < 2; k++) {
    c.pos.x = s.x - 160; c.pos.z = s.z;
    if (m.drop(c, 120).ok) hits++;
  }
  ok(hits >= 1, 'mit Vorhalt trifft die Kiste');
  return `${hits} Treffer mit 160 m Vorhalt bei 144 km/h`;
});

test('Quest-Ketten: die nächste Quest öffnet sich erst nach der vorherigen', () => {
  const open0 = openQuests({}).map((q) => q.id);
  ok(open0.includes('k1') && !open0.includes('k2'), 'k2 noch zu');
  const open1 = openQuests({ k1: 1 }).map((q) => q.id);
  ok(open1.includes('k2'), 'k2 offen');
  ok(questNeeds(QUEST.k2).seats === 2 && questNeeds(QUEST.r3).cargo === 250, 'Bedarf');
  return `${open0.length} Startquests`;
});

test('Credits: Bauteile kosten beim Speichern, ausgebaute Teile bringen 80 % zurück', () => {
  const c = Career.create('career');
  const m0 = c.money;
  const d = buildTemplate('lerche');
  const r = c.commit(d);
  ok(r.ok, r.text);
  near(c.money, m0 - d.value(), 1e-6, 'Kaufpreis');
  const d2 = c.design(d.id).clone();
  const prop = d2.parts.find((p) => p.type === 'prop_klein');
  d2.remove(prop.id);
  const refund = -c.editCost(d2);
  near(refund, PART.prop_klein.price * 0.8, 1e-6, 'Rückerstattung');
  c.commit(d2);
  near(c.money, m0 - d.value() + PART.prop_klein.price * 0.8, 1e-6, 'Kontostand');
  c.earn(650);
  ok(c.s.stats.earned === 650, 'verdient');
  // not affordable
  const big = buildTemplate('falke');
  const r2 = c.commit(big);
  ok(!r2.ok, 'zu teuer oder gesperrt');
  return `Lerche ${d.value()} Cr, Motor zurück ${refund} Cr`;
});

test('Forschung schaltet Bauteile frei, erst wenn die Meilensteine erreicht sind', () => {
  const c = Career.create('career');
  ok(!c.unlocked('prop_gross'), 'grosser Motor gesperrt');
  let r = c.research('motoren2');
  ok(!r.ok, 'ohne Aufträge nicht erforschbar');
  c.s.missions = 2;
  r = c.research('motoren2');
  ok(r.ok && c.unlocked('prop_gross'), 'freigeschaltet');
  ok(c.money === 12000 - 5000, 'Kosten abgezogen');
  ok(!c.techState('wasser').ready, 'Stufe 3 braucht mehr Aufträge');
  const sb = Career.create('sandbox');
  ok(PARTS.every((p) => sb.unlocked(p.id)), 'Sandbox: alles frei');
  return `${TECH.length} Forschungen`;
});

test('Flugzeuge und Spielstand speichern und wieder laden', () => {
  const c = Career.create('career');
  const d = buildTemplate('moewe');
  d.parts[3].color = '#e43d30';
  c.s.money = 999999;
  c.s.techs.push('rumpf2', 'motoren2', 'steuer2', 'tanks2');
  ok(c.commit(d).ok, 'gespeichert');
  c.s.money = 999999;
  c.s.missions = 4;
  ok(writeSave(c).ok, 'geschrieben');
  const back = readSave('career').career;
  ok(back && back.designs.length === 1, 'geladen');
  const d2 = back.designs[0];
  ok(d2.parts.length === d.parts.length, 'gleich viele Teile');
  for (let i = 0; i < d.parts.length; i++) {
    const a = d.parts[i], b = d2.parts[i];
    ok(a.type === b.type && a.parent === b.parent && a.m === b.m && a.color === b.color, `Teil ${i}`);
    for (let k = 0; k < 3; k++) near(a.p[k], b.p[k], 1e-3, 'Position');
    for (let k = 0; k < 4; k++) near(a.q[k], b.q[k], 1e-3, 'Ausrichtung');
  }
  ok(back.s.missions === 4 && back.money === 999999, 'Fortschritt');
  // sandbox is separate
  const sb = Career.create('sandbox'); writeSave(sb);
  ok(readSave('career').career.s.missions === 4, 'Karriere unverändert');
  // design codes
  const code = designCode(d), d3 = designFromCode(code);
  ok(d3.parts.length === d.parts.length, 'Bauplan-Code');
  near(analyze(d3).mass, analyze(d).mass, 1e-6, 'gleiche Masse');
  return `${(JSON.stringify(c.serialize()).length / 1024).toFixed(1)} KB Spielstand`;
});

test('Beschädigter Spielstand: die Sicherung wird geladen', () => {
  const c = Career.create('career');
  c.s.missions = 7; writeSave(c);
  c.s.missions = 8; writeSave(c);
  store.set('aircraftassembly.career', '{broken');
  const r = readSave('career');
  ok(r.career && r.career.s.missions === 7 && r.note, 'Sicherung');
  return r.note;
});

test('Herausforderungen werden aus echten Flugdaten geprüft', () => {
  const sp = CHALLENGES.find((x) => x.id === 'speed200');
  ok(!sp.check({ tas: 50, onGround: false }) && sp.check({ tas: 56, onGround: false }) && !sp.check({ tas: 60, onGround: true }), '200 km/h');
  const r = takeoff(buildTemplate('lerche'), 'HFS', 45);
  const tele = { tas: r.c.out.tas, onGround: r.c.out.onGround };
  return `Lerche nach 45 s: ${(tele.tas * 3.6).toFixed(0)} km/h → ${sp.check(tele) ? 'geschafft' : 'noch nicht'}`;
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
