// Live online races through Spielwerk's rooms (shared/backend.js, window.spielwerk). Everything travels in presence:
// lobby settings (host), each player's car and race state, hits and finish times.
// Bots are simulated by the host and mirrored to the guests.
// Every update is downloaded by every player in the room, so updates go out at most 20 times per
// second, and during a race (once everybody has started) without the lobby details nobody reads then.
//
// Who is host comes from the room itself (seat 0, the one who created it), never from what a
// player says about itself. Everything another player sends is checked on arrival (`cleanPresence`):
// known fields, types and small limits; what does not fit is replaced by a safe value or left out.
import { clamp } from './util.js';
import { TRACKS } from './data/tracks.js';
import { FINISHES, DESIGNS, RIM_STYLES } from './data/cars.js';

const SEND_MS = 45; // about 20 updates per second (every third frame at 60 frames per second)
const HIT_KEEP_MS = 3000; // a hit stays in the presence this long (the others see it within a few updates)
const HITS_PER_S = 4; // more hits from one player within a second are not believed
const SEATS = 8; // players in one room
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const NET_MODES = ['classic', 'elimination', 'knockdown', 'infected'];

// ---------- checking what others send ----------
const TRACK_IDS = new Set(TRACKS.map((t) => t.id));
const FIN = new Set(FINISHES.map((f) => f[0])), DES = new Set(DESIGNS.map((d) => d[0])), RIMS = new Set(RIM_STYLES.map((r) => r[0]));
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const color = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : undefined);
export const cleanText = (s, n = 18) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// the race settings of the host: only known tracks and modes, small numbers
export function cleanCfg(c) {
  if (!c || typeof c !== 'object') return null;
  return {
    trackId: TRACK_IDS.has(c.trackId) ? c.trackId : TRACKS[0].id,
    mode: NET_MODES.includes(c.mode) ? c.mode : 'classic',
    laps: isInt(c.laps, 1, 5) ? c.laps : 2,
    bots: isInt(c.bots, 0, 6) ? c.bots : 3,
    seq: isInt(c.seq, 0, 1e9) ? c.seq : 0,
    seed: isInt(c.seed, 0, 2 ** 32) ? c.seed : 0,
  };
}
// a car in the race: x, y, z, yaw, speed, nitro level, wreck, progress, lap, finished, finish time (ms)
const ST_LIMITS = [[-1e5, 1e5], [-1e5, 1e5], [-1e5, 1e5], [-1e4, 1e4], [-2000, 2000], [0, 10], [0, 1], [-1e3, 1e8], [-1, 99], [0, 1], [0, 3.6e6]];
function cleanState(st, len = 11) {
  if (!Array.isArray(st) || st.length !== len) return null;
  for (let i = 0; i < len; i++) if (!isNum(st[i], ST_LIMITS[i][0], ST_LIMITS[i][1])) return null;
  // a finish needs a finish time of at least ten seconds
  if (len === 11 && st[9] === 1 && st[10] < 10000) return null;
  return st;
}
function cleanPaint(p) {
  if (!p || typeof p !== 'object') return undefined;
  return { c: color(p.c), f: FIN.has(p.f) ? p.f : undefined, d: DES.has(p.d) ? p.d : undefined, a: color(p.a), r: RIMS.has(p.r) ? p.r : undefined, rc: color(p.rc), k: color(p.k) };
}
function cleanHits(h) {
  if (!Array.isArray(h)) return undefined;
  const out = [];
  for (const x of h.slice(-6)) {
    if (!x || typeof x !== 'object' || typeof x.t !== 'string' || x.t.length > 24 || !isInt(x.n, 0, 1e9) || !isNum(x.x, -10, 10) || !isNum(x.z, -10, 10)) continue;
    out.push({ t: x.t, n: x.n, x: x.x, z: x.z });
  }
  return out;
}
// A presence of another player, checked. host: the room says this peer is the host (seat 0).
export function cleanPresence(p, host) {
  if (!p || typeof p !== 'object' || p.v !== 1) return null;
  const o = {
    v: 1, name: cleanText(p.name) || 'Fahrer',
    car: typeof p.car === 'string' && /^[a-z0-9-]{1,24}$/.test(p.car) ? p.car : '',
    ready: p.ready === true, phase: p.phase === 'race' ? 'race' : 'lobby', role: host ? 'host' : 'guest',
  };
  const paint = cleanPaint(p.paint);
  if (paint) o.paint = paint;
  if (host && p.cfg) o.cfg = cleanCfg(p.cfg);
  if (p.st) { const st = cleanState(p.st); if (st) o.st = st; }
  if (host && Array.isArray(p.bots)) o.bots = p.bots.slice(0, 7).map((b) => cleanState(b, 10)).filter(Boolean);
  const hits = cleanHits(p.hits);
  if (hits?.length) o.hits = hits;
  // the sender's time of its car state (ms, its own clock) for the interpolation of the receiver
  if (isInt(p.ts, 0, 1e11)) o.ts = p.ts;
  // the race this player left on purpose (the others end their race with it at once when it was the last one)
  if (isInt(p.bye, 1, 1e9)) o.bye = p.bye;
  return o;
}

export class Online {
  constructor() {
    this.room = null; this.lobby = null; this.code = ''; this.host = false; this.me = null;
    this.status = 'idle'; // idle | wait | ready | off
    this.listeners = new Set(); this.state = {}; this.hitN = 0; this.lastSend = 0; this.hits = []; this.hitAt = []; this.seenHits = new Map();
    this.clean = new WeakMap(); // presence -> checked copy (each arriving update is checked once)
    this.hitLog = new Map(); // peer -> times of hits believed in the last second
  }
  async init() {
    if (this.status !== 'idle') return this.status === 'ready';
    this.status = 'wait';
    try {
      const c = window.spielwerk;
      if (!c || typeof c.use !== 'function') { this.status = 'off'; return false; }
      this.room = await c.use('room');
      this.status = this.room ? 'ready' : 'off';
    } catch { this.status = 'off'; }
    return this.status === 'ready';
  }
  on(f) { this.listeners.add(f); } off(f) { this.listeners.delete(f); }
  emit() { for (const f of [...this.listeners]) { try { f(); } catch (e) { console.warn(e); } } }

  async open(code, host, me) {
    if (!(await this.init())) throw new Error('Online ist hier nicht verfügbar.');
    await this.leave();
    this.host = host; this.me = me;
    // a new room gets a new code when the first one is taken
    for (let i = 0; ; i++) {
      this.code = code.toUpperCase();
      try { this.lobby = await this.room.join('ox-' + this.code.toLowerCase(), { create: host, seats: SEATS, player: me.name }); break; } catch (e) {
        if (host && e?.code === 'exists' && i < 4) { code = newCode(); continue; }
        this.code = '';
        throw new Error(e?.code === 'missing' ? 'Diesen Raum gibt es nicht. Prüf den Code.' : e?.code === 'full' ? 'Der Raum ist voll.' : e?.code === 'banned' ? 'Du bist gerade gesperrt.' : 'Die Verbindung zum Raum kam nicht zustande.');
      }
    }
    this.unsub = this.lobby.onPeers(() => this.emit());
    this.unGone = this.lobby.onGone?.(() => { this.leave().then(() => this.emit()); });
    this.state = { v: 1, name: me.name, car: me.car, paint: me.paint, ready: host, role: host ? 'host' : 'guest', phase: 'lobby' };
    await this.push(true);
    this.emit();
  }
  // leaving a running race on purpose: the others learn it at once, then the room is left
  async bye(seq) {
    if (!this.lobby) return;
    this.state.bye = seq || 1;
    await Promise.race([this.push(true), new Promise((r) => setTimeout(r, 800))]);
    await new Promise((r) => setTimeout(r, 250));
    await this.leave();
  }
  // the page is going away during a race: say "bye" without waiting, then leave
  byeNow(seq) {
    if (!this.lobby) return;
    this.state.bye = seq || 1;
    this.push(true).catch(() => {});
    this.leave().catch(() => {});
  }
  // is this browser connected to the database (false while the connection is lost)
  connected() { try { return this.lobby?.connected?.() !== false && !(this.okAt && performance.now() - this.okAt > 6000 && performance.now() - this.lastSend < 1000); } catch { return true; } }
  // peers that just left, with their last presence (checked)
  departed() {
    try { return (this.lobby?.departed?.() || []).map((x) => ({ peer: x.peer, ...(cleanPresence(x.presence, false) || {}) })); } catch { return []; }
  }
  async leave() {
    clearTimeout(this.later); this.later = 0;
    try { this.unsub?.(); this.unGone?.(); await this.lobby?.leave(); } catch { /* gone */ }
    this.lobby = null; this.code = ''; this.host = false; this.unsub = null; this.unGone = null;
  }
  set(patch) { Object.assign(this.state, patch); return this.push(); }
  async push(force) {
    if (!this.lobby) return;
    const now = performance.now();
    if (!force && now - this.lastSend < SEND_MS) {
      // too soon: goes out with the next frame of a race, or else by itself a moment later (lobby)
      this.dirty = true;
      if (!this.later) this.later = setTimeout(() => { this.later = 0; this.flush(); }, SEND_MS - (now - this.lastSend) + 1);
      return;
    }
    this.lastSend = now; this.dirty = false;
    try { await this.lobby.presence(this.wire(now)); this.okAt = performance.now(); } catch (e) { if (e?.code === 'invalid_argument') console.warn('Präsenz zu gross', e.message); }
  }
  // what goes over the network: during a race, once all others have started (and read the cars and
  // paints at their start), without paint, ready flag and race settings; hits only while they are new
  wire(now) {
    const s = this.state;
    const hits = this.hits.filter((h, i) => now - this.hitAt[i] < HIT_KEEP_MS);
    const o = { ...s, hits };
    if (!hits.length) delete o.hits;
    if (s.phase === 'race' && this.others().every((p) => p.phase === 'race')) { delete o.paint; delete o.ready; delete o.cfg; }
    return o;
  }
  // an update that had to wait goes out as soon as the interval allows (not every frame)
  flush() { if (this.dirty && performance.now() - this.lastSend >= SEND_MS) this.push(true); }
  peers() {
    if (!this.lobby) return [];
    const out = [];
    for (const p of this.lobby.peers()) {
      if (!p.presence) continue;
      let c = this.clean.get(p.presence);
      if (c === undefined) { c = p.sameTab ? { ...p.presence, role: p.host ? 'host' : 'guest' } : cleanPresence(p.presence, !!p.host); this.clean.set(p.presence, c); }
      if (c) out.push({ peer: p.peer, me: p.sameTab, host: !!p.host, ...c });
    }
    return out;
  }
  hostPeer() { return this.peers().find((p) => p.host) || null; }
  others() { return this.peers().filter((p) => !p.me); }
  myPeer() { return this.lobby?.peers().find((p) => p.sameTab)?.peer || null; }

  // compact race state: position, heading, speed, nitro, progress, lap, finish
  sendCar(car, e) {
    const r = (v, k = 100) => Math.round(v * k) / k;
    this.state.st = [r(car.x), r(car.y), r(car.z), r(car.yaw, 1000), r(car.speed, 10), car.nLevel, car.wreck ? 1 : 0, Math.round(e.progress), e.lap, e.finished ? 1 : 0, e.finished ? Math.round(e.finishT * 1000) : 0];
    this.state.ts = Math.round(performance.now());
    this.push();
  }
  sendBots(list) {
    const r = (v, k = 100) => Math.round(v * k) / k;
    this.state.bots = list.map((e) => [r(e.car.x), r(e.car.y), r(e.car.z), r(e.car.yaw, 1000), r(e.car.speed, 10), e.car.nLevel, e.car.wreck ? 1 : 0, Math.round(e.progress), e.lap, e.finished ? 1 : 0]);
  }
  // a hit we caused on someone else (peer label or bot index for the host)
  sendHit(target, dir) {
    this.hitN++;
    this.hits.push({ t: target, n: this.hitN, x: clamp(Math.round(dir[0] * 100) / 100, -10, 10), z: clamp(Math.round(dir[1] * 100) / 100, -10, 10) });
    this.hitAt.push(performance.now());
    if (this.hits.length > 6) { this.hits.shift(); this.hitAt.shift(); }
    this.push(true);
  }
  // new hits addressed to `target` from any peer; a player can not knock others over more often
  // than a few times per second
  takeHits(target) {
    const out = [];
    const now = performance.now();
    for (const p of this.others()) {
      for (const h of p.hits || []) {
        if (h.t !== target) continue;
        const key = p.peer + ':' + h.n;
        if (this.seenHits.has(key)) continue;
        this.seenHits.set(key, 1);
        const log = (this.hitLog.get(p.peer) || []).filter((t) => now - t < 1000);
        if (log.length >= HITS_PER_S) { this.hitLog.set(p.peer, log); continue; }
        log.push(now); this.hitLog.set(p.peer, log);
        out.push({ from: p.peer, dir: [h.x, h.z] });
      }
    }
    if (this.seenHits.size > 2000) this.seenHits = new Map([...this.seenHits].slice(-500));
    return out;
  }
}

export const decodeState = (st) => st && { x: st[0], y: st[1], z: st[2], yaw: st[3], v: st[4], n: st[5], wreck: !!st[6], progress: st[7], lap: st[8], finished: !!st[9], finishT: (st[10] || 0) / 1000 };
