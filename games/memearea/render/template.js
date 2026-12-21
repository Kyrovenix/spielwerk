// Templates: loading, frames and drawing. Four kinds, one interface:
//   picture     a WebP/JPEG file in games/memearea/tpl/ (static)
//   film strip  a WebP file with all frames of an animation side by side (an: { n, cols, d })
//   upload      a template from the community (Firestore memeTpl/<id>, base64), PNG/JPEG/WebP or GIF
//   well-known  a template without a free license (x_<id>): only in a private room whose host is an
//               admin; the picture comes from the room (ma/<code>/xi), never from a public place
// Loaded templates stay in a small cache (the least used ones are released first), so the memory of
// a phone does not fill up during a long game.
import { decodeGif } from '../gif/index.js';

const BASE = new URL('../tpl/', import.meta.url);
const MAX_CACHE = 24;
const cache = new Map(); // id -> Promise<Template>
let uploadLoader = null; // (id) -> { mime, d, w, h, fr }
let extLoader = null; // (id) -> { m, d, w, h, n, fr, c }
let catalogOf = () => null; // (id) -> catalog entry

export function setTemplateSources({ entry, upload, ext }) {
  if (entry) catalogOf = entry;
  if (upload) uploadLoader = upload;
  if (ext) extLoader = ext;
}

export class Template {
  constructor({ id, w, h, src, rects, delays, entry }) {
    this.id = id; this.w = w; this.h = h;
    this.src = src; this.rects = rects; this.delays = delays;
    this.total = delays.reduce((a, b) => a + b, 0) || 1;
    this.entry = entry || null;
  }
  get animated() { return this.rects.length > 1; }
  get frames() { return this.rects.length; }
  get still() { return this.entry?.still ?? 0; }
  frameAt(ms) {
    if (!this.animated) return 0;
    let t = ((ms % this.total) + this.total) % this.total;
    for (let i = 0; i < this.delays.length; i++) { t -= this.delays[i]; if (t < 0) return i; }
    return this.delays.length - 1;
  }
  draw(ctx, i, dx, dy, dw, dh) {
    const r = this.rects[Math.max(0, Math.min(this.rects.length - 1, i | 0))];
    if (!r || !this.src) return;
    try { ctx.drawImage(this.src, r[0], r[1], r[2], r[3], dx, dy, dw, dh); } catch { /* released */ }
  }
  release() {
    if (this.src && 'width' in this.src && this.src.getContext) { this.src.width = 0; this.src.height = 0; }
    else if (this.src instanceof globalThis.HTMLImageElement) this.src.src = '';
    this.src = null;
  }
}

function loadImage(url, low = false) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    if (low) img.fetchPriority = 'low';
    const timeout = setTimeout(() => { img.removeAttribute('src'); reject(new Error('timeout')); }, 8000);
    img.onload = () => { clearTimeout(timeout); resolve(img); };
    img.onerror = () => { clearTimeout(timeout); reject(new Error('image')); };
    img.src = url;
  });
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// frames of a decoded animation into one sheet (one canvas instead of many pictures)
function sheetFrom(w, h, frames) {
  const cols = Math.max(1, Math.min(frames.length, Math.floor(8192 / w)));
  const rows = Math.ceil(frames.length / cols);
  const c = canvas(w * cols, h * rows);
  const ctx = c.getContext('2d');
  const rects = frames.map((f, i) => {
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    ctx.putImageData(new ImageData(f.rgba, w, h), x, y);
    return [x, y, w, h];
  });
  return { c, rects };
}

// One assignment, two encodings. A client with a failed request gets the same
// subject, crop, timeline and logical size as everyone else, without a new draw.
async function bundledImage(e, low) {
  try { return await loadImage(new URL(e.f, BASE).href, low); }
  catch (error) {
    if (!e.backup) throw error;
    return loadImage(new URL(e.backup, BASE).href, low);
  }
}

async function build(id, low) {
  const e = catalogOf(id);
  if (e && e.f && !e.strip) {
    const img = await bundledImage(e, low);
    return new Template({ id, w: e.w || img.naturalWidth, h: e.h || img.naturalHeight, src: img, rects: [[0, 0, img.naturalWidth, img.naturalHeight]], delays: [0], entry: e });
  }
  if (e && e.f && e.strip) {
    const img = await bundledImage(e, low);
    const n = e.strip.n, cols = e.strip.cols || n, rows = Math.ceil(n / cols);
    const fw = img.naturalWidth / cols, fh = img.naturalHeight / rows;
    const rects = Array.from({ length: n }, (_, i) => [(i % cols) * fw, Math.floor(i / cols) * fh, fw, fh]);
    const d = Array.isArray(e.strip.d) ? e.strip.d : Array(n).fill(e.strip.d || 100);
    return new Template({ id, w: e.w || fw, h: e.h || fh, src: img, rects, delays: d.slice(0, n), entry: e });
  }
  // community template
  if (/^u_[A-Za-z0-9]{20}$/.test(id) && uploadLoader) {
    const u = await uploadLoader(id.slice(2));
    if (!u || !u.d) throw new Error('missing');
    const entry = { id, n: [u.n, u.n], a: u.by || '', l: u.lic || 'own', src: u.src || '', up: true, c: u.c || [] };
    return fromData(id, u.mime, u.d, u.fr, entry, low);
  }
  // well-known template of this private room
  if (/^x_[A-Za-z0-9]{20}$/.test(id) && extLoader) {
    const u = await extLoader(id);
    if (!u || !u.d) throw new Error('missing');
    const entry = { id, n: [u.n, u.n], a: '', l: 'ext', x: true, c: String(u.c || '').split(',').filter(Boolean) };
    return fromData(id, u.m, u.d, u.fr, entry, low);
  }
  throw new Error('unknown template ' + id);
}

// a picture as base64 (PNG/JPEG/WebP, or a GIF that may be animated)
async function fromData(id, mime, b64, frames, entry, low) {
  if (mime === 'image/gif' && (frames || 1) > 1) {
    const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const g = await decodeGif(bin.buffer, { maxSide: 480, maxFrames: 120 });
    const { c, rects } = sheetFrom(g.w, g.h, g.frames);
    return new Template({ id, w: g.w, h: g.h, src: c, rects, delays: g.frames.map((f) => f.delay), entry });
  }
  const img = await loadImage(`data:${mime};base64,${b64}`, low);
  return new Template({ id, w: img.naturalWidth, h: img.naturalHeight, src: img, rects: [[0, 0, img.naturalWidth, img.naturalHeight]], delays: [0], entry });
}

export function loadTemplate(id, { low = false } = {}) {
  let p = cache.get(id);
  if (p) { cache.delete(id); cache.set(id, p); return p; } // most recently used goes last
  p = build(id, low);
  p.catch(() => { if (cache.get(id) === p) cache.delete(id); });
  cache.set(id, p);
  while (cache.size > MAX_CACHE) {
    const [old, op] = cache.entries().next().value;
    cache.delete(old);
    op.then((t) => t.release(), () => {});
  }
  return p;
}

// fetch a few templates ahead (low priority), without waiting
export function preload(ids) {
  for (const id of ids || []) if (id && !cache.has(id)) loadTemplate(id, { low: true }).catch(() => {});
}

// the memes of the last round are not needed any more
export function releaseExcept(keep) {
  const k = new Set(keep || []);
  for (const [id, p] of [...cache.entries()]) {
    if (k.has(id)) continue;
    cache.delete(id);
    p.then((t) => t.release(), () => {});
  }
}

export function clearTemplates() { releaseExcept([]); }
