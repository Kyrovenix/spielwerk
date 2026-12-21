// Admin › Meme Area: submitted templates (accept or reject), the accepted community templates, the
// bundled collection (categories, switch off) and the reports of players. Only the owner gets here;
// firebase/firestore.rules checks every step again (isAdmin()).
//   memeSubs/<id>       submissions (status p = open, a = accepted, r = rejected)
//   memeTpl/<id>        accepted templates with their picture
//   memeIdx/all         directory of the accepted templates (what the game's picker reads)
//   memeCfg/catalog     changes to the bundled collection: off.<id> = true, cats.<id> = "a,b"
//   memeReports/<id>    reports, deleted after at most 31 days
//   memeExt/<id>        well-known templates without a free license (only the admin reads them)
//   memeExtIdx/all      their directory (the admin's device deals them in private lobbies only)
import { platform, account } from '../shared/backend.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CATS = [['classic', 'Meme-Klassiker'], ['animals', 'Tiere'], ['reactions', 'Reaktionen'], ['internet', 'Internet-Memes'], ['art', 'Kunst & Geschichte'], ['sport', 'Sport'], ['gaming', 'Gaming'], ['streamer', 'Streamer'], ['spongebob', 'SpongeBob'], ['gif', 'Animierte GIFs']];
const CAT_NAME = Object.fromEntries(CATS);
const LIC = { own: 'Eigenes Werk', cc0: 'CC0 / gemeinfrei', by: 'CC BY', bysa: 'CC BY-SA', perm: 'Erlaubnis des Urhebers' };
const REJECT = ['Keine Nutzungsrechte erkennbar', 'Wasserzeichen oder Logo', 'Unangemessener Inhalt', 'Schlechte Bildqualität', 'Doppelt vorhanden', 'Kein Meme-Motiv'];
const REASON = { offensive: 'Beleidigend', hate: 'Hass oder Diskriminierung', sexual: 'Sexueller Inhalt', violence: 'Gewalt', spam: 'Spam', cheat: 'Schummeln', copyright: 'Urheberrecht', other: 'Anderes' };
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);
const when = (t) => (ms(t) ? new Date(ms(t)).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–');

let sub = 'subs';
let db = null;
let cache = { subs: null, idx: null, cfg: null, reports: null, catalog: null };
let filterQ = '', filterCat = '';

async function getDb() { db ||= await platform.use('db'); return db; }

// ---------- the number of open submissions and reports (badge at the admin link) ----------
let unwatch = [];
export async function watchPending(onCount) {
  unwatch.forEach((f) => f());
  unwatch = [];
  const d = await getDb();
  if (!d) return;
  let subs = 0, reps = 0;
  const emit = () => onCount({ subs, reports: reps, total: subs + reps });
  try {
    unwatch.push(d.query('memeSubs', { where: [['st', '==', 'p']] }).onSnapshot((q) => { subs = q.docs.length; emit(); }, () => {}));
    unwatch.push(d.collection('memeReports').onSnapshot((q) => { reps = q.docs.length; emit(); }, () => {}));
  } catch (e) { console.warn(e); }
}
export function stopWatching() { unwatch.forEach((f) => f()); unwatch = []; }

// ---------- the tab ----------
export function memeTab(body, ctx) {
  body.innerHTML = `
    <div class="sw-atabs" role="tablist" aria-label="Meme Area" style="background:var(--panel)">
      ${[['subs', 'Einreichungen'], ['tpl', 'Community-Vorlagen'], ['catalog', 'Mitgelieferte Vorlagen'], ['ext', 'Bekannte Templates'], ['reports', 'Meldungen']].map(([k, l]) => `<button type="button" role="tab" data-sub="${k}" aria-selected="${k === sub}">${l}</button>`).join('')}
    </div>
    <div id="sw-meme-body" style="display:grid;gap:16px"></div>`;
  body.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => { sub = b.dataset.sub; memeTab(body, ctx); }));
  const el = body.querySelector('#sw-meme-body');
  el.innerHTML = '<p class="sw-status sw-wait">Wird geladen …</p>';
  const run = { subs: subsTab, tpl: tplTab, catalog: catalogTab, ext: extTab, reports: reportsTab }[sub];
  run(el, ctx).catch((e) => {
    console.warn(e);
    el.innerHTML = '<p class="sw-status sw-off">Konnte nicht geladen werden. Sind die neuen Regeln in Firebase veröffentlicht (firebase/firestore.rules)?</p>';
  });
}

// ---------- submissions ----------
async function subsTab(el, ctx) {
  const d = await getDb();
  const q = await d.query('memeSubs', { where: [['st', '==', 'p']] }).get();
  const list = q.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => ms(a.at) - ms(b.at));
  if (!list.length) { el.innerHTML = '<section class="sw-panel"><h2>Einreichungen</h2><p class="sw-note">Keine offenen Einreichungen. Neue erscheinen hier und als Zahl beim Admin-Link.</p></section>'; return; }
  el.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Einreichungen</h2><span class="sw-chip2 sw-chip-warn">${list.length} offen</span></div>
    <p class="sw-note">Prüfe Bild, Rechte und Inhalt. Angenommene Vorlagen erscheinen sofort im Spiel (in den gewählten Kategorien). Nicht geprüfte Bilder sieht niemand ausser dir und der einreichenden Person.</p></section>
    ${list.map((s) => `
    <section class="sw-panel" data-id="${esc(s.id)}" style="gap:12px">
      <div style="display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:16px;align-items:start" class="sw-meme-sub">
        <img src="data:${esc(s.mime)};base64,${esc(s.d)}" alt="Eingereichte Vorlage" style="width:100%;border-radius:10px;background:#000">
        <div style="display:grid;gap:10px;min-width:0">
          <label class="sw-field"><span>Name</span><input data-f="n" maxlength="60" value="${esc(s.n)}"></label>
          <div class="sw-field"><span>Kategorien (1 bis 3)</span><div class="sw-chips" data-f="c" style="margin:0">${CATS.map(([k, l]) => `<button type="button" class="sw-chip" data-cat="${k}" aria-pressed="${(s.c || []).includes(k)}">${esc(l)}</button>`).join('')}</div></div>
          <dl class="sw-facts">
            <dt>Eingereicht</dt><dd>${esc(when(s.at))}</dd>
            <dt>Von</dt><dd>${esc(s.by || '(ohne Namen)')} · <code>${esc(s.u)}</code></dd>
            <dt>Quelle</dt><dd>${esc(s.src || '–')}</dd>
            <dt>Rechte</dt><dd>${esc(LIC[s.lic] || s.lic)} · bestätigt</dd>
            <dt>Bild</dt><dd>${esc(s.mime)} · ${s.w} × ${s.h} px${s.fr > 1 ? ` · ${s.fr} Bilder (animiert)` : ''} · ${Math.round((s.sz || 0) / 1024)} KB</dd>
          </dl>
          <div class="sw-row"><button class="sw-btn2" type="button" data-a="ok">Annehmen</button><button class="sw-ghost sw-sm sw-danger" type="button" data-a="no">Ablehnen</button></div>
        </div>
      </div>
    </section>`).join('')}`;
  el.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
    const box = b.parentElement;
    const on = [...box.querySelectorAll('[aria-pressed="true"]')].length;
    if (b.getAttribute('aria-pressed') === 'true') b.setAttribute('aria-pressed', 'false');
    else if (on < 3) b.setAttribute('aria-pressed', 'true');
  }));
  el.querySelectorAll('section[data-id]').forEach((sec) => {
    const s = list.find((x) => x.id === sec.dataset.id);
    sec.querySelector('[data-a="ok"]').addEventListener('click', async (e) => {
      const n = sec.querySelector('[data-f="n"]').value.trim().slice(0, 60);
      const c = [...sec.querySelectorAll('[data-cat][aria-pressed="true"]')].map((x) => x.dataset.cat);
      if (n.length < 2 || /[<>]/.test(n)) return ctx.toast('Der Name braucht 2 bis 60 Zeichen, ohne < >.');
      if (!c.length) return ctx.toast('Wähl mindestens eine Kategorie.');
      e.target.disabled = true;
      try { await accept(s, n, c); ctx.toast(`«${n}» ist jetzt im Spiel`); sec.remove(); } catch (err) { console.warn(err); ctx.toast('Annehmen hat nicht geklappt.'); e.target.disabled = false; }
    });
    sec.querySelector('[data-a="no"]').addEventListener('click', async () => {
      const why = await ctx.ask({ title: 'Vorlage ablehnen?', text: 'Das Bild wird gelöscht. Die einreichende Person sieht den Grund unter «Meine Einreichungen».', input: 'Grund (optional)', choices: REJECT, ok: 'Ablehnen', danger: true });
      if (why === null) return;
      try { await (await getDb()).doc(`memeSubs/${s.id}`).update({ st: 'r', why: why.slice(0, 200), rv: (await getDb()).now(), d: '' }); ctx.toast('Abgelehnt'); sec.remove(); } catch (err) { console.warn(err); ctx.toast('Ablehnen hat nicht geklappt.'); }
    });
  });
}

async function accept(s, n, c) {
  const d = await getDb();
  const b = d.batch();
  b.set(`memeTpl/${s.id}`, { n, c, mime: s.mime, w: s.w, h: s.h, fr: s.fr || 1, sz: s.sz, d: s.d, src: String(s.src || '').slice(0, 200), lic: s.lic || 'own', by: String(s.by || '').slice(0, 18), at: d.now(), on: true, v: 1 });
  b.update(`memeSubs/${s.id}`, { st: 'a', rv: d.now(), d: '' });
  b.update('memeIdx/all', { t: { [s.id]: { n, c: c.join(','), a: (s.fr || 1) > 1 ? 1 : 0, w: s.w, h: s.h, on: true, by: String(s.by || '').slice(0, 18), l: s.lic || 'own' } } });
  await b.commit();
}

// ---------- accepted community templates ----------
async function tplTab(el, ctx) {
  const d = await getDb();
  const s = await d.doc('memeIdx/all').get();
  const t = s.exists ? s.data().t || {} : {};
  const ids = Object.keys(t).sort((a, b) => String(t[a].n).localeCompare(String(t[b].n), 'de'));
  el.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Community-Vorlagen</h2><span class="sw-note">${ids.length} angenommen</span></div>
    <p class="sw-note">Name und Kategorien ändern, abschalten (bleibt gespeichert, erscheint nicht mehr) oder löschen (Bild weg).</p>
    <div class="sw-plist">${ids.map((id) => { const x = t[id]; return `
      <div class="sw-prow" data-id="${esc(id)}">
        <div class="sw-prow-id"><strong>${esc(x.n)}</strong><span class="sw-tagx">${x.a ? 'animiert' : 'Bild'}</span>${x.on === false ? '<span class="sw-chip2 sw-chip-warn">abgeschaltet</span>' : ''}
          <small>von ${esc(x.by || '–')} · ${esc(LIC[x.l] || x.l || '')} · ${String(x.c || '').split(',').map((k) => esc(CAT_NAME[k] || k)).join(', ')}</small></div>
        <div class="sw-prow-act"><button class="sw-ghost sw-sm" type="button" data-a="view">Ansehen</button><button class="sw-ghost sw-sm" type="button" data-a="edit">Bearbeiten</button>
          <button class="sw-ghost sw-sm" type="button" data-a="toggle">${x.on === false ? 'Einschalten' : 'Abschalten'}</button><button class="sw-linkbtn" type="button" data-a="del">Löschen</button></div>
      </div>`; }).join('') || '<p class="sw-none">Noch keine.</p>'}</div></section>`;
  el.querySelectorAll('.sw-prow').forEach((row) => {
    const id = row.dataset.id, x = t[id];
    row.querySelector('[data-a="view"]').addEventListener('click', async () => {
      const doc = await d.doc(`memeTpl/${id}`).get();
      if (!doc.exists) return ctx.toast('Bild nicht gefunden.');
      const v = doc.data();
      const img = document.createElement('img');
      img.src = `data:${v.mime};base64,${v.d}`; img.alt = ''; img.style.cssText = 'max-width:100%;border-radius:10px';
      row.after(Object.assign(document.createElement('div'), { className: 'sw-panel' })); row.nextSibling.append(img);
    });
    row.querySelector('[data-a="edit"]').addEventListener('click', async () => {
      const n = await ctx.ask({ title: 'Name ändern', input: 'Name (2 bis 60 Zeichen)', ok: 'Weiter' });
      if (n === null) return;
      const c = await ctx.ask({ title: 'Kategorien', text: `Kürzel durch Komma getrennt: ${CATS.map(([k, l]) => `${k} (${l})`).join(', ')}`, input: 'Kategorien', ok: 'Speichern' });
      if (c === null) return;
      const name = (n || x.n).trim().slice(0, 60);
      const cats = (c || x.c).split(',').map((k) => k.trim()).filter((k) => CAT_NAME[k]).slice(0, 3);
      if (name.length < 2 || !cats.length) return ctx.toast('Name oder Kategorien ungültig.');
      const b = d.batch();
      b.update(`memeTpl/${id}`, { n: name, c: cats, v: 2 });
      b.update('memeIdx/all', { t: { [id]: { n: name, c: cats.join(',') } } });
      try { await b.commit(); ctx.toast('Gespeichert'); tplTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Speichern hat nicht geklappt.'); }
    });
    row.querySelector('[data-a="toggle"]').addEventListener('click', async () => {
      const on = x.on === false;
      const b = d.batch();
      b.update(`memeTpl/${id}`, { on });
      b.update('memeIdx/all', { t: { [id]: { on } } });
      try { await b.commit(); ctx.toast(on ? 'Eingeschaltet' : 'Abgeschaltet'); tplTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Das hat nicht geklappt.'); }
    });
    row.querySelector('[data-a="del"]').addEventListener('click', async () => {
      if (!(await ctx.ask({ title: `«${x.n}» löschen?`, text: 'Die Vorlage verschwindet aus dem Spiel, das Bild wird gelöscht.', ok: 'Löschen', danger: true }))) return;
      const b = d.batch();
      b.delete(`memeTpl/${id}`);
      b.update('memeIdx/all', { t: { [id]: null } });
      try { await b.commit(); ctx.toast('Gelöscht'); tplTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Löschen hat nicht geklappt.'); }
    });
  });
}

// ---------- the bundled collection ----------
// ---------- well-known templates ----------
// Famous meme templates without a free license. They never go into the public repository: the pictures
// live in Firestore (memeExt, admin only) and reach the players only in a private lobby that the admin
// hosts with the setting switched on (Realtime Database ma/<code>/xi, members only, deleted afterwards).
const newId = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; const r = crypto.getRandomValues(new Uint8Array(20)); return [...r].map((x) => a[x % 62]).join(''); };
async function extTab(el, ctx) {
  const d = await getDb();
  const s = await d.doc('memeExtIdx/all').get();
  const t = s.exists ? s.data().t || {} : {};
  const ids = Object.keys(t).sort((a, b) => String(t[a].n).localeCompare(String(t[b].n), 'de'));
  el.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Bekannte Templates</h2><span class="sw-note">${ids.length} gespeichert, ${ids.filter((i) => t[i].on !== false).length} eingeschaltet</span></div>
    <p class="sw-note">Bekannte Meme-Templates ohne freie Lizenz (Filme, Serien, Stockfotos). Nur Admins können sie lesen, auch die Firebase-Regeln lassen niemanden sonst heran. Im Spiel kommen sie nur in einer <b>privaten Lobby, in der du Host bist</b> und unter «Bekannte Templates» Gemischt oder Nur bekannte wählst. Die Mitspieler bekommen nur die Bilder ihrer Partie; danach werden sie aus der Lobby gelöscht. Die Verantwortung für diese Bilder liegt bei dir.</p>
    <div class="sw-row" style="flex-wrap:wrap;gap:10px;align-items:center"><label class="sw-btn2" style="cursor:pointer">Bilder importieren …<input type="file" multiple accept="image/*,.json,application/json" hidden></label><span class="sw-note" id="sw-xi-st" aria-live="polite"></span></div>
    <p class="sw-note">Mehrere Bilder auf einmal auswählen. Liegt eine <code>index.json</code> dabei (wie im Ordner «memearea-bekannte-vorlagen»), kommen Namen und Kategorien von dort, sonst aus dem Dateinamen (Kategorie Meme-Klassiker). Bilder mit einem schon vorhandenen Namen werden übersprungen.</p>
    <div class="sw-plist">${ids.map((id) => { const x = t[id]; return `
      <div class="sw-prow" data-id="${esc(id)}">
        <div class="sw-prow-id"><strong>${esc(x.n)}</strong><span class="sw-tagx">${x.a ? 'animiert' : 'Bild'}</span>${x.on === false ? '<span class="sw-chip2 sw-chip-warn">abgeschaltet</span>' : ''}
          <small>${String(x.c || '').split(',').map((k) => esc(CAT_NAME[k] || k)).join(', ')} · ${x.w || '?'} × ${x.h || '?'}</small></div>
        <div class="sw-prow-act"><button class="sw-ghost sw-sm" type="button" data-a="view">Ansehen</button><button class="sw-ghost sw-sm" type="button" data-a="edit">Bearbeiten</button>
          <button class="sw-ghost sw-sm" type="button" data-a="toggle">${x.on === false ? 'Einschalten' : 'Abschalten'}</button><button class="sw-linkbtn" type="button" data-a="del">Löschen</button></div>
      </div>`; }).join('') || '<p class="sw-none">Noch keine. Importiere die Bilder aus dem Ordner «memearea-bekannte-vorlagen».</p>'}</div></section>`;
  const st = el.querySelector('#sw-xi-st');
  const input = el.querySelector('input[type=file]');
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    // names and categories from index.json (optional)
    let index = {};
    const ij = files.find((f) => /(^|[\\/])index\.json$/i.test(f.name));
    if (ij) { try { for (const e of JSON.parse(await ij.text()).t || []) if (e && e.f) index[String(e.f).toLowerCase()] = e; } catch { ctx.toast('index.json konnte nicht gelesen werden.'); } }
    const pics = files.filter((f) => f !== ij && /\.(png|jpe?g|webp|gif)$/i.test(f.name));
    const names = new Set(ids.map((i) => String(t[i].n).toLowerCase()));
    const { preparePicture } = await import('../games/memearea/ui/upload.js');
    let ok = 0, skip = 0, bad = 0;
    for (let i = 0; i < pics.length; i++) {
      const f = pics[i];
      st.textContent = `${i + 1} / ${pics.length}: ${f.name} …`;
      const meta = index[f.name.toLowerCase()] || {};
      const name = String(meta.n || f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')).trim().slice(0, 60);
      const cats = (Array.isArray(meta.c) ? meta.c : ['classic']).filter((k) => CAT_NAME[k]).slice(0, 3);
      if (name.length < 2 || names.has(name.toLowerCase())) { skip++; continue; }
      try {
        const p = await preparePicture(f);
        const id = newId();
        const b = d.batch();
        b.set(`memeExt/${id}`, { n: name, c: cats.length ? cats : ['classic'], mime: p.mime, w: p.w, h: p.h, fr: p.fr || 1, sz: p.blob.size, d: p.b64, src: String(meta.src || '').slice(0, 200), at: d.now(), on: true, v: 1 });
        b.update('memeExtIdx/all', { t: { [id]: { n: name, c: (cats.length ? cats : ['classic']).join(','), a: (p.fr || 1) > 1 ? 1 : 0, w: p.w, h: p.h, on: true } } });
        await b.commit();
        names.add(name.toLowerCase());
        ok++;
      } catch (e) { console.warn(f.name, e); bad++; }
    }
    ctx.toast(`${ok} importiert${skip ? `, ${skip} übersprungen` : ''}${bad ? `, ${bad} fehlgeschlagen` : ''}`);
    extTab(el, ctx);
  });
  el.querySelectorAll('.sw-prow').forEach((row) => {
    const id = row.dataset.id, x = t[id];
    row.querySelector('[data-a="view"]').addEventListener('click', async () => {
      const doc = await d.doc(`memeExt/${id}`).get();
      if (!doc.exists) return ctx.toast('Bild nicht gefunden.');
      const v = doc.data();
      const img = document.createElement('img');
      img.src = `data:${v.mime};base64,${v.d}`; img.alt = ''; img.style.cssText = 'max-width:100%;border-radius:10px';
      row.after(Object.assign(document.createElement('div'), { className: 'sw-panel' })); row.nextSibling.append(img);
    });
    row.querySelector('[data-a="edit"]').addEventListener('click', async () => {
      const n = await ctx.ask({ title: 'Name ändern', input: 'Name (2 bis 60 Zeichen)', ok: 'Weiter' });
      if (n === null) return;
      const c = await ctx.ask({ title: 'Kategorien', text: `Kürzel durch Komma getrennt: ${CATS.map(([k, l]) => `${k} (${l})`).join(', ')}`, input: 'Kategorien', ok: 'Speichern' });
      if (c === null) return;
      const name = (n || x.n).trim().slice(0, 60);
      const cats = (c || x.c).split(',').map((k) => k.trim()).filter((k) => CAT_NAME[k]).slice(0, 3);
      if (name.length < 2 || !cats.length) return ctx.toast('Name oder Kategorien ungültig.');
      const b = d.batch();
      b.update(`memeExt/${id}`, { n: name, c: cats, v: 2 });
      b.update('memeExtIdx/all', { t: { [id]: { n: name, c: cats.join(',') } } });
      try { await b.commit(); ctx.toast('Gespeichert'); extTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Speichern hat nicht geklappt.'); }
    });
    row.querySelector('[data-a="toggle"]').addEventListener('click', async () => {
      const on = x.on === false;
      const b = d.batch();
      b.update(`memeExt/${id}`, { on });
      b.update('memeExtIdx/all', { t: { [id]: { on } } });
      try { await b.commit(); ctx.toast(on ? 'Eingeschaltet' : 'Abgeschaltet'); extTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Das hat nicht geklappt.'); }
    });
    row.querySelector('[data-a="del"]').addEventListener('click', async () => {
      if (!(await ctx.ask({ title: `«${x.n}» löschen?`, text: 'Das Bild wird gelöscht und kommt im Spiel nicht mehr vor.', ok: 'Löschen', danger: true }))) return;
      const b = d.batch();
      b.delete(`memeExt/${id}`);
      b.update('memeExtIdx/all', { t: { [id]: null } });
      try { await b.commit(); ctx.toast('Gelöscht'); extTab(el, ctx); } catch (e) { console.warn(e); ctx.toast('Löschen hat nicht geklappt.'); }
    });
  });
}

async function catalogTab(el, ctx) {
  const d = await getDb();
  if (!cache.catalog) {
    const { bundledTemplates } = await import('../games/memearea/data/rotation.js');
    const base = await fetch(new URL('../games/memearea/data/catalog.json', import.meta.url), { cache: 'no-cache' }).then((r) => r.json());
    cache.catalog = bundledTemplates(base.t || []).filter((e) => !e.archived);
  }
  const s = await d.doc('memeCfg/catalog').get();
  const cfg = s.exists ? s.data() : {};
  const off = cfg.off || {}, cats = cfg.cats || {};
  const all = cache.catalog;
  const draw = () => {
    const q = filterQ.toLowerCase();
    const list = all.filter((e) => (!filterCat || (filterCat === 'gif' && e.an) || (cats[e.id] || e.c.join(',')).split(',').includes(filterCat)) && (!q || `${e.id} ${e.n.join(' ')} ${e.a || ''}`.toLowerCase().includes(q)));
    el.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Mitgelieferte Vorlagen</h2><span class="sw-note">${all.length} Vorlagen · ${all.filter((e) => off[e.id]).length} abgeschaltet</span></div>
      <p class="sw-note">Quellen und Lizenzen stehen in games/memearea/MEDIEN.md. Hier kannst du Vorlagen abschalten und Kategorien ändern. Archivierte Vorlagen bleiben für laufende Partien über ihre ID verfügbar.</p>
      <div class="sw-row sw-ptools"><input type="search" id="sw-mc-q" placeholder="Suchen" value="${esc(filterQ)}" aria-label="Vorlage suchen">
        <select class="sw-pick" id="sw-mc-cat" aria-label="Kategorie"><option value="">Alle Kategorien</option>${CATS.map(([k, l]) => `<option value="${k}"${k === filterCat ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="sw-plist">${list.slice(0, 200).map((e) => `
        <div class="sw-prow" data-id="${esc(e.id)}">
          <div class="sw-prow-id" style="display:grid;grid-template-columns:72px minmax(0,1fr);gap:10px;align-items:center">
            ${e.f ? `<img src="games/memearea/tpl/${esc(e.poster || e.f)}" alt="" loading="lazy" style="width:72px;height:54px;object-fit:contain;border-radius:6px;background:#000">` : '<span class="sw-chip2">–</span>'}
            <span><strong>${esc(e.n[0])}</strong> <span class="sw-tagx">${esc(e.id)}${e.an ? ' · animiert' : ''}</span>${off[e.id] ? ' <span class="sw-chip2 sw-chip-warn">abgeschaltet</span>' : ''}
            <small style="display:block">${(cats[e.id] || e.c.join(',')).split(',').map((k) => esc(CAT_NAME[k] || k)).join(', ')}${cats[e.id] ? ' (geändert)' : ''} · ${esc(e.a || '')}</small></span>
          </div>
          <div class="sw-prow-act"><button class="sw-ghost sw-sm" type="button" data-a="cats">Kategorien</button><button class="sw-ghost sw-sm${off[e.id] ? '' : ' sw-danger'}" type="button" data-a="toggle">${off[e.id] ? 'Einschalten' : 'Abschalten'}</button></div>
        </div>`).join('')}</div>${list.length > 200 ? `<p class="sw-note">Es werden 200 von ${list.length} gezeigt. Such genauer.</p>` : ''}</section>`;
    const qi = el.querySelector('#sw-mc-q');
    qi.addEventListener('input', () => { filterQ = qi.value; const p = qi.selectionStart; draw(); const n = el.querySelector('#sw-mc-q'); n.focus(); n.setSelectionRange(p, p); });
    el.querySelector('#sw-mc-cat').addEventListener('change', (ev) => { filterCat = ev.target.value; draw(); });
    el.querySelectorAll('.sw-prow').forEach((row) => {
      const id = row.dataset.id, e = all.find((x) => x.id === id);
      row.querySelector('[data-a="toggle"]').addEventListener('click', async () => {
        const now = !off[id];
        try { await d.doc('memeCfg/catalog').update({ off: { [id]: now ? true : null } }); if (now) off[id] = true; else delete off[id]; ctx.toast(now ? 'Abgeschaltet' : 'Eingeschaltet'); draw(); } catch (err) { console.warn(err); ctx.toast('Das hat nicht geklappt.'); }
      });
      row.querySelector('[data-a="cats"]').addEventListener('click', async () => {
        const v = await ctx.ask({ title: 'Kategorien', text: `Kürzel durch Komma getrennt (leer = wie mitgeliefert: ${e.c.join(', ')}). Möglich: ${CATS.map(([k]) => k).join(', ')}`, input: 'Kategorien', ok: 'Speichern' });
        if (v === null) return;
        const list2 = v.split(',').map((k) => k.trim()).filter((k) => CAT_NAME[k]);
        try { await d.doc('memeCfg/catalog').update({ cats: { [id]: list2.length ? list2.join(',') : null } }); if (list2.length) cats[id] = list2.join(','); else delete cats[id]; ctx.toast('Gespeichert'); draw(); } catch (err) { console.warn(err); ctx.toast('Das hat nicht geklappt.'); }
      });
    });
  };
  draw();
}

// ---------- reports ----------
async function reportsTab(el, ctx) {
  const d = await getDb();
  const q = await d.collection('memeReports').get();
  const now = Date.now();
  const all = q.docs.map((x) => ({ id: x.id, ...x.data() }));
  // expired reports go away when the owner looks
  const expired = all.filter((r) => ms(r.exp) && ms(r.exp) < now);
  if (expired.length) { const b = d.batch(); expired.slice(0, 400).forEach((r) => b.delete(`memeReports/${r.id}`)); b.commit().catch(() => {}); }
  const list = all.filter((r) => !expired.includes(r)).sort((a, b) => ms(b.at) - ms(a.at));
  el.innerHTML = `<section class="sw-panel"><div class="sw-panel-h"><h2>Meldungen</h2><span class="sw-note">${list.length} offen${expired.length ? ` · ${expired.length} abgelaufene entfernt` : ''}</span></div>
    <p class="sw-note">Gespeichert sind nur Vorlage, Texte und Positionen des gemeldeten Memes (kein Bild), höchstens 31 Tage lang. Sperren: «Konto finden» (geht, solange der Raum besteht) oder im Tab «Spieler» nach dem Namen suchen.</p></section>
    ${list.map((r) => `
    <section class="sw-panel" data-id="${esc(r.id)}">
      <div class="sw-panel-h"><h3>${r.k === 'meme' ? 'Meme' : r.k === 'player' ? 'Spieler' : 'Vorlage'}: ${esc(REASON[r.why] || r.why)}</h3><span class="sw-note">${esc(when(r.at))}</span></div>
      <div style="display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:16px;align-items:start">
        <div class="sw-rep-meme" style="min-height:40px"></div>
        <dl class="sw-facts">
          <dt>Gemeldet</dt><dd>${esc(r.nm || '–')}${r.room ? ` · Raum ${esc(r.room.toUpperCase())}, Platz ${esc(r.seat)}` : ''}</dd>
          <dt>Text</dt><dd>${esc(r.txt || '–')}</dd>
          <dt>Von</dt><dd><code>${esc(r.u)}</code></dd>
          <dt>Läuft ab</dt><dd>${esc(when(r.exp))}</dd>
          <dt>Vorlage</dt><dd>${esc(r.tpl || '–')}</dd>
        </dl>
      </div>
      <div class="sw-row"><button class="sw-ghost sw-sm" type="button" data-a="find">Konto finden</button><button class="sw-ghost sw-sm" type="button" data-a="search">Im Tab «Spieler» suchen</button>
        ${r.tpl && /^u_/.test(r.tpl) ? '<button class="sw-ghost sw-sm sw-danger" type="button" data-a="tploff">Vorlage abschalten</button>' : r.tpl ? '<button class="sw-ghost sw-sm sw-danger" type="button" data-a="tploff">Vorlage abschalten</button>' : ''}
        <button class="sw-btn2" type="button" data-a="done">Erledigt</button></div>
      <p class="sw-note" data-out></p>
    </section>`).join('')}`;
  // draw the reported memes with the game's own renderer
  if (list.some((r) => r.spec)) {
    try {
      const [{ drawMeme, captionFrame, beginFrame }, tplMod, fonts, cat, layersMod] = await Promise.all([import('../games/memearea/render/meme.js'), import('../games/memearea/render/template.js'), import('../games/memearea/render/fonts.js'), import('../games/memearea/data/catalog.js'), import('../games/memearea/core/layers.js')]);
      await cat.loadCatalog(d).catch(() => null);
      tplMod.setTemplateSources({
        entry: cat.entryOf,
        upload: async (id) => { const s = await d.doc(`memeTpl/${id}`).get(); return s.exists ? s.data() : null; },
        // a reported meme on a well-known template: the admin reads the picture directly
        ext: async (id) => { const s = await d.doc(`memeExt/${id.slice(2)}`).get(); if (!s.exists) return null; const x = s.data(); return { m: x.mime, d: x.d, w: x.w, h: x.h, n: x.n, fr: x.fr, c: (x.c || []).join(',') }; },
      });
      for (const r of list) {
        if (!r.spec) continue;
        const holder = el.querySelector(`section[data-id="${CSS.escape(r.id)}"] .sw-rep-meme`);
        try {
          const spec = JSON.parse(r.spec);
          const L = layersMod.cleanLayers(spec.L);
          const tpl = await tplMod.loadTemplate(spec.t);
          await fonts.ensureFonts(L);
          const c = document.createElement('canvas');
          const k = Math.min(1, 600 / Math.max(tpl.w, tpl.h));
          const frame = captionFrame(tpl, L);
          c.width = Math.round(tpl.w * k); c.height = Math.round(frame.h * k);
          c.style.cssText = 'width:100%;border-radius:10px;background:#000';
          const cx = c.getContext('2d'); beginFrame(cx, tpl, frame);
          drawMeme(cx, tpl, tpl.still, L, tpl.w, tpl.h, { wrap: false });
          holder.replaceChildren(c);
        } catch { holder.textContent = 'Meme konnte nicht gezeichnet werden.'; }
      }
    } catch (e) { console.warn('Meme Area: Vorschau der Meldungen', e); }
  }
  el.querySelectorAll('section[data-id]').forEach((sec) => {
    const r = list.find((x) => x.id === sec.dataset.id);
    const out = sec.querySelector('[data-out]');
    sec.querySelector('[data-a="done"]').addEventListener('click', async () => { try { await d.doc(`memeReports/${r.id}`).delete(); sec.remove(); ctx.toast('Meldung gelöscht'); } catch { ctx.toast('Das hat nicht geklappt.'); } });
    sec.querySelector('[data-a="search"]').addEventListener('click', () => ctx.goPlayers?.(r.nm || ''));
    sec.querySelector('[data-a="tploff"]')?.addEventListener('click', async () => {
      try {
        if (/^u_/.test(r.tpl)) { const id = r.tpl.slice(2); const b = d.batch(); b.update(`memeTpl/${id}`, { on: false }); b.update('memeIdx/all', { t: { [id]: { on: false } } }); await b.commit(); }
        else await d.doc('memeCfg/catalog').update({ off: { [r.tpl]: true } });
        ctx.toast('Vorlage abgeschaltet');
      } catch { ctx.toast('Das hat nicht geklappt.'); }
    });
    sec.querySelector('[data-a="find"]').addEventListener('click', async () => {
      const tools = await platform.use('admin');
      const uid = r.room ? await tools?.partySeatUid(r.room, r.seat) : '';
      if (!uid) { out.textContent = 'Der Raum besteht nicht mehr (oder Sperren in Online-Räumen sind nicht eingerichtet, siehe Wartung). Such im Tab «Spieler» nach dem Namen.'; return; }
      out.innerHTML = `Konto: <code>${esc(uid)}</code> <button class="sw-ghost sw-sm" type="button" data-t="60">Timeout 1 Std</button> <button class="sw-ghost sw-sm" type="button" data-t="1440">1 Tag</button> <button class="sw-ghost sw-sm sw-danger" type="button" data-t="ban">Bannen</button>`;
      out.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', async () => {
        const ban = b.dataset.t === 'ban' ? { perm: true, why: REASON[r.why] || 'Meme Area' } : { until: Date.now() + +b.dataset.t * 60e3, why: REASON[r.why] || 'Meme Area' };
        try { await tools.setMod(uid, { ban, blockedName: '' }); ctx.toast('Gesperrt'); } catch (e) { console.warn(e); ctx.toast('Sperren hat nicht geklappt.'); }
      }));
    });
  });
}

export const memeAccount = () => account;
