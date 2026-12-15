// Cloud saves. Every game keeps its progress in the browser (localStorage). While someone is
// signed in with an account, each of these entries is mirrored into Firestore
// (saves/<uid>/keys/<entry>), so the same progress is there on every device.
//
// Only Spielwerk's own entries take part (shared/savekeys.js). Whatever else lives in the browser
// storage of the same web address is never read, sent, restored or removed.
//
// How it works
//   * Every write of a game to localStorage is noticed (also from the PC store, which runs in its
//     own frame, and from other tabs) and marked with the time of the change. Entries are sent a
//     little later in one go, at the latest after a minute, and right away when the page is hidden.
//   * When the page opens, entries changed on another device since the last visit are fetched.
//     Per entry the newer change wins. Everything fetched is checked before it is used; a broken
//     entry is left out on its own and the others still arrive.
//   * The saves on this device belong to one owner: an account or the guest. The first sign-in
//     of an account on a device asks whether the guest's progress should go into the account.
//     Saves of another account are never shown to or taken over by the account signing in: they
//     are put aside (only what was not sent yet) and come back when that account signs in here.
//   * Every piece of work belongs to the account it was started for (`gen`): after a switch its
//     results are dropped, and the next account starts only when the old work is finished.
//
// Bookkeeping lives in localStorage under `spielwerk.sync`:
//   { uid, pull, keys: { <entry>: { t: changed, s: sent or fetched, n: chunks } } }
// Put-aside saves: `spielwerk.stash.<uid or guest>` = { at, keys: { <entry>: { v, t } } }
import { account, platform } from './backend.js';
import { isSaveKey, SHARED_KEYS } from './savekeys.js';

const META = 'spielwerk.sync';
const STASH = 'spielwerk.stash.';
const DEVICE = 'spielwerk.device'; // 'own' or 'shared': the last choice when signing out
const CHUNK = 250000; // characters per document, far below Firestore's 1 MiB per document
const MAX_PARTS = 16;
const MAX = CHUNK * MAX_PARTS; // larger entries stay on the device
const WAIT = 15000, MAX_WAIT = 60000;

const ls = (() => { try { return window.localStorage; } catch { return null; } })();
const raw = ls ? { set: Storage.prototype.setItem, remove: Storage.prototype.removeItem, clear: Storage.prototype.clear, get: Storage.prototype.getItem } : null;
const skip = (k) => !isSaveKey(k);
const get = (k) => { try { return raw.get.call(ls, k); } catch { return null; } };
const put = (k, v) => { try { raw.set.call(ls, k, v); return true; } catch { return false; } };
const drop = (k) => { try { raw.remove.call(ls, k); } catch { /* blocked */ } };

// ---------- bookkeeping ----------
let meta = { uid: '', pull: 0, keys: {} };
function loadMeta() {
  try {
    const m = JSON.parse(get(META) || 'null');
    meta = m && typeof m === 'object' ? { uid: String(m.uid || ''), pull: +m.pull || 0, keys: m.keys && typeof m.keys === 'object' ? m.keys : {} } : { uid: '', pull: 0, keys: {} };
    for (const k of Object.keys(meta.keys)) if (skip(k)) delete meta.keys[k];
  } catch { meta = { uid: '', pull: 0, keys: {} }; }
}
function saveMeta() { put(META, JSON.stringify(meta)); }
const entry = (k) => (meta.keys[k] ||= { t: 0, s: 0, n: 0 });
const dirty = (k) => { const m = meta.keys[k]; return !!m && (m.t || 0) > (m.s || 0); };
function localKeys() {
  const out = [];
  try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (!skip(k)) out.push(k); } } catch { /* blocked */ }
  return out;
}
const gameKeys = (keys) => keys.filter((k) => !SHARED_KEYS.has(k));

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
  skipped: 0, // entries in the cloud that were broken and left out
  conflict: null, // { kind: 'guest' | 'both', keys: [...], clash: [...] }
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // resolves once the saves of this visit are fetched (or there is nothing to fetch)
  ready: null,
  // the account this device's saves belong to ('' = guest)
  get uid() { return meta.uid; },
  // the choice when signing out: 'own' (keep the saves here) or 'shared' (remove them)
  get device() { return get(DEVICE) === 'shared' ? 'shared' : 'own'; },
  flush: () => flush(),
  resolve: (choice) => resolveConflict(choice),
  // before signing out: send what is open; on a shared device the saves then leave this device
  leave: (mode) => leaveDevice(mode),
};
function emit(extra) { for (const fn of [...listeners]) { try { fn(cloud, extra); } catch (e) { console.warn(e); } } }
function setState(s, error = '') { cloud.state = s; cloud.error = error; emit(); }
let readyDone;
cloud.ready = new Promise((r) => { readyDone = r; });
function ready() { if (readyDone) { readyDone(); readyDone = null; } }

// ---------- following the account ----------
let cur = ''; // uid whose saves are mirrored right now
let gen = 0; // counts account switches; work of an older one is dropped
let fb = null; // { fs, F }
const live = (g, uid) => g === gen && cur === uid;
if (!account.configured || !ls) ready();
account.on(() => {
  if (account.status === 'loading') return;
  const uid = account.signedIn ? account.uid : '';
  if (!uid) ready(); // guests have nothing to fetch
  if (uid === cur) return;
  cur = uid;
  const g = ++gen;
  clearTimeout(timer); timer = 0; firstDirty = 0;
  cloud.conflict = null; pending = null;
  switchTo(uid, g);
});

async function switchTo(uid, g) {
  // the work of the previous account ends first; what it brings back is dropped (gen)
  while (flushing) { try { await flushing; } catch { /* reported there */ } }
  if (g !== gen) return;
  if (!uid) { setState('off'); ready(); return; }
  setState('syncing');
  const c = await platform.firebase();
  if (!c || !live(g, uid)) { ready(); return; }
  fb = { fs: c.fs, F: c.F };
  try {
    if (meta.uid === uid) {
      const changed = await pull(uid, g);
      if (!live(g, uid)) return;
      setState('idle');
      if (changed.length) emit({ applied: changed });
      await flush();
    } else await firstSync(uid, g);
  } catch (e) {
    console.warn('Spielwerk: Spielstände nicht abgeglichen', e);
    if (live(g, uid)) setState('error', 'Die Spielstände konnten nicht mit deinem Konto abgeglichen werden. Sie bleiben auf diesem Gerät und werden später nochmals gesendet.');
  }
  ready();
}

// ---------- reading from the cloud ----------
const docId = (k) => 'k_' + encodeURIComponent(k).replace(/\./g, '%2E');
const col = (uid) => fb.F.collection(fb.fs, 'saves', uid, 'keys');
const okInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// all entries (or only those changed since the last visit): Map key -> { value, del, t, n }.
// Every document is checked before anything is put together; broken ones are left out.
async function fetchEntries(uid, since) {
  const { F } = fb;
  const q = since ? F.query(col(uid), F.where('st', '>', F.Timestamp.fromMillis(since))) : col(uid);
  const snap = await F.getDocs(q);
  const heads = new Map(), parts = new Map();
  let newest = since || 0, bad = 0;
  for (const d of snap.docs) {
    const x = d.data();
    const st = x.st?.toMillis?.() || 0;
    if (st > newest) newest = st;
    if (typeof x.k !== 'string' || skip(x.k)) continue; // not a Spielwerk entry: stays where it is, unused
    if (!okInt(x.t, 0, 1e14) || typeof x.v !== 'string' || x.v.length > CHUNK) { bad++; continue; }
    if (x.i !== undefined) {
      if (!okInt(x.i, 1, MAX_PARTS - 1) || d.id !== `${docId(x.k)}~${x.i}`) { bad++; continue; }
      parts.set(`${x.k}\u0000${x.i}\u0000${x.t}`, x.v);
    } else {
      if (d.id !== docId(x.k) || (x.del !== true && !okInt(x.n, 1, MAX_PARTS))) { bad++; continue; }
      heads.set(x.k, { del: x.del === true, t: x.t, n: x.del === true ? 0 : x.n, v: x.v });
    }
  }
  const out = new Map();
  for (const [k, h] of heads) {
    if (h.del) { out.set(k, { del: true, t: h.t, n: 0 }); continue; }
    let value = h.v;
    for (let i = 1; i < h.n && value !== null; i++) {
      let p = parts.get(`${k}\u0000${i}\u0000${h.t}`);
      if (p === undefined) {
        // a part that did not change with this query: read it on its own
        const s = await F.getDoc(F.doc(col(uid), `${docId(k)}~${i}`));
        const d = s.exists() ? s.data() : null;
        p = d && d.t === h.t && d.k === k && typeof d.v === 'string' && d.v.length <= CHUNK ? d.v : undefined;
      }
      value = p === undefined ? null : value + p;
    }
    if (value === null || value.length > MAX) { bad++; continue; }
    out.set(k, { del: false, value, t: h.t, n: h.n });
  }
  return { entries: out, newest, bad };
}

// entries changed elsewhere since the last visit; the newer side wins
async function pull(uid, g) {
  const { entries, newest, bad } = await fetchEntries(uid, meta.pull);
  if (!live(g, uid)) return [];
  cloud.skipped = bad;
  const changed = [];
  for (const [k, e] of entries) {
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
  if (skip(k)) return false;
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
  while (flushing) await flushing.catch(() => {});
  if (!cur || meta.uid !== cur || !Object.keys(meta.keys).some(dirty)) return;
  clearTimeout(timer); timer = 0; firstDirty = 0;
  const uid = cur, g = gen;
  flushing = (async () => {
    const keys = Object.keys(meta.keys).filter((k) => !skip(k) && dirty(k));
    if (!keys.length) return;
    const { F, fs } = fb;
    let batch = F.writeBatch(fs), size = 0, ops = 0;
    const sent = [];
    const commit = async () => {
      if (!ops) return;
      await batch.commit();
      // the bookkeeping changes only if the account is still the same (see `gen`)
      if (live(g, uid)) {
        for (const [k, t, n] of sent) { const m = entry(k); m.s = Math.max(m.s || 0, t); m.n = n; }
        saveMeta();
      }
      sent.length = 0;
      batch = F.writeBatch(fs); size = 0; ops = 0;
    };
    for (const k of keys) {
      if (!live(g, uid)) return;
      const m = entry(k), t = m.t, value = get(k);
      if (value !== null && value.length > MAX) continue; // too big for the cloud: stays here (and counts as not sent)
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
    if (!live(g, uid)) return;
    cloud.savedAt = Date.now();
    if (cloud.state !== 'conflict') setState('idle');
  })().catch((e) => {
    console.warn('Spielwerk: Spielstände nicht gesendet', e);
    if (live(g, uid)) { setState('error', 'Die Spielstände konnten gerade nicht gesendet werden. Sie sind auf diesem Gerät sicher und werden später nochmals gesendet.'); schedule(); }
  }).finally(() => { flushing = null; });
  return flushing;
}
function chunk(s) {
  if (s.length <= CHUNK) return [s];
  const out = [];
  for (let i = 0; i < s.length; i += CHUNK) out.push(s.slice(i, i + CHUNK));
  return out;
}

// ---------- saves of someone else on this device ----------
// What another owner (account or guest) has not sent yet is put aside under spielwerk.stash.<owner>,
// everything of theirs is then removed from the games' entries. Returns false when there is no room
// to put it aside: then nothing is removed.
function stashOut(owner) {
  const keys = localKeys();
  const keep = {};
  for (const k of keys) {
    const v = get(k);
    if (v === null) continue;
    // an account's entries that are in its cloud already need no copy; a guest's always do
    if (owner !== 'guest' && !dirty(k)) continue;
    keep[k] = { v, t: meta.keys[k]?.t || Date.now() };
  }
  if (Object.keys(keep).length) {
    const prev = readStash(owner);
    if (!put(STASH + owner, JSON.stringify({ at: Date.now(), keys: { ...(prev?.keys || {}), ...keep } }))) return false;
  }
  for (const k of keys) drop(k);
  meta = { uid: '', pull: 0, keys: {} };
  saveMeta();
  return true;
}
function readStash(owner) {
  try {
    const s = JSON.parse(get(STASH + owner) || 'null');
    if (!s || typeof s !== 'object' || !s.keys || typeof s.keys !== 'object') return null;
    const keys = {};
    for (const [k, e] of Object.entries(s.keys)) if (!skip(k) && e && typeof e.v === 'string' && Number.isFinite(+e.t)) keys[k] = { v: e.v, t: +e.t };
    return { at: +s.at || 0, keys };
  } catch { return null; }
}
// the guest's put-aside saves come back to the device (after an account left it)
function stashIn(owner) {
  const s = readStash(owner);
  if (!s) return [];
  const back = [];
  for (const [k, e] of Object.entries(s.keys)) if (put(k, e.v)) back.push(k);
  drop(STASH + owner);
  return back;
}

// ---------- the first sign-in of an account on this device ----------
let pending = null; // { uid, g, entries }
async function firstSync(uid, g) {
  const { entries, newest, bad } = await fetchEntries(uid, 0);
  if (!live(g, uid)) return;
  cloud.skipped = bad;
  // saves of another account: put aside (they come back when that account signs in here)
  if (meta.uid && meta.uid !== uid) {
    if (!stashOut(meta.uid)) {
      setState('error', 'Auf diesem Gerät liegen noch nicht gesendete Spielstände eines anderen Kontos, und es ist kein Platz, sie beiseitezulegen. Melde dich mit jenem Konto an, damit sie gesendet werden.');
      return;
    }
  }
  // this account's own changes put aside earlier on this device count like newer cloud entries
  const live2 = new Map([...entries].filter(([, e]) => !e.del));
  for (const [k, e] of Object.entries(readStash(uid)?.keys || {})) {
    if (!live2.has(k) || live2.get(k).t < e.t) live2.set(k, { del: false, value: e.v, t: e.t, n: 1, stash: true });
  }
  meta.pull = newest;
  const local = gameKeys(localKeys());
  // progress of the guest on this device: only with consent into the account
  if (!meta.uid && local.length) {
    const clash = local.filter((k) => live2.has(k) && get(k) !== live2.get(k).value);
    pending = { uid, g, entries: live2 };
    cloud.conflict = { kind: 'guest', keys: local, clash };
    setState('conflict');
    return;
  }
  await combine(uid, g, live2, null);
}

// both sides together: entries on one side only go to the other; `prefer` decides the entries
// both sides have ('cloud' or 'device')
async function combine(uid, g, cloudEntries, prefer) {
  const changed = [];
  const now = Date.now();
  for (const [k, e] of cloudEntries) {
    const here = get(k);
    const m = entry(k);
    // a shared entry (name, likes) on both sides: the account's state counts
    const takeCloud = here === null || prefer === 'cloud' || (SHARED_KEYS.has(k) && prefer !== 'device');
    // an own change put aside on this device has not reached the cloud yet: it is sent
    if (here !== null && here === e.value) { Object.assign(m, { t: e.t, s: e.stash ? 0 : e.t, n: e.n }); continue; }
    if (takeCloud) { if (applyLocal(k, e)) changed.push(k); Object.assign(m, { t: e.t, s: e.stash ? 0 : e.t, n: e.n }); }
    else { m.t = Math.max(now, e.t + 1); m.s = e.t; m.n = e.n; }
  }
  // entries only on this device go up
  for (const k of localKeys()) if (!cloudEntries.has(k)) { const m = entry(k); m.t = Math.max(m.t || 0, now); m.s = 0; }
  if (!live(g, uid)) return;
  meta.uid = uid;
  saveMeta();
  drop(STASH + uid);
  cloud.conflict = null; pending = null;
  setState('idle');
  if (changed.length) emit({ applied: changed, first: true });
  await flush();
}

// choice: 'import' (guest progress into the account; where both differ the account wins),
// 'import-device' (the same, but the device wins), 'skip' (keep the guest progress aside)
async function resolveConflict(choice) {
  if (!pending || !live(pending.g, pending.uid)) return;
  const { uid, g, entries } = pending;
  setState('syncing');
  try {
    if (choice === 'skip') {
      if (!stashOut('guest')) { setState('error', 'Kein Platz, um die Gast-Spielstände beiseitezulegen. Übernimm sie oder melde dich ab.'); return; }
      await combine(uid, g, entries, 'cloud');
    } else await combine(uid, g, entries, choice === 'import-device' ? 'device' : 'cloud');
  } catch (e) {
    console.warn(e);
    if (live(g, uid)) setState('error', 'Das Zusammenführen hat nicht geklappt. Versuch es nochmals.');
  }
  ready();
}

// ---------- signing out ----------
// mode 'own': the saves stay on this device (it belongs to this account). mode 'shared': they
// leave the device after sending; what could not be sent is put aside for this account. A guest
// progress put aside earlier comes back. Returns { removed, kept } for the message.
async function leaveDevice(mode) {
  put(DEVICE, mode === 'shared' ? 'shared' : 'own');
  if (cur && meta.uid === cur) await flush();
  if (mode !== 'shared' || !meta.uid) return { removed: false };
  const owner = meta.uid;
  const ok = stashOut(owner);
  if (!ok) return { removed: false, full: true };
  stashIn('guest');
  meta.uid = '';
  saveMeta();
  return { removed: true };
}
