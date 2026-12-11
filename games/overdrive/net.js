// Live online races through Spielwerk's rooms (shared/backend.js, window.spielwerk). Everything travels in presence:
// lobby settings (host), each player's car and race state, hits and finish times.
// Bots are simulated by the host and mirrored to the guests.
// Every update is downloaded by every player in the room, so updates go out at most 20 times per
// second, and during a race (once everybody has started) without the lobby details nobody reads then.
import { clamp } from './util.js';

const SEND_MS = 45; // about 20 updates per second (every third frame at 60 frames per second)
const HIT_KEEP_MS = 3000; // a hit stays in the presence this long (the others see it within a few updates)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export class Online {
  constructor() {
    this.room = null; this.lobby = null; this.code = ''; this.host = false; this.me = null;
    this.status = 'idle'; // idle | wait | ready | off
    this.listeners = new Set(); this.state = {}; this.hitN = 0; this.lastSend = 0; this.hits = []; this.hitAt = []; this.seenHits = new Map();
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
    this.code = code.toUpperCase(); this.host = host; this.me = me;
    this.lobby = await this.room.join('ox-' + this.code.toLowerCase());
    this.unsub = this.lobby.onPeers(() => this.emit());
    this.state = { v: 1, name: me.name, car: me.car, paint: me.paint, ready: host, role: host ? 'host' : 'guest', phase: 'lobby' };
    await this.push(true);
    this.emit();
  }
  async leave() {
    clearTimeout(this.later); this.later = 0;
    try { this.unsub?.(); await this.lobby?.leave(); } catch { /* gone */ }
    this.lobby = null; this.code = ''; this.host = false; this.unsub = null;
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
    try { await this.lobby.presence(this.wire(now)); } catch (e) { if (e?.code === 'invalid_argument') console.warn('Präsenz zu gross', e.message); }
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
    return this.lobby.peers().filter((p) => p.presence && p.presence.v === 1).map((p) => ({ peer: p.peer, me: p.sameTab, ...p.presence }));
  }
  hostPeer() { return this.peers().find((p) => p.role === 'host') || null; }
  others() { return this.peers().filter((p) => !p.me); }
  myPeer() { return this.lobby?.peers().find((p) => p.sameTab)?.peer || null; }

  // compact race state: position, heading, speed, nitro, progress, lap, finish
  sendCar(car, e) {
    const r = (v, k = 100) => Math.round(v * k) / k;
    this.state.st = [r(car.x), r(car.y), r(car.z), r(car.yaw, 1000), r(car.speed, 10), car.nLevel, car.wreck ? 1 : 0, Math.round(e.progress), e.lap, e.finished ? 1 : 0, e.finished ? Math.round(e.finishT * 1000) : 0];
    this.push();
  }
  sendBots(list) {
    const r = (v, k = 100) => Math.round(v * k) / k;
    this.state.bots = list.map((e) => [r(e.car.x), r(e.car.y), r(e.car.z), r(e.car.yaw, 1000), r(e.car.speed, 10), e.car.nLevel, e.car.wreck ? 1 : 0, Math.round(e.progress), e.lap, e.finished ? 1 : 0]);
  }
  // a hit we caused on someone else (peer label or bot index for the host)
  sendHit(target, dir) {
    this.hitN++;
    this.hits.push({ t: target, n: this.hitN, x: Math.round(dir[0] * 100) / 100, z: Math.round(dir[1] * 100) / 100 });
    this.hitAt.push(performance.now());
    if (this.hits.length > 6) { this.hits.shift(); this.hitAt.shift(); }
    this.push(true);
  }
  // new hits addressed to `target` from any peer
  takeHits(target) {
    const out = [];
    for (const p of this.others()) {
      for (const h of p.hits || []) {
        if (h.t !== target) continue;
        const key = p.peer + ':' + h.n;
        if (this.seenHits.has(key)) continue;
        this.seenHits.set(key, 1); out.push({ from: p.peer, dir: [h.x, h.z] });
      }
    }
    return out;
  }
}

export const decodeState = (st) => st && { x: st[0], y: st[1], z: st[2], yaw: st[3], v: st[4], n: st[5], wreck: !!st[6], progress: st[7], lap: st[8], finished: !!st[9], finishT: (st[10] || 0) / 1000 };
