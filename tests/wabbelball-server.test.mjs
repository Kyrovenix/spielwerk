// Abwehr-Tests für den optionalen Wabbelball-Server (server/wabbelball, SW-14 und SW-15):
// sichere Standardwerte, Origin-Prüfung, kaputte Nachrichten und Rahmen, Grenzen pro Verbindung,
// langsame Empfänger. Alles nur auf 127.0.0.1, mit künstlichen Spielern.
// Start:  node tests/wabbelball-server.test.mjs
import net from 'node:net';
import { randomBytes } from 'node:crypto';
const S = new URL('../server/wabbelball/', import.meta.url).href;
const { createServer, serverConfig } = await import(S + 'server.mjs');
const { Socket } = await import(S + 'ws.mjs');
const { PROTOCOL } = await import(new URL('../games/wabbelball/net/protocol.js', import.meta.url).href);

let pass = 0, fail = 0;
const out = [];
async function test(name, fn) {
  try { const info = await fn(); pass++; out.push(`  ok    ${name}${info ? ` (${info})` : ''}`); } catch (e) { fail++; out.push(`  FAIL  ${name}: ${e.stack || e.message}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// a raw connection: handshake by hand, then frames as bytes
function raw(port, { origin } = {}) {
  return new Promise((resolve, reject) => {
    const s = net.connect(port, '127.0.0.1');
    let head = '', done = false;
    const st = { sock: s, closed: false, data: Buffer.alloc(0), status: 0 };
    s.on('data', (d) => {
      if (!done) {
        head += d.toString('latin1');
        if (!head.includes('\r\n\r\n')) return;
        done = true;
        st.status = +head.split(' ')[1];
        resolve(st);
        return;
      }
      st.data = Buffer.concat([st.data, d]);
    });
    s.on('close', () => { st.closed = true; if (!done) resolve(st); });
    s.on('error', () => {});
    s.on('connect', () => {
      const key = randomBytes(16).toString('base64');
      s.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${origin ? `Origin: ${origin}\r\n` : ''}\r\n`);
    });
    setTimeout(() => reject(new Error('Zeitüberschreitung')), 3000);
  });
}
// one masked client frame
function frame(op, payload, { fin = true, rsv = 0 } = {}) {
  const p = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const mask = randomBytes(4);
  const head = p.length < 126 ? Buffer.from([(fin ? 0x80 : 0) | rsv | op, 0x80 | p.length]) : Buffer.from([(fin ? 0x80 : 0) | rsv | op, 0x80 | 126, p.length >> 8, p.length & 255]);
  const body = Buffer.from(p);
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, body]);
}
const text = (o) => frame(0x1, JSON.stringify(o));

await test('SW-15: Standard ist nur dieser Computer, öffentlich braucht Origins und TLS-Proxy', () => {
  const d = serverConfig({}, {});
  ok(d.cfg.host === '127.0.0.1' && !d.problems.length, 'Standard: Loopback, ohne Probleme');
  ok(serverConfig({ host: '0.0.0.0' }, {}).problems.some((p) => p.includes('ALLOWED_ORIGINS')), 'öffentlich ohne Origins');
  ok(serverConfig({ host: '0.0.0.0', origins: '*', trustProxy: '1' }, {}).problems.some((p) => p.includes('ALLOWED_ORIGINS')), 'öffentlich mit *');
  ok(serverConfig({ host: '0.0.0.0', origins: 'https://spiele.example.org' }, {}).problems.some((p) => p.includes('TRUST_PROXY')), 'öffentlich ohne TLS-Proxy');
  ok(serverConfig({ nodeVersion: '18.20.0' }, {}).problems.some((p) => p.includes('Node.js 18')), 'Node 18 abgelehnt');
  ok(!serverConfig({ host: '0.0.0.0', origins: 'https://spiele.example.org', trustProxy: '1' }, {}).problems.length, 'gültige öffentliche Einstellung');
  let threw = false;
  try { createServer({ host: '0.0.0.0', log: 'silent' }); } catch { threw = true; }
  ok(threw, 'unsichere Einstellung startet nicht');
});

await test('SW-15: erlaubte und fremde Browser-Origin, Statusseite ohne Zahlen', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', origins: 'http://127.0.0.1:5173', log: 'silent' });
  const port = await srv.listen();
  try {
    ok((await raw(port, { origin: 'http://127.0.0.1:5173' })).status === 101, 'erlaubte Seite verbindet');
    ok((await raw(port, { origin: 'https://fremd.example' })).status === 403, 'fremde Seite abgewiesen');
    ok((await raw(port)).status === 101, 'Programm ohne Origin verbindet');
    const h = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    ok(h.ok === true && Object.keys(h).length === 1, 'nur ok');
  } finally { await srv.close(); }
});

await test('SW-14: kaputte Nachrichten beenden höchstens die eigene Verbindung, nie den Server', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', log: 'silent' });
  const port = await srv.listen();
  try {
    const good = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const inbox = [];
    good.onmessage = (e) => inbox.push(JSON.parse(e.data));
    await new Promise((r) => { good.onopen = r; });
    good.send(JSON.stringify({ t: 'hello', v: PROTOCOL, player: { name: 'Ana' } }));
    // unpassende Typen und Felder
    const bad = await raw(port);
    for (const m of [{ t: 'hello', v: '2' }, { t: 'join', code: { x: 1 } }, { t: 'in', list: 'abc' }, { t: 'ping', n: 'x', c: 1 }, { t: 'mode', mode: 7 }, { t: 'unbekannt' }, [1, 2], 'text', { t: 'hello', v: PROTOCOL, player: [1] }, { t: 'hello', v: PROTOCOL, resume: 'x'.repeat(500) }]) bad.sock.write(text(m));
    bad.sock.write(text({ t: 'hello', v: PROTOCOL, player: { name: '<b>Ben</b>' } }));
    bad.sock.write(text({ t: 'join', code: 'ZZZZZZ' }));
    // ungültiges UTF-8: diese Verbindung wird geschlossen (1007)
    const bad2 = await raw(port);
    bad2.sock.write(frame(0x1, Buffer.from([0xff, 0xfe, 0xfd])));
    // RSV-Bits ohne Erweiterung, zu grosser Steuerrahmen, unbekannter Opcode
    const bad3 = await raw(port); bad3.sock.write(frame(0x1, '{}', { rsv: 0x40 }));
    const bad4 = await raw(port); bad4.sock.write(frame(0x9, Buffer.alloc(200)));
    const bad5 = await raw(port); bad5.sock.write(frame(0x3, 'x'));
    // zu viele Fragmente
    const bad6 = await raw(port); for (let i = 0; i < 40; i++) bad6.sock.write(frame(i ? 0x0 : 0x1, 'x', { fin: false }));
    await wait(300);
    ok(bad2.closed && bad3.closed && bad4.closed && bad5.closed && bad6.closed, 'Protokollfehler schliessen die Verbindung');
    good.send(JSON.stringify({ t: 'ping', n: 1, c: 5 }));
    await wait(150);
    ok(inbox.some((m) => m.t === 'pong'), 'andere Verbindung arbeitet weiter');
    const h = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    ok(h.ok, 'Server läuft');
    good.close(); bad.sock.destroy();
  } finally { await srv.close(); }
});

await test('SW-14: ohne hello wird die Verbindung nach kurzer Zeit getrennt; Grenze pro Adresse', async () => {
  const srv = createServer({ port: 0, host: '127.0.0.1', log: 'silent', helloMs: 200, maxPerIp: 3 });
  const port = await srv.listen();
  try {
    const silent = await raw(port);
    await wait(400);
    ok(silent.closed, 'stille Verbindung getrennt');
    const many = [];
    for (let i = 0; i < 4; i++) many.push(await raw(port));
    ok(many.slice(0, 3).every((c) => c.status === 101) && many[3].status === 429, `vierte Verbindung abgewiesen (${many.map((c) => c.status).join(', ')})`);
    for (const c of many) c.sock.destroy();
    await wait(100);
    ok((await raw(port)).status === 101, 'nach dem Schliessen wieder Platz');
  } finally { await srv.close(); }
});

await test('SW-14: langsamer Empfänger: ausstehende Ausgaben bleiben begrenzt', () => {
  const ev = [];
  const fake = { writableLength: 0, on() {}, write(b) { this.writableLength += b.length; }, end() { ev.push('end'); }, destroy() { ev.push('destroy'); }, setNoDelay() {} };
  const ws = new Socket(fake, { maxMessage: 1024, maxBuffered: 4096 });
  ws.on('close', (code) => ev.push('close:' + code));
  for (let i = 0; i < 100 && ws.open; i++) ws.send('x'.repeat(500));
  ok(!ws.open && ev.includes('close:1008') && ev.includes('destroy'), `getrennt statt gestaut (${ev.join(', ')})`);
  ok(fake.writableLength < 4096 + 600, `Puffer begrenzt: ${fake.writableLength} Bytes`);
});

console.log(out.join('\n'));
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
