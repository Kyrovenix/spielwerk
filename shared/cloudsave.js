// Cloud saves. Every game keeps its progress in the browser (localStorage). While someone is
// signed in with an account, each of these entries is mirrored into Firestore
// (saves/<uid>/keys/<entry>), so the same progress is there on every device.
//
// How it works
//   * Every write of a game to localStorage is noticed (also from the PC store, which runs in its
//     own frame) and marked with the time of the change. Entries are sent a little later in one
//     go, at the latest after a minute, and right away when the page is hidden or closed.
//   * When the page opens, entries changed on another device since the last visit are fetched.
//     Per entry the newer change wins.
//   * The first sign-in on a device brings both sides together: what exists on one side only is
//     copied to the other; where both have different states of the same game the player decides.
//     A device that last belonged to another account is never mixed into this one.
//
// Bookkeeping lives in localStorage under `spielwerk.sync`:
//   { uid, pull, keys: { <entry>: { t: changed, s: sent or fetched, n: chunks } } }
import { account, platform } from './backend.js';

const META = 'spielwerk.sync';
const SKIP = [/^spielwerk\.sync$/, /^firebase/i, /^__/, /\.(bak|bad|broken|tmp)$/];
const SHARED = new Set(['spielwerk.profile', 'spielwerk.site']); // name and likes: never a reason to ask
const CHUNK = 250000; // characters per document, far below Firestore's 1 MiB per document
const MAX = 4000000; // larger entries stay on the device
const WAIT = 15000, MAX_WAIT = 60000;

const ls = (() => { try { return window.localStorage; } catch { return null; } })();
const raw = ls ? { set: Storage.prototype.setItem, remove: Storage.prototype.removeItem, clear: Storage.prototype.clear, get: Storage.prototype.getItem } : null;
const skip = (k) => typeof k !== 'string' || SKIP.some((r) => r.test(k));
const get = (k) => { try { return raw.get.call(ls, k); } catch { return null; } };

// ---------- bookkeeping ----------
let meta = { uid: '', pull: 0, keys: {} };
function loadMeta() {
  try {
    const m = JSON.parse(get(META) || 'null');
    meta = m && typeof m === 'object' ? { uid: String(m.uid || ''), pull: +m.pull || 0, keys: m.keys && typeof m.keys === 'object' ? m.keys : {} } : { uid: '', pull: 0, keys: {} };
  } catch { meta = { uid: '', pull: 0, keys: {} }; }
}
function saveMeta() { try { raw.set.call(ls, META, JSON.stringify(meta)); } catch { /* full */ } }
const entry = (k) => (meta.keys[k] ||= { t: 0, s: 0, n: 0 });
const dirty = (k) => { const m = meta.keys[k]; return !!m && (m.t || 0) > (m.s || 0); };
function localKeys() {
  const out = [];
  try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (!skip(k)) out.push(k); } } catch { /* blocked */ }
  return out;
}

// ---------- notice every change ----------
function touched(k) {
  if (skip(k)) return;
  entry(k).t = Math.max(Date.now(), (meta.keys[k].s || 0) + 1);
  saveMeta();
  schedule();
}
if (ls && account.configured) {
  loadMeta();
  Storage.prototype.setItem = function (k, v) { const r = raw.set.call(this, k, v); if (this === ls) touched(String(k)); return r; };
  Storage.prototype.removeItem = function (k) { const had = this === ls && get(String(k)) !== null; const r = raw.remove.call(this, k); if (had) touched(String(k)); return r; };
  Storage.prototype.clear = function () { const keys = this === ls ? localKeys() : []; const r = raw.clear.call(this); keys.forEach(touched); return r; };
  // other frames and tabs of the site (the PC store runs in its own frame)
  addEventListener('storage', (e) => {
    if (e.storageArea !== ls) return;
    if (e.key === META || e.key === null) { loadMeta(); return; }
    touched(e.key);
  });
}

// ---------- state for the page ----------
const listeners = new Set();
export const cloud = {
  // off (no account) · syncing · idle · error · conflict (the player has to choose)
  state: 'off',
  error: '',
  savedAt: 0,
  conflict: null, // { foreign, keys: [...] }
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // resolves once the saves of this visit are fetched (or there is nothing to fetch)
  ready: null,
  // the account this device's saves are brought together with
  get uid() { return meta.uid; },
  flush: () => flush(),
  resolve: (choice) => resolveConflict(choice),
  // remove all saves of the games from this device (after signing out on a shared device)
  async forgetDevice() {
    for (const k of localKeys()) { if (k !== 'spielwerk.profile') { try { raw.remove.call(ls, k); } catch { /* blocked */ } } }
    meta = { uid: '', pull: 0, keys: {} };
    saveMeta();
  },
};
function emit(extra) { for (const fn of [...listeners]) { try { fn(cloud, extra); } catch (e) { console.warn(e); } } }
function setState(s, error = '') { cloud.state = s; cloud.error = error; emit(); }
let readyDone;
cloud.ready = new Promise((r) => { readyDone = r; });
function ready() { if (readyDone) { readyDone(); readyDone = null; } }

// ---------- following the account ----------
let cur = ''; // uid whose saves are mirrored right now
let fb = null; // { fs, F }
if (!account.configured || !ls) ready();
account.on(() => {
  if (account.status === 'loading') return;
  const uid = account.signedIn ? account.uid : '';
  if (!uid) ready(); // guests have nothing to fetch
  if (uid === cur) return;
  cur = uid;
  clearTimeout(timer); timer = 0; firstDirty = 0;
  if (!uid) { cloud.conflict = null; setState('off'); ready(); return; }
  begin(uid);
});

async function begin(uid) {
  setState('syncing');
  const c = await platform.firebase();
  if (!c || cur !== uid) { ready(); return; }
  fb = { fs: c.fs, F: c.F };
  try {
    if (meta.uid === uid) {
      const changed = await pull(uid, false);
      if (cur !== uid) return;
      setState('idle');
      if (changed.length) emit({ applied: changed });
      await flush();
    } else await firstSync(uid);
  } catch (e) {
    console.warn('Spielwerk: Spielstände nicht abgeglichen', e);
    if (cur === uid) setState('error', 'Die Spielstände konnten nicht mit deinem Konto abgeglichen werden. Sie bleiben auf diesem Gerät und werden später nochmals gesendet.');
  }
  ready();
}

// ---------- reading from the cloud ----------
const docId = (k) => 'k_' + encodeURIComponent(k).replace(/\./g, '%2E');
const col = (uid) => fb.F.collection(fb.fs, 'saves', uid, 'keys');

// all entries (or only those changed since the last visit): Map key -> { value, del, t, n, st }
async function fetchEntries(uid, since) {
  const { F } = fb;
  const q = since ? F.query(col(uid), F.where('st', '>', F.Timestamp.fromMillis(since))) : col(uid);
  const snap = await F.getDocs(q);
  const heads = new Map(), parts = new Map();
  let newest = since || 0;
  for (const d of snap.docs) {
    const x = d.data();
    const st = x.st?.toMillis?.() || 0;
    if (st > newest) newest = st;
    if (typeof x.k !== 'string') continue;
    if (x.i) parts.set(`${x.k}\u0000${x.i}\u0000${x.t}`, String(x.v ?? ''));
    else heads.set(x.k, { del: !!x.del, t: +x.t || 0, n: +x.n || 1, v: String(x.v ?? ''), st });
  }
  const out = new Map();
  for (const [k, h] of heads) {
    if (h.del) { out.set(k, { del: true, t: h.t, n: 0 }); continue; }
    let value = h.v;
    for (let i = 1; i < h.n; i++) {
      let p = parts.get(`${k}\u0000${i}\u0000${h.t}`);
      if (p === undefined) {
        // a part that did not change with this query: read it on its own
        const s = await F.getDoc(F.doc(col(uid), `${docId(k)}~${i}`));
        p = s.exists() && +s.data().t === h.t ? String(s.data().v ?? '') : undefined;
      }
      if (p === undefined) { value = null; break; }
      value += p;
    }
    if (value !== null) out.set(k, { del: false, value, t: h.t, n: h.n });
  }
  return { entries: out, newest };
}

// entries changed elsewhere since the last visit; the newer side wins
async function pull(uid, full) {
  const { entries, newest } = await fetchEntries(uid, full ? 0 : meta.pull);
  if (cur !== uid) return [];
  const changed = [];
  for (const [k, e] of entries) {
    if (skip(k)) continue;
    const m = entry(k);
    if (e.t <= (m.s || 0)) continue; // known already
    if (dirty(k) && (m.t || 0) >= e.t) continue; // changed here later: will be sent
    if (applyLocal(k, e)) changed.push(k);
    Object.assign(m, { t: e.t, s: e.t, n: e.n });
  }
  meta.pull = Math.max(meta.pull, newest);
  saveMeta();
  return changed;
}

function applyLocal(k, e) {
  const before = get(k);
  try {
    if (e.del) raw.remove.call(ls, k);
    else raw.set.call(ls, k, e.value);
  } catch (err) { console.warn('Spielwerk: Spielstand passt nicht in den Speicher', k, err); return false; }
  return before !== (e.del ? null : e.value);
}

// ---------- writing to the cloud ----------
let timer = 0, firstDirty = 0, flushing = null;
function schedule() {
  if (!cur || cloud.state === 'conflict') return;
  const now = Date.now();
  if (!firstDirty) firstDirty = now;
  clearTimeout(timer);
  timer = setTimeout(() => { flush(); }, Math.max(0, Math.min(WAIT, firstDirty + MAX_WAIT - now)));
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', () => flush());
}

async function flush() {
  // nothing goes up before this device and the account have been brought together
  if (!cur || !fb || meta.uid !== cur || cloud.state === 'conflict') return;
  while (flushing) await flushing;
  if (!cur || meta.uid !== cur || !Object.keys(meta.keys).some(dirty)) return;
  clearTimeout(timer); timer = 0; firstDirty = 0;
  const uid = cur;
  flushing = (async () => {
    const keys = Object.keys(meta.keys).filter((k) => !skip(k) && dirty(k));
    if (!keys.length) return;
    const { F, fs } = fb;
    let batch = F.writeBatch(fs), size = 0, ops = 0;
    const sent = [];
    const commit = async () => {
      if (!ops) return;
      await batch.commit();
      for (const [k, t, n] of sent) { const m = entry(k); m.s = Math.max(m.s || 0, t); m.n = n; }
      sent.length = 0;
      saveMeta();
      batch = F.writeBatch(fs); size = 0; ops = 0;
    };
    for (const k of keys) {
      const m = entry(k), t = m.t, value = get(k);
      if (value !== null && value.length > MAX) { m.s = t; continue; }
      const parts = value === null ? [] : chunk(value);
      const n = parts.length;
      if (ops + n + (m.n || 0) + 1 > 450 || size + (value?.length || 0) > 3000000) await commit();
      const base = { k, t, st: F.serverTimestamp() };
      batch.set(F.doc(col(uid), docId(k)), value === null ? { ...base, del: true, n: 0, v: '' } : { ...base, del: false, n, v: parts[0] });
      for (let i = 1; i < n; i++) batch.set(F.doc(col(uid), `${docId(k)}~${i}`), { ...base, i, v: parts[i] });
      for (let i = Math.max(1, n); i < (m.n || 0); i++) batch.delete(F.doc(col(uid), `${docId(k)}~${i}`));
      ops += Math.max(1, n) + Math.max(0, (m.n || 0) - Math.max(1, n));
      size += value?.length || 0;
      sent.push([k, t, n]);
    }
    await commit();
    cloud.savedAt = Date.now();
    if (cloud.state !== 'conflict') setState('idle');
  })().catch((e) => {
    console.warn('Spielwerk: Spielstände nicht gesendet', e);
    if (cur === uid) { setState('error', 'Die Spielstände konnten gerade nicht gesendet werden. Sie sind auf diesem Gerät sicher und werden später nochmals gesendet.'); schedule(); }
  }).finally(() => { flushing = null; });
  return flushing;
}
function chunk(s) {
  if (s.length <= CHUNK) return [s];
  const out = [];
  for (let i = 0; i < s.length; i += CHUNK) out.push(s.slice(i, i + CHUNK));
  return out;
}

// ---------- the first sign-in on this device ----------
let pending = null; // { uid, entries }
async function firstSync(uid) {
  const { entries, newest } = await fetchEntries(uid, 0);
  if (cur !== uid) return;
  const live = new Map([...entries].filter(([k, e]) => !e.del && !skip(k)));
  const local = localKeys();
  const foreign = !!meta.uid && meta.uid !== uid; // this device belongs to another account
  const games = (keys) => keys.filter((k) => !SHARED.has(k));
  const localGames = games(local), cloudGames = games([...live.keys()]);
  const conflicts = [...new Set([...localGames, ...cloudGames])].filter((k) => live.has(k) && get(k) !== null && get(k) !== live.get(k).value);
  meta.pull = newest;
  if (foreign && localGames.length) {
    pending = { uid, entries: live };
    cloud.conflict = { foreign: true, keys: localGames };
    setState('conflict');
    return;
  }
  if (conflicts.length) {
    pending = { uid, entries: live };
    cloud.conflict = { foreign: false, keys: conflicts };
    setState('conflict');
    return;
  }
  await combine(uid, live, null);
}

// both sides together: entries on one side only go to the other; `prefer` decides the entries
// both sides have ('cloud' or 'device'); with `replace` the device takes the account's state only
async function combine(uid, live, prefer, replace = false) {
  const changed = [];
  const now = Date.now();
  if (replace) {
    meta.keys = {};
    for (const k of localKeys()) {
      if (k === 'spielwerk.profile' || live.has(k)) continue;
      try { raw.remove.call(ls, k); changed.push(k); } catch { /* blocked */ }
      delete meta.keys[k];
    }
  }
  for (const [k, e] of live) {
    const here = get(k);
    const m = entry(k);
    // a shared entry (name, likes) on both sides: the account's state counts
    const takeCloud = here === null || prefer === 'cloud' || replace || (SHARED.has(k) && prefer !== 'device');
    if (here !== null && here === e.value) { Object.assign(m, { t: e.t, s: e.t, n: e.n }); continue; }
    if (takeCloud) { if (applyLocal(k, e)) changed.push(k); Object.assign(m, { t: e.t, s: e.t, n: e.n }); }
    else { m.t = Math.max(now, e.t + 1); m.s = e.t; m.n = e.n; }
  }
  // entries only on this device go up
  if (!replace) for (const k of localKeys()) if (!live.has(k)) { const m = entry(k); m.t = Math.max(m.t || 0, now); m.s = 0; }
  meta.uid = uid;
  saveMeta();
  cloud.conflict = null; pending = null;
  setState('idle');
  if (changed.length) emit({ applied: changed, first: true });
  await flush();
}

async function resolveConflict(choice) {
  if (!pending || cur !== pending.uid) return;
  const { uid, entries } = pending;
  const foreign = !!cloud.conflict?.foreign;
  setState('syncing');
  try {
    if (foreign && choice === 'cloud') await combine(uid, entries, 'cloud', true);
    else if (foreign) {
      // this device's state becomes the account's: what the account has beyond it is removed
      const { F, fs } = fb;
      const keep = new Set(localKeys());
      const batch = F.writeBatch(fs);
      let ops = 0;
      for (const [k, e] of entries) {
        if (keep.has(k)) continue;
        batch.set(F.doc(col(uid), docId(k)), { k, t: Date.now(), st: F.serverTimestamp(), del: true, n: 0, v: '' });
        for (let i = 1; i < (e.n || 1); i++) batch.delete(F.doc(col(uid), `${docId(k)}~${i}`));
        if (++ops > 400) break;
      }
      if (ops) await batch.commit();
      meta.keys = {};
      await combine(uid, new Map([...entries].filter(([k]) => keep.has(k))), 'device');
    } else await combine(uid, entries, choice === 'device' ? 'device' : 'cloud');
  } catch (e) {
    console.warn(e);
    setState('error', 'Das Zusammenführen hat nicht geklappt. Versuch es nochmals.');
  }
  ready();
}
