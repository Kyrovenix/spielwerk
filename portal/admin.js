// The owner's admin page: pause of the whole site (with countdown and timetable), games on and off,
// the players with their names (guests and accounts), blocking names, timeouts and bans, texts
// and badges, and a few maintenance tasks. Only the owner gets here (admins/<uid> in Firestore,
// confirmed e-mail); the database rules check every change again.
import { GAMES } from './catalog.js';
import { siteCfg, BASE, baseBadge, gameState } from './site.js';
import { account, platform } from '../shared/backend.js';
import { invitationPanel } from './einladung.js';
import { lb, cleanName } from '../shared/net.js';
import * as pause from './pause.js';
import { memeTab } from './admin-meme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const two = (n) => String(n).padStart(2, '0');
const BADGE_STD = ['', 'Neu', 'Update'];

// ctx: { view, toast, save(patch, message) -> Promise<boolean>, owner() -> true|false|null, db() }
let ctx = null;
export function setupAdmin(c) { ctx = c; }

let tab = 'seite';
let tools = null; // the owner's tools from shared/backend.js
let draft = null; // the pause form while it is being edited
let people = null; // { list, mods, at } of the players tab
let filter = { q: '', kind: 'all' };
let busy = false;

const head = () => `<div class="sw-page-head"><span class="sw-eyebrow">Besitzer</span><h1 class="sw-display">Admin</h1><p>Seite pausieren, Spiele ein- und ausschalten, Namen und Sperren der Spieler, Texte. Nur du siehst diese Seite.</p></div>`;
const TABS = [['seite', 'Seite & Pause'], ['spiele', 'Spiele'], ['spieler', 'Spieler'], ['namen', 'Gesperrte Namen'], ['meme', 'Meme Area'], ['wartung', 'Wartung']];
// open submissions and reports of Meme Area (portal.js follows them while the owner is signed in)
let memeCount = 0;
export function setMemeCount(n) {
  memeCount = n | 0;
  const b = ctx?.view.querySelector('[data-tab="meme"]');
  if (b) b.textContent = memeCount ? `Meme Area (${memeCount})` : 'Meme Area';
}

export function adminPage() {
  const view = ctx.view;
  const o = ctx.owner();
  if (o === null) { view.innerHTML = head().replace('Nur du siehst diese Seite.', 'Wird geprüft …'); return; }
  // anyone who is not the owner is sent back to the start page; nothing of the admin is shown
  if (o === false) { location.hash = ''; return; }
  view.innerHTML = `${head()}
    ${ctx.db() ? '' : '<p class="sw-status sw-off">Keine Datenbank verbunden: Änderungen können nicht gespeichert werden.</p>'}
    <div class="sw-atabs" role="tablist" aria-label="Bereiche der Admin-Seite">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${esc(k === 'meme' && memeCount ? `${l} (${memeCount})` : l)}</button>`).join('')}</div>
    <div id="sw-admin-body"></div>`;
  view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; adminPage(); view.querySelector(`[data-tab="${tab}"]`)?.focus(); }));
  const body = view.querySelector('#sw-admin-body');
  if (tab === 'seite') pageTab(body);
  else if (tab === 'spiele') gamesTab(body);
  else if (tab === 'spieler') playersTab(body);
  else if (tab === 'namen') namesTab(body);
  else if (tab === 'meme') memeTab(body, { toast: ctx.toast, ask, goPlayers: (name) => { tab = 'spieler'; filter.q = name; filter.kind = 'all'; adminPage(); } });
  else maintenanceTab(body);
}
// the page may be redrawn by a live update unless the owner is typing in it
export const adminBusy = () => busy || (ctx?.view.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || ''));

async function getTools() {
  tools ||= await platform.use('admin');
  return tools;
}

// ---------- a small question box ----------
// ready-made reasons for a timeout or a ban: a click puts one into the field, which stays editable
const REASONS = ['Unangemessener Name', 'Beleidigung oder Belästigung', 'Spam', 'Schummeln oder Ausnutzen von Fehlern', 'Unfaires Verhalten im Online-Spiel', 'Verdächtige Aktivität', 'Verstoss gegen die Spielwerk-Regeln'];
function ask({ title, text, input, ok = 'OK', danger = false, choices = null }) {
  return new Promise((res) => {
    const wrap = document.createElement('div');
    wrap.className = 'sw-modal';
    wrap.innerHTML = `<div class="sw-modal-box" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h2 class="sw-display">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}
      ${input ? `<label class="sw-field"><span>${esc(input)}</span><input id="sw-ask-in" maxlength="200"></label>` : ''}
      ${input && choices ? `<div class="sw-chips" aria-label="Vorlagen">${choices.map((c) => `<button class="sw-chip" type="button" data-choice="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div class="sw-row"><button class="sw-btn2${danger ? ' sw-danger' : ''}" type="button" data-ok>${esc(ok)}</button><button class="sw-ghost sw-sm" type="button" data-no>Abbrechen</button></div></div>`;
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); res(v); };
    wrap.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => {
      const field = wrap.querySelector('#sw-ask-in');
      field.value = b.dataset.choice;
      wrap.querySelectorAll('[data-choice]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      field.focus();
    }));
    wrap.querySelector('[data-ok]').addEventListener('click', () => done(input ? wrap.querySelector('#sw-ask-in').value.trim() : true));
    wrap.querySelector('[data-no]').addEventListener('click', () => done(null));
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); if (e.key === 'Enter' && e.target.id === 'sw-ask-in') done(e.target.value.trim()); });
    setTimeout(() => (wrap.querySelector('#sw-ask-in') || wrap.querySelector('[data-ok]')).focus(), 30);
  });
}

// ---------- Seite & Pause ----------
const localInput = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; };
const fromInput = (v) => { const t = v ? new Date(v).getTime() : NaN; return Number.isFinite(t) ? t : null; };
const hm = (m) => `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;
const minutes = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Math.min(1440, +m[1] * 60 + +m[2]) : null; };

function pauseDraft() {
  const p = siteCfg.pause || {};
  return {
    on: !!p.on, from: p.from || null, until: p.until || null, plan: !!p.plan,
    slots: pause.parseSlots(p.slots).map((s) => ({ days: new Set(s.days), start: s.start, end: s.end })),
    title: p.title || '', text: p.text || '',
  };
}
function pauseFromDraft(d) {
  return { on: d.on, from: d.from, until: d.until, plan: d.plan, slots: pause.formatSlots(d.slots), title: cleanText(d.title, 60), text: cleanText(d.text, 300) };
}
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);

function stateLine(p) {
  const st = pause.pauseState(p ? { ...p, _slots: null } : null);
  if (st.closed) {
    const why = st.manual && st.plan ? 'von Hand und nach Stundenplan' : st.manual ? 'von Hand' : 'nach Stundenplan';
    return { kind: 'warn', text: `Jetzt pausiert (${why}): Besucher sehen die Pausenseite ${st.until ? `bis ${pause.when(st.until)}` : 'bis du sie wieder öffnest'}. Du selbst siehst die Seite normal.` };
  }
  if (p?.on && p.until && p.until <= Date.now()) return { kind: 'ok', text: `Offen. Der Countdown ist am ${pause.when(p.until)} abgelaufen, seitdem ist die Seite wieder offen.` };
  return { kind: 'ok', text: `Offen für alle.${st.next ? ` Nächste Pause: ${pause.when(st.next)}.` : ''}` };
}

function pageTab(body) {
  // the form follows the saved settings until the owner changes something in it
  if (!draft || !draft.dirty) draft = pauseDraft();
  const d = draft;
  const st = stateLine(siteCfg.pause);
  const now = pause.pauseState(siteCfg.pause ? { ...siteCfg.pause, _slots: null } : null);
  body.innerHTML = `
    <section class="sw-panel sw-apause">
      <div class="sw-panel-h"><h2>Spielwerk-Pause</h2><span class="sw-chip2 ${now.closed ? 'sw-chip-warn' : 'sw-chip-ok'}">${now.closed ? 'Pausiert' : 'Offen'}</span></div>
      <p class="sw-status sw-${st.kind}">${esc(st.text)}</p>
      <div class="sw-row">
        <button class="sw-btn2" type="button" data-q="lock">Jetzt pausieren</button>
        <button class="sw-ghost sw-sm" type="button" data-q="open">Jetzt öffnen</button>
        <button class="sw-ghost sw-sm" type="button" data-q="preview">Vorschau der Pausenseite</button>
      </div>
      <div class="sw-switchrow">
        <span id="sw-pl-on"><b>Seite pausieren</b><small>An: alle ausser dir sehen «Spielwerk macht Pause». Ohne Ende bleibt die Pause, bis du sie ausschaltest.</small></span>
        <button type="button" class="sw-switch" role="switch" aria-labelledby="sw-pl-on" aria-checked="${d.on}" data-sw="on"></button>
      </div>
      <div class="sw-apause-times">
        <div class="sw-field"><span>Ende · Countdown (optional)</span>
          <div class="sw-row"><input type="datetime-local" id="sw-pl-until" value="${localInput(d.until)}"><button class="sw-ghost sw-sm" type="button" data-plus="30">+30 Min</button><button class="sw-ghost sw-sm" type="button" data-plus="60">+1 Std</button><button class="sw-ghost sw-sm" type="button" data-plus="180">+3 Std</button><button class="sw-ghost sw-sm" type="button" data-plus="1440">+1 Tag</button><button class="sw-linkbtn" type="button" data-clear="until">Kein Ende</button></div>
          <small class="sw-note">Läuft der Countdown ab, ist Spielwerk für alle von selbst wieder offen.</small>
        </div>
        <div class="sw-field"><span>Beginn (optional, für eine Pause später)</span>
          <div class="sw-row"><input type="datetime-local" id="sw-pl-from" value="${localInput(d.from)}"><button class="sw-linkbtn" type="button" data-clear="from">Sofort</button></div>
          <small class="sw-note">Bis dahin sehen Besucher oben einen Hinweis mit Countdown, sobald die Pause weniger als 30 Minuten entfernt ist.</small>
        </div>
      </div>
      <div class="sw-switchrow">
        <span id="sw-pl-plan"><b>Stundenplan</b><small>Feste Pausenzeiten jede Woche, in Schweizer Zeit. Geht über Mitternacht, wenn «bis» früher ist als «von».</small></span>
        <button type="button" class="sw-switch" role="switch" aria-labelledby="sw-pl-plan" aria-checked="${d.plan}" data-sw="plan"></button>
      </div>
      <div class="sw-slots" id="sw-slots">${d.slots.map((s, i) => slotRow(s, i)).join('') || '<p class="sw-note">Noch keine Zeiten. Füge eine hinzu.</p>'}</div>
      <div class="sw-row"><button class="sw-ghost sw-sm" type="button" data-addslot>+ Pausenzeit</button></div>
      <div class="sw-field-row sw-two">
        <label class="sw-field"><span>Überschrift</span><input id="sw-pl-title" maxlength="60" placeholder="Spielwerk macht Pause" value="${esc(d.title)}"></label>
        <label class="sw-field"><span>Text</span><input id="sw-pl-text" maxlength="300" placeholder="Die Seite ist gerade gesperrt. Schau später wieder vorbei." value="${esc(d.text)}"></label>
      </div>
      <div class="sw-row"><button class="sw-btn2" type="button" data-savepause>Pause speichern</button><button class="sw-ghost sw-sm" type="button" data-reset>Änderungen verwerfen</button></div>
    </section>
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Ankündigung</h2><span class="sw-note">Erscheint gross oben auf der Startseite, mit «Neu», bis jemand sie gesehen hat. Leer lassen = keine.</span></div>
      <p class="sw-note" style="margin:0">Zwei Zeilen: die erste wird die Überschrift, die zweite der Text. Eine kurze einzelne Zeile erscheint als Überschrift. Nennt der Text ein Spiel, kommt ein Knopf zum Spiel dazu.</p>
      <form class="sw-form" id="sw-banner-form">
        <label class="sw-field"><span>Text</span><textarea id="sw-banner-in" maxlength="240" rows="2">${esc(siteCfg.banner)}</textarea></label>
        <div class="sw-row"><button class="sw-btn2" type="submit">Ankündigung speichern</button></div>
      </form>
    </section>`;
  const read = () => {
    d.dirty = true;
    d.until = fromInput(body.querySelector('#sw-pl-until').value);
    d.from = fromInput(body.querySelector('#sw-pl-from').value);
    d.title = body.querySelector('#sw-pl-title').value;
    d.text = body.querySelector('#sw-pl-text').value;
    body.querySelectorAll('.sw-slot').forEach((row, i) => {
      const s = d.slots[i];
      if (!s) return;
      const a = minutes(row.querySelector('[data-from]').value), b = minutes(row.querySelector('[data-to]').value);
      if (a !== null) s.start = Math.min(a, 1439);
      if (b !== null) s.end = b;
    });
  };
  body.querySelectorAll('[data-sw]').forEach((b) => b.addEventListener('click', () => { read(); d[b.dataset.sw] = !d[b.dataset.sw]; pageTab(body); }));
  body.querySelectorAll('[data-plus]').forEach((b) => b.addEventListener('click', () => { read(); d.until = Math.max(Date.now(), d.from || 0) + +b.dataset.plus * 60e3; d.on = true; pageTab(body); }));
  body.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => { read(); d[b.dataset.clear] = null; pageTab(body); }));
  body.querySelector('[data-addslot]').addEventListener('click', () => {
    read();
    if (d.slots.length >= pause.MAX_SLOTS) return ctx.toast(`Höchstens ${pause.MAX_SLOTS} Pausenzeiten. Gleiche Zeiten an mehreren Tagen passen in eine Zeile.`);
    d.slots.push({ days: new Set([1, 2, 3, 4, 5]), start: 8 * 60, end: 12 * 60 }); d.plan = true; pageTab(body); });
  body.querySelectorAll('.sw-slot').forEach((row, i) => {
    row.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { read(); const s = d.slots[i], k = +b.dataset.day; if (s.days.has(k)) s.days.delete(k); else s.days.add(k); pageTab(body); }));
    row.querySelector('[data-del]').addEventListener('click', () => { read(); d.slots.splice(i, 1); pageTab(body); });
  });
  body.querySelector('[data-reset]').addEventListener('click', () => { draft = null; pageTab(body); });
  body.querySelectorAll('.sw-apause input').forEach((i) => i.addEventListener('input', () => { d.dirty = true; }));
  body.querySelector('[data-savepause]').addEventListener('click', async () => {
    read();
    if (d.until && d.until <= Date.now() && d.on) return ctx.toast('Das Ende liegt in der Vergangenheit. Wähl eine spätere Zeit oder «Kein Ende».');
    if (d.from && d.until && d.until <= d.from) return ctx.toast('Das Ende muss nach dem Beginn liegen.');
    if (d.plan && !d.slots.some((s) => s.days.size)) return ctx.toast('Der Stundenplan braucht mindestens eine Pausenzeit mit einem Tag.');
    if (await ctx.save({ pause: pauseFromDraft(d) }, 'Pause gespeichert')) { draft = null; adminPage(); }
  });
  body.querySelector('[data-q="lock"]').addEventListener('click', async () => {
    read();
    if (await ctx.save({ pause: pauseFromDraft({ ...d, on: true, from: null, until: d.until && d.until > Date.now() ? d.until : null }) }, 'Spielwerk ist pausiert')) { draft = null; adminPage(); }
  });
  body.querySelector('[data-q="open"]').addEventListener('click', async () => {
    read();
    const p = pauseFromDraft({ ...d, on: false, from: null, until: null });
    if (await ctx.save({ pause: p }, 'Spielwerk ist offen')) {
      draft = null;
      if (pause.pauseState({ ...p }).closed) ctx.toast('Der Stundenplan hält die Seite gerade noch zu. Schalte ihn aus, um sofort zu öffnen.');
      adminPage();
    }
  });
  body.querySelector('[data-q="preview"]').addEventListener('click', () => {
    read();
    const p = pauseFromDraft(d);
    const st = pause.pauseState({ ...p, on: true });
    pause.show({ kind: 'pause', title: p.title || 'Spielwerk macht Pause', text: p.text || (st.until ? 'Die Seite ist gerade gesperrt, aber nicht mehr lange.' : 'Die Seite ist gerade gesperrt. Schau später wieder vorbei.'), until: st.until, preview: () => adminPage() });
  });
  body.querySelector('#sw-banner-form').addEventListener('submit', (e) => {
    e.preventDefault();
    ctx.save({ banner: body.querySelector('#sw-banner-in').value.trim().slice(0, 240) }, 'Ankündigung gespeichert');
  });
}
function slotRow(s, i) {
  return `<div class="sw-slot" data-i="${i}">
    <div class="sw-days" role="group" aria-label="Tage">${pause.DAYS_SHORT.map((n, k) => `<button type="button" data-day="${k + 1}" aria-pressed="${s.days.has(k + 1)}">${n}</button>`).join('')}</div>
    <label class="sw-time"><span>von</span><input type="time" data-from value="${hm(s.start)}"></label>
    <label class="sw-time"><span>bis</span><input type="time" data-to value="${hm(s.end)}"></label>
    <button class="sw-linkbtn" type="button" data-del aria-label="Pausenzeit entfernen">Entfernen</button>
  </div>`;
}

// ---------- Spiele ----------
const STATE_TEXT = ['Spielbar', 'Pause: sichtbar, aber nicht spielbar', 'Ausgeblendet: für Besucher nicht da'];
function gamesTab(body) {
  const nOff = GAMES.filter((g) => gameState(g.id) === 1).length, nHid = GAMES.filter((g) => gameState(g.id) === 2).length;
  body.innerHTML = `
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Spiele ein- und ausschalten</h2><span class="sw-note">${GAMES.length - nOff - nHid} spielbar · ${nOff} pausiert · ${nHid} ausgeblendet</span></div>
      <p class="sw-note">Ein ausgeschaltetes Spiel ist sofort für alle zu: Wer es gerade spielt, wird hinausgeführt; sein Spielstand bleibt gespeichert. Bestenlisten und Spielstände bleiben erhalten und sind wieder da, sobald du es einschaltest. Du selbst kannst jedes Spiel weiter öffnen.</p>
      <div class="sw-agames">${GAMES.map((g) => {
        const s = gameState(g.id);
        return `<div class="sw-agame" style="--game:${esc(g.accent)}">
          <img src="${g.images.frames[0]}" alt="" loading="lazy">
          <div class="sw-agame-t"><strong>${esc(g.title)}</strong><small>${esc(STATE_TEXT[s])}</small></div>
          <div class="sw-seg" role="group" aria-label="${esc(g.title)}">${['An', 'Pause', 'Aus'].map((l, k) => `<button type="button" data-g="${esc(g.id)}" data-s="${k}" aria-pressed="${s === k}">${l}</button>`).join('')}</div>
        </div>`;
      }).join('')}</div>
    </section>
    <section>
      <div class="sw-sec-head"><h2>Texte und Badges</h2><span class="sw-muted">Leeres Feld = Standardtext aus dem Code</span></div>
      <div class="sw-admin-list">${GAMES.map(gameForm).join('')}</div>
    </section>`;
  body.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.g, s = +b.dataset.s, g = GAMES.find((x) => x.id === id);
    if (gameState(id) === s) return;
    const off = { ...siteCfg.off };
    if (s) off[id] = s; else delete off[id];
    if (await ctx.save({ off }, `${g.title}: ${['wieder spielbar', 'pausiert', 'ausgeblendet'][s]}`)) gamesTab(body);
  }));
  body.querySelectorAll('.sw-admin-game').forEach((f) => {
    const id = f.dataset.id;
    f.querySelector('[name="badge"]').addEventListener('change', (e) => { f.querySelector('[data-custom]').hidden = e.target.value !== 'custom'; });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const o = overrideFor(id, Object.fromEntries(new FormData(f)));
      const games = { ...siteCfg.games };
      if (Object.keys(o).length) games[id] = o; else delete games[id];
      ctx.save({ games }, 'Texte gespeichert').then((ok) => ok && gamesTab(body));
    });
    f.querySelector('[data-reset]').addEventListener('click', () => {
      const games = { ...siteCfg.games };
      delete games[id];
      ctx.save({ games }, 'Auf Standard zurückgesetzt').then((ok) => ok && gamesTab(body));
    });
  });
}
// what the owner's form says, compared with the default: only real changes are stored
function overrideFor(id, d) {
  const b = BASE.get(id), o = {};
  for (const [k, n] of [['title', 40], ['hook', 140], ['tagline', 300]]) { const v = String(d[k] ?? '').trim().slice(0, n); if (v && v !== b[k]) o[k] = v; }
  const badge = String(d.badge === 'custom' ? d.badgeText ?? '' : d.badge ?? '').trim().slice(0, 20);
  if (badge !== baseBadge(id)) o.badge = badge;
  return o;
}
function gameForm(g) {
  const o = siteCfg.games[g.id] || {}, edited = Object.keys(o).length > 0;
  const bd = g.isNew ? 'Neu' : g.badge || '';
  const sel = BADGE_STD.includes(bd) ? bd : 'custom';
  const b = BASE.get(g.id);
  return `<details class="sw-panel sw-adetails"><summary><span>${esc(b.title)}</span><span class="sw-note">${edited ? 'Geändert' : 'Standard'}</span></summary>
    <form class="sw-form sw-admin-game" data-id="${esc(g.id)}" style="--game:${esc(g.accent)}">
    <label class="sw-field"><span>Titel</span><input name="title" maxlength="40" value="${esc(g.title)}" placeholder="${esc(b.title)}"></label>
    <label class="sw-field"><span>Kurzbeschreibung · Karte und Suche</span><input name="hook" maxlength="140" value="${esc(g.hook)}"></label>
    <label class="sw-field"><span>Text auf der Spielseite</span><textarea name="tagline" maxlength="300" rows="2">${esc(g.tagline)}</textarea></label>
    <div class="sw-field-row">
      <label class="sw-field"><span>Badge</span><select name="badge">
        <option value=""${sel === '' ? ' selected' : ''}>Kein Badge</option>
        <option value="Neu"${sel === 'Neu' ? ' selected' : ''}>Neu</option>
        <option value="Update"${sel === 'Update' ? ' selected' : ''}>Update</option>
        <option value="custom"${sel === 'custom' ? ' selected' : ''}>Eigener Text</option>
      </select></label>
      <label class="sw-field" data-custom${sel === 'custom' ? '' : ' hidden'}><span>Eigener Badge-Text</span><input name="badgeText" maxlength="20" value="${sel === 'custom' ? esc(bd) : ''}"></label>
    </div>
    <div class="sw-row">
      <button class="sw-btn2" type="submit">Speichern</button>
      <button class="sw-ghost sw-sm" type="button" data-reset${edited ? '' : ' disabled'}>Auf Standard zurücksetzen</button>
    </div>
  </form></details>`;
}

// ---------- Spieler ----------
const KIND = { g: 'Gast', u: 'Konto, unbestätigt', m: 'Konto' };
function ago(ms) {
  if (!ms) return 'unbekannt';
  const s = (Date.now() - ms) / 1000;
  if (s < 90) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
  if (s < 86400 * 7) return `vor ${Math.round(s / 86400)} Tagen`;
  return new Date(ms).toLocaleDateString('de-CH');
}
const banState = (m) => (!m ? null : m.banPerm ? { perm: true, why: m.banWhy } : m.banUntil > Date.now() ? { until: m.banUntil, why: m.banWhy } : null);

async function loadPeople(force) {
  if (people && !force) return people;
  const t = await getTools();
  if (!t) throw new Error('Keine Admin-Rechte');
  const [list, mods] = await Promise.all([t.players(400), t.mods()]);
  // players with a block or ban but without an entry in the directory (yet)
  const known = new Set(list.map((p) => p.uid));
  for (const uid of mods.keys()) if (!known.has(uid)) list.push({ uid, n: '', o: '', k: '', s: 0 });
  people = { list, mods, at: Date.now() };
  return people;
}

function playersTab(body) {
  body.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Spieler</h2></div><p class="sw-status sw-wait">Spieler werden geladen …</p></section>`;
  loadPeople(false).then(() => drawPlayers(body)).catch((e) => {
    console.warn(e);
    body.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Spieler</h2></div><p class="sw-status sw-off">Die Liste konnte nicht geladen werden. Sind die neuen Regeln in Firebase veröffentlicht (siehe Tab «Wartung»)?</p><div class="sw-row"><button class="sw-ghost sw-sm" type="button" id="sw-pl-retry">Nochmals versuchen</button></div></section>`;
    body.querySelector('#sw-pl-retry').addEventListener('click', () => { people = null; playersTab(body); });
  });
}

function drawPlayers(body) {
  const { list, mods } = people;
  const q = filter.q.trim().toLowerCase();
  const rows = list.filter((p) => {
    const m = mods.get(p.uid), ban = banState(m);
    if (filter.kind === 'guest' && p.k !== 'g') return false;
    if (filter.kind === 'member' && p.k !== 'm' && p.k !== 'u') return false;
    if (filter.kind === 'blocked' && !ban && !m?.blockedName) return false;
    if (q && !`${p.n} ${p.o} ${m?.blockedName || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const nBan = list.filter((p) => banState(mods.get(p.uid))).length;
  const chip = (k, l) => `<button class="sw-chip" type="button" data-f="${k}" aria-pressed="${filter.kind === k}">${l}</button>`;
  body.innerHTML = `
    <div id="sw-private-panel"></div>
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Spieler</h2><span class="sw-note">${list.length} Namen · ${nBan} gesperrt · geladen ${ago(people.at)}</span></div>
      <p class="sw-note">Alle, die auf Spielwerk einen Namen eingegeben oder online gespielt haben, mit und ohne Konto. Ein Gast ist an seinen Browser gebunden: löscht er die Browserdaten, kommt er als neuer Gast wieder.</p>
      <div class="sw-row sw-ptools">
        <input type="search" id="sw-pq" placeholder="Name suchen" value="${esc(filter.q)}" aria-label="Name suchen">
        <div class="sw-chips" role="group" aria-label="Filter">${chip('all', 'Alle')}${chip('guest', 'Gäste')}${chip('member', 'Konten')}${chip('blocked', 'Gesperrt')}</div>
        <button class="sw-ghost sw-sm" type="button" id="sw-preload">Neu laden</button>
      </div>
      <div class="sw-plist">${rows.slice(0, 300).map((p) => playerRow(p, mods.get(p.uid))).join('') || '<p class="sw-none">Niemand passt zu dieser Suche.</p>'}</div>
      ${rows.length > 300 ? `<p class="sw-note">Es werden die ersten 300 von ${rows.length} gezeigt. Such nach einem Namen.</p>` : ''}
    </section>`;
  const pq = body.querySelector('#sw-pq');
  invitationPanel(body.querySelector('#sw-private-panel'), list, mods, ask, ctx.toast);
  pq.addEventListener('input', () => { filter.q = pq.value; const pos = pq.selectionStart; drawPlayers(body); const n = body.querySelector('#sw-pq'); n.focus(); n.setSelectionRange(pos, pos); });
  body.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { filter.kind = b.dataset.f; drawPlayers(body); }));
  body.querySelector('#sw-preload').addEventListener('click', () => { people = null; playersTab(body); });
  body.querySelectorAll('.sw-prow').forEach((row) => {
    const p = list.find((x) => x.uid === row.dataset.uid);
    row.querySelectorAll('[data-a]').forEach((b) => b.addEventListener(b.tagName === 'SELECT' ? 'change' : 'click', () => act(body, p, b.dataset.a, b)));
  });
}

function playerRow(p, m) {
  const ban = banState(m);
  const name = p.n || p.o || '(ohne Namen)';
  const chips = [];
  if (ban?.perm) chips.push('<span class="sw-chip2 sw-chip-bad">Gebannt</span>');
  else if (ban) chips.push(`<span class="sw-chip2 sw-chip-warn">Timeout bis ${esc(pause.when(ban.until))}</span>`);
  if (m?.blockedName) chips.push(`<span class="sw-chip2 sw-chip-warn">Name «${esc(m.blockedName)}» gesperrt</span>`);
  return `<div class="sw-prow" data-uid="${esc(p.uid)}">
    <div class="sw-prow-id">
      <strong>${esc(name)}</strong>${p.k ? `<span class="sw-tagx">${esc(KIND[p.k] || p.k)}</span>` : '<span class="sw-tagx">nicht im Verzeichnis</span>'}
      <small>${p.o && p.o !== p.n ? `online als «${esc(p.o)}» · ` : ''}zuletzt ${esc(ago(p.s))}${ban?.why ? ` · Grund: ${esc(ban.why)}` : ''}</small>
      ${chips.length ? `<span class="sw-prow-chips">${chips.join('')}</span>` : ''}
    </div>
    <div class="sw-prow-act">
      ${m?.blockedName ? '<button class="sw-ghost sw-sm" type="button" data-a="unblock">Name freigeben</button>' : (p.n || p.o) ? '<button class="sw-ghost sw-sm" type="button" data-a="block">Name sperren</button>' : ''}
      <select class="sw-pick" data-a="timeout" aria-label="Timeout für ${esc(name)}"><option value="">Timeout …</option><option value="15">15 Minuten</option><option value="60">1 Stunde</option><option value="1440">1 Tag</option><option value="10080">7 Tage</option><option value="43200">30 Tage</option></select>
      ${ban?.perm ? '' : '<button class="sw-ghost sw-sm sw-danger" type="button" data-a="ban">Bannen</button>'}
      ${ban ? '<button class="sw-btn2" type="button" data-a="unban">Entsperren</button>' : ''}
      <button class="sw-linkbtn" type="button" data-a="delete">Daten löschen</button>
    </div>
  </div>`;
}

async function act(body, p, a, el) {
  const t = await getTools();
  if (!t || !p) return;
  const m = people.mods.get(p.uid) || {};
  let ban = banState(m), blockedName = m.blockedName || '';
  const name = p.n || p.o || 'diese Person';
  if (a === 'timeout') {
    const min = +el.value;
    el.value = '';
    if (!min) return;
    const why = await ask({ title: `Timeout für ${name}`, text: `${name} kann Spielwerk ${min >= 1440 ? `${Math.round(min / 1440)} Tag(e)` : min >= 60 ? `${min / 60} Stunde(n)` : `${min} Minuten`} lang nicht benutzen. Ein Countdown zeigt, wann es wieder geht.`, input: 'Grund (optional, sieht die Person)', choices: REASONS, ok: 'Timeout geben' });
    if (why === null) return;
    ban = { until: Date.now() + min * 60e3, why };
  } else if (a === 'ban') {
    const why = await ask({ title: `${name} bannen?`, text: 'Die Person kann Spielwerk nicht mehr benutzen, bis du sie entsperrst. Ihre Spielstände bleiben erhalten.', input: 'Grund (optional, sieht die Person)', choices: REASONS, ok: 'Bannen', danger: true });
    if (why === null) return;
    ban = { perm: true, why };
  } else if (a === 'unban') {
    ban = null;
  } else if (a === 'block') {
    const ok = await ask({ title: `Name «${name}» sperren?`, text: 'Die Person muss sich einen neuen Namen geben. Den gesperrten Namen kann danach niemand mehr wählen (Liste im Tab «Gesperrte Namen»). In der Bestenliste steht bis dahin «Spieler».', ok: 'Name sperren' });
    if (!ok) return;
    blockedName = cleanName(p.n || p.o);
    const names = nameSet();
    for (const x of [p.n, p.o]) if (cleanName(x)) names.add(cleanName(x).toLowerCase());
    if (!(await ctx.save({ names: [...names].join('\n') }, 'Name gesperrt'))) return;
    // the entry in the leaderboard shows "Spieler" right away
    const pid = await t.pidOf(p.uid);
    if (pid) await ctx.dbApi()?.doc(`board/${pid}`).update({ name: 'Spieler' }).catch(() => {});
  } else if (a === 'delete') {
    const ok = await ask({ title: `Alle Daten von ${name} löschen?`, text: 'Gelöscht werden Bestenliste, Geister, geteilte Strecken, Stimmen, Spielstände in der Cloud, Name und Verzeichniseintrag. Die Person wird dafür zuerst gesperrt. Das lässt sich nicht rückgängig machen. Danach das Konto selbst in der Firebase-Konsole löschen (Authentication).', ok: 'Endgültig löschen', danger: true });
    if (!ok) return;
    busy = true;
    try {
      await t.deleteData(p.uid, (st) => ctx.toast(`Löschen: ${st} …`));
      people.mods.set(p.uid, { banUntil: 0, banPerm: true, banWhy: 'Konto wird gelöscht', banAt: Date.now(), blockedName: '' });
      ctx.toast(`Daten gelöscht. Jetzt das Konto ${p.uid} in der Firebase-Konsole löschen.`);
    } catch (e) {
      console.warn(e);
      ctx.toast('Nicht alles gelöscht. Einfach nochmals «Daten löschen» wählen, es geht dort weiter.');
    } finally { busy = false; }
    drawPlayers(body);
    return;
  } else if (a === 'unblock') {
    const names = nameSet();
    names.delete(String(m.blockedName || '').toLowerCase());
    blockedName = '';
    if (!(await ctx.save({ names: [...names].join('\n') }, 'Name freigegeben'))) return;
  }
  busy = true;
  try {
    const r = await t.setMod(p.uid, { ban, blockedName });
    people.mods.set(p.uid, { banUntil: ban && !ban.perm ? ban.until : 0, banPerm: !!ban?.perm, banWhy: ban?.why || '', banAt: Date.now(), blockedName });
    if (!blockedName && !ban) people.mods.delete(p.uid);
    if (a === 'timeout' || a === 'ban' || a === 'unban') ctx.toast(a === 'unban' ? `${name} ist entsperrt` : r.mirrored ? `${name} ist gesperrt` : `${name} ist gesperrt (für Online-Räume siehe Tab «Wartung»)`);
  } catch (e) {
    console.warn(e);
    ctx.toast('Das hat nicht geklappt. Sind die neuen Regeln veröffentlicht?');
  } finally { busy = false; }
  drawPlayers(body);
}

// ---------- Gesperrte Namen ----------
const nameSet = () => new Set(String(siteCfg.names || '').split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean));
function namesTab(body) {
  const names = [...nameSet()].sort((a, b) => a.localeCompare(b, 'de'));
  body.innerHTML = `
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Gesperrte Namen</h2><span class="sw-note">${names.length} Namen</span></div>
      <p class="sw-note">Diese Namen kann niemand wählen. Wer schon so heisst, muss beim nächsten Besuch einen neuen Namen nehmen; bis dahin steht in Bestenlisten und Online-Räumen «Spieler». Gross- und Kleinschreibung spielen keine Rolle.</p>
      <form class="sw-row" id="sw-nadd"><input id="sw-nadd-in" maxlength="18" placeholder="Name hinzufügen" aria-label="Name hinzufügen"><button class="sw-btn2" type="submit">Sperren</button></form>
      <div class="sw-namechips">${names.map((n) => `<span class="sw-namechip">${esc(n)}<button type="button" data-n="${esc(n)}" aria-label="${esc(n)} freigeben">×</button></span>`).join('') || '<p class="sw-none">Noch keine.</p>'}</div>
    </section>`;
  body.querySelector('#sw-nadd').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = cleanName(body.querySelector('#sw-nadd-in').value).toLowerCase();
    if (!v) return;
    const s = nameSet(); s.add(v);
    if (await ctx.save({ names: [...s].join('\n') }, `«${v}» gesperrt`)) namesTab(body);
  });
  body.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', async () => {
    const s = nameSet(); s.delete(b.dataset.n);
    if (await ctx.save({ names: [...s].join('\n') }, `«${b.dataset.n}» freigegeben`)) namesTab(body);
  }));
}

// ---------- Wartung ----------
function maintenanceTab(body) {
  body.innerHTML = `
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Stand der Einrichtung</h2></div>
      <p class="sw-status sw-wait" id="sw-m-rules">Prüfe die Regeln in Firebase …</p>
      <p class="sw-status sw-wait" id="sw-m-rtdb">Prüfe die Sperren für Online-Räume …</p>
      <div id="sw-m-rtdb-help" hidden>
        <p class="sw-note">Damit Timeouts und Banns auch in Online-Räumen gelten, trag dich einmal in der Realtime Database ein: Firebase-Konsole › Realtime Database › Daten › beim obersten Eintrag auf <b>+</b>: Schlüssel <code>admins</code>, darunter Schlüssel = deine Konto-ID, Wert <code>true</code> (Typ boolean).</p>
        <p class="sw-note">Deine Konto-ID: <code>${esc(account.uid)}</code> <button class="sw-linkbtn" type="button" id="sw-m-copy">kopieren</button></p>
      </div>
    </section>
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Alte Bestenliste übernehmen</h2><span class="sw-note">${lb.legacy.size} alte Einträge</span></div>
      <p class="sw-note">Die Bestenliste speichert jetzt unter einer öffentlichen Spieler-ID statt unter der Konto-ID. Jeder Eintrag wird beim nächsten Besuch seines Besitzers von selbst übernommen. Hier kannst du alle übrigen sofort übernehmen: Bestwerte, Geister, geteilte Strecken und Daumen.</p>
      <p class="sw-note">Übernommene alte Einträge bleiben vorerst gespeichert (nur für den Fall, dass du zur alten Seite zurückkehrst). Wenn alles ein paar Tage gut läuft, entfernst du sie hier endgültig; erst dann ist die Konto-ID ganz aus der öffentlichen Liste verschwunden.</p>
      <div class="sw-row"><button class="sw-btn2" type="button" id="sw-m-move"${lb.legacy.size ? '' : ' disabled'}>Jetzt übernehmen</button><span class="sw-note" id="sw-m-move-st"></span></div>
      <div class="sw-row"><button class="sw-ghost sw-sm sw-danger" type="button" id="sw-m-clear">Übernommene alte Einträge endgültig entfernen</button><span class="sw-note" id="sw-m-clear-st"></span></div>
    </section>
    <section class="sw-panel">
      <div class="sw-panel-h"><h2>Online-Räume aufräumen</h2></div>
      <p class="sw-note">Räume, deren Zeit abgelaufen ist (zum Beispiel nach einem geschlossenen Tab), werden entfernt: Wabbelball, Overdrive X und Meme Area. Laufende Räume bleiben.</p>
      <div class="sw-row"><button class="sw-ghost sw-sm" type="button" id="sw-m-rooms">Abgelaufene Räume entfernen</button><span class="sw-note" id="sw-m-rooms-st"></span></div>
    </section>`;
  const setLine = (id, kind, text) => { const e = body.querySelector(id); if (e) { e.className = `sw-status sw-${kind}`; e.textContent = text; } };
  // the new rules allow reading stats/likes for everybody; the old ones did not know it
  ctx.dbApi()?.doc('stats/likes').get().then(() => setLine('#sw-m-rules', 'ok', 'Die neuen Sicherheitsregeln sind in Firestore aktiv.'))
    .catch(() => setLine('#sw-m-rules', 'off', 'Die neuen Sicherheitsregeln sind in Firestore noch nicht veröffentlicht (siehe docs/betrieb.md, Schritt 2).'));
  getTools().then((t) => t?.rtdbAdmin()).then((on) => {
    setLine('#sw-m-rtdb', on ? 'ok' : 'warn', on ? 'Sperren gelten auch in Online-Räumen.' : 'Sperren gelten auf der Seite, aber noch nicht in Online-Räumen.');
    body.querySelector('#sw-m-rtdb-help').hidden = !!on;
  }).catch(() => setLine('#sw-m-rtdb', 'warn', 'Unbekannt'));
  body.querySelector('#sw-m-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(account.uid); ctx.toast('Konto-ID kopiert'); } catch { ctx.toast('Kopieren geht hier nicht.'); } });
  body.querySelector('#sw-m-move').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const st = body.querySelector('#sw-m-move-st');
    busy = true;
    try {
      const r = await lb.adminMigrate((done, failed, total) => { st.textContent = `${done + failed} von ${total} …`; });
      st.textContent = `${r.done} übernommen${r.failed ? `, ${r.failed} nicht (siehe Konsole des Browsers)` : ''}.`;
    } catch (err) { st.textContent = 'Das hat nicht geklappt.'; console.warn(err); } finally { busy = false; }
  });
  body.querySelector('#sw-m-clear').addEventListener('click', async (e) => {
    const ok = await ask({ title: 'Alte Einträge endgültig entfernen?', text: 'Entfernt werden nur alte Einträge, die schon in die neue Bestenliste übernommen sind, mit ihren Geistern. Eine Rückkehr zur alten Seite zeigt diese Spieler danach nicht mehr.', ok: 'Entfernen', danger: true });
    if (!ok) return;
    e.target.disabled = true;
    const st = body.querySelector('#sw-m-clear-st');
    busy = true;
    try { const n = await lb.clearMoved((i, total) => { st.textContent = `${i} von ${total} …`; }); st.textContent = n ? `${n} entfernt.` : 'Keine übernommenen alten Einträge.'; } catch (err) { st.textContent = 'Das hat nicht geklappt.'; console.warn(err); } finally { busy = false; e.target.disabled = false; }
  });
  body.querySelector('#sw-m-rooms').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const st = body.querySelector('#sw-m-rooms-st');
    try { const t = await getTools(); const n = await t.cleanupRooms(); st.textContent = n ? `${n} Räume entfernt.` : 'Keine abgelaufenen Räume.'; } catch (err) { st.textContent = 'Das hat nicht geklappt (Sperren für Online-Räume eingerichtet?).'; console.warn(err); }
    e.target.disabled = false;
  });
}
