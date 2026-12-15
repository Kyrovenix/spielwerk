// Tests für die Sicherheitskorrekturen der Seite (ohne Browser, ohne Firebase):
//   SW-01  die Lobby von Overdrive X zeigt fremde Daten nur als Text
//   SW-04  Präsenzen anderer Spieler werden geprüft, der Gastgeber kommt vom Raum
//   SW-05  kaputte oder übergrosse Bestenlisten-Einträge stören keine Liste
//   SW-07  die Cloud-Spielstände kennen nur Spielwerk-Einträge (gleich wie die Regeln)
//   Pause  Countdown, Stundenplan über Mitternacht, Sommerzeit
// Start:  node tests/site.test.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// Overdrive braucht Three.js; für diese Tests genügt ein Platzhalter (nichts wird gezeichnet)
const names = new Set();
for (const f of ['game/race.js', 'gfx/world.js', 'gfx/carmodel.js', 'gfx/fx.js', 'gfx/textures.js', 'gfx/props.js', 'game/camera.js', 'gfx/renderer.js', 'gfx/garage.js', 'main.js']) {
  try { for (const m of readFileSync(new URL(`../games/overdrive/${f}`, import.meta.url), 'utf8').matchAll(/THREE\.([A-Z][A-Za-z0-9]+)/g)) names.add(m[1]); } catch { /* not there */ }
}
const anyObj = 'const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any()), apply: () => any(), construct: () => any() });';
const stub = `${anyObj}\n${[...names].map((n) => `export const ${n} = any();`).join('\n')}`;
const addon = `${anyObj}\n${['EffectComposer', 'FXAAShader', 'OutputPass', 'Pass', 'FullScreenQuad', 'Reflector', 'RenderPass', 'SMAAPass', 'ShaderPass', 'Sky', 'UnrealBloomPass', 'mergeGeometries', 'RoomEnvironment', 'RoundedBoxGeometry'].map((n) => `export const ${n} = any();`).join('\n')}`;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: 'stub:three', shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: 'stub:addon:' + spec, shortCircuit: true };
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url === 'stub:three') return { format: 'module', source: stub, shortCircuit: true };
    if (url.startsWith('stub:addon:')) return { format: 'module', source: addon, shortCircuit: true };
    return next(url, ctx);
  },
});
globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document || { createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, visibilityState: 'visible' };
globalThis.addEventListener ||= () => {};

let pass = 0, fail = 0;
const out = [];
async function test(name, fn) {
  try { const info = await fn(); pass++; out.push(`  ok    ${name}${info ? ` (${info})` : ''}`); } catch (e) { fail++; out.push(`  FAIL  ${name}: ${e.stack || e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const MARK = '<img src=x onerror="window.__pwned=1">';
const tags = (html) => (html.match(/<([a-z][a-z0-9-]*)\b/gi) || []).map((t) => t.slice(1).toLowerCase());

// ---------- SW-01 / SW-04: Overdrive ----------
const { cleanPresence, cleanCfg, Online } = await import(new URL('../games/overdrive/net.js', import.meta.url).href);
const { SCREENS } = await import(new URL('../games/overdrive/ui/menus.js', import.meta.url).href);
const { CARS } = await import(new URL('../games/overdrive/data/cars.js', import.meta.url).href);

await test('SW-01: Lobby-Einstellungen mit Textmarker an Zahlenstellen werden ersetzt', () => {
  const c = cleanCfg({ trackId: MARK, mode: MARK, laps: MARK, bots: { toString: () => MARK }, seq: '1', seed: -5 });
  ok(c.laps === 2 && c.bots === 3 && c.mode === 'classic' && typeof c.trackId === 'string' && c.trackId !== MARK && c.seq === 0 && c.seed === 0, JSON.stringify(c));
  const good = cleanCfg({ trackId: 'azur-ring', mode: 'knockdown', laps: 4, bots: 5, seq: 3, seed: 77 });
  ok(good.laps === 4 && good.bots === 5 && good.mode === 'knockdown' && good.trackId === 'azur-ring', 'gültige Werte bleiben');
});

function lobbyHtml(host, peerPresences) {
  const net = new Online();
  net.status = 'ready';
  net.code = 'ABCDE';
  net.host = host;
  net.state = { v: 1, name: 'Ana', car: CARS[0].id, ready: host, role: host ? 'host' : 'guest', phase: 'lobby', cfg: { trackId: 'azur-ring', mode: 'classic', laps: 2, bots: 3, seq: 0 } };
  net.lobby = { peers: () => [{ peer: host ? '0' : '1', sameTab: true, host, presence: net.state }, ...peerPresences.map((p, i) => ({ peer: String(host ? i + 1 : 0), sameTab: false, host: !host && i === 0, presence: p }))] };
  const ui = {
    app: { net, playerName: () => 'Ana', save: { d: { level: 3, xp: 10, credits: 100, tokens: 5, current: CARS[0].id }, xpNeed: () => 100, ownedList: () => [CARS[0]] } },
    hint: () => '',
  };
  return SCREENS.online.html(ui);
}
await test('SW-01: Gastansicht: fremde Einstellungen und Namen erzeugen keine zusätzlichen Elemente', () => {
  const clean = lobbyHtml(false, [{ v: 1, name: 'Ben', car: CARS[1].id, role: 'host', phase: 'lobby', ready: true, cfg: { trackId: 'azur-ring', mode: 'classic', laps: 2, bots: 3 } }]);
  const evil = lobbyHtml(false, [{ v: 1, name: MARK, car: MARK, role: 'host', phase: 'lobby', ready: true, cfg: { trackId: MARK, mode: MARK, laps: MARK, bots: MARK, seq: MARK } }]);
  ok(!evil.includes('<img') && !evil.includes('onerror="'), 'kein aktives HTML');
  ok(tags(evil).length === tags(clean).length, `gleich viele Elemente: ${tags(evil).length} / ${tags(clean).length}`);
  ok(/Runden<\/dt><dd>2<\/dd>/.test(evil) && /Bots<\/dt><dd>3<\/dd>/.test(evil), 'Ersatzwerte für Runden und Bots');
  return `${tags(clean).length} Elemente`;
});
await test('SW-01: Gastgeberansicht mit fremden Spielernamen bleibt Text', () => {
  const html = lobbyHtml(true, [{ v: 1, name: '<b>Ben</b>', car: CARS[2].id, role: 'host', phase: 'lobby', ready: true }]);
  ok(!html.includes('<b>Ben') && html.includes('bBenb') === false, 'Name ohne Tags');
  ok((html.match(/Gastgeber/g) || []).length === 1, 'nur ein Gastgeber: der eigene Raum, nicht die Behauptung des Gasts');
});
await test('SW-04: Präsenz: Rolle aus dem Raum, Zustände begrenzt, unplausible Ziele verworfen', () => {
  const p = cleanPresence({ v: 1, name: 'x'.repeat(100), car: 'kz-raijin', role: 'host', phase: 'race', st: [1, 2, 3, 0.5, 40, 1, 0, 100, 1, 1, 5000], bots: [[1, 2, 3, 4, 5, 6, 0, 1, 1, 0]], cfg: { laps: 3 }, hits: [{ t: 'bot1', n: 1, x: 99, z: 0 }, { t: 'p1', n: 2, x: 0.5, z: -0.5 }] }, false);
  ok(p.role === 'guest' && !p.cfg && !p.bots, 'Gast spricht nicht für Einstellungen und Bots');
  ok(p.name.length === 18, 'Name gekürzt');
  ok(!p.st, 'Ziel nach 5 Sekunden ist unplausibel');
  ok(p.hits.length === 1 && p.hits[0].t === 'p1', 'Treffer mit unmöglicher Richtung verworfen');
  ok(cleanPresence({ v: 2 }) === null && cleanPresence('x') === null, 'fremde Formate verworfen');
  const h = cleanPresence({ v: 1, name: 'Ana', cfg: { laps: 99 }, bots: [[1, 2, 3, 4, 5, 6, 0, 1, 1, 0], ['x']] }, true);
  ok(h.role === 'host' && h.cfg.laps === 2 && h.bots.length === 1, 'Gastgeber: Einstellungen geprüft, kaputter Bot weg');
});
await test('SW-04: Treffer: höchstens wenige pro Sekunde und Spieler', () => {
  const net = new Online();
  const hits = Array.from({ length: 6 }, (_, i) => ({ t: 'me', n: i + 1, x: 1, z: 0 }));
  net.lobby = { peers: () => [{ peer: '1', sameTab: false, host: false, presence: { v: 1, name: 'B', hits } }, { peer: '0', sameTab: true, host: true, presence: { v: 1 } }] };
  const got = net.takeHits('me');
  ok(got.length === 4, `${got.length} von 6 angenommen`);
  ok(net.takeHits('me').length === 0, 'gleiche Treffer nicht doppelt');
});

// ---------- SW-05: Bestenlisten ----------
const net = await import(new URL('../shared/net.js', import.meta.url).href);
await test('SW-05: kaputte Einträge werden verworfen, gültige bleiben', () => {
  const d = net.cleanDoc({ name: MARK, be: { stars: '<b>viele</b>' }, ox: { stars: 99999, level: 3 }, wb: 'kaputt', rp: { stars: 12, levels: 4 }, oxd: { d20261215: { score: 500, stars: -3 }, bad: { score: 1 } }, times: { t01: { ms: 21000, cps: [5000, 'x', 11000] }, t02: { ms: -4 } }, shared: { c0123abcd: { code: 'PR1.' + 'a'.repeat(13000) }, c0123abce: { code: 'PR1.abc' } } });
  ok(!d.be && !d.ox && !d.wb, 'ungültige Felder weg');
  ok(d.rp.stars === 12 && d.rp.levels === 4, 'gültige bleiben');
  ok(d.oxd.d20261215.score === 500 && d.oxd.d20261215.stars === undefined && !d.oxd.bad, 'Sterne ausserhalb 0 bis 3 weg, falscher Tag weg');
  ok(d.times.t01.cps.join() === '5000,11000' && !d.times.t02, 'Zwischenzeiten geprüft');
  ok(!d.shared.c0123abcd && d.shared.c0123abce, 'übergrosse Strecke weg');
  ok(d.name === 'img src=x onerror="window.__pwned=1"' || !d.name.includes('<'), 'Name ohne spitze Klammern');
});
await test('SW-05: eine Liste mit kaputtem Eintrag lässt sich darstellen', () => {
  const lb = new net.Leaderboard();
  lb.players.set('a', net.cleanDoc({ name: 'Ana', oxd: { d20261215: { score: 900, stars: 2 } } }));
  lb.players.set('b', net.cleanDoc({ name: 'Ben', oxd: { d20261215: { score: 700, stars: -3 } } }));
  lb.players.set('c', net.cleanDoc({ name: 'Cem', oxd: { d20261215: 'kaputt' } }));
  const rows = lb.oxDailyRows('d20261215', { score: 800, stars: 9 }, 'Du');
  ok(rows.length === 3 && rows.every((r) => r.stars >= 0 && r.stars <= 3), JSON.stringify(rows));
  // so zeichnet das Portal die Sterne: darf nie werfen
  for (const r of rows) '★'.repeat(Math.min(3, r.stars));
});
await test('Gesperrte Namen: werden als «Spieler» gezeigt und können nicht gewählt werden', () => {
  net.setBlockedNames('rabauke\nböse');
  ok(net.shownName('Rabauke') === 'Spieler' && net.shownName('Anna') === 'Anna', 'Anzeige');
  ok(net.nameBlocked('  RABAUKE ') && !net.nameBlocked('Rabauken'), 'Gross/klein egal, nur ganzer Name');
  net.setBlockedNames('');
});

// ---------- SW-07: Spielstände ----------
const { isSaveKey, SAVE_KEY_PATTERN } = await import(new URL('../shared/savekeys.js', import.meta.url).href);
await test('SW-07: nur bekannte Spielwerk-Einträge werden synchronisiert', () => {
  for (const k of ['polyrush.v1', 'polyrush.ghost.t01', 'wabbelball.save', 'yopcs_save_v1', 'factorytycoon.tycoon.auto', 'aircraftassembly.career', 'spielwerk.profile']) ok(isSaveKey(k), k);
  for (const k of ['fremdes-projekt', 'spielwerk.sync', 'spielwerk.cfg', 'spielwerk.stash.abc', 'pinball.v1.bak', 'wabbelball.save.bad', 'firebase:authUser', '__proto__', 'polyrush.ghost.' + 'x'.repeat(60)]) ok(!isSaveKey(k), k);
});
await test('SW-07/09: die Positivliste ist dieselbe wie in den Firestore-Regeln', () => {
  const rules = readFileSync(new URL('../firebase/firestore.rules', import.meta.url), 'utf8');
  ok(rules.includes(`k.matches('${SAVE_KEY_PATTERN}')`), 'Muster in firestore.rules gefunden');
});

// ---------- Pause ----------
const P = await import(new URL('../portal/pause.js', import.meta.url).href);
await test('Pause: von Hand, mit Countdown, öffnet bei null von selbst', () => {
  const now = Date.UTC(2026, 11, 15, 10, 0);
  ok(P.pauseState({ on: true }, now).closed && P.pauseState({ on: true }, now).until === null, 'ohne Ende: zu, kein Countdown');
  const p = { on: true, until: now + 3600e3 };
  ok(P.pauseState(p, now).until === now + 3600e3, 'Countdown bis zum Ende');
  ok(!P.pauseState(p, now + 3600e3).closed, 'bei null offen');
  ok(!P.pauseState({ on: false }, now).closed && !P.pauseState(null, now).closed, 'aus: offen');
  const later = { on: true, from: now + 600e3, until: now + 1200e3 };
  ok(!P.pauseState(later, now).closed && P.pauseState(later, now).next === now + 600e3, 'geplante Pause beginnt später');
});
await test('Pause: Stundenplan in Schweizer Zeit, auch über Mitternacht und bei Sommerzeit', () => {
  const p = { plan: true, slots: '123450800-1200,672200-0600' };
  const mo9 = P.zurichTime(2026, 12, 14, 9, 0), mo13 = P.zurichTime(2026, 12, 14, 13, 0);
  ok(P.pauseState(p, mo9).closed && P.pauseState(p, mo9).until === P.zurichTime(2026, 12, 14, 12, 0), 'Montag 9 Uhr zu bis 12 Uhr');
  ok(!P.pauseState(p, mo13).closed && P.pauseState(p, mo13).next === P.zurichTime(2026, 12, 15, 8, 0), 'Montag 13 Uhr offen, nächste Pause Dienstag 8 Uhr');
  ok(P.pauseState(p, P.zurichTime(2026, 12, 21, 3, 0)).closed, 'Sonntagnacht 3 Uhr zu');
  ok(new Date(P.zurichTime(2026, 7, 1, 12, 0)).getUTCHours() === 10 && new Date(P.zurichTime(2026, 1, 1, 12, 0)).getUTCHours() === 11, 'Sommer- und Winterzeit');
  ok(P.formatSlots(P.parseSlots('123450800-1200,9x,672200-0600')) === '123450800-1200,672200-0600', 'kaputte Teile fallen weg');
  ok(P.pauseState({ plan: true, slots: '70000-0000' }, P.zurichTime(2026, 12, 20, 15, 0)).closed, 'ganzer Sonntag');
});
await test('Pause: Stundenplan mit 40 Zeiten, gleiche Grenze in Seite und Firestore-Regeln', () => {
  ok(P.MAX_SLOTS === 40, 'höchstens 40 Zeiten');
  const lines = Array.from({ length: P.MAX_SLOTS }, (_, i) => ({ days: new Set([1, 2, 3, 4, 5, 6, 7]), start: (i % 24) * 60, end: ((i + 1) % 24) * 60 + 30 }));
  const slots = P.formatSlots(lines);
  ok(slots.length <= P.SLOTS_CHARS, 'der längste Stundenplan passt in die Länge, die die Seite liest');
  ok(P.parseSlots(slots).length === P.MAX_SLOTS, 'alle 40 Zeiten kommen zurück');
  const rules = readFileSync(new URL('../firebase/firestore.rules', import.meta.url), 'utf8');
  ok(rules.includes('{0,' + (P.MAX_SLOTS - 1) + '})?$'), 'die Firestore-Regeln erlauben genauso viele');
});

console.log(out.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
