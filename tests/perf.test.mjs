// Automatische Grafikqualität (shared/perf.js): misst nur beim Spielen, wartet nach Start und
// Änderungen, ignoriert kurze Einbrüche, senkt um eine Stufe, erkennt feste Bildraten-Grenzen,
// pendelt nicht, rührt eine von Hand gewählte Qualität nie an.
// Start: node tests/perf.test.mjs
const { AutoQuality, AUTO } = await import(new URL('../shared/perf.js', import.meta.url).href);

let pass = 0, fail = 0;
const out = [];
const ok = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { const info = await fn(); pass++; out.push(`  ok    ${name}${info ? ` (${info})` : ''}`); } catch (e) { fail++; out.push(`  FAIL  ${name}: ${e.message}`); } }

// a game whose frame time depends on the quality level; fps(level, t) gives the frame rate
function run({ fps, seconds, level = 'high', auto = true, playing = () => true, levels = ['low', 'medium', 'high'], canRaise = true }) {
  let t = 0;
  const g = { level, changes: [] };
  const aq = new AutoQuality({ levels, level, enabled: () => auto, canRaise, now: () => t * 1000, apply: (q) => { g.level = q; g.changes.push([Math.round(t), q]); } });
  while (t < seconds) {
    const f = fps(g.level, t);
    const dt = 1 / f;
    t += dt;
    aq.frame(dt, { playing: playing(t) });
  }
  return { ...g, aq };
}

await test('Ladephase zählt nicht: in den ersten Sekunden wird nichts geändert', () => {
  const r = run({ fps: () => 20, seconds: AUTO.SETTLE_MS / 1000 + 1 });
  ok(r.changes.length === 0, `geändert: ${JSON.stringify(r.changes)}`);
});

await test('Dauerhaft zu langsam: eine Stufe tiefer, dann Wartezeit, dann noch eine', () => {
  const r = run({ fps: (lv) => (lv === 'high' ? 40 : lv === 'medium' ? 48 : 62), seconds: 60 });
  ok(r.changes.length === 2 && r.changes[0][1] === 'medium' && r.changes[1][1] === 'low', JSON.stringify(r.changes));
  ok(r.changes[1][0] - r.changes[0][0] >= AUTO.COOLDOWN_MS / 1000, 'Wartezeit nach der ersten Änderung');
  return `Wechsel bei ${r.changes.map((c) => `${c[0]} s → ${c[1]}`).join(', ')}`;
});

await test('Kurze Einbrüche (eine halbe Sekunde alle 5 s) senken nichts', () => {
  const r = run({ fps: (lv, t) => (t % 5 < 0.5 ? 20 : 60), seconds: 90 });
  ok(r.changes.length === 0, JSON.stringify(r.changes));
});

await test('Feste Grenze (30 Hz): eine Probe, die nichts bringt, wird zurückgenommen, danach Ruhe', () => {
  const r = run({ fps: () => 30, seconds: 120 });
  ok(r.changes.length === 2 && r.changes[0][1] === 'medium' && r.changes[1][1] === 'high', JSON.stringify(r.changes));
  ok(r.aq.lowerLocked, 'senken gesperrt');
  return r.changes.map((c) => `${c[0]} s → ${c[1]}`).join(', ');
});

await test('Kein Pendeln: wird eine höhere Stufe zu langsam, geht es zurück und bleibt dort', () => {
  // low and medium are fast enough, high is too slow
  const r = run({ fps: (lv) => (lv === 'high' ? 45 : 60), level: 'medium', seconds: 240 });
  const ups = r.changes.filter((c) => c[1] === 'high').length;
  ok(ups === 1 && r.level === 'medium' && r.aq.raiseLocked, JSON.stringify(r.changes));
});

await test('Pause, Menü oder verborgener Tab: keine Messung, danach erneut Wartezeit', () => {
  const r = run({ fps: () => 25, seconds: 40, playing: (t) => t > 35 });
  ok(r.changes.length === 0, JSON.stringify(r.changes));
});

await test('Von Hand gewählte Qualität wird nie verändert', () => {
  const r = run({ fps: () => 15, seconds: 90, auto: false });
  ok(r.changes.length === 0 && r.level === 'high', JSON.stringify(r.changes));
});

await test('Erhöhen nur mit Reserve über mehrere Messungen', () => {
  const r = run({ fps: () => 60, level: 'low', seconds: 200 });
  ok(r.changes.length >= 1 && r.changes[0][1] === 'medium', JSON.stringify(r.changes));
  ok(r.changes[0][0] >= (AUTO.SETTLE_MS + AUTO.WINDOW_MS * AUTO.RAISE_WINDOWS) / 1000 - 1, 'erst nach mehreren ruhigen Messungen');
  const r2 = run({ fps: () => 60, level: 'low', seconds: 200, canRaise: false });
  ok(r2.changes.length === 0, 'ohne Erlaubnis nie');
});

console.log(out.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exitCode = fail ? 1 : 0;
