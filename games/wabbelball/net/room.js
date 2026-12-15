// Online matches inside Spielwerk, through the site's rooms (window.spielwerk.use('room'), see
// shared/backend.js). Everybody who opens Spielwerk can play online, no account needed.
// Each player's state travels as its presence (every update is downloaded by the other player, so
// it is kept small and is only sent when something changed):
//   lobby:  name, look, role (host/guest), ready
//   match:  host: settings of the match (until the guest has them), the log of the keys the
//                 authority used, its step and a fingerprint (net/client.js), a snapshot only when
//                 the guest asks for one, the end result. Sent at once when the host's keys
//                 change or a key of the guest came late, otherwise 5 times per second.
//           guest: its key changes [seq, tick, keys] until the host confirms them, its step, the
//                 step up to which it has the host's log. Sent at once on a key change, otherwise
//                 4 times per second.
//   both:   ping and pong to measure the round trip
// The host runs the authority (net/authority.js), the guest predicts (net/client.js).
// Private rooms are named "wb-<code>" and have two seats: the host is whoever created the room
// (seat 0, decided by the room itself, never by what a player says), the guest takes seat 1.
// The search for an opponent meets in the site's public lobby (room.lobby('wb')).
// Everything the other player sends is checked (net/protocol.js); the guest also checks the
// host's final result against its own copy of the match before it counts (the match is
// deterministic, both sides compute it from the same keys).
import { PROTOCOL, newCode, validCode, cleanInputs, cleanPlayer, cleanGame, cleanSummary } from './protocol.js';
import { Authority } from './authority.js';
import { PredictClient } from './client.js';
import { freshSeed, newId } from '../core/rng.js';
import { rulesFor } from '../core/rules.js';
import { TICK_RATE } from '../core/constants.js';
import { T } from '../data/texts.js';

const V = 'wb1';
const SEND_MS = 40; // lobby: at most 25 presence updates per second
const HOST_SOON_MS = 30; // match: the host's key changes go out after at most this long
const HOST_BEAT_MS = 200; // … and otherwise this often
const GUEST_SOON_MS = 16;
const GUEST_BEAT_MS = 250;
const END_BEAT_MS = 1000; // after the end of a match
const RECONNECT_MS = 20000;
const JOIN_WAIT_MS = 7000;

// a platform call that may answer with a value or a promise, or throw
async function ask(fn) { try { return await fn(); } catch { return null; } }

function tabId() {
  try { let id = sessionStorage.getItem('wabbelball.pid'); if (!id) { id = newId(10); sessionStorage.setItem('wabbelball.pid', id); } return id; } catch { return newId(10); }
}

export class RoomNet {
  constructor(app) {
    this.kind = 'room';
    this.app = app;
    this.room = null;
    this.lobby = null;
    this.status = 'idle'; // idle | checking | ready | off
    this.view = 'hub'; // hub | room | search | play
    this.code = '';
    this.role = '';
    this.pid = tabId();
    this.st = {};
    this.listeners = new Set();
    this.error = '';
    this.info = '';
    this.lastSend = 0;
    this.rtt = 0;
    this.pingN = 0;
    this.seenPong = -1;
    this.timers = new Set();
  }

  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  changed() { for (const f of [...this.listeners]) { try { f(); } catch (e) { console.warn(e); } } }
  later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); return id; }

  async init() {
    if (this.status === 'ready') return true;
    if (this.status === 'off') return false;
    this.status = 'checking';
    // the reason decides what the screen says while online is off: 'host' (no online service set
    // up for this copy of Spielwerk), 'access' (the site could not sign this browser in),
    // 'conn' (signed in, but the room did not connect)
    this.reason = '';
    try {
      const c = globalThis.window?.spielwerk;
      if (!c || typeof c.use !== 'function' || c.configured === false) this.reason = 'host';
      else {
        const [room, user] = await Promise.all([c.use('room'), ask(() => c.use('user'))]);
        this.room = room || null;
        this.owner = !!(await ask(() => user?.isOwner?.()));
        if (!this.room) this.reason = user ? 'conn' : 'access';
      }
    } catch { this.room = null; this.reason = this.reason || 'conn'; }
    this.status = this.room ? 'ready' : 'off';
    this.changed();
    return !!this.room;
  }

  // what the online screen shows while online is off
  offInfo() {
    const o = T.online.off[this.reason] || T.online.off.access;
    return { title: o.title, text: o.text, steps: o.steps || null };
  }

  me() {
    const p = this.app.data.player;
    return cleanPlayer({ name: p.name, color: p.color, skin: p.skin });
  }

  // ---------- rooms ----------
  async create() {
    await this.enter(newCode(), 'host');
  }

  async join(code) {
    if (!validCode(code)) { this.fail(T.online.errors.badCode); return; }
    await this.enter(code, 'guest');
    this.later(() => { if (this.view === 'room' && this.role === 'guest' && !this.host()) { this.fail(T.online.errors.roomMissing); this.leave(); } }, JOIN_WAIT_MS);
  }

  async enter(code, role, { auto = false } = {}) {
    if (!(await this.init())) { this.fail(this.offInfo().title); return; }
    await this.leave(true);
    this.error = ''; this.sendErr = false;
    this.role = role; this.auto = auto;
    // the host makes the room (a new code if this one is taken), the guest takes the free seat
    for (let i = 0; ; i++) {
      this.code = code;
      try {
        this.lobby = await this.room.join(`wb-${code.toLowerCase()}`, { create: role === 'host', seats: 2, player: this.me().name });
        break;
      } catch (e) {
        if (role === 'host' && e?.code === 'exists' && i < 4 && !auto) { code = newCode(); continue; }
        // found by the search: the other player opens the room a moment later
        if (role === 'guest' && auto && e?.code === 'missing' && i < 12) { await new Promise((r) => setTimeout(r, 400)); if (this.view !== 'search' && this.view !== 'hub') return; continue; }
        this.code = ''; this.role = '';
        const E = T.online.errors;
        this.fail(e?.code === 'full' ? E.roomFull : e?.code === 'missing' ? E.roomMissing : e?.code === 'banned' ? E.banned : E.transport);
        return;
      }
    }
    this.unsub = this.lobby.onPeers?.(() => this.onPeers());
    this.unGone = this.lobby.onGone?.(() => { if (this.view !== 'hub') { this.fail(T.online.errors.kicked); this.leave(); } });
    this.st = { v: V, p: PROTOCOL, pid: this.pid, role, ...this.me(), ready: role === 'host' || auto, phase: 'lobby', t0: Date.now(), mode: this.app.data.last.online.mode };
    this.view = 'room';
    await this.push(true);
    this.changed();
  }

  async leave(quiet = false) {
    clearTimeout(this.searchT);
    try { this.unsub?.(); this.unGone?.(); } catch { /* gone */ }
    try { await this.lobby?.leave?.(); } catch { /* gone */ }
    this.unsub = null; this.unGone = null; this.lobby = null; this.code = ''; this.role = ''; this.auth = null; this.client = null; this.game = null;
    this.view = 'hub';
    if (!quiet) this.changed();
  }

  fail(msg) { this.error = msg; this.app.audio.play('error'); this.changed(); }

  // What goes over the network: in the lobby the whole state; during a match only what the other
  // player needs (names and looks are part of the match settings).
  wire() {
    const s = this.st;
    if (this.view !== 'play' || !this.game) return s;
    const o = { v: s.v, p: s.p, pid: s.pid, role: s.role, phase: s.phase, g: this.game.id, ...this.play };
    if (this.role === 'host') {
      if (!this.guestOn) o.game = s.game;
      if (s.fin) o.fin = s.fin;
      if (s.pong) o.pong = s.pong;
      if (s.hping) o.hping = s.hping;
    } else {
      if (s.ping) o.ping = s.ping;
      if (s.hpong) o.hpong = s.hpong;
    }
    return o;
  }

  async push(force = false) {
    if (!this.lobby) return;
    const now = performance.now();
    if (!force && now - this.lastSend < SEND_MS) { this.dirty = true; return; }
    this.lastSend = now; this.dirty = false;
    try { await this.lobby.presence(this.wire()); } catch (e) {
      if (e?.code === 'invalid_argument') console.warn('Wabbelball: Präsenz zu gross');
      else if (this.view !== 'play' && !this.sendErr) {
        // refused or failed in the lobby: say so once, or the other player waits without knowing why
        this.sendErr = true;
        console.warn('Wabbelball: Präsenz nicht gesendet', e);
        this.fail(T.online.errors.send(String(e?.code || e?.name || 'unbekannt')));
      }
    }
  }

  // the peers of the room with a valid Wabbelball presence, earliest first. `host` comes from the
  // room (seat 0), not from the presence.
  peers() {
    if (!this.lobby) return [];
    let list = [];
    try { list = this.lobby.peers(); } catch { return []; }
    return list.filter((x) => x.presence && typeof x.presence === 'object' && x.presence.v === V).map((x) => ({ peer: x.peer, me: !!x.sameTab, host: !!x.host, pr: x.presence }))
      .sort((a, b) => (+a.pr.t0 || 0) - (+b.pr.t0 || 0) || String(a.peer).localeCompare(String(b.peer)));
  }
  host() { return this.peers().find((x) => x.host && !x.me) || null; }
  others() { return this.peers().filter((x) => !x.me); }
  opponent() {
    if (this.role === 'host') return this.others().find((x) => !x.host) || null;
    return this.host();
  }

  onPeers() {
    if (this.view === 'search') { this.matchmake(); return; }
    const ps = this.peers();
    // version check and full room
    for (const x of ps) if (!x.me && x.pr.p !== PROTOCOL) { this.fail(T.online.errors.version); this.leave(); return; }
    if (this.role === 'guest' && this.view === 'room') {
      const h = this.host();
      if (h && h.pr.phase === 'play' && h.pr.game && !this.game) this.startGuest(h.pr.game);
    }
    if (this.role === 'host' && this.view === 'room' && this.auto) {
      const g = this.opponent();
      if (g && g.pr.ready && g.pr.phase === 'lobby') this.start();
    }
    this.changed();
  }

  setReady(on) { this.st.ready = !!on; this.push(true); this.changed(); }
  setMode(mode) { this.st.mode = mode; this.app.data.last.online.mode = mode; this.app.store.save(); this.push(true); this.changed(); }

  // ---------- search for an opponent ----------
  async search() {
    if (!(await this.init())) { this.fail(this.offInfo().title); return; }
    await this.leave(true);
    this.error = ''; this.sendErr = false;
    try { this.lobby = await this.room.lobby('wb', { player: this.me().name }); } catch (e) { this.fail(e?.code === 'banned' ? T.online.errors.banned : T.online.errors.transport); return; }
    this.unsub = this.lobby.onPeers?.(() => this.onPeers());
    this.view = 'search';
    this.st = { v: V, p: PROTOCOL, pid: this.pid, seek: 1, t0: Date.now(), ...this.me(), mode: this.app.data.last.online.mode };
    await this.push(true);
    this.changed();
    this.searchT = setInterval(() => this.matchmake(), 700);
  }

  matchmake() {
    if (this.view !== 'search' || !this.lobby) return;
    const ps = this.peers().filter((x) => x.pr.seek === 1 && x.pr.p === PROTOCOL);
    const meIdx = ps.findIndex((x) => x.me);
    if (meIdx < 0) return;
    const mine = ps[meIdx];
    // an offer for me?
    for (const x of ps) {
      const o = x.pr.offer;
      if (!x.me && o && o.to === mine.peer && validCode(o.code)) { clearInterval(this.searchT); this.enter(o.code, 'guest', { auto: true }); return; }
    }
    // pairs in order of arrival: 1st with 2nd, 3rd with 4th …; the first of a pair opens the room
    if (meIdx % 2 === 0 && ps[meIdx + 1] && !this.st.offer) {
      const code = newCode();
      this.st.offer = { to: ps[meIdx + 1].peer, code };
      this.push(true);
      // give the other a moment to see the offer, then open the room
      clearInterval(this.searchT);
      this.later(() => { if (this.view === 'search') this.enter(code, 'host', { auto: true }); }, 1200);
    }
    this.changed();
  }

  searching() { return this.view === 'search' ? Math.max(0, this.peers().filter((x) => x.pr.seek === 1).length - 1) : 0; }

  // ---------- the match ----------
  start() {
    if (this.role !== 'host' || this.game) return;
    const g = this.opponent();
    if (!g || !g.pr.ready || g.pr.phase !== 'lobby') return;
    const mode = this.st.mode || 'standard';
    this.finished = false; this.lostAt = 0;
    const p = this.app.data;
    const game = cleanGame({
      id: newId(10), seed: freshSeed(), rules: rulesFor(mode === 'custom' ? 'standard' : mode), mode, map: p.player.map, ball: p.player.ball,
      cos: [this.me(), cleanPlayer(g.pr)],
    });
    if (game.cos[1].color === game.cos[0].color) game.cos[1].color = game.cos[0].color === 'red' ? 'blue' : 'red';
    this.game = game;
    this.oppPid = g.pr.pid;
    this.auth = new Authority({ rules: game.rules, seed: game.seed, meta: { mode, online: true, players: game.cos.map((c) => ({ ...c, kind: 'online' })), ball: game.ball, map: game.map } });
    this.resetPlay();
    this.st.phase = 'play';
    this.st.game = game;
    this.view = 'play';
    this.hostPlay();
    this.push(true);
    const auth = this.auth;
    const driver = { m: auth.m, step: () => { auth.local(0, this.app.input.bits('any')); return auth.step(); } };
    this.app.startOnline({ game, side: 0, driver, net: this });
  }

  startGuest(raw) {
    const game = cleanGame(raw);
    if (!game) { this.fail(T.online.errors.cheat); return; }
    this.game = game;
    this.finished = false; this.lostAt = 0;
    const h = this.host();
    this.oppPid = h?.pr.pid;
    this.resetPlay();
    const c = (this.client = new PredictClient({ rules: game.rules, seed: game.seed, side: 1 }));
    c.read = () => this.app.input.bits('any');
    c.rtt = this.rtt || 150;
    // the host's presence that brought the match already carries its first step and log
    if (h && h.pr.g === game.id) { this.lastOppPr = h.pr; c.receiveLog(h.pr, performance.now()); }
    this.st.phase = 'play';
    this.view = 'play';
    this.guestPlay();
    this.push(true);
    this.app.startOnline({ game, side: 1, driver: c, net: this });
  }

  resetPlay() {
    this.play = {}; this.finPending = null; this.finAt = 0;
    this.guestOn = false; this.guestBase = 0; this.lastNeed = 0;
    this.lastOppPr = null; this.gotK = null; this.sentHost = -1; this.sentLate = 0; this.sentGame = true;
    this.pongDue = false;
  }

  // the host's part of its presence during a match
  hostPlay() {
    const a = this.auth, T = a.m.s.tick;
    const L = a.changesSince(this.guestBase);
    const p = { T, F: this.guestBase, L: L || [], H: a.m.hash(), a: a.seq[1] };
    if (this.gotK) p.K = this.gotK;
    // a snapshot while the guest asks for one (its log does not fit any more, or the fingerprint differed)
    if (!L || this.lastNeed) { p.S = a.snapshot(); p.F = T; p.L = []; }
    this.play = p;
    this.sentHost = a.changed[0]; this.sentLate = a.late[1]; this.pongDue = false;
  }

  // the guest's part of its presence during a match
  guestPlay() {
    const c = this.client;
    this.play = { in: c.outbox(), k: c.m.s.tick, b: c.baseT };
    if (c.need) this.play.need = c.need;
    this.pongDue = false;
  }

  // every frame while online
  frame() {
    if (!this.lobby) return;
    const now = performance.now();
    if (this.view === 'play' && this.game) {
      const opp = this.peers().find((x) => !x.me && x.pr.pid === this.oppPid);
      this.watch(opp, now);
      if (this.role === 'host' && this.auth) {
        const a = this.auth;
        if (opp && opp.pr !== this.lastOppPr) {
          // a new message of the guest
          const pr = (this.lastOppPr = opp.pr);
          if (pr.g === this.game.id) {
            this.guestOn = true;
            a.input(1, cleanInputs(pr.in));
            // tells the guest how early its message came (its step when sent, ours when it arrived)
            if (Number.isInteger(pr.k)) this.gotK = [pr.k, a.m.s.tick];
            if (Number.isInteger(pr.b) && pr.b > this.guestBase && pr.b <= a.m.s.tick) { this.guestBase = pr.b; a.trimLog(pr.b); }
            this.lastNeed = pr.need ? 1 : 0;
          }
          if (Array.isArray(pr.ping) && pr.ping.length === 2 && pr.ping[0] !== this.st.pong?.[0]) { this.st.pong = pr.ping; this.pongDue = true; }
          this.measure(pr.hpong, now);
        }
        if (a.over && !this.st.fin) {
          this.st.fin = { sum: a.summary(), w: a.m.s.winner };
          this.st.phase = 'end';
          this.hostPlay();
          this.push(true);
          this.app.finishOnline({ sum: a.summary(), winner: a.m.s.winner, replay: a.replay({ title: `${this.game.cos[0].name} – ${this.game.cos[1].name}` }) });
        } else {
          if (now - (this.pingAt || 0) > 500) { this.pingAt = now; this.st.hping = [++this.pingN, Math.round(now)]; this.pongDue = true; }
          // soon: own keys changed, a key of the guest came late, an answer is due, the guest needs the settings no more
          const soon = a.changed[0] !== this.sentHost || a.late[1] !== this.sentLate || this.pongDue
            || this.lastNeed || (this.guestOn && this.sentGame);
          const wait = this.st.fin ? END_BEAT_MS : soon ? HOST_SOON_MS : HOST_BEAT_MS;
          if (now - this.lastSend >= wait && a.m.s.tick !== this.play.T) {
            this.hostPlay();
            this.sentGame = !this.guestOn;
            this.push(true);
          }
        }
      } else if (this.client) {
        const c = this.client;
        if (opp && opp.pr !== this.lastOppPr) {
          const pr = (this.lastOppPr = opp.pr);
          if (pr.g === this.game.id) c.receiveLog(pr, now);
          this.measure(pr.pong, now);
          if (Array.isArray(pr.hping) && pr.hping.length === 2 && pr.hping[0] !== this.st.hpong?.[0]) { this.st.hpong = pr.hping; this.pongDue = true; }
          if (pr.fin && !this.finished && !this.finPending) this.finPending = pr.fin;
        }
        // The guest computes the match from the host's keys itself: the host's result counts only
        // when the own copy reached the same end. After three seconds without that it is not counted.
        if (this.finPending && !this.finished) {
          const sum = cleanSummary(this.finPending.sum);
          const own = c.base?.over ? c.base.s : null;
          const same = !!own && !!sum && own.winner === sum.winner && String(own.score) === String(sum.score);
          if (!sum) this.finPending = null;
          else if (same || now - (this.finAt ||= now) > 3000) {
            this.finished = true;
            this.app.finishOnline({ sum, winner: sum.winner, replay: null, unverified: !same });
          }
        }
        if (now - (this.pingAt || 0) > 500) { this.pingAt = now; this.st.ping = [++this.pingN, Math.round(now)]; this.pongDue = true; }
        const soon = c.dirty || this.pongDue || (c.need || 0) !== (this.play.need || 0);
        if (now - this.lastSend >= (soon ? GUEST_SOON_MS : GUEST_BEAT_MS)) {
          c.dirty = false;
          this.guestPlay();
          this.push(true);
        }
      }
      if (this.dirty) this.push();
    } else if (this.dirty) this.push();
  }

  measure(pong, now) {
    if (!Array.isArray(pong) || pong.length !== 2 || pong[0] === this.seenPong || pong[0] !== this.pingN) return;
    this.seenPong = pong[0];
    const r = now - pong[1];
    if (r > 0 && r < 10000) {
      this.rtt = this.rtt ? this.rtt * 0.8 + r * 0.2 : r;
      if (this.client) this.client.rtt = this.rtt;
    }
  }

  // the other player gone or silent: wait, then give up
  watch(opp, now) {
    const silent = this.client ? this.client.silence(now) > 3000 : false;
    if (opp && !silent) {
      if (this.lostAt) { this.lostAt = 0; this.app.toast(T.online.errors.reconnected); this.app.netState?.(''); }
      return;
    }
    if (!this.lostAt) { this.lostAt = now; this.app.netState?.(T.online.errors.reconnecting); }
    else if (now - this.lostAt > RECONNECT_MS && !this.finished) {
      this.finished = true;
      this.app.netState?.('');
      this.app.abandonOnline(this.role === 'host' ? T.online.errors.left : T.online.hostLeft);
    }
  }

  // after a match: back into the room for a rematch
  backToRoom() {
    this.game = null; this.auth = null; this.client = null; this.finished = false; this.lostAt = 0;
    for (const k of ['snap', 'fin', 'game', 'in', 'ping', 'pong', 'hping', 'hpong']) delete this.st[k];
    this.play = {};
    this.st.phase = 'lobby';
    this.st.ready = this.role === 'host' || this.auto;
    this.view = this.lobby ? 'room' : 'hub';
    this.push(true);
    this.changed();
  }

  // what the lobby screen shows
  lobbyInfo() {
    const ps = this.peers(), mine = ps.find((x) => x.me), opp = this.opponent();
    const row = (x, me) => x && { ...cleanPlayer(x.pr), role: me ? this.role : x.host ? 'host' : 'guest', ready: !!x.pr.ready, me };
    const players = [row(mine, true), row(opp, false)].filter(Boolean);
    const modes = ['quick', 'standard', 'rally', 'bo3', 'bo5', 'custom'];
    const mode = this.role === 'host' ? this.st.mode : this.host()?.pr.mode;
    return { players, canStart: this.role === 'host' && !!opp && !!opp.pr.ready && opp.pr.phase === 'lobby', mode: modes.includes(mode) ? mode : 'standard' };
  }

  // ping and connection quality for the display
  quality() {
    const ms = Math.round(this.rtt || 0);
    const q = !ms ? 'ok' : ms < 90 ? 'good' : ms < 180 ? 'ok' : 'bad';
    return { ms, q, text: ms ? T.online.ping(ms) : T.online.quality.ok };
  }

  destroy() {
    for (const id of this.timers) clearTimeout(id);
    clearInterval(this.searchT);
    this.leave(true);
    this.listeners.clear();
  }
}

export const STEP_MS = 1000 / TICK_RATE;
