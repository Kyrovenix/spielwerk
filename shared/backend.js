// Spielwerk's online services on Firebase's free Spark plan.
//
//   Accounts       Firebase Authentication: e-mail and password for players who want to appear in
//                  the leaderboards and keep their saves in the cloud. Everybody else is signed in
//                  silently and anonymously, so guests can play online with just a name.
//   Leaderboards,  Cloud Firestore: lb/<uid> (one document per player), site/config (texts of the
//   site texts,    owner), users/<uid> (first and last name, private), admins/<uid> (who may edit
//   saves          the site), saves/<uid>/keys/* (cloud saves, see cloudsave.js).
//   Online rooms   Realtime Database: rooms/<room>/<peer> = { u: uid, p: presence as JSON }.
//
// The site and the games only use the small interface they used on their first host:
//   platform.use('db')   -> { collection(path).onSnapshot/get, doc(path).get/set/update/delete/onSnapshot }
//   platform.use('user') -> { id(), can('data.write'), isOwner() }
//   platform.use('room') -> { join(name) -> { presence(state), peers(), onPeers(cb), leave() } }
// plus `account` with sign-up, sign-in and sign-out for the profile page.
import { firebaseConfig } from '../firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.0/';
const PRESENCE_MAX = 8000; // characters of one presence (JSON)

// Local tests against the Firebase emulators: http://localhost:<port>/?emu
const EMU = (() => {
  try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('emu'); } catch { return false; }
})();
const CONFIG = EMU
  ? { apiKey: 'demo-key', authDomain: 'demo-spielwerk.firebaseapp.com', projectId: 'demo-spielwerk', databaseURL: 'https://demo-spielwerk-default-rtdb.firebaseio.com', appId: 'demo' }
  : firebaseConfig;
const CONFIGURED = !!(CONFIG && typeof CONFIG === 'object' && CONFIG.apiKey && CONFIG.projectId);

const fail = (code, message = code) => Object.assign(new Error(message), { code });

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
    let u = c.auth.currentUser;
    try {
      if (u && u.isAnonymous) u = (await c.A.linkWithCredential(u, c.A.EmailAuthProvider.credential(email, password))).user;
      else u = (await c.A.createUserWithEmailAndPassword(c.auth, email, password)).user;
    } catch (e) { throw authError(e); }
    try { await c.A.updateProfile(u, { displayName: `${first} ${last}` }); } catch (e) { console.warn(e); }
    try { await c.F.setDoc(c.F.doc(c.fs, 'users', u.uid), { first, last, email, created: c.F.serverTimestamp() }); } catch (e) { console.warn('Spielwerk: Name nicht gespeichert', e); }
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

  async resetPassword(email) {
    const c = await need();
    email = String(email || '').trim();
    try { await c.A.sendPasswordResetEmail(c.auth, email, continueTo()); } catch (e) {
      if (/continue-uri|unauthorized-domain/.test(e?.code || '')) {
        try { await c.A.sendPasswordResetEmail(c.auth, email); return; } catch (e2) { throw authError(e2); }
      }
      throw authError(e);
    }
  },

  // after the click on the link in the e-mail: ask Firebase again and take the new state
  async refresh() { await refreshUser(); return account.status; },
};

const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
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
if (typeof window !== 'undefined') {
  let last = 0;
  const again = () => {
    if (account.status !== 'unverified' || document.visibilityState === 'hidden' || Date.now() - last < 4000) return;
    last = Date.now();
    refreshUser().catch(() => {});
  };
  addEventListener('focus', again);
  document.addEventListener('visibilitychange', again);
}

let seen = ''; // the account (not anonymous) whose names and owner flag are loaded
function onUser(u) {
  if (!ctx) return;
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
    account.first = first; account.last = rest.join(' '); account.admin = null;
    loadExtras(u.uid);
  }
  emit();
}

// names and the owner flag come from the database
async function loadExtras(uid) {
  const { F, fs } = ctx;
  try {
    const s = await F.getDoc(F.doc(fs, 'users', uid));
    if (s.exists() && seen === uid) { const d = s.data(); account.first = clip(d.first, 40) || account.first; account.last = clip(d.last, 40) || account.last; }
  } catch { /* not readable yet */ }
  const admin = await isAdmin(uid);
  if (seen === uid) { account.admin = admin; emit(); }
}

async function isAdmin(uid) {
  if (!ctx || !uid) return false;
  try { return (await ctx.F.getDoc(ctx.F.doc(ctx.fs, 'admins', uid))).exists(); } catch { return false; }
}

// Firebase's error codes in words a player understands
const AUTH_TEXT = {
  'auth/missing-name': 'Gib deinen Vor- und Nachnamen ein.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/missing-email': 'Gib deine E-Mail-Adresse ein.',
  'auth/missing-password': 'Gib ein Passwort ein.',
  'auth/weak-password': 'Das Passwort ist zu kurz. Nimm mindestens 8 Zeichen.',
  'auth/password-does-not-meet-requirements': 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.',
  'auth/email-already-in-use': 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich damit an.',
  'auth/credential-already-in-use': 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich damit an.',
  'auth/invalid-credential': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/invalid-login-credentials': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/user-not-found': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'auth/user-disabled': 'Dieses Konto ist gesperrt.',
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
    if (Array.isArray(v) || typeof v !== 'object') return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const c = clean(x, merge);
      if (c !== undefined) o[k] = c;
    }
    return o;
  };
  return {
    collection(path) {
      const ref = F.collection(fs, path);
      return {
        onSnapshot(next, error) {
          return F.onSnapshot(ref, (q) => next({ docs: q.docs.map(docSnap), metadata: { fromCache: q.metadata.fromCache } }), (e) => error?.(dbError(e)));
        },
        async get() { try { return { docs: (await F.getDocs(ref)).docs.map(docSnap) }; } catch (e) { throw dbError(e); } },
      };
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
  };
}

function userApi() {
  return {
    id: async () => account.uid,
    // writing to the leaderboards needs an account with a confirmed e-mail
    can: async (what) => (what === 'data.write' ? account.status === 'member' : false),
    isOwner: async () => account.admin === true,
  };
}

// ---------- online rooms (Realtime Database) ----------
// A room is rooms/<name>; every tab that joins gets its own entry with its presence, which
// disappears by itself when the tab closes or loses the connection.
function roomApi({ rtdb, R }) {
  const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnopqrstuvwxyz23456789'[b % 33]).join('');
  return {
    async join(name) {
      name = String(name || '').toLowerCase();
      if (!/^[a-z0-9-]{1,40}$/.test(name)) throw fail('invalid_argument', 'Ungültiger Raumname');
      const uid = account.uid;
      if (!uid) throw fail('not_granted', 'Nicht angemeldet');
      const roomRef = R.ref(rtdb, `rooms/${name}`);
      const key = 'p' + rand(14);
      const meRef = R.child(roomRef, key);
      const peers = new Map(); // peer -> presence
      const cbs = new Set();
      let timer = 0, left = false, last = null;
      const notify = () => {
        if (timer) return;
        timer = setTimeout(() => { timer = 0; for (const cb of [...cbs]) { try { cb(); } catch (e) { console.warn(e); } } }, 0);
      };
      const read = (snap) => {
        const v = snap.val() || {};
        let pr = null;
        if (typeof v.p === 'string' && v.p) { try { pr = JSON.parse(v.p); } catch { pr = null; } }
        peers.set(snap.key, pr);
        notify();
      };
      const offs = [
        R.onChildAdded(roomRef, read),
        R.onChildChanged(roomRef, read),
        R.onChildRemoved(roomRef, (s) => { peers.delete(s.key); notify(); }),
      ];
      try {
        // the entry first: the rules only let its owner remove it, also when the tab goes away
        await R.set(meRef, { u: uid, p: '', t: R.serverTimestamp() });
        await R.onDisconnect(meRef).remove();
      } catch (e) {
        R.remove(meRef).catch(() => {});
        offs.forEach((f) => f());
        throw rtdbError(e);
      }
      return {
        presence(state) {
          if (left) return Promise.reject(fail('gone'));
          const s = JSON.stringify(state ?? null);
          if (s.length > PRESENCE_MAX) return Promise.reject(fail('invalid_argument', 'Präsenz zu gross'));
          if (s === last) return Promise.resolve();
          last = s;
          return R.set(R.child(meRef, 'p'), s).catch((e) => { throw rtdbError(e); });
        },
        peers() { return [...peers].map(([peer, presence]) => ({ peer, presence, sameTab: peer === key })); },
        onPeers(cb) { cbs.add(cb); return () => cbs.delete(cb); },
        async leave() {
          if (left) return;
          left = true;
          offs.forEach((f) => f());
          cbs.clear();
          clearTimeout(timer);
          try { await R.onDisconnect(meRef).cancel(); } catch { /* gone */ }
          try { await R.remove(meRef); } catch { /* gone */ }
        },
      };
    },
  };
}
function rtdbError(e) {
  const m = String(e?.code || e?.message || e);
  return Object.assign(new Error(m), { code: /permission/i.test(m) ? 'permission_denied' : m, cause: e });
}

// ---------- the interface for the site and the games ----------
export const platform = {
  configured: CONFIGURED,
  async use(name) {
    const c = await boot();
    if (!c) return null;
    if (name === 'db') return dbApi(c);
    if (name === 'user') return userApi(c);
    if (name === 'room') return c.rtdb && account.uid ? roomApi(c) : null;
    return null;
  },
  // for cloudsave.js
  firebase: () => boot(),
};
if (typeof window !== 'undefined') window.spielwerk = platform;
