// Online matches inside Spielwerk, through the site's rooms (window.spielwerk.use('room'), see
// shared/backend.js). Everybody who opens Spielwerk can play online, no account needed.
// Each player's state travels as its presence (every update is downloaded by the other player, so
// it is kept small):
//   lobby:  name, look, role (host/guest), ready, ping
//   match:  both: the own key changes with the step they are meant for, how far the own keys are
//                 decided, the own step, how late the other's last message came (net/peer.js).
//                 Sent at once when the own keys change, otherwise about 8 times per second.
//           host: settings of the match (until the guest has them), a fingerprint of its confirmed
//                 match, its confirmed state when the guest asks for it, the end result.
//           both: ping and pong to measure the round trip, "away" while the tab is hidden, "bye"
//                 when leaving the match on purpose.
// Both players predict the other (room protocol 3, net/peer.js); the host keeps the clock and the
// reference copy of the match. Private rooms are named "wb-<code>" and have two seats: the host is
// whoever created the room (seat 0, decided by the room itself, never by what a player says), the
// guest takes seat 1. The search for an opponent meets in the site's public lobby (room.lobby('wb')).
// Everything the other player sends is checked (net/protocol.js, net/peer.js); both sides compute
// the result from the same keys, and the guest counts the host's result only when it matches its own.
//
// When the other player is gone: "bye" (left on purpose) ends the match at once, the one who stays
// wins. Silence, a hidden tab or a vanished presence starts a countdown of RECONNECT_MS; who comes
// back in time plays on, otherwise the one who stayed wins (only while the own connection works,
// so a player who lost the connection himself never claims a win).
import { newCode, validCode, cleanPlayer, cleanGame, cleanSummary } from './protocol.js';
import { RollbackPeer, DELAY_MIN, DELAY_MAX } from './peer.js';
import { freshSeed, newId } from '../core/rng.js';
import { rulesFor } from '../core/rules.js';
import { TICK_RATE } from '../core/constants.js';
import { T } from '../data/texts.js';

const V = 'wb1';
export const ROOM_PROTOCOL = 3; // 3: both players predict (net/peer.js); pages with 2 must reload
const SEND_MS = 40; // lobby: at most 25 presence updates per second
const SOON_MS = 20; // match: own key changes go out after at most this long
const BEAT_MS = 150; // … and otherwise this often (keeps the other side's view of our keys fresh)
const FRESH_MS = 260; // ping, pong and fingerprint ride along this long after they changed
const IDLE_BEAT_MS = 300; // while the match waits or after its end
const PING_MS = 500; // round trip measurement during a match (lobby: every second)
const SILENT_MS = 1500; // no message for this long: the connection counts as interrupted
export const RECONNECT_MS = 15000; // a player who is gone has this long to come back
const FIN_WAIT_MS = 4000; // guest: how long to wait for the host's result once the own copy ended
const JOIN_WAIT_MS = 7000;

// a platform call that may answer with a value or a promise, or throw
async function ask(fn) { try { return await fn(); } catch { return null; } }

function tabId() {
  try { let id = sessionStorage.getItem('wabbelball.pid'); if (!id) { id = newId(10); sessionStorage.setItem('wabbelball.pid', id); } return id; } catch { return newId(10); }
}

// input delay to start with, from the round trip (about half of the one-way delay, 1 to 3 steps)
export const delayFor = (rtt) => Math.max(DELAY_MIN, Math.min(DELAY_MAX, Math.round((rtt || 100) / 2 / (1000 / TICK_RATE) / 2)));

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
    this.lastOk = 0; // last presence write the database confirmed (our connection works)
    this.rtt = 0;
    this.pingN = 0;
    this.pingAt = 0;
    this.seenPong = -1;
    this.timers = new Set();
    this.peer = null;
    this.away = false;
  }

  // the match of this player (host and guest alike); `client` stays for older callers and tests
  get client() { return this.peer; }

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
    this.unGone = this.lobby.onGone?.(() => this.onGone());
    this.st = { v: V, p: ROOM_PROTOCOL, pid: this.pid, role, ...this.me(), ready: role === 'host' || auto, phase: 'lobby', t0: Date.now(), mode: this.app.data.last.online.mode };
    this.view = 'room';
    await this.push(true);
    this.changed();
  }

  // the room is gone (the host closed it) or our seat was taken away
  onGone() {
    if (this.view === 'play' && this.game && !this.finished) { this.forfeitWin('left'); return; }
    if (this.view !== 'hub') { this.fail(T.online.errors.kicked); this.leave(); }
  }

  async leave(quiet = false) {
    clearTimeout(this.searchT);
    clearInterval(this.searchT);
    // leaving a running match on purpose: tell the other player first, so it ends for them at once
    if (this.view === 'play' && this.game && !this.finished && this.lobby) { this.finished = true; await this.sayBye(); }
    try { this.unsub?.(); this.unGone?.(); } catch { /* gone */ }
    try { await this.lobby?.leave?.(); } catch { /* gone */ }
    this.unsub = null; this.unGone = null; this.lobby = null; this.code = ''; this.role = ''; this.peer = null; this.game = null;
    this.view = 'hub';
    if (!quiet) this.changed();
  }

  fail(msg) { this.error = msg; this.app.audio.play('error'); this.changed(); }

  // What goes over the network: in the lobby the whole state; during a match only what the other
  // player needs (names and looks are part of the match settings).
  wire() {
    const s = this.st;
    if (this.view !== 'play' || !this.game) return s;
    // during a match: who, which match, and the part of the match (the role is not read then)
    const o = { v: s.v, p: s.p, pid: s.pid, phase: s.phase, g: this.game.id, ...this.play };
    const now = performance.now();
    if (s.pi && now - (this.piAt || 0) < FRESH_MS) o.pi = s.pi;
    if (s.po && now - (this.poAt || 0) < FRESH_MS) o.po = s.po;
    if (this.away) o.away = 1;
    if (s.bye) o.bye = s.bye;
    if (this.role === 'host') {
      if (!this.guestOn) o.game = s.game;
      if (s.fin) o.fin = s.fin;
    }
    return o;
  }

  async push(force = false) {
    if (!this.lobby) return;
    const now = performance.now();
    if (!force && now - this.lastSend < SEND_MS) { this.dirty = true; return; }
    this.lastSend = now; this.dirty = false;
    if (this.peer) this.peer.diag.sent++;
    try {
      await this.lobby.presence(this.wire());
      this.lastOk = performance.now();
    } catch (e) {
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
    // version check
    for (const x of ps) if (!x.me && x.pr.p !== ROOM_PROTOCOL) { if (this.view === 'play') return; this.fail(T.online.errors.version); this.leave(); return; }
    if (this.view === 'play') { this.ingest(performance.now()); return; }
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
    this.st = { v: V, p: ROOM_PROTOCOL, pid: this.pid, seek: 1, t0: Date.now(), ...this.me(), mode: this.app.data.last.online.mode };
    await this.push(true);
    this.changed();
    this.searchT = setInterval(() => this.matchmake(), 700);
  }

  matchmake() {
    if (this.view !== 'search' || !this.lobby) return;
    const ps = this.peers().filter((x) => x.pr.seek === 1 && x.pr.p === ROOM_PROTOCOL);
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
    const p = this.app.data;
    const game = cleanGame({
      id: newId(10), seed: freshSeed(), rules: rulesFor(mode === 'custom' ? 'standard' : mode), mode, map: p.player.map, ball: p.player.ball,
      cos: [this.me(), cleanPlayer(g.pr)],
    });
    if (game.cos[1].color === game.cos[0].color) game.cos[1].color = game.cos[0].color === 'red' ? 'blue' : 'red';
    this.game = game;
    this.oppPid = g.pr.pid;
    this.oppName = game.cos[1].name;
    this.resetPlay();
    const peer = (this.peer = new RollbackPeer({
      rules: game.rules, seed: game.seed, side: 0, host: true, delay: delayFor(this.rtt),
      meta: { mode, online: true, players: game.cos.map((c) => ({ ...c, kind: 'online' })), ball: game.ball, map: game.map },
    }));
    peer.rtt = this.rtt;
    peer.read = () => this.app.input.bits('any');
    this.st.phase = 'play';
    this.st.game = game;
    this.view = 'play';
    this.playPart();
    this.push(true);
    this.app.startOnline({ game, side: 0, driver: peer, net: this });
  }

  startGuest(raw) {
    const game = cleanGame(raw);
    if (!game) { this.fail(T.online.errors.cheat); return; }
    this.game = game;
    const h = this.host();
    this.oppPid = h?.pr.pid;
    this.oppName = game.cos[0].name;
    this.resetPlay();
    const peer = (this.peer = new RollbackPeer({
      rules: game.rules, seed: game.seed, side: 1, host: false, delay: delayFor(this.rtt),
      meta: { mode: game.mode, online: true, players: game.cos.map((c) => ({ ...c, kind: 'online' })), ball: game.ball, map: game.map },
    }));
    peer.read = () => this.app.input.bits('any');
    peer.rtt = this.rtt || 120;
    this.st.phase = 'play';
    this.view = 'play';
    // the host's presence that brought the match already carries its first step
    if (h && h.pr.g === game.id) { this.lastOppPr = h.pr; peer.receive(h.pr, performance.now()); }
    this.playPart();
    this.push(true);
    this.app.startOnline({ game, side: 1, driver: peer, net: this });
  }

  resetPlay() {
    this.play = {}; this.finPending = null; this.finAt = 0; this.ownEndAt = 0;
    this.guestOn = false; this.lastNeed = 0; this.finished = false; this.lostAt = 0; this.lostWhy = '';
    this.lastOppPr = null; this.pongDue = false; this.away = false; this.oppSeenAt = performance.now(); this.gameSent = false; this.lastH = -1; this.oppBye = false;
    delete this.st.fin; delete this.st.bye; delete this.st.pi; delete this.st.po;
  }

  // this side's part of its presence during a match
  playPart() {
    const peer = this.peer;
    const p = peer.wire();
    p.d = peer.D;
    if (this.role === 'host') {
      // the fingerprint changes every 16 steps: sent for a moment after each change
      const H = peer.refFingerprint();
      if (H && (H[0] !== this.lastH || performance.now() - (this.hAt || 0) < FRESH_MS)) { if (H[0] !== this.lastH) { this.lastH = H[0]; this.hAt = performance.now(); } p.H = H; }
      // the confirmed state while the guest asks for it (its fingerprint differed)
      if (this.lastNeed) p.S = peer.snapshot();
    } else if (peer.need) p.need = 1;
    this.play = p;
    peer.dirty = false;
    this.pongDue = false;
  }

  // a new message of the other player (called when it arrives and once per frame)
  ingest(now) {
    if (this.view !== 'play' || !this.game || !this.peer) return;
    const opp = this.peers().find((x) => !x.me && x.pr.pid === this.oppPid);
    if (!opp || opp.pr === this.lastOppPr) return;
    const pr = (this.lastOppPr = opp.pr);
    this.oppSeenAt = now;
    if (pr.bye === this.game.id) this.oppBye = true;
    if (pr.g === this.game.id) {
      this.peer.receive(pr, now);
      if (this.role === 'host') { this.guestOn = true; this.lastNeed = pr.need ? 1 : 0; }
      else if (pr.fin && !this.finPending) this.finPending = pr.fin;
    }
    // ping of the other side to answer, our ping answered
    if (Array.isArray(pr.pi) && pr.pi.length === 2 && pr.pi[0] !== this.st.po?.[0]) { this.st.po = pr.pi; this.poAt = now; this.pongDue = true; }
    this.measure(pr.po, now);
  }

  // every frame
  frame() {
    if (!this.lobby) return;
    const now = performance.now();
    if (this.view === 'play' && this.game && this.peer) {
      this.ingest(now);
      const peer = this.peer;
      const opp = this.peers().find((x) => !x.me && x.pr.pid === this.oppPid);
      this.watch(opp, now);
      this.result(now);
      if (now - this.pingAt > PING_MS) { this.pingAt = this.piAt = now; this.st.pi = [++this.pingN, Math.round(now)]; this.pongDue = true; }
      // nothing more to say once the match is over and the other player has gone
      if (this.finished && !opp) { if (this.dirty) this.push(); return; }
      const soon = peer.dirty || this.pongDue || (this.role === 'guest' ? (peer.need || 0) !== (this.play.need || 0) : !!this.lastNeed || (this.guestOn && !!this.st.game && !this.gameSent));
      const idle = this.finished || peer.waiting || peer.m.s.tick === this.play.T;
      const wait = soon ? SOON_MS : idle ? IDLE_BEAT_MS : BEAT_MS;
      if (now - this.lastSend >= wait) {
        if (this.role === 'host' && this.guestOn) this.gameSent = true;
        this.playPart();
        this.push(true);
      }
      if (this.dirty) this.push();
    } else {
      // the lobby: measure the round trip, so the first match starts with a fitting input delay
      if (this.view === 'room' && this.opponent() && now - this.pingAt > 1000) { this.pingAt = now; this.st.pi = [++this.pingN, Math.round(now)]; this.push(true); }
      if (this.view === 'room') {
        const o = this.opponent();
        if (o) {
          if (Array.isArray(o.pr.pi) && o.pr.pi.length === 2 && o.pr.pi[0] !== this.st.po?.[0]) { this.st.po = o.pr.pi; this.push(true); }
          this.measure(o.pr.po, now);
        }
      }
      if (this.dirty) this.push();
    }
  }

  measure(pong, now) {
    if (!Array.isArray(pong) || pong.length !== 2 || pong[0] === this.seenPong || pong[0] !== this.pingN) return;
    this.seenPong = pong[0];
    const r = now - pong[1];
    if (r > 0 && r < 10000) {
      this.rtt = this.rtt ? this.rtt * 0.8 + r * 0.2 : r;
      if (this.peer) this.peer.rtt = this.rtt;
    }
  }

  // ---------- the end of a match ----------
  result(now) {
    const peer = this.peer;
    if (this.finished) return;
    if (this.role === 'host') {
      if (peer.over && !this.st.fin) {
        const sum = peer.summary();
        this.st.fin = { sum, w: peer.conf.s.winner };
        this.st.phase = 'end';
        this.finished = true;
        this.playPart();
        this.push(true);
        this.app.finishOnline({ sum, winner: peer.conf.s.winner, replay: peer.replay({ title: `${this.game.cos[0].name} – ${this.game.cos[1].name}` }) });
      }
      return;
    }
    // The guest computed the match from both players' keys itself. The host's result must match it;
    // without an answer from the host the own result counts (the match is decided by the keys).
    if (!peer.over) return;
    if (!this.ownEndAt) this.ownEndAt = now;
    const own = peer.summary();
    const fin = this.finPending ? cleanSummary(this.finPending.sum) : null;
    if (this.finPending && !fin) this.finPending = null;
    const same = !!fin && fin.winner === own.winner && String(fin.score) === String(own.score) && String(fin.sets) === String(own.sets);
    if (fin && !same) { this.finished = true; this.app.finishOnline({ sum: fin, winner: fin.winner, replay: null, unverified: true }); return; }
    if (same || now - this.ownEndAt > FIN_WAIT_MS) {
      this.finished = true;
      this.st.phase = 'end';
      this.app.finishOnline({ sum: own, winner: own.winner, replay: peer.replay({ title: `${this.game.cos[0].name} – ${this.game.cos[1].name}` }) });
    }
  }

  // the other player gone, silent or away: count down, then the one who stayed wins
  watch(opp, now) {
    if (this.finished) return;
    // left on purpose: "bye" in the presence (also when the presence vanished right after it)
    const said = this.oppBye || (!opp && this.lobby?.departed?.().some((x) => x.presence?.pid === this.oppPid && x.presence?.bye === this.game.id));
    if (said) { this.forfeitWin('left'); return; }
    const peer = this.peer;
    const silent = peer.silence(now) > SILENT_MS || (!peer.heardAt && now - this.oppSeenAt > SILENT_MS * 3);
    const away = !!opp && opp.pr.away === 1;
    const meOff = this.lobby?.connected?.() === false || (this.lastOk && now - this.lastOk > 6000 && now - this.lastSend < 1000);
    if (opp && !silent && !away && !meOff) {
      if (this.lostAt) { this.lostAt = 0; this.lostWhy = ''; this.app.toast(T.online.errors.reconnected); this.app.netState?.(''); }
      return;
    }
    const why = meOff ? 'self' : !opp ? 'gone' : away ? 'away' : 'silent';
    if (!this.lostAt) this.lostAt = now;
    this.lostWhy = why;
    const left = Math.max(0, Math.ceil((RECONNECT_MS - (now - this.lostAt)) / 1000));
    this.app.netState?.(T.online.waitFor(why, this.oppName, left));
    if (left > 0) return;
    if (why === 'self') {
      // our own connection is the one that broke: nobody wins
      this.finished = true;
      this.app.netState?.('');
      this.app.abandonOnline(T.online.errors.lostSelf);
      return;
    }
    this.forfeitWin(why === 'gone' ? 'left' : 'lost');
  }

  // the other player left (or did not come back): the one who stayed wins
  forfeitWin(why) {
    if (this.finished || !this.peer) return;
    // the match had already ended on the screen: its result counts, not a win by leaving
    if (this.peer.m.over) {
      this.result(performance.now() + FIN_WAIT_MS + 1);
      if (this.finished) return;
      this.finished = true;
      this.app.netState?.('');
      this.app.abandonOnline(T.online.errors.left);
      return;
    }
    this.finished = true;
    this.app.netState?.('');
    const peer = this.peer, side = this.role === 'host' ? 0 : 1;
    this.app.forfeitOnline?.({ why, sum: peer.summary(), winner: side, replay: peer.replay({ title: `${this.game.cos[0].name} – ${this.game.cos[1].name}` }) });
  }

  // leaving on purpose: the other player learns it at once (before the room is closed)
  async sayBye() {
    if (!this.lobby || !this.game) return;
    this.st.bye = this.game.id;
    this.playPart();
    try { await Promise.race([this.lobby.presence(this.wire()), new Promise((r) => setTimeout(r, 800))]); } catch { /* gone */ }
    // a moment before the seat is freed, so the other side reads the "bye" before the room changes
    await new Promise((r) => setTimeout(r, 250));
  }

  // the page is being closed: send "bye" without waiting (it may not arrive; then the countdown decides)
  byeNow() {
    if (this.view !== 'play' || !this.game || this.finished || !this.lobby) return;
    this.finished = true;
    this.st.bye = this.game.id;
    this.playPart();
    try { this.lobby.presence(this.wire()).catch(() => {}); } catch { /* closing */ }
  }

  // the tab was hidden or shown again: the other player sees "away" and waits
  setAway(on) {
    if (this.view !== 'play' || this.away === !!on) return;
    this.away = !!on;
    this.push(true);
  }

  // after a match: back into the room for a rematch (when the room is still there)
  backToRoom() {
    this.game = null; this.peer = null; this.finished = false; this.lostAt = 0; this.away = false;
    for (const k of ['fin', 'game', 'in', 'pi', 'po', 'bye']) delete this.st[k];
    this.play = {};
    this.st.phase = 'lobby';
    this.st.ready = this.role === 'host' || this.auto;
    this.view = this.lobby ? 'room' : 'hub';
    if (this.lobby) this.push(true);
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

  // Connection quality for the display. A green ping alone says little: what the players feel is
  // how far each side has to guess the other (one-way delay minus input delay), how much that
  // varies, and whether the match had to wait.
  quality() {
    const ms = Math.round(this.rtt || 0);
    const peer = this.peer;
    let q = !ms ? 'ok' : ms < 90 ? 'good' : ms < 180 ? 'ok' : 'bad';
    let note = '';
    if (peer && peer.staleMe.length >= 6) {
      const n = peer.quality();
      const waitsNow = n.waits - (this.waitsSeen ?? n.waits);
      this.waitsSeen = n.waits;
      this.waitsRecent = (this.waitsRecent || 0) * 0.85 + waitsNow;
      // steps the other side is guessed, typical and in bad moments
      const k = n.predict <= 3 && n.predict90 <= 6 && n.jitter <= 5 ? 'good' : n.predict <= 7 && n.predict90 <= 14 ? 'ok' : 'bad';
      const order = { good: 0, ok: 1, bad: 2 };
      if (order[k] > order[q]) q = k;
      if (this.waitsRecent > 1.5) q = 'bad';
      note = n.jitter > 5 ? T.online.quality.jitter : n.predict > 7 ? T.online.quality.late : '';
    }
    return { ms, q, text: ms ? T.online.ping(ms) + (note ? ` · ${note}` : '') : T.online.quality.ok };
  }

  // detailed numbers for the developer display (HUD, when "show frame rate" is on)
  diagnostics() {
    const peer = this.peer;
    if (!peer) return null;
    const n = peer.quality(), d = peer.diag;
    return {
      rtt: Math.round(this.rtt || 0), delay: n.delay, delayThem: Number.isInteger(this.lastOppPr?.d) ? this.lastOppPr.d : null, stale: n.stale, predict: n.predict, predict90: n.predict90, jitter: n.jitter,
      behind: n.behind, waits: d.waits, rollbacks: d.rollbacks, corrections: d.corrections, corrMax: Math.round(d.corrMax), lead: peer.lead === null ? null : Math.round(peer.lead * 10) / 10,
      recvd: d.recvd, sent: d.sent, mismatches: peer.mismatches, role: this.role,
    };
  }

  destroy() {
    for (const id of this.timers) clearTimeout(id);
    clearInterval(this.searchT);
    this.leave(true);
    this.listeners.clear();
  }
}

export const STEP_MS = 1000 / TICK_RATE;
