// Wabbelball server: authoritative online matches over WebSocket, without dependencies.
//   node server/wabbelball/server.mjs        (Node 22 LTS or newer)
// Environment (see README.md):
//   HOST=127.0.0.1   by default only this computer can connect; a public address needs the next two
//   ALLOWED_ORIGINS=https://spiele.example.org   the pages that may connect (no "*" in public use)
//   REQUIRE_TLS=1    (default when HOST is public) only connections that came in over https/wss
//                    through the reverse proxy (X-Forwarded-Proto) are accepted
//   TRUST_PROXY=1    take the client address and the TLS state from the proxy's headers
//   PORT=8787  MAX_ROOMS=500  MAX_CLIENTS=300  MAX_PER_IP=8  LOG_LEVEL=info|warn|silent  HEALTH_DETAILS=0
// The server runs the match (net/authority.js, the same code as the game), takes only the keys of
// the players, sends snapshots 25 times per second, pairs players who search, keeps a seat free
// for 20 seconds after a lost connection and checks every message. A broken message or an error
// while handling it ends only that one connection.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { upgrade } from './ws.mjs';
import { Authority } from '../../games/wabbelball/net/authority.js';
import { PROTOCOL, newCode, validCode, cleanInputs, cleanPlayer } from '../../games/wabbelball/net/protocol.js';
import { rulesFor } from '../../games/wabbelball/core/rules.js';
import { TICK_RATE } from '../../games/wabbelball/core/constants.js';

const MODES = ['quick', 'standard', 'rally', 'bo3'];
const STEP_MS = 1000 / TICK_RATE;
const SNAP_EVERY = 3; // steps between snapshots (25 per second)
const SEAT_MS = 20000; // a seat stays free this long after a lost connection
const ROOM_IDLE_MS = 10 * 60 * 1000;
const HELLO_MS = 10000; // a new connection has to say hello within this time
const MSG_MAX = 8192;
const TYPES = new Set(['hello', 'create', 'join', 'seek', 'leave', 'ready', 'mode', 'start', 'back', 'in', 'ping']);
export const NODE_MIN = 22; // supported Node.js LTS lines: 22 and newer

const LOOPBACK = (h) => h === '127.0.0.1' || h === '::1' || h === 'localhost';
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

// The settings, checked: a public address needs a list of allowed pages and (by default) TLS.
export function serverConfig(opts = {}, env = process.env) {
  const host = opts.host ?? env.HOST ?? '127.0.0.1';
  const pub = !LOOPBACK(host);
  const cfg = {
    port: +(opts.port ?? env.PORT ?? 8787),
    host,
    origins: String(opts.origins ?? env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    requireTls: String(opts.requireTls ?? env.REQUIRE_TLS ?? (pub ? '1' : '0')) === '1',
    trustProxy: String(opts.trustProxy ?? env.TRUST_PROXY ?? '0') === '1',
    maxRooms: +(opts.maxRooms ?? env.MAX_ROOMS ?? 500),
    maxClients: +(opts.maxClients ?? env.MAX_CLIENTS ?? 300),
    maxPerIp: +(opts.maxPerIp ?? env.MAX_PER_IP ?? 8),
    healthDetails: String(opts.healthDetails ?? env.HEALTH_DETAILS ?? '0') === '1',
    helloMs: +(opts.helloMs ?? HELLO_MS),
    log: opts.log ?? env.LOG_LEVEL ?? 'info',
    public: pub,
  };
  const problems = [];
  const major = +String(opts.nodeVersion ?? process.versions.node).split('.')[0];
  if (major < NODE_MIN) problems.push(`Node.js ${major} bekommt keine Sicherheitsupdates mehr. Nötig: Node.js ${NODE_MIN} LTS oder neuer.`);
  if (pub && (!cfg.origins.length || cfg.origins.includes('*'))) problems.push('Auf einer öffentlichen Adresse muss ALLOWED_ORIGINS die erlaubten Seiten nennen (ohne "*").');
  if (pub && cfg.requireTls && !cfg.trustProxy) problems.push('REQUIRE_TLS braucht einen TLS-Proxy davor: TRUST_PROXY=1 setzen (siehe README.md).');
  for (const o of cfg.origins) if (o !== '*' && !/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o)) problems.push(`Ungültiger Eintrag in ALLOWED_ORIGINS: ${o}`);
  if (pub && cfg.origins.some((o) => o.startsWith('http://'))) problems.push('Öffentlich nur https-Seiten in ALLOWED_ORIGINS.');
  return { cfg, problems };
}

export function createServer(opts = {}) {
  const { cfg, problems } = serverConfig(opts);
  if (problems.length) throw Object.assign(new Error('Unsichere Einstellungen:\n- ' + problems.join('\n- ')), { problems });
  const log = (lvl, ...a) => { if (cfg.log === 'silent' || (cfg.log === 'warn' && lvl === 'info')) return; console[lvl === 'warn' ? 'warn' : 'log'](new Date().toISOString(), ...a); };
  const clients = new Set();
  const perIp = new Map(); // address -> open connections
  const rooms = new Map(); // code -> room
  const seats = new Map(); // resume token -> { room, side, until }
  let queue = []; // searching clients

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      // public: only that it runs; details only when switched on
      res.end(JSON.stringify(cfg.healthDetails ? { ok: true, protocol: PROTOCOL, rooms: rooms.size, players: clients.size } : { ok: true }));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
    res.end('Wabbelball-Server: WebSocket unter /ws');
  });
  // slow or incomplete requests do not hold the server
  httpServer.headersTimeout = 10000;
  httpServer.requestTimeout = 10000;
  httpServer.maxHeadersCount = 50;

  const originOk = (o) => (cfg.origins.length ? cfg.origins.includes(o) || (cfg.origins.includes('*') && !cfg.public) : LOCAL_ORIGIN.test(o));
  const addrOf = (req, sock) => (cfg.trustProxy && typeof req.headers['x-forwarded-for'] === 'string' ? req.headers['x-forwarded-for'].split(',')[0].trim() : sock.remoteAddress || '?');
  const refuse = (sock, code, text) => { try { sock.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`); } catch { /* gone */ } };

  httpServer.on('upgrade', (req, sock) => {
    sock.on('error', () => {});
    // the browser says which page wants to connect; other programs send no Origin
    const origin = req.headers.origin;
    if (origin !== undefined && !originOk(origin)) { refuse(sock, 403, 'Forbidden'); return; }
    if (cfg.requireTls && !(cfg.trustProxy && req.headers['x-forwarded-proto'] === 'https')) { refuse(sock, 403, 'Forbidden'); return; }
    if (!String(req.url || '').startsWith('/ws')) { refuse(sock, 404, 'Not Found'); return; }
    if (clients.size >= cfg.maxClients) { refuse(sock, 503, 'Service Unavailable'); return; }
    const ip = addrOf(req, sock);
    if ((perIp.get(ip) || 0) >= cfg.maxPerIp) { refuse(sock, 429, 'Too Many Requests'); return; }
    const ws = upgrade(req, sock, { maxMessage: MSG_MAX, maxFrames: 32, maxBuffered: 256 * 1024 });
    if (!ws) return;
    perIp.set(ip, (perIp.get(ip) || 0) + 1);
    const c = { ws, ip, id: randomBytes(6).toString('hex'), player: null, room: null, side: -1, token: '', bucket: 120, strikes: 0, last: Date.now() };
    clients.add(c);
    c.helloTimer = setTimeout(() => { if (!c.player) c.ws.fail(1008); }, cfg.helloMs);
    ws.on('message', (text) => {
      try { onMessage(c, text); } catch (e) {
        // whatever went wrong, it ends only this connection
        log('warn', 'Nachricht nicht verarbeitet', c.id, e?.message || e);
        c.ws.fail(1011);
      }
    });
    ws.on('close', () => { try { onClose(c); } catch (e) { log('warn', 'Fehler beim Schliessen', e?.message || e); } });
  });

  // ---------- messages ----------
  // checked before anything is converted or changed: known type, fields of the right kind
  function valid(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || !TYPES.has(m.t)) return false;
    switch (m.t) {
      case 'hello': return Number.isInteger(m.v) && (m.player === undefined || (m.player && typeof m.player === 'object' && !Array.isArray(m.player))) && (m.resume === undefined || (typeof m.resume === 'string' && m.resume.length <= 64));
      case 'create': case 'seek': case 'mode': return m.mode === undefined || typeof m.mode === 'string';
      case 'join': return typeof m.code === 'string' && m.code.length <= 16;
      case 'ready': return m.on === undefined || typeof m.on === 'boolean';
      case 'in': return Array.isArray(m.list) && m.list.length <= 64;
      case 'ping': return Number.isInteger(m.n) && Number.isFinite(m.c);
      default: return true;
    }
  }
  function onMessage(c, text) {
    c.last = Date.now();
    // rate limit: 120 messages, refilled with 60 per second
    if (--c.bucket < 0) { if (++c.strikes > 50) c.ws.fail(1008); return; }
    let m;
    try { m = JSON.parse(text); } catch { if (++c.strikes > 50) c.ws.fail(1008); return; }
    if (!valid(m)) { if (++c.strikes > 50) c.ws.fail(1008); return; }
    if (m.t !== 'hello' && !c.player) return;
    switch (m.t) {
      case 'hello': hello(c, m); break;
      case 'create': create(c, MODES.includes(m.mode) ? m.mode : 'standard', false); break;
      case 'join': join(c, m.code); break;
      case 'seek': seek(c, MODES.includes(m.mode) ? m.mode : 'standard'); break;
      case 'leave': leave(c); break;
      case 'ready': if (c.room && c.room.state === 'lobby') { c.ready = !!m.on; roomInfo(c.room); } break;
      case 'mode': if (c.room && c.side === 0 && c.room.state === 'lobby' && MODES.includes(m.mode)) { c.room.mode = m.mode; roomInfo(c.room); } break;
      case 'start': if (c.room && c.side === 0) start(c.room); break;
      case 'back': if (c.room && c.room.state === 'end') { c.room.state = 'lobby'; c.ready = c.side === 0 || c.room.auto; roomInfo(c.room); } else if (c.room && c.room.state === 'lobby') { c.ready = c.side === 0; roomInfo(c.room); } break;
      case 'in': if (c.room?.auth && c.side >= 0) c.room.auth.input(c.side, cleanInputs(m.list)); break;
      case 'ping': if (Number.isFinite(m.c)) c.ws.json({ t: 'pong', n: m.n | 0, c: m.c }); break;
      default: break;
    }
  }

  function hello(c, m) {
    if (m.v !== PROTOCOL) { c.ws.json({ t: 'error', code: 'version' }); c.ws.close(1000); return; }
    c.player = cleanPlayer(m.player);
    // back after a lost connection?
    const seat = typeof m.resume === 'string' ? seats.get(m.resume) : null;
    if (seat && seat.until > Date.now() && rooms.get(seat.room.code) === seat.room) {
      seats.delete(m.resume);
      const r = seat.room;
      c.token = m.resume; c.room = r; c.side = seat.side; c.ready = true;
      r.seat[seat.side] = c;
      c.ws.json({ t: 'welcome', id: c.id, token: c.token });
      roomInfo(r);
      if (r.state === 'play') { c.ws.json({ t: 'start', game: r.game, side: c.side }); other(r, c)?.ws.json({ t: 'peer', state: 'back' }); }
      log('info', 'resume', r.code, c.side);
      return;
    }
    c.token = randomBytes(16).toString('hex');
    c.ws.json({ t: 'welcome', id: c.id, token: c.token });
  }

  function newRoom(mode, auto) {
    if (rooms.size >= cfg.maxRooms) return null;
    let code;
    do code = newCode(); while (rooms.has(code));
    const r = { code, mode, auto, seat: [null, null], state: 'lobby', auth: null, game: null, acc: 0, at: Date.now(), active: Date.now() };
    rooms.set(code, r);
    return r;
  }

  function create(c, mode, auto) {
    leave(c, true);
    const r = newRoom(mode, auto);
    if (!r) { c.ws.json({ t: 'error', code: 'busy' }); return null; }
    sit(c, r, 0);
    return r;
  }

  function join(c, code) {
    code = String(code || '').toUpperCase();
    if (!validCode(code)) { c.ws.json({ t: 'error', code: 'code' }); return; }
    const r = rooms.get(code);
    if (!r) { c.ws.json({ t: 'error', code: 'missing' }); return; }
    if (r.seat[1] || r.state !== 'lobby') { c.ws.json({ t: 'error', code: 'full' }); return; }
    leave(c, true);
    sit(c, r, 1);
  }

  function sit(c, r, side) {
    r.seat[side] = c; c.room = r; c.side = side; c.ready = side === 0 || r.auto;
    r.active = Date.now();
    roomInfo(r);
  }

  function roomInfo(r) {
    const players = r.seat.map((s, i) => s && { ...s.player, role: i === 0 ? 'host' : 'guest', ready: !!s.ready });
    for (const [i, s] of r.seat.entries()) {
      if (!s) continue;
      s.ws.json({ t: 'room', code: r.code, you: i === 0 ? 'host' : 'guest', mode: r.mode, auto: r.auto, players: players.filter(Boolean).map((p, k) => ({ ...p, me: (k === 0 ? 0 : 1) === i })) });
    }
    if (r.auto && r.state === 'lobby' && r.seat[0] && r.seat[1]?.ready) start(r);
  }

  function seek(c, mode) {
    leave(c, true);
    c.mode = mode;
    queue = queue.filter((x) => x !== c && clients.has(x));
    queue.push(c);
    while (queue.length >= 2) {
      const a = queue.shift(), b = queue.shift();
      const r = create(a, a.mode || 'standard', true);
      if (!r) { a.ws.json({ t: 'error', code: 'busy' }); b.ws.json({ t: 'error', code: 'busy' }); continue; }
      sit(b, r, 1);
    }
    for (const x of queue) x.ws.json({ t: 'searching', n: queue.length - 1 });
  }

  function start(r) {
    if (r.state !== 'lobby' || !r.seat[0] || !r.seat[1] || !r.seat[1].ready) return;
    const cos = [r.seat[0].player, r.seat[1].player].map((p) => ({ ...p }));
    if (cos[0].color === cos[1].color) cos[1].color = cos[0].color === 'red' ? 'blue' : 'red';
    const game = { id: randomBytes(5).toString('hex'), seed: randomBytes(4).readUInt32BE(0), rules: rulesFor(r.mode), mode: r.mode, map: 'classic', ball: 'classic', cos };
    r.game = game;
    r.auth = new Authority({ rules: game.rules, seed: game.seed, meta: { mode: r.mode, online: true, players: cos.map((p) => ({ ...p, kind: 'online' })), ball: game.ball, map: game.map } });
    r.state = 'play';
    r.acc = 0; r.at = performance.now(); r.steps = 0;
    for (const [i, s] of r.seat.entries()) s?.ws.json({ t: 'start', game, side: i });
    log('info', 'start', r.code, r.mode);
  }

  function finish(r, winnerOverride = -1) {
    const auth = r.auth;
    if (!auth) return;
    const sum = auth.summary();
    if (winnerOverride >= 0) sum.winner = winnerOverride;
    const replay = winnerOverride >= 0 ? null : auth.replay({ title: `${r.game.cos[0].name} – ${r.game.cos[1].name}` });
    for (const s of r.seat) s?.ws.json({ t: 'end', sum, replay });
    r.auth = null;
    r.state = 'end';
    for (const s of r.seat) if (s) s.ready = false;
    log('info', 'end', r.code, sum.score.join(':'));
  }

  const other = (r, c) => r.seat[1 - c.side];

  function leave(c) {
    queue = queue.filter((x) => x !== c);
    const r = c.room;
    if (!r) return;
    const o = other(r, c);
    if (r.state === 'play' && o) { o.ws.json({ t: 'peer', state: 'gone' }); finish(r, o.side); }
    r.seat[c.side] = null;
    c.room = null; c.side = -1;
    if (!r.seat[0] && !r.seat[1]) rooms.delete(r.code);
    else if (!r.seat[0] && r.seat[1]) {
      // the guest becomes host
      const g = r.seat[1]; r.seat = [g, null]; g.side = 0; g.ready = true; r.state = 'lobby'; roomInfo(r);
    } else roomInfo(r);
  }

  function onClose(c) {
    clearTimeout(c.helloTimer);
    if (clients.delete(c)) { const n = (perIp.get(c.ip) || 1) - 1; if (n > 0) perIp.set(c.ip, n); else perIp.delete(c.ip); }
    queue = queue.filter((x) => x !== c);
    const r = c.room;
    if (r && r.state === 'play' && c.token) {
      // keep the seat for a while
      seats.set(c.token, { room: r, side: c.side, until: Date.now() + SEAT_MS });
      r.seat[c.side] = null;
      other(r, c)?.ws.json({ t: 'peer', state: 'lost' });
      r.waiting = { side: c.side, until: Date.now() + SEAT_MS };
      return;
    }
    if (r) leave(c, true);
  }

  // ---------- the clock ----------
  const tick = setInterval(() => {
    const now = performance.now();
    for (const c of clients) c.bucket = Math.min(120, c.bucket + 1); // 60 per second at an 16 ms clock
    for (const r of rooms.values()) {
      if (r.state !== 'play' || !r.auth) continue;
      if (r.waiting) {
        if (r.seat[r.waiting.side]) r.waiting = null; // back
        else if (Date.now() > r.waiting.until) {
          const stay = 1 - r.waiting.side;
          r.seat[stay]?.ws.json({ t: 'peer', state: 'gone' });
          finish(r, stay);
          r.waiting = null;
          continue;
        } else { r.at = now; continue; } // the match waits for the player
      }
      r.acc += Math.min(250, now - r.at);
      r.at = now;
      while (r.acc >= STEP_MS && r.auth) {
        r.acc -= STEP_MS;
        r.auth.step();
        r.steps++;
        if (r.steps % SNAP_EVERY === 0 || r.auth.over) {
          const s = r.auth.snapshot();
          const msg = JSON.stringify({ t: 'snap', ...s });
          for (const c of r.seat) c?.ws.send(msg);
        }
        if (r.auth.over) finish(r);
      }
      r.active = Date.now();
    }
  }, 16);

  // ---------- housekeeping ----------
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [code, r] of rooms) if (now - r.active > ROOM_IDLE_MS && r.state !== 'play') { for (const s of r.seat) s?.ws.json({ t: 'error', code: 'timeout' }); rooms.delete(code); }
    // seats to come back to: only while they are valid and their room still exists
    for (const [tok, s] of seats) if (s.until < now || rooms.get(s.room.code) !== s.room) seats.delete(tok);
    for (const c of clients) { if (!c.ws.alive) { c.ws.fail(1001); continue; } c.ws.ping(); }
  }, 20000);

  return {
    cfg, rooms, clients,
    listen: () => new Promise((res) => httpServer.listen(cfg.port, cfg.host, () => { log('info', `Wabbelball-Server auf ${cfg.host}:${httpServer.address().port}`); res(httpServer.address().port); })),
    close: () => new Promise((res) => { clearInterval(tick); clearInterval(sweep); for (const c of clients) { clearTimeout(c.helloTimer); c.ws.close(1001); } httpServer.close(() => res()); }),
  };
}

// started directly: node server/wabbelball/server.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let s;
  try { s = createServer(); } catch (e) { console.error(e.message); process.exit(1); }
  s.listen();
  const stop = () => { s.close().then(() => process.exit(0)); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
