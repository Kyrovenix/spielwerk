// Online matches through the Wabbelball server (server/wabbelball) over a WebSocket. Used only when
// the page sets a server address (globalThis.WABBELBALL_SERVER = 'wss://…'), as a standalone
// installation does. Inside Spielwerk the page may not open connections to other hosts, so
// Spielwerk uses net/room.js instead. The server runs the authority; both players predict.
import { PROTOCOL, validCode, cleanGame, cleanSummary, cleanPlayer } from './protocol.js';
import { PredictClient } from './client.js';
import { validateReplay, cleanReplay } from '../core/replay.js';
import { T } from '../data/texts.js';

export function serverUrl() {
  const g = globalThis.WABBELBALL_SERVER;
  return typeof g === 'string' && /^wss?:\/\/[^\s]+$/.test(g) ? g : '';
}

const ERR = { full: 'roomFull', missing: 'roomMissing', code: 'badCode', version: 'version', left: 'left', timeout: 'timeout' };

export class WsNet {
  constructor(app, url) {
    this.kind = 'server';
    this.app = app;
    this.url = url;
    this.status = 'idle';
    this.view = 'hub';
    this.code = ''; this.role = ''; this.error = ''; this.auto = false;
    this.room = null;
    this.listeners = new Set();
    this.rtt = 0; this.pingN = 0; this.lastIn = 0;
    this.token = '';
    this.retry = 0;
  }

  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  changed() { for (const f of [...this.listeners]) { try { f(); } catch (e) { console.warn(e); } } }
  fail(msg) { this.error = msg; this.app.audio.play('error'); this.changed(); }

  init() {
    if (this.status === 'ready') return Promise.resolve(true);
    if (this.opening) return this.opening;
    this.status = 'checking';
    this.opening = new Promise((resolve) => {
      let ws;
      try { ws = new WebSocket(this.url); } catch { this.status = 'off'; this.opening = null; resolve(false); return; }
      this.ws = ws;
      const timer = setTimeout(() => { try { ws.close(); } catch { /* closed */ } }, 8000);
      ws.onopen = () => {
        const p = this.app.data.player;
        this.send({ t: 'hello', v: PROTOCOL, player: cleanPlayer(p), resume: this.token || undefined });
      };
      ws.onmessage = (e) => {
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        if (msg && msg.t === 'welcome') { clearTimeout(timer); this.status = 'ready'; this.token = String(msg.token || ''); this.retry = 0; this.opening = null; resolve(true); this.changed(); }
        this.handle(msg);
      };
      ws.onclose = () => {
        clearTimeout(timer);
        const wasReady = this.status === 'ready';
        this.status = wasReady ? 'idle' : 'off';
        this.opening = null;
        resolve(false);
        if (this.view === 'play' && this.retry < 8) {
          // reconnect with the token: the server keeps the seat for a while
          this.app.netState?.(T.online.errors.reconnecting);
          this.retry++;
          setTimeout(() => this.init(), 600 * this.retry);
        } else if (wasReady) { if (this.view !== 'hub') this.fail(T.online.errors.lost); this.view = 'hub'; this.changed(); }
      };
      ws.onerror = () => {};
    });
    return this.opening;
  }

  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }

  async create() { if (await this.init()) { this.error = ''; this.send({ t: 'create', mode: this.app.data.last.online.mode }); } else this.fail(T.online.errors.transport); }
  async join(code) {
    if (!validCode(code)) { this.fail(T.online.errors.badCode); return; }
    if (await this.init()) { this.error = ''; this.send({ t: 'join', code }); } else this.fail(T.online.errors.transport);
  }
  async search() {
    if (!(await this.init())) { this.fail(T.online.errors.transport); return; }
    this.error = ''; this.view = 'search'; this.searchN = 0;
    this.send({ t: 'seek', mode: this.app.data.last.online.mode });
    this.changed();
  }
  leave() { this.send({ t: 'leave' }); this.view = 'hub'; this.room = null; this.client = null; this.code = ''; this.changed(); }
  setReady(on) { this.send({ t: 'ready', on: !!on }); }
  setMode(mode) { this.app.data.last.online.mode = mode; this.app.store.save(); this.send({ t: 'mode', mode }); }
  start() { this.send({ t: 'start' }); }
  backToRoom() { this.client = null; this.finished = false; this.send({ t: 'back' }); this.view = this.room ? 'room' : 'hub'; this.changed(); }
  searching() { return this.searchN || 0; }

  lobbyInfo() {
    const r = this.room || { players: [], mode: 'standard' };
    const players = r.players.map((x) => ({ ...cleanPlayer(x), role: x.role === 'host' ? 'host' : 'guest', ready: !!x.ready, me: !!x.me }));
    const opp = players.find((x) => !x.me);
    return { players, canStart: this.role === 'host' && !!opp && opp.ready, mode: r.mode || 'standard' };
  }

  handle(m) {
    if (!m || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'room':
        this.room = { players: Array.isArray(m.players) ? m.players.slice(0, 2) : [], mode: m.mode };
        this.code = validCode(m.code) ? m.code : this.code;
        this.role = m.you === 'host' ? 'host' : 'guest';
        this.auto = !!m.auto;
        if (this.view !== 'play') this.view = 'room';
        this.changed();
        break;
      case 'searching': this.searchN = Math.max(0, m.n | 0); this.changed(); break;
      case 'start': {
        const game = cleanGame(m.game), side = m.side === 1 ? 1 : 0;
        if (!game) { this.fail(T.online.errors.cheat); return; }
        const c = (this.client = new PredictClient({ rules: game.rules, seed: game.seed, side }));
        c.read = () => this.app.input.bits('any');
        c.rtt = this.rtt || 120;
        this.view = 'play';
        this.finished = false;
        this.app.startOnline({ game, side, driver: c, net: this });
        break;
      }
      case 'snap': this.client?.receive(m); break;
      case 'pong': {
        if (m.n !== this.pingN) break;
        const r = performance.now() - m.c;
        if (r > 0 && r < 10000) { this.rtt = this.rtt ? this.rtt * 0.8 + r * 0.2 : r; if (this.client) this.client.rtt = this.rtt; }
        break;
      }
      case 'end': {
        if (this.finished) break;
        this.finished = true;
        const sum = cleanSummary(m.sum);
        let replay = null;
        if (m.replay && !validateReplay(m.replay)) replay = cleanReplay(m.replay);
        if (sum) this.app.finishOnline({ sum, winner: sum.winner, replay });
        break;
      }
      case 'peer':
        if (m.state === 'lost') this.app.netState?.(T.online.errors.reconnecting);
        else if (m.state === 'back') { this.app.netState?.(''); this.app.toast(T.online.errors.reconnected); }
        else if (m.state === 'gone' && !this.finished) { this.finished = true; this.app.netState?.(''); this.app.abandonOnline(T.online.errors.left); }
        break;
      case 'error': this.fail(T.online.errors[ERR[m.code]] || T.online.errors.transport); if (this.view === 'search' || m.code === 'missing' || m.code === 'full') { this.view = 'hub'; this.changed(); } break;
      default: break;
    }
  }

  frame() {
    if (this.view !== 'play' || !this.client) return;
    const now = performance.now(), c = this.client;
    if ((c.dirty && now - this.lastIn > 30) || (c.unacked.length && now - this.lastIn > 50) || now - this.lastIn > 250) {
      c.dirty = false; this.lastIn = now;
      this.send({ t: 'in', list: c.outbox() });
    }
    if (now - (this.pingAt || 0) > 500) { this.pingAt = now; this.send({ t: 'ping', n: ++this.pingN, c: now }); }
    if (c.silence(now) > 3000 && !this.warned) { this.warned = true; this.app.netState?.(T.online.errors.reconnecting); }
    else if (c.silence(now) < 1000 && this.warned) { this.warned = false; this.app.netState?.(''); }
  }

  quality() {
    const ms = Math.round(this.rtt || 0);
    return { ms, q: !ms ? 'ok' : ms < 90 ? 'good' : ms < 180 ? 'ok' : 'bad', text: ms ? T.online.ping(ms) : T.online.quality.ok };
  }

  destroy() { this.listeners.clear(); try { this.send({ t: 'leave' }); this.ws?.close(); } catch { /* closed */ } this.ws = null; this.view = 'hub'; }
}
