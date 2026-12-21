// Meme Area online: lobbies, matchmaking and the rounds, through the site's party rooms
// (platform.use('party'), shared/backend.js; rules: firebase/database.rules.json, ma/$code).
//
// The host (any player, meta/h) runs the clock: it deals the templates, opens voting, closes it and
// starts the next round. If the host leaves or goes silent, the lowest present player takes over
// (transaction on meta/h, the rules only allow it while the host is gone). Every device computes the
// points itself from the votes (core/scoring.js); nobody can write a score.
//
// No DOM in here: the same code runs in the browser and in the Node tests against the emulator.
import { PROTOCOL, cleanPresence, cleanState, cleanMeta, cleanRound, cleanSub, subToWire, roundKey, roundNum, seatList, seatStr, isPlayerSeat, validCode, cleanCode } from '../core/protocol.js';
import { cleanCfg, cfgToWire, effective, DEFAULTS, PUBLIC_DEFAULTS } from '../core/settings.js';
import { pickRound, roundIds } from '../core/picker.js';
import { scoreRound } from '../core/scoring.js';
import { rng, randomId } from '../core/rng.js';

const GAME = 'ma';
export const TIMING = {
  intro: 3500, // round splash before the editor opens
  voteIntro: 2600, // "Abstimmung!" before the first meme
  grace: 700, // the host waits this long after a deadline
  resultsBase: 8000, resultsPer: 1500, resultsMin: 12000, resultsMax: 30000,
  finalPublic: 45000, // public rooms go back to the lobby by themselves
  heartbeat: 10000, // host heartbeat (meta/hb)
  hostStale: 26000, // a host this silent is replaced (rules: 25 s)
  hostGone: 7000, // a host without presence for this long is replaced
  absentLobby: 30000, absentGame: 90000, // seats without presence are freed after this
  alone: 12000, // a running game with fewer than two players present goes back to the lobby after this
  autoStart: 15000, // public lobbies: countdown once enough players are there
  autoWaitTwo: 40000, // two players wait this long before the countdown starts
  tick: 400,
};

const seatNum = (s) => +s;
const byNum = (a, b) => seatNum(a) - seatNum(b);

export class MemeNet {
  constructor(env) {
    this.env = env;
    this.T = { ...TIMING, ...(env.timing || {}) };
    this.listeners = new Set();
    this.reset();
  }

  reset() {
    this.h = null; // party handle
    this.ann = null; // lobby announcement (public rooms)
    this.view = 'idle'; // idle | busy | room
    this.code = ''; this.seat = ''; this.spectator = false;
    this.meta = cleanMeta(null); this.cfg = cleanCfg(DEFAULTS); this.st = cleanState(null);
    // st: the newest state (the host acts on it at once); shown: the state whose data is loaded (the screens use it)
    this.shown = cleanState(null);
    this.peers = new Map(); // seat -> { pr, k }
    this.known = new Map(); // token -> last presence (names of players who left)
    this.seen = new Map(); // seat -> { k, lastAt } (host: absence)
    this.round = null; // cleaned rnd of the current round
    this.rk = '';
    this.queue = []; // my template queue this round
    this.subs = new Map(); // seat -> sub (from voting on)
    this.results = new Map(); // rk -> { round, score }
    this.myVotes = {}; this.myBuddy = null; this.submitted = null;
    this.used = '';
    this.lastDeal = null;
    this.offs = [];
    this.error = ''; this.notice = '';
    this.hostBusy = false;
    this.startAt = 0;
    this.caughtUp = false; this.stQ = Promise.resolve(); this.mineSeen = false; this.ready = false; this.mySub = null;
    this.xiDone = new Set(); // well-known templates already in the room (host)
    clearInterval(this.timer); this.timer = 0;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what, data) { for (const f of [...this.listeners]) { try { f(what, data); } catch (e) { console.warn(e); } } }
  now() { return this.h ? this.h.serverNow() : Date.now(); }
  get isHost() { return !!this.h && this.meta.h === this.seat && !this.spectator; }
  get inGame() { return this.st.ph !== 'lobby'; }

  // ---------- who is here ----------
  presenceOut() {
    const me = this.env.me();
    return { v: PROTOCOL, n: me.n, c: me.c, av: me.av, l: me.l, rd: !!this.ready, s: this.submitted || '', w: '', t0: this.t0 || 0 };
  }
  async pushPresence() { if (this.h) { try { await this.h.presence(this.presenceOut()); } catch (e) { if (e?.code !== 'gone') console.warn('Meme Area: Präsenz', e?.code || e); } } }

  // players (not spectators) with a valid presence, ordered by seat
  players() { return [...this.peers.entries()].filter(([s]) => isPlayerSeat(s)).sort((a, b) => byNum(a[0], b[0])).map(([seat, x]) => ({ seat, ...x })); }
  spectators() { return [...this.peers.entries()].filter(([s]) => !isPlayerSeat(s)).sort((a, b) => byNum(a[0], b[0])).map(([seat, x]) => ({ seat, ...x })); }
  nameOf(seat, rk) {
    const p = this.peers.get(String(seat));
    if (p) return p.pr.n;
    const tk = rk ? this.results.get(rk)?.round?.tk?.[seat] : null;
    const k = this.known.get(tk);
    return k ? k.n : this.unknownName(seat);
  }
  unknownName(seat) { return this.env.playerName ? this.env.playerName(+seat + 1) : `#${+seat + 1}`; }
  // names of players who are away for a moment survive a reload of the page (session only)
  loadNames() {
    let v = null;
    try { v = this.env.names?.get(this.code); } catch { v = null; }
    if (!v || typeof v !== 'object') return;
    for (const [k, pr] of Object.entries(v)) { const c = cleanPresence(pr); if (c && !this.known.has(k)) this.known.set(k, c); }
  }
  saveNames() { try { this.env.names?.set(this.code, Object.fromEntries([...this.known].slice(-40))); } catch { /* storage blocked */ } }

  // ---------- joining ----------
  async create({ pub = false, cfg = null } = {}) {
    return this.enter(async () => {
      const c = cleanCfg(cfg || (pub ? PUBLIC_DEFAULTS : DEFAULTS), pub ? PUBLIC_DEFAULTS : DEFAULTS);
      this.t0 = Date.now();
      const st = { ph: 'lobby', rk: '', n: 0, N: c.rounds, d: 0, sd: randomId(10), m: c.mode };
      return this.env.party.create(GAME, { pub, max: c.max, spec: c.spec, data: { cfg: cfgToWire(c), st }, player: { name: this.env.me().n, presence: this.presenceOut() } });
    });
  }

  async join(code, { spectator = false, quiet = false } = {}) {
    code = cleanCode(code);
    if (!validCode(code)) { if (!quiet) this.fail('badCode'); return false; }
    return this.enter(() => { this.t0 = Date.now(); return this.env.party.join(GAME, code, { spectator, player: { name: this.env.me().n, presence: this.presenceOut() } }); }, { quiet });
  }

  // after a reload: back into the room of this tab, if there was one
  async resume() {
    const last = this.env.party.lastRoom?.(GAME);
    if (!last || this.h) return false;
    return this.enter(() => this.env.party.join(GAME, last.code, { spectator: +last.seat >= 16, player: { name: this.env.me().n, presence: this.presenceOut() } }), { quiet: true });
  }

  async enter(open, { quiet = false } = {}) {
    if (this.view === 'busy') return false;
    await this.leave(true);
    this.view = 'busy'; this.error = ''; this.notice = '';
    this.emit('view');
    let h;
    try { h = await open(); } catch (e) {
      this.view = 'idle';
      if (!quiet) this.fail(e?.code === 'full' ? 'full' : e?.code === 'missing' ? 'missing' : e?.code === 'kicked' ? 'kicked' : e?.code === 'banned' ? 'banned' : 'conn');
      else this.emit('view');
      return false;
    }
    this.attach(h);
    return true;
  }

  attach(h) {
    this.h = h;
    this.code = h.code; this.seat = String(h.seat); this.spectator = !!h.spectator;
    this.loadNames();
    this.view = 'room';
    const watch = (path, fn) => this.offs.push(h.on(path, fn, () => this.lost('lost')));
    watch('meta', (v) => this.onMeta(v));
    watch('cfg', (v) => { if (v) { this.cfg = cleanCfg(v); this.emit('cfg'); } });
    watch('st', (v) => this.onState(v));
    watch('peers', (v) => this.onPeers(v));
    watch('rx', (v) => this.onReactions(v));
    this.offs.push(h.onGone((why) => this.lost(why)));
    this.timer = setInterval(() => this.tick(), this.T.tick);
    this.emit('view');
  }

  async leave(quiet = false) {
    clearInterval(this.timer); this.timer = 0;
    const h = this.h, ann = this.ann;
    const wasHost = this.isHost;
    const others = this.players().filter((p) => p.seat !== this.seat);
    this.offs.splice(0).forEach((f) => { try { f(); } catch { /* gone */ } });
    if (ann) { try { await ann.leave(); } catch { /* gone */ } }
    if (h) {
      // the host hands the room over, or closes it when nobody else plays in it
      if (wasHost && others.length) { try { await h.set('meta/h', others[0].seat); } catch { /* the others take over by themselves */ } }
      try { await h.leave({ close: wasHost && !others.length }); } catch { /* gone */ }
    }
    this.reset();
    if (!quiet) this.emit('view');
  }

  lost(why) {
    if (!this.h) return;
    const code = this.code, spectator = this.spectator;
    this.offs.splice(0).forEach((f) => { try { f(); } catch { /* gone */ } });
    clearInterval(this.timer);
    const h = this.h;
    this.h = null;
    // maybe only the seat was lost (a long absence): try once to come back in
    (async () => {
      let kicked = false;
      try { kicked = (await h.get(`kick/${h.token}`)) === true; } catch { kicked = false; }
      try { await h.leave(); } catch { /* gone */ }
      this.reset();
      if (kicked) { this.fail('kicked'); return; }
      if (why !== 'closed' && await this.join(code, { spectator })) { this.notice = 'rejoined'; this.emit('notice'); return; }
      this.fail('roomGone');
    })();
  }

  fail(code) { this.error = code; this.emit('error', code); this.emit('view'); }

  // ---------- incoming ----------
  onMeta(v) {
    if (!v) { this.lost('closed'); return; }
    const m = cleanMeta(v);
    const hostChanged = m.h !== this.meta.h;
    this.meta = m;
    if (hostChanged) { this.emit('host', m.h); if (this.isHost) this.becameHost(); }
    this.emit('meta');
  }

  onPeers(v) {
    const next = new Map();
    const now = Date.now();
    for (const [seat, e] of Object.entries(v || {})) {
      if (typeof e?.p !== 'string' || e.p.length > 600) continue;
      let pr = null;
      try { pr = cleanPresence(JSON.parse(e.p)); } catch { pr = null; }
      if (!pr) continue;
      const k = typeof e.k === 'string' ? e.k : '';
      next.set(String(seat), { pr, k });
      if (k) this.known.set(k, pr);
      this.seen.set(String(seat), { k, lastAt: now, gone: 0 });
    }
    for (const [seat, s] of this.seen) if (!next.has(seat) && !s.gone) s.gone = now;
    this.saveNames();
    const joined = [...next.keys()].filter((s) => !this.peers.has(s));
    const left = [...this.peers.keys()].filter((s) => !next.has(s));
    this.peers = next;
    // my own entry vanished while I did not leave: the host freed or removed my seat
    if (this.h && !next.has(this.seat) && v !== undefined && this.view === 'room' && this.mineSeen) this.checkMine();
    if (next.has(this.seat)) this.mineSeen = true;
    this.emit('peers', { joined, left });
  }

  async checkMine() {
    const h = this.h;
    if (!h || this.checking) return;
    this.checking = true;
    try {
      try { if ((await h.get(`kick/${h.token}`)) === true) { this.lost('kicked'); return; } } catch { /* not readable */ }
      // a short loss of connection removes the presence too; the backend writes it again. If that
      // does not happen in a few seconds, write it once more; a refusal means the seat is gone.
      await new Promise((r) => setTimeout(r, 3000));
      if (this.h !== h || this.peers.has(this.seat)) return;
      try { await h.again(); } catch { this.lost('lost'); }
    } finally { this.checking = false; }
  }

  onReactions(v) {
    const last = this.rxSeen || (this.rxSeen = {});
    for (const [seat, r] of Object.entries(v || {})) {
      const t = +r?.t || 0;
      if (!Number.isInteger(r?.e) || r.e < 0 || r.e > 7) continue;
      if (last[seat] && last[seat] >= t) continue;
      const first = last[seat] === undefined;
      last[seat] = t;
      if (!first || this.now() - t < 4000) this.emit('reaction', { seat, e: r.e });
    }
  }

  onState(v) {
    // one state change after the other: a fast host must not overtake a slow read
    this.stQ = this.stQ.then(() => this.applyState(v)).catch((e) => console.warn('Meme Area: Zustand', e));
  }

  async applyState(v) {
    if (!this.h) return;
    if (!v) { this.lost('closed'); return; }
    const prev = this.shown;
    const st = cleanState(v);
    this.st = st;
    const newRound = st.rk && st.rk !== prev.rk;
    if (st.ph === 'lobby') {
      this.used = '';
      this.lastDeal = null;
      if (prev.ph !== 'lobby') { this.round = null; this.rk = ''; this.queue = []; this.subs.clear(); this.results.clear(); this.submitted = null; this.mySub = null; this.ready = false; this.pushPresence(); }
      this.shown = st;
      this.emit('state', { prev });
      return;
    }
    // came in while a game was running: the finished rounds first
    if (!this.caughtUp) { this.caughtUp = true; await this.catchUp(st); }
    if (newRound || (st.ph === 'create' && this.rk !== st.rk)) await this.enterRound(st);
    // enterRound clears subs. When reconnecting straight into results, restore the
    // submitted media IDs and layers afterwards, just as on the way into voting.
    if ((st.ph === 'vote' && (prev.ph !== 'vote' || newRound)) ||
        (['results', 'final'].includes(st.ph) && st.rk && !this.subs.size)) await this.enterVote(st);
    if ((st.ph === 'results' || st.ph === 'final') && st.rk && !this.results.has(st.rk)) await this.loadResults(st.rk);
    if (st.ph === 'final') await this.loadAllResults(st);
    this.shown = st;
    this.emit('state', { prev });
  }

  async catchUp(st) {
    const n = roundNum(st.rk);
    const done = st.ph === 'results' || st.ph === 'final' ? n : n - 1;
    for (let i = 1; i <= done; i++) await this.loadResults(roundKey(i));
  }

  async enterRound(st) {
    const h = this.h;
    if (!h) return;
    this.rk = st.rk;
    this.queue = []; this.subs = new Map(); this.myVotes = {}; this.myBuddy = null; this.submitted = null; this.mySub = null;
    let rnd = null, q = null;
    try { [rnd, q] = await Promise.all([h.get(`rnd/${st.rk}`), this.spectator ? null : h.get(`as/${st.rk}/${this.seat}`)]); } catch (e) { console.warn('Meme Area: Runde', e?.code || e); }
    this.round = cleanRound(rnd);
    this.round.tk = rnd?.tk && typeof rnd.tk === 'object' ? rnd.tk : {};
    this.queue = Array.isArray(q) ? q.filter((x) => typeof x === 'string') : q && typeof q === 'object' ? Object.keys(q).sort((a, b) => a - b).map((k) => q[k]).filter((x) => typeof x === 'string') : [];
    // the own meme of this round, if it was sent before a reload
    if (!this.spectator && this.round.pl.includes(this.seat)) {
      try { const mine = cleanSub(await h.get(`sub/${st.rk}/${this.seat}`)); if (mine) { this.submitted = st.rk; this.mySub = mine; } } catch { /* not there */ }
    }
    this.pushPresence();
    this.emit('round');
  }

  get playing() { return !this.spectator && !!this.round && this.round.pl.includes(this.seat); }

  async enterVote(st) {
    const h = this.h;
    if (!h) return;
    let rnd = null, subs = null;
    try { [rnd, subs] = await Promise.all([h.get(`rnd/${st.rk}`), h.get(`sub/${st.rk}`)]); } catch (e) { console.warn('Meme Area: Abstimmung', e?.code || e); }
    if (!this.round || this.rk !== st.rk) { this.rk = st.rk; }
    this.round = cleanRound(rnd);
    this.round.tk = rnd?.tk && typeof rnd.tk === 'object' ? rnd.tk : {};
    this.subs = new Map();
    for (const seat of this.round.ord) { const s = cleanSub(subs?.[seat]); if (s) this.subs.set(seat, s); }
    this.emit('vote');
  }

  async loadResults(rk) {
    const h = this.h;
    if (!h || this.results.has(rk)) return;
    let rnd, votes, bud;
    try { [rnd, votes, bud] = await Promise.all([h.get(`rnd/${rk}`), h.get(`vote/${rk}`), h.get(`bud/${rk}`)]); } catch (e) { console.warn('Meme Area: Ergebnis', rk, e?.code || e); return; }
    if (!rnd) return;
    const round = cleanRound(rnd);
    round.tk = rnd?.tk && typeof rnd.tk === 'object' ? rnd.tk : {};
    const vv = {};
    for (const [k, m] of Object.entries(votes || {})) {
      vv[k] = {};
      for (const [s, x] of Object.entries(m || {})) if (x === 1 || x === 0 || x === -1) vv[k][s] = x;
    }
    const bb = {};
    for (const [s, k] of Object.entries(bud || {})) if (typeof k === 'string' && /^\d{1,2}$/.test(k)) bb[s] = k;
    const score = scoreRound({ ord: round.ord, pl: round.pl, votes: vv, bud: bb, budOn: round.bd });
    this.results.set(rk, { round, score, votes: vv, bud: bb });
    this.emit('results', rk);
  }

  async loadAllResults(st) {
    for (let i = 1; i <= roundNum(st.rk); i++) await this.loadResults(roundKey(i));
  }

  // totals per player over all finished rounds, keyed by the seat's token (a seat can change hands)
  totals() {
    const t = new Map();
    for (const [rk, r] of [...this.results.entries()].sort((a, b) => roundNum(a[0]) - roundNum(b[0]))) {
      for (const [seat, p] of Object.entries(r.score.players)) {
        const k = r.round.tk?.[seat] || `seat${seat}`;
        const row = t.get(k) || { key: k, seat, total: 0, rounds: [], name: '' };
        row.total += p.total;
        row.seat = seat;
        row.rounds.push({ rk, ...p });
        t.set(k, row);
      }
    }
    for (const row of t.values()) {
      const live = this.peers.get(row.seat);
      row.here = !!live && (!live.k || live.k === row.key || row.key.startsWith('seat'));
      row.name = row.here ? live.pr.n : this.known.get(row.key)?.n || this.unknownName(row.seat);
      row.pr = row.here ? live.pr : this.known.get(row.key) || null;
      row.me = row.here && row.seat === this.seat;
    }
    return [...t.values()];
  }

  // ---------- actions of every player ----------
  setReady(on) { this.ready = !!on; this.pushPresence(); this.emit('peers', {}); }

  // tplIndex: index in my queue; layers: editor layers; layouts: [{ lines, s }] from the renderer
  async submit(tplIndex, layers, layouts) {
    const h = this.h;
    if (!h || !this.playing || this.st.ph !== 'create') return false;
    const t = this.queue[tplIndex];
    if (!t) return false;
    const wire = subToWire(t, tplIndex, layers, layouts);
    if (!Object.keys(wire.L).length) return false;
    try { await h.set(`sub/${this.rk}/${this.seat}`, wire); } catch (e) { console.warn('Meme Area: Meme nicht gesendet', e?.code || e); this.emit('error', 'submit'); return false; }
    this.submitted = this.rk;
    this.mySub = cleanSub(wire);
    this.pushPresence();
    this.emit('submitted');
    return true;
  }

  async vote(k, v) {
    const h = this.h;
    const seat = this.round?.ord?.[k];
    if (!h || !this.playing || this.st.ph !== 'vote' || seat === undefined || seat === this.seat) return false;
    const prev = this.myVotes[k];
    this.myVotes[k] = v;
    this.emit('myvote', k);
    try { await h.set(`vote/${this.rk}/${k}/${this.seat}`, v); return true; } catch (e) {
      this.myVotes[k] = prev;
      this.emit('myvote', k);
      if (e?.code !== 'permission_denied') console.warn('Meme Area: Stimme', e?.code || e);
      return false;
    }
  }

  async buddy(k) {
    const h = this.h;
    const seat = this.round?.ord?.[k];
    if (!h || !this.playing || !this.round.bd || this.myBuddy !== null || this.st.ph !== 'vote' || seat === undefined || seat === this.seat) return false;
    this.myBuddy = k;
    this.emit('myvote', k);
    try { await h.set(`bud/${this.rk}/${this.seat}`, String(k)); return true; } catch { this.myBuddy = null; this.emit('myvote', k); return false; }
  }

  async react(e) {
    const h = this.h;
    if (!h || !Number.isInteger(e) || e < 0 || e > 7) return;
    const now = Date.now();
    if (now - (this.lastRx || 0) < 1100) return;
    this.lastRx = now;
    try { await h.set(`rx/${this.seat}`, { e, t: h.ts }); } catch { /* too fast */ }
  }

  // ---------- host: settings and moderation ----------
  async setCfg(patch) {
    if (!this.isHost || this.inGame) return false;
    const c = cleanCfg({ ...this.cfg, ...patch });
    const up = { cfg: cfgToWire(c) };
    const seats = this.env.seatsString(Math.max(c.max, this.players().length), c.spec, true);
    if (seats !== this.meta.s) up['meta/s'] = seats;
    up['st/N'] = c.rounds; up['st/m'] = c.mode;
    try { await this.h.update(up); return true; } catch (e) { console.warn('Meme Area: Einstellungen', e?.code || e); this.emit('error', 'cfg'); return false; }
  }

  async kick(seat) {
    const p = this.peers.get(String(seat));
    if (!this.isHost || !p?.k || String(seat) === this.seat) return false;
    try { await this.h.update({ [`kick/${p.k}`]: true, [`seat/${seat}`]: null, [`peers/${seat}`]: null }); return true; } catch (e) { console.warn('Meme Area: entfernen', e?.code || e); return false; }
  }

  async makeHost(seat) {
    if (!this.isHost || !isPlayerSeat(seat) || !this.peers.has(String(seat))) return false;
    try { await this.h.set('meta/h', String(seat)); return true; } catch { return false; }
  }

  // ---------- the host runs the clock ----------
  async start() {
    if (!this.isHost || this.inGame) return false;
    const n = this.players().length;
    if (n < 2) { this.emit('error', 'few'); return false; }
    return this.startRound(1);
  }

  async next() {
    if (!this.isHost) return false;
    if (this.st.ph === 'results') return this.afterResults();
    if (this.st.ph === 'final') return this.backToLobby();
    return false;
  }

  async backToLobby(msg = '') {
    if (!this.isHost) return false;
    try {
      await this.h.update({
        st: { ph: 'lobby', rk: '', n: 0, N: this.cfg.rounds, d: 0, sd: randomId(10), m: this.cfg.mode, msg },
        as: null, sub: null, rnd: null, vote: null, bud: null, used: null, xi: null,
        'meta/s': this.env.seatsString(Math.max(this.cfg.max, this.players().length), this.cfg.spec, true),
      });
      this.used = '';
      this.xiDone.clear();
      return true;
    } catch (e) { console.warn('Meme Area: zurück zur Lobby', e?.code || e); return false; }
  }

  // ---------- well-known templates ----------
  // Only an admin who hosts a private lobby can deal them; the rules check the same (cfg/xt, xi).
  extAllowed() { return this.isHost && !this.meta.pub && this.cfg.xt > 0 && !!this.env.ext?.allowed?.(); }
  // the pictures of the dealt well-known templates go into the room, before the round starts
  async putExt(as) {
    const want = [...new Set(Object.values(as).flat().filter((id) => id.startsWith('x_')))].filter((id) => !this.xiDone.has(id));
    const failed = new Set();
    for (let i = 0; i < want.length; i += 4) {
      await Promise.all(want.slice(i, i + 4).map(async (id) => {
        try {
          const p = await this.env.ext.load(id);
          if (!p) throw new Error('missing');
          await this.h.set(`xi/${id}`, p);
          this.xiDone.add(id);
        } catch (e) { failed.add(id); console.warn('Meme Area: bekanntes Template', id, e?.code || e); }
      }));
    }
    return failed.size === 0;
  }
  // every device: the picture of a well-known template from the room
  async loadExt(id) {
    for (let i = 0; i < 3 && this.h; i++) {
      try { const v = await this.h.get(`xi/${id}`); if (v && typeof v.d === 'string') return v; } catch { /* again */ }
      await new Promise((r) => setTimeout(r, 700));
    }
    return null;
  }

  becameHost() {
    this.used = '';
    this.lastDeal = null;
    this.hostSince = Date.now();
    this.lastBeat = 0;
    this.emit('host', this.seat);
  }

  async startRound(n) {
    const h = this.h;
    const present = this.players().map((p) => p.seat);
    if (present.length < 2) { await this.backToLobby('few'); return false; }
    const rk = roundKey(n);
    const eff = effective(this.cfg, present.length);
    if (this.T.ct) eff.ct = this.T.ct; // tests only
    eff.xt = this.extAllowed() ? this.cfg.xt : 0;
    let catalog = this.env.catalog();
    if (eff.xt) { try { catalog = catalog.concat(await this.env.ext.list()); } catch { eff.xt = 0; } }
    const perSeat = 1 + (eff.same ? 0 : eff.rr);
    let used = this.used;
    let previous = this.lastDeal?.n === n - 1 ? this.lastDeal.as : null;
    if (n > 1 && !previous) {
      try { [used, previous] = await Promise.all([h.get('used'), h.get(`as/${roundKey(n - 1)}`)]); }
      catch { this.emit('error', 'start'); return false; }
    }
    const usedList = used ? used.split(',') : [];
    const sd = this.st.sd || randomId(10);
    const deal = () => pickRound({ catalog, eff, seats: present, perSeat, used: usedList, previous, recent: this.env.recent?.() || [], seed: `${sd}:${rk}` });
    let pick = deal();
    if (!pick.empty && eff.xt && !await this.putExt(pick.as)) {
      // Retry on the host only, within the same categories and mode, before publishing any IDs.
      catalog = catalog.filter((t) => !t.x || this.xiDone.has(t.id));
      pick = deal();
    }
    if (pick.empty) { await this.backToLobby('empty'); return false; }
    const ids = roundIds(pick.as);
    const nextUsed = pick.nextUsed.slice(-1500).join(',');
    const up = {
      st: { ph: 'create', rk, n, N: this.cfg.rounds, d: this.now() + this.T.intro + eff.ct * 1000, sd, m: this.cfg.mode, msg: '' },
      [`rnd/${rk}/pl`]: seatStr(present.sort(byNum)), [`rnd/${rk}/rr`]: perSeat - 1, [`rnd/${rk}/ct`]: eff.ct,
      used: nextUsed.length <= 20000 ? nextUsed : nextUsed.slice(-20000).replace(/^[^,]*,/, ''),
    };
    for (const s of present) {
      const tk = this.peers.get(s)?.k;
      if (tk) up[`rnd/${rk}/tk/${s}`] = tk;
      pick.as[s].forEach((id, k) => { up[`as/${rk}/${s}/${k}`] = id; });
    }
    if (n === 1) { const seats = this.env.seatsString(this.cfg.max, this.cfg.spec, this.cfg.late); if (seats !== this.meta.s) up['meta/s'] = seats; }
    try { await h.update(up); } catch (e) { console.warn('Meme Area: Runde nicht gestartet', e?.code || e); this.emit('error', 'start'); return false; }
    this.used = up.used;
    this.lastDeal = { n, as: pick.as };
    this.env.remember?.(ids);
    // the memes of the round before are no longer needed (their votes stay for the points)
    if (n > 1) h.update({ [`sub/${roundKey(n - 1)}`]: null, [`as/${roundKey(n - 1)}`]: null }).catch(() => {});
    return true;
  }

  async openVoting() {
    const h = this.h, st = this.st, rk = st.rk;
    let subs = null, rnd = null;
    try { [subs, rnd] = await Promise.all([h.get(`sub/${rk}`), h.get(`rnd/${rk}`)]); } catch (e) { console.warn('Meme Area: Memes lesen', e?.code || e); return false; }
    const round = cleanRound(rnd);
    if (round.ord.length) {
      // voting was already opened by a host before (change of host in between)
      return h.update({ st: { ...this.stWire(), ph: 'vote', d: round.win[round.win.length - 1].b + 600 } }).then(() => true, () => false);
    }
    const valid = round.pl.filter((s) => cleanSub(subs?.[s]));
    if (!valid.length) {
      return h.update({ st: { ...this.stWire(), ph: 'results', d: this.now() + this.T.resultsMin } }).then(() => true, () => false);
    }
    const r = rng(`${st.sd}:${rk}:order`);
    const ord = r.shuffle(valid);
    const eff = effective(this.cfg, round.pl.length, ord.length);
    const L = this.T.voteSlot || Math.round(eff.vt * 1000); // voteSlot: tests only
    const t0 = this.now() + this.T.voteIntro;
    const up = { [`rnd/${rk}/bd`]: eff.bud && round.pl.length >= 3, [`rnd/${rk}/vt`]: eff.vt };
    ord.forEach((s, k) => {
      up[`rnd/${rk}/ord/${k}`] = s;
      up[`rnd/${rk}/win/${k}`] = { a: t0 + k * L, b: t0 + (k + 1) * L };
    });
    up.st = { ...this.stWire(), ph: 'vote', d: t0 + ord.length * L + 600 };
    try { await h.update(up); return true; } catch (e) { console.warn('Meme Area: Abstimmung nicht gestartet', e?.code || e); return false; }
  }

  stWire() { const s = this.st; return { ph: s.ph, rk: s.rk, n: s.n, N: s.N, d: s.d, sd: s.sd || 'x', m: s.m || 'normal', msg: '' }; }

  async afterResults() {
    if (this.st.n >= this.st.N) {
      const d = this.now() + (this.meta.pub ? this.T.finalPublic : 3600e3);
      try { await this.h.update({ st: { ...this.stWire(), ph: 'final', d } }); return true; } catch { return false; }
    }
    return this.startRound(this.st.n + 1);
  }

  async tick() {
    const h = this.h;
    if (!h || this.view !== 'room') return;
    const now = this.now();
    // ---------- everybody: is the host still there? ----------
    if (!this.isHost && !this.spectator) {
      const host = this.meta.h;
      const hostHere = this.peers.has(host);
      const goneFor = hostHere ? 0 : Date.now() - (this.seen.get(host)?.gone || this.hostMissingSince || (this.hostMissingSince = Date.now()));
      if (hostHere) this.hostMissingSince = 0;
      const silent = this.meta.hb && now - this.meta.hb > this.T.hostStale;
      if ((goneFor > this.T.hostGone || silent) && !this.claiming) {
        // the lowest present player seat takes over (the others wait a little longer)
        const order = this.players().map((p) => p.seat).filter((s) => s !== host);
        const myPos = order.indexOf(this.seat);
        if (myPos >= 0 && (goneFor > this.T.hostGone + myPos * 2500 || (silent && now - this.meta.hb > this.T.hostStale + myPos * 2500))) {
          this.claiming = true;
          try {
            const r = await h.tx('meta/h', (cur) => (cur === host ? this.seat : undefined));
            if (r.committed && r.value === this.seat) { this.meta.h = this.seat; this.becameHost(); }
          } catch { /* someone else was faster, or the host is back */ }
          setTimeout(() => { this.claiming = false; }, 3000);
        }
      }
    }
    if (!this.isHost || this.hostBusy) return;
    this.hostBusy = true;
    try { await this.hostTick(now); } catch (e) { console.warn('Meme Area: Host', e?.code || e); } finally { this.hostBusy = false; }
  }

  async hostTick(now) {
    const h = this.h, T = this.T, st = this.st;
    // a host who is not an admin switches the well-known templates off (they would not come anyway)
    if (st.ph === 'lobby' && this.cfg.xt > 0 && this.env.ext?.denied?.() && !this.xtOff) { this.xtOff = true; this.setCfg({ xt: 0 }).finally(() => { this.xtOff = false; }); }
    // heartbeat and the room's life time
    if (Date.now() - (this.lastBeat || 0) > T.heartbeat) {
      this.lastBeat = Date.now();
      h.set('meta/hb', h.ts).catch(() => {});
      if (this.meta.x - now < 2 * 3600e3) h.set('meta/x', now + 3 * 3600e3).catch(() => {});
    }
    // seats that stay empty are freed (someone closed the tab without leaving)
    const limit = st.ph === 'lobby' ? T.absentLobby : T.absentGame;
    for (const [seat, s] of this.seen) {
      if (seat === this.seat || this.peers.has(seat) || !s.gone || Date.now() - s.gone < limit) continue;
      this.seen.delete(seat);
      const up = { [`seat/${seat}`]: null };
      if (s.k) up[`tok/${s.k}`] = null;
      h.update(up).catch(() => {});
    }
    await this.announce();
    const players = this.players().length;
    if (this.meta.n !== players && Date.now() - (this.lastN || 0) > 1500) { this.lastN = Date.now(); h.set('meta/n', players).catch(() => {}); }
    // Everybody else left during a game: one player can not play alone. After a short wait (someone
    // may only have lost the connection for a moment) the room goes back to the lobby with a
    // message. Single players who leave do not end the game for the others.
    if (['create', 'reveal', 'vote', 'results'].includes(st.ph) && players < 2) {
      if (!this.aloneSince) this.aloneSince = Date.now();
      if (Date.now() - this.aloneSince > T.alone) { this.aloneSince = 0; await this.backToLobby('few'); return; }
    } else this.aloneSince = 0;
    switch (st.ph) {
      case 'lobby': {
        if (!this.meta.pub) break;
        if (players <= 1) this.mergeCheck().catch(() => {});
        // public rooms start by themselves: three players, or two that waited a while
        const enough = players >= 3 || (players >= 2 && Date.now() - (this.twoSince ||= Date.now()) > T.autoWaitTwo);
        if (players < 2) this.twoSince = 0;
        if (enough && !st.d) await h.update({ 'st/d': now + T.autoStart, 'st/msg': 'auto' }).catch(() => {});
        else if (!enough && st.d) await h.update({ 'st/d': 0, 'st/msg': '' }).catch(() => {});
        else if (enough && st.d && now >= st.d) await this.startRound(1);
        break;
      }
      case 'create': {
        const pl = this.round?.pl || [];
        const sent = pl.filter((s) => this.peers.get(s)?.pr.s === st.rk).length;
        const present = pl.filter((s) => this.peers.has(s)).length;
        const allIn = present > 0 && sent >= present && now > st.d - (this.cfgCt() * 1000) + T.intro + 2000;
        if (now >= st.d + T.grace || allIn) {
          await h.update({ st: { ...this.stWire(), ph: 'reveal' } });
        }
        break;
      }
      case 'reveal':
        if (!this.revealAt || this.revealAt.rk !== st.rk) this.revealAt = { rk: st.rk, at: Date.now() };
        if (Date.now() - this.revealAt.at > 500) await this.openVoting();
        break;
      case 'vote':
        if (now >= st.d) {
          const memes = this.round?.ord?.length || 0;
          const d = now + Math.max(T.resultsMin, Math.min(T.resultsMax, T.resultsBase + T.resultsPer * memes));
          await h.update({ st: { ...this.stWire(), ph: 'results', d } });
        }
        break;
      case 'results':
        if (now >= st.d && !this.cfg.lead) await this.afterResults();
        break;
      case 'final':
        if (this.meta.pub && now >= st.d) await this.backToLobby();
        break;
      default:
    }
  }

  cfgCt() { return this.round?.ct || effective(this.cfg, 2).ct; }

  // public rooms are listed in lobby/ma while they have room for more
  async announce() {
    if (!this.meta.pub || !this.env.announce) return;
    const n = this.players().length;
    const open = n < this.cfg.max && (this.st.ph === 'lobby' || this.cfg.late);
    if (!open) { if (this.ann) { const a = this.ann; this.ann = null; a.leave().catch(() => {}); } return; }
    if (!this.ann) {
      if (this.annBusy) return;
      this.annBusy = true;
      const h = this.h;
      let a = null;
      try { a = await this.env.announce(); } catch { a = null; } finally { this.annBusy = false; }
      // left the room or lost the host role in the meantime: take the new entry back at once
      if (a && (this.h !== h || !this.isHost || this.ann)) { a.leave().catch(() => {}); return; }
      this.ann = a;
      if (!this.ann) return;
    }
    const me = this.env.me();
    const p = { v: PROTOCOL, c: this.code, n, m: this.cfg.max, ph: this.st.ph, l: me.l, md: this.cfg.mode, t: this.meta.c || 0, late: this.cfg.late };
    try { await this.ann.presence(p); } catch { /* next time */ }
  }

  // ---------- matchmaking ----------
  // Joins the fullest open public room in the player's language, or opens a new one.
  async quick() {
    if (this.view === 'busy') return false;
    this.view = 'busy'; this.error = '';
    this.emit('view');
    let rooms = [];
    try { rooms = await this.env.party.rooms(GAME); } catch { rooms = []; }
    this.view = 'idle';
    const lang = this.env.me().l;
    const list = rooms.map((r) => r.p).filter((p) => p.v === PROTOCOL && validCode(p.c) && Number.isInteger(p.n) && Number.isInteger(p.m) && p.n < p.m && (p.ph === 'lobby' || p.late))
      .sort((a, b) => (b.l === lang) - (a.l === lang) || (b.ph === 'lobby') - (a.ph === 'lobby') || b.n - a.n || a.t - b.t);
    for (const p of list.slice(0, 5)) {
      if (await this.join(p.c, { quiet: true })) return true;
    }
    return this.create({ pub: true });
  }

  // a public room with only this player: move to an older open room when one appears
  async mergeCheck() {
    if (!this.isHost || !this.meta.pub || this.st.ph !== 'lobby' || this.players().length > 1) return;
    if (Date.now() - (this.lastMerge || 0) < 5000) return;
    this.lastMerge = Date.now();
    let rooms = [];
    try { rooms = await this.env.party.rooms(GAME); } catch { return; }
    const lang = this.env.me().l;
    const other = rooms.map((r) => r.p).find((p) => p.v === PROTOCOL && p.c !== this.code && validCode(p.c) && p.ph === 'lobby' && p.n >= 1 && p.n < p.m && p.l === lang && (p.n > 1 || p.t < (this.meta.c || 0)));
    if (other) await this.join(other.c);
  }
}

export { seatList, roundNum, roundKey };
