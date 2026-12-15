// The account on Spielwerk: the panel on the profile page (sign up, sign in, confirm the e-mail,
// sign out), the welcome dialog that asks a new visitor for a name, the question whether a guest's
// progress goes into an account, and the request for a new name when the owner blocked one.
import { account, directory, moderation, PASSWORD_MIN } from '../shared/backend.js';
import { cloud } from '../shared/cloudsave.js';
import { profile, cleanName, nameBlocked } from '../shared/net.js';
import { gameOfKey } from '../shared/savekeys.js';
import { byId } from './catalog.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let toast = () => {};

// ---------- dialogs ----------
let openDialog = null;
function dialog(html, { label, onClose, closable = true } = {}) {
  closeDialog();
  const prev = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'sw-modal';
  wrap.innerHTML = `<div class="sw-modal-box" role="dialog" aria-modal="true" aria-label="${esc(label || '')}">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => { if (openDialog !== d) return; wrap.remove(); openDialog = null; onClose?.(); prev?.focus?.(); };
  const d = { wrap, close, closable, label };
  openDialog = d;
  if (closable) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  setTimeout(() => (wrap.querySelector('[data-autofocus]') || wrap.querySelector('input, button'))?.focus(), 30);
  return d;
}
function closeDialog() { openDialog?.close(); }
addEventListener('keydown', (e) => {
  if (!openDialog) return;
  if (e.key === 'Escape' && openDialog.closable) { e.preventDefault(); openDialog.close(); return; }
  // keep the focus inside the dialog
  if (e.key === 'Tab') {
    const f = [...openDialog.wrap.querySelectorAll('input, button, a[href], select, textarea')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
}, true);
export const dialogOpen = () => !!openDialog;

// a name the player typed: set it, or say why not
function trySetName(v) {
  if (profile.setName(v)) { directory.touch(); return ''; }
  return profile.reason === 'blocked' ? 'Dieser Name ist auf Spielwerk nicht erlaubt. Wähl bitte einen anderen.' : 'Gib einen Namen mit mindestens einem Zeichen ein.';
}
export { trySetName };

// ---------- welcome: a name, once ----------
const LATER = 'spielwerk.welcome.later';
function welcome() {
  if (profile.name || openDialog) return;
  // not on top of the pause screen: asked once the site is open again
  if (document.documentElement.classList.contains('sw-is-closed')) { setTimeout(welcome, 5000); return; }
  try { if (sessionStorage.getItem(LATER)) return; } catch { /* blocked */ }
  const d = dialog(`
    <span class="sw-eyebrow">Willkommen bei Spielwerk</span>
    <h2 class="sw-display">Wie heisst du?</h2>
    <p>Unter diesem Namen spielst du online mit anderen. Er wird in diesem Browser gespeichert, ein Konto brauchst du dafür nicht.</p>
    <form class="sw-form" id="sw-welcome">
      <label class="sw-field"><span>Dein Spielername</span><input id="sw-welcome-name" maxlength="18" autocomplete="nickname" placeholder="z. B. Gletscherfuchs" data-autofocus required></label>
      <p class="sw-status sw-warn" id="sw-welcome-err" hidden></p>
      <div class="sw-row"><button class="sw-btn2" type="submit">Los geht's</button><button class="sw-ghost sw-sm" type="button" id="sw-welcome-later">Später</button></div>
    </form>
    <p class="sw-note">Für die Bestenlisten und deine Spielstände auf allen Geräten kannst du später unter «Profil» ein Konto erstellen.${account.configured ? ' <a href="#profil" id="sw-welcome-login">Schon ein Konto? Anmelden</a>' : ''}</p>`, { label: 'Willkommen' });
  $('sw-welcome').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = trySetName($('sw-welcome-name').value);
    if (!err) { d.close(); toast(`Hallo ${profile.name}!`); return; }
    $('sw-welcome-err').textContent = err; $('sw-welcome-err').hidden = false;
    $('sw-welcome-name').focus();
  });
  const later = () => { try { sessionStorage.setItem(LATER, '1'); } catch { /* blocked */ } d.close(); };
  $('sw-welcome-later').addEventListener('click', later);
  $('sw-welcome-login')?.addEventListener('click', later);
}

// ---------- a blocked name: the player chooses a new one ----------
// The owner blocked this player's name (admin page) or the name is on the list of blocked names.
// The question stays until a new name is chosen; playing goes on with the new name.
export function needsRename() {
  if (!profile.name) return false;
  const b = moderation.blockedName;
  return nameBlocked(profile.name) || (!!b && cleanName(b).toLowerCase() === profile.name.toLowerCase());
}
function renameDialog() {
  // never on top of another question that has to be answered first (it asks again afterwards)
  if (!needsRename() || (openDialog && !openDialog.closable)) return;
  const d = dialog(`
    <span class="sw-eyebrow">Spielername</span>
    <h2 class="sw-display">Bitte wähl einen neuen Namen</h2>
    <p>Der Name «${esc(profile.name)}» ist auf Spielwerk nicht erlaubt. Unter dem neuen Namen spielst du online und erscheinst in den Bestenlisten.</p>
    <form class="sw-form" id="sw-rename">
      <label class="sw-field"><span>Neuer Spielername</span><input id="sw-rename-name" maxlength="18" autocomplete="nickname" data-autofocus required></label>
      <p class="sw-status sw-warn" id="sw-rename-err" hidden></p>
      <div class="sw-row"><button class="sw-btn2" type="submit">Speichern</button></div>
    </form>`, { label: 'Neuer Name', closable: false });
  $('sw-rename').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = cleanName($('sw-rename-name').value);
    const b = moderation.blockedName;
    let err = v && b && cleanName(b).toLowerCase() === v.toLowerCase() ? 'Dieser Name ist auf Spielwerk nicht erlaubt. Wähl bitte einen anderen.' : '';
    if (!err) err = trySetName(v);
    if (!err) { d.close(); toast(`Danke, ${profile.name}!`); if (cloud.conflict) conflictDialog(); return; }
    $('sw-rename-err').textContent = err; $('sw-rename-err').hidden = false;
  });
}
export { renameDialog };

// ---------- which saves count ----------
function gameNames(keys) {
  const names = new Set();
  for (const k of keys) { const g = gameOfKey(k); names.add(g ? byId(g)?.title || g : 'Einstellungen der Seite'); }
  return [...names];
}
function conflictDialog() {
  const c = cloud.conflict;
  if (!c) return;
  const list = esc(gameNames(c.keys).join(', '));
  const clash = c.clash?.length ? esc(gameNames(c.clash).join(', ')) : '';
  const html = `
    <span class="sw-eyebrow">Spielstände</span>
    <h2 class="sw-display">Gast-Spielstände übernehmen?</h2>
    <p>Auf diesem Gerät gibt es Spielstände ohne Konto (${list}). Sollen sie in dein Konto übernommen werden?</p>
    ${clash ? `<p>Für ${clash} gibt es in deinem Konto schon einen anderen Stand.</p>` : ''}
    <div class="sw-choice">
      <button class="sw-btn2" type="button" data-c="import" data-autofocus>${clash ? 'Übernehmen, bei beiden: Stand aus dem Konto' : 'In mein Konto übernehmen'}</button>
      ${clash ? '<button class="sw-ghost sw-sm" type="button" data-c="import-device">Übernehmen, bei beiden: Stand von diesem Gerät</button>' : ''}
      <button class="sw-ghost sw-sm" type="button" data-c="skip">Nicht übernehmen</button>
      <span class="sw-note">Nicht übernommene Gast-Spielstände bleiben auf diesem Gerät und sind wieder da, wenn du dich abmeldest.</span>
    </div>`;
  const d = dialog(`${html}<p class="sw-note"><button class="sw-linkbtn" type="button" id="sw-conflict-out">Doch nicht anmelden</button></p>`, { label: 'Spielstände', closable: false });
  d.wrap.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', async () => {
    d.wrap.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    b.textContent = 'Einen Moment …';
    await cloud.resolve(b.dataset.c);
    d.close();
    renameDialog();
  }));
  $('sw-conflict-out').addEventListener('click', async () => { d.close(); await account.signOut().catch(() => {}); toast('Abgemeldet. Die Spielstände auf diesem Gerät sind unverändert.'); });
}

// ---------- the panel on the profile page ----------
let mode = 'signin'; // signin · register · reset
const draft = { first: '', last: '', email: '', nick: '' };
let busy = false, note = '', noteKind = '';

function cloudLine() {
  if (!account.signedIn) return '';
  const when = cloud.savedAt ? new Date(cloud.savedAt).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) : '';
  const s = cloud.state;
  const [kind, text] = s === 'syncing' ? ['wait', 'Spielstände werden mit deinem Konto abgeglichen …']
    : s === 'error' ? ['warn', cloud.error]
    : s === 'conflict' ? ['warn', 'Wähl aus, welche Spielstände gelten sollen.']
    : ['ok', `Deine Spielstände werden in deinem Konto gespeichert${when ? ` (zuletzt um ${when})` : ''} und sind auf jedem Gerät da, auf dem du dich anmeldest.`];
  const skipped = cloud.skipped ? `<p class="sw-status sw-warn">${cloud.skipped === 1 ? 'Ein Spielstand in deinem Konto ist beschädigt und wurde ausgelassen.' : `${cloud.skipped} Spielstände in deinem Konto sind beschädigt und wurden ausgelassen.`} Die anderen sind normal geladen.</p>` : '';
  return `<p class="sw-status sw-${kind}">${esc(text)}</p>${skipped}`;
}
const noteHtml = () => (note ? `<p class="sw-status sw-${noteKind || 'warn'}" role="status">${esc(note)}</p>` : '');
const field = (name, label, attrs = '') => `<label class="sw-field"><span>${label}</span><input name="${name}" ${attrs}></label>`;
// shared devices: the saves leave the device when signing out (for confirmed and unconfirmed accounts)
const sharedBox = () => `<label class="sw-check"><input type="checkbox" id="sw-forget"${cloud.device === 'shared' ? ' checked' : ''}> Gemeinsam genutztes Gerät: Beim Abmelden die Spielstände von diesem Gerät entfernen (sie bleiben in deinem Konto). Gut für fremde Geräte.</label>`;

export function accountHtml() {
  const head = (t, sub) => `<div class="sw-panel-h"><h2>${t}</h2>${sub ? `<span class="sw-note">${sub}</span>` : ''}</div>`;
  switch (account.status) {
    case 'off': return `${head('Konto')}<p class="sw-note">Konten und Online-Bestenlisten sind für diese Seite noch nicht eingerichtet. Alle Spiele funktionieren trotzdem; dein Fortschritt bleibt in diesem Browser.</p>`;
    case 'loading': return `${head('Konto')}<p class="sw-status sw-wait">Konto wird geladen …</p>`;
    case 'error': return `${head('Konto')}<p class="sw-status sw-off">${esc(account.problem || 'Keine Verbindung.')}</p>`;
    case 'unverified': return `${head('E-Mail bestätigen', esc(account.email))}
      <p>Wir haben dir einen Link an <b>${esc(account.email)}</b> geschickt. Klick darauf, dann erscheinst du in den Bestenlisten. Schau auch im Spam-Ordner nach.</p>
      ${noteHtml()}
      <div class="sw-row">
        <button class="sw-btn2" type="button" data-act="check" data-autofocus>Ich habe bestätigt</button>
        <button class="sw-ghost sw-sm" type="button" data-act="resend">Mail nochmals senden</button>
        <button class="sw-ghost sw-sm" type="button" data-act="out">Abmelden</button>
      </div>
      ${sharedBox()}
      ${cloudLine()}`;
    case 'member': {
      const who = [account.first, account.last].filter(Boolean).join(' ') || account.email;
      return `${head('Dein Konto', esc(account.email))}
        <p>Angemeldet als <b>${esc(who)}</b>. Deine Bestwerte stehen unter deinem Spielernamen in den Bestenlisten.</p>
        ${cloudLine()}
        ${noteHtml()}
        <div class="sw-row">
          <button class="sw-ghost sw-sm" type="button" data-act="save">Jetzt speichern</button>
          <button class="sw-ghost sw-sm" type="button" data-act="out">Abmelden</button>
        </div>
        ${sharedBox()}
        <details class="sw-details"><summary>Für den Besitzer der Seite</summary><p class="sw-note">Deine Konto-ID: <code id="sw-uid">${esc(account.uid)}</code> <button class="sw-linkbtn" type="button" data-act="copy">kopieren</button>. Die braucht es, um dich in Firebase als Besitzer einzutragen (Anleitung, Schritt 7). Sie ist privat und erscheint nirgends öffentlich.${account.admin ? ' Du bist als Besitzer eingetragen.' : ''}</p></details>`;
    }
    default: { // guest
      const tabs = `<div class="sw-ctl-tabs" role="tablist" aria-label="Konto">
        <button type="button" role="tab" data-mode="signin" aria-selected="${mode === 'signin'}">Anmelden</button>
        <button type="button" role="tab" data-mode="register" aria-selected="${mode === 'register'}">Konto erstellen</button></div>`;
      const intro = '<p class="sw-note">Spielen geht ohne Konto. Mit einem Konto erscheinst du in den Bestenlisten und deine Spielstände sind auf jedem Gerät da.</p>';
      if (mode === 'reset') return `${head('Passwort vergessen')}
        <form class="sw-form" data-form="reset">
          ${field('email', 'E-Mail-Adresse', `type="email" autocomplete="email" required value="${esc(draft.email)}" data-autofocus`)}
          ${noteHtml()}
          <div class="sw-row"><button class="sw-btn2" type="submit"${busy ? ' disabled' : ''}>Link zum Zurücksetzen senden</button><button class="sw-ghost sw-sm" type="button" data-mode="signin">Zurück</button></div>
        </form>`;
      if (mode === 'register') return `${head('Konto')}${tabs}${intro}
        <form class="sw-form" data-form="register">
          <div class="sw-field-row sw-two">${field('first', 'Vorname', `autocomplete="given-name" maxlength="40" required value="${esc(draft.first)}"`)}${field('last', 'Nachname', `autocomplete="family-name" maxlength="40" required value="${esc(draft.last)}"`)}</div>
          ${field('email', 'E-Mail-Adresse', `type="email" autocomplete="email" required value="${esc(draft.email)}"`)}
          ${field('password', `Passwort (mindestens ${PASSWORD_MIN} Zeichen)`, `type="password" autocomplete="new-password" minlength="${PASSWORD_MIN}" required`)}
          ${field('nick', 'Spielername in den Bestenlisten', `autocomplete="nickname" maxlength="18" required value="${esc(draft.nick || profile.name)}"`)}
          <p class="sw-note">Wir schicken dir eine E-Mail mit einem Link zur Bestätigung. Vor- und Nachname siehst nur du; in den Bestenlisten steht dein Spielername.</p>
          ${noteHtml()}
          <div class="sw-row"><button class="sw-btn2" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Einen Moment …' : 'Konto erstellen'}</button></div>
        </form>`;
      return `${head('Konto')}${tabs}${intro}
        <form class="sw-form" data-form="signin">
          ${field('email', 'E-Mail-Adresse', `type="email" autocomplete="email" required value="${esc(draft.email)}"`)}
          ${field('password', 'Passwort', 'type="password" autocomplete="current-password" required')}
          ${noteHtml()}
          <div class="sw-row"><button class="sw-btn2" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Einen Moment …' : 'Anmelden'}</button><button class="sw-linkbtn" type="button" data-mode="reset">Passwort vergessen?</button></div>
        </form>`;
    }
  }
}

let rerender = () => {};
function paint(focusSel) {
  const el = $('sw-account');
  if (!el) return;
  el.innerHTML = accountHtml();
  wire(el);
  if (focusSel) el.querySelector(focusSel)?.focus();
}
function say(text, kind = 'warn') { note = text; noteKind = kind; }

// sign out; on a shared device the saves leave it (after they were sent)
async function signOutNow(shared) {
  const r = await cloud.leave(shared ? 'shared' : 'own');
  if (shared && r.full) throw new Error('Kein Platz, um nicht gesendete Spielstände beiseitezulegen. Versuch es mit Internet nochmals.');
  await account.signOut();
  return r;
}

function wire(el) {
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; note = ''; paint(`[data-mode="${mode}"][aria-selected="true"], [data-form] input`); }));
  el.querySelectorAll('input[name]').forEach((i) => i.addEventListener('input', () => { if (i.name in draft) draft[i.name] = i.value; }));
  const form = el.querySelector('[data-form]');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const v = Object.fromEntries(new FormData(form));
    busy = true; note = ''; paint();
    try {
      if (form.dataset.form === 'signin') {
        await account.signIn(v.email, v.password);
        toast('Angemeldet');
      } else if (form.dataset.form === 'register') {
        const nick = cleanName(v.nick);
        if (!nick) throw new Error('Gib einen Spielernamen ein.');
        if (nameBlocked(nick)) throw new Error('Dieser Spielername ist auf Spielwerk nicht erlaubt. Wähl bitte einen anderen.');
        const r = await account.register({ first: v.first, last: v.last, email: v.email, password: v.password });
        trySetName(nick);
        draft.first = draft.last = draft.nick = '';
        say(r.mailed ? 'Konto erstellt. Schau in dein E-Mail-Postfach und klick auf den Link.' : 'Konto erstellt, aber die E-Mail ging nicht raus. Tipp unten auf «Mail nochmals senden».', r.mailed ? 'ok' : 'warn');
      } else if (form.dataset.form === 'reset') {
        await account.resetPassword(v.email);
        mode = 'signin';
        say('Falls es zu dieser Adresse ein Konto gibt, ist ein Link zum Zurücksetzen unterwegs.', 'ok');
      }
    } catch (err) { say(err?.message || 'Das hat nicht geklappt.'); }
    busy = false;
    paint();
    rerender();
  });
  el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act;
    if (act === 'copy') { try { await navigator.clipboard.writeText(account.uid); toast('Konto-ID kopiert'); } catch { toast('Kopieren geht hier nicht. Markier die ID von Hand.'); } return; }
    b.disabled = true;
    try {
      if (act === 'check') {
        const s = await account.refresh();
        say(s === 'member' ? 'Bestätigt. Willkommen in den Bestenlisten!' : 'Noch nicht bestätigt. Klick zuerst auf den Link in der E-Mail.', s === 'member' ? 'ok' : 'warn');
      } else if (act === 'resend') {
        await account.resendVerification();
        say('Die E-Mail ist nochmals unterwegs.', 'ok');
      } else if (act === 'save') {
        await cloud.flush();
        if (cloud.state === 'error') say(cloud.error); else { note = ''; toast('Spielstände gespeichert'); }
      } else if (act === 'out') {
        const shared = !!$('sw-forget')?.checked;
        const r = await signOutNow(shared);
        note = ''; mode = 'signin';
        if (r.removed) {
          toast('Abgemeldet. Die Spielstände sind von diesem Gerät entfernt und bleiben in deinem Konto.');
          setTimeout(() => location.reload(), 700);
          return;
        }
        toast('Abgemeldet');
      }
    } catch (err) { say(err?.message || 'Das hat nicht geklappt.'); b.disabled = false; }
    paint();
    rerender();
  }));
}

// ---------- setup ----------
// toast: the site's message line; onChange: the page should draw again (account or saves changed)
export function setupAccountUi(opts) {
  toast = opts.toast;
  rerender = opts.onChange || (() => {});
  let lastKey = '';
  const refresh = () => {
    // redraw the panel only when something it shows changed, never under the fingers of someone typing
    const key = [account.status, account.email, account.first, account.last, account.admin, cloud.state, cloud.error, cloud.skipped, Math.floor(cloud.savedAt / 60000)].join('|');
    if (key === lastKey) return;
    const typing = $('sw-account')?.contains(document.activeElement) && document.activeElement?.tagName === 'INPUT';
    const statusChanged = key.split('|')[0] !== lastKey.split('|')[0];
    lastKey = key;
    if (!typing || statusChanged) paint();
    rerender();
  };
  account.on(refresh);
  cloud.on((c, extra) => {
    refresh();
    // the question about the saves goes before everything else (a welcome dialog gives way)
    if (c.state === 'conflict' && (!openDialog || openDialog.closable)) conflictDialog();
    if (extra?.applied?.length) opts.onSaves?.(extra);
  });
  // a name blocked by the owner: ask for a new one as soon as it is known
  moderation.on(() => renameDialog());
  // the welcome waits a moment: someone who signs in on a new device gets the name from the account
  setTimeout(welcome, 900);
}
export { paint as paintAccount };
