// Online-Tests für Overdrive X (games/overdrive/net.js) mit einem Ersatz für die Raum-Funktion von
// Spielwerk: wie oft gesendet wird, was im Rennen und in der Lobby mitgeht, Treffer.
// Start:  node tests/overdrive-net.test.mjs
let vnow = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => vnow }, configurable: true, writable: true });
const writes = [];
let others = [];
globalThis.window = {
  spielwerk: {
    async use() {
      return {
        async join() {
          return {
            async presence(st) { writes.push({ t: vnow, st: JSON.parse(JSON.stringify(st)) }); },
            peers() { return [{ peer: 'pme', sameTab: true, presence: writes.at(-1)?.st || null }, ...others.map((p, i) => ({ peer: 'po' + i, sameTab: false, presence: p }))]; },
            onPeers() { return () => {}; },
            async leave() {},
          };
        },
      };
    },
  },
};
const { Online } = await import(new URL('../games/overdrive/net.js', import.meta.url).href);

let pass = 0, fail = 0;
const results = [];
async function test(name, fn) {
  try { const info = await fn(); pass++; results.push(`  ok    ${name}${info ? ` (${info})` : ''}`); } catch (e) { fail++; results.push(`  FAIL  ${name}: ${e.stack || e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const realWait = (ms) => new Promise((r) => setTimeout(r, ms));
const guest = () => ({ v: 1, name: 'Ben', car: 'mt-vortex', paint: { c: '#00f' }, ready: true, role: 'guest', phase: 'lobby' });
const car = { x: 1, y: 2, z: 3, yaw: 0.5, speed: 40, nLevel: 1, wreck: false };
const entry = { progress: 10, lap: 0, finished: false, finishT: 0 };

async function hostInRace() {
  writes.length = 0; others = [guest()]; vnow += 1000;
  const net = new Online();
  await net.open('ABCDE', true, { name: 'Ana', car: 'kz-raijin', paint: { c: '#f00', f: 'metallic', d: 3 } });
  vnow += 100;
  await net.set({ cfg: { trackId: 'azur-ring', mode: 'classic', laps: 2, bots: 3, seq: 1, seed: 42 }, phase: 'race', st: null, hits: [] });
  return net;
}

await test('Rennen: höchstens etwa 20 Updates pro Sekunde, auch wenn jedes Bild sendet', async () => {
  for (const fps of [60, 144]) {
    const net = await hostInRace();
    const n0 = writes.length;
    for (let i = 0; i < fps; i++) { vnow += 1000 / fps; car.x += 0.5; net.sendCar(car, entry); net.flush(); }
    const n = writes.length - n0;
    ok(n >= 19 && n <= 23, `${n} Updates in einer Sekunde bei ${fps} Bildern pro Sekunde`);
    await net.leave();
  }
  return 'vorher ein Update pro Bild (60 bzw. 144 pro Sekunde)';
});

await test('Rennen: ohne Lack, Bereit und Einstellungen erst, wenn alle gestartet sind', async () => {
  const net = await hostInRace();
  vnow += 100; net.sendCar(car, entry);
  ok(writes.at(-1).st.paint && writes.at(-1).st.cfg, 'der Gast hat noch nicht gestartet und liest Autos und Lack beim Start');
  others = [{ ...guest(), phase: 'race' }];
  vnow += 100; net.sendCar(car, entry);
  const st = writes.at(-1).st;
  ok(!st.paint && !st.ready && !st.cfg, 'schlanke Präsenz im Rennen');
  ok(st.st && st.role === 'host' && st.name && st.car && st.phase === 'race', 'Rennstand, Rolle, Name und Auto bleiben');
  await net.leave();
  return `${JSON.stringify(st).length} statt ${JSON.stringify({ ...st, paint: { c: '#f00', f: 'metallic', d: 3 }, ready: true, cfg: { trackId: 'azur-ring', mode: 'classic', laps: 2, bots: 3, seq: 1, seed: 42 } }).length} Zeichen`;
});

await test('Treffer gehen sofort raus und fallen nach drei Sekunden weg', async () => {
  const net = await hostInRace();
  others = [{ ...guest(), phase: 'race' }];
  const n0 = writes.length;
  net.sendHit('po0', [0.5, -0.5]);
  ok(writes.length === n0 + 1 && writes.at(-1).st.hits?.length === 1, 'sofort gesendet');
  vnow += 3100; net.sendCar(car, entry);
  ok(!writes.at(-1).st.hits, 'nach 3 s nicht mehr in der Präsenz');
  await net.leave();
});

await test('Lobby: eine Änderung kurz nach der letzten geht von selbst kurz danach raus', async () => {
  writes.length = 0; others = [guest()]; vnow += 1000;
  const net = new Online();
  await net.open('ABCDE', false, { name: 'Ben', car: 'mt-vortex', paint: { c: '#00f' } });
  ok(writes.at(-1).st.ready === false, 'ein Gast beginnt nicht bereit');
  net.set({ ready: true });
  ok(writes.at(-1).st.ready === false, 'wartet noch (zu kurz nach dem letzten Update)');
  vnow += 60; await realWait(80);
  ok(writes.at(-1).st.ready === true, 'ging ohne weiteres Zutun raus');
  await net.leave();
});

console.log(results.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exitCode = fail ? 1 : 0;
