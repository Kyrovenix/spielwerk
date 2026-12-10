// Wabbelball server: authoritative online matches over WebSocket, without dependencies.
//   node server/wabbelball/server.mjs        (Node 18 or newer)
// Environment:
//   PORT=8787  HOST=0.0.0.0  ALLOWED_ORIGINS=https://example.org,https://www.example.org (or *)
//   MAX_ROOMS=500  LOG_LEVEL=info|warn|silent
// The server runs the match (net/authority.js, the same code as the game), takes only the keys of
// the players, sends snapshots 25 times per second, pairs players who search, keeps a seat free
// for 20 seconds after a lost connection and checks every message. See README.md.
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
const MSG_MAX = 8192;

export function createServer(opts = {}) {
  const cfg = {
    port: +(opts.port ?? process.env.PORT ?? 8787),
    host: opts.host ?? process.env.HOST ?? '0.0.0.0',
    origins: String(opts.origins ?? process.env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim()).filter(Boolean),
    maxRooms: +(opts.maxRooms ?? process.env.MAX_ROOMS ?? 500),
    log: opts.log ?? process.env.LOG_LEVEL ?? 'info',
  };
  const log = (lvl, ...a) => { if (cfg.log === 'silent' || (cfg.log === 'warn' && lvl === 'info')) return; console[lvl === 'warn' ? 'warn' : 'log'](new Date().toISOString(), ...a); };
  const clients = new Set();
  const rooms = new Map(); // code -> room
  const seats = new Map(); // resume token -> { room, side, until }
  let queue = []; // searching clients

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, rooms: rooms.size, players: clients.size }));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Wabbelball-Server: WebSocket unter /ws');
  });

  httpServer.on('upgrade', (req, sock) => {
    const origin = req.headers.origin || '';
    if (!cfg.origins.includes('*') && !cfg.origins.includes(origin)) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    if (!req.url.startsWith('/ws')) { sock.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
    const ws = upgrade(req, sock, { maxMessage: MSG_MAX });
    if (!ws) return;
    const c = { ws, id: randomBytes(6).toString('hex'), player: null, room: null, side: -1, token: '', bucket: 120, strikes: 0, last: Date.now() };
    clients.add(c);
    ws.on('message', (text) => onMessage(c, text));
    ws.on('close', () => onClose(c));
  });

  // ---------- messages ----------
  function onMessage(c, text) {
    c.last = Date.now();
    // rate limit: 120 messages, refilled with 60 per second
    if (--c.bucket < 0) { if (++c.strikes > 50) c.ws.fail(1008); return; }
    let m;
    try { m = JSON.parse(text); } catch { c.strikes++; return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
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
    clients.delete(c);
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
    for (const [tok, s] of seats) if (s.until < now) seats.delete(tok);
    for (const c of clients) { if (!c.ws.alive) { c.ws.fail(1001); continue; } c.ws.ping(); }
  }, 20000);

  return {
    cfg, rooms, clients,
    listen: () => new Promise((res) => httpServer.listen(cfg.port, cfg.host, () => { log('info', `Wabbelball-Server auf ${cfg.host}:${httpServer.address().port}`); res(httpServer.address().port); })),
    close: () => new Promise((res) => { clearInterval(tick); clearInterval(sweep); for (const c of clients) c.ws.close(1001); httpServer.close(() => res()); }),
  };
}

// started directly: node server/wabbelball/server.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = createServer();
  s.listen();
  const stop = () => { s.close().then(() => process.exit(0)); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
