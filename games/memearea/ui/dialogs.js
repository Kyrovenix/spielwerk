// Dialogs: confirm, settings, help, image credits, download, report.
import { h, button, icon, sw, seg, put } from './dom.js';
import { t, getLang, setLang } from '../i18n.js';
import { MODES, MODE_IDS } from '../core/settings.js';
import { drawMeme, drawCredit, beginFrame, captionFrame } from '../render/meme.js';
import { loadTemplate } from '../render/template.js';
import { ensureFonts } from '../render/fonts.js';
import { catalogState, entryOf, entryName, creditLine, licenseInfo, sourceUrl } from '../data/catalog.js';
import { encodeGif } from '../gif/index.js';
import { account } from '../../../shared/backend.js';
import { randomId } from '../core/rng.js';

const head = (app, title, close) => h('div', { class: 'ma-dialog-head' }, h('h2', { text: title }), h('button', { type: 'button', class: 'ma-ibtn', 'aria-label': t('common.close'), html: icon('close'), onclick: () => close() }));

export function confirmDialog(app, title, text, ok = t('common.ok'), danger = false) {
  return new Promise((resolve) => {
    let answer = false;
    const body = h('div', { style: { display: 'grid', gap: '14px' } });
    const close = app.modal(body, { label: title, onClose: () => resolve(answer) });
    put(body, h('h2', { text: title }), text ? h('p', { class: 'ma-note', style: { fontSize: '15px' }, text }) : null,
      h('div', { class: 'ma-row end' }, button(t('common.cancel'), () => close(), 'ghost'), button(ok, () => { answer = true; close(); }, danger ? 'danger' : 'pri', null, { 'data-autofocus': '' })));
  });
}

// ---------- settings ----------
export function settingsDialog(app) {
  const s = app.save.set;
  const body = h('div', { style: { display: 'grid', gap: '12px' } });
  let close = () => {};
  const draw = () => {
    body.replaceChildren(head(app, t('settings.title'), () => close()));
    const vol = (key, on) => {
      const r = h('input', { type: 'range', class: 'ma-range', min: '0', max: '100', value: String(Math.round(s[key] * 100)), 'aria-label': t('settings.volume'), disabled: !on });
      r.addEventListener('input', () => { s[key] = +r.value / 100; app.sound.set({ [key]: s[key] }); app.persist(); });
      r.addEventListener('change', () => app.sound.play('voteUp'));
      return r;
    };
    body.append(
      h('div', { class: 'ma-switchrow' }, h('span', { text: t('settings.sound') }), sw(s.sfx, (v) => { s.sfx = v; app.sound.set({ sfx: v }); app.persist(); app.buildTopTexts(); draw(); })),
      vol('sfxVol', s.sfx),
      h('div', { class: 'ma-switchrow' }, h('span', { text: t('settings.music') }), sw(s.music, (v) => { s.music = v; app.sound.set({ music: v }); app.persist(); app.buildTopTexts(); draw(); })),
      vol('musicVol', s.music),
      h('div', { class: 'ma-field' }, h('span', { text: t('settings.language') }), seg([['de', 'Deutsch'], ['en', 'English']], getLang(), (v) => { setLang(v); app.sound.play('click'); close(); settingsDialog(app); })),
      h('div', { class: 'ma-field' }, h('span', { text: t('settings.motion') }), seg([['auto', t('settings.motionAuto')], ['full', t('settings.motionFull')], ['calm', t('settings.motionLess')]], s.motion, (v) => { s.motion = v; app.persist(); app.applyMotion(); })),
      h('div', { class: 'ma-switchrow' }, h('span', { text: t('settings.filter') }), sw(s.filter, (v) => { s.filter = v; app.persist(); })),
      h('div', { class: 'ma-row' }, button(t('settings.clearRecent'), () => { app.save.recent = []; app.persist(); app.toast(t('settings.cleared')); }, 'ghost sm', 'reset'),
        // on phones the help button is not in the header: here it is
        button(t('help.title'), () => { close(); helpDialog(app); }, 'ghost sm', 'help')));
  };
  draw();
  close = app.modal(body, { label: t('settings.title') });
}

// ---------- help ----------
export function helpDialog(app) {
  const body = h('div', { style: { display: 'grid', gap: '14px' } });
  const close = app.modal(body, { wide: true, label: t('help.title') });
  body.append(head(app, t('help.title'), close),
    h('div', { class: 'ma-help-steps' }, t('help.steps').map(([a, b]) => h('div', null, h('b', { text: a }), h('p', { text: b })))),
    h('h3', { text: t('help.modes') }),
    h('dl', { class: 'ma-kv' }, MODE_IDS.flatMap((id) => [h('dt', { text: `${MODES[id].icon} ${t(`modes.${id}`)[0]}` }), h('dd', { text: t(`modes.${id}`)[1] })])),
    h('h3', { text: t('help.keys') }),
    h('dl', { class: 'ma-kv' }, t('help.keyList').flatMap(([a, b]) => [h('dt', { text: a }), h('dd', { text: b })])),
    h('p', { class: 'ma-note', text: t('help.privacy') }), h('p', { class: 'ma-note', text: t('help.rules') }),
    h('div', { class: 'ma-row' }, button(t('menu.credits'), () => { close(); creditsDialog(app); }, 'ghost sm', 'image')));
}

// ---------- image credits ----------
function licenseLinks(e, lic) {
  if (e.up) return null;
  const url = sourceUrl(e);
  return [
    lic.url ? h('a', { href: lic.url, target: '_blank', rel: 'noopener noreferrer', text: lic.label }) : lic.label,
    url ? [' · ', h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: e.s, text: t('credits.commons') })] : null,
    e.edit ? [h('br'), h('small', { text: e.edit[getLang() === 'en' ? 1 : 0] })] : null,
  ];
}

export function creditsDialog(app) {
  const st = catalogState();
  const body = h('div', { style: { display: 'grid', gap: '12px' } });
  const close = app.modal(body, { wide: true, label: t('credits.title') });
  const list = (st?.list || []).filter((e) => !e.off);
  const q = h('input', { class: 'ma-input', type: 'search', placeholder: t('credits.search'), 'aria-label': t('credits.search') });
  const grid = h('div', { class: 'ma-credits' });
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const hits = list.filter((e) => !s || `${e.id} ${entryName(e, 'de')} ${entryName(e, 'en')} ${e.a || ''} ${e.s || ''}`.toLowerCase().includes(s));
    grid.replaceChildren(...hits.map((e) => {
      const lic = licenseInfo(e.l, getLang());
      // Use the small, hand-picked still instead of fetching a whole film strip.
      const thumb = e.f ? h('img', { src: new URL(`../tpl/${e.poster || e.f}`, import.meta.url).href, alt: '', loading: 'lazy', style: { objectFit: 'contain' } }) : h('span', { class: 'ma-av', text: '🖼️' });
      return h('div', null, thumb, h('div', { class: 'ma-credit' },
        h('b', { text: entryName(e, getLang()) }), h('br'),
        e.l === 'own' ? t('credits.own') : e.up ? `${t('credits.community')}${e.a ? `: ${e.a}` : ''}` : e.a || '–', h('br'),
        licenseLinks(e, lic)));
    }));
  };
  q.addEventListener('input', draw);
  body.append(head(app, t('credits.title'), close), h('p', { class: 'ma-note', text: t('credits.intro') }), h('p', { class: 'ma-note', text: t('credits.count', list.length) }), q, grid);
  draw();
}

// ---------- download ----------
const safeName = (s) => String(s || 'meme').toLowerCase().replace(/[^a-z0-9äöü]+/gi, '-').replace(/^-|-$/g, '').slice(0, 24) || 'meme';
function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 8000);
}

// the meme as it is shown (filter of the lobby), drawn into a canvas of w x h
function renderFrame(ctx, tpl, i, sub, w, hh, opts, credit, overlay) {
  beginFrame(ctx, tpl, opts.frame);
  if (overlay) tpl.draw(ctx, i, 0, 0, tpl.w, tpl.h);
  else drawMeme(ctx, tpl, i, sub.L, tpl.w, tpl.h, opts);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (overlay) ctx.drawImage(overlay, 0, 0);
  if (credit) drawCredit(ctx, w, hh, credit);
}

export async function downloadDialog(app, { sub, name, rk }) {
  const body = h('div', { style: { display: 'grid', gap: '12px' } });
  const close = app.modal(body, { label: t('dl.title') });
  body.append(head(app, t('dl.title'), close), h('span', { class: 'ma-spin' }));
  let tpl;
  try { tpl = await loadTemplate(sub.t); await ensureFonts(sub.L); } catch { body.replaceChildren(head(app, t('dl.title'), close), h('p', { class: 'ma-msg err', text: t('dl.fail') })); return; }
  const e = entryOf(sub.t) || tpl.entry;
  const lic = licenseInfo(e?.l, getLang());
  const creditText = creditLine(e, getLang());
  let withCredit = !!creditText && lic.attribution;
  const picture = captionFrame(tpl, sub.L);
  // The optional attribution sits below the picture and the last line of text.
  const exportFrame = () => ({ ...picture, h: picture.h + (withCredit ? Math.max(20, Math.ceil(tpl.w * 0.06)) : 0) });
  let frame = exportFrame();
  const opts = { frame, wrap: false, filter: true, family: !!(app.net?.cfg?.filt || app.save.set.filter) };
  // preview
  const pv = h('canvas', { style: { width: '100%', maxHeight: 'clamp(140px, 100cqh - 365px, 50cqh)', objectFit: 'contain', borderRadius: '12px', background: '#100d19' } });
  const k = Math.min(1, 480 / Math.max(tpl.w, frame.h));
  pv.width = Math.round(tpl.w * k); pv.height = Math.round(frame.h * k);
  const pctx = pv.getContext('2d');
  let raf = 0;
  const t0 = performance.now();
  const paint = (now) => {
    const i = app.calm ? tpl.still : tpl.frameAt(now - t0);
    renderFrame(pctx, tpl, i, sub, pv.width, pv.height, opts, withCredit ? creditText : '');
    if (tpl.animated && !app.calm && pv.isConnected) raf = requestAnimationFrame(paint);
  };
  const status = h('p', { class: 'ma-note', 'aria-live': 'polite' });
  const base = `memearea-${rk || 'meme'}-${safeName(name)}`;
  const shareOk = (file) => !!navigator.canShare?.({ files: [file] });
  const done = (blob, filename) => {
    status.textContent = `${t('dl.ready')} ${t('dl.size', Math.max(1, Math.round(blob.size / 1024)))}`;
    const file = new File([blob], filename, { type: blob.type });
    save(blob, filename);
    if (shareOk(file)) actions.append(button(t('common.share'), () => navigator.share({ files: [file], text: t('dl.shareText') }).catch(() => {}), 'cyan sm', 'share'));
    app.sound.play('submit');
  };
  const png = button(t('dl.png'), async () => {
    png.disabled = true; status.textContent = t('dl.working');
    const c = h('canvas'); c.width = tpl.w; c.height = frame.h;
    renderFrame(c.getContext('2d'), tpl, tpl.still, sub, tpl.w, frame.h, opts, withCredit ? creditText : '');
    c.toBlob((b) => { png.disabled = false; if (b) done(b, `${base}.png`); else status.textContent = t('dl.fail'); }, 'image/png');
  }, 'pri', 'download');
  const gif = tpl.animated ? button(t('dl.gif'), async () => {
    gif.disabled = true; png.disabled = true;
    const gifOpts = { ...opts }, credit = withCredit ? creditText : '';
    try {
      // keep the memory small on phones: at most ~8 million pixels over all frames, 480 px on the long side
      let idx = Array.from({ length: tpl.frames }, (_, i) => i);
      let delays = tpl.delays.slice();
      while (idx.length > 60) {
        const ni = [], nd = [];
        for (let i = 0; i < idx.length; i += 2) { ni.push(idx[i]); nd.push(delays[i] + (delays[i + 1] || 0)); }
        idx = ni; delays = nd;
      }
      const sc = Math.min(1, 480 / Math.max(tpl.w, frame.h), Math.sqrt(8e6 / (idx.length * tpl.w * frame.h)));
      const w = Math.max(2, Math.round(tpl.w * sc)), hh = Math.max(2, Math.round(frame.h * sc));
      // the text is the same in every frame: draw it once
      const overlay = h('canvas'); overlay.width = w; overlay.height = hh;
      const octx = overlay.getContext('2d');
      octx.setTransform(w / tpl.w, 0, 0, hh / frame.h, 0, frame.top * hh / frame.h);
      drawMeme(octx, null, 0, sub.L, tpl.w, tpl.h, { ...opts, bg: 'rgba(0,0,0,0)' });
      const c = h('canvas'); c.width = w; c.height = hh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const frames = [];
      for (let j = 0; j < idx.length; j++) {
        renderFrame(ctx, tpl, idx[j], sub, w, hh, gifOpts, credit, overlay);
        frames.push({ rgba: ctx.getImageData(0, 0, w, hh).data, delay: delays[j] });
        if (j % 4 === 3) { status.textContent = t('dl.progress', Math.round((j / idx.length) * 30)); await new Promise((r) => setTimeout(r, 0)); }
      }
      const bytes = await encodeGif(w, hh, frames, { onProgress: (p) => { status.textContent = t('dl.progress', 30 + Math.round(p * 70)); } });
      done(new Blob([bytes], { type: 'image/gif' }), `${base}.gif`);
    } catch (err) { console.warn(err); status.textContent = t('dl.fail'); }
    gif.disabled = false; png.disabled = false;
  }, 'sec', 'download') : null;
  const actions = h('div', { class: 'ma-row' }, gif, png);
  const details = e?.s && !e.up ? h('div', { class: 'ma-credit' }, e.a, ' · ', licenseLinks(e, lic)) : null;
  const creditRow = creditText ? h('div', { class: 'ma-switchrow' }, h('span', null, t('dl.credit'),
    h('small', null, lic.attribution ? t('dl.creditNeed') : null, !details ? [' ', creditText] : null)), sw(withCredit, (v) => {
    withCredit = v;
    frame = opts.frame = exportFrame();
    pv.height = Math.round(frame.h * k);
    cancelAnimationFrame(raf);
    paint(performance.now());
  })) : null;
  body.replaceChildren();
  put(body, head(app, t('dl.title'), () => { cancelAnimationFrame(raf); close(); }), pv, creditRow, actions, status, details, h('p', { class: 'ma-note', text: t('dl.note') }),
    e?.x ? h('p', { class: 'ma-msg', text: t('dl.extNote') }) : null);
  paint(performance.now());
}

// ---------- report ----------
const REASONS = ['offensive', 'hate', 'sexual', 'violence', 'spam', 'cheat', 'copyright', 'other'];
export function reportDialog(app, { kind, seat, name, sub = null, rk = '', onHide = null }) {
  const body = h('div', { style: { display: 'grid', gap: '12px' } });
  const close = app.modal(body, { label: t('report.title') });
  let why = kind === 'meme' ? 'offensive' : 'offensive';
  const txt = h('textarea', { class: 'ma-input', maxlength: '300', rows: '3', placeholder: t('report.text'), 'aria-label': t('report.text') });
  const hide = h('input', { type: 'checkbox', checked: true });
  const status = h('p', { class: 'ma-note', 'aria-live': 'polite' });
  const send = button(t('common.send'), async () => {
    send.disabled = true;
    const ok = await sendReport(app, { kind, why, txt: txt.value.trim().slice(0, 300), seat, name, sub, rk });
    if (ok) {
      if (kind === 'meme' && hide.checked) onHide ? onHide() : app.hiddenMemes.add(`${rk}:${seat}`);
      if (kind === 'player') { const p = app.net?.peers.get(String(seat)); if (p) app.muted.add(p.k); }
      app.toast(t('report.sent'));
      close();
    } else { status.textContent = t('report.fail'); send.disabled = false; }
  }, 'danger', 'flag');
  put(body, head(app, kind === 'meme' ? t('report.meme') : t('report.player'), close),
    h('p', { class: 'ma-note', text: name }),
    h('div', { class: 'ma-field' }, h('span', { text: t('report.why') }), seg(REASONS.map((r) => [r, t(`report.reasons.${r}`)]), why, (v) => { why = v; })),
    txt,
    kind === 'meme' ? h('label', { class: 'ma-row', style: { gap: '8px', fontWeight: '650' } }, hide, t('report.hideToo')) : null,
    status, h('div', { class: 'ma-row end' }, button(t('common.cancel'), () => close(), 'ghost'), send));
}

// one report and the anti-spam counter together (firebase/firestore.rules: memeReports, memeQuota)
async function sendReport(app, { kind, why, txt, seat, name, sub, rk }) {
  const db = app.db, uid = account.uid;
  if (!db || !uid) return false;
  const id = randomId(20, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
  const n = app.net;
  const data = {
    u: uid, k: kind, why, txt, room: n?.code || '', rk: rk || '', seat: seat !== undefined ? String(seat) : '', nm: String(name || '').slice(0, 18),
    spec: sub ? JSON.stringify({ t: sub.t, L: sub.L }).slice(0, 8000) : '', tpl: sub?.t || '', at: db.now(), exp: db.ts(Date.now() + 30 * 86400e3),
  };
  return quotaWrite(app, 'rp', (batch) => batch.set(`memeReports/${id}`, data), id);
}

// writes a document together with the counter of the day; tries the neighbouring day once when the
// device clock is off near midnight
export async function quotaWrite(app, kind, addDoc, id) {
  const db = app.db, uid = account.uid;
  let q = null;
  try { q = await db.doc(`memeQuota/${uid}`).get(); } catch { q = null; }
  const b = q?.exists ? q.data() : {};
  const now = app.net ? app.net.now() : Date.now();
  for (const day of [Math.floor(now / 86400000), Math.floor(now / 86400000) + 1, Math.floor(now / 86400000) - 1]) {
    const same = b.day === day;
    const other = kind === 'up' ? 'rp' : 'up', tk = kind === 'up' ? 'lu' : 'lr', tko = kind === 'up' ? 'lr' : 'lu';
    const next = { day, [kind]: (same ? b[kind] || 0 : 0) + 1, [other]: same ? b[other] || 0 : 0, [tk]: db.now(), last: id };
    if (b[tko]) next[tko] = b[tko];
    const batch = db.batch();
    addDoc(batch);
    batch.set(`memeQuota/${uid}`, next);
    try { await batch.commit(); return true; } catch (e) { if (e?.code !== 'not_granted') { console.warn('Meme Area: senden', e?.code || e); return false; } }
  }
  return false;
}
