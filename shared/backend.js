// Spielwerk's online services on Firebase's free Spark plan.
//
//   Accounts       Firebase Authentication: e-mail and password for players who want to appear in
//                  the leaderboards and keep their saves in the cloud. Everybody else is signed in
//                  silently and anonymously, so guests can play online with just a name.
//   Database       Cloud Firestore (see firebase/firestore.rules for every collection): the public
//                  leaderboard under a public player id (board/*, shared/net.js), the site settings
//                  of the owner (site/config), the directory of player names for the owner
//                  (players/*), blocks and bans (mod/*), private names and saves (users/*, saves/*).
//   Online rooms   Realtime Database: rooms/<room> with seats (seat/<n> = account, readable only by
//                  the rules) and the presence of every seat (peers/<n>). Only who holds a seat reads
//                  and writes in the room; seat 0 is the host who created it. The search for an
//                  opponent meets in lobby/<game>.
//   Party rooms    Realtime Database: ma/<code> for Meme Area, up to 16 players and 8 spectators, the
//                  host can change (meta/h). Seats are claimed together with a random token
//                  (mem/<account> -> token -> tok/<token> = seat), so the host can remove a player
//                  by token without ever seeing account ids. Public rooms are announced in lobby/ma.
//
// The site and the games only use the small interface they used on their first host:
//   platform.use('db')    -> { collection(path), doc(path), query(...), batch(), tx(fn), ... }
//   platform.use('user')  -> { id(), can('data.write'), isOwner() }
//   platform.use('room')  -> { join(name, {create, seats, player}) -> room, lobby(game) -> room }
//                            room: { seat, host, presence(state), peers(), onPeers(cb), onGone(cb), leave() }
//   platform.use('party') -> { create(game, opts), join(game, code, opts), rooms(game), serverNow() }
//                            party: { code, seat, on(path, cb), get, set, update, remove, tx, presence, leave }
//   platform.use('admin') -> the owner's tools (only for the owner, the rules check again)
// plus `account` (sign-up, sign-in, sign-out), `moderation` (bans and a blocked name of this
// browser's account) and `directory` (the entry with the player's name for the owner).
import { firebaseConfig } from '../firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.0/';
const PRESENCE_MAX = 8000; // characters of one presence (JSON), also in the rules
const LOBBY_MAX = 1500;
const LOBBY_GAMES = ['wb', 'ma']; // Wabbelball: search for an opponent; Meme Area: public rooms
// a room lives this long; the host extends it every half hour while it is open. The rules allow at
// most 6 h by the server's clock, so a device whose clock is up to 3 h off can still open rooms.
const ROOM_HOURS = 3;
const ROOM_RE = /^(wb|ox)-[a-z0-9]{4,8}$/;
const SEATS = '1234567';

// Local tests against the Firebase emulators: http://localhost:<port>/?emu
const EMU = (() => {
  try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu'); } catch { return false; }
})();
const CONFIG = EMU
  ? { apiKey: 'demo-key', authDomain: 'demo-spielwerk.firebaseapp.com', projectId: 'demo-spielwerk', databaseURL: 'https://demo-spielwerk-default-rtdb.firebaseio.com', appId: 'demo' }
  : firebaseConfig;
const CONFIGURED = !!(CONFIG && typeof CONFIG === 'object' && CONFIG.apiKey && CONFIG.projectId);

const fail = (code, message = code) => Object.assign(new Error(message), { code });
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const readLocal = (k) => { try { return JSON.parse(store?.getItem(k) || 'null'); } catch { return null; } };
const writeLocal = (k, v) => { try { store?.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };

// ---------- start ----------
let ctx = null; // { app, auth, fs, rtdb, A, F, R } once Firebase is loaded
let bootP = null;

export function boot() {
  if (bootP) return bootP;
  bootP = (async () => {
    if (!CONFIGURED) return null;
    const [appM, A, F, R] = await Promise.all(['app', 'auth', 'firestore', 'database'].map((n) => import(`${SDK}firebase-${n}.js`)));
    const app = appM.initializeApp(CONFIG);
    const auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] });
    auth.languageCode = 'de';
    const fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
    const rtdb = CONFIG.databaseURL ? R.getDatabase(app) : null;
    if (EMU) {
      A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      F.connectFirestoreEmulator(fs, '127.0.0.1', 8080);
      if (rtdb) R.connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
    }
    ctx = { app, auth, fs, rtdb, A, F, R };
    let started = false;
    A.onAuthStateChanged(auth, (u) => {
      onUser(u);
      // signed out from elsewhere (session expired, account deleted): continue as a guest
      if (!u && started && !signingOut) guestSignIn();
    });
    await auth.authStateReady();
    if (!auth.currentUser) await guestSignIn();
    else {
      onUser(auth.currentUser);
      // maybe the e-mail was confirmed since the last visit
      if (!auth.currentUser.isAnonymous && !auth.currentUser.emailVerified) refreshUser().catch(() => {});
    }
    started = true;
    return ctx;
  })().catch((e) => {
    console.warn('Spielwerk: Online-Dienste nicht verbunden', e);
    account.status = 'error';
    account.problem = 'Keine Verbindung zu den Online-Diensten. Prüf dein Internet und lade die Seite neu.';
    emit();
    return null;
  });
  return bootP;
}

// Guests get an anonymous account: it costs nothing, needs no input and lets them join rooms.
let signingOut = false;
let guestP = null;
function guestSignIn() {
  guestP ||= guestSignInOnce().finally(() => { guestP = null; });
  return guestP;
}
async function guestSignInOnce() {
  if (ctx.auth.currentUser) return;
  try { onUser((await ctx.A.signInAnonymously(ctx.auth)).user); } catch (e) {
    console.warn('Spielwerk: anonyme Anmeldung nicht möglich (in Firebase eingeschaltet?)', e?.code || e);
    account.status = 'guest';
    account.uid = null;
    emit();
  }
}

// ---------- the account of this browser ----------
const listeners = new Set();
function emit() { for (const fn of [...listeners]) { try { fn(account); } catch (e) { console.warn(e); } } }

// The password rule of the site. Firebase checks it again (Authentication > Settings >
// Password policy, see docs/betrieb.md); the form only says it early and in plain words.
export const PASSWORD_MIN = 8;

export const account = {
  // off: no Firebase configured · loading · guest (anonymous or nobody) · unverified (account,
  // e-mail not confirmed yet) · member (account with confirmed e-mail) · error
  status: CONFIGURED ? 'loading' : 'off',
  uid: null,
  email: '',
  first: '',
  last: '',
  admin: false, // true or false; null while it is being checked
  problem: '',
  get configured() { return CONFIGURED; },
  get signedIn() { return this.status === 'member' || this.status === 'unverified'; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  // New account: first and last name, e-mail, password. A guest keeps the same user id (the
  // anonymous account is turned into the real one), so nothing of this visit is lost.
  async register({ first, last, email, password }) {
    const c = await need();
    first = clip(first, 40); last = clip(last, 40); email = String(email || '').trim();
    if (!first || !last) throw fail('auth/missing-name');
    await checkPassword(c, password);
    let u = c.auth.currentUser;
    try {
      if (u && u.isAnonymous) u = (await c.A.linkWithCredential(u, c.A.EmailAuthProvider.credential(email, password))).user;
      else u = (await c.A.createUserWithEmailAndPassword(c.auth, email, password)).user;
    } catch (e) { throw authError(e); }
    try { await c.A.updateProfile(u, { displayName: `${first} ${last}` }); } catch (e) { console.warn(e); }
    // the e-mail address stays in Authentication only (not a second time in the database)
    try { await c.F.setDoc(c.F.doc(c.fs, 'users', u.uid), { first, last, created: c.F.serverTimestamp() }); } catch (e) { console.warn('Spielwerk: Name nicht gespeichert', e); }
    let mailed = true;
    try { await sendVerification(u); } catch (e) { mailed = false; console.warn(e); }
    onUser(u);
    account.first = first; account.last = last;
    emit();
    return { mailed };
  },

  async signIn(email, password) {
    const c = await need();
    try { await c.A.signInWithEmailAndPassword(c.auth, String(email || '').trim(), password); } catch (e) { throw authError(e); }
    onUser(c.auth.currentUser);
  },

  async signOut() {
    const c = await need();
    signingOut = true;
    try { await c.A.signOut(c.auth); } finally { signingOut = false; }
    await guestSignIn();
  },

  async resendVerification() {
    const c = await need();
    const u = c.auth.currentUser;
    if (!u || u.isAnonymous) return;
    try { await sendVerification(u); } catch (e) { throw authError(e); }
  },

  // The answer is the same whether an account exists for the address or not: nobody learns from
  // it who has an account (see also "E-Mail-Enumeration" in docs/betrieb.md).
  async resetPassword(email) {
    const c = await need();
    email = String(email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw authError({ code: 'auth/invalid-email' });
    try { await c.A.sendPasswordResetEmail(c.auth, email, continueTo()); } catch (e) {
      const code = e?.code || '';
      if (/continue-uri|unauthorized-domain/.test(code)) {
        try { await c.A.sendPasswordResetEmail(c.auth, email); return; } catch (e2) { if (!silentReset(e2)) throw authError(e2); return; }
      }
      if (!silentReset(e)) throw authError(e);
    }
  },

  // after the click on the link in the e-mail: ask Firebase again and take the new state
  async refresh() { await refreshUser(); return account.status; },
};
// answers to a reset that would tell whether an address has an account: treated as sent
const silentReset = (e) => /user-not-found|user-disabled|invalid-credential|missing-email|invalid-recipient-email/.test(e?.code || '');

async function checkPassword(c, password) {
  const pw = String(password || '');
  if (pw.length < PASSWORD_MIN) throw fail('auth/weak-password');
  // the project's own password policy, when Firebase knows one (Authentication > Settings)
  if (typeof c.A.validatePassword === 'function') {
    try {
      const st = await c.A.validatePassword(c.auth, pw);
      if (st && st.isValid === false) {
        const need = [];
        if (st.meetsMinPasswordLength === false) need.push(`mindestens ${st.passwordPolicy?.customStrengthOptions?.minPasswordLength || PASSWORD_MIN} Zeichen`);
        if (st.containsLowercaseLetter === false) need.push('einen Kleinbuchstaben');
        if (st.containsUppercaseLetter === false) need.push('einen Grossbuchstaben');
        if (st.containsNumericCharacter === false) need.push('eine Ziffer');
        if (st.containsNonAlphanumericCharacter === false) need.push('ein Sonderzeichen');
        throw Object.assign(new Error(`Das Passwort braucht ${need.join(', ') || 'mehr Zeichen'}.`), { code: 'auth/password-does-not-meet-requirements' });
      }
    } catch (e) { if (e?.code === 'auth/password-does-not-meet-requirements') throw e; /* no policy available: Firebase checks on its own */ }
  }
}

async function need() {
  const c = await boot();
  if (!c) throw fail('spielwerk/off', 'Die Online-Dienste sind nicht verbunden.');
  return c;
}
const continueTo = () => ({ url: location.origin + location.pathname + '#profil' });

async function sendVerification(u) {
  try { await ctx.A.sendEmailVerification(u, continueTo()); } catch (e) {
    // the domain of the site is not yet allowed in Firebase: send the plain link instead
    if (/continue-uri|unauthorized-domain/.test(e?.code || '')) await ctx.A.sendEmailVerification(u);
    else throw e;
  }
}

let refreshing = null;
async function refreshUser() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const u = ctx?.auth.currentUser;
    if (!u || u.isAnonymous) return;
    await ctx.A.reload(u);
    // a fresh token carries the confirmed e-mail to the database rules
    if (u.emailVerified) await u.getIdToken(true);
    onUser(ctx.auth.currentUser);
  })().finally(() => { refreshing = null; });
  return refreshing;
}
// back from the e-mail in another tab: check again when the page is shown
if (typeof window !== 'undefined' && typeof addEventListener === 'function' && typeof document !== 'undefined') {
  let last = 0;
  const again = () => {
    if (account.status !== 'unverified' || document.visibilityState === 'hidden' || Date.now() - last < 4000) return;
    last = Date.now();
    refreshUser().catch(() => {});
  };
  addEventListener('focus', again);
  document.addEventListener('visibilitychange', again);
}

let seen = ''; // the account (not anonymous) whose names are loaded
let watched = ''; // the user id whose moderation entry is followed
function onUser(u) {
  if (!ctx) return;
  watchUser(u);
  if (!u) {
    seen = '';
    Object.assign(account, { status: 'guest', uid: null, email: '', first: '', last: '', admin: false });
    emit();
    return;
  }
  account.uid = u.uid;
  account.problem = '';
  if (u.isAnonymous) {
    seen = '';
    Object.assign(account, { status: 'guest', email: '', first: '', last: '', admin: false });
    emit();
    return;
  }
  account.email = u.email || '';
  account.status = u.emailVerified ? 'member' : 'unverified';
  if (seen !== u.uid) {
    seen = u.uid;
    const [first = '', ...rest] = String(u.displayName || '').split(' ');
    account.first = first; account.last = rest.join(' ');
    loadExtras(u.uid);
  }
  // the owner's tools need a confirmed e-mail (also in the rules); null until the entry is read
  account.admin = !u.emailVerified ? false : adminDoc.uid === u.uid && adminDoc.known ? adminDoc.on : null;
  emit();
}

// names come from the database; an old copy of the e-mail address there is removed
async function loadExtras(uid) {
  const { F, fs } = ctx;
  try {
    const s = await F.getDoc(F.doc(fs, 'users', uid));
    if (s.exists() && seen === uid) {
      const d = s.data();
      account.first = clip(d.first, 40) || account.first; account.last = clip(d.last, 40) || account.last;
      if ('email' in d) F.setDoc(F.doc(fs, 'users', uid), { email: F.deleteField() }, { merge: true }).catch(() => {});
      emit();
    }
  } catch { /* not readable yet */ }
}

// ---------- the owner flag and the moderation entry, followed live ----------
// Removing admins/<uid> in the console takes the owner's tools away at once; a ban or a blocked
// name set by the owner reaches the player's open page at once.
const adminDoc = { uid: '', on: false, known: false };
let unsubs = [];
const modListeners = new Set();
export const moderation = {
  uid: '',
  loaded: false,
  banUntil: 0, // ms; 0 = no timeout
  banPerm: false, // banned until the owner lifts it
  banWhy: '',
  blockedName: '', // a name of this player that the owner blocked
  get banned() { return this.banPerm || this.banUntil > Date.now(); },
  on(fn) { modListeners.add(fn); return () => modListeners.delete(fn); },
};
function modEmit() { for (const fn of [...modListeners]) { try { fn(moderation); } catch (e) { console.warn(e); } } }
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);

function watchUser(u) {
  const uid = u?.uid || '';
  if (uid === watched) return;
  watched = uid;
  unsubs.forEach((f) => { try { f(); } catch { /* gone */ } });
  unsubs = [];
  Object.assign(moderation, { uid, loaded: !uid, banUntil: 0, banPerm: false, banWhy: '', blockedName: '' });
  Object.assign(adminDoc, { uid, on: false, known: false });
  modEmit();
  if (!uid) return;
  const { F, fs } = ctx;
  unsubs.push(F.onSnapshot(F.doc(fs, 'mod', uid), (s) => {
    if (watched !== uid) return;
    const d = s.exists() ? s.data() : {};
    Object.assign(moderation, { loaded: true, banUntil: ms(d.bu), banPerm: d.bp === true, banWhy: clip(d.bw, 200), blockedName: clip(d.nb, 40) });
    modEmit();
  }, () => { if (watched === uid) { moderation.loaded = true; modEmit(); } }));
  if (!u.isAnonymous) {
    unsubs.push(F.onSnapshot(F.doc(fs, 'admins', uid), (s) => {
      if (watched !== uid) return;
      Object.assign(adminDoc, { on: s.exists(), known: true });
      account.admin = adminDoc.on && !!ctx.auth.currentUser?.emailVerified;
      emit();
    }, () => { if (watched === uid) { Object.assign(adminDoc, { on: false, known: true }); account.admin = false; emit(); } }));
  }
}

// ---------- the directory of names for the owner ----------
// Every player with a name (guest or account) has one entry players/<uid>: the name on the site,
// the name last used online, guest or account, when last seen. Only the player and the owner can
// read it. It is written when a name changes and otherwise at most every six hours.
const DIR = 'spielwerk.dir';
const profileName = () => clip(readLocal('spielwerk.profile')?.name, 18);
let dirLast = Promise.resolve();
export const directory = {
  // online: the name just used in an online game (undefined: keep the last one)
  touch(online) { dirLast = dirLast.then(() => touchPlayer(online)).catch(() => {}); return dirLast; },
};
async function touchPlayer(online) {
  const c = await boot();
  const u = c?.auth.currentUser;
  if (!c || !u) return;
  const k = u.isAnonymous ? 'g' : u.emailVerified ? 'm' : 'u';
  let prev = readLocal(DIR) || {};
  if (prev.u !== u.uid) prev = {};
  const n = profileName(), o = online !== undefined ? clip(online, 18) : clip(prev.o, 18);
  if (!n && !o) return;
  const same = prev.n === n && prev.o === o && prev.k === k;
  if (same && Date.now() - (+prev.at || 0) < 6 * 3600e3) return;
  try {
    await c.F.setDoc(c.F.doc(c.fs, 'players', u.uid), { n, o, k, s: c.F.serverTimestamp() });
    writeLocal(DIR, { u: u.uid, n, o, k, at: Date.now() });
  } catch (e) {
    // blocked name, too soon again, or the rules are not published yet: try another time
    if (!/permission/i.test(String(e?.code || e))) console.warn('Spielwerk: Verzeichnis nicht aktualisiert', e?.code || e);
  }
}

// Firebase's error codes in words a player understands
const AUTH_TEXT = {
  'auth/missing-name': 'Gib deinen Vor- und Nachnamen ein.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/missing-email': 'Gib deine E-Mail-Adresse ein.',
  'auth/missing-password': 'Gib ein Passwort ein.',
  'auth/weak-password': `Das Passwort ist zu kurz. Nimm mindestens ${PASSWORD_MIN} Zeichen.`,
  'auth/password-does-not-meet-requirements': `Das Passwort ist zu schwach. Nimm mindestens ${PASSWORD_MIN} Zeichen.`,
  // neutral on purpose: the page does not confirm which addresses have an account
  'auth/email-already-in-use': 'Mit dieser E-Mail-Adresse kann kein neues Konto erstellt werden. Hast du schon eins? Dann melde dich an oder setz dein Passwort zurück.',
  'auth/credential-already-in-use': 'Mit dieser E-Mail-Adresse kann kein neues Konto erstellt werden. Hast du schon eins? Dann melde dich an oder setz dein Passwort zurück.',
  'auth/invalid-credential': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/invalid-login-credentials': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/user-not-found': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/user-disabled': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten und versuch es dann nochmals.',
  'auth/network-request-failed': 'Keine Verbindung. Prüf dein Internet und versuch es nochmals.',
  'auth/operation-not-allowed': 'Diese Anmeldeart ist in Firebase noch nicht eingeschaltet (siehe Anleitung, Schritt 2).',
  'auth/admin-restricted-operation': 'Diese Anmeldeart ist in Firebase noch nicht eingeschaltet (siehe Anleitung, Schritt 2).',
  'auth/requires-recent-login': 'Melde dich bitte nochmals an und versuch es dann wieder.',
  'auth/quota-exceeded': 'Für heute wurden zu viele E-Mails verschickt. Versuch es morgen nochmals.',
  'spielwerk/off': 'Die Online-Dienste sind nicht verbunden.',
};
function authError(e) {
  const code = e?.code || 'unknown';
  if (code === 'auth/password-does-not-meet-requirements' && e?.message && !/^Firebase/.test(e.message)) return e;
  return Object.assign(new Error(AUTH_TEXT[code] || `Das hat nicht geklappt (${code}).`), { code });
}

// ---------- database (Firestore) ----------
const FS_CODES = { 'permission-denied': 'not_granted', 'invalid-argument': 'invalid_argument', unauthenticated: 'not_granted' };
function dbError(e) { return Object.assign(new Error(e?.message || String(e)), { code: FS_CODES[e?.code] || e?.code || 'unknown', cause: e }); }

function dbApi({ fs, F }) {
  const docSnap = (s) => ({ id: s.id, exists: s.exists(), data: () => s.data() });
  // `null` in an update removes the field; in a full write it is left out
  const clean = (v, merge) => {
    if (v === null) return merge ? F.deleteField() : undefined;
    if (Array.isArray(v) || typeof v !== 'object' || v instanceof F.Timestamp || v?.constructor?.name?.includes('FieldValue') || (v && v._methodName)) return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const c = clean(x, merge);
      if (c !== undefined) o[k] = c;
    }
    return o;
  };
  const snapList = (q) => ({ docs: q.docs.map(docSnap), metadata: { fromCache: q.metadata.fromCache }, changes: q.docChanges().map((c) => ({ type: c.type, doc: docSnap(c.doc) })) });
  const live = (ref) => ({
    onSnapshot(next, error) { return F.onSnapshot(ref, (q) => next(snapList(q)), (e) => error?.(dbError(e))); },
    async get() { try { const q = await F.getDocs(ref); return { docs: q.docs.map(docSnap) }; } catch (e) { throw dbError(e); } },
  });
  const tsOf = (v) => (typeof v === 'number' ? F.Timestamp.fromMillis(v) : v);
  return {
    collection(path) { return live(F.collection(fs, path)); },
    // where: [[field, op, value]], order: [field, 'asc'|'desc'], limit: n
    query(path, { where = [], order = null, limit = 0 } = {}) {
      const parts = [];
      for (const [f, op, v] of where) parts.push(F.where(f, op, v));
      if (order) parts.push(F.orderBy(order[0], order[1] || 'asc'));
      if (limit) parts.push(F.limit(limit));
      return live(F.query(F.collection(fs, path), ...parts));
    },
    doc(path) {
      const ref = F.doc(fs, path);
      return {
        async get() { try { return docSnap(await F.getDoc(ref)); } catch (e) { throw dbError(e); } },
        async set(data) { try { await F.setDoc(ref, clean(data, false)); } catch (e) { throw dbError(e); } },
        // nested objects are merged into the stored ones, as on the first host
        async update(patch) { try { await F.setDoc(ref, clean(patch, true), { merge: true }); } catch (e) { throw dbError(e); } },
        async delete() { try { await F.deleteDoc(ref); } catch (e) { throw dbError(e); } },
        onSnapshot(next, error) { return F.onSnapshot(ref, (s) => next(docSnap(s)), (e) => error?.(dbError(e))); },
      };
    },
    // several writes at once: all or none
    batch() {
      const b = F.writeBatch(fs);
      const api = {
        set(path, data) { b.set(F.doc(fs, path), clean(data, false)); return api; },
        update(path, patch) { b.set(F.doc(fs, path), clean(patch, true), { merge: true }); return api; },
        delete(path) { b.delete(F.doc(fs, path)); return api; },
        async commit() { try { await b.commit(); } catch (e) { throw dbError(e); } },
      };
      return api;
    },
    // a transaction: fn gets { get(path), set(path, data), update(path, patch), delete(path) }
    async tx(fn) {
      try {
        return await F.runTransaction(fs, async (t) => fn({
          get: async (path) => docSnap(await t.get(F.doc(fs, path))),
          set: (path, data) => { t.set(F.doc(fs, path), clean(data, false)); },
          update: (path, patch) => { t.set(F.doc(fs, path), clean(patch, true), { merge: true }); },
          delete: (path) => { t.delete(F.doc(fs, path)); },
        }));
      } catch (e) { throw dbError(e); }
    },
    now: () => F.serverTimestamp(),
    ts: tsOf,
  };
}

function userApi() {
  return {
    id: async () => account.uid,
    // writing to the leaderboards needs an account with a confirmed e-mail
    can: async (what) => (what === 'data.write' ? account.status === 'member' && !moderation.banned : false),
    isOwner: async () => account.admin === true,
  };
}

// ---------- online rooms (Realtime Database) ----------
// The time of the database server (rooms expire by it), learned from the first connection.
let rtOffset = 0, rtWatch = false;
const serverNow = () => Date.now() + rtOffset;
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnopqrstuvwxyz23456789'[b % 33]).join('');
const sessionGet = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const sessionSet = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, String(v)); } catch { /* blocked */ } };

function roomApi({ rtdb, R }) {
  if (!rtWatch) { rtWatch = true; R.onValue(R.ref(rtdb, '.info/serverTimeOffset'), (s) => { rtOffset = +s.val() || 0; }); }
  const root = () => R.ref(rtdb);

  // The part both kinds of rooms share: the presences of the others, their changes, a lost
  // connection, leaving. `entry` is this tab's presence entry; `write(p)` writes it again after the
  // connection came back.
  function handle({ listRef, entry, me, host, max, write, onLeave, extra = {} }) {
    const peers = new Map(); // key -> presence
    const gonePeers = new Map(); // key -> { presence, at } of a peer that just left (its last word, e.g. "bye")
    const cbs = new Set(), goneCbs = new Set();
    let timer = 0, left = false, last = '', wasOn = true;
    const notify = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = 0; for (const cb of [...cbs]) { try { cb(); } catch (e) { console.warn(e); } } }, 0);
    };
    const gone = (why) => {
      if (left) return;
      for (const cb of [...goneCbs]) { try { cb(why); } catch (e) { console.warn(e); } }
    };
    const read = (snap) => {
      const v = snap.val() || {};
      let pr = null;
      if (typeof v.p === 'string' && v.p && v.p.length <= max) { try { pr = JSON.parse(v.p); } catch { pr = null; } }
      if (pr !== null && typeof pr !== 'object') pr = null;
      peers.set(snap.key, pr);
      notify();
    };
    const cancel = () => gone('lost');
    const offs = [
      R.onChildAdded(listRef, read, cancel),
      R.onChildChanged(listRef, read, cancel),
      R.onChildRemoved(listRef, (s) => {
        // keep the last presence for a moment: a player who leaves on purpose says so in it
        let pr = null;
        const v = s.val();
        if (v && typeof v.p === 'string' && v.p.length <= max) { try { pr = JSON.parse(v.p); } catch { pr = null; } }
        const now = Date.now();
        for (const [k, x] of gonePeers) if (now - x.at > 60e3) gonePeers.delete(k);
        gonePeers.set(s.key, { presence: pr && typeof pr === 'object' ? pr : peers.get(s.key) ?? null, at: now });
        peers.delete(s.key);
        notify();
      }, cancel),
      // after a lost connection the entry was removed by the server: write it again
      R.onValue(R.ref(rtdb, '.info/connected'), (s) => {
        const on = s.val() === true;
        if (on && !wasOn && !left) write(last).catch(() => gone('lost'));
        wasOn = on;
      }),
    ];
    return {
      ...extra,
      seat: me, host,
      presence(state) {
        if (left) return Promise.reject(fail('gone'));
        const s = JSON.stringify(state ?? null);
        if (s.length > max) return Promise.reject(fail('invalid_argument', 'Präsenz zu gross'));
        if (s === last) return Promise.resolve();
        last = s;
        return R.set(R.child(entry, 'p'), s).catch((e) => { throw rtdbError(e); });
      },
      peers() { return [...peers].map(([peer, presence]) => ({ peer, presence, sameTab: peer === me, host: peer === '0' && !extra.lobby })); },
      // is this browser connected to the database right now (false while the connection is lost)
      connected() { return wasOn; },
      // peers that left in the last minute, with their last presence
      departed() { return [...gonePeers].map(([peer, x]) => ({ peer, presence: x.presence, at: x.at })); },
      onPeers(cb) { cbs.add(cb); return () => cbs.delete(cb); },
      onGone(cb) { goneCbs.add(cb); return () => goneCbs.delete(cb); },
      async leave() {
        if (left) return;
        left = true;
        offs.forEach((f) => f());
        cbs.clear(); goneCbs.clear();
        clearTimeout(timer);
        await onLeave().catch(() => {});
      },
      // for the room: which seats have someone right now (the host frees seats that stay empty)
      _keys: () => [...peers.keys()],
      _alive: () => !left,
    };
  }

  return {
    // A private room: `create` makes it (this tab is the host, seat 0), otherwise the first free
    // seat is taken. Errors: exists (create: the code is taken), missing, full, banned.
    async join(name, { create = false, seats = 2, player } = {}) {
      name = String(name || '').toLowerCase();
      if (!ROOM_RE.test(name)) throw fail('invalid_argument', 'Ungültiger Raumname');
      const uid = account.uid;
      if (!uid) throw fail('not_granted', 'Nicht angemeldet');
      if (moderation.banned) throw fail('banned', 'Gesperrt');
      seats = Math.max(2, Math.min(8, seats | 0));
      const base = `rooms/${name}`;
      const path = (p) => `${base}/${p}`;
      let seat = -1;
      if (create) {
        try {
          await R.set(R.ref(rtdb, base), { meta: { s: SEATS.slice(0, seats - 1), x: serverNow() + ROOM_HOURS * 3600e3 }, seat: { 0: uid }, peers: { 0: { p: '' } } });
          seat = 0;
        } catch (e) { throw Object.assign(rtdbError(e), { code: 'exists' }); }
      } else {
        // the seat this tab had before (reload, lost connection) first, then the others in order
        const before = +sessionGet('spielwerk.seat.' + name) || 0;
        const order = [...new Set([before, ...Array.from({ length: seats - 1 }, (_, i) => i + 1)])].filter((i) => i >= 1 && i < seats);
        for (const i of order) {
          try { await R.update(root(), { [path(`seat/${i}`)]: uid, [path(`peers/${i}`)]: { p: '' } }); seat = i; break; } catch { /* taken */ }
        }
        if (seat < 0) {
          let exists = false;
          try { exists = (await R.get(R.ref(rtdb, path('meta')))).exists(); } catch { exists = false; }
          if (moderation.banned) throw fail('banned', 'Gesperrt');
          throw exists ? fail('full', 'Der Raum ist voll.') : fail('missing', 'Diesen Raum gibt es nicht.');
        }
      }
      const me = String(seat), entry = R.ref(rtdb, path(`peers/${me}`));
      try { await R.onDisconnect(entry).remove(); } catch { /* armed again on the next write */ }
      sessionSet('spielwerk.seat.' + name, seat);
      if (player !== undefined) directory.touch(player);
      const timers = [];
      const h = handle({
        listRef: R.ref(rtdb, path('peers')), entry, me, host: seat === 0, max: PRESENCE_MAX,
        write: async (p) => {
          try { await R.set(entry, { p }); } catch {
            // the seat was given away while the connection was gone: take it again if it is free
            if (seat === 0) throw fail('gone');
            await R.update(root(), { [path(`seat/${me}`)]: uid, [path(`peers/${me}`)]: { p } });
          }
          await R.onDisconnect(entry).remove();
        },
        onLeave: async () => {
          timers.forEach((t) => clearInterval(t));
          sessionSet('spielwerk.seat.' + name, null);
          try { await R.onDisconnect(entry).cancel(); } catch { /* gone */ }
          if (seat === 0) await R.remove(R.ref(rtdb, base)); // the host closes the room for everybody
          else await R.update(root(), { [path(`seat/${me}`)]: null, [path(`peers/${me}`)]: null });
        },
      });
      if (seat === 0) {
        // the host keeps the room alive while it is open …
        timers.push(setInterval(() => { if (h._alive()) R.set(R.ref(rtdb, path('meta/x')), serverNow() + ROOM_HOURS * 3600e3).catch(() => {}); }, 30 * 60e3));
        // … and frees seats that stay empty for a minute (someone who left without saying so)
        const empty = new Map();
        timers.push(setInterval(() => {
          if (!h._alive()) return;
          const here = new Set(h._keys()), now = Date.now();
          for (let i = 1; i < seats; i++) {
            const k = String(i);
            if (here.has(k)) { empty.delete(k); continue; }
            const e = empty.get(k) || { since: now, freed: false };
            empty.set(k, e);
            if (!e.freed && now - e.since > 60e3) { e.freed = true; R.remove(R.ref(rtdb, path(`seat/${k}`))).catch(() => {}); }
          }
        }, 15e3));
      }
      return h;
    },

    // The public search for an opponent: everybody signed in sees everybody here, so the entries
    // carry only what the search needs. Which account owns an entry stays in lobbyown/ (not readable).
    // Meme Area uses the same list to announce its public rooms (lobby/ma).
    async lobby(game, { player } = {}) {
      if (!LOBBY_GAMES.includes(game)) throw fail('invalid_argument', 'Unbekanntes Spiel');
      const uid = account.uid;
      if (!uid) throw fail('not_granted', 'Nicht angemeldet');
      if (moderation.banned) throw fail('banned', 'Gesperrt');
      const key = 'p' + rand(14);
      const entryPath = `lobby/${game}/${key}`, ownPath = `lobbyown/${key}`;
      const entry = R.ref(rtdb, entryPath);
      const put = async (p) => {
        await R.update(root(), { [entryPath]: { p }, [ownPath]: uid });
        await R.onDisconnect(root()).update({ [entryPath]: null, [ownPath]: null });
      };
      try { await put(''); } catch (e) { throw rtdbError(e); }
      if (player !== undefined) directory.touch(player);
      return handle({
        listRef: R.ref(rtdb, `lobby/${game}`), entry, me: key, host: false, max: LOBBY_MAX, write: put, extra: { lobby: true },
        onLeave: async () => {
          try { await R.onDisconnect(root()).cancel(); } catch { /* gone */ }
          await R.update(root(), { [entryPath]: null, [ownPath]: null });
        },
      });
    },
  };
}
function rtdbError(e) {
  const m = String(e?.code || e?.message || e);
  return Object.assign(new Error(m), { code: /permission/i.test(m) ? 'permission_denied' : m, cause: e });
}

// ---------- party rooms (Meme Area) ----------
// ma/<code>: meta (host seat h, expiry x, free seats s, public pub, heartbeat hb), the game's own
// nodes, seat/<n> = account (readable only by the rules and the owner of the site), mem/<account> =
// token, tok/<token> = seat, peers/<n> = { p: presence JSON, k: token, t: server time }.
// Seats 0..15 play, 16..23 watch. firebase/database.rules.json checks every step.
const PARTY = { ma: { root: 'ma', players: 16, spectators: 8 } };
const PARTY_HOURS = 3;
const PARTY_CODE_RE = /^[a-z2-9]{6}$/;
const PARTY_PRESENCE_MAX = 600;
const partyCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const partyToken = () => 'k' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijkmnopqrstuvwxyz0123456789'[b % 35]).join('');
// the seats a room offers: players 0..max-1, spectators 16..23 when allowed
// players: false closes the player seats (a game is running and the lobby does not take latecomers)
export const partySeats = (max, spec, players = true) => `,${[...(players ? Array.from({ length: Math.max(2, Math.min(16, max | 0)) }, (_, i) => i) : []), ...(spec ? [16, 17, 18, 19, 20, 21, 22, 23] : [])].join(',')},`.replace(',,', ',');

// c: { rtdb, R }; opts.uid(): the account of this browser; opts.touch(name): note the name for the
// owner's directory (left out in tests)
export function partyApi(c, { uid = () => account.uid, touch = (n) => directory.touch(n) } = {}) {
  const { rtdb, R } = c;
  if (!rtWatch) { rtWatch = true; R.onValue(R.ref(rtdb, '.info/serverTimeOffset'), (s) => { rtOffset = +s.val() || 0; }); }
  const TS = R.serverTimestamp();

  function open(game, code, seat, token, { spectator, pres = '' }) {
    const base = `${PARTY[game].root}/${code}`;
    const ref = (p) => R.ref(rtdb, p ? `${base}/${p}` : base);
    const me = String(seat);
    const peerRef = ref(`peers/${me}`);
    const goneCbs = new Set();
    let left = false, last = pres, wasOn = true;
    const offs = [];
    const gone = (why) => { if (left) return; for (const cb of [...goneCbs]) { try { cb(why); } catch (e) { console.warn(e); } } };
    const writePresence = async (p) => {
      await R.set(peerRef, { p, k: token, t: TS });
      await R.onDisconnect(peerRef).remove();
    };
    offs.push(R.onValue(R.ref(rtdb, '.info/connected'), (s) => {
      const on = s.val() === true;
      // the server removed the presence while the connection was gone: write it again
      if (on && !wasOn && !left) writePresence(last).catch(() => gone('lost'));
      wasOn = on;
    }));
    const h = {
      game, code, seat: me, token, spectator: !!spectator,
      serverNow,
      ts: TS,
      on(path, cb, onErr) {
        const off = R.onValue(ref(path), (s) => cb(s.val()), (e) => { onErr?.(rtdbError(e)); });
        offs.push(off);
        return () => { off(); const i = offs.indexOf(off); if (i >= 0) offs.splice(i, 1); };
      },
      async get(path) { try { return (await R.get(ref(path))).val(); } catch (e) { throw rtdbError(e); } },
      async set(path, v) { try { await R.set(ref(path), v); } catch (e) { throw rtdbError(e); } },
      async remove(path) { try { await R.remove(ref(path)); } catch (e) { throw rtdbError(e); } },
      // paths relative to the room
      async update(map) {
        const m = {};
        for (const [k, v] of Object.entries(map)) m[`${base}/${k}`] = v;
        try { await R.update(R.ref(rtdb), m); } catch (e) { throw rtdbError(e); }
      },
      async tx(path, fn) {
        try { const r = await R.runTransaction(ref(path), fn, { applyLocally: false }); return { committed: r.committed, value: r.snapshot.val() }; } catch (e) { throw rtdbError(e); }
      },
      async presence(state) {
        if (left) throw fail('gone');
        const s = JSON.stringify(state ?? null);
        if (s.length > PARTY_PRESENCE_MAX) throw fail('invalid_argument', 'Präsenz zu gross');
        if (s === last) return;
        last = s;
        try { await writePresence(s); } catch (e) { throw rtdbError(e); }
      },
      onGone(cb) { goneCbs.add(cb); return () => goneCbs.delete(cb); },
      // write the presence again (after it was removed while the connection was gone)
      async again() { if (left) throw fail('gone'); try { await writePresence(last); } catch (e) { throw rtdbError(e); } },
      _lost: gone,
      // close: the whole room goes (the host when nobody else is left)
      async leave({ close = false } = {}) {
        if (left) return;
        left = true;
        offs.splice(0).forEach((f) => { try { f(); } catch { /* gone */ } });
        goneCbs.clear();
        try { await R.onDisconnect(peerRef).cancel(); } catch { /* gone */ }
        sessionSet(`spielwerk.party.${game}`, null);
        try {
          if (close) await R.remove(ref());
          else await R.update(R.ref(rtdb), { [`${base}/peers/${me}`]: null, [`${base}/seat/${me}`]: null, [`${base}/mem/${uid()}`]: null, [`${base}/tok/${token}`]: null });
        } catch (e) { console.warn('Spielwerk: Raum nicht sauber verlassen', e?.code || e); }
      },
    };
    sessionSet(`spielwerk.party.${game}`, `${code}|${me}`);
    return h;
  }

  return {
    serverNow,
    // a new room; this browser is the host on seat 0. data: the game's first nodes (cfg, st …).
    async create(game, { pub = false, max = 8, spec = true, data = {}, player } = {}) {
      if (!PARTY[game]) throw fail('invalid_argument', 'Unbekanntes Spiel');
      const me = uid();
      if (!me) throw fail('not_granted', 'Nicht angemeldet');
      if (moderation.banned) throw fail('banned', 'Gesperrt');
      for (let i = 0; i < 5; i++) {
        const code = partyCode(), token = partyToken();
        const room = {
          ...data,
          meta: { h: '0', x: serverNow() + PARTY_HOURS * 3600e3, s: partySeats(max, spec), pub: !!pub, v: 1, c: serverNow(), hb: TS },
          seat: { 0: me }, mem: { [me]: token }, tok: { [token]: '0' },
          peers: { 0: { p: JSON.stringify(player?.presence ?? null), k: token, t: TS } },
        };
        try {
          await R.set(R.ref(rtdb, `${PARTY[game].root}/${code}`), room);
        } catch (e) {
          const err = rtdbError(e);
          if (err.code === 'permission_denied' && i < 4) continue; // the code is taken
          throw err;
        }
        const h = open(game, code, 0, token, { spectator: false, pres: room.peers[0].p });
        try { await R.onDisconnect(R.ref(rtdb, `${PARTY[game].root}/${code}/peers/0`)).remove(); } catch { /* armed again on the next write */ }
        if (player?.name) touch(player.name);
        return h;
      }
      throw fail('exists', 'Kein freier Code');
    },

    // Join a room by its code. A browser that already has a seat there gets it back.
    // Errors: missing, full, kicked, banned, not_granted.
    async join(game, code, { spectator = false, player } = {}) {
      if (!PARTY[game]) throw fail('invalid_argument', 'Unbekanntes Spiel');
      code = String(code || '').toLowerCase();
      if (!PARTY_CODE_RE.test(code)) throw fail('missing', 'Ungültiger Code');
      const me = uid();
      if (!me) throw fail('not_granted', 'Nicht angemeldet');
      if (moderation.banned) throw fail('banned', 'Gesperrt');
      const base = `${PARTY[game].root}/${code}`;
      const val = async (p) => (await R.get(R.ref(rtdb, `${base}/${p}`))).val();
      let meta = null;
      try { meta = await val('meta'); } catch { meta = null; }
      if (!meta || !(meta.x > serverNow())) throw fail('missing', 'Diesen Raum gibt es nicht.');
      const pres = JSON.stringify(player?.presence ?? null);
      // back to the own seat (reload, lost connection)
      let old = null;
      try { old = await val(`mem/${me}`); } catch { old = null; }
      if (old) {
        let kicked = false;
        try { kicked = (await val(`kick/${old}`)) === true; } catch { kicked = false; }
        if (kicked) throw fail('kicked', 'Entfernt');
        let s = null;
        try { s = await val(`tok/${old}`); } catch { s = null; }
        if (s !== null && s !== undefined) {
          try {
            await R.set(R.ref(rtdb, `${base}/peers/${s}`), { p: pres, k: old, t: TS });
            await R.onDisconnect(R.ref(rtdb, `${base}/peers/${s}`)).remove();
            if (player?.name) touch(player.name);
            return open(game, code, s, old, { spectator: +s >= 16, pres });
          } catch { /* the seat was given away: take a new one below */ }
        }
      }
      const free = String(meta.s || '').split(',').filter((x) => /^\d{1,2}$/.test(x)).map(Number).filter((n) => (spectator ? n >= 16 : n < 16));
      const before = +(sessionGet(`spielwerk.party.${game}`) || '').split('|')[1];
      // the host keeps the number of players in meta/n: the seats from there on are most likely free
      const n = Number.isInteger(meta.n) && meta.n >= 0 ? meta.n : 0;
      const sorted = spectator ? free : [...free.filter((s) => s >= n), ...free.filter((s) => s < n)];
      const order = [...new Set([...(Number.isInteger(before) && free.includes(before) ? [before] : []), ...sorted])];
      for (const s of order) {
        const token = partyToken();
        const up = {
          [`${base}/seat/${s}`]: me, [`${base}/mem/${me}`]: token, [`${base}/tok/${token}`]: String(s),
          [`${base}/peers/${s}`]: { p: pres, k: token, t: TS },
        };
        if (old) up[`${base}/tok/${old}`] = null;
        try {
          await R.update(R.ref(rtdb), up);
        } catch { continue; } // taken
        try { await R.onDisconnect(R.ref(rtdb, `${base}/peers/${s}`)).remove(); } catch { /* later */ }
        if (player?.name) touch(player.name);
        return open(game, code, s, token, { spectator: s >= 16, pres });
      }
      if (moderation.banned) throw fail('banned', 'Gesperrt');
      throw fail('full', 'Der Raum ist voll.');
    },

    // the public rooms announced in lobby/<game>: [{ key, p }]
    async rooms(game) {
      if (!LOBBY_GAMES.includes(game)) return [];
      let v = null;
      try { v = (await R.get(R.ref(rtdb, `lobby/${game}`))).val(); } catch (e) { throw rtdbError(e); }
      const out = [];
      for (const [key, e] of Object.entries(v || {})) {
        if (typeof e?.p !== 'string' || e.p.length > LOBBY_MAX) continue;
        try { const p = JSON.parse(e.p); if (p && typeof p === 'object') out.push({ key, p }); } catch { /* broken entry */ }
      }
      return out;
    },
    // the room this tab was in (after a reload): { code, seat } or null
    lastRoom(game) {
      const [code, seat] = String(sessionGet(`spielwerk.party.${game}`) || '').split('|');
      return PARTY_CODE_RE.test(code || '') ? { code, seat } : null;
    },
    // an expired room can be removed by anybody (a tab closed without leaving)
    async removeExpired(game, code) {
      try { await R.remove(R.ref(rtdb, `${PARTY[game].root}/${code}`)); return true; } catch { return false; }
    },
  };
}

// ---------- the owner's tools ----------
// Everything here is checked by the rules again (admins/<uid>, confirmed e-mail).
function adminApi({ F, fs, R, rtdb }) {
  const BAN_FOREVER = 8.64e15;
  return {
    // the newest entries of the directory: [{ uid, n, o, k, s }]
    async players(max = 300) {
      const q = await F.getDocs(F.query(F.collection(fs, 'players'), F.orderBy('s', 'desc'), F.limit(max)));
      return q.docs.map((d) => ({ uid: d.id, n: clip(d.data().n, 18), o: clip(d.data().o, 18), k: String(d.data().k || ''), s: ms(d.data().s) }));
    },
    // all moderation entries: Map uid -> { banUntil, banPerm, banWhy, banAt, blockedName }
    async mods() {
      const q = await F.getDocs(F.collection(fs, 'mod'));
      return new Map(q.docs.map((d) => { const x = d.data(); return [d.id, { banUntil: ms(x.bu), banPerm: x.bp === true, banWhy: clip(x.bw, 200), banAt: ms(x.ba), blockedName: clip(x.nb, 40) }]; }));
    },
    // ban: null (none) or { until (ms) | perm: true, why }; blockedName: '' or the name.
    // Mirrors the ban into the Realtime Database (online rooms) when this account may do that there.
    async setMod(uid, { ban, blockedName }) {
      const ref = F.doc(fs, 'mod', uid);
      const d = {};
      if (ban) {
        if (ban.perm) d.bp = true; else d.bu = F.Timestamp.fromMillis(ban.until);
        if (ban.why) d.bw = clip(ban.why, 200);
        d.ba = F.serverTimestamp();
      }
      if (blockedName) { d.nb = clip(blockedName, 40); d.na = F.serverTimestamp(); }
      if (Object.keys(d).length) await F.setDoc(ref, d); else await F.deleteDoc(ref);
      let mirrored = false;
      if (rtdb) {
        try {
          const b = R.ref(rtdb, `bans/${uid}`);
          if (ban) await R.set(b, ban.perm ? BAN_FOREVER : ban.until); else await R.remove(b);
          mirrored = true;
        } catch { mirrored = false; }
      }
      return { mirrored };
    },
    // may this account set bans in the Realtime Database (admins/<uid> = true there)?
    async rtdbAdmin() {
      if (!rtdb) return false;
      try { return (await R.get(R.ref(rtdb, `admins/${account.uid}`))).val() === true; } catch { return false; }
    },
    // public player id of an account (for renaming its leaderboard entry)
    async pidOf(uid) {
      try { const s = await F.getDoc(F.doc(fs, 'pids', uid)); return s.exists() ? String(s.data().p || '') : ''; } catch { return ''; }
    },
    async clearName(uid) {
      try { await F.setDoc(F.doc(fs, 'players', uid), { n: '', o: '' }, { merge: true }); } catch (e) { console.warn(e); }
    },
    // All data of one player in the database, step by step (see ANLEITUNG.md, "Konto löschen").
    // Every step can run again: what is gone already is skipped. First the player is banned, so the
    // account can write nothing new while its data goes; the ban stays until the account itself is
    // deleted in the Firebase console (Authentication), which only the console can do.
    async deleteData(uid, step = () => {}) {
      const del = async (refs) => { for (let i = 0; i < refs.length; i += 400) { const b = F.writeBatch(fs); refs.slice(i, i + 400).forEach((r) => b.delete(r)); await b.commit(); } };
      await this.setMod(uid, { ban: { perm: true, why: 'Konto wird gelöscht' }, blockedName: '' });
      step('gesperrt');
        // Zusätzlich zur Sperre die private Freigabe und die Verbindungsdaten widerrufen.
        await del(['nsAccess','nsOffers','nsAnswers','nsProof','nsHostProof'].map((k) => F.doc(fs,k,uid)));
      const pid = await this.pidOf(uid);
      if (pid) {
        await del((await F.getDocs(F.collection(fs, 'board', pid, 'ghosts'))).docs.map((d) => d.ref));
        await del([F.doc(fs, 'board', pid)]);
        await del((await F.getDocs(F.query(F.collection(fs, 'tracks'), F.where('o', '==', pid)))).docs.map((d) => d.ref));
      }
      step('Bestenliste, Geister, Strecken');
      // the public sums of thumbs go down by this player's votes
      await F.runTransaction(fs, async (t) => {
        const vref = F.doc(fs, 'votes', uid), sref = F.doc(fs, 'stats', 'likes');
        const v = await t.get(vref);
        if (!v.exists()) return;
        const st = await t.get(sref);
        const c = st.exists() ? st.data() : {};
        const up = { ...(c.up || {}) }, down = { ...(c.down || {}) };
        for (const [g, x] of Object.entries(v.data().g || {})) {
          if (x === 1) up[g] = Math.max(0, (up[g] | 0) - 1);
          if (x === -1) down[g] = Math.max(0, (down[g] | 0) - 1);
        }
        t.set(sref, { up, down });
        t.delete(vref);
      });
      step('Stimmen');
      await del((await F.getDocs(F.collection(fs, 'lb', uid, 'ghosts'))).docs.map((d) => d.ref));
      await del([F.doc(fs, 'lb', uid)]);
      await del((await F.getDocs(F.collection(fs, 'saves', uid, 'keys'))).docs.map((d) => d.ref));
      step('Spielstände');
      await del([F.doc(fs, 'users', uid), F.doc(fs, 'players', uid), ...(pid ? [F.doc(fs, 'owners', pid)] : []), F.doc(fs, 'pids', uid)]);
      step('fertig');
      return { pid };
    },
    // rooms whose time ran out (left behind by a closed tab): removed, returns how many
    // (Wabbelball and Overdrive in rooms/, Meme Area in ma/)
    async cleanupRooms() {
      if (!rtdb) return 0;
      const del = {};
      for (const root of ['rooms', 'ma']) {
        const s = await R.get(R.query(R.ref(rtdb, root), R.orderByChild('meta/x'), R.endAt(serverNow()), R.limitToFirst(50)));
        s.forEach((c) => { del[`${root}/${c.key}`] = null; });
      }
      const n = Object.keys(del).length;
      if (n) await R.update(R.ref(rtdb), del);
      return n;
    },
    // Meme Area: the account on a seat of a room that still exists (reports name room and seat).
    // Only the owner can read this (rules: ma is readable for admins/<uid> = true).
    async partySeatUid(code, seat) {
      if (!rtdb || !/^[a-z2-9]{6}$/.test(String(code)) || !/^\d{1,2}$/.test(String(seat))) return '';
      try { return String((await R.get(R.ref(rtdb, `ma/${code}/seat/${seat}`))).val() || ''); } catch { return ''; }
    },
  };
}

// ---------- the interface for the site and the games ----------
export const platform = {
  configured: CONFIGURED,
  emulator: EMU,
  async use(name) {
    const c = await boot();
    if (!c) return null;
    if (name === 'db') return dbApi(c);
    if (name === 'user') return userApi(c);
    if (name === 'room') return c.rtdb && account.uid ? roomApi(c) : null;
    if (name === 'party') return c.rtdb && account.uid ? partyApi(c) : null;
    if (name === 'admin') return account.admin === true ? adminApi(c) : null;
    return null;
  },
  // for cloudsave.js
  firebase: () => boot(),
};
if (typeof window !== 'undefined') window.spielwerk = platform;
