// Player profile (this browser) and the shared database every game on the site uses.
// Each player owns one document `lb/<user id>`: name, racing times (`times`), shared
// workshop tracks (`shared`), the best shooter run (`fw`) and the best daily shooter mission
// per day (`fwd`), the highest company value in Factory Tycoon (`ft`), credits earned in Aircraft
// Assembly (`aa`), the best score per Pinball Arcade machine (`pb`), stars in Bridge Engineer (`be`),
// stars and solved levels in Rope Physics (`rp`), the climb (`up`: highest point and
// best time to the summit; `jr` holds times of the old jump and run levels), mastered flags and
// the longest streak in the flag quiz (`fq`), level, experience and wins in Wabbelball (`wb`), likes and when each game was last played (`seen`).
// Everyone can read all documents; each player with an account (confirmed e-mail) writes only
// their own. The database is Firestore, reached through shared/backend.js.
import { platform, account } from './backend.js';

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 18);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

const PKEY = 'spielwerk.profile';

export const profile = {
  name: '',
  listeners: new Set(),
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(PKEY) || 'null');
      if (raw && typeof raw === 'object') this.name = cleanName(raw.name);
      if (!this.name) {
        // the racing game kept the name on its own before the site existed
        const old = JSON.parse(localStorage.getItem('polyrush.v1') || 'null');
        if (old && old.name) this.name = cleanName(old.name);
      }
    } catch { /* storage blocked */ }
    return this;
  },
  setName(v) {
    v = cleanName(v);
    if (!v || v === this.name) return !!v;
    this.name = v;
    try { localStorage.setItem(PKEY, JSON.stringify({ name: v })); } catch { /* storage blocked */ }
    lb.setName(v);
    for (const fn of this.listeners) fn(v);
    return true;
  },
  on(fn) { this.listeners.add(fn); },
  off(fn) { this.listeners.delete(fn); },
};

// Day in Swiss time, for "played today" marks.
function today() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); }
}

export class Leaderboard {
  constructor() {
    this.mode = 'local'; // 'local' | 'online'
    this.canWrite = false;
    this.uid = null;
    this.players = new Map();
    this.listeners = new Set();
    this.queue = Promise.resolve();
    this.ready = false;
    this.loaded = false;
    this.started = false;
  }

  async init() {
    if (this.started) return;
    this.started = true;
    let db = null;
    try { db = await platform.use('db'); } catch { /* unavailable */ }
    if (!db) return this.done();
    this.db = db;
    this.mode = 'online';
    // who writes follows the account: signing in, confirming the e-mail, signing out
    this.follow();
    account.on(() => this.follow());
    try {
      this.unsub = db.collection('lb').onSnapshot(
        (snap) => {
          this.players.clear();
          for (const d of snap.docs) if (d.exists) this.players.set(d.id, d.data());
          if (!snap.metadata?.fromCache) this.loaded = true;
          this.emit();
        },
        () => { this.mode = 'local'; this.emit(); },
      );
    } catch {
      this.mode = 'local';
    }
    return this.done();
  }

  // Only an account with a confirmed e-mail appears in the lists; guests keep their results here.
  follow() {
    const member = account.status === 'member';
    const uid = member ? account.uid : null;
    if (uid === this.uid && member === this.canWrite && this.status().text === this.lastStatus) return;
    this.uid = uid;
    this.canWrite = member;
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
    if (account.status === 'unverified') return { kind: 'warn', text: 'Fast geschafft: Bestätige deine E-Mail-Adresse mit dem Link in der Mail. Danach erscheinen deine Bestwerte hier.' };
    if (!this.canWrite) return { kind: 'warn', text: 'Du spielst als Gast. Deine Bestwerte bleiben auf diesem Gerät. Melde dich unter «Profil» an, damit sie hier für alle erscheinen.' };
    return { kind: 'ok', text: 'Angemeldet. Deine Bestwerte sehen alle, die Spielwerk öffnen.' };
  }

  myDoc() {
    return this.uid ? this.players.get(this.uid) : null;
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

  // Merges fields into the player's own document, creating it when it does not exist yet.
  patchMine(patch, name) {
    if (!this.online || !this.canWrite || !this.uid) return Promise.resolve();
    return this.write(async () => {
      const ref = this.db.doc(`lb/${this.uid}`);
      const snap = await ref.get();
      if (snap.exists) await ref.update(patch);
      else await ref.set({ name: cleanName(name) || 'Spieler', times: {}, v: 1, ...patch });
    });
  }

  // ---------- racing (Polyrush) ----------
  // Ranked rows for one track. Adds the local best when it is not (yet) online.
  rankings(trackId, localName, localPb) {
    const rows = [];
    for (const [id, d] of this.players) {
      const t = d?.times?.[trackId];
      if (t && typeof t.ms === 'number' && isFinite(t.ms)) rows.push({ id, name: cleanName(d.name) || 'Fahrer', ms: t.ms, me: id === this.uid });
    }
    if (localPb != null && !rows.some((r) => r.me && r.ms <= localPb)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', ms: localPb, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // Saves a new personal best online. Reads the stored document first and merges only this
  // track, so an early or parallel write never drops the other tracks. The time goes first;
  // the ghost is a bonus that may fail on its own.
  submit(trackId, ms, cps, ghostB64, name) {
    if (!this.online || !this.canWrite) return Promise.resolve();
    return this.write(async () => {
      const ref = this.db.doc(`lb/${this.uid}`);
      const snap = await ref.get();
      const cur = snap.exists ? snap.data() : null;
      const prev = cur?.times?.[trackId];
      if (prev && prev.ms <= ms) return;
      const entry = { ms: Math.round(ms), cps: (cps || []).map((x) => Math.round(x)), at: new Date().toISOString() };
      const nm = cleanName(name) || cleanName(cur?.name) || 'Fahrer';
      if (cur) await ref.update({ name: nm, times: { [trackId]: entry } });
      else await ref.set({ name: nm, times: { [trackId]: entry }, v: 1 });
      if (ghostB64 && ghostB64.length < 240000) {
        try {
          await this.db.doc(`lb/${this.uid}/ghosts/${trackId}`).set({ ms: entry.ms, data: ghostB64, hz: 30 });
        } catch (e) {
          console.warn('Ghost nicht gespeichert:', e?.code || e);
        }
      }
    });
  }

  setName(name) {
    if (!this.online || !this.canWrite || !this.uid) return Promise.resolve();
    return this.write(async () => {
      const ref = this.db.doc(`lb/${this.uid}`);
      const snap = await ref.get();
      if (snap.exists && cleanName(snap.data().name) !== cleanName(name)) await ref.update({ name: cleanName(name) || 'Spieler' });
    });
  }

  publishTrack(id, code, name) {
    if (!this.online || !this.canWrite || !this.uid) return Promise.reject(new Error('offline'));
    return this.patchMine({ shared: { [id]: { code: String(code).slice(0, 12000), at: new Date().toISOString() } } }, name);
  }

  unpublishTrack(id) {
    if (!this.online || !this.canWrite || !this.uid || !this.myDoc()) return Promise.resolve();
    return this.patchMine({ shared: { [id]: null } });
  }

  // [{id, code, uid, by, at, mine}] newest first
  community() {
    const out = [];
    for (const [uid, d] of this.players) {
      const sh = d?.shared;
      if (!sh || typeof sh !== 'object') continue;
      for (const [id, e] of Object.entries(sh)) {
        if (!e || typeof e.code !== 'string' || !/^c[0-9a-f]{8}$/.test(id)) continue;
        out.push({ id, code: e.code, uid, by: cleanName(d.name) || 'Fahrer', at: String(e.at || ''), mine: uid === this.uid });
      }
    }
    return out.sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  count(trackId) {
    let n = 0;
    for (const d of this.players.values()) if (d?.times?.[trackId]) n++;
    return n;
  }

  async fetchGhost(uid, trackId) {
    if (!this.online) return null;
    try {
      const snap = await this.db.doc(`lb/${uid}/ghosts/${trackId}`).get();
      return snap.exists ? snap.data() : null;
    } catch {
      return null;
    }
  }

  // ---------- shooter (Firnwache) ----------
  // Keeps only the best run per player.
  submitFw(run, name) {
    if (!this.online || !this.canWrite || !this.uid) return Promise.resolve();
    const prev = this.myDoc()?.fw;
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = {
      score: Math.round(run.score), wave: run.wave | 0, kills: run.kills | 0,
      acc: Math.round(num(run.acc) * 1000) / 1000, time: Math.round(num(run.time)), at: new Date().toISOString(),
    };
    return this.patchMine({ name: cleanName(name) || 'Spieler', fw: entry }, name);
  }

  // Ranked rows; the local best joins when it is not online (yet).
  fwRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d?.fw;
      if (!f || !Number.isFinite(+f.score)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', score: Math.max(0, num(f.score)) | 0, wave: num(f.wave) | 0, kills: num(f.kills) | 0, acc: num(f.acc), me: id === this.uid });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', score: local.score | 0, wave: local.wave | 0, kills: local.kills | 0, acc: num(local.acc), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score || b.wave - a.wave);
    return rows;
  }

  // Daily mission: the best run per player and day, kept under fwd.<day id>.
  submitFwDaily(dayId, run, name) {
    if (!this.online || !this.canWrite || !this.uid || !/^d\d{8}$/.test(dayId)) return Promise.resolve();
    const prev = this.myDoc()?.fwd?.[dayId];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = {
      score: Math.round(run.score), wave: run.wave | 0, kills: run.kills | 0,
      acc: Math.round(num(run.acc) * 1000) / 1000, at: new Date().toISOString(),
    };
    return this.patchMine({ name: cleanName(name) || 'Spieler', fwd: { [dayId]: entry } }, name);
  }

  fwDailyRows(dayId, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d?.fwd?.[dayId];
      if (!f || !Number.isFinite(+f.score)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', score: Math.max(0, num(f.score)) | 0, wave: num(f.wave) | 0, kills: num(f.kills) | 0, acc: num(f.acc), me: id === this.uid });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', score: local.score | 0, wave: local.wave | 0, kills: local.kills | 0, acc: num(local.acc), me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score || b.wave - a.wave);
    return rows;
  }

  // ---------- jump and run (Murmeli) ----------
  // Best time per level; keeps only a faster time.
  submitJr(levelId, ms, gems, edel, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(ms)) return Promise.resolve();
    const prev = this.myDoc()?.jr?.[levelId];
    if (prev && Number.isFinite(+prev.ms) && +prev.ms <= ms) return Promise.resolve();
    const entry = { ms: Math.round(ms), gems: gems | 0, edel: edel | 0, at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', jr: { [levelId]: entry } }, name);
  }

  // Ranked rows for one level, fastest first; the local best joins when it is not online (yet).
  jrRows(levelId, localMs, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.jr?.[levelId];
      if (!e || !Number.isFinite(+e.ms) || +e.ms <= 0) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', ms: +e.ms, gems: num(e.gems) | 0, edel: num(e.edel) | 0, me: id === this.uid });
    }
    if (localMs != null && Number.isFinite(localMs) && !rows.some((r) => r.me && r.ms <= localMs)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', ms: localMs, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // ---------- climb (Höhenrausch) ----------
  // Highest point in metres and the best time to the summit; keeps only improvements.
  submitUp(run, name) {
    if (!this.online || !this.canWrite || !this.uid) return Promise.resolve();
    const prev = this.myDoc()?.up || {};
    const h = Math.max(num(prev.h), Math.round(num(run.h)));
    const ms = Number.isFinite(run.ms) && (!Number.isFinite(+prev.ms) || run.ms < +prev.ms) ? Math.round(run.ms) : (Number.isFinite(+prev.ms) ? +prev.ms : null);
    if (h <= num(prev.h) && ms === (Number.isFinite(+prev.ms) ? +prev.ms : null)) return Promise.resolve();
    const entry = { h, ms, falls: ms !== prev.ms ? (run.falls | 0) : (prev.falls | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', up: entry }, name);
  }

  // Ranked rows: everyone at the summit by time first, then the others by height. The local
  // best joins when it is not online (yet).
  upRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const u = d?.up;
      if (!u || !(num(u.h) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', h: num(u.h), ms: Number.isFinite(+u.ms) && u.ms !== null ? +u.ms : null, me: id === this.uid });
    }
    if (local && (local.h > 0 || local.ms != null)) {
      const mine = rows.find((r) => r.me);
      const better = !mine || (local.ms != null && (mine.ms == null || local.ms < mine.ms)) || (mine.ms == null && local.ms == null && local.h > mine.h);
      if (better) {
        if (mine) rows.splice(rows.indexOf(mine), 1);
        rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', h: local.h, ms: local.ms ?? null, me: true, localOnly: true });
      }
    }
    rows.sort((a, b) => (a.ms != null) !== (b.ms != null) ? (a.ms != null ? -1 : 1) : a.ms != null ? a.ms - b.ms : b.h - a.h);
    return rows;
  }

  // ---------- factory (Factory Tycoon) ----------
  // Highest company value of the tycoon mode; keeps only improvements of at least 1 %.
  submitFt(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.worth)) return Promise.resolve();
    const prev = this.myDoc()?.ft;
    if (prev && num(prev.worth) * 1.01 >= run.worth) return Promise.resolve();
    const entry = { worth: Math.round(run.worth), tier: run.tier | 0, goals: run.goals | 0, time: Math.round(num(run.time)), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', ft: entry }, name);
  }

  // Ranked rows by company value; the local best joins when it is not online (yet).
  ftRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d?.ft;
      if (!f || !(num(f.worth) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', worth: num(f.worth), tier: num(f.tier) | 0, me: id === this.uid });
    }
    if (local && local.worth > 0 && !rows.some((r) => r.me && r.worth >= local.worth)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', worth: local.worth, tier: local.tier | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.worth - a.worth);
    return rows;
  }

  // ---------- wabbelball (Wabbelball) ----------
  // Level and experience earned by playing, wins against the computer and online; keeps only
  // improvements.
  submitWb(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.xp) || run.xp <= 0) return Promise.resolve();
    const prev = this.myDoc()?.wb;
    if (prev && num(prev.xp) >= run.xp && num(prev.wins) >= (run.wins | 0)) return Promise.resolve();
    const entry = { xp: Math.round(run.xp), level: Math.max(1, Math.min(50, run.level | 0)), wins: Math.max(0, run.wins | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', wb: entry }, name);
  }

  // Ranked rows by experience (the level follows from it), then wins; the local state joins when
  // it is not online (yet).
  wbRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d?.wb;
      if (!f || !(num(f.xp) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', xp: num(f.xp), level: num(f.level, 1) | 0, wins: num(f.wins) | 0, me: id === this.uid });
    }
    if (local && local.xp > 0 && !rows.some((r) => r.me && r.xp >= local.xp)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', xp: local.xp, level: local.level | 0, wins: local.wins | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.xp - a.xp || b.wins - a.wins);
    return rows;
  }

  // ---------- aircraft (Aircraft Assembly) ----------
  // Credits earned in the career; keeps only improvements of at least 1 %.
  submitAa(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.earned) || run.earned <= 0) return Promise.resolve();
    const prev = this.myDoc()?.aa;
    if (prev && num(prev.earned) * 1.01 >= run.earned) return Promise.resolve();
    const entry = { earned: Math.round(run.earned), missions: run.missions | 0, tier: run.tier | 0, at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', aa: entry }, name);
  }

  // Ranked rows by credits earned; the local best joins when it is not online (yet).
  aaRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const f = d?.aa;
      if (!f || !(num(f.earned) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', earned: num(f.earned), missions: num(f.missions) | 0, tier: num(f.tier) | 0, me: id === this.uid });
    }
    if (local && local.earned > 0 && !rows.some((r) => r.me && r.earned >= local.earned)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', earned: local.earned, missions: local.missions | 0, tier: local.tier | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.earned - a.earned || b.missions - a.missions);
    return rows;
  }

  // ---------- pinball (Pinball Arcade) ----------
  // Best score per machine under pb.<table>; keeps only improvements.
  submitPb(table, run, name) {
    if (!this.online || !this.canWrite || !this.uid || !/^[a-z]{2,12}$/.test(table) || !Number.isFinite(run.score) || run.score <= 0) return Promise.resolve();
    const prev = this.myDoc()?.pb?.[table];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = { score: Math.round(run.score), missions: run.missions | 0, jackpots: run.jackpots | 0, at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', pb: { [table]: entry } }, name);
  }

  // Ranked rows for one machine; the local best joins when it is not online (yet).
  pbRows(table, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.pb?.[table];
      if (!e || !(num(e.score) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', score: num(e.score), me: id === this.uid });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', score: local.score, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score);
    return rows;
  }

  // ---------- bridges (Bridge Engineer) ----------
  // Stars and solved levels of the campaign under be; keeps only improvements.
  submitBe(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !(run.stars > 0)) return Promise.resolve();
    const prev = this.myDoc()?.be;
    if (prev && num(prev.stars) >= run.stars && num(prev.levels) >= run.levels) return Promise.resolve();
    const entry = { stars: run.stars | 0, levels: run.levels | 0, at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', be: entry }, name);
  }

  // Ranked rows by stars, then solved levels; the local progress joins when it is not online (yet).
  beRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.be;
      if (!e || !(num(e.stars) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', stars: num(e.stars) | 0, levels: num(e.levels) | 0, me: id === this.uid });
    }
    if (local && local.stars > 0 && !rows.some((r) => r.me && r.stars >= local.stars)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', stars: local.stars, levels: local.levels | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.levels - a.levels);
    return rows;
  }

  // ---------- puzzle (Rope Physics) ----------
  // Stars and solved levels under rp; keeps only improvements.
  submitRp(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.stars)) return Promise.resolve();
    const prev = this.myDoc()?.rp;
    if (prev && num(prev.stars) >= run.stars && num(prev.levels) >= run.levels) return Promise.resolve();
    const entry = { stars: Math.max(0, run.stars | 0), levels: Math.max(0, run.levels | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', rp: entry }, name);
  }

  // Ranked rows by stars, then levels; the local progress joins when it is not online (yet).
  rpRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.rp;
      if (!e || !(num(e.stars) > 0 || num(e.levels) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', stars: num(e.stars) | 0, levels: num(e.levels) | 0, me: id === this.uid });
    }
    if (local && (local.stars > 0 || local.levels > 0) && !rows.some((r) => r.me && r.stars >= local.stars && r.levels >= local.levels)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', stars: local.stars, levels: local.levels, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.levels - a.levels);
    return rows;
  }

  // ---------- shop sim (Your Own PC Store) ----------
  // Chapter, finished jobs and money earned under ps; keeps only improvements.
  submitPs(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.jobs)) return Promise.resolve();
    const prev = this.myDoc()?.ps;
    if (prev && num(prev.jobs) >= run.jobs && num(prev.ch) >= run.ch && num(prev.earned) >= run.earned) return Promise.resolve();
    const entry = { ch: Math.max(1, Math.min(7, run.ch | 0)), jobs: Math.max(0, run.jobs | 0), earned: Math.max(0, Math.round(+run.earned || 0)), day: Math.max(1, run.day | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', ps: entry }, name);
  }

  // Ranked rows by finished jobs, then chapter; the local progress joins when it is not online (yet).
  psRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.ps;
      if (!e || !(num(e.jobs) > 0 || num(e.ch) > 1)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', jobs: num(e.jobs) | 0, ch: num(e.ch) | 0 || 1, earned: num(e.earned), me: id === this.uid });
    }
    if (local && (local.jobs > 0 || local.ch > 1) && !rows.some((r) => r.me && r.jobs >= local.jobs && r.ch >= local.ch)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', jobs: local.jobs, ch: local.ch, earned: local.earned, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.jobs - a.jobs || b.ch - a.ch || b.earned - a.earned);
    return rows;
  }

  // ---------- arcade racing (Overdrive X) ----------
  // Career stars, owned cars and level under ox; keeps only improvements.
  submitOx(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.stars)) return Promise.resolve();
    const prev = this.myDoc()?.ox;
    if (prev && num(prev.stars) >= run.stars && num(prev.cars) >= run.cars && num(prev.level) >= run.level) return Promise.resolve();
    const entry = { stars: Math.max(num(prev?.stars), run.stars | 0), cars: Math.max(num(prev?.cars), run.cars | 0), level: Math.max(num(prev?.level), run.level | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', ox: entry }, name);
  }

  // Ranked rows by career stars, then level; the local progress joins when it is not online (yet).
  oxRows(local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.ox;
      if (!e || !(num(e.stars) > 0 || num(e.level) > 1)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', stars: num(e.stars) | 0, cars: num(e.cars) | 0, level: num(e.level) | 0, me: id === this.uid });
    }
    if (local && (local.stars > 0 || local.level > 1) && !rows.some((r) => r.me && r.stars >= local.stars && r.level >= local.level)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', stars: local.stars | 0, cars: local.cars | 0, level: local.level | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.stars - a.stars || b.level - a.level || b.cars - a.cars);
    return rows;
  }

  // Time trial record per track under oxt.<track>; keeps only a faster time.
  submitOxTime(trackId, ms, carId, name) {
    if (!this.online || !this.canWrite || !this.uid || !/^[a-z]+-[a-z]+$/.test(trackId) || !Number.isFinite(ms)) return Promise.resolve();
    const prev = this.myDoc()?.oxt?.[trackId];
    if (prev && num(prev.ms) > 0 && num(prev.ms) <= ms) return Promise.resolve();
    const entry = { ms: Math.round(ms), car: String(carId || '').slice(0, 20), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', oxt: { [trackId]: entry } }, name);
  }

  oxTimeRows(trackId, localMs, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.oxt?.[trackId];
      if (!e || !(num(e.ms) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', ms: num(e.ms), me: id === this.uid });
    }
    if (localMs != null && Number.isFinite(localMs) && !rows.some((r) => r.me && r.ms <= localMs)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', ms: localMs, me: true, localOnly: true });
    }
    rows.sort((a, b) => a.ms - b.ms);
    return rows;
  }

  // Daily challenge: best score per player and day under oxd.<day id>.
  submitOxDaily(dayId, run, name) {
    if (!this.online || !this.canWrite || !this.uid || !/^d\d{8}$/.test(dayId) || !Number.isFinite(run.score)) return Promise.resolve();
    const prev = this.myDoc()?.oxd?.[dayId];
    if (prev && num(prev.score) >= run.score) return Promise.resolve();
    const entry = { score: Math.round(run.score), stars: run.stars | 0, mode: String(run.mode || '').slice(0, 12), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', oxd: { [dayId]: entry } }, name);
  }

  oxDailyRows(dayId, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.oxd?.[dayId];
      if (!e || !Number.isFinite(+e.score)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', score: num(e.score), stars: num(e.stars) | 0, me: id === this.uid });
    }
    if (local && local.score > 0 && !rows.some((r) => r.me && r.score >= local.score)) {
      const i = rows.findIndex((r) => r.me);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', score: local.score, stars: local.stars | 0, me: true, localOnly: true });
    }
    rows.sort((a, b) => b.score - a.score);
    return rows;
  }

  // ---------- flag quiz (Flaggenquiz) ----------
  // Mastered flags (of 195), the longest streak of right answers and the answers given, under fq.
  // Mastered flags can drop again after mistakes, so the current number is stored; the streak
  // and the answers only grow.
  submitFq(run, name) {
    if (!this.online || !this.canWrite || !this.uid || !Number.isFinite(run.mastered)) return Promise.resolve();
    const prev = this.myDoc()?.fq;
    const mastered = Math.max(0, Math.min(195, run.mastered | 0)), streak = Math.max(num(prev?.streak), run.streak | 0);
    if (prev && num(prev.mastered) === mastered && num(prev.streak) >= streak) return Promise.resolve();
    if (!prev && !mastered && !streak) return Promise.resolve();
    const entry = { mastered, streak, answers: Math.max(num(prev?.answers), run.answers | 0), at: new Date().toISOString() };
    return this.patchMine({ name: cleanName(name) || 'Spieler', fq: entry }, name);
  }

  // Ranked rows by mastered flags, or by the longest streak (metric 'streak'). This device's
  // state is the newest one and takes the player's place when it differs from what is online.
  fqRows(metric, local, localName) {
    const rows = [];
    for (const [id, d] of this.players) {
      const e = d?.fq;
      if (!e || !(num(e.mastered) > 0 || num(e.streak) > 0)) continue;
      rows.push({ id, name: cleanName(d.name) || 'Spieler', mastered: num(e.mastered) | 0, streak: num(e.streak) | 0, me: id === this.uid });
    }
    if (local && (local.mastered > 0 || local.streak > 0)) {
      const i = rows.findIndex((r) => r.me), mine = i >= 0 ? rows[i] : null;
      if (!mine || mine.mastered !== local.mastered || mine.streak < local.streak) {
        if (i >= 0) rows.splice(i, 1);
        rows.push({ id: this.uid || 'local', name: cleanName(localName) || 'Du', mastered: local.mastered | 0, streak: Math.max(local.streak | 0, mine ? mine.streak : 0), me: true, localOnly: true });
      }
    }
    rows.sort(metric === 'streak' ? (a, b) => b.streak - a.streak || b.mastered - a.mastered : (a, b) => b.mastered - a.mastered || b.streak - a.streak);
    return rows;
  }

  // ---------- site: likes and players ----------
  setLike(game, v, name) {
    return this.patchMine({ likes: { [game]: v } }, name);
  }

  likes(game) {
    let up = 0, down = 0;
    for (const d of this.players.values()) {
      // the climb was called Murmeli before
      const v = d?.likes?.[game] ?? (game === 'hoehenrausch' ? d?.likes?.murmeli : undefined);
      if (v === 1) up++;
      else if (v === -1) down++;
    }
    const my = this.myDoc()?.likes;
    return { up, down, mine: my?.[game] ?? (game === 'hoehenrausch' ? my?.murmeli : 0) ?? 0 };
  }

  // Remembers that this player played the game today (one write per game and day).
  markSeen(game, name) {
    const d = today();
    if (!this.online || !this.canWrite || !this.uid || !this.loaded) return;
    if (this.myDoc()?.seen?.[game] === d) return;
    this.patchMine({ seen: { [game]: d } }, name);
  }

  playerCount(game) {
    let n = 0;
    for (const d of this.players.values()) {
      if (d?.seen?.[game]) n++;
      else if (game === 'polyrush' && d?.times && Object.keys(d.times).length) n++;
      else if (game === 'firnwache' && (d?.fw || d?.fwd)) n++;
      else if (game === 'hoehenrausch' && (d?.up || d?.seen?.murmeli || (d?.jr && Object.keys(d.jr).length))) n++;
      else if (game === 'factory' && d?.ft) n++;
      else if (game === 'aircraft' && d?.aa) n++;
      else if (game === 'pinball' && d?.pb) n++;
      else if (game === 'bridge' && d?.be) n++;
      else if (game === 'rope' && d?.rp) n++;
      else if (game === 'overdrive' && (d?.ox || d?.oxt || d?.oxd)) n++;
      else if (game === 'pcstore' && d?.ps) n++;
      else if (game === 'flaggen' && d?.fq) n++;
      else if (game === 'wabbelball' && d?.wb) n++;
    }
    return n;
  }
}

export const lb = new Leaderboard();
