// Overdrive X online: wie ruhig fahren fremde Autos auf dem eigenen Bildschirm?
// Ein Auto fährt eine Kurve (Kreis, 216 km/h) und schickt etwa 20 Zustände pro Sekunde, wie net.js.
// Das Netz bündelt und verzögert sie (Schwankung, Ausreisser). Verglichen wird, was der Empfänger mit
// 60 Bildern pro Sekunde zeigt: früher (Ziel verfolgen und geradeaus weiterfahren, race.js bis 2026-12)
// und jetzt (Interpolationspuffer, game/netinterp.js).
//   Bahnabweichung: Abstand der gezeigten Position zur echten Fahrlinie (Meter)
//   Ruckeln: Bilder, in denen die gezeigte Geschwindigkeit mehr als 25 % von der echten abweicht
// Start: node tests/overdrive-netinterp.test.mjs
const { RemoteTrack } = await import(new URL('../games/overdrive/game/netinterp.js', import.meta.url).href);

let pass = 0, fail = 0;
const out = [];
const ok = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { const info = await fn(); pass++; out.push(`  ok    ${name}${info ? ` (${info})` : ''}`); } catch (e) { fail++; out.push(`  FAIL  ${name}: ${e.message}`); } }
const mul = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

// the true car: a circle of radius R at speed V (m/s); yaw as in Overdrive (x += sin(yaw) v, z += cos(yaw) v)
const R = 120, V = 60;
const truth = (t) => { const a = (V / R) * t; return { x: R * Math.sin(a), z: R * (1 - Math.cos(a)), yaw: Math.PI / 2 - a, v: V }; };

function run({ jitter, spikeP, seconds = 30, seed = 1 }) {
  const rnd = mul(seed);
  // sender: about every 45 ms (frames of 16.7 ms), states with its own time stamp
  const msgs = [];
  for (let t = 0; t < seconds * 1000; t += 45 + Math.floor(rnd() * 3) * 16.7 - 16.7) {
    const s = truth(t / 1000);
    let delay = 40 + -Math.log(1 - rnd()) * jitter + (rnd() < spikeP ? rnd() * 160 : 0);
    msgs.push({ ts: Math.round(t), at: t + delay, s });
  }
  msgs.sort((a, b) => a.at - b.at);
  // receiver at 60 frames per second
  const oldCar = { x: 0, z: 0, yaw: 0 }, oldTarget = { s: null, age: 0 };
  const track = new RemoteTrack();
  const res = { old: { path: [], stutter: 0, frames: 0 }, now: { path: [], stutter: 0, frames: 0 } };
  let k = 0, prevOld = null, prevNew = null;
  const pathErr = (p, tAround) => {
    // distance to the true line: nearest point within ±1 s of the shown time
    let best = Infinity;
    for (let dt = -1; dt <= 1; dt += 0.002) { const q = truth(Math.max(0, tAround + dt)); best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z)); }
    return best;
  };
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    while (k < msgs.length && msgs[k].at <= now) {
      const m = msgs[k++];
      oldTarget.s = { ...m.s }; oldTarget.age = 0;
      track.push({ ...m.s, n: 0, wreck: false }, m.ts, m.at);
    }
    const dt = 1 / 60;
    if (oldTarget.s) {
      // before: follow the newest state, which drives on along its heading for at most 0.25 s
      const s = oldTarget.s, kk = 1 - Math.exp(-12 * dt);
      oldCar.x += (s.x - oldCar.x) * kk; oldCar.z += (s.z - oldCar.z) * kk; oldCar.yaw += wrap(s.yaw - oldCar.yaw) * kk;
      if ((oldTarget.age += dt) < 0.25) { s.x += Math.sin(s.yaw) * s.v * dt; s.z += Math.cos(s.yaw) * s.v * dt; }
    }
    const nw = track.sample(now);
    if (now < 2000 || !nw) continue;
    for (const [key, p, prev] of [['old', oldCar, prevOld], ['now', nw, prevNew]]) {
      const r = res[key];
      r.frames++;
      r.path.push(pathErr(p, now / 1000 - 0.15));
      if (prev) { const sp = Math.hypot(p.x - prev.x, p.z - prev.z) / dt; if (Math.abs(sp - V) > V * 0.25) r.stutter++; }
    }
    prevOld = { x: oldCar.x, z: oldCar.z }; prevNew = { x: nw.x, z: nw.z };
  }
  const st = (a) => { const s = [...a].sort((x, y) => x - y); return { mean: a.reduce((x, y) => x + y, 0) / a.length, p95: s[Math.floor(0.95 * s.length)] }; };
  return { old: { ...st(res.old.path), stutter: (res.old.stutter / res.old.frames) * 100 }, now: { ...st(res.now.path), stutter: (res.now.stutter / res.now.frames) * 100 }, delay: track.delay };
}

const f2 = (x) => x.toFixed(2), f1 = (x) => x.toFixed(1);
for (const [name, cfg] of [['ruhiges Netz', { jitter: 8, spikeP: 0.01 }], ['schwankendes Netz', { jitter: 30, spikeP: 0.06 }]]) {
  await test(`Fremdes Auto in der Kurve, ${name}: liegt auf der Fahrlinie und ruckelt nicht`, () => {
    const r = run(cfg);
    ok(r.now.p95 < 0.6, `Bahnabweichung 95 %: ${f2(r.now.p95)} m`);
    ok(r.now.stutter < 2, `Ruckeln in ${f1(r.now.stutter)} % der Bilder`);
    ok(r.now.stutter < r.old.stutter && r.now.p95 < r.old.p95, 'besser als vorher');
    return `vorher: Abweichung Ø ${f2(r.old.mean)} m, 95 % ${f2(r.old.p95)} m, Ruckeln ${f1(r.old.stutter)} % der Bilder · jetzt: Ø ${f2(r.now.mean)} m, 95 % ${f2(r.now.p95)} m, Ruckeln ${f1(r.now.stutter)} %, Puffer ${Math.round(r.delay)} ms`;
  });
}

await test('Reset oder Unfall: das Auto springt an die neue Stelle statt durch die Landschaft zu schwingen', () => {
  const t = new RemoteTrack();
  t.push({ x: 0, y: 0, z: 0, yaw: 0, v: 50, n: 0 }, 0, 40);
  t.push({ x: 0, y: 0, z: 2.5, yaw: 0, v: 50, n: 0 }, 50, 90);
  t.push({ x: 300, y: 0, z: 300, yaw: 1, v: 0, n: 0 }, 100, 140); // reset to the track elsewhere
  const mid = t.sample(140 + 25 - 0 + t.delay - 40);
  ok(mid && Number.isFinite(mid.x), 'Position berechenbar');
  // linear between the far points (no wild curve): stays inside the box spanned by both
  ok(mid.x >= -1 && mid.x <= 301 && mid.z >= -1 && mid.z <= 301, `im Rahmen: ${f1(mid.x)}, ${f1(mid.z)}`);
});

await test('Ohne Zeitstempel (ältere Seite) wird die Ankunftszeit benutzt', () => {
  const t = new RemoteTrack();
  for (let i = 0; i < 20; i++) t.push({ x: i * 2.5, y: 0, z: 0, yaw: Math.PI / 2, v: 50, n: 0 }, undefined, i * 50);
  const s = t.sample(1000);
  ok(s && s.x > 40 && s.x < 50, `x = ${s && f1(s.x)}`);
});

console.log(out.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exitCode = fail ? 1 : 0;
