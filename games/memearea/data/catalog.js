// Bundled templates: original catalog.json (tools/memes/build.mjs), moments.js and selection in
// rotation.js. Apply the owner's changes (Firestore memeCfg/catalog: categories,
// switched off) and the accepted community templates (memeIdx/all, the pictures only when needed).
// Loaded once when Meme Area opens. Only metadata is needed to make a deal.
import { CAT_IDS } from '../core/settings.js';
import { bundledTemplates } from './rotation.js';

let state = null;
let loading = null;

const LIC = {
  pd: ['Gemeinfrei', 'Public domain', ''],
  cc0: ['CC0 1.0', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  own: ['Eigenes Werk', 'Own work', ''],
  ext: ['Ohne freie Lizenz, nur private Runde', 'No free license, private round only', ''],
};
// "by-sa-4.0" -> label and link of the Creative Commons license
export function licenseInfo(code, lang = 'de') {
  if (LIC[code]) return { label: LIC[code][lang === 'en' ? 1 : 0], url: LIC[code][2], attribution: false };
  const m = /^(by|by-sa)-(\d\.\d)(?:-([a-z]{2}))?$/.exec(String(code || ''));
  if (m) {
    const port = m[3] ? ` ${m[3].toUpperCase()}` : '';
    return { label: `CC ${m[1].toUpperCase()} ${m[2]}${port}`, url: `https://creativecommons.org/licenses/${m[1]}/${m[2]}/${m[3] ? `${m[3]}/` : ''}`, attribution: true };
  }
  const up = { own: 'Eigenes Werk / own work', cc0: 'CC0', by: 'CC BY', bysa: 'CC BY-SA', perm: 'Mit Erlaubnis / with permission' }[code];
  return { label: up || String(code || ''), url: '', attribution: code === 'by' || code === 'bysa' };
}

export function entryName(e, lang = 'de') {
  if (!e) return '';
  const n = e.n;
  return Array.isArray(n) ? n[lang === 'en' ? 1 : 0] || n[0] : String(n || e.id);
}

// "Name, CC BY-SA 4.0, Wikimedia Commons" (empty for an own work of the uploader)
export function creditLine(e, lang = 'de') {
  if (!e) return '';
  if (e.l === 'own' || e.x) return '';
  const lic = licenseInfo(e.l, lang);
  const by = e.a ? String(e.a).slice(0, 80) : '';
  const src = e.up ? (lang === 'en' ? 'Meme Area community' : 'Meme-Area-Community') : e.s ? 'Wikimedia Commons' : '';
  return [by, lic.label, src].filter(Boolean).join(', ');
}
export const sourceUrl = (e) => (e?.s ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(e.s.replace(/ /g, '_'))}` : '');

async function fetchJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

// db: platform.use('db') or null (no online services: only the bundled collection)
export function loadCatalog(db) {
  if (loading) return loading;
  if (state) return Promise.resolve(state);
  loading = (async () => {
    const base = await fetchJson(new URL('./catalog.json', import.meta.url));
    const list = [];
    for (const e of bundledTemplates(base.t || [])) {
      if (!e || typeof e.id !== 'string') continue;
      const c = (Array.isArray(e.c) ? e.c : []).filter((x) => CAT_IDS.includes(x));
      // an: animated (for the picker); strip: frames of the film strip { n, cols, d }
      const strip = e.an && typeof e.an === 'object' && e.an.n > 1 ? { n: e.an.n | 0, cols: e.an.cols | 0 || e.an.n | 0, d: e.an.d } : null;
      list.push({ ...e, c, an: !!strip, strip });
    }
    const byId = new Map(list.map((e) => [e.id, e]));
    state = { list: list.filter((e) => !e.archived), byId, uploads: 0, version: base.v || 1 };
    if (db) {
      // the owner's changes and the community templates (two small documents)
      const [cfg, idx] = await Promise.all([
        db.doc('memeCfg/catalog').get().catch(() => null),
        db.doc('memeIdx/all').get().catch(() => null),
      ]);
      applyOverrides(cfg?.exists ? cfg.data() : null);
      addUploads(idx?.exists ? idx.data() : null);
    }
    return state;
  })().finally(() => { loading = null; });
  return loading;
}

export function applyOverrides(cfg) {
  if (!state || !cfg) return;
  const off = cfg.off && typeof cfg.off === 'object' ? cfg.off : {};
  const cats = cfg.cats && typeof cfg.cats === 'object' ? cfg.cats : {};
  for (const e of state.list) {
    if (e.up) continue;
    e.off = off[e.id] === true;
    if (typeof cats[e.id] === 'string') {
      const c = cats[e.id].split(',').filter((x) => CAT_IDS.includes(x));
      if (c.length) e.c = c;
    }
  }
}

function addUploads(idx) {
  if (!state || !idx?.t || typeof idx.t !== 'object') return;
  for (const [id, x] of Object.entries(idx.t)) {
    if (!/^[A-Za-z0-9]{20}$/.test(id) || !x || typeof x !== 'object') continue;
    const tid = `u_${id}`;
    const c = String(x.c || '').split(',').filter((y) => CAT_IDS.includes(y));
    const e = { id: tid, up: true, n: [String(x.n || '').slice(0, 60), String(x.n || '').slice(0, 60)], c, an: x.a === 1, w: +x.w || 0, h: +x.h || 0, off: x.on === false, a: String(x.by || '').slice(0, 18), l: String(x.l || 'own') };
    if (!e.c.length) continue;
    if (state.byId.has(tid)) Object.assign(state.byId.get(tid), e);
    else { state.list.push(e); state.byId.set(tid, e); }
    state.uploads++;
  }
}

export const catalogState = () => state;
export const entryOf = (id) => state?.byId.get(id) || null;
// what the host's picker gets: active templates with categories and the animated flag
export const pickerList = () => (state ? state.list.filter((e) => !e.off).map((e) => ({ id: e.id, c: e.c, an: e.an, motif: e.motif })) : []);
export function counts() {
  const c = Object.fromEntries(CAT_IDS.map((k) => [k, 0]));
  let total = 0, anim = 0;
  for (const e of state?.list || []) {
    if (e.off) continue;
    total++; if (e.an) { anim++; c.gif++; }
    for (const k of e.c) if (k !== 'gif') c[k]++;
  }
  return { total, anim, cats: c };
}
