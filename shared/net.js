// Player profile (this browser) and the shared leaderboard every game on the site uses.
//
// Each player with an account (confirmed e-mail) owns one public document `board/<player id>`. The
// player id is random; which account it belongs to is private (pids/, owners/), so the public list
// carries no account id. Fields: name, racing times (`times`), the best shooter run (`fw`) and daily
// shooter missions (`fwd`), the climb (`up`; `jr`: old jump and run levels), Factory Tycoon (`ft`),
// Aircraft Assembly (`aa`), Pinball per machine (`pb`), Bridge Engineer (`be`), Rope Physics (`rp`),
// PC Store (`ps`), Overdrive X (`ox`, time trials `oxt`, daily challenge `oxd`), the flag quiz
// (`fq`) and Wabbelball (`wb`). `lk` names the entry of a list (track, day, machine) that a write
// changes; the rules check exactly that entry (firebase/firestore.rules).
//   Shared Polyrush tracks live in `tracks/`, loaded only when the racing game asks for them.
//   Thumbs up/down: only the sum per game is public (stats/likes); the own vote is private (votes/).
//   The values are reported by the games themselves. Without an own server nobody can replay a
//   run, so they count as "self-reported": the rules only keep them in sensible ranges.
// Entries of the old list (`lb/<account>`, before this change) are still shown and moved over to the
// new one by their owner (or by the site owner, admin page).
import { platform, account, moderation } from './backend.js';

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

// ---------- names the owner blocked ----------
// The list comes from site/config (portal). A blocked name is shown as "Spieler" everywhere, can not
// be chosen again, and the database rules refuse it as well.
let blocked = new Set();
const norm = (s) => cleanName(s).toLowerCase();
export function setBlockedNames(text) {
  blocked = new Set(String(text || '').split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean));
}
export const nameBlocked = (s) => !!s && blocked.has(norm(s));
export const shownName = (s, fallback = 'Spieler') => { const n = cleanName(s); return n && !nameBlocked(n) ? n : fallback; };

const PKEY = 'spielwerk.profile';

export const profile = {
  name: '',
  listeners: new Set(),
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(PKEY) || 'null');
      this.name = raw && typeof raw === 'object' ? cleanName(raw.name) : '';
      if (!this.name) {
        // the racing game kept the name on its own before the site existed
        const old = JSON.parse(localStorage.getItem('polyrush.v1') || 'null');
        if (old && old.name) this.name = cleanName(old.name);
      }
    } catch { /* storage blocked */ }
    return this;
  },
  // returns true when the name is set; false with `profile.reason` when not
  setName(v) {
    v = cleanName(v);
    this.reason = '';
    if (!v) { this.reason = 'empty'; return false; }
    if (nameBlocked(v)) { this.reason = 'blocked'; return false; }
    if (v === this.name) return true;
    this.name = v;
    try { localStorage.setItem(PKEY, JSON.stringify({ name: v })); } catch { /* storage blocked */ }
    lb.setName(v);
    for (const fn of this.listeners) fn(v);
    return true;
  },
  on(fn) { this.listeners.add(fn); },
  off(fn) { this.listeners.delete(fn); },
};

// Day in Swiss time, for daily lists.
function today() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); }
}
const dayKey = (iso) => 'd' + iso.replace(/-/g, '');
// daily entries older than this many days are removed when a new one is written
const KEEP_DAYS = 14;
function oldDays(map, keep = KEEP_DAYS) {
  if (!map || typeof map !== 'object') return [];
  const t = new Date(today() + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() - keep);
  const limit = dayKey(t.toISOString().slice(0, 10));
  return Object.keys(map).filter((k) => /^d\d{8}$/.test(k) && k < limit);
}

// ---------- reading: every document is checked once when it arrives ----------
// Values outside the ranges of the rules are dropped, so one broken entry can never break a list.
const val = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
function entry(o, spec, main) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(spec)) { const v = val(o[k], lo, hi); if (v !== null) out[k] = v; }
  if (main && !(main in out)) return null;
  if (typeof o.at === 'string') out.at = o.at.slice(0, 32);
  return out;
}
const SPEC = {
  fw: [{ score: [0, 1e9], wave: [0, 1e4], kills: [0, 1e7], acc: [0, 1], time: [0, 1e8] }, 'score'],
  up: [{ h: [0, 1e5], ms: [1, 3.6e8], falls: [0, 1e7] }, 'h'],
  ft: [{ worth: [0, 1e15], tier: [0, 1000], goals: [0, 1e5], time: [0, 1e10] }, 'worth'],
  aa: [{ earned: [0, 1e15], missions: [0, 1e7], tier: [0, 1000] }, 'earned'],
  be: [{ stars: [0, 108], levels: [0, 36] }, 'stars'],
  rp: [{ stars: [0, 180], levels: [0, 60] }, 'stars'],
  ps: [{ ch: [1, 7], jobs: [0, 1e7], earned: [0, 1e12], day: [1, 1e7] }, 'ch'],
  ox: [{ stars: [0, 237], cars: [0, 60], level: [1, 1e4] }, 'stars'],
  fq: [{ mastered: [0, 195], streak: [0, 1e7], answers: [0, 1e9] }, 'mastered'],
  wb: [{ xp: [0, 2e9], level: [1, 50], wins: [0, 1e8] }, 'xp'],
};
const LISTS = {
  times: [/^[A-Za-z0-9_-]{1,24}$/, 300, (e) => {
    const x = entry(e, { ms: [500, 3.6e7] }, 'ms');
    if (!x) return null;
    // split times: a list (old entries) or a string of numbers (new entries)
    const raw = Array.isArray(e.cps) ? e.cps : typeof e.c === 'string' ? e.c.split(',') : [];
    x.cps = raw.slice(0, 64).map(Number).filter((v) => Number.isFinite(v) && v >= 0 && v < 3.6e7).map(Math.round);
    return x;
  }],
  fwd: [/^d\d{8}$/, 40, (e) => entry(e, { score: [0, 1e9], wave: [0, 1e4], kills: [0, 1e7], acc: [0, 1] }, 'score')],
  jr: [/^[A-Za-z0-9_-]{1,24}$/, 100, (e) => entry(e, { ms: [1, 3.6e8], gems: [0, 1e5], edel: [0, 1000] }, 'ms')],
  pb: [/^[a-z]{2,12}$/, 12, (e) => entry(e, { score: [0, 1e12], missions: [0, 1e7], jackpots: [0, 1e7] }, 'score')],
  oxt: [/^[a-z]{2,16}-[a-z]{2,16}$/, 80, (e) => { const x = entry(e, { ms: [500, 3.6e7] }, 'ms'); if (x && typeof e.car === 'string') x.car = e.car.slice(0, 20); return x; }],
  oxd: [/^d\d{8}$/, 40, (e) => { const x = entry(e, { score: [0, 1e9], stars: [0, 3] }, 'score'); if (x && typeof e.mode === 'string') x.mode = e.mode.slice(0, 12); return x; }],
};
const GAME_IDS = ['wabbelball', 'flaggen', 'pcstore', 'overdrive', 'bridge', 'rope', 'pinball', 'aircraft', 'factory', 'hoehenrausch', 'firnwache', 'polyrush', 'murmeli'];
const TRACK_CODE = /^PR1\.[A-Za-z0-9_-]+$/;

export function cleanDoc(d) {
  if (!d || typeof d !== 'object') return null;
  const out = { name: cleanName(d.name) };
  for (const [f, [spec, main]] of Object.entries(SPEC)) { const e = entry(d[f], spec, main); if (e) out[f] = e; }
  for (const [f, [keyRe, max, fn]] of Object.entries(LISTS)) {
    const m = d[f];
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const o = {};
    let n = 0;
    for (const [k, e] of Object.entries(m)) {
      if (n >= max) break;
      if (!keyRe.test(k)) continue;
      const x = fn(e);
      if (x) { o[k] = x; n++; }
    }
    if (n) out[f] = o;
  }
  // only in old entries: thumbs and shared tracks
  if (d.likes && typeof d.likes === 'object') {
    const l = {};
    for (const g of GAME_IDS) if (d.likes[g] === 1 || d.likes[g] === -1) l[g] = d.likes[g];
    if (Object.keys(l).length) out.likes = l;
  }
  if (d.shared && typeof d.shared === 'object') {
    const s = {};
    for (const [id, e] of Object.entries(d.shared).slice(0, 40)) {
      if (/^c[0-9a-f]{8}$/.test(id) && e && typeof e.code === 'string' && e.code.length <= 12000 && TRACK_CODE.test(e.code)) s[id] = { code: e.code, at: String(e.at || '').slice(0, 32) };
    }
    if (Object.keys(s).length) out.shared = s;
  }
  return out;
}

const randomId = (n = 20) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join('');
// what a list entry looks like when it is written (the rules expect exactly these fields)
const timeEntry = (ms, cps) => ({ ms: Math.round(ms), c: (cps || []).slice(0, 64).map((x) => Math.max(0, Math.round(+x || 0))).join(',').slice(0, 640), at: new Date().toISOString() });

export class Leaderboard {
  constructor() {
    this.mode = 'local'; // 'local' | 'online'
    this.canWrite = false;
    this.acct = null; // account id (private) of a player with a confirmed e-mail
    this.uid = null; // public player id of this player (null until it is known)
    this.players = new Map(); // id -> checked document (public ids, and account ids of old entries)
    this.legacy = new Set(); // ids of old entries (lb/)
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.ready = false;
    this.loaded = false;
    this.started = false;
    this.counts = { up: {}, down: {} }; // sums of thumbs per game
    this.vote = null; // own votes { game: 1 | -1 } once read
    this.tracks = null; // shared tracks: Map id -> { o, by, code, at } once asked for
  }

  async init() {
    if (this.started) return;
    this.started = true;
    let db = null;
    try { db = await platform.use('db'); } catch { /* unavailable */ }
    if (!db) return this.done();
    this.db = db;
    this.mode = 'online';
    // who writes follows the account: signing in, confirming the e-mail, signing out, a ban
    this.follow();
    account.on(() => this.follow());
    moderation.on(() => this.follow());
    const parts = { board: null, lb: null };
    const take = (src, snap) => {
      parts[src] = snap.docs;
      this.players.clear();
      this.legacy.clear();
      // old entries that were moved already (marked "moved") are left out: they are in board/ now
      for (const d of parts.lb || []) { const c = d.exists && d.data()?.moved !== true ? cleanDoc(d.data()) : null; if (c) { this.players.set(d.id, c); this.legacy.add(d.id); } }
      for (const d of parts.board || []) { const c = d.exists ? cleanDoc(d.data()) : null; if (c) this.players.set(d.id, c); }
      if (parts.board && parts.lb && !snap.metadata?.fromCache) this.loaded = true;
      this.emit();
      this.migrate();
    };
    const none = { docs: [], metadata: {} };
    let failed = 0;
    const lost = (src) => { if (++failed >= 2) { this.mode = 'local'; this.emit(); } else take(src, none); };
    try {
      this.unsub = [
        db.collection('board').onSnapshot((s) => take('board', s), () => lost('board')),
        db.collection('lb').onSnapshot((s) => take('lb', s), () => lost('lb')),
        db.doc('stats/likes').onSnapshot((s) => { this.counts = cleanCounts(s.exists ? s.data() : null); this.emit(); }, () => {}),
      ];
    } catch {
      this.mode = 'local';
    }
    return this.done();
  }

  // Only an account with a confirmed e-mail appears in the lists; guests keep their results here.
  follow() {
    const member = account.status === 'member';
    const acct = member ? account.uid : null;
    const write = member && !moderation.banned;
    if (acct !== this.acct) { this.acct = acct; this.uid = null; this.vote = null; this.migrated = false; if (acct) this.findPid(); }
    if (write === this.canWrite && this.status().text === this.lastStatus) return;
    this.canWrite = write;
    this.lastStatus = this.status().text;
    if (this.ready) this.emit();
  }

  done() {
    this.ready = true;
    this.emit();
  }

  on(fn) { this.listeners.add(fn); }
  off(fn) { this.listeners.delete(fn); }
  emit() { for (const fn of [...this.listeners]) { try { fn(); } catch (e) { console.warn(e); } } }

  get online() { return this.mode === 'online'; }

  // What the player can expect from the leaderboards on this device, in plain words.
  status() {
    if (!account.configured) return { kind: 'off', text: 'Die Online-Bestenlisten sind noch nicht eingerichtet. Deine Ergebnisse bleiben auf diesem Gerät.' };
    if (!this.ready || account.status === 'loading') return { kind: 'wait', text: 'Bestenlisten werden verbunden …' };
    if (!this.online) return { kind: 'off', text: 'Keine Verbindung zur Bestenliste. Deine Ergebnisse bleiben auf diesem Gerät und du kannst trotzdem spielen.' };
    if (moderation.banned) return { kind: 'off', text: 'Dein Zugang ist gesperrt. Deine Ergebnisse bleiben auf diesem Gerät.' };
    if (account.status === 'unverified') return { kind: 'warn', text: 'Fast geschafft: Bestätige deine E-Mail-Adresse mit dem Link in der Mail. Danach erscheinen deine Bestwerte hier.' };
    if (!this.canWrite) return { kind: 'warn', text: 'Du spielst als Gast. Deine Bestwerte bleiben auf diesem Gerät. Melde dich unter «Profil» an, damit sie hier für alle erscheinen.' };
    return { kind: 'ok', text: 'Angemeldet. Deine Bestwerte sehen alle, die Spielwerk öffnen.' };
  }

  isMe(id) { return !!id && (id === this.uid || (this.acct && id === this.acct)); }
  // the own entry: the new one, or the old one while it is not moved yet
  myDoc() {
    return (this.uid && this.players.get(this.uid)) || (this.acct && this.legacy.has(this.acct) ? this.players.get(this.acct) : null) || null;
  }

  // ---------- the own public player id ----------
  async findPid() {
    const acct = this.acct;
    if (!acct || !this.db) return null;
    try {
      const s = await this.db.doc(`pids/${acct}`).get();
      if (acct === this.acct && s.exists && /^[A-Za-z0-9]{16,32}$/.test(s.data()?.p)) { this.uid = s.data().p; this.emit(); this.migrate(); }
    } catch { /* rules not published yet, or offline */ }
    return this.uid;
  }
  async ensurePid() {
    if (this.uid) return this.uid;
    const acct = this.acct;
    if (!acct) throw Object.assign(new Error('kein Konto'), { code: 'not_granted' });
    if (await this.findPid()) return this.uid;
    const pid = randomId(20);
    try { await this.db.batch().set(`pids/${acct}`, { p: pid }).set(`owners/${pid}`, { u: acct }).commit(); } catch (e) {
      // another tab was faster
      if (await this.findPid()) return this.uid;
      throw e;
    }
    if (acct === this.acct) { this.uid = pid; this.emit(); }
    return pid;
  }

  write(fn) {
    this.queue = this.queue.then(fn).catch((e) => {
      if (e && (e.code === 'invalid_argument' || e.code === 'not_granted' || e.code === 'revoked')) {
        this.canWrite = false;
        this.emit();
      }
      console.warn('Bestenliste:', e?.code || e);
    });
    return this.queue;
  }

  // the name that goes into the list: the given one, unless it is empty or blocked
  boardName(name, current) {
    const n = cleanName(name);
    if (n && !nameBlocked(n)) return n;
    return cleanName(current) || 'Spieler';
  }

  // Merges fields into the player's own entry, creating it when it does not exist yet. `patch` may
  // change one entry of one list; `lk` must then name it (see firebase/firestore.rules).
  patchMine(patch, name) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.resolve();
    return this.write(() => this.patchNow(patch, name));
  }
  async patchNow(patch, name) {
    const pid = await this.ensurePid();
    const ref = this.db.doc(`board/${pid}`);
    let cur = this.loaded ? this.players.get(pid) : null;
    if (!cur) { const s = await ref.get(); cur = s.exists ? s.data() : null; }
    const nm = this.boardName(name, cur?.name);
    if (!cur) await ref.set({ name: nm, v: 2 });
    const p = { ...patch };
    if (cur && nm !== cur.name && name !== undefined) p.name = nm;
    if (Object.keys(p).length) await ref.update(p);
  }

  // ---------- racing (Polyrush) ----------
  // Ranked rows for one track. Adds the local best when it is not (yet) online.
  rankings(trackId, localName, localPb) {
    const rows = [];
    for (const [id, d] of this.players) {
      const t = d.times?.[trackId];
      if (t) rows.push({ id, name: shownName(d.name, 'Fahrer'), ms: t.ms, me: this.isMe(id) });
    }
    if (localPb != null && Number.isFinite(+localPb) && !rows.some((r) => r.me && r.ms <= localPb)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), ms: +localPb, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // Saves a new personal best online. Only this track changes, so an early or parallel write never
  // drops the other tracks. The time goes first; the ghost is a bonus that may fail on its own.
  submit(trackId, ms, cps, ghostB64, name) {
    if (!this.online || !this.canWrite || !this.acct || !/^[A-Za-z0-9_-]{1,24}$/.test(String(trackId)) || !Number.isFinite(ms)) return Promise.resolve();
    return this.write(async () => {
      const prev = this.myDoc()?.times?.[trackId];
      if (prev && prev.ms <= ms) return;
      const patch = { lk: trackId, times: { [trackId]: timeEntry(ms, cps) } };
      // old daily tracks leave the list
      if (/^d\d{8}$/.test(trackId)) for (const k of oldDays(this.myDoc()?.times)) patch.times[k] = null;
      await this.patchNow(patch, name);
      if (ghostB64 && typeof ghostB64 === 'string' && ghostB64.length < 240000 && /^[A-Za-z0-9+/=]*$/.test(ghostB64)) {
        try {
          await this.db.doc(`board/${this.uid}/ghosts/${trackId}`).set({ ms: Math.round(ms), data: ghostB64, hz: 30 });
        } catch (e) {
          console.warn('Ghost nicht gespeichert:', e?.code || e);
        }
      }
    });
  }

  setName(name) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.resolve();
    const n = cleanName(name);
    if (!n || nameBlocked(n)) return Promise.resolve();
    return this.write(async () => {
      const pid = await this.ensurePid();
      const s = await this.db.doc(`board/${pid}`).get();
      if (s.exists && cleanName(s.data().name) !== n) await this.db.doc(`board/${pid}`).update({ name: n });
    });
  }

  // ---------- shared tracks (Polyrush) ----------
  // Loaded only once the racing game asks for them.
  watchTracks() {
    if (this.tracks || !this.online || !this.db) return;
    this.tracks = new Map();
    try {
      this.unsubTracks = this.db.collection('tracks').onSnapshot((snap) => {
        this.tracks = new Map();
        for (const d of snap.docs.slice(0, 500)) {
          const x = d.exists ? d.data() : null;
          if (!x || !/^c[0-9a-f]{8}$/.test(d.id) || typeof x.code !== 'string' || x.code.length > 12000 || !TRACK_CODE.test(x.code)) continue;
          this.tracks.set(d.id, { o: String(x.o || ''), by: shownName(x.by, 'Fahrer'), code: x.code, at: String(x.at || '').slice(0, 32) });
        }
        this.emit();
      }, () => {});
    } catch { /* offline */ }
  }

  publishTrack(id, code, name) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.reject(new Error('offline'));
    code = String(code);
    if (!/^c[0-9a-f]{8}$/.test(id) || code.length > 12000 || !TRACK_CODE.test(code)) return Promise.reject(new Error('Diese Strecke ist zu gross oder ungültig.'));
    let err = null;
    return this.write(async () => {
      const pid = await this.ensurePid();
      try {
        await this.db.doc(`tracks/${id}`).set({ o: pid, by: this.boardName(name, this.myDoc()?.name), code, at: new Date().toISOString() });
      } catch (e) { err = e; }
    }).then(() => { if (err) throw new Error(err.code === 'not_granted' ? 'Diese Strecke hat schon jemand geteilt.' : 'Teilen hat nicht geklappt.'); });
  }

  unpublishTrack(id) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.resolve();
    return this.write(async () => {
      const t = this.tracks?.get(id);
      if (t && t.o === this.uid) await this.db.doc(`tracks/${id}`).delete();
    });
  }

  // [{id, code, uid, by, at, mine}] newest first
  community() {
    this.watchTracks();
    const out = new Map();
    for (const [uid, d] of this.players) {
      if (!d.shared || !this.legacy.has(uid)) continue;
      for (const [id, e] of Object.entries(d.shared)) out.set(id, { id, code: e.code, uid, by: shownName(d.name, 'Fahrer'), at: e.at, mine: this.isMe(uid) });
    }
    for (const [id, t] of this.tracks || []) out.set(id, { id, code: t.code, uid: t.o, by: t.by, at: t.at, mine: !!this.uid && t.o === this.uid });
    return [...out.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  count(trackId) {
    let n = 0;
    for (const d of this.players.values()) if (d.times?.[trackId]) n++;
    return n;
  }

  async fetchGhost(id, trackId) {
    if (!this.online || !id || !/^[A-Za-z0-9_-]{1,24}$/.test(String(trackId))) return null;
    try {
      const snap = await this.db.doc(`${this.legacy.has(id) ? 'lb' : 'board'}/${id}/ghosts/${trackId}`).get();
      const d = snap.exists ? snap.data() : null;
      // checked before the game decodes it: a string of base64 in the allowed size
      if (!d || typeof d.data !== 'string' || d.data.length > 240000 || !/^[A-Za-z0-9+/=]*$/.test(d.data)) return null;
      return { ms: num(d.ms), data: d.data, hz: num(d.hz, 30) };
    } catch {
      return null;
    }
  }

  // ---------- shooter (Firnwache) ----------
  // Keeps only the best run per player.
  submitFw(run, name) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.resolve();
    const prev = this.myDoc()?.fw;
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = {
      score: Math.max(0, Math.round(num(run.score))), wave: Math.max(0, run.wave | 0), kills: Math.max(0, run.kills | 0),
      acc: Math.max(0, Math.min(1, Math.round(num(run.acc) * 1000) / 1000)), time: Math.max(0, Math.round(num(run.time))), at: new Date().toISOString(),
    };
    return this.patchMine({ fw: entry }, name);
  }

  // Ranked rows; the local best joins when it is not online (yet).
  fwRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d.fw;
      if (!f) continue;
      rows.push({ id, name: shownName(d.name), score: f.score | 0, wave: num(f.wave) | 0, kills: num(f.kills) | 0, acc: num(f.acc), me: this.isMe(id) });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), score: local.score | 0, wave: local.wave | 0, kills: local.kills | 0, acc: num(local.acc), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score || b.wave - a.wave);
    return rows;
  }

  // Daily mission: the best run per player and day, kept under fwd.<day id>.
  submitFwDaily(dayId, run, name) {
    if (!this.online || !this.canWrite || !this.acct || !/^d\d{8}$/.test(dayId)) return Promise.resolve();
    const prev = this.myDoc()?.fwd?.[dayId];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = {
      score: Math.max(0, Math.round(num(run.score))), wave: Math.max(0, run.wave | 0), kills: Math.max(0, run.kills | 0),
      acc: Math.max(0, Math.min(1, Math.round(num(run.acc) * 1000) / 1000)), at: new Date().toISOString(),
    };
    const fwd = { [dayId]: entry };
    for (const k of oldDays(this.myDoc()?.fwd)) fwd[k] = null;
    return this.patchMine({ lk: dayId, fwd }, name);
  }

  fwDailyRows(dayId, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d.fwd?.[dayId];
      if (!f) continue;
      rows.push({ id, name: shownName(d.name), score: f.score | 0, wave: num(f.wave) | 0, kills: num(f.kills) | 0, acc: num(f.acc), me: this.isMe(id) });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), score: local.score | 0, wave: local.wave | 0, kills: local.kills | 0, acc: num(local.acc), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score || b.wave - a.wave);
    return rows;
  }

  // ---------- jump and run (Murmeli) ----------
  // Best time per level; keeps only a faster time.
  submitJr(levelId, ms, gems, edel, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(ms) || !/^[A-Za-z0-9_-]{1,24}$/.test(String(levelId))) return Promise.resolve();
    const prev = this.myDoc()?.jr?.[levelId];
    if (prev && prev.ms <= ms) return Promise.resolve();
    const entry = { ms: Math.max(1, Math.round(ms)), gems: Math.max(0, gems | 0), edel: Math.max(0, edel | 0), at: new Date().toISOString() };
    return this.patchMine({ lk: levelId, jr: { [levelId]: entry } }, name);
  }

  // Ranked rows for one level, fastest first; the local best joins when it is not online (yet).
  jrRows(levelId, localMs, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.jr?.[levelId];
      if (!e) continue;
      rows.push({ id, name: shownName(d.name), ms: e.ms, gems: num(e.gems) | 0, edel: num(e.edel) | 0, me: this.isMe(id) });
    }
    if (localMs != null && Number.isFinite(localMs) && !rows.some((r) => r.me && r.ms <= localMs)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), ms: localMs, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // ---------- climb (Höhenrausch) ----------
  // Highest point in metres and the best time to the summit; keeps only improvements.
  submitUp(run, name) {
    if (!this.online || !this.canWrite || !this.acct) return Promise.resolve();
    const prev = this.myDoc()?.up || {};
    const pms = Number.isFinite(prev.ms) ? prev.ms : null;
    const h = Math.max(num(prev.h), Math.round(num(run.h)));
    const ms = Number.isFinite(run.ms) && (pms === null || run.ms < pms) ? Math.max(1, Math.round(run.ms)) : pms;
    if (h <= num(prev.h) && ms === pms) return Promise.resolve();
    const entry = { h: Math.min(1e5, Math.max(0, h)), ms, falls: Math.max(0, ms !== pms ? (run.falls | 0) : (prev.falls | 0)), at: new Date().toISOString() };
    return this.patchMine({ up: entry }, name);
  }

  // Ranked rows: everyone at the summit by time first, then the others by height. The local
  // best joins when it is not online (yet).
  upRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const u = d.up;
      if (!u || !(u.h > 0)) continue;
      rows.push({ id, name: shownName(d.name), h: u.h, ms: Number.isFinite(u.ms) ? u.ms : null, me: this.isMe(id) });
    }
    if (local && (local.h > 0 || local.ms != null)) {
      const mine = rows.find((r) => r.me);
      const better = !mine || (local.ms != null && (mine.ms == null || local.ms < mine.ms)) || (mine.ms == null && local.ms == null && local.h > mine.h);
      if (better) {
        if (mine) rows.splice(rows.indexOf(mine), 1);
        rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), h: local.h, ms: local.ms ?? null, me: true, localOnly: true });
      }
    }
    rows.sort((a, b) => (a.ms != null) !== (b.ms != null) ? (a.ms != null ? -1 : 1) : a.ms != null ? a.ms - b.ms : b.h - a.h);
    return rows;
  }

  // ---------- factory (Factory Tycoon) ----------
  // Highest company value of the tycoon mode; keeps only improvements of at least 1 %.
  submitFt(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.worth)) return Promise.resolve();
    const prev = this.myDoc()?.ft;
    if (prev && num(prev.worth) * 1.01 >= run.worth) return Promise.resolve();
    const entry = { worth: Math.max(0, Math.round(run.worth)), tier: Math.max(0, run.tier | 0), goals: Math.max(0, run.goals | 0), time: Math.max(0, Math.round(num(run.time))), at: new Date().toISOString() };
    return this.patchMine({ ft: entry }, name);
  }

  // Ranked rows by company value; the local best joins when it is not online (yet).
  ftRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d.ft;
      if (!f || !(f.worth > 0)) continue;
      rows.push({ id, name: shownName(d.name), worth: f.worth, tier: num(f.tier) | 0, me: this.isMe(id) });
    }
    if (local && local.worth > 0 && !rows.some((r) => r.me && r.worth >= local.worth)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), worth: num(local.worth), tier: local.tier | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.worth - a.worth);
    return rows;
  }

  // ---------- wabbelball (Wabbelball) ----------
  // Level and experience earned by playing, wins against the computer and online; keeps only
  // improvements.
  submitWb(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.xp) || run.xp <= 0) return Promise.resolve();
    const prev = this.myDoc()?.wb;
    if (prev && num(prev.xp) >= run.xp && num(prev.wins) >= (run.wins | 0)) return Promise.resolve();
    const entry = { xp: Math.min(2e9, Math.round(run.xp)), level: Math.max(1, Math.min(50, run.level | 0)), wins: Math.max(0, run.wins | 0), at: new Date().toISOString() };
    return this.patchMine({ wb: entry }, name);
  }

  // Ranked rows by experience (the level follows from it), then wins; the local state joins when
  // it is not online (yet).
  wbRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d.wb;
      if (!f || !(f.xp > 0)) continue;
      rows.push({ id, name: shownName(d.name), xp: f.xp, level: num(f.level, 1) | 0, wins: num(f.wins) | 0, me: this.isMe(id) });
    }
    if (local && local.xp > 0 && !rows.some((r) => r.me && r.xp >= local.xp)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), xp: local.xp, level: local.level | 0, wins: local.wins | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.xp - a.xp || b.wins - a.wins);
    return rows;
  }

  // ---------- aircraft (Aircraft Assembly) ----------
  // Credits earned in the career; keeps only improvements of at least 1 %.
  submitAa(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.earned) || run.earned <= 0) return Promise.resolve();
    const prev = this.myDoc()?.aa;
    if (prev && num(prev.earned) * 1.01 >= run.earned) return Promise.resolve();
    const entry = { earned: Math.round(run.earned), missions: Math.max(0, run.missions | 0), tier: Math.max(0, run.tier | 0), at: new Date().toISOString() };
    return this.patchMine({ aa: entry }, name);
  }

  // Ranked rows by credits earned; the local best joins when it is not online (yet).
  aaRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d.aa;
      if (!f || !(f.earned > 0)) continue;
      rows.push({ id, name: shownName(d.name), earned: f.earned, missions: num(f.missions) | 0, tier: num(f.tier) | 0, me: this.isMe(id) });
    }
    if (local && local.earned > 0 && !rows.some((r) => r.me && r.earned >= local.earned)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), earned: num(local.earned), missions: local.missions | 0, tier: local.tier | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.earned - a.earned || b.missions - a.missions);
    return rows;
  }

  // ---------- pinball (Pinball Arcade) ----------
  // Best score per machine under pb.<table>; keeps only improvements.
  submitPb(table, run, name) {
    if (!this.online || !this.canWrite || !this.acct || !/^[a-z]{2,12}$/.test(table) || !Number.isFinite(run.score) || run.score <= 0) return Promise.resolve();
    const prev = this.myDoc()?.pb?.[table];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = { score: Math.round(run.score), missions: Math.max(0, run.missions | 0), jackpots: Math.max(0, run.jackpots | 0), at: new Date().toISOString() };
    return this.patchMine({ lk: table, pb: { [table]: entry } }, name);
  }

  // Ranked rows for one machine; the local best joins when it is not online (yet).
  pbRows(table, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.pb?.[table];
      if (!e || !(e.score > 0)) continue;
      rows.push({ id, name: shownName(d.name), score: e.score, me: this.isMe(id) });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), score: num(local.score), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score);
    return rows;
  }

  // ---------- bridges (Bridge Engineer) ----------
  // Stars and solved levels of the campaign under be; keeps only improvements.
  submitBe(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !(run.stars > 0)) return Promise.resolve();
    const prev = this.myDoc()?.be;
    if (prev && num(prev.stars) >= run.stars && num(prev.levels) >= run.levels) return Promise.resolve();
    const entry = { stars: Math.max(0, Math.min(108, run.stars | 0)), levels: Math.max(0, Math.min(36, run.levels | 0)), at: new Date().toISOString() };
    return this.patchMine({ be: entry }, name);
  }

  // Ranked rows by stars, then solved levels; the local progress joins when it is not online (yet).
  beRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.be;
      if (!e || !(e.stars > 0)) continue;
      rows.push({ id, name: shownName(d.name), stars: e.stars | 0, levels: num(e.levels) | 0, me: this.isMe(id) });
    }
    if (local && local.stars > 0 && !rows.some((r) => r.me && r.stars >= local.stars)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), stars: local.stars | 0, levels: local.levels | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.levels - a.levels);
    return rows;
  }

  // ---------- puzzle (Rope Physics) ----------
  // Stars and solved levels under rp; keeps only improvements.
  submitRp(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.stars)) return Promise.resolve();
    const prev = this.myDoc()?.rp;
    if (prev && num(prev.stars) >= run.stars && num(prev.levels) >= run.levels) return Promise.resolve();
    const entry = { stars: Math.max(0, Math.min(180, run.stars | 0)), levels: Math.max(0, Math.min(60, run.levels | 0)), at: new Date().toISOString() };
    return this.patchMine({ rp: entry }, name);
  }

  // Ranked rows by stars, then levels; the local progress joins when it is not online (yet).
  rpRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.rp;
      if (!e || !(e.stars > 0 || num(e.levels) > 0)) continue;
      rows.push({ id, name: shownName(d.name), stars: e.stars | 0, levels: num(e.levels) | 0, me: this.isMe(id) });
    }
    if (local && (local.stars > 0 || local.levels > 0) && !rows.some((r) => r.me && r.stars >= local.stars && r.levels >= local.levels)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), stars: local.stars | 0, levels: local.levels | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.levels - a.levels);
    return rows;
  }

  // ---------- shop sim (Your Own PC Store) ----------
  // Chapter, finished jobs and money earned under ps; keeps only improvements.
  submitPs(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.jobs)) return Promise.resolve();
    const prev = this.myDoc()?.ps;
    if (prev && num(prev.jobs) >= run.jobs && num(prev.ch) >= run.ch && num(prev.earned) >= run.earned) return Promise.resolve();
    const entry = { ch: Math.max(1, Math.min(7, run.ch | 0)), jobs: Math.max(0, run.jobs | 0), earned: Math.max(0, Math.round(+run.earned || 0)), day: Math.max(1, run.day | 0), at: new Date().toISOString() };
    return this.patchMine({ ps: entry }, name);
  }

  // Ranked rows by finished jobs, then chapter; the local progress joins when it is not online (yet).
  psRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.ps;
      if (!e || !(num(e.jobs) > 0 || e.ch > 1)) continue;
      rows.push({ id, name: shownName(d.name), jobs: num(e.jobs) | 0, ch: e.ch | 0 || 1, earned: num(e.earned), me: this.isMe(id) });
    }
    if (local && (local.jobs > 0 || local.ch > 1) && !rows.some((r) => r.me && r.jobs >= local.jobs && r.ch >= local.ch)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), jobs: local.jobs | 0, ch: local.ch | 0, earned: num(local.earned), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.jobs - a.jobs || b.ch - a.ch || b.earned - a.earned);
    return rows;
  }

  // ---------- arcade racing (Overdrive X) ----------
  // Career stars, owned cars and level under ox; keeps only improvements.
  submitOx(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.stars)) return Promise.resolve();
    const prev = this.myDoc()?.ox;
    if (prev && num(prev.stars) >= run.stars && num(prev.cars) >= run.cars && num(prev.level) >= run.level) return Promise.resolve();
    const entry = {
      stars: Math.min(237, Math.max(num(prev?.stars), run.stars | 0)), cars: Math.min(60, Math.max(num(prev?.cars), run.cars | 0)),
      level: Math.max(1, Math.min(1e4, Math.max(num(prev?.level), run.level | 0))), at: new Date().toISOString(),
    };
    return this.patchMine({ ox: entry }, name);
  }

  // Ranked rows by career stars, then level; the local progress joins when it is not online (yet).
  oxRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.ox;
      if (!e || !(e.stars > 0 || num(e.level) > 1)) continue;
      rows.push({ id, name: shownName(d.name), stars: e.stars | 0, cars: num(e.cars) | 0, level: num(e.level, 1) | 0, me: this.isMe(id) });
    }
    if (local && (local.stars > 0 || local.level > 1) && !rows.some((r) => r.me && r.stars >= local.stars && r.level >= local.level)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), stars: Math.max(0, local.stars | 0), cars: Math.max(0, local.cars | 0), level: Math.max(1, local.level | 0), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.level - a.level || b.cars - a.cars);
    return rows;
  }

  // Time trial record per track under oxt.<track>; keeps only a faster time.
  submitOxTime(trackId, ms, carId, name) {
    if (!this.online || !this.canWrite || !this.acct || !/^[a-z]{2,16}-[a-z]{2,16}$/.test(trackId) || !Number.isFinite(ms)) return Promise.resolve();
    const prev = this.myDoc()?.oxt?.[trackId];
    if (prev && prev.ms <= ms) return Promise.resolve();
    const entry = { ms: Math.round(ms), car: String(carId || '').slice(0, 20), at: new Date().toISOString() };
    return this.patchMine({ lk: trackId, oxt: { [trackId]: entry } }, name);
  }

  oxTimeRows(trackId, localMs, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.oxt?.[trackId];
      if (!e) continue;
      rows.push({ id, name: shownName(d.name), ms: e.ms, me: this.isMe(id) });
    }
    if (localMs != null && Number.isFinite(localMs) && !rows.some((r) => r.me && r.ms <= localMs)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), ms: localMs, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // Daily challenge: best score per player and day under oxd.<day id>.
  submitOxDaily(dayId, run, name) {
    if (!this.online || !this.canWrite || !this.acct || !/^d\d{8}$/.test(dayId) || !Number.isFinite(run.score)) return Promise.resolve();
    const prev = this.myDoc()?.oxd?.[dayId];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = { score: Math.max(0, Math.round(run.score)), stars: Math.max(0, Math.min(3, run.stars | 0)), mode: String(run.mode || '').slice(0, 12), at: new Date().toISOString() };
    const oxd = { [dayId]: entry };
    for (const k of oldDays(this.myDoc()?.oxd)) oxd[k] = null;
    return this.patchMine({ lk: dayId, oxd }, name);
  }

  oxDailyRows(dayId, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.oxd?.[dayId];
      if (!e) continue;
      rows.push({ id, name: shownName(d.name), score: e.score, stars: Math.max(0, Math.min(3, num(e.stars) | 0)), me: this.isMe(id) });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), score: num(local.score), stars: Math.max(0, Math.min(3, local.stars | 0)), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score);
    return rows;
  }

  // ---------- flag quiz (Flaggenquiz) ----------
  // Mastered flags (of 195), the longest streak of right answers and the answers given, under fq.
  // Mastered flags can drop again after mistakes, so the current number is stored; the streak
  // and the answers only grow.
  submitFq(run, name) {
    if (!this.online || !this.canWrite || !this.acct || !Number.isFinite(run.mastered)) return Promise.resolve();
    const prev = this.myDoc()?.fq;
    const mastered = Math.max(0, Math.min(195, run.mastered | 0)), streak = Math.max(num(prev?.streak), Math.max(0, run.streak | 0));
    if (prev && num(prev.mastered) === mastered && num(prev.streak) >= streak) return Promise.resolve();
    if (!prev && !mastered && !streak) return Promise.resolve();
    const entry = { mastered, streak, answers: Math.max(num(prev?.answers), Math.max(0, run.answers | 0)), at: new Date().toISOString() };
    return this.patchMine({ fq: entry }, name);
  }

  // Ranked rows by mastered flags, or by the longest streak (metric 'streak'). This device's
  // state is the newest one and takes the player's place when it differs from what is online.
  fqRows(metric, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d.fq;
      if (!e || !(e.mastered > 0 || num(e.streak) > 0)) continue;
      rows.push({ id, name: shownName(d.name), mastered: e.mastered | 0, streak: num(e.streak) | 0, me: this.isMe(id) });
    }
    if (local && (local.mastered > 0 || local.streak > 0)) {
      const i = rows.findIndex((r) => r.me), mine = i >= 0 ? rows[i] : null;
      if (!mine || mine.mastered !== local.mastered || mine.streak < local.streak) {
        if (i >= 0) rows.splice(i, 1);
        rows.push({ id: this.uid || 'local', name: shownName(localName, 'Du'), mastered: local.mastered | 0, streak: Math.max(local.streak | 0, mine ? mine.streak : 0), me: true, localOnly: true });
      }
    }
    rows.sort(metric === 'streak' ? (a, b) => b.streak - a.streak || b.mastered - a.mastered : (a, b) => b.mastered - a.mastered || b.streak - a.streak);
    return rows;
  }

  // ---------- site: likes and players ----------
  // The own vote: from the private votes, else from the old entry.
  async loadVote() {
    if (this.vote || !this.acct || !this.db || this.voteTried === this.acct) return this.vote;
    this.voteTried = this.acct;
    try {
      const s = await this.db.doc(`votes/${this.acct}`).get();
      const g = s.exists ? s.data()?.g || {} : {};
      this.vote = {};
      for (const k of GAME_IDS) if (g[k] === 1 || g[k] === -1) this.vote[k] = g[k];
      this.emit();
    } catch { /* rules not published yet */ }
    return this.vote;
  }

  // One game, one transaction: the own vote and the public sum change together (the rules check it).
  setLike(game, v) {
    if (!this.online || !this.canWrite || !this.acct || !GAME_IDS.includes(game)) return Promise.resolve();
    v = v === 1 || v === -1 ? v : 0;
    return this.write(async () => {
      await this.migrateNow(); // an old vote is moved first, so nothing counts twice
      await this.changeVote(this.acct, game, v);
      this.vote = { ...(this.vote || {}) };
      if (v) this.vote[game] = v; else delete this.vote[game];
      this.emit();
    });
  }
  async changeVote(acct, game, v) {
    await this.db.tx(async (t) => {
      const vs = await t.get(`votes/${acct}`);
      const ss = await t.get('stats/likes');
      const g = { ...(vs.exists ? vs.data().g || {} : {}) };
      const before = g[game] === 1 || g[game] === -1 ? g[game] : 0;
      if (before === v) return;
      const c = ss.exists ? ss.data() : {};
      const up = { ...(c.up || {}) }, down = { ...(c.down || {}) };
      const add = (m, d) => { const n = Math.max(0, (m[game] | 0) + d); m[game] = n; };
      if (before === 1) add(up, -1); else if (before === -1) add(down, -1);
      if (v === 1) add(up, 1); else if (v === -1) add(down, 1);
      if (v) g[game] = v; else delete g[game];
      t.set(`votes/${acct}`, { g, k: game });
      t.set('stats/likes', { up, down });
    });
  }

  likes(game) {
    let up = num(this.counts.up[game]), down = num(this.counts.down[game]);
    // the climb was called Murmeli before
    if (game === 'hoehenrausch') { up += num(this.counts.up.murmeli); down += num(this.counts.down.murmeli); }
    for (const id of this.legacy) {
      const l = this.players.get(id)?.likes;
      const x = l?.[game] ?? (game === 'hoehenrausch' ? l?.murmeli : undefined);
      if (x === 1) up++; else if (x === -1) down++;
    }
    if (this.acct && !this.vote) this.loadVote();
    const legacyMine = this.acct && this.legacy.has(this.acct) ? this.players.get(this.acct)?.likes : null;
    const mine = this.vote?.[game] ?? (game === 'hoehenrausch' ? this.vote?.murmeli : undefined) ?? legacyMine?.[game] ?? 0;
    return { up, down, mine };
  }

  // Activity (who played what when) is no longer published; the owner's directory has the last visit.
  markSeen() {}

  // Players per game: everyone with an entry in that game's leaderboard.
  playerCount(game) {
    let n = 0;
    for (const d of this.players.values()) {
      if (game === 'polyrush' && d.times && Object.keys(d.times).length) n++;
      else if (game === 'firnwache' && (d.fw || d.fwd)) n++;
      else if (game === 'hoehenrausch' && (d.up || d.jr)) n++;
      else if (game === 'factory' && d.ft) n++;
      else if (game === 'aircraft' && d.aa) n++;
      else if (game === 'pinball' && d.pb) n++;
      else if (game === 'bridge' && d.be) n++;
      else if (game === 'rope' && d.rp) n++;
      else if (game === 'overdrive' && (d.ox || d.oxt || d.oxd)) n++;
      else if (game === 'pcstore' && d.ps) n++;
      else if (game === 'flaggen' && d.fq) n++;
      else if (game === 'wabbelball' && d.wb) n++;
    }
    return n;
  }

  // ---------- moving an old entry (lb/<account>) to the new list ----------
  // Runs once per visit for the own entry; the owner can run it for all old entries (admin page).
  // Every step can be repeated: what is already there is not copied again, and the old entry is
  // removed only at the end.
  migrate() {
    if (this.migrated || !this.loaded || !this.canWrite || !this.acct || !this.legacy.has(this.acct)) return;
    this.migrated = true;
    this.write(() => this.migrateNow());
  }
  async migrateNow() {
    const acct = this.acct;
    if (!acct || !this.legacy.has(acct)) return;
    const pid = await this.ensurePid();
    await this.moveLegacy(acct, pid, { own: true });
  }
  // acct: account of the old entry; pid: its public id
  async moveLegacy(acct, pid, { own = false } = {}) {
    const db = this.db;
    const snap = await db.doc(`lb/${acct}`).get();
    if (!snap.exists || snap.data()?.moved === true) return false;
    const raw = snap.data();
    const old = cleanDoc(raw) || {};
    const ref = db.doc(`board/${pid}`);
    const cs = await ref.get();
    const cur = cs.exists ? cleanDoc(cs.data()) || {} : null;
    const name = shownName(old.name, 'Spieler');
    // whole numbers where the rules expect them (only a share like acc stays a fraction)
    const round = (e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, typeof v === 'number' && k !== 'acc' ? Math.round(v) : v]));
    const skip = (e) => { if (e?.code !== 'not_granted') throw e; }; // refused by the rules: that one entry stays behind
    // 1. the entry with the single values
    const single = {};
    for (const f of Object.keys(SPEC)) if (old[f] && !cur?.[f]) single[f] = round(old[f]);
    if (!cur) await ref.set({ name, v: 2, ...single });
    else if (Object.keys(single).length) await ref.update(single);
    // 2. the lists, one entry per write (old days of the daily lists stay behind)
    for (const f of Object.keys(LISTS)) {
      for (const [k, e] of Object.entries(old[f] || {})) {
        if (cur?.[f]?.[k] || (/^d\d{8}$/.test(k) && oldDays({ [k]: 1 }).length)) continue;
        const x = f === 'times' ? { ms: Math.round(e.ms), c: (e.cps || []).join(',').slice(0, 640), ...(e.at ? { at: e.at } : {}) } : round(e);
        await ref.update({ lk: k, [f]: { [k]: x } }).catch(skip);
      }
    }
    // 3. ghosts (the old ones stay until the old entries are cleared, see clearMoved)
    try {
      const gs = await db.collection(`lb/${acct}/ghosts`).get();
      for (const g of gs.docs) {
        const d = g.data();
        if (!d || typeof d.data !== 'string' || d.data.length >= 240000 || !/^[A-Za-z0-9+/=]*$/.test(d.data) || !/^[A-Za-z0-9_-]{1,24}$/.test(g.id)) continue;
        const ex = await db.doc(`board/${pid}/ghosts/${g.id}`).get();
        if (!ex.exists) await db.doc(`board/${pid}/ghosts/${g.id}`).set({ ms: Math.max(500, Math.round(num(d.ms, 500))), data: d.data, hz: Math.max(1, Math.min(120, num(d.hz, 30) | 0)) }).catch(skip);
      }
    } catch (e) { if (e?.code !== 'not_granted') throw e; }
    // 4. shared tracks
    for (const [id, t] of Object.entries(old.shared || {})) {
      try {
        const ex = await db.doc(`tracks/${id}`).get();
        if (!ex.exists) await db.doc(`tracks/${id}`).set({ o: pid, by: name, code: t.code, at: t.at || new Date().toISOString() });
      } catch (e) { console.warn('Strecke nicht übernommen', id, e?.code || e); }
    }
    // 5. thumbs: each into the private votes and the public sum
    for (const [game, v] of Object.entries(old.likes || {})) {
      try { await this.changeVote(acct, game, v); } catch (e) { console.warn('Stimme nicht übernommen', game, e?.code || e); }
    }
    // 6. the old entry is marked as moved: the new page leaves it out, the old page (in case of a
    // return to it) still shows it. The owner removes moved entries later (admin page, Wartung).
    await db.doc(`lb/${acct}`).update({ moved: true });
    if (own) { this.vote = null; this.voteTried = null; }
    return true;
  }

  // Old entries that were moved: removed for good, with their ghosts (owner, admin page). Returns how many.
  async clearMoved(onStep) {
    const all = await this.db.query('lb', { where: [['moved', '==', true]], limit: 500 }).get();
    let n = 0;
    for (const d of all.docs) {
      const gs = await this.db.collection(`lb/${d.id}/ghosts`).get();
      for (const g of gs.docs) await this.db.doc(`lb/${d.id}/ghosts/${g.id}`).delete();
      await this.db.doc(`lb/${d.id}`).delete();
      n++;
      onStep?.(n, all.docs.length);
    }
    return n;
  }

  // The owner moves all old entries at once (admin page). Each gets its own public id.
  async adminMigrate(onStep) {
    const ids = [...this.legacy];
    let done = 0, failed = 0;
    for (const acct of ids) {
      try {
        const s = await this.db.doc(`pids/${acct}`).get();
        let pid = s.exists ? String(s.data()?.p || '') : '';
        if (!pid) { pid = randomId(20); await this.db.batch().set(`pids/${acct}`, { p: pid }).set(`owners/${pid}`, { u: acct }).commit(); }
        await this.moveLegacy(acct, pid);
        done++;
      } catch (e) { failed++; console.warn('Alter Eintrag nicht übernommen', e?.code || e); }
      onStep?.(done, failed, ids.length);
    }
    return { done, failed, total: ids.length };
  }
}

function cleanCounts(d) {
  const out = { up: {}, down: {} };
  for (const side of ['up', 'down']) {
    const m = d?.[side];
    if (!m || typeof m !== 'object') continue;
    for (const g of GAME_IDS) { const v = m[g]; if (Number.isInteger(v) && v >= 0 && v < 1e9) out[side][g] = v; }
  }
  return out;
}

export const lb = new Leaderboard();
