// Own templates: submit one (accounts with a confirmed e-mail only) and see what became of them.
// The picture is checked by its real bytes (not the file name), decoded, made smaller and saved
// again in the browser (that also removes hidden data such as the location of a photo). Only then
// it goes to the owner of the site for review (Firestore memeSubs, see firebase/firestore.rules).
import { h, button, icon } from './dom.js';
import { t } from '../i18n.js';
import { CATEGORIES } from '../core/settings.js';
import { hasBad } from '../core/filter.js';
import { sniffImage } from '../gif/decode.js';
import { decodeGif, encodeGif } from '../gif/index.js';
import { account, moderation } from '../../../shared/backend.js';
import { profile } from '../../../shared/net.js';
import { randomId } from '../core/rng.js';
import { quotaWrite, confirmDialog } from './dialogs.js';

const MAX_FILE = 8 * 1024 * 1024;
const MAX_STORED = 712 * 1024; // bytes after encoding (base64 then fits into one Firestore document)
const MIN_W = 200, MIN_H = 150;

const blobToBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));

// a still picture: at most 1024 px, WebP (or JPEG where WebP can not be written), under the limit
async function prepareStill(blob) {
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { throw new Error('errDecode'); }
  if (bmp.width < MIN_W || bmp.height < MIN_H) { bmp.close?.(); throw new Error('errSmall'); }
  for (const side of [1024, 860, 720, 600]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = h('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.86, 0.76, 0.66]) {
      let out = await toBlob(c, 'image/webp', q);
      if (!out || out.type !== 'image/webp') out = await toBlob(c, 'image/jpeg', q + 0.04);
      if (out && out.size <= MAX_STORED) { bmp.close?.(); return { blob: out, mime: out.type, w: c.width, h: c.height, fr: 1 }; }
    }
  }
  bmp.close?.();
  throw new Error('errShrink');
}

// an animated GIF: decoded, at most 480 px and 80 frames, encoded again, under the limit
async function prepareGif(buffer) {
  let g;
  try { g = await decodeGif(buffer, { maxSide: 480, maxFrames: 150 }); } catch { throw new Error('errDecode'); }
  if (g.frames.length < 2) return null; // a still GIF
  if (Math.max(g.w, g.h) < 120) throw new Error('errSmall');
  let frames = g.frames, w = g.w, hh = g.h;
  for (const step of [{ max: 80, colors: 256 }, { max: 50, colors: 192 }, { max: 36, colors: 128, side: 360 }, { max: 24, colors: 96, side: 280 }]) {
    let fs = frames;
    while (fs.length > step.max) { const n = []; for (let i = 0; i < fs.length; i += 2) n.push({ rgba: fs[i].rgba, delay: fs[i].delay + (fs[i + 1]?.delay || 0) }); fs = n; }
    let fw = w, fh = hh;
    if (step.side && Math.max(w, hh) > step.side) {
      const k = step.side / Math.max(w, hh);
      fw = Math.round(w * k); fh = Math.round(hh * k);
      const src = h('canvas'); src.width = w; src.height = hh;
      const dst = h('canvas'); dst.width = fw; dst.height = fh;
      const sctx = src.getContext('2d'), dctx = dst.getContext('2d', { willReadFrequently: true });
      fs = fs.map((f) => { sctx.putImageData(new ImageData(f.rgba, w, hh), 0, 0); dctx.clearRect(0, 0, fw, fh); dctx.drawImage(src, 0, 0, fw, fh); return { rgba: dctx.getImageData(0, 0, fw, fh).data, delay: f.delay }; });
    }
    const bytes = await encodeGif(fw, fh, fs, { maxColors: step.colors });
    if (bytes.length <= MAX_STORED) return { blob: new Blob([bytes], { type: 'image/gif' }), mime: 'image/gif', w: fw, h: fh, fr: fs.length };
  }
  throw new Error('errShrink');
}

// a picture file prepared for Firestore (also used by the admin's import of well-known templates)
export async function preparePicture(blob) {
  if (blob.size > MAX_FILE) throw new Error('errBig');
  const buf = await blob.arrayBuffer();
  const type = sniffImage(new Uint8Array(buf, 0, Math.min(64, buf.byteLength)));
  if (!type) throw new Error('errType');
  let p = null;
  if (type === 'image/gif') p = await prepareGif(buf);
  if (!p) p = await prepareStill(new Blob([buf], { type }));
  return { ...p, b64: await blobToBase64(p.blob) };
}

export function uploadScreen(app) {
  const el = h('div', { class: 'ma-screen' });
  const wrap = h('div', { class: 'ma-wrap', style: { maxWidth: '720px' } });
  el.append(wrap);
  app.setMid(h('b', { text: t('upload.title') }));
  const back = button(t('common.back'), () => app.show('menu'), 'ghost sm', 'back');
  wrap.append(h('div', { class: 'ma-row' }, back), h('h2', { class: 'ma-winner', style: { textAlign: 'left' }, text: t('upload.title') }), h('p', { class: 'ma-note', text: t('upload.intro') }));
  if (moderation.banned) { wrap.append(h('div', { class: 'ma-msg err', text: t('upload.banned') })); return { el }; }
  if (account.status !== 'member') {
    wrap.append(h('div', { class: 'ma-msg' }, account.status === 'unverified' ? t('upload.needVerify') : t('upload.needAccount')),
      h('div', { class: 'ma-row' }, h('a', { class: 'ma-btn pri', href: '#profil', text: t('upload.toProfile') })));
    return { el };
  }
  let prepared = null;
  const cats = new Set();
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', style: { display: 'none' } });
  const pv = h('div', { class: 'ma-upprev', role: 'button', tabindex: '0' }, h('span', { html: icon('image'), style: { width: '36px', height: '36px', display: 'block' } }), h('b', { text: t('upload.pick') }), h('small', { text: t('upload.pickSub') }));
  const info = h('p', { class: 'ma-note', 'aria-live': 'polite' });
  const name = h('input', { class: 'ma-input', maxlength: '60', placeholder: t('upload.namePh') });
  const src = h('input', { class: 'ma-input', maxlength: '200', placeholder: t('upload.sourcePh') });
  const lic = h('select', { class: 'ma-input' }, ['own', 'cc0', 'by', 'bysa', 'perm'].map((k) => h('option', { value: k, text: t(`upload.lic.${k}`) })));
  const rights = h('input', { type: 'checkbox' });
  const chips = h('div', { class: 'ma-chips' }, CATEGORIES.filter((c) => c.id !== 'gif').map((c) => {
    const b = h('button', { type: 'button', class: 'ma-chip', 'aria-pressed': 'false', text: `${c.icon} ${t(`cats.${c.id}`)}` });
    b.addEventListener('click', () => { if (cats.has(c.id)) cats.delete(c.id); else if (cats.size < 3) cats.add(c.id); b.setAttribute('aria-pressed', String(cats.has(c.id))); });
    return b;
  }));
  const status = h('p', { class: 'ma-note', 'aria-live': 'polite' });
  const send = button(t('upload.send'), () => submit(), 'pri big', 'upload', { disabled: true });
  let objUrl = '';
  const pick = () => file.click();
  pv.addEventListener('click', pick);
  pv.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  pv.addEventListener('dragover', (e) => { e.preventDefault(); pv.classList.add('dropping'); });
  pv.addEventListener('dragleave', () => pv.classList.remove('dropping'));
  pv.addEventListener('drop', (e) => { e.preventDefault(); pv.classList.remove('dropping'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
  file.addEventListener('change', () => { if (file.files[0]) take(file.files[0]); file.value = ''; });

  async function take(f) {
    prepared = null; send.disabled = true; info.textContent = ''; status.textContent = '';
    if (f.size > MAX_FILE) { info.textContent = t('upload.errBig'); app.sound.play('error'); return; }
    info.textContent = t('upload.processing');
    try {
      const buf = await f.arrayBuffer();
      const type = sniffImage(new Uint8Array(buf, 0, Math.min(64, buf.byteLength)));
      if (!type) throw new Error('errType');
      let p = null;
      if (type === 'image/gif') p = await prepareGif(buf);
      if (!p) p = await prepareStill(new Blob([buf], { type }));
      prepared = p;
      if (objUrl) URL.revokeObjectURL(objUrl);
      objUrl = URL.createObjectURL(p.blob);
      pv.replaceChildren(h('img', { src: objUrl, alt: '' }));
      info.textContent = t('upload.prepared', p.w, p.h, Math.round(p.blob.size / 1024), p.fr);
      if (!name.value.trim()) name.value = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 60);
      send.disabled = false;
      app.sound.play('click');
    } catch (e) {
      const k = String(e?.message || '');
      info.textContent = t(`upload.${/^err/.test(k) ? k : 'errDecode'}`);
      app.sound.play('error');
    }
  }

  async function submit() {
    const n = name.value.trim();
    if (!prepared) return;
    if (n.length < 2 || n.length > 60 || /[<>]/.test(n)) { status.textContent = t('upload.errName'); return; }
    if (hasBad(n, true)) { status.textContent = t('upload.errBadName'); return; }
    if (!cats.size) { status.textContent = t('upload.errCats'); return; }
    if (!rights.checked) { status.textContent = t('upload.errRights'); return; }
    send.disabled = true; status.textContent = t('upload.sending');
    const id = randomId(20, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
    const d = await blobToBase64(prepared.blob);
    const doc = {
      u: account.uid, by: String(profile.name || '').slice(0, 18), n, c: [...cats], src: src.value.trim().replace(/[<>]/g, '').slice(0, 200), lic: lic.value,
      mime: prepared.mime, w: prepared.w, h: prepared.h, fr: prepared.fr, sz: prepared.blob.size, d, at: app.db.now(), st: 'p',
    };
    const ok = app.db && await quotaWrite(app, 'up', (b) => b.set(`memeSubs/${id}`, doc), id);
    if (ok) {
      status.textContent = '';
      app.toast(t('upload.sent'));
      app.sound.play('submit');
      app.show('mine');
    } else { status.textContent = t('upload.limit'); send.disabled = false; app.sound.play('error'); }
  }

  wrap.append(h('section', { class: 'ma-panel' }, pv, file, info,
    h('label', { class: 'ma-field' }, h('span', { text: t('upload.name') }), name),
    h('div', { class: 'ma-field' }, h('span', { text: t('upload.cats') }), chips),
    h('label', { class: 'ma-field' }, h('span', { text: t('upload.source') }), src),
    h('label', { class: 'ma-field' }, h('span', { text: t('upload.license') }), lic),
    h('label', { class: 'ma-row', style: { gap: '10px', alignItems: 'flex-start', fontWeight: '650' } }, rights, h('span', { text: t('upload.rights') })),
    status, h('div', { class: 'ma-row' }, send)));
  return { el, destroy() { if (objUrl) URL.revokeObjectURL(objUrl); } };
}

export function mineScreen(app) {
  const el = h('div', { class: 'ma-screen' });
  const wrap = h('div', { class: 'ma-wrap', style: { maxWidth: '720px' } });
  el.append(wrap);
  app.setMid(h('b', { text: t('mine.title') }));
  wrap.append(h('div', { class: 'ma-row' }, button(t('common.back'), () => app.show('menu'), 'ghost sm', 'back'), h('span', { class: 'ma-spacer' }), button(t('menu.upload'), () => app.show('upload'), 'pri sm', 'upload')),
    h('h2', { class: 'ma-winner', style: { textAlign: 'left' }, text: t('mine.title') }));
  const list = h('div', { class: 'ma-list' }, h('span', { class: 'ma-spin' }));
  wrap.append(list);
  if (account.status !== 'member' || !app.db) { list.replaceChildren(h('p', { class: 'ma-note', text: t('mine.needAccount') })); return { el }; }
  const load = async () => {
    try {
      const q = await app.db.query('memeSubs', { where: [['u', '==', account.uid]] }).get();
      const docs = q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0));
      if (!docs.length) { list.replaceChildren(h('p', { class: 'ma-note', text: t('mine.empty') })); return; }
      list.replaceChildren(...docs.map((d) => {
        const img = d.d ? h('img', { src: `data:${d.mime};base64,${d.d}`, alt: '' }) : h('span', { class: 'ma-av', text: d.st === 'a' ? '✅' : '❌' });
        const st = h('span', { class: `ma-badge ${d.st === 'a' ? 'lime' : d.st === 'r' ? 'pink' : ''}`, text: t(`mine.st.${d.st}`) });
        const actions = d.st === 'p' ? button(t('mine.withdraw'), async () => {
          if (!(await confirmDialog(app, t('mine.withdraw'), t('mine.withdrawQ'), t('mine.withdraw'), true))) return;
          try { await app.db.doc(`memeSubs/${d.id}`).delete(); load(); } catch { app.toast(t('net.err.conn'), 'err'); }
        }, 'ghost sm') : null;
        return h('div', { class: 'ma-item' }, img, h('div', null, h('b', { text: d.n }), h('small', { text: (d.c || []).map((c) => t(`cats.${c}`)).join(', ') }), d.st === 'r' && d.why ? h('small', { text: `${t('mine.why')}: ${d.why}` }) : null), h('div', { style: { display: 'grid', gap: '6px', justifyItems: 'end' } }, st, actions));
      }));
    } catch (e) { console.warn(e); list.replaceChildren(h('p', { class: 'ma-msg err', text: t('net.err.conn') })); }
  };
  load();
  return { el };
}
